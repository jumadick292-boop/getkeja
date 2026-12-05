import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/features/tenancies/presentation/state/tenancy_state.dart';

class LandlordPropertyTenanciesPage extends ConsumerWidget {
  const LandlordPropertyTenanciesPage({required this.propertyId, super.key});

  final String propertyId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tenantsAsync = ref.watch(landlordPropertyTenantsProvider(propertyId));
    final tenanciesAsync =
        ref.watch(landlordPropertyTenanciesProvider(propertyId));

    return Scaffold(
      appBar: AppBar(
        title: const Text('Tenants & Tenancies'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh),
            onPressed: () {
              ref.invalidate(landlordPropertyTenantsProvider(propertyId));
              ref.invalidate(landlordPropertyTenanciesProvider(propertyId));
            },
          ),
        ],
      ),
      body: SafeArea(
        child: tenantsAsync.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (error, _) => _ErrorView(
            error: error,
            onRetry: () {
              ref.invalidate(landlordPropertyTenantsProvider(propertyId));
              ref.invalidate(landlordPropertyTenanciesProvider(propertyId));
            },
          ),
          data: (tenants) => tenanciesAsync.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (error, _) => _ErrorView(
              error: error,
              onRetry: () =>
                  ref.invalidate(landlordPropertyTenanciesProvider(propertyId)),
            ),
            data: (tenancies) {
              final propertyTenancies =
                  tenancies.where((t) => t.propertyId == propertyId).toList();
              if (tenants.isEmpty && propertyTenancies.isEmpty) {
                return const Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(Icons.people_outline, size: 64, color: Colors.grey),
                      SizedBox(height: 12),
                      Text('No tenants or tenancies for this property'),
                    ],
                  ),
                );
              }
              return ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (propertyTenancies.isNotEmpty) ...[
                    const Text(
                      'Tenancies',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 8),
                    ...propertyTenancies.map(
                      (tenancy) => Card(
                        child: ListTile(
                          title: Text('Tenancy ${tenancy.statusLabel}'),
                          subtitle: Text(
                            'KES ${tenancy.rentAmount ?? 0} '
                            '• ${tenancy.startDate ?? 'Start date unavailable'}',
                          ),
                          trailing: const Icon(Icons.chevron_right),
                          onTap: () => context.push(
                            '/landlord/properties/$propertyId/tenancies/${tenancy.id}',
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                  ],
                  if (tenants.isNotEmpty) ...[
                    const Text(
                      'Tenant records',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 8),
                    ...tenants.map(
                      (tenant) => Card(
                        child: ListTile(
                          title: Text(
                            tenant.fullName.isEmpty
                                ? 'Tenant ${tenant.id}'
                                : tenant.fullName,
                          ),
                          subtitle: Text(
                            'Status: ${tenant.status}'
                            '${tenant.tenancyId == null ? '' : ' • Tenancy ${tenant.tenancyId}'}',
                          ),
                          trailing: tenant.tenancyId == null
                              ? null
                              : const Icon(Icons.chevron_right),
                          onTap: tenant.tenancyId == null
                              ? null
                              : () => context.push(
                                    '/landlord/properties/$propertyId/tenancies/${tenant.tenancyId}',
                                  ),
                        ),
                      ),
                    ),
                  ],
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

class _ErrorView extends StatelessWidget {
  const _ErrorView({required this.error, required this.onRetry});

  final Object error;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final message =
        error is AppException ? (error as AppException).message : '$error';
    final unauthorized = error is UnauthorizedException ||
        error is ForbiddenException;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              unauthorized ? Icons.lock_outline : Icons.error_outline,
              size: 64,
              color: unauthorized ? Colors.orange : Colors.red,
            ),
            const SizedBox(height: 12),
            Text(
              unauthorized
                  ? 'You are not authorized to view this property'
                  : 'Failed to load landlord records',
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 8),
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 16),
            OutlinedButton.icon(
              onPressed: onRetry,
              icon: const Icon(Icons.refresh),
              label: const Text('Retry'),
            ),
          ],
        ),
      ),
    );
  }
}
