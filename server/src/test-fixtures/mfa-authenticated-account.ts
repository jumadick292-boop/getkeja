import type { Express } from 'express';
import request from 'supertest';
import { generate } from 'otplib';
import { pool } from '../db/pool.js';
import * as authRepository from '../modules/auth/auth.repository.js';
import { encryptSecret } from '../modules/auth/crypto.js';

type Options = {
  /** Compatibility input is intentionally used to exercise the public API. */
  legacyRole?: string;
  provisionedRoles?: string[];
  email?: string;
};

/**
 * Creates a disposable account, verifies its contact, enrolls TOTP, completes
 * an actual password+MFA login, and returns the resulting production-issued
 * access and refresh tokens. It does not bypass auth/session middleware.
 */
export async function createMfaAuthenticatedAccount(
  app: Express,
  options: Options = {},
): Promise<{
  id: string;
  email: string;
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  secret: string;
}> {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const email = options.email ?? `mfa-fixture-${suffix}@example.invalid`;
  const password = 'Fixture-password-2026!';
  const registration = await request(app).post('/api/v1/auth/register/email').send({
    firstName: 'Disposable',
    lastName: 'Fixture',
    email,
    password,
    ...(options.legacyRole ? { role: options.legacyRole } : {}),
    termsAccepted: true,
  });
  if (registration.status !== 201) {
    throw new Error(`Fixture registration failed (${registration.status}): ${JSON.stringify(registration.body)}`);
  }

  const user = await authRepository.findUserByEmail(email);
  if (!user) throw new Error('Fixture registration did not create a user');
  const identity = (await authRepository.findLoginIdentitiesByUserId(user.id))
    .find((entry) => entry.provider === 'email');
  if (!identity) throw new Error('Fixture registration did not create an email identity');
  await authRepository.updateLoginIdentityVerified(identity.id);
  await authRepository.updateUserEmailVerified(user.id, true);

  for (const roleId of options.provisionedRoles ?? []) {
    await authRepository.ensureGlobalRoleAssignment(user.id, roleId, null);
    await authRepository.mirrorUserRole(user.id, roleId, null);
  }

  const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
  const method = await authRepository.createMfaMethod(user.id, 'totp', 'Disposable test authenticator', true, {});
  await authRepository.updateMfaMethod(method.id, { isVerified: true });
  await authRepository.createMfaTotpSecret(user.id, method.id, encryptSecret(secret), 'SHA1', 6, 30);
  await authRepository.updateUserMfaEnrolled(user.id, true);

  const login = await request(app).post('/api/v1/auth/login/email').send({ email, password });
  if (login.status !== 200 || login.body.data?.authenticationStatus !== 'mfa_required') {
    throw new Error(`Fixture password login did not require MFA (${login.status}): ${JSON.stringify(login.body)}`);
  }
  const code = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1' });
  const verified = await request(app)
    .post('/api/v1/auth/mfa/verify')
    .set('X-Client-Platform', 'mobile')
    .send({ challengeId: login.body.data.challengeId, totpCode: code });
  const accessToken = verified.body.data?.accessToken as string | undefined;
  const refreshToken = verified.body.data?.refreshToken as string | undefined;
  const sessionId = verified.body.data?.sessionId as string | undefined;
  if (verified.status !== 200 || !accessToken || !refreshToken || !sessionId) {
    throw new Error(`Fixture MFA verification failed (${verified.status}): ${JSON.stringify(verified.body)}`);
  }
  const proof = await pool.query<{ mfa_verified_at: Date | null }>(
    'SELECT mfa_verified_at FROM sessions WHERE id = $1 AND user_id = $2',
    [sessionId, user.id],
  );
  if (!proof.rows[0]?.mfa_verified_at) {
    throw new Error('Fixture session has no recorded successful MFA proof');
  }
  return { id: user.id, email, accessToken, refreshToken, sessionId, secret };
}

/** Provision MFA for an already-created test identity, then obtain a real session through login + verification. */
export async function authenticateExistingAccountWithMfa(
  app: Express,
  input: {
    userId: string;
    email: string;
    password: string;
    provisionedRoles?: string[];
  },
): Promise<{ accessToken: string; refreshToken: string; sessionId: string }> {
  for (const roleId of input.provisionedRoles ?? []) {
    await authRepository.ensureGlobalRoleAssignment(input.userId, roleId, null);
    await authRepository.mirrorUserRole(input.userId, roleId, null);
  }

  const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
  const method = await authRepository.createMfaMethod(input.userId, 'totp', 'Disposable test authenticator', true, {});
  await authRepository.updateMfaMethod(method.id, { isVerified: true });
  await authRepository.createMfaTotpSecret(input.userId, method.id, encryptSecret(secret), 'SHA1', 6, 30);
  await authRepository.updateUserMfaEnrolled(input.userId, true);

  const login = await request(app).post('/api/v1/auth/login/email').send({
    email: input.email,
    password: input.password,
  });
  if (login.status !== 200 || login.body.data?.authenticationStatus !== 'mfa_required') {
    throw new Error(`Existing test identity login did not require MFA (${login.status}): ${JSON.stringify(login.body)}`);
  }
  const totpCode = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1' });
  const verified = await request(app)
    .post('/api/v1/auth/mfa/verify')
    .set('X-Client-Platform', 'mobile')
    .send({ challengeId: login.body.data.challengeId, totpCode });
  const accessToken = verified.body.data?.accessToken as string | undefined;
  const refreshToken = verified.body.data?.refreshToken as string | undefined;
  const sessionId = verified.body.data?.sessionId as string | undefined;
  if (verified.status !== 200 || !accessToken || !refreshToken || !sessionId) {
    throw new Error(`Existing test identity MFA verification failed (${verified.status}): ${JSON.stringify(verified.body)}`);
  }
  const proof = await pool.query(
    'SELECT 1 FROM sessions WHERE id = $1 AND user_id = $2 AND mfa_verified_at IS NOT NULL',
    [sessionId, input.userId],
  );
  if (!proof.rowCount) throw new Error('Existing test identity session has no recorded MFA proof');
  return { accessToken, refreshToken, sessionId };
}
