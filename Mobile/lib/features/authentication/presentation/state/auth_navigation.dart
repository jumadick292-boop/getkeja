import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import '../../domain/central_management_access.dart';
import '../../domain/role_context.dart';
import 'auth_state.dart';

/// Routes completed auth actions from one place so required challenge/contact
/// data is not lost between individual auth screens.
void navigateForAuthState(
  BuildContext context,
  AuthState state, {
  String? email,
  String? phone,
  bool verificationDeliveryFailed = false,
}) {
  state.whenOrNull(
    authenticated: (_, _, _) {
      final user = state.user;
      final roles = user?.roles ?? const <String>[];
      final managementRoute = centralManagementHomeRoute(
        user?.permissions ?? const <String>[],
      );
      context.go(
        managementRoute ??
            homeRouteForAccount(
              roles: roles,
              registrationType: user?.registrationType,
              activeContext: user?.activeContext,
            ),
      );
    },
    mfaRequired: (challengeId, methods) {
      final uri = Uri(
        path: '/mfa/challenge',
        queryParameters: {
          'challengeId': challengeId,
          'methods': methods.join(','),
        },
      );
      context.go(uri.toString());
    },
    mfaEnrollmentRequired: (_) => context.go('/mfa/enroll'),
    verificationRequired: (type, _) {
      if (type == 'phone') {
        context.go('/verify-phone', extra: {'phone': phone});
      } else {
        context.go(
          '/verify-email',
          extra: {'email': email, 'deliveryFailed': verificationDeliveryFailed},
        );
      }
    },
  );
}
