import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:integration_test/integration_test.dart';
import 'dart:io';
import 'package:dio/dio.dart';
import 'package:get_keja_mobile/core/constants/app_constants.dart';
import 'package:get_keja_mobile/main.dart' as app;

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('fresh install can skip onboarding and reach welcome', (
    tester,
  ) async {
    const storage = FlutterSecureStorage();
    const sessionKeys = [
      AppConstants.accessTokenKey,
      AppConstants.refreshTokenKey,
      AppConstants.enrollmentTokenKey,
    ];
    final previousSession = <String, String?>{
      for (final key in sessionKeys) key: await storage.read(key: key),
    };
    final previousCompletion = await storage.read(
      key: AppConstants.onboardingCompletedKey,
    );
    addTearDown(() async {
      if (previousCompletion == null) {
        await storage.delete(key: AppConstants.onboardingCompletedKey);
      } else {
        await storage.write(
          key: AppConstants.onboardingCompletedKey,
          value: previousCompletion,
        );
      }
      for (final entry in previousSession.entries) {
        if (entry.value == null) {
          await storage.delete(key: entry.key);
        } else {
          await storage.write(key: entry.key, value: entry.value!);
        }
      }
    });
    for (final key in sessionKeys) {
      await storage.delete(key: key);
    }
    await storage.delete(key: AppConstants.onboardingCompletedKey);

    app.main();
    await tester.pumpAndSettle();
    await tester.pump(const Duration(seconds: 3));
    await tester.pumpAndSettle();

    expect(find.text('Find a place to call home'), findsOneWidget);
    await tester.tap(find.text('Skip'));
    await tester.pumpAndSettle();

    expect(find.text('GetKeja'), findsOneWidget);
    expect(find.text('Sign in'), findsOneWidget);
    expect(find.text('Create account'), findsOneWidget);
    expect(
      await storage.read(key: AppConstants.onboardingCompletedKey),
      'true',
    );
  });

  testWidgets(
    'real Dio auth routes reject invalid access and preserve verification boundaries',
    (tester) async {
      const baseUrl = String.fromEnvironment('API_BASE_URL');
      if (baseUrl.isEmpty) {
        fail('Run with --dart-define=API_BASE_URL=<backend-url>.');
      }

      final dio = Dio(
        BaseOptions(
          baseUrl: '$baseUrl/api/v1/auth',
          validateStatus: (status) => status != null,
          headers: const {'content-type': 'application/json'},
        ),
      );
      final suffix = DateTime.now().microsecondsSinceEpoch;
      final email = 'flutter-$suffix@example.com';
      final phone =
          '+2547${suffix.toString().substring(suffix.toString().length - 8)}';

      final protected = await dio.get<Map<String, dynamic>>('/me');
      expect(protected.statusCode, HttpStatus.unauthorized);

      final emailRegistration = await dio.post<Map<String, dynamic>>(
        '/register/email',
        data: {
          'firstName': 'Flutter',
          'lastName': 'Integration',
          'email': email,
          'password': 'FlutterTest-123',
          'accountType': 'house_seeker',
          'termsAccepted': true,
        },
      );
      expect(emailRegistration.statusCode, HttpStatus.created);

      final invalidPassword = await dio.post<Map<String, dynamic>>(
        '/login/email',
        data: {'email': email, 'password': 'WrongPassword-123'},
      );
      expect(invalidPassword.statusCode, HttpStatus.unauthorized);

      final unverifiedLogin = await dio.post<Map<String, dynamic>>(
        '/login/email',
        data: {'email': email, 'password': 'FlutterTest-123'},
      );
      expect(unverifiedLogin.statusCode, HttpStatus.ok);
      expect(
        unverifiedLogin.data?['data']['authenticationStatus'],
        'verification_required',
      );

      final phoneRegistration = await dio.post<Map<String, dynamic>>(
        '/register/phone',
        data: {
          'firstName': 'Flutter',
          'lastName': 'Integration',
          'phone': phone,
          'password': 'FlutterTest-123',
          'accountType': 'house_seeker',
          'termsAccepted': true,
        },
      );
      expect(phoneRegistration.statusCode, HttpStatus.created);

      final phoneLogin = await dio.post<Map<String, dynamic>>(
        '/login/phone',
        data: {'phone': phone, 'password': 'WrongPassword-123'},
      );
      expect(phoneLogin.statusCode, HttpStatus.unauthorized);

      final emailOtp = await dio.post<Map<String, dynamic>>(
        '/login/email/otp/request',
        data: {'email': email},
      );
      expect(emailOtp.statusCode, HttpStatus.ok);

      final phoneOtp = await dio.post<Map<String, dynamic>>(
        '/login/phone/otp/request',
        data: {'phone': phone},
      );
      expect(phoneOtp.statusCode, HttpStatus.ok);

      final googleInitiation = await dio.get<Map<String, dynamic>>('/google');
      expect(
        googleInitiation.statusCode,
        anyOf(HttpStatus.ok, HttpStatus.badRequest),
      );
    },
  );

  testWidgets('USB device can reach the configured backend health endpoint', (
    tester,
  ) async {
    const baseUrl = String.fromEnvironment('API_BASE_URL');
    if (baseUrl.isEmpty) {
      fail('Run with --dart-define=API_BASE_URL=<backend-url>.');
    }
    final client = HttpClient();
    addTearDown(client.close);

    final request = await client.getUrl(Uri.parse('$baseUrl/health'));
    final response = await request.close();
    final body = await response
        .transform(const SystemEncoding().decoder)
        .join();

    expect(response.statusCode, HttpStatus.ok, reason: body);
    expect(body, contains('"status":"ok"'));
  });
}
