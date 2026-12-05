// Utilities remote data source (Task 14.7.1).
import 'package:dio/dio.dart';
import 'package:get_keja_mobile/core/api/api_client.dart' show ApiConfig;
import 'package:get_keja_mobile/features/utilities/data/models/utility_models.dart';

class UtilitiesRemoteDataSource {
  UtilitiesRemoteDataSource(this._dio);
  final Dio _dio;
  String get _base => '${ApiConfig.baseUrl}/api/v1/rms/utilities';

  List<T> _list<T>(dynamic data, T Function(Map<String, dynamic>) fromJson) {
    if (data is! List) return <T>[];
    return data.whereType<Map<String, dynamic>>().map(fromJson).toList(growable: false);
  }

  Map<String, dynamic> _unwrap(dynamic data) =>
      data is Map<String, dynamic> ? data : <String, dynamic>{};

  Future<List<UtilityType>> listTypes() async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/utility-types');
    return _list(res.data?['data'], UtilityType.fromJson);
  }

  Future<List<UtilityConfig>> listByProperty(String propertyId) async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/properties/$propertyId/configurations');
    return _list(res.data?['data'], UtilityConfig.fromJson);
  }

  Future<UtilityConfig> detail(String id) async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/configurations/$id');
    return UtilityConfig.fromJson(_unwrap(res.data?['data']));
  }

  Future<UtilityConfig> create({
    required String propertyId,
    required String utilityType,
    required String responsibilityArrangement,
    required String effectiveStart,
    String? unitId,
    bool enabled = true,
    String? effectiveEnd,
    String? notes,
    bool? includedInRent,
    bool? separatelyCharged,
    bool? landlordPaysProvider,
    bool? tenantPaysProvider,
    bool? sharedAcrossUnits,
    String? vacantUnitPolicy,
    bool? tenancyDayProration,
    int? paymentTermsDays,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>('$_base/configurations', data: <String, dynamic>{
      'propertyId': propertyId,
      'utilityType': utilityType,
      'responsibilityArrangement': responsibilityArrangement,
      'effectiveStart': effectiveStart,
      'enabled': enabled,
      if (unitId != null) 'unitId': unitId,
      if (effectiveEnd != null) 'effectiveEnd': effectiveEnd,
      if (notes != null) 'notes': notes,
      if (includedInRent != null) 'includedInRent': includedInRent,
      if (separatelyCharged != null) 'separatelyCharged': separatelyCharged,
      if (landlordPaysProvider != null) 'landlordPaysProvider': landlordPaysProvider,
      if (tenantPaysProvider != null) 'tenantPaysProvider': tenantPaysProvider,
      if (sharedAcrossUnits != null) 'sharedAcrossUnits': sharedAcrossUnits,
      if (vacantUnitPolicy != null) 'vacantUnitPolicy': vacantUnitPolicy,
      if (tenancyDayProration != null) 'tenancyDayProration': tenancyDayProration,
      if (paymentTermsDays != null) 'paymentTermsDays': paymentTermsDays,
    });
    return UtilityConfig.fromJson(_unwrap(res.data?['data']));
  }

  Future<UtilityConfig> update(String id, {
    bool? enabled,
    String? responsibilityArrangement,
    String? effectiveStart,
    String? effectiveEnd,
    String? notes,
    bool? includedInRent,
    bool? separatelyCharged,
    bool? landlordPaysProvider,
    bool? tenantPaysProvider,
    bool? sharedAcrossUnits,
    String? vacantUnitPolicy,
    bool? tenancyDayProration,
    int? paymentTermsDays,
  }) async {
    final res = await _dio.patch<Map<String, dynamic>>('$_base/configurations/$id', data: <String, dynamic>{
      if (enabled != null) 'enabled': enabled,
      if (responsibilityArrangement != null) 'responsibilityArrangement': responsibilityArrangement,
      if (effectiveStart != null) 'effectiveStart': effectiveStart,
      if (effectiveEnd != null) 'effectiveEnd': effectiveEnd,
      if (notes != null) 'notes': notes,
      if (includedInRent != null) 'includedInRent': includedInRent,
      if (separatelyCharged != null) 'separatelyCharged': separatelyCharged,
      if (landlordPaysProvider != null) 'landlordPaysProvider': landlordPaysProvider,
      if (tenantPaysProvider != null) 'tenantPaysProvider': tenantPaysProvider,
      if (sharedAcrossUnits != null) 'sharedAcrossUnits': sharedAcrossUnits,
      if (vacantUnitPolicy != null) 'vacantUnitPolicy': vacantUnitPolicy,
      if (tenancyDayProration != null) 'tenancyDayProration': tenancyDayProration,
      if (paymentTermsDays != null) 'paymentTermsDays': paymentTermsDays,
    });
    return UtilityConfig.fromJson(_unwrap(res.data?['data']));
  }

  Future<void> deactivate(String id) async {
    await _dio.post<Map<String, dynamic>>('$_base/configurations/$id/deactivate', data: <String, dynamic>{});
  }

  // ---- Task 14.7.2 ----
  Future<List<UtilityProvider>> listProviders({String? utilityType, String? status}) async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/providers', queryParameters: <String, dynamic>{
      if (utilityType != null) 'utilityType': utilityType,
      if (status != null) 'status': status,
    });
    return _list(res.data?['data'], UtilityProvider.fromJson);
  }

  Future<UtilityProvider> createProvider({required String code, required String name, required String utilityType, String? contactPhone, String? serviceArea}) async {
    final res = await _dio.post<Map<String, dynamic>>('$_base/providers', data: <String, dynamic>{
      'code': code, 'name': name, 'utilityType': utilityType,
      if (contactPhone != null) 'contactPhone': contactPhone,
      if (serviceArea != null) 'serviceArea': serviceArea,
    });
    return UtilityProvider.fromJson(_unwrap(res.data?['data']));
  }

  Future<void> setProviderStatus(String id, String status) async {
    await _dio.post<Map<String, dynamic>>('$_base/providers/$id/status', data: <String, dynamic>{'status': status});
  }

  Future<List<ProviderAccount>> listAccounts({String? propertyId}) async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/accounts', queryParameters: <String, dynamic>{
      if (propertyId != null) 'propertyId': propertyId,
    });
    return _list(res.data?['data'], ProviderAccount.fromJson);
  }

  Future<ProviderAccount> createAccount({required String providerId, required String propertyId, String? unitId, required String utilityType, required String accountReference, String? accountHolder, required String effectiveStart}) async {
    final res = await _dio.post<Map<String, dynamic>>('$_base/accounts', data: <String, dynamic>{
      'providerId': providerId, 'propertyId': propertyId, 'utilityType': utilityType,
      'accountReference': accountReference, 'effectiveStart': effectiveStart,
      if (unitId != null) 'unitId': unitId,
      if (accountHolder != null) 'accountHolder': accountHolder,
    });
    return ProviderAccount.fromJson(_unwrap(res.data?['data']));
  }

  Future<String> revealAccount(String id) async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/accounts/$id/reveal');
    return _unwrap(res.data?['data'])['accountReference'] as String? ?? '';
  }

  Future<void> deactivateAccount(String id) async {
    await _dio.post<Map<String, dynamic>>('$_base/accounts/$id/deactivate', data: <String, dynamic>{});
  }

  Future<List<UtilityTariff>> listTariffs({String? providerId}) async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/tariffs', queryParameters: <String, dynamic>{
      if (providerId != null) 'providerId': providerId,
    });
    return _list(res.data?['data'], UtilityTariff.fromJson);
  }

  Future<UtilityTariff> createTariff({required String providerId, required String utilityType, required String name, required String currency, required num fixedCharge, required num ratePerUnit, required String unitOfMeasure, required String effectiveStart, String tierCalculationMethod = 'progressive', String fixedChargeFrequency = 'monthly'}) async {
    final res = await _dio.post<Map<String, dynamic>>('$_base/tariffs', data: <String, dynamic>{
      'providerId': providerId, 'utilityType': utilityType, 'name': name, 'currency': currency,
      'fixedCharge': fixedCharge, 'ratePerUnit': ratePerUnit, 'unitOfMeasure': unitOfMeasure, 'effectiveStart': effectiveStart,
      'tierCalculationMethod': tierCalculationMethod, 'fixedChargeFrequency': fixedChargeFrequency,
    });
    return UtilityTariff.fromJson(_unwrap(res.data?['data']));
  }

  Future<List<UtilityMeter>> listMeters({String? propertyId}) async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/meters', queryParameters: <String, dynamic>{
      if (propertyId != null) 'propertyId': propertyId,
    });
    return _list(res.data?['data'], UtilityMeter.fromJson);
  }

  Future<UtilityMeter> createMeter({required String meterReference, required String meterNumber, required String utilityType, required String propertyId, String? unitId, String? providerId, String? meterCategory}) async {
    final res = await _dio.post<Map<String, dynamic>>('$_base/meters', data: <String, dynamic>{
      'meterReference': meterReference, 'meterNumber': meterNumber, 'utilityType': utilityType, 'propertyId': propertyId,
      if (unitId != null) 'unitId': unitId,
      if (providerId != null) 'providerId': providerId,
      if (meterCategory != null) 'meterCategory': meterCategory,
    });
    return UtilityMeter.fromJson(_unwrap(res.data?['data']));
  }

  Future<UtilityMeter> meterLifecycle(String id, String action, {String? replacementMeterId}) async {
    final res = await _dio.post<Map<String, dynamic>>('$_base/meters/$id/lifecycle', data: <String, dynamic>{
      'action': action,
      if (replacementMeterId != null) 'replacementMeterId': replacementMeterId,
    });
    return UtilityMeter.fromJson(_unwrap(res.data?['data']));
  }

  Future<List<UtilityMeterGroup>> listGroups({String? propertyId}) async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/groups', queryParameters: <String, dynamic>{
      if (propertyId != null) 'propertyId': propertyId,
    });
    return _list(res.data?['data'], UtilityMeterGroup.fromJson);
  }

  Future<UtilityMeterGroup> createGroup({required String propertyId, required String utilityType, required String name, required String effectiveStart}) async {
    final res = await _dio.post<Map<String, dynamic>>('$_base/groups', data: <String, dynamic>{
      'propertyId': propertyId, 'utilityType': utilityType, 'name': name, 'effectiveStart': effectiveStart,
    });
    return UtilityMeterGroup.fromJson(_unwrap(res.data?['data']));
  }

  Future<UtilityMeterGroup> setGroupAllocation(String groupId, {required String allocationMethod, String? vacantUnitPolicy, required bool tenancyDayProration}) async {
    final res = await _dio.patch<Map<String, dynamic>>('$_base/groups/$groupId/allocation', data: <String, dynamic>{
      'allocationMethod': allocationMethod,
      if (vacantUnitPolicy != null) 'vacantUnitPolicy': vacantUnitPolicy,
      'tenancyDayProration': tenancyDayProration,
    });
    return UtilityMeterGroup.fromJson(_unwrap(res.data?['data']));
  }

  Future<void> addGroupUnit(String groupId, String unitId, {num? allocationWeight}) async {
    await _dio.post<Map<String, dynamic>>('$_base/groups/$groupId/units', data: <String, dynamic>{
      'unitId': unitId,
      if (allocationWeight != null) 'allocationWeight': allocationWeight,
    });
  }

  Future<List<UnitOption>> listUnits(String propertyId) async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/properties/$propertyId/units');
    return _list(res.data?['data'], UnitOption.fromJson);
  }

  // ---- Task 14.7.3 readings / consumption / anomalies ----
  Future<List<MeterReading>> listReadings({String? meterId, String? propertyId, String? status}) async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/readings', queryParameters: <String, dynamic>{
      if (meterId != null) 'meterId': meterId,
      if (propertyId != null) 'propertyId': propertyId,
      if (status != null) 'status': status,
    });
    return _list(res.data?['data'], MeterReading.fromJson);
  }

  Future<MeterReading> submitReading({
    required String meterId,
    required String readingValue,
    required String readingAt,
    String source = 'manual',
    String classification = 'actual',
    String? estimateReason,
    String? notes,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>('$_base/readings', data: <String, dynamic>{
      'meterId': meterId,
      'readingValue': readingValue,
      'readingAt': readingAt,
      'source': source,
      'classification': classification,
      if (estimateReason != null) 'estimateReason': estimateReason,
      if (notes != null) 'notes': notes,
    });
    return MeterReading.fromJson(_unwrap(res.data?['data']));
  }

  Future<MeterReading> verifyReading(String id) async {
    final res = await _dio.post<Map<String, dynamic>>('$_base/readings/$id/verify', data: <String, dynamic>{});
    return MeterReading.fromJson(_unwrap(res.data?['data']));
  }

  Future<MeterReading> rejectReading(String id, String reason) async {
    final res = await _dio.post<Map<String, dynamic>>('$_base/readings/$id/reject', data: <String, dynamic>{'reason': reason});
    return MeterReading.fromJson(_unwrap(res.data?['data']));
  }

  Future<MeterReading> correctReading(String id, {required String readingValue, required String reason, String? readingAt, String classification = 'actual', String? estimateReason}) async {
    final res = await _dio.post<Map<String, dynamic>>('$_base/readings/$id/correct', data: <String, dynamic>{
      'readingValue': readingValue,
      'reason': reason,
      'classification': classification,
      if (readingAt != null) 'readingAt': readingAt,
      if (estimateReason != null) 'estimateReason': estimateReason,
    });
    return MeterReading.fromJson(_unwrap(res.data?['data']));
  }

  Future<MeterConsumption> meterConsumption(String meterId) async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/meters/$meterId/consumption');
    return MeterConsumption.fromJson(_unwrap(res.data?['data']));
  }

  Future<List<ReadingAnomaly>> listAnomalies({String? meterId, String? propertyId, String? reviewStatus}) async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/anomalies', queryParameters: <String, dynamic>{
      if (meterId != null) 'meterId': meterId,
      if (propertyId != null) 'propertyId': propertyId,
      if (reviewStatus != null) 'reviewStatus': reviewStatus,
    });
    return _list(res.data?['data'], ReadingAnomaly.fromJson);
  }

  Future<void> resolveAnomaly(String id, String reviewStatus, {String? reason}) async {
    await _dio.post<Map<String, dynamic>>('$_base/anomalies/$id/resolve', data: <String, dynamic>{
      'reviewStatus': reviewStatus,
      if (reason != null) 'reason': reason,
    });
  }

  Future<Map<String, dynamic>> billReading(String id) async {
    final res = await _dio.post<Map<String, dynamic>>('$_base/readings/$id/bill', data: <String, dynamic>{});
    return _unwrap(res.data?['data']);
  }

  Future<List<Map<String, dynamic>>> listBillingRuns(String propertyId) async {
    final res = await _dio.get<Map<String, dynamic>>('$_base/billing-runs', queryParameters: <String, dynamic>{'propertyId': propertyId});
    return _list<Map<String, dynamic>>(res.data?['data'], (value) => value);
  }
}