// Task 16.3 — provider listing scope data layer: create/update payloads for
// whole-property, unit, student-room and student-bed scopes, plus student
// room/bed selector retrieval and model parsing.
import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/property_remote_datasource.dart';
import 'package:get_keja_mobile/features/property_management/data/models/property_model.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';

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

ResponseBody _json(Object body) =>
    ResponseBody.fromString(jsonEncode(body), 200,
        headers: {Headers.contentTypeHeader: [Headers.jsonContentType]});

void main() {
  group('property media responses', () {
    test('parses the backend image-upload response array', () async {
      final directory = await Directory.systemTemp.createTemp('property-media-');
      final image = File('${directory.path}/image.jpg');
      await image.writeAsBytes(<int>[0xff, 0xd8, 0xff]);
      addTearDown(() => directory.delete(recursive: true));

      final remote = PropertyRemoteDataSource(_dio(_Adapter((_) async {
        return ResponseBody.fromString(
          jsonEncode(<Map<String, dynamic>>[
            <String, dynamic>{
              'id': 'media-1',
              'propertyId': 'property-1',
              'type': 'image',
              'url': 'https://cdn.example/image.jpg',
              'publicId': 'properties/media/image',
              'mimeType': 'image/jpeg',
              'fileSizeBytes': 32829,
              'durationSeconds': null,
              'width': 437,
              'height': 656,
              'cover': false,
              'sortOrder': 0,
              'uploadedBy': 'user-1',
              'createdAt': '2026-11-30T18:33:19.213Z',
              'updatedAt': '2026-11-30T18:33:19.213Z',
            },
          ]),
          201,
          headers: {Headers.contentTypeHeader: [Headers.jsonContentType]},
        );
      })));

      final media = await remote.uploadPropertyImages(
        propertyId: 'property-1',
        filePaths: <String>[image.path],
      );

      expect(media, hasLength(1));
      expect(media.single.id, 'media-1');
      expect(media.single.fileSizeBytes, 32829);
      expect(media.single.width, 437);
      expect(media.single.height, 656);
    });
  });

  group('property and listing collection responses', () {
    test('parses the backend raw property array response', () async {
      final remote = PropertyRemoteDataSource(_dio(_Adapter((_) async {
        return _json(<Map<String, dynamic>>[
          <String, dynamic>{
            'id': 'p1',
            'title': 'Nairobi apartment',
            'propertyType': 'apartment',
            'status': 'draft',
            'address': 'Kilimani',
            'city': 'Nairobi',
            'county': 'Nairobi',
            'country': 'KE',
          },
        ]);
      })));

      final properties = await remote.getProperties();

      expect(properties, hasLength(1));
      expect(properties.single.id, 'p1');
      expect(properties.single.title, 'Nairobi apartment');
    });

    test('parses the backend raw listing array response', () async {
      final remote = PropertyRemoteDataSource(_dio(_Adapter((_) async {
        return _json(<Map<String, dynamic>>[
          <String, dynamic>{
            'id': 'l1',
            'propertyId': 'p1',
            'title': 'Apartment listing',
            'status': 'published',
          },
        ]);
      })));

      final listings = await remote.getListings();

      expect(listings, hasLength(1));
      expect(listings.single.id, 'l1');
      expect(listings.single.title, 'Apartment listing');
    });

    test('continues to parse wrapped collection responses', () async {
      final remote = PropertyRemoteDataSource(_dio(_Adapter((_) async {
        return _json(<String, dynamic>{
          'properties': <Map<String, dynamic>>[
            <String, dynamic>{
              'id': 'p1',
              'title': 'Nairobi apartment',
              'propertyType': 'apartment',
              'status': 'draft',
              'address': 'Kilimani',
              'city': 'Nairobi',
              'county': 'Nairobi',
              'country': 'KE',
            },
          ],
        });
      })));

      final properties = await remote.getProperties();

      expect(properties, hasLength(1));
      expect(properties.single.id, 'p1');
    });
  });

  group('PropertyListingModel scope parsing', () {
    test('derives scope from the persisted reference fields', () {
      final property = PropertyListingModel.fromJson(<String, dynamic>{
        'id': 'l1',
        'propertyId': 'p1',
        'title': 'Whole property',
        'status': 'draft',
      });
      expect(property.scope, ListingScope.property);

      final unit = PropertyListingModel.fromJson(<String, dynamic>{
        'id': 'l2',
        'propertyId': 'p1',
        'title': 'Unit',
        'status': 'draft',
        'unitId': 'u1',
      });
      expect(unit.scope, ListingScope.unit);

      final room = PropertyListingModel.fromJson(<String, dynamic>{
        'id': 'l3',
        'propertyId': 'p1',
        'title': 'Room',
        'status': 'draft',
        'studentRoomId': 'r1',
      });
      expect(room.scope, ListingScope.room);

      final bed = PropertyListingModel.fromJson(<String, dynamic>{
        'id': 'l4',
        'propertyId': 'p1',
        'title': 'Bed',
        'status': 'draft',
        'studentRoomId': 'r1',
        'studentBedId': 'b1',
      });
      expect(bed.scope, ListingScope.bed);
      expect(bed.studentRoomId, 'r1');
      expect(bed.studentBedId, 'b1');
    });
  });

  group('Student inventory option parsing', () {
    test('parses rooms and beds with labels and availability', () {
      final room = StudentRoomOptionModel.fromJson(<String, dynamic>{
        'id': 'r1',
        'propertyId': 'p1',
        'roomNumber': 'A1',
        'block': 'North',
        'status': 'available',
        'pricePerBed': 4500,
      });
      expect(room.label, contains('A1'));
      expect(room.isAvailable, isTrue);

      final bed = StudentBedOptionModel.fromJson(<String, dynamic>{
        'id': 'b1',
        'roomId': 'r1',
        'propertyId': 'p1',
        'label': 'Bed 1',
        'status': 'available',
      });
      expect(bed.displayName, 'Bed 1');
      expect(bed.roomId, 'r1');
      expect(bed.isAvailable, isTrue);
    });
  });

  group('createListing payloads per scope', () {
    test('sends only studentRoomId for room scope', () async {
      final captured = <RequestOptions>[];
      final remote = PropertyRemoteDataSource(_dio(_Adapter((options) async {
        captured.add(options);
        return _json(<String, dynamic>{
          'listing': <String, dynamic>{
            'id': 'l1',
            'propertyId': 'p1',
            'title': 'Room listing',
            'status': 'draft',
            'studentRoomId': 'r1',
          },
        });
      })));

      final listing = await remote.createListing(
        propertyId: 'p1',
        title: 'Room listing',
        rentAmount: 5000,
        studentRoomId: 'r1',
      );

      final body = captured.single.data as Map<String, dynamic>;
      expect(body['studentRoomId'], 'r1');
      expect(body.containsKey('unitId'), isFalse);
      expect(body.containsKey('studentBedId'), isFalse);
      expect(listing.scope, ListingScope.room);
    });

    test('sends only studentBedId for bed scope', () async {
      final captured = <RequestOptions>[];
      final remote = PropertyRemoteDataSource(_dio(_Adapter((options) async {
        captured.add(options);
        return _json(<String, dynamic>{
          'listing': <String, dynamic>{
            'id': 'l1',
            'propertyId': 'p1',
            'title': 'Bed listing',
            'status': 'draft',
            'studentBedId': 'b1',
          },
        });
      })));

      await remote.createListing(
        propertyId: 'p1',
        title: 'Bed listing',
        rentAmount: 4500,
        studentBedId: 'b1',
      );

      final body = captured.single.data as Map<String, dynamic>;
      expect(body['studentBedId'], 'b1');
      expect(body.containsKey('studentRoomId'), isFalse);
      expect(body.containsKey('unitId'), isFalse);
    });

    test('omits all scope fields for whole-property scope', () async {
      final captured = <RequestOptions>[];
      final remote = PropertyRemoteDataSource(_dio(_Adapter((options) async {
        captured.add(options);
        return _json(<String, dynamic>{
          'listing': <String, dynamic>{
            'id': 'l1',
            'propertyId': 'p1',
            'title': 'Property listing',
            'status': 'draft',
          },
        });
      })));

      await remote.createListing(
        propertyId: 'p1',
        title: 'Property listing',
        rentAmount: 12000,
      );

      final body = captured.single.data as Map<String, dynamic>;
      expect(body.containsKey('unitId'), isFalse);
      expect(body.containsKey('studentRoomId'), isFalse);
      expect(body.containsKey('studentBedId'), isFalse);
    });
  });

  group('updateListing payloads per scope', () {
    test('switches an existing unit listing to a room listing', () async {
      final captured = <RequestOptions>[];
      final remote = PropertyRemoteDataSource(_dio(_Adapter((options) async {
        captured.add(options);
        return _json(<String, dynamic>{
          'listing': <String, dynamic>{
            'id': 'l1',
            'propertyId': 'p1',
            'title': 'Updated',
            'status': 'draft',
            'studentRoomId': 'r1',
          },
        });
      })));

      await remote.updateListing(
        listingId: 'l1',
        title: 'Updated',
        studentRoomId: 'r1',
        clearUnit: true,
      );

      expect(captured.single.method, 'PATCH');
      final body = captured.single.data as Map<String, dynamic>;
      expect(body['studentRoomId'], 'r1');
      expect(body['unitId'], isNull);
    });

    test('sends null studentBedId when switching a bed listing to a room',
        () async {
      final captured = <RequestOptions>[];
      final remote = PropertyRemoteDataSource(_dio(_Adapter((options) async {
        captured.add(options);
        return _json(<String, dynamic>{
          'listing': <String, dynamic>{
            'id': 'l1',
            'propertyId': 'p1',
            'title': 'Updated',
            'status': 'draft',
            'studentRoomId': 'r1',
          },
        });
      })));

      await remote.updateListing(
        listingId: 'l1',
        studentRoomId: 'r1',
        clearBed: true,
      );

      final body = captured.single.data as Map<String, dynamic>;
      expect(body['studentRoomId'], 'r1');
      expect(body['studentBedId'], isNull);
    });
  });

  group('getStudentBeds', () {
    test('queries by propertyId and parses the array', () async {
      final captured = <RequestOptions>[];
      final remote = PropertyRemoteDataSource(_dio(_Adapter((options) async {
        captured.add(options);
        return ResponseBody.fromString(
          jsonEncode(<dynamic>[
            <String, dynamic>{
              'id': 'b1',
              'roomId': 'r1',
              'propertyId': 'p1',
              'label': 'Bed 1',
              'status': 'available',
            },
          ]),
          200,
          headers: {Headers.contentTypeHeader: [Headers.jsonContentType]},
        );
      })));

      final beds = await remote.getStudentBeds(propertyId: 'p1');
      expect(beds.single['id'], 'b1');
      expect(captured.single.queryParameters['propertyId'], 'p1');
    });
  });
}