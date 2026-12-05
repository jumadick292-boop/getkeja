import 'dart:convert';
import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';

class LiveAuthFixture {
  static Future<void> _tail = Future<void>.value();

  static Future<T> serialized<T>(Future<T> Function() action) async {
    final previous = _tail;
    final completion = Completer<void>();
    _tail = completion.future;
    await previous.catchError((Object _) {});
    try {
      return await action();
    } finally {
      completion.complete();
    }
  }

  LiveAuthFixture()
    : suffix = DateTime.now().microsecondsSinceEpoch,
      phone = '',
      email = '' {
    phone = '+2547${suffix.toString().substring(suffix.toString().length - 8)}';
    email = 'flutter-live-$suffix@example.com';
  }

  final int suffix;
  String phone;
  String email;

  Future<void> prepare() async {
    await cleanupAccount(phone, email);
  }
}

Future<void> cleanupAccount(String phone, String email) async {
  await _runDatabaseFixture('cleanup-account', <String>[phone, email]);
}

Future<void> markPhoneVerified(String phone) async {
  await _runDatabaseFixture('verify-phone', <String>[phone]);
}

Future<Map<String, int>> readRevocationState(String phone) async {
  final state =
      jsonDecode(await _runDatabaseFixture('revocation-state', <String>[phone]))
          as Map<String, dynamic>;
  return {
    'activeSessions': state['activeSessions'] as int,
    'activeRefreshTokens': state['activeRefreshTokens'] as int,
  };
}

Future<String> _runDatabaseFixture(
  String action,
  List<String> arguments,
) async {
  final candidates = <Directory>[Directory('server'), Directory('../server')];
  final serverDirectory = candidates.firstWhere(
    (directory) =>
        File('${directory.path}/tool/mobile-live-auth-fixture.ts').existsSync(),
    orElse: () => throw StateError(
      'Could not locate the backend live-auth fixture utility.',
    ),
  );
  final result = await Process.run('node', <String>[
    '--import',
    'tsx',
    'tool/mobile-live-auth-fixture.ts',
    action,
    ...arguments,
  ], workingDirectory: serverDirectory.path);
  if (result.exitCode != 0) {
    throw StateError(
      'Disposable test database fixture "$action" failed: ${result.stderr}',
    );
  }
  return result.stdout.toString().trim();
}

Future<void> waitForNextTotpStep() async {
  final now = DateTime.now().millisecondsSinceEpoch;
  final nextStep = ((now ~/ 30000) + 1) * 30000;
  await Future<void>.delayed(Duration(milliseconds: nextStep - now + 2500));
}

String generateTotp(String secret) {
  var counter = DateTime.now().millisecondsSinceEpoch ~/ 1000 ~/ 30;
  final counterBytes = Uint8List(8);
  for (var i = 7; i >= 0; i--) {
    counterBytes[i] = counter & 0xff;
    counter >>= 8;
  }
  final key = base32Decode(secret);
  final digest = Hmac(sha1, key).convert(counterBytes).bytes;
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

String challengeIdFrom(AuthState state) {
  switch (state) {
    case final dynamic value:
      final challengeId = value.challengeId;
      if (challengeId is String) return challengeId;
  }
  throw StateError('MFA challenge ID is missing');
}

class MemoryStorage implements SecureStorageService {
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
  Future<void> writeAll(Map<String, String> entries) async =>
      _values.addAll(entries);
}
