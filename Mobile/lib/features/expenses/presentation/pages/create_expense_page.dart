// Create property expense (Task 14.5).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/expenses/presentation/state/expenses_provider.dart';

class CreateExpensePage extends ConsumerStatefulWidget {
  const CreateExpensePage({super.key, required this.propertyId});
  final String propertyId;

  @override
  ConsumerState<CreateExpensePage> createState() => _CreateExpensePageState();
}

class _CreateExpensePageState extends ConsumerState<CreateExpensePage> {
  final _description = TextEditingController();
  final _amount = TextEditingController();
  final _reference = TextEditingController();
  String _currency = 'KES';
  bool _saving = false;

  @override
  void dispose() {
    _description.dispose();
    _amount.dispose();
    _reference.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final l = AppLocalizations.of(context)!;
    final amount = num.tryParse(_amount.text) ?? 0;
    if (_description.text.trim().isEmpty || amount <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.expenseAmount)));
      return;
    }
    setState(() => _saving = true);
    try {
      await ref.read(expensesRemoteDataSourceProvider).create(
            propertyId: widget.propertyId,
            description: _description.text.trim(),
            amount: amount,
            currency: _currency,
            expenseDate: DateTime.now().toIso8601String().substring(0, 10),
            referenceNumber: _reference.text.trim().isEmpty ? null : _reference.text.trim(),
          );
      if (mounted) Navigator.of(context).pop();
    } catch (_) {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context)!;
    return Scaffold(
      appBar: AppBar(title: Text(l.createExpense)),
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          TextField(controller: _description, decoration: InputDecoration(labelText: l.expenseDescription)),
          const SizedBox(height: AppSpacing.sm),
          TextField(controller: _amount, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: l.expenseAmount)),
          const SizedBox(height: AppSpacing.sm),
          DropdownButtonFormField<String>(
            initialValue: _currency,
            decoration: InputDecoration(labelText: l.expenseCurrency),
            items: const [DropdownMenuItem(value: 'KES', child: Text('KES')), DropdownMenuItem(value: 'USD', child: Text('USD'))],
            onChanged: (v) => setState(() => _currency = v ?? 'KES'),
          ),
          const SizedBox(height: AppSpacing.sm),
          TextField(controller: _reference, decoration: InputDecoration(labelText: l.expenseReference)),
          const SizedBox(height: AppSpacing.lg),
          FilledButton(
            onPressed: _saving ? null : _save,
            child: Text(_saving ? l.loading : l.save),
          ),
        ],
      ),
    );
  }
}