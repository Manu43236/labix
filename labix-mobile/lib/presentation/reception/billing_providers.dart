import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/data/billing_repository.dart';
import 'package:labix_mobile/domain/billing.dart';
import 'package:labix_mobile/presentation/auth/auth_controller.dart';

final billingRepositoryProvider = Provider<BillingRepository>(
  (ref) => BillingRepository(ref.watch(apiClientProvider)),
);

final recentInvoicesProvider = FutureProvider.autoDispose<List<InvoiceLite>>(
  (ref) => ref.watch(billingRepositoryProvider).recentInvoices(),
);

final enabledTestsProvider = FutureProvider.autoDispose<List<EnabledTest>>(
  (ref) => ref.watch(billingRepositoryProvider).enabledTests(),
);
