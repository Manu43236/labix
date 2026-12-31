import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:labix_mobile/core/format.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/domain/collection.dart';
import 'package:labix_mobile/presentation/collection/collection_providers.dart';

/// Collector worklist. Shows a pending-sync banner when captures are parked
/// offline, with a one-tap retry.
class CollectionQueuePage extends ConsumerWidget {
  const CollectionQueuePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final queue = ref.watch(collectionQueueProvider);
    final pending = ref.watch(pendingSyncProvider);

    return RefreshIndicator(
      onRefresh: () async {
        await ref.read(pendingSyncProvider.notifier).sync();
        ref.invalidate(collectionQueueProvider);
        await ref.read(collectionQueueProvider.future);
      },
      child: ListView(
        padding: const EdgeInsets.all(14),
        children: [
          const _NewCollectionButton(),
          const SizedBox(height: 12),
          if (pending > 0) _SyncBanner(pending: pending),
          queue.when(
            loading: () => const Padding(
              padding: EdgeInsets.only(top: 80),
              child: Center(child: CircularProgressIndicator()),
            ),
            error: (e, _) => _ErrorCard(message: '$e'),
            data: (items) => items.isEmpty
                ? const _EmptyCard()
                : Column(
                    children: [
                      for (final it in items) _QueueCard(item: it),
                    ],
                  ),
          ),
        ],
      ),
    );
  }
}

/// The Collector's main action — start a full New Collection (register, bill,
/// collect) in one flow. The headline fix: Collectors previously had the queue
/// only, no way to create a collection.
class _NewCollectionButton extends StatelessWidget {
  const _NewCollectionButton();

  @override
  Widget build(BuildContext context) {
    return Card(
      color: LabixColors.navy,
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () => context.go('/new-collection'),
        child: const Padding(
          padding: EdgeInsets.all(18),
          child: Row(
            children: [
              Icon(Icons.add_circle_outline, color: Colors.white, size: 28),
              SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('New Collection', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 17)),
                    Text('Register, bill, take payment and collect',
                        style: TextStyle(color: Colors.white70, fontSize: 13)),
                  ],
                ),
              ),
              Icon(Icons.chevron_right, color: Colors.white70),
            ],
          ),
        ),
      ),
    );
  }
}

class _SyncBanner extends ConsumerWidget {
  const _SyncBanner({required this.pending});
  final int pending;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Card(
      color: const Color(0xFFFEF3C7),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          children: [
            const Icon(Icons.cloud_upload_outlined, color: LabixColors.warning),
            const SizedBox(width: 10),
            Expanded(
              child: Text('$pending capture${pending == 1 ? '' : 's'} waiting to sync',
                  style: const TextStyle(fontWeight: FontWeight.w600, color: Color(0xFF92400E))),
            ),
            TextButton(
              onPressed: () async {
                final report = await ref.read(pendingSyncProvider.notifier).sync();
                ref.invalidate(collectionQueueProvider);
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text('Synced ${report.synced}, ${report.remaining} remaining')),
                  );
                }
              },
              child: const Text('Sync now'),
            ),
          ],
        ),
      ),
    );
  }
}

class _QueueCard extends StatelessWidget {
  const _QueueCard({required this.item});
  final CollectionQueueItem item;

  @override
  Widget build(BuildContext context) {
    final collected = item.status == 'COLLECTED';
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: collected ? null : () => context.go('/collection/${item.id}'),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(item.patientName,
                        style: const TextStyle(fontWeight: FontWeight.w800, color: LabixColors.navy, fontSize: 16)),
                  ),
                  _StatusChip(collected: collected),
                ],
              ),
              const SizedBox(height: 2),
              Text('${item.patientAge}y · ${Fmt.titleCase(item.patientGender)} · ${item.patientMobile}',
                  style: const TextStyle(color: LabixColors.textMuted, fontSize: 13)),
              const Divider(height: 18),
              _row(Icons.science_outlined,
                  '${item.testName}${item.samplesTotal > 0 ? ' · ${item.samplesCollected}/${item.samplesTotal} samples' : ' · ${item.sampleType}'}'),
              _row(Icons.receipt_long_outlined,
                  '${item.displayNumber} · Balance ${Fmt.rupees(item.balance)}'),
              if (item.patientAddress != null && item.patientAddress!.isNotEmpty)
                _row(Icons.location_on_outlined, item.patientAddress!),
              _row(Icons.schedule, Fmt.shortTime(item.scheduledAt)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _row(IconData icon, String text) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 3),
        child: Row(
          children: [
            Icon(icon, size: 16, color: LabixColors.textMuted),
            const SizedBox(width: 8),
            Expanded(child: Text(text, style: const TextStyle(fontSize: 13.5))),
          ],
        ),
      );
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.collected});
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

class _EmptyCard extends StatelessWidget {
  const _EmptyCard();
  @override
  Widget build(BuildContext context) => const Padding(
        padding: EdgeInsets.only(top: 80),
        child: Column(
          children: [
            Icon(Icons.bloodtype_outlined, size: 48, color: LabixColors.border),
            SizedBox(height: 12),
            Text('Collection queue is clear', style: TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
          ],
        ),
      );
}

class _ErrorCard extends StatelessWidget {
  const _ErrorCard({required this.message});
  final String message;
  @override
  Widget build(BuildContext context) => Card(
        color: const Color(0xFFFEE2E2),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Text(message, style: const TextStyle(color: Color(0xFFB91C1C))),
        ),
      );
}
