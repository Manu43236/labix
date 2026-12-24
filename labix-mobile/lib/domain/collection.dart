import 'package:equatable/equatable.dart';

/// A test awaiting collection, as shown in the Collector queue.
class CollectionQueueItem extends Equatable {
  const CollectionQueueItem({
    required this.id,
    required this.testName,
    required this.sampleType,
    required this.status,
    required this.invoiceNumber,
    required this.balance,
    required this.patientName,
    required this.patientMobile,
    required this.patientAge,
    required this.patientGender,
    this.patientAddress,
    this.scheduledAt,
    this.barcode,
  });

  final String id;
  final String testName;
  final String sampleType;
  final String status; // PENDING | COLLECTED
  final String invoiceNumber;
  final int balance; // paise
  final String patientName;
  final String patientMobile;
  final int patientAge;
  final String patientGender;
  final String? patientAddress;
  final DateTime? scheduledAt;
  final String? barcode;

  factory CollectionQueueItem.fromJson(Map<String, dynamic> j) => CollectionQueueItem(
        id: j['id'] as String,
        testName: j['testName'] as String,
        sampleType: j['sampleType'] as String,
        status: j['status'] as String,
        invoiceNumber: j['invoiceNumber'] as String,
        balance: (j['balance'] as num).toInt(),
        patientName: j['patientName'] as String,
        patientMobile: j['patientMobile'] as String,
        patientAge: (j['patientAge'] as num).toInt(),
        patientGender: j['patientGender'] as String,
        patientAddress: j['patientAddress'] as String?,
        scheduledAt: j['scheduledAt'] != null ? DateTime.tryParse(j['scheduledAt'] as String) : null,
        barcode: j['barcode'] as String?,
      );

  @override
  List<Object?> get props => [id, status, barcode];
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
