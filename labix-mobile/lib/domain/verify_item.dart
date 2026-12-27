import 'package:equatable/equatable.dart';

/// A resulted item awaiting pathologist verification.
class VerifyItem extends Equatable {
  const VerifyItem({
    required this.id,
    required this.testName,
    this.invoiceNumber,
    this.visitNumber,
    required this.patientName,
    this.resultValue,
    this.resultUnit,
    this.refRange,
    this.resultFlag,
    this.enteredBy,
    this.paramCount = 0,
    this.abnormalCount = 0,
  });

  final String id;
  final String testName;
  final String? invoiceNumber;
  final String? visitNumber;
  final String patientName;
  final String? resultValue;
  final String? resultUnit;
  final String? refRange;
  final String? resultFlag; // N | H | L | HH | LL
  final String? enteredBy;
  final int paramCount; // multi-parameter tests
  final int abnormalCount;

  bool get isMulti => paramCount > 0;

  /// Invoice number if minted, else the visit number, else '—'.
  String get displayNumber => invoiceNumber ?? visitNumber ?? '—';

  factory VerifyItem.fromJson(Map<String, dynamic> j) {
    final invoice = j['invoice'] as Map<String, dynamic>;
    final patient = invoice['patient'] as Map<String, dynamic>;
    final enteredBy = j['enteredBy'] as Map<String, dynamic>?;
    final params = (j['paramResults'] as List<dynamic>?) ?? const [];
    final abnormal = params.where((p) {
      final f = (p as Map<String, dynamic>)['flag'] as String?;
      return f == 'H' || f == 'L' || f == 'HH' || f == 'LL';
    }).length;
    return VerifyItem(
      id: j['id'] as String,
      testName: j['testName'] as String,
      invoiceNumber: invoice['number'] as String?,
      visitNumber: invoice['visitNumber'] as String?,
      patientName: patient['name'] as String,
      resultValue: j['resultValue'] as String?,
      resultUnit: j['resultUnit'] as String?,
      refRange: j['refRange'] as String?,
      resultFlag: j['resultFlag'] as String?,
      enteredBy: enteredBy?['name'] as String?,
      paramCount: params.length,
      abnormalCount: abnormal,
    );
  }

  @override
  List<Object?> get props => [id];
}
