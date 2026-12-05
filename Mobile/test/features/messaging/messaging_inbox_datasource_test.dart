import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/messaging/data/datasources/messaging_remote_datasource.dart';

class _InboxAdapter implements HttpClientAdapter {
  final requests = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requests.add(options);
    final payload = options.path.endsWith('/unread-count')
        ? <String, dynamic>{'unreadCount': 4}
        : <String, dynamic>{
            'items': [
              {
                'id': 'conversation-1',
                'subject': 'Viewing follow-up',
                'lastMessagePreview': 'The keys are ready.',
                'participantCount': 2,
                'unreadCount': 1,
              },
            ],
            'total': 1,
            'limit': 50,
            'offset': 0,
          };
    return ResponseBody.fromString(
      jsonEncode(payload),
      200,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  test(
    'loads permission-scoped inbox data and unread count from existing API',
    () async {
      final adapter = _InboxAdapter();
      final dio = Dio()..httpClientAdapter = adapter;
      final datasource = MessagingRemoteDataSource(dio);

      final conversations = await datasource.getConversations(search: 'keys');
      final unread = await datasource.getUnreadCount();

      expect(conversations, hasLength(1));
      expect(conversations.single['id'], 'conversation-1');
      expect(conversations.single['lastMessagePreview'], 'The keys are ready.');
      expect(unread, 4);
      expect(adapter.requests.first.queryParameters['search'], 'keys');
      expect(adapter.requests[1].path, contains('/conversations/unread-count'));
    },
  );
}
