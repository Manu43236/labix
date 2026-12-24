import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/core/storage/token_storage.dart';
import 'package:labix_mobile/domain/auth_user.dart';

/// Auth data access. Super Admin uses the reserved lab code; all other roles
/// use their own lab code + mobile + PIN. Same endpoint for both.
class AuthRepository {
  AuthRepository({required ApiClient api, required TokenStorage tokenStorage})
      : _api = api,
        _tokenStorage = tokenStorage;

  final ApiClient _api;
  final TokenStorage _tokenStorage;

  Future<AuthUser> login({
    required String tenantCode,
    required String mobile,
    required String pin,
  }) async {
    final data = await _api.post('/auth/login', body: {
      'tenantCode': tenantCode,
      'mobile': mobile,
      'pin': pin,
    }) as Map<String, dynamic>;
    await _tokenStorage.write(data['token'] as String);
    return AuthUser.fromJson(data['user'] as Map<String, dynamic>);
  }

  Future<AuthUser?> currentUser() async {
    final token = await _tokenStorage.read();
    if (token == null) return null;
    try {
      final data = await _api.get('/auth/me') as Map<String, dynamic>;
      return AuthUser.fromJson(data);
    } on ApiException {
      await _tokenStorage.clear();
      return null;
    }
  }

  Future<void> logout() => _tokenStorage.clear();
}
