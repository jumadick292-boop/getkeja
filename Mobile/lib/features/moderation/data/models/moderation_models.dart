// Task 16.11 — moderator queue/detail models (backend-backed, no local data).
import 'package:json_annotation/json_annotation.dart';

part 'moderation_models.g.dart';

@JsonSerializable()
class ModerationQueueItem {
  const ModerationQueueItem({
    required this.listingId,
    this.title,
    this.description,
    this.status,
    this.rentAmount,
    this.pricingFrequency,
    this.createdAt,
    this.updatedAt,
    this.propertyId,
    this.propertyTitle,
    this.city,
    this.county,
    this.marketCategory,
    this.propertyTypeKey,
    this.listingIntent,
    this.intendedAudience,
    this.listingScope,
    this.advertisedAmount,
    this.advertisedCurrency,
  });

  factory ModerationQueueItem.fromJson(Map<String, dynamic> json) =>
      _$ModerationQueueItemFromJson(json);

  final String listingId;
  final String? title;
  final String? description;
  final String? status;
  final num? rentAmount;
  final String? pricingFrequency;
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final String? propertyId;
  final String? propertyTitle;
  final String? city;
  final String? county;
  final String? marketCategory;
  final String? propertyTypeKey;
  final String? listingIntent;
  final String? intendedAudience;
  final String? listingScope;
  final num? advertisedAmount;
  final String? advertisedCurrency;
}

@JsonSerializable()
class ModerationReview {
  const ModerationReview({
    required this.id,
    required this.decision,
    this.reason,
    this.reviewerId,
    this.createdAt,
  });

  factory ModerationReview.fromJson(Map<String, dynamic> json) =>
      _$ModerationReviewFromJson(json);

  final String id;
  final String decision;
  final String? reason;
  @JsonKey(name: 'reviewerId')
  final String? reviewerId;
  final DateTime? createdAt;
}

@JsonSerializable()
class PublicationIssueModel {
  const PublicationIssueModel({required this.code, this.message});

  factory PublicationIssueModel.fromJson(Map<String, dynamic> json) =>
      _$PublicationIssueModelFromJson(json);

  final String code;
  final String? message;
}

@JsonSerializable()
class ModerationDetail {
  const ModerationDetail({
    required this.listing,
    this.property,
    this.pricing = const <dynamic>[],
    this.history = const <ModerationReview>[],
    this.publication,
  });

  factory ModerationDetail.fromJson(Map<String, dynamic> json) =>
      _$ModerationDetailFromJson(json);

  @JsonKey(name: 'listing')
  final Map<String, dynamic> listing;
  @JsonKey(name: 'property')
  final Map<String, dynamic>? property;
  @JsonKey(name: 'pricing')
  final List<dynamic> pricing;
  @JsonKey(name: 'history')
  final List<ModerationReview> history;
  @JsonKey(name: 'publication')
  final Map<String, dynamic>? publication;

  bool? get publicationOk => publication?['ok'] as bool?;

  List<PublicationIssueModel> get publicationDetails {
    final raw = publication?['details'];
    if (raw is List) {
      return raw
          .whereType<Map>()
          .map((e) => PublicationIssueModel.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    return const <PublicationIssueModel>[];
  }
}
@JsonSerializable()
class BulkItemResult {
  const BulkItemResult({required this.listingId, required this.ok, this.code, this.message});

  factory BulkItemResult.fromJson(Map<String, dynamic> json) =>
      _$BulkItemResultFromJson(json);

  final String listingId;
  final bool ok;
  final String? code;
  final String? message;
}

@JsonSerializable()
class BulkModerationResult {
  const BulkModerationResult({
    this.items = const <BulkItemResult>[],
    this.approved = 0,
    this.rejected = 0,
    this.failed = 0,
  });

  factory BulkModerationResult.fromJson(Map<String, dynamic> json) =>
      _$BulkModerationResultFromJson(json);

  final List<BulkItemResult> items;
  final int approved;
  final int rejected;
  final int failed;

  int get succeeded => approved + rejected;
}
