import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:labix_mobile/core/input.dart';
import 'package:labix_mobile/core/network/api_client.dart';
import 'package:labix_mobile/core/theme/app_theme.dart';
import 'package:labix_mobile/presentation/auth/auth_controller.dart';

/// Lab Code + Mobile + PIN sign-in — the single entry point for every role.
class LoginPage extends ConsumerStatefulWidget {
  const LoginPage({super.key});

  @override
  ConsumerState<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends ConsumerState<LoginPage> {
  final _formKey = GlobalKey<FormState>();
  final _code = TextEditingController();
  final _mobile = TextEditingController();
  final _pin = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _code.dispose();
    _mobile.dispose();
    _pin.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(authControllerProvider.notifier).login(
            tenantCode: _code.text.trim(),
            mobile: _mobile.text.trim(),
            pin: _pin.text.trim(),
          );
      // Router redirect reacts to the auth state change.
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const SizedBox(height: 12),
                  Image.asset('assets/images/labix_logo.png', height: 48),
                  const SizedBox(height: 28),
                  const Text('Welcome back',
                      style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: LabixColors.navy)),
                  const SizedBox(height: 4),
                  const Text('Sign in to your lab console.',
                      style: TextStyle(color: LabixColors.textMuted)),
                  const SizedBox(height: 24),
                  if (_error != null) _ErrorBanner(_error!),
                  Form(
                    key: _formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        TextFormField(
                          controller: _code,
                          textCapitalization: TextCapitalization.characters,
                          inputFormatters: LabixInput.labCode,
                          decoration: const InputDecoration(labelText: 'Lab Code', hintText: '6-character code'),
                          validator: LabixInput.validateLabCode,
                        ),
                        const SizedBox(height: 14),
                        TextFormField(
                          controller: _mobile,
                          keyboardType: TextInputType.number,
                          inputFormatters: LabixInput.mobile,
                          decoration: const InputDecoration(labelText: 'Mobile Number', hintText: '10-digit mobile'),
                          validator: LabixInput.validateMobile,
                        ),
                        const SizedBox(height: 14),
                        TextFormField(
                          controller: _pin,
                          keyboardType: TextInputType.number,
                          obscureText: true,
                          inputFormatters: LabixInput.pin,
                          decoration: const InputDecoration(labelText: 'PIN', hintText: '••••'),
                          validator: LabixInput.validatePin,
                        ),
                        const SizedBox(height: 22),
                        FilledButton(
                          onPressed: _busy ? null : _submit,
                          child: _busy
                              ? const SizedBox(
                                  height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                              : const Text('Sign in'),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner(this.message);
  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFFEE2E2),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Row(
        children: [
          const Icon(Icons.error_outline, color: LabixColors.danger, size: 20),
          const SizedBox(width: 8),
          Expanded(child: Text(message, style: const TextStyle(color: Color(0xFFB91C1C)))),
        ],
      ),
    );
  }
}
