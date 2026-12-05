import { beforeEach, describe, expect, it, vi } from 'vitest';

const googleMocks = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));

vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    verifyIdToken = googleMocks.verifyIdToken;
  },
}));

import { createGoogleOAuthProvider } from './google.js';

const validPayload = {
  iss: 'https://accounts.google.com',
  sub: 'google-subject-1',
  aud: 'web-client.apps.googleusercontent.com',
  azp: 'web-client.apps.googleusercontent.com',
  exp: Math.floor(Date.now() / 1000) + 3600,
  email: 'person@example.com',
  email_verified: true,
};

describe('Google OAuth token verification', () => {
  const provider = createGoogleOAuthProvider({
    clientId: 'web-client.apps.googleusercontent.com',
    clientSecret: 'test-server-secret',
    redirectUri: 'https://api.example.com/api/v1/auth/google/callback',
    allowedClientIds: [' ios-client.apps.googleusercontent.com '],
  });

  beforeEach(() => {
    googleMocks.verifyIdToken.mockReset();
    googleMocks.verifyIdToken.mockResolvedValue({ getPayload: () => ({ ...validPayload }) });
  });

  it('delegates signature, expiry, and audience verification to google-auth-library', async () => {
    const payload = await provider.verifyIdToken('provider-issued-token');
    expect(googleMocks.verifyIdToken).toHaveBeenCalledWith({
      idToken: 'provider-issued-token',
      audience: ['web-client.apps.googleusercontent.com', 'ios-client.apps.googleusercontent.com'],
    });
    expect(payload.sub).toBe('google-subject-1');
    expect(payload.email_verified).toBe(true);
  });

  it.each([
    ['invalid signature', new Error('Invalid token signature')],
    ['expired token', new Error('Token used too late')],
    ['wrong audience', new Error('Wrong recipient')],
  ])('rejects library verification failure: %s', async (_label, error) => {
    googleMocks.verifyIdToken.mockRejectedValue(error);
    await expect(provider.verifyIdToken('untrusted-token')).rejects.toThrow(error);
  });

  it.each([
    ['wrong issuer', { iss: 'https://attacker.example' }],
    ['missing subject', { sub: '' }],
    ['missing email', { email: '' }],
    ['unapproved audience', { aud: 'other-client.apps.googleusercontent.com' }],
    ['unapproved authorized party', { azp: 'other-client.apps.googleusercontent.com' }],
    ['multiple audiences without authorized party', { aud: ['web-client.apps.googleusercontent.com', 'other'], azp: undefined }],
  ])('rejects token claims with %s', async (_label, override) => {
    googleMocks.verifyIdToken.mockResolvedValue({
      getPayload: () => ({ ...validPayload, ...override }),
    });
    await expect(provider.verifyIdToken('verified-by-library-token')).rejects.toThrow('Invalid Google ID token');
  });

  it('preserves unverified email status for the account policy to reject', async () => {
    googleMocks.verifyIdToken.mockResolvedValue({
      getPayload: () => ({ ...validPayload, email_verified: false }),
    });
    await expect(provider.verifyIdToken('provider-token')).resolves.toMatchObject({ email_verified: false });
  });
});
