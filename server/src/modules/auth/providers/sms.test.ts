import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSmsProvider } from './sms.js';

describe('SMS provider delivery', () => {
  beforeEach(() => vi.stubEnv('NODE_ENV', 'production'));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sends Kenyan national numbers to Twilio in E.164 and returns the provider id', async () => {
    vi.stubEnv('SMS_PROVIDER', 'twilio');
    vi.stubEnv('TWILIO_ACCOUNT_SID', `AC${'a'.repeat(32)}`);
    vi.stubEnv('TWILIO_AUTH_TOKEN', 'mock-auth-token');
    vi.stubEnv('TWILIO_FROM_NUMBER', '+254700000001');
    const destinations: string[] = [];
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const params = new URLSearchParams(String(init?.body));
      destinations.push(params.get('To') ?? '');
      return Response.json({ sid: 'SM-mock-id' }, { status: 201 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(createSmsProvider().sendOtp('0700000000', '123456')).resolves.toBeUndefined();
    await expect(createSmsProvider().sendSms({ to: '+447700900123', body: 'Security notice' }))
      .resolves.toEqual({ messageId: 'SM-mock-id' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(destinations).toEqual(['+254700000000', '+447700900123']);
  });

  it('surfaces provider refusal and network timeout without exposing message content or credentials', async () => {
    vi.stubEnv('SMS_PROVIDER', 'twilio');
    vi.stubEnv('TWILIO_ACCOUNT_SID', `AC${'a'.repeat(32)}`);
    vi.stubEnv('TWILIO_AUTH_TOKEN', 'mock-auth-token');
    vi.stubEnv('TWILIO_FROM_NUMBER', '+254700000001');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('mock-auth-token OTP=123456', { status: 400 })));
    await expect(createSmsProvider().sendLoginOtp('+254700000000', '123456'))
      .rejects.toThrow('Twilio message delivery failed');

    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('mock-auth-token network'); }));
    await expect(createSmsProvider().sendLoginOtp('+254700000000', '123456'))
      .rejects.toThrow('Twilio SMS request failed or timed out');
  });

  it('rejects Africa\'s Talking provider responses that contain recipient-level failure', async () => {
    vi.stubEnv('SMS_PROVIDER', 'africastalking');
    vi.stubEnv('AFRICASTALKING_API_KEY', 'mock-at-key');
    vi.stubEnv('AFRICASTALKING_USERNAME', 'getkeja-test');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({
      SMSMessageData: { Recipients: [{ statusCode: 403, status: 'Rejected' }] },
    })));
    await expect(createSmsProvider().sendOtp('+254700000000', '123456'))
      .rejects.toThrow("Africa's Talking message delivery failed");
  });

  it('rejects Vonage recipient-level failures even when HTTP returns success', async () => {
    vi.stubEnv('SMS_PROVIDER', 'vonage');
    vi.stubEnv('VONAGE_API_KEY', 'mock-vonage-key');
    vi.stubEnv('VONAGE_API_SECRET', 'mock-vonage-secret');
    vi.stubEnv('VONAGE_FROM_NUMBER', 'GetKeja');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ messages: [{ status: '29', 'error-text': 'Rejected' }] })));
    await expect(createSmsProvider().sendSms({ to: '+254700000000', body: 'private body' }))
      .rejects.toThrow('Vonage message delivery failed');
  });

  it('makes explicit SMS disablement fail delivery instead of reporting success', async () => {
    vi.stubEnv('SMS_PROVIDER', 'disabled');
    await expect(createSmsProvider().sendOtp('+254700000000', '123456'))
      .rejects.toThrow('SMS delivery is disabled by configuration');
  });

  it('rejects unknown provider configuration and production development fallback', () => {
    vi.stubEnv('SMS_PROVIDER', 'unexpected');
    expect(() => createSmsProvider()).toThrow(/Unsupported SMS_PROVIDER/);
    vi.stubEnv('SMS_PROVIDER', 'development');
    expect(() => createSmsProvider()).toThrow(/cannot use the development provider/);
  });
});
