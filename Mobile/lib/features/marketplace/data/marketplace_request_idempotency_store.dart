import 'dart:convert';
import 'dart:math';

import '../../../../core/storage/secure_storage.dart';

class MarketplaceRequestIdempotencyStore {
  MarketplaceRequestIdempotencyStore(this._storage);

  final SecureStorageService _storage;

  Future<String> getOrCreate({
    required String userId,
    required String categoryId,
    required Map<String, dynamic> requestPayload,
  }) async {
    final storageKey = _storageKey(userId, categoryId);
    final fingerprint = _fingerprint(requestPayload);
    final existing = await _storage.read(storageKey);
    if (existing != null) {
      final record = jsonDecode(existing);
      if (record is Map<String, dynamic> &&
          record['fingerprint'] == fingerprint &&
          record['idempotencyKey'] is String) {
        return record['idempotencyKey'] as String;
      }
    }

    final key = _newIdempotencyKey();
    await _storage.write(
      storageKey,
      jsonEncode({'idempotencyKey': key, 'fingerprint': fingerprint}),
    );
    return key;
  }

  Future<void> clear({required String userId, required String categoryId}) =>
      _storage.delete(_storageKey(userId, categoryId));

  String _storageKey(String userId, String categoryId) =>
      'marketplace_request_idempotency_${userId}_$categoryId';

  String _newIdempotencyKey() {
    final random = Random.secure();
    return List<String>.generate(
      32,
      (_) => random.nextInt(16).toRadixString(16),
    ).join();
  }

  String _fingerprint(Object? value) {
    final canonicalJson = jsonEncode(_canonicalize(value));
    var hash = BigInt.parse('cbf29ce484222325', radix: 16);
    final prime = BigInt.parse('100000001b3', radix: 16);
    final mask = BigInt.parse('ffffffffffffffff', radix: 16);
    for (final byte in utf8.encode(canonicalJson)) {
      hash = ((hash ^ BigInt.from(byte)) * prime) & mask;
    }
    return hash.toRadixString(16).padLeft(16, '0');
  }

  Object? _canonicalize(Object? value) {
    if (value is Map) {
      final keys = value.keys.map((key) => key.toString()).toList()..sort();
      return <String, Object?>{
        for (final key in keys) key: _canonicalize(value[key]),
      };
    }
    if (value is List) return value.map(_canonicalize).toList();
    return value;
  }
}
