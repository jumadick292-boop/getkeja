import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/features/house_seeker/data/datasources/house_seeker_remote_datasource.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/state/house_seeker_state.dart';

class _SearchAdapter implements HttpClientAdapter {
  _SearchAdapter(this.handler);

  final Future<ResponseBody> Function(RequestOptions options) handler;
  final requests = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) {
    requests.add(options);
    return handler(options);
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody _json(Object body, {int status = 200}) => ResponseBody.fromString(
  jsonEncode(body),
  status,
  headers: {
    Headers.contentTypeHeader: [Headers.jsonContentType],
  },
);

void main() {
  test('sends neighborhood through the real list-search request', () async {
    final adapter = _SearchAdapter(
      (_) async => _json({'items': [], 'total': 0, 'limit': 20, 'offset': 0}),
    );
    final remote = HouseSeekerRemoteDataSource(
      Dio()..httpClientAdapter = adapter,
    );

    await remote.searchListings(
      q: 'apartment',
      neighbourhood: 'Kileleshwa',
      limit: 20,
    );

    expect(adapter.requests, hasLength(1));
    expect(
      adapter.requests.single.queryParameters['neighbourhood'],
      'Kileleshwa',
    );
    expect(adapter.requests.single.queryParameters['q'], 'apartment');
  });

  test('parses saved-search run listings and retains pagination', () async {
    final adapter = _SearchAdapter(
      (_) async => _json({
        'items': [
          {
            'listingId': 'listing-1',
            'propertyId': 'property-1',
            'title': 'Riverside apartment',
            'propertyType': 'apartment',
            'city': 'Nairobi',
            'county': 'Nairobi',
            'rentAmount': 65000,
            'images': [],
            'amenities': ['parking'],
            'videos': [],
          },
        ],
        'total': 3,
        'limit': 1,
        'offset': 1,
      }),
    );
    final remote = HouseSeekerRemoteDataSource(
      Dio()..httpClientAdapter = adapter,
    );

    final result = await remote.runSavedSearch('search-1');

    expect(result.items, hasLength(1));
    expect(result.items.single.listingId, 'listing-1');
    expect(result.items.single.title, 'Riverside apartment');
    expect(result.total, 3);
    expect(result.limit, 1);
    expect(result.offset, 1);
    expect(result.hasMore, isTrue);
  });

  test(
    'treats a successful empty saved-search response as empty results',
    () async {
      final adapter = _SearchAdapter(
        (_) async => _json({'items': [], 'total': 0, 'limit': 20, 'offset': 0}),
      );
      final remote = HouseSeekerRemoteDataSource(
        Dio()..httpClientAdapter = adapter,
      );

      final result = await remote.runSavedSearch('search-empty');

      expect(result.items, isEmpty);
      expect(result.total, 0);
      expect(result.limit, 20);
      expect(result.offset, 0);
    },
  );

  test('keeps API errors distinct from an empty successful result', () async {
    final adapter = _SearchAdapter(
      (_) async => _json({'message': 'Search failed'}, status: 500),
    );
    final remote = HouseSeekerRemoteDataSource(
      Dio()..httpClientAdapter = adapter,
    );

    await expectLater(
      remote.runSavedSearch('search-failed'),
      throwsA(isA<ServerException>()),
    );
  });

  test('all saved criteria serialize and reopen without loss', () {
    const commercial = HouseSeekerFilter(
      q: 'workspace',
      city: 'Nairobi',
      county: 'Nairobi',
      neighbourhood: 'Westlands',
      intent: 'rent',
      marketCategory: 'commercial',
      intendedAudience: 'professionals',
      propertyType: 'office',
      rentMin: 50000,
      rentMax: 200000,
      bedrooms: 2,
      bathrooms: 1,
      furnished: 'false',
      amenities: 'parking,security',
      floorAreaMin: 80,
      floorAreaMax: 400,
      facilities: 'lift,backup_power',
      sort: 'price_asc',
    );
    final reopened = HouseSeekerFilter.fromCriteria(commercial.toCriteria());

    expect(reopened.toCriteria(), commercial.toCriteria());

    const student = HouseSeekerFilter(
      marketCategory: 'student',
      minAvailableBeds: 4,
      studentPriceBasis: 'per_bed',
      facilities: 'study_area',
    );
    expect(
      HouseSeekerFilter.fromCriteria(student.toCriteria()).toCriteria(),
      student.toCriteria(),
    );

    const shortStay = HouseSeekerFilter(
      marketCategory: 'short_stay',
      maxGuestsMin: 2,
      maxGuestsMax: 6,
      shortStayPriceBasis: 'per_person',
      facilities: 'pool',
    );
    expect(
      HouseSeekerFilter.fromCriteria(shortStay.toCriteria()).toCriteria(),
      shortStay.toCriteria(),
    );

    const land = HouseSeekerFilter(
      marketCategory: 'land',
      landAreaMin: 1,
      landAreaMax: 5,
      landAreaUnit: 'acres',
    );
    expect(
      HouseSeekerFilter.fromCriteria(land.toCriteria()).toCriteria(),
      land.toCriteria(),
    );
  });
}
