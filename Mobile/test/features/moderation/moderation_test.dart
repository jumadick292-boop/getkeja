// Task 16.11 — moderator notifier, publication code localization and queue UI.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/features/moderation/data/models/moderation_models.dart';
import 'package:get_keja_mobile/features/moderation/domain/repositories/moderation_repository.dart';
import 'package:get_keja_mobile/features/moderation/presentation/pages/moderator_queue_page.dart';
import 'package:get_keja_mobile/features/moderation/presentation/state/moderation_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/widgets/publication_error_notice.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';
import '../../support/test_auth_notifier.dart';

class _FakeRepo implements ModerationRepository {
  _FakeRepo({this.queueError, this.items = const []});
  final Object? queueError;
  final List<ModerationQueueItem> items;
  int approveCalls = 0;
  int rejectCalls = 0;
  String? lastRejectReason;
  bool rejectThrows = false;

  @override
  Future<({List<ModerationQueueItem> items, int total})> getQueue({
    String status = 'pending_review',
    int limit = 20,
    int offset = 0,
  }) async {
    if (queueError != null) throw queueError!;
    final slice = items.skip(offset).take(limit).toList();
    return (items: slice, total: items.length);
  }

  @override
  Future<ModerationDetail> getDetail(String listingId) async {
    return const ModerationDetail(listing: {});
  }

  @override
  Future<Map<String, dynamic>> approve(String listingId) async {
    approveCalls++;
    return {};
  }

  @override
  Future<Map<String, dynamic>> reject(String listingId, String reason) async {
    rejectCalls++;
    lastRejectReason = reason;
    if (rejectThrows) throw const ForbiddenException('stale');
    return {};
  }

  @override
  Future<List<ModerationReview>> getHistory(String listingId) async => [];

  @override
  Future<BulkModerationResult> bulkApprove(List<String> listingIds) async =>
      const BulkModerationResult();

  @override
  Future<BulkModerationResult> bulkReject(
    List<String> listingIds,
    String reason,
  ) async => const BulkModerationResult();
}

ModerationQueueItem _item(String id, {String? title}) =>
    ModerationQueueItem(listingId: id, title: title ?? 'L$id');

void main() {
  group('publication code localization', () {
    final en = lookupAppLocalizations(const Locale('en'));
    final sw = lookupAppLocalizations(const Locale('sw'));

    test('maps known codes to actionable localized views', () {
      expect(
        publicationIssueView(en, 'PRICE_MISSING')?.section,
        PublicationSection.pricing,
      );
      expect(
        publicationIssueView(en, 'LOCATION_INCOMPLETE')?.section,
        PublicationSection.location,
      );
      expect(
        publicationIssueView(en, 'LAND_DETAILS_INCOMPLETE')?.section,
        PublicationSection.land,
      );
      expect(
        publicationIssueView(en, 'CLASSIFICATION_INVALID')?.section,
        PublicationSection.classification,
      );
      expect(
        publicationIssueView(en, 'INVENTORY_UNAVAILABLE')?.section,
        PublicationSection.inventory,
      );
    });

    test('unknown codes fall back to null (safe generic message)', () {
      expect(publicationIssueView(en, 'SOMETHING_NEW'), isNull);
    });

    test('swahili rendering differs from english', () {
      expect(
        publicationIssueView(sw, 'PRICE_MISSING')!.message,
        isNot(publicationIssueView(en, 'PRICE_MISSING')!.message),
      );
    });
  });

  group('ModerationNotifier', () {
    test('loads queue and paginates', () async {
      final repo = _FakeRepo(items: [_item('1'), _item('2'), _item('3')]);
      final container = ProviderContainer(
        overrides: [moderationRepositoryProvider.overrideWithValue(repo)],
      );
      addTearDown(container.dispose);
      final notifier = container.read(moderationNotifierProvider.notifier);
      await notifier.loadQueue(refresh: true);
      expect(notifier.state.items.length, 3);
      expect(notifier.state.total, 3);
      expect(notifier.state.hasMore, false);
    });

    test('surfaces queue errors', () async {
      final repo = _FakeRepo(queueError: 'boom');
      final container = ProviderContainer(
        overrides: [moderationRepositoryProvider.overrideWithValue(repo)],
      );
      addTearDown(container.dispose);
      final notifier = container.read(moderationNotifierProvider.notifier);
      await notifier.loadQueue(refresh: true);
      expect(notifier.state.error, isNotNull);
      expect(notifier.state.items, isEmpty);
    });

    test('rejects without a reason without calling the backend', () async {
      final repo = _FakeRepo();
      final container = ProviderContainer(
        overrides: [moderationRepositoryProvider.overrideWithValue(repo)],
      );
      addTearDown(container.dispose);
      final notifier = container.read(moderationNotifierProvider.notifier);
      final ok = await notifier.reject('l1', '   ');
      expect(ok, false);
      expect(repo.rejectCalls, 0);
    });

    test('approve sets success and refreshes', () async {
      final repo = _FakeRepo(items: [_item('1')]);
      final container = ProviderContainer(
        overrides: [moderationRepositoryProvider.overrideWithValue(repo)],
      );
      addTearDown(container.dispose);
      final notifier = container.read(moderationNotifierProvider.notifier);
      final ok = await notifier.approve('l1');
      expect(ok, true);
      expect(repo.approveCalls, 1);
      expect(notifier.state.actionSucceeded, true);
    });

    test('stale decision surfaces action error', () async {
      final repo = _FakeRepo()..rejectThrows = true;
      final container = ProviderContainer(
        overrides: [moderationRepositoryProvider.overrideWithValue(repo)],
      );
      addTearDown(container.dispose);
      final notifier = container.read(moderationNotifierProvider.notifier);
      final ok = await notifier.reject('l1', 'reason');
      expect(ok, false);
      expect(notifier.state.actionError, isNotNull);
    });
  });

  testWidgets('queue renders empty state', (tester) async {
    final container = ProviderContainer(
      overrides: [
        moderationRepositoryProvider.overrideWithValue(_FakeRepo()),
        authNotifierProvider.overrideWith((ref) => AuthenticatedTestNotifier()),
      ],
    );
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const ModeratorQueuePage(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('No listings awaiting review'), findsOneWidget);
  });

  testWidgets('moderation queue fits phone and tablet with enlarged text', (
    tester,
  ) async {
    const viewports = [
      Size(320, 568),
      Size(360, 800),
      Size(430, 932),
      Size(1024, 768),
    ];
    const longTitle =
        'Three-bedroom family apartment near schools and public transport';
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    for (final viewport in viewports) {
      tester.view.physicalSize = viewport;
      tester.view.devicePixelRatio = 1;
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moderationRepositoryProvider.overrideWithValue(
              _FakeRepo(items: [_item('long-listing', title: longTitle)]),
            ),
            authNotifierProvider.overrideWith(
              (ref) => AuthenticatedTestNotifier(),
            ),
          ],
          child: MaterialApp(
            locale: const Locale('en'),
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(
                context,
              ).copyWith(textScaler: const TextScaler.linear(1.5)),
              child: child!,
            ),
            home: const ModeratorQueuePage(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
    }
  });
}
