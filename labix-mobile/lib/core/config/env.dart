/// Compile-time config. Override at build/run time, e.g.
///   flutter run --dart-define=LABIX_API_URL=http://10.0.2.2:3000/api
///
/// Defaults target the Android emulator loopback (10.0.2.2 → host machine).
abstract final class Env {
  static const apiUrl = String.fromEnvironment(
    'LABIX_API_URL',
    defaultValue: 'http://10.0.2.2:3000/api',
  );
}
