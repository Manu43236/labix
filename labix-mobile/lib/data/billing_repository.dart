import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/domain/billing.dart';

/// Receptionist data access: patients, quick billing, payments.
class BillingRepository {
  BillingRepository(this._api);
  final ApiClient _api;

  /// All family members registered on a mobile (the endpoint returns an array).
  Future<List<PatientLite>> lookupFamily(String mobile) async {
    final data = await _api.get('/patients/lookup', query: {'mobile': mobile});
    if (data is! List) return const [];
    return data
        .map((e) => PatientLite.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  /// First member on a mobile, or null. (The lookup endpoint returns an array —
  /// the old single-cast crashed on existing patients.)
  Future<PatientLite?> lookupPatient(String mobile) async {
    final list = await lookupFamily(mobile);
    return list.isEmpty ? null : list.first;
  }

  Future<List<PatientLite>> recentPatients({String search = ''}) async {
    final data = await _api.get('/patients', query: {'search': search, 'limit': 20});
    final items = (data as Map<String, dynamic>)['items'] ?? data;
    return (items as List<dynamic>)
        .map((e) => PatientLite.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<PatientLite> createPatient({
    required String name,
    required String mobile,
    required String gender,
    required int age,
  }) async {
    final data = await _api.post('/patients', body: {
      'name': name,
      'mobile': mobile,
      'gender': gender,
      'age': age,
    }) as Map<String, dynamic>;
    return PatientLite.fromJson(data);
  }

  Future<List<EnabledTest>> enabledTests() async {
    final data = await _api.get('/master-tests/enabled') as List<dynamic>;
    return data.map((e) => EnabledTest.fromJson(e as Map<String, dynamic>)).toList();
  }

  /// Creates an invoice and returns its id.
  Future<String> createInvoice({
    required String patientId,
    required List<String> masterTestIds,
    int discount = 0,
  }) async {
    final data = await _api.post('/invoices', body: {
      'patientId': patientId,
      'items': [for (final id in masterTestIds) {'masterTestId': id}],
      'discount': discount,
    }) as Map<String, dynamic>;
    return data['id'] as String;
  }

  Future<void> addPayment({
    required String invoiceId,
    required int amount,
    required String mode,
  }) async {
    await _api.post('/invoices/$invoiceId/payments', body: {'amount': amount, 'mode': mode});
  }

  Future<List<InvoiceLite>> recentInvoices({String search = ''}) async {
    final data = await _api.get('/invoices', query: {'search': search, 'limit': 20});
    final items = (data as Map<String, dynamic>)['items'] ?? data;
    return (items as List<dynamic>)
        .map((e) => InvoiceLite.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<InvoiceLite> invoice(String id) async {
    final data = await _api.get('/invoices/$id') as Map<String, dynamic>;
    return InvoiceLite.fromJson(data);
  }
}
