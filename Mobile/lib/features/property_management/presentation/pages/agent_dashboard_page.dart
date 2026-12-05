library features.property_management.presentation.pages.agent_dashboard_page;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_shell.dart';

class AgentDashboardPage extends ConsumerStatefulWidget {
  const AgentDashboardPage({super.key});

  @override
  ConsumerState<AgentDashboardPage> createState() => _AgentDashboardPageState();
}

class _AgentDashboardPageState extends ConsumerState<AgentDashboardPage> {
  List<dynamic> _assignedViewings = [];
  List<dynamic> _assignedEnquiries = [];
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
      final v = await repo.getAgentAssignedViewings();
      final e = await repo.getAgentAssignedEnquiries();
      if (!mounted) return;
      setState(() {
        _assignedViewings = v;
        _assignedEnquiries = e;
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
      title: l10n.agentDashboard,
      currentPath: '/agent/dashboard',
      destinations: DashboardMenus.agent(l10n),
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
          : Column(
              children: [
                Text(
                  l10n.assignedViewings,
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
                Expanded(
                  child: _assignedViewings.isEmpty
                      ? Center(child: Text(l10n.noAssignedViewings))
                      : ListView.builder(
                          itemCount: _assignedViewings.length,
                          itemBuilder: (_, i) {
                            final v = _assignedViewings[i];
                            return ListTile(
                              title: Text(v['visitorName'] ?? l10n.visitor),
                              subtitle: Text(
                                '${v['propertyId']} — ${v['status']}',
                              ),
                              trailing: v['assignedToUserId'] != null
                                  ? const Icon(
                                      Icons.person,
                                      color: Colors.green,
                                    )
                                  : null,
                            );
                          },
                        ),
                ),
                Text(
                  l10n.assignedEnquiries,
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
                Expanded(
                  child: _assignedEnquiries.isEmpty
                      ? Center(child: Text(l10n.noAssignedEnquiries))
                      : ListView.builder(
                          itemCount: _assignedEnquiries.length,
                          itemBuilder: (_, i) {
                            final e = _assignedEnquiries[i];
                            return ListTile(
                              title: Text(
                                e['prospectiveRenterName'] ?? l10n.seeker,
                              ),
                              subtitle: Text(
                                '${e['propertyId']} — ${e['status']}',
                              ),
                              trailing: e['assignedToUserId'] != null
                                  ? const Icon(
                                      Icons.person,
                                      color: Colors.green,
                                    )
                                  : null,
                            );
                          },
                        ),
                ),
              ],
            ),
    );
  }
}
