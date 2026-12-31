import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/data/reports_repository.dart';
import 'package:labix_mobile/domain/report.dart';
import 'package:labix_mobile/presentation/auth/auth_controller.dart';

final reportsRepositoryProvider = Provider<ReportsRepository>(
  (ref) => ReportsRepository(ref.watch(apiClientProvider)),
);

final reportsListProvider = FutureProvider.autoDispose<List<ReportListItem>>(
  (ref) => ref.watch(reportsRepositoryProvider).list(),
);

final reportDetailProvider =
    FutureProvider.autoDispose.family<ReportDetail, String>(
  (ref, invoiceId) => ref.watch(reportsRepositoryProvider).detail(invoiceId),
);
