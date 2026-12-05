import { describe, expect, it } from 'vitest';
import { providerDiscoveryQuerySchema } from './provider-discovery.schema.js';

describe('providerDiscoveryQuerySchema', () => {
  it('validates coordinates, categories, and paging limits', () => {
    expect(
      providerDiscoveryQuerySchema.parse({
        latitude: '-1.28',
        longitude: '36.8',
      }),
    ).toMatchObject({
      latitude: -1.28,
      longitude: 36.8,
      limit: 20,
    });
    expect(
      providerDiscoveryQuerySchema.safeParse({ latitude: 91, longitude: 0 })
        .success,
    ).toBe(false);
    expect(
      providerDiscoveryQuerySchema.safeParse({
        latitude: 0,
        longitude: 0,
        category: 'house_seeker',
      }).success,
    ).toBe(false);
  });

  it('accepts exact category filters with either text or coordinate locations', () => {
    expect(
      providerDiscoveryQuerySchema.parse({
        categoryId: 'solar_installation',
        domain: 'solar',
        county: 'Nairobi',
        search: 'residential',
        minRating: '4',
        sortBy: 'highest_rated',
        offset: '20',
      }),
    ).toMatchObject({
      categoryId: 'solar_installation',
      domain: 'solar',
      county: 'Nairobi',
      minRating: 4,
      sortBy: 'highest_rated',
      offset: 20,
    });
  });

  it('rejects partial coordinates, unpaired category domains, and invalid filters', () => {
    expect(
      providerDiscoveryQuerySchema.safeParse({
        latitude: 0,
        county: 'Nairobi',
      }).success,
    ).toBe(false);
    expect(
      providerDiscoveryQuerySchema.safeParse({
        categoryId: 'solar_installation',
        county: 'Nairobi',
      }).success,
    ).toBe(false);
    expect(
      providerDiscoveryQuerySchema.safeParse({
        county: 'Nairobi',
        minRating: 5.1,
      }).success,
    ).toBe(false);
    expect(
      providerDiscoveryQuerySchema.safeParse({
        categoryId: 'solar_installation',
        domain: 'moving',
        county: 'Nairobi',
        sortBy: 'nearest',
      }).success,
    ).toBe(false);
  });
});
