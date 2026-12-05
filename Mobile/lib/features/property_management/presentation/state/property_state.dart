library features.property_management.presentation.state.property_state;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/features/property_management/data/models/property_model.dart';
import 'package:get_keja_mobile/features/property_management/data/repositories/property_repository_impl.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/domain/repositories/property_repository.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/create_enquiry.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/create_listing.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/create_property.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/create_unit.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/update_listing.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/cancel_site_visit.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/confirm_site_visit.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/decline_site_visit.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/get_dashboard_stats.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/get_enquiries.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/get_listings.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/get_properties.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/get_property.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/get_site_visit.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/get_site_visits.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/get_units.dart';
import 'package:get_keja_mobile/features/property_management/domain/usecases/reschedule_site_visit.dart';

final propertyRepositoryProvider = Provider<PropertyRepository>((ref) {
  final apiClient = ref.watch(apiClientProvider);
  return PropertyRepositoryImpl.fromApiClient(apiClient);
});

/// Loads real property media for compact management cards without duplicating
/// the existing authenticated media endpoint or keeping unrelated state.
final propertyCardMediaProvider =
    FutureProvider.family<List<PropertyMedia>, String>((ref, propertyId) {
      return ref.watch(propertyRepositoryProvider).getPropertyMedia(propertyId);
    });

class PropertyState {
  const PropertyState({
    this.properties = const [],
    this.units = const [],
    this.studentRooms = const [],
    this.studentBeds = const [],
    this.listings = const [],
    this.enquiries = const [],
    this.siteVisits = const [],
    this.media = const [],
    this.assignments = const [],
    this.leasingDashboard,
    this.selectedSiteVisit,
    this.selectedProperty,
    this.dashboardStats,
    this.isLoading = false,
    this.error,
    this.publicationError,
  });

  final List<Property> properties;
  final List<PropertyUnit> units;
  final List<StudentRoomOption> studentRooms;
  final List<StudentBedOption> studentBeds;
  final List<PropertyListing> listings;
  final List<PropertyEnquiry> enquiries;
  final List<SiteVisit> siteVisits;
  final List<PropertyMedia> media;
  final List<PropertyAssignment> assignments;
  final LeasingDashboard? leasingDashboard;
  final SiteVisit? selectedSiteVisit;
  final Property? selectedProperty;
  final LandlordDashboardStats? dashboardStats;
  final bool isLoading;
  final String? error;
  final AppException? publicationError;

  PropertyState copyWith({
    List<Property>? properties,
    List<PropertyUnit>? units,
    List<StudentRoomOption>? studentRooms,
    List<StudentBedOption>? studentBeds,
    List<PropertyListing>? listings,
    List<PropertyEnquiry>? enquiries,
    List<SiteVisit>? siteVisits,
    List<PropertyMedia>? media,
    List<PropertyAssignment>? assignments,
    LeasingDashboard? leasingDashboard,
    SiteVisit? selectedSiteVisit,
    Property? selectedProperty,
    LandlordDashboardStats? dashboardStats,
    bool? isLoading,
    String? error,
    AppException? publicationError,
  }) {
    return PropertyState(
      properties: properties ?? this.properties,
      units: units ?? this.units,
      studentRooms: studentRooms ?? this.studentRooms,
      studentBeds: studentBeds ?? this.studentBeds,
      listings: listings ?? this.listings,
      enquiries: enquiries ?? this.enquiries,
      siteVisits: siteVisits ?? this.siteVisits,
      media: media ?? this.media,
      assignments: assignments ?? this.assignments,
      leasingDashboard: leasingDashboard ?? this.leasingDashboard,
      selectedSiteVisit: selectedSiteVisit ?? this.selectedSiteVisit,
      selectedProperty: selectedProperty ?? this.selectedProperty,
      dashboardStats: dashboardStats ?? this.dashboardStats,
      isLoading: isLoading ?? this.isLoading,
      error: error,
      publicationError: publicationError,
    );
  }
}

class PropertyNotifier extends Notifier<PropertyState> {
  @override
  PropertyState build() => const PropertyState();

  PropertyRepository get _repository => ref.read(propertyRepositoryProvider);

  GetProperties get _getProperties => GetProperties(_repository);
  GetProperty get _getProperty => GetProperty(_repository);
  CreateProperty get _createProperty => CreateProperty(_repository);
  GetUnits get _getUnits => GetUnits(_repository);
  CreateUnit get _createUnit => CreateUnit(_repository);
  GetListings get _getListings => GetListings(_repository);
  CreateListing get _createListing => CreateListing(_repository);
  UpdateListing get _updateListing => UpdateListing(_repository);
  GetEnquiries get _getEnquiries => GetEnquiries(_repository);
  CreateEnquiry get _createEnquiry => CreateEnquiry(_repository);
  GetDashboardStats get _getDashboardStats => GetDashboardStats(_repository);
  GetSiteVisits get _getSiteVisits => GetSiteVisits(_repository);
  GetSiteVisit get _getSiteVisit => GetSiteVisit(_repository);
  ConfirmSiteVisit get _confirmSiteVisit => ConfirmSiteVisit(_repository);
  DeclineSiteVisit get _declineSiteVisit => DeclineSiteVisit(_repository);
  RescheduleSiteVisit get _rescheduleSiteVisit =>
      RescheduleSiteVisit(_repository);
  CancelSiteVisit get _cancelSiteVisit => CancelSiteVisit(_repository);

  Future<void> loadProperties({String? status, String? city}) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final properties = await _getProperties(status: status, city: city);
      state = state.copyWith(properties: properties, isLoading: false);
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }

  Future<void> loadProperty(String propertyId) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final property = await _getProperty(propertyId);
      state = state.copyWith(selectedProperty: property, isLoading: false);
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }

  Future<bool> updatePropertyLocation({
    required String propertyId,
    required double latitude,
    required double longitude,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final property = await _repository.updateProperty(
        propertyId: propertyId,
        latitude: latitude,
        longitude: longitude,
      );
      state = state.copyWith(
        properties: state.properties
            .map((item) => item.id == propertyId ? property : item)
            .toList(),
        selectedProperty: property,
        isLoading: false,
      );
      return true;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      return false;
    }
  }

  Future<bool> updateProperty({
    required String propertyId,
    String? title,
    String? propertyType,
    String? address,
    String? city,
    String? county,
    String? description,
    int? totalUnits,
    double? latitude,
    double? longitude,
    String? listingIntent,
    String? marketCategory,
    String? propertyTypeKey,
    String? intendedAudience,
    Map<String, dynamic>? residentialDetails,
    Map<String, dynamic>? commercialDetails,
    Map<String, dynamic>? studentDetails,
    Map<String, dynamic>? shortStayDetails,
    Map<String, dynamic>? landDetails,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final property = await _repository.updateProperty(
        propertyId: propertyId,
        title: title,
        propertyType: propertyType,
        address: address,
        city: city,
        county: county,
        description: description,
        totalUnits: totalUnits,
        latitude: latitude,
        longitude: longitude,
        listingIntent: listingIntent,
        marketCategory: marketCategory,
        propertyTypeKey: propertyTypeKey,
        intendedAudience: intendedAudience,
        residentialDetails: residentialDetails,
        commercialDetails: commercialDetails,
        studentDetails: studentDetails,
        shortStayDetails: shortStayDetails,
        landDetails: landDetails,
      );
      state = state.copyWith(
        properties: state.properties
            .map((item) => item.id == propertyId ? property : item)
            .toList(),
        selectedProperty: property,
        isLoading: false,
      );
      return true;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      return false;
    }
  }

  Future<bool> createProperty({
    required String title,
    required String propertyType,
    required String address,
    required String city,
    required String county,
    String? description,
    int? totalUnits,
    double? latitude,
    double? longitude,
    String? listingIntent,
    String? marketCategory,
    String? propertyTypeKey,
    String? intendedAudience,
    Map<String, dynamic>? residentialDetails,
    Map<String, dynamic>? commercialDetails,
    Map<String, dynamic>? studentDetails,
    Map<String, dynamic>? shortStayDetails,
    Map<String, dynamic>? landDetails,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final property = await _createProperty(
        title: title,
        propertyType: propertyType,
        address: address,
        city: city,
        county: county,
        description: description,
        totalUnits: totalUnits,
        latitude: latitude,
        longitude: longitude,
        listingIntent: listingIntent,
        marketCategory: marketCategory,
        propertyTypeKey: propertyTypeKey,
        intendedAudience: intendedAudience,
        residentialDetails: residentialDetails,
        commercialDetails: commercialDetails,
        studentDetails: studentDetails,
        shortStayDetails: shortStayDetails,
        landDetails: landDetails,
      );
      state = state.copyWith(
        properties: [...state.properties, property],
        selectedProperty: property,
        isLoading: false,
      );
      return true;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      return false;
    }
  }

  Future<void> loadUnits({String? propertyId}) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final units = await _getUnits(propertyId: propertyId);
      state = state.copyWith(units: units, isLoading: false);
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }

  Future<bool> createUnit({
    required String propertyId,
    required String unitNumber,
    required String unitType,
    double? rentAmount,
    int? bedrooms,
    int? bathrooms,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final unit = await _createUnit(
        propertyId: propertyId,
        unitNumber: unitNumber,
        unitType: unitType,
        rentAmount: rentAmount,
        bedrooms: bedrooms,
        bathrooms: bathrooms,
      );
      state = state.copyWith(units: [...state.units, unit], isLoading: false);
      return true;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      return false;
    }
  }

  Future<void> loadListings({String? propertyId, String? status}) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final listings = await _getListings(
        propertyId: propertyId,
        status: status,
      );
      state = state.copyWith(listings: listings, isLoading: false);
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }

  /// Persist a student room for a property (Task 15.4). Returns the new room id.
  Future<String?> createStudentRoom({
    required String propertyId,
    String? roomNumber,
    String? block,
    int? floorNumber,
    required String occupancyType,
    required int maxOccupancy,
    required int totalBeds,
    required int availableBeds,
    required int occupiedBeds,
    required int reservedBeds,
    double? pricePerRoom,
    double? pricePerBed,
    required String priceUnit,
    required String priceFrequency,
    Map<String, dynamic>? characteristics,
  }) async {
    try {
      final room = await _repository.createStudentRoom(
        propertyId: propertyId,
        roomNumber: roomNumber,
        block: block,
        floorNumber: floorNumber,
        occupancyType: occupancyType,
        maxOccupancy: maxOccupancy,
        totalBeds: totalBeds,
        availableBeds: availableBeds,
        occupiedBeds: occupiedBeds,
        reservedBeds: reservedBeds,
        pricePerRoom: pricePerRoom,
        pricePerBed: pricePerBed,
        priceUnit: priceUnit,
        priceFrequency: priceFrequency,
        characteristics: characteristics,
      );
      return room['id'] as String?;
    } catch (error) {
      state = state.copyWith(error: error.toString());
      return null;
    }
  }

  /// Persist an individual bed space within a student room (Task 15.4).
  Future<bool> createStudentBed({
    required String roomId,
    String? label,
    required String status,
    double? price,
    String? priceUnit,
  }) async {
    try {
      await _repository.createStudentBed(
        roomId: roomId,
        label: label,
        status: status,
        price: price,
        priceUnit: priceUnit,
      );
      return true;
    } catch (error) {
      state = state.copyWith(error: error.toString());
      return false;
    }
  }

  /// Persist an advertised short-stay availability range (Task 15.5). Marketing
  /// availability only — never a confirmed booking.
  Future<bool> createShortStayAvailability({
    required String propertyId,
    required String startDate,
    required String endDate,
    required String status,
    String? note,
  }) async {
    try {
      await _repository.createShortStayAvailability(
        propertyId: propertyId,
        startDate: startDate,
        endDate: endDate,
        status: status,
        note: note,
      );
      return true;
    } catch (error) {
      state = state.copyWith(error: error.toString());
      return false;
    }
  }

  Future<bool> createListing({
    required String propertyId,
    required String title,
    double? rentAmount,
    double? depositAmount,
    String? unitId,
    String? studentRoomId,
    String? studentBedId,
    String? description,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final listing = await _createListing(
        propertyId: propertyId,
        title: title,
        rentAmount: rentAmount,
        depositAmount: depositAmount,
        unitId: unitId,
        studentRoomId: studentRoomId,
        studentBedId: studentBedId,
        description: description,
      );
      state = state.copyWith(
        listings: [...state.listings, listing],
        isLoading: false,
      );
      return true;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      return false;
    }
  }

  /// Update an existing listing (Task 16.3 edit workflow). Returns the updated
  /// listing id on success, or null on failure (error is stored in state).
  Future<String?> updateListing({
    required String listingId,
    String? unitId,
    String? studentRoomId,
    String? studentBedId,
    String? title,
    String? description,
    double? rentAmount,
    double? depositAmount,
    bool clearUnit = false,
    bool clearRoom = false,
    bool clearBed = false,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final listing = await _updateListing(
        listingId: listingId,
        unitId: unitId,
        studentRoomId: studentRoomId,
        studentBedId: studentBedId,
        title: title,
        description: description,
        rentAmount: rentAmount,
        depositAmount: depositAmount,
        clearUnit: clearUnit,
        clearRoom: clearRoom,
        clearBed: clearBed,
      );
      state = state.copyWith(
        listings: state.listings
            .map((l) => l.id == listingId ? listing : l)
            .toList(),
        isLoading: false,
      );
      return listing.id;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      return null;
    }
  }

  /// Load the persisted student rooms + beds for a property so the listing
  /// scope selector can offer real, property-scoped options (Task 16.3).
  Future<void> loadStudentInventory({required String propertyId}) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final inventory = await _repository.getStudentInventory(propertyId);
      final rawRooms = inventory['rooms'];
      final rooms = <StudentRoomOption>[];
      if (rawRooms is List) {
        for (final room in rawRooms) {
          if (room is Map<String, dynamic>) {
            rooms.add(StudentRoomOptionModel.fromJson(room));
          }
        }
      }
      final rawBeds = await _repository.getStudentBeds(propertyId: propertyId);
      final beds = rawBeds
          .map((b) => StudentBedOptionModel.fromJson(b))
          .toList(growable: false);
      state = state.copyWith(
        studentRooms: rooms,
        studentBeds: beds,
        isLoading: false,
      );
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }

  Future<bool> publishListing({required String listingId}) async {
    return setListingStatus(listingId: listingId, action: 'publish');
  }

  /// Task 16.8 — generic status transition (publish/unpublish/pause/resume/
  /// withdraw/archive). Returns false on failure and records the error.
  Future<bool> setListingStatus({
    required String listingId,
    required String action,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final listing = await _repository.setListingStatus(
        listingId: listingId,
        action: action,
      );
      state = state.copyWith(
        listings: state.listings
            .map((l) => l.id == listingId ? listing : l)
            .toList(),
        isLoading: false,
        publicationError: null,
      );
      return true;
    } catch (error) {
      state = state.copyWith(
        isLoading: false,
        error: error.toString(),
        publicationError: error is AppException ? error : null,
      );
      return false;
    }
  }

  /// Task 16.8 — submit a draft/rejected listing for moderation review.
  Future<bool> submitListingForReview({required String listingId}) async {
    return setListingStatus(listingId: listingId, action: 'submit-review');
  }

  /// Task 16.8 — delete a listing.
  Future<bool> deleteListing({required String listingId}) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      await _repository.deleteListing(listingId);
      state = state.copyWith(
        listings: state.listings.where((l) => l.id != listingId).toList(),
        isLoading: false,
      );
      return true;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      return false;
    }
  }

  Future<void> loadEnquiries({String? propertyId, String? status}) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final enquiries = await _getEnquiries(
        propertyId: propertyId,
        status: status,
      );
      state = state.copyWith(enquiries: enquiries, isLoading: false);
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }

  Future<bool> createEnquiry({
    required String propertyId,
    required String prospectiveRenterName,
    required String prospectiveRenterPhone,
    String? message,
    String? enquirySource,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final enquiry = await _createEnquiry(
        propertyId: propertyId,
        prospectiveRenterName: prospectiveRenterName,
        prospectiveRenterPhone: prospectiveRenterPhone,
        message: message,
        enquirySource: enquirySource,
      );
      state = state.copyWith(
        enquiries: [...state.enquiries, enquiry],
        isLoading: false,
      );
      return true;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      return false;
    }
  }

  Future<void> loadDashboardStats({String? propertyId}) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final stats = await _getDashboardStats(propertyId: propertyId);
      state = state.copyWith(dashboardStats: stats, isLoading: false);
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }

  Future<void> loadPropertyMedia(String propertyId) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final media = await _repository.getPropertyMedia(propertyId);
      state = state.copyWith(media: media, isLoading: false);
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }

  Future<List<PropertyMedia>> uploadPropertyImages({
    required String propertyId,
    required List<String> filePaths,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final media = await _repository.uploadPropertyImages(
        propertyId: propertyId,
        filePaths: filePaths,
      );
      state = state.copyWith(
        media: [...state.media, ...media],
        isLoading: false,
      );
      return media;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      rethrow;
    }
  }

  Future<PropertyMedia> uploadPropertyVideo({
    required String propertyId,
    required String filePath,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final media = await _repository.uploadPropertyVideo(
        propertyId: propertyId,
        filePath: filePath,
      );
      state = state.copyWith(media: [...state.media, media], isLoading: false);
      return media;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      rethrow;
    }
  }

  Future<PropertyMedia> updatePropertyMedia({
    required String propertyId,
    required String mediaId,
    bool? cover,
    int? sortOrder,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final media = await _repository.updatePropertyMedia(
        propertyId: propertyId,
        mediaId: mediaId,
        cover: cover,
        sortOrder: sortOrder,
      );
      final updatedMedia =
          state.media.map((item) {
            if (item.id == mediaId) return media;
            if (cover == true &&
                item.propertyId == propertyId &&
                item.isImage &&
                item.cover) {
              return item.copyWith(cover: false);
            }
            return item;
          }).toList()..sort((left, right) {
            final typeOrder = left.type.compareTo(right.type);
            return typeOrder != 0
                ? typeOrder
                : left.sortOrder.compareTo(right.sortOrder);
          });
      state = state.copyWith(media: updatedMedia, isLoading: false);
      return media;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      rethrow;
    }
  }

  Future<void> deletePropertyMedia({
    required String propertyId,
    required String mediaId,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      await _repository.deletePropertyMedia(
        propertyId: propertyId,
        mediaId: mediaId,
      );
      state = state.copyWith(
        media: state.media.where((m) => m.id != mediaId).toList(),
        isLoading: false,
      );
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      rethrow;
    }
  }

  Future<void> loadSiteVisits({String? propertyId, String? status}) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final visits = await _getSiteVisits(
        propertyId: propertyId,
        status: status,
      );
      state = state.copyWith(siteVisits: visits, isLoading: false);
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }

  Future<void> loadSiteVisit(String visitId) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final visit = await _getSiteVisit(visitId);
      state = state.copyWith(selectedSiteVisit: visit, isLoading: false);
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }

  Future<bool> confirmSiteVisit({
    required String visitId,
    String? hostNotes,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final visit = await _confirmSiteVisit(
        visitId: visitId,
        hostNotes: hostNotes,
      );
      state = state.copyWith(
        siteVisits: state.siteVisits
            .map((v) => v.id == visitId ? visit : v)
            .toList(),
        selectedSiteVisit: state.selectedSiteVisit?.id == visitId
            ? visit
            : state.selectedSiteVisit,
        isLoading: false,
      );
      return true;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      return false;
    }
  }

  Future<bool> declineSiteVisit({
    required String visitId,
    String? reason,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final visit = await _declineSiteVisit(visitId: visitId, reason: reason);
      state = state.copyWith(
        siteVisits: state.siteVisits
            .map((v) => v.id == visitId ? visit : v)
            .toList(),
        selectedSiteVisit: state.selectedSiteVisit?.id == visitId
            ? visit
            : state.selectedSiteVisit,
        isLoading: false,
      );
      return true;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      return false;
    }
  }

  Future<bool> rescheduleSiteVisit({
    required String visitId,
    String? scheduledAt,
    int? durationMinutes,
    String? hostNotes,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final visit = await _rescheduleSiteVisit(
        visitId: visitId,
        scheduledAt: scheduledAt,
        durationMinutes: durationMinutes,
        hostNotes: hostNotes,
      );
      state = state.copyWith(
        siteVisits: state.siteVisits
            .map((v) => v.id == visitId ? visit : v)
            .toList(),
        selectedSiteVisit: state.selectedSiteVisit?.id == visitId
            ? visit
            : state.selectedSiteVisit,
        isLoading: false,
      );
      return true;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      return false;
    }
  }

  Future<bool> cancelSiteVisit({
    required String visitId,
    String? reason,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final visit = await _cancelSiteVisit(visitId: visitId, reason: reason);
      state = state.copyWith(
        siteVisits: state.siteVisits
            .map((v) => v.id == visitId ? visit : v)
            .toList(),
        selectedSiteVisit: state.selectedSiteVisit?.id == visitId
            ? visit
            : state.selectedSiteVisit,
        isLoading: false,
      );
      return true;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      return false;
    }
  }

  Future<bool> assignSiteVisit({
    required String visitId,
    String? assignedToUserId,
    String? assignmentType,
    String? reason,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final visit = await _repository.assignSiteVisit(
        visitId: visitId,
        assignedToUserId: assignedToUserId,
        assignmentType: assignmentType,
        reason: reason,
      );
      state = state.copyWith(
        siteVisits: state.siteVisits
            .map((v) => v.id == visitId ? visit : v)
            .toList(),
        selectedSiteVisit: state.selectedSiteVisit?.id == visitId
            ? visit
            : state.selectedSiteVisit,
        isLoading: false,
      );
      return true;
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
      return false;
    }
  }

  Future<void> loadLeasingDashboard({
    String? propertyId,
    String? unitId,
    String? staffId,
    String? status,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final dashboard = await _repository.getLeasingDashboard(
        propertyId: propertyId,
        unitId: unitId,
        staffId: staffId,
        status: status,
      );
      state = state.copyWith(
        leasingDashboard: dashboard,
        enquiries: dashboard.enquiries,
        siteVisits: dashboard.siteVisits,
        assignments: dashboard.assignments,
        isLoading: false,
      );
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }

  void clearError() {
    state = state.copyWith(error: null);
  }
}

final propertyNotifierProvider =
    NotifierProvider<PropertyNotifier, PropertyState>(PropertyNotifier.new);

final propertiesProvider = Provider<List<Property>>((ref) {
  return ref.watch(propertyNotifierProvider).properties;
});

final propertyLoadingProvider = Provider<bool>((ref) {
  return ref.watch(propertyNotifierProvider).isLoading;
});

final propertyErrorProvider = Provider<String?>((ref) {
  return ref.watch(propertyNotifierProvider).error;
});

final unitsProvider = Provider<List<PropertyUnit>>((ref) {
  return ref.watch(propertyNotifierProvider).units;
});

final studentRoomsProvider = Provider<List<StudentRoomOption>>((ref) {
  return ref.watch(propertyNotifierProvider).studentRooms;
});

final studentBedsProvider = Provider<List<StudentBedOption>>((ref) {
  return ref.watch(propertyNotifierProvider).studentBeds;
});

final listingsProvider = Provider<List<PropertyListing>>((ref) {
  return ref.watch(propertyNotifierProvider).listings;
});

final enquiriesProvider = Provider<List<PropertyEnquiry>>((ref) {
  return ref.watch(propertyNotifierProvider).enquiries;
});

final dashboardStatsProvider = Provider<LandlordDashboardStats?>((ref) {
  return ref.watch(propertyNotifierProvider).dashboardStats;
});

final siteVisitsProvider = Provider<List<SiteVisit>>((ref) {
  return ref.watch(propertyNotifierProvider).siteVisits;
});

final selectedSiteVisitProvider = Provider<SiteVisit?>((ref) {
  return ref.watch(propertyNotifierProvider).selectedSiteVisit;
});

final siteVisitLoadingProvider = Provider<bool>((ref) {
  return ref.watch(propertyNotifierProvider).isLoading;
});

final siteVisitErrorProvider = Provider<String?>((ref) {
  return ref.watch(propertyNotifierProvider).error;
});

final mediaProvider = Provider<List<PropertyMedia>>((ref) {
  return ref.watch(propertyNotifierProvider).media;
});

final leasingDashboardProvider = Provider<LeasingDashboard?>((ref) {
  return ref.watch(propertyNotifierProvider).leasingDashboard;
});

final assignmentsProvider = Provider<List<PropertyAssignment>>((ref) {
  return ref.watch(propertyNotifierProvider).assignments;
});
