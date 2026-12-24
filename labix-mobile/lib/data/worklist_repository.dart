import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/domain/worklist.dart';

/// Technician data access. Result entry happens at the bench (online).
class WorklistRepository {
  WorklistRepository(this._api);
  final ApiClient _api;

  Future<List<WorklistItem>> fetch() async {
    final data = await _api.get('/workflow/worklist') as List<dynamic>;
    return data
        .map((e) => WorklistItem.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<void> submitResult({
    required String itemId,
    required String value,
    String? unit,
    String? refRange,
    required String flag, // N | H | L
    String? note,
  }) async {
    await _api.put('/workflow/items/$itemId/result', body: {
      'resultValue': value,
      if (unit != null && unit.isNotEmpty) 'resultUnit': unit,
      if (refRange != null && refRange.isNotEmpty) 'refRange': refRange,
      'resultFlag': flag,
      if (note != null && note.isNotEmpty) 'resultNote': note,
    });
  }
}
