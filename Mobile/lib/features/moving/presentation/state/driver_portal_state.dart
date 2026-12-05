// Driver portal state (Task 14.15) — company-issued driver self-service.
// Uses the moving datasource directly; the portal is intentionally separate
// from the provider/customer notifiers because driver authorization is
// governed by the linked driver account, not a provider profile.
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../data/datasources/moving_remote_datasource.dart';
import 'moving_state.dart';

final driverSelfProvider = NotifierProvider<DriverSelfNotifier, AsyncValue<Map<String, dynamic>>>(
  DriverSelfNotifier.new,
);

class DriverSelfNotifier extends Notifier<AsyncValue<Map<String, dynamic>>> {
  @override
  AsyncValue<Map<String, dynamic>> build() => const AsyncValue.loading();

  MovingRemoteDataSource get _ds => ref.read(movingRemoteDataSourceProvider);

  Future<void> load() async {
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(() => _ds.getDriverSelf());
  }
}

final driverJobsProvider = NotifierProvider<DriverJobsNotifier, AsyncValue<List<Map<String, dynamic>>>>(
  DriverJobsNotifier.new,
);

class DriverJobsNotifier extends Notifier<AsyncValue<List<Map<String, dynamic>>>> {
  @override
  AsyncValue<List<Map<String, dynamic>>> build() => const AsyncValue.loading();

  MovingRemoteDataSource get _ds => ref.read(movingRemoteDataSourceProvider);

  Future<void> load() async {
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(() => _ds.listDriverJobs());
  }
}

final driverJobDetailProvider = NotifierProvider.family<DriverJobDetailNotifier, AsyncValue<Map<String, dynamic>>, String>(
  DriverJobDetailNotifier.new,
);

class DriverJobDetailNotifier extends Notifier<AsyncValue<Map<String, dynamic>>> {
  DriverJobDetailNotifier(this.jobId);

  final String jobId;

  @override
  AsyncValue<Map<String, dynamic>> build() => const AsyncValue.loading();

  MovingRemoteDataSource get _ds => ref.read(movingRemoteDataSourceProvider);

  Future<void> load() async {
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(() => _ds.getDriverJob(jobId));
  }

  Future<void> advance(String toStatus) async {
    await _ds.driverUpdateProgress(jobId, toStatus);
    await load();
  }

  Future<void> shareLocation({required double latitude, required double longitude}) async {
    await _ds.driverUpdateLocation(jobId, latitude: latitude, longitude: longitude);
    await load();
  }
}

final driverComplianceProvider = NotifierProvider<DriverComplianceNotifier, AsyncValue<Map<String, dynamic>>>(
  DriverComplianceNotifier.new,
);

class DriverComplianceNotifier extends Notifier<AsyncValue<Map<String, dynamic>>> {
  @override
  AsyncValue<Map<String, dynamic>> build() => const AsyncValue.loading();

  MovingRemoteDataSource get _ds => ref.read(movingRemoteDataSourceProvider);

  Future<void> load() async {
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(() => _ds.getDriverCompliance());
  }

  Future<void> setAvailability(String availability, {String? reason}) async {
    await _ds.setDriverSelfAvailability(availability, reason: reason);
    await load();
  }
}