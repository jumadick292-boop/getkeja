import { randomUUID } from 'node:crypto';
import { logDevelopmentCode } from './development-code-logger.js';
import { fetchProviderResponse, readProviderJson } from './provider-http.js';
import { normalizePhoneNumber } from '../phone-number.js';

export interface SmsProvider {
  name: string;
  sendOtp(phone: string, otp: string): Promise<void>;
  sendLoginOtp(phone: string, otp: string): Promise<void>;
  sendMessage(phone: string, message: string): Promise<void>;
  sendSms(params: { to: string; body: string }): Promise<{ messageId: string }>;
}

export interface SmsProviderConfig {
  fromNumber?: string;
}

export function createSmsProvider(config: SmsProviderConfig = {}): SmsProvider {
  const providerType = process.env.SMS_PROVIDER?.toLowerCase() || 'development';

  if (process.env.NODE_ENV === 'production' && providerType === 'development') {
    throw new Error('Production SMS delivery cannot use the development provider');
  }

  switch (providerType) {
    case 'twilio':
      return createTwilioProvider(config);
    case 'africastalking':
      return createAfricaTalkingProvider(config);
    case 'vonage':
      return createVonageProvider(config);
    case 'disabled':
      return createDisabledSmsProvider();
    case 'development':
      return createDevelopmentSmsProvider(config);
    default:
      throw new Error('Unsupported SMS_PROVIDER configuration');
  }
}

function createDisabledSmsProvider(): SmsProvider {
  const unavailable = async (): Promise<never> => {
    throw new Error('SMS delivery is disabled by configuration');
  };
  return {
    name: 'disabled',
    sendOtp: unavailable,
    sendLoginOtp: unavailable,
    sendMessage: unavailable,
    async sendSms(): Promise<never> { return unavailable(); },
  };
}

function createDevelopmentSmsProvider(config: SmsProviderConfig): SmsProvider {
  return {
    name: 'development',
    async sendOtp(phone: string, otp: string): Promise<void> {
      logDevelopmentCode('sms', 'Verification', phone, otp);
    },
    async sendLoginOtp(phone: string, otp: string): Promise<void> {
      logDevelopmentCode('sms', 'Login OTP', phone, otp);
    },
    async sendMessage(phone: string, message: string): Promise<void> {
      console.log(`[DEV SMS] To: ${phone}`);
      console.log(`[DEV SMS] Body: ${message}`);
    },
    async sendSms(params: { to: string; body: string }): Promise<{ messageId: string }> {
      console.log(`[DEV SMS] To: ${params.to}`);
      console.log(`[DEV SMS] Body: ${params.body}`);
      return { messageId: `dev-${randomUUID()}` };
    },
  };
}

function createTwilioProvider(config: SmsProviderConfig): SmsProvider {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = config.fromNumber || process.env.TWILIO_FROM_NUMBER;
  if (!accountSid || !authToken || !fromNumber) {
    throw new Error('TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER must be configured');
  }

  return {
    name: 'twilio',
    async sendOtp(phone: string, otp: string): Promise<void> {
      await sendTwilioMessage(accountSid, authToken, fromNumber, phone, `Your verification code is: ${otp}`);
    },
    async sendLoginOtp(phone: string, otp: string): Promise<void> {
      await sendTwilioMessage(accountSid, authToken, fromNumber, phone, `Your verification code is: ${otp}`);
    },
    async sendMessage(phone: string, message: string): Promise<void> {
      await sendTwilioMessage(accountSid, authToken, fromNumber, phone, message);
    },
    async sendSms(params: { to: string; body: string }): Promise<{ messageId: string }> {
      const messageId = await sendTwilioMessage(accountSid, authToken, fromNumber, params.to, params.body);
      return { messageId };
    },
  };
}

function createAfricaTalkingProvider(config: SmsProviderConfig): SmsProvider {
  const apiKey = process.env.AFRICASTALKING_API_KEY;
  const username = process.env.AFRICASTALKING_USERNAME || 'sandbox';
  const fromNumber = config.fromNumber || process.env.AFRICASTALKING_FROM_NUMBER;
  if (!apiKey) {
    throw new Error('AFRICASTALKING_API_KEY must be configured');
  }

  return {
    name: 'africastalking',
    async sendOtp(phone: string, otp: string): Promise<void> {
      await sendAfricaTalkingMessage(apiKey, username, fromNumber, phone, `Your verification code is: ${otp}`);
    },
    async sendLoginOtp(phone: string, otp: string): Promise<void> {
      await sendAfricaTalkingMessage(apiKey, username, fromNumber, phone, `Your verification code is: ${otp}`);
    },
    async sendMessage(phone: string, message: string): Promise<void> {
      await sendAfricaTalkingMessage(apiKey, username, fromNumber, phone, message);
    },
    async sendSms(params: { to: string; body: string }): Promise<{ messageId: string }> {
      const messageId = await sendAfricaTalkingMessage(apiKey, username, fromNumber, params.to, params.body);
      return { messageId };
    },
  };
}

function createVonageProvider(config: SmsProviderConfig): SmsProvider {
  const apiKey = process.env.VONAGE_API_KEY;
  const apiSecret = process.env.VONAGE_API_SECRET;
  const fromNumber = config.fromNumber || process.env.VONAGE_FROM_NUMBER;
  if (!apiKey || !apiSecret || !fromNumber) {
    throw new Error('VONAGE_API_KEY, VONAGE_API_SECRET, and VONAGE_FROM_NUMBER must be configured');
  }

  return {
    name: 'vonage',
    async sendOtp(phone: string, otp: string): Promise<void> {
      await sendVonageMessage(apiKey, apiSecret, fromNumber, phone, `Your verification code is: ${otp}`);
    },
    async sendLoginOtp(phone: string, otp: string): Promise<void> {
      await sendVonageMessage(apiKey, apiSecret, fromNumber, phone, `Your verification code is: ${otp}`);
    },
    async sendMessage(phone: string, message: string): Promise<void> {
      await sendVonageMessage(apiKey, apiSecret, fromNumber, phone, message);
    },
    async sendSms(params: { to: string; body: string }): Promise<{ messageId: string }> {
      const messageId = await sendVonageMessage(apiKey, apiSecret, fromNumber, params.to, params.body);
      return { messageId };
    },
  };
}

async function sendTwilioMessage(
  accountSid: string,
  authToken: string,
  from: string,
  to: string,
  body: string,
): Promise<string> {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const formData = new URLSearchParams();
  formData.append('From', from);
  formData.append('To', normalizePhoneNumber(to));
  formData.append('Body', body);

  const response = await fetchProviderResponse('Twilio SMS', url, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${btoa(`${accountSid}:${authToken}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formData,
  });

  if (!response.ok) {
    throw new Error('Twilio message delivery failed');
  }
  const result = await readProviderJson('Twilio SMS', response);
  if (typeof result.sid !== 'string' || !result.sid) throw new Error('Twilio message delivery failed');
  return result.sid;
}

async function sendAfricaTalkingMessage(
  apiKey: string,
  username: string,
  from: string | undefined,
  to: string,
  message: string,
): Promise<string> {
  const formData = new FormData();
  formData.append('username', username);
  formData.append('to', normalizePhoneNumber(to));
  formData.append('message', message);
  if (from) {
    formData.append('from', from);
  }

  const response = await fetchProviderResponse('Africa\'s Talking SMS', 'https://api.africastalking.com/version1/messaging', {
    method: 'POST',
    headers: {
      'apiKey': apiKey,
      'Accept': 'application/json',
    },
    body: formData,
  });

  if (!response.ok) {
    throw new Error("Africa's Talking message delivery failed");
  }
  const result = await readProviderJson("Africa's Talking SMS", response);
  const data = result.SMSMessageData as { Recipients?: Array<{ statusCode?: unknown; messageId?: unknown }> } | undefined;
  const recipients = data?.Recipients;
  const recipient = recipients?.[0];
  const statusCode = Number(recipient?.statusCode);
  if (!recipient || ![100, 101, 102].includes(statusCode)) {
    throw new Error("Africa's Talking message delivery failed");
  }
  return typeof recipient.messageId === 'string' ? recipient.messageId : `at-${randomUUID()}`;
}

async function sendVonageMessage(
  apiKey: string,
  apiSecret: string,
  from: string,
  to: string,
  text: string,
): Promise<string> {
  const formData = new URLSearchParams();
  formData.append('api_key', apiKey);
  formData.append('api_secret', apiSecret);
  formData.append('from', from);
  formData.append('to', normalizePhoneNumber(to));
  formData.append('text', text);

  const response = await fetchProviderResponse('Vonage SMS', 'https://rest.nexmo.com/sms/json', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formData,
  });

  if (!response.ok) {
    throw new Error('Vonage message delivery failed');
  }
  const result = await readProviderJson('Vonage SMS', response);
  const messages = result.messages as Array<{ status?: unknown; 'message-id'?: unknown }> | undefined;
  const message = messages?.[0];
  if (!message || String(message.status) !== '0') throw new Error('Vonage message delivery failed');
  return typeof message['message-id'] === 'string' ? message['message-id'] : `vn-${randomUUID()}`;
}

let smsProviderInstance: SmsProvider | null = null;

export function getSmsProvider(): SmsProvider {
  if (!smsProviderInstance) {
    smsProviderInstance = createSmsProvider({ fromNumber: process.env.SMS_FROM_NUMBER });
  }
  return smsProviderInstance;
}

export function setSmsProvider(provider: SmsProvider): void {
  smsProviderInstance = provider;
}

export async function sendSms(
  provider: SmsProvider,
  params: { to: string; body: string }
): Promise<{ messageId: string }> {
  return provider.sendSms(params);
}
