// Task 16.10 — land property support (Flutter): model round-trip, datasource
// payload, discovery filter criteria, and listing-card presentation.
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/house_seeker/domain/entities/house_seeker_models.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/state/house_seeker_state.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/property_remote_datasource.dart';
import 'package:get_keja_mobile/features/property_management/data/models/property_model.dart';

class _CaptureAdapter implements HttpClientAdapter {
  _CaptureAdapter(this.data);
  final Map<String, dynamic> data;
  Map<String, dynamic>? lastBody;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStreamFuture,
    Future<void>? cancelFuture,
  ) async {
    if (options.data is Map) {
      lastBody = Map<String, dynamic>.from(options.data as Map);
    }
    return ResponseBody.fromString(
      jsonEncode(data),
      200,
      headers: {Headers.contentTypeHeader: ['application/json']},
    );
  }

  @override
  void close({bool force = false}) {}
}

Dio _dio(_CaptureAdapter adapter) => Dio()
  ..httpClientAdapter = adapter
  ..options.baseUrl = 'https://api.test';

void main() {
  group('land model round-trip', () {
    test('PropertyModel maps landDetails', () {
      final m = PropertyModel.fromJson(<String, dynamic>{
        'id': 'p1',
        'title': 'Land',
        'propertyType': 'land',
        'status': 'published',
        'address': 'a',
        'city': 'Nairobi',
        'county': 'Nairobi',
        'country': 'KE',
        'totalUnits': 1,
        'landDetails': {'area': 2.5, 'areaUnit': 'acres', 'tenure': 'freehold'},
      });
      expect(m.landDetails, isNotNull);
      expect(m.landDetails!['area'], 2.5);
      expect(m.landDetails!['areaUnit'], 'acres');
    });

    test('ListingCardModel maps landDetails', () {
      final m = ListingCardModel.fromJson(<String, dynamic>{
        'listingId': 'l1',
        'propertyId': 'p1',
        'title': 'Plot',
        'landDetails': {'area': 4000, 'areaUnit': 'sqm'},
      });
      expect(m.landDetails!['area'], 4000);
    });
  });

  group('land datasource payload', () {
    test('createProperty sends landDetails', () async {
      final adapter = _CaptureAdapter(<String, dynamic>{
        'id': 'p1',
        'title': 'Land',
        'propertyType': 'land',
        'status': 'draft',
        'address': 'a',
        'city': 'Nairobi',
        'county': 'Nairobi',
        'country': 'KE',
        'totalUnits': 1,
      });
      final ds = PropertyRemoteDataSource(_dio(adapter));
      await ds.createProperty(
        title: 'Land',
        propertyType: 'land',
        address: 'a',
        city: 'Nairobi',
        county: 'Nairobi',
        marketCategory: 'land',
        propertyTypeKey: 'residential_plot',
        landDetails: <String, dynamic>{'area': 1, 'areaUnit': 'acres'},
      );
      expect(adapter.lastBody!['landDetails'], isNotNull);
      expect((adapter.lastBody!['landDetails'] as Map)['areaUnit'], 'acres');
    });
  });

  group('land discovery filter', () {
    test('toCriteria includes land bounds + unit', () {
      const f = HouseSeekerFilter(
        marketCategory: 'land',
        landAreaMin: 0.5,
        landAreaMax: 2,
        landAreaUnit: 'acres',
      );
      final c = f.toCriteria();
      expect(c['landAreaMin'], 0.5);
      expect(c['landAreaMax'], 2);
      expect(c['landAreaUnit'], 'acres');
      expect(f.isActive, true);
    });

    test('fromCriteria restores land bounds', () {
      final f = HouseSeekerFilter.fromCriteria(<String, dynamic>{
        'marketCategory': 'land',
        'landAreaMin': 2023,
        'landAreaMax': 8094,
        'landAreaUnit': 'sqm',
      });
      expect(f.landAreaMin, 2023);
      expect(f.landAreaUnit, 'sqm');
    });
  });

  group('land card presentation', () {
    test('land listing model exposes details for presentation', () {
      final listing = ListingCardModel.fromJson(<String, dynamic>{
        'listingId': 'l1',
        'propertyId': 'p1',
        'title': 'Plot',
        'marketCategory': 'land',
        'landDetails': {'area': 1, 'areaUnit': 'acres'},
      });
      expect(listing.landDetails, isNotNull);
      expect(listing.landDetails!['area'], 1);
    });
  });
}