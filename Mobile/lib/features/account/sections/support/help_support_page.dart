import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../app/theme/design_system.dart';
import '../../../../core/widgets/design_widgets.dart';

class HelpSupportPage extends StatelessWidget {
  const HelpSupportPage({super.key});

  Future<void> _open(String url) async {
    await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Help & support')),
      body: ListView(
        padding: AppSpacing.compactScreenPadding,
        children: [
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Get help with Get Keja',
                  style: AppTypography.titleMedium.copyWith(
                    color: theme.colorScheme.onSurface,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Open the existing Get Keja help, support and policy pages.',
                  style: AppTypography.bodyMedium.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          AppCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: [
                AppTile(
                  title: 'Help center',
                  subtitle: 'FAQs, guides and troubleshooting',
                  leading: const Icon(Icons.help_outline_rounded),
                  trailing: const Icon(Icons.open_in_new_rounded),
                  onTap: () => _open('https://help.getkeja.com'),
                ),
                const Divider(height: 1),
                AppTile(
                  title: 'Contact support',
                  subtitle: 'Open the existing Get Keja support page',
                  leading: const Icon(Icons.support_agent_outlined),
                  trailing: const Icon(Icons.open_in_new_rounded),
                  onTap: () => _open('https://getkeja.com/contact'),
                ),
                const Divider(height: 1),
                AppTile(
                  title: 'Privacy policy',
                  subtitle: 'How Get Keja uses and protects data',
                  leading: const Icon(Icons.privacy_tip_outlined),
                  trailing: const Icon(Icons.open_in_new_rounded),
                  onTap: () => _open('https://getkeja.com/privacy'),
                ),
                const Divider(height: 1),
                AppTile(
                  title: 'Terms of service',
                  subtitle: 'Rules and conditions for using Get Keja',
                  leading: const Icon(Icons.description_outlined),
                  trailing: const Icon(Icons.open_in_new_rounded),
                  onTap: () => _open('https://getkeja.com/terms'),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
