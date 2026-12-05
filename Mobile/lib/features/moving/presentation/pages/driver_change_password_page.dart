// Driver first-login / self-service password change (Task 14.15).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/driver_portal_state.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';

class DriverChangePasswordPage extends ConsumerStatefulWidget {
  const DriverChangePasswordPage({super.key});

  @override
  ConsumerState<DriverChangePasswordPage> createState() => _DriverChangePasswordPageState();
}

class _DriverChangePasswordPageState extends ConsumerState<DriverChangePasswordPage> {
  final _current = TextEditingController();
  final _next = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() { _busy = true; _error = null; });
    try {
      final ds = ref.read(movingRemoteDataSourceProvider);
      await ds.driverChangePassword(currentPassword: _current.text, newPassword: _next.text);
      await ref.read(driverSelfProvider.notifier).load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Password updated')));
        Navigator.of(context).pop();
      }
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Change password')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            TextField(controller: _current, obscureText: true, decoration: const InputDecoration(labelText: 'Current password')),
            const SizedBox(height: 12),
            TextField(controller: _next, obscureText: true, decoration: const InputDecoration(labelText: 'New password')),
            const SizedBox(height: 20),
            if (_error != null) Text(_error!, style: const TextStyle(color: Colors.red)),
            FilledButton(
              onPressed: _busy ? null : _submit,
              child: Text(_busy ? 'Saving...' : 'Update password'),
            ),
          ],
        ),
      ),
    );
  }
}