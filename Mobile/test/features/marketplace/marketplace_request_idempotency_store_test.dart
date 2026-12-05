import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/marketplace/data/marketplace_request_idempotency_store.dart';

void main() {
  group('MarketplaceRequestIdempotencyStore', () {
    test(
      'reuses a pending key across store instances for the same payload',
      () async {
        final storage = _MemorySecureStorage();
        final request = MarketplaceRequestIdempotencyStore(storage);
        final afterRestart = MarketplaceRequestIdempotencyStore(storage);
        const payload = {
          'categoryId': 'clean_home',
          'details': {
            'rooms': 2,
            'areas': ['kitchen', 'living room'],
          },
        };

        final firstKey = await request.getOrCreate(
          userId: 'customer-1',
          categoryId: 'clean_home',
          requestPayload: payload,
        );
        final retryKey = await afterRestart.getOrCreate(
          userId: 'customer-1',
          categoryId: 'clean_home',
          requestPayload: {
            'details': {
              'areas': ['kitchen', 'living room'],
              'rooms': 2,
            },
            'categoryId': 'clean_home',
          },
        );

        expect(retryKey, firstKey);
      },
    );

    test('rotates the pending key for a different payload', () async {
      final storage = _MemorySecureStorage();
      final store = MarketplaceRequestIdempotencyStore(storage);
      final firstKey = await store.getOrCreate(
        userId: 'customer-1',
        categoryId: 'clean_home',
        requestPayload: const {'description': 'Clean kitchen'},
      );
      final newKey = await store.getOrCreate(
        userId: 'customer-1',
        categoryId: 'clean_home',
        requestPayload: const {'description': 'Clean the whole house'},
      );

      expect(newKey, isNot(firstKey));
    });
  });
}

class _MemorySecureStorage implements SecureStorageService {
  final Map<String, String> _values = {};

  @override
  Future<bool> containsKey(String key) async => _values.containsKey(key);

  @override
  Future<void> delete(String key) async {
    _values.remove(key);
  }

  @override
  Future<void> deleteAll() async {
    _values.clear();
  }

  @override
  Future<String?> read(String key) async => _values[key];

  @override
  Future<Map<String, String>> readAll() async => Map.of(_values);

  @override
  Future<void> write(String key, String value) async {
    _values[key] = value;
  }

  @override
  Future<void> writeAll(Map<String, String> entries) async {
    _values.addAll(entries);
  }
}
