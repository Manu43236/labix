import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:labix_mobile/core/format.dart';
import 'package:labix_mobile/core/input.dart';
import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/data/collection_repository.dart';
import 'package:labix_mobile/domain/billing.dart';
import 'package:labix_mobile/domain/collection.dart';
import 'package:labix_mobile/presentation/collection/collection_providers.dart';
import 'package:labix_mobile/presentation/reception/billing_providers.dart';

/// Collector one-shot New Collection: register the patient (or pick a family
/// member on the mobile), choose tests, take payment, record the collection,
/// and save. Works fully offline — the capture is parked locally and synced
/// when back online, deduped server-side on its idempotency key.
class NewCollectionPage extends ConsumerStatefulWidget {
  const NewCollectionPage({super.key});

  @override
  ConsumerState<NewCollectionPage> createState() => _NewCollectionPageState();
}

class _NewCollectionPageState extends ConsumerState<NewCollectionPage> {
  int _step = 0;

  // Patient
  String _mobile = '';
  PatientLite? _patient; // existing member chosen
  // new-patient fields
  String _name = '';
  String _gender = 'MALE';
  int? _age;
  String _address = '';

  // Tests
  final _selected = <EnabledTest>[];
  int _discount = 0;

  // Payment
  int _paid = 0;
  String _mode = 'CASH';

  // Collection
  String _condition = 'Good';
  String _remarks = '';

  bool _busy = false;

  int get _subtotal => _selected.fold(0, (s, t) => s + t.price);
  int get _total => (_subtotal - _discount).clamp(0, _subtotal);

  bool get _patientReady =>
      _patient != null || (_name.trim().length >= 2 && _age != null && LabixInput.isMobile(_mobile));

  static String _newKey() =>
      'nc-${DateTime.now().microsecondsSinceEpoch}-${1000 + Random().nextInt(9000)}';

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('New Collection'),
        leading: IconButton(icon: const Icon(Icons.close), onPressed: () => context.go('/collection')),
      ),
      body: Column(
        children: [
          _StepBar(step: _step),
          const Divider(height: 1),
          Expanded(
            child: switch (_step) {
              0 => _PatientStep(
                  mobile: _mobile,
                  selected: _patient,
                  onMobile: (m) => setState(() => _mobile = m),
                  onPick: (p) => setState(() => _patient = p),
                  onNew: (name, gender, age, address) => setState(() {
                    _patient = null;
                    _name = name;
                    _gender = gender;
                    _age = age;
                    _address = address;
                  }),
                ),
              1 => _TestsStep(
                  selected: _selected,
                  discount: _discount,
                  onToggle: (t, add) => setState(() {
                    if (add) {
                      _selected.add(t);
                    } else {
                      _selected.removeWhere((x) => x.masterTestId == t.masterTestId);
                    }
                  }),
                  onDiscount: (d) => setState(() => _discount = d),
                ),
              2 => _PaymentStep(
                  total: _total,
                  paid: _paid,
                  mode: _mode,
                  onPaid: (v) => setState(() => _paid = v),
                  onMode: (m) => setState(() => _mode = m),
                ),
              _ => _CollectStep(
                  tests: _selected,
                  condition: _condition,
                  remarks: _remarks,
                  onCondition: (c) => setState(() => _condition = c),
                  onRemarks: (r) => setState(() => _remarks = r),
                ),
            },
          ),
          _NavBar(
            step: _step,
            canNext: _canAdvance(),
            busy: _busy,
            onBack: _step == 0 ? null : () => setState(() => _step -= 1),
            onNext: _step < 3 ? () => setState(() => _step += 1) : _save,
          ),
        ],
      ),
    );
  }

  bool _canAdvance() => switch (_step) {
        0 => _patientReady,
        1 => _selected.isNotEmpty,
        _ => true,
      };

  Future<void> _save() async {
    setState(() => _busy = true);
    final key = _newKey();
    final patientName = _patient?.name ?? _name.trim();
    final payload = <String, dynamic>{
      'idempotencyKey': key,
      'patient': _patient != null
          ? {'id': _patient!.id, 'mobile': _patient!.mobile}
          : {
              'name': _name.trim(),
              'mobile': _mobile.trim(),
              'gender': _gender,
              'age': _age,
              if (_address.trim().isNotEmpty) 'address': _address.trim(),
            },
      'items': [for (final t in _selected) {'masterTestId': t.masterTestId}],
      'discount': _discount,
      if (_paid > 0) 'payment': {'amount': _paid, 'mode': _mode},
      'collectedAt': DateTime.now().toUtc().toIso8601String(),
      'sampleCondition': _condition,
      if (_remarks.trim().isNotEmpty) 'remarks': _remarks.trim(),
      'collectNow': true,
    };

    try {
      final outcome = await ref.read(pendingSyncProvider.notifier).submitNewCollection(
            PendingNewCollection(
              idempotencyKey: key,
              payload: payload,
              patientName: patientName,
              testCount: _selected.length,
              capturedAt: DateTime.now(),
            ),
          );
      ref.invalidate(collectionQueueProvider);
      if (!mounted) return;
      final synced = outcome == CollectOutcome.synced;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text(synced
            ? 'Collection saved — moved to the lab queue.'
            : 'Saved offline — will sync automatically when online.'),
        backgroundColor: synced ? LabixColors.success : LabixColors.warning,
      ));
      context.go('/collection');
    } on ApiException catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    }
  }
}

// ---- step bar + nav ----
class _StepBar extends StatelessWidget {
  const _StepBar({required this.step});
  final int step;
  @override
  Widget build(BuildContext context) {
    const labels = ['Patient', 'Tests', 'Payment', 'Collect'];
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      child: Row(
        children: [
          for (var i = 0; i < labels.length; i++) ...[
            CircleAvatar(
              radius: 12,
              backgroundColor: i <= step ? LabixColors.teal : LabixColors.border,
              child: Text('${i + 1}',
                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: i <= step ? Colors.white : LabixColors.textMuted)),
            ),
            const SizedBox(width: 5),
            Flexible(
              child: Text(labels[i],
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: i <= step ? LabixColors.navy : LabixColors.textMuted)),
            ),
            if (i < labels.length - 1) const Expanded(child: Divider(indent: 6, endIndent: 6)),
          ],
        ],
      ),
    );
  }
}

class _NavBar extends StatelessWidget {
  const _NavBar({required this.step, required this.canNext, required this.busy, required this.onBack, required this.onNext});
  final int step;
  final bool canNext;
  final bool busy;
  final VoidCallback? onBack;
  final VoidCallback onNext;

  @override
  Widget build(BuildContext context) {
    return Material(
      elevation: 8,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
        child: Row(
          children: [
            if (onBack != null)
              OutlinedButton(onPressed: busy ? null : onBack, child: const Text('Back')),
            if (onBack != null) const SizedBox(width: 10),
            Expanded(
              child: FilledButton(
                onPressed: (!canNext || busy) ? null : onNext,
                child: busy
                    ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : Text(step < 3 ? 'Continue' : 'Save Collection'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ---- Step 1: patient ----
class _PatientStep extends ConsumerStatefulWidget {
  const _PatientStep({
    required this.mobile,
    required this.selected,
    required this.onMobile,
    required this.onPick,
    required this.onNew,
  });
  final String mobile;
  final PatientLite? selected;
  final ValueChanged<String> onMobile;
  final ValueChanged<PatientLite?> onPick;
  final void Function(String name, String gender, int? age, String address) onNew;

  @override
  ConsumerState<_PatientStep> createState() => _PatientStepState();
}

class _PatientStepState extends ConsumerState<_PatientStep> {
  late final TextEditingController _mobile = TextEditingController(text: widget.mobile);
  final _name = TextEditingController();
  final _age = TextEditingController();
  final _address = TextEditingController();
  String _gender = 'MALE';
  List<PatientLite> _family = [];
  bool _searched = false;
  bool _busy = false;

  @override
  void dispose() {
    _mobile.dispose();
    _name.dispose();
    _age.dispose();
    _address.dispose();
    super.dispose();
  }

  Future<void> _find() async {
    if (!LabixInput.isMobile(_mobile.text)) return;
    widget.onMobile(_mobile.text.trim());
    setState(() => _busy = true);
    try {
      final list = await ref.read(billingRepositoryProvider).lookupFamily(_mobile.text.trim());
      if (mounted) setState(() { _family = list; _searched = true; });
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _syncNew() =>
      widget.onNew(_name.text, _gender, int.tryParse(_age.text.trim()), _address.text);

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        TextField(
          controller: _mobile,
          keyboardType: TextInputType.phone,
          inputFormatters: LabixInput.mobile,
          decoration: InputDecoration(
            labelText: 'Patient Mobile',
            hintText: '10-digit mobile',
            suffixIcon: TextButton(onPressed: _busy ? null : _find, child: const Text('Find')),
          ),
          onSubmitted: (_) => _find(),
        ),
        const SizedBox(height: 12),
        if (_searched && _family.isNotEmpty) ...[
          const Text('On this number', style: TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
          const SizedBox(height: 6),
          for (final p in _family)
            Card(
              color: widget.selected?.id == p.id ? LabixColors.teal050 : null,
              child: ListTile(
                title: Text(p.name, style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text('${p.age}y · ${Fmt.titleCase(p.gender)} · ${p.mobile}'),
                trailing: widget.selected?.id == p.id
                    ? const Icon(Icons.check_circle, color: LabixColors.success)
                    : const Icon(Icons.radio_button_unchecked, color: LabixColors.border),
                onTap: () => widget.onPick(p),
              ),
            ),
          const SizedBox(height: 8),
          const Divider(),
        ],
        if (_searched) ...[
          Row(
            children: [
              const Text('Or add a new member', style: TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
              const Spacer(),
              if (widget.selected != null)
                TextButton(onPressed: () { widget.onPick(null); _syncNew(); }, child: const Text('New')),
            ],
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _name,
            decoration: const InputDecoration(labelText: 'Full Name'),
            onChanged: (_) { widget.onPick(null); _syncNew(); },
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: DropdownButtonFormField<String>(
                  initialValue: _gender,
                  decoration: const InputDecoration(labelText: 'Gender'),
                  items: const [
                    DropdownMenuItem(value: 'MALE', child: Text('Male')),
                    DropdownMenuItem(value: 'FEMALE', child: Text('Female')),
                    DropdownMenuItem(value: 'OTHER', child: Text('Other')),
                  ],
                  onChanged: (v) { setState(() => _gender = v ?? 'MALE'); _syncNew(); },
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: TextField(
                  controller: _age,
                  keyboardType: TextInputType.number,
                  inputFormatters: LabixInput.digits(3),
                  decoration: const InputDecoration(labelText: 'Age'),
                  onChanged: (_) { widget.onPick(null); _syncNew(); },
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _address,
            decoration: const InputDecoration(labelText: 'Address (optional)'),
            onChanged: (_) => _syncNew(),
          ),
        ],
      ],
    );
  }
}

// ---- Step 2: tests ----
class _TestsStep extends ConsumerStatefulWidget {
  const _TestsStep({required this.selected, required this.discount, required this.onToggle, required this.onDiscount});
  final List<EnabledTest> selected;
  final int discount;
  final void Function(EnabledTest, bool add) onToggle;
  final ValueChanged<int> onDiscount;

  @override
  ConsumerState<_TestsStep> createState() => _TestsStepState();
}

class _TestsStepState extends ConsumerState<_TestsStep> {
  String _search = '';

  @override
  Widget build(BuildContext context) {
    final tests = ref.watch(enabledTestsProvider);
    final subtotal = widget.selected.fold<int>(0, (s, t) => s + t.price);
    final total = (subtotal - widget.discount).clamp(0, subtotal);
    final chosen = widget.selected.map((t) => t.masterTestId).toSet();
    return Column(
      children: [
        Expanded(
          child: tests.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => Center(child: Padding(padding: const EdgeInsets.all(16), child: Text('$e'))),
            data: (all) {
              if (all.isEmpty) {
                return const Center(
                  child: Padding(
                    padding: EdgeInsets.all(24),
                    child: Text('No tests enabled for this lab yet. Ask the admin to enable tests in the catalogue.',
                        textAlign: TextAlign.center, style: TextStyle(color: LabixColors.textMuted)),
                  ),
                );
              }
              final filtered = all
                  .where((t) => _search.isEmpty || t.name.toLowerCase().contains(_search.toLowerCase()) || t.code.toLowerCase().contains(_search.toLowerCase()))
                  .toList();
              return ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  TextField(
                    decoration: const InputDecoration(labelText: 'Search tests', prefixIcon: Icon(Icons.search)),
                    onChanged: (v) => setState(() => _search = v),
                  ),
                  const SizedBox(height: 8),
                  for (final t in filtered)
                    CheckboxListTile(
                      dense: true,
                      value: chosen.contains(t.masterTestId),
                      onChanged: (v) => widget.onToggle(t, v ?? false),
                      title: Text(t.name),
                      subtitle: Text('${t.code}${t.sampleTypes.isNotEmpty ? ' · ${t.sampleTypes.join(', ')}' : ''}'),
                      secondary: Text(Fmt.rupees(t.price), style: const TextStyle(fontWeight: FontWeight.w600)),
                    ),
                ],
              );
            },
          ),
        ),
        Material(
          elevation: 4,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
            child: Row(
              children: [
                const Text('Discount ₹'),
                const SizedBox(width: 8),
                SizedBox(
                  width: 80,
                  child: TextField(
                    keyboardType: TextInputType.number,
                    textAlign: TextAlign.right,
                    decoration: const InputDecoration(isDense: true, hintText: '0'),
                    onChanged: (v) => widget.onDiscount(((double.tryParse(v) ?? 0) * 100).round()),
                  ),
                ),
                const Spacer(),
                Text('Total ${Fmt.rupees(total)}',
                    style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18, color: LabixColors.teal)),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

// ---- Step 3: payment ----
class _PaymentStep extends StatefulWidget {
  const _PaymentStep({required this.total, required this.paid, required this.mode, required this.onPaid, required this.onMode});
  final int total;
  final int paid;
  final String mode;
  final ValueChanged<int> onPaid;
  final ValueChanged<String> onMode;

  @override
  State<_PaymentStep> createState() => _PaymentStepState();
}

class _PaymentStepState extends State<_PaymentStep> {
  late final TextEditingController _amount =
      TextEditingController(text: widget.paid > 0 ? (widget.paid / 100).toStringAsFixed(2) : '');

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  int get _amountPaise => ((double.tryParse(_amount.text) ?? 0) * 100).round();
  int get _balance => (widget.total - _amountPaise).clamp(0, widget.total);

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(child: ListTile(title: const Text('Invoice total'), trailing: Text(Fmt.rupees(widget.total), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)))),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(child: OutlinedButton(onPressed: () { _amount.text = (widget.total / 100).toStringAsFixed(2); widget.onPaid(widget.total); setState(() {}); }, child: const Text('Full'))),
            const SizedBox(width: 10),
            Expanded(child: OutlinedButton(onPressed: () { _amount.text = ''; widget.onPaid(0); setState(() {}); }, child: const Text('Pay later'))),
          ],
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _amount,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(labelText: 'Amount Received (₹)', prefixText: '₹ ', helperText: 'Leave blank to collect no payment now'),
          onChanged: (_) { widget.onPaid(_amountPaise > widget.total ? widget.total : _amountPaise); setState(() {}); },
        ),
        const SizedBox(height: 6),
        Text('Balance after payment: ${Fmt.rupees(_balance)}', style: const TextStyle(color: LabixColors.textMuted)),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          initialValue: widget.mode,
          decoration: const InputDecoration(labelText: 'Mode'),
          items: const [
            DropdownMenuItem(value: 'CASH', child: Text('Cash')),
            DropdownMenuItem(value: 'UPI', child: Text('UPI')),
          ],
          onChanged: (v) => widget.onMode(v ?? 'CASH'),
        ),
      ],
    );
  }
}

// ---- Step 4: collect ----
class _CollectStep extends StatelessWidget {
  const _CollectStep({required this.tests, required this.condition, required this.remarks, required this.onCondition, required this.onRemarks});
  final List<EnabledTest> tests;
  final String condition;
  final String remarks;
  final ValueChanged<String> onCondition;
  final ValueChanged<String> onRemarks;

  @override
  Widget build(BuildContext context) {
    // Unique containers/tubes needed across the chosen tests.
    final containers = <String>{for (final t in tests) ...t.sampleTypes};
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Containers to collect', style: TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
        const SizedBox(height: 8),
        if (containers.isEmpty)
          const Text('Sample containers will be assigned by the lab.', style: TextStyle(color: LabixColors.textMuted))
        else
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [for (final c in containers) Chip(avatar: const Icon(Icons.science_outlined, size: 18), label: Text(c))],
          ),
        const SizedBox(height: 18),
        const Text('Sample condition', style: TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
        const SizedBox(height: 8),
        DropdownButtonFormField<String>(
          initialValue: condition,
          decoration: const InputDecoration(),
          items: const [
            DropdownMenuItem(value: 'Good', child: Text('Good')),
            DropdownMenuItem(value: 'Haemolysed', child: Text('Haemolysed')),
            DropdownMenuItem(value: 'Insufficient', child: Text('Insufficient')),
          ],
          onChanged: (v) => onCondition(v ?? 'Good'),
        ),
        const SizedBox(height: 14),
        TextFormField(
          initialValue: remarks,
          maxLines: 2,
          decoration: const InputDecoration(labelText: 'Remarks (optional)'),
          onChanged: onRemarks,
        ),
        const SizedBox(height: 14),
        const Text('Collection time is recorded now. Saving creates the patient, visit, invoice and samples, and moves the tests to the lab queue.',
            style: TextStyle(color: LabixColors.textMuted, fontSize: 12.5)),
      ],
    );
  }
}
