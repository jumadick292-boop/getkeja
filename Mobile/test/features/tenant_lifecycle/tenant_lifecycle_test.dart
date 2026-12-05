import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/data/tenant_lifecycle_remote_datasource.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/pages/lifecycle_requests_page.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/pages/tenant_utilities_page.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/pages/tenant_participants_page.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/pages/tenant_maintenance_detail_page.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/state/tenant_lifecycle_state.dart';

class _FakeLifecycleDataSource extends TenantLifecycleRemoteDataSource {
  _FakeLifecycleDataSource() : super(Dio());

  int commentCalls = 0;
  String? lastComment;

  @override
  Future<void> addMaintenanceComment(String requestId, String content) async {
    commentCalls++;
    lastComment = content;
  }

  @override
  Future<void> submitResolutionFeedback(String requestId,
      {required String outcome, String? comment}) async {}
}

void main() {
  testWidgets('lifecycle requests page shows empty state', (tester) async {
    await tester.pumpWidget(ProviderScope(
      overrides: [
        lifecycleRequestsProvider.overrideWith((ref) async => <Map<String, dynamic>>[]),
      ],
      child: const MaterialApp(home: LifecycleRequestsPage()),
    ));
    await tester.pumpAndSettle();
    expect(find.text('No tenancy requests yet.'), findsOneWidget);
  });

  testWidgets('lifecycle requests page renders a request status', (tester) async {
    await tester.pumpWidget(ProviderScope(
      overrides: [
        lifecycleRequestsProvider.overrideWith((ref) async => <Map<String, dynamic>>[
          <String, dynamic>{'requestType': 'renewal', 'status': 'under_review', 'message': 'Please renew'},
        ]),
      ],
      child: const MaterialApp(home: LifecycleRequestsPage()),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Renewal request'), findsOneWidget);
    expect(find.text('under review'), findsOneWidget);
  });

  testWidgets('utilities page shows authoritative charges', (tester) async {
    await tester.pumpWidget(ProviderScope(
      overrides: [
        tenantUtilitiesProvider.overrideWith((ref) async => <String, dynamic>{
          'charges': <dynamic>[
            <String, dynamic>{'description': 'Water', 'invoiceNumber': 'INV-1', 'amount': '3000.00', 'currency': 'KES', 'dueDate': '2026-12-01'},
          ],
          'meters': <dynamic>[],
        }),
      ],
      child: const MaterialApp(home: TenantUtilitiesPage()),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Water'), findsOneWidget);
    expect(find.text('KES 3000.00'), findsOneWidget);
  });

  testWidgets('utilities page shows empty state', (tester) async {
    await tester.pumpWidget(ProviderScope(
      overrides: [
        tenantUtilitiesProvider.overrideWith((ref) async => <String, dynamic>{'charges': <dynamic>[], 'meters': <dynamic>[]}),
      ],
      child: const MaterialApp(home: TenantUtilitiesPage()),
    ));
    await tester.pumpAndSettle();
    expect(find.textContaining('No utility charges'), findsOneWidget);
  });

  testWidgets('participants page respects privacy (masked email, self flag)', (tester) async {
    await tester.pumpWidget(ProviderScope(
      overrides: [
        tenancyParticipantsProvider('t1').overrideWith((ref) async => <Map<String, dynamic>>[
          <String, dynamic>{
            'displayName': 'Jane Doe',
            'role': 'primary_tenant',
            'isPrimary': true,
            'maskedEmail': 'ja***@example.com',
            'isSelf': true,
          },
        ]),
      ],
      child: const MaterialApp(home: TenantParticipantsPage(tenancyId: 't1')),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Jane Doe (primary)'), findsOneWidget);
    expect(find.textContaining('ja***@example.com'), findsOneWidget);
  });

  testWidgets('maintenance detail adds a comment through the datasource', (tester) async {
    final fake = _FakeLifecycleDataSource();
    await tester.pumpWidget(ProviderScope(
      overrides: [
        tenantLifecycleRemoteDataSourceProvider.overrideWithValue(fake),
        maintenanceDetailProvider('m1').overrideWith((ref) async => <String, dynamic>{
          'issue': <String, dynamic>{'title': 'Broken tap', 'status': 'in_progress', 'description': 'Leaking'},
          'comments': <dynamic>[],
          'history': <dynamic>[
            <String, dynamic>{'newStatus': 'in_progress', 'createdAt': '2026-11-28'},
          ],
        }),
      ],
      child: const MaterialApp(home: TenantMaintenanceDetailPage(requestId: 'm1')),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Broken tap'), findsOneWidget);

    await tester.enterText(find.byType(TextField).first, 'Still leaking badly');
    await tester.tap(find.widgetWithText(FilledButton, 'Add'));
    await tester.pumpAndSettle();
    expect(fake.commentCalls, 1);
    expect(fake.lastComment, 'Still leaking badly');
  });
}