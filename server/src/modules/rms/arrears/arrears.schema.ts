// Zod schemas for arrears & debt management (Task 14.4).
import { z } from 'zod';

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');
const currency = z.string().regex(/^[A-Z]{3}$/, 'Invalid currency');
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date');

export const pagination = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const summaryQuery = z.object({ propertyId: uuid.optional() });
export const listInvoicesQuery = pagination.extend({ propertyId: uuid.optional(), tenancyId: uuid.optional() });
export const invoiceIdParam = z.object({ invoiceId: uuid });
export const propertyIdParam = z.object({ propertyId: uuid });
export const tenancyIdParam = z.object({ tenancyId: uuid });

export const createPromiseSchema = z.object({
  invoiceId: uuid.optional(),
  amount: z.coerce.number().positive(),
  currency,
  expectedDate: dateOnly,
  note: z.string().trim().max(2000).nullable().optional(),
});
export const promiseIdParam = z.object({ promiseId: uuid });
export const respondPromiseSchema = z.object({ action: z.enum(['accept', 'cancel']) });
export const promisesQuery = pagination.extend({ propertyId: uuid.optional(), invoiceId: uuid.optional() });

export const createDisputeSchema = z.object({
  invoiceId: uuid,
  reasonCategory: z.string().trim().min(1).max(40),
  explanation: z.string().trim().min(1).max(4000),
  evidence: z.array(z.object({ type: z.string().max(40), id: z.string().max(120), note: z.string().max(500).optional() })).max(20).optional(),
});
export const disputeIdParam = z.object({ disputeId: uuid });
export const reviewDisputeSchema = z.object({
  action: z.enum(['under_review', 'awaiting_information', 'resolve', 'reject']),
  response: z.string().trim().max(4000).nullable().optional(),
  resolution: z.string().trim().max(40).nullable().optional(),
});
export const disputesQuery = pagination.extend({ propertyId: uuid.optional(), status: z.string().max(20).optional() });

export const remindersQuery = pagination.extend({ invoiceId: uuid.optional() });
export const activityQuery = pagination.extend({ propertyId: uuid.optional(), invoiceId: uuid.optional() });
export const generateRemindersSchema = z.object({ propertyId: uuid.optional() });