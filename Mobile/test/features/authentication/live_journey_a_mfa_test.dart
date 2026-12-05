import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';

import 'live_auth_test_support.dart';

void main() {
  test('Journey A: MFA enrollment and challenge', () async {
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
          lastName: 'MfaA',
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
      expect(notifier.state.isMfaEnrollmentRequired, isTrue);

      final unauthenticatedDio = Dio(
        BaseOptions(
          baseUrl: '${ApiConfig.baseUrl}/api/v1/auth',
          validateStatus: (status) => status != null,
        ),
      );
      final protectedBeforeMfa = await unauthenticatedDio.get('/me');
      expect(protectedBeforeMfa.statusCode, 401);

      await notifier.handleAction(
        const AuthAction.startMfaEnrollment(
          methodType: 'totp',
          methodName: 'Journey A Authenticator',
          makePrimary: true,
        ),
      );
      final enrollment = notifier.lastMfaEnrollment;
      expect(enrollment, isNotNull);

      final methodId = enrollment!['methodId'] as String;
      final secret = enrollment['secret'] as String;
      await expectLater(
        notifier.handleAction(
          AuthAction.verifyMfaEnrollment(methodId: methodId, code: '000000'),
        ),
        throwsA(isA<Exception>()),
      );

      await notifier.handleAction(
        AuthAction.verifyMfaEnrollment(
          methodId: methodId,
          code: generateTotp(secret),
        ),
      );
      expect(notifier.state.isUnauthenticated, isTrue);

      await waitForNextTotpStep();
      await notifier.handleAction(
        AuthAction.loginWithPhone(
          phone: fixture.phone,
          password: 'FlutterTest-123',
        ),
      );
      expect(notifier.state.isMfaRequired, isTrue);

      final challengeId = challengeIdFrom(notifier.state);
      await expectLater(
        notifier.handleAction(
          AuthAction.verifyMfa(challengeId: challengeId, totpCode: '000000'),
        ),
        throwsA(isA<Exception>()),
      );

      await notifier.handleAction(
        AuthAction.verifyMfa(
          challengeId: challengeId,
          totpCode: generateTotp(secret),
        ),
      );
      expect(notifier.state.isAuthenticated, isTrue);

      final protectedAfterMfa = await api.get<Map<String, dynamic>>('/me');
      expect(protectedAfterMfa.statusCode, 200);
    });
  }, timeout: const Timeout(Duration(seconds: 90)));
}
