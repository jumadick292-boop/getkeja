import { describe, expect, it } from 'vitest';
import { requiresMfaEnrollment, sessionHasCompletedMfa } from './mfa-policy.js';
import type { AuthUser, Session } from './auth.types.js';

const verifiedAt = new Date('2026-11-29T10:00:00.000Z');
const baseUser = {
  id: 'user', email: 'user@example.com', name: null, firstName: null, lastName: null, roles: ['driver'],
  isActive: true, isSuspended: false, isLocked: false, isDeactivated: false,
  emailVerified: true, phoneVerified: false, mfaEnabled: true, mfaEnrolledAt: verifiedAt,
  lastMfaVerifiedAt: verifiedAt, mfaEnrollmentRequired: false, accountStatus: 'active', deletedAt: null,
  createdAt: verifiedAt, updatedAt: verifiedAt,
} as AuthUser;
const baseSession = { createdAt: new Date(verifiedAt.getTime() + 1), mfaVerifiedAt: verifiedAt } as unknown as Session;

describe('mandatory MFA policy', () => {
  it.each(['tenant', 'landlord', 'agent', 'caretaker', 'mover', 'driver', 'service_provider', 'admin'])(
    'does not exempt the %s role when no verified factor exists',
    (role) => {
      expect(requiresMfaEnrollment({ ...baseUser, roles: [role], mfaEnabled: false, mfaEnrolledAt: null, mfaEnrollmentRequired: false })).toBe(true);
    },
  );

  it('requires enrollment when an old account flag says MFA is optional', () => {
    expect(requiresMfaEnrollment({ ...baseUser, mfaEnabled: false, mfaEnrolledAt: null, mfaEnrollmentRequired: false })).toBe(true);
  });

  it('accepts a session only when it follows MFA verification', () => {
    expect(sessionHasCompletedMfa(baseUser, baseSession)).toBe(true);
    expect(sessionHasCompletedMfa(baseUser, { ...baseSession, createdAt: new Date(verifiedAt.getTime() - 1) } as Session)).toBe(false);
    expect(sessionHasCompletedMfa({ ...baseUser, mfaEnrollmentRequired: true }, baseSession)).toBe(false);
    expect(sessionHasCompletedMfa(baseUser, { ...baseSession, mfaVerifiedAt: null } as unknown as Session)).toBe(false);
  });
});
