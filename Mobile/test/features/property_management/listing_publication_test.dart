// Task 16.8 — publication/moderation UX: localized status labels, status
// filter chips, and notifier status actions (submit-for-review, delete).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/property_management/data/models/property_model.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/domain/repositories/property_repository.dart';
import 'package:get_keja_mobile/features/property_management/presentation/pages/listings_page.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/widgets/listing_status_labels.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class _FakeRepo implements PropertyRepository {
  _FakeRepo({this.listings = const []});
  final List<PropertyListing> listings;
  String? lastAction;
  String? deletedId;

  @override
  Future<List<Property>> getProperties({String? status, String? city}) async => [];

  @override
  Future<List<PropertyListing>> getListings({
    String? propertyId,
    String? status,
    String? propertyType,
    String? city,
    String? county,
    num? rentMin,
    num? rentMax,
    int? bedrooms,
    bool? furnished,
    int? limit,
    int? offset,
  }) async =>
      listings;

  @override
  Future<PropertyListing> setListingStatus({
    required String listingId,
    required String action,
    String? reason,
  }) async {
    lastAction = action;
    return PropertyListingModel(id: listingId, propertyId: 'p1', title: 't', status: 'pending_review');
  }

  @override
  Future<void> deleteListing(String listingId) async {
    deletedId = listingId;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) =>
      throw UnimplementedError(invocation.memberName.toString());
}

Widget _wrap(Widget child, _FakeRepo repo, {Locale locale = const Locale('en')}) =>
    ProviderScope(
      overrides: [propertyRepositoryProvider.overrideWithValue(repo)],
      child: MaterialApp(
        locale: locale,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: child,
      ),
    );

void main() {
  test('listingStatusLabel localizes every status (en + sw)', () {
    final en = lookupAppLocalizations(const Locale('en'));
    final sw = lookupAppLocalizations(const Locale('sw'));
    expect(listingStatusLabel(en, 'draft'), 'Draft');
    expect(listingStatusLabel(en, 'pending_review'), 'Pending review');
    expect(listingStatusLabel(en, 'rejected'), 'Rejected');
    expect(listingStatusLabel(en, 'published'), 'Published');
    expect(listingStatusLabel(sw, 'pending_review'), 'Inasubiri ukaguzi');
    expect(listingStatusLabel(sw, 'rejected'), 'Imekataliwa');
  });

  test('notifier submitListingForReview calls submit-review', () async {
    final repo = _FakeRepo();
    final container = ProviderContainer(
      overrides: [propertyRepositoryProvider.overrideWithValue(repo)],
    );
    addTearDown(container.dispose);
    await container.read(propertyNotifierProvider.notifier).submitListingForReview(listingId: 'l1');
    expect(repo.lastAction, 'submit-review');
  });

  test('notifier deleteListing calls repository', () async {
    final repo = _FakeRepo();
    final container = ProviderContainer(
      overrides: [propertyRepositoryProvider.overrideWithValue(repo)],
    );
    addTearDown(container.dispose);
    await container.read(propertyNotifierProvider.notifier).deleteListing(listingId: 'l1');
    expect(repo.deletedId, 'l1');
  });

  testWidgets('listings page shows localized status chips', (tester) async {
    final repo = _FakeRepo(listings: [
      PropertyListingModel(id: 'a', propertyId: 'p1', title: 'A', status: 'draft'),
      PropertyListingModel(id: 'b', propertyId: 'p1', title: 'B', status: 'pending_review'),
      PropertyListingModel(id: 'c', propertyId: 'p1', title: 'C', status: 'rejected'),
    ]);
    await tester.pumpWidget(_wrap(const ListingsPage(), repo));
    await tester.pumpAndSettle();
    expect(find.text('Pending review'), findsWidgets);
    expect(find.text('Rejected'), findsWidgets);
    expect(find.text('Draft'), findsWidgets);
  });
}