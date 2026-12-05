// Provider-facing validation schemas.
import { z } from 'zod';
import { providerDiscoveryQuerySchema } from '../location/provider-discovery.schema.js';

export { providerDiscoveryQuerySchema };

export const providerInboxQuerySchema = z.object({
  serviceType: z.enum(['moving', 'garbage', 'laundry']).optional(),
  status: z.string().trim().max(40).optional(),
  organizationId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const providerRequestIdParamsSchema = z.object({
  requestId: z.string().uuid(),
});

export const providerRespondSchema = z.object({
  // The domain is inferred from the request, but the client states intent.
  action: z.enum(['accept', 'decline']),
  reason: z.string().trim().max(1000).optional().nullable(),
});
