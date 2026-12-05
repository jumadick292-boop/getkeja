// Task 14.9 — Canonical role resolution & dashboard context.
// Source of truth:
//   - Account roles (authorization): role_assignments scope='global' (active, non-revoked, unexpired).
//   - Account role registry (display): user_roles (kept in sync for global roles).
//   - Organization/resource roles: role_assignments (org/resource scope) — never a dashboard context here.
// A provider profile is NOT proof of authorization; a client-supplied label is never trusted.
import * as repo from './auth.repository.js';
import { ForbiddenError, ValidationError } from '../../shared/errors.js';
import { resolveProviderContext } from '../provider/provider.authorization.js';

export type DashboardContext =
  | 'house-seeker'
  | 'landlord'
  | 'agent'
  | 'caretaker'
  | 'provider'
  | 'driver'
  | 'organization'
  | 'dashboard';

export interface RoleContextEntry {
  role: string;
  dashboard: DashboardContext;
  available: boolean;
}

// Map an account role to a dashboard context. Roles without a dedicated dashboard
// (agent, caretaker) are marked available=false so the client shows a safe landing state
// rather than routing into an unrelated dashboard.
const ROLE_DASHBOARD: Record<string, DashboardContext> = {
  house_seeker: 'house-seeker',
  tenant: 'house-seeker',
  landlord: 'landlord',
  property_manager: 'landlord',
  letting_agent: 'agent',
  caretaker: 'caretaker',
  driver: 'driver',
  moving_company: 'provider',
  individual_mover: 'provider',
  garbage_provider: 'provider',
  laundry_provider: 'provider',
  service_provider: 'provider',
  organization_owner: 'organization',
  organization_admin: 'organization',
  organization_member: 'organization',
};

const AVAILABLE_DASHBOARDS: ReadonlySet<DashboardContext> = new Set([
  'house-seeker',
  'landlord',
  'agent',
  'caretaker',
  'provider',
  'driver',
]);

export function dashboardForRole(role: string): DashboardContext | null {
  return ROLE_DASHBOARD[role] ?? null;
}

function isAvailable(dashboard: DashboardContext): boolean {
  return AVAILABLE_DASHBOARDS.has(dashboard);
}

export interface RoleContext {
  roles: string[];
  activeContext: string | null;
  contexts: RoleContextEntry[];
}

export async function resolveRoleContext(userId: string): Promise<RoleContext> {
  const roles = (await repo.listActiveGlobalRoles(userId)).sort();
  const contexts: RoleContextEntry[] = [];
  for (const role of roles) {
    const dashboard = dashboardForRole(role);
    if (dashboard) contexts.push({ role, dashboard, available: isAvailable(dashboard) });
  }

  // A verified provider capability is a switchable dashboard context, not an
  // account role. It is derived from approved/active backend profiles and
  // never changes the user's permission set.
  const hasProviderCapability = (await resolveProviderContext(userId)).isProvider;
  if (hasProviderCapability && !contexts.some((context) => context.role === 'provider_profile')) {
    contexts.push({ role: 'provider_profile', dashboard: 'provider', available: true });
  }

  const stored = await repo.getActiveRoleContext(userId);
  let activeContext: string | null = null;
  if (stored && (roles.includes(stored) || (stored === 'provider_profile' && hasProviderCapability))) {
    activeContext = stored;
  } else if (contexts.length > 0) {
    // Default to the first available context; otherwise the first context (safe landing).
    activeContext = (contexts.find(c => c.available) ?? contexts[0]!).role;
  }

  return { roles, activeContext, contexts };
}

export async function selectRoleContext(userId: string, role: string): Promise<RoleContext> {
  if (role === 'provider_profile') {
    if (!(await resolveProviderContext(userId)).isProvider) {
      throw new ForbiddenError('No approved provider capability is available');
    }
    await repo.setActiveRoleContext(userId, role);
    return resolveRoleContext(userId);
  }
  const roles = await repo.listActiveGlobalRoles(userId);
  if (!roles.includes(role)) {
    throw new ForbiddenError('You do not have an active assignment for that role');
  }
  if (!dashboardForRole(role)) {
    throw new ValidationError('That role has no dashboard context');
  }
  await repo.setActiveRoleContext(userId, role);
  return resolveRoleContext(userId);
}
