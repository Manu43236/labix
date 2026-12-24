import 'package:equatable/equatable.dart';

/// A resulted item awaiting pathologist verification.
class VerifyItem extends Equatable {
  const VerifyItem({
    required this.id,
    required this.testName,
    required this.invoiceNumber,
    required this.patientName,
    this.resultValue,
    this.resultUnit,
    this.refRange,
    this.resultFlag,
    this.enteredBy,
  });

  final String id;
  final String testName;
  final String invoiceNumber;
  final String patientName;
  final String? resultValue;
  final String? resultUnit;
  final String? refRange;
  final String? resultFlag; // N | H | L
  final String? enteredBy;

  factory VerifyItem.fromJson(Map<String, dynamic> j) {
    final invoice = j['invoice'] as Map<String, dynamic>;
    final patient = invoice['patient'] as Map<String, dynamic>;
    final enteredBy = j['enteredBy'] as Map<String, dynamic>?;
    return VerifyItem(
      id: j['id'] as String,
      testName: j['testName'] as String,
      invoiceNumber: invoice['number'] as String,
      patientName: patient['name'] as String,
      resultValue: j['resultValue'] as String?,
      resultUnit: j['resultUnit'] as String?,
      refRange: j['refRange'] as String?,
      resultFlag: j['resultFlag'] as String?,
      enteredBy: enteredBy?['name'] as String?,
    );
  }

  @override
  List<Object?> get props => [id];
}
