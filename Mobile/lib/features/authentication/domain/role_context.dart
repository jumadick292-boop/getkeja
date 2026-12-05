// Task 14.9 — centralized role → dashboard context resolution.
// The backend is the source of truth for roles (AuthUser.roles / contexts from /auth/contexts).
// This helper only maps authoritative role IDs to existing routes; it never grants permissions.

/// Dashboard context identifiers (mirror backend role-context.service.ts).
enum DashboardContext { houseSeeker, landlord, agent, caretaker, provider, driver, organization, dashboard }

/// Map an authoritative account role ID to a dashboard context, or null if none.
DashboardContext? dashboardForRole(String role) {
  switch (role) {
    case 'house_seeker':
    case 'tenant':
      return DashboardContext.houseSeeker;
    case 'landlord':
    case 'property_manager':
      return DashboardContext.landlord;
    case 'letting_agent':
      return DashboardContext.agent;
    case 'caretaker':
      return DashboardContext.caretaker;
    case 'driver':
      return DashboardContext.driver;
    case 'moving_company':
    case 'individual_mover':
    case 'garbage_provider':
    case 'laundry_provider':
    case 'service_provider':
    case 'provider_profile':
      return DashboardContext.provider;
    case 'organization_owner':
    case 'organization_admin':
    case 'organization_member':
      return DashboardContext.organization;
    default:
      return null;
  }
}

/// Contexts that have a real, implemented dashboard route.
bool contextHasDashboard(DashboardContext context) {
  switch (context) {
    case DashboardContext.houseSeeker:
    case DashboardContext.landlord:
    case DashboardContext.provider:
    case DashboardContext.driver:
    case DashboardContext.agent:
    case DashboardContext.caretaker:
      return true;
    case DashboardContext.organization:
    case DashboardContext.dashboard:
      return false;
  }
}

/// The landing route for a dashboard context.
String routeForContext(DashboardContext context) {
  switch (context) {
    case DashboardContext.houseSeeker:
      return '/house-seeker';
    case DashboardContext.landlord:
      return '/landlord';
    case DashboardContext.provider:
      return '/provider/dashboard';
    case DashboardContext.driver:
      return '/driver';
    case DashboardContext.agent:
      return '/agent';
    case DashboardContext.caretaker:
      return '/caretaker';
    // Organization has no dedicated dashboard yet: safe generic landing.
    case DashboardContext.organization:
    case DashboardContext.dashboard:
      return '/dashboard';
  }
}

/// Resolve the home route for an account from its authoritative roles and the
/// optional active context. Falls back to the generic dashboard.
String homeRouteForRoles(List<String> roles, {String? activeContext}) {
  final contexts = roles
      .map(dashboardForRole)
      .whereType<DashboardContext>()
      .where(contextHasDashboard)
      .toList();

  if (activeContext != null && roles.contains(activeContext)) {
    final active = dashboardForRole(activeContext);
    if (active != null && contextHasDashboard(active)) {
      return routeForContext(active);
    }
  }

  // Preference order when multiple contexts are available.
  const preference = [
    DashboardContext.landlord,
    DashboardContext.houseSeeker,
    DashboardContext.provider,
    DashboardContext.driver,
    DashboardContext.agent,
    DashboardContext.caretaker,
  ];
  for (final preferred in preference) {
    if (contexts.contains(preferred)) return routeForContext(preferred);
  }
  if (contexts.isNotEmpty) return routeForContext(contexts.first);
  return '/dashboard';
}

/// Registration type selects the first experience only; it never grants roles.
String homeRouteForAccount({
  required List<String> roles,
  required String? registrationType,
  String? activeContext,
}) {
  if (activeContext == 'provider_profile') return '/provider/dashboard';
  final hasProviderRole = roles.any((role) =>
      const {'moving_company', 'individual_mover', 'garbage_provider',
        'laundry_provider', 'service_provider', 'landlord', 'property_manager',
        'letting_agent', 'caretaker'}.contains(role));
  if (registrationType == 'service_provider' && !hasProviderRole) {
    return '/provider/onboarding';
  }
  return homeRouteForRoles(roles, activeContext: activeContext);
}

/// Roles that may access a given protected dashboard route prefix.
bool canAccessDashboardRoute(List<String> roles, String location) {
  if (location.startsWith('/landlord')) {
    return roles.any((r) => dashboardForRole(r) == DashboardContext.landlord);
  }
  if (location.startsWith('/house-seeker') || location.startsWith('/tenant')) {
    return roles.any(
      (r) =>
        dashboardForRole(r) == DashboardContext.houseSeeker ||
        r == 'tenant',
    );
  }
  if (location.startsWith('/provider')) {
    return roles.any((r) => dashboardForRole(r) == DashboardContext.provider);
  }
  if (location.startsWith('/driver')) {
    return roles.contains('driver');
  }
  if (location.startsWith('/agent')) {
    return roles.any((r) => dashboardForRole(r) == DashboardContext.agent);
  }
  if (location.startsWith('/caretaker')) {
    return roles.any((r) => dashboardForRole(r) == DashboardContext.caretaker);
  }
  return true;
}
