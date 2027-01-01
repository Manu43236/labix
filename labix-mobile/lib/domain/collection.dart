import 'package:equatable/equatable.dart';

/// One required physical sample/tube for a test, with its container details.
/// Mirrors the server's itemRow `samples[]` entry (the lookup-array contract).
class CollectionSample extends Equatable {
  const CollectionSample({
    required this.id,
    this.number,
    required this.sampleType,
    this.serial,
    required this.collected,
    this.condition,
    this.containerName,
    this.capColour,
    this.additive,
    this.volume,
    this.rejectedCount = 0,
  });

  final String id;
  final String? number; // COL-<lab>-<seq>
  final String sampleType;
  final String? serial;
  final bool collected;
  final String? condition;
  final String? containerName;
  final String? capColour;
  final String? additive;
  final String? volume;
  final int rejectedCount;

  factory CollectionSample.fromJson(Map<String, dynamic> j) => CollectionSample(
        id: j['id'] as String,
        number: j['number'] as String?,
        sampleType: j['sampleType'] as String,
        serial: j['serial'] as String?,
        collected: (j['collected'] as bool?) ?? false,
        condition: j['condition'] as String?,
        containerName: j['containerName'] as String?,
        capColour: j['capColour'] as String?,
        additive: j['additive'] as String?,
        volume: j['volume'] as String?,
        rejectedCount: (j['rejectedCount'] as num?)?.toInt() ?? 0,
      );

  @override
  List<Object?> get props => [id, collected, serial, rejectedCount];
}

/// A test awaiting collection, as shown in the Collector queue. Carries its
/// per-sample container checklist. `invoiceNumber` is nullable (a visit has no
/// invoice until first payment) — use [displayNumber].
class CollectionQueueItem extends Equatable {
  const CollectionQueueItem({
    required this.id,
    this.number,
    required this.testName,
    required this.sampleType,
    required this.status,
    this.invoiceNumber,
    this.visitNumber,
    required this.balance,
    required this.patientName,
    required this.patientMobile,
    required this.patientAge,
    required this.patientGender,
    this.patientAddress,
    this.scheduledAt,
    this.barcode,
    this.samplesTotal = 0,
    this.samplesCollected = 0,
    this.samples = const [],
  });

  final String id;
  final String? number; // TS-<lab>-<seq>
  final String testName;
  final String sampleType;
  final String status; // PENDING | COLLECTED
  final String? invoiceNumber;
  final String? visitNumber;
  final int balance; // paise
  final String patientName;
  final String patientMobile;
  final int patientAge;
  final String patientGender;
  final String? patientAddress;
  final DateTime? scheduledAt;
  final String? barcode;
  final int samplesTotal;
  final int samplesCollected;
  final List<CollectionSample> samples;

  /// Invoice number if minted, else the visit number, else '—'.
  String get displayNumber => invoiceNumber ?? visitNumber ?? '—';

  factory CollectionQueueItem.fromJson(Map<String, dynamic> j) {
    final rawSamples = (j['samples'] as List<dynamic>?) ?? const [];
    return CollectionQueueItem(
      id: j['id'] as String,
      number: j['number'] as String?,
      testName: j['testName'] as String,
      sampleType: j['sampleType'] as String? ?? '',
      status: j['status'] as String,
      invoiceNumber: j['invoiceNumber'] as String?,
      visitNumber: j['visitNumber'] as String?,
      balance: (j['balance'] as num?)?.toInt() ?? 0,
      patientName: j['patientName'] as String,
      patientMobile: j['patientMobile'] as String,
      patientAge: (j['patientAge'] as num).toInt(),
      patientGender: j['patientGender'] as String,
      patientAddress: j['patientAddress'] as String?,
      scheduledAt: j['scheduledAt'] != null
          ? DateTime.tryParse(j['scheduledAt'] as String)
          : null,
      barcode: j['barcode'] as String?,
      samplesTotal: (j['samplesTotal'] as num?)?.toInt() ?? rawSamples.length,
      samplesCollected: (j['samplesCollected'] as num?)?.toInt() ?? 0,
      samples: rawSamples
          .map((e) => CollectionSample.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }

  @override
  List<Object?> get props =>
      [id, status, barcode, samplesCollected, samplesTotal];
}

/// A captured collection waiting to reach the server. Persisted locally so the
/// Collector can work offline; replayed on sync (server collect is idempotent).
class PendingCollection extends Equatable {
  const PendingCollection({
    required this.itemId,
    required this.collectedAt,
    this.barcode,
    this.sampleCondition,
    this.remarks,
    this.gpsLat,
    this.gpsLng,
  });

  final String itemId;
  final DateTime collectedAt;
  final String? barcode;
  final String? sampleCondition;
  final String? remarks;
  final double? gpsLat;
  final double? gpsLng;

  Map<String, dynamic> toRequestBody() => {
        if (barcode != null && barcode!.isNotEmpty) 'barcode': barcode,
        'collectedAt': collectedAt.toUtc().toIso8601String(),
        if (sampleCondition != null) 'sampleCondition': sampleCondition,
        if (remarks != null && remarks!.isNotEmpty) 'remarks': remarks,
        if (gpsLat != null) 'gpsLat': gpsLat,
        if (gpsLng != null) 'gpsLng': gpsLng,
      };

  Map<String, dynamic> toJson() => {
        'itemId': itemId,
        'collectedAt': collectedAt.toIso8601String(),
        'barcode': barcode,
        'sampleCondition': sampleCondition,
        'remarks': remarks,
        'gpsLat': gpsLat,
        'gpsLng': gpsLng,
      };

  factory PendingCollection.fromJson(Map<String, dynamic> j) => PendingCollection(
        itemId: j['itemId'] as String,
        collectedAt: DateTime.parse(j['collectedAt'] as String),
        barcode: j['barcode'] as String?,
        sampleCondition: j['sampleCondition'] as String?,
        remarks: j['remarks'] as String?,
        gpsLat: (j['gpsLat'] as num?)?.toDouble(),
        gpsLng: (j['gpsLng'] as num?)?.toDouble(),
      );

  @override
  List<Object?> get props => [itemId];
}

/// A whole New Collection captured by the Collector, waiting to reach the
/// server. Persisted locally so a home collection can be created fully offline;
/// replayed on sync. Keyed by [idempotencyKey] so a retry never duplicates the
/// visit (the server dedupes on the same key).
class PendingNewCollection extends Equatable {
  const PendingNewCollection({
    required this.idempotencyKey,
    required this.payload,
    required this.patientName,
    required this.testCount,
    required this.capturedAt,
  });

  final String idempotencyKey;
  // The ready-to-POST request body for /workflow/new-collection.
  final Map<String, dynamic> payload;
  final String patientName; // for the pending-sync UI
  final int testCount;
  final DateTime capturedAt;

  Map<String, dynamic> toJson() => {
        'idempotencyKey': idempotencyKey,
        'payload': payload,
        'patientName': patientName,
        'testCount': testCount,
        'capturedAt': capturedAt.toIso8601String(),
      };

  factory PendingNewCollection.fromJson(Map<String, dynamic> j) =>
      PendingNewCollection(
        idempotencyKey: j['idempotencyKey'] as String,
        payload: (j['payload'] as Map).cast<String, dynamic>(),
        patientName: (j['patientName'] as String?) ?? '—',
        testCount: (j['testCount'] as num?)?.toInt() ?? 0,
        capturedAt: DateTime.tryParse(j['capturedAt'] as String? ?? '') ?? DateTime.now(),
      );

  @override
  List<Object?> get props => [idempotencyKey];
}

/// One collected sample in the Collection History (from /workflow/collection/history).
class CollectionHistoryRow extends Equatable {
  const CollectionHistoryRow({
    required this.id,
    required this.sampleType,
    required this.testName,
    required this.patientName,
    required this.patientMobile,
    this.number,
    this.serial,
    this.containerName,
    this.condition,
    this.collectedByName,
    this.invoiceNumber,
    this.visitNumber,
    this.collectedAt,
  });

  final String id;
  final String sampleType;
  final String testName;
  final String patientName;
  final String patientMobile;
  final String? number; // COL-<lab>-<seq>
  final String? serial;
  final String? containerName;
  final String? condition;
  final String? collectedByName;
  final String? invoiceNumber;
  final String? visitNumber;
  final DateTime? collectedAt;

  String get displayNumber => invoiceNumber ?? visitNumber ?? '—';

  factory CollectionHistoryRow.fromJson(Map<String, dynamic> j) => CollectionHistoryRow(
        id: j['id'] as String,
        sampleType: (j['sampleType'] as String?) ?? '',
        testName: (j['testName'] as String?) ?? '—',
        patientName: (j['patientName'] as String?) ?? '—',
        patientMobile: (j['patientMobile'] as String?) ?? '',
        number: j['number'] as String?,
        serial: j['serial'] as String?,
        containerName: j['containerName'] as String?,
        condition: j['condition'] as String?,
        collectedByName: j['collectedByName'] as String?,
        invoiceNumber: j['invoiceNumber'] as String?,
        visitNumber: j['visitNumber'] as String?,
        collectedAt: DateTime.tryParse(j['collectedAt'] as String? ?? ''),
      );

  @override
  List<Object?> get props => [id];
}

/// Collection History result: rows + the separate sample and patient counts.
class CollectionHistoryResult extends Equatable {
  const CollectionHistoryResult({
    required this.items,
    required this.samplesCount,
    required this.patientsCount,
  });

  final List<CollectionHistoryRow> items;
  final int samplesCount;
  final int patientsCount;

  factory CollectionHistoryResult.fromJson(Map<String, dynamic> j) => CollectionHistoryResult(
        items: ((j['items'] as List<dynamic>?) ?? const [])
            .map((e) => CollectionHistoryRow.fromJson(e as Map<String, dynamic>))
            .toList(),
        samplesCount: (j['samplesCount'] as num?)?.toInt() ?? 0,
        patientsCount: (j['patientsCount'] as num?)?.toInt() ?? 0,
      );

  @override
  List<Object?> get props => [samplesCount, patientsCount, items];
}
