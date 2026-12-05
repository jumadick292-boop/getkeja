import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/house_seeker/domain/entities/house_seeker_models.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/state/house_seeker_state.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/widgets/format_utils.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/widgets/listing_price_label.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class HouseSeekerListingDetailPage extends ConsumerWidget {
  const HouseSeekerListingDetailPage({super.key, required this.listingId});

  final String listingId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final detailAsync = ref.watch(houseSeekerListingDetailProvider(listingId));
    final relatedAsync = ref.watch(
      houseSeekerRelatedListingsProvider(listingId),
    );

    return Scaffold(
      backgroundColor: AppColors.pageBackground,
      body: detailAsync.when(
        data: (listing) =>
            _DetailContent(listing: listing, relatedAsync: relatedAsync),
        loading: () => const _LoadingBody(),
        error: (error, _) => _ErrorBody(
          message: _errorMessage(error, l10n),
          onRetry: () =>
              ref.invalidate(houseSeekerListingDetailProvider(listingId)),
        ),
      ),
      bottomNavigationBar: detailAsync.maybeWhen(
        data: (listing) => _ContactBar(listing: listing),
        orElse: () => null,
      ),
    );
  }

  String _errorMessage(Object error, AppLocalizations l10n) {
    final message = error.toString();
    if (message.contains('not found') || message.contains('404')) {
      return l10n.propertyNotFound;
    }
    return l10n.couldNotLoadProperty;
  }
}

class _LoadingBody extends StatelessWidget {
  const _LoadingBody();

  @override
  Widget build(BuildContext context) {
    return const Center(child: AppLoadingIndicator());
  }
}

class _ErrorBody extends StatelessWidget {
  const _ErrorBody({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: AppNotice(
          message: message,
          type: NoticeType.error,
          actionLabel: l10n.retry,
          onAction: onRetry,
        ),
      ),
    );
  }
}

class _DetailContent extends ConsumerStatefulWidget {
  const _DetailContent({required this.listing, required this.relatedAsync});

  final ListingDetailModel listing;
  final AsyncValue<List<ListingCardModel>> relatedAsync;

  @override
  ConsumerState<_DetailContent> createState() => _DetailContentState();
}

class _DetailContentState extends ConsumerState<_DetailContent> {
  bool _descriptionExpanded = false;
  bool _amenitiesExpanded = false;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);

    return CustomScrollView(
      slivers: <Widget>[
        SliverAppBar(
          expandedHeight: 340,
          pinned: true,
          backgroundColor: theme.colorScheme.surface,
          foregroundColor: AppColors.navy,
          flexibleSpace: FlexibleSpaceBar(
            background: _ImageGallery(images: widget.listing.images),
          ),
          actions: <Widget>[
            IconButton(
              icon: const Icon(Icons.share_outlined),
              tooltip: l10n.shareProperty,
              onPressed: () => _share(context, widget.listing),
            ),
            IconButton(
              icon: const Icon(Icons.flag_outlined),
              tooltip: l10n.reportListing,
              onPressed: () =>
                  _showReportSheet(context, ref: ref, listing: widget.listing),
            ),
          ],
        ),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.lg),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Expanded(
                      child: Text(
                        widget.listing.title ??
                            widget.listing.propertyTitle ??
                            l10n.propertyDetails,
                        style: AppTypography.headlineSmall.copyWith(
                          color: AppColors.navy,
                          fontWeight: FontWeight.w700,
                        ),
                        softWrap: true,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Flexible(
                      child: Text(
                        widget.listing.rentAmount == null &&
                                widget.listing.pricing == null
                            ? l10n.priceOnRequest
                            : listingPriceLabel(
                                widget.listing,
                                format: formatPrice,
                              ),
                        style: AppTypography.titleLarge.copyWith(
                          color: AppColors.brand,
                          fontWeight: FontWeight.w700,
                        ),
                        softWrap: true,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                if (widget.listing.locationLabel != null)
                  Row(
                    children: <Widget>[
                      const Icon(
                        Icons.location_on_outlined,
                        size: 18,
                        color: AppColors.mutedText,
                      ),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          widget.listing.locationLabel!,
                          style: AppTypography.bodyMedium.copyWith(
                            color: AppColors.mutedText,
                          ),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                const SizedBox(height: AppSpacing.lg),
                _AttributesRow(listing: widget.listing),
                const SizedBox(height: AppSpacing.lg),
                // Description section
                if (_hasDescription(widget.listing)) ...<Widget>[
                  AppSectionHeader(
                    title: l10n.aboutThisHome,
                    action: _descriptionExpanded
                        ? l10n.readLess
                        : l10n.readMore,
                    onAction: () => setState(
                      () => _descriptionExpanded = !_descriptionExpanded,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  Text(
                    _descriptionText(widget.listing),
                    style: AppTypography.bodyMedium.copyWith(
                      color: AppColors.text,
                      height: 1.5,
                    ),
                    maxLines: _descriptionExpanded ? null : 3,
                    overflow: _descriptionExpanded
                        ? null
                        : TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: AppSpacing.lg),
                ],
                // Residential / commercial / student / short-stay structured details (Task 15.2 / 15.3 / 15.4 / 15.5)
                if (_residentialRows(widget.listing, l10n).isNotEmpty ||
                    _commercialRows(widget.listing).isNotEmpty ||
                    _studentRows(widget.listing).isNotEmpty ||
                    _shortStayRows(widget.listing).isNotEmpty ||
                    _landRows(widget.listing, l10n).isNotEmpty) ...<Widget>[
                  AppSectionHeader(title: l10n.propertyDetails),
                  const SizedBox(height: AppSpacing.sm),
                  ..._residentialRows(
                    widget.listing,
                    l10n,
                  ).map((row) => _DetailRow(label: row.$1, value: row.$2)),
                  ..._commercialRows(
                    widget.listing,
                  ).map((row) => _DetailRow(label: row.$1, value: row.$2)),
                  ..._studentRows(
                    widget.listing,
                  ).map((row) => _DetailRow(label: row.$1, value: row.$2)),
                  ..._shortStayRows(
                    widget.listing,
                  ).map((row) => _DetailRow(label: row.$1, value: row.$2)),
                  ..._landRows(
                    widget.listing,
                    l10n,
                  ).map((row) => _DetailRow(label: row.$1, value: row.$2)),
                  const SizedBox(height: AppSpacing.lg),
                ],
                // Amenities section
                if ((widget.listing.amenities.isNotEmpty ||
                    widget.listing.features.isNotEmpty)) ...<Widget>[
                  AppSectionHeader(
                    title: l10n.amenitiesAndFeatures,
                    action: _amenitiesExpanded
                        ? l10n.showLessAmenities
                        : l10n.showAllAmenities,
                    onAction: () => setState(
                      () => _amenitiesExpanded = !_amenitiesExpanded,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  Wrap(
                    spacing: AppSpacing.sm,
                    runSpacing: AppSpacing.sm,
                    children: _amenityItems(widget.listing)
                        .take(
                          _amenitiesExpanded
                              ? _amenityItems(widget.listing).length
                              : 6,
                        )
                        .map((a) => _AmenityChip(label: a))
                        .toList(),
                  ),
                  if (_amenityItems(widget.listing).length > 6 &&
                      !_amenitiesExpanded) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    TextButton(
                      onPressed: () =>
                          setState(() => _amenitiesExpanded = true),
                      child: Text(l10n.showAllAmenities),
                    ),
                  ],
                  const SizedBox(height: AppSpacing.lg),
                ],
                // Video section
                if (widget.listing.hasVideo) ...<Widget>[
                  AppSectionHeader(title: l10n.gallery),
                  const SizedBox(height: AppSpacing.sm),
                  SizedBox(
                    height: 200,
                    child: ListView.builder(
                      scrollDirection: Axis.horizontal,
                      itemCount: widget.listing.videos.length,
                      itemBuilder: (context, index) {
                        final video = widget.listing.videos[index];
                        return _VideoCard(video: video);
                      },
                    ),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                ],
                // Details card
                if (_hasDetails(widget.listing)) ...<Widget>[
                  AppSectionHeader(title: l10n.listingDetails),
                  const SizedBox(height: AppSpacing.sm),
                  AppCard(
                    child: Column(children: _detailRows(widget.listing, l10n)),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                ],
                // Listed by
                if (widget.listing.landlordFirstName != null) ...<Widget>[
                  AppSectionHeader(title: l10n.listedBy),
                  const SizedBox(height: AppSpacing.sm),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Row(
                          children: <Widget>[
                            CircleAvatar(
                              backgroundColor: AppColors.brandTint,
                              child: Text(
                                widget
                                    .listing
                                    .landlordFirstName!
                                    .characters
                                    .first
                                    .toUpperCase(),
                                style: AppTypography.titleMedium.copyWith(
                                  color: AppColors.brand,
                                ),
                              ),
                            ),
                            const SizedBox(width: AppSpacing.md),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  Text(
                                    widget.listing.landlordFirstName!,
                                    style: AppTypography.titleSmall.copyWith(
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                  Text(
                                    l10n.propertyOwner,
                                    style: AppTypography.bodySmall.copyWith(
                                      color: AppColors.mutedText,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: AppSpacing.md),
                        Row(
                          children: <Widget>[
                            Expanded(
                              child: OutlinedButton.icon(
                                onPressed: () =>
                                    _openEnquiry(context, ref, widget.listing),
                                icon: const Icon(Icons.forum_outlined),
                                label: Text(l10n.enquire),
                              ),
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            Expanded(
                              child: OutlinedButton.icon(
                                onPressed: () =>
                                    _openMessage(context, ref, widget.listing),
                                icon: const Icon(Icons.chat_bubble_outline),
                                label: Text(l10n.message),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                ],
                // Location + map
                if (_hasLocation(widget.listing)) ...<Widget>[
                  AppSectionHeader(title: l10n.location),
                  const SizedBox(height: AppSpacing.sm),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          widget.listing.address ??
                              widget.listing.locationLabel!,
                          style: AppTypography.bodyMedium,
                        ),
                        const SizedBox(height: AppSpacing.md),
                        if (_hasCoordinates(widget.listing)) ...<Widget>[
                          SizedBox(
                            height: 200,
                            child: _MapPreview(
                              latitude: widget.listing.latitude!,
                              longitude: widget.listing.longitude!,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          TextButton.icon(
                            onPressed: () =>
                                _viewOnMap(context, widget.listing),
                            icon: const Icon(Icons.map_outlined, size: 18),
                            label: Text(l10n.viewOnMap),
                          ),
                        ] else ...<Widget>[
                          AppNotice(
                            message: l10n.mapPreviewUnavailable,
                            type: NoticeType.info,
                          ),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                ],
                // Related properties
                widget.relatedAsync.when(
                  data: (related) {
                    if (related.isEmpty) return const SizedBox.shrink();
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        AppSectionHeader(
                          title: l10n.relatedProperties,
                          action: null,
                          onAction: null,
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        SizedBox(
                          height: 260,
                          child: ListView.builder(
                            scrollDirection: Axis.horizontal,
                            itemCount: related.length,
                            itemBuilder: (context, index) {
                              final relatedListing = related[index];
                              return _RelatedPropertyCard(
                                listing: relatedListing,
                                onTap: () => context.pushNamed(
                                  'house-seeker-listing-detail',
                                  pathParameters: <String, String>{
                                    'listingId': relatedListing.listingId,
                                  },
                                ),
                              );
                            },
                          ),
                        ),
                        const SizedBox(height: AppSpacing.lg),
                      ],
                    );
                  },
                  loading: () => const SizedBox.shrink(),
                  error: (_, __) => const SizedBox.shrink(),
                ),
                const SizedBox(height: 100),
              ],
            ),
          ),
        ),
      ],
    );
  }

  bool _hasDescription(ListingDetailModel listing) {
    return (listing.description ?? '').isNotEmpty ||
        (listing.propertyDescription ?? '').isNotEmpty ||
        (listing.unitDescription ?? '').isNotEmpty;
  }

  String _descriptionText(ListingDetailModel listing) {
    return listing.description ??
        listing.unitDescription ??
        listing.propertyDescription ??
        '';
  }

  bool _hasDetails(ListingDetailModel listing) {
    return listing.depositAmount != null ||
        listing.furnished != null ||
        listing.petPolicy != null ||
        listing.smokingAllowed != null ||
        listing.availableFrom != null ||
        listing.unitNumber != null;
  }

  List<Widget> _detailRows(ListingDetailModel listing, AppLocalizations l10n) {
    final rows = <Widget>[];
    if (listing.depositAmount != null) {
      rows.add(
        _DetailRow(
          label: l10n.deposit,
          value: formatPrice(listing.depositAmount),
        ),
      );
    }
    if (listing.furnished != null) {
      rows.add(
        _DetailRow(
          label: 'Furnishing',
          value: listing.furnished! ? l10n.furnished : l10n.unfurnished,
        ),
      );
    }
    if (listing.petPolicy != null && listing.petPolicy!.isNotEmpty) {
      rows.add(
        _DetailRow(
          label: l10n.petPolicy,
          value: humanizeEnum(listing.petPolicy),
        ),
      );
    }
    if (listing.smokingAllowed != null) {
      rows.add(
        _DetailRow(
          label: l10n.smoking,
          value: listing.smokingAllowed! ? 'Allowed' : 'Not allowed',
        ),
      );
    }
    if (listing.availableFrom != null) {
      rows.add(
        _DetailRow(
          label: l10n.availableFrom,
          value: formatDateLabel(listing.availableFrom),
        ),
      );
    }
    if (listing.unitNumber != null && listing.unitNumber!.isNotEmpty) {
      rows.add(_DetailRow(label: 'Unit', value: listing.unitNumber!));
    }
    return rows;
  }

  bool _hasLocation(ListingDetailModel listing) {
    return (listing.address != null && listing.address!.isNotEmpty) ||
        listing.locationLabel != null ||
        _hasCoordinates(listing);
  }

  bool _hasCoordinates(ListingDetailModel listing) {
    return listing.latitude != null && listing.longitude != null;
  }

  List<String> _amenityItems(ListingDetailModel listing) {
    final items = <String>[];
    items.addAll(listing.amenities);
    items.addAll(listing.features);
    return items.toSet().toList();
  }

  String _localizeAudience(AppLocalizations? l10n, String key) {
    if (l10n == null) return key;
    switch (key) {
      case 'students':
        return l10n.audienceStudents;
      case 'professionals':
        return l10n.audienceProfessionals;
      case 'families':
        return l10n.audienceFamilies;
      case 'tourists':
        return l10n.audienceTourists;
      case 'general':
      default:
        return l10n.audienceGeneral;
    }
  }

  List<(String, String)> _residentialRows(
    ListingDetailModel listing, [
    AppLocalizations? l10n,
  ]) {
    final d = listing.residentialDetails;
    if (d == null) return const [];
    final rows = <(String, String)>[];
    String? str(dynamic v) => v == null ? null : v.toString();
    int? asInt(dynamic v) =>
        v is num ? v.toInt() : int.tryParse(v?.toString() ?? '');
    if (listing.propertyTypeKey != null)
      rows.add(('Property type', listing.propertyTypeKey!));
    if (listing.listingIntent != null)
      rows.add(('Listing intent', listing.listingIntent!));
    if (listing.listingScope != null && listing.listingScope != 'property') {
      rows.add(('Listing scope', listing.listingScope!));
    }
    final inventoryIdentity =
        listing.inventoryLabel ?? listing.roomLabel ?? listing.bedLabel;
    if (inventoryIdentity != null)
      rows.add(('Advertised unit', inventoryIdentity));
    if (listing.effectiveCategory != null) {
      rows.add(('Category', listing.effectiveCategory!));
    }
    if (listing.intendedAudience != null &&
        listing.intendedAudience != 'general') {
      final label = l10n == null ? 'Intended for' : l10n.intendedFor;
      rows.add((label, _localizeAudience(l10n, listing.intendedAudience!)));
    }
    final beds = asInt(d['bedrooms']);
    if (beds != null) rows.add(('Bedrooms', beds.toString()));
    final baths = asInt(d['bathrooms']);
    if (baths != null) rows.add(('Bathrooms', baths.toString()));
    final toilets = asInt(d['toilets']);
    if (toilets != null) rows.add(('Toilets', toilets.toString()));
    final living = asInt(d['livingRooms']);
    if (living != null) rows.add(('Living rooms', living.toString()));
    final kitchenType = str(d['kitchenType']);
    if (kitchenType != null)
      rows.add(('Kitchen', kitchenType.replaceAll('_', ' ')));
    final condition = str(d['condition']);
    if (condition != null)
      rows.add(('Condition', condition.replaceAll('_', ' ')));
    final furnished = str(d['furnishedStatus']);
    if (furnished != null)
      rows.add(('Furnishing', furnished.replaceAll('_', ' ')));
    final size = str(d['propertySize']);
    final unit = str(d['sizeUnit']);
    if (size != null) rows.add(('Size', unit != null ? '$size $unit' : size));
    final availability =
        listing.availabilityStatus ?? str(d['availabilityStatus']);
    if (availability != null)
      rows.add(('Availability', availability.replaceAll('_', ' ')));
    final amenities = (d['amenities'] as List?)?.length ?? 0;
    if (amenities > 0) rows.add(('Amenities', '$amenities available'));
    return rows;
  }

  List<(String, String)> _landRows(
    ListingDetailModel listing,
    AppLocalizations l10n,
  ) {
    final d = listing.landDetails;
    if (d == null) return const [];
    final rows = <(String, String)>[];
    String? str(dynamic v) => v == null ? null : v.toString();
    final area = d['area'];
    final unit = str(d['areaUnit']) ?? 'sqm';
    if (area != null) {
      final areaText = area is num
          ? (area == area.roundToDouble()
                ? area.toInt().toString()
                : area.toString())
          : area.toString();
      rows.add((l10n.landArea, '$areaText ${_landUnitLabel(unit)}'));
    }
    final tenure = str(d['tenure']);
    if (tenure != null)
      rows.add((l10n.landTenure, tenure.replaceAll('_', ' ')));
    final use = str(d['landUse']);
    if (use != null) rows.add((l10n.landUse, use.replaceAll('_', ' ')));
    final plotRef = str(d['plotRef']);
    if (plotRef != null) rows.add((l10n.landPlotRef, plotRef));
    final zoning = str(d['zoning']);
    if (zoning != null) rows.add((l10n.landZoning, zoning));
    final access = str(d['accessRoad']);
    if (access != null) rows.add((l10n.landAccessRoad, access));
    final utilities = str(d['utilities']);
    if (utilities != null) rows.add((l10n.landUtilities, utilities));
    final topography = str(d['topography']);
    if (topography != null) rows.add((l10n.landTopography, topography));
    if (d['waterAvailable'] == true) {
      rows.add((l10n.landWaterAvailable, 'Yes'));
    }
    return rows;
  }

  String _landUnitLabel(String unit) {
    switch (unit) {
      case 'acres':
        return 'acres';
      case 'hectares':
        return 'ha';
      case 'sqft':
        return 'sqft';
      case 'sqm':
      default:
        return 'sqm';
    }
  }

  List<(String, String)> _commercialRows(ListingDetailModel listing) {
    final d = listing.commercialDetails;
    if (d == null) return const [];
    final rows = <(String, String)>[];
    String? str(dynamic v) => v == null ? null : v.toString();
    int? asInt(dynamic v) =>
        v is num ? v.toInt() : int.tryParse(v?.toString() ?? '');
    if (listing.propertyTypeKey != null)
      rows.add(('Commercial type', listing.propertyTypeKey!));
    if (listing.listingIntent != null)
      rows.add(('Listing intent', listing.listingIntent!));
    if (listing.listingScope != null && listing.listingScope != 'property') {
      rows.add(('Listing scope', listing.listingScope!));
    }
    final inventoryIdentity =
        listing.inventoryLabel ?? listing.roomLabel ?? listing.bedLabel;
    if (inventoryIdentity != null)
      rows.add(('Advertised unit', inventoryIdentity));
    if (listing.effectiveCategory != null) {
      rows.add(('Category', listing.effectiveCategory!));
    }
    final area = str(d['floorArea']);
    final unit = str(d['sizeUnit']);
    if (area != null)
      rows.add(('Floor area', unit != null ? '$area $unit' : area));
    final floors = asInt(d['numberOfFloors']);
    if (floors != null) rows.add(('Floors', floors.toString()));
    final officeRooms = asInt(d['officeRooms']);
    if (officeRooms != null) rows.add(('Office rooms', officeRooms.toString()));
    final meeting = asInt(d['meetingRooms']);
    if (meeting != null) rows.add(('Meeting rooms', meeting.toString()));
    final condition = str(d['condition']);
    if (condition != null)
      rows.add(('Condition', condition.replaceAll('_', ' ')));
    final furnished = str(d['furnishedStatus']);
    if (furnished != null)
      rows.add(('Furnishing', furnished.replaceAll('_', ' ')));
    final layout = str(d['layout']);
    if (layout != null) rows.add(('Layout', layout.replaceAll('_', ' ')));
    final uses = (d['permittedUses'] as List?)?.length ?? 0;
    if (uses > 0) rows.add(('Permitted uses', '$uses declared'));
    final facilities = (d['facilities'] as List?)?.length ?? 0;
    if (facilities > 0) rows.add(('Facilities', '$facilities available'));
    final availability =
        listing.availabilityStatus ?? str(d['availabilityStatus']);
    if (availability != null)
      rows.add(('Availability', availability.replaceAll('_', ' ')));
    return rows;
  }

  List<(String, String)> _studentRows(ListingDetailModel listing) {
    final d = listing.studentDetails;
    if (d == null &&
        listing.availableBeds == null &&
        listing.roomLabel == null &&
        listing.bedLabel == null) {
      return const [];
    }
    final rows = <(String, String)>[];
    String? str(dynamic v) => v == null ? null : v.toString();
    if (listing.propertyTypeKey != null)
      rows.add(('Accommodation type', listing.propertyTypeKey!));
    if (listing.roomLabel != null) rows.add(('Room', listing.roomLabel!));
    if (listing.bedLabel != null) rows.add(('Bed', listing.bedLabel!));
    if (d != null) {
      final name = str(d['name']);
      if (name != null && name.isNotEmpty)
        rows.add(('Hostel / residence', name));
      final gender = str(d['genderPolicy']);
      if (gender != null)
        rows.add(('Gender policy', gender.replaceAll('_', ' ')));
      final furnished = str(d['furnishedStatus']);
      if (furnished != null)
        rows.add(('Furnishing', furnished.replaceAll('_', ' ')));
      final condition = str(d['condition']);
      if (condition != null)
        rows.add(('Condition', condition.replaceAll('_', ' ')));
      final institution = str(d['institutionName']);
      if (institution != null && institution.isNotEmpty)
        rows.add(('Institution', institution));
      final campus = str(d['campusName']);
      if (campus != null && campus.isNotEmpty) rows.add(('Campus', campus));
      final dist = str(d['distanceToCampus']);
      final unit = str(d['distanceUnit']);
      if (dist != null)
        rows.add(('Distance to campus', unit != null ? '$dist $unit' : dist));
      final facilities = (d['facilities'] as List?)?.length ?? 0;
      if (facilities > 0) rows.add(('Facilities', '$facilities available'));
      final rules = d['rules'];
      if (rules is Map && rules.isNotEmpty)
        rows.add(('House rules', '${rules.length} provided'));
      final priceUnit = str(d['priceUnit']) ?? listing.studentPriceUnit;
      if (priceUnit != null)
        rows.add(('Price basis', priceUnit.replaceAll('_', ' ')));
    }
    final available = listing.availableBeds;
    final total = listing.totalBeds;
    if (available != null) {
      rows.add((
        'Available bed spaces',
        total != null ? '$available of $total' : '$available',
      ));
    }
    final availability =
        listing.availabilityStatus ??
        (d != null ? str(d['availabilityStatus']) : null);
    if (availability != null)
      rows.add(('Availability', availability.replaceAll('_', ' ')));
    return rows;
  }

  List<(String, String)> _shortStayRows(ListingDetailModel listing) {
    final d = listing.shortStayDetails;
    if (d == null) return const [];
    final rows = <(String, String)>[];
    String? str(dynamic v) => v == null ? null : v.toString();
    int? asInt(dynamic v) =>
        v is num ? v.toInt() : int.tryParse(v?.toString() ?? '');
    if (listing.propertyTypeKey != null)
      rows.add(('Accommodation type', listing.propertyTypeKey!));
    final name = str(d['name']);
    if (name != null && name.isNotEmpty) rows.add(('Accommodation', name));
    final furnished = str(d['furnishedStatus']);
    if (furnished != null)
      rows.add(('Furnishing', furnished.replaceAll('_', ' ')));
    final condition = str(d['condition']);
    if (condition != null)
      rows.add(('Condition', condition.replaceAll('_', ' ')));
    final bedrooms = asInt(d['bedrooms']);
    if (bedrooms != null) rows.add(('Bedrooms', bedrooms.toString()));
    final bathrooms = asInt(d['bathrooms']);
    if (bathrooms != null) rows.add(('Bathrooms', bathrooms.toString()));
    final beds = asInt(d['beds']);
    if (beds != null) rows.add(('Beds', beds.toString()));
    final maxGuests = asInt(d['maxGuests']) ?? listing.shortStayMaxGuests;
    if (maxGuests != null) rows.add(('Guest capacity', maxGuests.toString()));
    final kitchen = str(d['kitchenType']);
    if (kitchen != null) rows.add(('Kitchen', kitchen.replaceAll('_', ' ')));
    final suitable = (d['suitableFor'] as List?)?.length ?? 0;
    if (suitable > 0) rows.add(('Suitable for', '$suitable group(s)'));
    final facilities = (d['facilities'] as List?)?.length ?? 0;
    if (facilities > 0) rows.add(('Amenities', '$facilities available'));
    final services = d['services'];
    if (services is Map && services.isNotEmpty)
      rows.add(('Services', '${services.length} declared'));
    final checkIn = str(d['checkInTime']);
    final checkOut = str(d['checkOutTime']);
    if (checkIn != null || checkOut != null) {
      rows.add(('Check-in / out', '${checkIn ?? '—'} / ${checkOut ?? '—'}'));
    }
    final cancellation = str(d['cancellationPolicy']);
    if (cancellation != null)
      rows.add(('Cancellation', cancellation.replaceAll('_', ' ')));
    final priceUnit = str(d['priceUnit']) ?? listing.shortStayPriceUnit;
    if (priceUnit != null)
      rows.add(('Price basis', priceUnit.replaceAll('_', ' ')));
    final cleaningFee = str(d['cleaningFee']);
    if (cleaningFee != null)
      rows.add(('Cleaning fee', '${d['currency'] ?? 'KES'} $cleaningFee'));
    final deposit = str(d['securityDeposit']);
    if (deposit != null)
      rows.add(('Security deposit', '${d['currency'] ?? 'KES'} $deposit'));
    final availability =
        listing.availabilityStatus ?? str(d['availabilityStatus']);
    if (availability != null)
      rows.add(('Availability', availability.replaceAll('_', ' ')));
    return rows;
  }

  void _share(BuildContext context, ListingDetailModel listing) {
    final l10n = AppLocalizations.of(context)!;
    final url =
        'https://getkeja.com/house-seeker/listings/${listing.listingId}';
    try {
      Share.share(
        '${listing.title ?? listing.propertyTitle ?? l10n.propertyDetails}\n$url',
        subject: l10n.shareProperty,
      );
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(l10n.shareNotAvailable)));
      }
    }
  }

  Future<void> _showReportSheet(
    BuildContext context, {
    required WidgetRef ref,
    required ListingDetailModel listing,
  }) async {
    final l10n = AppLocalizations.of(context)!;
    String? reason;
    final detailsController = TextEditingController();
    final reasons = <(String, String)>[
      ('suspicious', l10n.listingReportSuspicious),
      ('incorrect_info', l10n.listingReportIncorrectInfo),
      ('misleading_photos', l10n.listingReportMisleadingPhotos),
      ('unavailable', l10n.listingReportUnavailable),
      ('fraud', l10n.listingReportFraud),
      ('inappropriate', l10n.listingReportInappropriate),
      ('other', l10n.other),
    ];
    var isSubmitting = false;
    await showAppBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (context) => StatefulBuilder(
        builder: (context, setSheetState) => Padding(
          padding: EdgeInsets.only(
            left: AppSpacing.lg,
            right: AppSpacing.lg,
            top: AppSpacing.lg,
            bottom: MediaQuery.of(context).viewInsets.bottom + AppSpacing.lg,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Text(l10n.reportListing, style: AppTypography.titleLarge),
              const SizedBox(height: AppSpacing.md),
              ...reasons.map(
                (r) => RadioListTile<String>(
                  value: r.$1,
                  groupValue: reason,
                  contentPadding: EdgeInsets.zero,
                  title: Text(r.$2),
                  onChanged: (value) => setSheetState(() => reason = value),
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              TextField(
                controller: detailsController,
                maxLines: 3,
                decoration: InputDecoration(
                  labelText: l10n.listingReportDetails,
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              PrimaryButton(
                label: l10n.submit,
                isLoading: isSubmitting,
                onPressed: reason == null || isSubmitting
                    ? null
                    : () async {
                        setSheetState(() => isSubmitting = true);
                        try {
                          await ref
                              .read(houseSeekerRepositoryProvider)
                              .reportListing(
                                listingId: listing.listingId,
                                reason: reason!,
                                details: detailsController.text,
                              );
                          if (context.mounted) {
                            Navigator.of(context).pop();
                          }
                          if (this.mounted) {
                            ScaffoldMessenger.of(this.context).showSnackBar(
                              SnackBar(
                                content: Text(l10n.listingReportSubmitted),
                              ),
                            );
                          }
                        } catch (_) {
                          if (this.mounted) {
                            ScaffoldMessenger.of(this.context).showSnackBar(
                              SnackBar(content: Text(l10n.listingReportFailed)),
                            );
                          }
                        } finally {
                          if (context.mounted) {
                            setSheetState(() => isSubmitting = false);
                          }
                        }
                      },
              ),
            ],
          ),
        ),
      ),
    );
    detailsController.dispose();
  }

  Future<void> _openEnquiry(
    BuildContext context,
    WidgetRef ref,
    ListingDetailModel listing,
  ) async {
    final l10n = AppLocalizations.of(context)!;
    final messageController = TextEditingController();
    final phoneController = TextEditingController();
    final formKey = GlobalKey<FormState>();
    var isSubmitting = false;
    String? submitError;
    await showAppBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) => StatefulBuilder(
        builder: (context, setSheetState) => Padding(
          padding: EdgeInsets.only(
            left: AppSpacing.lg,
            right: AppSpacing.lg,
            top: AppSpacing.lg,
            bottom: MediaQuery.of(context).viewInsets.bottom + AppSpacing.lg,
          ),
          child: Form(
            key: formKey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Text(l10n.enquireAboutHome, style: AppTypography.titleLarge),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  listing.locationLabel ?? l10n.property,
                  style: AppTypography.bodyMedium.copyWith(
                    color: AppColors.mutedText,
                  ),
                ),
                const SizedBox(height: AppSpacing.lg),
                TextFormField(
                  controller: messageController,
                  maxLines: 4,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: InputDecoration(
                    labelText: l10n.messageLandlord,
                    hintText: l10n.enquiryMessageHint,
                    border: const OutlineInputBorder(),
                  ),
                  validator: (value) => value == null || value.trim().isEmpty
                      ? l10n.enterEnquiryMessage
                      : null,
                ),
                const SizedBox(height: AppSpacing.md),
                TextFormField(
                  controller: phoneController,
                  keyboardType: TextInputType.phone,
                  decoration: InputDecoration(
                    labelText: l10n.contactPhoneOptional,
                    hintText: l10n.landlordContactHint,
                    border: const OutlineInputBorder(),
                  ),
                ),
                if (submitError != null) ...[
                  const SizedBox(height: AppSpacing.md),
                  AppNotice(message: submitError!, type: NoticeType.error),
                ],
                const SizedBox(height: AppSpacing.md),
                PrimaryButton(
                  label: l10n.sendEnquiry,
                  isLoading: isSubmitting,
                  onPressed: isSubmitting
                      ? null
                      : () async {
                          if (!(formKey.currentState?.validate() ?? false)) {
                            return;
                          }
                          setSheetState(() {
                            isSubmitting = true;
                            submitError = null;
                          });
                          try {
                            await ref
                                .read(houseSeekerRepositoryProvider)
                                .submitEnquiry(
                                  propertyId: listing.propertyId,
                                  listingId: listing.listingId,
                                  unitId: listing.unitId,
                                  message: messageController.text.trim(),
                                  phone: phoneController.text.trim().isEmpty
                                      ? null
                                      : phoneController.text.trim(),
                                );
                            if (sheetContext.mounted) {
                              Navigator.of(sheetContext).pop();
                            }
                            if (this.mounted) {
                              ScaffoldMessenger.of(this.context).showSnackBar(
                                SnackBar(content: Text(l10n.enquirySent)),
                              );
                            }
                          } catch (_) {
                            if (sheetContext.mounted) {
                              setSheetState(
                                () => submitError = l10n.enquiryFailed,
                              );
                            }
                          } finally {
                            if (sheetContext.mounted) {
                              setSheetState(() => isSubmitting = false);
                            }
                          }
                        },
                ),
              ],
            ),
          ),
        ),
      ),
    );
    messageController.dispose();
    phoneController.dispose();
  }

  Future<void> _openMessage(
    BuildContext context,
    WidgetRef ref,
    ListingDetailModel listing,
  ) async {
    final l10n = AppLocalizations.of(context)!;
    final messageController = TextEditingController();
    final subjectController = TextEditingController();
    final formKey = GlobalKey<FormState>();
    var isSubmitting = false;
    String? submitError;
    final conversationId = await showAppBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) => StatefulBuilder(
        builder: (context, setSheetState) => Padding(
          padding: EdgeInsets.only(
            left: AppSpacing.lg,
            right: AppSpacing.lg,
            top: AppSpacing.lg,
            bottom: MediaQuery.of(context).viewInsets.bottom + AppSpacing.lg,
          ),
          child: Form(
            key: formKey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Text(l10n.messageLandlord, style: AppTypography.titleLarge),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  listing.locationLabel ?? l10n.property,
                  style: AppTypography.bodyMedium.copyWith(
                    color: AppColors.mutedText,
                  ),
                ),
                const SizedBox(height: AppSpacing.lg),
                TextFormField(
                  controller: subjectController,
                  decoration: InputDecoration(
                    labelText: l10n.messageSubjectOptional,
                    border: const OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: AppSpacing.md),
                TextFormField(
                  controller: messageController,
                  maxLines: 4,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: InputDecoration(
                    labelText: l10n.messageLandlord,
                    hintText: l10n.propertyMessageHint,
                    border: const OutlineInputBorder(),
                  ),
                  validator: (value) => value == null || value.trim().isEmpty
                      ? l10n.enterEnquiryMessage
                      : null,
                ),
                if (submitError != null) ...[
                  const SizedBox(height: AppSpacing.md),
                  AppNotice(message: submitError!, type: NoticeType.error),
                ],
                const SizedBox(height: AppSpacing.md),
                PrimaryButton(
                  label: l10n.sendMessageAction,
                  isLoading: isSubmitting,
                  onPressed: isSubmitting
                      ? null
                      : () async {
                          if (!(formKey.currentState?.validate() ?? false)) {
                            return;
                          }
                          setSheetState(() {
                            isSubmitting = true;
                            submitError = null;
                          });
                          try {
                            final result = await ref
                                .read(houseSeekerRepositoryProvider)
                                .startConversation(
                                  propertyId: listing.propertyId,
                                  listingId: listing.listingId,
                                  unitId: listing.unitId,
                                  subject: subjectController.text.trim().isEmpty
                                      ? null
                                      : subjectController.text.trim(),
                                  message: messageController.text.trim(),
                                );
                            if (sheetContext.mounted) {
                              Navigator.of(
                                sheetContext,
                              ).pop(result.conversation.id);
                            }
                          } catch (_) {
                            if (sheetContext.mounted) {
                              setSheetState(
                                () => submitError = l10n.couldNotSendMessage,
                              );
                            }
                          } finally {
                            if (sheetContext.mounted) {
                              setSheetState(() => isSubmitting = false);
                            }
                          }
                        },
                ),
              ],
            ),
          ),
        ),
      ),
    );
    messageController.dispose();
    subjectController.dispose();
    if (conversationId != null && mounted) {
      this.context.pushNamed(
        'house-seeker-conversation',
        pathParameters: <String, String>{'conversationId': conversationId},
      );
    }
  }

  void _viewOnMap(BuildContext context, ListingDetailModel listing) {
    // Open map preview - handled by _MapPreview expansion or external maps
    // Could use url_launcher to open Google Maps web URL
    final l10n = AppLocalizations.of(context)!;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(l10n.mapPreviewUnavailable)));
  }
}

class _ImageGallery extends StatelessWidget {
  const _ImageGallery({required this.images});

  final List<String> images;

  @override
  Widget build(BuildContext context) {
    if (images.isEmpty) {
      return Container(
        color: AppColors.brandTint,
        child: const Center(
          child: Icon(
            Icons.home_work_outlined,
            size: 64,
            color: AppColors.inactive,
          ),
        ),
      );
    }
    return Stack(
      children: <Widget>[
        PageView.builder(
          itemCount: images.length,
          itemBuilder: (context, index) {
            return GestureDetector(
              onTap: () => _openFullScreen(context, index),
              child: Image.network(
                images[index],
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => Container(
                  color: AppColors.brandTint,
                  child: const Icon(
                    Icons.broken_image_outlined,
                    size: 48,
                    color: AppColors.inactive,
                  ),
                ),
                loadingBuilder: (context, child, progress) {
                  if (progress == null) return child;
                  return Container(
                    color: AppColors.brandTint,
                    child: const Center(
                      child: SizedBox(
                        width: 24,
                        height: 24,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      ),
                    ),
                  );
                },
              ),
            );
          },
        ),
        if (images.length > 1)
          Positioned(
            bottom: AppSpacing.sm,
            right: AppSpacing.sm,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              decoration: BoxDecoration(
                color: Colors.black.withValues(alpha: 0.55),
                borderRadius: AppBorderRadius.roundRadius,
              ),
              child: Text(
                '${images.length}',
                style: AppTypography.labelSmall.copyWith(color: Colors.white),
              ),
            ),
          ),
      ],
    );
  }

  void _openFullScreen(BuildContext context, int initialIndex) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        fullscreenDialog: true,
        builder: (_) =>
            _FullScreenGallery(images: images, initialIndex: initialIndex),
      ),
    );
  }
}

class _FullScreenGallery extends StatefulWidget {
  const _FullScreenGallery({required this.images, required this.initialIndex});

  final List<String> images;
  final int initialIndex;

  @override
  State<_FullScreenGallery> createState() => _FullScreenGalleryState();
}

class _FullScreenGalleryState extends State<_FullScreenGallery> {
  late final PageController _controller;
  int _currentIndex = 0;

  @override
  void initState() {
    super.initState();
    _currentIndex = widget.initialIndex;
    _controller = PageController(initialPage: widget.initialIndex);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: Text(
          '${_currentIndex + 1} / ${widget.images.length}',
          style: AppTypography.bodyMedium.copyWith(color: Colors.white),
        ),
        centerTitle: true,
      ),
      body: PageView.builder(
        controller: _controller,
        itemCount: widget.images.length,
        onPageChanged: (index) => setState(() => _currentIndex = index),
        itemBuilder: (context, index) {
          return InteractiveViewer(
            child: Center(
              child: Image.network(
                widget.images[index],
                fit: BoxFit.contain,
                errorBuilder: (_, __, ___) => const Icon(
                  Icons.broken_image_outlined,
                  color: Colors.white54,
                  size: 48,
                ),
                loadingBuilder: (context, child, progress) {
                  if (progress == null) return child;
                  return const SizedBox(
                    width: 32,
                    height: 32,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white54,
                    ),
                  );
                },
              ),
            ),
          );
        },
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: <Widget>[
              IconButton(
                icon: const Icon(Icons.close, color: Colors.white),
                onPressed: () => Navigator.of(context).pop(),
                tooltip: l10n.closeGallery,
              ),
              TextButton.icon(
                icon: const Icon(
                  Icons.photo_library_outlined,
                  color: Colors.white70,
                ),
                label: Text(
                  l10n.gallery,
                  style: const TextStyle(color: Colors.white70),
                ),
                onPressed: () => _controller.jumpToPage(0),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AttributesRow extends StatelessWidget {
  const _AttributesRow({required this.listing});

  final ListingDetailModel listing;

  @override
  Widget build(BuildContext context) {
    final items = <(IconData, String)>[
      if (listing.bedrooms != null)
        (
          Icons.bed_outlined,
          '${listing.bedrooms} ${listing.bedrooms == 1 ? 'bed' : 'beds'}',
        ),
      if (listing.bathrooms != null)
        (
          Icons.bathtub_outlined,
          '${listing.bathrooms!.toStringAsFixed(listing.bathrooms! % 1 == 0 ? 0 : 1)} baths',
        ),
      if (listing.propertyType != null)
        (Icons.apartment_outlined, humanizeEnum(listing.propertyType)),
      if (listing.furnished != null)
        (
          Icons.chair_outlined,
          listing.furnished! ? 'Furnished' : 'Unfurnished',
        ),
    ];
    if (items.isEmpty) return const SizedBox.shrink();
    return Wrap(
      spacing: AppSpacing.md,
      runSpacing: AppSpacing.sm,
      children: items
          .map(
            (item) => Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Icon(item.$1, size: 18, color: AppColors.brand),
                const SizedBox(width: 6),
                Text(
                  item.$2,
                  style: AppTypography.bodyMedium.copyWith(
                    color: AppColors.text,
                  ),
                ),
              ],
            ),
          )
          .toList(),
    );
  }
}

class _AmenityChip extends StatelessWidget {
  const _AmenityChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.md,
        vertical: AppSpacing.sm,
      ),
      decoration: BoxDecoration(
        color: AppColors.brandTint,
        borderRadius: AppBorderRadius.roundRadius,
      ),
      child: Text(
        humanizeEnum(label),
        style: AppTypography.bodySmall.copyWith(color: AppColors.navy),
      ),
    );
  }
}

class _DetailRow extends StatelessWidget {
  const _DetailRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
      child: Row(
        children: <Widget>[
          Expanded(
            child: Text(
              label,
              style: AppTypography.bodyMedium.copyWith(
                color: AppColors.mutedText,
              ),
            ),
          ),
          Text(
            value,
            style: AppTypography.bodyMedium.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

class _MapPreview extends StatelessWidget {
  const _MapPreview({required this.latitude, required this.longitude});

  final double latitude;
  final double longitude;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: AppBorderRadius.mediumRadius,
      child: Stack(
        children: <Widget>[
          // Placeholder map container; actual Google Map widget would require
          // an API key and platform setup. Render a geographic preview card.
          Container(
            color: AppColors.brandTint,
            child: const Center(
              child: Icon(
                Icons.map_outlined,
                size: 48,
                color: AppColors.inactive,
              ),
            ),
          ),
          Positioned(
            left: AppSpacing.sm,
            top: AppSpacing.sm,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              decoration: BoxDecoration(
                color: Colors.black.withValues(alpha: 0.6),
                borderRadius: AppBorderRadius.roundRadius,
              ),
              child: Text(
                '$latitude, $longitude',
                style: AppTypography.labelSmall.copyWith(color: Colors.white),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _RelatedPropertyCard extends StatelessWidget {
  const _RelatedPropertyCard({required this.listing, required this.onTap});

  final ListingCardModel listing;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Container(
        width: 180,
        margin: const EdgeInsets.only(right: AppSpacing.md),
        decoration: BoxDecoration(
          color: AppColors.surfaceWhite,
          borderRadius: AppBorderRadius.largeRadius,
          border: Border.all(color: AppColors.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Stack(
              children: <Widget>[
                ClipRRect(
                  borderRadius: const BorderRadius.vertical(
                    top: Radius.circular(AppBorderRadius.large),
                  ),
                  child: AspectRatio(
                    aspectRatio: 16 / 10,
                    child: _ListingImage(url: listing.primaryImage),
                  ),
                ),
                if (listing.images.length > 1)
                  Positioned(
                    right: AppSpacing.sm,
                    bottom: AppSpacing.sm,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 6,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.55),
                        borderRadius: AppBorderRadius.roundRadius,
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: <Widget>[
                          const Icon(
                            Icons.photo_library_outlined,
                            size: 12,
                            color: Colors.white,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            '${listing.images.length}',
                            style: AppTypography.labelSmall.copyWith(
                              color: Colors.white,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
            Padding(
              padding: AppSpacing.cardPadding,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    listing.title ?? listing.propertyTitle ?? 'Rental listing',
                    style: AppTypography.titleMedium.copyWith(
                      color: AppColors.text,
                      fontWeight: FontWeight.w600,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    listingPriceLabel(listing, format: formatPrice),
                    style: AppTypography.titleMedium.copyWith(
                      color: AppColors.brand,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if (listing.locationLabel != null) ...<Widget>[
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      listing.locationLabel!,
                      style: AppTypography.bodySmall.copyWith(
                        color: AppColors.mutedText,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ListingImage extends StatelessWidget {
  const _ListingImage({required this.url});

  final String? url;

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: <Widget>[
        Container(color: AppColors.brandTint),
        if (url != null && url!.isNotEmpty)
          Image.network(
            url!,
            fit: BoxFit.cover,
            errorBuilder: (_, __, ___) => const _PlaceholderImage(),
            loadingBuilder: (context, child, progress) {
              if (progress == null) return child;
              return Container(
                color: AppColors.brandTint,
                child: const Center(
                  child: SizedBox(
                    width: 24,
                    height: 24,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                ),
              );
            },
          )
        else
          const _PlaceholderImage(),
      ],
    );
  }
}

class _PlaceholderImage extends StatelessWidget {
  const _PlaceholderImage();

  @override
  Widget build(BuildContext context) {
    return Container(
      color: AppColors.brandTint,
      child: const Icon(
        Icons.home_work_outlined,
        size: 48,
        color: AppColors.inactive,
      ),
    );
  }
}

class _ContactBar extends ConsumerWidget {
  const _ContactBar({required this.listing});

  final ListingDetailModel listing;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final savedIds =
        ref.watch(houseSeekerSavedIdsProvider).asData?.value ?? <String>{};
    final comparedIds = ref.watch(houseSeekerComparisonIdsProvider);
    final isSaved = savedIds.contains(listing.listingId);
    final isCompared = comparedIds.contains(listing.listingId);

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Wrap(
          spacing: AppSpacing.sm,
          runSpacing: AppSpacing.sm,
          children: <Widget>[
            OutlinedButton(
              onPressed: () async {
                await ref
                    .read(houseSeekerRepositoryProvider)
                    .saveListing(listing.listingId);
                ref.invalidate(houseSeekerSavedIdsProvider);
                ref.invalidate(houseSeekerSavedListingsProvider);
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text(
                        isSaved ? l10n.propertyUnsaved : l10n.propertySaved,
                      ),
                    ),
                  );
                }
              },
              child: Icon(
                isSaved ? Icons.favorite : Icons.favorite_border,
                color: AppColors.error,
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            OutlinedButton(
              onPressed: () async {
                final added = await ref
                    .read(houseSeekerComparisonProvider.notifier)
                    .add(listing.listingId);
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text(
                        added ? l10n.compareAdded : l10n.compareAlreadyAdded,
                      ),
                    ),
                  );
                }
              },
              child: Icon(
                isCompared
                    ? Icons.compare_arrows
                    : Icons.compare_arrows_outlined,
                color: AppColors.brand,
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            OutlinedButton(
              onPressed: () => _openEnquire(context, ref, listing),
              child: Icon(Icons.message_outlined, color: AppColors.brand),
            ),
            const SizedBox(width: AppSpacing.sm),
            OutlinedButton.icon(
              onPressed: () => _openVisit(context, ref, listing),
              icon: const Icon(Icons.event_outlined),
              label: Text(l10n.requestVisit),
            ),
            const SizedBox(width: AppSpacing.sm),
            OutlinedButton(
              onPressed: () => _openApply(context, ref, listing),
              child: Text(l10n.applyNow),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openVisit(
    BuildContext context,
    WidgetRef ref,
    ListingDetailModel listing,
  ) async {
    final l10n = AppLocalizations.of(context)!;
    final date = await showDatePicker(
      context: context,
      initialDate: DateTime.now().add(const Duration(days: 1)),
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 365)),
    );
    if (date == null || !context.mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.now(),
    );
    if (time == null || !context.mounted) return;
    final scheduled = DateTime(
      date.year,
      date.month,
      date.day,
      time.hour,
      time.minute,
    );
    final notesController = TextEditingController();
    final phoneController = TextEditingController();
    await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surfaceWhite,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(AppBorderRadius.xlarge),
        ),
      ),
      builder: (context) => Padding(
        padding: EdgeInsets.only(
          left: AppSpacing.lg,
          right: AppSpacing.lg,
          top: AppSpacing.lg,
          bottom: MediaQuery.of(context).viewInsets.bottom + AppSpacing.lg,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text(l10n.siteVisitTitle, style: AppTypography.titleLarge),
            const SizedBox(height: AppSpacing.sm),
            Text(
              '${listing.locationLabel ?? l10n.siteVisitProperty} · ${_formatDateTime(scheduled)}',
              style: AppTypography.bodyMedium.copyWith(
                color: AppColors.mutedText,
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            TextField(
              controller: notesController,
              maxLines: 3,
              decoration: const InputDecoration(
                labelText: 'Note to the landlord (optional)',
                hintText: 'Let them know what you would like to see',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            TextField(
              controller: phoneController,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(
                labelText: 'Contact phone (optional)',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            PrimaryButton(
              label: l10n.siteVisitRequestVisit,
              onPressed: () async {
                try {
                  await ref
                      .read(houseSeekerRepositoryProvider)
                      .requestSiteVisit(
                        propertyId: listing.propertyId,
                        listingId: listing.listingId,
                        unitId: listing.unitId,
                        scheduledAt: scheduled.toUtc().toIso8601String(),
                        visitorNotes: notesController.text.trim().isEmpty
                            ? null
                            : notesController.text.trim(),
                        phone: phoneController.text.trim().isEmpty
                            ? null
                            : phoneController.text.trim(),
                      );
                  if (context.mounted) {
                    Navigator.of(context).pop(true);
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(content: Text(l10n.siteVisitSubmitted)),
                    );
                  }
                } catch (error) {
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text('${l10n.siteVisitRequestError}: $error'),
                      ),
                    );
                  }
                }
              },
            ),
            const SizedBox(height: AppSpacing.sm),
            TextButton(
              onPressed: () => Navigator.of(context).pop(false),
              child: const Text('Cancel'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openApply(
    BuildContext context,
    WidgetRef ref,
    ListingDetailModel listing,
  ) async {
    final rentController = TextEditingController(
      text: listing.rentAmount?.toString() ?? '',
    );
    final selectedInventory = <String>[
      if (listing.roomLabel != null) listing.roomLabel!,
      if (listing.bedLabel != null) listing.bedLabel!,
    ].join(' · ');
    final employerController = TextEditingController();
    final incomeController = TextEditingController();
    final startDateController = TextEditingController();
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surfaceWhite,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(AppBorderRadius.xlarge),
        ),
      ),
      builder: (context) => Padding(
        padding: EdgeInsets.only(
          left: AppSpacing.lg,
          right: AppSpacing.lg,
          top: AppSpacing.lg,
          bottom: MediaQuery.of(context).viewInsets.bottom + AppSpacing.lg,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text('Apply for this home', style: AppTypography.titleLarge),
            const SizedBox(height: AppSpacing.sm),
            Text(
              listing.locationLabel ?? 'Property',
              style: AppTypography.bodyMedium.copyWith(
                color: AppColors.mutedText,
              ),
            ),
            if (selectedInventory.isNotEmpty) ...<Widget>[
              const SizedBox(height: AppSpacing.sm),
              Text(
                'Selected room/bed: $selectedInventory',
                style: AppTypography.bodyMedium,
              ),
            ],
            const SizedBox(height: AppSpacing.lg),
            TextField(
              controller: rentController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Proposed monthly rent (KES)',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            TextField(
              controller: startDateController,
              decoration: const InputDecoration(
                labelText: 'Preferred start date (YYYY-MM-DD)',
                hintText: 'e.g. 2026-12-01',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            TextField(
              controller: employerController,
              decoration: const InputDecoration(
                labelText: 'Employer (optional)',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            TextField(
              controller: incomeController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Monthly income (optional)',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            PrimaryButton(
              label: 'Submit application',
              onPressed: () async {
                final rent = num.tryParse(rentController.text.trim());
                final income = num.tryParse(incomeController.text.trim());
                final start = startDateController.text.trim();
                try {
                  await ref
                      .read(houseSeekerRepositoryProvider)
                      .submitApplication(
                        propertyId: listing.propertyId,
                        listingId: listing.listingId,
                        unitId: listing.unitId,
                        proposedRentAmount: rent,
                        preferredStartDate: start.isEmpty ? null : start,
                        employerName: employerController.text.trim().isEmpty
                            ? null
                            : employerController.text.trim(),
                        monthlyIncome: income,
                      );
                  if (context.mounted) {
                    Navigator.of(context).pop();
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Application submitted.')),
                    );
                  }
                } catch (error) {
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text('Could not submit application: $error'),
                      ),
                    );
                  }
                }
              },
            ),
            const SizedBox(height: AppSpacing.sm),
            TextButton(
              onPressed: () => Navigator.of(context).pop(),
              child: const Text('Cancel'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openEnquire(
    BuildContext context,
    WidgetRef ref,
    ListingDetailModel listing,
  ) async {
    final messageController = TextEditingController();
    final phoneController = TextEditingController();
    final result = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surfaceWhite,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(AppBorderRadius.xlarge),
        ),
      ),
      builder: (context) => Padding(
        padding: EdgeInsets.only(
          left: AppSpacing.lg,
          right: AppSpacing.lg,
          top: AppSpacing.lg,
          bottom: MediaQuery.of(context).viewInsets.bottom + AppSpacing.lg,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text('Send enquiry', style: AppTypography.titleLarge),
            const SizedBox(height: AppSpacing.sm),
            Text(
              listing.locationLabel ?? 'Property',
              style: AppTypography.bodyMedium.copyWith(
                color: AppColors.mutedText,
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            TextField(
              controller: messageController,
              maxLines: 3,
              decoration: const InputDecoration(
                labelText: 'Your message',
                hintText: 'Tell the landlord about yourself...',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            TextField(
              controller: phoneController,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(
                labelText: 'Phone number',
                hintText: 'e.g. +254712345678',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            PrimaryButton(
              label: 'Send enquiry',
              onPressed: () async {
                if (messageController.text.trim().isEmpty ||
                    phoneController.text.trim().isEmpty)
                  return;
                try {
                  await ref
                      .read(houseSeekerRepositoryProvider)
                      .submitEnquiry(
                        propertyId: listing.propertyId,
                        listingId: listing.listingId,
                        unitId: listing.unitId,
                        message: messageController.text.trim(),
                        phone: phoneController.text.trim(),
                      );
                  if (context.mounted) {
                    Navigator.of(context).pop(true);
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Enquiry sent.')),
                    );
                  }
                } catch (error) {
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(content: Text('Could not send enquiry: $error')),
                    );
                  }
                }
              },
              isFullWidth: true,
            ),
            const SizedBox(height: AppSpacing.sm),
            TextButton(
              onPressed: () => Navigator.of(context).pop(),
              child: const Text('Cancel'),
            ),
          ],
        ),
      ),
    );
    if (result == true && context.mounted) {
      ref.invalidate(houseSeekerEnquiriesProvider);
    }
  }

  String _formatDateTime(DateTime date) {
    const months = <String>[
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    final hour = date.hour.toString().padLeft(2, '0');
    final minute = date.minute.toString().padLeft(2, '0');
    return '${date.day} ${months[date.month - 1]} at $hour:$minute';
  }
}

class _VideoCard extends StatelessWidget {
  const _VideoCard({required this.video});

  final ListingVideo video;

  Future<void> _openVideo(BuildContext context) async {
    final url = video.url;
    if (url.isEmpty || !context.mounted) return;
    await context.push(
      '/services/providers/video',
      extra: <String, dynamic>{'url': url},
    );
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () => _openVideo(context),
      child: Container(
        width: 260,
        margin: const EdgeInsets.only(right: AppSpacing.sm),
        decoration: BoxDecoration(
          color: AppColors.brandTint,
          borderRadius: AppBorderRadius.roundRadius,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Expanded(
              child: Stack(
                children: <Widget>[
                  Image.network(
                    video.url,
                    fit: BoxFit.cover,
                    width: double.infinity,
                    errorBuilder: (_, __, ___) => Container(
                      color: AppColors.brandTint,
                      child: const Icon(
                        Icons.video_library_outlined,
                        size: 48,
                        color: AppColors.inactive,
                      ),
                    ),
                  ),
                  const Positioned(
                    bottom: 8,
                    right: 8,
                    child: CircleAvatar(
                      radius: 20,
                      backgroundColor: Colors.black54,
                      child: Icon(
                        Icons.play_circle_fill,
                        color: Colors.white,
                        size: 32,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8),
              child: Text(
                video.mimeType != null ? '${video.mimeType}' : 'Video',
                style: AppTypography.labelMedium.copyWith(
                  color: AppColors.mutedText,
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
