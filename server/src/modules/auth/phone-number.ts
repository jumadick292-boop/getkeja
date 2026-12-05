/** Normalize Kenyan national numbers and preserve explicitly international numbers as E.164. */
export function normalizePhoneNumber(input: string): string {
  const trimmed = input.trim();
  const compact = trimmed.replace(/[\s().-]/g, '');
  if (!/^(?:\+|\d)+$/.test(compact)) throw new Error('Invalid phone number format');

  let international: string;
  if (compact.startsWith('+')) {
    international = compact;
  } else if (compact.startsWith('00')) {
    international = `+${compact.slice(2)}`;
  } else if (compact.startsWith('254')) {
    international = `+${compact}`;
  } else if (compact.startsWith('0') && compact.length === 10) {
    international = `+254${compact.slice(1)}`;
  } else if (compact.length === 9 && /^[17]/.test(compact)) {
    international = `+254${compact}`;
  } else {
    throw new Error('Use a Kenyan national number or an international number with + or 00 country prefix');
  }

  const digits = international.slice(1);
  if (!/^\d{8,15}$/.test(digits) || digits.startsWith('0')) {
    throw new Error('Phone number must be a valid international number');
  }
  return international;
}
