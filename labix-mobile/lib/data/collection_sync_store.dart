import 'dart:convert';

import 'package:labix_mobile/domain/collection.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Local persistence for captured-but-unsynced collections. Keyed by itemId so
/// a repeated capture overwrites rather than duplicates (conflict-safe).
class CollectionSyncStore {
  CollectionSyncStore(this._prefs);

  final SharedPreferences _prefs;
  static const _key = 'labix.pendingCollections';
  static const _newKey = 'labix.pendingNewCollections';

  List<PendingCollection> all() {
    final raw = _prefs.getString(_key);
    if (raw == null || raw.isEmpty) return [];
    final list = jsonDecode(raw) as List<dynamic>;
    return list
        .map((e) => PendingCollection.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<void> _save(List<PendingCollection> items) =>
      _prefs.setString(_key, jsonEncode(items.map((e) => e.toJson()).toList()));

  Future<void> upsert(PendingCollection item) async {
    final items = all()..removeWhere((e) => e.itemId == item.itemId);
    items.add(item);
    await _save(items);
  }

  Future<void> remove(String itemId) async {
    final items = all()..removeWhere((e) => e.itemId == itemId);
    await _save(items);
  }

  // ---- New Collection captures (keyed by idempotencyKey) ----

  List<PendingNewCollection> allNewCollections() {
    final raw = _prefs.getString(_newKey);
    if (raw == null || raw.isEmpty) return [];
    final list = jsonDecode(raw) as List<dynamic>;
    return list
        .map((e) => PendingNewCollection.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<void> _saveNew(List<PendingNewCollection> items) =>
      _prefs.setString(_newKey, jsonEncode(items.map((e) => e.toJson()).toList()));

  Future<void> upsertNewCollection(PendingNewCollection item) async {
    final items = allNewCollections()
      ..removeWhere((e) => e.idempotencyKey == item.idempotencyKey);
    items.add(item);
    await _saveNew(items);
  }

  Future<void> removeNewCollection(String idempotencyKey) async {
    final items = allNewCollections()
      ..removeWhere((e) => e.idempotencyKey == idempotencyKey);
    await _saveNew(items);
  }

  // Total captures parked offline — per-item collections plus whole New
  // Collections — so the sync badge reflects everything waiting.
  int get count => all().length + allNewCollections().length;
}
