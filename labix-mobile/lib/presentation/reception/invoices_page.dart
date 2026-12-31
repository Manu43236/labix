import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/core/format.dart';
import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/domain/billing.dart';
import 'package:labix_mobile/presentation/reception/billing_providers.dart';

/// Recent invoices with their balance; tap an unpaid one to collect payment.
class InvoicesPage extends ConsumerWidget {
  const InvoicesPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final invoices = ref.watch(recentInvoicesProvider);
    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(recentInvoicesProvider);
        await ref.read(recentInvoicesProvider.future);
      },
      child: invoices.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ListView(children: [Padding(padding: const EdgeInsets.all(16), child: Text('$e'))]),
        data: (items) => items.isEmpty
            ? ListView(children: const [
                SizedBox(height: 120),
                Icon(Icons.receipt_long_outlined, size: 48, color: LabixColors.border),
                SizedBox(height: 12),
                Center(child: Text('No invoices yet', style: TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy))),
              ])
            : ListView.builder(
                padding: const EdgeInsets.all(14),
                itemCount: items.length,
                itemBuilder: (_, i) => _InvoiceCard(inv: items[i]),
              ),
      ),
    );
  }
}

class _InvoiceCard extends ConsumerWidget {
  const _InvoiceCard({required this.inv});
  final InvoiceLite inv;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final paidUp = inv.status == 'PAID';
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
        title: Text('${inv.displayNumber} · ${inv.patientName}', style: const TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
        subtitle: Text('Total ${Fmt.rupees(inv.total)} · Paid ${Fmt.rupees(inv.paid)}'),
        trailing: paidUp
            ? const Chip(label: Text('Paid'), backgroundColor: Color(0xFFDCFCE7), labelStyle: TextStyle(color: LabixColors.success, fontWeight: FontWeight.w700))
            : FilledButton(
                onPressed: () => _openPayment(context, ref, inv),
                style: FilledButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 12)),
                child: Text(Fmt.rupees(inv.balance)),
              ),
        onTap: paidUp ? null : () => _openPayment(context, ref, inv),
      ),
    );
  }

  void _openPayment(BuildContext context, WidgetRef ref, InvoiceLite inv) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _PaymentSheet(inv: inv),
    );
  }
}

class _PaymentSheet extends ConsumerStatefulWidget {
  const _PaymentSheet({required this.inv});
  final InvoiceLite inv;

  @override
  ConsumerState<_PaymentSheet> createState() => _PaymentSheetState();
}

class _PaymentSheetState extends ConsumerState<_PaymentSheet> {
  late final TextEditingController _amount;
  String _mode = 'CASH';
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _amount = TextEditingController(text: (widget.inv.balance / 100).toStringAsFixed(2));
  }

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  Future<void> _pay() async {
    final amount = ((double.tryParse(_amount.text) ?? 0) * 100).round();
    if (amount <= 0) {
      setState(() => _error = 'Enter an amount');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(billingRepositoryProvider).addPayment(invoiceId: widget.inv.id, amount: amount, mode: _mode);
      ref.invalidate(recentInvoicesProvider);
      if (mounted) {
        Navigator.of(context).pop();
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Payment recorded')));
      }
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(left: 18, right: 18, top: 4, bottom: MediaQuery.of(context).viewInsets.bottom + 18),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('${widget.inv.displayNumber} · ${widget.inv.patientName}',
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: LabixColors.navy)),
          Text('Balance ${Fmt.rupees(widget.inv.balance)}', style: const TextStyle(color: LabixColors.textMuted)),
          const SizedBox(height: 14),
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: const TextStyle(color: LabixColors.danger))),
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
        ],
      ),
    );
  }
}
