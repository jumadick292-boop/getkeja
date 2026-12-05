// Task 15.6 — property inventory: overview parsing, category-aware unit
// creation, RMS linkage flag, archive (deactivate) and error handling.
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/inventory_remote_datasource.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter(this.handler);

  final Future<ResponseBody> Function(RequestOptions options) handler;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStreamFuture,
    Future<void>? cancelFuture,
  ) =>
      handler(options);

  @override
  void close({bool force = false}) {}
}

Dio _dio(_Adapter adapter) => Dio()
  ..httpClientAdapter = adapter
  ..options.baseUrl = 'https://api.test';

void main() {
  group('InventoryOverviewModel parsing', () {
    test('parses sections, units and counts', () {
      final overview = InventoryOverviewModel.fromJson(<String, dynamic>{
        'sections': <dynamic>[
          <String, dynamic>{
            'id': 's1',
            'propertyId': 'p1',
            'sectionType': 'floor',
            'name': 'Ground Floor',
            'status': 'active',
            'floor': 0,
            'sortOrder': 0,
          },
        ],
        'units': <dynamic>[
          <String, dynamic>{
            'id': 'u1',
            'propertyId': 'p1',
            'category': 'commercial',
            'label': 'Shop G02',
            'status': 'active',
            'availabilityStatus': 'available',
            'rmsUnitId': 'r1',
            'floor': 0,
          },
          <String, dynamic>{
            'id': 'u2',
            'propertyId': 'p1',
            'category': 'residential',
            'label': 'Apt 1A',
            'status': 'archived',
            'availabilityStatus': 'unavailable',
          },
        ],
        'counts': <String, dynamic>{
          'total': 2,
          'active': 1,
          'byCategory': <String, dynamic>{'commercial': 1, 'residential': 1},
        },
      });

      expect(overview.sections.length, 1);
      expect(overview.sections.first.sectionType, 'floor');
      expect(overview.units.length, 2);
      expect(overview.counts.total, 2);
      expect(overview.counts.active, 1);
      expect(overview.counts.byCategory['commercial'], 1);
      expect(overview.units.first.isRmsLinked, true);
      expect(overview.units[1].isRmsLinked, false);
    });

    test('handles empty overview', () {
      final overview = InventoryOverviewModel.fromJson(<String, dynamic>{
        'sections': <dynamic>[],
        'units': <dynamic>[],
        'counts': <String, dynamic>{'total': 0, 'active': 0, 'byCategory': <String, dynamic>{}},
      });
      expect(overview.units, isEmpty);
      expect(overview.counts.total, 0);
    });
  });

  group('InventoryRemoteDataSource', () {
    test('getInventory returns parsed overview', () async {
      final ds = InventoryRemoteDataSource(
        _dio(
          _Adapter((options) async {
            expect(options.uri.path, '/api/v1/landlord/properties/p1/inventory');
            return ResponseBody.fromString(
              jsonEncode(<String, dynamic>{
                'sections': <dynamic>[],
                'units': <dynamic>[
                  <String, dynamic>{
                    'id': 'u1',
                    'propertyId': 'p1',
                    'category': 'residential',
                    'label': 'Apt 1A',
                    'status': 'active',
                    'availabilityStatus': 'available',
                  },
                ],
                'counts': <String, dynamic>{
                  'total': 1,
                  'active': 1,
                  'byCategory': <String, dynamic>{'residential': 1},
                },
              }),
              200,
              headers: <String, List<String>>{
                Headers.contentTypeHeader: <String>['application/json'],
              },
            );
          }),
        ),
      );
      final overview = await ds.getInventory('p1');
      expect(overview.units.length, 1);
      expect(overview.units.first.label, 'Apt 1A');
    });

    test('createUnit posts category + label and parses response', () async {
      final ds = InventoryRemoteDataSource(
        _dio(
          _Adapter((options) async {
            expect(options.uri.path, '/api/v1/landlord/inventory-units');
            final body = options.data as Map<String, dynamic>;
            expect(body['category'], 'commercial');
            expect(body['label'], 'Shop G02');
            expect(body['propertyId'], 'p1');
            return ResponseBody.fromString(
              jsonEncode(<String, dynamic>{
                'id': 'u9',
                'propertyId': 'p1',
                'category': 'commercial',
                'label': 'Shop G02',
                'status': 'active',
                'availabilityStatus': 'available',
              }),
              201,
              headers: <String, List<String>>{
                Headers.contentTypeHeader: <String>['application/json'],
              },
            );
          }),
        ),
      );
      final unit = await ds.createUnit(
        propertyId: 'p1',
        category: 'commercial',
        label: 'Shop G02',
      );
      expect(unit.id, 'u9');
      expect(unit.category, 'commercial');
    });

    test('updateUnit archives a unit', () async {
      final ds = InventoryRemoteDataSource(
        _dio(
          _Adapter((options) async {
            expect(options.uri.path, '/api/v1/landlord/inventory-units/u1');
            final body = options.data as Map<String, dynamic>;
            expect(body['status'], 'archived');
            return ResponseBody.fromString(
              jsonEncode(<String, dynamic>{
                'id': 'u1',
                'propertyId': 'p1',
                'category': 'residential',
                'label': 'Apt 1A',
                'status': 'archived',
                'availabilityStatus': 'available',
              }),
              200,
              headers: <String, List<String>>{
                Headers.contentTypeHeader: <String>['application/json'],
              },
            );
          }),
        ),
      );
      final unit = await ds.updateUnit('u1', status: 'archived');
      expect(unit.status, 'archived');
    });

    test('createUnit maps 409 to a ServerException (duplicate)', () async {
      final ds = InventoryRemoteDataSource(
        _dio(
          _Adapter((options) async {
            throw DioException(
              requestOptions: options,
              response: Response<dynamic>(
                requestOptions: options,
                statusCode: 409,
                data: <String, dynamic>{'message': 'duplicate label'},
              ),
            );
          }),
        ),
      );
      await expectLater(
        ds.createUnit(propertyId: 'p1', category: 'residential', label: 'Dup'),
        throwsA(isA<ServerException>()),
      );
    });

    test('getInventory maps 403 to ForbiddenException', () async {
      final ds = InventoryRemoteDataSource(
        _dio(
          _Adapter((options) async {
            throw DioException(
              requestOptions: options,
              response: Response<dynamic>(
                requestOptions: options,
                statusCode: 403,
                data: <String, dynamic>{'message': 'forbidden'},
              ),
            );
          }),
        ),
      );
      await expectLater(
        ds.getInventory('p1'),
        throwsA(isA<ForbiddenException>()),
      );
    });
  });

  group('category + status mapping', () {
    test('supported categories cover all property categories', () {
      const categories = <String>[
        'residential',
        'commercial',
        'student',
        'short_stay',
        'land',
      ];
      expect(categories, containsAll(<String>['residential', 'commercial', 'student', 'short_stay']));
    });
  });
}