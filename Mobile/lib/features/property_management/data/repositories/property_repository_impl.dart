library features.property_management.data.repositories.property_repository_impl;

import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/inventory_remote_datasource.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/property_remote_datasource.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/domain/repositories/property_repository.dart';

class PropertyRepositoryImpl implements PropertyRepository {
  PropertyRepositoryImpl(this._remoteDataSource);

  final PropertyRemoteDataSource _remoteDataSource;

  /// Exposes the underlying datasource for classification metadata (Task 15.1).
  PropertyRemoteDataSource get remoteDataSource => _remoteDataSource;

  /// Shares the configured Dio with the inventory datasource (pricing).
  late final InventoryRemoteDataSource _inventoryDataSource =
      InventoryRemoteDataSource(_remoteDataSource.dio);

  @override
  Future<Map<String, dynamic>> getClassification() => _remoteDataSource.getClassification();

  factory PropertyRepositoryImpl.fromApiClient(ApiClient apiClient) {
    return PropertyRepositoryImpl(PropertyRemoteDataSource(apiClient.dio));
  }

  @override
  Future<List<Property>> getProperties({String? status, String? city}) async {
    try {
      return await _remoteDataSource.getProperties(status: status, city: city);
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load properties',
        originalError: error,
      );
    }
  }

  @override
  Future<Property?> getProperty(String propertyId) async {
    try {
      return await _remoteDataSource.getProperty(propertyId);
    } on ServerException catch (error) {
      if (error.statusCode == 404) return null;
      rethrow;
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load property',
        originalError: error,
      );
    }
  }

  @override
  Future<Property> createProperty({
    required String title,
    required String propertyType,
    required String address,
    required String city,
    required String county,
    String? description,
    String? country,
    int? totalUnits,
    String? status,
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
    try {
      return await _remoteDataSource.createProperty(
        title: title,
        propertyType: propertyType,
        address: address,
        city: city,
        county: county,
        description: description,
        country: country,
        totalUnits: totalUnits,
        status: status,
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
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to create property',
        originalError: error,
      );
    }
  }

  @override
  Future<Property> updateProperty({
    required String propertyId,
    String? title,
    String? description,
    String? propertyType,
    String? status,
    String? address,
    String? city,
    String? county,
    String? country,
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
    try {
      return await _remoteDataSource.updateProperty(
        propertyId: propertyId,
        title: title,
        description: description,
        propertyType: propertyType,
        status: status,
        address: address,
        city: city,
        county: county,
        country: country,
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
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to update property',
        originalError: error,
      );
    }
  }

  @override
  Future<void> deleteProperty(String propertyId) async {
    try {
      await _remoteDataSource.deleteProperty(propertyId);
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to delete property',
        originalError: error,
      );
    }
  }

  @override
  Future<List<PropertyUnit>> getUnits({
    String? propertyId,
    String? status,
    String? unitType,
  }) async {
    try {
      return await _remoteDataSource.getUnits(
        propertyId: propertyId,
        status: status,
        unitType: unitType,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load units',
        originalError: error,
      );
    }
  }

  @override
  Future<PropertyUnit?> getUnit(String unitId) async {
    try {
      return await _remoteDataSource.getUnit(unitId);
    } on ServerException catch (error) {
      if (error.statusCode == 404) return null;
      rethrow;
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load unit',
        originalError: error,
      );
    }
  }

  @override
  Future<PropertyUnit> createUnit({
    required String propertyId,
    required String unitNumber,
    required String unitType,
    String? building,
    int? floor,
    int? bedrooms,
    int? bathrooms,
    double? areaSqm,
    double? rentAmount,
    double? depositAmount,
    String? description,
    String? status,
    bool? hasSeparateMeter,
    String? meterNumber,
  }) async {
    try {
      return await _remoteDataSource.createUnit(
        propertyId: propertyId,
        unitNumber: unitNumber,
        unitType: unitType,
        building: building,
        floor: floor,
        bedrooms: bedrooms,
        bathrooms: bathrooms,
        areaSqm: areaSqm,
        rentAmount: rentAmount,
        depositAmount: depositAmount,
        description: description,
        status: status,
        hasSeparateMeter: hasSeparateMeter,
        meterNumber: meterNumber,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to create unit',
        originalError: error,
      );
    }
  }

  @override
  Future<PropertyUnit> updateUnit({
    required String unitId,
    String? unitNumber,
    String? unitType,
    int? bedrooms,
    int? bathrooms,
    double? rentAmount,
    double? depositAmount,
    String? status,
  }) async {
    try {
      return await _remoteDataSource.updateUnit(
        unitId: unitId,
        unitNumber: unitNumber,
        unitType: unitType,
        bedrooms: bedrooms,
        bathrooms: bathrooms,
        rentAmount: rentAmount,
        depositAmount: depositAmount,
        status: status,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to update unit',
        originalError: error,
      );
    }
  }

  @override
  Future<void> deleteUnit(String unitId) async {
    try {
      await _remoteDataSource.deleteUnit(unitId);
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to delete unit',
        originalError: error,
      );
    }
  }

  @override
  Future<List<Map<String, dynamic>>> getPropertyPricing(String propertyId) async {
    try {
      return await _inventoryDataSource.getPricing(propertyId);
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load pricing',
        originalError: error,
      );
    }
  }

  @override
  Future<Map<String, dynamic>> createPricing({
    required String propertyId,
    required String subjectType,
    String? subjectId,
    required String listingIntent,
    required num amount,
    String currency = 'KES',
    required String priceBasis,
    required String priceFrequency,
    bool negotiable = false,
    List<Map<String, dynamic>>? charges,
    Map<String, dynamic>? utilities,
    String? notes,
  }) async {
    try {
      return await _inventoryDataSource.createPricing(
        propertyId: propertyId,
        subjectType: subjectType,
        subjectId: subjectId,
        listingIntent: listingIntent,
        amount: amount,
        currency: currency,
        priceBasis: priceBasis,
        priceFrequency: priceFrequency,
        negotiable: negotiable,
        charges: charges,
        utilities: utilities,
        notes: notes,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to create pricing',
        originalError: error,
      );
    }
  }

  @override
  Future<Map<String, dynamic>> updatePricing(
    String pricingId, {
    num? amount,
    String? priceBasis,
    String? priceFrequency,
    bool? negotiable,
    List<Map<String, dynamic>>? charges,
    Map<String, dynamic>? utilities,
    String? status,
  }) async {
    try {
      return await _inventoryDataSource.updatePricing(
        pricingId,
        amount: amount,
        priceBasis: priceBasis,
        priceFrequency: priceFrequency,
        negotiable: negotiable,
        charges: charges,
        utilities: utilities,
        status: status,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to update pricing',
        originalError: error,
      );
    }
  }

  @override
  Future<void> deletePricing(String pricingId) async {
    try {
      await _inventoryDataSource.deletePricing(pricingId);
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to delete pricing',
        originalError: error,
      );
    }
  }

  @override
  Future<String?> resolveInventoryUnitId({
    required String propertyId,
    required String rmsUnitId,
  }) async {
    try {
      final overview = await _inventoryDataSource.getInventory(propertyId);
      for (final unit in overview.units) {
        if (unit.rmsUnitId == rmsUnitId) return unit.id;
      }
      return null;
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to resolve inventory unit',
        originalError: error,
      );
    }
  }

  @override
  Future<Map<String, dynamic>> createStudentRoom({
    required String propertyId,
    String? unitId,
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
    String? currency,
    Map<String, dynamic>? characteristics,
  }) async {
    try {
      return await _remoteDataSource.createStudentRoom(
        propertyId: propertyId,
        unitId: unitId,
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
        currency: currency,
        characteristics: characteristics,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(message: 'Failed to create room', originalError: error);
    }
  }

  @override
  Future<Map<String, dynamic>> createStudentBed({
    required String roomId,
    String? label,
    String? bedType,
    required String status,
    double? price,
    String? priceUnit,
    String? occupantRef,
  }) async {
    try {
      return await _remoteDataSource.createStudentBed(
        roomId: roomId,
        label: label,
        bedType: bedType,
        status: status,
        price: price,
        priceUnit: priceUnit,
        occupantRef: occupantRef,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(message: 'Failed to create bed', originalError: error);
    }
  }

  @override
  Future<Map<String, dynamic>> getStudentInventory(String propertyId) async {
    try {
      return await _remoteDataSource.getStudentInventory(propertyId);
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(message: 'Failed to load inventory', originalError: error);
    }
  }

  @override
  Future<List<Map<String, dynamic>>> getStudentBeds({
    String? propertyId,
    String? roomId,
  }) async {
    try {
      return await _remoteDataSource.getStudentBeds(
        propertyId: propertyId,
        roomId: roomId,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(message: 'Failed to load beds', originalError: error);
    }
  }

  @override
  Future<Map<String, dynamic>> createShortStayAvailability({
    required String propertyId,
    String? unitId,
    required String startDate,
    required String endDate,
    required String status,
    String? note,
  }) async {
    try {
      return await _remoteDataSource.createShortStayAvailability(
        propertyId: propertyId,
        unitId: unitId,
        startDate: startDate,
        endDate: endDate,
        status: status,
        note: note,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(message: 'Failed to create availability', originalError: error);
    }
  }

  @override
  Future<List<PropertyListing>> getListings({
    String? propertyId,
    String? status,
  }) async {
    try {
      return await _remoteDataSource.getListings(
        propertyId: propertyId,
        status: status,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load listings',
        originalError: error,
      );
    }
  }

  @override
  Future<PropertyListing?> getListing(String listingId) async {
    try {
      return await _remoteDataSource.getListing(listingId);
    } on ServerException catch (error) {
      if (error.statusCode == 404) return null;
      rethrow;
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load listing',
        originalError: error,
      );
    }
  }

  @override
  Future<PropertyListing> createListing({
    required String propertyId,
    required String title,
    double? rentAmount,
    double? depositAmount,
    String? unitId,
    String? studentRoomId,
    String? studentBedId,
    String? description,
    DateTime? availableFrom,
    bool? furnished,
    String? petPolicy,
    bool? smokingAllowed,
  }) async {
    try {
      return await _remoteDataSource.createListing(
        propertyId: propertyId,
        title: title,
        rentAmount: rentAmount,
        depositAmount: depositAmount,
        unitId: unitId,
        studentRoomId: studentRoomId,
        studentBedId: studentBedId,
        description: description,
        availableFrom: availableFrom,
        furnished: furnished,
        petPolicy: petPolicy,
        smokingAllowed: smokingAllowed,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to create listing',
        originalError: error,
      );
    }
  }

  @override
  Future<PropertyListing> updateListing({
    required String listingId,
    String? unitId,
    String? studentRoomId,
    String? studentBedId,
    String? title,
    String? description,
    double? rentAmount,
    double? depositAmount,
    DateTime? availableFrom,
    bool? furnished,
    String? petPolicy,
    bool? smokingAllowed,
    bool clearUnit = false,
    bool clearRoom = false,
    bool clearBed = false,
  }) async {
    try {
      return await _remoteDataSource.updateListing(
        listingId: listingId,
        unitId: unitId,
        studentRoomId: studentRoomId,
        studentBedId: studentBedId,
        title: title,
        description: description,
        rentAmount: rentAmount,
        depositAmount: depositAmount,
        availableFrom: availableFrom,
        furnished: furnished,
        petPolicy: petPolicy,
        smokingAllowed: smokingAllowed,
        clearUnit: clearUnit,
        clearRoom: clearRoom,
        clearBed: clearBed,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to update listing',
        originalError: error,
      );
    }
  }

  @override
  Future<void> deleteListing(String listingId) async {
    try {
      await _remoteDataSource.deleteListing(listingId);
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to delete listing',
        originalError: error,
      );
    }
  }

  @override
  Future<PropertyListing> setListingStatus({
    required String listingId,
    required String action,
    String? reason,
  }) async {
    try {
      return await _remoteDataSource.setListingStatus(
        listingId: listingId,
        action: action,
        reason: reason,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to update listing status',
        originalError: error,
      );
    }
  }

  @override
  Future<List<PropertyEnquiry>> getEnquiries({
    String? propertyId,
    String? status,
  }) async {
    try {
      return await _remoteDataSource.getEnquiries(
        propertyId: propertyId,
        status: status,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load enquiries',
        originalError: error,
      );
    }
  }

  @override
  Future<PropertyEnquiry?> getEnquiry(String enquiryId) async {
    try {
      return await _remoteDataSource.getEnquiry(enquiryId);
    } on ServerException catch (error) {
      if (error.statusCode == 404) return null;
      rethrow;
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load enquiry',
        originalError: error,
      );
    }
  }

  @override
  Future<PropertyEnquiry> createEnquiry({
    required String propertyId,
    required String prospectiveRenterName,
    required String prospectiveRenterPhone,
    String? unitId,
    String? listingId,
    String? prospectiveRenterEmail,
    String? enquirySource,
    String? message,
  }) async {
    try {
      return await _remoteDataSource.createEnquiry(
        propertyId: propertyId,
        prospectiveRenterName: prospectiveRenterName,
        prospectiveRenterPhone: prospectiveRenterPhone,
        unitId: unitId,
        listingId: listingId,
        prospectiveRenterEmail: prospectiveRenterEmail,
        enquirySource: enquirySource,
        message: message,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to create enquiry',
        originalError: error,
      );
    }
  }

  @override
  Future<PropertyEnquiry> updateEnquiry({
    required String enquiryId,
    String? status,
    String? message,
  }) async {
    try {
      return await _remoteDataSource.updateEnquiry(
        enquiryId: enquiryId,
        status: status,
        message: message,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to update enquiry',
        originalError: error,
      );
    }
  }

  @override
  Future<LandlordDashboardStats> getDashboardStats({String? propertyId}) async {
    try {
      return await _remoteDataSource.getDashboardStats(propertyId: propertyId);
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load dashboard stats',
        originalError: error,
      );
    }
  }

  @override
  Future<List<PropertyMedia>> getPropertyMedia(String propertyId) async {
    try {
      return await _remoteDataSource.getPropertyMedia(propertyId);
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load property media',
        originalError: error,
      );
    }
  }

  @override
  Future<List<PropertyMedia>> uploadPropertyImages({
    required String propertyId,
    required List<String> filePaths,
  }) async {
    try {
      return await _remoteDataSource.uploadPropertyImages(
        propertyId: propertyId,
        filePaths: filePaths,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to upload property images',
        originalError: error,
      );
    }
  }

  @override
  Future<PropertyMedia> uploadPropertyVideo({
    required String propertyId,
    required String filePath,
  }) async {
    try {
      return await _remoteDataSource.uploadPropertyVideo(
        propertyId: propertyId,
        filePath: filePath,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to upload property video',
        originalError: error,
      );
    }
  }

  @override
  Future<PropertyMedia> updatePropertyMedia({
    required String propertyId,
    required String mediaId,
    bool? cover,
    int? sortOrder,
  }) async {
    try {
      return await _remoteDataSource.updatePropertyMedia(
        propertyId: propertyId,
        mediaId: mediaId,
        cover: cover,
        sortOrder: sortOrder,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to update property media',
        originalError: error,
      );
    }
  }

  @override
  Future<void> deletePropertyMedia({
    required String propertyId,
    required String mediaId,
  }) async {
    try {
      return await _remoteDataSource.deletePropertyMedia(
        propertyId: propertyId,
        mediaId: mediaId,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to delete property media',
        originalError: error,
      );
    }
  }

  @override
  Future<List<SiteVisit>> getSiteVisits({
    String? propertyId,
    String? status,
    int limit = 20,
    int offset = 0,
  }) async {
    try {
      return await _remoteDataSource.getSiteVisits(
        propertyId: propertyId,
        status: status,
        limit: limit,
        offset: offset,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load site visits',
        originalError: error,
      );
    }
  }

  @override
  Future<SiteVisit?> getSiteVisit(String visitId) async {
    try {
      return await _remoteDataSource.getSiteVisit(visitId);
    } on ServerException catch (error) {
      if (error.statusCode == 404) return null;
      rethrow;
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load site visit',
        originalError: error,
      );
    }
  }

  @override
  Future<SiteVisit> confirmSiteVisit({
    required String visitId,
    String? hostNotes,
  }) async {
    try {
      return await _remoteDataSource.confirmSiteVisit(
        visitId: visitId,
        hostNotes: hostNotes,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to confirm site visit',
        originalError: error,
      );
    }
  }

  @override
  Future<SiteVisit> declineSiteVisit({
    required String visitId,
    String? reason,
  }) async {
    try {
      return await _remoteDataSource.declineSiteVisit(
        visitId: visitId,
        reason: reason,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to decline site visit',
        originalError: error,
      );
    }
  }

  @override
  Future<SiteVisit> rescheduleSiteVisit({
    required String visitId,
    String? scheduledAt,
    int? durationMinutes,
    String? hostNotes,
  }) async {
    try {
      return await _remoteDataSource.rescheduleSiteVisit(
        visitId: visitId,
        scheduledAt: scheduledAt,
        durationMinutes: durationMinutes,
        hostNotes: hostNotes,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to reschedule site visit',
        originalError: error,
      );
    }
  }

  @override
  Future<SiteVisit> cancelSiteVisit({
    required String visitId,
    String? reason,
  }) async {
    try {
      return await _remoteDataSource.cancelSiteVisit(
        visitId: visitId,
        reason: reason,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to cancel site visit',
        originalError: error,
      );
    }
  }

  @override
  Future<SiteVisit> assignSiteVisit({
    required String visitId,
    String? assignedToUserId,
    String? assignmentType,
    String? reason,
  }) async {
    try {
      return await _remoteDataSource.assignSiteVisit(
        visitId: visitId,
        assignedToUserId: assignedToUserId,
        assignmentType: assignmentType,
        reason: reason,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to assign site visit',
        originalError: error,
      );
    }
  }

  @override
  Future<LeasingDashboard> getLeasingDashboard({
    String? propertyId,
    String? unitId,
    String? staffId,
    String? status,
  }) async {
    try {
      return await _remoteDataSource.getLeasingDashboard(
        propertyId: propertyId,
        unitId: unitId,
        staffId: staffId,
        status: status,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load leasing dashboard',
        originalError: error,
      );
    }
  }

  @override
  Future<List<Map<String, dynamic>>> getAgentAssignedViewings() async {
    try {
      return await _remoteDataSource.getAgentAssignedViewings();
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load agent assigned viewings',
        originalError: error,
      );
    }
  }

  @override
  Future<List<Map<String, dynamic>>> getAgentAssignedEnquiries() async {
    try {
      return await _remoteDataSource.getAgentAssignedEnquiries();
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load agent assigned enquiries',
        originalError: error,
      );
    }
  }

  @override
  Future<void> completeViewing({
    required String visitId,
    String? outcome,
    String? hostNotes,
  }) async {
    try {
      await _remoteDataSource.completeViewing(
        visitId: visitId,
        outcome: outcome,
        hostNotes: hostNotes,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to complete viewing',
        originalError: error,
      );
    }
  }

  @override
  Future<void> markNoShow({required String visitId, String? reason}) async {
    try {
      await _remoteDataSource.markNoShow(visitId: visitId, reason: reason);
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to mark no-show',
        originalError: error,
      );
    }
  }

  @override
  Future<List<Map<String, dynamic>>> getCaretakerAssignedViewings() async {
    try {
      return await _remoteDataSource.getCaretakerAssignedViewings();
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to load caretaker assigned viewings',
        originalError: error,
      );
    }
  }

  @override
  Future<void> coordinateViewing({
    required String visitId,
    bool? attended,
    String? coordinationOutcome,
    String? notes,
  }) async {
    try {
      await _remoteDataSource.coordinateViewing(
        visitId: visitId,
        attended: attended,
        coordinationOutcome: coordinationOutcome,
        notes: notes,
      );
    } on AppException {
      rethrow;
    } catch (error) {
      throw ServerException(
        message: 'Failed to record coordination',
        originalError: error,
      );
    }
  }
}
