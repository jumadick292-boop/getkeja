library features.property_management.data.datasources.inventory_remote_datasource;

import 'package:dio/dio.dart';
import 'package:get_keja_mobile/core/api/api_client.dart' show ApiConfig;
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';

/// Physical inventory section (floor / block / wing / section) — Task 15.6.
class InventorySectionModel {
  const InventorySectionModel({
    required this.id,
    required this.propertyId,
    required this.sectionType,
    required this.name,
    required this.status,
    this.label,
    this.floor,
    this.sortOrder = 0,
  });

  final String id;
  final String propertyId;
  final String sectionType;
  final String name;
  final String status;
  final String? label;
  final int? floor;
  final int sortOrder;

  factory InventorySectionModel.fromJson(Map<String, dynamic> json) {
    return InventorySectionModel(
      id: json['id'] as String,
      propertyId: json['propertyId'] as String,
      sectionType: json['sectionType'] as String? ?? 'section',
      name: json['name'] as String? ?? '',
      status: json['status'] as String? ?? 'active',
      label: json['label'] as String?,
      floor: json['floor'] == null ? null : (json['floor'] as num).toInt(),
      sortOrder: json['sortOrder'] == null ? 0 : (json['sortOrder'] as num).toInt(),
    );
  }
}

/// Physical inventory unit (rentable / manageable space) — Task 15.6.
class InventoryUnitModel {
  const InventoryUnitModel({
    required this.id,
    required this.propertyId,
    required this.category,
    required this.label,
    required this.status,
    required this.availabilityStatus,
    this.sectionId,
    this.rmsUnitId,
    this.unitType,
    this.block,
    this.floor,
    this.details,
    this.sortOrder = 0,
  });

  final String id;
  final String propertyId;
  final String category;
  final String label;
  final String status;
  final String availabilityStatus;
  final String? sectionId;
  final String? rmsUnitId;
  final String? unitType;
  final String? block;
  final int? floor;
  final Map<String, dynamic>? details;
  final int sortOrder;

  bool get isRmsLinked => rmsUnitId != null;

  factory InventoryUnitModel.fromJson(Map<String, dynamic> json) {
    return InventoryUnitModel(
      id: json['id'] as String,
      propertyId: json['propertyId'] as String,
      category: json['category'] as String? ?? 'residential',
      label: json['label'] as String? ?? '',
      status: json['status'] as String? ?? 'active',
      availabilityStatus: json['availabilityStatus'] as String? ?? 'available',
      sectionId: json['sectionId'] as String?,
      rmsUnitId: json['rmsUnitId'] as String?,
      unitType: json['unitType'] as String?,
      block: json['block'] as String?,
      floor: json['floor'] == null ? null : (json['floor'] as num).toInt(),
      details: json['details'] is Map<String, dynamic>
          ? json['details'] as Map<String, dynamic>
          : null,
      sortOrder: json['sortOrder'] == null ? 0 : (json['sortOrder'] as num).toInt(),
    );
  }
}

/// Full inventory overview for a property.
class InventoryOverviewModel {
  const InventoryOverviewModel({
    required this.sections,
    required this.units,
    required this.counts,
  });

  final List<InventorySectionModel> sections;
  final List<InventoryUnitModel> units;
  final InventoryCountsModel counts;

  factory InventoryOverviewModel.fromJson(Map<String, dynamic> json) {
    final rawSections = json['sections'] as List<dynamic>? ?? <dynamic>[];
    final rawUnits = json['units'] as List<dynamic>? ?? <dynamic>[];
    final rawCounts = json['counts'] as Map<String, dynamic>? ?? <String, dynamic>{};
    return InventoryOverviewModel(
      sections: rawSections
          .whereType<Map<String, dynamic>>()
          .map(InventorySectionModel.fromJson)
          .toList(growable: false),
      units: rawUnits
          .whereType<Map<String, dynamic>>()
          .map(InventoryUnitModel.fromJson)
          .toList(growable: false),
      counts: InventoryCountsModel.fromJson(rawCounts),
    );
  }
}

class InventoryCountsModel {
  const InventoryCountsModel({
    required this.total,
    required this.active,
    required this.byCategory,
  });

  final int total;
  final int active;
  final Map<String, int> byCategory;

  factory InventoryCountsModel.fromJson(Map<String, dynamic> json) {
    final rawCat = json['byCategory'] as Map<String, dynamic>? ?? <String, dynamic>{};
    return InventoryCountsModel(
      total: json['total'] == null ? 0 : (json['total'] as num).toInt(),
      active: json['active'] == null ? 0 : (json['active'] as num).toInt(),
      byCategory: rawCat.map((k, v) => MapEntry(k, (v as num).toInt())),
    );
  }
}

/// Remote data source for the unified property inventory (Task 15.6).
class InventoryRemoteDataSource {
  InventoryRemoteDataSource(this._dio);

  final Dio _dio;

  String get _basePath => '${ApiConfig.baseUrl}/api/v1/landlord';

  Object _mapError(DioException error) {
    final response = error.response;
    final data = response?.data;
    String message = 'Something went wrong';
    if (data is Map && data['message'] is String) {
      message = data['message'] as String;
    }
    final status = response?.statusCode ?? 500;
    if (status == 403) return ForbiddenException(message);
    if (status == 404) return ServerException(message: message, statusCode: 404);
    if (status == 409) return ServerException(message: message, statusCode: 409);
    return ServerException(message: message, statusCode: status);
  }

  Future<InventoryOverviewModel> getInventory(String propertyId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '$_basePath/properties/$propertyId/inventory',
      );
      final data = response.data;
      if (data == null) {
        return const InventoryOverviewModel(
          sections: <InventorySectionModel>[],
          units: <InventoryUnitModel>[],
          counts: InventoryCountsModel(total: 0, active: 0, byCategory: <String, int>{}),
        );
      }
      return InventoryOverviewModel.fromJson(data);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<InventoryUnitModel> createUnit({
    required String propertyId,
    required String category,
    required String label,
    String? sectionId,
    String? rmsUnitId,
    String? unitType,
    String? block,
    int? floor,
    String status = 'active',
    String availabilityStatus = 'available',
    Map<String, dynamic>? details,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/inventory-units',
        data: <String, dynamic>{
          'propertyId': propertyId,
          'category': category,
          'label': label,
          if (sectionId != null) 'sectionId': sectionId,
          if (rmsUnitId != null) 'rmsUnitId': rmsUnitId,
          if (unitType != null) 'unitType': unitType,
          if (block != null) 'block': block,
          if (floor != null) 'floorNumber': floor,
          'status': status,
          'availabilityStatus': availabilityStatus,
          if (details != null) 'details': details,
        },
      );
      final data = response.data;
      if (data == null) {
        throw const ServerException(message: 'Failed to create unit', statusCode: 500);
      }
      return InventoryUnitModel.fromJson(data);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<InventoryUnitModel> updateUnit(
    String unitId, {
    String? sectionId,
    String? rmsUnitId,
    String? category,
    String? label,
    String? unitType,
    String? block,
    int? floor,
    String? status,
    String? availabilityStatus,
  }) async {
    try {
      final response = await _dio.patch<Map<String, dynamic>>(
        '$_basePath/inventory-units/$unitId',
        data: <String, dynamic>{
          if (sectionId != null) 'sectionId': sectionId,
          if (rmsUnitId != null) 'rmsUnitId': rmsUnitId,
          if (category != null) 'category': category,
          if (label != null) 'label': label,
          if (unitType != null) 'unitType': unitType,
          if (block != null) 'block': block,
          if (floor != null) 'floorNumber': floor,
          if (status != null) 'status': status,
          if (availabilityStatus != null) 'availabilityStatus': availabilityStatus,
        },
      );
      final data = response.data;
      if (data == null) {
        throw const ServerException(message: 'Failed to update unit', statusCode: 500);
      }
      return InventoryUnitModel.fromJson(data);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<void> deleteUnit(String unitId) async {
    try {
      await _dio.delete<void>('$_basePath/inventory-units/$unitId');
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<InventorySectionModel> createSection({
    required String propertyId,
    required String name,
    String sectionType = 'section',
    int? floor,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/inventory-sections',
        data: <String, dynamic>{
          'propertyId': propertyId,
          'sectionType': sectionType,
          'name': name,
          if (floor != null) 'floorNumber': floor,
        },
      );
      final data = response.data;
      if (data == null) {
        throw const ServerException(message: 'Failed to create section', statusCode: 500);
      }
      return InventorySectionModel.fromJson(data);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<void> deleteSection(String sectionId) async {
    try {
      await _dio.delete<void>('$_basePath/inventory-sections/$sectionId');
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  // ---- Advertised pricing (Task 15.7) ----

  Future<List<Map<String, dynamic>>> getPricing(String propertyId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '$_basePath/properties/$propertyId/pricing',
      );
      final body = response.data;
      if (body == null) return <Map<String, dynamic>>[];
      final raw = body['pricing'] ?? body;
      if (raw is List) {
        return raw.whereType<Map<String, dynamic>>().toList(growable: false);
      }
      return <Map<String, dynamic>>[];
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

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
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/pricing',
        data: <String, dynamic>{
          'propertyId': propertyId,
          'subjectType': subjectType,
          if (subjectId != null) 'subjectId': subjectId,
          'listingIntent': listingIntent,
          'amount': amount,
          'currency': currency,
          'priceBasis': priceBasis,
          'priceFrequency': priceFrequency,
          'negotiable': negotiable,
          if (charges != null) 'charges': charges,
          if (utilities != null) 'utilities': utilities,
          if (notes != null) 'notes': notes,
        },
      );
      final data = response.data;
      if (data == null) {
        throw const ServerException(message: 'Failed to create pricing', statusCode: 500);
      }
      return data;
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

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
      final response = await _dio.patch<Map<String, dynamic>>(
        '$_basePath/pricing/$pricingId',
        data: <String, dynamic>{
          if (amount != null) 'amount': amount,
          if (priceBasis != null) 'priceBasis': priceBasis,
          if (priceFrequency != null) 'priceFrequency': priceFrequency,
          if (negotiable != null) 'negotiable': negotiable,
          if (charges != null) 'charges': charges,
          if (utilities != null) 'utilities': utilities,
          if (status != null) 'status': status,
        },
      );
      final data = response.data;
      if (data == null) {
        throw const ServerException(message: 'Failed to update pricing', statusCode: 500);
      }
      return data;
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<void> deletePricing(String pricingId) async {
    try {
      await _dio.delete<void>('$_basePath/pricing/$pricingId');
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }
}