import { generateKeyPairSync } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

function makeRsaPair() {
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return {
    privateKey: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    publicKey: pair.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
  };
}

const baseEnv = {
  ...process.env,
  DATABASE_URL: 'postgres://test:test@localhost:5432/test',
  COOKIE_SECRET: 'c'.repeat(40),
  CSRF_SECRET: 'd'.repeat(40),
};

const validProductionEnv = {
  ...baseEnv,
  NODE_ENV: 'production',
  GOOGLE_REDIRECT_URI: 'https://auth.example.test/callback',
  EMAIL_PROVIDER: 'sendgrid',
  SENDGRID_API_KEY: 'test-sendgrid-key',
  EMAIL_BASE_URL: 'https://app.example.test',
  SMS_PROVIDER: 'disabled',
};

function runProcess(code: string, env: NodeJS.ProcessEnv, input?: string): string {
  return execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], {
    cwd: process.cwd(),
    env,
    input,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: 20_000,
  }).trim();
}

describe('JWT key persistence', () => {
  it('issues access and refresh tokens in one production process and verifies them in another', () => {
    const pair = makeRsaPair();
    const common = {
      ...validProductionEnv,
      JWT_PRIVATE_KEY: pair.privateKey,
      JWT_PUBLIC_KEY: pair.publicKey,
      JWT_ISSUER: 'getkeja-test-issuer',
      JWT_AUDIENCE: 'getkeja-test-api',
    };
    const issue = `
      import { createAccessToken, createRefreshToken } from './src/modules/auth/jwt.service.ts';
      const access = await createAccessToken('user-123', 'session-456');
      const refresh = await createRefreshToken('user-123', 'session-456', 'family-789');
      process.stdout.write(JSON.stringify({ access: access.token, refresh: refresh.token }));
    `;
    const tokens = JSON.parse(runProcess(issue, common)) as { access: string; refresh: string };
    const verify = `
      import { verifyAccessToken, verifyRefreshToken } from './src/modules/auth/jwt.service.ts';
      let input = ''; for await (const chunk of process.stdin) input += chunk;
      const tokens = JSON.parse(input);
      const access = await verifyAccessToken(tokens.access);
      const refresh = await verifyRefreshToken(tokens.refresh);
      process.stdout.write(JSON.stringify({ access, refresh }));
    `;
    const result = JSON.parse(runProcess(verify, common, JSON.stringify(tokens))) as {
      access: Record<string, unknown> | null;
      refresh: Record<string, unknown> | null;
    };
    expect(result.access).toMatchObject({ sub: 'user-123', sid: 'session-456', iss: 'getkeja-test-issuer', aud: 'getkeja-test-api', type: 'access' });
    expect(result.access?.jti).toEqual(expect.any(String));
    expect(result.refresh).toMatchObject({ sub: 'user-123', sid: 'session-456', fid: 'family-789', iss: 'getkeja-test-issuer', aud: 'getkeja-test-api', type: 'refresh' });
    expect(result.refresh?.jti).toEqual(expect.any(String));
  });

  it('rejects tokens when the verifier is configured with a different pair', () => {
    const pairA = makeRsaPair();
    const pairB = makeRsaPair();
    const shared = { ...validProductionEnv, JWT_ISSUER: 'issuer', JWT_AUDIENCE: 'audience' };
    const issued = JSON.parse(runProcess(`
      import { createAccessToken } from './src/modules/auth/jwt.service.ts';
      process.stdout.write(JSON.stringify(await createAccessToken('user', 'session')));
    `, { ...shared, JWT_PRIVATE_KEY: pairA.privateKey, JWT_PUBLIC_KEY: pairA.publicKey })) as { token: string };
    const verified = runProcess(`
      import { verifyAccessToken } from './src/modules/auth/jwt.service.ts';
      let input = ''; for await (const chunk of process.stdin) input += chunk;
      process.stdout.write(String(await verifyAccessToken(JSON.parse(input).token)));
    `, { ...shared, JWT_PRIVATE_KEY: pairB.privateKey, JWT_PUBLIC_KEY: pairB.publicKey }, JSON.stringify(issued));
    expect(verified).toBe('null');
  });

  it('generates ephemeral keys in development but refuses missing production keys', () => {
    const create = `
      import { createAccessToken, verifyAccessToken } from './src/modules/auth/jwt.service.ts';
      const issued = await createAccessToken('local-user', 'local-session');
      process.stdout.write(String(Boolean(await verifyAccessToken(issued.token))));
    `;
    expect(runProcess(create, { ...baseEnv, NODE_ENV: 'development' })).toBe('true');
    const production = `
      import { createAccessToken } from './src/modules/auth/jwt.service.ts';
      try { await createAccessToken('user', 'session'); process.stdout.write('unexpected-success'); }
      catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        process.stdout.write(message.includes('JWT_PRIVATE_KEY and JWT_PUBLIC_KEY are required in production')
          ? 'rejected' : 'unexpected-rejection');
      }
    `;
    const productionWithoutKeys: NodeJS.ProcessEnv = { ...validProductionEnv };
    delete productionWithoutKeys.JWT_PRIVATE_KEY;
    delete productionWithoutKeys.JWT_PUBLIC_KEY;
    expect(runProcess(production, productionWithoutKeys)).toBe('rejected');
  });
});
