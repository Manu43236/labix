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
// Suggestions for the ad-hoc "Add sample" control (free text / custom allowed).
const _commonSampleTypes = ['BLOOD', 'SERUM', 'PLASMA', 'URINE', 'STOOL', 'SWAB', 'SEMEN', 'SPUTUM', 'CSF', 'OTHER'];
String _normType(String s) => s.trim().toUpperCase().replaceAll(RegExp(r'\s+'), '_');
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
  final List<String> _staged = []; // ad-hoc sample types pending add
  final Set<String> _selected = {}; // uncollected samples picked for bulk collect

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

  // Collect the selected samples as ONE shared tube (one serial).
  Future<void> _collectGroup(List<String> ids) async {
    final result = await _conditionSheet(title: 'Collect ${ids.length} as one tube');
    if (result == null) return;
    setState(() => _busy = true);
    try {
      await ref.read(collectionRepositoryProvider).collectGroup(ids, condition: result.$1, remarks: result.$2);
      ref.invalidate(collectionQueueProvider);
      if (mounted) {
        setState(_selected.clear);
        _toast('Collected ${ids.length} as one tube');
      }
    } on ApiException catch (e) {
      if (mounted) _toast(e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  // Collect the selected samples separately (each its own serial). Summarises
  // partial failures ("X collected, Y failed") with a one-tap retry.
  Future<void> _collectSeparately(List<String> ids) async {
    final result = await _conditionSheet(title: 'Collect ${ids.length} separately');
    if (result == null) return;
    setState(() => _busy = true);
    var ok = 0;
    final failed = <String>[];
    for (final id in ids) {
      try {
        await ref.read(collectionRepositoryProvider).collectSample(id, condition: result.$1, remarks: result.$2);
        ok++;
      } on ApiException {
        failed.add(id);
      }
    }
    ref.invalidate(collectionQueueProvider);
    if (!mounted) return;
    setState(() {
      _busy = false;
      _selected
        ..clear()
        ..addAll(failed);
    });
    if (failed.isEmpty) {
      _toast('$ok collected');
    } else {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text('$ok collected, ${failed.length} failed'),
        action: SnackBarAction(label: 'Retry', onPressed: () => _collectSeparately(failed)),
      ));
    }
  }

  // Ad-hoc "Add sample": stage types then add them in one call (matches web).
  Future<void> _stageType() async {
    final picked = await _addSampleSheet();
    if (picked == null) return;
    final t = _normType(picked);
    if (t.isEmpty) return;
    setState(() {
      if (!_staged.contains(t)) _staged.add(t);
    });
  }

  Future<void> _addStaged() async {
    if (_staged.isEmpty) return;
    setState(() => _busy = true);
    try {
      await ref.read(collectionRepositoryProvider).addSamples(widget.itemId, List.of(_staged));
      ref.invalidate(collectionQueueProvider);
      if (mounted) {
        setState(() => _staged.clear());
        _toast('Samples added');
      }
    } on ApiException catch (e) {
      if (mounted) _toast(e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// Bottom sheet to type or pick an ad-hoc sample type. Returns the raw text.
  Future<String?> _addSampleSheet() {
    final field = TextEditingController();
    return showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(left: 18, right: 18, top: 4, bottom: MediaQuery.of(ctx).viewInsets.bottom + 18),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('Add sample', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17, color: LabixColors.navy)),
            const SizedBox(height: 4),
            const Text('Collected something beyond the predefined samples? Add it — blood, urine, swab, or a custom type.',
                style: TextStyle(color: LabixColors.textMuted, fontSize: 12.5)),
            const SizedBox(height: 12),
            TextField(controller: field, textCapitalization: TextCapitalization.characters, decoration: const InputDecoration(hintText: 'Type a sample type')),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final t in _commonSampleTypes)
                  ActionChip(label: Text(Fmt.titleCase(t)), onPressed: () => Navigator.of(ctx).pop(t)),
              ],
            ),
            const SizedBox(height: 16),
            FilledButton.icon(
              onPressed: () => Navigator.of(ctx).pop(field.text.trim()),
              icon: const Icon(Icons.add),
              label: const Text('Add type'),
            ),
          ],
        ),
      ),
    );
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

  // Select-all + bulk collect bar (shown only with ≥2 uncollected samples).
  List<Widget> _buildBulkBar(CollectionQueueItem item) {
    final uncollected = item.samples.where((s) => !s.collected).toList();
    if (uncollected.length < 2) return const [];
    final allSelected = uncollected.every((s) => _selected.contains(s.id));
    return [
      Card(
        margin: const EdgeInsets.only(bottom: 10),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(8, 4, 12, 8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Checkbox(
                    value: allSelected,
                    onChanged: (v) => setState(() {
                      _selected.clear();
                      if (v ?? false) _selected.addAll(uncollected.map((s) => s.id));
                    }),
                  ),
                  Text('Select all uncollected (${uncollected.length})',
                      style: const TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
                ],
              ),
              if (_selected.isNotEmpty)
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    FilledButton.icon(
                      onPressed: _busy ? null : () => _collectGroup(_selected.toList()),
                      icon: const Icon(Icons.inventory_2_outlined, size: 18),
                      label: Text('Collect ${_selected.length} as one tube'),
                    ),
                    OutlinedButton.icon(
                      onPressed: _busy ? null : () => _collectSeparately(_selected.toList()),
                      icon: const Icon(Icons.water_drop_outlined, size: 18),
                      label: Text('Collect ${_selected.length} separately'),
                    ),
                  ],
                ),
            ],
          ),
        ),
      ),
    ];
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
                ..._buildBulkBar(item),
                for (final s in item.samples)
                  _SampleCard(
                    sample: s,
                    busy: _busy,
                    selected: _selected.contains(s.id),
                    onSelect: s.collected ? null : () => setState(() => _selected.contains(s.id) ? _selected.remove(s.id) : _selected.add(s.id)),
                    onCollect: () => _collectSample(s),
                    onReject: () => _rejectSample(s),
                  ),
                const SizedBox(height: 16),
                // Ad-hoc "Add sample" — parity with the web collection screen.
                const Text('Add sample', style: _labelStyle),
                const SizedBox(height: 6),
                if (_staged.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final t in _staged)
                          InputChip(
                            label: Text(Fmt.titleCase(t)),
                            onDeleted: () => setState(() => _staged.remove(t)),
                          ),
                      ],
                    ),
                  ),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _busy ? null : _stageType,
                        icon: const Icon(Icons.add, size: 18),
                        label: const Text('Add type'),
                      ),
                    ),
                    if (_staged.isNotEmpty) ...[
                      const SizedBox(width: 8),
                      Expanded(
                        child: FilledButton.icon(
                          onPressed: _busy ? null : _addStaged,
                          icon: const Icon(Icons.water_drop_outlined, size: 18),
                          label: Text('Add ${_staged.length}'),
                        ),
                      ),
                    ],
                  ],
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
  const _SampleCard({
    required this.sample,
    required this.busy,
    required this.selected,
    required this.onSelect,
    required this.onCollect,
    required this.onReject,
  });
  final CollectionSample sample;
  final bool busy;
  final bool selected;
  final VoidCallback? onSelect; // null when the sample is already collected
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
                if (onSelect != null)
                  Padding(
                    padding: const EdgeInsets.only(right: 4),
                    child: Checkbox(
                      value: selected,
                      onChanged: busy ? null : (_) => onSelect!(),
                      visualDensity: VisualDensity.compact,
                    ),
                  ),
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
