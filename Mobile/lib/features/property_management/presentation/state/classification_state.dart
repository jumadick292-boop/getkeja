// Property classification models + provider (Task 15.1).
// Loads the authoritative taxonomy from the backend and exposes it to the
// reusable classification selection widget.
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';

class ClassificationIntent {
  const ClassificationIntent({required this.key, required this.label});
  final String key;
  final String label;
}

class ClassificationCategory {
  const ClassificationCategory({required this.key, required this.label, required this.description});
  final String key;
  final String label;
  final String description;
}

class ClassificationType {
  const ClassificationType({required this.key, required this.label, required this.category});
  final String key;
  final String label;
  final String category;
}

class ClassificationAudience {
  const ClassificationAudience({required this.key, required this.label});
  final String key;
  final String label;
}

class ResidentialOption {
  const ResidentialOption({required this.key, required this.label});
  final String key;
  final String label;
}

class ResidentialAmenity extends ResidentialOption {
  const ResidentialAmenity({required super.key, required super.label, required this.group});
  final String group;
}

class ResidentialTaxonomy {
  const ResidentialTaxonomy({
    required this.amenities,
    required this.conditions,
    required this.constructionStatuses,
    required this.availabilityStatuses,
    required this.furnishedStatuses,
    required this.sizeUnits,
    required this.priceFrequencies,
    required this.kitchenTypes,
  });

  final List<ResidentialAmenity> amenities;
  final List<ResidentialOption> conditions;
  final List<ResidentialOption> constructionStatuses;
  final List<ResidentialOption> availabilityStatuses;
  final List<ResidentialOption> furnishedStatuses;
  final List<ResidentialOption> sizeUnits;
  final List<ResidentialOption> priceFrequencies;
  final List<ResidentialOption> kitchenTypes;

  static const empty = ResidentialTaxonomy(
    amenities: [],
    conditions: [],
    constructionStatuses: [],
    availabilityStatuses: [],
    furnishedStatuses: [],
    sizeUnits: [],
    priceFrequencies: [],
    kitchenTypes: [],
  );
}

class CommercialFacility extends ResidentialOption {
  const CommercialFacility({required super.key, required super.label, required this.group});
  final String group;
}

class CommercialTaxonomy {
  const CommercialTaxonomy({
    required this.facilities,
    required this.conditions,
    required this.permittedUses,
    required this.sizeUnits,
    required this.priceFrequencies,
    required this.layouts,
    required this.availabilityStatuses,
    required this.furnishedStatuses,
  });

  final List<CommercialFacility> facilities;
  final List<ResidentialOption> conditions;
  final List<ResidentialOption> permittedUses;
  final List<ResidentialOption> sizeUnits;
  final List<ResidentialOption> priceFrequencies;
  final List<ResidentialOption> layouts;
  final List<ResidentialOption> availabilityStatuses;
  final List<ResidentialOption> furnishedStatuses;

  static const empty = CommercialTaxonomy(
    facilities: [],
    conditions: [],
    permittedUses: [],
    sizeUnits: [],
    priceFrequencies: [],
    layouts: [],
    availabilityStatuses: [],
    furnishedStatuses: [],
  );
}

class StudentFacility extends ResidentialOption {
  const StudentFacility({required super.key, required super.label, required this.group});
  final String group;
}

class StudentTaxonomy {
  const StudentTaxonomy({
    required this.facilities,
    required this.genderPolicies,
    required this.furnishedStatuses,
    required this.conditions,
    required this.availabilityStatuses,
    required this.stayUnits,
    required this.priceUnits,
    required this.priceFrequencies,
    required this.roomOccupancyTypes,
    required this.bedStatuses,
    required this.roomCharacteristics,
  });

  final List<StudentFacility> facilities;
  final List<ResidentialOption> genderPolicies;
  final List<ResidentialOption> furnishedStatuses;
  final List<ResidentialOption> conditions;
  final List<ResidentialOption> availabilityStatuses;
  final List<ResidentialOption> stayUnits;
  final List<ResidentialOption> priceUnits;
  final List<ResidentialOption> priceFrequencies;
  final List<ResidentialOption> roomOccupancyTypes;
  final List<ResidentialOption> bedStatuses;
  final Map<String, List<String>> roomCharacteristics;

  static const empty = StudentTaxonomy(
    facilities: [],
    genderPolicies: [],
    furnishedStatuses: [],
    conditions: [],
    availabilityStatuses: [],
    stayUnits: [],
    priceUnits: [],
    priceFrequencies: [],
    roomOccupancyTypes: [],
    bedStatuses: [],
    roomCharacteristics: {},
  );
}

class ShortStayFacility extends ResidentialOption {
  const ShortStayFacility({required super.key, required super.label, required this.group});
  final String group;
}

class ShortStayTaxonomy {
  const ShortStayTaxonomy({
    required this.facilities,
    required this.furnishedStatuses,
    required this.conditions,
    required this.availabilityStatuses,
    required this.guestSuitability,
    required this.kitchenTypes,
    required this.priceUnits,
    required this.priceFrequencies,
    required this.serviceInclusions,
    required this.serviceKeys,
    required this.cancellationPolicies,
  });

  final List<ShortStayFacility> facilities;
  final List<ResidentialOption> furnishedStatuses;
  final List<ResidentialOption> conditions;
  final List<ResidentialOption> availabilityStatuses;
  final List<ResidentialOption> guestSuitability;
  final List<ResidentialOption> kitchenTypes;
  final List<ResidentialOption> priceUnits;
  final List<ResidentialOption> priceFrequencies;
  final List<ResidentialOption> serviceInclusions;
  final List<ResidentialOption> serviceKeys;
  final List<ResidentialOption> cancellationPolicies;

  static const empty = ShortStayTaxonomy(
    facilities: [],
    furnishedStatuses: [],
    conditions: [],
    availabilityStatuses: [],
    guestSuitability: [],
    kitchenTypes: [],
    priceUnits: [],
    priceFrequencies: [],
    serviceInclusions: [],
    serviceKeys: [],
    cancellationPolicies: [],
  );
}

class ClassificationData {
  const ClassificationData({
    required this.intents,
    required this.categories,
    required this.types,
    required this.audiences,
    this.residential = ResidentialTaxonomy.empty,
    this.commercial = CommercialTaxonomy.empty,
    this.student = StudentTaxonomy.empty,
    this.shortStay = ShortStayTaxonomy.empty,
  });

  final List<ClassificationIntent> intents;
  final List<ClassificationCategory> categories;
  final List<ClassificationType> types;
  final List<ClassificationAudience> audiences;
  final ResidentialTaxonomy residential;
  final CommercialTaxonomy commercial;
  final StudentTaxonomy student;
  final ShortStayTaxonomy shortStay;

  List<ClassificationType> typesForCategory(String categoryKey) =>
      types.where((t) => t.category == categoryKey).toList();

  ClassificationCategory? categoryByKey(String key) =>
      categories.where((c) => c.key == key).firstOrNull;

  ClassificationType? typeByKey(String key) => types.where((t) => t.key == key).firstOrNull;
}

ResidentialOption _opt(Map<String, dynamic> e) =>
    ResidentialOption(key: e['key'] as String, label: e['label'] as String);

List<ResidentialOption> _optList(dynamic raw) => (raw as List<dynamic>? ?? [])
    .whereType<Map<String, dynamic>>()
    .map(_opt)
    .toList();

ResidentialTaxonomy _parseResidential(dynamic raw) {
  if (raw is! Map<String, dynamic>) return ResidentialTaxonomy.empty;
  final amenities = (raw['amenities'] as List<dynamic>? ?? [])
      .whereType<Map<String, dynamic>>()
      .map((e) => ResidentialAmenity(
            key: e['key'] as String,
            label: e['label'] as String,
            group: (e['group'] as String?) ?? 'other',
          ))
      .toList();
  return ResidentialTaxonomy(
    amenities: amenities,
    conditions: _optList(raw['conditions']),
    constructionStatuses: _optList(raw['constructionStatuses']),
    availabilityStatuses: _optList(raw['availabilityStatuses']),
    furnishedStatuses: _optList(raw['furnishedStatuses']),
    sizeUnits: _optList(raw['sizeUnits']),
    priceFrequencies: _optList(raw['priceFrequencies']),
    kitchenTypes: _optList(raw['kitchenTypes']),
  );
}

CommercialTaxonomy _parseCommercial(dynamic raw) {
  if (raw is! Map<String, dynamic>) return CommercialTaxonomy.empty;
  final facilities = (raw['facilities'] as List<dynamic>? ?? [])
      .whereType<Map<String, dynamic>>()
      .map((e) => CommercialFacility(
            key: e['key'] as String,
            label: e['label'] as String,
            group: (e['group'] as String?) ?? 'other',
          ))
      .toList();
  return CommercialTaxonomy(
    facilities: facilities,
    conditions: _optList(raw['conditions']),
    permittedUses: _optList(raw['permittedUses']),
    sizeUnits: _optList(raw['sizeUnits']),
    priceFrequencies: _optList(raw['priceFrequencies']),
    layouts: _optList(raw['layouts']),
    availabilityStatuses: _optList(raw['availabilityStatuses']),
    furnishedStatuses: _optList(raw['furnishedStatuses']),
  );
}

StudentTaxonomy _parseStudent(dynamic raw) {
  if (raw is! Map<String, dynamic>) return StudentTaxonomy.empty;
  final facilities = (raw['facilities'] as List<dynamic>? ?? [])
      .whereType<Map<String, dynamic>>()
      .map((e) => StudentFacility(
            key: e['key'] as String,
            label: e['label'] as String,
            group: (e['group'] as String?) ?? 'other',
          ))
      .toList();
  final rcRaw = raw['roomCharacteristics'];
  final roomCharacteristics = <String, List<String>>{};
  if (rcRaw is Map) {
    rcRaw.forEach((k, v) {
      if (v is List) {
        roomCharacteristics[k.toString()] = v.whereType<String>().toList(growable: false);
      }
    });
  }
  return StudentTaxonomy(
    facilities: facilities,
    genderPolicies: _optList(raw['genderPolicies']),
    furnishedStatuses: _optList(raw['furnishedStatuses']),
    conditions: _optList(raw['conditions']),
    availabilityStatuses: _optList(raw['availabilityStatuses']),
    stayUnits: _optList(raw['stayUnits']),
    priceUnits: _optList(raw['priceUnits']),
    priceFrequencies: _optList(raw['priceFrequencies']),
    roomOccupancyTypes: _optList(raw['roomOccupancyTypes']),
    bedStatuses: _optList(raw['bedStatuses']),
    roomCharacteristics: roomCharacteristics,
  );
}

ShortStayTaxonomy _parseShortStay(dynamic raw) {
  if (raw is! Map<String, dynamic>) return ShortStayTaxonomy.empty;
  final facilities = (raw['facilities'] as List<dynamic>? ?? [])
      .whereType<Map<String, dynamic>>()
      .map((e) => ShortStayFacility(
            key: e['key'] as String,
            label: e['label'] as String,
            group: (e['group'] as String?) ?? 'other',
          ))
      .toList();
  return ShortStayTaxonomy(
    facilities: facilities,
    furnishedStatuses: _optList(raw['furnishedStatuses']),
    conditions: _optList(raw['conditions']),
    availabilityStatuses: _optList(raw['availabilityStatuses']),
    guestSuitability: _optList(raw['guestSuitability']),
    kitchenTypes: _optList(raw['kitchenTypes']),
    priceUnits: _optList(raw['priceUnits']),
    priceFrequencies: _optList(raw['priceFrequencies']),
    serviceInclusions: _optList(raw['serviceInclusions']),
    serviceKeys: _optList(raw['serviceKeys']),
    cancellationPolicies: _optList(raw['cancellationPolicies']),
  );
}

ClassificationData _parse(Map<String, dynamic> json) {
  final intents = (json['listingIntents'] as List<dynamic>? ?? [])
      .whereType<Map<String, dynamic>>()
      .map((e) => ClassificationIntent(key: e['key'] as String, label: e['label'] as String))
      .toList();
  final categories = (json['marketCategories'] as List<dynamic>? ?? [])
      .whereType<Map<String, dynamic>>()
      .map((e) => ClassificationCategory(
            key: e['key'] as String,
            label: e['label'] as String,
            description: (e['description'] as String?) ?? '',
          ))
      .toList();
  final types = (json['propertyTypes'] as List<dynamic>? ?? [])
      .whereType<Map<String, dynamic>>()
      .map((e) => ClassificationType(
            key: e['key'] as String,
            label: e['label'] as String,
            category: e['category'] as String,
          ))
      .toList();
  final audiences = (json['audiences'] as List<dynamic>? ?? [])
      .whereType<Map<String, dynamic>>()
      .map((e) => ClassificationAudience(key: e['key'] as String, label: e['label'] as String))
      .toList();
  return ClassificationData(
    intents: intents,
    categories: categories,
    types: types,
    audiences: audiences,
    residential: _parseResidential(json['residential']),
    commercial: _parseCommercial(json['commercial']),
    student: _parseStudent(json['student']),
    shortStay: _parseShortStay(json['shortStay']),
  );
}

final classificationProvider = FutureProvider<ClassificationData>((ref) async {
  final repo = ref.watch(propertyRepositoryProvider);
  final json = await repo.getClassification();
  return _parse(json);
});

/// Task 16.7 — intended-audience compatibility, mirroring the backend
/// `allowedAudiencesFor` map (classification.ts). `general` is always allowed;
/// an unknown/null category returns the full set so legacy properties are never
/// over-restricted. Intent does not further restrict the audience.
const _audienceCompatibility = <String, List<String>>{
  'residential': <String>['general', 'students', 'professionals', 'families', 'tourists'],
  'commercial': <String>['general', 'professionals'],
  'student': <String>['general', 'students'],
  'short_stay': <String>['general', 'professionals', 'families', 'tourists'],
  'land': <String>['general'],
};

const _allAudienceKeys = <String>[
  'general',
  'students',
  'professionals',
  'families',
  'tourists',
];

/// Audiences compatible with a market category (and intent, reserved for future
/// intent-specific rules). Unknown/null category → full list.
List<String> allowedAudienceKeys(String? category, [String? intent]) {
  if (category == null || category.isEmpty) return List<String>.from(_allAudienceKeys);
  final list = _audienceCompatibility[category];
  return list != null ? List<String>.from(list) : List<String>.from(_allAudienceKeys);
}