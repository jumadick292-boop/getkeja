// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'moderation_models.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

ModerationQueueItem _$ModerationQueueItemFromJson(Map<String, dynamic> json) =>
    ModerationQueueItem(
      listingId: json['listingId'] as String,
      title: json['title'] as String?,
      description: json['description'] as String?,
      status: json['status'] as String?,
      rentAmount: json['rentAmount'] as num?,
      pricingFrequency: json['pricingFrequency'] as String?,
      createdAt: json['createdAt'] == null
          ? null
          : DateTime.parse(json['createdAt'] as String),
      updatedAt: json['updatedAt'] == null
          ? null
          : DateTime.parse(json['updatedAt'] as String),
      propertyId: json['propertyId'] as String?,
      propertyTitle: json['propertyTitle'] as String?,
      city: json['city'] as String?,
      county: json['county'] as String?,
      marketCategory: json['marketCategory'] as String?,
      propertyTypeKey: json['propertyTypeKey'] as String?,
      listingIntent: json['listingIntent'] as String?,
      intendedAudience: json['intendedAudience'] as String?,
      listingScope: json['listingScope'] as String?,
      advertisedAmount: json['advertisedAmount'] as num?,
      advertisedCurrency: json['advertisedCurrency'] as String?,
    );

Map<String, dynamic> _$ModerationQueueItemToJson(
  ModerationQueueItem instance,
) => <String, dynamic>{
  'listingId': instance.listingId,
  'title': instance.title,
  'description': instance.description,
  'status': instance.status,
  'rentAmount': instance.rentAmount,
  'pricingFrequency': instance.pricingFrequency,
  'createdAt': instance.createdAt?.toIso8601String(),
  'updatedAt': instance.updatedAt?.toIso8601String(),
  'propertyId': instance.propertyId,
  'propertyTitle': instance.propertyTitle,
  'city': instance.city,
  'county': instance.county,
  'marketCategory': instance.marketCategory,
  'propertyTypeKey': instance.propertyTypeKey,
  'listingIntent': instance.listingIntent,
  'intendedAudience': instance.intendedAudience,
  'listingScope': instance.listingScope,
  'advertisedAmount': instance.advertisedAmount,
  'advertisedCurrency': instance.advertisedCurrency,
};

ModerationReview _$ModerationReviewFromJson(Map<String, dynamic> json) =>
    ModerationReview(
      id: json['id'] as String,
      decision: json['decision'] as String,
      reason: json['reason'] as String?,
      reviewerId: json['reviewerId'] as String?,
      createdAt: json['createdAt'] == null
          ? null
          : DateTime.parse(json['createdAt'] as String),
    );

Map<String, dynamic> _$ModerationReviewToJson(ModerationReview instance) =>
    <String, dynamic>{
      'id': instance.id,
      'decision': instance.decision,
      'reason': instance.reason,
      'reviewerId': instance.reviewerId,
      'createdAt': instance.createdAt?.toIso8601String(),
    };

PublicationIssueModel _$PublicationIssueModelFromJson(
  Map<String, dynamic> json,
) => PublicationIssueModel(
  code: json['code'] as String,
  message: json['message'] as String?,
);

Map<String, dynamic> _$PublicationIssueModelToJson(
  PublicationIssueModel instance,
) => <String, dynamic>{'code': instance.code, 'message': instance.message};

ModerationDetail _$ModerationDetailFromJson(Map<String, dynamic> json) =>
    ModerationDetail(
      listing: json['listing'] as Map<String, dynamic>,
      property: json['property'] as Map<String, dynamic>?,
      pricing: json['pricing'] as List<dynamic>? ?? const <dynamic>[],
      history:
          (json['history'] as List<dynamic>?)
              ?.map((e) => ModerationReview.fromJson(e as Map<String, dynamic>))
              .toList() ??
          const <ModerationReview>[],
      publication: json['publication'] as Map<String, dynamic>?,
    );

Map<String, dynamic> _$ModerationDetailToJson(ModerationDetail instance) =>
    <String, dynamic>{
      'listing': instance.listing,
      'property': instance.property,
      'pricing': instance.pricing,
      'history': instance.history,
      'publication': instance.publication,
    };

BulkItemResult _$BulkItemResultFromJson(Map<String, dynamic> json) =>
    BulkItemResult(
      listingId: json['listingId'] as String,
      ok: json['ok'] as bool,
      code: json['code'] as String?,
      message: json['message'] as String?,
    );

Map<String, dynamic> _$BulkItemResultToJson(BulkItemResult instance) =>
    <String, dynamic>{
      'listingId': instance.listingId,
      'ok': instance.ok,
      'code': instance.code,
      'message': instance.message,
    };

BulkModerationResult _$BulkModerationResultFromJson(
  Map<String, dynamic> json,
) => BulkModerationResult(
  items:
      (json['items'] as List<dynamic>?)
          ?.map((e) => BulkItemResult.fromJson(e as Map<String, dynamic>))
          .toList() ??
      const <BulkItemResult>[],
  approved: (json['approved'] as num?)?.toInt() ?? 0,
  rejected: (json['rejected'] as num?)?.toInt() ?? 0,
  failed: (json['failed'] as num?)?.toInt() ?? 0,
);

Map<String, dynamic> _$BulkModerationResultToJson(
  BulkModerationResult instance,
) => <String, dynamic>{
  'items': instance.items,
  'approved': instance.approved,
  'rejected': instance.rejected,
  'failed': instance.failed,
};
