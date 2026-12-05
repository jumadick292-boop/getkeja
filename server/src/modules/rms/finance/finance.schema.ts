// Zod schemas for the finance API (Task 14.2).
import { z } from 'zod';

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');

export const invoiceIdParamSchema = z.object({ invoiceId: uuid });
export const paymentIdParamSchema = z.object({ paymentId: uuid });
export const allocationIdParamSchema = z.object({ allocationId: uuid });
export const propertyIdParamSchema = z.object({ propertyId: uuid });
export const entryIdParamSchema = z.object({ entryId: uuid });

export const allocateSchema = z.object({
  paymentId: uuid,
  invoiceId: uuid,
  amount: z.coerce.number().positive(),
  idempotencyKey: z.string().trim().max(120).optional(),
  notes: z.string().max(2000).optional().nullable(),
});

export const autoAllocateSchema = z.object({ paymentId: uuid });

export const reverseSchema = z.object({ reason: z.string().trim().min(1).max(500) });

export const unappliedQuerySchema = z.object({
  tenantId: uuid.optional(),
  propertyId: uuid.optional(),
});

export const ledgerQuerySchema = z.object({
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type AllocateInput = z.infer<typeof allocateSchema>;
export type ReverseInput = z.infer<typeof reverseSchema>;