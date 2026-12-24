import 'dart:convert';

import 'package:labix_mobile/domain/collection.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Local persistence for captured-but-unsynced collections. Keyed by itemId so
/// a repeated capture overwrites rather than duplicates (conflict-safe).
class CollectionSyncStore {
  CollectionSyncStore(this._prefs);

  final SharedPreferences _prefs;
  static const _key = 'labix.pendingCollections';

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

  int get count => all().length;
}
