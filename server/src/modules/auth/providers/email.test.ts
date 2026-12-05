import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmailProvider } from './email.js';

const config = {
  fromAddress: 'security@getkeja.test',
  fromName: 'GetKeja Security',
  baseUrl: 'https://app.getkeja.test',
};

describe('email provider delivery', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('EMAIL_PROVIDER', 'sendgrid');
    vi.stubEnv('SENDGRID_API_KEY', 'mock-secret');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sends the intended recipient, template content, and sender through the provider mock', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer mock-secret');
      const body = JSON.parse(String(init?.body)) as {
        personalizations: Array<{ to: Array<{ email: string }>; subject: string }>;
        from: { email: string; name: string };
        content: Array<{ value: string }>;
      };
      expect(body.personalizations[0]?.to[0]?.email).toBe('user@example.test');
      expect(body.personalizations[0]?.subject).toBe('Your GetKeja sign-in code');
      expect(body.from).toEqual({ email: config.fromAddress, name: config.fromName });
      expect(body.content[0]?.value).toContain('123456');
      return new Response(null, { status: 202, headers: { 'X-Message-Id': 'mock-email-id' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(createEmailProvider(config).sendLoginOtp('user@example.test', '123456'))
      .resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects provider refusal without exposing the response body or credential', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('mock-secret OTP=123456', { status: 401 })));
    await expect(createEmailProvider(config).sendLoginOtp('user@example.test', '123456'))
      .rejects.toThrow('SendGrid email delivery failed');
  });

  it('surfaces timeouts with a sanitized provider error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('mock-secret network details'); }));
    await expect(createEmailProvider(config).sendLoginOtp('user@example.test', '123456'))
      .rejects.toThrow('SendGrid request failed or timed out');
  });

  it('rejects SES and unknown providers instead of claiming development delivery', async () => {
    vi.stubEnv('EMAIL_PROVIDER', 'ses');
    expect(() => createEmailProvider(config)).toThrow(/not implemented/);

    vi.stubEnv('EMAIL_PROVIDER', 'unexpected');
    expect(() => createEmailProvider(config)).toThrow(/Unsupported EMAIL_PROVIDER/);
  });

  it('does not allow production to fall back to development delivery', () => {
    vi.stubEnv('EMAIL_PROVIDER', 'development');
    expect(() => createEmailProvider(config)).toThrow(/cannot use the development provider/);
  });
});
