import { z } from 'zod';

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

export const walletIdParamSchema = z.object({ walletAccountId: uuid });
export const propertyIdParamSchema = z.object({ propertyId: uuid });
export const walletQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const fundingAttemptIdParamSchema = z.object({ fundingAttemptId: uuid });

export const walletFundingSchema = z.object({
  amount: z.coerce.number().finite().positive(),
  provider: z.enum(['mpesa', 'pesapal']),
  phoneNumber: z.string().trim().regex(
    /^(\+?254|0)(?:7\d{8}|1\d{8})$/,
    'Invalid Kenyan M-Pesa phone number',
  ).optional(),
  idempotencyKey: z.string().trim().min(1).max(255),
});

export const walletInvoicePaymentSchema = z.object({
  invoiceId: uuid,
  amount: z.coerce.number().finite().positive(),
  idempotencyKey: z.string().trim().min(1).max(255),
});
