/// One role-specific operational count on the dashboard (no revenue).
class DashboardCard {
  const DashboardCard({required this.key, required this.label, required this.value, this.money = false});
  final String key;
  final String label;
  final int value;
  final bool money;

  factory DashboardCard.fromJson(Map<String, dynamic> j) => DashboardCard(
        key: j['key'] as String,
        label: j['label'] as String,
        value: (j['value'] as num?)?.toInt() ?? 0,
        money: (j['money'] as bool?) ?? false,
      );
}

/// Tenant dashboard summary. The API gates finance: `finance` is true (and the
/// finance fields are populated) only for ADMIN/MANAGER; every role gets its
/// operational [cards] and the sample [pipeline].
class DashboardData {
  const DashboardData({
    required this.finance,
    required this.cards,
    required this.pipeline,
    this.patients = 0,
    this.invoices = 0,
    this.billed = 0,
    this.collected = 0,
    this.outstanding = 0,
    this.todayCollected = 0,
    this.todayInvoices = 0,
  });

  final bool finance;
  final List<DashboardCard> cards;
  final Map<String, int> pipeline;
  // Finance fields — zero/unused for non-finance roles.
  final int patients;
  final int invoices;
  final int billed;
  final int collected;
  final int outstanding;
  final int todayCollected;
  final int todayInvoices;

  factory DashboardData.fromJson(Map<String, dynamic> j) {
    final k = (j['kpis'] as Map<String, dynamic>?) ?? const {};
    final p = (j['pipeline'] as Map<String, dynamic>? ?? {});
    final rawCards = (j['cards'] as List<dynamic>?) ?? const [];
    int n(String key) => (k[key] as num?)?.toInt() ?? 0;
    return DashboardData(
      finance: (j['finance'] as bool?) ?? false,
      cards: rawCards.map((e) => DashboardCard.fromJson(e as Map<String, dynamic>)).toList(),
      pipeline: p.map((key, value) => MapEntry(key, (value as num).toInt())),
      patients: n('patients'),
      invoices: n('invoices'),
      billed: n('billed'),
      collected: n('collected'),
      outstanding: n('outstanding'),
      todayCollected: n('todayCollected'),
      todayInvoices: n('todayInvoices'),
    );
  }
}
