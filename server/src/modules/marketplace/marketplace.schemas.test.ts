import { describe, expect, it } from 'vitest';
import { submitQuotationSchema } from './marketplace.schemas.js';

const quotation = {
  profileId: '00000000-0000-4000-8000-000000000001',
  currency: 'KES',
  items: [
    { description: 'Labour', quantity: 2, unitPrice: 1250, amount: 2500 },
    { description: 'Materials', quantity: 1, unitPrice: 500, amount: 500 },
  ],
  subtotalAmount: 3000,
  totalAmount: 3000,
  validUntil: '2035-01-01T00:00:00.000Z',
};

describe('marketplace quotation arithmetic', () => {
  it('accepts itemized totals that reconcile exactly to cents', () => {
    expect(submitQuotationSchema.safeParse(quotation).success).toBe(true);
  });

  it('rejects a line amount that does not match quantity times unit price', () => {
    const result = submitQuotationSchema.safeParse({
      ...quotation,
      items: [{ description: 'Labour', quantity: 2, unitPrice: 1250, amount: 2000 }],
      subtotalAmount: 2000,
      totalAmount: 2000,
    });
    expect(result.success).toBe(false);
  });

  it('rejects a subtotal that does not equal line amounts', () => {
    expect(
      submitQuotationSchema.safeParse({ ...quotation, subtotalAmount: 2999 }).success,
    ).toBe(false);
  });

  it('rejects persisted values with more than two decimal places', () => {
    expect(
      submitQuotationSchema.safeParse({
        ...quotation,
        items: [{ description: 'Labour', quantity: 1.005, unitPrice: 100, amount: 100.5 }],
        subtotalAmount: 100.5,
        totalAmount: 100.5,
      }).success,
    ).toBe(false);
  });
});
