import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:labix_mobile/presentation/auth/auth_controller.dart';
import 'package:labix_mobile/presentation/auth/login_page.dart';
import 'package:labix_mobile/presentation/collection/collect_form_page.dart';
import 'package:labix_mobile/presentation/collection/collection_queue_page.dart';
import 'package:labix_mobile/presentation/collection/new_collection_page.dart';
import 'package:labix_mobile/presentation/dashboard/dashboard_page.dart';
import 'package:labix_mobile/presentation/pathologist/verify_page.dart';
import 'package:labix_mobile/presentation/placeholder/placeholder_page.dart';
import 'package:labix_mobile/presentation/reception/invoices_page.dart';
import 'package:labix_mobile/presentation/reception/quick_visit_page.dart';
import 'package:labix_mobile/presentation/reception/reception_home_page.dart';
import 'package:labix_mobile/presentation/reports/reports_page.dart';
import 'package:labix_mobile/presentation/technician/results_page.dart';
import 'package:labix_mobile/presentation/shell/app_shell.dart';
import 'package:labix_mobile/presentation/shell/nav_config.dart';

/// Icon shown on each placeholder screen, keyed by route.
IconData _iconFor(String route) =>
    navDestinations.firstWhere((d) => d.route == route,
        orElse: () => navDestinations.first).icon;

String _titleFor(String route) =>
    navDestinations.firstWhere((d) => d.route == route,
        orElse: () => navDestinations.first).label;

/// Real screen for a destination, or a placeholder until it is built.
Widget _screenFor(String route) => switch (route) {
      '/collection' => const CollectionQueuePage(),
      '/results' => const ResultsPage(),
      '/patients' => const ReceptionHomePage(),
      '/invoices' => const InvoicesPage(),
      '/dashboard' => const DashboardPage(),
      '/verify' => const VerifyPage(),
      '/reports' => const ReportsPage(),
      _ => PlaceholderPage(title: _titleFor(route), icon: _iconFor(route)),
    };

GoRoute _destinationRoute(String route) => GoRoute(
      path: route,
      builder: (context, state) => _screenFor(route),
    );

/// App router. Redirects follow auth state: bootstrapping → splash,
/// signed out → login, signed in → the role's landing screen.
final routerProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier<int>(0);
  ref.onDispose(refresh.dispose);
  ref.listen(authControllerProvider, (_, __) => refresh.value++);

  return GoRouter(
    initialLocation: '/splash',
    refreshListenable: refresh,
    redirect: (context, state) {
      final auth = ref.read(authControllerProvider);
      final loc = state.matchedLocation;
      switch (auth) {
        case AuthUnknown():
          return loc == '/splash' ? null : '/splash';
        case AuthSignedOut():
          return loc == '/login' ? null : '/login';
        case AuthSignedIn(:final user):
          if (loc == '/login' || loc == '/splash') return landingFor(user.role);
          return null;
      }
    },
    routes: [
      GoRoute(path: '/splash', builder: (_, __) => const _SplashPage()),
      GoRoute(path: '/login', builder: (_, __) => const LoginPage()),
      // Full-screen flows (own app bar; outside the tab shell).
      GoRoute(
        path: '/collection/:id',
        builder: (context, state) => CollectFormPage(itemId: state.pathParameters['id']!),
      ),
      GoRoute(path: '/new-visit', builder: (_, __) => const QuickVisitPage()),
      GoRoute(path: '/new-collection', builder: (_, __) => const NewCollectionPage()),
      ShellRoute(
        builder: (context, state, child) =>
            AppShell(location: state.matchedLocation, child: child),
        routes: [
          for (final d in navDestinations) _destinationRoute(d.route),
        ],
      ),
    ],
  );
});

class _SplashPage extends StatelessWidget {
  const _SplashPage();

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: Center(child: CircularProgressIndicator()),
    );
  }
}
