library features.property_management.domain.repositories.property_repository;

import '../entities/property.dart';

abstract class PropertyRepository {
  // Properties
  Future<List<Property>> getProperties({String? status, String? city});

  Future<Property?> getProperty(String propertyId);

  /// Authoritative property classification taxonomy (Task 15.1).
  Future<Map<String, dynamic>> getClassification();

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
  });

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
  });

  Future<void> deleteProperty(String propertyId);

  // Units
  Future<List<PropertyUnit>> getUnits({
    String? propertyId,
    String? status,
    String? unitType,
  });

  Future<PropertyUnit?> getUnit(String unitId);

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
  });

  Future<PropertyUnit> updateUnit({
    required String unitId,
    String? unitNumber,
    String? unitType,
    int? bedrooms,
    int? bathrooms,
    double? rentAmount,
    double? depositAmount,
    String? status,
  });

  Future<void> deleteUnit(String unitId);

  // Advertised pricing (Task 15.7 / 16.6). Structured, inventory-scoped
  // advertised pricing — distinct from contractual rent and accounting.
  Future<List<Map<String, dynamic>>> getPropertyPricing(String propertyId);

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
  });

  Future<Map<String, dynamic>> updatePricing(
    String pricingId, {
    num? amount,
    String? priceBasis,
    String? priceFrequency,
    bool? negotiable,
    List<Map<String, dynamic>>? charges,
    Map<String, dynamic>? utilities,
    String? status,
  });

  Future<void> deletePricing(String pricingId);

  /// Resolve the physical inventory-unit id for an RMS unit so an
  /// `inventory_unit` pricing subject can be created (Task 16.6). Returns null
  /// when the RMS unit is not linked to an active inventory unit.
  Future<String?> resolveInventoryUnitId({
    required String propertyId,
    required String rmsUnitId,
  });

  // Student accommodation inventory (Task 15.4)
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
  });

  Future<Map<String, dynamic>> createStudentBed({
    required String roomId,
    String? label,
    String? bedType,
    required String status,
    double? price,
    String? priceUnit,
    String? occupantRef,
  });

  Future<Map<String, dynamic>> getStudentInventory(String propertyId);

  /// Student beds for a property/room (Task 16.3 listing-scope selector).
  Future<List<Map<String, dynamic>>> getStudentBeds({
    String? propertyId,
    String? roomId,
  });

  // Short-stay advertised availability (Task 15.5)
  Future<Map<String, dynamic>> createShortStayAvailability({
    required String propertyId,
    String? unitId,
    required String startDate,
    required String endDate,
    required String status,
    String? note,
  });

  // Listings
  Future<List<PropertyListing>> getListings({
    String? propertyId,
    String? status,
  });

  Future<PropertyListing?> getListing(String listingId);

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
  });

  /// Update an existing listing's fields and/or offering scope (Task 16.3).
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
  });

  Future<void> deleteListing(String listingId);

  Future<PropertyListing> setListingStatus({
    required String listingId,
    required String action,
    String? reason,
  });

  // Enquiries
  Future<List<PropertyEnquiry>> getEnquiries({
    String? propertyId,
    String? status,
  });

  Future<PropertyEnquiry?> getEnquiry(String enquiryId);

  Future<PropertyEnquiry> createEnquiry({
    required String propertyId,
    required String prospectiveRenterName,
    required String prospectiveRenterPhone,
    String? unitId,
    String? listingId,
    String? prospectiveRenterEmail,
    String? enquirySource,
    String? message,
  });

  Future<PropertyEnquiry> updateEnquiry({
    required String enquiryId,
    String? status,
    String? message,
  });

  // Dashboard
  Future<LandlordDashboardStats> getDashboardStats({String? propertyId});

  // Property media
  Future<List<PropertyMedia>> getPropertyMedia(String propertyId);

  Future<List<PropertyMedia>> uploadPropertyImages({
    required String propertyId,
    required List<String> filePaths,
  });

  Future<PropertyMedia> uploadPropertyVideo({
    required String propertyId,
    required String filePath,
  });

  Future<PropertyMedia> updatePropertyMedia({
    required String propertyId,
    required String mediaId,
    bool? cover,
    int? sortOrder,
  });

  Future<void> deletePropertyMedia({
    required String propertyId,
    required String mediaId,
  });

  // Site visits (landlord side)
  Future<List<SiteVisit>> getSiteVisits({
    String? propertyId,
    String? status,
    int limit = 20,
    int offset = 0,
  });

  Future<SiteVisit?> getSiteVisit(String visitId);

  Future<SiteVisit> assignSiteVisit({
    required String visitId,
    String? assignedToUserId,
    String? assignmentType,
    String? reason,
  });

  Future<SiteVisit> confirmSiteVisit({
    required String visitId,
    String? hostNotes,
  });

  Future<SiteVisit> declineSiteVisit({required String visitId, String? reason});

  Future<SiteVisit> rescheduleSiteVisit({
    required String visitId,
    String? scheduledAt,
    int? durationMinutes,
    String? hostNotes,
  });

  Future<SiteVisit> cancelSiteVisit({required String visitId, String? reason});

  // Leasing dashboard
  Future<LeasingDashboard> getLeasingDashboard({
    String? propertyId,
    String? unitId,
    String? staffId,
    String? status,
  });

  // Agent operations
  Future<List<Map<String, dynamic>>> getAgentAssignedViewings();

  Future<List<Map<String, dynamic>>> getAgentAssignedEnquiries();

  Future<void> completeViewing({
    required String visitId,
    String? outcome,
    String? hostNotes,
  });

  Future<void> markNoShow({required String visitId, String? reason});

  // Caretaker operations
  Future<List<Map<String, dynamic>>> getCaretakerAssignedViewings();

  Future<void> coordinateViewing({
    required String visitId,
    bool? attended,
    String? coordinationOutcome,
    String? notes,
  });
}
