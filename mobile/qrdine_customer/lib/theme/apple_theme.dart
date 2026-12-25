import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

enum AppThemeMode { light, dark, system }

class ThemeController extends ChangeNotifier {
  static const String _storageKey = 'qrdine_theme';

  AppThemeMode _mode = AppThemeMode.system;

  AppThemeMode get mode => _mode;

  Brightness? get explicitBrightness {
    switch (_mode) {
      case AppThemeMode.light:
        return Brightness.light;
      case AppThemeMode.dark:
        return Brightness.dark;
      case AppThemeMode.system:
        return null;
    }
  }

  Future<void> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString(_storageKey);
      if (saved == 'light') {
        _mode = AppThemeMode.light;
      } else if (saved == 'dark') {
        _mode = AppThemeMode.dark;
      } else {
        _mode = AppThemeMode.system;
      }
      notifyListeners();
    } catch (_) {
      // Keep system default if storage is unavailable
    }
  }

  Future<void> setMode(AppThemeMode next) async {
    if (_mode == next) return;
    _mode = next;
    notifyListeners();
    try {
      final prefs = await SharedPreferences.getInstance();
      if (next == AppThemeMode.system) {
        await prefs.remove(_storageKey);
      } else {
        await prefs.setString(_storageKey, next.name);
      }
    } catch (_) {
      // Ignore persistence errors
    }
  }

  void cycle() {
    switch (_mode) {
      case AppThemeMode.light:
        setMode(AppThemeMode.dark);
        break;
      case AppThemeMode.dark:
        setMode(AppThemeMode.system);
        break;
      case AppThemeMode.system:
        setMode(AppThemeMode.light);
        break;
    }
  }
}

CupertinoThemeData buildCupertinoTheme(Brightness brightness) {
  final isDark = brightness == Brightness.dark;
  return CupertinoThemeData(
    brightness: brightness,
    primaryColor: isDark ? const Color(0xFF0A84FF) : const Color(0xFF0071EC),
    primaryContrastingColor: CupertinoColors.white,
    scaffoldBackgroundColor: CupertinoColors.systemGroupedBackground,
    barBackgroundColor: isDark
        ? const Color(0xC81C1C1E)
        : const Color(0xD6FFFFFF),
    textTheme: const CupertinoTextThemeData(
      primaryColor: CupertinoColors.label,
    ),
  );
}

class ThemeSegmentedControl extends StatelessWidget {
  const ThemeSegmentedControl({
    super.key,
    required this.controller,
  });

  final ThemeController controller;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: controller,
      builder: (context, _) {
        return CupertinoSlidingSegmentedControl<AppThemeMode>(
          groupValue: controller.mode,
          onValueChanged: (value) {
            if (value != null) {
              controller.setMode(value);
            }
          },
          children: const {
            AppThemeMode.light: Padding(
              padding: EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              child: Text('Light', style: TextStyle(fontSize: 13)),
            ),
            AppThemeMode.dark: Padding(
              padding: EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              child: Text('Dark', style: TextStyle(fontSize: 13)),
            ),
            AppThemeMode.system: Padding(
              padding: EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              child: Text('Auto', style: TextStyle(fontSize: 13)),
            ),
          },
        );
      },
    );
  }
}

class ThemeCycleButton extends StatelessWidget {
  const ThemeCycleButton({
    super.key,
    required this.controller,
  });

  final ThemeController controller;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: controller,
      builder: (context, _) {
        final IconData icon;
        final String label;
        switch (controller.mode) {
          case AppThemeMode.light:
            icon = CupertinoIcons.sun_max_fill;
            label = 'Light mode. Tap to switch.';
            break;
          case AppThemeMode.dark:
            icon = CupertinoIcons.moon_fill;
            label = 'Dark mode. Tap to switch.';
            break;
          case AppThemeMode.system:
            icon = CupertinoIcons.circle_lefthalf_fill;
            label = 'Auto theme. Tap to switch.';
            break;
        }
        return Semantics(
          button: true,
          label: label,
          child: CupertinoButton(
            padding: const EdgeInsets.all(6),
            minimumSize: const Size(36, 36),
            onPressed: controller.cycle,
            child: Icon(icon, size: 20),
          ),
        );
      },
    );
  }
}

String formatBdt(num poisha) {
  final bdt = poisha / 100;
  final isWhole = bdt == bdt.roundToDouble();
  final raw = isWhole ? bdt.toInt().toString() : bdt.toStringAsFixed(2);
  final parts = raw.split('.');
  final digits = parts[0];
  final buf = StringBuffer();
  for (int i = 0; i < digits.length; i++) {
    final posFromRight = digits.length - i;
    if (i > 0 && posFromRight % 3 == 0) {
      buf.write(',');
    }
    buf.write(digits[i]);
  }
  final formatted = parts.length > 1 ? '${buf.toString()}.${parts[1]}' : buf.toString();
  return '৳$formatted';
}

Color statusColor(String status, BuildContext context) {
  switch (status) {
    case 'open':
    case 'completed':
    case 'collected':
    case 'paid':
    case 'approved':
    case 'active':
    case 'in_stock':
      return CupertinoColors.systemGreen.resolveFrom(context);
    case 'ready':
    case 'accepted':
      return CupertinoColors.systemBlue.resolveFrom(context);
    case 'busy':
    case 'preparing':
    case 'low_stock':
    case 'awaiting_verification':
      return CupertinoColors.systemOrange.resolveFrom(context);
    case 'paused':
    case 'delayed':
    case 'cancelled':
    case 'rejected':
    case 'sold_out':
    case 'failed':
      return CupertinoColors.systemRed.resolveFrom(context);
    default:
      return CupertinoColors.systemGrey.resolveFrom(context);
  }
}

class StatusPill extends StatelessWidget {
  const StatusPill({
    super.key,
    required this.label,
    required this.color,
  });

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.28), width: 0.7),
      ),
      child: Text(
        label.replaceAll('_', ' ').toUpperCase(),
        style: TextStyle(
          color: color,
          fontSize: 10.5,
          fontWeight: FontWeight.w600,
          letterSpacing: 0.2,
        ),
      ),
    );
  }
}
