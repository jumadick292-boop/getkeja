import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  overview: vi.fn(),
  transactions: vi.fn(),
  transactionDetail: vi.fn(),
  invoices: vi.fn(),
  invoiceDetail: vi.fn(),
  receipts: vi.fn(),
  receiptDetail: vi.fn(),
  reconciliationBatches: vi.fn(),
  reconciliationBatchDetail: vi.fn(),
  reconciliationExceptions: vi.fn(),
  deposits: vi.fn(),
  depositDetail: vi.fn(),
  audit: vi.fn(),
  integrations: vi.fn(),
}));

vi.mock('./admin-finance.repository.js', () => mocks);

import * as service from './admin-finance.service.js';
import {
  transactionQuerySchema,
  invoiceQuerySchema,
  reconciliationQuerySchema,
  reconciliationExceptionQuerySchema,
  depositQuerySchema,
  auditQuerySchema,
} from './admin-finance.schema.js';

describe('Admin finance read-only contracts', () => {
  it('validates transaction filters and pagination', () => {
    expect(transactionQuerySchema.parse({
      status: 'completed',
      provider: 'mpesa',
      limit: '20',
      offset: '40',
    })).toMatchObject({ status: 'completed', provider: 'mpesa', limit: 20, offset: 40 });
  });

  it('validates invoice, reconciliation, deposit and audit filters', () => {
    expect(invoiceQuerySchema.parse({ status: 'partially_paid', limit: '25' }).limit).toBe(25);
    expect(reconciliationQuerySchema.parse({ status: 'completed', provider: 'mpesa' }).provider).toBe('mpesa');
    expect(reconciliationExceptionQuerySchema.parse({ status: 'open', offset: '20' }).offset).toBe(20);
    expect(depositQuerySchema.parse({ status: 'received', limit: '15' }).limit).toBe(15);
    expect(auditQuerySchema.parse({ type: 'journals', limit: '50' }).limit).toBe(50);
  });

  it('delegates overview and directories to repository reads', async () => {
    mocks.overview.mockResolvedValue({ confirmedAmount: '10000.00', confirmedCount: 2 });
    mocks.transactions.mockResolvedValue({ items: [], total: 0 });
    mocks.invoices.mockResolvedValue({ items: [], total: 0 });
    mocks.receipts.mockResolvedValue({ items: [], total: 0 });
    mocks.reconciliationBatches.mockResolvedValue({ items: [], total: 0 });
    mocks.deposits.mockResolvedValue({ items: [], total: 0 });

    await expect(service.overview({})).resolves.toMatchObject({ confirmedCount: 2 });
    await expect(service.transactions({ limit: 20, offset: 0 })).resolves.toEqual({ items: [], total: 0 });
    await expect(service.invoices({ limit: 20, offset: 0 })).resolves.toEqual({ items: [], total: 0 });
    await expect(service.receipts({ limit: 20, offset: 0 })).resolves.toEqual({ items: [], total: 0 });
    await expect(service.reconciliationBatches({ limit: 20, offset: 0 })).resolves.toEqual({ items: [], total: 0 });
    await expect(service.deposits({ limit: 20, offset: 0 })).resolves.toEqual({ items: [], total: 0 });
  });

  it('returns safe integration status without credentials or runtime claims', async () => {
    mocks.integrations.mockResolvedValue({
      providers: [{ name: 'Pesapal', configurationPresent: false, runtimeVerified: false }],
    });
    const data = await service.integrations();
    expect(data.providers[0]).toBeDefined();
    expect(data.providers[0]).not.toHaveProperty('consumerSecret');
    expect(data.providers[0]).not.toHaveProperty('accessToken');
    expect(data.providers[0]?.runtimeVerified).toBe(false);
  });
});
