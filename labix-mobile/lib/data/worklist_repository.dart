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

  /// Single-value result. H/L flags are computed server-side from the applied
  /// reference range, so no flag is sent.
  Future<void> submitResult({
    required String itemId,
    required String value,
    String? unit,
    String? note,
  }) async {
    await _api.put('/workflow/items/$itemId/result', body: {
      'resultValue': value,
      if (unit != null && unit.isNotEmpty) 'resultUnit': unit,
      if (note != null && note.isNotEmpty) 'resultNote': note,
    });
  }

  /// Multi-parameter result. Each entry: {parameterId?, name, value, unit?}.
  /// Flags/ranges are computed and snapshotted server-side.
  Future<void> submitParameters({
    required String itemId,
    required List<Map<String, dynamic>> parameters,
    String? note,
  }) async {
    await _api.put('/workflow/items/$itemId/result', body: {
      'parameters': parameters,
      if (note != null && note.isNotEmpty) 'resultNote': note,
    });
  }
}
