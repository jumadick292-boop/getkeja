import { z } from 'zod';

export const providerDiscoveryQuerySchema = z
  .object({
    categoryId: z.string().trim().min(1).max(100).optional(),
    domain: z
      .enum([
        'moving',
        'garbage',
        'laundry',
        'cleaning',
        'plumbing',
        'electrical',
        'hvac',
        'pest_control',
        'landscaping',
        'carpentry',
        'painting',
        'roofing',
        'flooring',
        'tiling',
        'appliances',
        'general',
        'networking',
        'solar',
        'technical_installation',
      ])
      .optional(),
    latitude: z.coerce.number().finite().min(-90).max(90).optional(),
    longitude: z.coerce.number().finite().min(-180).max(180).optional(),
    county: z.string().trim().min(1).max(100).optional(),
    city: z.string().trim().min(1).max(100).optional(),
    search: z.string().trim().max(100).optional(),
    minRating: z.coerce.number().min(1).max(5).optional(),
    sortBy: z.enum(['recommended', 'nearest', 'highest_rated', 'name']).default('recommended'),
    radiusKm: z.coerce.number().positive().max(200).optional(),
    offset: z.coerce.number().int().min(0).default(0),
    category: z
      .enum([
        'moving_service_provider',
        'garbage_collection_provider',
        'laundry_service_provider',
        'cleaning_service_provider',
        'network_service_provider',
        'solar_service_provider',
        'finishing_service_provider',
        'technical_installation_service_provider',
        'pest_control_service_provider',
      ])
      .optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict()
  .refine(
    (value) =>
      (value.latitude !== undefined && value.longitude !== undefined) ||
      value.county !== undefined ||
      value.city !== undefined,
    {
      message: 'Provide coordinates (latitude+longitude) or a county/city',
    },
  )
  .refine(
    (value) =>
      (value.latitude === undefined) === (value.longitude === undefined),
    { message: 'latitude and longitude must be provided together' },
  )
  .refine((value) => !value.categoryId || Boolean(value.domain), {
    message: 'domain is required with categoryId',
    path: ['domain'],
  })
  .refine((value) => !value.domain || Boolean(value.categoryId), {
    message: 'categoryId is required with domain',
    path: ['categoryId'],
  })
  .refine(
    (value) => value.radiusKm === undefined || value.latitude !== undefined,
    {
      message: 'radiusKm requires coordinates',
      path: ['radiusKm'],
    },
  )
  .refine((value) => value.sortBy !== 'nearest' || value.latitude !== undefined, {
    message: 'Nearest sorting requires coordinates',
    path: ['sortBy'],
  })
  .refine((value) => !value.search || value.search.length >= 2, {
    message: 'Search text must contain at least 2 characters',
    path: ['search'],
  });

export type ProviderDiscoveryQuery = z.infer<
  typeof providerDiscoveryQuerySchema
>;
