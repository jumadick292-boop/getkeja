// House Seeker property detail tests.
// Covers ListingDetailModel parsing and widget tests for the detail page.

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/house_seeker/domain/entities/house_seeker_models.dart';
import 'package:get_keja_mobile/features/house_seeker/domain/repositories/house_seeker_repository.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/pages/house_seeker_listing_detail_page.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/state/house_seeker_state.dart';
import 'house_seeker_test_utils.dart';

final _detailListing = ListingDetailModel(
  listingId: '00000000-0000-0000-0000-000000000001',
  propertyId: '00000000-0000-0000-0000-000000000002',
  title: 'Cosy 1BR Riverside',
  propertyType: 'apartment',
  city: 'Nairobi',
  county: 'Nairobi',
  rentAmount: 45000,
  images: const <String>[
    'https://example.com/img1.jpg',
    'https://example.com/img2.jpg',
  ],
  amenities: const <String>['wifi', 'parking'],
  videos: <ListingVideo>[
    ListingVideo(
      url: 'https://cloudinary.com/tour.mp4',
      mimeType: 'video/mp4',
      durationSeconds: 30,
      width: 1920,
      height: 1080,
    ),
  ],
  bedrooms: 1,
  bathrooms: 1,
  furnished: true,
  landlordFirstName: 'John',
  address: '123 Riverside Drive, Nairobi',
  description: 'A beautiful test property with garden.',
  features: const <String>['balcony'],
  pricingFrequency: 'monthly',
);

class _DetailFakeRepository implements HouseSeekerRepository {
  _DetailFakeRepository(this._detail);

  final ListingDetailModel? _detail;
  Map<String, Object?>? submittedApplication;

  @override
  Future<ListingDetailModel> getListingDetail(String listingId) async {
    if (_detail == null) throw Exception('Listing not found');
    return _detail;
  }

  @override
  Future<List<ListingCardModel>> getRelatedListings(String listingId) async =>
      <ListingCardModel>[];

  @override
  Future<SearchResultModel> searchListings({
    String? q,
    String? city,
    String? county,
    String? neighbourhood,
    String? propertyType,
    num? rentMin,
    num? rentMax,
    int? bedrooms,
    int? bathrooms,
    String? furnished,
    String? amenities,
    String? intent,
    String? marketCategory,
    String? intendedAudience,
    num? floorAreaMin,
    num? landAreaMin,
    num? landAreaMax,
    String? landAreaUnit,
    num? floorAreaMax,
    int? maxGuestsMin,
    int? maxGuestsMax,
    int? minAvailableBeds,
    String? studentPriceBasis,
    String? shortStayPriceBasis,
    String? facilities,
    String sort = 'relevance',
    int limit = 20,
    int offset = 0,
  }) async => SearchResultModel(
    items: <ListingCardModel>[],
    total: 0,
    limit: limit,
    offset: offset,
  );

  @override
  Future<List<ListingCardModel>> getFeatured() async => <ListingCardModel>[];

  @override
  Future<List<ListingCardModel>> getRecentlyPublished() async =>
      <ListingCardModel>[];

  @override
  Future<List<ListingCardModel>> getMapListings({
    required double north,
    required double south,
    required double east,
    required double west,
    String? q,
    String? propertyType,
    num? rentMin,
    num? rentMax,
    int? bedrooms,
    String? intent,
    String? marketCategory,
    String? intendedAudience,
    String? furnished,
    num? floorAreaMin,
    num? landAreaMin,
    num? landAreaMax,
    String? landAreaUnit,
    num? floorAreaMax,
    int? maxGuestsMin,
    int? maxGuestsMax,
    int? minAvailableBeds,
    String? studentPriceBasis,
    String? shortStayPriceBasis,
    String? facilities,
    int limit = 100,
  }) async => <ListingCardModel>[];

  @override
  Future<FilterFacetsModel> getFilterFacets() async => FilterFacetsModel(
    propertyTypes: const <String>[],
    counties: const <String>[],
  );

  @override
  Future<void> saveListing(
    String listingId, {
    String? collection,
    String? notes,
  }) async {}

  @override
  Future<void> removeSavedListing(String listingId) async {}

  @override
  Future<List<SavedListingModel>> getSavedListings({
    int limit = 20,
    int offset = 0,
  }) async => <SavedListingModel>[];

  @override
  Future<List<SavedSearchModel>> getSavedSearches() async =>
      <SavedSearchModel>[];

  @override
  Future<SavedSearchModel> createSavedSearch({
    required String name,
    required Map<String, dynamic> criteria,
    bool alertsEnabled = true,
    String? alertFrequency,
  }) async => throw UnimplementedError();

  @override
  Future<void> deleteSavedSearch(String searchId) async {}

  @override
  Future<SavedSearchModel> updateSavedSearch({
    required String searchId,
    String? name,
    Map<String, dynamic>? criteria,
    bool? alertsEnabled,
    String? alertFrequency,
  }) async => throw UnimplementedError();

  @override
  Future<SearchResultModel> runSavedSearch(String searchId) async =>
      throw UnimplementedError();

  @override
  Future<EnquiryModel> submitEnquiry({
    required String propertyId,
    String? listingId,
    String? unitId,
    required String message,
    String? phone,
  }) async => throw UnimplementedError();

  @override
  Future<List<EnquiryModel>> getEnquiries({
    int limit = 20,
    int offset = 0,
  }) async => <EnquiryModel>[];

  @override
  Future<void> withdrawEnquiry(String enquiryId) async {}

  @override
  Future<HouseSeekerPreferencesModel?> getPreferences() async => null;

  @override
  Future<void> updatePreferences(Map<String, dynamic> body) async {}

  @override
  Future<void> reportListing({
    required String listingId,
    required String reason,
    String? details,
  }) async {}

  @override
  Future<SiteVisitModel> requestSiteVisit({
    required String propertyId,
    String? listingId,
    String? unitId,
    required String scheduledAt,
    int durationMinutes = 30,
    String? visitorNotes,
    String? phone,
  }) async => throw UnimplementedError();

  @override
  Future<List<SiteVisitModel>> getSiteVisits({
    int limit = 20,
    int offset = 0,
  }) async => <SiteVisitModel>[];

  @override
  Future<void> cancelSiteVisit(String visitId) async {}

  @override
  Future<void> rescheduleSiteVisit(
    String visitId, {
    required String scheduledAt,
  }) async {}

  @override
  Future<StartConversationResult> startConversation({
    required String propertyId,
    String landlordUserId = '',
    String? listingId,
    String? unitId,
    String? subject,
    String? rentalApplicationId,
    String? rentalProposalId,
    String message = '',
  }) async => throw UnimplementedError();

  @override
  Future<List<ConversationModel>> getConversations({
    int limit = 20,
    int offset = 0,
  }) async => <ConversationModel>[];

  @override
  Future<List<MessageModel>> getMessages(
    String conversationId, {
    int limit = 50,
    int offset = 0,
  }) async => <MessageModel>[];

  @override
  Future<MessageModel> sendMessage({
    required String conversationId,
    required String content,
    String? clientMessageId,
  }) async => throw UnimplementedError();

  @override
  Future<void> markConversationRead(String conversationId) async {}

  @override
  Future<RentalApplicationModel> submitApplication({
    required String propertyId,
    String? listingId,
    String? unitId,
    String? preferredStartDate,
    String? preferredEndDate,
    num? proposedRentAmount,
    String? employerName,
    String? employerContact,
    num? monthlyIncome,
  }) async {
    submittedApplication = <String, Object?>{
      'propertyId': propertyId,
      'listingId': listingId,
      'unitId': unitId,
    };
    return RentalApplicationModel(
      id: 'application-1',
      propertyId: propertyId,
      status: 'submitted',
    );
  }

  @override
  Future<List<RentalApplicationModel>> getApplications({
    int limit = 20,
    int offset = 0,
  }) async => <RentalApplicationModel>[];

  @override
  Future<void> withdrawApplication(String applicationId) async {}

  @override
  Future<List<RentalProposalModel>> getProposals({
    String? status,
    int limit = 20,
    int offset = 0,
  }) async => <RentalProposalModel>[];

  @override
  Future<RentalProposalModel> respondToProposal({
    required String proposalId,
    required String action,
    String? reason,
    Map<String, dynamic>? counter,
  }) async => throw UnimplementedError();

  @override
  Future<RentalJourneyModel> getJourney() async =>
      RentalJourneyModel(counts: JourneyCounts());

  @override
  Future<ComparisonListModel> getComparison({
    int limit = 20,
    int offset = 0,
  }) async => ComparisonListModel(
    items: <ComparisonListingModel>[],
    total: 0,
    limit: limit,
    offset: offset,
  );

  @override
  Future<ComparisonAddResult> addToComparison(String listingId) async =>
      ComparisonAddResult(added: true, listingId: listingId);

  @override
  Future<ComparisonRemoveResult> removeFromComparison(String listingId) async =>
      ComparisonRemoveResult(removed: true);

  @override
  Future<ComparisonClearResult> clearComparison() async =>
      ComparisonClearResult(cleared: true, removedCount: 0);
}

void _setViewport(WidgetTester tester, double width, double height) {
  tester.view.physicalSize = Size(width, height);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

Widget _detailApp({
  required ListingDetailModel? detail,
  _DetailFakeRepository? repository,
  Locale locale = const Locale('en'),
}) {
  return ProviderScope(
    overrides: [
      houseSeekerRepositoryProvider.overrideWithValue(
        repository ?? _DetailFakeRepository(detail),
      ),
    ],
    child: houseSeekerApp(
      child: const HouseSeekerListingDetailPage(listingId: 'any-id'),
      locale: locale,
    ),
  );
}

void main() {
  group('ListingDetailModel parsing', () {
    test('parses pricingFrequency and computes pricingLabel', () {
      final json = <String, dynamic>{
        'listingId': 'l1',
        'propertyId': 'p1',
        'title': 'Test',
        'propertyType': 'apartment',
        'city': 'Nairobi',
        'county': 'Nairobi',
        'rentAmount': 50000,
        'images': <String>[],
        'amenities': <String>[],
        'pricingFrequency': 'weekly',
      };
      final model = ListingDetailModel.fromJson(json);
      expect(model.pricingFrequency, 'weekly');
      expect(model.pricingLabel, '/week');
    });

    test('pricingLabel defaults to /month for monthly', () {
      final json = <String, dynamic>{
        'listingId': 'l1',
        'propertyId': 'p1',
        'title': 'Test',
        'propertyType': 'apartment',
        'city': 'Nairobi',
        'county': 'Nairobi',
        'rentAmount': 50000,
        'images': <String>[],
        'amenities': <String>[],
        'pricingFrequency': 'monthly',
      };
      final model = ListingDetailModel.fromJson(json);
      expect(model.pricingLabel, '/month');
    });

    test('pricingLabel returns /year for annual', () {
      final json = <String, dynamic>{
        'listingId': 'l1',
        'propertyId': 'p1',
        'title': 'Test',
        'propertyType': 'apartment',
        'city': 'Nairobi',
        'county': 'Nairobi',
        'rentAmount': 50000,
        'images': <String>[],
        'amenities': <String>[],
        'pricingFrequency': 'annual',
      };
      final model = ListingDetailModel.fromJson(json);
      expect(model.pricingLabel, '/year');
    });

    test('pricingLabel returns for sale for sale frequency', () {
      final json = <String, dynamic>{
        'listingId': 'l1',
        'propertyId': 'p1',
        'title': 'Test',
        'propertyType': 'apartment',
        'city': 'Nairobi',
        'county': 'Nairobi',
        'rentAmount': 50000,
        'images': <String>[],
        'amenities': <String>[],
        'pricingFrequency': 'sale',
      };
      final model = ListingDetailModel.fromJson(json);
      expect(model.pricingLabel, 'for sale');
    });

    test('pricingLabel defaults to /month when frequency is null', () {
      final json = <String, dynamic>{
        'listingId': 'l1',
        'propertyId': 'p1',
        'title': 'Test',
        'propertyType': 'apartment',
        'city': 'Nairobi',
        'county': 'Nairobi',
        'rentAmount': 50000,
        'images': <String>[],
        'amenities': <String>[],
      };
      final model = ListingDetailModel.fromJson(json);
      expect(model.pricingFrequency, isNull);
      expect(model.pricingLabel, '/month');
    });

    test('parses optional fields as null when missing', () {
      final json = <String, dynamic>{
        'listingId': 'l1',
        'propertyId': 'p1',
        'title': 'Test',
        'propertyType': 'apartment',
        'city': 'Nairobi',
        'county': 'Nairobi',
        'rentAmount': 50000,
        'images': <String>[],
        'amenities': <String>[],
      };
      final model = ListingDetailModel.fromJson(json);
      expect(model.bedrooms, isNull);
      expect(model.bathrooms, isNull);
      expect(model.address, isNull);
      expect(model.landlordFirstName, isNull);
      expect(model.latitude, isNull);
      expect(model.longitude, isNull);
      expect(model.features, isEmpty);
    });

    test('parses the selected student room and bed from listing details', () {
      final model = ListingDetailModel.fromJson(<String, dynamic>{
        'listingId': 'bed-listing-1',
        'propertyId': 'property-1',
        'title': 'Student bed',
        'propertyType': 'student_accommodation',
        'city': 'Nairobi',
        'county': 'Nairobi',
        'rentAmount': 12000,
        'images': <String>[],
        'amenities': <String>[],
        'videos': <dynamic>[],
        'listingScope': 'student_bed',
        'studentRoomId': 'room-1',
        'studentBedId': 'bed-1',
        'roomLabel': 'Room 4',
        'bedLabel': 'Bed B1',
      });

      expect(model.listingScope, 'student_bed');
      expect(model.studentRoomId, 'room-1');
      expect(model.studentBedId, 'bed-1');
      expect(model.roomLabel, 'Room 4');
      expect(model.bedLabel, 'Bed B1');
    });
  });

  group('Detail page widget tests', () {
    testWidgets('loaded state shows title, price, and location', (
      tester,
    ) async {
      _setViewport(tester, 390, 844);
      await tester.pumpWidget(_detailApp(detail: _detailListing));
      await tester.pumpAndSettle();
      expect(find.text('Cosy 1BR Riverside'), findsOneWidget);
      expect(find.text('KES 45,000/month'), findsOneWidget);
      expect(find.text('123 Riverside Drive, Nairobi'), findsOneWidget);
      expect(find.text('Property owner'), findsOneWidget);
      expect(find.text('John'), findsOneWidget);
    });

    testWidgets('shows selected bed and submits its listing identity', (
      tester,
    ) async {
      _setViewport(tester, 390, 844);
      final listing = ListingDetailModel(
        listingId: 'bed-listing-1',
        propertyId: 'property-1',
        title: 'Student bed',
        propertyType: 'student_accommodation',
        city: 'Nairobi',
        county: 'Nairobi',
        rentAmount: 12000,
        images: const <String>[],
        amenities: const <String>[],
        videos: const <ListingVideo>[],
        listingScope: 'student_bed',
        studentRoomId: 'room-1',
        studentBedId: 'bed-1',
        roomLabel: 'Room 4',
        bedLabel: 'Bed B1',
        availableBeds: 1,
        studentDetails: const <String, dynamic>{'name': 'Campus Residence'},
      );
      final repository = _DetailFakeRepository(listing);
      await tester.pumpWidget(
        _detailApp(detail: listing, repository: repository),
      );
      await tester.pumpAndSettle();

      expect(find.text('Room'), findsOneWidget);
      expect(find.text('Room 4'), findsOneWidget);
      expect(find.text('Bed'), findsOneWidget);
      expect(find.text('Bed B1'), findsOneWidget);

      await tester.ensureVisible(find.text('Apply Now'));
      await tester.tap(find.text('Apply Now'));
      await tester.pumpAndSettle();
      expect(find.text('Selected room/bed: Room 4 · Bed B1'), findsOneWidget);
      await tester.tap(find.text('Submit application'));
      await tester.pumpAndSettle();

      expect(repository.submittedApplication?['listingId'], 'bed-listing-1');
      expect(repository.submittedApplication?['propertyId'], 'property-1');
    });

    testWidgets('loaded state shows Swahili localization', (tester) async {
      _setViewport(tester, 390, 844);
      await tester.pumpWidget(
        _detailApp(detail: _detailListing, locale: const Locale('sw')),
      );
      await tester.pumpAndSettle();
      expect(find.text('Mwenye milki'), findsOneWidget);
      expect(find.text('John'), findsOneWidget);
    });

    testWidgets('error state shows property not found when detail is null', (
      tester,
    ) async {
      _setViewport(tester, 390, 844);
      await tester.pumpWidget(_detailApp(detail: null));
      await tester.pumpAndSettle();
      expect(find.text('Property not found.'), findsOneWidget);
    });

    testWidgets('gallery renders images without broken icons', (tester) async {
      _setViewport(tester, 390, 844);
      await tester.pumpWidget(_detailApp(detail: _detailListing));
      await tester.pumpAndSettle();
      expect(find.byType(PageView), findsWidgets);
    });

    testWidgets('amenities section shows chips', (tester) async {
      _setViewport(tester, 390, 844);
      await tester.pumpWidget(_detailApp(detail: _detailListing));
      await tester.pumpAndSettle();
      expect(find.text('Wifi'), findsOneWidget);
      expect(find.text('Parking'), findsOneWidget);
    });

    testWidgets('shows pricing on request when rent is null', (tester) async {
      _setViewport(tester, 390, 844);
      final listing = _detailListing.copyWith(null);
      await tester.pumpWidget(_detailApp(detail: listing));
      await tester.pumpAndSettle();
      expect(find.text('Price on request'), findsOneWidget);
    });

    testWidgets('displays description', (tester) async {
      _setViewport(tester, 390, 844);
      await tester.pumpWidget(_detailApp(detail: _detailListing));
      await tester.pumpAndSettle();
      expect(
        find.text('A beautiful test property with garden.'),
        findsOneWidget,
      );
    });

    testWidgets('video section renders with play icon', (tester) async {
      _setViewport(tester, 390, 844);
      await tester.pumpWidget(_detailApp(detail: _detailListing));
      await tester.pumpAndSettle();
      expect(find.text('video/mp4'), findsWidgets);
      expect(find.byIcon(Icons.play_circle_fill), findsWidgets);
    });

    testWidgets('no video section when videos is empty', (tester) async {
      _setViewport(tester, 390, 844);
      final listing = _detailListing.copyWith(null);
      final noVideo = ListingDetailModel(
        listingId: listing.listingId,
        propertyId: listing.propertyId,
        title: listing.title,
        propertyType: listing.propertyType,
        city: listing.city,
        county: listing.county,
        rentAmount: listing.rentAmount,
        images: listing.images,
        amenities: listing.amenities,
        videos: const <ListingVideo>[],
        bedrooms: listing.bedrooms,
        bathrooms: listing.bathrooms,
        furnished: listing.furnished,
        landlordFirstName: listing.landlordFirstName,
        address: listing.address,
        description: listing.description,
        features: listing.features,
        pricingFrequency: listing.pricingFrequency,
      );
      await tester.pumpWidget(_detailApp(detail: noVideo));
      await tester.pumpAndSettle();
      expect(find.text('Video'), findsNothing);
    });
  });

  group('ListingVideo parsing', () {
    test('parses video with all fields', () {
      final video = ListingVideo.fromJson(<String, dynamic>{
        'url': 'https://cloudinary.com/tour.mp4',
        'mime_type': 'video/mp4',
        'duration_seconds': 30,
        'width': 1920,
        'height': 1080,
      });
      expect(video.url, 'https://cloudinary.com/tour.mp4');
      expect(video.mimeType, 'video/mp4');
      expect(video.durationSeconds, 30);
      expect(video.width, 1920);
      expect(video.height, 1080);
      expect(video.isMp4, isTrue);
    });

    test('parses video with missing optional fields', () {
      final video = ListingVideo.fromJson(<String, dynamic>{
        'url': 'https://cloudinary.com/clip.mov',
      });
      expect(video.url, 'https://cloudinary.com/clip.mov');
      expect(video.mimeType, isNull);
      expect(video.durationSeconds, isNull);
      expect(video.isMp4, isFalse);
    });

    test('ListingVideo.listFromJson parses list of videos', () {
      final list = ListingVideo.listFromJson(<dynamic>[
        <String, dynamic>{
          'url': 'https://cloudinary.com/tour.mp4',
          'mime_type': 'video/mp4',
        },
        <String, dynamic>{
          'url': 'https://cloudinary.com/clip.mov',
          'mime_type': 'video/quicktime',
        },
      ]);
      expect(list.length, 2);
      expect(list[0].url, 'https://cloudinary.com/tour.mp4');
      expect(list[1].url, 'https://cloudinary.com/clip.mov');
      expect(list[1].isMp4, isFalse);
    });

    test('ListingVideo.listFromJson handles null and non-list', () {
      expect(ListingVideo.listFromJson(null), isEmpty);
      expect(ListingVideo.listFromJson('not a list'), isEmpty);
    });
  });

  group('ListingCardModel video parsing', () {
    test('fromJson parses videos array', () {
      final json = <String, dynamic>{
        'listingId': '00000000-0000-0000-0000-000000000001',
        'propertyId': '00000000-0000-0000-0000-000000000002',
        'title': 'Test Listing',
        'propertyType': 'apartment',
        'city': 'Nairobi',
        'county': 'Nairobi',
        'rentAmount': 45000,
        'images': <String>['https://example.com/img1.jpg'],
        'amenities': <String>['wifi'],
        'videos': <dynamic>[
          <String, dynamic>{
            'url': 'https://cloudinary.com/tour.mp4',
            'mime_type': 'video/mp4',
            'duration_seconds': 30,
          },
        ],
        'listingStatus': 'published',
      };
      final model = ListingCardModel.fromJson(json);
      expect(model.hasVideo, isTrue);
      expect(model.primaryVideo, 'https://cloudinary.com/tour.mp4');
      expect(model.videos.length, 1);
      expect(model.videos.first.mimeType, 'video/mp4');
      expect(model.videos.first.durationSeconds, 30);
    });

    test('fromJson handles missing videos field', () {
      final json = <String, dynamic>{
        'listingId': '00000000-0000-0000-0000-000000000001',
        'propertyId': '00000000-0000-0000-0000-000000000002',
        'title': 'Test Listing',
        'propertyType': 'apartment',
        'city': 'Nairobi',
        'county': 'Nairobi',
        'rentAmount': 45000,
        'images': <String>['https://example.com/img1.jpg'],
        'amenities': <String>[],
        'listingStatus': 'published',
      };
      final model = ListingCardModel.fromJson(json);
      expect(model.hasVideo, isFalse);
      expect(model.videos, isEmpty);
    });
  });

  group('ListingDetailModel video parsing', () {
    test('fromJson parses videos array', () {
      final json = <String, dynamic>{
        'listingId': '00000000-0000-0000-0000-000000000001',
        'propertyId': '00000000-0000-0000-0000-000000000002',
        'title': 'Test Listing',
        'propertyType': 'apartment',
        'city': 'Nairobi',
        'county': 'Nairobi',
        'rentAmount': 45000,
        'images': <String>['https://example.com/img1.jpg'],
        'amenities': <String>[],
        'videos': <dynamic>[
          <String, dynamic>{
            'url': 'https://cloudinary.com/tour.mp4',
            'mime_type': 'video/mp4',
            'duration_seconds': 30,
            'width': 1920,
            'height': 1080,
          },
        ],
        'listingStatus': 'published',
      };
      final model = ListingDetailModel.fromJson(json);
      expect(model.hasVideo, isTrue);
      expect(model.primaryVideo, 'https://cloudinary.com/tour.mp4');
      expect(model.videos.length, 1);
      expect(model.videos.first.width, 1920);
      expect(model.videos.first.height, 1080);
    });
  });
}

extension on ListingDetailModel {
  ListingDetailModel copyWith(num? rentAmount) {
    return ListingDetailModel(
      listingId: listingId,
      propertyId: propertyId,
      title: title,
      propertyType: propertyType,
      city: city,
      county: county,
      rentAmount: rentAmount,
      images: images,
      amenities: amenities,
      bedrooms: bedrooms,
      bathrooms: bathrooms,
      furnished: furnished,
      landlordFirstName: landlordFirstName,
      address: address,
      description: description,
      features: features,
      pricingFrequency: pricingFrequency,
      videos: videos,
    );
  }
}
