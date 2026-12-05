// Statement period + currency helpers (Task 14.6).
// Reporting boundaries are Africa/Nairobi; periods are [start, end) with an
// EXCLUSIVE end so midnight/month boundaries never double-count or drop rows.
import { toCents, centsToNumber } from '../billing/billing.calculations.js';

export type PeriodPreset =
  | 'current_month' | 'previous_month'
  | 'current_quarter' | 'previous_quarter'
  | 'current_year' | 'previous_year'
  | 'custom';

export interface PeriodRange { start: string; end: string; label: string }

export function nairobiParts(now: Date = new Date()): { year: number; month: number; day: number } {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' });
  const [y, m, d] = fmt.format(now).split('-').map(Number);
  return { year: y ?? 1970, month: m ?? 1, day: d ?? 1 };
}

export function nairobiToday(now: Date = new Date()): string {
  const { year, month, day } = nairobiParts(now);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function pad(n: number): string { return String(n).padStart(2, '0'); }
function ymd(year: number, month: number, day: number): string { return `${year}-${pad(month)}-${pad(day)}`; }
function daysInMonth(year: number, month: number): number { return new Date(Date.UTC(year, month, 0)).getUTCDate(); }
function addMonthsClamped(year: number, month: number, day: number, months: number): { year: number; month: number; day: number } {
  const total = (year * 12) + (month - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const nd = Math.min(day, daysInMonth(ny, nm));
  return { year: ny, month: nm, day: nd };
}

/** Resolve a preset/custom period to a [start, end) range (end exclusive). */
export function resolvePeriod(preset: PeriodPreset, custom?: { start?: string; end?: string }, now: Date = new Date()): PeriodRange {
  const { year, month } = nairobiParts(now);
  switch (preset) {
    case 'current_month': {
      const start = ymd(year, month, 1);
      const n = addMonthsClamped(year, month, 1, 1);
      return { start, end: ymd(n.year, n.month, 1), label: `${preset}` };
    }
    case 'previous_month': {
      const s = addMonthsClamped(year, month, 1, -1);
      return { start: ymd(s.year, s.month, 1), end: ymd(year, month, 1), label: preset };
    }
    case 'current_quarter': {
      const qStartMonth = Math.floor((month - 1) / 3) * 3 + 1;
      const s = { year, month: qStartMonth };
      const n = addMonthsClamped(year, qStartMonth, 1, 3);
      return { start: ymd(s.year, s.month, 1), end: ymd(n.year, n.month, 1), label: preset };
    }
    case 'previous_quarter': {
      const qStartMonth = Math.floor((month - 1) / 3) * 3 + 1;
      const s = addMonthsClamped(year, qStartMonth, 1, -3);
      const e = addMonthsClamped(year, qStartMonth, 1, 0);
      return { start: ymd(s.year, s.month, 1), end: ymd(e.year, e.month, 1), label: preset };
    }
    case 'current_year': {
      const n = addMonthsClamped(year, 1, 1, 12);
      return { start: ymd(year, 1, 1), end: ymd(n.year, n.month, 1), label: preset };
    }
    case 'previous_year': {
      return { start: ymd(year - 1, 1, 1), end: ymd(year, 1, 1), label: preset };
    }
    case 'custom':
    default: {
      if (!custom?.start || !custom?.end) throw new Error('Custom period requires start and end');
      // Inclusive custom end date is converted to exclusive by adding one day.
      const e = custom.end;
      const [ey, em, ed] = e.split('-').map(Number);
      const n = addMonthsClamped(ey ?? 1970, em ?? 1, ed ?? 1, 0);
      const next = new Date(Date.UTC(ey ?? 1970, (em ?? 1) - 1, (ed ?? 1) + 1));
      const endExclusive = `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
      void n;
      return { start: custom.start, end: endExclusive, label: 'custom' };
    }
  }
}

// ---- Currency-separated accumulation (integer cents; no float totals) ----
export interface CurrencyBucket {
  [field: string]: bigint;
}
export class CurrencyMap {
  private map = new Map<string, CurrencyBucket>();
  private ensure(currency: string): CurrencyBucket {
    let b = this.map.get(currency);
    if (!b) { b = {}; this.map.set(currency, b); }
    return b;
  }
  add(currency: string, field: string, amount: number | string | null | undefined): void {
    const b = this.ensure(currency);
    b[field] = (b[field] ?? 0n) + toCents(amount ?? 0);
  }
  /** Finalize to plain numbers per currency. */
  done(): Array<Record<string, number | string>> {
    return [...this.map.entries()].map(([currency, b]) => {
      const out: Record<string, number | string> = { currency };
      for (const [k, v] of Object.entries(b)) out[k] = centsToNumber(v as bigint);
      return out;
    });
  }
}