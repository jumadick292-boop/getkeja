import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/theme/design_system.dart';
import '../../../../core/api/api_client.dart';
import '../../../../core/widgets/design_widgets.dart';
import '../../../authentication/presentation/widgets/role_context_switcher.dart';

class RolesAndProfilesPage extends ConsumerWidget {
  const RolesAndProfilesPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final roleContexts = ref.watch(_roleContextsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Roles & profiles')),
      body: roleContexts.when(
        loading: () => const AppListSkeleton(rows: 4),
        error: (_, _) => const AppNotice(
          message: 'Unable to load authorized roles.',
          type: NoticeType.error,
        ),
        data: (contexts) => ListView(
          padding: AppSpacing.compactScreenPadding,
          children: [
            const RoleContextSwitcher(compact: false),
            const SizedBox(height: 16),
            for (final contextEntry in contexts)
              AppCard(
                margin: const EdgeInsets.only(bottom: 12),
                onTap: contextEntry['available'] == true
                    ? () => _openProfileContext(context, contextEntry)
                    : null,
                child: Row(
                  children: [
                    Icon(
                      _iconForRole(contextEntry['role']?.toString()),
                      color: Theme.of(context).colorScheme.primary,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            _labelForRole(contextEntry['role']?.toString()),
                            style: AppTypography.bodyLarge,
                          ),
                          const SizedBox(height: 2),
                          Text(
                            contextEntry['available'] == true
                                ? 'Authorized context'
                                : 'Profile or onboarding required',
                            style: AppTypography.bodySmall,
                          ),
                        ],
                      ),
                    ),
                    const Icon(Icons.chevron_right_rounded),
                  ],
                ),
              ),
            const SizedBox(height: 8),
            AppCard(
              child: Text(
                'Provider profiles and organization memberships are listed only where your account is authorized. Selecting a role never grants permissions.',
                style: AppTypography.bodySmall,
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _openProfileContext(BuildContext context, Map<String, dynamic> entry) {
    final role = entry['role']?.toString();
    if (role == 'provider_profile') {
      context.push('/account/profile/manage');
    } else if (role == 'landlord' || role == 'property_manager') {
      context.push('/landlord');
    } else if (role == 'house_seeker' || role == 'tenant') {
      context.go('/house-seeker');
    } else if (role == 'organization_owner' ||
        role == 'organization_admin' ||
        role == 'organization_member') {
      context.push('/account/organization-access');
    }
  }

  IconData _iconForRole(String? role) {
    return switch (role) {
      'landlord' || 'property_manager' => Icons.home_work_outlined,
      'provider_profile' || 'service_provider' => Icons.handyman_outlined,
      'tenant' || 'house_seeker' => Icons.search_outlined,
      'organization_owner' ||
      'organization_admin' ||
      'organization_member' => Icons.groups_outlined,
      _ => Icons.badge_outlined,
    };
  }

  String _labelForRole(String? role) {
    return switch (role) {
      'house_seeker' => 'House Seeker',
      'tenant' => 'Tenant',
      'landlord' => 'Landlord',
      'property_manager' => 'Property manager',
      'provider_profile' => 'Service provider',
      'organization_owner' => 'Organization owner',
      'organization_admin' => 'Organization admin',
      'organization_member' => 'Organization member',
      _ => role?.replaceAll('_', ' ') ?? 'Account role',
    };
  }
}

final _roleContextsProvider = FutureProvider<List<Map<String, dynamic>>>((
  ref,
) async {
  final response = await ref
      .read(apiClientProvider)
      .get<Map<String, dynamic>>('/contexts');
  final data = response.data?['data'];
  final contexts = data is Map ? data['contexts'] : null;
  if (contexts is! List) return const [];
  return contexts.whereType<Map<String, dynamic>>().toList();
});
