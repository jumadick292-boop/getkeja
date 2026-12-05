import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/documents/presentation/document_state.dart';
import 'package:get_keja_mobile/features/documents/presentation/property_documents_page.dart';

Widget _documentsApp({bool empty = false, bool error = false}) {
  final router = GoRouter(
    initialLocation: '/landlord/properties/p1/documents',
    routes: [
      GoRoute(
        path: '/landlord/properties/:propertyId/documents',
        builder: (_, state) => PropertyDocumentsPage(
          propertyId: state.pathParameters['propertyId']!,
        ),
      ),
    ],
  );
  return ProviderScope(
    overrides: [
      propertyDocumentsProvider.overrideWith((ref, arg) {
        if (error) return Future<List<Map<String, dynamic>>>.error(StateError('boom'));
        if (empty) return Future<List<Map<String, dynamic>>>.value(<Map<String, dynamic>>[]);
        return Future<List<Map<String, dynamic>>>.value(<Map<String, dynamic>>[
          <String, dynamic>{
            'id': 'd1',
            'title': 'Lease agreement',
            'category': 'lease_agreement',
            'uploadedAt': '2026-11-28',
          },
        ]);
      }),
    ],
    child: MaterialApp.router(routerConfig: router),
  );
}

void main() {
  testWidgets('property documents shows list and metadata', (tester) async {
    await tester.pumpWidget(_documentsApp());
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Lease agreement'), findsOneWidget);
    expect(find.textContaining('lease_agreement'), findsWidgets);
  });

  testWidgets('property documents shows empty state', (tester) async {
    await tester.pumpWidget(_documentsApp(empty: true));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('No authorized documents'), findsOneWidget);
  });
}
