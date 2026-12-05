// Decimal-safe consumption math (Task 14.7.3). No JS floating point.
// DB columns are DECIMAL(18,6): values round-trip at STORAGE_SCALE (6).
// Meter precision (0..6) governs INPUT validation and DISPLAY only.

export const STORAGE_SCALE = 6;

export class DecimalError extends Error {}

export function parseScaled(value: string, scale: number): bigint {
  if (scale < 0 || scale > 6) throw new DecimalError(`Unsupported scale: ${scale}`);
  const s = String(value).trim();
  if (!/^\d+(\.\d+)?$/.test(s)) throw new DecimalError(`Invalid decimal: ${value}`);
  const [intPart, fracPart = ''] = s.split('.');
  if (fracPart.length > scale) throw new DecimalError(`Value ${value} exceeds scale (${scale} decimals)`);
  const frac = fracPart.padEnd(scale, '0');
  const digits = `${intPart}${frac}`.replace(/^0+(?=\d)/, '');
  return BigInt(digits === '' ? '0' : digits);
}

// Format a value scaled at `scale` into a decimal string at `displayPrecision` (<= scale).
export function formatScaled(scaled: bigint, scale: number, displayPrecision: number): string {
  if (scaled < 0n) throw new DecimalError('Negative consumption is not allowed');
  if (displayPrecision > scale) throw new DecimalError('displayPrecision exceeds scale');
  let s = scaled;
  if (displayPrecision < scale) {
    const divisor = 10n ** BigInt(scale - displayPrecision);
    if (s % divisor !== 0n) throw new DecimalError('Value is not representable at display precision');
    s = s / divisor;
  }
  if (displayPrecision === 0) return s.toString();
  const str = s.toString().padStart(displayPrecision + 1, '0');
  return `${str.slice(0, str.length - displayPrecision)}.${str.slice(str.length - displayPrecision)}`;
}

export interface ConsumptionResult {
  scaled: bigint; // at STORAGE_SCALE
  method: 'normal' | 'rollover' | 'replacement_start';
  rolloverCount: number;
  needsReview: boolean;
  reviewReason: string | null;
}

export interface ConsumptionInput {
  previousValue: string | null;
  currentValue: string;
  rolloverEnabled: boolean;
  maxRegisterValue: string | null;
  isFirstOnMeter: boolean;
  isReplacementContinuation: boolean;
}

// Compute consumption between two readings using integer math only (storage scale).
export function computeConsumption(i: ConsumptionInput): ConsumptionResult {
  const curr = parseScaled(i.currentValue, STORAGE_SCALE);
  if (i.previousValue === null || i.isFirstOnMeter) {
    return { scaled: 0n, method: 'replacement_start', rolloverCount: 0, needsReview: false, reviewReason: null };
  }
  const prev = parseScaled(i.previousValue, STORAGE_SCALE);
  const diff = curr - prev;
  if (diff >= 0n) {
    return { scaled: diff, method: 'normal', rolloverCount: 0, needsReview: false, reviewReason: null };
  }
  if (i.rolloverEnabled && i.maxRegisterValue !== null) {
    const max = parseScaled(i.maxRegisterValue, STORAGE_SCALE);
    if (max > prev) {
      const rolled = (max - prev) + curr;
      const plausible = rolled <= max;
      return {
        scaled: rolled, method: 'rollover', rolloverCount: 1,
        needsReview: !plausible, reviewReason: plausible ? null : 'rollover_consumption_exceeds_register',
      };
    }
  }
  return {
    scaled: 0n, method: 'normal', rolloverCount: 0, needsReview: true,
    reviewReason: i.isReplacementContinuation ? 'replacement_decrease' : 'consumption_decrease',
  };
}