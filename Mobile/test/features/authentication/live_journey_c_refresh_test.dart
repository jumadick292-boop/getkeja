import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';

import 'live_auth_test_support.dart';

void main() {
  test('Journey C: refresh rotation and old-token replay', () async {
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
          lastName: 'RefreshC',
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
          methodName: 'Refresh Journey Authenticator',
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

      final oldRefreshToken = await tokenStorage.getRefreshToken();
      final oldAccessToken = await tokenStorage.getAccessToken();
      expect(oldRefreshToken, isNotEmpty);
      expect(oldAccessToken, isNotEmpty);

      await notifier.handleAction(const AuthAction.refreshToken());
      final rotatedRefreshToken = await tokenStorage.getRefreshToken();
      final rotatedAccessToken = await tokenStorage.getAccessToken();
      expect(rotatedRefreshToken, isNot(equals(oldRefreshToken)));
      expect(rotatedAccessToken, isNotEmpty);

      final verifyRotated = await api.post<Map<String, dynamic>>(
        '/refresh',
        data: {'refreshToken': rotatedRefreshToken},
      );
      expect(verifyRotated.statusCode, 200);

      await expectLater(
        api.post<Map<String, dynamic>>(
          '/refresh',
          data: {'refreshToken': oldRefreshToken},
        ),
        throwsA(isA<DioException>()),
      );

      final unauthenticatedDio = Dio(
        BaseOptions(
          baseUrl: '${ApiConfig.baseUrl}/api/v1/auth',
          validateStatus: (status) => status != null,
        ),
      );
      final revokedAccess = await unauthenticatedDio.get<Map<String, dynamic>>(
        '/me',
      );
      expect(revokedAccess.statusCode, 401);
    });
  }, timeout: const Timeout(Duration(seconds: 90)));
}
