import 'package:flutter/services.dart';

/// Shared input rules so mobile/PIN/lab-code constraints stay identical
/// everywhere (login, patient registration, new collection).
///
/// - Mobile: exactly 10 digits
/// - PIN: exactly 4 digits
/// - Lab code: exactly 6 alphanumeric chars (upper-cased)
class LabixInput {
  LabixInput._();

  static const mobileLength = 10;
  static const pinLength = 4;
  static const labCodeLength = 6;

  static final _digits = FilteringTextInputFormatter.digitsOnly;

  /// Digits only, capped at [length].
  static List<TextInputFormatter> digits(int length) =>
      [_digits, LengthLimitingTextInputFormatter(length)];

  static List<TextInputFormatter> get mobile => digits(mobileLength);
  static List<TextInputFormatter> get pin => digits(pinLength);

  /// Alphanumeric, upper-cased, capped at 6.
  static List<TextInputFormatter> get labCode => [
        FilteringTextInputFormatter.allow(RegExp(r'[A-Za-z0-9]')),
        LengthLimitingTextInputFormatter(labCodeLength),
        TextInputFormatter.withFunction(
          (_, next) => next.copyWith(text: next.text.toUpperCase()),
        ),
      ];

  static final _mobileRe = RegExp(r'^[0-9]{10}$');
  static final _pinRe = RegExp(r'^[0-9]{4}$');
  static final _labCodeRe = RegExp(r'^[A-Z0-9]{6}$');

  static bool isMobile(String v) => _mobileRe.hasMatch(v.trim());
  static bool isPin(String v) => _pinRe.hasMatch(v.trim());
  static bool isLabCode(String v) => _labCodeRe.hasMatch(v.trim().toUpperCase());

  static String? validateMobile(String? v) =>
      isMobile(v ?? '') ? null : 'Enter a valid 10-digit mobile';
  static String? validatePin(String? v) =>
      isPin(v ?? '') ? null : 'PIN must be exactly 4 digits';
  static String? validateLabCode(String? v) =>
      isLabCode(v ?? '') ? null : 'Lab code must be 6 characters';
}
