/// Lab roles. Mirrors the API `Role` enum. SUPER_ADMIN signs in with the
/// reserved lab code; all others use their lab code + mobile + PIN.
enum Role {
  superAdmin('SUPER_ADMIN', 'Super Admin'),
  admin('ADMIN', 'Admin'),
  manager('MANAGER', 'Manager'),
  receptionist('RECEPTIONIST', 'Receptionist'),
  collector('COLLECTOR', 'Collector'),
  technician('TECHNICIAN', 'Lab Technician'),
  pathologist('PATHOLOGIST', 'Pathologist');

  const Role(this.wire, this.label);

  /// Value as sent by the API.
  final String wire;

  /// Human-friendly label.
  final String label;

  static Role fromWire(String value) =>
      Role.values.firstWhere((r) => r.wire == value, orElse: () => Role.receptionist);
}
