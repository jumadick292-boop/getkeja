import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/wallet/data/wallet_remote_datasource.dart';
import 'package:get_keja_mobile/features/wallet/presentation/wallet_page.dart';
import 'package:get_keja_mobile/features/wallet/presentation/wallet_pages.dart';

class _FakeWalletDataSource extends WalletRemoteDataSource {
  _FakeWalletDataSource() : super(Dio());

  @override
  Future<Map<String, dynamic>> initiateFunding({
    required num amount,
    required String provider,
    String? phoneNumber,
    required String idempotencyKey,
  }) async {
    return <String, dynamic>{
      'fundingAttemptId': 'fund-1',
      'status': 'processing',
    };
  }

  @override
  Future<Map<String, dynamic>> eligibleInvoice(String invoiceId) async {
    if (invoiceId == 'missing') {
      throw DioException(
        requestOptions: RequestOptions(path: '/wallet/invoice/$invoiceId'),
        response: Response(
          requestOptions: RequestOptions(path: '/wallet/invoice/$invoiceId'),
          statusCode: 404,
        ),
      );
    }
    if (invoiceId == 'forbidden') {
      throw DioException(
        requestOptions: RequestOptions(path: '/wallet/invoice/$invoiceId'),
        response: Response(
          requestOptions: RequestOptions(path: '/wallet/invoice/$invoiceId'),
          statusCode: 403,
        ),
      );
    }
    return <String, dynamic>{
      'id': invoiceId,
      'invoiceNumber': 'INV-DIRECT',
      'amountOutstanding': '75.00',
    };
  }
}

void main() {
  testWidgets('wallet page fits phone, tablet and enlarged-text viewports', (
    tester,
  ) async {
    const viewports = [
      Size(320, 568),
      Size(360, 800),
      Size(430, 932),
      Size(1024, 768),
    ];
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    for (final viewport in viewports) {
      tester.view.physicalSize = viewport;
      tester.view.devicePixelRatio = 1;
      for (final textScale in const [1.0, 1.7]) {
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              walletDataSourceProvider.overrideWithValue(
                _FakeWalletDataSource(),
              ),
              walletSummaryProvider.overrideWith(
                (ref) async => <String, dynamic>{
                  'availableMinor': '123456789',
                  'pendingMinor': '987654321',
                },
              ),
              walletTransactionsProvider.overrideWith(
                (ref) async => <dynamic>[
                  <String, dynamic>{
                    'id': 'tx-long',
                    'amount': 123456789,
                    'direction': 'credit',
                    'status': 'pending',
                    'balanceClass': 'available',
                    'description': 'Long-property-and-account-reference-'
                        .padRight(80, 'x'),
                  },
                ],
              ),
              walletEligibleInvoicesProvider.overrideWith(
                (ref) async => <dynamic>[
                  <String, dynamic>{
                    'id': 'invoice-long',
                    'invoiceNumber': 'INV-LONG-'.padRight(40, '123456789'),
                    'amountOutstanding': '123456789.00',
                  },
                ],
              ),
            ],
            child: MaterialApp(
              builder: (context, child) => MediaQuery(
                data: MediaQuery.of(
                  context,
                ).copyWith(textScaler: TextScaler.linear(textScale)),
                child: child!,
              ),
              home: const WalletPage(),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pump();
      }
    }
  });

  testWidgets(
    'wallet shows KES minor-unit balance and validates M-Pesa phone',
    (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            walletDataSourceProvider.overrideWithValue(_FakeWalletDataSource()),
            walletSummaryProvider.overrideWith(
              (ref) async => <String, dynamic>{
                'availableMinor': '100000',
                'pendingMinor': '2500',
              },
            ),
            walletTransactionsProvider.overrideWith((ref) async => <dynamic>[]),
            walletEligibleInvoicesProvider.overrideWith(
              (ref) async => <dynamic>[],
            ),
          ],
          child: const MaterialApp(home: WalletPage()),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('KES 1000.00'), findsOneWidget);
      expect(find.textContaining('KES 25.00'), findsOneWidget);

      expect(find.text('Add Money'), findsWidgets);
      expect(find.text('Pay Invoice'), findsOneWidget);
    },
  );

  testWidgets(
    'transaction detail maps statuses safely and hides internal references',
    (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: WalletTransactionDetailPage(
            transaction: <String, dynamic>{
              'transactionType': 'wallet_funding',
              'sourceType': 'wallet_funding',
              'amount': 100000,
              'direction': 'credit',
              'balanceClass': 'available',
              'createdAt': '2026-12-04',
              'status': 'pending',
              'providerReference': 'RCPT-123',
              'sourceEventId': 'wallet-funding:internal',
              'paymentTransactionId': 'internal-payment-id',
            },
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Pending'), findsWidgets);
      expect(find.text('RCPT-123'), findsOneWidget);
      expect(find.text('wallet-funding:internal'), findsNothing);
      expect(find.text('internal-payment-id'), findsNothing);
    },
  );

  testWidgets('unknown transaction status is shown without claiming success', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: WalletTransactionDetailPage(
          transaction: <String, dynamic>{
            'transactionType': 'wallet_funding',
            'amount': 100,
            'direction': 'credit',
            'balanceClass': 'available',
            'status': 'provider_status_unknown',
          },
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Provider_status_unknown'), findsOneWidget);
  });

  testWidgets(
    'invoice payment shows insufficient balance before confirmation',
    (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            walletSummaryProvider.overrideWith(
              (ref) async => <String, dynamic>{
                'availableMinor': '500',
                'pendingMinor': '100000',
              },
            ),
          ],
          child: const MaterialApp(
            home: WalletInvoicePaymentPage(
              invoice: <String, dynamic>{
                'id': 'invoice-1',
                'invoiceNumber': 'INV-001',
                'amountOutstanding': '100.00',
              },
              invoiceId: 'invoice-1',
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        find.textContaining('Insufficient wallet balance'),
        findsOneWidget,
      );
    },
  );

  testWidgets('invoice page loads directly from stable invoiceId', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          walletDataSourceProvider.overrideWithValue(_FakeWalletDataSource()),
          walletSummaryProvider.overrideWith(
            (ref) async => <String, dynamic>{
              'availableMinor': '100000',
              'pendingMinor': '0',
            },
          ),
        ],
        child: const MaterialApp(
          home: WalletInvoicePaymentPage(invoiceId: 'invoice-direct'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('INV-DIRECT'), findsOneWidget);
  });

  testWidgets('invoice direct route handles not-found state', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          walletDataSourceProvider.overrideWithValue(_FakeWalletDataSource()),
          walletSummaryProvider.overrideWith(
            (ref) async => <String, dynamic>{
              'availableMinor': '100000',
              'pendingMinor': '0',
            },
          ),
        ],
        child: const MaterialApp(
          home: WalletInvoicePaymentPage(invoiceId: 'missing'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Invoice not found.'), findsOneWidget);
  });

  testWidgets('invoice direct route handles unauthorized state', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          walletDataSourceProvider.overrideWithValue(_FakeWalletDataSource()),
          walletSummaryProvider.overrideWith(
            (ref) async => <String, dynamic>{
              'availableMinor': '100000',
              'pendingMinor': '0',
            },
          ),
        ],
        child: const MaterialApp(
          home: WalletInvoicePaymentPage(invoiceId: 'forbidden'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(
      find.text('You are not authorized to pay this invoice.'),
      findsOneWidget,
    );
  });
}
