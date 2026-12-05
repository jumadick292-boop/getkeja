// Live moving-job tracking map (Task 14.14). Polls the authorized location
// endpoint while the job is active; renders pickup/destination/driver pins.
// Falls back to coordinates + stale/unavailable states when maps are disabled.
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';

const bool _mapsEnabled = bool.fromEnvironment('GOOGLE_MAPS_ENABLED');

class MovingJobTrackingView extends ConsumerStatefulWidget {
  const MovingJobTrackingView({
    super.key,
    required this.jobId,
    required this.providerSide,
    this.origin,
    this.destination,
  });

  final String jobId;
  final bool providerSide;
  final LatLng? origin;
  final LatLng? destination;

  @override
  ConsumerState<MovingJobTrackingView> createState() => _MovingJobTrackingViewState();
}

class _MovingJobTrackingViewState extends ConsumerState<MovingJobTrackingView> {
  Timer? _timer;
  Map<String, dynamic>? _data;
  String? _error;

  @override
  void initState() {
    super.initState();
    _refresh();
    _timer = Timer.periodic(const Duration(seconds: 15), (_) => _refresh());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _refresh() async {
    try {
      final repo = ref.read(movingRepositoryProvider);
      final data = widget.providerSide
          ? await repo.getProviderJobLocation(widget.jobId)
          : await repo.getCustomerJobLocation(widget.jobId);
      if (!mounted) return;
      setState(() {
        _data = data;
        _error = null;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = '$error');
    }
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    final trackingActive = data?['trackingActive'] == true;
    final location = data?['location'] is Map
        ? Map<String, dynamic>.from(data!['location'] as Map)
        : null;
    final stale = data?['stale'] == true;
    final assignment = data?['assignment'] is Map
        ? Map<String, dynamic>.from(data!['assignment'] as Map)
        : null;

    if (!trackingActive) {
      return _placeholder(
        icon: Icons.location_off_outlined,
        title: 'Live tracking is unavailable',
        subtitle: 'Tracking is only available while the move is in progress.',
      );
    }
    if (location == null) {
      return _placeholder(
        icon: Icons.location_searching,
        title: 'Waiting for the driver location',
        subtitle: stale
            ? 'The driver has not shared a recent location.'
            : 'The driver will appear here once they start sharing.',
      );
    }

    final lat = double.tryParse(location['latitude'].toString());
    final lon = double.tryParse(location['longitude'].toString());
    if (lat == null || lon == null) {
      return _placeholder(
        icon: Icons.location_off_outlined,
        title: 'Location unavailable',
        subtitle: 'The driver location could not be read.',
      );
    }

    final driverPos = LatLng(lat, lon);
    final markers = <Marker>{
      Marker(
        markerId: const MarkerId('driver'),
        position: driverPos,
        icon: BitmapDescriptor.defaultMarkerWithHue(BitmapDescriptor.hueAzure),
        infoWindow: InfoWindow(
          title: assignment?['driverName']?.toString() ?? 'Driver',
          snippet: stale ? 'Last update ${location['recordedAt']}' : 'Live',
        ),
      ),
      if (widget.origin != null)
        Marker(markerId: const MarkerId('origin'), position: widget.origin!, infoWindow: const InfoWindow(title: 'Pickup')),
      if (widget.destination != null)
        Marker(markerId: const MarkerId('destination'), position: widget.destination!, infoWindow: const InfoWindow(title: 'Destination')),
    };

    final recordedAt = location['recordedAt']?.toString() ?? '';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_mapsEnabled)
          SizedBox(
            height: 320,
            child: GoogleMap(
              initialCameraPosition: CameraPosition(target: driverPos, zoom: 14),
              markers: markers,
              myLocationButtonEnabled: false,
              mapToolbarEnabled: false,
            ),
          )
        else
          _placeholder(
            icon: Icons.map_outlined,
            title: 'Driver location',
            subtitle: '${lat.toStringAsFixed(5)}, ${lon.toStringAsFixed(5)}',
          ),
        const SizedBox(height: 8),
        Row(
          children: [
            Icon(stale ? Icons.schedule : Icons.sensors, size: 18),
            const SizedBox(width: 6),
            Expanded(
              child: Text(
                stale ? 'Last update: $recordedAt (stale)' : 'Live · updated $recordedAt',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ),
            TextButton(onPressed: _refresh, child: const Text('Refresh')),
          ],
        ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
          ),
      ],
    );
  }

  Widget _placeholder({required IconData icon, required String title, required String subtitle}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 32),
      child: Column(
        children: [
          Icon(icon, size: 40, color: Theme.of(context).colorScheme.outline),
          const SizedBox(height: 12),
          Text(title, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 4),
          Text(subtitle, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
        ],
      ),
    );
  }
}