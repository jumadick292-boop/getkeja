// Task 15.2 — residential form logic + classification residential parsing.
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/property_remote_datasource.dart';
import 'package:get_keja_mobile/features/property_management/data/repositories/property_repository_impl.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/classification_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/residential_form_logic.dart';

class _Adapter implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStreamFuture, Future<void>? cancelFuture) async {
    final data = <String, dynamic>{
      'listingIntents': [
        {'key': 'rent', 'label': 'Rent'},
        {'key': 'sale', 'label': 'Sale'},
      ],
      'marketCategories': [
        {'key': 'residential', 'label': 'Residential', 'description': 'Homes.'},
      ],
      'propertyTypes': [
        {'key': 'bedsitter', 'label': 'Bedsitter', 'category': 'residential'},
        {'key': 'two_bedroom_apartment', 'label': 'Two-bedroom apartment', 'category': 'residential'},
      ],
      'audiences': [
        {'key': 'general', 'label': 'General'},
        {'key': 'families', 'label': 'Families'},
      ],
      'residential': {
        'amenities': [
          {'key': 'water', 'label': 'Water availability', 'group': 'utilities'},
          {'key': 'wifi', 'label': 'Wi-Fi', 'group': 'utilities'},
          {'key': 'parking', 'label': 'Parking', 'group': 'convenience'},
        ],
        'conditions': [
          {'key': 'good', 'label': 'Good'},
          {'key': 'new', 'label': 'New'},
        ],
        'constructionStatuses': [
          {'key': 'completed', 'label': 'Completed'},
        ],
        'availabilityStatuses': [
          {'key': 'available', 'label': 'Available'},
          {'key': 'occupied', 'label': 'Occupied'},
        ],
        'furnishedStatuses': [
          {'key': 'unfurnished', 'label': 'Unfurnished'},
          {'key': 'furnished', 'label': 'Furnished'},
        ],
        'sizeUnits': [
          {'key': 'sqm', 'label': 'Square metres'},
        ],
        'priceFrequencies': [
          {'key': 'monthly', 'label': 'Per month'},
          {'key': 'sale', 'label': 'Sale price'},
        ],
        'kitchenTypes': [
          {'key': 'separate', 'label': 'Separate kitchen'},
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
  group('applicableRoomFields', () {
    test('bedsitter has no bedroom field', () {
      final f = applicableRoomFields('bedsitter', 'residential');
      expect(f.contains('bedrooms'), false);
      expect(f.contains('bathrooms'), true);
    });

    test('single room has no living room field', () {
      final f = applicableRoomFields('single_room', 'residential');
      expect(f.contains('livingRooms'), false);
    });

    test('two-bedroom apartment requires bedrooms', () {
      final f = applicableRoomFields('two_bedroom_apartment', 'residential');
      expect(f.contains('bedrooms'), true);
      expect(requiresBedrooms('two_bedroom_apartment'), true);
      expect(requiresBedrooms('bedsitter'), false);
    });

    test('non-residential and land get no room fields', () {
      expect(applicableRoomFields('residential_plot', 'land'), isEmpty);
      expect(applicableRoomFields('office', 'commercial'), isEmpty);
      expect(applicableRoomFields(null, 'residential'), isEmpty);
    });
  });

  test('classification provider parses residential taxonomy', () async {
    final container = ProviderContainer(overrides: [
      propertyRepositoryProvider.overrideWithValue(
        PropertyRepositoryImpl(PropertyRemoteDataSource(_dio())),
      ),
    ]);
    addTearDown(container.dispose);
    final data = await container.read(classificationProvider.future);
    expect(data.residential.amenities.length, 3);
    expect(data.residential.amenities.first.group, 'utilities');
    expect(data.residential.conditions.length, 2);
    expect(data.residential.availabilityStatuses.length, 2);
    expect(data.residential.priceFrequencies.length, 2);
  });
}