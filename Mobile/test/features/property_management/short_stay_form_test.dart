// Task 15.5 — short-stay accommodation form logic + short-stay taxonomy parsing.
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/property_remote_datasource.dart';
import 'package:get_keja_mobile/features/property_management/data/repositories/property_repository_impl.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/classification_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/short_stay_form_logic.dart';

class _Adapter implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStreamFuture, Future<void>? cancelFuture) async {
    final data = <String, dynamic>{
      'listingIntents': [
        {'key': 'rent', 'label': 'Rent'},
        {'key': 'short_stay', 'label': 'Short stay'},
      ],
      'marketCategories': [
        {'key': 'short_stay', 'label': 'Short-stay', 'description': 'Furnished stays.'},
      ],
      'propertyTypes': [
        {'key': 'serviced_apartment', 'label': 'Serviced apartment', 'category': 'short_stay'},
        {'key': 'private_guest_room', 'label': 'Private guest room', 'category': 'short_stay'},
      ],
      'audiences': [
        {'key': 'tourists', 'label': 'Tourists'},
      ],
      'residential': {'amenities': [], 'conditions': [], 'constructionStatuses': [], 'availabilityStatuses': [], 'furnishedStatuses': [], 'sizeUnits': [], 'priceFrequencies': [], 'kitchenTypes': []},
      'commercial': {
        'facilities': [], 'conditions': [], 'permittedUses': [], 'sizeUnits': [],
        'priceFrequencies': [], 'layouts': [], 'availabilityStatuses': [], 'furnishedStatuses': [],
      },
      'student': {
        'facilities': [], 'genderPolicies': [], 'furnishedStatuses': [], 'conditions': [],
        'availabilityStatuses': [], 'stayUnits': [], 'priceUnits': [], 'priceFrequencies': [],
        'roomOccupancyTypes': [], 'bedStatuses': [], 'roomCharacteristics': {},
      },
      'shortStay': {
        'facilities': [
          {'key': 'wifi', 'label': 'Wi-Fi', 'group': 'utilities'},
          {'key': 'swimming_pool', 'label': 'Swimming pool', 'group': 'recreation'},
          {'key': 'air_conditioning', 'label': 'Air conditioning', 'group': 'utilities'},
        ],
        'furnishedStatuses': [
          {'key': 'furnished', 'label': 'Furnished'},
        ],
        'conditions': [
          {'key': 'excellent', 'label': 'Excellent'},
        ],
        'availabilityStatuses': [
          {'key': 'available', 'label': 'Available'},
          {'key': 'temporarily_unavailable', 'label': 'Temporarily unavailable'},
        ],
        'guestSuitability': [
          {'key': 'couples', 'label': 'Couples'},
          {'key': 'business_travellers', 'label': 'Business travellers'},
        ],
        'kitchenTypes': [
          {'key': 'open_plan', 'label': 'Open-plan kitchen'},
        ],
        'priceUnits': [
          {'key': 'per_property', 'label': 'Entire property / unit'},
          {'key': 'per_room', 'label': 'Per room'},
        ],
        'priceFrequencies': [
          {'key': 'nightly', 'label': 'Per night'},
          {'key': 'weekly', 'label': 'Per week'},
        ],
        'serviceInclusions': [
          {'key': 'included', 'label': 'Included'},
          {'key': 'optional', 'label': 'Optional (extra cost)'},
        ],
        'serviceKeys': [
          {'key': 'housekeeping', 'label': 'Housekeeping'},
          {'key': 'breakfast', 'label': 'Breakfast'},
        ],
        'cancellationPolicies': [
          {'key': 'moderate', 'label': 'Moderate'},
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
  group('isShortStayType (short-stay)', () {
    test('recognises short-stay property types', () {
      expect(isShortStayType('serviced_apartment'), true);
      expect(isShortStayType('holiday_home'), true);
      expect(isShortStayType('private_guest_room'), true);
    });

    test('rejects non-short-stay and null types', () {
      expect(isShortStayType('bedsitter'), false);
      expect(isShortStayType('student_hostel'), false);
      expect(isShortStayType(null), false);
    });
  });

  group('defaultPriceUnit (short-stay)', () {
    test('self-contained types default to per_property', () {
      expect(defaultPriceUnit('serviced_apartment'), 'per_property');
      expect(isSelfContainedShortStayType('holiday_home'), true);
    });

    test('room-only types default to per_room', () {
      expect(defaultPriceUnit('private_guest_room'), 'per_room');
      expect(isRoomOnlyShortStayType('short_stay_room'), true);
    });
  });

  group('applicableShortStayFields (short-stay)', () {
    test('non-short-stay types get no fields', () {
      expect(applicableShortStayFields('bedsitter'), isEmpty);
      expect(applicableShortStayFields(null), isEmpty);
    });

    test('self-contained types expose living/dining/kitchen', () {
      final f = applicableShortStayFields('serviced_apartment');
      expect(f.contains('maxGuests'), true);
      expect(f.contains('hasLivingRoom'), true);
      expect(f.contains('kitchenType'), true);
    });

    test('room-only types do not expose kitchen/living fields', () {
      final f = applicableShortStayFields('private_guest_room');
      expect(f.contains('maxGuests'), true);
      expect(f.contains('kitchenType'), false);
      expect(f.contains('hasLivingRoom'), false);
    });
  });

  group('validateShortStayForm (short-stay)', () {
    test('accepts a valid form', () {
      final e = validateShortStayForm(
        propertyTypeKey: 'serviced_apartment',
        maxGuests: 4,
        minGuests: 1,
        advertisedPrice: 8500,
        priceUnit: 'per_property',
        priceFrequency: 'nightly',
        cleaningFee: 1000,
        checkInTime: '14:00',
        checkOutTime: '10:00',
        minStay: 1,
        maxStay: 30,
      );
      expect(e, isEmpty);
    });

    test('rejects a negative additional charge', () {
      final e = validateShortStayForm(
        propertyTypeKey: 'serviced_apartment',
        advertisedPrice: 8500,
        priceUnit: 'per_property',
        priceFrequency: 'nightly',
        cleaningFee: -5,
      );
      expect(e.any((m) => m.contains('non-negative')), true);
    });

    test('rejects minGuests greater than maxGuests', () {
      final e = validateShortStayForm(
        propertyTypeKey: 'serviced_apartment',
        minGuests: 5,
        maxGuests: 2,
      );
      expect(e.any((m) => m.contains('Minimum guests')), true);
    });

    test('rejects a malformed check-in time', () {
      final e = validateShortStayForm(
        propertyTypeKey: 'serviced_apartment',
        checkInTime: '9am',
      );
      expect(e.any((m) => m.contains('Check-in time')), true);
    });

    test('requires a price unit when a price is set', () {
      final e = validateShortStayForm(
        propertyTypeKey: 'serviced_apartment',
        advertisedPrice: 8500,
        priceFrequency: 'nightly',
      );
      expect(e.any((m) => m.contains('Price unit')), true);
    });

    test('rejects a non short-stay type', () {
      final e = validateShortStayForm(propertyTypeKey: 'bedsitter');
      expect(e.any((m) => m.contains('short-stay')), true);
    });
  });

  test('classification provider parses short-stay taxonomy', () async {
    final container = ProviderContainer(overrides: [
      propertyRepositoryProvider.overrideWithValue(
        PropertyRepositoryImpl(PropertyRemoteDataSource(_dio())),
      ),
    ]);
    addTearDown(container.dispose);
    final data = await container.read(classificationProvider.future);
    expect(data.shortStay.facilities.length, 3);
    expect(data.shortStay.facilities.first.group, 'utilities');
    expect(data.shortStay.priceUnits.length, 2);
    expect(data.shortStay.serviceKeys.length, 2);
    expect(data.shortStay.guestSuitability.length, 2);
    // Other taxonomies remain empty in this fixture.
    expect(data.residential.amenities, isEmpty);
    expect(data.student.facilities, isEmpty);
  });
}