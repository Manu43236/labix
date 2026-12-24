import 'package:equatable/equatable.dart';

/// A received sample awaiting result entry (Technician worklist).
class WorklistItem extends Equatable {
  const WorklistItem({
    required this.id,
    required this.testName,
    required this.invoiceNumber,
    required this.patientName,
    required this.patientAge,
    required this.patientGender,
    this.unit,
    this.refRange,
    this.existingValue,
  });

  final String id;
  final String testName;
  final String invoiceNumber;
  final String patientName;
  final int patientAge;
  final String patientGender;
  final String? unit;
  final String? refRange;
  final String? existingValue;

  factory WorklistItem.fromJson(Map<String, dynamic> j) {
    final invoice = j['invoice'] as Map<String, dynamic>;
    final patient = invoice['patient'] as Map<String, dynamic>;
    final mt = (j['masterTest'] as Map<String, dynamic>?) ?? const {};
    final low = mt['refRangeLow'];
    final high = mt['refRangeHigh'];
    final refText = mt['refRangeText'] as String?;
    final refRange = refText ?? ((low != null && high != null) ? '$low–$high' : null);
    return WorklistItem(
      id: j['id'] as String,
      testName: j['testName'] as String,
      invoiceNumber: invoice['number'] as String,
      patientName: patient['name'] as String,
      patientAge: (patient['age'] as num).toInt(),
      patientGender: patient['gender'] as String,
      unit: mt['unit'] as String?,
      refRange: refRange,
      existingValue: j['resultValue'] as String?,
    );
  }

  @override
  List<Object?> get props => [id, existingValue];
}
