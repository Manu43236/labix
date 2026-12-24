import 'package:equatable/equatable.dart';
import 'package:labix_mobile/domain/role.dart';

/// Authenticated user returned by the API login/me endpoints.
class AuthUser extends Equatable {
  const AuthUser({
    required this.id,
    required this.name,
    required this.role,
    this.tenantId,
    this.tenantName,
    this.tenantCode,
  });

  final String id;
  final String name;
  final Role role;
  final String? tenantId;
  final String? tenantName;
  final String? tenantCode;

  factory AuthUser.fromJson(Map<String, dynamic> json) => AuthUser(
        id: json['id'] as String,
        name: json['name'] as String,
        role: Role.fromWire(json['role'] as String),
        tenantId: json['tenantId'] as String?,
        tenantName: json['tenantName'] as String?,
        tenantCode: json['tenantCode'] as String?,
      );

  @override
  List<Object?> get props => [id, name, role, tenantId];
}
