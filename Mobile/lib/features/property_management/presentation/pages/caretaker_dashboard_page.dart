library features.property_management.presentation.pages.caretaker_dashboard_page;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_shell.dart';

class CaretakerDashboardPage extends ConsumerStatefulWidget {
  const CaretakerDashboardPage({super.key});

  @override
  ConsumerState<CaretakerDashboardPage> createState() =>
      _CaretakerDashboardPageState();
}

class _CaretakerDashboardPageState
    extends ConsumerState<CaretakerDashboardPage> {
  List<dynamic> _assignedViewings = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final repo = ref.read(propertyRepositoryProvider);
    try {
      final v = await repo.getCaretakerAssignedViewings();
      if (!mounted) return;
      setState(() {
        _assignedViewings = v;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString();
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return DashboardShell(
      title: l10n.caretakerDashboard,
      currentPath: '/caretaker/dashboard',
      destinations: DashboardMenus.caretaker(l10n),
      actions: [
        IconButton(
          icon: const Icon(Icons.refresh),
          tooltip: l10n.refresh,
          onPressed: _load,
        ),
      ],
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(child: Text(_error!))
          : _assignedViewings.isEmpty
          ? Center(child: Text(l10n.noAssignedViewings))
          : ListView.builder(
              itemCount: _assignedViewings.length,
              itemBuilder: (_, i) {
                final v = _assignedViewings[i];
                return ListTile(
                  title: Text(v['visitorName'] ?? l10n.visitor),
                  subtitle: Text('${_visitProperty(v, l10n)} — ${v['status']}'),
                  trailing: ElevatedButton(
                    onPressed: () =>
                        context.go('/caretaker/viewings/${v['id']}/coordinate'),
                    child: Text(l10n.coordinate),
                  ),
                );
              },
            ),
    );
  }

  String _visitProperty(Map<String, dynamic> v, AppLocalizations l10n) {
    return v['propertyId'] ?? l10n.unknown;
  }
}
