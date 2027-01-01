import 'package:equatable/equatable.dart';

/// A row in the Reports list — a visit with a releasable report (≥1 verified
/// test). Mirrors the invoices list shape the `/reports` endpoint reuses.
class ReportListItem extends Equatable {
  const ReportListItem({
    required this.id,
    this.reportNumber,
    this.number,
    this.visitNumber,
    required this.patientName,
    required this.status,
    required this.total,
    required this.paid,
  });

  final String id;
  final String? reportNumber;
  final String? number;
  final String? visitNumber;
  final String patientName;
  final String status;
  final int total;
  final int paid;

  String get displayNumber => reportNumber ?? number ?? visitNumber ?? '—';

  factory ReportListItem.fromJson(Map<String, dynamic> j) {
    final patient = (j['patient'] as Map<String, dynamic>?) ?? const {};
    return ReportListItem(
      id: j['id'] as String,
      reportNumber: j['reportNumber'] as String?,
      number: j['number'] as String?,
      visitNumber: j['visitNumber'] as String?,
      patientName: (patient['name'] as String?) ?? '—',
      status: j['status'] as String,
      total: (j['total'] as num?)?.toInt() ?? 0,
      paid: (j['paid'] as num?)?.toInt() ?? 0,
    );
  }

  @override
  List<Object?> get props => [id, status, paid];
}

/// One result line on a report — a single-value test, or a parameter row.
class ReportResultLine extends Equatable {
  const ReportResultLine({
    required this.name,
    this.value,
    this.unit,
    this.refRange,
    this.flag,
  });

  final String name;
  final String? value;
  final String? unit;
  final String? refRange;
  final String? flag; // H / L / N / HH / LL

  bool get abnormal => flag != null && flag != 'N' && flag!.isNotEmpty;

  @override
  List<Object?> get props => [name, value, flag];
}

/// A report test block (header + its result lines).
class ReportTest extends Equatable {
  const ReportTest({required this.testName, required this.lines});
  final String testName;
  final List<ReportResultLine> lines;

  @override
  List<Object?> get props => [testName, lines];
}

/// Full report detail for one visit.
class ReportDetail extends Equatable {
  const ReportDetail({
    required this.patientName,
    required this.patientAge,
    required this.patientGender,
    this.reportNumber,
    required this.locked,
    required this.tests,
  });

  final String patientName;
  final int patientAge;
  final String patientGender;
  final String? reportNumber;
  final bool locked; // report is unlocked only after full payment
  final List<ReportTest> tests;

  factory ReportDetail.fromJson(Map<String, dynamic> j) {
    final patient = (j['patient'] as Map<String, dynamic>?) ?? const {};
    final invoice = (j['invoice'] as Map<String, dynamic>?) ?? const {};
    final rawItems = (j['items'] as List<dynamic>?) ?? const [];
    final tests = rawItems.map((raw) {
      final it = raw as Map<String, dynamic>;
      final params = (it['parameters'] as List<dynamic>?) ?? const [];
      final lines = params.isNotEmpty
          ? params
              .map((p) => _lineFromJson(p as Map<String, dynamic>, it['testName'] as String))
              .toList()
          : [
              ReportResultLine(
                name: it['testName'] as String,
                value: it['resultValue'] as String?,
                unit: it['resultUnit'] as String?,
                refRange: it['refRange'] as String?,
                flag: it['resultFlag'] as String?,
              ),
            ];
      return ReportTest(testName: it['testName'] as String, lines: lines);
    }).toList();

    return ReportDetail(
      patientName: (patient['name'] as String?) ?? '—',
      patientAge: (patient['age'] as num?)?.toInt() ?? 0,
      patientGender: (patient['gender'] as String?) ?? '',
      reportNumber: invoice['reportNumber'] as String?,
      locked: (j['locked'] as bool?) ?? false,
      tests: tests,
    );
  }

  static ReportResultLine _lineFromJson(Map<String, dynamic> p, String _) =>
      ReportResultLine(
        name: p['name'] as String,
        value: p['value'] as String?,
        unit: p['unit'] as String?,
        refRange: p['refRange'] as String?,
        flag: p['flag'] as String?,
      );

  @override
  List<Object?> get props => [reportNumber, locked, tests];
}

/// Prepared WhatsApp send link for a report (from POST /reports/invoice/:id/send).
class ReportSendLink extends Equatable {
  const ReportSendLink({
    required this.link,
    required this.waUrl,
    required this.mobile,
    required this.message,
  });

  final String link; // secure public report URL (/r/<token>)
  final String waUrl; // wa.me chat deep link with the message prefilled
  final String mobile; // 91XXXXXXXXXX, digits only
  final String message;

  factory ReportSendLink.fromJson(Map<String, dynamic> j) => ReportSendLink(
        link: j['link'] as String,
        waUrl: j['waUrl'] as String,
        mobile: (j['mobile'] as String?) ?? '',
        message: (j['message'] as String?) ?? '',
      );

  @override
  List<Object?> get props => [link, waUrl, mobile];
}
