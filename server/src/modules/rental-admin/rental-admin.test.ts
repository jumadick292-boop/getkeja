import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  overview: vi.fn(),
  properties: vi.fn(),
  propertyDetail: vi.fn(),
  listings: vi.fn(),
  listingDetail: vi.fn(),
  applications: vi.fn(),
  applicationDetail: vi.fn(),
  tenancies: vi.fn(),
  tenancyDetail: vi.fn(),
}));

vi.mock('./rental-admin.repository.js', () => mocks);

import * as service from './rental-admin.service.js';
import {
  propertyAdminQuerySchema,
  listingAdminQuerySchema,
  applicationAdminQuerySchema,
  tenancyAdminQuerySchema,
} from './rental-admin.schema.js';

describe('rental operations Admin contracts', () => {
  it('validates pagination and property filters', () => {
    expect(propertyAdminQuerySchema.parse({
      search: 'Nairobi',
      status: 'published',
      propertyType: 'apartment',
      limit: '20',
      offset: '40',
    })).toMatchObject({ search: 'Nairobi', status: 'published', limit: 20, offset: 40 });
  });

  it('validates listing, application, and tenancy filters', () => {
    expect(listingAdminQuerySchema.parse({ status: 'published', limit: '10' }).limit).toBe(10);
    expect(applicationAdminQuerySchema.parse({ status: 'approved', offset: '20' }).offset).toBe(20);
    expect(tenancyAdminQuerySchema.parse({ status: 'active', limit: '25' }).limit).toBe(25);
  });

  it('delegates overview and all read directories to the repository', async () => {
    mocks.overview.mockResolvedValue({ totalProperties: 3 });
    mocks.properties.mockResolvedValue({ items: [], total: 0 });
    mocks.listings.mockResolvedValue({ items: [], total: 0 });
    mocks.applications.mockResolvedValue({ items: [], total: 0 });
    mocks.tenancies.mockResolvedValue({ items: [], total: 0 });

    await expect(service.overview()).resolves.toEqual({ totalProperties: 3 });
    await expect(service.properties({ limit: 20, offset: 0 })).resolves.toEqual({ items: [], total: 0 });
    await expect(service.listings({ limit: 20, offset: 0 })).resolves.toEqual({ items: [], total: 0 });
    await expect(service.applications({ limit: 20, offset: 0 })).resolves.toEqual({ items: [], total: 0 });
    await expect(service.tenancies({ limit: 20, offset: 0 })).resolves.toEqual({ items: [], total: 0 });
  });

  it('delegates detail lookups without mutation methods', async () => {
    mocks.propertyDetail.mockResolvedValue({ property: { id: 'property-1' } });
    mocks.listingDetail.mockResolvedValue({ listing: { id: 'listing-1' } });
    mocks.applicationDetail.mockResolvedValue({ application: { id: 'application-1' } });
    mocks.tenancyDetail.mockResolvedValue({ tenancy: { id: 'tenancy-1' } });

    await expect(service.propertyDetail('property-1')).resolves.toEqual({ property: { id: 'property-1' } });
    await expect(service.listingDetail('listing-1')).resolves.toEqual({ listing: { id: 'listing-1' } });
    await expect(service.applicationDetail('application-1')).resolves.toEqual({ application: { id: 'application-1' } });
    await expect(service.tenancyDetail('tenancy-1')).resolves.toEqual({ tenancy: { id: 'tenancy-1' } });
  });
});
