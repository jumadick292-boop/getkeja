import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/pages/tenant_utilities_page.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/state/tenant_lifecycle_state.dart';

void main() {
  testWidgets('shows utility correction credit applied and available balances', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tenantUtilitiesProvider.overrideWith(
            (ref) async => <String, dynamic>{
              'charges': <Map<String, dynamic>>[],
              'meters': <Map<String, dynamic>>[],
              'credits': <Map<String, dynamic>>[
                <String, dynamic>{
                  'id': 'credit-1',
                  'adjustmentId': 'adjustment-1',
                  'amount': '25.00',
                  'amountApplied': '10.00',
                  'amountAvailable': '15.00',
                  'currency': 'KES',
                  'createdAt': '2026-03-01T00:00:00Z',
                },
              ],
            },
          ),
        ],
        child: const MaterialApp(home: TenantUtilitiesPage()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Utility correction credits'), findsOneWidget);
    expect(
      find.text('KES 25.00 issued · KES 10.00 applied'),
      findsOneWidget,
    );
    expect(find.text('KES 15.00 available'), findsOneWidget);
  });
}
