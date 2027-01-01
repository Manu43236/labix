import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:labix_mobile/core/format.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/domain/collection.dart';
import 'package:labix_mobile/domain/role.dart';
import 'package:labix_mobile/presentation/auth/auth_controller.dart';
import 'package:labix_mobile/presentation/collection/collection_providers.dart';

String _ymd(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

/// Collector worklist with a Pending | History split. Pending shows the queue
/// (plus the offline-sync banner); History shows collected samples for a date
/// range — a COLLECTOR sees only their own (server-forced).
class CollectionQueuePage extends ConsumerStatefulWidget {
  const CollectionQueuePage({super.key});

  @override
  ConsumerState<CollectionQueuePage> createState() => _CollectionQueuePageState();
}

class _CollectionQueuePageState extends ConsumerState<CollectionQueuePage> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 0),
          child: SegmentedButton<int>(
            segments: const [
              ButtonSegment(value: 0, label: Text('Pending'), icon: Icon(Icons.water_drop_outlined)),
              ButtonSegment(value: 1, label: Text('History'), icon: Icon(Icons.history)),
            ],
            selected: {_tab},
            onSelectionChanged: (s) => setState(() => _tab = s.first),
          ),
        ),
        Expanded(child: _tab == 0 ? const _PendingView() : const _HistoryView()),
      ],
    );
  }
}

class _PendingView extends ConsumerWidget {
  const _PendingView();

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

/// Collection history for a date range. A COLLECTOR is auto-scoped to own
/// collections; ADMIN/MANAGER may filter by collector (options from the rows).
class _HistoryView extends ConsumerStatefulWidget {
  const _HistoryView();

  @override
  ConsumerState<_HistoryView> createState() => _HistoryViewState();
}

class _HistoryViewState extends ConsumerState<_HistoryView> {
  late DateTime _from;
  late DateTime _to;
  String? _collector;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _from = DateTime(now.year, now.month, now.day);
    _to = _from;
  }

  Future<void> _pick({required bool isFrom}) async {
    final picked = await showDatePicker(
      context: context,
      initialDate: isFrom ? _from : _to,
      firstDate: DateTime(2023),
      lastDate: DateTime.now(),
    );
    if (picked == null) return;
    setState(() {
      if (isFrom) {
        _from = picked;
        if (_to.isBefore(_from)) _to = _from;
      } else {
        _to = picked;
        if (_from.isAfter(_to)) _from = _to;
      }
      _collector = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authControllerProvider);
    final role = auth is AuthSignedIn ? auth.user.role : Role.collector;
    final canFilter = role == Role.admin || role == Role.manager;
    final range = (from: _ymd(_from), to: _ymd(_to));
    final history = ref.watch(collectionHistoryProvider(range));

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(collectionHistoryProvider(range));
        await ref.read(collectionHistoryProvider(range).future);
      },
      child: history.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ListView(children: [_ErrorCard(message: '$e')]),
        data: (result) {
          final collectors = {
            for (final r in result.items)
              if (r.collectedByName != null) r.collectedByName!
          }.toList()
            ..sort();
          final rows = _collector == null
              ? result.items
              : result.items.where((r) => r.collectedByName == _collector).toList();
          final patients = {for (final r in rows) r.patientName}.length;

          return ListView(
            padding: const EdgeInsets.all(14),
            children: [
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => _pick(isFrom: true),
                      icon: const Icon(Icons.calendar_today, size: 16),
                      label: Text(_ymd(_from)),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => _pick(isFrom: false),
                      icon: const Icon(Icons.event, size: 16),
                      label: Text(_ymd(_to)),
                    ),
                  ),
                ],
              ),
              if (canFilter && collectors.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: DropdownButtonFormField<String?>(
                    initialValue: _collector,
                    decoration: const InputDecoration(labelText: 'Collector', isDense: true),
                    items: [
                      const DropdownMenuItem(value: null, child: Text('All collectors')),
                      for (final c in collectors) DropdownMenuItem(value: c, child: Text(c)),
                    ],
                    onChanged: (v) => setState(() => _collector = v),
                  ),
                ),
              const SizedBox(height: 10),
              Text('${rows.length} sample${rows.length == 1 ? '' : 's'} · $patients patient${patients == 1 ? '' : 's'}',
                  style: const TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
              const SizedBox(height: 8),
              if (rows.isEmpty)
                const Padding(
                  padding: EdgeInsets.only(top: 60),
                  child: Column(children: [
                    Icon(Icons.history, size: 44, color: LabixColors.border),
                    SizedBox(height: 10),
                    Text('No collections in this range', style: TextStyle(fontWeight: FontWeight.w700, color: LabixColors.navy)),
                  ]),
                )
              else
                for (final r in rows) _HistoryCard(row: r),
            ],
          );
        },
      ),
    );
  }
}

class _HistoryCard extends StatelessWidget {
  const _HistoryCard({required this.row});
  final CollectionHistoryRow row;

  @override
  Widget build(BuildContext context) {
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
                  child: Text(row.patientName,
                      style: const TextStyle(fontWeight: FontWeight.w800, color: LabixColors.navy, fontSize: 15.5)),
                ),
                Text(row.collectedAt != null ? Fmt.shortTime(row.collectedAt) : '—',
                    style: const TextStyle(color: LabixColors.textMuted, fontSize: 12.5)),
              ],
            ),
            const SizedBox(height: 2),
            Text('${row.testName} · ${Fmt.titleCase(row.sampleType)}${row.containerName != null ? ' · ${row.containerName}' : ''}',
                style: const TextStyle(fontSize: 13.5)),
            const SizedBox(height: 2),
            Text('Serial ${row.serial ?? '—'} · ${row.number ?? row.displayNumber}'
                '${row.collectedByName != null ? ' · ${row.collectedByName}' : ''}',
                style: const TextStyle(color: LabixColors.textMuted, fontSize: 12.5)),
          ],
        ),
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
