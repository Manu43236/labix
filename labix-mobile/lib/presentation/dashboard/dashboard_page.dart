import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/core/format.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/presentation/dashboard/dashboard_providers.dart';

const _pipelineOrder = ['PENDING', 'COLLECTED', 'RECEIVED', 'IN_PROGRESS', 'RESULTED', 'VERIFIED'];

/// Admin/Manager KPI dashboard — numbers only, no charts (mobile).
class DashboardPage extends ConsumerWidget {
  const DashboardPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final dash = ref.watch(dashboardProvider);
    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(dashboardProvider);
        await ref.read(dashboardProvider.future);
      },
      child: dash.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ListView(children: [Padding(padding: const EdgeInsets.all(16), child: Text('$e'))]),
        data: (d) => ListView(
          padding: const EdgeInsets.all(14),
          children: [
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: 1.5,
              children: [
                _Kpi(label: 'Collected Today', value: Fmt.rupees(d.todayCollected), accent: LabixColors.green, icon: Icons.payments_outlined),
                _Kpi(label: 'Outstanding', value: Fmt.rupees(d.outstanding), accent: LabixColors.warning, icon: Icons.hourglass_bottom),
                _Kpi(label: 'Patients', value: '${d.patients}', accent: LabixColors.cyan, icon: Icons.people_alt_outlined),
                _Kpi(label: 'Invoices', value: '${d.invoices}', accent: LabixColors.teal, icon: Icons.receipt_long_outlined),
                _Kpi(label: 'Billed', value: Fmt.rupees(d.billed), accent: LabixColors.navy, icon: Icons.account_balance_wallet_outlined),
                _Kpi(label: "Today's Bills", value: '${d.todayInvoices}', accent: LabixColors.teal, icon: Icons.today_outlined),
              ],
            ),
            const SizedBox(height: 18),
            const Text('Sample Pipeline',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: LabixColors.navy)),
            const SizedBox(height: 8),
            Card(child: Column(children: [for (final s in _pipelineOrder) _PipelineRow(stage: s, count: d.pipeline[s] ?? 0)])),
          ],
        ),
      ),
    );
  }
}

class _Kpi extends StatelessWidget {
  const _Kpi({required this.label, required this.value, required this.accent, required this.icon});
  final String label;
  final String value;
  final Color accent;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: LabixColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: LabixColors.border),
      ),
      child: Stack(
        children: [
          Positioned(left: 0, top: 0, bottom: 0, child: Container(width: 4, color: accent)),
          Positioned(right: 10, top: 10, child: Icon(icon, color: accent.withValues(alpha: 0.3), size: 22)),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 12, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(label.toUpperCase(),
                    style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: LabixColors.textMuted, letterSpacing: 0.4)),
                const SizedBox(height: 6),
                Text(value, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: LabixColors.navy)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _PipelineRow extends StatelessWidget {
  const _PipelineRow({required this.stage, required this.count});
  final String stage;
  final int count;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      dense: true,
      title: Text(Fmt.titleCase(stage)),
      trailing: Text('$count', style: const TextStyle(fontWeight: FontWeight.w800, color: LabixColors.teal, fontSize: 16)),
    );
  }
}
