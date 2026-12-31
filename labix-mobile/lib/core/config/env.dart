/// Compile-time config. The default targets production so release builds
/// (`flutter build apk`) ship pointing at the live API with no extra flags.
///
/// Local dev overrides it with --dart-define, e.g. Android emulator loopback:
///   flutter run --dart-define=LABIX_API_URL=http://10.0.2.2:3000/api
abstract final class Env {
  static const apiUrl = String.fromEnvironment(
    'LABIX_API_URL',
    defaultValue: 'https://api.thelabix.com/api',
  );
}
