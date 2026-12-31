import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:labix_mobile/core/format.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/domain/dashboard.dart';
import 'package:labix_mobile/domain/role.dart';
import 'package:labix_mobile/presentation/auth/auth_controller.dart';
import 'package:labix_mobile/presentation/dashboard/dashboard_providers.dart';

const _pipelineOrder = ['PENDING', 'COLLECTED', 'RECEIVED', 'IN_PROGRESS', 'RESULTED', 'VERIFIED'];
const _cardAccents = [LabixColors.teal, LabixColors.cyan, LabixColors.warning, LabixColors.navy];

// Who can start a New Collection (big action on the dashboard).
const _collectRoles = [Role.collector, Role.admin, Role.manager];

/// Role-specific KPI dashboard — finance figures only for Admin/Manager; every
/// role sees its own operational counts + the sample pipeline. No charts (mobile).
class DashboardPage extends ConsumerWidget {
  const DashboardPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final dash = ref.watch(dashboardProvider);
    final auth = ref.watch(authControllerProvider);
    final role = switch (auth) {
      AuthSignedIn(:final user) => user.role,
      _ => null,
    };
    final canCollect = role != null && _collectRoles.contains(role);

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
            if (canCollect) ...[
              const _NewCollectionCard(),
              const SizedBox(height: 14),
            ],
            if (d.finance) _financeGrid(d) else _cardsGrid(d),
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

  Widget _financeGrid(DashboardData d) => GridView.count(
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
      );

  Widget _cardsGrid(DashboardData d) => GridView.count(
        crossAxisCount: 2,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        mainAxisSpacing: 10,
        crossAxisSpacing: 10,
        childAspectRatio: 1.5,
        children: [
          for (var i = 0; i < d.cards.length; i++)
            _Kpi(
              label: d.cards[i].label,
              value: d.cards[i].money ? Fmt.rupees(d.cards[i].value) : '${d.cards[i].value}',
              accent: _cardAccents[i % _cardAccents.length],
              icon: Icons.insights_outlined,
            ),
        ],
      );
}

class _NewCollectionCard extends StatelessWidget {
  const _NewCollectionCard();

  @override
  Widget build(BuildContext context) {
    return Card(
      color: LabixColors.navy,
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () => context.go('/new-collection'),
        child: const Padding(
          padding: EdgeInsets.all(18),
          child: Row(
            children: [
              Icon(Icons.add_circle_outline, color: Colors.white, size: 28),
              SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('New Collection', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 17)),
                    Text('Register, bill, take payment and collect',
                        style: TextStyle(color: Colors.white70, fontSize: 13)),
                  ],
                ),
              ),
              Icon(Icons.chevron_right, color: Colors.white70),
            ],
          ),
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
