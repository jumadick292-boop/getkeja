import 'package:dio/dio.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';
import 'package:get_keja_mobile/features/moderation/data/models/moderation_models.dart';
import 'package:get_keja_mobile/features/moderation/domain/repositories/moderation_repository.dart';

class _MemoryStorage implements SecureStorageService {
  @override
  Future<void> delete(String key) async {}

  @override
  Future<void> deleteAll() async {}

  @override
  Future<bool> containsKey(String key) async => false;

  @override
  Future<String?> read(String key) async => null;

  @override
  Future<Map<String, String>> readAll() async => const {};

  @override
  Future<void> write(String key, String value) async {}

  @override
  Future<void> writeAll(Map<String, String> entries) async {}
}

class AuthenticatedTestNotifier extends AuthNotifier {
  AuthenticatedTestNotifier({
    List<String> roles = const ['moderator'],
    List<String> permissions = const ['property.moderate'],
  }) : super(
         ApiClient(
           dio: Dio(BaseOptions(baseUrl: 'http://localhost')),
           tokenStorage: AuthTokenStorage(_MemoryStorage()),
         ),
         AuthTokenStorage(_MemoryStorage()),
       ) {
    state = AuthState.authenticated(
      user: AuthUser(
        id: 'moderator-test-user',
        firstName: 'Test',
        lastName: 'User',
        roles: roles,
        permissions: permissions,
      ),
      accessToken: 'test-access-token',
      refreshToken: 'test-refresh-token',
    );
  }

  @override
  Future<void> restoreSession() async {}
}

class EmptyTestModerationRepository implements ModerationRepository {
  @override
  Future<({List<ModerationQueueItem> items, int total})> getQueue({
    String status = 'pending_review',
    int limit = 20,
    int offset = 0,
  }) async => (items: <ModerationQueueItem>[], total: 0);

  @override
  Future<ModerationDetail> getDetail(String listingId) async =>
      const ModerationDetail(listing: {});

  @override
  Future<Map<String, dynamic>> approve(String listingId) async => {};

  @override
  Future<Map<String, dynamic>> reject(String listingId, String reason) async =>
      {};

  @override
  Future<List<ModerationReview>> getHistory(String listingId) async => [];

  @override
  Future<BulkModerationResult> bulkApprove(List<String> listingIds) async =>
      const BulkModerationResult();

  @override
  Future<BulkModerationResult> bulkReject(
    List<String> listingIds,
    String reason,
  ) async => const BulkModerationResult();
}
