// Task 15.7 — category-aware advertised pricing logic + price label formatting
// + pricing datasource (create/update/delete, error mapping).
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/inventory_remote_datasource.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/pricing_form_logic.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter(this.handler);
  final Future<ResponseBody> Function(RequestOptions options) handler;
  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStreamFuture, Future<void>? cancelFuture) => handler(options);
  @override
  void close({bool force = false}) {}
}

Dio _dio(_Adapter adapter) => Dio()
  ..httpClientAdapter = adapter
  ..options.baseUrl = 'https://api.test';

void main() {
  group('allowedFrequencies / allowedBases (category-aware)', () {
    test('residential rent offers monthly but not nightly', () {
      final f = allowedFrequencies('residential', 'rent');
      expect(f, contains('monthly'));
      expect(f, isNot(contains('nightly')));
      expect(f, isNot(contains('semester')));
    });

    test('short_stay rent offers nightly', () {
      expect(allowedFrequencies('short_stay', 'rent'), contains('nightly'));
    });

    test('student rent offers semester and per_bed basis', () {
      expect(allowedFrequencies('student', 'rent'), contains('semester'));
      expect(allowedBases('student', 'rent'), contains('per_bed'));
    });

    test('sale intent only offers sale/one_time and no monthly', () {
      final f = allowedFrequencies('residential', 'sale');
      expect(f, <String>['sale', 'one_time']);
      expect(allowedBases('land', 'sale'), contains('per_acre'));
    });
  });

  group('validatePricingForm', () {
    test('accepts a valid residential monthly price', () {
      final e = validatePricingForm(
        category: 'residential',
        intent: 'rent',
        amount: '15000',
        basis: 'per_property',
        frequency: 'monthly',
      );
      expect(e, isEmpty);
    });

    test('rejects negative amount', () {
      final e = validatePricingForm(
        category: 'residential',
        intent: 'rent',
        amount: '-1',
        basis: 'per_property',
        frequency: 'monthly',
      );
      expect(e.any((m) => m.contains('non-negative')), true);
    });

    test('rejects sale price shown as monthly rent', () {
      final e = validatePricingForm(
        category: 'residential',
        intent: 'rent',
        amount: '12000000',
        basis: 'per_property',
        frequency: 'sale',
      );
      expect(e.any((m) => m.contains('sale frequency')), true);
    });

    test('rejects a frequency not applicable to the category', () {
      final e = validatePricingForm(
        category: 'residential',
        intent: 'rent',
        amount: '15000',
        basis: 'per_property',
        frequency: 'nightly',
      );
      expect(e.any((m) => m.contains('not applicable')), true);
    });

    test('rejects a negative charge amount', () {
      final e = validatePricingForm(
        category: 'residential',
        intent: 'rent',
        amount: '15000',
        basis: 'per_property',
        frequency: 'monthly',
        charges: <Map<String, dynamic>>[<String, dynamic>{'amount': '-5'}],
      );
      expect(e.any((m) => m.contains('Charge 1')), true);
    });
  });

  group('formatPriceLabel', () {
    test('formats monthly per-property KES', () {
      expect(
        formatPriceLabel(amount: 15000, frequency: 'monthly', basis: 'per_property'),
        'KSh 15,000 per month',
      );
    });

    test('formats per-bed monthly', () {
      expect(
        formatPriceLabel(amount: 8000, frequency: 'monthly', basis: 'per_bed'),
        'KSh 8,000 per bed per month',
      );
    });

    test('formats nightly', () {
      expect(
        formatPriceLabel(amount: 5000, frequency: 'nightly', basis: 'per_property'),
        'KSh 5,000 per night',
      );
    });

    test('formats sale price with no frequency suffix', () {
      expect(
        formatPriceLabel(amount: 12000000, frequency: 'sale', basis: 'per_property'),
        'KSh 12,000,000',
      );
    });

    test('formats per square metre monthly', () {
      expect(
        formatPriceLabel(amount: 1200, frequency: 'monthly', basis: 'per_sqm'),
        'KSh 1,200 per square metre per month',
      );
    });
  });

  group('pricing datasource', () {
    test('createPricing posts a structured payload', () async {
      final ds = InventoryRemoteDataSource(
        _dio(
          _Adapter((options) async {
            expect(options.uri.path, '/api/v1/landlord/pricing');
            final body = options.data as Map<String, dynamic>;
            expect(body['subjectType'], 'property');
            expect(body['priceBasis'], 'per_property');
            expect(body['priceFrequency'], 'monthly');
            expect(body['amount'], 15000);
            return ResponseBody.fromString(
              jsonEncode(<String, dynamic>{
                'id': 'pr1',
                'propertyId': 'p1',
                'subjectType': 'property',
                'listingIntent': 'rent',
                'amount': 15000,
                'currency': 'KES',
                'priceBasis': 'per_property',
                'priceFrequency': 'monthly',
                'negotiable': false,
                'status': 'active',
              }),
              201,
              headers: <String, List<String>>{Headers.contentTypeHeader: <String>['application/json']},
            );
          }),
        ),
      );
      final p = await ds.createPricing(
        propertyId: 'p1',
        subjectType: 'property',
        listingIntent: 'rent',
        amount: 15000,
        priceBasis: 'per_property',
        priceFrequency: 'monthly',
      );
      expect(p['id'], 'pr1');
      expect(p['priceFrequency'], 'monthly');
    });

    test('updatePricing archives', () async {
      final ds = InventoryRemoteDataSource(
        _dio(
          _Adapter((options) async {
            expect(options.uri.path, '/api/v1/landlord/pricing/pr1');
            expect((options.data as Map)['status'], 'archived');
            return ResponseBody.fromString(
              jsonEncode(<String, dynamic>{'id': 'pr1', 'status': 'archived'}),
              200,
              headers: <String, List<String>>{Headers.contentTypeHeader: <String>['application/json']},
            );
          }),
        ),
      );
      final p = await ds.updatePricing('pr1', status: 'archived');
      expect(p['status'], 'archived');
    });

    test('createPricing maps 409 to ServerException', () async {
      final ds = InventoryRemoteDataSource(
        _dio(
          _Adapter((options) async {
            throw DioException(
              requestOptions: options,
              response: Response<dynamic>(requestOptions: options, statusCode: 409, data: <String, dynamic>{'message': 'duplicate'}),
            );
          }),
        ),
      );
      await expectLater(
        ds.createPricing(propertyId: 'p1', subjectType: 'property', listingIntent: 'rent', amount: 1, priceBasis: 'per_property', priceFrequency: 'monthly'),
        throwsA(isA<ServerException>()),
      );
    });

    test('getPricing maps 403 to ForbiddenException', () async {
      final ds = InventoryRemoteDataSource(
        _dio(
          _Adapter((options) async {
            throw DioException(
              requestOptions: options,
              response: Response<dynamic>(requestOptions: options, statusCode: 403, data: <String, dynamic>{'message': 'forbidden'}),
            );
          }),
        ),
      );
      await expectLater(ds.getPricing('p1'), throwsA(isA<ForbiddenException>()));
    });
  });
}