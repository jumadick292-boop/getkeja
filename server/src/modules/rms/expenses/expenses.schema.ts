// Zod schemas for property expenses (Task 14.5).
import { z } from 'zod';

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');
const currency = z.string().regex(/^[A-Z]{3}$/, 'Invalid currency');
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date');

export const pagination = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const listQuery = pagination.extend({
  propertyId: uuid.optional(),
  unitId: uuid.optional(),
  expenseCategoryId: uuid.optional(),
  supplierId: uuid.optional(),
  status: z.string().max(20).optional(),
  currency: currency.optional(),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
});
export const idParam = z.object({ id: uuid });
export const reverseParam = z.object({ id: uuid, paymentId: uuid });

export const createExpenseSchema = z.object({
  propertyId: uuid,
  unitId: uuid.nullable().optional(),
  expenseCategoryId: uuid.nullable().optional(),
  category: z.string().max(40).optional(),
  description: z.string().trim().min(1).max(255),
  amount: z.coerce.number().positive(),
  currency,
  expenseDate: dateOnly,
  dueDate: dateOnly.nullable().optional(),
  recurrence: z.enum(['one_off', 'recurring']).optional(),
  supplierId: uuid.nullable().optional(),
  vendorName: z.string().max(255).nullable().optional(),
  referenceNumber: z.string().max(120).nullable().optional(),
  attachmentDocumentId: uuid.nullable().optional(),
  utilityProviderId: uuid.nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export const updateExpenseSchema = z.object({
  unitId: uuid.nullable().optional(),
  expenseCategoryId: uuid.nullable().optional(),
  category: z.string().max(40).optional(),
  description: z.string().trim().min(1).max(255).optional(),
  amount: z.coerce.number().positive().optional(),
  currency: currency.optional(),
  expenseDate: dateOnly.optional(),
  dueDate: dateOnly.nullable().optional(),
  supplierId: uuid.nullable().optional(),
  vendorName: z.string().max(255).nullable().optional(),
  referenceNumber: z.string().max(120).nullable().optional(),
  attachmentDocumentId: uuid.nullable().optional(),
  utilityProviderId: uuid.nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export const rejectSchema = z.object({ reason: z.string().trim().min(1).max(2000) });
export const cancelSchema = z.object({ reason: z.string().trim().min(1).max(2000) });
export const reverseSchema = z.object({ reason: z.string().trim().min(1).max(2000) });

export const paymentSchema = z.object({
  amount: z.coerce.number().positive(),
  currency,
  paymentMethod: z.enum(['mpesa', 'bank_transfer', 'cash', 'card', 'other']),
  paymentDate: dateOnly,
  reference: z.string().max(255).nullable().optional(),
  providerTransactionId: z.string().max(255).nullable().optional(),
  documentId: uuid.nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

export const supplierSchema = z.object({
  name: z.string().trim().min(1).max(255),
  contactName: z.string().max(255).nullable().optional(),
  contactPhone: z.string().max(50).nullable().optional(),
  contactEmail: z.string().max(255).nullable().optional(),
  reference: z.string().max(100).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

export const scheduleSchema = z.object({
  propertyId: uuid,
  unitId: uuid.nullable().optional(),
  expenseCategoryId: uuid.nullable().optional(),
  supplierId: uuid.nullable().optional(),
  description: z.string().trim().min(1).max(255),
  amount: z.coerce.number().positive(),
  currency,
  frequency: z.enum(['monthly', 'quarterly', 'yearly']),
  startDate: dateOnly,
  endDate: dateOnly.nullable().optional(),
});
export const scheduleStatusSchema = z.object({ status: z.enum(['active', 'paused', 'cancelled']) });
export const scheduleListQuery = pagination.extend({ propertyId: uuid.optional() });
export const reportsQuery = z.object({ propertyId: uuid.optional(), from: dateOnly.optional(), to: dateOnly.optional() });