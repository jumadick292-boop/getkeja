import 'package:dio/dio.dart';

class WalletRemoteDataSource {
  WalletRemoteDataSource(this._dio);

  final Dio _dio;

  Future<Map<String, dynamic>> summary() async {
    final response = await _dio.get<Map<String, dynamic>>(
      '/api/v1/wallets/customer/summary',
    );
    return response.data?['data'] as Map<String, dynamic>;
  }

  Future<List<dynamic>> transactions({int limit = 50, int offset = 0}) async {
    final response = await _dio.get<Map<String, dynamic>>(
      '/api/v1/wallets/customer/transactions',
      queryParameters: {'limit': limit, 'offset': offset},
    );
    return (response.data?['data'] as List<dynamic>);
  }

  Future<Map<String, dynamic>> initiateFunding({
    required num amount,
    required String provider,
    String? phoneNumber,
    required String idempotencyKey,
  }) async {
    final response = await _dio.post<Map<String, dynamic>>(
      '/api/v1/wallets/customer/funding',
      data: {
        'amount': amount,
        'provider': provider,
        'phoneNumber': ?phoneNumber,
        'idempotencyKey': idempotencyKey,
      },
    );
    return response.data?['data'] as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> fundingStatus(String fundingAttemptId) async {
    final response = await _dio.get<Map<String, dynamic>>(
      '/api/v1/wallets/customer/funding/$fundingAttemptId',
    );
    return response.data?['data'] as Map<String, dynamic>;
  }

  Future<List<dynamic>> eligibleInvoices() async {
    final response = await _dio.get<Map<String, dynamic>>(
      '/api/v1/wallets/customer/invoices/eligible',
    );
    return (response.data?['data'] as List<dynamic>);
  }

  Future<Map<String, dynamic>> eligibleInvoice(String invoiceId) async {
    final response = await _dio.get<Map<String, dynamic>>(
      '/api/v1/wallets/customer/invoices/eligible',
    );
    final invoices = (response.data?['data'] as List<dynamic>);
    for (final item in invoices) {
      if (item is Map<String, dynamic> && '${item['id']}' == invoiceId) {
        return item;
      }
    }
    throw DioException(
      requestOptions: RequestOptions(path: '/wallets/customer/invoices/$invoiceId'),
      response: Response(
        requestOptions: RequestOptions(path: '/wallets/customer/invoices/$invoiceId'),
        statusCode: 404,
        data: const {'message': 'Invoice not found'},
      ),
      type: DioExceptionType.badResponse,
    );
  }

  Future<Map<String, dynamic>> payInvoice({
    required String invoiceId,
    required num amount,
    required String idempotencyKey,
  }) async {
    final response = await _dio.post<Map<String, dynamic>>(
      '/api/v1/wallets/customer/invoices/pay',
      data: {
        'invoiceId': invoiceId,
        'amount': amount,
        'idempotencyKey': idempotencyKey,
      },
    );
    return response.data?['data'] as Map<String, dynamic>;
  }
}
