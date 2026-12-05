// Utilities configuration models (Task 14.7.1).

class UtilityType {
  UtilityType({required this.code, required this.nameEn, required this.nameSw});
  final String code;
  final String nameEn;
  final String nameSw;

  factory UtilityType.fromJson(Map<String, dynamic> json) => UtilityType(
        code: json['code'] as String? ?? '',
        nameEn: json['nameEn'] as String? ?? '',
        nameSw: json['nameSw'] as String? ?? '',
      );
}

class UtilityConfig {
  UtilityConfig({
    required this.id,
    required this.propertyId,
    required this.utilityType,
    required this.responsibilityArrangement,
    required this.effectiveStart,
    required this.status,
    this.unitId,
    this.enabled = true,
    this.includedInRent = false,
    this.separatelyCharged = false,
    this.landlordPaysProvider = false,
    this.tenantPaysProvider = false,
    this.sharedAcrossUnits = false,
    this.vacantUnitPolicy,
    this.tenancyDayProration = false,
    this.paymentTermsDays = 7,
    this.effectiveEnd,
    this.notes,
  });
  final String id;
  final String propertyId;
  final String? unitId;
  final String utilityType;
  final bool enabled;
  final String responsibilityArrangement;
  final bool includedInRent;
  final bool separatelyCharged;
  final bool landlordPaysProvider;
  final bool tenantPaysProvider;
  final bool sharedAcrossUnits;
  final String? vacantUnitPolicy;
  final bool tenancyDayProration;
  final int paymentTermsDays;
  final String effectiveStart;
  final String? effectiveEnd;
  final String? notes;
  final String status;

  factory UtilityConfig.fromJson(Map<String, dynamic> json) => UtilityConfig(
        id: json['id'] as String? ?? '',
        propertyId: json['propertyId'] as String? ?? '',
        unitId: json['unitId'] as String?,
        utilityType: json['utilityType'] as String? ?? '',
        enabled: json['enabled'] as bool? ?? true,
        responsibilityArrangement: json['responsibilityArrangement'] as String? ?? 'property_specific',
        includedInRent: json['includedInRent'] as bool? ?? false,
        separatelyCharged: json['separatelyCharged'] as bool? ?? false,
        landlordPaysProvider: json['landlordPaysProvider'] as bool? ?? false,
        tenantPaysProvider: json['tenantPaysProvider'] as bool? ?? false,
        sharedAcrossUnits: json['sharedAcrossUnits'] as bool? ?? false,
        vacantUnitPolicy: json['vacantUnitPolicy'] as String?,
        tenancyDayProration: json['tenancyDayProration'] as bool? ?? false,
        paymentTermsDays: (json['paymentTermsDays'] as num?)?.toInt() ?? 7,
        effectiveStart: json['effectiveStart'] as String? ?? '',
        effectiveEnd: json['effectiveEnd'] as String?,
        notes: json['notes'] as String?,
        status: json['status'] as String? ?? 'active',
      );
}

class UtilityProvider {
  UtilityProvider({required this.id, required this.code, required this.name, required this.utilityType, required this.status, this.contactPhone, this.serviceArea});
  final String id;
  final String code;
  final String name;
  final String utilityType;
  final String status;
  final String? contactPhone;
  final String? serviceArea;

  factory UtilityProvider.fromJson(Map<String, dynamic> json) => UtilityProvider(
        id: json['id'] as String? ?? '',
        code: json['code'] as String? ?? '',
        name: json['name'] as String? ?? '',
        utilityType: json['utilityType'] as String? ?? '',
        status: json['status'] as String? ?? 'active',
        contactPhone: json['contactPhone'] as String?,
        serviceArea: json['serviceArea'] as String?,
      );
}

class ProviderAccount {
  ProviderAccount({required this.id, required this.providerId, required this.propertyId, required this.utilityType, required this.masked, required this.status, this.unitId, this.accountHolder});
  final String id;
  final String providerId;
  final String propertyId;
  final String? unitId;
  final String utilityType;
  final String masked;
  final String? accountHolder;
  final String status;

  factory ProviderAccount.fromJson(Map<String, dynamic> json) => ProviderAccount(
        id: json['id'] as String? ?? '',
        providerId: json['providerId'] as String? ?? '',
        propertyId: json['propertyId'] as String? ?? '',
        unitId: json['unitId'] as String?,
        utilityType: json['utilityType'] as String? ?? '',
        masked: json['accountReferenceMasked'] as String? ?? '',
        accountHolder: json['accountHolder'] as String?,
        status: json['status'] as String? ?? 'active',
      );
}

class UtilityTariff {
  UtilityTariff({required this.id, required this.providerId, required this.name, required this.currency, required this.fixedCharge, required this.ratePerUnit, required this.unitOfMeasure, required this.status, required this.effectiveStart, this.effectiveEnd, this.tierCalculationMethod = 'progressive', this.fixedChargeFrequency = 'monthly', this.tiers = const []});
  final String id;
  final String providerId;
  final String name;
  final String currency;
  final num fixedCharge;
  final num ratePerUnit;
  final String unitOfMeasure;
  final String status;
  final String effectiveStart;
  final String? effectiveEnd;
  final String tierCalculationMethod;
  final String fixedChargeFrequency;
  final List<TariffTier> tiers;

  factory UtilityTariff.fromJson(Map<String, dynamic> json) => UtilityTariff(
        id: json['id'] as String? ?? '',
        providerId: json['providerId'] as String? ?? '',
        name: json['name'] as String? ?? '',
        currency: json['currency'] as String? ?? 'KES',
        fixedCharge: (json['fixedCharge'] as num?) ?? 0,
        ratePerUnit: (json['ratePerUnit'] as num?) ?? 0,
        unitOfMeasure: json['unitOfMeasure'] as String? ?? '',
        status: json['status'] as String? ?? 'active',
        effectiveStart: json['effectiveStart'] as String? ?? '',
        effectiveEnd: json['effectiveEnd'] as String?,
        tierCalculationMethod: json['tierCalculationMethod'] as String? ?? 'progressive',
        fixedChargeFrequency: json['fixedChargeFrequency'] as String? ?? 'monthly',
        tiers: (json['tiers'] as List<dynamic>? ?? <dynamic>[])
            .whereType<Map<String, dynamic>>()
            .map(TariffTier.fromJson)
            .toList(growable: false),
      );
}

class TariffTier {
  TariffTier({required this.tierIndex, required this.lowerBound, required this.rate, this.upperBound});
  final int tierIndex;
  final num lowerBound;
  final num? upperBound;
  final num rate;

  factory TariffTier.fromJson(Map<String, dynamic> json) => TariffTier(
        tierIndex: (json['tierIndex'] as num?)?.toInt() ?? 0,
        lowerBound: (json['lowerBound'] as num?) ?? 0,
        upperBound: json['upperBound'] as num?,
        rate: (json['rate'] as num?) ?? 0,
      );
}

class UtilityMeter {
  UtilityMeter({required this.id, required this.meterReference, required this.meterNumber, required this.utilityType, required this.status, required this.propertyId, this.unitId, this.meterCategory});
  final String id;
  final String meterReference;
  final String meterNumber;
  final String utilityType;
  final String status;
  final String propertyId;
  final String? unitId;
  final String? meterCategory;

  factory UtilityMeter.fromJson(Map<String, dynamic> json) => UtilityMeter(
        id: json['id'] as String? ?? '',
        meterReference: json['meterReference'] as String? ?? '',
        meterNumber: json['meterNumber'] as String? ?? '',
        utilityType: json['utilityType'] as String? ?? '',
        status: json['status'] as String? ?? 'draft',
        propertyId: json['propertyId'] as String? ?? '',
        unitId: json['unitId'] as String?,
        meterCategory: json['meterCategory'] as String?,
      );
}

class UtilityMeterGroup {
  UtilityMeterGroup({required this.id, required this.propertyId, required this.utilityType, required this.name, required this.status, this.allocationMethod, this.vacantUnitPolicy, this.tenancyDayProration = false});
  final String id;
  final String propertyId;
  final String utilityType;
  final String name;
  final String status;
  final String? allocationMethod;
  final String? vacantUnitPolicy;
  final bool tenancyDayProration;

  factory UtilityMeterGroup.fromJson(Map<String, dynamic> json) => UtilityMeterGroup(
        id: json['id'] as String? ?? '',
        propertyId: json['propertyId'] as String? ?? '',
        utilityType: json['utilityType'] as String? ?? '',
        name: json['name'] as String? ?? '',
        status: json['status'] as String? ?? 'active',
        allocationMethod: json['allocationMethod'] as String?,
        vacantUnitPolicy: json['vacantUnitPolicy'] as String?,
        tenancyDayProration: json['tenancyDayProration'] as bool? ?? false,
      );
}

class UnitOption {
  UnitOption({required this.id, required this.unitNumber});
  final String id;
  final String unitNumber;
  factory UnitOption.fromJson(Map<String, dynamic> json) => UnitOption(
        id: json['id'] as String? ?? '',
        unitNumber: json['unitNumber'] as String? ?? '',
      );
}
// ---- Task 14.7.3 readings / consumption / anomalies ----
class MeterReading {
  MeterReading({
    required this.id,
    required this.meterId,
    required this.readingValue,
    required this.readingUnit,
    required this.readingAt,
    required this.source,
    required this.status,
    required this.classification,
    this.estimateReason,
    this.supersedesId,
    this.supersededById,
  });
  final String id;
  final String meterId;
  final String readingValue;
  final String readingUnit;
  final String readingAt;
  final String source;
  final String status;
  final String classification;
  final String? estimateReason;
  final String? supersedesId;
  final String? supersededById;

  factory MeterReading.fromJson(Map<String, dynamic> json) => MeterReading(
        id: json['id'] as String? ?? '',
        meterId: json['meterId'] as String? ?? '',
        readingValue: json['readingValue'] as String? ?? '',
        readingUnit: json['readingUnit'] as String? ?? '',
        readingAt: json['readingAt'] as String? ?? '',
        source: json['source'] as String? ?? 'manual',
        status: json['status'] as String? ?? 'submitted',
        classification: json['classification'] as String? ?? 'actual',
        estimateReason: json['estimateReason'] as String?,
        supersedesId: json['supersedesId'] as String?,
        supersededById: json['supersededById'] as String?,
      );
}

class ConsumptionPeriod {
  ConsumptionPeriod({
    required this.readingId,
    required this.consumptionValue,
    required this.method,
    required this.classification,
    required this.needsReview,
  });
  final String readingId;
  final String consumptionValue;
  final String method;
  final String classification;
  final bool needsReview;

  factory ConsumptionPeriod.fromJson(Map<String, dynamic> json) => ConsumptionPeriod(
        readingId: json['readingId'] as String? ?? '',
        consumptionValue: json['consumptionValue'] as String? ?? '0',
        method: json['method'] as String? ?? 'normal',
        classification: json['classification'] as String? ?? 'actual',
        needsReview: json['needsReview'] as bool? ?? false,
      );
}

class MeterConsumption {
  MeterConsumption({required this.meterId, required this.unitOfMeasure, required this.periods});
  final String meterId;
  final String unitOfMeasure;
  final List<ConsumptionPeriod> periods;

  factory MeterConsumption.fromJson(Map<String, dynamic> json) => MeterConsumption(
        meterId: json['meterId'] as String? ?? '',
        unitOfMeasure: json['unitOfMeasure'] as String? ?? '',
        periods: (json['periods'] as List<dynamic>? ?? <dynamic>[])
            .whereType<Map<String, dynamic>>()
            .map(ConsumptionPeriod.fromJson)
            .toList(growable: false),
      );
}

class ReadingAnomaly {
  ReadingAnomaly({
    required this.id,
    required this.readingId,
    required this.flagType,
    required this.severity,
    required this.reason,
    required this.reviewStatus,
  });
  final String id;
  final String readingId;
  final String flagType;
  final String severity;
  final String reason;
  final String reviewStatus;

  factory ReadingAnomaly.fromJson(Map<String, dynamic> json) => ReadingAnomaly(
        id: json['id'] as String? ?? '',
        readingId: json['readingId'] as String? ?? '',
        flagType: json['flagType'] as String? ?? '',
        severity: json['severity'] as String? ?? 'medium',
        reason: json['reason'] as String? ?? '',
        reviewStatus: json['reviewStatus'] as String? ?? 'open',
      );
}
