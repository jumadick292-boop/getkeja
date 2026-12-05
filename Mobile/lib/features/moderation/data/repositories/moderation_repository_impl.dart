// Task 16.11 — moderation repository implementation.
import '../datasources/moderation_remote_datasource.dart';
import '../models/moderation_models.dart';
import '../../domain/repositories/moderation_repository.dart';

class ModerationRepositoryImpl implements ModerationRepository {
  ModerationRepositoryImpl(this._remote);

  final ModerationRemoteDataSource _remote;

  @override
  Future<({List<ModerationQueueItem> items, int total})> getQueue({
    String status = 'pending_review',
    int limit = 20,
    int offset = 0,
  }) =>
      _remote.getQueue(status: status, limit: limit, offset: offset);

  @override
  Future<ModerationDetail> getDetail(String listingId) => _remote.getDetail(listingId);

  @override
  Future<Map<String, dynamic>> approve(String listingId) => _remote.approve(listingId);

  @override
  Future<Map<String, dynamic>> reject(String listingId, String reason) =>
      _remote.reject(listingId, reason);

  @override
  Future<List<ModerationReview>> getHistory(String listingId) => _remote.getHistory(listingId);

  @override
  Future<BulkModerationResult> bulkApprove(List<String> listingIds) => _remote.bulkApprove(listingIds);

  @override
  Future<BulkModerationResult> bulkReject(List<String> listingIds, String reason) => _remote.bulkReject(listingIds, reason);
}