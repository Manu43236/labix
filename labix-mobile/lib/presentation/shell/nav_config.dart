import 'package:flutter/material.dart';
import 'package:labix_mobile/domain/role.dart';

/// A destination in the role-filtered bottom navigation.
class NavDestination {
  const NavDestination({
    required this.route,
    required this.label,
    required this.icon,
    required this.roles,
  });

  final String route;
  final String label;
  final IconData icon;
  final List<Role> roles;
}

const _allTenant = [
  Role.admin,
  Role.manager,
  Role.receptionist,
  Role.collector,
  Role.technician,
  Role.pathologist,
];

/// Full destination set; filtered per role (mirrors the web sidebar intent).
const navDestinations = <NavDestination>[
  NavDestination(route: '/overview', label: 'Overview', icon: Icons.space_dashboard_outlined, roles: [Role.superAdmin]),
  NavDestination(route: '/labs', label: 'Labs', icon: Icons.apartment_outlined, roles: [Role.superAdmin]),
  NavDestination(route: '/dashboard', label: 'Dashboard', icon: Icons.space_dashboard_outlined, roles: _allTenant),
  NavDestination(route: '/patients', label: 'Patients', icon: Icons.people_alt_outlined, roles: [Role.admin, Role.manager, Role.receptionist]),
  NavDestination(route: '/invoices', label: 'Invoices', icon: Icons.receipt_long_outlined, roles: [Role.admin, Role.manager, Role.receptionist]),
  NavDestination(route: '/collection', label: 'Collection', icon: Icons.bloodtype_outlined, roles: [Role.admin, Role.manager, Role.collector]),
  NavDestination(route: '/results', label: 'Results', icon: Icons.science_outlined, roles: [Role.admin, Role.manager, Role.technician]),
  NavDestination(route: '/verify', label: 'Verify', icon: Icons.verified_outlined, roles: [Role.admin, Role.manager, Role.pathologist]),
  // Reports: Collector and Technician intentionally excluded (matches the API's
  // REPORT_ROLES — their mobile Reports tab/view is removed).
  NavDestination(route: '/reports', label: 'Reports', icon: Icons.description_outlined, roles: [Role.admin, Role.manager, Role.receptionist, Role.pathologist]),
];

List<NavDestination> destinationsFor(Role role) =>
    navDestinations.where((d) => d.roles.contains(role)).toList();

/// The first screen each role sees after signing in.
String landingFor(Role role) => switch (role) {
      Role.superAdmin => '/overview',
      Role.receptionist => '/patients',
      Role.collector => '/collection',
      Role.technician => '/results',
      Role.pathologist => '/verify',
      Role.admin || Role.manager => '/dashboard',
    };
