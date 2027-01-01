import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/data/collection_sync_store.dart';
import 'package:labix_mobile/domain/collection.dart';

/// Result of attempting to submit a capture.
enum CollectOutcome { synced, queued }

class SyncReport {
  const SyncReport({required this.synced, required this.remaining});
  final int synced;
  final int remaining;
}

/// Collector data access with an offline-first capture path.
///
/// Submit tries the network; if the server responds (success OR a 4xx that a
/// retry can't fix) the capture is considered delivered. Only a genuine network
/// failure (no status code) parks it in the local queue for later sync.
class CollectionRepository {
  CollectionRepository({required ApiClient api, required CollectionSyncStore store})
      : _api = api,
        _store = store;

  final ApiClient _api;
  final CollectionSyncStore _store;

  Future<List<CollectionQueueItem>> fetchQueue() async {
    final data = await _api.get('/workflow/collection') as List<dynamic>;
    return data
        .map((e) => CollectionQueueItem.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  /// Collection history (collected samples). The server auto-scopes a COLLECTOR
  /// to their own collections; [from]/[to] are yyyy-MM-dd (default today).
  Future<CollectionHistoryResult> fetchHistory({String? from, String? to}) async {
    final data = await _api.get('/workflow/collection/history', query: {
      if (from != null) 'from': from,
      if (to != null) 'to': to,
    }) as Map<String, dynamic>;
    return CollectionHistoryResult.fromJson(data);
  }

  int get pendingCount => _store.count;

  List<PendingCollection> get pending => _store.all();

  List<PendingNewCollection> get pendingNewCollections => _store.allNewCollections();

  /// Capture a collection. Persists locally first (so nothing is lost), then
  /// attempts delivery. Returns whether it reached the server or was queued.
  Future<CollectOutcome> submit(PendingCollection capture) async {
    await _store.upsert(capture);
    final delivered = await _tryDeliver(capture);
    if (delivered) {
      await _store.remove(capture.itemId);
      return CollectOutcome.synced;
    }
    return CollectOutcome.queued;
  }

  /// Capture a whole New Collection. Persists locally first (keyed by its
  /// idempotency key, so nothing is lost and a retry can't duplicate), then
  /// attempts delivery. Returns whether it reached the server or was queued.
  Future<CollectOutcome> submitNewCollection(PendingNewCollection capture) async {
    await _store.upsertNewCollection(capture);
    final delivered = await _tryDeliverNew(capture);
    if (delivered) {
      await _store.removeNewCollection(capture.idempotencyKey);
      return CollectOutcome.synced;
    }
    return CollectOutcome.queued;
  }

  /// Replay everything parked in the queue (per-item collections + whole New
  /// Collections). Safe to call repeatedly — the server dedupes both.
  Future<SyncReport> syncPending() async {
    var synced = 0;
    for (final capture in _store.all()) {
      if (await _tryDeliver(capture)) {
        await _store.remove(capture.itemId);
        synced++;
      }
    }
    for (final capture in _store.allNewCollections()) {
      if (await _tryDeliverNew(capture)) {
        await _store.removeNewCollection(capture.idempotencyKey);
        synced++;
      }
    }
    return SyncReport(synced: synced, remaining: _store.count);
  }

  /// Collect one physical sample/container (online, per-sample partial
  /// collection). The server assigns its serial and advances the test once all
  /// its samples are in. Returns the updated queue row.
  Future<CollectionQueueItem> collectSample(
    String sampleId, {
    DateTime? collectedAt,
    String? condition,
    String? remarks,
    String? containerId,
  }) async {
    final data = await _api.post(
      '/workflow/samples/$sampleId/collect',
      body: {
        'collectedAt':
            (collectedAt ?? DateTime.now()).toUtc().toIso8601String(),
        if (condition != null && condition.isNotEmpty) 'condition': condition,
        if (remarks != null && remarks.isNotEmpty) 'remarks': remarks,
        if (containerId != null && containerId.isNotEmpty)
          'containerId': containerId,
      },
    );
    return CollectionQueueItem.fromJson(data as Map<String, dynamic>);
  }

  /// Add ad-hoc samples to a test (blood/urine/swab/custom beyond the predefined
  /// set). Reopens the test to Collection if it had already advanced. Mirrors the
  /// web "Add sample" control. Returns the updated queue row.
  Future<CollectionQueueItem> addSamples(String itemId, List<String> sampleTypes) async {
    final data = await _api.post('/workflow/items/$itemId/samples', body: {'sampleTypes': sampleTypes});
    return CollectionQueueItem.fromJson(data as Map<String, dynamic>);
  }

  /// Collect several samples as ONE shared tube — they share a single serial.
  Future<void> collectGroup(
    List<String> sampleIds, {
    DateTime? collectedAt,
    String? condition,
    String? remarks,
  }) async {
    await _api.post('/workflow/samples/collect-group', body: {
      'sampleIds': sampleIds,
      'collectedAt': (collectedAt ?? DateTime.now()).toUtc().toIso8601String(),
      if (condition != null && condition.isNotEmpty) 'condition': condition,
      if (remarks != null && remarks.isNotEmpty) 'remarks': remarks,
    });
  }

  /// Reject a collected sample → it returns to Collection for recollection.
  Future<CollectionQueueItem> rejectSample(
    String sampleId, {
    required String reason,
    String? remarks,
  }) async {
    final data = await _api.post(
      '/workflow/samples/$sampleId/reject',
      body: {
        'reason': reason,
        if (remarks != null && remarks.isNotEmpty) 'remarks': remarks,
      },
    );
    return CollectionQueueItem.fromJson(data as Map<String, dynamic>);
  }

  Future<bool> _tryDeliver(PendingCollection capture) async {
    try {
      await _api.post('/workflow/items/${capture.itemId}/collect',
          body: capture.toRequestBody());
      return true;
    } on ApiException catch (e) {
      // Server reached (even an error) → delivered; the collect is idempotent
      // and a 4xx won't be fixed by retrying. Null status = offline → keep.
      return e.statusCode != null;
    }
  }

  Future<bool> _tryDeliverNew(PendingNewCollection capture) async {
    try {
      await _api.post('/workflow/new-collection', body: capture.payload);
      return true;
    } on ApiException catch (e) {
      // Server reached (even a 4xx) → delivered; create is idempotent on the
      // key so a retry returns the same visit. Null status = offline → keep.
      return e.statusCode != null;
    }
  }
}
