/// Tenant dashboard summary (mobile shows KPIs + pipeline counts, no charts).
class DashboardData {
  const DashboardData({
    required this.patients,
    required this.invoices,
    required this.billed,
    required this.collected,
    required this.outstanding,
    required this.todayCollected,
    required this.todayInvoices,
    required this.pipeline,
  });

  final int patients;
  final int invoices;
  final int billed;
  final int collected;
  final int outstanding;
  final int todayCollected;
  final int todayInvoices;
  final Map<String, int> pipeline;

  factory DashboardData.fromJson(Map<String, dynamic> j) {
    final k = j['kpis'] as Map<String, dynamic>;
    final p = (j['pipeline'] as Map<String, dynamic>? ?? {});
    return DashboardData(
      patients: (k['patients'] as num).toInt(),
      invoices: (k['invoices'] as num).toInt(),
      billed: (k['billed'] as num).toInt(),
      collected: (k['collected'] as num).toInt(),
      outstanding: (k['outstanding'] as num).toInt(),
      todayCollected: (k['todayCollected'] as num).toInt(),
      todayInvoices: (k['todayInvoices'] as num).toInt(),
      pipeline: p.map((key, value) => MapEntry(key, (value as num).toInt())),
    );
  }
}
