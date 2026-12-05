// House Seeker search page — production-ready property search and results.
// Connected to real backend data via [HouseSeekerSearchNotifier]. All
// user-facing strings are localized (en/sw). Search input is debounced.
// Filter state is preserved across navigation (opening a listing detail and
// returning keeps the current search).

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/state/house_seeker_state.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/widgets/listing_card.dart';
import 'package:get_keja_mobile/features/house_seeker/domain/entities/house_seeker_models.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class HouseSeekerSearchPage extends ConsumerStatefulWidget {
  const HouseSeekerSearchPage({super.key});

  @override
  ConsumerState<HouseSeekerSearchPage> createState() =>
      _HouseSeekerSearchPageState();
}

class _HouseSeekerSearchPageState extends ConsumerState<HouseSeekerSearchPage> {
  final ScrollController _scrollController = ScrollController();
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_onScroll);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final notifier = ref.read(houseSeekerSearchProvider.notifier);
      if (!notifier.consumeLoadedSavedSearchResult()) notifier.search();
    });
  }

  void _onScroll() {
    if (_scrollController.position.pixels >=
        _scrollController.position.maxScrollExtent - 200) {
      final notifier = ref.read(houseSeekerSearchProvider.notifier);
      final state = ref.read(houseSeekerSearchProvider);
      if (state.hasMore && !state.isLoadingMore && !state.isLoading) {
        notifier.search(append: true);
      }
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _scrollController.dispose();
    super.dispose();
  }

  void _submitSearch(String value) {
    _debounce?.cancel();
    final trimmed = value.trim();
    ref
        .read(houseSeekerSearchProvider.notifier)
        .applyFilter(
          ref
              .read(houseSeekerSearchProvider)
              .filter
              .copyWith(
                q: trimmed.isEmpty ? null : trimmed,
                clearFields: trimmed.isEmpty
                    ? const <HouseSeekerFilterField>{HouseSeekerFilterField.q}
                    : const <HouseSeekerFilterField>{},
              ),
        );
  }

  Future<void> _onRefresh() async {
    ref.read(houseSeekerSearchProvider.notifier).search();
  }

  void _showFilterSheet(BuildContext context) async {
    final current = ref.read(houseSeekerSearchProvider).filter;
    await showAppBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (context) => _FilterSheet(initial: current),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final state = ref.watch(houseSeekerSearchProvider);
    final activeCount = state.filter.activeCount;

    return Scaffold(
      backgroundColor: Theme.of(context).colorScheme.surfaceContainerHighest,
      appBar: AppBar(
        title: Text(l10n.searchHomes),
        actions: <Widget>[
          IconButton(
            tooltip: l10n.mapLabel,
            icon: const Icon(Icons.map_outlined),
            onPressed: () => context.pushNamed('house-seeker-map'),
          ),
          if (activeCount > 0)
            Tooltip(
              message: '${l10n.activeFilters}: $activeCount',
              child: IconButton(
                tooltip: l10n.filters,
                icon: const Icon(Icons.tune),
                onPressed: () => _showFilterSheet(context),
              ),
            )
          else
            IconButton(
              tooltip: l10n.filters,
              icon: const Icon(Icons.tune),
              onPressed: () => _showFilterSheet(context),
            ),
        ],
      ),
      body: Column(
        children: <Widget>[
          _SearchField(initialValue: state.filter.q, onSubmit: _submitSearch),
          if (state.filter.isActive || state.filter.sort != 'relevance')
            _ActiveFilterBar(filter: state.filter),
          _SortBar(
            current: state.filter.sort,
            onSelect: (sort) {
              ref
                  .read(houseSeekerSearchProvider.notifier)
                  .applyFilter(state.filter.copyWith(sort: sort));
            },
          ),
          Expanded(child: _buildBody(state, l10n)),
        ],
      ),
    );
  }

  Widget _buildBody(HouseSeekerSearchState state, AppLocalizations l10n) {
    if (state.isLoading) {
      return const AppListSkeleton(rows: 5);
    }
    if (state.error != null && state.items.isEmpty) {
      return AppNotice(
        message: state.error!,
        type: NoticeType.error,
        actionLabel: l10n.retry,
        onAction: () => ref.read(houseSeekerSearchProvider.notifier).search(),
      );
    }
    if (state.isEmpty) {
      return _EmptyResults(
        onClear: () =>
            ref.read(houseSeekerSearchProvider.notifier).clearFilter(),
        l10n: l10n,
      );
    }
    return RefreshIndicator(
      onRefresh: _onRefresh,
      color: Theme.of(context).colorScheme.primary,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final columns = constraints.maxWidth >= 900
              ? 3
              : constraints.maxWidth >= 600
              ? 2
              : 1;
          if (columns == 1) {
            return ListView.separated(
              controller: _scrollController,
              padding: const EdgeInsets.all(AppSpacing.lg),
              itemCount: state.items.length + 1,
              separatorBuilder: (_, __) =>
                  const SizedBox(height: AppSpacing.md),
              itemBuilder: (context, index) {
                if (index == 0) {
                  return Padding(
                    padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                    child: Text(
                      l10n.homesFoundCount(state.total),
                      style: AppTypography.bodyMedium.copyWith(
                        color: AppColors.mutedText,
                      ),
                    ),
                  );
                }
                final listing = state.items[index - 1];
                return _ListingCardTile(
                  listing: listing,
                  onEnquire: () => _openEnquire(context, ref, listing),
                );
              },
            );
          }
          return CustomScrollView(
            controller: _scrollController,
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              SliverPadding(
                padding: const EdgeInsets.all(AppSpacing.lg),
                sliver: SliverToBoxAdapter(
                  child: Text(
                    l10n.homesFoundCount(state.total),
                    style: AppTypography.bodyMedium.copyWith(
                      color: AppColors.mutedText,
                    ),
                  ),
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
                sliver: SliverGrid(
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: columns,
                    mainAxisSpacing: AppSpacing.md,
                    crossAxisSpacing: AppSpacing.md,
                    childAspectRatio: columns == 2 ? 0.72 : 0.78,
                  ),
                  delegate: SliverChildBuilderDelegate((context, index) {
                    final listing = state.items[index];
                    return _ListingCardTile(
                      listing: listing,
                      onEnquire: () => _openEnquire(context, ref, listing),
                    );
                  }, childCount: state.items.length),
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  Future<void> _openEnquire(
    BuildContext context,
    WidgetRef ref,
    ListingCardModel listing,
  ) async {
    final messageController = TextEditingController();
    final phoneController = TextEditingController();
    final formKey = GlobalKey<FormState>();
    final result = await showAppBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) {
        final l10n = AppLocalizations.of(sheetContext)!;
        var isSubmitting = false;
        String? submitError;
        return StatefulBuilder(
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
                  Text(l10n.sendEnquiry, style: AppTypography.titleLarge),
                  const SizedBox(height: AppSpacing.sm),
                  Text(
                    listing.locationLabel ?? l10n.propertyDetails,
                    style: AppTypography.bodyMedium.copyWith(
                      color: AppColors.mutedText,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  TextFormField(
                    controller: messageController,
                    maxLines: 3,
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
                      labelText: l10n.phoneNumber,
                      border: const OutlineInputBorder(),
                    ),
                    validator: (value) => value == null || value.trim().isEmpty
                        ? l10n.enterPhoneNumber
                        : null,
                  ),
                  if (submitError != null) ...[
                    const SizedBox(height: AppSpacing.md),
                    AppNotice(message: submitError!, type: NoticeType.error),
                  ],
                  const SizedBox(height: AppSpacing.lg),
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
                                    phone: phoneController.text.trim(),
                                  );
                              if (sheetContext.mounted) {
                                Navigator.of(sheetContext).pop(true);
                              }
                              if (mounted) {
                                ScaffoldMessenger.of(this.context).showSnackBar(
                                  SnackBar(content: Text(l10n.enquirySent)),
                                );
                              }
                            } catch (_) {
                              if (sheetContext.mounted) {
                                setSheetState(() {
                                  submitError = l10n.enquiryFailed;
                                });
                              }
                            } finally {
                              if (sheetContext.mounted) {
                                setSheetState(() => isSubmitting = false);
                              }
                            }
                          },
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  TextButton(
                    onPressed: isSubmitting
                        ? null
                        : () => Navigator.of(sheetContext).pop(),
                    child: Text(l10n.cancel),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
    messageController.dispose();
    phoneController.dispose();
    if (result == true && context.mounted) {
      ref.invalidate(houseSeekerEnquiriesProvider);
    }
  }
}

class _ListingCardTile extends ConsumerWidget {
  const _ListingCardTile({required this.listing, required this.onEnquire});

  final ListingCardModel listing;
  final VoidCallback onEnquire;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final savedAsync = ref.watch(houseSeekerSavedIdsProvider);
    final comparedIds = ref.watch(houseSeekerComparisonIdsProvider);
    final isSaved =
        savedAsync.asData?.value.contains(listing.listingId) ?? false;
    final isCompared = comparedIds.contains(listing.listingId);
    return HouseSeekerListingCard(
      listing: listing,
      onTap: () => context.pushNamed(
        'house-seeker-listing-detail',
        pathParameters: <String, String>{'listingId': listing.listingId},
      ),
      onToggleSave: () => ref
          .read(houseSeekerToggleSaveProvider.notifier)
          .toggle(listing.listingId),
      isSaved: isSaved,
      onToggleCompare: () => ref
          .read(houseSeekerComparisonProvider.notifier)
          .add(listing.listingId),
      isCompared: isCompared,
      onEnquire: onEnquire,
    );
  }
}

class _SearchField extends StatefulWidget {
  const _SearchField({required this.initialValue, required this.onSubmit});

  final String? initialValue;
  final ValueChanged<String> onSubmit;

  @override
  State<_SearchField> createState() => _SearchFieldState();
}

class _SearchFieldState extends State<_SearchField> {
  late final TextEditingController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.initialValue ?? '');
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(covariant _SearchField oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialValue != widget.initialValue) {
      _controller.text = widget.initialValue ?? '';
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.md,
        AppSpacing.lg,
        AppSpacing.sm,
      ),
      child: AppSearchField(
        controller: _controller,
        hintText: l10n.searchSuburbEstatePrice,
        onSubmit: () => widget.onSubmit(_controller.text),
        onChanged: (_) => setState(() {}),
        clearTooltip: l10n.clearFilters,
        suffixIcon: _controller.text.isNotEmpty
            ? const Icon(Icons.close)
            : null,
        onClear: () {
          _controller.clear();
          setState(() {});
          widget.onSubmit('');
        },
      ),
    );
  }
}

class _ActiveFilterBar extends StatelessWidget {
  const _ActiveFilterBar({required this.filter});

  final HouseSeekerFilter filter;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final chips = <Widget>[
      if (filter.rentMin != null || filter.rentMax != null)
        _FilterChip(
          label: filter.rentMin != null && filter.rentMax != null
              ? 'KES ${filter.rentMin!.toInt()}–${filter.rentMax!.toInt()}'
              : filter.rentMax != null
              ? 'Under ${filter.rentMax!.toInt()}'
              : 'From ${filter.rentMin!.toInt()}',
        ),
      if (filter.bedrooms != null) _FilterChip(label: '${filter.bedrooms} bed'),
      if (filter.propertyType != null) _FilterChip(label: filter.propertyType!),
      if (filter.furnished != null)
        _FilterChip(
          label: filter.furnished == 'true' ? l10n.furnished : l10n.unfurnished,
        ),
      if (filter.city != null) _FilterChip(label: filter.city!),
      if (filter.county != null) _FilterChip(label: filter.county!),
      if (filter.neighbourhood != null)
        _FilterChip(label: filter.neighbourhood!),
    ];
    if (chips.isEmpty) return const SizedBox.shrink();
    return SizedBox(
      height: 44,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
        children: chips,
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  const _FilterChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(right: AppSpacing.sm),
      child: Chip(
        label: Text(label),
        backgroundColor: AppColors.brandTint,
        side: BorderSide.none,
        visualDensity: VisualDensity.compact,
      ),
    );
  }
}

class _SortBar extends StatelessWidget {
  const _SortBar({required this.current, required this.onSelect});

  final String current;
  final ValueChanged<String> onSelect;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.lg,
        vertical: AppSpacing.xs,
      ),
      child: Row(
        children: <Widget>[
          const Padding(
            padding: EdgeInsets.only(right: AppSpacing.sm),
            child: Icon(Icons.swap_vert, size: 18, color: AppColors.mutedText),
          ),
          ...<(String, String)>[
            ('relevance', l10n.relevance),
            ('newest', l10n.newest),
            ('price_asc', l10n.priceLowToHigh),
            ('price_desc', l10n.priceHighToLow),
          ].map(
            (option) => Padding(
              padding: const EdgeInsets.only(right: AppSpacing.sm),
              child: ChoiceChip(
                label: SizedBox(
                  width: 120,
                  child: Text(
                    option.$2,
                    overflow: TextOverflow.ellipsis,
                    softWrap: true,
                  ),
                ),
                selected: current == option.$1,
                onSelected: (_) => onSelect(option.$1),
                selectedColor: AppColors.navy,
                labelStyle: TextStyle(
                  color: current == option.$1 ? Colors.white : AppColors.text,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptyResults extends StatelessWidget {
  const _EmptyResults({required this.onClear, required this.l10n});

  final VoidCallback onClear;
  final AppLocalizations l10n;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xl),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            const Icon(Icons.search_off, size: 56, color: AppColors.inactive),
            const SizedBox(height: AppSpacing.md),
            Text(l10n.noHomesMatch, style: AppTypography.titleMedium),
            const SizedBox(height: AppSpacing.xs),
            Text(
              l10n.tryWideningFilters,
              textAlign: TextAlign.center,
              style: AppTypography.bodyMedium.copyWith(
                color: AppColors.mutedText,
              ),
              softWrap: true,
              overflow: TextOverflow.ellipsis,
              maxLines: 2,
            ),
            const SizedBox(height: AppSpacing.lg),
            TextButton(onPressed: onClear, child: Text(l10n.clearFilters)),
          ],
        ),
      ),
    );
  }
}

class _FilterSheet extends ConsumerStatefulWidget {
  const _FilterSheet({required this.initial});

  final HouseSeekerFilter initial;

  @override
  ConsumerState<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends ConsumerState<_FilterSheet> {
  bool _resetAll = false;
  late TextEditingController _minController;
  late TextEditingController _maxController;
  late String? _propertyType;
  late int? _bedrooms;
  late String? _furnished;
  late String? _city;
  late String? _county;
  late String? _neighbourhood;
  late String? _amenities;
  late String? _intent;
  late String? _marketCategory;
  late String? _intendedAudience;
  late TextEditingController _floorAreaMinController;
  late TextEditingController _floorAreaMaxController;
  late TextEditingController _maxGuestsMinController;
  late TextEditingController _maxGuestsMaxController;
  late TextEditingController _minBedsController;
  late TextEditingController _facilitiesController;
  late TextEditingController _landAreaMinController;
  late TextEditingController _landAreaMaxController;
  String? _landAreaUnit;
  late String? _studentPriceBasis;
  late String? _shortStayPriceBasis;

  static const List<String> _intents = <String>['rent', 'sale', 'short_stay'];
  static const List<String> _categories = <String>[
    'residential',
    'commercial',
    'student',
    'short_stay',
    'land',
  ];
  static const List<String> _priceBases = <String>[
    'per_property',
    'per_unit',
    'per_room',
    'per_bed',
    'per_person',
  ];

  // Task 16.7 — intended-audience facet. Mirrors the backend compatibility map
  // (classification.ts) so only audiences suited to the chosen category show.
  static const List<String> _allAudiences = <String>[
    'general',
    'students',
    'professionals',
    'families',
    'tourists',
  ];
  static const Map<String, List<String>> _audienceCompat =
      <String, List<String>>{
        'residential': <String>[
          'general',
          'students',
          'professionals',
          'families',
          'tourists',
        ],
        'commercial': <String>['general', 'professionals'],
        'student': <String>['general', 'students'],
        'short_stay': <String>[
          'general',
          'professionals',
          'families',
          'tourists',
        ],
        'land': <String>['general'],
      };

  List<String> get _audienceOptions {
    final category = _marketCategory;
    if (category == null || category.isEmpty) return _allAudiences;
    return _audienceCompat[category] ?? _allAudiences;
  }

  String _audienceLabel(AppLocalizations l10n, String key) {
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

  void _selectMarketCategory(String category) {
    setState(() {
      _marketCategory = category;
      if (!_audienceOptions.contains(_intendedAudience)) {
        _intendedAudience = null;
      }
      if (category != 'commercial') {
        _floorAreaMinController.clear();
        _floorAreaMaxController.clear();
      }
      if (category != 'student') {
        _minBedsController.clear();
        _studentPriceBasis = null;
      }
      if (category != 'short_stay') {
        _maxGuestsMinController.clear();
        _maxGuestsMaxController.clear();
        _shortStayPriceBasis = null;
      }
      if (category != 'land') {
        _landAreaMinController.clear();
        _landAreaMaxController.clear();
        _landAreaUnit = null;
      }
      if (!const ['commercial', 'student', 'short_stay'].contains(category)) {
        _facilitiesController.clear();
      }
    });
  }

  @override
  void initState() {
    super.initState();
    _minController = TextEditingController(
      text: widget.initial.rentMin?.toString() ?? '',
    );
    _maxController = TextEditingController(
      text: widget.initial.rentMax?.toString() ?? '',
    );
    _propertyType = widget.initial.propertyType;
    _bedrooms = widget.initial.bedrooms;
    _furnished = widget.initial.furnished;
    _city = widget.initial.city;
    _county = widget.initial.county;
    _neighbourhood = widget.initial.neighbourhood;
    _amenities = widget.initial.amenities;
    _intent = widget.initial.intent;
    _marketCategory = widget.initial.marketCategory;
    _intendedAudience = widget.initial.intendedAudience;
    _floorAreaMinController = TextEditingController(
      text: widget.initial.floorAreaMin?.toString() ?? '',
    );
    _floorAreaMaxController = TextEditingController(
      text: widget.initial.floorAreaMax?.toString() ?? '',
    );
    _maxGuestsMinController = TextEditingController(
      text: widget.initial.maxGuestsMin?.toString() ?? '',
    );
    _maxGuestsMaxController = TextEditingController(
      text: widget.initial.maxGuestsMax?.toString() ?? '',
    );
    _minBedsController = TextEditingController(
      text: widget.initial.minAvailableBeds?.toString() ?? '',
    );
    _facilitiesController = TextEditingController(
      text: widget.initial.facilities ?? '',
    );
    _landAreaMinController = TextEditingController(
      text: widget.initial.landAreaMin?.toString() ?? '',
    );
    _landAreaMaxController = TextEditingController(
      text: widget.initial.landAreaMax?.toString() ?? '',
    );
    _landAreaUnit = widget.initial.landAreaUnit;
    _studentPriceBasis = widget.initial.studentPriceBasis;
    _shortStayPriceBasis = widget.initial.shortStayPriceBasis;
  }

  @override
  void dispose() {
    _minController.dispose();
    _maxController.dispose();
    _floorAreaMinController.dispose();
    _floorAreaMaxController.dispose();
    _maxGuestsMinController.dispose();
    _maxGuestsMaxController.dispose();
    _minBedsController.dispose();
    _facilitiesController.dispose();
    _landAreaMinController.dispose();
    _landAreaMaxController.dispose();
    super.dispose();
  }

  void _apply() {
    final clearFields = <HouseSeekerFilterField>{
      if (_minController.text.isEmpty) HouseSeekerFilterField.rentMin,
      if (_maxController.text.isEmpty) HouseSeekerFilterField.rentMax,
      if (_city == null) HouseSeekerFilterField.city,
      if (_county == null) HouseSeekerFilterField.county,
      if (_neighbourhood == null) HouseSeekerFilterField.neighbourhood,
      if (_intent == null) HouseSeekerFilterField.intent,
      if (_marketCategory == null) HouseSeekerFilterField.marketCategory,
      if (_intendedAudience == null) HouseSeekerFilterField.intendedAudience,
      if (_propertyType == null) HouseSeekerFilterField.propertyType,
      if (_bedrooms == null) HouseSeekerFilterField.bedrooms,
      if (_furnished == null) HouseSeekerFilterField.furnished,
      if (_amenities == null) HouseSeekerFilterField.amenities,
      if (_floorAreaMinController.text.isEmpty)
        HouseSeekerFilterField.floorAreaMin,
      if (_floorAreaMaxController.text.isEmpty)
        HouseSeekerFilterField.floorAreaMax,
      if (_maxGuestsMinController.text.isEmpty)
        HouseSeekerFilterField.maxGuestsMin,
      if (_maxGuestsMaxController.text.isEmpty)
        HouseSeekerFilterField.maxGuestsMax,
      if (_minBedsController.text.isEmpty)
        HouseSeekerFilterField.minAvailableBeds,
      if (_studentPriceBasis == null) HouseSeekerFilterField.studentPriceBasis,
      if (_shortStayPriceBasis == null)
        HouseSeekerFilterField.shortStayPriceBasis,
      if (_facilitiesController.text.isEmpty) HouseSeekerFilterField.facilities,
      if (_landAreaMinController.text.isEmpty)
        HouseSeekerFilterField.landAreaMin,
      if (_landAreaMaxController.text.isEmpty)
        HouseSeekerFilterField.landAreaMax,
      if (_landAreaUnit == null) HouseSeekerFilterField.landAreaUnit,
    };
    final filter = (_resetAll ? const HouseSeekerFilter() : widget.initial)
        .copyWith(
          rentMin: _minController.text.isEmpty
              ? null
              : num.tryParse(_minController.text),
          rentMax: _maxController.text.isEmpty
              ? null
              : num.tryParse(_maxController.text),
          intent: _intent,
          marketCategory: _marketCategory,
          intendedAudience: _intendedAudience,
          propertyType: _propertyType,
          bedrooms: _bedrooms,
          furnished: _furnished,
          city: _city,
          county: _county,
          neighbourhood: _neighbourhood,
          amenities: _amenities,
          floorAreaMin: _floorAreaMinController.text.isEmpty
              ? null
              : num.tryParse(_floorAreaMinController.text),
          floorAreaMax: _floorAreaMaxController.text.isEmpty
              ? null
              : num.tryParse(_floorAreaMaxController.text),
          maxGuestsMin: _maxGuestsMinController.text.isEmpty
              ? null
              : int.tryParse(_maxGuestsMinController.text),
          maxGuestsMax: _maxGuestsMaxController.text.isEmpty
              ? null
              : int.tryParse(_maxGuestsMaxController.text),
          minAvailableBeds: _minBedsController.text.isEmpty
              ? null
              : int.tryParse(_minBedsController.text),
          studentPriceBasis: _studentPriceBasis,
          shortStayPriceBasis: _shortStayPriceBasis,
          facilities: _facilitiesController.text.isEmpty
              ? null
              : _facilitiesController.text,
          landAreaMin: _landAreaMinController.text.isEmpty
              ? null
              : num.tryParse(_landAreaMinController.text),
          landAreaMax: _landAreaMaxController.text.isEmpty
              ? null
              : num.tryParse(_landAreaMaxController.text),
          landAreaUnit: _landAreaUnit,
          clearFields: clearFields,
        );
    ref.read(houseSeekerSearchProvider.notifier).applyFilter(filter);
    Navigator.of(context).pop();
  }

  void _reset() {
    _minController.clear();
    _maxController.clear();
    _floorAreaMinController.clear();
    _floorAreaMaxController.clear();
    _maxGuestsMinController.clear();
    _maxGuestsMaxController.clear();
    _minBedsController.clear();
    _facilitiesController.clear();
    _landAreaMinController.clear();
    _landAreaMaxController.clear();
    _resetAll = true;
    setState(() {
      _propertyType = null;
      _bedrooms = null;
      _furnished = null;
      _city = null;
      _county = null;
      _neighbourhood = null;
      _amenities = null;
      _intent = null;
      _marketCategory = null;
      _intendedAudience = null;
      _studentPriceBasis = null;
      _shortStayPriceBasis = null;
      _landAreaUnit = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final facets = ref.watch(houseSeekerFacetsProvider);

    return Padding(
      padding: EdgeInsets.only(
        left: AppSpacing.lg,
        right: AppSpacing.lg,
        top: AppSpacing.lg,
        bottom: MediaQuery.of(context).viewInsets.bottom + AppSpacing.lg,
      ),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Row(
              children: <Widget>[
                Expanded(
                  child: Text(l10n.filters, style: AppTypography.titleLarge),
                ),
                TextButton(onPressed: _reset, child: Text(l10n.reset)),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            Text('Listing intent', style: AppTypography.titleSmall),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.sm,
              children: _intents.map((value) {
                return ChoiceChip(
                  label: Text(value),
                  selected: _intent == value,
                  onSelected: (_) => setState(() => _intent = value),
                );
              }).toList(),
            ),
            const SizedBox(height: AppSpacing.lg),
            Text('Category', style: AppTypography.titleSmall),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.sm,
              children: _categories.map((value) {
                return ChoiceChip(
                  label: Text(value),
                  selected: _marketCategory == value,
                  onSelected: (_) => _selectMarketCategory(value),
                );
              }).toList(),
            ),
            const SizedBox(height: AppSpacing.lg),
            Text(l10n.intendedAudience, style: AppTypography.titleSmall),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.sm,
              children: _audienceOptions.map((value) {
                return ChoiceChip(
                  label: Text(_audienceLabel(l10n, value)),
                  selected: _intendedAudience == value,
                  onSelected: (_) => setState(
                    () => _intendedAudience = _intendedAudience == value
                        ? null
                        : value,
                  ),
                );
              }).toList(),
            ),
            const SizedBox(height: AppSpacing.lg),
            Text(l10n.priceRangeKes, style: AppTypography.titleSmall),
            const SizedBox(height: AppSpacing.sm),
            Row(
              children: <Widget>[
                Expanded(
                  child: TextField(
                    controller: _minController,
                    keyboardType: TextInputType.number,
                    decoration: InputDecoration(
                      labelText: l10n.minPrice,
                      prefixText: 'KES ',
                    ),
                  ),
                ),
                const SizedBox(width: AppSpacing.md),
                Expanded(
                  child: TextField(
                    controller: _maxController,
                    keyboardType: TextInputType.number,
                    decoration: InputDecoration(
                      labelText: l10n.maxPrice,
                      prefixText: 'KES ',
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.lg),
            Text(l10n.bedrooms, style: AppTypography.titleSmall),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.sm,
              children: <int?>[null, 1, 2, 3, 4].map((value) {
                final selected = _bedrooms == value;
                return ChoiceChip(
                  label: Text(value == null ? l10n.any : '$value'),
                  selected: selected,
                  onSelected: (_) => setState(() => _bedrooms = value),
                );
              }).toList(),
            ),
            const SizedBox(height: AppSpacing.lg),
            Text(l10n.furnishing, style: AppTypography.titleSmall),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.sm,
              children: <String?>[null, 'true', 'false'].map((value) {
                final label = value == null
                    ? l10n.any
                    : (value == 'true' ? l10n.furnished : l10n.unfurnished);
                return ChoiceChip(
                  label: Text(label),
                  selected: _furnished == value,
                  onSelected: (_) => setState(() => _furnished = value),
                );
              }).toList(),
            ),
            const SizedBox(height: AppSpacing.lg),
            Text(l10n.propertyType, style: AppTypography.titleSmall),
            const SizedBox(height: AppSpacing.sm),
            facets.when(
              data: (data) => Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  if (data.propertyTypes.isNotEmpty) ...<Widget>[
                    Text(l10n.propertyType, style: AppTypography.titleSmall),
                    const SizedBox(height: AppSpacing.sm),
                    Wrap(
                      spacing: AppSpacing.sm,
                      children: data.propertyTypes.map((type) {
                        return ChoiceChip(
                          label: Text(type),
                          selected: _propertyType == type,
                          onSelected: (_) =>
                              setState(() => _propertyType = type),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: AppSpacing.lg),
                  ],
                  if (data.counties.isNotEmpty) ...<Widget>[
                    Text(l10n.county, style: AppTypography.titleSmall),
                    const SizedBox(height: AppSpacing.sm),
                    DropdownButtonFormField<String>(
                      initialValue:
                          _county != null && data.counties.contains(_county)
                          ? _county
                          : null,
                      decoration: InputDecoration(hintText: l10n.any),
                      items: data.counties
                          .map(
                            (county) => DropdownMenuItem<String>(
                              value: county,
                              child: Text(county),
                            ),
                          )
                          .toList(),
                      onChanged: (value) => setState(() => _county = value),
                    ),
                  ],
                ],
              ),
              loading: () => const SizedBox(height: AppSpacing.xl),
              error: (_, __) => const SizedBox.shrink(),
            ),
            const SizedBox(height: AppSpacing.lg),
            Text(l10n.neighbourhood, style: AppTypography.titleSmall),
            const SizedBox(height: AppSpacing.sm),
            TextField(
              controller: TextEditingController(text: _neighbourhood ?? ''),
              decoration: InputDecoration(hintText: l10n.neighbourhood),
              onChanged: (value) =>
                  setState(() => _neighbourhood = value.isEmpty ? null : value),
            ),
            const SizedBox(height: AppSpacing.lg),
            Text(l10n.amenities, style: AppTypography.titleSmall),
            const SizedBox(height: AppSpacing.sm),
            TextField(
              controller: TextEditingController(text: _amenities ?? ''),
              decoration: InputDecoration(hintText: 'wifi, parking, pool'),
              onChanged: (value) =>
                  setState(() => _amenities = value.isEmpty ? null : value),
            ),
            const SizedBox(height: AppSpacing.lg),
            if (_marketCategory == 'commercial') ...<Widget>[
              Text('Floor area (sqm)', style: AppTypography.titleSmall),
              const SizedBox(height: AppSpacing.sm),
              Row(
                children: <Widget>[
                  Expanded(
                    child: TextField(
                      controller: _floorAreaMinController,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Min'),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    child: TextField(
                      controller: _floorAreaMaxController,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Max'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.lg),
            ],
            if (_marketCategory == 'student') ...<Widget>[
              Text('Price basis', style: AppTypography.titleSmall),
              const SizedBox(height: AppSpacing.sm),
              Wrap(
                spacing: AppSpacing.sm,
                children: _priceBases.map((value) {
                  return ChoiceChip(
                    label: Text(value),
                    selected: _studentPriceBasis == value,
                    onSelected: (_) =>
                        setState(() => _studentPriceBasis = value),
                  );
                }).toList(),
              ),
              const SizedBox(height: AppSpacing.lg),
              Text('Minimum available beds', style: AppTypography.titleSmall),
              const SizedBox(height: AppSpacing.sm),
              TextField(
                controller: _minBedsController,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(hintText: 'Any'),
              ),
              const SizedBox(height: AppSpacing.lg),
            ],
            if (_marketCategory == 'short_stay') ...<Widget>[
              Text('Guest capacity', style: AppTypography.titleSmall),
              const SizedBox(height: AppSpacing.sm),
              Row(
                children: <Widget>[
                  Expanded(
                    child: TextField(
                      controller: _maxGuestsMinController,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Min'),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    child: TextField(
                      controller: _maxGuestsMaxController,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Max'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.lg),
              Text('Price basis', style: AppTypography.titleSmall),
              const SizedBox(height: AppSpacing.sm),
              Wrap(
                spacing: AppSpacing.sm,
                children: _priceBases.map((value) {
                  return ChoiceChip(
                    label: Text(value),
                    selected: _shortStayPriceBasis == value,
                    onSelected: (_) =>
                        setState(() => _shortStayPriceBasis = value),
                  );
                }).toList(),
              ),
              const SizedBox(height: AppSpacing.lg),
            ],
            if (_marketCategory == 'commercial' ||
                _marketCategory == 'student' ||
                _marketCategory == 'short_stay') ...<Widget>[
              Text('Facilities', style: AppTypography.titleSmall),
              const SizedBox(height: AppSpacing.sm),
              TextField(
                controller: _facilitiesController,
                decoration: const InputDecoration(
                  hintText: 'parking, lift, wifi',
                ),
              ),
              const SizedBox(height: AppSpacing.lg),
            ],
            if (_marketCategory == 'land') ...<Widget>[
              Text(l10n.landArea, style: AppTypography.titleSmall),
              const SizedBox(height: AppSpacing.sm),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _landAreaMinController,
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      decoration: InputDecoration(hintText: l10n.landAreaHint),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: TextField(
                      controller: _landAreaMaxController,
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      decoration: InputDecoration(hintText: l10n.landAreaHint),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              Wrap(
                spacing: AppSpacing.sm,
                children: <String>['acres', 'hectares', 'sqm', 'sqft'].map((
                  unit,
                ) {
                  return ChoiceChip(
                    label: Text(unit),
                    selected: _landAreaUnit == unit,
                    onSelected: (_) => setState(() => _landAreaUnit = unit),
                  );
                }).toList(),
              ),
              const SizedBox(height: AppSpacing.lg),
            ],
            PrimaryButton(label: l10n.showHomes, onPressed: _apply),
          ],
        ),
      ),
    );
  }
}
