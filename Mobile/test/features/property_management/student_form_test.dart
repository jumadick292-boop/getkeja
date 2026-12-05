// Task 15.4 — student accommodation form logic + student taxonomy parsing.
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/property_remote_datasource.dart';
import 'package:get_keja_mobile/features/property_management/data/repositories/property_repository_impl.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/classification_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/student_form_logic.dart';

class _Adapter implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStreamFuture, Future<void>? cancelFuture) async {
    final data = <String, dynamic>{
      'listingIntents': [
        {'key': 'rent', 'label': 'Rent'},
      ],
      'marketCategories': [
        {'key': 'student', 'label': 'Student', 'description': 'Student accommodation.'},
      ],
      'propertyTypes': [
        {'key': 'student_hostel', 'label': 'Student hostel', 'category': 'student'},
        {'key': 'single_student_room', 'label': 'Single student room', 'category': 'student'},
      ],
      'audiences': [
        {'key': 'students', 'label': 'Students'},
      ],
      'residential': {'amenities': [], 'conditions': [], 'constructionStatuses': [], 'availabilityStatuses': [], 'furnishedStatuses': [], 'sizeUnits': [], 'priceFrequencies': [], 'kitchenTypes': []},
      'commercial': {
        'facilities': [], 'conditions': [], 'permittedUses': [], 'sizeUnits': [],
        'priceFrequencies': [], 'layouts': [], 'availabilityStatuses': [], 'furnishedStatuses': [],
      },
      'student': {
        'facilities': [
          {'key': 'wifi', 'label': 'Wi-Fi', 'group': 'utilities'},
          {'key': 'study_room', 'label': 'Study room', 'group': 'amenities'},
          {'key': 'laundry', 'label': 'Laundry', 'group': 'amenities'},
        ],
        'genderPolicies': [
          {'key': 'any', 'label': 'Any'},
          {'key': 'female_only', 'label': 'Female only'},
        ],
        'furnishedStatuses': [
          {'key': 'furnished', 'label': 'Furnished'},
        ],
        'conditions': [
          {'key': 'good', 'label': 'Good'},
        ],
        'availabilityStatuses': [
          {'key': 'available', 'label': 'Available'},
        ],
        'stayUnits': [
          {'key': 'semester', 'label': 'Per semester'},
        ],
        'priceUnits': [
          {'key': 'per_bed', 'label': 'Per bed'},
        ],
        'priceFrequencies': [
          {'key': 'monthly', 'label': 'Per month'},
        ],
        'roomOccupancyTypes': [
          {'key': 'single', 'label': 'Single'},
        ],
        'bedStatuses': [
          {'key': 'available', 'label': 'Available'},
        ],
        'roomCharacteristics': {
          'single_student_room': ['ensuiteBathroom', 'studyDesk'],
          'student_hostel': ['sharedBathroom', 'wardrobe'],
        },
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
  group('isStudentType (student)', () {
    test('recognises student property types', () {
      expect(isStudentType('student_hostel'), true);
      expect(isStudentType('single_student_room'), true);
      expect(isStudentType('student_bed_space'), true);
    });

    test('rejects non-student and null types', () {
      expect(isStudentType('bedsitter'), false);
      expect(isStudentType('office'), false);
      expect(isStudentType(null), false);
    });
  });

  group('isMultiRoomStudentType (student)', () {
    test('hostels, residences and apartments are multi-room', () {
      expect(isMultiRoomStudentType('student_hostel'), true);
      expect(isMultiRoomStudentType('student_residence'), true);
      expect(isMultiRoomStudentType('student_apartment'), true);
    });

    test('single rooms and bed spaces are not multi-room', () {
      expect(isMultiRoomStudentType('single_student_room'), false);
      expect(isMultiRoomStudentType('student_bed_space'), false);
    });
  });

  group('applicableRoomCharacteristics (student)', () {
    test('non-student types get no student fields', () {
      expect(applicableRoomCharacteristics('bedsitter'), isEmpty);
      expect(applicableRoomCharacteristics(null), isEmpty);
    });

    test('single rooms expose private-room characteristics', () {
      final f = applicableRoomCharacteristics('single_student_room');
      expect(f.contains('occupancyType'), true);
      expect(f.contains('totalBeds'), true);
      expect(f.contains('studyDesk'), true);
      expect(f.contains('privateKitchen'), false);
    });

    test('multi-room hostels expose shared facilities', () {
      final f = applicableRoomCharacteristics('student_hostel');
      expect(f.contains('sharedBathroom'), true);
      expect(f.contains('sharedKitchen'), true);
      expect(f.contains('privateKitchen'), true);
    });
  });

  test('classification provider parses student taxonomy', () async {
    final container = ProviderContainer(overrides: [
      propertyRepositoryProvider.overrideWithValue(
        PropertyRepositoryImpl(PropertyRemoteDataSource(_dio())),
      ),
    ]);
    addTearDown(container.dispose);
    final data = await container.read(classificationProvider.future);
    expect(data.student.facilities.length, 3);
    expect(data.student.facilities.first.group, 'utilities');
    expect(data.student.genderPolicies.length, 2);
    expect(data.student.priceUnits.length, 1);
    expect(data.student.roomCharacteristics.containsKey('student_hostel'), true);
    expect(data.student.roomCharacteristics['student_hostel'], contains('wardrobe'));
    // Residential/commercial taxonomies remain empty in this fixture.
    expect(data.residential.amenities, isEmpty);
    expect(data.commercial.facilities, isEmpty);
  });
}