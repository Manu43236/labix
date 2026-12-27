import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/domain/verify_item.dart';
import 'package:labix_mobile/presentation/auth/auth_controller.dart';

final _verifyQueueProvider = FutureProvider.autoDispose<List<VerifyItem>>((ref) async {
  final api = ref.watch(apiClientProvider);
  final data = await api.get('/workflow/verify-queue') as List<dynamic>;
  return data.map((e) => VerifyItem.fromJson(e as Map<String, dynamic>)).toList();
});

const _flagColor = {
  'H': LabixColors.danger,
  'L': LabixColors.warning,
  'N': LabixColors.success,
  'HH': LabixColors.danger, // critical high
  'LL': LabixColors.danger, // critical low
};

/// Pathologist verification — review entered results and approve.
class VerifyPage extends ConsumerWidget {
  const VerifyPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final queue = ref.watch(_verifyQueueProvider);
    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(_verifyQueueProvider);
        await ref.read(_verifyQueueProvider.future);
      },
      child: queue.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ListView(children: [Padding(padding: const EdgeInsets.all(16), child: Text('$e'))]),
        data: (items) => items.isEmpty
            ? ListView(children: const [
                SizedBox(height: 120),
                Icon(Icons.verified_outlined, size: 48, color: LabixColors.border),
                SizedBox(height: 12),
                Center(child: Text('Nothing to verify', style: TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy))),
              ])
            : ListView.builder(
                padding: const EdgeInsets.all(14),
                itemCount: items.length,
                itemBuilder: (_, i) => _VerifyCard(item: items[i]),
              ),
      ),
    );
  }
}

class _VerifyCard extends ConsumerStatefulWidget {
  const _VerifyCard({required this.item});
  final VerifyItem item;

  @override
  ConsumerState<_VerifyCard> createState() => _VerifyCardState();
}

class _VerifyCardState extends ConsumerState<_VerifyCard> {
  bool _busy = false;

  Future<void> _verify() async {
    setState(() => _busy = true);
    try {
      await ref.read(apiClientProvider).post('/workflow/items/${widget.item.id}/verify');
      ref.invalidate(_verifyQueueProvider);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Verified')));
      }
    } on ApiException catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final it = widget.item;
    final abnormal = it.resultFlag == 'H' || it.resultFlag == 'L' || it.resultFlag == 'HH' || it.resultFlag == 'LL' || it.abnormalCount > 0;
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(it.testName, style: const TextStyle(fontWeight: FontWeight.w800, color: LabixColors.navy, fontSize: 15.5)),
                ),
                Text(
                  it.isMulti
                      ? '${it.paramCount} params${it.abnormalCount > 0 ? ' · ${it.abnormalCount}!' : ''}'
                      : '${it.resultValue ?? '—'} ${it.resultUnit ?? ''}',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 16,
                    color: abnormal ? LabixColors.danger : LabixColors.text,
                  ),
                ),
                if (abnormal && it.resultFlag != null) ...[
                  const SizedBox(width: 6),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(color: _flagColor[it.resultFlag]!.withValues(alpha: 0.15), borderRadius: BorderRadius.circular(6)),
                    child: Text(it.resultFlag!, style: TextStyle(color: _flagColor[it.resultFlag], fontWeight: FontWeight.w800, fontSize: 12)),
                  ),
                ],
              ],
            ),
            const SizedBox(height: 4),
            Text(
              '${it.patientName} · ${it.displayNumber}'
              '${it.refRange != null ? ' · Ref ${it.refRange}' : ''}'
              '${it.enteredBy != null ? ' · by ${it.enteredBy}' : ''}',
              style: const TextStyle(color: LabixColors.textMuted, fontSize: 12.5),
            ),
            const SizedBox(height: 10),
            Align(
              alignment: Alignment.centerRight,
              child: FilledButton.icon(
                onPressed: _busy ? null : _verify,
                icon: const Icon(Icons.verified_outlined, size: 18),
                label: const Text('Verify'),
                style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
