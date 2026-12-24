import 'package:dio/dio.dart';
import 'package:labix_mobile/core/config/env.dart';
import 'package:labix_mobile/core/storage/token_storage.dart';

/// Thrown for any API failure, carrying a UI-friendly message.
class ApiException implements Exception {
  const ApiException(this.message, [this.statusCode]);
  final String message;
  final int? statusCode;
  @override
  String toString() => message;
}

/// Dio wrapper: attaches the bearer token, unwraps the `{success,data,error}`
/// envelope, and normalises errors. On 401 it clears the stored token.
class ApiClient {
  ApiClient({required TokenStorage tokenStorage, Dio? dio})
      : _tokenStorage = tokenStorage,
        _dio = dio ??
            Dio(BaseOptions(
              baseUrl: Env.apiUrl,
              connectTimeout: const Duration(seconds: 10),
              receiveTimeout: const Duration(seconds: 30),
            )) {
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await _tokenStorage.read();
          if (token != null) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (e, handler) async {
          if (e.response?.statusCode == 401) {
            await _tokenStorage.clear();
          }
          handler.next(e);
        },
      ),
    );
  }

  final Dio _dio;
  final TokenStorage _tokenStorage;

  Future<dynamic> get(String path, {Map<String, dynamic>? query}) =>
      _send(() => _dio.get(path, queryParameters: query));

  Future<dynamic> post(String path, {Object? body}) =>
      _send(() => _dio.post(path, data: body));

  Future<dynamic> put(String path, {Object? body}) =>
      _send(() => _dio.put(path, data: body));

  Future<dynamic> patch(String path, {Object? body}) =>
      _send(() => _dio.patch(path, data: body));

  Future<dynamic> _send(Future<Response<dynamic>> Function() call) async {
    try {
      final res = await call();
      final data = res.data;
      if (data is Map<String, dynamic> && data.containsKey('success')) {
        if (data['success'] == true) return data['data'];
        throw ApiException(
          (data['error'] as String?) ?? 'Request failed',
          res.statusCode,
        );
      }
      return data;
    } on DioException catch (e) {
      final body = e.response?.data;
      final msg = body is Map<String, dynamic> ? body['error'] as String? : null;
      throw ApiException(
        msg ?? e.message ?? 'Network error',
        e.response?.statusCode,
      );
    }
  }
}
