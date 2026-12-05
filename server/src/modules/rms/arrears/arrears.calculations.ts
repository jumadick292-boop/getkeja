// Arrears ageing calculations (Task 14.4).
//
// Arrears are DERIVED from authoritative invoices; this module only computes
// ageing. Money is handled in integer cents (bigint) — no float arithmetic.
// Dates are evaluated in Africa/Nairobi (Kenya-first launch).

export type AgeingCategory =
  | 'not_yet_due'
  | '1_30'
  | '31_60'
  | '61_90'
  | '90_plus';

export const AGEING_LABELS: Record<AgeingCategory, string> = {
  not_yet_due: 'Not yet due',
  '1_30': '1-30 days overdue',
  '31_60': '31-60 days overdue',
  '61_90': '61-90 days overdue',
  '90_plus': 'More than 90 days overdue',
};

const NAIROBI = 'Africa/Nairobi';

/** Today's calendar date (YYYY-MM-DD) in Africa/Nairobi. */
export function nairobiToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: NAIROBI,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Whole days from `from` to `to` (both YYYY-MM-DD), positive if `to` is later. */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** Days overdue relative to today (Nairobi). Negative means not yet due. */
export function daysOverdue(dueDate: string, today: string = nairobiToday()): number {
  return daysBetween(dueDate, today);
}

export function ageingCategory(days: number): AgeingCategory {
  if (days <= 0) return 'not_yet_due';
  if (days <= 30) return '1_30';
  if (days <= 60) return '31_60';
  if (days <= 90) return '61_90';
  return '90_plus';
}

export interface AgeingBucket {
  category: AgeingCategory;
  label: string;
  count: number;
  amountCents: bigint;
}

export function emptyBuckets(): Record<AgeingCategory, AgeingBucket> {
  const out = {} as Record<AgeingCategory, AgeingBucket>;
  for (const c of Object.keys(AGEING_LABELS) as AgeingCategory[]) {
    out[c] = { category: c, label: AGEING_LABELS[c], count: 0, amountCents: 0n };
  }
  return out;
}