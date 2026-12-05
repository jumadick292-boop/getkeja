import { createCipheriv, createDecipheriv, randomBytes, randomInt, createHash, timingSafeEqual } from 'node:crypto';
import argon2 from 'argon2';
import { loadEnv } from '../../config/env.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;

function getEncryptionKey(): Buffer {
  const env = loadEnv();
  const keyMaterial = env.COOKIE_SECRET;
  return createHash('sha256').update(keyMaterial).digest();
}

export function encryptSecret(plaintext: string): Buffer {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  
  const authTag = cipher.getAuthTag();
  
  return Buffer.concat([iv, encrypted, authTag]);
}

export function decryptSecret(encryptedData: Buffer): string {
  const key = getEncryptionKey();
  
  if (encryptedData.length < IV_LENGTH + AUTH_TAG_LENGTH) {
    throw new Error('Invalid encrypted data length');
  }
  
  const iv = encryptedData.subarray(0, IV_LENGTH);
  const authTag = encryptedData.subarray(encryptedData.length - AUTH_TAG_LENGTH);
  const encrypted = encryptedData.subarray(IV_LENGTH, encryptedData.length - AUTH_TAG_LENGTH);
  
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  
  return decrypted.toString('utf8');
}

const RECOVERY_CODE_HASH_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  hashLength: 32,
} as const;

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[-\s]/g, '');
}

export async function hashRecoveryCode(code: string): Promise<string> {
  return argon2.hash(normalizeRecoveryCode(code), RECOVERY_CODE_HASH_OPTIONS);
}

export async function verifyRecoveryCodeHash(code: string, storedHash: string): Promise<boolean> {
  const normalized = normalizeRecoveryCode(code);
  if (storedHash.startsWith('$argon2id$')) {
    return argon2.verify(storedHash, normalized);
  }

  // Compatibility for recovery codes issued before the Argon2id transition.
  // Legacy SHA-256 records remain usable and are consumed atomically, but cannot
  // be safely upgraded without invalidating or reissuing the user's code set.
  if (/^[a-f0-9]{64}$/i.test(storedHash)) {
    const candidate = createHash('sha256').update(normalized).digest();
    const expected = Buffer.from(storedHash, 'hex');
    return expected.length === candidate.length && timingSafeEqual(expected, candidate);
  }
  return false;
}

export function generateRecoveryCode(length = 16): string {
  if (!Number.isInteger(length) || length < 16 || length > 64) {
    throw new Error('Recovery code length must be between 16 and 64 characters.');
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let code = '';
  for (let i = 0; i < length; i++) {
    code += chars[randomInt(chars.length)];
  }
  const groupSize = Math.ceil(length / 2);
  return `${code.slice(0, groupSize)}-${code.slice(groupSize)}`;
}

export function generateRecoveryCodes(count: number, length = 16): string[] {
  const codes = new Set<string>();
  while (codes.size < count) {
    codes.add(generateRecoveryCode(length));
  }
  return Array.from(codes);
}

export interface EncryptedPushToken {
  encrypted: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

export function encryptPushToken(plaintext: string, keyMaterial: string): EncryptedPushToken {
  const key = createHash('sha256').update(keyMaterial).digest();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return { encrypted, iv, authTag };
}

export function decryptPushToken(encryptedData: EncryptedPushToken, keyMaterial: string): string {
  const key = createHash('sha256').update(keyMaterial).digest();

  if (encryptedData.encrypted.length === 0) {
    throw new Error('Invalid encrypted data length');
  }

  const decipher = createDecipheriv(ALGORITHM, key, encryptedData.iv);
  decipher.setAuthTag(encryptedData.authTag);

  const decrypted = Buffer.concat([
    decipher.update(encryptedData.encrypted),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}

export function encrypt(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return Buffer.concat([iv, encrypted, authTag]).toString('base64');
}

export function decrypt(encryptedData: string): string {
  const key = getEncryptionKey();
  const data = Buffer.from(encryptedData, 'base64');

  if (data.length < IV_LENGTH + AUTH_TAG_LENGTH) {
    throw new Error('Invalid encrypted data length');
  }

  const iv = data.subarray(0, IV_LENGTH);
  const authTag = data.subarray(data.length - AUTH_TAG_LENGTH);
  const encrypted = data.subarray(IV_LENGTH, data.length - AUTH_TAG_LENGTH);

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}
