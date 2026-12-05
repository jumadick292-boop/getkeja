// Task 16.11 — moderator state: queue, detail, approve/reject.
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';

import '../../data/datasources/moderation_remote_datasource.dart';
import '../../data/models/moderation_models.dart';
import '../../data/repositories/moderation_repository_impl.dart';
import '../../domain/repositories/moderation_repository.dart';

final moderationRepositoryProvider = Provider<ModerationRepository>((ref) {
  final apiClient = ref.watch(apiClientProvider);
  return ModerationRepositoryImpl(ModerationRemoteDataSource(apiClient.dio));
});

class ModerationState {
  const ModerationState({
    this.items = const <ModerationQueueItem>[],
    this.total = 0,
    this.status = 'pending_review',
    this.offset = 0,
    this.isLoading = false,
    this.isLoadingMore = false,
    this.error,
    this.detail,
    this.isDetailLoading = false,
    this.detailError,
    this.actionInProgress = false,
    this.actionError,
    this.actionSucceeded = false,
    this.selected = const <String>{},
    this.bulkInProgress = false,
    this.bulkResult,
    this.bulkError,
  });

  final List<ModerationQueueItem> items;
  final int total;
  final String status;
  final int offset;
  final bool isLoading;
  final bool isLoadingMore;
  final String? error;
  final ModerationDetail? detail;
  final bool isDetailLoading;
  final String? detailError;
  final bool actionInProgress;
  final String? actionError;
  final bool actionSucceeded;
  final Set<String> selected;
  final bool bulkInProgress;
  final BulkModerationResult? bulkResult;
  final String? bulkError;

  bool get hasMore => items.length < total;

  ModerationState copyWith({
    List<ModerationQueueItem>? items,
    int? total,
    String? status,
    int? offset,
    bool? isLoading,
    bool? isLoadingMore,
    String? error,
    ModerationDetail? detail,
    bool? isDetailLoading,
    String? detailError,
    bool? actionInProgress,
    String? actionError,
    bool? actionSucceeded,
    Set<String>? selected,
    bool? bulkInProgress,
    BulkModerationResult? bulkResult,
    String? bulkError,
    bool clearBulk = false,
    bool clearError = false,
    bool clearDetail = false,
    bool clearDetailError = false,
    bool clearActionError = false,
  }) {
    return ModerationState(
      items: items ?? this.items,
      total: total ?? this.total,
      status: status ?? this.status,
      offset: offset ?? this.offset,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      error: clearError ? null : (error ?? this.error),
      detail: clearDetail ? null : (detail ?? this.detail),
      isDetailLoading: isDetailLoading ?? this.isDetailLoading,
      detailError: clearDetailError ? null : (detailError ?? this.detailError),
      actionInProgress: actionInProgress ?? this.actionInProgress,
      actionError: clearActionError ? null : (actionError ?? this.actionError),
      actionSucceeded: actionSucceeded ?? this.actionSucceeded,
      selected: selected ?? this.selected,
      bulkInProgress: bulkInProgress ?? this.bulkInProgress,
      bulkResult: clearBulk ? null : (bulkResult ?? this.bulkResult),
      bulkError: bulkError,
    );
  }
}

class ModerationNotifier extends Notifier<ModerationState> {
  ModerationRepository get _repo => ref.read(moderationRepositoryProvider);

  @override
  ModerationState build() => const ModerationState();
  static const int _pageSize = 20;

  Future<void> loadQueue({bool refresh = true}) async {
    state = state.copyWith(
      isLoading: true,
      isLoadingMore: !refresh,
      clearError: true,
      offset: refresh ? 0 : state.offset,
    );
    try {
      final result = await _repo.getQueue(
        status: state.status,
        limit: _pageSize,
        offset: refresh ? 0 : state.offset,
      );
      final merged = refresh ? result.items : [...state.items, ...result.items];
      final actionable = merged.map((e) => e.listingId).toSet();
      final reconciled = state.selected.where(actionable.contains).toSet();
      state = state.copyWith(
        items: merged,
        total: result.total,
        offset: merged.length,
        isLoading: false,
        isLoadingMore: false,
        selected: reconciled,
      );
    } catch (error) {
      state = state.copyWith(isLoading: false, isLoadingMore: false, error: error.toString());
    }
  }

  Future<void> loadMore() async {
    if (state.isLoading || state.isLoadingMore || !state.hasMore) return;
    await loadQueue(refresh: false);
  }

  Future<void> setStatus(String status) async {
    state = state.copyWith(status: status, items: <ModerationQueueItem>[], total: 0, offset: 0);
    await loadQueue(refresh: true);
  }

  Future<void> openDetail(String listingId) async {
    state = state.copyWith(isDetailLoading: true, clearDetailError: true, clearDetail: true);
    try {
      final detail = await _repo.getDetail(listingId);
      state = state.copyWith(detail: detail, isDetailLoading: false);
    } catch (error) {
      state = state.copyWith(isDetailLoading: false, detailError: error.toString());
    }
  }

  Future<bool> approve(String listingId) async {
    if (state.actionInProgress) return false;
    state = state.copyWith(actionInProgress: true, clearActionError: true, actionSucceeded: false);
    try {
      await _repo.approve(listingId);
      state = state.copyWith(actionInProgress: false, actionSucceeded: true);
      await loadQueue(refresh: true);
      return true;
    } catch (error) {
      state = state.copyWith(actionInProgress: false, actionError: error.toString());
      return false;
    }
  }

  Future<bool> reject(String listingId, String reason) async {
    if (state.actionInProgress) return false;
    if (reason.trim().isEmpty) {
      state = state.copyWith(actionError: 'A rejection reason is required');
      return false;
    }
    state = state.copyWith(actionInProgress: true, clearActionError: true, actionSucceeded: false);
    try {
      await _repo.reject(listingId, reason.trim());
      state = state.copyWith(actionInProgress: false, actionSucceeded: true);
      await loadQueue(refresh: true);
      return true;
    } catch (error) {
      state = state.copyWith(actionInProgress: false, actionError: error.toString());
      return false;
    }
  }

  void toggleSelect(String listingId) {
    final next = {...state.selected};
    if (!next.remove(listingId)) next.add(listingId);
    state = state.copyWith(selected: next);
  }

  void selectAllVisible() {
    state = state.copyWith(selected: state.items.map((e) => e.listingId).toSet());
  }

  void clearSelection() {
    state = state.copyWith(selected: <String>{});
  }

  Future<void> bulkApprove() async {
    if (state.bulkInProgress || state.selected.isEmpty) return;
    final ids = state.selected.toList();
    state = state.copyWith(bulkInProgress: true, clearBulk: true, bulkError: null);
    try {
      final result = await _repo.bulkApprove(ids);
      state = state.copyWith(bulkInProgress: false, bulkResult: result, selected: <String>{});
      await loadQueue(refresh: true);
    } catch (error) {
      state = state.copyWith(bulkInProgress: false, bulkError: error.toString());
    }
  }

  Future<void> bulkReject(String reason) async {
    if (state.bulkInProgress || state.selected.isEmpty) return;
    if (reason.trim().isEmpty) {
      state = state.copyWith(bulkError: 'A rejection reason is required');
      return;
    }
    final ids = state.selected.toList();
    state = state.copyWith(bulkInProgress: true, clearBulk: true, bulkError: null);
    try {
      final result = await _repo.bulkReject(ids, reason.trim());
      state = state.copyWith(bulkInProgress: false, bulkResult: result, selected: <String>{});
      await loadQueue(refresh: true);
    } catch (error) {
      state = state.copyWith(bulkInProgress: false, bulkError: error.toString());
    }
  }

  void clearAction() {
    state = state.copyWith(clearActionError: true, actionSucceeded: false);
  }
}

final moderationNotifierProvider =
    NotifierProvider<ModerationNotifier, ModerationState>(ModerationNotifier.new);
final moderationHistoryProvider =
    FutureProvider.family<List<ModerationReview>, String>((ref, listingId) {
  return ref.watch(moderationRepositoryProvider).getHistory(listingId);
});
