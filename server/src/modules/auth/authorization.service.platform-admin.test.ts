import { beforeEach, describe, expect, it, vi } from 'vitest';

const authRepository = vi.hoisted(() => ({
  findUserWithRolesById: vi.fn(),
  getUserGlobalRoleIds: vi.fn(),
  getUserOrganisationMemberships: vi.fn(),
  getUserActiveRoleAssignments: vi.fn(),
  getRolePermissions: vi.fn(),
  getAllPermissions: vi.fn(),
}));

vi.mock('./auth.repository.js', () => authRepository);
vi.mock('../../db/redis.js', () => ({
  getRedis: () => {
    throw new Error('Redis is not configured in this unit test');
  },
}));

import {
  hasFinancialAdminAccess,
  hasPlatformAdminAccess,
  resolveUserPermissions,
} from './authorization.service.js';
import type { AuthUser } from './auth.types.js';

const activeUser = (id: string): AuthUser => ({
  id,
  email: `${id}@example.test`,
  name: null,
  firstName: null,
  lastName: null,
  roles: [],
  isActive: true,
  isSuspended: false,
  isLocked: false,
  isDeactivated: false,
  emailVerified: true,
  phoneVerified: false,
  mfaEnabled: true,
  mfaEnrolledAt: new Date(),
  lastMfaVerifiedAt: new Date(),
  mfaEnrollmentRequired: false,
  accountStatus: 'active',
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
});

describe('canonical platform administrator authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authRepository.findUserWithRolesById.mockImplementation(async (userId: string) =>
      activeUser(userId),
    );
    authRepository.getUserGlobalRoleIds.mockImplementation(async (userId: string) => {
      if (userId === 'root') return ['super_admin'];
      if (userId === 'legacy-platform') return ['platform_admin'];
      if (userId === 'finance') return ['financial_admin'];
      if (userId === 'moderator') return ['moderator'];
      if (userId === 'support') return ['support_admin'];
      if (userId === 'security') return ['security_admin'];
      if (userId === 'compliance') return ['compliance_officer'];
      return [];
    });
    authRepository.getUserOrganisationMemberships.mockResolvedValue([]);
    authRepository.getUserActiveRoleAssignments.mockImplementation(async (userId: string) =>
      userId === 'scoped-root'
        ? [
            { roleId: 'super_admin', scope: 'resource', resourceType: 'property', resourceId: 'property-1' },
            { roleId: 'super_admin', scope: 'organization', organizationId: 'org-1' },
          ]
        : [],
    );
    authRepository.getRolePermissions.mockImplementation(async (roleId: string) => {
      if (['super_admin', 'platform_admin'].includes(roleId)) {
        return [
          { id: 'admin.roles.manage', category: 'admin' },
          { id: 'finance.overview.view', category: 'financial' },
          { id: 'wallet.admin.view', category: 'wallet' },
        ];
      }
      if (['moderator', 'support_admin', 'security_admin', 'compliance_officer'].includes(roleId)) {
        return [{ id: 'admin.roles.manage', category: 'admin' }];
      }
      return [];
    });
    authRepository.getAllPermissions.mockResolvedValue([
      { id: 'admin.roles.manage' },
      { id: 'finance.overview.view' },
      { id: 'wallet.admin.view' },
      { id: 'property.moderate' },
    ]);
  });

  it('resolves all current permissions only for an active global super_admin assignment', async () => {
    const permissions = await resolveUserPermissions('root');

    expect(permissions.permissions).toEqual(
      new Set([
        'admin.roles.manage',
        'finance.overview.view',
        'wallet.admin.view',
        'property.moderate',
      ]),
    );
    expect(permissions.globalRoles).toEqual(['super_admin']);
    expect(permissions.permissions.has('property.moderate')).toBe(true);
  });

  it('does not elevate scoped super_admin or legacy platform_admin assignments', async () => {
    for (const userId of ['scoped-root', 'legacy-platform']) {
      const permissions = await resolveUserPermissions(userId);
      expect(permissions.permissions.size).toBe(0);
      expect(await hasPlatformAdminAccess(userId)).toBe(false);
    }
  });

  it('does not resolve Admin permissions from restricted system-role grants', async () => {
    for (const userId of ['moderator', 'support', 'security', 'compliance']) {
      const permissions = await resolveUserPermissions(userId);
      expect(permissions.permissions.has('admin.roles.manage')).toBe(false);
    }
  });

  it('preserves narrow legacy financial access without treating it as platform administration', async () => {
    expect(await hasFinancialAdminAccess('finance')).toBe(true);
    expect(await hasPlatformAdminAccess('finance')).toBe(false);
    expect(await hasFinancialAdminAccess('legacy-platform')).toBe(false);
  });
});
