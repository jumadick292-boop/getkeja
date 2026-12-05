// Account overview page showing account summary and navigation to sections.

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:dio/dio.dart';

import '../../../../app/theme/design_system.dart';
import '../../../../core/api/api_client.dart';
import '../../../../core/errors/app_exceptions.dart';
import '../../../../core/widgets/design_widgets.dart';
import '../../../authentication/presentation/state/auth_state.dart';
import '../../../profile/presentation/widgets/profile_photo_avatar.dart';
import '../../../../l10n/generated/app_localizations.dart';

class AccountOverviewPage extends ConsumerWidget {
  const AccountOverviewPage({super.key});

  List<_AccountSection> _sections(AppLocalizations l10n) => [
    _AccountSection(
      key: 'profile',
      title: l10n.profile,
      subtitle: l10n.editProfileDescription,
      icon: Icons.person_outline_rounded,
      route: '/account/profile',
    ),
    _AccountSection(
      key: 'profile_management',
      title: l10n.editProfile,
      subtitle: l10n.specializedProfilesDescription,
      icon: Icons.manage_accounts_outlined,
      route: '/account/profile/manage',
    ),
    _AccountSection(
      key: 'personal_information',
      title: l10n.personalInformation,
      subtitle: l10n.emailPhone,
      icon: Icons.person_outline_rounded,
      route: '/account/personal-information',
    ),
    _AccountSection(
      key: 'login_methods',
      title: l10n.passwordAndLogin,
      subtitle: l10n.changePasswordManageLogin,
      icon: Icons.lock_outline_rounded,
      route: '/account/login-methods',
    ),
    _AccountSection(
      key: 'two_factor',
      title: l10n.twoFactorAuthentication,
      subtitle: l10n.authenticatorSmsBackup,
      icon: Icons.shield_outlined,
      route: '/account/security/mfa',
    ),
    _AccountSection(
      key: 'connected_accounts',
      title: l10n.connectedAccounts,
      subtitle: l10n.googleAccountLinking,
      icon: Icons.link_outlined,
      route: '/account/connected-accounts',
    ),
    _AccountSection(
      key: 'sessions',
      title: l10n.activeSessions,
      subtitle: l10n.whereSignedIn,
      icon: Icons.devices_outlined,
      route: '/account/security/sessions',
    ),
    _AccountSection(
      key: 'devices',
      title: l10n.trustedDevices,
      subtitle: l10n.manageRegisteredDevices,
      icon: Icons.phone_android_outlined,
      route: '/account/security/devices',
    ),
    _AccountSection(
      key: 'security_activity',
      title: l10n.securityActivity,
      subtitle: l10n.recentSignInsSecurityEvents,
      icon: Icons.history_outlined,
      route: '/account/security-activity',
    ),
    _AccountSection(
      key: 'privacy',
      title: l10n.privacyAndData,
      subtitle: l10n.dataExportAccountDeletion,
      icon: Icons.privacy_tip_outlined,
      route: '/account/privacy',
    ),
    _AccountSection(
      key: 'preferences',
      title: l10n.preferencesAndNotifications,
      subtitle: l10n.regionalFormats,
      icon: Icons.tune_outlined,
      route: '/account/preferences',
    ),
    _AccountSection(
      key: 'notification_preferences',
      title: l10n.notificationPreferences,
      subtitle: l10n.emailNotificationsDescription,
      icon: Icons.notifications_outlined,
      route: '/account/preferences/notifications',
    ),
    _AccountSection(
      key: 'account_status',
      title: l10n.accountStatus,
      subtitle: l10n.verificationRestrictions,
      icon: Icons.badge_outlined,
      route: '/account/status',
    ),
    _AccountSection(
      key: 'organization_access',
      title: l10n.organizationAndAccess,
      subtitle: l10n.organizationMemberships,
      icon: Icons.groups_outlined,
      route: '/account/organization-access',
    ),
    _AccountSection(
      key: 'roles',
      title: 'Roles & profiles',
      subtitle: 'View authorized contexts and profile entry points',
      icon: Icons.switch_account_outlined,
      route: '/account/roles',
    ),
    _AccountSection(
      key: 'wallet',
      title: 'My Wallet',
      subtitle: 'Available balance, funding and transactions',
      icon: Icons.account_balance_wallet_outlined,
      route: '/wallet',
    ),
    _AccountSection(
      key: 'support',
      title: 'Help & support',
      subtitle: 'FAQs, support, terms and privacy',
      icon: Icons.support_agent_outlined,
      route: '/account/support',
    ),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authState = ref.watch(authNotifierProvider);
    final user = authState.user;
    final l10n = AppLocalizations.of(context)!;

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.account),
        actions: [
          IconButton(
            icon: const Icon(Icons.help_outline_rounded),
            onPressed: () => _showHelpDialog(context),
            tooltip: 'Help & support',
          ),
        ],
      ),
      body: user == null
          ? _buildUnauthenticatedView(context)
          : SingleChildScrollView(
              padding: AppSpacing.compactScreenPadding,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildAccountHeader(context, user),
                  const SizedBox(height: 16),
                  _buildAccountStatusCard(context, user),
                  const SizedBox(height: 16),
                  _buildQuickAccess(context),
                  const SizedBox(height: 16),
                  _buildSectionList(context),
                  const SizedBox(height: 24),
                  _buildAccountActions(context, ref),
                ],
              ),
            ),
    );
  }

  Widget _buildUnauthenticatedView(BuildContext context) {
    final theme = Theme.of(context);
    return Center(
      child: Padding(
        padding: AppSpacing.compactScreenPadding,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.account_circle_outlined,
              size: 80,
              color: theme.colorScheme.onSurfaceVariant,
            ),
            const SizedBox(height: 16),
            Text(
              'Sign in to manage your account',
              style: AppTypography.titleLarge.copyWith(
                fontSize: 20,
                color: theme.colorScheme.onSurface,
              ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 12),
            Text(
              'Access your personal information, security settings, and preferences.',
              style: AppTypography.bodyMedium.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 16),
            PrimaryButton(
              label: 'Sign in',
              onPressed: () => context.go('/sign-in'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildAccountHeader(BuildContext context, AuthUser user) {
    final theme = Theme.of(context);
    final hasEmail = user.email != null && user.email!.isNotEmpty;
    final hasPhone = user.phone != null && user.phone!.isNotEmpty;

    return AppCard(
      padding: AppSpacing.compactCardPadding,
      child: Row(
        children: [
          ProfilePhotoAvatar(
            radius: 36,
            initials: _getInitials(user.firstName, user.lastName),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${user.firstName} ${user.lastName}',
                  style: AppTypography.titleLarge.copyWith(
                    fontSize: 20,
                    color: theme.colorScheme.onSurface,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 4),
                if (hasEmail)
                  Row(
                    children: [
                      Icon(
                        Icons.email_outlined,
                        size: 16,
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          user.email!,
                          style: AppTypography.bodyMedium.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                if (hasPhone) ...[
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Icon(
                        Icons.phone_outlined,
                        size: 16,
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          user.phone!,
                          style: AppTypography.bodyMedium.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                ],
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: user.roles.map((role) {
                    return Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: theme.colorScheme.surfaceContainerHighest,
                        borderRadius: AppBorderRadius.roundRadius,
                      ),
                      child: Text(
                        _formatRole(role),
                        style: AppTypography.labelSmall.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    );
                  }).toList(),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAccountStatusCard(BuildContext context, AuthUser user) {
    final theme = Theme.of(context);
    final statusColor = _getStatusColor(theme, user.accountStatus);
    final statusIcon = _getStatusIcon(user.accountStatus);
    final statusLabel = _formatAccountStatus(user.accountStatus);

    return AppCard(
      padding: AppSpacing.compactCardPadding,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: statusColor.withValues(alpha: 0.1),
                  borderRadius: AppBorderRadius.mediumRadius,
                ),
                child: Icon(statusIcon, color: statusColor, size: 24),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Account status',
                      style: AppTypography.titleMedium.copyWith(
                        color: theme.colorScheme.onSurface,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: statusColor.withValues(alpha: 0.1),
                        borderRadius: AppBorderRadius.roundRadius,
                      ),
                      child: Text(
                        statusLabel,
                        style: AppTypography.labelMedium.copyWith(
                          color: statusColor,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              TextButton(
                onPressed: () => context.go('/account/status'),
                child: const Text('Details'),
              ),
            ],
          ),
          if (user.emailVerified || user.phoneVerified || user.mfaEnabled)
            const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if (user.emailVerified || user.phoneVerified) ...[
                _buildVerificationBadge(
                  context,
                  'Email',
                  user.emailVerified,
                  verifiedColor: theme.colorScheme.tertiary,
                ),
                _buildVerificationBadge(
                  context,
                  'Phone',
                  user.phoneVerified,
                  verifiedColor: theme.colorScheme.primary,
                ),
              ],
              if (user.mfaEnabled)
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: theme.colorScheme.secondary.withValues(alpha: 0.1),
                    borderRadius: AppBorderRadius.roundRadius,
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.shield_rounded,
                        size: 12,
                        color: theme.colorScheme.secondary,
                      ),
                      const SizedBox(width: 4),
                      Text(
                        'MFA enabled',
                        style: AppTypography.labelSmall.copyWith(
                          color: theme.colorScheme.secondary,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildVerificationBadge(
    BuildContext context,
    String label,
    bool verified, {
    required Color verifiedColor,
  }) {
    final theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: verified
            ? verifiedColor.withValues(alpha: 0.12)
            : theme.colorScheme.surfaceContainerHighest,
        borderRadius: AppBorderRadius.roundRadius,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            verified ? Icons.check_circle_rounded : Icons.circle_outlined,
            size: 12,
            color: verified
                ? verifiedColor
                : theme.colorScheme.onSurfaceVariant,
          ),
          const SizedBox(width: 3),
          Text(
            label,
            style: AppTypography.labelSmall.copyWith(
              color: verified
                  ? verifiedColor
                  : theme.colorScheme.onSurfaceVariant,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildQuickAccess(BuildContext context) {
    final theme = Theme.of(context);
    final items = <(String, IconData, String)>[
      ('My Wallet', Icons.account_balance_wallet_outlined, '/wallet'),
      ('My Roles', Icons.switch_account_outlined, '/account/roles'),
      ('Security', Icons.shield_outlined, '/account/security/mfa'),
      ('Notifications', Icons.notifications_outlined, '/account/preferences/notifications'),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Quick access',
          style: AppTypography.titleMedium.copyWith(
            color: theme.colorScheme.onSurface,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 12),
        GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: items.length,
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 2,
            crossAxisSpacing: 12,
            mainAxisSpacing: 12,
            mainAxisExtent: 88,
          ),
          itemBuilder: (context, index) {
            final item = items[index];
            return AppCard(
              onTap: () => context.push(item.$3),
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: theme.colorScheme.primaryContainer,
                      borderRadius: AppBorderRadius.mediumRadius,
                    ),
                    child: Icon(
                      item.$2,
                      color: theme.colorScheme.onPrimaryContainer,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      item.$1,
                      style: AppTypography.labelLarge.copyWith(
                        color: theme.colorScheme.onSurface,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
            );
          },
        ),
      ],
    );
  }

  Widget _buildSectionList(BuildContext context) {
    final theme = Theme.of(context);
    final l10n = AppLocalizations.of(context)!;
    final sections = _sections(l10n);
    final groups = <String, List<_AccountSection>>{
      'Personal': sections.where((section) =>
          const {'profile', 'personal_information', 'profile_management'}
              .contains(section.key)).toList(),
      'Workspaces': sections.where((section) =>
          const {'roles', 'organization_access'}
              .contains(section.key)).toList(),
      'Finance': sections.where((section) =>
          const {'wallet'}.contains(section.key)).toList(),
      'Security': sections.where((section) =>
          const {
            'login_methods',
            'two_factor',
            'connected_accounts',
            'sessions',
            'devices',
            'security_activity',
          }.contains(section.key)).toList(),
      'Preferences': sections.where((section) =>
          const {'preferences', 'notification_preferences'}
              .contains(section.key)).toList(),
      'Support': sections.where((section) =>
          const {'support'}.contains(section.key)).toList(),
      'Account management': sections.where((section) =>
          const {'account_status', 'privacy'}
              .contains(section.key)).toList(),
    };

    final children = <Widget>[];
    for (final entry in groups.entries) {
      if (entry.value.isEmpty) continue;
      children
        ..add(Text(
          entry.key,
          style: AppTypography.titleMedium.copyWith(
            color: theme.colorScheme.onSurface,
            fontWeight: FontWeight.w700,
          ),
        ))
        ..add(const SizedBox(height: 10));
      for (final section in entry.value) {
        children
          ..add(_buildSectionTile(context, section))
          ..add(const SizedBox(height: 2));
      }
      children.add(const SizedBox(height: 10));
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: children,
    );
  }

  Widget _buildSectionTile(BuildContext context, _AccountSection section) {
    final theme = Theme.of(context);

    return AppCard(
      margin: const EdgeInsets.only(bottom: 12),
      onTap: () => context.push(section.route),
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: theme.colorScheme.primaryContainer,
              borderRadius: AppBorderRadius.mediumRadius,
            ),
            child: Icon(
              section.icon,
              color: theme.colorScheme.onPrimaryContainer,
              size: 22,
            ),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  section.title,
                  style: AppTypography.bodyLarge.copyWith(
                    color: theme.colorScheme.onSurface,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  section.subtitle,
                  style: AppTypography.bodySmall.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          Icon(
            Icons.arrow_forward_ios_rounded,
            size: 16,
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ],
      ),
    );
  }

  Widget _buildAccountActions(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Account actions',
          style: AppTypography.titleMedium.copyWith(
            color: theme.colorScheme.onSurface,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 16),
        AppCard(
          padding: AppSpacing.compactCardPadding,
          child: Material(
            color: Colors.transparent,
            child: Column(
              children: [
                ListTile(
                  leading: Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: theme.colorScheme.surfaceContainerHighest,
                      borderRadius: AppBorderRadius.mediumRadius,
                    ),
                    child: Icon(
                      Icons.pause_circle_outline_rounded,
                      color: theme.colorScheme.onSurfaceVariant,
                      size: 20,
                    ),
                  ),
                  title: Text(
                    'Pause account',
                    style: AppTypography.bodyLarge.copyWith(
                      color: theme.colorScheme.onSurface,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  subtitle: Text(
                    'Pause access; restore it later using a verified email or phone',
                    style: AppTypography.bodySmall.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  trailing: const Icon(
                    Icons.arrow_forward_ios_rounded,
                    size: 16,
                  ),
                  onTap: () => _pauseAccount(context, ref),
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                ),
                const Divider(),
                ListTile(
                  leading: Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: theme.colorScheme.tertiaryContainer,
                      borderRadius: AppBorderRadius.mediumRadius,
                    ),
                    child: Icon(
                      Icons.download_outlined,
                      color: theme.colorScheme.onTertiaryContainer,
                      size: 20,
                    ),
                  ),
                  title: Text(
                    'Download your data',
                    style: AppTypography.bodyLarge.copyWith(
                      color: theme.colorScheme.onSurface,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  subtitle: Text(
                    'Request a copy of your account data',
                    style: AppTypography.bodySmall.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  trailing: const Icon(
                    Icons.arrow_forward_ios_rounded,
                    size: 16,
                  ),
                  onTap: () => context.go('/account/privacy'),
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                ),
                const Divider(),
                ListTile(
                  leading: Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: theme.colorScheme.errorContainer,
                      borderRadius: AppBorderRadius.mediumRadius,
                    ),
                    child: Icon(
                      Icons.delete_outline_rounded,
                      color: theme.colorScheme.onErrorContainer,
                      size: 20,
                    ),
                  ),
                  title: Text(
                    'Delete account',
                    style: AppTypography.bodyLarge.copyWith(
                      color: theme.colorScheme.error,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  subtitle: Text(
                    'Mark your account for deletion and revoke access',
                    style: AppTypography.bodySmall.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  trailing: const Icon(
                    Icons.arrow_forward_ios_rounded,
                    size: 16,
                  ),
                  onTap: () => _showDeleteAccountDialog(context),
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Future<void> _pauseAccount(BuildContext context, WidgetRef ref) async {
    final controller = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Pause your account?'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'You will be signed out. Restore your account later with a code sent to a verified email or phone. Recent MFA verification is required; enter your password too if your account has one.',
            ),
            const SizedBox(height: 16),
            TextField(
              controller: controller,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Current password'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Pause account'),
          ),
        ],
      ),
    );
    final password = controller.text;
    controller.dispose();
    if (confirmed != true || !context.mounted) return;

    try {
      await ref
          .read(apiClientProvider)
          .post<Map<String, dynamic>>(
            '/account/pause',
            data: {
              'confirmation': 'PAUSE',
              if (password.isNotEmpty) 'currentPassword': password,
            },
          );
      await ref
          .read(authNotifierProvider.notifier)
          .handleAction(const AuthAction.logoutAll());
      if (context.mounted) context.go('/welcome');
    } on DioException catch (error) {
      if (!context.mounted) return;
      final data = error.response?.data;
      final message = data is Map<String, dynamic> && data['message'] is String
          ? data['message'] as String
          : 'Unable to pause your account. Please try again.';
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(message)));
    } on AppException catch (error) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(error.message)));
    }
  }

  void _showHelpDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Help & Support'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _buildHelpItem(
              context,
              Icons.email_outlined,
              'Email support',
              'support@getkeja.com',
            ),
            const SizedBox(height: 12),
            _buildHelpItem(
              context,
              Icons.article_outlined,
              'Help center',
              'Visit help.getkeja.com for guides',
            ),
            const SizedBox(height: 12),
            _buildHelpItem(
              context,
              Icons.security_outlined,
              'Security concerns',
              'Report security issues to security@getkeja.com',
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  Widget _buildHelpItem(
    BuildContext context,
    IconData icon,
    String title,
    String subtitle,
  ) {
    final theme = Theme.of(context);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 20, color: theme.colorScheme.primary),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: AppTypography.bodyMedium.copyWith(
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                subtitle,
                style: AppTypography.bodySmall.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  void _showDeleteAccountDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(
          'Delete account?',
          style: AppTypography.titleMedium.copyWith(
            color: Theme.of(context).colorScheme.error,
          ),
        ),
        content: const Text(
          'This action is irreversible. All your data, including properties, tenancies, messages, and preferences will be permanently deleted. This cannot be undone.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () {
              Navigator.pop(context);
              context.go('/account/privacy');
            },
            style: FilledButton.styleFrom(
              backgroundColor: Theme.of(context).colorScheme.error,
            ),
            child: const Text('Proceed to deletion'),
          ),
        ],
      ),
    );
  }

  String _getInitials(String firstName, String lastName) {
    final first = firstName.isNotEmpty ? firstName[0].toUpperCase() : '';
    final last = lastName.isNotEmpty ? lastName[0].toUpperCase() : '';
    return '$first$last';
  }

  String _formatRole(String role) {
    return role
        .split('_')
        .map((part) => part[0].toUpperCase() + part.substring(1))
        .join(' ');
  }

  String _formatAccountStatus(String status) {
    switch (status) {
      case 'pending_verification':
        return 'Pending verification';
      case 'active':
        return 'Active';
      case 'suspended':
        return 'Suspended';
      case 'locked':
        return 'Locked';
      case 'deactivated':
        return 'Deactivated';
      case 'deleted':
        return 'Deleted';
      default:
        return status;
    }
  }

  Color _getStatusColor(ThemeData theme, String status) {
    switch (status) {
      case 'pending_verification':
        return theme.colorScheme.tertiary;
      case 'active':
        return theme.colorScheme.secondary;
      case 'suspended':
      case 'locked':
        return theme.colorScheme.error;
      case 'deactivated':
      case 'deleted':
        return theme.colorScheme.onSurfaceVariant;
      default:
        return theme.colorScheme.onSurfaceVariant;
    }
  }

  IconData _getStatusIcon(String status) {
    switch (status) {
      case 'pending_verification':
        return Icons.hourglass_top_rounded;
      case 'active':
        return Icons.check_circle_rounded;
      case 'suspended':
        return Icons.pause_circle_rounded;
      case 'locked':
        return Icons.lock_rounded;
      case 'deactivated':
      case 'deleted':
        return Icons.cancel_rounded;
      default:
        return Icons.help_outline_rounded;
    }
  }
}

class _AccountSection {
  final String key;
  final String title;
  final String subtitle;
  final IconData icon;
  final String route;

  const _AccountSection({
    required this.key,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.route,
  });
}
