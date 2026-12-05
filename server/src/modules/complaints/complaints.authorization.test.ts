import { describe, expect, it, vi } from 'vitest';

const authz = vi.hoisted(() => ({ hasPlatformAdminAccess: vi.fn() }));
const repo = vi.hoisted(() => ({ listAdminQueue: vi.fn() }));

vi.mock('../auth/authorization.service.js', () => authz);
vi.mock('./complaints.repository.js', () => repo);

import { listAdminQueue } from './complaints.service.js';

describe('complaint platform queue authorization', () => {
  it('denies moderators and other non-admin system roles', async () => {
    authz.hasPlatformAdminAccess.mockResolvedValue(false);
    await expect(listAdminQueue('moderator-user')).rejects.toThrow('Missing permission: complaint.manage');
    expect(repo.listAdminQueue).not.toHaveBeenCalled();
  });

  it('allows the canonical platform administrator with global role scope', async () => {
    authz.hasPlatformAdminAccess.mockResolvedValue(true);
    repo.listAdminQueue.mockResolvedValue([{ id: 'complaint-test' }]);
    await expect(listAdminQueue('super-admin')).resolves.toEqual([{ id: 'complaint-test' }]);
  });
});
