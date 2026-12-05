library features.property_management.presentation.widgets.stat_card;

import 'package:flutter/material.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';

class StatCard extends StatelessWidget {
  const StatCard({
    required this.label,
    required this.value,
    required this.icon,
    this.color,
    this.onTap,
    super.key,
  });

  final String label;
  final String value;
  final IconData icon;
  final Color? color;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return AppDashboardSummaryCard(
      label: label,
      value: value,
      icon: icon,
      color: color,
      onTap: onTap,
    );
  }
}
