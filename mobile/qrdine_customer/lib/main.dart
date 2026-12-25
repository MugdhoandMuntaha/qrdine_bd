import 'package:cupertino_ui/cupertino_ui.dart';

import 'data/api_client.dart';
import 'screens/home_screen.dart';
import 'theme/apple_theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(QrDineCustomerApp());
}

class QrDineCustomerApp extends StatefulWidget {
  QrDineCustomerApp({
    super.key,
    QrDineApiClient? api,
    ThemeController? themeController,
  })  : api = api ?? QrDineApiClient(),
        themeController = themeController ?? ThemeController();

  final QrDineApiClient api;
  final ThemeController themeController;

  @override
  State<QrDineCustomerApp> createState() => _QrDineCustomerAppState();
}

class _QrDineCustomerAppState extends State<QrDineCustomerApp> {
  @override
  void initState() {
    super.initState();
    widget.themeController.load();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: widget.themeController,
      builder: (context, _) {
        final platformBrightness =
            WidgetsBinding.instance.platformDispatcher.platformBrightness;
        final resolvedBrightness =
            widget.themeController.explicitBrightness ?? platformBrightness;

        return CupertinoApp(
          title: 'QR Dine',
          debugShowCheckedModeBanner: false,
          theme: buildCupertinoTheme(resolvedBrightness),
          home: HomeScreen(
            api: widget.api,
            themeController: widget.themeController,
          ),
        );
      },
    );
  }
}
