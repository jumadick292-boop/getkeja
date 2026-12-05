// Provider moving marketplace management (Task 14.18) — publish the company
// profile and configure pricing rules + coverage routes.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_marketplace_state.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';

class ProviderMarketplacePage extends ConsumerStatefulWidget {
  const ProviderMarketplacePage({super.key, required this.profileId});

  final String profileId;

  @override
  ConsumerState<ProviderMarketplacePage> createState() => _ProviderMarketplacePageState();
}

class _ProviderMarketplacePageState extends ConsumerState<ProviderMarketplacePage> {
  bool _busy = false;

  Future<void> _run(Future<void> Function() action, String success) async {
    setState(() => _busy = true);
    try {
      await action();
      ref.invalidate(providerPricingRulesProvider(widget.profileId));
      ref.invalidate(providerCoverageRoutesProvider(widget.profileId));
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(success)));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _addRule() async {
    final type = TextEditingController(text: 'fixed');
    final amount = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Pricing rule'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            TextField(controller: type, decoration: const InputDecoration(labelText: 'Type (fixed/per_km/quotation_only)')),
            TextField(controller: amount, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Base amount (KES)')),
          ],
        ),
        actions: <Widget>[
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Add')),
        ],
      ),
    );
    if (ok != true) return;
    final ds = ref.read(movingRemoteDataSourceProvider);
    await _run(
      () async => ds.createPricingRule(<String, dynamic>{
        'profileId': widget.profileId,
        'ruleType': type.text.trim(),
        'baseAmount': double.tryParse(amount.text.trim()) ?? 0,
        'currency': 'KES',
      }),
      'Pricing rule added',
    );
  }

  Future<void> _publish() async {
    final ds = ref.read(movingRemoteDataSourceProvider);
    await _run(
      () async => ds.publishCompanyProfile(<String, dynamic>{'profileId': widget.profileId, 'action': 'publish'}),
      'Profile published',
    );
  }

  @override
  Widget build(BuildContext context) {
    final rules = ref.watch(providerPricingRulesProvider(widget.profileId));
    final routes = ref.watch(providerCoverageRoutesProvider(widget.profileId));
    return Scaffold(
      appBar: AppBar(
        title: const Text('Marketplace'),
        actions: <Widget>[
          IconButton(
            tooltip: 'Accepted quotations',
            icon: const Icon(Icons.task_alt),
            onPressed: () => context.pushNamed('provider-accepted-quotations'),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _busy ? null : _addRule,
        icon: const Icon(Icons.add),
        label: const Text('Pricing rule'),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: <Widget>[
          Row(
            children: <Widget>[
              Text('Pricing rules', style: Theme.of(context).textTheme.titleMedium),
              const Spacer(),
              TextButton.icon(onPressed: _busy ? null : _publish, icon: const Icon(Icons.publish), label: const Text('Publish')),
            ],
          ),
          rules.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => Text('Could not load rules: $e'),
            data: (rows) => rows.isEmpty
                ? const ListTile(title: Text('No pricing rules yet.'))
                : Column(
                    children: rows.map((r) => ListTile(
                          dense: true,
                          leading: const Icon(Icons.price_change_outlined),
                          title: Text((r['rule_type'] ?? '').toString().replaceAll('_', ' ')),
                          subtitle: Text('Base ${r['base_amount']} ${r['currency'] ?? 'KES'}'),
                          trailing: Text(r['is_active'] == false ? 'inactive' : 'active'),
                        )).toList(),
                  ),
          ),
          const Divider(height: 32),
          Text('Coverage routes', style: Theme.of(context).textTheme.titleMedium),
          routes.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => Text('Could not load routes: $e'),
            data: (rows) => rows.isEmpty
                ? const ListTile(title: Text('No inter-county routes yet.'))
                : Column(
                    children: rows.map((r) => ListTile(
                          dense: true,
                          leading: const Icon(Icons.route),
                          title: Text('${r['origin_county'] ?? '?'} → ${r['destination_county'] ?? '?'}'),
                          subtitle: Text((r['route_kind'] ?? '').toString()),
                        )).toList(),
                  ),
          ),
        ],
      ),
    );
  }
}