import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:labix_mobile/core/format.dart';
import 'package:labix_mobile/core/input.dart';
import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/domain/billing.dart';
import 'package:labix_mobile/presentation/reception/billing_providers.dart';

/// Guided register → bill → pay flow for the Receptionist.
class QuickVisitPage extends ConsumerStatefulWidget {
  const QuickVisitPage({super.key});

  @override
  ConsumerState<QuickVisitPage> createState() => _QuickVisitPageState();
}

class _QuickVisitPageState extends ConsumerState<QuickVisitPage> {
  int _step = 0;
  PatientLite? _patient;
  final _selected = <EnabledTest>[];
  int _discount = 0;
  String? _invoiceId;
  int _invoiceTotal = 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Came for Test'),
        leading: IconButton(icon: const Icon(Icons.close), onPressed: () => context.go('/patients')),
      ),
      body: Column(
        children: [
          _Steps(step: _step),
          const Divider(height: 1),
          Expanded(
            child: switch (_step) {
              0 => _PatientStep(onReady: (p) {
                  setState(() {
                    _patient = p;
                    _step = 1;
                  });
                }),
              1 => _TestsStep(
                  selected: _selected,
                  discount: _discount,
                  onDiscount: (d) => setState(() => _discount = d),
                  onToggle: (t, add) => setState(() {
                    if (add) {
                      _selected.add(t);
                    } else {
                      _selected.removeWhere((x) => x.masterTestId == t.masterTestId);
                    }
                  }),
                  onCreate: _createInvoice,
                ),
              _ => _PaymentStep(
                  invoiceId: _invoiceId!,
                  total: _invoiceTotal,
                  onDone: () => context.go('/invoices'),
                ),
            },
          ),
        ],
      ),
    );
  }

  Future<void> _createInvoice() async {
    final total = _selected.fold<int>(0, (s, t) => s + t.price) - _discount;
    try {
      final id = await ref.read(billingRepositoryProvider).createInvoice(
            patientId: _patient!.id,
            masterTestIds: _selected.map((t) => t.masterTestId).toList(),
            discount: _discount,
          );
      ref.invalidate(recentInvoicesProvider);
      setState(() {
        _invoiceId = id;
        _invoiceTotal = total;
        _step = 2;
      });
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    }
  }
}

class _Steps extends StatelessWidget {
  const _Steps({required this.step});
  final int step;
  @override
  Widget build(BuildContext context) {
    const labels = ['Patient', 'Tests', 'Payment'];
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Row(
        children: [
          for (var i = 0; i < labels.length; i++) ...[
            CircleAvatar(
              radius: 13,
              backgroundColor: i <= step ? LabixColors.teal : LabixColors.border,
              child: Text('${i + 1}',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: i <= step ? Colors.white : LabixColors.textMuted)),
            ),
            const SizedBox(width: 6),
            Text(labels[i], style: TextStyle(fontWeight: FontWeight.w600, color: i <= step ? LabixColors.navy : LabixColors.textMuted)),
            if (i < labels.length - 1) const Expanded(child: Divider(indent: 8, endIndent: 8)),
          ],
        ],
      ),
    );
  }
}

// ---- Step 1: patient ----
class _PatientStep extends ConsumerStatefulWidget {
  const _PatientStep({required this.onReady});
  final void Function(PatientLite) onReady;
  @override
  ConsumerState<_PatientStep> createState() => _PatientStepState();
}

class _PatientStepState extends ConsumerState<_PatientStep> {
  final _mobile = TextEditingController();
  final _name = TextEditingController();
  String _gender = 'MALE';
  final _age = TextEditingController();
  PatientLite? _found;
  bool _searched = false;
  bool _busy = false;

  @override
  void dispose() {
    _mobile.dispose();
    _name.dispose();
    _age.dispose();
    super.dispose();
  }

  Future<void> _find() async {
    if (!LabixInput.isMobile(_mobile.text)) return;
    setState(() => _busy = true);
    final p = await ref.read(billingRepositoryProvider).lookupPatient(_mobile.text.trim());
    setState(() {
      _found = p;
      _searched = true;
      _busy = false;
    });
  }

  Future<void> _continue() async {
    if (_found != null) {
      widget.onReady(_found!);
      return;
    }
    if (_name.text.trim().isEmpty || _age.text.trim().isEmpty) return;
    setState(() => _busy = true);
    try {
      final p = await ref.read(billingRepositoryProvider).createPatient(
            name: _name.text.trim(),
            mobile: _mobile.text.trim(),
            gender: _gender,
            age: int.tryParse(_age.text.trim()) ?? 0,
          );
      widget.onReady(p);
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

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
            labelText: 'Mobile Number',
            hintText: '10-digit mobile',
            suffixIcon: TextButton(onPressed: _busy ? null : _find, child: const Text('Find')),
          ),
          onSubmitted: (_) => _find(),
        ),
        const SizedBox(height: 12),
        if (_found != null)
          Card(
            color: LabixColors.teal050,
            child: ListTile(
              title: Text(_found!.name, style: const TextStyle(fontWeight: FontWeight.w700)),
              subtitle: Text('${_found!.age}y · ${Fmt.titleCase(_found!.gender)} · ${_found!.mobile}'),
              trailing: const Icon(Icons.check_circle, color: LabixColors.success),
            ),
          )
        else if (_searched) ...[
          const Text('New patient', style: TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
          const SizedBox(height: 8),
          TextField(controller: _name, decoration: const InputDecoration(labelText: 'Full Name')),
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
                  onChanged: (v) => setState(() => _gender = v ?? 'MALE'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: TextField(
                  controller: _age,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'Age'),
                ),
              ),
            ],
          ),
        ],
        const SizedBox(height: 18),
        FilledButton(
          onPressed: (!_searched || _busy) ? null : _continue,
          child: Text(_found != null ? 'Continue' : 'Register & Continue'),
        ),
      ],
    );
  }
}

// ---- Step 2: tests ----
class _TestsStep extends ConsumerStatefulWidget {
  const _TestsStep({
    required this.selected,
    required this.discount,
    required this.onToggle,
    required this.onDiscount,
    required this.onCreate,
  });
  final List<EnabledTest> selected;
  final int discount;
  final void Function(EnabledTest, bool add) onToggle;
  final void Function(int) onDiscount;
  final Future<void> Function() onCreate;

  @override
  ConsumerState<_TestsStep> createState() => _TestsStepState();
}

class _TestsStepState extends ConsumerState<_TestsStep> {
  String _search = '';

  @override
  Widget build(BuildContext context) {
    final tests = ref.watch(enabledTestsProvider);
    final subtotal = widget.selected.fold<int>(0, (s, t) => s + t.price);
    final total = subtotal - widget.discount;
    final chosen = widget.selected.map((t) => t.masterTestId).toSet();

    return Column(
      children: [
        Expanded(
          child: tests.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => Center(child: Text('$e')),
            data: (all) {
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
                  const SizedBox(height: 10),
                  for (final t in filtered)
                    CheckboxListTile(
                      dense: true,
                      value: chosen.contains(t.masterTestId),
                      onChanged: (v) => widget.onToggle(t, v ?? false),
                      title: Text(t.name),
                      subtitle: Text(t.code),
                      secondary: Text(Fmt.rupees(t.price), style: const TextStyle(fontWeight: FontWeight.w600)),
                    ),
                ],
              );
            },
          ),
        ),
        _BillBar(
          subtotal: subtotal,
          discount: widget.discount,
          total: total,
          canCreate: widget.selected.isNotEmpty,
          onDiscount: widget.onDiscount,
          onCreate: widget.onCreate,
        ),
      ],
    );
  }
}

class _BillBar extends StatelessWidget {
  const _BillBar({
    required this.subtotal,
    required this.discount,
    required this.total,
    required this.canCreate,
    required this.onDiscount,
    required this.onCreate,
  });
  final int subtotal;
  final int discount;
  final int total;
  final bool canCreate;
  final void Function(int) onDiscount;
  final Future<void> Function() onCreate;

  @override
  Widget build(BuildContext context) {
    return Material(
      elevation: 8,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                const Text('Discount ₹'),
                const SizedBox(width: 8),
                SizedBox(
                  width: 90,
                  child: TextField(
                    keyboardType: TextInputType.number,
                    textAlign: TextAlign.right,
                    decoration: const InputDecoration(isDense: true, hintText: '0'),
                    onChanged: (v) => onDiscount(((double.tryParse(v) ?? 0) * 100).round()),
                  ),
                ),
                const Spacer(),
                Text('Total ${Fmt.rupees(total < 0 ? 0 : total)}',
                    style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18, color: LabixColors.teal)),
              ],
            ),
            const SizedBox(height: 10),
            FilledButton(
              onPressed: canCreate ? onCreate : null,
              child: const Text('Create Invoice'),
            ),
          ],
        ),
      ),
    );
  }
}

// ---- Step 3: payment ----
class _PaymentStep extends ConsumerStatefulWidget {
  const _PaymentStep({required this.invoiceId, required this.total, required this.onDone});
  final String invoiceId;
  final int total;
  final VoidCallback onDone;

  @override
  ConsumerState<_PaymentStep> createState() => _PaymentStepState();
}

class _PaymentStepState extends ConsumerState<_PaymentStep> {
  final _amount = TextEditingController();
  String _mode = 'CASH';
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _amount.text = (widget.total / 100).toStringAsFixed(2);
  }

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  Future<void> _pay() async {
    final amount = ((double.tryParse(_amount.text) ?? 0) * 100).round();
    if (amount <= 0) return;
    setState(() => _busy = true);
    try {
      await ref.read(billingRepositoryProvider).addPayment(
            invoiceId: widget.invoiceId,
            amount: amount,
            mode: _mode,
          );
      ref.invalidate(recentInvoicesProvider);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Payment recorded')));
        widget.onDone();
      }
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: ListTile(
            title: const Text('Invoice total'),
            trailing: Text(Fmt.rupees(widget.total), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          ),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _amount,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(labelText: 'Amount (₹)', prefixText: '₹ '),
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          initialValue: _mode,
          decoration: const InputDecoration(labelText: 'Mode'),
          items: const [
            DropdownMenuItem(value: 'CASH', child: Text('Cash')),
            DropdownMenuItem(value: 'UPI', child: Text('UPI')),
            DropdownMenuItem(value: 'CARD', child: Text('Card')),
            DropdownMenuItem(value: 'BANK_TRANSFER', child: Text('Bank Transfer')),
          ],
          onChanged: (v) => setState(() => _mode = v ?? 'CASH'),
        ),
        const SizedBox(height: 18),
        FilledButton(
          onPressed: _busy ? null : _pay,
          child: _busy
              ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
              : const Text('Record Payment'),
        ),
        TextButton(onPressed: widget.onDone, child: const Text('Skip for now')),
      ],
    );
  }
}
