import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/domain/worklist.dart';
import 'package:labix_mobile/presentation/technician/worklist_providers.dart';

/// Technician worklist — received samples awaiting results. Tap to enter a
/// result in a compact, numeric-first sheet.
class ResultsPage extends ConsumerWidget {
  const ResultsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final worklist = ref.watch(worklistProvider);
    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(worklistProvider);
        await ref.read(worklistProvider.future);
      },
      child: worklist.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ListView(children: [Padding(padding: const EdgeInsets.all(16), child: Text('$e'))]),
        data: (items) => items.isEmpty
            ? ListView(children: const [
                SizedBox(height: 120),
                Icon(Icons.science_outlined, size: 48, color: LabixColors.border),
                SizedBox(height: 12),
                Center(child: Text('Worklist is clear', style: TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy))),
              ])
            : ListView.builder(
                padding: const EdgeInsets.all(14),
                itemCount: items.length,
                itemBuilder: (_, i) => _WorkCard(item: items[i]),
              ),
      ),
    );
  }
}

class _WorkCard extends ConsumerWidget {
  const _WorkCard({required this.item});
  final WorklistItem item;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        title: Text(item.testName, style: const TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
        subtitle: Text(
          '${item.patientName} · ${item.patientAge}y ${item.patientGender.isNotEmpty ? item.patientGender[0] : ''} · ${item.invoiceNumber}'
          '${item.refRange != null ? '\nRef ${item.refRange} ${item.unit ?? ''}' : ''}',
        ),
        isThreeLine: item.refRange != null,
        trailing: FilledButton(
          onPressed: () => _openEntry(context, ref),
          style: FilledButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14)),
          child: const Text('Enter'),
        ),
        onTap: () => _openEntry(context, ref),
      ),
    );
  }

  void _openEntry(BuildContext context, WidgetRef ref) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _ResultSheet(item: item),
    );
  }
}

class _ResultSheet extends ConsumerStatefulWidget {
  const _ResultSheet({required this.item});
  final WorklistItem item;

  @override
  ConsumerState<_ResultSheet> createState() => _ResultSheetState();
}

class _ResultSheetState extends ConsumerState<_ResultSheet> {
  final _value = TextEditingController();
  final _note = TextEditingController();
  String _flag = 'N';
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _value.text = widget.item.existingValue ?? '';
  }

  @override
  void dispose() {
    _value.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_value.text.trim().isEmpty) {
      setState(() => _error = 'Enter a result value');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(worklistRepositoryProvider).submitResult(
            itemId: widget.item.id,
            value: _value.text.trim(),
            unit: widget.item.unit,
            refRange: widget.item.refRange,
            flag: _flag,
            note: _note.text.trim(),
          );
      ref.invalidate(worklistProvider);
      if (mounted) {
        Navigator.of(context).pop();
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Result saved')));
      }
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final it = widget.item;
    return Padding(
      padding: EdgeInsets.only(
        left: 18,
        right: 18,
        top: 4,
        bottom: MediaQuery.of(context).viewInsets.bottom + 18,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(it.testName, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18, color: LabixColors.navy)),
          Text('${it.patientName} · ${it.invoiceNumber}${it.refRange != null ? '  ·  Ref ${it.refRange} ${it.unit ?? ''}' : ''}',
              style: const TextStyle(color: LabixColors.textMuted, fontSize: 13)),
          const SizedBox(height: 16),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Text(_error!, style: const TextStyle(color: LabixColors.danger)),
            ),
          // Numeric-first: large value field with the unit as a suffix.
          TextField(
            controller: _value,
            autofocus: true,
            keyboardType: const TextInputType.numberWithOptions(decimal: true, signed: true),
            inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.\-+<>/ a-zA-Z]'))],
            style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800, color: LabixColors.navy),
            decoration: InputDecoration(
              labelText: 'Result',
              suffixText: it.unit,
              suffixStyle: const TextStyle(fontWeight: FontWeight.w700),
            ),
          ),
          const SizedBox(height: 14),
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'N', label: Text('Normal')),
              ButtonSegment(value: 'H', label: Text('High')),
              ButtonSegment(value: 'L', label: Text('Low')),
            ],
            selected: {_flag},
            onSelectionChanged: (s) => setState(() => _flag = s.first),
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _note,
            decoration: const InputDecoration(labelText: 'Note (optional)'),
          ),
          const SizedBox(height: 18),
          FilledButton(
            onPressed: _busy ? null : _save,
            child: _busy
                ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                : const Text('Save Result'),
          ),
        ],
      ),
    );
  }
}
