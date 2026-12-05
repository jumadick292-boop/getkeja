import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/state/tenant_lifecycle_state.dart';

class TenantParticipantsPage extends ConsumerWidget {
  const TenantParticipantsPage({required this.tenancyId, super.key});

  final String tenancyId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(tenancyParticipantsProvider(tenancyId));
    return Scaffold(
      appBar: AppBar(title: const Text('Tenancy participants')),
      body: async.when(
        data: (participants) {
          if (participants.isEmpty) {
            return const Center(child: Text('No participants are listed for this tenancy.'));
          }
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: participants.length,
            separatorBuilder: (_, __) => const Divider(),
            itemBuilder: (context, index) {
              final p = participants[index];
              final name = (p['displayName'] as String?)?.isNotEmpty == true
                  ? p['displayName'] as String
                  : 'Participant';
              final role = (p['role'] as String? ?? 'co_tenant').replaceAll('_', ' ');
              final masked = p['maskedEmail'] as String?;
              return AppTile(
                leading: Icon(p['isSelf'] == true ? Icons.person : Icons.group),
                title: p['isPrimary'] == true ? '$name (primary)' : name,
                subtitle: [
                  role,
                  if (masked != null) masked,
                  if (p['isSelf'] == true) 'you',
                ].join(' · '),
              );
            },
          );
        },
        loading: () => const AppListSkeleton(rows: 3),
        error: (error, _) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Could not load participants: $error'),
              const SizedBox(height: 12),
              SecondaryButton(
                label: 'Retry',
                onPressed: () => ref.invalidate(tenancyParticipantsProvider(tenancyId)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}