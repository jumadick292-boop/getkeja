// Customer moving-company discovery (Task 14.18) — search published moving
// companies by pickup/destination county and compare coverage + ratings.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_card_family.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_marketplace_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class MovingMarketplaceSearchPage extends ConsumerStatefulWidget {
  const MovingMarketplaceSearchPage({super.key});

  @override
  ConsumerState<MovingMarketplaceSearchPage> createState() =>
      _MovingMarketplaceSearchPageState();
}

class _MovingMarketplaceSearchPageState
    extends ConsumerState<MovingMarketplaceSearchPage> {
  final _pickup = TextEditingController();
  final _destination = TextEditingController();
  String? _key;

  @override
  void dispose() {
    _pickup.dispose();
    _destination.dispose();
    super.dispose();
  }

  void _search() {
    final pickup = _pickup.text.trim();
    if (pickup.isEmpty) return;
    final dest = _destination.text.trim();
    setState(() => _key = dest.isEmpty ? pickup : '$pickup|$dest');
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final results = _key == null
        ? null
        : ref.watch(movingCompanySearchProvider(_key!));
    return Scaffold(
      appBar: AppBar(title: const Text('Find moving companies')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: <Widget>[
          TextField(
            controller: _pickup,
            decoration: const InputDecoration(labelText: 'Pickup county'),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _destination,
            decoration: const InputDecoration(
              labelText: 'Destination county (optional)',
            ),
          ),
          const SizedBox(height: 12),
          FilledButton(onPressed: _search, child: const Text('Search')),
          const SizedBox(height: 16),
          if (results == null)
            const Text('Enter a pickup county to see eligible companies.')
          else
            results.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (e, _) => Text('Search failed: $e'),
              data: (rows) => rows.isEmpty
                  ? const Text('No companies cover that route yet.')
                  : Column(
                      children: rows.map((c) {
                        final name =
                            (c['display_name'] ??
                                    c['business_name'] ??
                                    'Company')
                                .toString();
                        final ratingValue = double.tryParse(
                          '${c['rating_avg'] ?? ''}',
                        );
                        final reviewCount = int.tryParse(
                          '${c['rating_count'] ?? ''}',
                        );
                        final verified = c['is_verified'] == true;
                        final cover =
                            (c['cover_image_url'] ?? c['logo_url']) as String?;
                        final description =
                            (c['description'] ?? c['tagline']) as String?;
                        return ServiceProviderCard(
                          name: name,
                          category: l10n.moving,
                          description: description,
                          location: [
                            if (c['pickup_county'] != null)
                              'Pickup: ${c['pickup_county']}',
                            if (c['destination_county'] != null)
                              'Destination: ${c['destination_county']}',
                          ].join(' · '),
                          imageUrl: cover,
                          rating: ratingValue,
                          reviewCount: reviewCount,
                          verified: verified,
                          actionLabel: l10n.requestMove,
                          onAction: () =>
                              context.pushNamed('moving-request-wizard'),
                          onTap: () => showDialog<void>(
                            context: context,
                            builder: (ctx) => AlertDialog(
                              title: Text(name),
                              content: Text(
                                description?.isNotEmpty == true
                                    ? description!
                                    : name,
                              ),
                              actions: [
                                TextButton(
                                  onPressed: () => Navigator.pop(ctx),
                                  child: Text(l10n.close),
                                ),
                                FilledButton(
                                  onPressed: () {
                                    Navigator.pop(ctx);
                                    context.pushNamed('moving-request-wizard');
                                  },
                                  child: Text(l10n.requestMove),
                                ),
                              ],
                            ),
                          ),
                        );
                      }).toList(),
                    ),
            ),
        ],
      ),
    );
  }
}
