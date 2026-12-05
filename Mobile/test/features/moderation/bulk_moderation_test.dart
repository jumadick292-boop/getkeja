// Task 16.13 — moderator bulk selection, actions and itemized results.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/moderation/data/models/moderation_models.dart';
import 'package:get_keja_mobile/features/moderation/domain/repositories/moderation_repository.dart';
import 'package:get_keja_mobile/features/moderation/presentation/pages/moderator_queue_page.dart';
import 'package:get_keja_mobile/features/moderation/presentation/state/moderation_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';

import '../../support/test_auth_notifier.dart';

class _FakeRepo implements ModerationRepository {
  _FakeRepo({this.items = const []});
  final List<ModerationQueueItem> items;
  int bulkApproveCalls = 0;
  int bulkRejectCalls = 0;
  BulkModerationResult approveResult = const BulkModerationResult(approved: 2);
  BulkModerationResult rejectResult = const BulkModerationResult(
    rejected: 1,
    failed: 1,
  );

  @override
  Future<({List<ModerationQueueItem> items, int total})> getQueue({
    String status = 'pending_review',
    int limit = 20,
    int offset = 0,
  }) async =>
      (items: items.skip(offset).take(limit).toList(), total: items.length);

  @override
  Future<ModerationDetail> getDetail(String listingId) async =>
      const ModerationDetail(listing: {});

  @override
  Future<Map<String, dynamic>> approve(String listingId) async => {};

  @override
  Future<Map<String, dynamic>> reject(String listingId, String reason) async =>
      {};

  @override
  Future<List<ModerationReview>> getHistory(String listingId) async => [];

  @override
  Future<BulkModerationResult> bulkApprove(List<String> listingIds) async {
    bulkApproveCalls++;
    return approveResult;
  }

  @override
  Future<BulkModerationResult> bulkReject(
    List<String> listingIds,
    String reason,
  ) async {
    bulkRejectCalls++;
    return rejectResult;
  }
}

ModerationQueueItem _item(String id) =>
    ModerationQueueItem(listingId: id, title: 'L$id');

ProviderContainer _container(_FakeRepo repo) {
  final c = ProviderContainer(
    overrides: [
      moderationRepositoryProvider.overrideWithValue(repo),
      authNotifierProvider.overrideWith((ref) => AuthenticatedTestNotifier()),
    ],
  );
  addTearDown(c.dispose);
  return c;
}

void main() {
  group('selection', () {
    test('toggle, select all and clear use stable ids', () async {
      final repo = _FakeRepo(items: [_item('a'), _item('b')]);
      final c = _container(repo);
      final n = c.read(moderationNotifierProvider.notifier);
      await n.loadQueue(refresh: true);
      n.toggleSelect('a');
      n.toggleSelect('b');
      expect(n.state.selected, {'a', 'b'});
      n.clearSelection();
      expect(n.state.selected, isEmpty);
      n.selectAllVisible();
      expect(n.state.selected, {'a', 'b'});
    });

    test('refresh reconciles stale selections', () async {
      final repo = _FakeRepo(items: [_item('a')]);
      final c = _container(repo);
      final n = c.read(moderationNotifierProvider.notifier);
      await n.loadQueue(refresh: true);
      n.toggleSelect('a');
      n.toggleSelect('gone');
      repo.items.clear();
      repo.items.add(_item('a'));
      await n.loadQueue(refresh: true);
      expect(n.state.selected, {'a'});
    });
  });

  group('bulk actions', () {
    test('approve calls backend, stores result and clears selection', () async {
      final repo = _FakeRepo(items: [_item('a'), _item('b')]);
      final c = _container(repo);
      final n = c.read(moderationNotifierProvider.notifier);
      await n.loadQueue(refresh: true);
      n.selectAllVisible();
      await n.bulkApprove();
      expect(repo.bulkApproveCalls, 1);
      expect(n.state.bulkResult?.approved, 2);
      expect(n.state.selected, isEmpty);
    });

    test('reject requires a reason and does not call backend', () async {
      final repo = _FakeRepo(items: [_item('a')]);
      final c = _container(repo);
      final n = c.read(moderationNotifierProvider.notifier);
      await n.loadQueue(refresh: true);
      n.toggleSelect('a');
      await n.bulkReject('  ');
      expect(repo.bulkRejectCalls, 0);
      expect(n.state.bulkError, isNotNull);
    });

    test('partial success is preserved in the result', () async {
      final repo = _FakeRepo(items: [_item('a'), _item('b')]);
      final c = _container(repo);
      final n = c.read(moderationNotifierProvider.notifier);
      await n.loadQueue(refresh: true);
      n.selectAllVisible();
      await n.bulkReject('reason');
      expect(n.state.bulkResult?.rejected, 1);
      expect(n.state.bulkResult?.failed, 1);
      expect(n.state.bulkResult?.succeeded, 1);
    });

    test('prevents duplicate submission while running', () async {
      final repo = _FakeRepo(items: [_item('a')]);
      final c = _container(repo);
      final n = c.read(moderationNotifierProvider.notifier);
      await n.loadQueue(refresh: true);
      n.toggleSelect('a');
      final f1 = n.bulkApprove();
      final f2 = n.bulkApprove();
      await Future.wait([f1, f2]);
      expect(repo.bulkApproveCalls, 1);
    });
  });

  testWidgets('queue shows selection count and bulk controls', (tester) async {
    final repo = _FakeRepo(items: [_item('a')]);
    final c = _container(repo);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: c,
        child: MaterialApp(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const ModeratorQueuePage(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byType(Checkbox), findsOneWidget);
    await tester.tap(find.byType(Checkbox));
    await tester.pumpAndSettle();
    expect(find.textContaining('selected'), findsWidgets);
    expect(find.text('Approve selected'), findsOneWidget);
  });

  test('swahili labels are localized', () {
    final en = lookupAppLocalizations(const Locale('en'));
    final sw = lookupAppLocalizations(const Locale('sw'));
    expect(sw.bulkApprove, isNot(en.bulkApprove));
    expect(sw.bulkReject, isNot(en.bulkReject));
  });
}
