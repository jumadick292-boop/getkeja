import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/constants/app_constants.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';

void main() {
  group('ApiClient request paths', () {
    late Uri? requestUri;
    late ApiClient client;

    setUp(() {
      requestUri = null;
      final dio = Dio(BaseOptions(baseUrl: ApiConfig.authBaseUrl));
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            requestUri = options.uri;
            handler.resolve(_success(options));
          },
        ),
      );
      client = ApiClient(
        dio: dio,
        tokenStorage: AuthTokenStorage(_FakeStorage()),
      );
    });

    test('sends profile endpoints at the API root', () async {
      await client.get<Map<String, dynamic>>('/api/v1/profile/profiles');

      expect(requestUri?.path, '/api/v1/profile/profiles');
    });

    test('keeps auth account endpoints under the auth API prefix', () async {
      await client.get<Map<String, dynamic>>('/account/preferences');

      expect(requestUri?.path, '/api/v1/auth/account/preferences');
    });
  });

  group('AuthInterceptor', () {
    test('attaches the exact stored token and never logs it', () async {
      const accessToken = 'stored-access-token-for-test';
      final tokenStorage = AuthTokenStorage(
        _FakeStorage(values: {AppConstants.accessTokenKey: accessToken}),
      );
      String? authorizationHeader;
      final logMessages = <String>[];
      final previousDebugPrint = debugPrint;
      debugPrint = (message, {wrapWidth}) {
        if (message != null) logMessages.add(message);
      };
      addTearDown(() => debugPrint = previousDebugPrint);

      final dio = _dioWithAdapter((options) async {
        authorizationHeader = options.headers['Authorization'] as String?;
        return const _StubResponse(200, {'success': true});
      });
      dio.interceptors
        ..add(AuthInterceptor(tokenStorage))
        ..add(LoggingInterceptor());

      await dio.get<Map<String, dynamic>>('/account/profile');

      expect(authorizationHeader, 'Bearer $accessToken');
      expect(logMessages.join('\n'), isNot(contains(accessToken)));
      expect(logMessages.join('\n'), contains('***REDACTED***'));
    });

    test('omits absent and stale authorization headers', () async {
      final tokenStorage = AuthTokenStorage(_FakeStorage());
      final authorizationHeaders = <String>[];
      final dio = _dioWithAdapter((options) async {
        authorizationHeaders.addAll(
          options.headers.entries
              .where((entry) => entry.key.toLowerCase() == 'authorization')
              .map((entry) => entry.value.toString()),
        );
        return const _StubResponse(200, {'success': true});
      })..interceptors.add(AuthInterceptor(tokenStorage));

      await dio.get<Map<String, dynamic>>(
        '/account/profile',
        options: Options(headers: {'authorization': 'stale-request-token'}),
      );

      expect(authorizationHeaders, isEmpty);
    });

    test('preserves MFA enrollment authorization headers', () async {
      final tokenStorage = AuthTokenStorage(_FakeStorage());
      String? authorizationHeader;
      final dio = _dioWithAdapter((options) async {
        authorizationHeader = options.headers['Authorization'] as String?;
        return const _StubResponse(200, {'success': true});
      })..interceptors.add(AuthInterceptor(tokenStorage));

      await dio.post<Map<String, dynamic>>(
        '/mfa/enrollment/start',
        options: Options(
          headers: {'Authorization': 'MFA-Enrollment enrollment-token'},
        ),
      );

      expect(authorizationHeader, 'MFA-Enrollment enrollment-token');
    });

    test('omits whitespace-only stored access tokens', () async {
      final tokenStorage = AuthTokenStorage(
        _FakeStorage(values: {AppConstants.accessTokenKey: ' \t '}),
      );
      String? authorizationHeader;
      final dio = _dioWithAdapter((options) async {
        authorizationHeader = options.headers['Authorization'] as String?;
        return const _StubResponse(200, {'success': true});
      })..interceptors.add(AuthInterceptor(tokenStorage));

      await dio.get<Map<String, dynamic>>('/account/profile');

      expect(authorizationHeader, isNull);
    });

    test(
      'persists refreshed tokens and retries once with the new token',
      () async {
        const oldAccessToken = 'expired-access-token';
        const oldRefreshToken = 'old-refresh-token';
        const newAccessToken = 'refreshed-access-token';
        const newRefreshToken = 'rotated-refresh-token';
        final storage = _FakeStorage(
          values: {
            AppConstants.accessTokenKey: oldAccessToken,
            AppConstants.refreshTokenKey: oldRefreshToken,
          },
        );
        final tokenStorage = AuthTokenStorage(storage);
        var refreshCalls = 0;
        var retryCalls = 0;
        String? initialAuthorization;
        String? retryAuthorization;
        final logMessages = <String>[];
        final previousDebugPrint = debugPrint;
        debugPrint = (message, {wrapWidth}) {
          if (message != null) logMessages.add(message);
        };
        addTearDown(() => debugPrint = previousDebugPrint);

        final refreshDio = _dioWithAdapter((options) async {
          refreshCalls++;
          expect(options.path, '/refresh');
          expect(
            (options.data as Map<String, dynamic>)['refreshToken'],
            oldRefreshToken,
          );
          return const _StubResponse(200, {
            'data': {
              'accessToken': newAccessToken,
              'refreshToken': newRefreshToken,
            },
          });
        })..interceptors.add(LoggingInterceptor());
        final retryDio = _dioWithAdapter((options) async {
          retryCalls++;
          retryAuthorization = options.headers['Authorization'] as String?;
          return const _StubResponse(200, {'success': true});
        })..interceptors.add(LoggingInterceptor());
        final dio =
            _dioWithAdapter((options) async {
                initialAuthorization =
                    options.headers['Authorization'] as String?;
                return const _StubResponse(401, {'code': 'TOKEN_EXPIRED'});
              })
              ..interceptors.addAll([
                AuthInterceptor(
                  tokenStorage,
                  refreshDio: refreshDio,
                  retryDio: retryDio,
                ),
                LoggingInterceptor(),
              ]);

        await ApiClient(
          dio: dio,
          tokenStorage: tokenStorage,
        ).get<Map<String, dynamic>>('/account/profile');

        expect(initialAuthorization, 'Bearer $oldAccessToken');
        expect(retryAuthorization, 'Bearer $newAccessToken');
        expect(retryAuthorization, isNot('Bearer $oldAccessToken'));
        expect(storage.values[AppConstants.accessTokenKey], newAccessToken);
        expect(storage.values[AppConstants.refreshTokenKey], newRefreshToken);
        expect(refreshCalls, 1);
        expect(retryCalls, 1);
        final logs = logMessages.join('\n');
        expect(logs, isNot(contains(oldAccessToken)));
        expect(logs, isNot(contains(oldRefreshToken)));
        expect(logs, isNot(contains(newAccessToken)));
        expect(logs, isNot(contains(newRefreshToken)));
      },
    );

    test('coalesces concurrent expired requests into one refresh', () async {
      const oldAccessToken = 'concurrent-expired-access';
      const oldRefreshToken = 'concurrent-refresh-token';
      const newAccessToken = 'concurrent-refreshed-access';
      const newRefreshToken = 'concurrent-rotated-refresh';
      final storage = _FakeStorage(
        values: {
          AppConstants.accessTokenKey: oldAccessToken,
          AppConstants.refreshTokenKey: oldRefreshToken,
        },
      );
      final tokenStorage = AuthTokenStorage(storage);
      final bothInitialRequestsReceived = Completer<void>();
      final refreshStarted = Completer<void>();
      final allowRefreshToFinish = Completer<void>();
      var initialCalls = 0;
      var refreshCalls = 0;
      final retryAuthorizationHeaders = <String?>[];

      final refreshDio = _dioWithAdapter((options) async {
        refreshCalls++;
        if (!refreshStarted.isCompleted) refreshStarted.complete();
        await allowRefreshToFinish.future;
        return const _StubResponse(200, {
          'data': {
            'accessToken': newAccessToken,
            'refreshToken': newRefreshToken,
          },
        });
      });
      final retryDio = _dioWithAdapter((options) async {
        retryAuthorizationHeaders.add(
          options.headers['Authorization'] as String?,
        );
        return const _StubResponse(200, {'success': true});
      });
      final dio = _dioWithAdapter((_) async {
        initialCalls++;
        if (initialCalls == 2 && !bothInitialRequestsReceived.isCompleted) {
          bothInitialRequestsReceived.complete();
        }
        return const _StubResponse(401, {'code': 'TOKEN_EXPIRED'});
      });
      dio.interceptors.add(
        AuthInterceptor(
          tokenStorage,
          refreshDio: refreshDio,
          retryDio: retryDio,
        ),
      );
      final client = ApiClient(dio: dio, tokenStorage: tokenStorage);

      final firstRequest = client.get<Map<String, dynamic>>('/account/first');
      final secondRequest = client.get<Map<String, dynamic>>('/account/second');
      await bothInitialRequestsReceived.future;
      await refreshStarted.future;
      allowRefreshToFinish.complete();
      await Future.wait([firstRequest, secondRequest]);

      expect(refreshCalls, 1);
      expect(initialCalls, 2);
      expect(retryAuthorizationHeaders, [
        'Bearer $newAccessToken',
        'Bearer $newAccessToken',
      ]);
      expect(storage.values[AppConstants.accessTokenKey], newAccessToken);
      expect(storage.values[AppConstants.refreshTokenKey], newRefreshToken);
    });

    test('late stale-token failures reuse the refreshed token', () async {
      const oldAccessToken = 'late-expired-access';
      const oldRefreshToken = 'late-refresh-token';
      const newAccessToken = 'late-refreshed-access';
      const newRefreshToken = 'late-rotated-refresh';
      final storage = _FakeStorage(
        values: {
          AppConstants.accessTokenKey: oldAccessToken,
          AppConstants.refreshTokenKey: oldRefreshToken,
        },
      );
      final tokenStorage = AuthTokenStorage(storage);
      final lateRequestSent = Completer<void>();
      final releaseLateResponse = Completer<void>();
      var refreshCalls = 0;
      final retryAuthorizationHeaders = <String?>[];

      final refreshDio = _dioWithAdapter((_) async {
        refreshCalls++;
        return const _StubResponse(200, {
          'data': {
            'accessToken': newAccessToken,
            'refreshToken': newRefreshToken,
          },
        });
      });
      final retryDio = _dioWithAdapter((options) async {
        retryAuthorizationHeaders.add(
          options.headers['Authorization'] as String?,
        );
        return const _StubResponse(200, {'success': true});
      });
      final dio = _dioWithAdapter((options) async {
        if (options.path.endsWith('/late') && !lateRequestSent.isCompleted) {
          lateRequestSent.complete();
          await releaseLateResponse.future;
        }
        return const _StubResponse(401, {'code': 'TOKEN_EXPIRED'});
      });
      dio.interceptors.add(
        AuthInterceptor(
          tokenStorage,
          refreshDio: refreshDio,
          retryDio: retryDio,
        ),
      );
      final client = ApiClient(dio: dio, tokenStorage: tokenStorage);

      final lateRequest = client.get<Map<String, dynamic>>('/account/late');
      await lateRequestSent.future;
      await client.get<Map<String, dynamic>>('/account/first');
      releaseLateResponse.complete();
      await lateRequest;

      expect(refreshCalls, 1);
      expect(retryAuthorizationHeaders, [
        'Bearer $newAccessToken',
        'Bearer $newAccessToken',
      ]);
      expect(storage.values[AppConstants.accessTokenKey], newAccessToken);
      expect(storage.values[AppConstants.refreshTokenKey], newRefreshToken);
    });

    test(
      'clears session and surfaces original failure when refresh fails',
      () async {
        const oldAccessToken = 'expired-access-token';
        const oldRefreshToken = 'invalid-refresh-token';
        final storage = _FakeStorage(
          values: {
            AppConstants.accessTokenKey: oldAccessToken,
            AppConstants.refreshTokenKey: oldRefreshToken,
          },
        );
        final tokenStorage = AuthTokenStorage(storage);
        var retryCalls = 0;
        final refreshDio = _dioWithAdapter((_) async {
          return const _StubResponse(401, {'code': 'TOKEN_REVOKED'});
        });
        final retryDio = _dioWithAdapter((_) async {
          retryCalls++;
          return const _StubResponse(200, {'success': true});
        });
        final dio =
            _dioWithAdapter((_) async {
                return const _StubResponse(401, {'code': 'TOKEN_EXPIRED'});
              })
              ..interceptors.add(
                AuthInterceptor(
                  tokenStorage,
                  refreshDio: refreshDio,
                  retryDio: retryDio,
                ),
              );

        await expectLater(
          ApiClient(
            dio: dio,
            tokenStorage: tokenStorage,
          ).get<Map<String, dynamic>>('/account/profile'),
          throwsA(
            isA<DioException>().having(
              (error) => error.response?.data['code'],
              'original error code',
              'TOKEN_EXPIRED',
            ),
          ),
        );

        expect(storage.values, isEmpty);
        expect(retryCalls, 0);
      },
    );

    test(
      'does not refresh or retry again after a retry is unauthorized',
      () async {
        final storage = _FakeStorage(
          values: {
            AppConstants.accessTokenKey: 'expired-access-token',
            AppConstants.refreshTokenKey: 'refresh-token',
          },
        );
        final tokenStorage = AuthTokenStorage(storage);
        var refreshCalls = 0;
        var requestCalls = 0;
        final refreshDio = _dioWithAdapter((_) async {
          refreshCalls++;
          return const _StubResponse(200, {
            'data': {'accessToken': 'new-access-token'},
          });
        });
        final dio = _dioWithAdapter((_) async {
          requestCalls++;
          return const _StubResponse(401, {'code': 'TOKEN_EXPIRED'});
        });
        dio.interceptors.add(
          AuthInterceptor(tokenStorage, refreshDio: refreshDio, retryDio: dio),
        );

        await expectLater(
          ApiClient(
            dio: dio,
            tokenStorage: tokenStorage,
          ).get<Map<String, dynamic>>('/account/profile'),
          throwsA(isA<DioException>()),
        );

        expect(requestCalls, 2);
        expect(refreshCalls, 1);
        expect(storage.values, isEmpty);
      },
    );
  });
}

Dio _dioWithAdapter(Future<_StubResponse> Function(RequestOptions) handle) {
  final dio = Dio(BaseOptions(baseUrl: ApiConfig.authBaseUrl));
  dio.httpClientAdapter = _CallbackAdapter(handle);
  return dio;
}

Response<Map<String, dynamic>> _success(RequestOptions options) {
  return Response<Map<String, dynamic>>(
    requestOptions: options,
    statusCode: 200,
    data: {'success': true},
  );
}

class _StubResponse {
  const _StubResponse(this.statusCode, this.data);

  final int statusCode;
  final Map<String, dynamic> data;
}

class _CallbackAdapter implements HttpClientAdapter {
  const _CallbackAdapter(this.handle);

  final Future<_StubResponse> Function(RequestOptions) handle;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final response = await handle(options);
    return ResponseBody.fromString(
      jsonEncode(response.data),
      response.statusCode,
      headers: {
        Headers.contentTypeHeader: ['application/json'],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

class _FakeStorage implements SecureStorageService {
  _FakeStorage({Map<String, String> values = const {}})
    : values = Map<String, String>.of(values);

  final Map<String, String> values;

  @override
  Future<bool> containsKey(String key) async => values.containsKey(key);

  @override
  Future<void> delete(String key) async {
    values.remove(key);
  }

  @override
  Future<void> deleteAll() async => values.clear();

  @override
  Future<String?> read(String key) async => values[key];

  @override
  Future<Map<String, String>> readAll() async => Map<String, String>.of(values);

  @override
  Future<void> write(String key, String value) async {
    values[key] = value;
  }

  @override
  Future<void> writeAll(Map<String, String> entries) async {
    values.addAll(entries);
  }
}
