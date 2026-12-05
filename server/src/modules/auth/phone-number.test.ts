import { describe, expect, it } from 'vitest';
import { normalizePhoneNumber } from './phone-number.js';

describe('normalizePhoneNumber', () => {
  it.each([
    ['0712 345 678', '+254712345678'],
    ['712345678', '+254712345678'],
    ['254 712 345 678', '+254712345678'],
    ['+254 (712) 345-678', '+254712345678'],
    ['+44 7700 900123', '+447700900123'],
    ['0049 151 23456789', '+4915123456789'],
  ])('normalizes %s to E.164 without changing the country', (input, expected) => {
    expect(normalizePhoneNumber(input)).toBe(expected);
  });

  it('rejects unsupported ambiguous national formats instead of assigning Kenya', () => {
    expect(() => normalizePhoneNumber('020 7946 0958')).toThrow(/Kenyan national number or an international number/);
    expect(() => normalizePhoneNumber('+1 23')).toThrow(/valid international number/);
  });
});
