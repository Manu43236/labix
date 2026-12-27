import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/domain/worklist.dart';
import 'package:labix_mobile/presentation/technician/worklist_providers.dart';

/// Technician worklist — received samples awaiting results. Tap to enter a
/// result (single value, or one row per parameter for multi-parameter tests).
/// H/L flags are applied automatically server-side.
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
    final meta = item.isMulti
        ? '${item.parameters.length} parameters'
        : (item.refRange != null ? 'Ref ${item.refRange} ${item.unit ?? ''}' : '');
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        title: Text(item.testName, style: const TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
        subtitle: Text(
          '${item.patientName} · ${item.patientAge}y ${item.patientGender.isNotEmpty ? item.patientGender[0] : ''} · ${item.displayNumber}'
          '${meta.isNotEmpty ? '\n$meta' : ''}',
        ),
        isThreeLine: meta.isNotEmpty,
        trailing: FilledButton(
          onPressed: () => _openEntry(context),
          style: FilledButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14)),
          child: const Text('Enter'),
        ),
        onTap: () => _openEntry(context),
      ),
    );
  }

  void _openEntry(BuildContext context) {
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
  // Single-value controller.
  final _value = TextEditingController();
  final _note = TextEditingController();
  // Per-parameter controllers, keyed by parameter id.
  final Map<String, TextEditingController> _paramCtrls = {};
  bool _busy = false;
  String? _error;

  bool get _isMulti => widget.item.isMulti;

  @override
  void initState() {
    super.initState();
    if (_isMulti) {
      for (final p in widget.item.parameters) {
        WorklistParamResult? prior;
        for (final r in widget.item.existingResults) {
          if (r.parameterId == p.id || r.name == p.name) {
            prior = r;
            break;
          }
        }
        _paramCtrls[p.id] = TextEditingController(text: prior?.value ?? '');
      }
    } else {
      _value.text = widget.item.existingValue ?? '';
    }
  }

  @override
  void dispose() {
    _value.dispose();
    _note.dispose();
    for (final c in _paramCtrls.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    final repo = ref.read(worklistRepositoryProvider);
    if (_isMulti) {
      final params = <Map<String, dynamic>>[];
      for (final p in widget.item.parameters) {
        params.add({
          'parameterId': p.id,
          'name': p.name,
          'value': _paramCtrls[p.id]?.text.trim() ?? '',
          if (p.unit != null) 'unit': p.unit,
        });
      }
      if (params.every((p) => (p['value'] as String).isEmpty)) {
        setState(() => _error = 'Enter at least one result');
        return;
      }
      setState(() {
        _busy = true;
        _error = null;
      });
      try {
        await repo.submitParameters(itemId: widget.item.id, parameters: params, note: _note.text.trim());
        _done();
      } on ApiException catch (e) {
        setState(() => _error = e.message);
      } finally {
        if (mounted) setState(() => _busy = false);
      }
      return;
    }

    if (_value.text.trim().isEmpty) {
      setState(() => _error = 'Enter a result value');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await repo.submitResult(
        itemId: widget.item.id,
        value: _value.text.trim(),
        unit: widget.item.unit,
        note: _note.text.trim(),
      );
      _done();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _done() {
    ref.invalidate(worklistProvider);
    if (mounted) {
      Navigator.of(context).pop();
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Result saved')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final it = widget.item;
    return Padding(
      padding: EdgeInsets.only(left: 18, right: 18, top: 4, bottom: MediaQuery.of(context).viewInsets.bottom + 18),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(it.testName, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18, color: LabixColors.navy)),
          Text('${it.patientName} · ${it.displayNumber}',
              style: const TextStyle(color: LabixColors.textMuted, fontSize: 13)),
          const SizedBox(height: 10),
          const Text('High / Low flags are applied automatically from the reference range.',
              style: TextStyle(color: LabixColors.textMuted, fontSize: 12)),
          const SizedBox(height: 12),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Text(_error!, style: const TextStyle(color: LabixColors.danger)),
            ),
          if (_isMulti) ..._multiFields() else ..._singleField(it),
          const SizedBox(height: 14),
          TextField(controller: _note, decoration: const InputDecoration(labelText: 'Note (optional)')),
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

  List<Widget> _singleField(WorklistItem it) => [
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
        if (it.refRange != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text('Reference: ${it.refRange} ${it.unit ?? ''}',
                style: const TextStyle(color: LabixColors.textMuted, fontSize: 12.5)),
          ),
      ];

  List<Widget> _multiFields() => [
        for (final p in widget.item.parameters)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  flex: 3,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(p.name, style: const TextStyle(fontWeight: FontWeight.w600)),
                      if (p.refRange != null)
                        Text('Ref ${p.refRange} ${p.unit ?? ''}',
                            style: const TextStyle(color: LabixColors.textMuted, fontSize: 11.5)),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  flex: 2,
                  child: TextField(
                    controller: _paramCtrls[p.id],
                    keyboardType: const TextInputType.numberWithOptions(decimal: true, signed: true),
                    inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.\-+<>/ a-zA-Z]'))],
                    decoration: InputDecoration(isDense: true, suffixText: p.unit),
                  ),
                ),
              ],
            ),
          ),
      ];
}
