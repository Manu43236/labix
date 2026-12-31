import 'package:equatable/equatable.dart';

class PatientLite extends Equatable {
  const PatientLite({
    required this.id,
    required this.name,
    required this.mobile,
    required this.gender,
    required this.age,
  });

  final String id;
  final String name;
  final String mobile;
  final String gender;
  final int age;

  factory PatientLite.fromJson(Map<String, dynamic> j) => PatientLite(
        id: j['id'] as String,
        name: j['name'] as String,
        mobile: j['mobile'] as String,
        gender: j['gender'] as String,
        age: (j['age'] as num).toInt(),
      );

  @override
  List<Object?> get props => [id];
}

class EnabledTest extends Equatable {
  const EnabledTest({
    required this.masterTestId,
    required this.code,
    required this.name,
    required this.price,
    this.sampleTypes = const [],
  });

  final String masterTestId;
  final String code;
  final String name;
  final int price; // paise
  // Required sample types (tube/container hint) for collection, e.g. [BLOOD].
  final List<String> sampleTypes;

  factory EnabledTest.fromJson(Map<String, dynamic> j) {
    final raw = j['sampleTypes'];
    final types = raw is List
        ? raw.map((e) => e.toString()).toList()
        : (j['sampleType'] is String ? [j['sampleType'] as String] : <String>[]);
    return EnabledTest(
      masterTestId: j['masterTestId'] as String,
      code: j['code'] as String,
      name: j['name'] as String,
      price: (j['price'] as num).toInt(),
      sampleTypes: types,
    );
  }

  @override
  List<Object?> get props => [masterTestId];
}

class InvoiceLite extends Equatable {
  const InvoiceLite({
    required this.id,
    this.number,
    this.visitNumber,
    required this.patientName,
    required this.total,
    required this.paid,
    required this.status,
  });

  final String id;
  // Minted only on first payment — null for an unpaid visit. Use [displayNumber].
  final String? number;
  final String? visitNumber;
  final String patientName;
  final int total;
  final int paid;
  final String status;

  int get balance => total - paid;

  /// Invoice number if minted, else the visit number, else '—'.
  String get displayNumber => number ?? visitNumber ?? '—';

  factory InvoiceLite.fromJson(Map<String, dynamic> j) {
    final patient = (j['patient'] as Map<String, dynamic>?) ?? const {};
    return InvoiceLite(
      id: j['id'] as String,
      number: j['number'] as String?,
      visitNumber: j['visitNumber'] as String?,
      patientName: (patient['name'] as String?) ?? '—',
      total: (j['total'] as num).toInt(),
      paid: (j['paid'] as num).toInt(),
      status: j['status'] as String,
    );
  }

  @override
  List<Object?> get props => [id, paid, status];
}
