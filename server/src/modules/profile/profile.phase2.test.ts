import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  profileQueue: vi.fn(),
  organizationQueue: vi.fn(),
}));

vi.mock('./profile.repository.js', () => ({
  listProfilesForReview: mocks.profileQueue,
  listOrganizationsForReview: mocks.organizationQueue,
}));

import { verification, organizations } from './profile.service.js';

describe('Phase 2 verification service inventory', () => {
  it('passes provider queue search, status, and pagination to the repository', async () => {
    mocks.profileQueue.mockResolvedValue({ rows: [{ id: 'profile-1' }], total: 1 });
    await expect(
      verification.queue({ search: 'Nairobi', status: 'submitted', limit: 20, offset: 40 }),
    ).resolves.toEqual({ rows: [{ id: 'profile-1' }], total: 1 });
    expect(mocks.profileQueue).toHaveBeenCalledWith({
      search: 'Nairobi',
      status: 'submitted',
      limit: 20,
      offset: 40,
    });
  });

  it('passes organization queue search, status, and pagination to the repository', async () => {
    mocks.organizationQueue.mockResolvedValue({ rows: [{ id: 'org-1' }], total: 1 });
    await expect(
      organizations.verificationQueue({ search: 'Keja', status: 'in_review', limit: 20, offset: 20 }),
    ).resolves.toEqual({ rows: [{ id: 'org-1' }], total: 1 });
    expect(mocks.organizationQueue).toHaveBeenCalledWith({
      search: 'Keja',
      status: 'in_review',
      limit: 20,
      offset: 20,
    });
  });
});
