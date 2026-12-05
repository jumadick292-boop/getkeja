// Zod schemas for reconciliation + receipts (Task 14.3).
import { z } from 'zod';

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');
const currency = z.string().regex(/^[A-Z]{3}$/, 'Invalid currency');

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const importEvidenceSchema = z.object({
  provider: z.enum(['mpesa', 'pesapal']),
  source: z.string().trim().min(1).max(40).default('csv_import'),
  importReference: z.string().trim().max(120).nullable().optional(),
  rows: z.array(z.object({
    providerTransactionId: z.string().trim().min(1).max(255),
    providerOrderRef: z.string().trim().max(255).nullable().optional(),
    amount: z.coerce.number().positive(),
    currency,
    providerStatus: z.string().trim().max(40).nullable().optional(),
    providerTime: z.string().trim().max(40).nullable().optional(),
    payerReference: z.string().trim().max(255).nullable().optional(),
    raw: z.record(z.string(), z.unknown()).optional(),
  })).min(1).max(5000),
});

export const batchIdParamSchema = z.object({ batchId: uuid });
export const exceptionIdParamSchema = z.object({ exceptionId: uuid });
export const receiptIdParamSchema = z.object({ receiptId: uuid });

export const runReconciliationSchema = z.object({ force: z.boolean().optional().default(false) });

export const exceptionQuerySchema = paginationSchema.extend({
  status: z.enum(['open', 'under_review', 'resolved', 'rejected']).optional(),
  batchId: uuid.optional(),
});

export const assignExceptionSchema = z.object({ note: z.string().trim().max(2000).nullable().optional() });
export const resolveExceptionSchema = z.object({
  resolution: z.string().trim().min(1).max(40),
  reason: z.string().trim().min(1).max(2000),
});
export const rejectExceptionSchema = z.object({ reason: z.string().trim().min(1).max(2000) });

export const receiptQuerySchema = paginationSchema.extend({ propertyId: uuid.optional() });
export const correctReceiptSchema = z.object({ reason: z.string().trim().min(1).max(2000) });

export type ImportEvidenceInput = z.infer<typeof importEvidenceSchema>;