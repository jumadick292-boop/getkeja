import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/messaging/presentation/state/messaging_realtime_provider.dart';

void main() {
  group('buildMessagingRealtimeUri', () {
    test('converts an HTTP API URL to a ws URL and encodes the token', () {
      final uri = buildMessagingRealtimeUri(
        'http://localhost:4000',
        'access token&value',
      );

      expect(uri.scheme, 'ws');
      expect(uri.host, 'localhost');
      expect(uri.port, 4000);
      expect(uri.path, '/api/v1/messaging/realtime');
      expect(uri.queryParameters['access_token'], 'access token&value');
    });

    test('converts an HTTPS API URL to a secure wss URL', () {
      final uri = buildMessagingRealtimeUri(
        'https://api.example.test',
        'token',
      );

      expect(uri.scheme, 'wss');
      expect(uri.host, 'api.example.test');
      expect(uri.path, '/api/v1/messaging/realtime');
    });
  });

  test(
    'reports an error and does not connect without an access token',
    () async {
      final container = ProviderContainer(
        overrides: [
          authTokenStorageProvider.overrideWithValue(
            AuthTokenStorage(_FakeSecureStorage()),
          ),
        ],
      );
      addTearDown(container.dispose);
      final subscription = container.listen(
        messagingRealtimeStatusProvider('conversation-1'),
        (_, _) {},
      );
      addTearDown(subscription.close);

      expect(subscription.read().status, MessagingRealtimeStatus.connecting);
      await Future<void>.delayed(const Duration(milliseconds: 10));
      expect(subscription.read().status, MessagingRealtimeStatus.error);
    },
  );
}

class _FakeSecureStorage implements SecureStorageService {
  @override
  Future<void> delete(String key) async {}

  @override
  Future<void> deleteAll() async {}

  @override
  Future<bool> containsKey(String key) async => false;

  @override
  Future<String?> read(String key) async => null;

  @override
  Future<Map<String, String>> readAll() async => {};

  @override
  Future<void> write(String key, String value) async {}

  @override
  Future<void> writeAll(Map<String, String> entries) async {}
}
