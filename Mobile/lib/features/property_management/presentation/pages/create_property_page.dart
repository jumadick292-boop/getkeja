library features.property_management.presentation.pages.create_property_page;

import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/property_management/presentation/pages/property_location_picker_page.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/classification_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/residential_form_logic.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/commercial_form_logic.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/student_form_logic.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/short_stay_form_logic.dart';
import 'package:get_keja_mobile/features/property_management/domain/property_form_sections.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/widgets/property_classification_selector.dart';

class CreatePropertyPage extends ConsumerStatefulWidget {
  const CreatePropertyPage({super.key, this.property, this.initialSection});

  /// When provided, the page edits an existing property instead of creating one.
  final Property? property;

  /// Task 16.12 — optional section to open first (publication remediation).
  final PropertyFormSection? initialSection;

  @override
  ConsumerState<CreatePropertyPage> createState() => _CreatePropertyPageState();
}

class _CreatePropertyPageState extends ConsumerState<CreatePropertyPage> {
  AppLocalizations get l10n => AppLocalizations.of(context)!;
  List<String> get _steps => <String>[
        l10n.stepDetails,
        _isLand ? l10n.stepLandDetails : l10n.stepRooms,
        l10n.stepAmenities,
        l10n.stepRules,
        l10n.stepPricing,
        l10n.stepLocation,
        l10n.stepMedia,
        l10n.stepReview,
      ];
  int _step = 0;

  final _formKey = GlobalKey<FormState>();
  final _titleController = TextEditingController();
  final _descriptionController = TextEditingController();
  final _addressController = TextEditingController();
  final _cityController = TextEditingController();
  final _countyController = TextEditingController();
  final _totalUnitsController = TextEditingController();

  // Task 16.10 — land details (area + unit, tenure, zoning, land use, access).
  final _landAreaController = TextEditingController();
  final _landZoningController = TextEditingController();
  final _landPlotRefController = TextEditingController();
  final _landAccessController = TextEditingController();
  final _landUtilitiesController = TextEditingController();
  final _landTopographyController = TextEditingController();
  String _landAreaUnit = 'acres';
  String? _landTenure;
  String? _landUse;
  bool _landWaterAvailable = false;

  final _bedroomsController = TextEditingController();
  final _bathroomsController = TextEditingController();
  final _toiletsController = TextEditingController();
  final _livingRoomsController = TextEditingController();
  final _kitchensController = TextEditingController();
  final _floorNumberController = TextEditingController();
  final _totalFloorsController = TextEditingController();
  final _buildingNameController = TextEditingController();
  final _propertySizeController = TextEditingController();
  final _plotSizeController = TextEditingController();

  final _advertisedPriceController = TextEditingController();

  final _waterBillingController = TextEditingController();
  final _electricityBillingController = TextEditingController();
  final _internetController = TextEditingController();
  final _serviceChargeController = TextEditingController();
  final _otherChargesController = TextEditingController();
  final _visitorPolicyController = TextEditingController();
  final _noiseController = TextEditingController();
  final _occupancyLimitController = TextEditingController();
  final _otherRulesController = TextEditingController();

  // Commercial controllers (Task 15.3).
  final _floorAreaController = TextEditingController();
  final _numberOfFloorsController = TextEditingController();
  final _floorNumberCtl = TextEditingController();
  final _officeRoomsController = TextEditingController();
  final _privateOfficesController = TextEditingController();
  final _openPlanController = TextEditingController();
  final _meetingRoomsController = TextEditingController();
  final _conferenceRoomsController = TextEditingController();
  final _storageRoomsController = TextEditingController();
  final _loadingController = TextEditingController();
  final _displayAreaController = TextEditingController();
  final _toiletsCtl = TextEditingController();
  final _ceilingHeightController = TextEditingController();
  final _businessDistrictController = TextEditingController();
  final _nearbyLandmarksController = TextEditingController();
  final _zoningController = TextEditingController();
  final _businessRestrictionsController = TextEditingController();
  final _internalLayoutController = TextEditingController();

  String _propertyType = 'apartment';
  PropertyClassification _classification = const PropertyClassification();

  String? _condition;
  String? _constructionStatus;
  String? _availabilityStatus;
  String? _furnishedStatus;
  String? _kitchenType;
  String? _sizeUnit;
  String? _priceFrequency;
  String _currency = 'KES';
  bool _hasDiningArea = false;
  bool _hasBalcony = false;
  bool _hasStudy = false;
  bool _hasServantsQuarters = false;
  bool _hasStorage = false;
  bool _separateMeters = false;
  bool _petsAllowed = false;
  bool _smokingAllowed = false;
  final Set<String> _amenities = <String>{};

  // Commercial state (Task 15.3).
  String? _layout;
  bool _receptionArea = false;
  bool _boardroom = false;
  bool _shopfront = false;
  bool _customerServiceArea = false;
  bool _kitchenette = false;
  bool _roadFrontage = false;
  bool _mainRoadAccess = false;
  bool _publicTransportAccess = false;
  bool _negotiable = false;
  final Set<String> _facilities = <String>{};
  final Set<String> _permittedUses = <String>{};

  // Student accommodation state (Task 15.4).
  final _studentNameController = TextEditingController();
  final _institutionController = TextEditingController();
  final _campusController = TextEditingController();
  final _distanceController = TextEditingController();
  final _nearbyTransportController = TextEditingController();
  final _nearbyLandmarksStuController = TextEditingController();
  final _minStayController = TextEditingController();
  final _maxStayController = TextEditingController();
  final _curfewController = TextEditingController();
  final _quietHoursController = TextEditingController();
  final _sharedFacilityRulesController = TextEditingController();
  final _cleaningController = TextEditingController();
  final _laundryController = TextEditingController();
  final _mealController = TextEditingController();
  final _studentInternetController = TextEditingController();
  final _studentWaterBillingController = TextEditingController();
  final _studentElectricityBillingController = TextEditingController();
  final _securityController = TextEditingController();
  final _studentOtherRulesController = TextEditingController();

  String? _genderPolicy;
  String? _studentFurnished;
  String? _studentCondition;
  String? _studentAvailability;
  String? _stayUnit;
  String? _studentPriceUnit;
  String? _studentPriceFrequency;
  String _distanceUnit = 'km';
  final Set<String> _studentFacilities = <String>{};
  final List<_RoomDraft> _rooms = <_RoomDraft>[];

  // Short-stay accommodation state (Task 15.5).
  final _ssNameController = TextEditingController();
  final _ssBedsController = TextEditingController();
  final _ssMaxGuestsController = TextEditingController();
  final _ssMinGuestsController = TextEditingController();
  final _ssMaxChildrenController = TextEditingController();
  final _ssFloorController = TextEditingController();
  final _ssCheckInController = TextEditingController();
  final _ssCheckOutController = TextEditingController();
  final _ssSmokingController = TextEditingController();
  final _ssPetsController = TextEditingController();
  final _ssPartyController = TextEditingController();
  final _ssQuietController = TextEditingController();
  final _ssAdditionalGuestController = TextEditingController();
  final _ssWeekendRateController = TextEditingController();
  final _ssSeasonalRateController = TextEditingController();
  final _ssCleaningFeeController = TextEditingController();
  final _ssServiceFeeController = TextEditingController();
  final _ssExtraGuestController = TextEditingController();
  final _ssDepositController = TextEditingController();

  String? _ssFurnished;
  String? _ssCondition;
  String? _ssKitchenType;
  String? _ssPriceUnit;
  String? _ssPriceFrequency;
  String? _ssCancellation;
  String? _ssAvailabilityStatus;
  bool _ssHasLivingRoom = false;
  bool _ssHasDiningArea = false;
  bool _ssPrivateFacilities = false;
  bool _ssChargesIncluded = false;
  final Set<String> _ssSuitableFor = <String>{};
  final Set<String> _ssFacilities = <String>{};
  final Map<String, String> _ssServices = <String, String>{};
  final List<_AvailabilityDraft> _ssAvailability = <_AvailabilityDraft>[];

  double? _latitude;
  double? _longitude;
  String? _formattedAddress;
  final List<File> _pickedImages = <File>[];
  File? _pickedVideo;
  bool _submitting = false;
  int _initialStep = 0;
  bool _sectionInapplicable = false;

  bool get _isEditing => widget.property != null;

  @override
  void initState() {
    super.initState();
    final p = widget.property;
    if (p != null) {
      _titleController.text = p.title;
      _descriptionController.text = p.description ?? '';
      _addressController.text = p.address;
      _cityController.text = p.city;
      _countyController.text = p.county;
      _totalUnitsController.text = p.totalUnits.toString();
      _propertyType = p.propertyType;
      _latitude = p.latitude;
      _longitude = p.longitude;
      // Task 15.9 — prefill the existing classification/audience so editing an
      // unrelated field never silently drops or rewrites it. The category
      // sections and selector then reflect the persisted classification.
      if (p.listingIntent != null ||
          p.marketCategory != null ||
          p.propertyTypeKey != null ||
          p.intendedAudience != null) {
        _classification = PropertyClassification(
          listingIntent: p.listingIntent,
          marketCategory: p.marketCategory,
          propertyTypeKey: p.propertyTypeKey,
          intendedAudience: p.intendedAudience,
        );
        if (p.propertyTypeKey != null) {
          _propertyType = p.propertyTypeKey!;
        }
      }
      final d = p.residentialDetails;
      if (d != null) {
        _condition = d['condition'] as String?;
        _constructionStatus = d['constructionStatus'] as String?;
        _availabilityStatus = d['availabilityStatus'] as String?;
        _furnishedStatus = d['furnishedStatus'] as String?;
        _kitchenType = d['kitchenType'] as String?;
        _sizeUnit = d['sizeUnit'] as String?;
        _priceFrequency = d['priceFrequency'] as String?;
        _currency = (d['currency'] as String?) ?? 'KES';
        _hasDiningArea = d['hasDiningArea'] == true;
        _hasBalcony = d['hasBalcony'] == true;
        _hasStudy = d['hasStudy'] == true;
        _hasServantsQuarters = d['hasServantsQuarters'] == true;
        _hasStorage = d['hasStorage'] == true;
        _separateMeters = d['separateMeters'] == true;
        _petsAllowed = d['petsAllowed'] == true;
        _smokingAllowed = d['smokingAllowed'] == true;
        _amenities
          ..clear()
          ..addAll(((d['amenities'] as List?) ?? const []).map((e) => e.toString()));
        _bedroomsController.text = _numToText(d['bedrooms']);
        _bathroomsController.text = _numToText(d['bathrooms']);
        _toiletsController.text = _numToText(d['toilets']);
        _livingRoomsController.text = _numToText(d['livingRooms']);
        _kitchensController.text = _numToText(d['kitchens']);
        _floorNumberController.text = _numToText(d['floorNumber']);
        _totalFloorsController.text = _numToText(d['totalFloors']);
        _buildingNameController.text = (d['buildingName'] as String?) ?? '';
        _propertySizeController.text = _numToText(d['propertySize']);
        _plotSizeController.text = _numToText(d['plotSize']);
        _advertisedPriceController.text = _numToText(d['advertisedPrice']);
        final u = d['utilities'];
        if (u is Map) {
          _waterBillingController.text = (u['waterBilling'] as String?) ?? '';
          _electricityBillingController.text = (u['electricityBilling'] as String?) ?? '';
          _internetController.text = (u['internetArrangement'] as String?) ?? '';
          _serviceChargeController.text = (u['serviceCharge'] as String?) ?? '';
          _otherChargesController.text = (u['otherCharges'] as String?) ?? '';
        }
        final r = d['rules'];
        if (r is Map) {
          _visitorPolicyController.text = (r['visitorPolicy'] as String?) ?? '';
          _noiseController.text = (r['noiseRestrictions'] as String?) ?? '';
          _occupancyLimitController.text = _numToText(r['occupancyLimit']);
          _otherRulesController.text = (r['otherRules'] as String?) ?? '';
        }
      }
      final c = p.commercialDetails;
      if (c != null) {
        _condition = c['condition'] as String?;
        _furnishedStatus = c['furnishedStatus'] as String?;
        _availabilityStatus = c['availabilityStatus'] as String?;
        _sizeUnit = c['sizeUnit'] as String?;
        _priceFrequency = c['priceFrequency'] as String?;
        _layout = c['layout'] as String?;
        _currency = (c['currency'] as String?) ?? 'KES';
        _receptionArea = c['receptionArea'] == true;
        _boardroom = c['boardroom'] == true;
        _shopfront = c['shopfront'] == true;
        _customerServiceArea = c['customerServiceArea'] == true;
        _kitchenette = c['kitchenette'] == true;
        _roadFrontage = c['roadFrontage'] == true;
        _mainRoadAccess = c['mainRoadAccess'] == true;
        _publicTransportAccess = c['publicTransportAccess'] == true;
        _negotiable = c['negotiable'] == true;
        _facilities
          ..clear()
          ..addAll(((c['facilities'] as List?) ?? const []).map((e) => e.toString()));
        _permittedUses
          ..clear()
          ..addAll(((c['permittedUses'] as List?) ?? const []).map((e) => e.toString()));
        _floorAreaController.text = _numToText(c['floorArea']);
        _numberOfFloorsController.text = _numToText(c['numberOfFloors']);
        _floorNumberCtl.text = _numToText(c['floorNumber']);
        _officeRoomsController.text = _numToText(c['officeRooms']);
        _privateOfficesController.text = _numToText(c['privateOffices']);
        _openPlanController.text = _numToText(c['openPlanSpace']);
        _meetingRoomsController.text = _numToText(c['meetingRooms']);
        _conferenceRoomsController.text = _numToText(c['conferenceRooms']);
        _storageRoomsController.text = _numToText(c['storageRooms']);
        _loadingController.text = _numToText(c['loadingDocks'] ?? c['loadingAreas']);
        _displayAreaController.text = _numToText(c['displayArea']);
        _toiletsCtl.text = _numToText(c['toilets']);
        _ceilingHeightController.text = _numToText(c['ceilingHeight']);
        _advertisedPriceController.text = _numToText(c['advertisedPrice']);
        _serviceChargeController.text = _numToText(c['serviceCharge']);
        _businessDistrictController.text = (c['businessDistrict'] as String?) ?? '';
        _nearbyLandmarksController.text = (c['nearbyLandmarks'] as String?) ?? '';
        _zoningController.text = (c['zoning'] as String?) ?? '';
        _businessRestrictionsController.text = (c['businessRestrictions'] as String?) ?? '';
        _internalLayoutController.text = (c['internalLayout'] as String?) ?? '';
      }
      final st = p.studentDetails;
      if (st != null) {
        _studentNameController.text = (st['name'] as String?) ?? '';
        _genderPolicy = st['genderPolicy'] as String?;
        _studentFurnished = st['furnishedStatus'] as String?;
        _studentCondition = st['condition'] as String?;
        _studentAvailability = st['availabilityStatus'] as String?;
        _stayUnit = st['stayUnit'] as String?;
        _studentPriceUnit = st['priceUnit'] as String?;
        _studentPriceFrequency = st['priceFrequency'] as String?;
        _distanceUnit = (st['distanceUnit'] as String?) ?? 'km';
        _institutionController.text = (st['institutionName'] as String?) ?? '';
        _campusController.text = (st['campusName'] as String?) ?? '';
        _distanceController.text = _numToText(st['distanceToCampus']);
        _nearbyTransportController.text = (st['nearbyTransport'] as String?) ?? '';
        _nearbyLandmarksStuController.text = (st['nearbyLandmarks'] as String?) ?? '';
        _minStayController.text = _numToText(st['minStay']);
        _maxStayController.text = _numToText(st['maxStay']);
        _advertisedPriceController.text = _numToText(st['advertisedPrice']);
        _studentFacilities
          ..clear()
          ..addAll(((st['facilities'] as List?) ?? const []).map((e) => e.toString()));
        final r = st['rules'];
        if (r is Map) {
          _curfewController.text = (r['curfew'] as String?) ?? '';
          _quietHoursController.text = (r['quietHours'] as String?) ?? '';
          _sharedFacilityRulesController.text = (r['sharedFacilityRules'] as String?) ?? '';
          _cleaningController.text = (r['cleaning'] as String?) ?? '';
          _laundryController.text = (r['laundry'] as String?) ?? '';
          _mealController.text = (r['meals'] as String?) ?? '';
          _studentInternetController.text = (r['internet'] as String?) ?? '';
          _studentWaterBillingController.text = (r['waterBilling'] as String?) ?? '';
          _studentElectricityBillingController.text = (r['electricityBilling'] as String?) ?? '';
          _securityController.text = (r['security'] as String?) ?? '';
          _studentOtherRulesController.text = (r['otherRules'] as String?) ?? '';
        }
      }
      final ss = p.shortStayDetails;
      if (ss != null) {
        _ssNameController.text = (ss['name'] as String?) ?? '';
        _ssFurnished = ss['furnishedStatus'] as String?;
        _ssCondition = ss['condition'] as String?;
        _ssKitchenType = ss['kitchenType'] as String?;
        _ssPriceUnit = ss['priceUnit'] as String?;
        _ssPriceFrequency = ss['priceFrequency'] as String?;
        _ssCancellation = ss['cancellationPolicy'] as String?;
        _ssAvailabilityStatus = ss['availabilityStatus'] as String?;
        _ssHasLivingRoom = ss['hasLivingRoom'] == true;
        _ssHasDiningArea = ss['hasDiningArea'] == true;
        _ssPrivateFacilities = ss['privateFacilities'] == true;
        _ssChargesIncluded = ss['chargesIncluded'] == true;
        _bedroomsController.text = _numToText(ss['bedrooms']);
        _bathroomsController.text = _numToText(ss['bathrooms']);
        _ssBedsController.text = _numToText(ss['beds']);
        _ssMaxGuestsController.text = _numToText(ss['maxGuests']);
        _ssMinGuestsController.text = _numToText(ss['minGuests']);
        _ssMaxChildrenController.text = _numToText(ss['maxChildren']);
        _ssFloorController.text = (ss['floorOrBuilding'] as String?) ?? '';
        _ssCheckInController.text = (ss['checkInTime'] as String?) ?? '';
        _ssCheckOutController.text = (ss['checkOutTime'] as String?) ?? '';
        _visitorPolicyController.text = (ss['visitorPolicy'] as String?) ?? '';
        _ssSmokingController.text = (ss['smokingPolicy'] as String?) ?? '';
        _ssPetsController.text = (ss['petsPolicy'] as String?) ?? '';
        _ssPartyController.text = (ss['partyPolicy'] as String?) ?? '';
        _ssQuietController.text = (ss['quietHours'] as String?) ?? '';
        _minStayController.text = _numToText(ss['minStay']);
        _maxStayController.text = _numToText(ss['maxStay']);
        _ssAdditionalGuestController.text = (ss['additionalGuestPolicy'] as String?) ?? '';
        _cleaningController.text = (ss['cleaningArrangements'] as String?) ?? '';
        _advertisedPriceController.text = _numToText(ss['advertisedPrice']);
        _currency = (ss['currency'] as String?) ?? 'KES';
        _ssWeekendRateController.text = _numToText(ss['weekendRate']);
        _ssSeasonalRateController.text = _numToText(ss['seasonalRate']);
        _ssCleaningFeeController.text = _numToText(ss['cleaningFee']);
        _ssServiceFeeController.text = _numToText(ss['serviceFee']);
        _ssExtraGuestController.text = _numToText(ss['extraGuestCharge']);
        _ssDepositController.text = _numToText(ss['securityDeposit']);
        _ssSuitableFor
          ..clear()
          ..addAll(((ss['suitableFor'] as List?) ?? const []).map((e) => e.toString()));
        _ssFacilities
          ..clear()
          ..addAll(((ss['facilities'] as List?) ?? const []).map((e) => e.toString()));
        final sv = ss['services'];
        if (sv is Map) {
          _ssServices
            ..clear()
            ..addAll(sv.map((k, v) => MapEntry(k.toString(), v.toString())));
        }
      }
      final land = p.landDetails;
      if (land != null) {
        _landAreaController.text = _numToText(land['area']);
        _landAreaUnit = (land['areaUnit'] as String?) ?? 'acres';
        _landTenure = land['tenure'] as String?;
        _landZoningController.text = (land['zoning'] as String?) ?? '';
        _landUse = land['landUse'] as String?;
        _landPlotRefController.text = (land['plotRef'] as String?) ?? '';
        _landAccessController.text = (land['accessRoad'] as String?) ?? '';
        _landUtilitiesController.text = (land['utilities'] as String?) ?? '';
        _landTopographyController.text = (land['topography'] as String?) ?? '';
        _landWaterAvailable = land['waterAvailable'] == true;
      }
    }
    _initialStep = _resolveInitialStep();
    _step = _initialStep;
  }

  /// Task 16.12 — resolve the requested section to a step index without relying
  /// on widget indexes. Inapplicable sections fall back to classification with a
  /// localized explanation instead of silently doing nothing.
  int _resolveInitialStep() {
    final section = widget.initialSection;
    if (section == null) return 0;
    final category = _classification.marketCategory;
    if (!isPropertySectionApplicable(section, category)) {
      _sectionInapplicable = true;
      return 0;
    }
    switch (section) {
      case PropertyFormSection.classification:
        return 0;
      case PropertyFormSection.location:
        return _steps.length - 3;
      case PropertyFormSection.land:
      case PropertyFormSection.residential:
      case PropertyFormSection.commercial:
      case PropertyFormSection.student:
      case PropertyFormSection.shortStay:
        return 1;
    }
  }

  static String _numToText(dynamic v) {
    if (v == null) return '';
    if (v is num) return v == v.roundToDouble() ? v.toInt().toString() : v.toString();
    return v.toString();
  }

  @override
  void dispose() {
    _titleController.dispose();
    _descriptionController.dispose();
    _addressController.dispose();
    _cityController.dispose();
    _countyController.dispose();
    _totalUnitsController.dispose();
    _landAreaController.dispose();
    _landZoningController.dispose();
    _landPlotRefController.dispose();
    _landAccessController.dispose();
    _landUtilitiesController.dispose();
    _landTopographyController.dispose();
    _bedroomsController.dispose();
    _bathroomsController.dispose();
    _toiletsController.dispose();
    _livingRoomsController.dispose();
    _kitchensController.dispose();
    _floorNumberController.dispose();
    _totalFloorsController.dispose();
    _buildingNameController.dispose();
    _propertySizeController.dispose();
    _plotSizeController.dispose();
    _advertisedPriceController.dispose();
    _waterBillingController.dispose();
    _electricityBillingController.dispose();
    _internetController.dispose();
    _serviceChargeController.dispose();
    _otherChargesController.dispose();
    _visitorPolicyController.dispose();
    _noiseController.dispose();
    _occupancyLimitController.dispose();
    _otherRulesController.dispose();
    _floorAreaController.dispose();
    _numberOfFloorsController.dispose();
    _floorNumberCtl.dispose();
    _officeRoomsController.dispose();
    _privateOfficesController.dispose();
    _openPlanController.dispose();
    _meetingRoomsController.dispose();
    _conferenceRoomsController.dispose();
    _storageRoomsController.dispose();
    _loadingController.dispose();
    _displayAreaController.dispose();
    _toiletsCtl.dispose();
    _ceilingHeightController.dispose();
    _businessDistrictController.dispose();
    _nearbyLandmarksController.dispose();
    _zoningController.dispose();
    _businessRestrictionsController.dispose();
    _internalLayoutController.dispose();
    _studentNameController.dispose();
    _institutionController.dispose();
    _campusController.dispose();
    _distanceController.dispose();
    _nearbyTransportController.dispose();
    _nearbyLandmarksStuController.dispose();
    _minStayController.dispose();
    _maxStayController.dispose();
    _curfewController.dispose();
    _quietHoursController.dispose();
    _sharedFacilityRulesController.dispose();
    _cleaningController.dispose();
    _laundryController.dispose();
    _mealController.dispose();
    _studentInternetController.dispose();
    _studentWaterBillingController.dispose();
    _studentElectricityBillingController.dispose();
    _securityController.dispose();
    _studentOtherRulesController.dispose();
    _ssNameController.dispose();
    _ssBedsController.dispose();
    _ssMaxGuestsController.dispose();
    _ssMinGuestsController.dispose();
    _ssMaxChildrenController.dispose();
    _ssFloorController.dispose();
    _ssCheckInController.dispose();
    _ssCheckOutController.dispose();
    _ssSmokingController.dispose();
    _ssPetsController.dispose();
    _ssPartyController.dispose();
    _ssQuietController.dispose();
    _ssAdditionalGuestController.dispose();
    _ssWeekendRateController.dispose();
    _ssSeasonalRateController.dispose();
    _ssCleaningFeeController.dispose();
    _ssServiceFeeController.dispose();
    _ssExtraGuestController.dispose();
    _ssDepositController.dispose();
    for (final room in _rooms) {
      room.dispose();
    }
    for (final a in _ssAvailability) {
      a.dispose();
    }
    super.dispose();
  }

  bool get _isLastStep => _step == _steps.length - 1;

  void _nextStep() {
    if (_step < _steps.length - 1) setState(() => _step++);
  }

  void _prevStep() {
    if (_step > 0) setState(() => _step--);
  }

  // ---- Property-type-specific room field applicability (see helper) ----
  Set<String> get _roomFields =>
      applicableRoomFields(_classification.propertyTypeKey, _classification.marketCategory);

  bool get _requiresBedrooms => requiresBedrooms(_classification.propertyTypeKey);

  bool get _isResidential => _classification.marketCategory == 'residential';

  bool get _isCommercial => _classification.marketCategory == 'commercial';

  Set<String> get _spaceFields =>
      applicableSpaceFields(_classification.propertyTypeKey, _classification.marketCategory);

  CommercialTaxonomy get _commercial =>
      ref.watch(classificationProvider).asData?.value.commercial ?? CommercialTaxonomy.empty;

  ResidentialTaxonomy get _residential =>
      ref.watch(classificationProvider).asData?.value.residential ?? ResidentialTaxonomy.empty;

  bool get _isStudent => _classification.marketCategory == 'student';

  StudentTaxonomy get _student =>
      ref.watch(classificationProvider).asData?.value.student ?? StudentTaxonomy.empty;

  Set<String> get _studentRoomFields =>
      applicableRoomCharacteristics(_classification.propertyTypeKey);

  List<ResidentialOption> get _studentDistanceUnits => [
        ResidentialOption(key: 'km', label: l10n.sizeUnitKm),
        ResidentialOption(key: 'm', label: l10n.sizeUnitM),
        ResidentialOption(key: 'miles', label: l10n.sizeUnitMiles),
      ];

  bool get _isShortStay => _classification.marketCategory == 'short_stay';

  bool get _isLand => _classification.marketCategory == 'land';

  ShortStayTaxonomy get _shortStay =>
      ref.watch(classificationProvider).asData?.value.shortStay ?? ShortStayTaxonomy.empty;

  Set<String> get _ssFields => applicableShortStayFields(_classification.propertyTypeKey);

  Future<void> _pickImages() async {
    if (_pickedImages.length >= 30) return;
    final picker = ImagePicker();
    final files = await picker.pickMultiImage(maxWidth: 2048, maxHeight: 2048, imageQuality: 85);
    if (!mounted) return;
    setState(() {
      _pickedImages.addAll(files.take(30 - _pickedImages.length).map((e) => File(e.path)));
    });
  }

  Future<void> _pickVideo() async {
    final picker = ImagePicker();
    final file = await picker.pickVideo(source: ImageSource.gallery, maxDuration: const Duration(minutes: 3));
    if (!mounted) return;
    if (file != null) setState(() => _pickedVideo = File(file.path));
  }

  Map<String, dynamic> _buildResidentialDetails() {
    final d = <String, dynamic>{};
    if (_condition != null) d['condition'] = _condition;
    if (_constructionStatus != null) d['constructionStatus'] = _constructionStatus;
    if (_availabilityStatus != null) d['availabilityStatus'] = _availabilityStatus;
    if (_furnishedStatus != null) d['furnishedStatus'] = _furnishedStatus;
    if (_kitchenType != null) d['kitchenType'] = _kitchenType;
    if (_sizeUnit != null) d['sizeUnit'] = _sizeUnit;
    if (_priceFrequency != null) d['priceFrequency'] = _priceFrequency;

    int? parse(TextEditingController c) => c.text.trim().isEmpty ? null : int.tryParse(c.text.trim());
    double? parseD(TextEditingController c) => c.text.trim().isEmpty ? null : double.tryParse(c.text.trim());

    final fields = _roomFields;
    if (fields.contains('bedrooms')) { final v = parse(_bedroomsController); if (v != null) d['bedrooms'] = v; }
    if (fields.contains('bathrooms')) { final v = parse(_bathroomsController); if (v != null) d['bathrooms'] = v; }
    if (fields.contains('toilets')) { final v = parse(_toiletsController); if (v != null) d['toilets'] = v; }
    if (fields.contains('livingRooms')) { final v = parse(_livingRoomsController); if (v != null) d['livingRooms'] = v; }
    if (fields.contains('kitchens')) { final v = parse(_kitchensController); if (v != null) d['kitchens'] = v; }
    if (fields.contains('floor')) { final v = parse(_floorNumberController); if (v != null) d['floorNumber'] = v; }
    if (_totalFloorsController.text.trim().isNotEmpty) {
      final v = parse(_totalFloorsController);
      if (v != null) d['totalFloors'] = v;
    }
    if (fields.contains('diningArea')) d['hasDiningArea'] = _hasDiningArea;
    if (fields.contains('balcony')) d['hasBalcony'] = _hasBalcony;
    if (fields.contains('study')) d['hasStudy'] = _hasStudy;
    if (fields.contains('servantsQuarters')) d['hasServantsQuarters'] = _hasServantsQuarters;
    if (fields.contains('storage')) d['hasStorage'] = _hasStorage;
    if (_buildingNameController.text.trim().isNotEmpty) d['buildingName'] = _buildingNameController.text.trim();
    final size = parseD(_propertySizeController);
    if (size != null) d['propertySize'] = size;
    if (fields.contains('plot')) { final ps = parseD(_plotSizeController); if (ps != null) d['plotSize'] = ps; }

    if (_amenities.isNotEmpty) d['amenities'] = _amenities.toList();

    final utilities = <String, dynamic>{};
    if (_waterBillingController.text.trim().isNotEmpty) utilities['waterBilling'] = _waterBillingController.text.trim();
    if (_electricityBillingController.text.trim().isNotEmpty) utilities['electricityBilling'] = _electricityBillingController.text.trim();
    if (_internetController.text.trim().isNotEmpty) utilities['internetArrangement'] = _internetController.text.trim();
    if (_serviceChargeController.text.trim().isNotEmpty) utilities['serviceCharge'] = _serviceChargeController.text.trim();
    if (_otherChargesController.text.trim().isNotEmpty) utilities['otherCharges'] = _otherChargesController.text.trim();
    utilities['separateMeters'] = _separateMeters;
    if (utilities.isNotEmpty) d['utilities'] = utilities;

    final rules = <String, dynamic>{
      'petsAllowed': _petsAllowed,
      'smokingAllowed': _smokingAllowed,
    };
    if (_visitorPolicyController.text.trim().isNotEmpty) rules['visitorPolicy'] = _visitorPolicyController.text.trim();
    if (_noiseController.text.trim().isNotEmpty) rules['noiseRestrictions'] = _noiseController.text.trim();
    final occ = parse(_occupancyLimitController);
    if (occ != null) rules['occupancyLimit'] = occ;
    if (_otherRulesController.text.trim().isNotEmpty) rules['otherRules'] = _otherRulesController.text.trim();
    d['rules'] = rules;

    final price = parseD(_advertisedPriceController);
    if (price != null) {
      d['advertisedPrice'] = price;
      d['priceFrequency'] = _priceFrequency ?? 'monthly';
      d['currency'] = _currency;
    }
    return d;
  }

  Map<String, dynamic> _buildCommercialDetails() {
    final d = <String, dynamic>{};
    if (_condition != null) d['condition'] = _condition;
    if (_furnishedStatus != null) d['furnishedStatus'] = _furnishedStatus;
    if (_availabilityStatus != null) d['availabilityStatus'] = _availabilityStatus;
    if (_sizeUnit != null) d['sizeUnit'] = _sizeUnit;
    if (_priceFrequency != null) d['priceFrequency'] = _priceFrequency;
    if (_layout != null) d['layout'] = _layout;

    int? parse(String c) => c.trim().isEmpty ? null : int.tryParse(c.trim());
    double? parseD(String c) => c.trim().isEmpty ? null : double.tryParse(c.trim());
    int? pi(TextEditingController c) => parse(c.text);
    double? pd(TextEditingController c) => parseD(c.text);

    final fields = _spaceFields;
    final area = pd(_floorAreaController);
    if (area != null) d['floorArea'] = area;
    final floors = pi(_numberOfFloorsController);
    if (floors != null) d['numberOfFloors'] = floors;
    final floorNum = pi(_floorNumberCtl);
    if (floorNum != null) d['floorNumber'] = floorNum;
    if (fields.contains('officeRooms')) { final v = pi(_officeRoomsController); if (v != null) d['officeRooms'] = v; }
    if (fields.contains('privateOffices')) { final v = pi(_privateOfficesController); if (v != null) d['privateOffices'] = v; }
    if (fields.contains('openPlan')) { final v = pd(_openPlanController); if (v != null) d['openPlanSpace'] = v; }
    if (fields.contains('meetingRooms')) { final v = pi(_meetingRoomsController); if (v != null) d['meetingRooms'] = v; }
    if (fields.contains('conferenceRooms')) { final v = pi(_conferenceRoomsController); if (v != null) d['conferenceRooms'] = v; }
    if (fields.contains('reception')) d['receptionArea'] = _receptionArea;
    if (fields.contains('boardroom')) d['boardroom'] = _boardroom;
    if (fields.contains('storage')) { final v = pi(_storageRoomsController); if (v != null) d['storageRooms'] = v; }
    if (fields.contains('loading')) { final v = pi(_loadingController); if (v != null) d['loadingDocks'] = v; }
    if (fields.contains('shopfront')) d['shopfront'] = _shopfront;
    if (fields.contains('displayArea')) { final v = pd(_displayAreaController); if (v != null) d['displayArea'] = v; }
    if (fields.contains('customerArea')) d['customerServiceArea'] = _customerServiceArea;
    if (fields.contains('kitchenette')) d['kitchenette'] = _kitchenette;
    if (fields.contains('toilets')) { final v = pi(_toiletsCtl); if (v != null) d['toilets'] = v; }
    if (fields.contains('ceilingHeight')) { final v = pd(_ceilingHeightController); if (v != null) d['ceilingHeight'] = v; }
    if (_internalLayoutController.text.trim().isNotEmpty) d['internalLayout'] = _internalLayoutController.text.trim();

    if (_facilities.isNotEmpty) d['facilities'] = _facilities.toList();
    if (_permittedUses.isNotEmpty) d['permittedUses'] = _permittedUses.toList();
    if (_businessDistrictController.text.trim().isNotEmpty) d['businessDistrict'] = _businessDistrictController.text.trim();
    if (_nearbyLandmarksController.text.trim().isNotEmpty) d['nearbyLandmarks'] = _nearbyLandmarksController.text.trim();
    if (_zoningController.text.trim().isNotEmpty) d['zoning'] = _zoningController.text.trim();
    if (_businessRestrictionsController.text.trim().isNotEmpty) d['businessRestrictions'] = _businessRestrictionsController.text.trim();
    d['roadFrontage'] = _roadFrontage;
    d['mainRoadAccess'] = _mainRoadAccess;
    d['publicTransportAccess'] = _publicTransportAccess;
    d['negotiable'] = _negotiable;

    final price = pd(_advertisedPriceController);
    if (price != null) {
      d['advertisedPrice'] = price;
      d['priceFrequency'] = _priceFrequency ?? 'monthly';
      d['currency'] = _currency;
    }
    final sc = pd(_serviceChargeController);
    if (sc != null) d['serviceCharge'] = sc;
    return d;
  }

  Map<String, dynamic> _buildStudentDetails() {
    final d = <String, dynamic>{};
    if (_studentNameController.text.trim().isNotEmpty) d['name'] = _studentNameController.text.trim();
    if (_genderPolicy != null) d['genderPolicy'] = _genderPolicy;
    if (_studentFurnished != null) d['furnishedStatus'] = _studentFurnished;
    if (_studentCondition != null) d['condition'] = _studentCondition;
    if (_studentAvailability != null) d['availabilityStatus'] = _studentAvailability;
    if (_stayUnit != null) d['stayUnit'] = _stayUnit;

    int? parse(String c) => c.trim().isEmpty ? null : int.tryParse(c.trim());
    double? parseD(String c) => c.trim().isEmpty ? null : double.tryParse(c.trim());

    final minStay = parse(_minStayController.text);
    if (minStay != null) d['minStay'] = minStay;
    final maxStay = parse(_maxStayController.text);
    if (maxStay != null) d['maxStay'] = maxStay;

    if (_institutionController.text.trim().isNotEmpty) d['institutionName'] = _institutionController.text.trim();
    if (_campusController.text.trim().isNotEmpty) d['campusName'] = _campusController.text.trim();
    final dist = parseD(_distanceController.text);
    if (dist != null) {
      d['distanceToCampus'] = dist;
      d['distanceUnit'] = _distanceUnit;
    }
    if (_nearbyTransportController.text.trim().isNotEmpty) d['nearbyTransport'] = _nearbyTransportController.text.trim();
    if (_nearbyLandmarksStuController.text.trim().isNotEmpty) d['nearbyLandmarks'] = _nearbyLandmarksStuController.text.trim();

    if (_studentFacilities.isNotEmpty) d['facilities'] = _studentFacilities.toList();

    final rules = <String, dynamic>{};
    void put(String key, TextEditingController c) {
      if (c.text.trim().isNotEmpty) rules[key] = c.text.trim();
    }
    put('curfew', _curfewController);
    put('quietHours', _quietHoursController);
    put('sharedFacilityRules', _sharedFacilityRulesController);
    put('cleaning', _cleaningController);
    put('laundry', _laundryController);
    put('meals', _mealController);
    put('internet', _studentInternetController);
    put('waterBilling', _studentWaterBillingController);
    put('electricityBilling', _studentElectricityBillingController);
    put('security', _securityController);
    put('otherRules', _studentOtherRulesController);
    if (rules.isNotEmpty) d['rules'] = rules;

    final price = parseD(_advertisedPriceController.text);
    if (price != null) {
      d['advertisedPrice'] = price;
      d['priceUnit'] = _studentPriceUnit ?? 'per_room';
      d['priceFrequency'] = _studentPriceFrequency ?? 'monthly';
      d['currency'] = _currency;
    }
    return d;
  }

  Map<String, dynamic> _buildLandDetails() {
    final area = double.tryParse(_landAreaController.text.trim());
    if (area == null || area <= 0) return <String, dynamic>{};
    final d = <String, dynamic>{'area': area, 'areaUnit': _landAreaUnit};
    if (_landTenure != null) d['tenure'] = _landTenure;
    if (_landUse != null) d['landUse'] = _landUse;
    if (_landPlotRefController.text.trim().isNotEmpty) d['plotRef'] = _landPlotRefController.text.trim();
    if (_landZoningController.text.trim().isNotEmpty) d['zoning'] = _landZoningController.text.trim();
    if (_landAccessController.text.trim().isNotEmpty) d['accessRoad'] = _landAccessController.text.trim();
    if (_landUtilitiesController.text.trim().isNotEmpty) d['utilities'] = _landUtilitiesController.text.trim();
    if (_landTopographyController.text.trim().isNotEmpty) d['topography'] = _landTopographyController.text.trim();
    d['waterAvailable'] = _landWaterAvailable;
    return d;
  }

  Map<String, dynamic> _buildShortStayDetails() {
    final d = <String, dynamic>{};
    if (_ssNameController.text.trim().isNotEmpty) d['name'] = _ssNameController.text.trim();
    if (_ssFurnished != null) d['furnishedStatus'] = _ssFurnished;
    if (_ssCondition != null) d['condition'] = _ssCondition;
    if (_ssKitchenType != null) d['kitchenType'] = _ssKitchenType;
    if (_ssCancellation != null) d['cancellationPolicy'] = _ssCancellation;
    if (_ssAvailabilityStatus != null) d['availabilityStatus'] = _ssAvailabilityStatus;

    int? parse(String c) => c.trim().isEmpty ? null : int.tryParse(c.trim());
    double? parseD(String c) => c.trim().isEmpty ? null : double.tryParse(c.trim());

    final bedrooms = parse(_bedroomsController.text);
    if (bedrooms != null) d['bedrooms'] = bedrooms;
    final bathrooms = parse(_bathroomsController.text);
    if (bathrooms != null) d['bathrooms'] = bathrooms;
    final beds = parse(_ssBedsController.text);
    if (beds != null) d['beds'] = beds;
    final maxGuests = parse(_ssMaxGuestsController.text);
    if (maxGuests != null) d['maxGuests'] = maxGuests;
    final minGuests = parse(_ssMinGuestsController.text);
    if (minGuests != null) d['minGuests'] = minGuests;
    final maxChildren = parse(_ssMaxChildrenController.text);
    if (maxChildren != null) d['maxChildren'] = maxChildren;
    if (_ssFloorController.text.trim().isNotEmpty) d['floorOrBuilding'] = _ssFloorController.text.trim();

    d['hasLivingRoom'] = _ssHasLivingRoom;
    d['hasDiningArea'] = _ssHasDiningArea;
    d['privateFacilities'] = _ssPrivateFacilities;

    if (_ssSuitableFor.isNotEmpty) d['suitableFor'] = _ssSuitableFor.toList();
    if (_ssFacilities.isNotEmpty) d['facilities'] = _ssFacilities.toList();
    if (_ssServices.isNotEmpty) d['services'] = Map<String, dynamic>.from(_ssServices);

    if (_ssCheckInController.text.trim().isNotEmpty) d['checkInTime'] = _ssCheckInController.text.trim();
    if (_ssCheckOutController.text.trim().isNotEmpty) d['checkOutTime'] = _ssCheckOutController.text.trim();
    if (_visitorPolicyController.text.trim().isNotEmpty) d['visitorPolicy'] = _visitorPolicyController.text.trim();
    if (_ssSmokingController.text.trim().isNotEmpty) d['smokingPolicy'] = _ssSmokingController.text.trim();
    if (_ssPetsController.text.trim().isNotEmpty) d['petsPolicy'] = _ssPetsController.text.trim();
    if (_ssPartyController.text.trim().isNotEmpty) d['partyPolicy'] = _ssPartyController.text.trim();
    if (_ssQuietController.text.trim().isNotEmpty) d['quietHours'] = _ssQuietController.text.trim();
    final minStay = parse(_minStayController.text);
    if (minStay != null) d['minStay'] = minStay;
    final maxStay = parse(_maxStayController.text);
    if (maxStay != null) d['maxStay'] = maxStay;
    if (_ssAdditionalGuestController.text.trim().isNotEmpty) d['additionalGuestPolicy'] = _ssAdditionalGuestController.text.trim();
    if (_cleaningController.text.trim().isNotEmpty) d['cleaningArrangements'] = _cleaningController.text.trim();

    final price = parseD(_advertisedPriceController.text);
    if (price != null) {
      d['advertisedPrice'] = price;
      d['priceUnit'] = _ssPriceUnit ?? defaultPriceUnit(_classification.propertyTypeKey);
      d['priceFrequency'] = _ssPriceFrequency ?? 'nightly';
      d['currency'] = _currency;
    }
    final weekend = parseD(_ssWeekendRateController.text);
    if (weekend != null) d['weekendRate'] = weekend;
    final seasonal = parseD(_ssSeasonalRateController.text);
    if (seasonal != null) d['seasonalRate'] = seasonal;
    final cleaningFee = parseD(_ssCleaningFeeController.text);
    if (cleaningFee != null) d['cleaningFee'] = cleaningFee;
    final serviceFee = parseD(_ssServiceFeeController.text);
    if (serviceFee != null) d['serviceFee'] = serviceFee;
    final extraGuest = parseD(_ssExtraGuestController.text);
    if (extraGuest != null) d['extraGuestCharge'] = extraGuest;
    final deposit = parseD(_ssDepositController.text);
    if (deposit != null) d['securityDeposit'] = deposit;
    d['chargesIncluded'] = _ssChargesIncluded;
    return d;
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    final totalUnits = int.tryParse(_totalUnitsController.text.trim());
    final residential = (_isCommercial || _isStudent || _isShortStay || _isLand) ? null : _buildResidentialDetails();
    final commercial = _isCommercial ? _buildCommercialDetails() : null;
    final student = _isStudent ? _buildStudentDetails() : null;
    final shortStay = _isShortStay ? _buildShortStayDetails() : null;
    final land = _isLand ? _buildLandDetails() : null;
    setState(() => _submitting = true);
    try {
      if (_isEditing) {
        final ok = await ref.read(propertyNotifierProvider.notifier).updateProperty(
              propertyId: widget.property!.id,
              title: _titleController.text.trim(),
              propertyType: _propertyType,
              address: _addressController.text.trim(),
              city: _cityController.text.trim(),
              county: _countyController.text.trim(),
              description: _descriptionController.text.trim().isEmpty ? null : _descriptionController.text.trim(),
              totalUnits: totalUnits,
              latitude: _latitude,
              longitude: _longitude,
              listingIntent: _classification.listingIntent,
              marketCategory: _classification.marketCategory,
              propertyTypeKey: _classification.propertyTypeKey,
              intendedAudience: _classification.intendedAudience,
              residentialDetails: residential,
              commercialDetails: commercial,
              studentDetails: student,
              shortStayDetails: shortStay,
              landDetails: land,
            );
        if (!mounted) return;
        if (ok) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l10n.propertyUpdated)));
          context.pop();
        }
        return;
      }

      final success = await ref.read(propertyNotifierProvider.notifier).createProperty(
            title: _titleController.text.trim(),
            propertyType: _propertyType,
            address: _addressController.text.trim(),
            city: _cityController.text.trim(),
            county: _countyController.text.trim(),
            description: _descriptionController.text.trim().isEmpty ? null : _descriptionController.text.trim(),
            totalUnits: totalUnits,
            latitude: _latitude,
            longitude: _longitude,
            listingIntent: _classification.listingIntent,
            marketCategory: _classification.marketCategory,
            propertyTypeKey: _classification.propertyTypeKey,
            intendedAudience: _classification.intendedAudience,
            residentialDetails: residential,
            commercialDetails: commercial,
            studentDetails: student,
            shortStayDetails: shortStay,
            landDetails: land,
          );
      if (!mounted) return;
      if (success) {
        if (_isStudent) {
          await _persistStudentRooms();
        }
        if (_isShortStay && _ssAvailability.isNotEmpty) {
          await _persistShortStayAvailability();
        }
        if (_pickedImages.isNotEmpty) {
          await ref.read(propertyNotifierProvider.notifier).uploadPropertyImages(
                propertyId: _createdPropertyId,
                filePaths: _pickedImages.map((f) => f.path).toList(),
              );
        }
        if (_pickedVideo != null) {
          await ref.read(propertyNotifierProvider.notifier).uploadPropertyVideo(
                propertyId: _createdPropertyId,
                filePath: _pickedVideo!.path,
              );
        }
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l10n.propertyCreated)));
          Navigator.of(context).pop();
        }
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l10n.failedWithError(error.toString()))));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  /// Persist the configured rooms (and their available beds) for a newly
  /// created student property (Task 15.4). Beds are created from the room's
  /// total bed count minus occupied/reserved, all initially available.
  Future<void> _persistStudentRooms() async {
    final propertyId = _createdPropertyId;
    if (propertyId.isEmpty) return;
    final notifier = ref.read(propertyNotifierProvider.notifier);
    for (final room in _rooms) {
      final totalBeds = int.tryParse(room.totalBedsController.text.trim());
      if (totalBeds == null || totalBeds < 1) continue;
      final maxOcc = int.tryParse(room.maxOccupancyController.text.trim()) ?? totalBeds;
      final occupied = int.tryParse(room.occupiedBedsController.text.trim()) ?? 0;
      final reserved = int.tryParse(room.reservedBedsController.text.trim()) ?? 0;
      final available = (totalBeds - occupied - reserved).clamp(0, totalBeds);
      final pricePerRoom = double.tryParse(room.priceController.text.trim());
      final roomId = await notifier.createStudentRoom(
        propertyId: propertyId,
        roomNumber: room.roomNumberController.text.trim().isEmpty ? null : room.roomNumberController.text.trim(),
        block: room.blockController.text.trim().isEmpty ? null : room.blockController.text.trim(),
        occupancyType: room.occupancyType,
        maxOccupancy: maxOcc,
        totalBeds: totalBeds,
        availableBeds: available,
        occupiedBeds: occupied,
        reservedBeds: reserved,
        pricePerRoom: room.priceUnit == 'per_room' || room.priceUnit == 'per_property' ? pricePerRoom : null,
        pricePerBed: room.priceUnit == 'per_bed' || room.priceUnit == 'per_person' ? pricePerRoom : null,
        priceUnit: room.priceUnit,
        priceFrequency: room.priceFrequency,
      );
      if (roomId == null) continue;
      // Create one available bed per available slot (bed-level inventory).
      for (var i = 0; i < available; i++) {
        await notifier.createStudentBed(
          roomId: roomId,
          label: '${room.roomNumberController.text.trim()}-${i + 1}',
          status: 'available',
          price: room.priceUnit == 'per_bed' ? pricePerRoom : null,
          priceUnit: room.priceUnit == 'per_bed' ? 'per_bed' : null,
        );
      }
    }
  }

  String get _createdPropertyId => ref.read(propertyNotifierProvider).selectedProperty?.id ?? '';

  /// Persist advertised short-stay availability ranges for a newly created
  /// property (Task 15.5). Marketing availability only — never a booking.
  Future<void> _persistShortStayAvailability() async {
    final propertyId = _createdPropertyId;
    if (propertyId.isEmpty) return;
    final notifier = ref.read(propertyNotifierProvider.notifier);
    for (final a in _ssAvailability) {
      final start = a.startController.text.trim();
      final end = a.endController.text.trim();
      if (start.isEmpty || end.isEmpty) continue;
      if (end.compareTo(start) < 0) continue;
      await notifier.createShortStayAvailability(
        propertyId: propertyId,
        startDate: start,
        endDate: end,
        status: a.status,
        note: a.noteController.text.trim().isEmpty ? null : a.noteController.text.trim(),
      );
    }
  }

  String _legacyTypeForCategory(String? category) {
    return switch (category) {
      'commercial' => 'commercial',
      'land' => 'land',
      'student' => 'apartment',
      'short_stay' => 'apartment',
      _ => 'apartment',
    };
  }

  @override
  Widget build(BuildContext context) {
    final isLoading = ref.watch(propertyLoadingProvider);
    final error = ref.watch(propertyErrorProvider);
    final notifier = ref.read(propertyNotifierProvider.notifier);

    return Scaffold(
      appBar: AppBar(
        title: Text(
            '${_isEditing ? l10n.editProperty : l10n.newProperty} (${_steps[_step]})'),
        leading: IconButton(
          icon: const Icon(Icons.chevron_left_rounded),
          onPressed: () => context.pop(),
        ),
      ),
      body: SafeArea(
        child: Form(
          key: _formKey,
          child: Column(
            children: [
              Expanded(
                child: SingleChildScrollView(
                  padding: AppSpacing.screenPadding,
                  physics: const AlwaysScrollableScrollPhysics(),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (error != null)
                        AppNotice(message: error, type: NoticeType.error, onDismiss: notifier.clearError),
                      if (_sectionInapplicable) ...[
                        AppNotice(message: l10n.sectionNotApplicable, type: NoticeType.warning),
                        const SizedBox(height: 12),
                      ],
                      const SizedBox(height: 12),
                      LinearProgressIndicator(value: (_step + 1) / _steps.length, minHeight: 4),
                      const SizedBox(height: 16),
                      Text(_steps[_step], style: AppTypography.headlineSmall.copyWith(fontWeight: FontWeight.w800)),
                      const SizedBox(height: 8),
                      Text(
                        _stepSubtitle(),
                        style: AppTypography.bodyMedium.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant),
                      ),
                      const SizedBox(height: 24),
                      _buildStepContent(),
                    ],
                  ),
                ),
              ),
              _buildActionBar(notifier, isLoading: isLoading, error: error),
            ],
          ),
        ),
      ),
    );
  }

  String _stepSubtitle() {
    final commercial = _isCommercial;
    final student = _isStudent;
    final shortStay = _isShortStay;
    return switch (_step) {
      0 => l10n.subDetails,
      1 => student
          ? l10n.subRoomsStudent
          : commercial
              ? l10n.subRoomsCommercial
              : shortStay
                  ? l10n.subRoomsShortStay
                  : l10n.subRoomsResidential,
      2 => student
          ? l10n.subAmenStudent
          : commercial
              ? l10n.subAmenCommercial
              : shortStay
                  ? l10n.subAmenShortStay
                  : l10n.subAmenResidential,
      3 => student
          ? l10n.subRulesStudent
          : commercial
              ? l10n.subRulesCommercial
              : shortStay
                  ? l10n.subRulesShortStay
                  : l10n.subRulesResidential,
      4 => shortStay ? l10n.subPricingShortStay : l10n.subPricing,
      5 => l10n.subLocation,
      6 => l10n.subMedia,
      _ => l10n.subReview,
    };
  }

  Widget _buildStepContent() {
    return switch (_step) {
      0 => _detailsStep(),
      1 => _isLand
          ? _landDetailsStep()
          : _isStudent
              ? _studentRoomsStep()
              : _isCommercial
                  ? _commercialSpaceStep()
                  : _isShortStay
                      ? _shortStayCapacityStep()
                      : _roomsStep(),
      2 => _isStudent
          ? _studentFacilitiesStep()
          : _isCommercial
              ? _commercialFacilitiesStep()
              : _isShortStay
                  ? _shortStayAmenitiesStep()
                  : _amenitiesStep(),
      3 => _isStudent
          ? _studentRulesStep()
          : _isCommercial
              ? _commercialUseStep()
              : _isShortStay
                  ? _shortStayServicesStep()
                  : _utilitiesStep(),
      4 => _isStudent
          ? _studentPricingStep()
          : _isCommercial
              ? _commercialPricingStep()
              : _isShortStay
                  ? _shortStayPricingStep()
                  : _pricingStep(),
      5 => _locationStep(),
      6 => _mediaStep(),
      _ => _reviewStep(),
    };
  }

  static const List<(String, String)> _landAreaUnits = <(String, String)>[
    ('acres', 'Acres'),
    ('hectares', 'Hectares'),
    ('sqm', 'Square metres'),
    ('sqft', 'Square feet'),
  ];
  static const List<(String, String)> _landTenures = <(String, String)>[
    ('freehold', 'Freehold'),
    ('leasehold', 'Leasehold'),
    ('customary', 'Customary'),
    ('unknown', 'Unknown'),
  ];
  static const List<(String, String)> _landUses = <(String, String)>[
    ('residential', 'Residential'),
    ('commercial', 'Commercial'),
    ('agricultural', 'Agricultural'),
    ('industrial', 'Industrial'),
    ('mixed', 'Mixed use'),
    ('other', 'Other'),
  ];

  Widget _landDropdown(
    String label,
    String? value,
    List<(String, String)> options,
    ValueChanged<String?> onChanged,
  ) {
    return DropdownButtonFormField<String>(
      initialValue: value,
      isExpanded: true,
      decoration: InputDecoration(labelText: label),
      items: options
          .map((o) => DropdownMenuItem<String>(value: o.$1, child: Text(o.$2)))
          .toList(),
      onChanged: onChanged,
    );
  }

  Widget _landDetailsStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        AppTextField(
          controller: _landAreaController,
          label: l10n.landArea,
          hintText: l10n.landAreaHint,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          validator: (v) {
            final n = double.tryParse((v ?? '').trim());
            if (n == null || n <= 0) return l10n.landAreaRequired;
            return null;
          },
        ),
        const SizedBox(height: 16),
        _landDropdown(l10n.landAreaUnit, _landAreaUnit, _landAreaUnits,
            (v) => setState(() => _landAreaUnit = v ?? 'acres')),
        const SizedBox(height: 16),
        _landDropdown(l10n.landTenure, _landTenure, _landTenures,
            (v) => setState(() => _landTenure = v)),
        const SizedBox(height: 16),
        _landDropdown(l10n.landUse, _landUse, _landUses,
            (v) => setState(() => _landUse = v)),
        const SizedBox(height: 16),
        AppTextField(
          controller: _landPlotRefController,
          label: l10n.landPlotRef,
          hintText: l10n.landPlotRefHint,
        ),
        const SizedBox(height: 16),
        AppTextField(
          controller: _landZoningController,
          label: l10n.landZoning,
          hintText: l10n.landZoningHint,
        ),
        const SizedBox(height: 16),
        AppTextField(
          controller: _landAccessController,
          label: l10n.landAccessRoad,
          hintText: l10n.landAccessRoadHint,
        ),
        const SizedBox(height: 16),
        AppTextField(
          controller: _landUtilitiesController,
          label: l10n.landUtilities,
          hintText: l10n.landUtilitiesHint,
        ),
        const SizedBox(height: 16),
        AppTextField(
          controller: _landTopographyController,
          label: l10n.landTopography,
          hintText: l10n.landTopographyHint,
        ),
        const SizedBox(height: 16),
        SwitchListTile(
          value: _landWaterAvailable,
          onChanged: (v) => setState(() => _landWaterAvailable = v),
          title: Text(l10n.landWaterAvailable),
        ),
      ],
    );
  }

  Widget _detailsStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        AppTextField(
          controller: _titleController,
          label: l10n.propertyTitle,
          hintText: l10n.propertyTitleHint,
          validator: (v) => (v == null || v.trim().isEmpty) ? l10n.titleRequired : null,
        ),
        const SizedBox(height: 16),
        PropertyClassificationSelector(
          value: _classification,
          onChanged: (v) => setState(() {
            _classification = v;
            _propertyType = _legacyTypeForCategory(v.marketCategory);
          }),
        ),
        const SizedBox(height: 16),
        AppTextField(
          controller: _addressController,
          label: l10n.streetAddress,
          hintText: l10n.streetAddressHint,
          validator: (v) => (v == null || v.trim().isEmpty) ? l10n.addressRequired : null,
        ),
        const SizedBox(height: 16),
        AppTextField(
          controller: _cityController,
          label: l10n.cityLabel,
          hintText: l10n.cityHint,
          validator: (v) => (v == null || v.trim().isEmpty) ? l10n.cityRequired : null,
        ),
        const SizedBox(height: 16),
        AppTextField(
          controller: _countyController,
          label: l10n.countyLabel,
          hintText: l10n.cityHint,
          validator: (v) => (v == null || v.trim().isEmpty) ? l10n.countyRequired : null,
        ),
        const SizedBox(height: 16),
        AppTextField(
          controller: _totalUnitsController,
          label: l10n.totalUnitsLabel,
          hintText: l10n.totalUnitsHint,
          keyboardType: TextInputType.number,
          validator: (v) {
            if (v == null || v.trim().isEmpty) return l10n.totalUnitsRequired;
            if (int.tryParse(v.trim()) == null) return l10n.enterValidNumber;
            return null;
          },
        ),
        const SizedBox(height: 16),
        if (_isStudent) ...[
          AppTextField(controller: _studentNameController, label: l10n.hostelName),
          const SizedBox(height: 16),
          _dropdown(l10n.genderPolicy, _genderPolicy, _student.genderPolicies, (v) => setState(() => _genderPolicy = v)),
          const SizedBox(height: 16),
          _dropdown(l10n.furnishedStatus, _studentFurnished, _student.furnishedStatuses, (v) => setState(() => _studentFurnished = v)),
          const SizedBox(height: 16),
          _dropdown(l10n.condition, _studentCondition, _student.conditions, (v) => setState(() => _studentCondition = v)),
          const SizedBox(height: 16),
          AppTextField(controller: _institutionController, label: l10n.institution),
          const SizedBox(height: 16),
          AppTextField(controller: _campusController, label: l10n.campus),
          const SizedBox(height: 16),
          AppTextField(controller: _distanceController, label: l10n.distanceToCampus, keyboardType: TextInputType.number),
          const SizedBox(height: 16),
          _dropdown(l10n.distanceUnit, _distanceUnit, _studentDistanceUnits, (v) => setState(() => _distanceUnit = v ?? 'km')),
          const SizedBox(height: 16),
          AppTextField(controller: _nearbyTransportController, label: l10n.nearbyTransport),
          const SizedBox(height: 16),
          AppTextField(controller: _nearbyLandmarksStuController, label: l10n.nearbyLandmarks),
          const SizedBox(height: 16),
        ] else if (_isShortStay) ...[
          AppTextField(controller: _ssNameController, label: l10n.accommodationName),
          const SizedBox(height: 16),
          _dropdown(l10n.furnishedStatus, _ssFurnished, _shortStay.furnishedStatuses, (v) => setState(() => _ssFurnished = v)),
          const SizedBox(height: 16),
          _dropdown(l10n.condition, _ssCondition, _shortStay.conditions, (v) => setState(() => _ssCondition = v)),
          const SizedBox(height: 16),
        ] else ...[
          _dropdown(l10n.condition, _condition, _isCommercial ? _commercial.conditions : _residential.conditions, (v) => setState(() => _condition = v)),
          const SizedBox(height: 16),
          _dropdown(l10n.constructionStatus, _constructionStatus, _isCommercial ? _commercial.conditions : _residential.constructionStatuses, (v) => setState(() => _constructionStatus = v)),
          const SizedBox(height: 16),
          _dropdown(l10n.furnishedStatus, _furnishedStatus, _isCommercial ? _commercial.furnishedStatuses : _residential.furnishedStatuses, (v) => setState(() => _furnishedStatus = v)),
          const SizedBox(height: 16),
        ],
        AppTextField(
          controller: _descriptionController,
          label: l10n.description,
          hintText: l10n.descriptionHint,
          maxLines: 3,
        ),
      ],
    );
  }

  Widget _dropdown(String label, String? value, List<ResidentialOption> options, ValueChanged<String?> onChanged) {
    return DropdownButtonFormField<String>(
      value: value,
      decoration: InputDecoration(labelText: label, border: const OutlineInputBorder()),
      items: options.map((o) => DropdownMenuItem(value: o.key, child: Text(o.label))).toList(),
      onChanged: onChanged,
    );
  }

  Widget _numberField(String label, TextEditingController c, {bool required = false}) {
    return AppTextField(
      controller: c,
      label: label,
      keyboardType: TextInputType.number,
      validator: required
          ? (v) {
              if (v == null || v.trim().isEmpty) return l10n.fieldRequired(label);
              if (int.tryParse(v.trim()) == null) return l10n.enterValidNumber;
              return null;
            }
          : (v) {
              if (v != null && v.trim().isNotEmpty && int.tryParse(v.trim()) == null) return l10n.enterValidNumber;
              return null;
            },
    );
  }

  Widget _roomsStep() {
    final fields = _roomFields;
    if (!_isResidential || fields.isEmpty) {
      return AppNotice(
        message: _isResidential
            ? 'Room details are not required for this property type.'
            : 'Room details apply to residential properties only.',
        type: NoticeType.info,
      );
    }
    final children = <Widget>[];
    void add(Widget w) {
      children.add(w);
      children.add(const SizedBox(height: 16));
    }

    if (fields.contains('bedrooms')) add(_numberField('Bedrooms', _bedroomsController, required: _requiresBedrooms));
    if (fields.contains('bathrooms')) add(_numberField('Bathrooms', _bathroomsController));
    if (fields.contains('toilets')) add(_numberField('Toilets', _toiletsController));
    if (fields.contains('livingRooms')) add(_numberField(l10n.livingRooms, _livingRoomsController));
    if (fields.contains('kitchens')) {
      add(_numberField(l10n.kitchens, _kitchensController));
      add(_dropdown(l10n.kitchenType, _kitchenType, _residential.kitchenTypes, (v) => setState(() => _kitchenType = v)));
    }
    if (fields.contains('floor')) {
      add(_numberField(l10n.floorNumber, _floorNumberController));
      add(_numberField('Total floors in building', _totalFloorsController));
    }
    if (fields.contains('diningArea')) add(_checkbox(l10n.diningArea, _hasDiningArea, (v) => setState(() => _hasDiningArea = v)));
    if (fields.contains('balcony')) add(_checkbox(l10n.balcony, _hasBalcony, (v) => setState(() => _hasBalcony = v)));
    if (fields.contains('study')) add(_checkbox('Study room', _hasStudy, (v) => setState(() => _hasStudy = v)));
    if (fields.contains('servantsQuarters')) add(_checkbox("Servant's quarters", _hasServantsQuarters, (v) => setState(() => _hasServantsQuarters = v)));
    if (fields.contains('storage')) add(_checkbox('Storage room', _hasStorage, (v) => setState(() => _hasStorage = v)));
    add(AppTextField(controller: _buildingNameController, label: l10n.buildingBlock));
    add(AppTextField(controller: _propertySizeController, label: l10n.propertySize, keyboardType: TextInputType.number));
    add(_dropdown('Size unit', _sizeUnit, _residential.sizeUnits, (v) => setState(() => _sizeUnit = v)));
    if (fields.contains('plot')) add(AppTextField(controller: _plotSizeController, label: l10n.plotSize, keyboardType: TextInputType.number));

    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: children);
  }

  Widget _amenitiesStep() {
    final amenities = ref.watch(classificationProvider).asData?.value.residential.amenities ?? const <ResidentialAmenity>[];
    if (amenities.isEmpty) {
      return AppNotice(message: l10n.amenitiesLoading, type: NoticeType.info);
    }
    final groups = <String, List<ResidentialAmenity>>{};
    for (final a in amenities) {
      groups.putIfAbsent(a.group, () => []).add(a);
    }
    final children = <Widget>[];
    groups.forEach((group, items) {
      children.add(Text(group.toUpperCase(), style: AppTypography.labelSmall.copyWith(fontWeight: FontWeight.w800)));
      children.add(const SizedBox(height: 8));
      for (final a in items) {
        children.add(CheckboxListTile(
          dense: true,
          contentPadding: EdgeInsets.zero,
          title: Text(a.label),
          value: _amenities.contains(a.key),
          onChanged: (v) => setState(() {
            if (v == true) {
              _amenities.add(a.key);
            } else {
              _amenities.remove(a.key);
            }
          }),
        ));
      }
      children.add(const SizedBox(height: 8));
    });
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: children);
  }

  Widget _utilitiesStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        AppTextField(controller: _waterBillingController, label: l10n.waterBilling),
        const SizedBox(height: 16),
        AppTextField(controller: _electricityBillingController, label: l10n.electricityBilling),
        const SizedBox(height: 16),
        _checkbox('Separate meters', _separateMeters, (v) => setState(() => _separateMeters = v)),
        const SizedBox(height: 16),
        AppTextField(controller: _internetController, label: l10n.internetArrangement),
        const SizedBox(height: 16),
        AppTextField(controller: _serviceChargeController, label: l10n.serviceCharge),
        const SizedBox(height: 16),
        AppTextField(controller: _otherChargesController, label: l10n.otherCharges),
        const SizedBox(height: 24),
        Text(l10n.propertyRules, style: AppTypography.titleMedium.copyWith(fontWeight: FontWeight.w800)),
        const SizedBox(height: 12),
        _checkbox('Pets allowed', _petsAllowed, (v) => setState(() => _petsAllowed = v)),
        _checkbox('Smoking allowed', _smokingAllowed, (v) => setState(() => _smokingAllowed = v)),
        const SizedBox(height: 12),
        AppTextField(controller: _visitorPolicyController, label: l10n.visitorPolicy),
        const SizedBox(height: 16),
        AppTextField(controller: _noiseController, label: l10n.noiseRestrictions),
        const SizedBox(height: 16),
        AppTextField(controller: _occupancyLimitController, label: l10n.occupancyLimit, keyboardType: TextInputType.number),
        const SizedBox(height: 16),
        AppTextField(controller: _otherRulesController, label: l10n.otherRules, maxLines: 2),
      ],
    );
  }

  Widget _pricingStep() {
    final frequencies = ref.watch(classificationProvider).asData?.value.residential.priceFrequencies ?? const <ResidentialOption>[];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        AppTextField(
          controller: _advertisedPriceController,
          label: l10n.advertisedPrice,
          hintText: l10n.priceHint45000,
          keyboardType: TextInputType.number,
          validator: (v) {
            if (v != null && v.trim().isNotEmpty && double.tryParse(v.trim()) == null) return l10n.enterValidAmount;
            return null;
          },
        ),
        const SizedBox(height: 16),
        _dropdown('Price frequency', _priceFrequency, frequencies, (v) => setState(() => _priceFrequency = v)),
        const SizedBox(height: 16),
        _dropdown(
          'Availability',
          _availabilityStatus,
          _residential.availabilityStatuses,
          (v) => setState(() => _availabilityStatus = v),
        ),
        const SizedBox(height: 8),
        Text(
          l10n.availabilityMarketing,
          style: TextStyle(color: Colors.black54),
        ),
      ],
    );
  }

  Widget _commercialSpaceStep() {
    final fields = _spaceFields;
    if (!_isCommercial || fields.isEmpty) {
      return AppNotice(message: l10n.commercialNotice, type: NoticeType.info);
    }
    final children = <Widget>[];
    void add(Widget w) {
      children.add(w);
      children.add(const SizedBox(height: 16));
    }

    add(AppTextField(controller: _floorAreaController, label: l10n.totalFloorArea, keyboardType: TextInputType.number));
    add(_dropdown(l10n.areaUnit, _sizeUnit, _commercial.sizeUnits, (v) => setState(() => _sizeUnit = v)));
    add(_numberField('Number of floors', _numberOfFloorsController));
    add(_numberField(l10n.floorNumber, _floorNumberCtl));
    if (fields.contains('officeRooms')) add(_numberField('Office rooms', _officeRoomsController));
    if (fields.contains('privateOffices')) add(_numberField('Private offices', _privateOfficesController));
    if (fields.contains('openPlan')) add(AppTextField(controller: _openPlanController, label: l10n.openPlanArea, keyboardType: TextInputType.number));
    if (fields.contains('meetingRooms')) add(_numberField('Meeting rooms', _meetingRoomsController));
    if (fields.contains('conferenceRooms')) add(_numberField(l10n.conferenceRooms, _conferenceRoomsController));
    if (fields.contains('reception')) add(_checkbox('Reception area', _receptionArea, (v) => setState(() => _receptionArea = v)));
    if (fields.contains('boardroom')) add(_checkbox(l10n.boardroom, _boardroom, (v) => setState(() => _boardroom = v)));
    if (fields.contains('storage')) add(_numberField('Storage rooms', _storageRoomsController));
    if (fields.contains('loading')) add(_numberField(l10n.loadingDocks, _loadingController));
    if (fields.contains('shopfront')) add(_checkbox('Shopfront', _shopfront, (v) => setState(() => _shopfront = v)));
    if (fields.contains('displayArea')) add(AppTextField(controller: _displayAreaController, label: l10n.displayArea, keyboardType: TextInputType.number));
    if (fields.contains('customerArea')) add(_checkbox(l10n.customerServiceArea, _customerServiceArea, (v) => setState(() => _customerServiceArea = v)));
    if (fields.contains('kitchenette')) add(_checkbox(l10n.kitchenette, _kitchenette, (v) => setState(() => _kitchenette = v)));
    if (fields.contains('toilets')) add(_numberField('Toilets / washrooms', _toiletsCtl));
    if (fields.contains('ceilingHeight')) add(AppTextField(controller: _ceilingHeightController, label: l10n.ceilingHeight, keyboardType: TextInputType.number));
    add(_dropdown(l10n.layout, _layout, _commercial.layouts, (v) => setState(() => _layout = v)));
    add(AppTextField(controller: _internalLayoutController, label: l10n.internalLayout, maxLines: 2));
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: children);
  }

  Widget _commercialFacilitiesStep() {
    final facilities = _commercial.facilities;
    if (facilities.isEmpty) {
      return AppNotice(message: l10n.facilitiesLoading, type: NoticeType.info);
    }
    final groups = <String, List<CommercialFacility>>{};
    for (final f in facilities) {
      groups.putIfAbsent(f.group, () => []).add(f);
    }
    final children = <Widget>[];
    groups.forEach((group, items) {
      children.add(Text(group.toUpperCase(), style: AppTypography.labelSmall.copyWith(fontWeight: FontWeight.w800)));
      children.add(const SizedBox(height: 8));
      for (final f in items) {
        children.add(CheckboxListTile(
          dense: true,
          contentPadding: EdgeInsets.zero,
          title: Text(f.label),
          value: _facilities.contains(f.key),
          onChanged: (v) => setState(() {
            if (v == true) {
              _facilities.add(f.key);
            } else {
              _facilities.remove(f.key);
            }
          }),
        ));
      }
      children.add(const SizedBox(height: 8));
    });
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: children);
  }

  Widget _commercialUseStep() {
    final uses = _commercial.permittedUses;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(l10n.permittedBusinessUse, style: AppTypography.titleMedium.copyWith(fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        ...uses.map((u) => CheckboxListTile(
              dense: true,
              contentPadding: EdgeInsets.zero,
              title: Text(u.label),
              value: _permittedUses.contains(u.key),
              onChanged: (v) => setState(() {
                if (v == true) {
                  _permittedUses.add(u.key);
                } else {
                  _permittedUses.remove(u.key);
                }
              }),
            )),
        const SizedBox(height: 12),
        AppTextField(controller: _businessRestrictionsController, label: l10n.businessRestrictions, maxLines: 2),
        const SizedBox(height: 16),
        AppTextField(controller: _businessDistrictController, label: l10n.businessDistrict),
        const SizedBox(height: 16),
        AppTextField(controller: _nearbyLandmarksController, label: l10n.businessLandmarks),
        const SizedBox(height: 16),
        AppTextField(controller: _zoningController, label: l10n.zoning),
        const SizedBox(height: 8),
        Text(
          'Owner declarations are informational. Uploading a document does not mark a property legally compliant.',
          style: TextStyle(color: Colors.black54),
        ),
      ],
    );
  }

  Widget _commercialPricingStep() {
    final frequencies = _commercial.priceFrequencies;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        AppTextField(
          controller: _advertisedPriceController,
          label: l10n.advertisedPrice,
          hintText: l10n.priceHint1200000,
          keyboardType: TextInputType.number,
          validator: (v) {
            if (v != null && v.trim().isNotEmpty && double.tryParse(v.trim()) == null) return l10n.enterValidAmount;
            return null;
          },
        ),
        const SizedBox(height: 16),
        _dropdown('Price frequency', _priceFrequency, frequencies, (v) => setState(() => _priceFrequency = v)),
        const SizedBox(height: 16),
        AppTextField(controller: _serviceChargeController, label: l10n.serviceCharge, keyboardType: TextInputType.number),
        const SizedBox(height: 16),
        _checkbox('Negotiable', _negotiable, (v) => setState(() => _negotiable = v)),
        const SizedBox(height: 16),
        _dropdown('Availability', _availabilityStatus, _commercial.availabilityStatuses, (v) => setState(() => _availabilityStatus = v)),
        const SizedBox(height: 8),
        Text(
          l10n.availabilityMarketing,
          style: TextStyle(color: Colors.black54),
        ),
      ],
    );
  }

  Widget _studentRoomsStep() {
    final fields = _studentRoomFields;
    if (!_isStudent || fields.isEmpty) {
      return AppNotice(message: l10n.studentNotice, type: NoticeType.info);
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          l10n.addRoomsNotice,
          style: TextStyle(color: Colors.black54),
        ),
        const SizedBox(height: 16),
        ..._rooms.asMap().entries.map((entry) => _roomCard(entry.key, entry.value)),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          onPressed: _submitting ? null : _addRoom,
          icon: const Icon(Icons.add),
          label: Text(l10n.addRoom),
        ),
      ],
    );
  }

  void _addRoom() {
    setState(() => _rooms.add(_RoomDraft()));
  }

  Widget _roomCard(int index, _RoomDraft room) {
    final fields = _studentRoomFields;
    return AppCard(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(l10n.roomN((index + 1).toString()), style: const TextStyle(fontWeight: FontWeight.w700)),
              const Spacer(),
              IconButton(
                icon: const Icon(Icons.delete_outline, size: 20),
                onPressed: _submitting ? null : () => setState(() { room.dispose(); _rooms.removeAt(index); }),
              ),
            ],
          ),
          AppTextField(controller: room.roomNumberController, label: l10n.roomNumber),
          const SizedBox(height: 12),
          AppTextField(controller: room.blockController, label: l10n.block),
          const SizedBox(height: 12),
          _dropdown('Occupancy', room.occupancyType, _student.roomOccupancyTypes, (v) => setState(() => room.occupancyType = v ?? 'single')),
          const SizedBox(height: 12),
          _numberField('Maximum occupancy', room.maxOccupancyController),
          const SizedBox(height: 12),
          _numberField('Total beds', room.totalBedsController),
          if (fields.contains('size')) ...[
            const SizedBox(height: 12),
            AppTextField(controller: room.sizeController, label: l10n.roomSize, keyboardType: TextInputType.number),
          ],
          if (fields.contains('floorOrBlock')) ...[
            const SizedBox(height: 12),
            AppTextField(controller: room.floorController, label: l10n.floor, keyboardType: TextInputType.number),
          ],
          const SizedBox(height: 12),
          _numberField('Occupied beds', room.occupiedBedsController),
          const SizedBox(height: 12),
          _numberField('Reserved beds', room.reservedBedsController),
          const SizedBox(height: 12),
          AppTextField(controller: room.priceController, label: l10n.pricePerUnit, keyboardType: TextInputType.number),
          const SizedBox(height: 12),
          _dropdown('Price unit', room.priceUnit, _student.priceUnits, (v) => setState(() => room.priceUnit = v ?? 'per_room')),
          const SizedBox(height: 12),
          _dropdown('Price frequency', room.priceFrequency, _student.priceFrequencies, (v) => setState(() => room.priceFrequency = v ?? 'monthly')),
        ],
      ),
    );
  }

  Widget _studentFacilitiesStep() {
    final facilities = _student.facilities;
    if (facilities.isEmpty) {
      return AppNotice(message: l10n.facilitiesLoading, type: NoticeType.info);
    }
    final groups = <String, List<StudentFacility>>{};
    for (final f in facilities) {
      groups.putIfAbsent(f.group, () => []).add(f);
    }
    final children = <Widget>[];
    groups.forEach((group, items) {
      children.add(Text(group.toUpperCase(), style: AppTypography.labelSmall.copyWith(fontWeight: FontWeight.w800)));
      children.add(const SizedBox(height: 8));
      for (final f in items) {
        children.add(CheckboxListTile(
          dense: true,
          contentPadding: EdgeInsets.zero,
          title: Text(f.label),
          value: _studentFacilities.contains(f.key),
          onChanged: (v) => setState(() {
            if (v == true) {
              _studentFacilities.add(f.key);
            } else {
              _studentFacilities.remove(f.key);
            }
          }),
        ));
      }
      children.add(const SizedBox(height: 8));
    });
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: children);
  }

  Widget _studentRulesStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        AppTextField(controller: _curfewController, label: l10n.curfew),
        const SizedBox(height: 16),
        AppTextField(controller: _quietHoursController, label: l10n.quietHours),
        const SizedBox(height: 16),
        AppTextField(controller: _sharedFacilityRulesController, label: l10n.sharedFacilityRules, maxLines: 2),
        const SizedBox(height: 16),
        AppTextField(controller: _cleaningController, label: l10n.cleaningArrangements),
        const SizedBox(height: 16),
        AppTextField(controller: _laundryController, label: l10n.laundryArrangements),
        const SizedBox(height: 16),
        AppTextField(controller: _mealController, label: l10n.mealArrangements),
        const SizedBox(height: 16),
        AppTextField(controller: _studentInternetController, label: l10n.internetArrangements),
        const SizedBox(height: 16),
        AppTextField(controller: _studentWaterBillingController, label: l10n.waterBilling),
        const SizedBox(height: 16),
        AppTextField(controller: _studentElectricityBillingController, label: l10n.electricityBilling),
        const SizedBox(height: 16),
        AppTextField(controller: _securityController, label: l10n.securityArrangements),
        const SizedBox(height: 16),
        AppTextField(controller: _studentOtherRulesController, label: l10n.additionalInstructions, maxLines: 2),
        const SizedBox(height: 8),
        Text(
          l10n.advertisedRulesTenancy,
          style: TextStyle(color: Colors.black54),
        ),
      ],
    );
  }

  Widget _studentPricingStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        AppTextField(
          controller: _advertisedPriceController,
          label: l10n.advertisedPrice,
          hintText: l10n.priceHint12000,
          keyboardType: TextInputType.number,
          validator: (v) {
            if (v != null && v.trim().isNotEmpty && double.tryParse(v.trim()) == null) return l10n.enterValidAmount;
            return null;
          },
        ),
        const SizedBox(height: 16),
        _dropdown('Price unit', _studentPriceUnit, _student.priceUnits, (v) => setState(() => _studentPriceUnit = v)),
        const SizedBox(height: 16),
        _dropdown('Price frequency', _studentPriceFrequency, _student.priceFrequencies, (v) => setState(() => _studentPriceFrequency = v)),
        const SizedBox(height: 16),
        _dropdown('Availability', _studentAvailability, _student.availabilityStatuses, (v) => setState(() => _studentAvailability = v)),
        const SizedBox(height: 8),
        Text(
          l10n.priceUnitNotice,
          style: TextStyle(color: Colors.black54),
        ),
      ],
    );
  }

  Widget _shortStayCapacityStep() {
    final fields = _ssFields;
    if (!_isShortStay || fields.isEmpty) {
      return AppNotice(message: l10n.shortStayNotice, type: NoticeType.info);
    }
    final children = <Widget>[];
    void add(Widget w) {
      children.add(w);
      children.add(const SizedBox(height: 16));
    }

    if (fields.contains('bedrooms')) add(_numberField('Bedrooms', _bedroomsController));
    if (fields.contains('bathrooms')) add(_numberField('Bathrooms', _bathroomsController));
    if (fields.contains('beds')) add(_numberField('Number of beds', _ssBedsController));
    if (fields.contains('maxGuests')) add(_numberField('Maximum guests', _ssMaxGuestsController));
    if (fields.contains('minGuests')) add(_numberField('Minimum guests (optional)', _ssMinGuestsController));
    if (fields.contains('maxChildren')) add(_numberField('Maximum children (optional)', _ssMaxChildrenController));
    if (fields.contains('hasLivingRoom')) add(_checkbox(l10n.livingRoom, _ssHasLivingRoom, (v) => setState(() => _ssHasLivingRoom = v)));
    if (fields.contains('hasDiningArea')) add(_checkbox(l10n.diningArea, _ssHasDiningArea, (v) => setState(() => _ssHasDiningArea = v)));
    if (fields.contains('kitchenType')) {
      add(_dropdown(l10n.kitchenType, _ssKitchenType, _shortStay.kitchenTypes, (v) => setState(() => _ssKitchenType = v)));
    }
    if (fields.contains('privateFacilities')) add(_checkbox('Private facilities (not shared)', _ssPrivateFacilities, (v) => setState(() => _ssPrivateFacilities = v)));
    if (fields.contains('floorOrBuilding')) add(AppTextField(controller: _ssFloorController, label: l10n.floorBuilding));
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: children);
  }

  Widget _shortStayAmenitiesStep() {
    final facilities = _shortStay.facilities;
    final children = <Widget>[];
    if (facilities.isNotEmpty) {
      final groups = <String, List<ShortStayFacility>>{};
      for (final f in facilities) {
        groups.putIfAbsent(f.group, () => []).add(f);
      }
      groups.forEach((group, items) {
        children.add(Text(group.toUpperCase(), style: AppTypography.labelSmall.copyWith(fontWeight: FontWeight.w800)));
        children.add(const SizedBox(height: 8));
        for (final f in items) {
          children.add(CheckboxListTile(
            dense: true,
            contentPadding: EdgeInsets.zero,
            title: Text(f.label),
            value: _ssFacilities.contains(f.key),
            onChanged: (v) => setState(() {
              if (v == true) {
                _ssFacilities.add(f.key);
              } else {
                _ssFacilities.remove(f.key);
              }
            }),
          ));
        }
        children.add(const SizedBox(height: 8));
      });
    } else {
      children.add(AppNotice(message: l10n.amenitiesLoading, type: NoticeType.info));
    }
    final suitability = _shortStay.guestSuitability;
    if (suitability.isNotEmpty) {
      children.add(const SizedBox(height: 8));
      children.add(Text(l10n.suitableFor, style: AppTypography.titleMedium.copyWith(fontWeight: FontWeight.w800)));
      children.add(const SizedBox(height: 8));
      for (final s in suitability) {
        children.add(CheckboxListTile(
          dense: true,
          contentPadding: EdgeInsets.zero,
          title: Text(s.label),
          value: _ssSuitableFor.contains(s.key),
          onChanged: (v) => setState(() {
            if (v == true) {
              _ssSuitableFor.add(s.key);
            } else {
              _ssSuitableFor.remove(s.key);
            }
          }),
        ));
      }
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: children);
  }

  Widget _shortStayServicesStep() {
    final services = _shortStay.serviceKeys;
    final inclusions = _shortStay.serviceInclusions;
    final children = <Widget>[];
    if (services.isNotEmpty && inclusions.isNotEmpty) {
      children.add(Text(l10n.servicesInclusions, style: AppTypography.titleMedium.copyWith(fontWeight: FontWeight.w800)));
      children.add(const SizedBox(height: 8));
      for (final s in services) {
        children.add(Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Row(
            children: [
              Expanded(child: Text(s.label)),
              DropdownButton<String>(
                value: _ssServices[s.key],
                hint: Text(l10n.notSet),
                items: inclusions
                    .map((i) => DropdownMenuItem(value: i.key, child: Text(i.label)))
                    .toList(),
                onChanged: (v) => setState(() {
                  if (v == null) {
                    _ssServices.remove(s.key);
                  } else {
                    _ssServices[s.key] = v;
                  }
                }),
              ),
            ],
          ),
        ));
      }
      children.add(const SizedBox(height: 8));
    }
    children.add(Text(l10n.guestRules, style: AppTypography.titleMedium.copyWith(fontWeight: FontWeight.w800)));
    children.add(const SizedBox(height: 8));
    void add(Widget w) {
      children.add(w);
      children.add(const SizedBox(height: 16));
    }

    add(AppTextField(controller: _ssCheckInController, label: l10n.checkInTimeFull, hintText: l10n.checkInHint));
    add(AppTextField(controller: _ssCheckOutController, label: l10n.checkOutTimeFull, hintText: l10n.checkOutHint));
    add(_numberField('Minimum stay (nights, optional)', _minStayController));
    add(_numberField('Maximum stay (nights, optional)', _maxStayController));
    add(AppTextField(controller: _visitorPolicyController, label: l10n.visitorPolicy));
    add(AppTextField(controller: _ssSmokingController, label: l10n.smokingPolicy));
    add(AppTextField(controller: _ssPetsController, label: l10n.petsPolicy));
    add(AppTextField(controller: _ssPartyController, label: l10n.partyPolicy));
    add(AppTextField(controller: _ssQuietController, label: l10n.quietHours));
    add(_dropdown(l10n.cancellationPolicy, _ssCancellation, _shortStay.cancellationPolicies, (v) => setState(() => _ssCancellation = v)));
    add(AppTextField(controller: _ssAdditionalGuestController, label: l10n.additionalGuestPolicy));
    add(AppTextField(controller: _cleaningController, label: l10n.cleaningArrangements));
    children.add(Text(
      l10n.advertisedRulesBooking,
      style: TextStyle(color: Colors.black54),
    ));
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: children);
  }

  Widget _shortStayPricingStep() {
    final children = <Widget>[
      AppTextField(
        controller: _advertisedPriceController,
        label: l10n.advertisedPrice,
        hintText: l10n.priceHint8500,
        keyboardType: TextInputType.number,
        validator: (v) {
          if (v != null && v.trim().isNotEmpty && double.tryParse(v.trim()) == null) return l10n.enterValidAmount;
          return null;
        },
      ),
      const SizedBox(height: 16),
      _dropdown('Price unit', _ssPriceUnit, _shortStay.priceUnits, (v) => setState(() => _ssPriceUnit = v)),
      const SizedBox(height: 16),
      _dropdown('Price frequency', _ssPriceFrequency, _shortStay.priceFrequencies, (v) => setState(() => _ssPriceFrequency = v)),
      const SizedBox(height: 16),
      AppTextField(controller: _ssWeekendRateController, label: l10n.weekendRate, keyboardType: TextInputType.number),
      const SizedBox(height: 16),
      AppTextField(controller: _ssSeasonalRateController, label: l10n.seasonalRate, keyboardType: TextInputType.number),
      const SizedBox(height: 16),
      AppTextField(controller: _ssCleaningFeeController, label: l10n.cleaningFee, keyboardType: TextInputType.number),
      const SizedBox(height: 16),
      AppTextField(controller: _ssServiceFeeController, label: l10n.serviceFee, keyboardType: TextInputType.number),
      const SizedBox(height: 16),
      AppTextField(controller: _ssExtraGuestController, label: l10n.extraGuestCharge, keyboardType: TextInputType.number),
      const SizedBox(height: 16),
      AppTextField(controller: _ssDepositController, label: l10n.securityDeposit, keyboardType: TextInputType.number),
      const SizedBox(height: 8),
      _checkbox(l10n.listedChargesIncluded, _ssChargesIncluded, (v) => setState(() => _ssChargesIncluded = v)),
      const SizedBox(height: 16),
      _dropdown('Availability', _ssAvailabilityStatus, _shortStay.availabilityStatuses, (v) => setState(() => _ssAvailabilityStatus = v)),
      const SizedBox(height: 8),
      Text(
        l10n.availabilityMarketingBooking,
        style: TextStyle(color: Colors.black54),
      ),
      const SizedBox(height: 16),
      Text(l10n.advertisedAvailability, style: AppTypography.titleMedium.copyWith(fontWeight: FontWeight.w800)),
      const SizedBox(height: 8),
      ..._ssAvailability.asMap().entries.map((entry) => _availabilityCard(entry.key, entry.value)),
      OutlinedButton.icon(
        onPressed: _submitting ? null : () => setState(() => _ssAvailability.add(_AvailabilityDraft())),
        icon: const Icon(Icons.add),
        label: Text(l10n.addAvailability),
      ),
    ];
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: children);
  }

  Widget _availabilityCard(int index, _AvailabilityDraft a) {
    return AppCard(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(l10n.periodN((index + 1).toString()), style: const TextStyle(fontWeight: FontWeight.w700)),
              const Spacer(),
              IconButton(
                icon: const Icon(Icons.delete_outline, size: 20),
                onPressed: _submitting ? null : () => setState(() { a.dispose(); _ssAvailability.removeAt(index); }),
              ),
            ],
          ),
          AppTextField(controller: a.startController, label: l10n.startDateLabel, hintText: l10n.startDateHint),
          const SizedBox(height: 12),
          AppTextField(controller: a.endController, label: l10n.endDateLabel, hintText: l10n.endDateHint),
          const SizedBox(height: 12),
          _dropdown('Status', a.status, _shortStay.availabilityStatuses, (v) => setState(() => a.status = v ?? 'available')),
          const SizedBox(height: 12),
          AppTextField(controller: a.noteController, label: l10n.note),
        ],
      ),
    );
  }

  Widget _checkbox(String label, bool value, ValueChanged<bool> onChanged) {
    return CheckboxListTile(
      dense: true,
      contentPadding: EdgeInsets.zero,
      title: Text(label),
      value: value,
      onChanged: (v) => onChanged(v ?? false),
    );
  }

  Widget _locationStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(l10n.propertyLocation, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
        const SizedBox(height: 8),
        Text(
          l10n.captureLocationNotice,
          style: TextStyle(color: Colors.black54),
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _submitting ? null : _useCurrentLocation,
                icon: const Icon(Icons.my_location),
                label: Text(l10n.selectLocation),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _submitting ? null : _pickMapLocation,
                icon: const Icon(Icons.map),
                label: Text(l10n.pickOnMap),
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        if (_latitude != null) ...[
          AppCard(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(l10n.savedCoordinates, style: TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                Text('${_latitude!.toStringAsFixed(6)}, ${_longitude!.toStringAsFixed(6)}'),
                if (_formattedAddress != null) ...[const SizedBox(height: 6), Text(_formattedAddress!)],
              ],
            ),
          ),
        ] else
          Card(
            child: Padding(
              padding: EdgeInsets.all(24),
              child: Center(child: Text(l10n.noLocation)),
            ),
          ),
      ],
    );
  }

  Future<void> _useCurrentLocation() async {
    final result = await Navigator.of(context).push<LatLng>(
      MaterialPageRoute(builder: (context) => const PropertyLocationPickerPage()),
    );
    if (result != null && mounted) {
      setState(() {
        _latitude = result.latitude;
        _longitude = result.longitude;
      });
    }
  }

  Future<void> _pickMapLocation() => _useCurrentLocation();

  Widget _mediaStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(l10n.photosVideo, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
        const SizedBox(height: 8),
        Text(
          l10n.mediaNotice,
          style: TextStyle(color: Colors.black54),
        ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            ..._pickedImages.asMap().entries.map((entry) {
              final index = entry.key;
              final file = entry.value;
              return Stack(
                children: [
                  Image.file(file, width: 88, height: 88, fit: BoxFit.cover),
                  Positioned(
                    right: 0,
                    top: 0,
                    child: IconButton(
                      icon: const Icon(Icons.close, color: Colors.white),
                      constraints: const BoxConstraints(),
                      padding: EdgeInsets.zero,
                      onPressed: () => setState(() => _pickedImages.removeAt(index)),
                    ),
                  ),
                ],
              );
            }),
            if (_pickedVideo != null)
              Stack(
                children: [
                  Container(
                    width: 120,
                    height: 88,
                    color: Colors.grey[800],
                    child: const Center(child: Icon(Icons.videocam, color: Colors.white)),
                  ),
                  Positioned(
                    right: 0,
                    top: 0,
                    child: IconButton(
                      icon: const Icon(Icons.close, color: Colors.white),
                      constraints: const BoxConstraints(),
                      padding: EdgeInsets.zero,
                      onPressed: () => setState(() => _pickedVideo = null),
                    ),
                  ),
                ],
              ),
          ],
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _submitting ? null : _pickImages,
                icon: const Icon(Icons.add_photo_alternate),
                label: Text(l10n.addImages),
              ),
            ),
            const SizedBox(width: 8),
            if (_pickedVideo == null)
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: _submitting ? null : _pickVideo,
                  icon: const Icon(Icons.videocam),
                  label: Text(l10n.addVideo),
                ),
              ),
          ],
        ),
      ],
    );
  }

  Widget _reviewStep() {
    final d = _isStudent
        ? _buildStudentDetails()
        : _isCommercial
            ? _buildCommercialDetails()
            : _isShortStay
                ? _buildShortStayDetails()
                : _buildResidentialDetails();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _ReviewRow(label: l10n.summaryTitle, value: _titleController.text),
        const SizedBox(height: 10),
        if (_classification.marketCategory != null) ...[
          _ReviewRow(label: l10n.summaryCategory, value: _classification.marketCategory!),
          const SizedBox(height: 10),
        ],
        if (_classification.propertyTypeKey != null) ...[
          _ReviewRow(label: l10n.summaryPropertyType, value: _classification.propertyTypeKey!),
          const SizedBox(height: 10),
        ],
        if (_classification.listingIntent != null) ...[
          _ReviewRow(label: l10n.summaryIntent, value: _classification.listingIntent!),
          const SizedBox(height: 10),
        ],
        _ReviewRow(label: l10n.summaryAddress, value: _addressController.text),
        const SizedBox(height: 10),
        _ReviewRow(label: l10n.cityLabel, value: _cityController.text),
        const SizedBox(height: 10),
        _ReviewRow(label: l10n.countyLabel, value: _countyController.text),
        if (d['bedrooms'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryBedrooms, value: '${d['bedrooms']}')],
        if (d['bathrooms'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryBathrooms, value: '${d['bathrooms']}')],
        if (d['amenities'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryAmenities, value: l10n.selectedCount((d['amenities'] as List).length))],
        if (d['floorArea'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryFloorArea, value: '${d['floorArea']} ${d['sizeUnit'] ?? 'sqm'}')],
        if (d['officeRooms'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryOfficeRooms, value: '${d['officeRooms']}')],
        if (d['facilities'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryFacilities, value: l10n.selectedCount((d['facilities'] as List).length))],
        if (d['permittedUses'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryPermittedUse, value: l10n.selectedCount((d['permittedUses'] as List).length))],
        if (d['advertisedPrice'] != null) ...[
          const SizedBox(height: 10),
          _ReviewRow(label: l10n.summaryAdvertisedPrice, value: '${d['advertisedPrice']} ${d['currency'] ?? 'KES'} (${d['priceFrequency'] ?? 'monthly'})'),
        ],
        if (d['availabilityStatus'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryAvailability, value: '${d['availabilityStatus']}')],
        if (_isStudent && d['name'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryHostel, value: '${d['name']}')],
        if (_isStudent && _rooms.isNotEmpty) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryRooms, value: '${_rooms.length}')],
        if (_isStudent && d['institutionName'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryInstitution, value: '${d['institutionName']}')],
        if (_isStudent && d['facilities'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryFacilities, value: l10n.selectedCount((d['facilities'] as List).length))],
        if (_isShortStay && d['name'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryAccommodation, value: '${d['name']}')],
        if (_isShortStay && d['maxGuests'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryMaxGuests, value: '${d['maxGuests']}')],
        if (_isShortStay && d['facilities'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryAmenities, value: l10n.selectedCount((d['facilities'] as List).length))],
        if (_isShortStay && d['services'] != null) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryServices, value: l10n.declaredCount((d['services'] as Map).length))],
        if (_isShortStay && _ssAvailability.isNotEmpty) ...[const SizedBox(height: 10), _ReviewRow(label: l10n.summaryAvailabilityPeriods, value: '${_ssAvailability.length}')],
        const SizedBox(height: 10),
        _ReviewRow(label: l10n.summaryLocation, value: _latitude != null ? '${_latitude!.toStringAsFixed(6)}, ${_longitude!.toStringAsFixed(6)}' : l10n.notSet),
        const SizedBox(height: 10),
        _ReviewRow(label: l10n.summaryImages, value: '${_pickedImages.length}'),
        const SizedBox(height: 10),
        _ReviewRow(label: l10n.summaryVideo, value: _pickedVideo != null ? '1' : l10n.none),
      ],
    );
  }

  Widget _buildActionBar(PropertyNotifier notifier, {required bool isLoading, String? error}) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Theme.of(context).scaffoldBackgroundColor,
        border: Border(top: BorderSide(color: Theme.of(context).colorScheme.outlineVariant)),
      ),
      child: Row(
        children: [
          if (_step > 0)
            TextButton(onPressed: _submitting ? null : _prevStep, child: Text(l10n.back)),
          const Spacer(),
          if (error != null)
            TextButton(onPressed: notifier.clearError, child: Text(l10n.dismissError)),
          if (!_isLastStep)
            Expanded(
              child: PrimaryButton(label: l10n.next, isLoading: _submitting, onPressed: _submitting ? null : _nextStep),
            )
          else
            Expanded(
              child: PrimaryButton(
                label: _isEditing ? l10n.saveChanges : l10n.createProperty,
                isLoading: _submitting || isLoading,
                onPressed: _submitting || isLoading ? null : _submit,
              ),
            ),
        ],
      ),
    );
  }
}

class _ReviewRow extends StatelessWidget {
  const _ReviewRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 110,
          child: Text(label, style: const TextStyle(fontWeight: FontWeight.w600, color: Colors.black54)),
        ),
        Expanded(child: Text(value)),
      ],
    );
  }
}

/// Mutable draft of a student room configured in the wizard (Task 15.4).
class _RoomDraft {
  final roomNumberController = TextEditingController();
  final blockController = TextEditingController();
  final floorController = TextEditingController();
  final sizeController = TextEditingController();
  final maxOccupancyController = TextEditingController();
  final totalBedsController = TextEditingController();
  final occupiedBedsController = TextEditingController();
  final reservedBedsController = TextEditingController();
  final priceController = TextEditingController();

  String occupancyType = 'single';
  String priceUnit = 'per_room';
  String priceFrequency = 'monthly';

  void dispose() {
    roomNumberController.dispose();
    blockController.dispose();
    floorController.dispose();
    sizeController.dispose();
    maxOccupancyController.dispose();
    totalBedsController.dispose();
    occupiedBedsController.dispose();
    reservedBedsController.dispose();
    priceController.dispose();
  }
}

/// Mutable draft of an advertised short-stay availability period (Task 15.5).
/// Marketing availability only — never a confirmed booking.
class _AvailabilityDraft {
  final startController = TextEditingController();
  final endController = TextEditingController();
  final noteController = TextEditingController();

  String status = 'available';

  void dispose() {
    startController.dispose();
    endController.dispose();
    noteController.dispose();
  }
}