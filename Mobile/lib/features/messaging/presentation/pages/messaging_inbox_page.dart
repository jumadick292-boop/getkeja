import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../../../app/theme/design_system.dart';
import '../../../../core/widgets/design_widgets.dart';
import '../../../../core/widgets/dashboard_shell.dart';
import '../../../authentication/presentation/state/auth_state.dart';
import '../../../../l10n/generated/app_localizations.dart';
import '../state/messaging_state.dart';

class MessagingInboxPage extends ConsumerStatefulWidget {
  const MessagingInboxPage({super.key});

  @override
  ConsumerState<MessagingInboxPage> createState() => _MessagingInboxPageState();
}

class _MessagingInboxPageState extends ConsumerState<MessagingInboxPage> {
  final _searchController = TextEditingController();
  Timer? _searchTimer;
  String? _search;

  @override
  void dispose() {
    _searchTimer?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  void _onSearchChanged(String value) {
    _searchTimer?.cancel();
    _searchTimer = Timer(const Duration(milliseconds: 300), () {
      if (mounted)
        setState(() => _search = value.trim().isEmpty ? null : value.trim());
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final user = ref.watch(authNotifierProvider).user;
    final destinations = user?.permissions.contains('property.moderate') == true
        ? DashboardMenus.centralManagement(l10n, user!.permissions)
        : DashboardMenus.forRole(
            l10n,
            user?.activeContext ??
                (user?.roles.isNotEmpty == true ? user!.roles.first : null),
          );
    final conversations = ref.watch(messagingInboxProvider(_search));
    return DashboardShell(
      title: l10n.messages,
      currentPath: '/messages',
      destinations: destinations,
      body: Column(
        children: [
          Padding(
            padding: AppSpacing.compactScreenPadding,
            child: TextField(
              controller: _searchController,
              onChanged: _onSearchChanged,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                prefixIcon: const Icon(Icons.search_rounded),
                hintText: l10n.searchMessages,
                border: const OutlineInputBorder(),
              ),
            ),
          ),
          Expanded(
            child: conversations.when(
              loading: () => const AppListSkeleton(rows: 5),
              error: (_, __) => AppNotice(
                message: l10n.couldNotLoadMessages,
                type: NoticeType.error,
                actionLabel: l10n.retry,
                onAction: () => ref.invalidate(messagingInboxProvider(_search)),
              ),
              data: (items) => items.isEmpty
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(AppSpacing.lg),
                        child: AppDashboardEmptyState(
                          icon: Icons.forum_outlined,
                          title: l10n.noConversations,
                          message: l10n.noConversationsDescription,
                        ),
                      ),
                    )
                  : RefreshIndicator(
                      onRefresh: () async =>
                          ref.invalidate(messagingInboxProvider(_search)),
                      child: ListView.separated(
                        padding: AppSpacing.compactScreenPadding.copyWith(
                          top: AppSpacing.sm,
                          bottom: AppSpacing.lg,
                        ),
                        itemCount: items.length,
                        separatorBuilder: (_, __) =>
                            const SizedBox(height: AppSpacing.sm),
                        itemBuilder: (context, index) {
                          final conversation = items[index];
                          final unread =
                              (conversation['unreadCount'] as num?)?.toInt() ??
                              0;
                          final title =
                              (conversation['subject'] as String?)
                                      ?.trim()
                                      .isNotEmpty ==
                                  true
                              ? conversation['subject'] as String
                              : (conversation['propertyTitle'] as String?)
                                        ?.trim()
                                        .isNotEmpty ==
                                    true
                              ? conversation['propertyTitle'] as String
                              : l10n.messages;
                          final preview =
                              conversation['lastMessagePreview'] as String? ??
                              '';
                          final lastMessageAt = DateTime.tryParse(
                            conversation['lastMessageAt'] as String? ?? '',
                          );
                          final lastMessageLabel = lastMessageAt == null
                              ? ''
                              : DateFormat.yMMMd(
                                  l10n.localeName,
                                ).add_jm().format(lastMessageAt.toLocal());
                          final id = conversation['id'] as String?;
                          return AppCard(
                            padding: AppSpacing.compactCardPadding,
                            onTap: id == null
                                ? null
                                : () => context.pushNamed(
                                    'messaging-conversation',
                                    pathParameters: {'conversationId': id},
                                    extra: title,
                                  ),
                            child: Row(
                              children: [
                                CircleAvatar(
                                  backgroundColor: AppColors.brandTint,
                                  child: const Icon(
                                    Icons.forum_outlined,
                                    color: AppColors.brand,
                                  ),
                                ),
                                const SizedBox(width: AppSpacing.md),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        children: [
                                          Expanded(
                                            child: Text(
                                              title,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: AppTypography.titleSmall,
                                            ),
                                          ),
                                          Flexible(
                                            child: Text(
                                              '${conversation['participantCount'] ?? 0} ${l10n.participants}',
                                              textAlign: TextAlign.end,
                                              style: AppTypography.labelSmall
                                                  .copyWith(
                                                    color: AppColors.mutedText,
                                                  ),
                                            ),
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: AppSpacing.xs),
                                      Text(
                                        preview.isEmpty
                                            ? l10n.noMessages
                                            : preview,
                                        maxLines: 2,
                                        overflow: TextOverflow.ellipsis,
                                        style: AppTypography.bodySmall.copyWith(
                                          color: AppColors.mutedText,
                                        ),
                                      ),
                                      const SizedBox(height: AppSpacing.xs),
                                      Row(
                                        children: [
                                          Expanded(
                                            child: Text(
                                              '${conversation['status'] ?? ''}',
                                              style: AppTypography.labelSmall
                                                  .copyWith(
                                                    color: AppColors.mutedText,
                                                  ),
                                            ),
                                          ),
                                          if (lastMessageLabel.isNotEmpty)
                                            Padding(
                                              padding: const EdgeInsets.only(
                                                right: AppSpacing.sm,
                                              ),
                                              child: Text(
                                                lastMessageLabel,
                                                style: AppTypography.labelSmall
                                                    .copyWith(
                                                      color:
                                                          AppColors.mutedText,
                                                    ),
                                              ),
                                            ),
                                          if (unread > 0)
                                            Badge(label: Text('$unread')),
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
            ),
          ),
        ],
      ),
    );
  }
}
