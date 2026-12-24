/// Shared formatting. Money is paise (integer) end to end, like the API/web.
abstract final class Fmt {
  static String rupees(int paise) {
    final value = (paise / 100).toStringAsFixed(2);
    return '₹$value';
  }

  static String shortTime(DateTime? dt) {
    if (dt == null) return '—';
    final local = dt.toLocal();
    final h = local.hour.toString().padLeft(2, '0');
    final m = local.minute.toString().padLeft(2, '0');
    return '${local.day}/${local.month} $h:$m';
  }

  static String titleCase(String s) => s
      .toLowerCase()
      .split('_')
      .map((w) => w.isEmpty ? w : '${w[0].toUpperCase()}${w.substring(1)}')
      .join(' ');
}
