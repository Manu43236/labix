import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:labix_mobile/core/format.dart';
import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/data/collection_repository.dart';
import 'package:labix_mobile/domain/collection.dart';
import 'package:labix_mobile/presentation/collection/collection_providers.dart';

const _sampleConditions = ['Good', 'Hemolyzed', 'Insufficient', 'Clotted', 'Lipemic'];
const _rejectReasons = <String, String>{
  'WRONG_TUBE': 'Wrong tube / container',
  'INSUFFICIENT': 'Insufficient quantity',
  'CLOTTED': 'Clotted',
  'HAEMOLYSED': 'Haemolysed',
  'LEAKING': 'Leaking / damaged',
  'OTHER': 'Other',
};

Color _capColour(String? name) {
  if (name == null || name.isEmpty) return const Color(0xFFCBD5E1);
  switch (name.trim().toLowerCase()) {
    case 'red':
      return const Color(0xFFDC2626);
    case 'gold':
    case 'yellow':
      return const Color(0xFFD4AF37);
    case 'purple':
    case 'lavender':
      return const Color(0xFFA855F7);
    case 'grey':
    case 'gray':
      return const Color(0xFF9CA3AF);
    case 'light blue':
      return const Color(0xFF7DD3FC);
    case 'blue':
      return const Color(0xFF2563EB);
    case 'green':
      return const Color(0xFF16A34A);
    case 'white':
      return const Color(0xFFE5E7EB);
    default:
      return const Color(0xFFCBD5E1);
  }
}

/// Container-wise collection checklist for a test. Each required sample/tube can
/// be collected independently (partial collection) and a collected sample can be
/// rejected for recollection. An offline "collect all" fallback is kept for
/// field use without connectivity.
class CollectFormPage extends ConsumerStatefulWidget {
  const CollectFormPage({super.key, required this.itemId});
  final String itemId;

  @override
  ConsumerState<CollectFormPage> createState() => _CollectFormPageState();
}

class _CollectFormPageState extends ConsumerState<CollectFormPage> {
  bool _busy = false;

  CollectionQueueItem? _lookup(List<CollectionQueueItem>? queue) {
    if (queue == null) return null;
    for (final it in queue) {
      if (it.id == widget.itemId) return it;
    }
    return null;
  }

  Future<void> _collectSample(CollectionSample s) async {
    final result = await _conditionSheet(title: 'Collect ${Fmt.titleCase(s.sampleType)}');
    if (result == null) return;
    setState(() => _busy = true);
    try {
      await ref.read(collectionRepositoryProvider).collectSample(
            s.id,
            condition: result.$1,
            remarks: result.$2,
          );
      ref.invalidate(collectionQueueProvider);
      if (mounted) _toast('Sample collected');
    } on ApiException catch (e) {
      if (mounted) _toast(e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _rejectSample(CollectionSample s) async {
    final result = await _rejectSheet();
    if (result == null) return;
    setState(() => _busy = true);
    try {
      await ref.read(collectionRepositoryProvider).rejectSample(
            s.id,
            reason: result.$1,
            remarks: result.$2,
          );
      ref.invalidate(collectionQueueProvider);
      if (mounted) _toast('Sample rejected — recollect');
    } on ApiException catch (e) {
      if (mounted) _toast(e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  // Offline-safe fallback: capture the whole item (all samples) via the queued,
  // idempotent item-level collect path.
  Future<void> _collectAllOffline() async {
    setState(() => _busy = true);
    final capture = PendingCollection(
      itemId: widget.itemId,
      collectedAt: DateTime.now(),
      sampleCondition: _sampleConditions.first,
    );
    final outcome = await ref.read(pendingSyncProvider.notifier).submit(capture);
    ref.invalidate(collectionQueueProvider);
    if (!mounted) return;
    setState(() => _busy = false);
    _toast(outcome == CollectOutcome.synced
        ? 'All samples collected'
        : 'Saved offline — will sync when online');
    context.go('/collection');
  }

  void _toast(String msg) =>
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));

  /// Bottom sheet for collection condition + remarks. Returns (condition, remarks).
  Future<(String, String?)?> _conditionSheet({required String title}) {
    var condition = _sampleConditions.first;
    final remarks = TextEditingController();
    return showModalBottomSheet<(String, String?)>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.only(left: 18, right: 18, top: 4, bottom: MediaQuery.of(ctx).viewInsets.bottom + 18),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17, color: LabixColors.navy)),
              const SizedBox(height: 14),
              const Text('Sample condition', style: _labelStyle),
              const SizedBox(height: 6),
              DropdownButtonFormField<String>(
                initialValue: condition,
                items: [for (final c in _sampleConditions) DropdownMenuItem(value: c, child: Text(c))],
                onChanged: (v) => setSheet(() => condition = v ?? condition),
              ),
              const SizedBox(height: 12),
              const Text('Remarks', style: _labelStyle),
              const SizedBox(height: 6),
              TextField(controller: remarks, maxLines: 2, decoration: const InputDecoration(hintText: 'Optional notes')),
              const SizedBox(height: 18),
              FilledButton.icon(
                onPressed: () => Navigator.of(ctx).pop((condition, remarks.text.trim())),
                icon: const Icon(Icons.check_circle_outline),
                label: const Text('Collect sample'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// Bottom sheet for rejection reason + remarks. Returns (reasonCode, remarks).
  Future<(String, String?)?> _rejectSheet() {
    var reason = _rejectReasons.keys.first;
    final remarks = TextEditingController();
    return showModalBottomSheet<(String, String?)>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.only(left: 18, right: 18, top: 4, bottom: MediaQuery.of(ctx).viewInsets.bottom + 18),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('Reject sample', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17, color: LabixColors.navy)),
              const SizedBox(height: 4),
              const Text('The sample returns to Collection for a fresh draw. A new ID and label are issued on recollection.',
                  style: TextStyle(color: LabixColors.textMuted, fontSize: 12.5)),
              const SizedBox(height: 14),
              const Text('Reason', style: _labelStyle),
              const SizedBox(height: 6),
              DropdownButtonFormField<String>(
                initialValue: reason,
                items: [for (final e in _rejectReasons.entries) DropdownMenuItem(value: e.key, child: Text(e.value))],
                onChanged: (v) => setSheet(() => reason = v ?? reason),
              ),
              const SizedBox(height: 12),
              const Text('Remarks', style: _labelStyle),
              const SizedBox(height: 6),
              TextField(controller: remarks, maxLines: 2, decoration: const InputDecoration(hintText: 'Optional notes')),
              const SizedBox(height: 18),
              FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: LabixColors.danger),
                onPressed: () => Navigator.of(ctx).pop((reason, remarks.text.trim())),
                icon: const Icon(Icons.cancel_outlined),
                label: const Text('Reject & recollect'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final queue = ref.watch(collectionQueueProvider);
    final item = _lookup(queue.valueOrNull);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Collect Samples'),
        leading: IconButton(icon: const Icon(Icons.arrow_back), onPressed: () => context.go('/collection')),
      ),
      body: item == null
          ? const _DoneState()
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                _PatientCard(item: item),
                const SizedBox(height: 10),
                Text('Required samples (${item.samplesCollected}/${item.samplesTotal})', style: _labelStyle),
                const SizedBox(height: 8),
                if (item.samples.isEmpty)
                  const Text('No sample checklist available — use "Collect all" below.',
                      style: TextStyle(color: LabixColors.textMuted, fontSize: 13)),
                for (final s in item.samples)
                  _SampleCard(
                    sample: s,
                    busy: _busy,
                    onCollect: () => _collectSample(s),
                    onReject: () => _rejectSample(s),
                  ),
                const SizedBox(height: 16),
                OutlinedButton.icon(
                  onPressed: _busy ? null : _collectAllOffline,
                  icon: const Icon(Icons.cloud_done_outlined),
                  label: const Text('Collect all remaining (offline-safe)'),
                ),
                const SizedBox(height: 8),
                const Text('Per-sample collection needs a connection; "Collect all" works offline and syncs later.',
                    textAlign: TextAlign.center, style: TextStyle(color: LabixColors.textMuted, fontSize: 12)),
              ],
            ),
    );
  }
}

const _labelStyle = TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy, fontSize: 13.5);

class _SampleCard extends StatelessWidget {
  const _SampleCard({required this.sample, required this.busy, required this.onCollect, required this.onReject});
  final CollectionSample sample;
  final bool busy;
  final VoidCallback onCollect;
  final VoidCallback onReject;

  @override
  Widget build(BuildContext context) {
    final collected = sample.collected;
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 14,
                  height: 14,
                  decoration: BoxDecoration(
                    color: _capColour(sample.capColour),
                    shape: BoxShape.circle,
                    border: Border.all(color: Colors.black26),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    sample.containerName ?? Fmt.titleCase(sample.sampleType),
                    style: const TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy),
                  ),
                ),
                _Chip(collected: collected),
              ],
            ),
            const SizedBox(height: 4),
            Text(
              '${Fmt.titleCase(sample.sampleType)}'
              '${sample.additive != null ? ' · ${sample.additive}' : ''}'
              '${sample.volume != null ? ' · ${sample.volume}' : ''}',
              style: const TextStyle(color: LabixColors.textMuted, fontSize: 12.5),
            ),
            if (collected && (sample.number != null || sample.serial != null))
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text('Serial: ${sample.number ?? sample.serial}',
                    style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
              ),
            if (sample.rejectedCount > 0)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text('Recollected ×${sample.rejectedCount}',
                    style: const TextStyle(fontSize: 12, color: LabixColors.warning, fontWeight: FontWeight.w600)),
              ),
            const SizedBox(height: 8),
            Align(
              alignment: Alignment.centerRight,
              child: collected
                  ? OutlinedButton.icon(
                      onPressed: busy ? null : onReject,
                      style: OutlinedButton.styleFrom(foregroundColor: LabixColors.danger),
                      icon: const Icon(Icons.cancel_outlined, size: 18),
                      label: const Text('Reject / recollect'),
                    )
                  : FilledButton.icon(
                      onPressed: busy ? null : onCollect,
                      icon: const Icon(Icons.water_drop_outlined, size: 18),
                      label: const Text('Collect'),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip({required this.collected});
  final bool collected;

  @override
  Widget build(BuildContext context) {
    final bg = collected ? const Color(0xFFDCFCE7) : const Color(0xFFEEF2F4);
    final fg = collected ? LabixColors.success : LabixColors.textMuted;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
      child: Text(collected ? 'Collected' : 'Pending',
          style: TextStyle(color: fg, fontWeight: FontWeight.w700, fontSize: 11.5)),
    );
  }
}

class _DoneState extends StatelessWidget {
  const _DoneState();
  @override
  Widget build(BuildContext context) => Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.check_circle_outline, size: 48, color: LabixColors.success),
            const SizedBox(height: 12),
            const Text('All samples collected', style: TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
            const SizedBox(height: 12),
            Builder(
              builder: (context) => FilledButton(
                onPressed: () => context.go('/collection'),
                child: const Text('Back to queue'),
              ),
            ),
          ],
        ),
      );
}

class _PatientCard extends StatelessWidget {
  const _PatientCard({required this.item});
  final CollectionQueueItem item;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(item.patientName,
                style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: LabixColors.navy)),
            const SizedBox(height: 2),
            Text('${item.patientAge}y · ${Fmt.titleCase(item.patientGender)} · ${item.patientMobile}',
                style: const TextStyle(color: LabixColors.textMuted, fontSize: 13)),
            const Divider(height: 18),
            Text('${item.testName}${item.number != null ? ' · ${item.number}' : ''}',
                style: const TextStyle(fontWeight: FontWeight.w600)),
            Text('${item.displayNumber} · Balance ${Fmt.rupees(item.balance)}',
                style: const TextStyle(color: LabixColors.textMuted, fontSize: 13)),
          ],
        ),
      ),
    );
  }
}
