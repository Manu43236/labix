import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/core/storage/token_storage.dart';
import 'package:labix_mobile/data/auth_repository.dart';
import 'package:labix_mobile/domain/auth_user.dart';

// ---- Composition root providers ----
final tokenStorageProvider = Provider<TokenStorage>((ref) => TokenStorage());

final apiClientProvider = Provider<ApiClient>(
  (ref) => ApiClient(tokenStorage: ref.watch(tokenStorageProvider)),
);

final authRepositoryProvider = Provider<AuthRepository>(
  (ref) => AuthRepository(
    api: ref.watch(apiClientProvider),
    tokenStorage: ref.watch(tokenStorageProvider),
  ),
);

/// Auth state: unknown (bootstrapping) → signedOut / signedIn.
sealed class AuthState {
  const AuthState();
}

final class AuthUnknown extends AuthState {
  const AuthUnknown();
}

final class AuthSignedOut extends AuthState {
  const AuthSignedOut();
}

final class AuthSignedIn extends AuthState {
  const AuthSignedIn(this.user);
  final AuthUser user;
}

class AuthController extends StateNotifier<AuthState> {
  AuthController(this._repo) : super(const AuthUnknown()) {
    _bootstrap();
  }

  final AuthRepository _repo;

  Future<void> _bootstrap() async {
    final user = await _repo.currentUser();
    state = user == null ? const AuthSignedOut() : AuthSignedIn(user);
  }

  Future<void> login({
    required String tenantCode,
    required String mobile,
    required String pin,
  }) async {
    final user = await _repo.login(tenantCode: tenantCode, mobile: mobile, pin: pin);
    state = AuthSignedIn(user);
  }

  Future<void> logout() async {
    await _repo.logout();
    state = const AuthSignedOut();
  }
}

final authControllerProvider = StateNotifierProvider<AuthController, AuthState>(
  (ref) => AuthController(ref.watch(authRepositoryProvider)),
);
