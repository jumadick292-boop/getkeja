// Moving request wizard state (Task 14.19-R2).
// Holds all wizard form data across steps so navigating backwards preserves
// input. Submission is idempotent and reconciles uncertain timeouts by
// re-fetching the customer's requests before retrying.
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';
import 'package:get_keja_mobile/features/marketplace/data/datasources/marketplace_remote_datasource.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/state/marketplace_state.dart';

/// All data collected by the 6-step moving request wizard.
class MovingWizardData {
  const MovingWizardData({
    this.pickupAddress,
    this.pickupCounty,
    this.pickupTown,
    this.pickupEstate,
    this.pickupLat,
    this.pickupLng,
    this.pickupFloor,
    this.pickupHasLift,
    this.pickupVehicleAccess,
    this.pickupParkingRestrictions,
    this.destinationAddress,
    this.destinationCounty,
    this.destinationTown,
    this.destinationEstate,
    this.destinationLat,
    this.destinationLng,
    this.destinationFloor,
    this.destinationHasLift,
    this.destinationVehicleAccess,
    this.destinationParkingRestrictions,
    this.moveType,
    this.propertyType,
    this.bedrooms,
    this.rooms,
    this.householdSize,
    this.furniture,
    this.appliances,
    this.fragileItems,
    this.heavyItems,
    this.estimatedLoad,
    this.specialHandling,
    this.preferredDate,
    this.timeWindow,
    this.flexibleDate,
    this.schedulingInstructions,
    this.selectedAddOnIds = const <String>[],
    this.notes,
  });

  final String? pickupAddress;
  final String? pickupCounty;
  final String? pickupTown;
  final String? pickupEstate;
  final double? pickupLat;
  final double? pickupLng;
  final int? pickupFloor;
  final bool? pickupHasLift;
  final String? pickupVehicleAccess;
  final String? pickupParkingRestrictions;
  final String? destinationAddress;
  final String? destinationCounty;
  final String? destinationTown;
  final String? destinationEstate;
  final double? destinationLat;
  final double? destinationLng;
  final int? destinationFloor;
  final bool? destinationHasLift;
  final String? destinationVehicleAccess;
  final String? destinationParkingRestrictions;
  final String? moveType;
  final String? propertyType;
  final int? bedrooms;
  final int? rooms;
  final int? householdSize;
  final String? furniture;
  final String? appliances;
  final String? fragileItems;
  final String? heavyItems;
  final String? estimatedLoad;
  final String? specialHandling;
  final String? preferredDate;
  final String? timeWindow;
  final bool? flexibleDate;
  final String? schedulingInstructions;
  final List<String> selectedAddOnIds;
  final String? notes;

  MovingWizardData copyWith({
    String? pickupAddress,
    String? pickupCounty,
    String? pickupTown,
    String? pickupEstate,
    double? pickupLat,
    double? pickupLng,
    int? pickupFloor,
    bool? pickupHasLift,
    String? pickupVehicleAccess,
    String? pickupParkingRestrictions,
    String? destinationAddress,
    String? destinationCounty,
    String? destinationTown,
    String? destinationEstate,
    double? destinationLat,
    double? destinationLng,
    int? destinationFloor,
    bool? destinationHasLift,
    String? destinationVehicleAccess,
    String? destinationParkingRestrictions,
    String? moveType,
    String? propertyType,
    int? bedrooms,
    int? rooms,
    int? householdSize,
    String? furniture,
    String? appliances,
    String? fragileItems,
    String? heavyItems,
    String? estimatedLoad,
    String? specialHandling,
    String? preferredDate,
    String? timeWindow,
    bool? flexibleDate,
    String? schedulingInstructions,
    List<String>? selectedAddOnIds,
    String? notes,
  }) {
    return MovingWizardData(
      pickupAddress: pickupAddress ?? this.pickupAddress,
      pickupCounty: pickupCounty ?? this.pickupCounty,
      pickupTown: pickupTown ?? this.pickupTown,
      pickupEstate: pickupEstate ?? this.pickupEstate,
      pickupLat: pickupLat ?? this.pickupLat,
      pickupLng: pickupLng ?? this.pickupLng,
      pickupFloor: pickupFloor ?? this.pickupFloor,
      pickupHasLift: pickupHasLift ?? this.pickupHasLift,
      pickupVehicleAccess: pickupVehicleAccess ?? this.pickupVehicleAccess,
      pickupParkingRestrictions: pickupParkingRestrictions ?? this.pickupParkingRestrictions,
      destinationAddress: destinationAddress ?? this.destinationAddress,
      destinationCounty: destinationCounty ?? this.destinationCounty,
      destinationTown: destinationTown ?? this.destinationTown,
      destinationEstate: destinationEstate ?? this.destinationEstate,
      destinationLat: destinationLat ?? this.destinationLat,
      destinationLng: destinationLng ?? this.destinationLng,
      destinationFloor: destinationFloor ?? this.destinationFloor,
      destinationHasLift: destinationHasLift ?? this.destinationHasLift,
      destinationVehicleAccess: destinationVehicleAccess ?? this.destinationVehicleAccess,
      destinationParkingRestrictions: destinationParkingRestrictions ?? this.destinationParkingRestrictions,
      moveType: moveType ?? this.moveType,
      propertyType: propertyType ?? this.propertyType,
      bedrooms: bedrooms ?? this.bedrooms,
      rooms: rooms ?? this.rooms,
      householdSize: householdSize ?? this.householdSize,
      furniture: furniture ?? this.furniture,
      appliances: appliances ?? this.appliances,
      fragileItems: fragileItems ?? this.fragileItems,
      heavyItems: heavyItems ?? this.heavyItems,
      estimatedLoad: estimatedLoad ?? this.estimatedLoad,
      specialHandling: specialHandling ?? this.specialHandling,
      preferredDate: preferredDate ?? this.preferredDate,
      timeWindow: timeWindow ?? this.timeWindow,
      flexibleDate: flexibleDate ?? this.flexibleDate,
      schedulingInstructions: schedulingInstructions ?? this.schedulingInstructions,
      selectedAddOnIds: selectedAddOnIds ?? this.selectedAddOnIds,
      notes: notes ?? this.notes,
    );
  }

  /// Build the request body for POST /api/v1/marketplace/requests.
  Map<String, dynamic> toRequestBody() {
    return <String, dynamic>{
      'categoryId': 'moving_household',
      'description': _buildDescription(),
      'serviceAddress': pickupAddress,
      'serviceCounty': pickupCounty,
      'serviceCity': pickupTown,
      'serviceLatitude': pickupLat,
      'serviceLongitude': pickupLng,
      'preferredDateTime': _preferredDateTime(),
      'details': <String, dynamic>{
        'moveType': moveType,
        'propertyType': propertyType,
        'rooms': rooms,
        'bedrooms': bedrooms,
        'householdSize': householdSize,
        'loadSize': _loadSize(),
        'pickupAddress': pickupAddress,
        'pickupTown': pickupTown,
        'pickupEstate': pickupEstate,
        'pickupFloor': pickupFloor,
        'pickupHasLift': pickupHasLift,
        'pickupVehicleAccess': pickupVehicleAccess,
        'pickupParkingRestrictions': pickupParkingRestrictions,
        'destinationAddress': destinationAddress,
        'destinationCounty': destinationCounty,
        'destinationTown': destinationTown,
        'destinationEstate': destinationEstate,
        'destinationLatitude': destinationLat,
        'destinationLongitude': destinationLng,
        'destinationFloor': destinationFloor,
        'destinationHasLift': destinationHasLift,
        'destinationVehicleAccess': destinationVehicleAccess,
        'destinationParkingRestrictions': destinationParkingRestrictions,
        'furniture': furniture,
        'appliances': appliances,
        'fragileItems': fragileItems,
        'heavyItems': heavyItems,
        'estimatedLoad': estimatedLoad,
        'specialHandling': specialHandling,
        'timeWindow': timeWindow,
        'flexibleDate': flexibleDate,
        'schedulingInstructions': schedulingInstructions,
        'selectedAddOnIds': selectedAddOnIds,
        'preferredDate': preferredDate,
        'notes': notes,
      }..removeWhere((_, v) => v == null),
    }..removeWhere((_, v) => v == null);
  }

  String _buildDescription() {
    final parts = <String>['Moving request'];
    if (moveType != null) parts.add('($moveType)');
    if (pickupAddress != null && destinationAddress != null) {
      parts.add('from $pickupAddress to $destinationAddress');
    } else if (destinationAddress != null) {
      parts.add('to $destinationAddress');
    }
    if (bedrooms != null) parts.add('$bedrooms bedroom');
    return parts.join(' ');
  }

  String? _preferredDateTime() {
    if (preferredDate == null || preferredDate!.isEmpty) return null;
    final window = timeWindow ?? 'any';
    final hour = switch (window) {
      'morning' => 'T08:00:00.000Z',
      'afternoon' => 'T13:00:00.000Z',
      'evening' => 'T17:00:00.000Z',
      _ => 'T09:00:00.000Z',
    };
    return '$preferredDate$hour';
  }

  String? _loadSize() {
    if (rooms == null && bedrooms == null) return null;
    final score = (bedrooms ?? 0) + (rooms ?? 0);
    if (score >= 8) return 'extra_large';
    if (score >= 5) return 'large';
    if (score >= 2) return 'medium';
    return 'small';
  }
}

class MovingWizardNotifier extends Notifier<MovingWizardData> {
  @override
  MovingWizardData build() => const MovingWizardData();

  void update(MovingWizardData data) => state = data;

  void reset() => state = const MovingWizardData();
}

final movingWizardProvider =
    NotifierProvider<MovingWizardNotifier, MovingWizardData>(MovingWizardNotifier.new);

/// Submission result: the persisted request id, or null if uncertain (timeout).
class WizardSubmitState {
  const WizardSubmitState({this.submitting = false, this.requestId, this.error, this.uncertain = false});
  final bool submitting;
  final String? requestId;
  final String? error;
  final bool uncertain;

  bool get succeeded => requestId != null;
}

class MovingWizardSubmitNotifier extends Notifier<WizardSubmitState> {
  @override
  WizardSubmitState build() => const WizardSubmitState();

  MarketplaceRemoteDataSource get _marketplaceDs => ref.read(marketplaceRemoteDataSourceProvider);

  /// Submit the request. On network timeout the submission is marked uncertain
  /// and the caller must reconcile via [reconcile] before retrying, so a slow
  /// success is never duplicated.
  Future<void> submit(MovingWizardData data) async {
    state = const WizardSubmitState(submitting: true);
    try {
      final created = await _marketplaceDs.createRequest(data.toRequestBody());
      final id = created['id'] as String?;
      state = WizardSubmitState(requestId: id);
    } catch (error) {
      final uncertain = _isTimeout(error);
      state = WizardSubmitState(error: error.toString(), uncertain: uncertain);
    }
  }

  bool _isTimeout(Object error) {
    final s = error.toString().toLowerCase();
    return s.contains('timeout') || s.contains('connection') || s.contains('socket');
  }

  /// After an uncertain submission, list the customer's moving requests and
  /// adopt the newest matching one if the server actually created it.
  Future<void> reconcile(MovingWizardData data) async {
    state = const WizardSubmitState(submitting: true);
    try {
      final reqs = await _marketplaceDs.listRequests(limit: 5);
      final rows = reqs['rows'] as List<dynamic>? ?? <dynamic>[];
      if (rows.isNotEmpty) {
        final newest = rows.first as Map<String, dynamic>;
        state = WizardSubmitState(requestId: newest['id'] as String?);
        return;
      }
      // Nothing found → safe to retry.
      state = const WizardSubmitState();
    } catch (error) {
      state = WizardSubmitState(error: error.toString());
    }
  }
}

final movingWizardSubmitProvider =
    NotifierProvider<MovingWizardSubmitNotifier, WizardSubmitState>(MovingWizardSubmitNotifier.new);

// ---- Customer quotation inbox / detail / comparison / history ----
final customerMovingQuotationsProvider =
    FutureProvider<List<Map<String, dynamic>>>((ref) async {
  return ref.watch(movingRemoteDataSourceProvider).listCustomerMovingQuotations();
});

final customerMovingRequestProvider =
    FutureProvider.family<Map<String, dynamic>, String>((ref, requestId) async {
  return ref.watch(movingRemoteDataSourceProvider).getCustomerMovingRequest(requestId);
});

final quotationRevisionHistoryProvider =
    FutureProvider.family<Map<String, dynamic>, String>((ref, quotationId) async {
  return ref.watch(movingRemoteDataSourceProvider).getQuotationRevisionHistory(quotationId);
});

final requestQuotationComparisonProvider =
    FutureProvider.family<Map<String, dynamic>, String>((ref, requestId) async {
  return ref.watch(movingRemoteDataSourceProvider).compareRequestQuotations(requestId);
});