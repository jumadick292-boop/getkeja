import * as authRepository from '../auth.repository.js';
import { loadEnv } from '../../../config/env.js';
import { generateRecoveryCodes, hashRecoveryCode, verifyRecoveryCodeHash } from '../crypto.js';
import type { MfaMethod, MfaRecoveryCode } from '../auth.types.js';

function getEnv() {
  return loadEnv();
}

function getRecoveryCodesConfig() {
  const env = getEnv();
  return {
    count: env.MFA_RECOVERY_CODES_COUNT || 10,
    length: env.MFA_RECOVERY_CODE_LENGTH || 16,
  };
}

async function hashRecoveryCodes(codes: string[]): Promise<string[]> {
  const hashes: string[] = [];
  for (const code of codes) hashes.push(await hashRecoveryCode(code));
  return hashes;
}

export async function createRecoveryCodesMethod(
  userId: string,
  isPrimary: boolean,
): Promise<{ method: MfaMethod; codes: string[] }> {
  const existingMethod = (await authRepository.findMfaMethodsByUserId(userId)).find(
    (candidate) => candidate.methodType === 'recovery_codes' && candidate.isActive && !candidate.deletedAt,
  );
  if (existingMethod) {
    throw new Error('Recovery codes are already configured; verify MFA to regenerate them.');
  }

  const config = getRecoveryCodesConfig();
  const codes = generateRecoveryCodes(config.count, config.length);
  const codeHashes = await hashRecoveryCodes(codes);

  const method = await authRepository.createMfaMethod(
    userId,
    'recovery_codes',
    'Recovery Codes',
    isPrimary,
    { codesGeneratedAt: new Date().toISOString() },
  );

  // Mark recovery codes as verified immediately since they're usable on creation
  await authRepository.updateMfaMethod(method.id, { isVerified: true });

  await authRepository.replaceMfaRecoveryCodes(userId, method.id, codeHashes);

  await authRepository.createSecurityEvent(
    userId,
    'recovery_codes_generated',
    'mfa',
    'info',
    null,
    null,
    { methodId: method.id, count: codes.length },
  );

  return { method, codes };
}

export async function regenerateRecoveryCodes(
  userId: string,
  mfaMethodId: string,
  verificationCode: string,
): Promise<{ codes: string[] }> {
  const method = await authRepository.findMfaMethodById(mfaMethodId);
  if (
    !method ||
    method.userId !== userId ||
    method.methodType !== 'recovery_codes' ||
    !method.isActive ||
    !method.isVerified ||
    method.deletedAt !== null
  ) {
    throw new Error('Recovery codes method not found');
  }

  const unusedCodes = await authRepository.findUnusedRecoveryCodes(userId);
  let verificationCodeId: string | undefined;
  for (const storedCode of unusedCodes) {
    if (storedCode.mfaMethodId !== mfaMethodId) continue;
    if (await verifyRecoveryCodeHash(verificationCode, storedCode.codeHash)) {
      verificationCodeId = storedCode.id;
      break;
    }
  }
  if (!verificationCodeId) {
    await authRepository.createSecurityEvent(
      userId,
      'mfa_failed',
      'mfa',
      'warning',
      null,
      null,
      { methodId: mfaMethodId, methodType: 'recovery_codes', reason: 'regeneration_verification_failed' },
    );
    throw new Error('Invalid recovery code');
  }

  const config = getRecoveryCodesConfig();
  const codes = generateRecoveryCodes(config.count, config.length);
  const codeHashes = await hashRecoveryCodes(codes);
  const methodMetadata = { ...method.metadata, codesRegeneratedAt: new Date().toISOString() };
  await authRepository.replaceMfaRecoveryCodes(
    userId,
    mfaMethodId,
    codeHashes,
    verificationCodeId,
    methodMetadata,
  );

  // The replacement is already committed; audit-store failures must not hide
  // the one-time plaintext codes from the authenticated user.
  try {
    await authRepository.createSecurityEvent(
      userId,
      'recovery_codes_regenerated',
      'mfa',
      'warning',
      null,
      null,
      { methodId: mfaMethodId, count: codes.length },
    );
  } catch {
    // Do not turn a successful atomic rotation into a lost-code response.
  }

  return { codes };
}

export async function verifyRecoveryCode(
  userId: string,
  mfaMethodId: string,
  code: string,
): Promise<{ valid: boolean; error?: string; remainingCodes?: number }> {
  const method = await authRepository.findMfaMethodById(mfaMethodId);
  if (!method || method.methodType !== 'recovery_codes' || !method.isActive) {
    return { valid: false, error: 'Recovery codes method not found or inactive' };
  }

  let consumedCode: MfaRecoveryCode | undefined;
  const unusedCodes = await authRepository.findUnusedRecoveryCodes(userId);
  for (const storedCode of unusedCodes) {
    if (storedCode.mfaMethodId !== mfaMethodId) continue;
    if (await verifyRecoveryCodeHash(code, storedCode.codeHash)) {
      consumedCode = await authRepository.consumeRecoveryCode(
        userId,
        mfaMethodId,
        storedCode.id,
      );
      break;
    }
  }

  if (!consumedCode) {
    await authRepository.createSecurityEvent(
      userId,
      'mfa_failed',
      'mfa',
      'warning',
      null,
      null,
      { methodId: mfaMethodId, methodType: 'recovery_codes', reason: 'invalid_or_used_code' },
    );
    return { valid: false, error: 'Invalid or already used recovery code' };
  }

  const remaining = await authRepository.countUnusedRecoveryCodes(userId, mfaMethodId);

  await authRepository.createSecurityEvent(
    userId,
    'recovery_code_used',
    'mfa',
    'warning',
    null,
    null,
    { methodId: mfaMethodId, remainingCodes: remaining },
  );

  return { valid: true, remainingCodes: remaining };
}

export async function getRecoveryCodesStatus(userId: string): Promise<{ method: MfaMethod | null; remainingCodes: number }> {
  const methods = await authRepository.findMfaMethodsByUserId(userId);
  const recoveryMethod = methods.find(
    (method) => method.methodType === 'recovery_codes' && method.isActive && method.isVerified && method.deletedAt === null,
  );
  const remainingCodes = recoveryMethod
    ? await authRepository.countUnusedRecoveryCodes(userId, recoveryMethod.id)
    : 0;
  return { method: recoveryMethod || null, remainingCodes };
}

export async function countLegacyRecoveryCodes(userId: string): Promise<number> {
  return authRepository.countUnusedLegacyRecoveryCodes(userId);
}

export async function disableRecoveryCodesMethod(userId: string, mfaMethodId: string): Promise<void> {
  await authRepository.updateMfaMethod(mfaMethodId, { isActive: false, isVerified: false });
  await authRepository.invalidateAllRecoveryCodes(userId);
  await authRepository.createSecurityEvent(
    userId,
    'mfa_method_removed',
    'mfa',
    'info',
    null,
    null,
    { methodId: mfaMethodId, methodType: 'recovery_codes' },
  );
}
