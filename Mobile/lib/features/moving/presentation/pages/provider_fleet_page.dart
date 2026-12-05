// Provider moving fleet management (Task 14.16) — vehicles + drivers with the
// full Task 14.15 account lifecycle (invite / resend / revoke / suspend /
// reactivate), verification status + reason, and vehicle availability control.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';

class ProviderFleetPage extends ConsumerStatefulWidget {
  const ProviderFleetPage({super.key, this.profileId});

  final String? profileId;

  @override
  ConsumerState<ProviderFleetPage> createState() => _ProviderFleetPageState();
}

class _ProviderFleetPageState extends ConsumerState<ProviderFleetPage> {
  bool _busy = false;

  Future<void> _run(Future<void> Function() action, String success) async {
    setState(() => _busy = true);
    try {
      await action();
      ref.invalidate(providerDriversProvider(widget.profileId));
      ref.invalidate(providerVehiclesProvider(widget.profileId));
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(success)));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final vehicles = ref.watch(providerVehiclesProvider(widget.profileId));
    final drivers = ref.watch(providerDriversProvider(widget.profileId));
    final ds = ref.read(movingRemoteDataSourceProvider);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Fleet'),
        actions: <Widget>[
          IconButton(
            tooltip: 'Marketplace',
            icon: const Icon(Icons.storefront),
            onPressed: () => context.pushNamed(
              'provider-moving-marketplace',
              queryParameters: <String, String>{'profileId': widget.profileId!},
            ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _busy ? null : () => _showInviteForm(context),
        icon: const Icon(Icons.person_add_alt),
        label: const Text('Invite driver'),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: <Widget>[
          Row(
            children: <Widget>[
              Text('Vehicles', style: Theme.of(context).textTheme.titleMedium),
              const Spacer(),
              TextButton.icon(onPressed: _busy ? null : () => _showVehicleForm(context), icon: const Icon(Icons.add), label: const Text('Add')),
            ],
          ),
          vehicles.when(
            data: (rows) => rows.isEmpty
                ? const ListTile(title: Text('No vehicles yet.'))
                : Column(
                    children: rows.map((v) {
                      final active = v['isActive'] ?? true;
                      return ListTile(
                        leading: const Icon(Icons.local_shipping_outlined),
                        title: Text(v['registrationNumber']?.toString() ?? 'Vehicle'),
                        subtitle: Text('${v['vehicleType'] ?? ''} · ${(v['status'] ?? '').toString().replaceAll('_', ' ')}'),
                        trailing: IconButton(
                          tooltip: active ? 'Deactivate' : 'Activate',
                          icon: Icon(active ? Icons.check_circle : Icons.cancel),
                          onPressed: _busy
                              ? null
                              : () => _run(
                                    () => ds.updateVehicle(v['id'] as String, <String, dynamic>{'isActive': !active}),
                                    active ? 'Vehicle deactivated' : 'Vehicle activated',
                                  ),
                        ),
                      );
                    }).toList(),
                  ),
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => Text('$e'),
          ),
          const SizedBox(height: 24),
          Text('Drivers', style: Theme.of(context).textTheme.titleMedium),
          drivers.when(
            data: (rows) => rows.isEmpty
                ? const ListTile(title: Text('No drivers yet.'))
                : Column(
                    children: rows.map((d) => _driverTile(context, d, ds)).toList(),
                  ),
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => Text('$e'),
          ),
        ],
      ),
    );
  }

  Widget _driverTile(BuildContext context, Map<String, dynamic> d, dynamic ds) {
    final id = d['id'] as String;
    final account = (d['accountStatus'] ?? 'uninvited').toString();
    final verification = (d['verificationStatus'] ?? 'draft').toString();
    final reason = d['verificationReason'] as String?;
    final pending = account == 'invited' || account == 'pending_activation';
    return Card(
      child: ListTile(
        leading: const Icon(Icons.person_outline),
        title: Text(d['fullName']?.toString() ?? 'Driver'),
        subtitle: Text(
          'ID: ${d['driverCode'] ?? '—'}\n'
          'Account: $account · Verification: $verification'
          '${reason != null ? '\nNote: $reason' : ''}'
          '${d['email'] != null ? '\n${d['email']}' : ''}',
        ),
        isThreeLine: true,
        onTap: () => context.pushNamed(
          'provider-driver-compliance',
          pathParameters: <String, String>{'driverId': id},
          queryParameters: <String, String>{if (widget.profileId != null) 'profileId': widget.profileId!},
        ),
        trailing: PopupMenuButton<String>(
          onSelected: (value) async {
            if (value == 'compliance') {
              context.pushNamed(
                'provider-driver-compliance',
                pathParameters: <String, String>{'driverId': id},
                queryParameters: <String, String>{if (widget.profileId != null) 'profileId': widget.profileId!},
              );
            } else if (value == 'resend') {
              await _run(() => ds.resendDriverInvitation(id), 'Invitation resent');
            } else if (value == 'revoke') {
              await _run(() => ds.revokeDriverInvitation(id), 'Invitation revoked');
            } else if (value == 'suspend') {
              await _run(() => ds.setDriverAccountStatus(id, 'suspended'), 'Driver suspended');
            } else if (value == 'reactivate') {
              await _run(() => ds.setDriverAccountStatus(id, 'active'), 'Driver reactivated');
            } else if (value == 'verify') {
              await _showVerificationForm(context, d);
            }
          },
          itemBuilder: (ctx) => <PopupMenuEntry<String>>[
            const PopupMenuItem<String>(value: 'compliance', child: Text('Compliance & availability')),
            if (pending) const PopupMenuItem<String>(value: 'resend', child: Text('Resend invitation')),
            if (pending) const PopupMenuItem<String>(value: 'revoke', child: Text('Revoke invitation')),
            const PopupMenuItem<String>(value: 'verify', child: Text('Set verification')),
            if (account == 'active') const PopupMenuItem<String>(value: 'suspend', child: Text('Suspend driver')),
            if (account == 'suspended') const PopupMenuItem<String>(value: 'reactivate', child: Text('Reactivate driver')),
          ],
        ),
      ),
    );
  }

  Future<void> _showInviteForm(BuildContext context) async {
    final name = TextEditingController();
    final email = TextEditingController();
    final phone = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Invite driver'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            TextField(controller: name, decoration: const InputDecoration(labelText: 'Full name')),
            TextField(controller: email, decoration: const InputDecoration(labelText: 'Email')),
            TextField(controller: phone, decoration: const InputDecoration(labelText: 'Phone (optional)')),
          ],
        ),
        actions: <Widget>[
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Invite')),
        ],
      ),
    );
    if (ok != true) return;
    final ds = ref.read(movingRemoteDataSourceProvider);
    await _run(
      () async {
        await ds.inviteDriver(<String, dynamic>{
          'fullName': name.text.trim(),
          'email': email.text.trim(),
          if (phone.text.trim().isNotEmpty) 'phone': phone.text.trim(),
        }, profileId: widget.profileId);
      },
      'Driver invited',
    );
  }

  Future<void> _showVerificationForm(BuildContext context, Map<String, dynamic> d) async {
    var status = (d['verificationStatus'] ?? 'draft').toString();
    final reason = TextEditingController(text: d['verificationReason']?.toString() ?? '');
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Set verification'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            DropdownButtonFormField<String>(
              value: status,
              items: const <DropdownMenuItem<String>>[
                DropdownMenuItem(value: 'draft', child: Text('Draft')),
                DropdownMenuItem(value: 'submitted', child: Text('Submitted')),
                DropdownMenuItem(value: 'approved', child: Text('Approved')),
                DropdownMenuItem(value: 'rejected', child: Text('Rejected')),
              ],
              onChanged: (v) => status = v ?? status,
            ),
            TextField(controller: reason, decoration: const InputDecoration(labelText: 'Reason / note')),
          ],
        ),
        actions: <Widget>[
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Save')),
        ],
      ),
    );
    if (ok != true) return;
    final ds = ref.read(movingRemoteDataSourceProvider);
    await _run(
      () => ds.updateDriver(d['id'] as String, <String, dynamic>{
        'verificationStatus': status,
        'verificationReason': reason.text.trim(),
      }),
      'Verification updated',
    );
  }

  Future<void> _showVehicleForm(BuildContext context) async {
    final reg = TextEditingController();
    final type = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add vehicle'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            TextField(controller: reg, decoration: const InputDecoration(labelText: 'Registration number')),
            TextField(controller: type, decoration: const InputDecoration(labelText: 'Vehicle type (e.g. 7-ton lorry)')),
          ],
        ),
        actions: <Widget>[
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Save')),
        ],
      ),
    );
    if (ok != true) return;
    final ds = ref.read(movingRemoteDataSourceProvider);
    await _run(
      () => ds.createVehicle(<String, dynamic>{'registrationNumber': reg.text.trim(), 'vehicleType': type.text.trim(), 'status': 'available'}, profileId: widget.profileId),
      'Vehicle added',
    );
  }
}