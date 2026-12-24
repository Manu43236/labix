import 'package:flutter_test/flutter_test.dart';
import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/data/collection_repository.dart';
import 'package:labix_mobile/data/collection_sync_store.dart';
import 'package:labix_mobile/domain/collection.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Stand-in for ApiClient that can simulate offline (network error) vs online.
class _FakeApi implements ApiClient {
  bool offline = true;
  int collectCalls = 0;

  @override
  Future<dynamic> post(String path, {Object? body}) async {
    collectCalls++;
    if (offline) {
      // statusCode null → genuine network failure → should be queued.
      throw const ApiException('Network error');
    }
    return {'idempotent': false};
  }

  @override
  Future<dynamic> get(String path, {Map<String, dynamic>? query}) async => [];
  @override
  Future<dynamic> put(String path, {Object? body}) async => null;
  @override
  Future<dynamic> patch(String path, {Object? body}) async => null;
}

PendingCollection _capture(String id) =>
    PendingCollection(itemId: id, collectedAt: DateTime(2026, 1, 1), barcode: 'B-$id');

void main() {
  late SharedPreferences prefs;
  late CollectionSyncStore store;
  late _FakeApi api;
  late CollectionRepository repo;

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    prefs = await SharedPreferences.getInstance();
    store = CollectionSyncStore(prefs);
    api = _FakeApi();
    repo = CollectionRepository(api: api, store: store);
  });

  test('offline capture is queued and persisted', () async {
    api.offline = true;
    final outcome = await repo.submit(_capture('item1'));
    expect(outcome, CollectOutcome.queued);
    expect(repo.pendingCount, 1);
  });

  test('online capture syncs immediately and is not queued', () async {
    api.offline = false;
    final outcome = await repo.submit(_capture('item2'));
    expect(outcome, CollectOutcome.synced);
    expect(repo.pendingCount, 0);
  });

  test('re-capturing the same item does not duplicate the queue', () async {
    api.offline = true;
    await repo.submit(_capture('item3'));
    await repo.submit(_capture('item3'));
    expect(repo.pendingCount, 1);
  });

  test('syncPending drains the queue once back online', () async {
    api.offline = true;
    await repo.submit(_capture('a'));
    await repo.submit(_capture('b'));
    expect(repo.pendingCount, 2);

    api.offline = false;
    final report = await repo.syncPending();
    expect(report.synced, 2);
    expect(report.remaining, 0);
    expect(repo.pendingCount, 0);
  });

  test('queue survives a new store instance (persistence)', () async {
    api.offline = true;
    await repo.submit(_capture('persisted'));

    final store2 = CollectionSyncStore(prefs);
    expect(store2.count, 1);
    expect(store2.all().first.itemId, 'persisted');
  });
}
