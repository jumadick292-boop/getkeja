import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  generateRecoveryCode,
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyRecoveryCodeHash,
} from './crypto.js';

describe('recovery code cryptography', () => {
  it('generates independent, unambiguous codes with at least 80 bits of entropy', () => {
    const codes = generateRecoveryCodes(100);
    expect(codes).toHaveLength(100);
    expect(new Set(codes).size).toBe(100);
    for (const code of codes) {
      expect(code).toMatch(/^[A-Z2-7]{8}-[A-Z2-7]{8}$/);
      expect(code.replace('-', '')).toHaveLength(16);
    }
    expect(() => generateRecoveryCode(15)).toThrow(/between 16 and 64/);
  });

  it('stores unique salted Argon2id hashes and verifies normalized input', async () => {
    const code = generateRecoveryCode();
    const firstHash = await hashRecoveryCode(code);
    const secondHash = await hashRecoveryCode(code);

    expect(firstHash).toMatch(/^\$argon2id\$/);
    expect(firstHash).not.toContain(code);
    expect(secondHash).not.toBe(firstHash);
    await expect(verifyRecoveryCodeHash(` ${code.toLowerCase().replace('-', ' ')} `, firstHash))
      .resolves.toBe(true);
    await expect(verifyRecoveryCodeHash(generateRecoveryCode(), firstHash)).resolves.toBe(false);
  });

  it('continues to verify pre-transition SHA-256 codes without treating hashes as plaintext', async () => {
    const code = 'ABCDEFGH234567AA';
    const legacyHash = createHash('sha256').update(code).digest('hex');

    await expect(verifyRecoveryCodeHash(code, legacyHash)).resolves.toBe(true);
    await expect(verifyRecoveryCodeHash('ABCDEFGH234567AB', legacyHash)).resolves.toBe(false);
  });
});
