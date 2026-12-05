import type { AuthUser, Session } from './auth.types.js';

/** Applies uniformly across roles and login providers. */
export function requiresMfaEnrollment(user: AuthUser): boolean {
  return !user.mfaEnabled || !user.mfaEnrolledAt || user.mfaEnrollmentRequired;
}

/** A session is valid only when it was created after a successful MFA check. */
export function sessionHasCompletedMfa(user: AuthUser, session: Session): boolean {
  return !requiresMfaEnrollment(user) &&
    session.mfaVerifiedAt !== null &&
    session.createdAt >= session.mfaVerifiedAt &&
    (user.mfaEnrolledAt === null || session.mfaVerifiedAt >= user.mfaEnrolledAt);
}
