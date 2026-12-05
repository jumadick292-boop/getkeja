import { describe, expect, it } from 'vitest';
import {
  confirmEmailVerificationSchema,
  emailChangeConfirmSchema,
  googleRegistrationSchema,
} from './auth.schema.js';

describe('Google registration schema', () => {
  it('accepts either initial account type', () => {
    expect(googleRegistrationSchema.safeParse({
      idToken: 'google-id-token',
      accountType: 'service_provider',
    }).success).toBe(true);
    expect(googleRegistrationSchema.safeParse({
      idToken: 'google-id-token',
      accountType: 'house_seeker',
    }).success).toBe(true);
  });

  it('leaves older clients without a choice for the controller default', () => {
    expect(googleRegistrationSchema.parse({
      idToken: 'google-id-token',
    }).accountType).toBeUndefined();
  });

  it('rejects permission-bearing roles as an account type', () => {
    expect(googleRegistrationSchema.safeParse({
      idToken: 'google-id-token',
      accountType: 'landlord',
    }).success).toBe(false);
  });

  it('rejects inconsistent legacy role and account type values', () => {
    expect(googleRegistrationSchema.safeParse({
      idToken: 'google-id-token', accountType: 'house_seeker', role: 'landlord',
    }).success).toBe(false);
  });
});

describe('email verification code schema', () => {
  it('accepts a six-digit numeric code including leading zeroes', () => {
    expect(
      confirmEmailVerificationSchema.safeParse({
        email: 'person@example.com',
        code: '012345',
      }).success,
    ).toBe(true);
  });

  it.each(['12345', '1234567', '12a456'])(
    'rejects invalid verification codes: %s',
    (code) => {
      expect(
        confirmEmailVerificationSchema.safeParse({
          email: 'person@example.com',
          code,
        }).success,
      ).toBe(false);
    },
  );

  it('requires a six-digit numeric code to confirm an email change', () => {
    expect(emailChangeConfirmSchema.safeParse({ token: '012345' }).success).toBe(
      true,
    );
    expect(emailChangeConfirmSchema.safeParse({ token: 'A'.repeat(43) }).success).toBe(
      false,
    );
  });
});
