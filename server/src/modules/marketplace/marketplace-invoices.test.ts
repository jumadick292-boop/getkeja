import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
}));

vi.mock('../../db/pool.js', () => ({
  pool: { query: mocks.query },
}));

import * as service from './marketplace-invoices.service.js';

describe('marketplace invoice service boundaries', () => {
  it('returns invoice detail through the repository boundary', async () => {
    mocks.query
      .mockResolvedValueOnce({ rows: [{ id: 'invoice-1', customerUserId: 'customer-1' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    await expect(service.getCustomerInvoice('customer-1', 'invoice-1')).resolves.toMatchObject({
      id: 'invoice-1',
      items: [],
      payments: [],
      receipts: [],
    });
  });

  it('returns customer invoices only for the authorized customer', async () => {
    mocks.query.mockResolvedValue({ rows: [{ id: 'invoice-1' }] });
    await expect(service.listCustomerInvoices('customer-1')).resolves.toEqual([{ id: 'invoice-1' }]);
  });

  it('rejects provider visibility without assigned provider context', async () => {
    mocks.query.mockResolvedValue({ rows: [] });
    await expect(service.getProviderRequestInvoice('provider-1', 'request-1')).rejects.toThrow();
  });

  it('allows only the moving domain until category-specific invoice contracts exist', () => {
    expect(service.isMarketplaceInvoiceDomainSupported('moving')).toBe(true);
    expect(service.isMarketplaceInvoiceDomainSupported('cleaning')).toBe(false);
    expect(service.isMarketplaceInvoiceDomainSupported('garbage')).toBe(false);
  });
});
