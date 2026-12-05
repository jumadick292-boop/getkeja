import { describe, expect, it } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { EnvValidationError, loadEnv } from './env.js';

function makeRsaPair() {
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return {
    privateKey: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    publicKey: pair.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
  };
}

const validEnv = {
  NODE_ENV: 'test',
  PORT: '4000',
  DATABASE_URL: 'postgres://getkeja:secret@localhost:5432/getkeja',
  DB_POOL_MAX: '10',
  COOKIE_SECRET: 'a'.repeat(32),
  CSRF_SECRET: 'b'.repeat(32),
  LOG_LEVEL: 'debug',
};

const productionGoogle = {
  GOOGLE_CLIENT_ID: 'web-client.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'test-google-server-secret',
  GOOGLE_REDIRECT_URI: 'https://api.getkeja.com/api/v1/auth/google/callback',
};

describe('loadEnv', () => {
  it('parses and coerces valid values', () => {
    const env = loadEnv(validEnv);

    expect(env.PORT).toBe(4000);
    expect(env.DB_POOL_MAX).toBe(10);
    expect(env.NODE_ENV).toBe('test');
    expect(env.TRUST_PROXY).toBe(false);
  });

  it('applies defaults for optional values', () => {
    const env = loadEnv({
      DATABASE_URL: validEnv.DATABASE_URL,
      COOKIE_SECRET: validEnv.COOKIE_SECRET,
      CSRF_SECRET: validEnv.CSRF_SECRET,
    });

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(4000);
    expect(env.DB_POOL_MAX).toBe(20);
    expect(env.LOG_LEVEL).toBe('info');
  });

  it('enables trust proxy only when asked', () => {
    expect(loadEnv({ ...validEnv, TRUST_PROXY: 'true' }).TRUST_PROXY).toBe(true);
    expect(loadEnv({ ...validEnv, TRUST_PROXY: 'false' }).TRUST_PROXY).toBe(false);
  });

  it('rejects a missing database url', () => {
    expect(() => loadEnv({ ...validEnv, DATABASE_URL: '' })).toThrow(
      EnvValidationError,
    );
  });

  it('rejects secrets shorter than 32 characters', () => {
    expect(() => loadEnv({ ...validEnv, COOKIE_SECRET: 'too-short' })).toThrow(
      /COOKIE_SECRET/,
    );
  });

  it('rejects an invalid port', () => {
    expect(() => loadEnv({ ...validEnv, PORT: '70000' })).toThrow(/PORT/);
  });

  it('allows the server to start with incomplete optional Cloudinary credentials', () => {
    const env = loadEnv({
      ...validEnv,
      CLOUDINARY_CLOUD_NAME: 'getkeja',
    });

    expect(env.CLOUDINARY_CLOUD_NAME).toBe('getkeja');
    expect(env.CLOUDINARY_API_KEY).toBeUndefined();
    expect(env.CLOUDINARY_API_SECRET).toBeUndefined();
  });

  it('accepts a complete Cloudinary configuration', () => {
    const env = loadEnv({
      ...validEnv,
      CLOUDINARY_CLOUD_NAME: 'getkeja',
      CLOUDINARY_API_KEY: 'cloudinary-key',
      CLOUDINARY_API_SECRET: 'cloudinary-secret',
    });

    expect(env.CLOUDINARY_CLOUD_NAME).toBe('getkeja');
  });

  it('requires both persistent JWT keys in production', () => {
    const productionEnv = { ...validEnv, ...productionGoogle, NODE_ENV: 'production' };
    expect(() => loadEnv(productionEnv)).toThrow(/JWT_PRIVATE_KEY/);
    const pair = makeRsaPair();
    expect(() => loadEnv({ ...productionEnv, JWT_PRIVATE_KEY: pair.privateKey })).toThrow(/JWT_PUBLIC_KEY/);
    expect(() => loadEnv({ ...productionEnv, JWT_PUBLIC_KEY: pair.publicKey })).toThrow(/JWT_PRIVATE_KEY/);
  });

  it('requires a real production email provider and blocks insecure link configuration', () => {
    const pair = makeRsaPair();
    const productionDefaults = {
      ...validEnv,
      NODE_ENV: 'production',
      ...productionGoogle,
      JWT_PRIVATE_KEY: pair.privateKey,
      JWT_PUBLIC_KEY: pair.publicKey,
      EMAIL_BASE_URL: 'https://app.getkeja.com',
    };
    expect(() => loadEnv(productionDefaults)).toThrow(/EMAIL_PROVIDER/);

    const production = {
      ...validEnv,
      NODE_ENV: 'production',
      ...productionGoogle,
      JWT_PRIVATE_KEY: pair.privateKey,
      JWT_PUBLIC_KEY: pair.publicKey,
      EMAIL_PROVIDER: 'sendgrid',
      EMAIL_FROM_ADDRESS: 'noreply@getkeja.com',
      EMAIL_BASE_URL: 'https://app.getkeja.com',
      SMS_PROVIDER: 'disabled',
    };
    expect(() => loadEnv(production)).toThrow(/SENDGRID_API_KEY/);
    expect(() => loadEnv({ ...production, SENDGRID_API_KEY: 'test-sendgrid-secret', EMAIL_FROM_ADDRESS: undefined }))
      .toThrow(/EMAIL_FROM_ADDRESS/);
    expect(() => loadEnv({ ...production, SENDGRID_API_KEY: 'test-sendgrid-secret', EMAIL_BASE_URL: 'http://localhost:3000' }))
      .toThrow(/EMAIL_BASE_URL/);
    expect(loadEnv({ ...production, SENDGRID_API_KEY: 'test-sendgrid-secret' }).SMS_PROVIDER).toBe('disabled');
  });

  it('rejects development, unimplemented SES, and incomplete SMS production providers', () => {
    const pair = makeRsaPair();
    const production = {
      ...validEnv,
      NODE_ENV: 'production',
      ...productionGoogle,
      JWT_PRIVATE_KEY: pair.privateKey,
      JWT_PUBLIC_KEY: pair.publicKey,
      EMAIL_BASE_URL: 'https://app.getkeja.com',
      EMAIL_FROM_ADDRESS: 'noreply@getkeja.com',
      SENDGRID_API_KEY: 'test-sendgrid-secret',
      EMAIL_PROVIDER: 'sendgrid',
      SMS_PROVIDER: 'twilio',
    };
    expect(() => loadEnv({ ...production, EMAIL_PROVIDER: 'development' })).toThrow(/EMAIL_PROVIDER/);
    expect(() => loadEnv({ ...production, EMAIL_PROVIDER: 'ses' })).toThrow(/not implemented/);
    expect(() => loadEnv(production)).toThrow(/TWILIO_ACCOUNT_SID/);
    expect(loadEnv({
      ...production,
      TWILIO_ACCOUNT_SID: 'AC' + 'a'.repeat(32),
      TWILIO_AUTH_TOKEN: 'twilio-test-secret',
      TWILIO_FROM_NUMBER: '+254700000000',
    }).SMS_PROVIDER).toBe('twilio');
  });

  it('requires a production Africa\'s Talking username and sender', () => {
    const pair = makeRsaPair();
    const production = {
      ...validEnv,
      NODE_ENV: 'production',
      ...productionGoogle,
      JWT_PRIVATE_KEY: pair.privateKey,
      JWT_PUBLIC_KEY: pair.publicKey,
      EMAIL_PROVIDER: 'sendgrid',
      EMAIL_FROM_ADDRESS: 'noreply@getkeja.com',
      SENDGRID_API_KEY: 'test-sendgrid-secret',
      EMAIL_BASE_URL: 'https://app.getkeja.com',
      SMS_PROVIDER: 'africastalking',
      AFRICASTALKING_API_KEY: 'test-africastalking-secret',
      AFRICASTALKING_USERNAME: 'sandbox',
    };
    expect(() => loadEnv(production)).toThrow(/AFRICASTALKING_USERNAME/);
    expect(loadEnv({
      ...production,
      AFRICASTALKING_USERNAME: 'getkeja',
      AFRICASTALKING_FROM_NUMBER: 'GETKEJA',
    }).SMS_PROVIDER).toBe('africastalking');
    try {
      loadEnv(production);
    } catch (error) {
      expect(String(error)).not.toContain('test-africastalking-secret');
    }
  });

  it('rejects malformed Mailgun domains and invalid production sender configuration', () => {
    const pair = makeRsaPair();
    const production = {
      ...validEnv,
      NODE_ENV: 'production',
      JWT_PRIVATE_KEY: pair.privateKey,
      JWT_PUBLIC_KEY: pair.publicKey,
      EMAIL_PROVIDER: 'mailgun',
      EMAIL_FROM_ADDRESS: 'noreply@getkeja.com',
      MAILGUN_API_KEY: 'test-mailgun-secret',
      MAILGUN_DOMAIN: 'https://not-a-domain.invalid/path',
      EMAIL_BASE_URL: 'https://app.getkeja.com',
      SMS_PROVIDER: 'twilio',
      TWILIO_ACCOUNT_SID: 'malformed-sid',
      TWILIO_AUTH_TOKEN: 'test-twilio-secret',
      TWILIO_FROM_NUMBER: 'bad sender value',
    };
    expect(() => loadEnv(production)).toThrow(/MAILGUN_DOMAIN/);
    try {
      loadEnv(production);
    } catch (error) {
      expect(String(error)).toContain('TWILIO_ACCOUNT_SID');
      expect(String(error)).toContain('TWILIO_FROM_NUMBER');
      expect(String(error)).not.toContain('test-mailgun-secret');
      expect(String(error)).not.toContain('test-twilio-secret');
    }
  });

  it('rejects invalid, weak, and mismatched JWT PEM keys without exposing key contents', () => {
    const productionEnv = { ...validEnv, ...productionGoogle, NODE_ENV: 'production' };
    const pair = makeRsaPair();
    const other = makeRsaPair();
    const invalidPrivate = `-----BEGIN PRIVATE KEY-----\n${'SECRET-MATERIAL-'.repeat(8)}\n-----END PRIVATE KEY-----`;
    expect(() => loadEnv({ ...productionEnv, JWT_PRIVATE_KEY: invalidPrivate, JWT_PUBLIC_KEY: pair.publicKey }))
      .toThrow(/JWT_PRIVATE_KEY/);
    const invalidPublic = `-----BEGIN PUBLIC KEY-----\n${'PUBLIC-MATERIAL-'.repeat(8)}\n-----END PUBLIC KEY-----`;
    expect(() => loadEnv({ ...productionEnv, JWT_PRIVATE_KEY: pair.privateKey, JWT_PUBLIC_KEY: invalidPublic }))
      .toThrow(/JWT_PRIVATE_KEY/);
    try {
      loadEnv({ ...productionEnv, JWT_PRIVATE_KEY: invalidPrivate, JWT_PUBLIC_KEY: pair.publicKey });
    } catch (error) {
      expect(String(error)).not.toContain('SECRET-MATERIAL');
    }
    expect(() => loadEnv({ ...productionEnv, JWT_PRIVATE_KEY: pair.privateKey, JWT_PUBLIC_KEY: other.publicKey }))
      .toThrow(/do not match/);

    const weak = generateKeyPairSync('rsa', { modulusLength: 1024 });
    expect(() => loadEnv({ ...productionEnv,
      JWT_PRIVATE_KEY: weak.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
      JWT_PUBLIC_KEY: weak.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    })).toThrow(/2048-bit/);
  });

  it('normalizes escaped PEM newlines and keeps development keys optional as a pair', () => {
    const pair = makeRsaPair();
    const escapedPrivate = pair.privateKey.replace(/\n/g, '\\n');
    const escapedPublic = pair.publicKey.replace(/\n/g, '\\n');
    expect(loadEnv({
      ...validEnv,
      NODE_ENV: 'production',
      ...productionGoogle,
      JWT_PRIVATE_KEY: escapedPrivate,
      JWT_PUBLIC_KEY: escapedPublic,
      EMAIL_PROVIDER: 'sendgrid',
      EMAIL_FROM_ADDRESS: 'noreply@getkeja.com',
      SENDGRID_API_KEY: 'test-sendgrid-secret',
      EMAIL_BASE_URL: 'https://app.getkeja.com',
      SMS_PROVIDER: 'disabled',
    }).JWT_PRIVATE_KEY)
      .toContain('\n');
    expect(() => loadEnv({ ...validEnv, JWT_PRIVATE_KEY: pair.privateKey })).toThrow(/complete pair/);
    expect(loadEnv(validEnv).JWT_PRIVATE_KEY).toBeUndefined();
  });

  it('requires complete HTTPS Google OAuth configuration in production', () => {
    const pair = makeRsaPair();
    const production = {
      ...validEnv,
      NODE_ENV: 'production',
      JWT_PRIVATE_KEY: pair.privateKey,
      JWT_PUBLIC_KEY: pair.publicKey,
      EMAIL_PROVIDER: 'sendgrid',
      SENDGRID_API_KEY: 'test-sendgrid-secret',
      EMAIL_FROM_ADDRESS: 'noreply@getkeja.com',
      EMAIL_BASE_URL: 'https://app.getkeja.com',
      SMS_PROVIDER: 'disabled',
      GOOGLE_CLIENT_ID: 'web-client.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'server-secret',
      GOOGLE_REDIRECT_URI: 'https://api.getkeja.com/api/v1/auth/google/callback',
    };

    expect(() => loadEnv({ ...production, GOOGLE_CLIENT_ID: undefined })).toThrow(/GOOGLE_CLIENT_ID/);
    expect(() => loadEnv({ ...production, GOOGLE_CLIENT_SECRET: undefined })).toThrow(/GOOGLE_CLIENT_SECRET/);
    expect(() => loadEnv({ ...production, GOOGLE_REDIRECT_URI: undefined })).toThrow(/GOOGLE_REDIRECT_URI/);
    expect(() => loadEnv({ ...production, GOOGLE_REDIRECT_URI: 'http://api.getkeja.com/callback' })).toThrow(/GOOGLE_REDIRECT_URI/);
    expect(() => loadEnv({ ...production, GOOGLE_ALLOWED_CLIENT_IDS: 'android-client,,web-client' })).toThrow(/GOOGLE_ALLOWED_CLIENT_IDS/);
    expect(loadEnv(production).GOOGLE_CLIENT_ID).toBe(production.GOOGLE_CLIENT_ID);
    try {
      loadEnv({ ...production, GOOGLE_REDIRECT_URI: 'http://api.getkeja.com/callback' });
    } catch (error) {
      expect(String(error)).not.toContain(production.GOOGLE_CLIENT_SECRET);
    }
  });
});
