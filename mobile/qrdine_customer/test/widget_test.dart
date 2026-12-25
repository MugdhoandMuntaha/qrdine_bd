import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qrdine_customer/data/api_client.dart';
import 'package:qrdine_customer/data/models.dart';
import 'package:qrdine_customer/main.dart';
import 'package:qrdine_customer/theme/apple_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _FakeApiClient extends QrDineApiClient {
  _FakeApiClient() : super(baseUrl: 'http://localhost:3000');

  @override
  Future<List<RestaurantSummary>> fetchRestaurants() async {
    return const [
      RestaurantSummary(
        id: 'r1',
        slug: 'demo-bistro',
        name: 'Khagan Live Bakery',
        city: 'Dhaka',
        operationalStatus: 'open',
        onboardingStatus: 'approved',
      ),
    ];
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets('QR Dine Flutter app renders Apple Cupertino home in light and dark modes',
      (WidgetTester tester) async {
    final theme = ThemeController();
    await tester.pumpWidget(
      QrDineCustomerApp(
        api: _FakeApiClient(),
        themeController: theme,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('QR Dine'), findsOneWidget);
    expect(find.text('Scan QR Code'), findsOneWidget);
    expect(find.text('Khagan Live Bakery'), findsOneWidget);

    await theme.setMode(AppThemeMode.dark);
    await tester.pumpAndSettle();
    expect(theme.explicitBrightness, Brightness.dark);

    await theme.setMode(AppThemeMode.light);
    await tester.pumpAndSettle();
    expect(theme.explicitBrightness, Brightness.light);
  });

  test('extractQrCode handles raw code and full /q/ URL', () {
    expect(QrDineApiClient.extractQrCode('qr-demo-t1'), 'qr-demo-t1');
    expect(
      QrDineApiClient.extractQrCode('http://localhost:3001/q/qr-demo-t1?foo=1'),
      'qr-demo-t1',
    );
  });
}
