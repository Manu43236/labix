import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/domain/report.dart';
import 'package:labix_mobile/presentation/reports/reports_providers.dart';

/// Reports list — every visit with a releasable report. Tap to view results.
class ReportsPage extends ConsumerWidget {
  const ReportsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final reports = ref.watch(reportsListProvider);
    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(reportsListProvider);
        await ref.read(reportsListProvider.future);
      },
      child: reports.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ListView(children: [Padding(padding: const EdgeInsets.all(16), child: Text('$e'))]),
        data: (items) => items.isEmpty
            ? ListView(children: const [
                SizedBox(height: 120),
                Icon(Icons.description_outlined, size: 48, color: LabixColors.border),
                SizedBox(height: 12),
                Center(child: Text('No reports yet', style: TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy))),
              ])
            : ListView.builder(
                padding: const EdgeInsets.all(14),
                itemCount: items.length,
                itemBuilder: (_, i) => _ReportCard(item: items[i]),
              ),
      ),
    );
  }
}

class _ReportCard extends StatelessWidget {
  const _ReportCard({required this.item});
  final ReportListItem item;

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
        leading: const Icon(Icons.description_outlined, color: LabixColors.teal),
        title: Text('${item.displayNumber} · ${item.patientName}',
            style: const TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
        subtitle: Text(item.status == 'PAID' ? 'Report ready' : 'Awaiting full payment'),
        trailing: const Icon(Icons.chevron_right),
        onTap: () => showModalBottomSheet<void>(
          context: context,
          isScrollControlled: true,
          showDragHandle: true,
          builder: (_) => _ReportSheet(invoiceId: item.id),
        ),
      ),
    );
  }
}

class _ReportSheet extends ConsumerWidget {
  const _ReportSheet({required this.invoiceId});
  final String invoiceId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(reportDetailProvider(invoiceId));
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.7,
      maxChildSize: 0.95,
      builder: (_, controller) => detail.when(
        loading: () => const Center(child: Padding(padding: EdgeInsets.all(40), child: CircularProgressIndicator())),
        error: (e, _) => Padding(padding: const EdgeInsets.all(24), child: Text('$e')),
        data: (d) => ListView(
          controller: controller,
          padding: const EdgeInsets.fromLTRB(18, 4, 18, 24),
          children: [
            Text(d.patientName, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18, color: LabixColors.navy)),
            Text('${d.patientAge}y · ${d.patientGender}${d.reportNumber != null ? ' · ${d.reportNumber}' : ''}',
                style: const TextStyle(color: LabixColors.textMuted, fontSize: 13)),
            if (d.locked)
              const Padding(
                padding: EdgeInsets.only(top: 10),
                child: Text('Preview — full report unlocks after payment.',
                    style: TextStyle(color: LabixColors.warning, fontSize: 12.5, fontWeight: FontWeight.w600)),
              ),
            const SizedBox(height: 14),
            for (final t in d.tests) ...[
              Text(t.testName, style: const TextStyle(fontWeight: FontWeight.w700, color: LabixColors.teal)),
              const SizedBox(height: 4),
              for (final line in t.lines) _ResultRow(line: line),
              const SizedBox(height: 12),
            ],
          ],
        ),
      ),
    );
  }
}

class _ResultRow extends StatelessWidget {
  const _ResultRow({required this.line});
  final ReportResultLine line;

  @override
  Widget build(BuildContext context) {
    final valueStyle = TextStyle(
      fontWeight: FontWeight.w700,
      color: line.abnormal ? LabixColors.danger : LabixColors.navy,
    );
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(flex: 3, child: Text(line.name)),
          Expanded(
            flex: 2,
            child: Text(
              '${line.value ?? '—'}${line.unit != null && line.unit!.isNotEmpty ? ' ${line.unit}' : ''}'
              '${line.abnormal ? ' ${line.flag}' : ''}',
              style: valueStyle,
            ),
          ),
          Expanded(
            flex: 3,
            child: Text(
              line.refRange ?? '',
              textAlign: TextAlign.right,
              style: const TextStyle(color: LabixColors.textMuted, fontSize: 12),
            ),
          ),
        ],
      ),
    );
  }
}
