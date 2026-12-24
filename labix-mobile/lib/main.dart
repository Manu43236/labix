import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/core/router/app_router.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';

void main() {
  runApp(const ProviderScope(child: LabixApp()));
}

class LabixApp extends ConsumerWidget {
  const LabixApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(routerProvider);
    return MaterialApp.router(
      title: 'LABIX',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      routerConfig: router,
    );
  }
}
