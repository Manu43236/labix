import 'package:flutter/material.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';

/// Generic "coming soon" surface. Business screens are built per module once
/// field standards are confirmed — this keeps the shell/navigation functional.
class PlaceholderPage extends StatelessWidget {
  const PlaceholderPage({
    super.key,
    required this.title,
    required this.icon,
  });

  final String title;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.all(20),
              decoration: const BoxDecoration(color: LabixColors.teal050, shape: BoxShape.circle),
              child: Icon(icon, size: 40, color: LabixColors.teal),
            ),
            const SizedBox(height: 16),
            Text(title,
                style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: LabixColors.navy)),
            const SizedBox(height: 6),
            const Text(
              'This screen is coming soon.',
              textAlign: TextAlign.center,
              style: TextStyle(color: LabixColors.textMuted),
            ),
          ],
        ),
      ),
    );
  }
}
