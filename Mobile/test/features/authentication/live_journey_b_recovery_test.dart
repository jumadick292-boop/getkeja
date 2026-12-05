import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';

import 'live_auth_test_support.dart';

void main() {
  test('Journey B: recovery-code authentication and reuse', () async {
    await LiveAuthFixture.serialized(() async {
      final fixture = LiveAuthFixture();
      await fixture.prepare();

      final storage = MemoryStorage();
      final tokenStorage = AuthTokenStorage(storage);
      final api = ApiClient(tokenStorage: tokenStorage);
      final notifier = AuthNotifier(api, tokenStorage);

      await notifier.handleAction(
        AuthAction.registerPhone(
          firstName: 'Flutter',
          lastName: 'RecoveryB',
          phone: fixture.phone,
          password: 'FlutterTest-123',
          role: 'house_seeker',
          termsAccepted: true,
        ),
      );
      await markPhoneVerified(fixture.phone);

      await notifier.handleAction(
        AuthAction.loginWithPhone(
          phone: fixture.phone,
          password: 'FlutterTest-123',
        ),
      );

      await notifier.handleAction(
        const AuthAction.startMfaEnrollment(
          methodType: 'totp',
          methodName: 'Recovery Journey Authenticator',
          makePrimary: true,
        ),
      );
      final enrollment = notifier.lastMfaEnrollment;
      expect(enrollment, isNotNull);
      final secret = enrollment!['secret'] as String;
      final methodId = enrollment['methodId'] as String;

      await notifier.handleAction(
        AuthAction.verifyMfaEnrollment(
          methodId: methodId,
          code: generateTotp(secret),
        ),
      );
      await waitForNextTotpStep();

      await notifier.handleAction(
        AuthAction.loginWithPhone(
          phone: fixture.phone,
          password: 'FlutterTest-123',
        ),
      );
      final challengeId = challengeIdFrom(notifier.state);
      await notifier.handleAction(
        AuthAction.verifyMfa(
          challengeId: challengeId,
          totpCode: generateTotp(secret),
        ),
      );
      expect(notifier.state.isAuthenticated, isTrue);

      await notifier.handleAction(
        const AuthAction.addMfaMethod(
          methodType: 'recovery_codes',
          methodName: 'Journey B Recovery',
          makePrimary: false,
        ),
      );
      final recoveryPayload = notifier.lastMfaEnrollment;
      expect(recoveryPayload, isNotNull);
      final recoveryCodes = (recoveryPayload!['recoveryCodes'] as List<dynamic>)
          .cast<String>();
      expect(recoveryCodes, isNotEmpty);

      await notifier.handleAction(const AuthAction.logout());
      await notifier.handleAction(
        AuthAction.loginWithPhone(
          phone: fixture.phone,
          password: 'FlutterTest-123',
        ),
      );
      final recoveryChallengeId = challengeIdFrom(notifier.state);

      await notifier.handleAction(
        AuthAction.verifyMfaRecoveryCode(
          challengeId: recoveryChallengeId,
          recoveryCode: recoveryCodes.first,
        ),
      );
      expect(notifier.state.isAuthenticated, isTrue);
      expect((await api.get<Map<String, dynamic>>('/me')).statusCode, 200);

      await notifier.handleAction(const AuthAction.logout());
      await notifier.handleAction(
        AuthAction.loginWithPhone(
          phone: fixture.phone,
          password: 'FlutterTest-123',
        ),
      );
      final reuseChallengeId = challengeIdFrom(notifier.state);
      await expectLater(
        notifier.handleAction(
          AuthAction.verifyMfaRecoveryCode(
            challengeId: reuseChallengeId,
            recoveryCode: recoveryCodes.first,
          ),
        ),
        throwsA(isA<Exception>()),
      );
      expect(
        notifier.state.isUnauthenticated || notifier.state.isMfaRequired,
        isTrue,
      );
    });
  }, timeout: const Timeout(Duration(seconds: 90)));
}
