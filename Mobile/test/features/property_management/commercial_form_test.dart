// Task 15.3 — commercial form logic + commercial taxonomy parsing.
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/property_remote_datasource.dart';
import 'package:get_keja_mobile/features/property_management/data/repositories/property_repository_impl.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/classification_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/commercial_form_logic.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';

class _Adapter implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStreamFuture, Future<void>? cancelFuture) async {
    final data = <String, dynamic>{
      'listingIntents': [
        {'key': 'rent', 'label': 'Rent'},
        {'key': 'sale', 'label': 'Sale'},
      ],
      'marketCategories': [
        {'key': 'commercial', 'label': 'Commercial', 'description': 'Business premises.'},
      ],
      'propertyTypes': [
        {'key': 'office', 'label': 'Office', 'category': 'commercial'},
        {'key': 'shop', 'label': 'Shop', 'category': 'commercial'},
      ],
      'audiences': [
        {'key': 'professionals', 'label': 'Professionals'},
      ],
      'residential': {'amenities': [], 'conditions': [], 'constructionStatuses': [], 'availabilityStatuses': [], 'furnishedStatuses': [], 'sizeUnits': [], 'priceFrequencies': [], 'kitchenTypes': []},
      'commercial': {
        'facilities': [
          {'key': 'electricity', 'label': 'Reliable electricity', 'group': 'utilities'},
          {'key': 'fibre', 'label': 'Fibre connectivity', 'group': 'utilities'},
          {'key': 'parking', 'label': 'Parking', 'group': 'access'},
        ],
        'conditions': [
          {'key': 'good', 'label': 'Good'},
        ],
        'permittedUses': [
          {'key': 'office_use', 'label': 'Office use'},
          {'key': 'retail', 'label': 'Retail'},
        ],
        'sizeUnits': [
          {'key': 'sqm', 'label': 'Square metres'},
        ],
        'priceFrequencies': [
          {'key': 'monthly', 'label': 'Per month'},
          {'key': 'per_sqm', 'label': 'Per square metre'},
        ],
        'layouts': [
          {'key': 'open_plan', 'label': 'Open-plan'},
        ],
        'availabilityStatuses': [
          {'key': 'available', 'label': 'Available'},
        ],
        'furnishedStatuses': [
          {'key': 'furnished', 'label': 'Furnished'},
        ],
      },
    };
    return ResponseBody.fromString(jsonEncode(data), 200, headers: {Headers.contentTypeHeader: ['application/json']});
  }

  @override
  void close({bool force = false}) {}
}

Dio _dio() => Dio()
  ..httpClientAdapter = _Adapter()
  ..options.baseUrl = 'https://api.test';

void main() {
  group('applicableSpaceFields (commercial)', () {
    test('shop exposes shopfront and display area', () {
      final f = applicableSpaceFields('shop', 'commercial');
      expect(f.contains('shopfront'), true);
      expect(f.contains('displayArea'), true);
    });

    test('office exposes meeting rooms and reception', () {
      final f = applicableSpaceFields('office', 'commercial');
      expect(f.contains('meetingRooms'), true);
      expect(f.contains('reception'), true);
    });

    test('warehouse exposes ceiling height and loading', () {
      final f = applicableSpaceFields('warehouse', 'commercial');
      expect(f.contains('ceilingHeight'), true);
      expect(f.contains('loading'), true);
    });

    test('residential and land types get no commercial fields', () {
      expect(applicableSpaceFields('bedsitter', 'residential'), isEmpty);
      expect(applicableSpaceFields('residential_plot', 'land'), isEmpty);
      expect(applicableSpaceFields(null, 'commercial'), isEmpty);
    });
  });

  test('classification provider parses commercial taxonomy', () async {
    final container = ProviderContainer(overrides: [
      propertyRepositoryProvider.overrideWithValue(
        PropertyRepositoryImpl(PropertyRemoteDataSource(_dio())),
      ),
    ]);
    addTearDown(container.dispose);
    final data = await container.read(classificationProvider.future);
    expect(data.commercial.facilities.length, 3);
    expect(data.commercial.facilities.first.group, 'utilities');
    expect(data.commercial.permittedUses.length, 2);
    expect(data.commercial.priceFrequencies.length, 2);
    expect(data.commercial.layouts.length, 1);
    // Residential taxonomy remains empty in this fixture.
    expect(data.residential.amenities, isEmpty);
  });
}