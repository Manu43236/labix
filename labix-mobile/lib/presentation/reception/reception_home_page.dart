import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:labix_mobile/core/format.dart';
import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/domain/billing.dart';
import 'package:labix_mobile/presentation/reception/billing_providers.dart';

/// Receptionist landing — start a new visit or find a recent patient.
class ReceptionHomePage extends ConsumerStatefulWidget {
  const ReceptionHomePage({super.key});

  @override
  ConsumerState<ReceptionHomePage> createState() => _ReceptionHomePageState();
}

class _ReceptionHomePageState extends ConsumerState<ReceptionHomePage> {
  String _search = '';
  List<PatientLite> _patients = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await ref.read(billingRepositoryProvider).recentPatients(search: _search);
      if (mounted) {
        setState(() {
          _patients = list;
          _loading = false;
        });
      }
    } on ApiException catch (e) {
      // Without this, a failed fetch leaves the spinner up forever.
      if (mounted) {
        setState(() {
          _error = e.message;
          _loading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: ListView(
        padding: const EdgeInsets.all(14),
        children: [
          Card(
            color: LabixColors.navy,
            child: InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () => context.go('/new-visit'),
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
                          Text('Came for Test', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 17)),
                          Text('Register, bill and collect payment',
                              style: TextStyle(color: Colors.white70, fontSize: 13)),
                        ],
                      ),
                    ),
                    Icon(Icons.chevron_right, color: Colors.white70),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 14),
          TextField(
            decoration: const InputDecoration(labelText: 'Search patients', prefixIcon: Icon(Icons.search)),
            onSubmitted: (v) {
              _search = v;
              _load();
            },
          ),
          const SizedBox(height: 12),
          if (_loading)
            const Padding(padding: EdgeInsets.only(top: 40), child: Center(child: CircularProgressIndicator()))
          else if (_error != null)
            Padding(
              padding: const EdgeInsets.only(top: 40),
              child: Column(
                children: [
                  Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: LabixColors.danger)),
                  const SizedBox(height: 12),
                  FilledButton.tonal(onPressed: _load, child: const Text('Retry')),
                ],
              ),
            )
          else if (_patients.isEmpty)
            const Padding(
              padding: EdgeInsets.only(top: 40),
              child: Center(child: Text('No patients yet', style: TextStyle(color: LabixColors.textMuted))),
            )
          else
            for (final p in _patients)
              Card(
                margin: const EdgeInsets.only(bottom: 8),
                child: ListTile(
                  title: Text(p.name, style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text('${p.age}y · ${Fmt.titleCase(p.gender)} · ${p.mobile}'),
                ),
              ),
        ],
      ),
    );
  }
}
