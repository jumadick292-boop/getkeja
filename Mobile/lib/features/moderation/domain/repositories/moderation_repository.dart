// Task 16.11 — moderation repository contract.
import '../../data/models/moderation_models.dart';

abstract class ModerationRepository {
  Future<({List<ModerationQueueItem> items, int total})> getQueue({
    String status,
    int limit,
    int offset,
  });

  Future<ModerationDetail> getDetail(String listingId);

  Future<Map<String, dynamic>> approve(String listingId);

  Future<Map<String, dynamic>> reject(String listingId, String reason);

  Future<List<ModerationReview>> getHistory(String listingId);

  Future<BulkModerationResult> bulkApprove(List<String> listingIds);

  Future<BulkModerationResult> bulkReject(List<String> listingIds, String reason);
}