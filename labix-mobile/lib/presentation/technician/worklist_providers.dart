import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/data/worklist_repository.dart';
import 'package:labix_mobile/domain/worklist.dart';
import 'package:labix_mobile/presentation/auth/auth_controller.dart';

final worklistRepositoryProvider = Provider<WorklistRepository>(
  (ref) => WorklistRepository(ref.watch(apiClientProvider)),
);

final worklistProvider = FutureProvider.autoDispose<List<WorklistItem>>(
  (ref) => ref.watch(worklistRepositoryProvider).fetch(),
);
