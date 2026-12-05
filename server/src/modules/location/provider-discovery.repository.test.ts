import { beforeEach, describe, expect, it, vi } from 'vitest';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../../db/pool.js', () => ({ pool: { query } }));

import { findProviders } from './provider-discovery.repository.js';
import { providerDiscoveryQuerySchema } from './provider-discovery.schema.js';

describe('findProviders', () => {
  beforeEach(() => {
    query.mockReset().mockResolvedValue({ rows: [] });
  });

  it('only searches approved, active providers with matching service coverage', async () => {
    const input = providerDiscoveryQuerySchema.parse({
      latitude: -1.28,
      longitude: 36.8,
      category: 'moving_service_provider',
    });
    expect(await findProviders(input)).toEqual({ rows: [], hasMore: false });
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("sp.verification_status = 'approved'");
    expect(sql).toContain('area.is_active = TRUE');
    expect(sql).toContain('area.is_active = TRUE');
    expect(sql).toContain('area.radius_km');
    expect(sql).toContain("u.account_status = 'active'");
    expect(sql).toContain("r.status = 'published'");
    expect(sql).not.toContain('tenant');
    expect(params).toContain('moving_service_provider');
  });

  it('returns only consented public phone data and separates verification identities', async () => {
    const input = providerDiscoveryQuerySchema.parse({
      categoryId: 'clean_home',
      domain: 'cleaning',
      county: 'Nairobi',
    });
    await findProviders(input);
    const [sql] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('o.public_call_enabled');
    expect(sql).toContain('sp.public_call_enabled');
    expect(sql).toContain('o.contact_phone');
    expect(sql).toContain('providerProfileVerified');
    expect(sql).toContain('organizationVerified');
    expect(sql).toContain(
      `(o.is_verified IS TRUE AND o.verification_status = 'verified') AS "organizationVerified"`,
    );
    expect(sql).toContain("o.verification_status = 'verified'");
    expect(sql).not.toContain('o.registration_number');
    expect(sql).not.toContain('o.tax_id');
    expect(sql).not.toContain('sp.contact_email');
    expect(sql).not.toContain('sp.contact_phone');
  });

  it('maps cleaning providers to cleaning and landscaping discovery domains', async () => {
    const input = providerDiscoveryQuerySchema.parse({
      latitude: -1.28,
      longitude: 36.8,
      category: 'cleaning_service_provider',
    });
    await findProviders(input);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('active_offering.domain = ANY($6::service_domain[])');
    expect(params).toContainEqual(['cleaning', 'landscaping']);
  });

  it('requires an active exact-category offering and scopes result offerings to it', async () => {
    const input = providerDiscoveryQuerySchema.parse({
      categoryId: 'solar_installation',
      domain: 'solar',
      county: 'Nairobi',
    });
    await findProviders(input);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('exact_offering.category_id = $7');
    expect(sql).toContain('exact_category.is_active = TRUE');
    expect(sql).toContain('o.category_id = $7');
    expect(sql).toContain('active_offering.status =');
    expect(sql).toContain('ORDER BY');
    expect(params).toEqual(
      expect.arrayContaining(['solar_installation', 'solar', '%Nairobi%']),
    );
  });

  it('supports public search, minimum published rating, sorting, and offsets', async () => {
    const input = providerDiscoveryQuerySchema.parse({
      latitude: -1.28,
      longitude: 36.8,
      search: 'solar',
      minRating: 4,
      sortBy: 'highest_rated',
      offset: 20,
      radiusKm: 30,
    });
    await findProviders(input);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('reviews."averageRating" >= $12');
    expect(sql).toContain("WHEN $13 = 'highest_rated'");
    expect(sql).toContain('LIMIT $5 + 1 OFFSET $15');
    expect(params).toEqual(expect.arrayContaining(['solar', 4, 'highest_rated', 30, 20]));
  });

  it('returns bounded published-only portfolio previews and public counts', async () => {
    const input = providerDiscoveryQuerySchema.parse({
      county: 'Nairobi',
      category: 'cleaning_service_provider',
    });
    await findProviders(input);
    const [sql] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('LIMIT 3');
    expect(sql).toContain("pm.publish_status = 'published'");
    expect(sql).toContain('AS "portfolioPhotoCount"');
    expect(sql).toContain('AS "portfolioVideoCount"');
    expect(sql).not.toContain('pm.public_id');
    expect(sql).not.toContain('pm.size_bytes');
  });
});
