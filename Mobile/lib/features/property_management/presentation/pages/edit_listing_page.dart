library features.property_management.presentation.pages.edit_listing_page;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/presentation/pages/create_listing_page.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';

/// Loads the listing by id and reuses [CreateListingPage] in edit mode so the
/// create and edit workflows share one scope-selection implementation
/// (Task 16.3). The property, scope, pricing and classification are preserved.
class EditListingPage extends ConsumerStatefulWidget {
  const EditListingPage({super.key, required this.listingId});

  final String listingId;

  @override
  ConsumerState<EditListingPage> createState() => _EditListingPageState();
}

class _EditListingPageState extends ConsumerState<EditListingPage> {
  @override
  void initState() {
    super.initState();
    Future.microtask(() async {
      final listings = ref.read(listingsProvider);
      if (!listings.any((l) => l.id == widget.listingId)) {
        await ref
            .read(propertyNotifierProvider.notifier)
            .loadListings();
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final listings = ref.watch(listingsProvider);
    final error = ref.watch(propertyErrorProvider);

    PropertyListing? listing;
    for (final item in listings) {
      if (item.id == widget.listingId) {
        listing = item;
        break;
      }
    }

    if (listing != null) {
      return CreateListingPage(existing: listing);
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Edit listing')),
      body: SafeArea(
        child: Padding(
          padding: AppSpacing.screenPadding,
          child: error != null
              ? AppNotice(message: error, type: NoticeType.error)
              : const Center(child: CircularProgressIndicator()),
        ),
      ),
    );
  }
}