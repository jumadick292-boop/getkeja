import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';

import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/core/config/maps_config.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/house_seeker/domain/entities/house_seeker_models.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/state/house_seeker_state.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/widgets/format_utils.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/widgets/price_label_logic.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

/// Task 16.9 — pure marker builder (testable without a platform map). One
/// stable `MarkerId` per listing id, so refreshes never duplicate markers and
/// identity is preserved across camera moves.
Set<Marker> buildMapMarkers(
  List<ListingCardModel> items,
  void Function(String listingId) onSelect,
) {
  final markers = <Marker>{};
  for (final item in items) {
    final lat = item.latitude;
    final lng = item.longitude;
    if (lat == null || lng == null) continue;
    markers.add(
      Marker(
        markerId: MarkerId(item.listingId),
        position: LatLng(lat, lng),
        onTap: () => onSelect(item.listingId),
      ),
    );
  }
  return markers;
}

/// Map-based house-seeker discovery (Task 16.1). Reuses the unified discovery
/// filters (held in [houseSeekerSearchProvider]) and the existing
/// `GET /listings/map` endpoint via [houseSeekerMapProvider]. No duplicate
/// discovery implementation; switching to list keeps the same filters.
class HouseSeekerMapPage extends ConsumerStatefulWidget {
  const HouseSeekerMapPage({super.key});

  @override
  ConsumerState<HouseSeekerMapPage> createState() => _HouseSeekerMapPageState();
}

class _HouseSeekerMapPageState extends ConsumerState<HouseSeekerMapPage> {
  static const LatLng _defaultCenter = LatLng(-1.286389, 36.817223);
  static const Duration _debounce = Duration(milliseconds: 400);

  GoogleMapController? _controller;
  Timer? _debounceTimer;
  bool _ready = false;
  String? _selectedId;

  HouseSeekerFilter get _filter => ref.read(houseSeekerSearchProvider).filter;

  Future<void> _runSearch() async {
    final controller = _controller;
    if (controller == null) return;
    final region = await controller.getVisibleRegion();
    await ref.read(houseSeekerMapProvider.notifier).search(
          north: region.northeast.latitude,
          south: region.southwest.latitude,
          east: region.northeast.longitude,
          west: region.southwest.longitude,
          filter: _filter,
        );
  }

  void _scheduleSearch() {
    _debounceTimer?.cancel();
    _debounceTimer = Timer(_debounce, _runSearch);
  }

  @override
  void dispose() {
    _debounceTimer?.cancel();
    _controller?.dispose();
    super.dispose();
  }

  Set<Marker> _markers() {
    final state = ref.watch(houseSeekerMapProvider);
    return buildMapMarkers(
      state.items,
      (id) => setState(() => _selectedId = id),
    );
  }

  ListingCardModel? get _selected {
    final id = _selectedId;
    if (id == null) return null;
    for (final item in ref.watch(houseSeekerMapProvider).items) {
      if (item.listingId == id) return item;
    }
    return null;
  }

  String _priceLabel(ListingCardModel item) {
    final pricing = item.pricing;
    return cardPriceLabel(
      pricing: pricing == null
          ? null
          : PriceLabelInput(
              amount: pricing.amount,
              priceBasis: pricing.priceBasis,
              priceFrequency: pricing.priceFrequency,
              negotiable: pricing.negotiable,
            ),
      rentAmount: item.rentAmount,
      format: formatPrice,
    );
  }

  void _openDetail(String listingId) {
    context.pushNamed(
      'house-seeker-listing-detail',
      pathParameters: <String, String>{'listingId': listingId},
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    // Task 16.9 — fail safe: without a build-time key, show a clear
    // configuration error instead of a broken/blank GoogleMap.
    if (!MapsConfig.isConfigured) {
      return Scaffold(
        appBar: AppBar(title: const Text('Map search')),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.lg),
            child: AppNotice(
              message: l10n.mapsKeyMissing,
              type: NoticeType.error,
            ),
          ),
        ),
      );
    }
    final mapState = ref.watch(houseSeekerMapProvider);
    final selected = _selected;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Map search'),
        actions: <Widget>[
          IconButton(
            tooltip: 'List view',
            icon: const Icon(Icons.view_list_outlined),
            onPressed: () => context.pushNamed('house-seeker-search'),
          ),
        ],
      ),
      body: Stack(
        children: <Widget>[
          GoogleMap(
            initialCameraPosition: const CameraPosition(
              target: _defaultCenter,
              zoom: 12,
            ),
            markers: _markers(),
            myLocationButtonEnabled: false,
            mapToolbarEnabled: false,
            onMapCreated: (controller) {
              _controller = controller;
              _ready = true;
              _runSearch();
            },
            onCameraIdle: _ready ? _scheduleSearch : null,
          ),
          if (mapState.isLoading)
            const Positioned(
              top: AppSpacing.md,
              right: AppSpacing.md,
              child: SizedBox(
                width: 20,
                height: 20,
                child: CircularProgressIndicator(strokeWidth: 2),
              ),
            ),
          if (mapState.error != null)
            Positioned(
              left: AppSpacing.md,
              right: AppSpacing.md,
              bottom: selected != null ? 140 : AppSpacing.md,
              child: AppNotice(
                message: mapState.error!,
                type: NoticeType.error,
                actionLabel: 'Retry',
                onAction: _runSearch,
              ),
            ),
          if (selected != null)
            Positioned(
              left: AppSpacing.md,
              right: AppSpacing.md,
              bottom: AppSpacing.md,
              child: _ListingPreview(
                item: selected,
                priceLabel: _priceLabel(selected),
                onOpen: () => _openDetail(selected.listingId),
                onClose: () => setState(() => _selectedId = null),
              ),
            )
          else if (!mapState.isLoading &&
              mapState.error == null &&
              mapState.items.isEmpty)
            const Positioned(
              left: AppSpacing.lg,
              right: AppSpacing.lg,
              top: AppSpacing.xl * 2,
              child: Center(
                child: Text('No listings in this area. Move the map to search.'),
              ),
            ),
        ],
      ),
    );
  }
}

class _ListingPreview extends StatelessWidget {
  const _ListingPreview({
    required this.item,
    required this.priceLabel,
    required this.onOpen,
    required this.onClose,
  });

  final ListingCardModel item;
  final String priceLabel;
  final VoidCallback onOpen;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 4,
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Row(
          children: <Widget>[
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text(
                    item.title ?? 'Listing',
                    style: AppTypography.titleMedium,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(priceLabel, style: AppTypography.bodyMedium),
                  if (item.locationLabel != null) ...<Widget>[
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      item.locationLabel!,
                      style: AppTypography.bodySmall,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ],
              ),
            ),
            IconButton(
              icon: const Icon(Icons.close),
              onPressed: onClose,
            ),
            const SizedBox(width: AppSpacing.sm),
            PrimaryButton(label: 'View', onPressed: onOpen),
          ],
        ),
      ),
    );
  }
}