import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';

import 'live_auth_test_support.dart';

void main() {
  test(
    'Flutter Dio completes phone, MFA, recovery, refresh and session journeys',
    () async {
      await LiveAuthFixture.serialized(() async {
        await Dio(
          BaseOptions(connectTimeout: const Duration(seconds: 5)),
        ).get<dynamic>('${ApiConfig.baseUrl}/health');

        final storage = _MemoryStorage();
        final tokenStorage = AuthTokenStorage(storage);
        final api = ApiClient(tokenStorage: tokenStorage);
        final notifier = AuthNotifier(api, tokenStorage);

        final suffix = DateTime.now().microsecondsSinceEpoch;
        final phone =
            '+2547${suffix.toString().substring(suffix.toString().length - 8)}';
        final email = 'flutter-live-$suffix@example.com';

        await cleanupAccount(phone, email);
        await notifier.handleAction(
          AuthAction.registerPhone(
            firstName: 'Flutter',
            lastName: 'Integration',
            phone: phone,
            password: 'FlutterTest-123',
            role: 'house_seeker',
            termsAccepted: true,
          ),
        );
        await markPhoneVerified(phone);

        await notifier.handleAction(
          AuthAction.loginWithPhone(phone: phone, password: 'FlutterTest-123'),
        );

        expect(notifier.state.isMfaEnrollmentRequired, isTrue);
        expect(await tokenStorage.getEnrollmentToken(), isNotEmpty);

        final unauthenticatedDio = Dio(
          BaseOptions(
            baseUrl: '${ApiConfig.baseUrl}/api/v1/auth',
            validateStatus: (status) => status != null,
          ),
        );
        final deniedBeforeMfa = await unauthenticatedDio
            .get<Map<String, dynamic>>('/me');
        expect(deniedBeforeMfa.statusCode, 401);

        await notifier.handleAction(
          const AuthAction.startMfaEnrollment(
            methodType: 'totp',
            methodName: 'Flutter Test Authenticator',
            makePrimary: true,
          ),
        );

        final enrollment = notifier.lastMfaEnrollment;
        expect(enrollment, isNotNull);
        final methodId = enrollment!['methodId'] as String;
        final secret = enrollment['secret'] as String;

        await notifier.handleAction(
          AuthAction.verifyMfaEnrollment(
            methodId: methodId,
            code: generateTotp(secret),
          ),
        );

        expect(notifier.state.isUnauthenticated, isTrue);

        await waitForNextTotpStep();

        await notifier.handleAction(
          AuthAction.loginWithPhone(phone: phone, password: 'FlutterTest-123'),
        );

        expect(notifier.state.isMfaRequired, isTrue);
        expect(notifier.state.user, isNull);

        final challengeId = _challengeId(notifier);

        await expectLater(
          notifier.handleAction(
            AuthAction.verifyMfa(challengeId: challengeId, totpCode: '000000'),
          ),
          throwsA(isA<Exception>()),
        );

        final challengeTotp = generateTotp(secret);
        await notifier.handleAction(
          AuthAction.verifyMfa(
            challengeId: challengeId,
            totpCode: challengeTotp,
          ),
        );

        expect(notifier.state.isAuthenticated, isTrue);
        expect(await tokenStorage.hasTokens(), isTrue);

        final authenticatedAccess = await api.get<Map<String, dynamic>>('/me');
        expect(authenticatedAccess.statusCode, 200);

        await notifier.handleAction(
          const AuthAction.addMfaMethod(
            methodType: 'recovery_codes',
            methodName: 'Flutter Recovery Codes',
            makePrimary: false,
          ),
        );

        final recoveryPayload = notifier.lastMfaEnrollment;
        expect(recoveryPayload, isNotNull);
        final recoveryCodes =
            (recoveryPayload!['recoveryCodes'] as List<dynamic>).cast<String>();
        expect(recoveryCodes, isNotEmpty);

        final oldRefreshToken = await tokenStorage.getRefreshToken();
        expect(oldRefreshToken, isNotEmpty);

        await notifier.handleAction(const AuthAction.refreshToken());
        expect(await tokenStorage.getAccessToken(), isNotEmpty);
        expect(await tokenStorage.getRefreshToken(), isNotEmpty);

        await expectLater(
          api.post<Map<String, dynamic>>(
            '/refresh',
            data: {'refreshToken': oldRefreshToken},
          ),
          throwsA(isA<Exception>()),
        );

        await waitForNextTotpStep();
        await notifier.handleAction(
          AuthAction.loginWithPhone(phone: phone, password: 'FlutterTest-123'),
        );
        expect(notifier.state.isMfaRequired, isTrue);
        await notifier.handleAction(
          AuthAction.verifyMfa(
            challengeId: _challengeId(notifier),
            totpCode: generateTotp(secret),
          ),
        );
        expect(notifier.state.isAuthenticated, isTrue);

        await notifier.handleAction(const AuthAction.getSessions());

        final sessionsResponse = await api.get<Map<String, dynamic>>(
          '/sessions',
        );
        final sessionsPayload = sessionsResponse.data?['data'];
        final sessions = sessionsPayload is Map<String, dynamic>
            ? sessionsPayload['sessions'] as List<dynamic>? ?? const <dynamic>[]
            : const <dynamic>[];
        final currentSession = sessions
            .whereType<Map<String, dynamic>>()
            .firstWhere(
              (session) => session['isCurrent'] == true,
              orElse: () => const <String, dynamic>{},
            );
        if (currentSession['id'] is String) {
          await api.delete<Map<String, dynamic>>(
            '/sessions/${currentSession['id']}',
          );
          await expectLater(
            api.get<Map<String, dynamic>>('/me'),
            throwsA(isA<Exception>()),
          );
          await notifier.handleAction(const AuthAction.restoreSession());
          expect(notifier.state.isUnauthenticated, isTrue);
        }

        final logoutRefreshToken = await tokenStorage.getRefreshToken();
        await notifier.handleAction(const AuthAction.logout());
        expect(notifier.state.isUnauthenticated, isTrue);
        expect(await tokenStorage.hasTokens(), isFalse);

        await expectLater(
          api.post<Map<String, dynamic>>(
            '/refresh',
            data: {'refreshToken': logoutRefreshToken},
          ),
          throwsA(isA<Exception>()),
        );

        await notifier.handleAction(
          AuthAction.loginWithPhone(phone: phone, password: 'FlutterTest-123'),
        );
        expect(notifier.state.isMfaRequired, isTrue);

        final recoveryChallengeId = _challengeId(notifier);
        await notifier.handleAction(
          AuthAction.verifyMfaRecoveryCode(
            challengeId: recoveryChallengeId,
            recoveryCode: recoveryCodes.first,
          ),
        );
        expect(notifier.state.isAuthenticated, isTrue);

        await expectLater(
          notifier.handleAction(
            AuthAction.verifyMfaRecoveryCode(
              challengeId: recoveryChallengeId,
              recoveryCode: recoveryCodes.first,
            ),
          ),
          throwsA(isA<Exception>()),
        );

        await notifier.handleAction(AuthAction.requestEmailOtp(email: email));
        await expectLater(
          notifier.handleAction(
            AuthAction.verifyEmailOtp(email: email, otp: '000000'),
          ),
          throwsA(isA<Exception>()),
        );

        await notifier.handleAction(AuthAction.requestPhoneOtp(phone: phone));
        await expectLater(
          notifier.handleAction(
            AuthAction.verifyPhoneOtp(phone: phone, otp: '000000'),
          ),
          throwsA(isA<Exception>()),
        );

        final logoutAllRefreshToken = await tokenStorage.getRefreshToken();
        try {
          await notifier.handleAction(const AuthAction.logoutAll());
        } on Exception {
          // Revoked sessions may legitimately reject logout-all with 401.
        }
        expect(notifier.state.isUnauthenticated, isTrue);
        expect(await tokenStorage.hasTokens(), isFalse);

        await expectLater(
          api.post<Map<String, dynamic>>(
            '/refresh',
            data: {'refreshToken': logoutAllRefreshToken},
          ),
          throwsA(isA<Exception>()),
        );
      });
    },
    timeout: const Timeout(Duration(seconds: 90)),
  );
}

String _challengeId(AuthNotifier notifier) {
  final state = notifier.state;
  if (!state.isMfaRequired) {
    throw StateError('MFA challenge state was not preserved');
  }
  switch (state) {
    case final dynamic value:
      final challengeId = value.challengeId;
      if (challengeId is String) return challengeId;
  }
  throw StateError('MFA challenge ID is missing');
}

Future<void> waitForNextTotpStep() async {
  final now = DateTime.now().millisecondsSinceEpoch;
  final nextStep = ((now ~/ 30000) + 1) * 30000;
  await Future<void>.delayed(Duration(milliseconds: nextStep - now + 1500));
}

String generateTotp(String secret) {
  var counter = DateTime.now().millisecondsSinceEpoch ~/ 1000 ~/ 30;
  final counterBytes = Uint8List(8);
  for (var i = 7; i >= 0; i--) {
    counterBytes[i] = counter & 0xff;
    counter >>= 8;
  }

  final key = base32Decode(secret);
  final hmac = Hmac(sha1, key).convert(counterBytes);
  final digest = hmac.bytes;
  final offset = digest[digest.length - 1] & 0x0f;
  final binary =
      ((digest[offset] & 0x7f) << 24) |
      ((digest[offset + 1] & 0xff) << 16) |
      ((digest[offset + 2] & 0xff) << 8) |
      (digest[offset + 3] & 0xff);
  return (binary % 1000000).toString().padLeft(6, '0');
}

Uint8List base32Decode(String input) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  final normalized = input
      .replaceAll('=', '')
      .replaceAll(' ', '')
      .toUpperCase();
  var buffer = 0;
  var bits = 0;
  final output = <int>[];
  for (final char in normalized.split('')) {
    final value = alphabet.indexOf(char);
    if (value < 0) continue;
    buffer = (buffer << 5) | value;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      output.add((buffer >> bits) & 0xff);
    }
  }
  return Uint8List.fromList(output);
}

class _MemoryStorage implements SecureStorageService {
  final Map<String, String> _values = {};

  @override
  Future<void> delete(String key) async => _values.remove(key);

  @override
  Future<void> deleteAll() async => _values.clear();

  @override
  Future<bool> containsKey(String key) async => _values.containsKey(key);

  @override
  Future<String?> read(String key) async => _values[key];

  @override
  Future<Map<String, String>> readAll() async => Map.of(_values);

  @override
  Future<void> write(String key, String value) async => _values[key] = value;

  @override
  Future<void> writeAll(Map<String, String> entries) async {
    _values.addAll(entries);
  }
}
