import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/validators/validators.dart';

void main() {
  test('accepts new Base32 recovery codes with presentation separators', () {
    expect(Validators.recoveryCode('ABCD2345-EFGH5672'), isNull);
    expect(Validators.recoveryCode('abcdefghijklmnop'), isNull);
  });

  test('accepts legacy recovery-code lengths during transition', () {
    expect(Validators.recoveryCode('ABCDE-ABCDE'), isNull);
  });

  test('rejects ambiguous alphabet characters and malformed lengths', () {
    expect(Validators.recoveryCode('ABCD0123-EFGH5672'), isNotNull);
    expect(Validators.recoveryCode('ABCDEFGH'), isNotNull);
    expect(Validators.recoveryCode('A' * 65), isNotNull);
  });
}
