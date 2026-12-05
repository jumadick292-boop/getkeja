const centralManagementRoute = '/management';
const centralModerationRoute = '/management/moderation';
const moderationPermission = 'property.moderate';

String? centralManagementHomeRoute(Iterable<String> permissions) {
  if (permissions.contains(moderationPermission)) {
    return centralModerationRoute;
  }
  return null;
}

bool canAccessCentralManagementRoute(
  Iterable<String> permissions,
  String location,
) {
  if (location == centralManagementRoute) {
    return centralManagementHomeRoute(permissions) != null;
  }
  if (location == centralModerationRoute ||
      location.startsWith('$centralModerationRoute/')) {
    return permissions.contains(moderationPermission);
  }
  return false;
}
