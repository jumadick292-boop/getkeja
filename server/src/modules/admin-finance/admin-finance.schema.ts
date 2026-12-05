import { z } from 'zod';

const uuid = z.string().uuid();
const dateRange = z
  .object({
    fromDate: z.iso.date(),
    toDate: z.iso.date(),
  })
  .strict()
  .superRefine(({ fromDate, toDate }, context) => {
    const from = Date.parse(`${fromDate}T00:00:00.000Z`);
    const to = Date.parse(`${toDate}T00:00:00.000Z`);
    if (from > to) {
      context.addIssue({ code: 'custom', path: ['toDate'], message: 'toDate must be on or after fromDate' });
    } else if ((to - from) / 86_400_000 > 365) {
      context.addIssue({ code: 'custom', path: ['toDate'], message: 'Date range cannot exceed 366 days' });
    }
  });
const pagination = {
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
};

export const financeIdSchema = z.object({ id: uuid }).strict();

export const overviewQuerySchema = z.object({
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
}).strict();

export const trendsQuerySchema = dateRange;

export const transactionQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(['pending', 'processing', 'completed', 'failed', 'reversed', 'refunded']).optional(),
  provider: z.string().trim().max(50).optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
  ...pagination,
}).strict();

export const invoiceQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(['draft', 'issued', 'sent', 'paid', 'partially_paid', 'overdue', 'cancelled', 'refunded', 'void']).optional(),
  propertyId: uuid.optional(),
  tenantId: uuid.optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
  ...pagination,
}).strict();

export const receiptQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(['issued', 'superseded', 'void']).optional(),
  propertyId: uuid.optional(),
  ...pagination,
}).strict();

export const reconciliationQuerySchema = z.object({
  status: z.enum(['pending', 'processing', 'completed', 'failed']).optional(),
  provider: z.enum(['mpesa', 'pesapal', 'all']).optional(),
  ...pagination,
}).strict();

export const reconciliationExceptionQuerySchema = z.object({
  status: z.enum(['open', 'under_review', 'resolved', 'rejected']).optional(),
  batchId: uuid.optional(),
  ...pagination,
}).strict();

export const depositQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.string().trim().max(30).optional(),
  propertyId: uuid.optional(),
  ...pagination,
}).strict();

export const auditQuerySchema = z.object({
  type: z.enum(['callbacks', 'journals', 'allocations', 'receipts', 'reconciliation', 'deposits']).optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
  ...pagination,
}).strict();
