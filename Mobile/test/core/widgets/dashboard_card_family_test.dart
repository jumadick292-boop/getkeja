import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_card_family.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

void main() {
  testWidgets(
    'provider card omits unsupported claims and exposes real action',
    (tester) async {
      var requested = false;
      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(
            body: ServiceProviderCard(
              name: 'FreshFold Laundry',
              category: 'Laundry',
              location: 'Westlands, Nairobi',
              onTap: () {},
              actionLabel: 'Request service',
              onAction: () => requested = true,
            ),
          ),
        ),
      );

      expect(find.text('FreshFold Laundry'), findsOneWidget);
      expect(find.text('Westlands, Nairobi'), findsOneWidget);
      expect(find.textContaining('★'), findsNothing);
      expect(find.text('Verified'), findsNothing);
      await tester.tap(find.text('Request service'));
      expect(requested, isTrue);
    },
  );

  testWidgets('provider card renders bounded portfolio previews and counts', (
    tester,
  ) async {
    var viewedProfile = false;
    var openedPhoto = false;
    var openedVideo = false;
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: Scaffold(
          body: SingleChildScrollView(
            child: ServiceProviderCard(
              name: 'Clean & Green Organisation',
              category: 'Cleaning',
              location: 'Nairobi',
              verified: true,
              imageUrl: 'https://example.test/logo.png',
              photoCount: 8,
              videoCount: 2,
              onViewProfile: () => viewedProfile = true,
              portfolioPreviews: [
                ServiceProviderPortfolioPreview(
                  url: 'https://example.test/photo.jpg',
                  onTap: () => openedPhoto = true,
                ),
                ServiceProviderPortfolioPreview(
                  url: 'https://example.test/video.jpg',
                  isVideo: true,
                  onTap: () => openedVideo = true,
                ),
              ],
              onTap: () {},
            ),
          ),
        ),
      ),
    );

    expect(find.text('Clean & Green Organisation'), findsOneWidget);
    expect(find.text('8 photos · 2 videos'), findsOneWidget);
    expect(find.text('View profile'), findsOneWidget);
    final cardTapTargets = find.descendant(
      of: find.byType(ListView),
      matching: find.byType(InkWell),
    );
    expect(cardTapTargets, findsNWidgets(2));
    await tester.tap(cardTapTargets.at(0));
    expect(openedPhoto, isTrue);
    await tester.tap(cardTapTargets.at(1));
    expect(openedVideo, isTrue);
    await tester.tap(find.text('View profile'));
    expect(viewedProfile, isTrue);
  });

  testWidgets(
    'provider card remains identity-only for empty or missing media',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(
            body: ServiceProviderCard(
              name: 'Independent Provider',
              category: 'Solar',
              onTap: () {},
            ),
          ),
        ),
      );

      expect(find.text('Independent Provider'), findsOneWidget);
      expect(find.text('View profile'), findsNothing);
    },
  );

  testWidgets('workflow card uses supplied backend status and action', (
    tester,
  ) async {
    var opened = false;
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: Scaffold(
          body: WorkflowRecordCard(
            title: 'Bathroom repair',
            subtitle: 'Nairobi · 12 Nov',
            status: 'IN_PROGRESS',
            onTap: () => opened = true,
          ),
        ),
      ),
    );

    expect(find.text('Bathroom repair'), findsOneWidget);
    expect(find.text('IN PROGRESS'), findsOneWidget);
    await tester.tap(find.text('Bathroom repair'));
    expect(opened, isTrue);
  });

  testWidgets('timeline renders recorded events and intentional empty state', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: AppTimeline(
            entries: const [
              AppTimelineEntry(
                title: 'Application submitted',
                timestamp: '2026-11-29',
                tone: AppTimelineTone.info,
              ),
              AppTimelineEntry(
                title: 'Under review',
                tone: AppTimelineTone.warning,
              ),
            ],
          ),
        ),
      ),
    );

    expect(find.text('Application submitted'), findsOneWidget);
    expect(find.text('Under review'), findsOneWidget);
    expect(
      find.byWidgetPredicate(
        (widget) =>
            widget is Semantics &&
            widget.properties.label == 'Application submitted, 2026-11-29',
      ),
      findsOneWidget,
    );

    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: AppTimeline(entries: [], emptyMessage: 'No updates yet.'),
        ),
      ),
    );
    expect(find.text('No updates yet.'), findsOneWidget);
  });

  testWidgets('shared confirmation dialog returns the selected action', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(home: Scaffold(body: Text('Host'))),
    );
    final context = tester.element(find.text('Host'));
    final result = showAppConfirmationDialog(
      context: context,
      title: 'Withdraw application?',
      message: 'This cannot be undone.',
      confirmLabel: 'Withdraw',
      cancelLabel: 'Cancel',
      destructive: true,
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Withdraw'));
    await tester.pumpAndSettle();
    expect(await result, isTrue);
  });
}
