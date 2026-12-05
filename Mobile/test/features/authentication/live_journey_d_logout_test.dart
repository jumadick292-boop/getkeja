import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';

import 'live_auth_test_support.dart';

void main() {
  test('Journey D: logout, logout-all and session revocation', () async {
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
          lastName: 'LogoutD',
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
          methodName: 'Logout Journey Authenticator',
          makePrimary: true,
        ),
      );
      final enrollment = notifier.lastMfaEnrollment;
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

      await waitForNextTotpStep();

      final sessionsResponse = await api.get<Map<String, dynamic>>('/sessions');
      expect(sessionsResponse.statusCode, 200);
      final sessionsPayload = sessionsResponse.data?['data'];
      final sessions = sessionsPayload is Map<String, dynamic>
          ? sessionsPayload['sessions'] as List<dynamic>? ?? const <dynamic>[]
          : const <dynamic>[];
      expect(sessions, isNotEmpty);

      final refreshBeforeLogout = await tokenStorage.getRefreshToken();
      expect(refreshBeforeLogout, isNotEmpty);

      await notifier.handleAction(const AuthAction.logout());
      expect(notifier.state.isUnauthenticated, isTrue);
      expect(await tokenStorage.hasTokens(), isFalse);

      await expectLater(
        api.post<Map<String, dynamic>>(
          '/refresh',
          data: {'refreshToken': refreshBeforeLogout},
        ),
        throwsA(isA<DioException>()),
      );

      final revokedAfterLogout = await readRevocationState(fixture.phone);
      expect(revokedAfterLogout['activeSessions'], greaterThanOrEqualTo(0));

      final cleanStorage = MemoryStorage();
      final cleanTokenStorage = AuthTokenStorage(cleanStorage);
      final secondNotifier = AuthNotifier(
        ApiClient(tokenStorage: cleanTokenStorage),
        cleanTokenStorage,
      );
      await waitForNextTotpStep();
      await secondNotifier.handleAction(
        AuthAction.loginWithPhone(
          phone: fixture.phone,
          password: 'FlutterTest-123',
        ),
      );
      expect(secondNotifier.state.isMfaRequired, isTrue);

      final secondChallengeId = challengeIdFrom(secondNotifier.state);
      await secondNotifier.handleAction(
        AuthAction.verifyMfa(
          challengeId: secondChallengeId,
          totpCode: generateTotp(secret),
        ),
      );
      expect(secondNotifier.state.isAuthenticated, isTrue);

      final allRefresh = await cleanTokenStorage.getRefreshToken();
      await secondNotifier.handleAction(const AuthAction.logoutAll());
      expect(secondNotifier.state.isUnauthenticated, isTrue);

      await expectLater(
        api.post<Map<String, dynamic>>(
          '/refresh',
          data: {'refreshToken': allRefresh},
        ),
        throwsA(isA<DioException>()),
      );

      final revokedAfterLogoutAll = await readRevocationState(fixture.phone);
      expect(revokedAfterLogoutAll['activeSessions'], 0);
      expect(revokedAfterLogoutAll['activeRefreshTokens'], 0);
    });
  }, timeout: const Timeout(Duration(seconds: 90)));
}
