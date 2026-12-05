import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';

class PropertyLocationPickerPage extends StatefulWidget {
  const PropertyLocationPickerPage({
    super.key,
    this.initialLatitude,
    this.initialLongitude,
  });

  final double? initialLatitude;
  final double? initialLongitude;

  @override
  State<PropertyLocationPickerPage> createState() =>
      _PropertyLocationPickerPageState();
}

class _PropertyLocationPickerPageState extends State<PropertyLocationPickerPage> {
  static const LatLng _defaultCenter = LatLng(-1.286389, 36.817223);
  LatLng? _selected;
  bool _isFinding = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    if (widget.initialLatitude != null && widget.initialLongitude != null) {
      _selected = LatLng(widget.initialLatitude!, widget.initialLongitude!);
    }
  }

  Future<void> _useCurrentLocation() async {
    setState(() {
      _isFinding = true;
      _error = null;
    });
    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) throw StateError('Turn on device location services.');
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied) {
        throw StateError('Location permission was denied.');
      }
      if (permission == LocationPermission.deniedForever) {
        await Geolocator.openAppSettings();
        throw StateError('Enable location permission in device settings.');
      }
      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 20),
        ),
      );
      if (!mounted) return;
      setState(() => _selected = LatLng(position.latitude, position.longitude));
    } catch (error) {
      if (mounted) setState(() => _error = 'Unable to get location: $error');
    } finally {
      if (mounted) setState(() => _isFinding = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final initial = _selected ?? _defaultCenter;
    return Scaffold(
      appBar: AppBar(title: const Text('Select property location')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_error != null)
            Card(
              color: Theme.of(context).colorScheme.errorContainer,
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Text(_error!),
              ),
            ),
          SizedBox(
            height: 300,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(16),
              child: GoogleMap(
                initialCameraPosition: CameraPosition(
                  target: initial,
                  zoom: _selected == null ? 6.5 : 15,
                ),
                onTap: (position) => setState(() => _selected = position),
                markers: _selected == null
                    ? const {}
                    : {
                        Marker(
                          markerId: const MarkerId('property-pin'),
                          position: _selected!,
                          draggable: true,
                          onDragEnd: (position) =>
                              setState(() => _selected = position),
                        ),
                      },
                myLocationButtonEnabled: false,
                mapToolbarEnabled: false,
              ),
            ),
          ),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: _isFinding ? null : _useCurrentLocation,
            icon: _isFinding
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.my_location),
            label: const Text('Use current location'),
          ),
          if (_selected != null) ...[
            const SizedBox(height: 8),
            Text(
              '${_selected!.latitude.toStringAsFixed(6)}, '
              '${_selected!.longitude.toStringAsFixed(6)}',
              textAlign: TextAlign.center,
            ),
          ],
          const SizedBox(height: 20),
          Align(
            alignment: Alignment.centerRight,
            child: FilledButton(
              onPressed: _selected == null
                  ? null
                  : () => Navigator.of(context).pop(_selected),
              child: const Text('Confirm location'),
            ),
          ),
        ],
      ),
    );
  }
}
