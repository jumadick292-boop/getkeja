// Driver live location sharing for an assigned moving job (Task 14.14).
// Foreground-only: uses the device GPS stream while the screen is open and the
// job is in an active tracking window. Stops on dispose. No background tracking.
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';

class DriverLocationSharingPage extends ConsumerStatefulWidget {
  const DriverLocationSharingPage({super.key, required this.jobId});

  final String jobId;

  @override
  ConsumerState<DriverLocationSharingPage> createState() => _DriverLocationSharingPageState();
}

class _DriverLocationSharingPageState extends ConsumerState<DriverLocationSharingPage> {
  StreamSubscription<Position>? _subscription;
  bool _sharing = false;
  bool _busy = false;
  String? _error;
  DateTime? _lastSent;

  @override
  void dispose() {
    _subscription?.cancel();
    super.dispose();
  }

  Future<bool> _ensurePermission() async {
    if (!await Geolocator.isLocationServiceEnabled()) {
      setState(() => _error = 'Turn on device location services to share your location.');
      return false;
    }
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.deniedForever) {
      await Geolocator.openAppSettings();
      setState(() => _error = 'Enable location permission in device settings.');
      return false;
    }
    if (permission == LocationPermission.denied) {
      setState(() => _error = 'Location permission is required to share your location.');
      return false;
    }
    return true;
  }

  Future<void> _send(Position position) async {
    final now = DateTime.now();
    if (_lastSent != null && now.difference(_lastSent!) < const Duration(seconds: 15)) return;
    _lastSent = now;
    try {
      await ref.read(movingRepositoryProvider).updateJobLocation(
        widget.jobId,
        latitude: position.latitude,
        longitude: position.longitude,
        accuracy: position.accuracy,
        speed: position.speed > 0 ? position.speed : null,
        heading: position.heading >= 0 ? position.heading : null,
      );
      if (mounted) setState(() => _error = null);
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    }
  }

  Future<void> _start() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    if (!await _ensurePermission()) {
      if (mounted) setState(() => _busy = false);
      return;
    }
    try {
      final initial = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 20)),
      );
      await _send(initial);
      _subscription = Geolocator.getPositionStream(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, distanceFilter: 10),
      ).listen(_send);
      if (mounted) setState(() => _sharing = true);
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _stop() async {
    await _subscription?.cancel();
    _subscription = null;
    if (mounted) setState(() => _sharing = false);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Share live location')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Your location is shared only with the customer for this assigned job, '
              'only while the move is in progress. Sharing stops when you tap Stop or '
              'leave this screen. Background tracking is not used.',
            ),
            const SizedBox(height: 16),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
              ),
            const SizedBox(height: 8),
            if (_sharing)
              FilledButton.icon(
                onPressed: _busy ? null : _stop,
                icon: const Icon(Icons.stop_circle_outlined),
                label: const Text('Stop sharing'),
              )
            else
              FilledButton.icon(
                onPressed: _busy ? null : _start,
                icon: const Icon(Icons.location_searching),
                label: Text(_busy ? 'Starting…' : 'Start sharing'),
              ),
          ],
        ),
      ),
    );
  }
}