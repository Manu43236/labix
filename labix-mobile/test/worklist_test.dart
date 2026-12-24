import 'package:flutter_test/flutter_test.dart';
import 'package:labix_mobile/domain/worklist.dart';

Map<String, dynamic> _json({Object? low, Object? high, String? text, String? unit}) => {
      'id': 'i1',
      'testName': 'Hemoglobin',
      'resultValue': null,
      'invoice': {
        'number': 'INV-00001',
        'patient': {'name': 'Sita', 'age': 34, 'gender': 'FEMALE'},
      },
      'masterTest': {'unit': unit, 'refRangeLow': low, 'refRangeHigh': high, 'refRangeText': text},
    };

void main() {
  test('numeric reference range is derived from low/high', () {
    final item = WorklistItem.fromJson(_json(low: 12, high: 16, unit: 'g/dL'));
    expect(item.refRange, '12–16');
    expect(item.unit, 'g/dL');
    expect(item.patientName, 'Sita');
  });

  test('text reference range wins when present', () {
    final item = WorklistItem.fromJson(_json(text: 'Negative'));
    expect(item.refRange, 'Negative');
  });

  test('no range when neither numeric nor text provided', () {
    final item = WorklistItem.fromJson(_json());
    expect(item.refRange, isNull);
  });
}
