import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// LABIX brand palette + Material theme. Mirrors the web tokens
/// (teal #0F766E primary, navy brand, cyan/green accents, Inter font).
abstract final class LabixColors {
  static const teal = Color(0xFF0F766E);
  static const teal600 = Color(0xFF0C5F58);
  static const teal050 = Color(0xFFE6F3F1);
  static const navy = Color(0xFF13395B);
  static const cyan = Color(0xFF38B2C9);
  static const green = Color(0xFF7CB86A);

  static const bg = Color(0xFFF4F7F8);
  static const surface = Color(0xFFFFFFFF);
  static const border = Color(0xFFE3E9EC);
  static const text = Color(0xFF1B2B36);
  static const textMuted = Color(0xFF64788A);

  static const success = Color(0xFF16A34A);
  static const warning = Color(0xFFD08700);
  static const danger = Color(0xFFDC2626);
}

abstract final class AppTheme {
  static ThemeData light() {
    final base = ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: LabixColors.teal,
        primary: LabixColors.teal,
        secondary: LabixColors.cyan,
        surface: LabixColors.surface,
        error: LabixColors.danger,
      ),
      scaffoldBackgroundColor: LabixColors.bg,
    );

    return base.copyWith(
      textTheme: GoogleFonts.interTextTheme(base.textTheme).apply(
        bodyColor: LabixColors.text,
        displayColor: LabixColors.navy,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: LabixColors.surface,
        foregroundColor: LabixColors.navy,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          color: LabixColors.navy,
          fontSize: 18,
          fontWeight: FontWeight.w800,
        ),
      ),
      cardTheme: CardThemeData(
        color: LabixColors.surface,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: LabixColors.border),
        ),
        margin: EdgeInsets.zero,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: LabixColors.surface,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: LabixColors.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: LabixColors.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: LabixColors.teal, width: 1.6),
        ),
        labelStyle: const TextStyle(color: LabixColors.navy, fontWeight: FontWeight.w600),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: LabixColors.teal,
          foregroundColor: Colors.white,
          minimumSize: const Size.fromHeight(50),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
          textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: LabixColors.surface,
        indicatorColor: LabixColors.teal050,
        labelTextStyle: WidgetStateProperty.all(
          const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
        ),
      ),
    );
  }
}
