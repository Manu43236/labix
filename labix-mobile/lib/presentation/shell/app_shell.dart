import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/domain/auth_user.dart';
import 'package:labix_mobile/presentation/auth/auth_controller.dart';
import 'package:labix_mobile/presentation/shell/nav_config.dart';

/// Signed-in chrome: title bar with lab/role context + role-filtered bottom nav.
class AppShell extends ConsumerWidget {
  const AppShell({super.key, required this.child, required this.location});

  final Widget child;
  final String location;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(authControllerProvider);
    if (state is! AuthSignedIn) return const SizedBox.shrink();
    final AuthUser user = state.user;

    final destinations = destinationsFor(user.role);
    // Bottom nav shows up to 5 primary destinations; the rest hang off a menu.
    final primary = destinations.take(5).toList();
    var index = primary.indexWhere((d) => d.route == location);
    if (index < 0) index = 0;

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(user.tenantName ?? 'Platform Console'),
            Text(
              user.role.label + (user.tenantCode != null ? ' · ${user.tenantCode}' : ''),
              style: const TextStyle(fontSize: 11, color: LabixColors.textMuted, fontWeight: FontWeight.w500),
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Sign out',
            icon: const Icon(Icons.logout, color: LabixColors.navy),
            onPressed: () async {
              await ref.read(authControllerProvider.notifier).logout();
            },
          ),
        ],
      ),
      body: child,
      bottomNavigationBar: primary.length < 2
          ? null
          : NavigationBar(
              selectedIndex: index,
              onDestinationSelected: (i) => context.go(primary[i].route),
              destinations: [
                for (final d in primary)
                  NavigationDestination(icon: Icon(d.icon), label: d.label),
              ],
            ),
    );
  }
}
