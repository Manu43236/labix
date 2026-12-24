import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:labix_mobile/domain/role.dart';
import 'package:labix_mobile/presentation/shell/nav_config.dart';

void main() {
  group('role navigation', () {
    test('receptionist lands on patients', () {
      expect(landingFor(Role.receptionist), '/patients');
    });

    test('admin and manager land on dashboard', () {
      expect(landingFor(Role.admin), '/dashboard');
      expect(landingFor(Role.manager), '/dashboard');
    });

    test('technician sees results but not invoices', () {
      final routes = destinationsFor(Role.technician).map((d) => d.route);
      expect(routes, contains('/results'));
      expect(routes, isNot(contains('/invoices')));
    });

    test('super admin sees platform destinations only', () {
      final routes = destinationsFor(Role.superAdmin).map((d) => d.route).toList();
      expect(routes, contains('/overview'));
      expect(routes, isNot(contains('/patients')));
    });
  });

  test('role maps from wire format', () {
    expect(Role.fromWire('MANAGER'), Role.manager);
    expect(Role.fromWire('PATHOLOGIST'), Role.pathologist);
  });

  testWidgets('smoke: app theme builds', (tester) async {
    await tester.pumpWidget(MaterialApp(theme: ThemeData.light(), home: const SizedBox()));
    expect(find.byType(SizedBox), findsOneWidget);
  });
}
