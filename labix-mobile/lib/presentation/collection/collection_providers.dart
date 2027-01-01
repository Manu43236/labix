import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/data/collection_repository.dart';
import 'package:labix_mobile/data/collection_sync_store.dart';
import 'package:labix_mobile/domain/collection.dart';
import 'package:labix_mobile/presentation/auth/auth_controller.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Overridden in main() once SharedPreferences has initialised.
final sharedPrefsProvider = Provider<SharedPreferences>(
  (ref) => throw UnimplementedError('sharedPrefsProvider must be overridden'),
);

final collectionSyncStoreProvider = Provider<CollectionSyncStore>(
  (ref) => CollectionSyncStore(ref.watch(sharedPrefsProvider)),
);

final collectionRepositoryProvider = Provider<CollectionRepository>(
  (ref) => CollectionRepository(
    api: ref.watch(apiClientProvider),
    store: ref.watch(collectionSyncStoreProvider),
  ),
);

/// The Collector worklist (online fetch).
final collectionQueueProvider = FutureProvider.autoDispose<List<CollectionQueueItem>>(
  (ref) => ref.watch(collectionRepositoryProvider).fetchQueue(),
);

/// Collection history for a date range (yyyy-MM-dd). COLLECTOR is auto-scoped
/// to own collections server-side.
typedef HistoryRange = ({String from, String to});

final collectionHistoryProvider =
    FutureProvider.autoDispose.family<CollectionHistoryResult, HistoryRange>(
  (ref, range) => ref.watch(collectionRepositoryProvider).fetchHistory(from: range.from, to: range.to),
);

/// Tracks how many captures are parked offline + drives sync.
class PendingSyncController extends StateNotifier<int> {
  PendingSyncController(this._repo) : super(_repo.pendingCount);

  final CollectionRepository _repo;

  void refresh() => state = _repo.pendingCount;

  Future<SyncReport> sync() async {
    final report = await _repo.syncPending();
    state = report.remaining;
    return report;
  }

  Future<CollectOutcome> submit(PendingCollection capture) async {
    final outcome = await _repo.submit(capture);
    state = _repo.pendingCount;
    return outcome;
  }

  Future<CollectOutcome> submitNewCollection(PendingNewCollection capture) async {
    final outcome = await _repo.submitNewCollection(capture);
    state = _repo.pendingCount;
    return outcome;
  }
}

final pendingSyncProvider = StateNotifierProvider<PendingSyncController, int>(
  (ref) => PendingSyncController(ref.watch(collectionRepositoryProvider)),
);
