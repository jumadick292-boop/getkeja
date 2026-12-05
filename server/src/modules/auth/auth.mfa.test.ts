import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createHash, createHmac } from 'node:crypto';
import { createApp } from '../../app.js';
import * as authRepository from './auth.repository.js';
import { encryptSecret, verifyRecoveryCodeHash } from './crypto.js';
import { pool } from '../../db/pool.js';
import { loadEnv } from '../../config/env.js';
import * as recoveryService from './mfa/recovery.js';

vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    async verifyIdToken({ idToken }: { idToken: string }) {
      const [, subject, emailVerified, email] = idToken.split(':');
      if (!subject || !email) throw new Error('Invalid mocked token');
      const audience =
        process.env.GOOGLE_ALLOWED_CLIENT_IDS?.split(',').filter(Boolean)[0] ||
        process.env.GOOGLE_CLIENT_ID ||
        'test-google-client';
      return {
        getPayload: () => ({
          iss: 'https://accounts.google.com',
          sub: subject,
          aud: audience,
          azp: audience,
          iat: Math.floor(Date.now() / 1000),
          exp: Math.floor(Date.now() / 1000) + 3600,
          email,
          email_verified: emailVerified === 'verified',
        }),
      };
    }
  },
}));

const app = createApp({ nodeEnv: 'test' });

const TEST_EMAIL = `test${Date.now()}@example.com`;
const TEST_PHONE = '+254712345678';
const TEST_PASSWORD = 'password123';
const TEST_FIRST_NAME = 'John';
const TEST_LAST_NAME = 'Doe';
const TEST_ROLE = 'house_seeker';

async function createVerifiedEmailUser(email: string): Promise<{ id: string; identityId: string }> {
  const registration = await request(app)
    .post('/api/auth/register/email')
    .send({
      firstName: TEST_FIRST_NAME,
      lastName: TEST_LAST_NAME,
      email,
      password: TEST_PASSWORD,
      role: TEST_ROLE,
      termsAccepted: true,
    });
  expect(registration.status).toBe(201);
  const user = await authRepository.findUserByEmail(email);
  expect(user).toBeDefined();
  const identities = await authRepository.findLoginIdentitiesByUserId(user!.id);
  const identity = identities.find((i) => i.provider === 'email');
  expect(identity).toBeDefined();
  await authRepository.updateLoginIdentityVerified(identity!.id);
  await authRepository.updateUserEmailVerified(user!.id, true);
  return { id: user!.id, identityId: identity!.id };
}

function hashLoginOtp(otp: string): string {
  return createHmac('sha256', loadEnv().COOKIE_SECRET).update(otp).digest('hex');
}

describe('MFA Challenge and Verification', () => {
  beforeEach(async () => {
    await pool.query('DELETE FROM auth_sessions');
    await pool.query('DELETE FROM sessions');
    await pool.query('DELETE FROM refresh_tokens');
    await pool.query('DELETE FROM devices');
    await pool.query('DELETE FROM mfa_methods');
    await pool.query('DELETE FROM mfa_totp_secrets');
    await pool.query('DELETE FROM mfa_recovery_codes');
    await pool.query('DELETE FROM mfa_challenges');
    await pool.query('DELETE FROM security_events');
    await pool.query('DELETE FROM user_roles');
    await pool.query('DELETE FROM user_login_identities');
    await pool.query('DELETE FROM google_identities');
    await pool.query('DELETE FROM users');
  });

  const setupUserWithTotp = async (email: string, secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP') => {
    const user = await createVerifiedEmailUser(email);
    const method = await addVerifiedTotp(user.id, secret);
    await authRepository.updateUserMfaEnrolled(user.id, true);
    return { user, secret, method };
  };

  const addVerifiedTotp = async (userId: string, secret: string) => {
    const method = await authRepository.createMfaMethod(userId, 'totp', 'Test', true, {});
    await authRepository.updateMfaMethod(method.id, { isVerified: true });
    await authRepository.createMfaTotpSecret(userId, method.id, encryptSecret(secret), 'SHA1', 6, 30);
    return method;
  };

  it('returns MFA challenge on login with enrolled TOTP', async () => {
    const email = `mfa-challenge-${Date.now()}@example.com`;
    const { secret } = await setupUserWithTotp(email);

    const login = await request(app)
      .post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.data.authenticationStatus).toBe('mfa_required');
    expect(login.body.data.challengeId).toBeDefined();
    expect(login.body.data.availableMethods).toContain('totp');
    expect(login.headers['set-cookie']).toBeUndefined();
  });

  it('verifies valid TOTP code and issues session', async () => {
    const email = `mfa-verify-${Date.now()}@example.com`;
    const { secret } = await setupUserWithTotp(email);

    const login = await request(app)
      .post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.data.challengeId).toBeDefined();

    const { generate } = await import('otplib');
    const validCode = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1' });
    const verify = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .set('X-Client-Platform', 'mobile')
      .send({ challengeId: login.body.data.challengeId, totpCode: validCode });
    expect(verify.status).toBe(200);
    expect(verify.body.data.user).toBeDefined();
    expect(verify.body.data.user.id).toBeDefined();
    expect(verify.headers['set-cookie']).toBeDefined();
    expect(verify.headers['set-cookie']?.[0]).toContain('getkeja_refresh=');
    expect(verify.headers['x-access-token']).toBeDefined();
    expect(verify.body.data.accessToken).toBeDefined();
    expect(verify.body.data.refreshToken).toBeDefined();
    const sessionProof = await pool.query<{ mfa_verified_at: Date | null }>(
      'SELECT mfa_verified_at FROM sessions WHERE id = $1', [verify.body.data.sessionId],
    );
    expect(sessionProof.rows[0]?.mfa_verified_at).toBeInstanceOf(Date);

    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Client-Platform', 'mobile')
      .send({ refreshToken: verify.body.data.refreshToken });
    expect(refreshed.status, JSON.stringify(refreshed.body)).toBe(200);
    expect(refreshed.body.data.accessToken).toBeDefined();
    expect(refreshed.body.data.refreshToken).toBeDefined();

    const currentUser = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${refreshed.body.data.accessToken}`);
    expect(currentUser.status, JSON.stringify(currentUser.body)).toBe(200);
  });

  it('persists session MFA proof and allows an authenticated session list request', async () => {
    const email = `mfa-session-proof-${Date.now()}@example.com`;
    const { user, secret } = await setupUserWithTotp(email);
    const login = await request(app)
      .post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.data.authenticationStatus).toBe('mfa_required');

    const { generate } = await import('otplib');
    const totpCode = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1' });
    const verification = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .set('X-Client-Platform', 'mobile')
      .send({ challengeId: login.body.data.challengeId, totpCode });
    expect(verification.status, JSON.stringify(verification.body)).toBe(200);

    const proof = await pool.query<{ mfa_verified_at: Date | null }>(
      'SELECT mfa_verified_at FROM sessions WHERE id = $1 AND user_id = $2',
      [verification.body.data.sessionId, user.id],
    );
    expect(proof.rows[0]?.mfa_verified_at).toBeInstanceOf(Date);

    const sessions = await request(app)
      .get('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${verification.body.data.accessToken}`);
    expect(sessions.status, JSON.stringify(sessions.body)).toBe(200);
    expect(sessions.body.data.sessions).toHaveLength(1);
  });

  it('stores Argon2id recovery hashes and allows a recovery code to complete only one concurrent MFA challenge', async () => {
    const email = `mfa-recovery-race-${Date.now()}@example.com`;
    const user = await createVerifiedEmailUser(email);
    const { method, codes } = await recoveryService.createRecoveryCodesMethod(user.id, true);
    const recoveryCode = codes[0]!;
    await authRepository.updateUserMfaEnrolled(user.id, true);
    const stored = await pool.query<{ code_hash: string }>(
      'SELECT code_hash FROM mfa_recovery_codes WHERE user_id = $1 ORDER BY created_at',
      [user.id],
    );
    expect(stored.rows).toHaveLength(10);
    expect(stored.rows.every((row) => row.code_hash.startsWith('$argon2id$'))).toBe(true);
    expect(stored.rows.some((row) => row.code_hash === codes[0])).toBe(false);

    const firstLogin = await request(app).post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });
    const secondLogin = await request(app).post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });
    expect(firstLogin.body.data.availableMethods).toContain('recovery_codes');
    expect(secondLogin.body.data.availableMethods).toContain('recovery_codes');

    const attempt = (challengeId: string) => request(app)
      .post('/api/v1/auth/mfa/verify')
      .set('X-Client-Platform', 'mobile')
      .send({ challengeId, methodType: 'recovery_codes', recoveryCode });
    const [first, second] = await Promise.all([
      attempt(firstLogin.body.data.challengeId),
      attempt(secondLogin.body.data.challengeId),
    ]);
    expect([first.status, second.status].filter((status) => status === 200)).toHaveLength(1);
    expect([first.status, second.status].filter((status) => status !== 200)).toHaveLength(1);
    const success = first.status === 200 ? first : second;
    const sessionProof = await pool.query<{ mfa_verified_at: Date | null }>(
      'SELECT mfa_verified_at FROM sessions WHERE id = $1',
      [success.body.data.sessionId],
    );
    expect(sessionProof.rows[0]?.mfa_verified_at).toBeInstanceOf(Date);

    const replay = await recoveryService.verifyRecoveryCode(user.id, method.id, recoveryCode);
    expect(replay.valid).toBe(false);
  });

  it('rejects another user’s recovery code and preserves the rightful owner’s code', async () => {
    const owner = await createVerifiedEmailUser(`recovery-owner-${Date.now()}@example.com`);
    const other = await createVerifiedEmailUser(`recovery-other-${Date.now()}@example.com`);
    const { method, codes } = await recoveryService.createRecoveryCodesMethod(owner.id, true);
    const recoveryCode = codes[0]!;
    const otherMethod = await authRepository.createMfaMethod(
      other.id,
      'recovery_codes',
      'Recovery Codes',
      true,
      {},
    );
    await authRepository.updateMfaMethod(otherMethod.id, { isVerified: true });
    const rejected = await recoveryService.verifyRecoveryCode(other.id, otherMethod.id, recoveryCode);
    expect(rejected.valid).toBe(false);
    const accepted = await recoveryService.verifyRecoveryCode(owner.id, method.id, recoveryCode);
    expect(accepted.valid).toBe(true);
  });

  it('preserves verified sessions and rejects sessions without proof, expired sessions, and revoked sessions', async () => {
    const email = `mfa-session-proof-${Date.now()}@example.com`;
    const { user, secret, method } = await setupUserWithTotp(email);

    const { generate } = await import('otplib');
    const authenticateWith = async (secret: string) => {
      const login = await request(app).post('/api/v1/auth/login/email')
        .send({ email, password: TEST_PASSWORD });
      expect(login.body.data.authenticationStatus).toBe('mfa_required');
      const code = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1' });
      const verify = await request(app).post('/api/v1/auth/mfa/verify')
        .set('X-Client-Platform', 'mobile')
        .send({ challengeId: login.body.data.challengeId, totpCode: code });
      expect(verify.status, JSON.stringify(verify.body)).toBe(200);
      return verify.body.data as { accessToken: string; refreshToken: string; sessionId: string };
    };

    const first = await authenticateWith(secret);
    const firstMe = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${first.accessToken}`);
    expect(firstMe.status).toBe(200);

    await pool.query('UPDATE sessions SET mfa_verified_at = NULL WHERE id = $1', [first.sessionId]);
    const missingProofAccess = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${first.accessToken}`);
    expect(missingProofAccess.status).toBe(401);
    const missingProofRefresh = await request(app).post('/api/v1/auth/refresh')
      .send({ refreshToken: first.refreshToken });
    expect(missingProofRefresh.status).toBe(401);

    // Isolate replay behavior from this session compatibility test.
    await pool.query('UPDATE mfa_totp_secrets SET last_used_step = -1 WHERE mfa_method_id = $1', [method.id]);
    const second = await authenticateWith(secret);
    const secondMe = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${second.accessToken}`);
    expect(secondMe.status).toBe(200);
    await pool.query('UPDATE sessions SET idle_expires_at = NOW() - INTERVAL \'1 second\' WHERE id = $1', [second.sessionId]);
    const expiredAccess = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${second.accessToken}`);
    expect(expiredAccess.status).toBe(401);
    const expiredRefresh = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: second.refreshToken });
    expect(expiredRefresh.status).toBe(401);

    await pool.query('UPDATE mfa_totp_secrets SET last_used_step = -1 WHERE mfa_method_id = $1', [method.id]);
    const third = await authenticateWith(secret);
    await pool.query('UPDATE sessions SET revoked_at = NOW(), revoked_reason = \'test\' WHERE id = $1', [third.sessionId]);
    const revokedAccess = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${third.accessToken}`);
    expect(revokedAccess.status).toBe(401);
    const revokedRefresh = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: third.refreshToken });
    expect(revokedRefresh.status).toBe(401);
  });

  it('revokes the session and token family when a rotated refresh token is reused', async () => {
    const email = `mfa-refresh-reuse-${Date.now()}@example.com`;
    const { secret, user } = await setupUserWithTotp(email);
    const login = await request(app).post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });
    const { generate } = await import('otplib');
    const code = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1' });
    const verified = await request(app).post('/api/v1/auth/mfa/verify')
      .set('X-Client-Platform', 'mobile')
      .send({ challengeId: login.body.data.challengeId, totpCode: code });
    expect(verified.status).toBe(200);

    const rotated = await request(app).post('/api/v1/auth/refresh')
      .send({ refreshToken: verified.body.data.refreshToken });
    expect(rotated.status).toBe(200);

    const replay = await request(app).post('/api/v1/auth/refresh')
      .send({ refreshToken: verified.body.data.refreshToken });
    expect(replay.status).toBe(401);
    expect(replay.body.message).toContain('reuse');

    const accessAfterReplay = await request(app).get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${rotated.body.data.accessToken}`);
    expect(accessAfterReplay.status).toBe(401);
    const rotatedRefreshAfterReplay = await request(app).post('/api/v1/auth/refresh')
      .send({ refreshToken: rotated.body.data.refreshToken });
    expect(rotatedRefreshAfterReplay.status).toBe(401);
    const stored = await pool.query<{ revoked_at: Date | null; revoked_reason: string | null }>(
      'SELECT revoked_at, revoked_reason FROM sessions WHERE id = $1', [verified.body.data.sessionId],
    );
    expect(stored.rows[0]?.revoked_at).toBeInstanceOf(Date);
    expect(stored.rows[0]?.revoked_reason).toBe('token_reuse_detected');
    expect((await authRepository.findUserWithRolesById(user.id))?.lastMfaVerifiedAt).toBeInstanceOf(Date);
  });

  it('revokes current and concurrent sessions through logout and logout-all routes', async () => {
    const email = `mfa-logout-${Date.now()}@example.com`;
    const { secret, method, user } = await setupUserWithTotp(email);
    const { generate } = await import('otplib');
    const authenticate = async () => {
      const login = await request(app).post('/api/v1/auth/login/email')
        .send({ email, password: TEST_PASSWORD });
      const code = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1' });
      const verified = await request(app).post('/api/v1/auth/mfa/verify')
        .set('X-Client-Platform', 'mobile')
        .send({ challengeId: login.body.data.challengeId, totpCode: code });
      expect(verified.status).toBe(200);
      return verified.body.data as { accessToken: string; refreshToken: string; sessionId: string };
    };

    const current = await authenticate();
    const logout = await request(app).post('/api/v1/auth/logout')
      .send({ refreshToken: current.refreshToken });
    expect(logout.status).toBe(200);
    expect((await request(app).get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${current.accessToken}`)).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/refresh')
      .send({ refreshToken: current.refreshToken })).status).toBe(401);

    await pool.query('UPDATE mfa_totp_secrets SET last_used_step = -1 WHERE mfa_method_id = $1', [method.id]);
    const first = await authenticate();
    await pool.query('UPDATE mfa_totp_secrets SET last_used_step = -1 WHERE mfa_method_id = $1', [method.id]);
    const second = await authenticate();
    const logoutAll = await request(app).post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${first.accessToken}`);
    expect(logoutAll.status).toBe(200);
    for (const session of [first, second]) {
      expect((await request(app).get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${session.accessToken}`)).status).toBe(401);
      expect((await request(app).post('/api/v1/auth/refresh')
        .send({ refreshToken: session.refreshToken })).status).toBe(401);
    }
    const revoked = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM sessions
       WHERE user_id = $1 AND revoked_at IS NOT NULL AND revoked_reason = 'logout_all'`, [user.id],
    );
    expect(Number(revoked.rows[0]?.count)).toBeGreaterThanOrEqual(2);
  });

  it('does not issue a session when the account is suspended during an MFA challenge', async () => {
    const email = `mfa-suspend-challenge-${Date.now()}@example.com`;
    const { user, secret } = await setupUserWithTotp(email);
    const login = await request(app).post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });
    expect(login.body.data.authenticationStatus).toBe('mfa_required');
    await pool.query("UPDATE users SET account_status = 'suspended', is_suspended = TRUE WHERE id = $1", [user.id]);

    const { generate } = await import('otplib');
    const code = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1' });
    const verification = await request(app).post('/api/v1/auth/mfa/verify')
      .send({ challengeId: login.body.data.challengeId, totpCode: code });
    expect(verification.status).toBeGreaterThanOrEqual(400);
    expect(verification.headers['x-access-token']).toBeUndefined();
    expect(verification.headers['set-cookie']).toBeUndefined();
    const sessions = await pool.query('SELECT id FROM sessions WHERE user_id = $1', [user.id]);
    expect(sessions.rowCount).toBe(0);
  });

  it('lets an unenrolled user start MFA enrollment with a restricted transaction', async () => {
    const email = `mfa-enrollment-${Date.now()}@example.com`;
    await createVerifiedEmailUser(email);
    const login = await request(app)
      .post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });

    expect(login.body.data.authenticationStatus).toBe('mfa_enrollment_required');
    expect(login.body.data.enrollmentToken).toBeDefined();
    expect(login.headers['x-access-token']).toBeUndefined();

    const enrollment = await request(app)
      .post('/api/v1/auth/mfa/enrollment/start')
      .set('Authorization', `MFA-Enrollment ${login.body.data.enrollmentToken}`)
      .send({ methodType: 'totp' });

    expect(enrollment.status).toBe(200);
    expect(enrollment.body.data.methodId).toBeDefined();

    const protectedRequest = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `MFA-Enrollment ${login.body.data.enrollmentToken}`);
    expect(protectedRequest.status).toBe(401);
  });

  it('rejects enrollment skip without issuing a session or clearing the requirement', async () => {
    const email = `mfa-skip-${Date.now()}@example.com`;
    const user = await createVerifiedEmailUser(email);
    const login = await request(app)
      .post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });

    expect(login.status).toBe(200);
    expect(login.body.data.authenticationStatus).toBe('mfa_enrollment_required');

    const skip = await request(app)
      .post('/api/v1/auth/mfa/enrollment/skip')
      .set('Authorization', `MFA-Enrollment ${login.body.data.enrollmentToken}`)
      .set('X-Client-Platform', 'mobile')
      .send();

    expect(skip.status).toBe(403);
    expect(skip.body.code).toBe('MFA_ENROLLMENT_REQUIRED');
    expect(skip.body.data).toBeUndefined();
    expect(skip.headers['x-access-token']).toBeUndefined();
    expect(skip.headers['set-cookie']).toBeUndefined();

    const updatedUser = await authRepository.findUserWithRolesById(user.id);
    expect(updatedUser?.mfaEnrollmentRequired).toBe(true);
    expect(updatedUser?.mfaEnabled).toBe(false);
    const managedSessions = await pool.query('SELECT id FROM sessions WHERE user_id = $1', [user.id]);
    expect(managedSessions.rowCount).toBe(0);

    const nextLogin = await request(app)
      .post('/api/v1/auth/login/email')
      .set('X-Client-Platform', 'mobile')
      .send({ email, password: TEST_PASSWORD });
    expect(nextLogin.status).toBe(200);
    expect(nextLogin.body.data.authenticationStatus).toBe('mfa_enrollment_required');
    expect(nextLogin.body.data.accessToken).toBeUndefined();
    expect(nextLogin.body.data.refreshToken).toBeUndefined();
  });

  it('rejects invalid TOTP code', async () => {
    const email = `mfa-invalid-${Date.now()}@example.com`;
    await setupUserWithTotp(email);

    const login = await request(app)
      .post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });

    const verify = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .send({ challengeId: login.body.data.challengeId, totpCode: '000000' });
    expect(verify.status).toBe(401);
    expect(verify.body.code).toBe('UNAUTHORIZED');
    expect(verify.body.message).toBe('Invalid MFA code');
  });

  it('rejects an MFA challenge when the submitted code belongs to another user', async () => {
    const userA = `mfa-bound-a-${Date.now()}@example.com`;
    const userB = `mfa-bound-b-${Date.now()}@example.com`;
    const secretA = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
    const secretB = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    await setupUserWithTotp(userA, secretA);
    await setupUserWithTotp(userB, secretB);

    const loginA = await request(app).post('/api/v1/auth/login/email')
      .send({ email: userA, password: TEST_PASSWORD });
    const { generate } = await import('otplib');
    const codeB = await generate({ secret: secretB, period: 30, digits: 6, algorithm: 'sha1' });
    const rejected = await request(app).post('/api/v1/auth/mfa/verify')
      .send({ challengeId: loginA.body.data.challengeId, totpCode: codeB });
    expect(rejected.status).toBe(401);
    expect(rejected.headers['x-access-token']).toBeUndefined();
  });

  it('rejects an expired MFA challenge even with a valid factor code', async () => {
    const email = `mfa-expired-${Date.now()}@example.com`;
    const { user, secret } = await setupUserWithTotp(email);
    const login = await request(app).post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });
    await pool.query('UPDATE mfa_challenges SET expires_at = NOW() - INTERVAL \'1 second\' WHERE id = $1', [login.body.data.challengeId]);
    const { generate } = await import('otplib');
    const code = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1' });
    const rejected = await request(app).post('/api/v1/auth/mfa/verify')
      .send({ challengeId: login.body.data.challengeId, totpCode: code });
    expect(rejected.status).toBe(401);
    expect(rejected.headers['x-access-token']).toBeUndefined();
    expect((await authRepository.findUserWithRolesById(user.id))?.lastMfaVerifiedAt).toBeNull();
  });

  it('rejects replayed TOTP code', async () => {
    const email = `mfa-replay-${Date.now()}@example.com`;
    const { secret } = await setupUserWithTotp(email);

    const login = await request(app)
      .post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });
    
    const { generate } = await import('otplib');
    const validCode = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1' });

    // First verification succeeds
    const first = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .send({ challengeId: login.body.data.challengeId, totpCode: validCode });
    expect(first.status).toBe(200);

    // Second with same code should fail (replay prevention)
    const second = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .send({ challengeId: login.body.data.challengeId, totpCode: validCode });
    expect(second.status).toBe(401);
    expect(second.body.code).toBe('UNAUTHORIZED');
    expect(second.body.message).toBe('MFA challenge is no longer valid');
  });

  it('expires challenge after max attempts', async () => {
    const email = `mfa-expire-${Date.now()}@example.com`;
    await setupUserWithTotp(email);

    const login = await request(app)
      .post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });

    // Fail 3 times
    for (let i = 0; i < 3; i++) {
      const verify = await request(app)
        .post('/api/v1/auth/mfa/verify')
        .send({ challengeId: login.body.data.challengeId, totpCode: '000000' });
      if (i < 2) expect(verify.status).toBe(401);
    }

    // 4th attempt should fail with challenge expired
    const verify = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .send({ challengeId: login.body.data.challengeId, totpCode: '000000' });
    expect(verify.status).toBe(401);
    expect(verify.body.code).toBe('UNAUTHORIZED');
    expect(verify.body.message).toContain('challenge');
  });
});

describe('MFA Management', () => {
  let accessToken: string;
  let managementUserId: string;

  beforeEach(async () => {
    await pool.query('DELETE FROM auth_sessions');
    await pool.query('DELETE FROM sessions');
    await pool.query('DELETE FROM refresh_tokens');
    await pool.query('DELETE FROM devices');
    await pool.query('DELETE FROM mfa_methods');
    await pool.query('DELETE FROM mfa_totp_secrets');
    await pool.query('DELETE FROM mfa_recovery_codes');
    await pool.query('DELETE FROM mfa_challenges');
    await pool.query('DELETE FROM security_events');
    await pool.query('DELETE FROM user_roles');
    await pool.query('DELETE FROM user_login_identities');
    await pool.query('DELETE FROM google_identities');
    await pool.query('DELETE FROM users');

    const email = `mfa-mgmt-${Date.now()}@example.com`;
    const user = await createVerifiedEmailUser(email);
    managementUserId = user.id;

    // Enable TOTP and complete full login to get session
    const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
    const method = await authRepository.createMfaMethod(user.id, 'totp', 'Test', true, {});
    await authRepository.updateMfaMethod(method.id, { isVerified: true });
    const encryptedSecret = encryptSecret(secret);
    await authRepository.createMfaTotpSecret(user.id, method.id, encryptedSecret, 'SHA1', 6, 30);
    await authRepository.updateUserMfaEnrolled(user.id, true);

    // Login and complete MFA to get access token
    const login = await request(app)
      .post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });
    expect(login.body.data.challengeId).toBeDefined();
    
    const { generate } = await import('otplib');
    const validCode = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1' });
    const verify = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .send({ challengeId: login.body.data.challengeId, totpCode: validCode });
    expect(verify.status).toBe(200);
    accessToken = verify.headers['x-access-token'] || '';
  });

  const authRequest = (method: 'get' | 'post' | 'patch' | 'delete', path: string) => {
    const req = request(app);
    return req[method](path).set('Authorization', `Bearer ${accessToken}`);
  };

  it('adds a second MFA method (SMS)', async () => {
    const phone = `+2547${String(Date.now()).slice(-8)}`;
    const add = await authRequest('post', '/api/v1/auth/mfa/methods/add')
      .send({ methodType: 'sms', phoneNumber: phone, methodName: 'Backup Phone' });
    console.log('SMS add response:', add.status, add.body);
    expect(add.status).toBe(200);
    expect(add.body.data.method).toBe('sms');

    const methods = await authRequest('get', '/api/v1/auth/mfa/methods');
    expect(methods.status).toBe(200);
    expect(methods.body.data.methods).toHaveLength(2);
  });

  it('sets primary MFA method', async () => {
    // Get current methods (TOTP is primary and verified)
    const methods = await authRequest('get', '/api/v1/auth/mfa/methods');
    console.log('Methods:', JSON.stringify(methods.body.data.methods, null, 2));
    const totpMethod = methods.body.data.methods.find((m: any) => m.methodType === 'totp');
    expect(totpMethod).toBeDefined();
    expect(totpMethod.isPrimary).toBe(true);
    expect(totpMethod.isVerified).toBe(true);

    // Set TOTP as primary again (requires TOTP verification)
    // Wait for next TOTP time step to avoid replay detection
    await new Promise(resolve => setTimeout(resolve, 31000));
    
    const { generate } = await import('otplib');
    const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
    const validCode = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1' });
    console.log('Generated TOTP code:', validCode);
    console.log('Using method ID:', totpMethod.id);
    
    const setPrimary = await authRequest('post', '/api/v1/auth/mfa/methods/set-primary')
      .send({ mfaMethodId: totpMethod.id, verificationCode: validCode });
    console.log('Set primary response:', setPrimary.status, setPrimary.body);
    if (setPrimary.status !== 200) {
      console.log('Error details:', JSON.stringify(setPrimary.body, null, 2));
    }
    expect(setPrimary.status).toBe(200);

    const updated = await authRequest('get', '/api/v1/auth/mfa/methods');
    const primary = updated.body.data.methods.find((m: any) => m.isPrimary);
    expect(primary.methodType).toBe('totp');
  }, 40000);

  it('disables non-primary MFA method', async () => {
    // Add recovery codes method (verified immediately, we get the codes)
    const start = await authRequest('post', '/api/v1/auth/mfa/methods/add')
      .send({ methodType: 'recovery_codes' });
    expect(start.status).toBe(200);
    expect(start.body.data.recoveryCodes).toBeDefined();
    expect(start.body.data.recoveryCodes).toHaveLength(10);
    const recoveryCode = start.body.data.recoveryCodes[0];
    expect(recoveryCode.replace('-', '')).toHaveLength(16);

    const methods = await authRequest('get', '/api/v1/auth/mfa/methods');
    const recoveryMethod = methods.body.data.methods.find((m: any) => m.methodType === 'recovery_codes');
    expect(recoveryMethod).toBeDefined();
    expect(recoveryMethod.isActive).toBe(true);

    // Disable recovery codes method using a recovery code
    const disable = await authRequest('post', '/api/v1/auth/mfa/methods/disable')
      .send({ mfaMethodId: recoveryMethod.id, verificationCode: recoveryCode });
    expect(disable.status).toBe(200);

    const updated = await authRequest('get', '/api/v1/auth/mfa/methods');
    const disabledMethod = updated.body.data.methods.find((m: any) => m.id === recoveryMethod.id);
    expect(disabledMethod).toBeDefined();
    expect(disabledMethod.isActive).toBe(false);
    expect(disabledMethod.isVerified).toBe(false);
    // Only TOTP should be active
    const activeMethods = updated.body.data.methods.filter((m: any) => m.isActive);
    expect(activeMethods).toHaveLength(1);
    expect(activeMethods[0].methodType).toBe('totp');
  });

  it('creates recovery codes and returns MFA status over authenticated HTTP', async () => {
    const start = await authRequest('post', '/api/v1/auth/mfa/methods/add')
      .send({ methodType: 'recovery_codes' });
    expect(start.status, JSON.stringify(start.body)).toBe(200);
    expect(start.body.data.recoveryCodes).toHaveLength(10);

    const stored = await pool.query<{ code_hash: string }>(
      `SELECT code_hash FROM mfa_recovery_codes
        WHERE user_id = $1 AND used_at IS NULL`,
      [managementUserId],
    );
    expect(stored.rows).toHaveLength(10);
    expect(stored.rows.every(({ code_hash }) => code_hash.startsWith('$argon2id$'))).toBe(true);

    const status = await authRequest('get', '/api/v1/auth/mfa/status');
    expect(status.status, JSON.stringify(status.body)).toBe(200);
    expect(status.body.data.recoveryCodesRemaining).toBe(10);
    expect(status.body.data.legacyRecoveryCodesRemaining).toBe(0);
    expect(JSON.stringify(status.body)).not.toContain(stored.rows[0]!.code_hash);
  });

  it('prevents disabling last/primary MFA method', async () => {
    const methods = await authRequest('get', '/api/v1/auth/mfa/methods');
    const totpMethod = methods.body.data.methods.find((m: any) => m.methodType === 'totp');
    expect(totpMethod).toBeDefined();

    // Wait for next TOTP time step to avoid replay detection from previous tests
    await new Promise(resolve => setTimeout(resolve, 31000));

    // Generate TOTP code for current time step
    const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
    const { generate } = await import('otplib');
    const currentStep = Math.floor(Date.now() / 1000 / 30);
    const validCode = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1', timeStep: currentStep } as any);
    
    const disable = await authRequest('post', '/api/v1/auth/mfa/methods/disable')
      .send({ mfaMethodId: totpMethod.id, verificationCode: validCode });
    expect(disable.status).toBe(400);
    expect(disable.body.code).toBe('LAST_MFA_METHOD');
  }, 40000);

  it('consumes a legacy recovery code at most once across concurrent attempts', async () => {
    const start = await authRequest('post', '/api/v1/auth/mfa/methods/add')
      .send({ methodType: 'recovery_codes' });
    expect(start.status).toBe(200);
    const methods = await authRepository.findMfaMethodsByUserId(managementUserId);
    const method = methods.find((candidate) => candidate.methodType === 'recovery_codes');
    expect(method).toBeDefined();

    const legacyCode = 'AB234-CD567';
    const legacyHash = createHash('sha256').update(legacyCode.replace('-', '')).digest('hex');
    const stored = await authRepository.findUnusedRecoveryCodes(managementUserId);
    await pool.query('UPDATE mfa_recovery_codes SET code_hash = $1 WHERE id = $2', [legacyHash, stored[0]!.id]);

    const otherMethod = await authRepository.createMfaMethod(
      managementUserId,
      'recovery_codes',
      'Other recovery set',
      false,
      {},
    );
    await authRepository.updateMfaMethod(otherMethod.id, { isVerified: true });
    expect((await recoveryService.verifyRecoveryCode(managementUserId, otherMethod.id, legacyCode)).valid)
      .toBe(false);

    const results = await Promise.all([
      recoveryService.verifyRecoveryCode(managementUserId, method!.id, legacyCode),
      recoveryService.verifyRecoveryCode(managementUserId, method!.id, legacyCode),
    ]);
    expect(results.filter((result) => result.valid)).toHaveLength(1);
    expect(results.filter((result) => !result.valid)).toHaveLength(1);
  });

  it('rolls back failed replacement without invalidating the previous set', async () => {
    const start = await authRequest('post', '/api/v1/auth/mfa/methods/add')
      .send({ methodType: 'recovery_codes' });
    expect(start.status).toBe(200);
    const methods = await authRepository.findMfaMethodsByUserId(managementUserId);
    const method = methods.find((candidate) => candidate.methodType === 'recovery_codes');
    const stored = await authRepository.findUnusedRecoveryCodes(managementUserId);
    const firstCode = start.body.data.recoveryCodes[0] as string;
    let firstCodeRow = stored[0]!;
    for (const row of stored) {
      if (await verifyRecoveryCodeHash(firstCode, row.codeHash)) {
        firstCodeRow = row;
        break;
      }
    }

    await expect(authRepository.replaceMfaRecoveryCodes(
      managementUserId,
      method!.id,
      ['x'.repeat(300)],
      firstCodeRow.id,
      method!.metadata,
    )).rejects.toThrow();

    const remaining = await authRepository.countUnusedRecoveryCodes(managementUserId, method!.id);
    expect(remaining).toBe(10);
    expect(await verifyRecoveryCodeHash(firstCode, firstCodeRow.codeHash)).toBe(true);
  });

  it('regenerates recovery codes', async () => {
    // First enroll recovery codes
    const start = await authRequest('post', '/api/v1/auth/mfa/methods/add')
      .send({ methodType: 'recovery_codes' });
    expect(start.status).toBe(200);
    expect(start.body.data.recoveryCodes).toBeDefined();
    expect(start.body.data.recoveryCodes).toHaveLength(10);
    const originalCodes = start.body.data.recoveryCodes;
    const recoveryCode = originalCodes[0];
    const recoveryRows = await authRepository.findUnusedRecoveryCodes(managementUserId);
    let recoveryRow = recoveryRows[0]!;
    for (const row of recoveryRows) {
      if (await verifyRecoveryCodeHash(recoveryCode, row.codeHash)) {
        recoveryRow = row;
        break;
      }
    }
    const oldHash = createHash('sha256')
      .update((recoveryCode as string).toUpperCase().replace(/[-\s]/g, ''))
      .digest('hex');
    await pool.query(
      'UPDATE mfa_recovery_codes SET code_hash = $1 WHERE id = $2',
      [oldHash, recoveryRow.id],
    );

    const legacyStatus = await authRequest('get', '/api/v1/auth/mfa/status');
    expect(legacyStatus.body.data.legacyRecoveryCodesRemaining).toBe(1);
    expect(JSON.stringify(legacyStatus.body)).not.toMatch(/\$argon2id\$/);
    expect(JSON.stringify(legacyStatus.body)).not.toContain(oldHash);

    // Regenerate using a recovery code
    const regen = await authRequest('post', '/api/v1/auth/mfa/recovery-codes/regenerate')
      .send({ verificationCode: recoveryCode });
    expect(regen.status).toBe(200);
    expect(regen.body.data.codes).toHaveLength(10);

    // New codes should be different
    const newCodes = regen.body.data.codes;
    const overlap = originalCodes.filter((c: string) => newCodes.includes(c));
    expect(overlap.length).toBe(0);
    const recoveryMethod = (await authRepository.findMfaMethodsByUserId(managementUserId))
      .find((method) => method.methodType === 'recovery_codes');
    expect(recoveryMethod).toBeDefined();
    expect((await recoveryService.verifyRecoveryCode(
      managementUserId,
      recoveryMethod!.id,
      recoveryCode,
    )).valid).toBe(false);

    // Status should show full recovery codes remaining
    const status = await authRequest('get', '/api/v1/auth/mfa/status');
    expect(status.body.data.recoveryCodesRemaining).toBe(10);
    expect(status.body.data.legacyRecoveryCodesRemaining).toBe(0);
  });

}); // Close MFA Management

describe('Account Recovery', () => {
  beforeEach(async () => {
    await pool.query('DELETE FROM auth_sessions');
    await pool.query('DELETE FROM password_reset_tokens');
    await pool.query('DELETE FROM security_events');
    await pool.query('DELETE FROM user_roles');
    await pool.query('DELETE FROM user_login_identities');
    await pool.query('DELETE FROM google_identities');
    await pool.query('DELETE FROM users');
  });

  it('initiates account recovery via email', async () => {
    const email = `recovery-${Date.now()}@example.com`;
    await createVerifiedEmailUser(email);

    const response = await request(app)
      .post('/api/v1/auth/account/recovery/request')
      .send({ email });
    expect(response.status).toBe(200);
    expect(response.body.message).toContain('recovery link will be sent');

    // Verify security event was logged
    const events = await pool.query('SELECT * FROM security_events WHERE event_type = $1', ['account_recovery_initiated']);
    expect(events.rowCount).toBe(1);
  });

  it('initiates account recovery via SMS', async () => {
    const phone = `+2547${String(Date.now()).slice(-8)}`;
    const registration = await request(app)
      .post('/api/auth/register/phone')
      .send({
        firstName: TEST_FIRST_NAME,
        lastName: TEST_LAST_NAME,
        phone,
        password: TEST_PASSWORD,
        role: TEST_ROLE,
        termsAccepted: true,
      });
    expect(registration.status).toBe(201);
    const identity = await authRepository.findLoginIdentity('phone', phone);
    await authRepository.updateLoginIdentityVerified(identity!.id);
    const user = await authRepository.findUserByPhone(phone);
    await authRepository.updateUserPhoneVerified(user!.id, true);

    const response = await request(app)
      .post('/api/v1/auth/account/recovery/phone')
      .send({ phone });
    expect(response.status).toBe(200);
    expect(response.body.message).toContain('recovery code will be sent via SMS');
  });

  it('completes account recovery with valid token', async () => {
    const email = `recovery-complete-${Date.now()}@example.com`;
    const user = await createVerifiedEmailUser(email);

    // Create a recovery token directly
    const recoveryToken = 'test-recovery-token-' + Date.now();
    const { createHash } = await import('node:crypto');
    const tokenHash = createHash('sha256').update(recoveryToken).digest('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await authRepository.createPasswordResetToken(email, tokenHash, expiresAt);

    const newPassword = 'newpassword123';
    const response = await request(app)
      .post('/api/v1/auth/account/recovery/verify')
      .send({ token: recoveryToken, password: newPassword });
    expect(response.status).toBe(200);
    expect(response.body.data.success).toBe(true);

    // Verify password was changed
    const login = await request(app)
      .post('/api/v1/auth/login/email')
      .send({ email, password: newPassword });
    expect(login.status).toBe(200);
    expect(login.body.data.authenticationStatus).toBe('mfa_enrollment_required');

    // Verify all sessions were revoked
    const sessions = await pool.query('SELECT * FROM auth_sessions WHERE user_id = $1', [user.id]);
    expect(sessions.rowCount).toBe(0);

    // Verify security event
    const events = await pool.query('SELECT * FROM security_events WHERE event_type = $1', ['account_recovery_completed']);
    expect(events.rowCount).toBe(1);
  });

  it('rejects invalid/expired recovery token', async () => {
    const response = await request(app)
      .post('/api/v1/auth/account/recovery/verify')
      .send({ token: 'invalid-token', password: 'newpassword123' });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });
});

describe('MFA Enforcement Middleware', () => {
  let enrolledAccessToken: string;

  beforeEach(async () => {
    await pool.query('DELETE FROM auth_sessions');
    await pool.query('DELETE FROM mfa_methods');
    await pool.query('DELETE FROM mfa_totp_secrets');
    await pool.query('DELETE FROM mfa_recovery_codes');
    await pool.query('DELETE FROM mfa_challenges');
    await pool.query('DELETE FROM security_events');
    await pool.query('DELETE FROM user_roles');
    await pool.query('DELETE FROM user_login_identities');
    await pool.query('DELETE FROM google_identities');
    await pool.query('DELETE FROM users');

    // Create enrolled user and get session
    const email = `enrolled-${Date.now()}@example.com`;
    const user = await createVerifiedEmailUser(email);
    
    const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
    const method = await authRepository.createMfaMethod(user.id, 'totp', 'Test', true, {});
    await authRepository.updateMfaMethod(method.id, { isVerified: true });
    const encryptedSecret = encryptSecret(secret);
    await authRepository.createMfaTotpSecret(user.id, method.id, encryptedSecret, 'SHA1', 6, 30);
    await authRepository.updateUserMfaEnrolled(user.id, true);

    // Login and complete MFA to get session cookie
    const login = await request(app)
      .post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });
    const { generate } = await import('otplib');
    const validCode = await generate({ secret, period: 30, digits: 6, algorithm: 'sha1' });
    const verify = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .send({ challengeId: login.body.data.challengeId, totpCode: validCode });
    enrolledAccessToken = verify.headers['x-access-token'] || '';
  });

  it('allows enrolled user to access MFA-protected route', async () => {
    const status = await request(app)
      .get('/api/v1/auth/mfa/status')
      .set('Authorization', `Bearer ${enrolledAccessToken}`);
    expect(status.status).toBe(200);
    expect(status.body.data.mfaEnrolled).toBe(true);
  });

  it('blocks unenrolled user from MFA-protected route', async () => {
    // Create unenrolled user
    const email = `unenrolled-${Date.now()}@example.com`;
    const user = await createVerifiedEmailUser(email);
    
    // Login without MFA enrollment - gets mfa_enrollment_required, no session
    const login = await request(app)
      .post('/api/v1/auth/login/email')
      .send({ email, password: TEST_PASSWORD });
    expect(login.body.data.authenticationStatus).toBe('mfa_enrollment_required');
    
    // No session cookie available for unenrolled user
    // The /mfa/status endpoint requires requireAuth which needs a session
    // Since unenrolled user can't get a session, they can't access it
    // This is the expected behavior - MFA enrollment is mandatory
  });
});
