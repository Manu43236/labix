import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/domain/report.dart';

/// Reports data access: list releasable reports and view one.
class ReportsRepository {
  ReportsRepository(this._api);
  final ApiClient _api;

  Future<List<ReportListItem>> list({String search = ''}) async {
    final data = await _api.get('/reports', query: {'search': search, 'limit': 30});
    final items = (data as Map<String, dynamic>)['items'] ?? data;
    return (items as List<dynamic>)
        .map((e) => ReportListItem.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<ReportDetail> detail(String invoiceId) async {
    final data = await _api.get('/reports/invoice/$invoiceId') as Map<String, dynamic>;
    return ReportDetail.fromJson(data);
  }
}
