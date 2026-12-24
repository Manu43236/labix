import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:labix_mobile/core/format.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/data/collection_repository.dart';
import 'package:labix_mobile/domain/collection.dart';
import 'package:labix_mobile/presentation/collection/collection_providers.dart';

const _sampleConditions = ['Good', 'Hemolyzed', 'Insufficient', 'Clotted', 'Lipemic'];

/// Capture form for a single collection. Barcode is optional (manual entry;
/// scanning deferred). GPS and photo are stubbed for the pilot.
class CollectFormPage extends ConsumerStatefulWidget {
  const CollectFormPage({super.key, required this.itemId});
  final String itemId;

  @override
  ConsumerState<CollectFormPage> createState() => _CollectFormPageState();
}

class _CollectFormPageState extends ConsumerState<CollectFormPage> {
  final _barcode = TextEditingController();
  final _remarks = TextEditingController();
  String _condition = _sampleConditions.first;
  bool _busy = false;

  @override
  void dispose() {
    _barcode.dispose();
    _remarks.dispose();
    super.dispose();
  }

  CollectionQueueItem? _lookup() {
    final queue = ref.read(collectionQueueProvider).valueOrNull;
    if (queue == null) return null;
    for (final it in queue) {
      if (it.id == widget.itemId) return it;
    }
    return null;
  }

  Future<void> _submit() async {
    setState(() => _busy = true);
    final capture = PendingCollection(
      itemId: widget.itemId,
      collectedAt: DateTime.now(),
      barcode: _barcode.text.trim(),
      sampleCondition: _condition,
      remarks: _remarks.text.trim(),
    );
    final outcome = await ref.read(pendingSyncProvider.notifier).submit(capture);
    ref.invalidate(collectionQueueProvider);
    if (!mounted) return;
    final msg = outcome == CollectOutcome.synced
        ? 'Sample collected'
        : 'Saved offline — will sync when online';
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
    context.go('/collection');
  }

  @override
  Widget build(BuildContext context) {
    final item = _lookup();
    return Scaffold(
      appBar: AppBar(
        title: const Text('Collect Sample'),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () => context.go('/collection'),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (item != null) _PatientCard(item: item),
          const SizedBox(height: 16),
          const Text('Barcode', style: _labelStyle),
          const SizedBox(height: 6),
          TextField(
            controller: _barcode,
            decoration: InputDecoration(
              hintText: 'Scan or enter tube barcode (optional)',
              suffixIcon: IconButton(
                tooltip: 'Scan (coming soon)',
                icon: const Icon(Icons.qr_code_scanner),
                onPressed: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Scanner coming soon — enter the barcode manually')),
                  );
                },
              ),
            ),
          ),
          const SizedBox(height: 14),
          const Text('Sample condition', style: _labelStyle),
          const SizedBox(height: 6),
          DropdownButtonFormField<String>(
            initialValue: _condition,
            items: [for (final c in _sampleConditions) DropdownMenuItem(value: c, child: Text(c))],
            onChanged: (v) => setState(() => _condition = v ?? _condition),
          ),
          const SizedBox(height: 14),
          const Text('Remarks', style: _labelStyle),
          const SizedBox(height: 6),
          TextField(
            controller: _remarks,
            maxLines: 2,
            decoration: const InputDecoration(hintText: 'Optional notes'),
          ),
          const SizedBox(height: 14),
          const _StubRow(icon: Icons.location_on_outlined, label: 'Attach location (coming soon)'),
          const _StubRow(icon: Icons.photo_camera_outlined, label: 'Attach photo (coming soon)'),
          const SizedBox(height: 20),
          FilledButton.icon(
            onPressed: _busy ? null : _submit,
            icon: _busy
                ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                : const Icon(Icons.check_circle_outline),
            label: const Text('Mark Collected'),
          ),
          const SizedBox(height: 8),
          const Text(
            'Works offline — captures sync automatically when back online.',
            textAlign: TextAlign.center,
            style: TextStyle(color: LabixColors.textMuted, fontSize: 12),
          ),
        ],
      ),
    );
  }
}

const _labelStyle = TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy, fontSize: 13.5);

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
            Text('${item.testName} · ${item.sampleType}', style: const TextStyle(fontWeight: FontWeight.w600)),
            Text('${item.invoiceNumber} · Balance ${Fmt.rupees(item.balance)}',
                style: const TextStyle(color: LabixColors.textMuted, fontSize: 13)),
          ],
        ),
      ),
    );
  }
}

class _StubRow extends StatelessWidget {
  const _StubRow({required this.icon, required this.label});
  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) => Opacity(
        opacity: 0.5,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Row(
            children: [
              Icon(icon, size: 20, color: LabixColors.textMuted),
              const SizedBox(width: 10),
              Text(label, style: const TextStyle(color: LabixColors.textMuted)),
            ],
          ),
        ),
      );
}
