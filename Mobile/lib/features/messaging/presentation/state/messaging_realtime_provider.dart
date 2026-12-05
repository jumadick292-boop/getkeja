import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/config/api_config.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:web_socket_channel/web_socket_channel.dart';

enum MessagingRealtimeStatus {
  disconnected,
  connecting,
  connected,
  reconnecting,
  error,
}

class MessagingRealtimeState {
  const MessagingRealtimeState({required this.status, this.lastMessage});

  final MessagingRealtimeStatus status;
  final Map<String, dynamic>? lastMessage;
}

final messagingRealtimeStatusProvider =
    NotifierProvider.family<
      MessagingRealtimeNotifier,
      MessagingRealtimeState,
      String
    >(MessagingRealtimeNotifier.new);

class MessagingRealtimeNotifier extends Notifier<MessagingRealtimeState> {
  MessagingRealtimeNotifier(this._conversationId);

  final String _conversationId;
  bool _disposed = false;
  WebSocketChannel? _channel;
  StreamSubscription<dynamic>? _subscription;
  Timer? _reconnectTimer;
  int _attempt = 0;

  @override
  MessagingRealtimeState build() {
    ref.onDispose(() {
      _disposed = true;
      _closeConnection();
    });
    Future<void>.microtask(connect);
    return const MessagingRealtimeState(
      status: MessagingRealtimeStatus.connecting,
    );
  }

  Future<void> connect() async {
    if (_disposed) return;
    await _subscription?.cancel();
    _subscription = null;
    await _channel?.sink.close();
    _channel = null;
    if (_disposed) return;
    state = const MessagingRealtimeState(
      status: MessagingRealtimeStatus.connecting,
    );
    try {
      final storage = ref.read(authTokenStorageProvider);
      final token = await storage.getAccessToken();
      if (_disposed) return;
      if (token == null || token.isEmpty) {
        state = const MessagingRealtimeState(
          status: MessagingRealtimeStatus.error,
        );
        return;
      }
      final uri = buildMessagingRealtimeUri(ApiConfig.baseUrl, token);
      _channel = WebSocketChannel.connect(uri);
      await _channel!.ready;
      if (_disposed) return;
      state = const MessagingRealtimeState(
        status: MessagingRealtimeStatus.connected,
      );
      _attempt = 0;
      _channel!.sink.add(
        '{"type":"subscribe","conversationId":"$_conversationId"}',
      );
      _subscription = _channel!.stream.listen(
        (event) {
          if (_disposed) return;
          if (event is String && event.contains('"message.created"')) {
            state = MessagingRealtimeState(
              status: MessagingRealtimeStatus.connected,
              lastMessage: <String, dynamic>{'raw': event},
            );
          }
        },
        onDone: scheduleReconnect,
        onError: (_) => scheduleReconnect(),
      );
    } catch (_) {
      scheduleReconnect();
    }
  }

  void scheduleReconnect() {
    if (_disposed) return;
    state = const MessagingRealtimeState(
      status: MessagingRealtimeStatus.reconnecting,
    );
    _reconnectTimer?.cancel();
    _attempt += 1;
    final delay = Duration(
      milliseconds: (500 * (1 << _attempt)).clamp(500, 10000),
    );
    _reconnectTimer = Timer(delay, connect);
  }

  void _closeConnection() {
    _reconnectTimer?.cancel();
    final subscription = _subscription;
    _subscription = null;
    if (subscription != null) unawaited(subscription.cancel());
    final channel = _channel;
    _channel = null;
    if (channel != null) unawaited(channel.sink.close());
  }
}

Uri buildMessagingRealtimeUri(String apiBaseUrl, String accessToken) {
  final apiUri = Uri.parse(apiBaseUrl);
  final scheme = switch (apiUri.scheme) {
    'http' => 'ws',
    'https' => 'wss',
    _ => throw ArgumentError.value(
      apiBaseUrl,
      'apiBaseUrl',
      'Must use HTTP(S)',
    ),
  };
  final basePath = apiUri.path.replaceFirst(RegExp(r'/+$'), '');
  return apiUri.replace(
    scheme: scheme,
    path: '$basePath/api/v1/messaging/realtime',
    queryParameters: {...apiUri.queryParameters, 'access_token': accessToken},
  );
}
