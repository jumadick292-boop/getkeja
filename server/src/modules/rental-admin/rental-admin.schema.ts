import { z } from 'zod';

const uuid = z.string().uuid();
const pagination = {
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
};

export const propertyAdminQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(['draft', 'published', 'rented', 'under_maintenance', 'archived']).optional(),
  propertyType: z.string().trim().max(50).optional(),
  city: z.string().trim().max(100).optional(),
  county: z.string().trim().max(100).optional(),
  ...pagination,
}).strict();

export const listingAdminQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(['draft', 'published', 'paused', 'withdrawn', 'archived', 'pending_review', 'rejected']).optional(),
  propertyId: uuid.optional(),
  unitId: uuid.optional(),
  city: z.string().trim().max(100).optional(),
  county: z.string().trim().max(100).optional(),
  ...pagination,
}).strict();

export const applicationAdminQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum([
    'draft', 'submitted', 'under_review', 'information_requested', 'resubmitted',
    'shortlisted', 'proposal_sent', 'negotiation', 'approved', 'rejected',
    'withdrawn', 'expired', 'cancelled', 'pending_documents', 'pending_payment',
  ]).optional(),
  propertyId: uuid.optional(),
  unitId: uuid.optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
  ...pagination,
}).strict();

export const tenancyAdminQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(['draft', 'pending_approval', 'active', 'terminated', 'expired', 'cancelled', 'disputed']).optional(),
  propertyId: uuid.optional(),
  unitId: uuid.optional(),
  ...pagination,
}).strict();

export const rentalAdminIdSchema = z.object({ id: uuid }).strict();
