import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/domain/dashboard.dart';
import 'package:labix_mobile/presentation/auth/auth_controller.dart';

final dashboardProvider = FutureProvider.autoDispose<DashboardData>((ref) async {
  final api = ref.watch(apiClientProvider);
  final data = await api.get('/analytics/dashboard') as Map<String, dynamic>;
  return DashboardData.fromJson(data);
});
