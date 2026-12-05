import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class ProviderSignOutButton extends ConsumerWidget {
  const ProviderSignOutButton({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    return IconButton(
      tooltip: l10n.signOut,
      icon: const Icon(Icons.logout_rounded),
      onPressed: () async {
        try {
          await ref
              .read(authNotifierProvider.notifier)
              .handleAction(const AuthAction.logout());
        } on Exception {
          if (!context.mounted) return;
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text(
                'Signed out on this device, but the server session could not be revoked.',
              ),
            ),
          );
        } finally {
          if (context.mounted) context.go('/welcome');
        }
      },
    );
  }
}
