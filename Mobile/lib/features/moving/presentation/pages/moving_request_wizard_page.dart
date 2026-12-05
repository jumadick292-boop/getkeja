// Customer moving request wizard (Task 14.19-R2).
// Six steps: pickup, destination, property/load, schedule, additional services,
// review & submit. Uses the existing marketplace create-request API and the
// design system. State is preserved across back navigation via Riverpod; each
// step owns its controllers so text input is stable across rebuilds.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/widgets/design_widgets.dart';
import '../state/moving_wizard_state.dart';

class MovingRequestWizardPage extends ConsumerStatefulWidget {
  const MovingRequestWizardPage({super.key});

  @override
  ConsumerState<MovingRequestWizardPage> createState() => _MovingRequestWizardPageState();
}

class _MovingRequestWizardPageState extends ConsumerState<MovingRequestWizardPage> {
  int _step = 0;
  bool _submitting = false;
  bool _uncertain = false;

  MovingWizardData get _data => ref.watch(movingWizardProvider);

  void _setData(MovingWizardData data) => ref.read(movingWizardProvider.notifier).update(data);

  bool _validateStep(int step) {
    switch (step) {
      case 0:
        return _data.pickupAddress != null && _data.pickupAddress!.trim().length >= 5;
      case 1:
        return _data.destinationAddress != null && _data.destinationAddress!.trim().length >= 5;
      case 3:
        return _data.preferredDate != null && _data.preferredDate!.isNotEmpty;
      default:
        return true;
    }
  }

  String? _stepError(int step) {
    switch (step) {
      case 0:
        if (_data.pickupAddress == null || _data.pickupAddress!.trim().length < 5) {
          return 'Enter a pickup address (min 5 characters)';
        }
        return null;
      case 1:
        if (_data.destinationAddress == null || _data.destinationAddress!.trim().length < 5) {
          return 'Enter a destination address (min 5 characters)';
        }
        return null;
      case 3:
        if (_dateEmpty()) return 'Choose a preferred moving date';
        return null;
      default:
        return null;
    }
  }

  bool _dateEmpty() => _data.preferredDate == null || _data.preferredDate!.isEmpty;

  Future<void> _submit() async {
    if (_submitting) return; // duplicate-tap guard
    setState(() => _submitting = true);
    await ref.read(movingWizardSubmitProvider.notifier).submit(_data);
    final s = ref.read(movingWizardSubmitProvider);
    if (!mounted) return;
    if (s.succeeded) {
      ref.read(movingWizardProvider.notifier).reset();
      context.go('/marketplace/requests/${s.requestId}');
      return;
    }
    setState(() {
      _submitting = false;
      _uncertain = s.uncertain;
    });
  }

  Future<void> _reconcile() async {
    setState(() => _submitting = true);
    await ref.read(movingWizardSubmitProvider.notifier).reconcile(_data);
    final s = ref.read(movingWizardSubmitProvider);
    if (!mounted) return;
    if (s.succeeded) {
      ref.read(movingWizardProvider.notifier).reset();
      context.go('/marketplace/requests/${s.requestId}');
    } else {
      setState(() => _submitting = false);
    }
  }

  void _next() {
    if (!_validateStep(_step)) {
      setState(() {});
      return;
    }
    if (_step < 5) {
      setState(() => _step++);
    } else {
      _submit();
    }
  }

  void _back() {
    if (_step > 0) {
      setState(() => _step--);
    } else {
      context.pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final submit = ref.watch(movingWizardSubmitProvider);
    return AppPageFrame(
      title: 'Moving request',
      leading: IconButton(
        icon: const Icon(Icons.arrow_back),
        onPressed: _back,
      ),
      children: [
        _StepIndicator(step: _step),
        const SizedBox(height: 12),
        _buildStep(_step),
        if (_uncertain)
          AppNotice(
            type: NoticeType.warning,
            message: 'Submission may have succeeded but the response was lost. Reconcile before retrying to avoid a duplicate.',
            actionLabel: 'Reconcile',
            onAction: _reconcile,
          ),
        if (submit.error != null && !_uncertain)
          AppNotice(type: NoticeType.error, message: submit.error!),
        Row(
          children: [
            SecondaryButton(onPressed: _back, label: 'Back', isFullWidth: false),
            const SizedBox(width: 12),
            Expanded(
              child: PrimaryButton(
                label: _step == 5 ? 'Submit' : 'Next',
                isLoading: _submitting,
                onPressed: _submitting ? null : _next,
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildStep(int step) {
    switch (step) {
      case 0:
        return _PickupStep(data: _data, onChange: _setData, error: _stepError(0));
      case 1:
        return _DestinationStep(data: _data, onChange: _setData, error: _stepError(1));
      case 2:
        return _PropertyStep(data: _data, onChange: _setData);
      case 3:
        return _ScheduleStep(data: _data, onChange: _setData, error: _stepError(3));
      case 4:
        return _ServicesStep(data: _data, onChange: _setData);
      default:
        return _ReviewStep(data: _data, onEdit: (s) => setState(() => _step = s));
    }
  }
}

class _StepIndicator extends StatelessWidget {
  const _StepIndicator({required this.step});
  final int step;
  static const _labels = ['Pickup', 'Destination', 'Property', 'Schedule', 'Services', 'Review'];

  @override
  Widget build(BuildContext context) {
    return Row(
      children: List.generate(_labels.length, (i) {
        final active = i == step;
        final done = i < step;
        return Expanded(
          child: Column(
            children: [
              Container(
                height: 4,
                decoration: BoxDecoration(
                  color: done || active
                      ? Theme.of(context).colorScheme.primary
                      : Theme.of(context).colorScheme.surfaceContainerHighest,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
              const SizedBox(height: 4),
              Text(
                _labels[i],
                style: Theme.of(context).textTheme.labelSmall?.copyWith(
                      fontWeight: active ? FontWeight.w700 : FontWeight.w400,
                    ),
              ),
            ],
          ),
        );
      }),
    );
  }
}

// ---- Step 1: Pickup ----
class _PickupStep extends StatefulWidget {
  const _PickupStep({required this.data, required this.onChange, this.error});
  final MovingWizardData data;
  final ValueChanged<MovingWizardData> onChange;
  final String? error;

  @override
  State<_PickupStep> createState() => _PickupStepState();
}

class _PickupStepState extends State<_PickupStep> {
  late final _address = TextEditingController(text: widget.data.pickupAddress);
  late final _county = TextEditingController(text: widget.data.pickupCounty);
  late final _town = TextEditingController(text: widget.data.pickupTown);
  late final _estate = TextEditingController(text: widget.data.pickupEstate);
  late final _floor = TextEditingController(text: widget.data.pickupFloor?.toString());
  late final _parking = TextEditingController(text: widget.data.pickupParkingRestrictions);

  @override
  void dispose() {
    _address.dispose();
    _county.dispose();
    _town.dispose();
    _estate.dispose();
    _floor.dispose();
    _parking.dispose();
    super.dispose();
  }

  MovingWizardData get _d => widget.data;
  void _set(MovingWizardData d) => widget.onChange(d);

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppSectionHeader(title: 'Pickup location'),
        AppTextField(controller: _address, label: 'Pickup address', hintText: 'Street, building or estate', maxLines: 2, onChanged: (v) => _set(_d.copyWith(pickupAddress: v))),
        const AppSpacer(12),
        AppTextField(controller: _county, label: 'County', onChanged: (v) => _set(_d.copyWith(pickupCounty: v))),
        const AppSpacer(12),
        AppTextField(controller: _town, label: 'Town / locality', onChanged: (v) => _set(_d.copyWith(pickupTown: v))),
        const AppSpacer(12),
        AppTextField(controller: _estate, label: 'Estate / building (optional)', onChanged: (v) => _set(_d.copyWith(pickupEstate: v))),
        const AppSpacer(12),
        AppTextField(controller: _floor, label: 'Floor number', keyboardType: TextInputType.number, onChanged: (v) => _set(_d.copyWith(pickupFloor: int.tryParse(v)))),
        const AppSpacer(12),
        SwitchListTile(title: const Text('Lift available'), value: _d.pickupHasLift ?? false, onChanged: (v) => _set(_d.copyWith(pickupHasLift: v))),
        DropdownButtonFormField<String>(
          value: _d.pickupVehicleAccess,
          decoration: const InputDecoration(labelText: 'Vehicle access'),
          items: const [
            DropdownMenuItem(value: 'easy', child: Text('Easy')),
            DropdownMenuItem(value: 'restricted', child: Text('Restricted')),
            DropdownMenuItem(value: 'none', child: Text('None')),
          ],
          onChanged: (v) => _set(_d.copyWith(pickupVehicleAccess: v)),
        ),
        const AppSpacer(12),
        AppTextField(controller: _parking, label: 'Parking / loading restrictions (optional)', maxLines: 2, onChanged: (v) => _set(_d.copyWith(pickupParkingRestrictions: v))),
        if (widget.error != null) ...[const AppSpacer(12), AppNotice(type: NoticeType.error, message: widget.error!)],
      ],
    );
  }
}

// ---- Step 2: Destination ----
class _DestinationStep extends StatefulWidget {
  const _DestinationStep({required this.data, required this.onChange, this.error});
  final MovingWizardData data;
  final ValueChanged<MovingWizardData> onChange;
  final String? error;

  @override
  State<_DestinationStep> createState() => _DestinationStepState();
}

class _DestinationStepState extends State<_DestinationStep> {
  late final _address = TextEditingController(text: widget.data.destinationAddress);
  late final _county = TextEditingController(text: widget.data.destinationCounty);
  late final _town = TextEditingController(text: widget.data.destinationTown);
  late final _estate = TextEditingController(text: widget.data.destinationEstate);
  late final _floor = TextEditingController(text: widget.data.destinationFloor?.toString());
  late final _parking = TextEditingController(text: widget.data.destinationParkingRestrictions);

  @override
  void dispose() {
    _address.dispose();
    _county.dispose();
    _town.dispose();
    _estate.dispose();
    _floor.dispose();
    _parking.dispose();
    super.dispose();
  }

  MovingWizardData get _d => widget.data;
  void _set(MovingWizardData d) => widget.onChange(d);

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppSectionHeader(title: 'Destination'),
        AppTextField(controller: _address, label: 'Destination address', hintText: 'Street, building or estate', maxLines: 2, onChanged: (v) => _set(_d.copyWith(destinationAddress: v))),
        const AppSpacer(12),
        AppTextField(controller: _county, label: 'County', onChanged: (v) => _set(_d.copyWith(destinationCounty: v))),
        const AppSpacer(12),
        AppTextField(controller: _town, label: 'Town / locality', onChanged: (v) => _set(_d.copyWith(destinationTown: v))),
        const AppSpacer(12),
        AppTextField(controller: _estate, label: 'Estate / building (optional)', onChanged: (v) => _set(_d.copyWith(destinationEstate: v))),
        const AppSpacer(12),
        AppTextField(controller: _floor, label: 'Floor number', keyboardType: TextInputType.number, onChanged: (v) => _set(_d.copyWith(destinationFloor: int.tryParse(v)))),
        const AppSpacer(12),
        SwitchListTile(title: const Text('Lift available'), value: _d.destinationHasLift ?? false, onChanged: (v) => _set(_d.copyWith(destinationHasLift: v))),
        DropdownButtonFormField<String>(
          value: _d.destinationVehicleAccess,
          decoration: const InputDecoration(labelText: 'Vehicle access'),
          items: const [
            DropdownMenuItem(value: 'easy', child: Text('Easy')),
            DropdownMenuItem(value: 'restricted', child: Text('Restricted')),
            DropdownMenuItem(value: 'none', child: Text('None')),
          ],
          onChanged: (v) => _set(_d.copyWith(destinationVehicleAccess: v)),
        ),
        const AppSpacer(12),
        AppTextField(controller: _parking, label: 'Parking restrictions (optional)', maxLines: 2, onChanged: (v) => _set(_d.copyWith(destinationParkingRestrictions: v))),
        if (_d.pickupAddress != null) ...[
          const AppSpacer(12),
          AppCard(child: ListTile(leading: const Icon(Icons.swap_vert), title: const Text('Route'), subtitle: Text('${_d.pickupAddress} → ${_d.destinationAddress ?? '…'}'))),
        ],
        if (widget.error != null) ...[const AppSpacer(12), AppNotice(type: NoticeType.error, message: widget.error!)],
      ],
    );
  }
}

// ---- Step 3: Property & load ----
class _PropertyStep extends StatefulWidget {
  const _PropertyStep({required this.data, required this.onChange});
  final MovingWizardData data;
  final ValueChanged<MovingWizardData> onChange;

  @override
  State<_PropertyStep> createState() => _PropertyStepState();
}

class _PropertyStepState extends State<_PropertyStep> {
  late final _bedrooms = TextEditingController(text: widget.data.bedrooms?.toString());
  late final _rooms = TextEditingController(text: widget.data.rooms?.toString());
  late final _household = TextEditingController(text: widget.data.householdSize?.toString());
  late final _furniture = TextEditingController(text: widget.data.furniture);
  late final _appliances = TextEditingController(text: widget.data.appliances);
  late final _fragile = TextEditingController(text: widget.data.fragileItems);
  late final _heavy = TextEditingController(text: widget.data.heavyItems);
  late final _load = TextEditingController(text: widget.data.estimatedLoad);
  late final _special = TextEditingController(text: widget.data.specialHandling);

  @override
  void dispose() {
    _bedrooms.dispose();
    _rooms.dispose();
    _household.dispose();
    _furniture.dispose();
    _appliances.dispose();
    _fragile.dispose();
    _heavy.dispose();
    _load.dispose();
    _special.dispose();
    super.dispose();
  }

  MovingWizardData get _d => widget.data;
  void _set(MovingWizardData d) => widget.onChange(d);

  @override
  Widget build(BuildContext context) {
    final residential = _d.moveType != 'commercial';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppSectionHeader(title: 'Property & household load'),
        DropdownButtonFormField<String>(
          value: _d.moveType,
          decoration: const InputDecoration(labelText: 'Move type'),
          items: const [
            DropdownMenuItem(value: 'residential', child: Text('Residential')),
            DropdownMenuItem(value: 'commercial', child: Text('Commercial')),
          ],
          onChanged: (v) => _set(_d.copyWith(moveType: v)),
        ),
        const AppSpacer(12),
        DropdownButtonFormField<String>(
          value: _d.propertyType,
          decoration: const InputDecoration(labelText: 'Property type'),
          items: const [
            DropdownMenuItem(value: 'house', child: Text('House')),
            DropdownMenuItem(value: 'apartment', child: Text('Apartment')),
            DropdownMenuItem(value: 'office', child: Text('Office')),
            DropdownMenuItem(value: 'commercial', child: Text('Commercial')),
            DropdownMenuItem(value: 'storage', child: Text('Storage')),
            DropdownMenuItem(value: 'other', child: Text('Other')),
          ],
          onChanged: (v) => _set(_d.copyWith(propertyType: v)),
        ),
        if (residential) ...[
          const AppSpacer(12),
          AppTextField(controller: _bedrooms, label: 'Bedrooms', keyboardType: TextInputType.number, onChanged: (v) => _set(_d.copyWith(bedrooms: int.tryParse(v)))),
        ],
        const AppSpacer(12),
        AppTextField(controller: _rooms, label: 'Number of rooms', keyboardType: TextInputType.number, onChanged: (v) => _set(_d.copyWith(rooms: int.tryParse(v)))),
        if (residential) ...[
          const AppSpacer(12),
          AppTextField(controller: _household, label: 'Household size', keyboardType: TextInputType.number, onChanged: (v) => _set(_d.copyWith(householdSize: int.tryParse(v)))),
        ],
        const AppSpacer(12),
        AppTextField(controller: _furniture, label: 'Furniture & large items', maxLines: 2, onChanged: (v) => _set(_d.copyWith(furniture: v))),
        const AppSpacer(12),
        AppTextField(controller: _appliances, label: 'Appliances', maxLines: 2, onChanged: (v) => _set(_d.copyWith(appliances: v))),
        const AppSpacer(12),
        AppTextField(controller: _fragile, label: 'Fragile items', onChanged: (v) => _set(_d.copyWith(fragileItems: v))),
        const AppSpacer(12),
        AppTextField(controller: _heavy, label: 'Heavy items', onChanged: (v) => _set(_d.copyWith(heavyItems: v))),
        const AppSpacer(12),
        AppTextField(controller: _load, label: 'Estimated load (optional)', onChanged: (v) => _set(_d.copyWith(estimatedLoad: v))),
        const AppSpacer(12),
        AppTextField(controller: _special, label: 'Special handling instructions', maxLines: 2, onChanged: (v) => _set(_d.copyWith(specialHandling: v))),
      ],
    );
  }
}

// ---- Step 4: Schedule ----
class _ScheduleStep extends StatefulWidget {
  const _ScheduleStep({required this.data, required this.onChange, this.error});
  final MovingWizardData data;
  final ValueChanged<MovingWizardData> onChange;
  final String? error;

  @override
  State<_ScheduleStep> createState() => _ScheduleStepState();
}

class _ScheduleStepState extends State<_ScheduleStep> {
  late final _date = TextEditingController(text: widget.data.preferredDate);
  late final _instructions = TextEditingController(text: widget.data.schedulingInstructions);

  @override
  void dispose() {
    _date.dispose();
    _instructions.dispose();
    super.dispose();
  }

  MovingWizardData get _d => widget.data;
  void _set(MovingWizardData d) => widget.onChange(d);

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppSectionHeader(title: 'Moving date & schedule'),
        AppTextField(controller: _date, label: 'Preferred date (YYYY-MM-DD)', hintText: 'e.g. 2026-12-15', onChanged: (v) => _set(_d.copyWith(preferredDate: v))),
        const AppSpacer(12),
        DropdownButtonFormField<String>(
          value: _d.timeWindow,
          decoration: const InputDecoration(labelText: 'Time window'),
          items: const [
            DropdownMenuItem(value: 'morning', child: Text('Morning')),
            DropdownMenuItem(value: 'afternoon', child: Text('Afternoon')),
            DropdownMenuItem(value: 'evening', child: Text('Evening')),
            DropdownMenuItem(value: 'any', child: Text('Any')),
          ],
          onChanged: (v) => _set(_d.copyWith(timeWindow: v)),
        ),
        const AppSpacer(12),
        SwitchListTile(title: const Text('Date is flexible'), value: _d.flexibleDate ?? false, onChanged: (v) => _set(_d.copyWith(flexibleDate: v))),
        const AppSpacer(12),
        AppTextField(controller: _instructions, label: 'Scheduling instructions (optional)', maxLines: 2, onChanged: (v) => _set(_d.copyWith(schedulingInstructions: v))),
        const AppSpacer(12),
        const AppNotice(type: NoticeType.info, message: 'Selecting a date does not guarantee availability. Companies confirm on quotation.'),
        if (widget.error != null) ...[const AppSpacer(12), AppNotice(type: NoticeType.error, message: widget.error!)],
      ],
    );
  }
}

// ---- Step 5: Additional services ----
class _ServicesStep extends StatefulWidget {
  const _ServicesStep({required this.data, required this.onChange});
  final MovingWizardData data;
  final ValueChanged<MovingWizardData> onChange;

  static const _catalog = <String, String>{
    'packing': 'Packing',
    'unpacking': 'Unpacking',
    'loading': 'Loading',
    'unloading': 'Unloading',
    'dismantling': 'Furniture dismantling',
    'assembly': 'Furniture assembly',
    'storage': 'Storage',
    'extra_movers': 'Extra movers',
    'fragile_handling': 'Fragile-item handling',
    'special_equipment': 'Special equipment',
  };

  @override
  State<_ServicesStep> createState() => _ServicesStepState();
}

class _ServicesStepState extends State<_ServicesStep> {
  late final _notes = TextEditingController(text: widget.data.notes);

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  MovingWizardData get _d => widget.data;
  void _set(MovingWizardData d) => widget.onChange(d);

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppSectionHeader(title: 'Additional services'),
        const Text('Select add-ons you want. Priced services are confirmed by quotation.'),
        const AppSpacer(12),
        ..._ServicesStep._catalog.entries.map((e) => CheckboxListTile(
              title: Text(e.value),
              value: _d.selectedAddOnIds.contains(e.key),
              onChanged: (v) {
                final next = List<String>.from(_d.selectedAddOnIds);
                if (v == true) {
                  next.add(e.key);
                } else {
                  next.remove(e.key);
                }
                _set(_d.copyWith(selectedAddOnIds: next));
              },
            )),
        const AppSpacer(12),
        AppTextField(controller: _notes, label: 'Additional notes (optional)', maxLines: 3, onChanged: (v) => _set(_d.copyWith(notes: v))),
      ],
    );
  }
}

// ---- Step 6: Review ----
class _ReviewStep extends StatelessWidget {
  const _ReviewStep({required this.data, required this.onEdit});
  final MovingWizardData data;
  final ValueChanged<int> onEdit;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppSectionHeader(title: 'Review & submit'),
        _ReviewCard(title: 'Pickup', onEdit: () => onEdit(0), lines: [
          data.pickupAddress ?? '—',
          if (data.pickupCounty != null) data.pickupCounty!,
          if (data.pickupEstate != null) data.pickupEstate!,
          if (data.pickupFloor != null) 'Floor ${data.pickupFloor}',
        ]),
        _ReviewCard(title: 'Destination', onEdit: () => onEdit(1), lines: [
          data.destinationAddress ?? '—',
          if (data.destinationCounty != null) data.destinationCounty!,
          if (data.destinationEstate != null) data.destinationEstate!,
          if (data.destinationFloor != null) 'Floor ${data.destinationFloor}',
        ]),
        _ReviewCard(title: 'Property', onEdit: () => onEdit(2), lines: [
          if (data.moveType != null) data.moveType!,
          if (data.propertyType != null) data.propertyType!,
          if (data.bedrooms != null) '${data.bedrooms} bedrooms',
          if (data.rooms != null) '${data.rooms} rooms',
        ]),
        _ReviewCard(title: 'Schedule', onEdit: () => onEdit(3), lines: [
          data.preferredDate ?? '—',
          if (data.timeWindow != null) data.timeWindow!,
        ]),
        _ReviewCard(title: 'Services', onEdit: () => onEdit(4), lines: data.selectedAddOnIds.map((id) => _ServicesStep._catalog[id] ?? id).toList()),
        if (data.notes != null) _ReviewCard(title: 'Notes', onEdit: () => onEdit(4), lines: [data.notes!]),
        const AppSpacer(12),
        const AppNotice(type: NoticeType.info, message: 'Submitting creates a request. Companies will send quotations for you to compare.'),
      ],
    );
  }
}

class _ReviewCard extends StatelessWidget {
  const _ReviewCard({required this.title, required this.lines, required this.onEdit});
  final String title;
  final List<String> lines;
  final VoidCallback onEdit;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: ListTile(
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text(lines.where((l) => l.isNotEmpty).join(' · ')),
        trailing: TextButton(onPressed: onEdit, child: const Text('Edit')),
      ),
    );
  }
}