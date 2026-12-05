// Zod schemas for landlord statements (Task 14.6).
import { z } from 'zod';

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date');
const preset = z.enum(['current_month', 'previous_month', 'current_quarter', 'previous_quarter', 'current_year', 'previous_year', 'custom']);

export const statementRequestSchema = z.object({
  scope: z.enum(['property', 'portfolio']),
  propertyId: uuid.nullable().optional(),
  preset,
  custom: z.object({ start: dateOnly, end: dateOnly }).optional(),
  correctionReason: z.string().trim().min(1).max(500).optional(),
}).superRefine((v, ctx) => {
  if (v.scope === 'property' && !v.propertyId) ctx.addIssue({ code: 'custom', message: 'propertyId is required for property scope' });
  if (v.preset === 'custom' && !v.custom) ctx.addIssue({ code: 'custom', message: 'custom period requires start and end' });
});

export const historyQuery = z.object({
  propertyId: uuid.optional(),
  status: z.enum(['issued', 'superseded', 'void']).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const idParam = z.object({ id: uuid });
export const exportQuery = z.object({ format: z.enum(['pdf', 'csv']) });
export const txQuery = z.object({
  type: z.string().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});