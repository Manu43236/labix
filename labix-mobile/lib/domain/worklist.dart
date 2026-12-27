import 'package:equatable/equatable.dart';

String? _rangeOf(Object? low, Object? high, String? text) =>
    text ?? ((low != null && high != null) ? '$low–$high' : null);

/// A parameter definition for a multi-parameter test (from masterTest.parameters).
class WorklistParam extends Equatable {
  const WorklistParam({required this.id, required this.name, this.unit, this.refRange});

  final String id;
  final String name;
  final String? unit;
  final String? refRange;

  factory WorklistParam.fromJson(Map<String, dynamic> j) => WorklistParam(
        id: j['id'] as String,
        name: j['name'] as String,
        unit: j['unit'] as String?,
        refRange: _rangeOf(j['refLow'], j['refHigh'], j['refText'] as String?),
      );

  @override
  List<Object?> get props => [id, name, unit, refRange];
}

/// A previously entered per-parameter result (for re-edit prefill).
class WorklistParamResult extends Equatable {
  const WorklistParamResult({this.parameterId, required this.name, this.value, this.unit});

  final String? parameterId;
  final String name;
  final String? value;
  final String? unit;

  factory WorklistParamResult.fromJson(Map<String, dynamic> j) => WorklistParamResult(
        parameterId: j['parameterId'] as String?,
        name: j['name'] as String,
        value: j['value'] as String?,
        unit: j['unit'] as String?,
      );

  @override
  List<Object?> get props => [parameterId, name, value, unit];
}

/// A received sample awaiting result entry (Technician worklist).
class WorklistItem extends Equatable {
  const WorklistItem({
    required this.id,
    required this.testName,
    this.invoiceNumber,
    this.visitNumber,
    required this.patientName,
    required this.patientAge,
    required this.patientGender,
    this.unit,
    this.refRange,
    this.existingValue,
    this.parameters = const [],
    this.existingResults = const [],
  });

  final String id;
  final String testName;
  final String? invoiceNumber;
  final String? visitNumber;
  final String patientName;
  final int patientAge;
  final String patientGender;
  final String? unit;
  final String? refRange;
  final String? existingValue;
  final List<WorklistParam> parameters;
  final List<WorklistParamResult> existingResults;

  bool get isMulti => parameters.isNotEmpty;

  /// Invoice number if minted, else the visit number, else '—'.
  String get displayNumber => invoiceNumber ?? visitNumber ?? '—';

  factory WorklistItem.fromJson(Map<String, dynamic> j) {
    final invoice = j['invoice'] as Map<String, dynamic>;
    final patient = invoice['patient'] as Map<String, dynamic>;
    final mt = (j['masterTest'] as Map<String, dynamic>?) ?? const {};
    final params = (mt['parameters'] as List<dynamic>?) ?? const [];
    final existing = (j['paramResults'] as List<dynamic>?) ?? const [];
    return WorklistItem(
      id: j['id'] as String,
      testName: j['testName'] as String,
      invoiceNumber: invoice['number'] as String?,
      visitNumber: invoice['visitNumber'] as String?,
      patientName: patient['name'] as String,
      patientAge: (patient['age'] as num).toInt(),
      patientGender: patient['gender'] as String,
      unit: mt['unit'] as String?,
      refRange: _rangeOf(mt['refRangeLow'], mt['refRangeHigh'], mt['refRangeText'] as String?),
      existingValue: j['resultValue'] as String?,
      parameters: params.map((e) => WorklistParam.fromJson(e as Map<String, dynamic>)).toList(),
      existingResults: existing.map((e) => WorklistParamResult.fromJson(e as Map<String, dynamic>)).toList(),
    );
  }

  @override
  List<Object?> get props => [id, existingValue, parameters, existingResults];
}
