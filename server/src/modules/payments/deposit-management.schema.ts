import { z } from 'zod';

const uuid = z.string().uuid();
const idempotencyKey = z.string().trim().min(1).max(255);
const evidenceReference = z.string().trim().min(3).max(2048);

export const depositIdSchema = z.object({ depositId: uuid });
export const deductionIdSchema = z.object({ deductionId: uuid });
export const settlementIdSchema = z.object({ settlementId: uuid });

export const managedDepositsQuerySchema = z.object({
  propertyId: uuid.optional(),
  tenancyId: uuid.optional(),
  status: z.enum([
    'expected',
    'partially_received',
    'received',
    'refunded',
    'partially_refunded',
    'forfeited',
    'transferred',
  ]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const proposeDeductionSchema = z.object({
  amount: z.coerce.number().finite().positive(),
  currency: z.string().trim().length(3).transform((value) => value.toUpperCase()),
  reason: z.string().trim().min(3).max(300),
  description: z.string().trim().min(3).max(4000),
  evidenceReference: evidenceReference.optional(),
  idempotencyKey,
});

export const tenantDeductionResponseSchema = z.object({
  decision: z.enum(['approve', 'dispute']),
  response: z.string().trim().max(4000).optional(),
}).superRefine((value, context) => {
  if (value.decision === 'dispute' && !value.response) {
    context.addIssue({
      code: 'custom',
      path: ['response'],
      message: 'A reason is required to dispute a deduction',
    });
  }
});

export const reviewDeductionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reason: z.string().trim().min(3).max(4000),
});

export const initiateSettlementSchema = z.object({
  amount: z.coerce.number().finite().positive(),
  idempotencyKey,
});

export const settlementEvidenceSchema = z.object({
  evidenceReference,
  externalTransactionReference: z.string().trim().min(1).max(255).optional(),
});

export const settlementFailureSchema = z.object({
  reason: z.string().trim().min(3).max(4000),
});
