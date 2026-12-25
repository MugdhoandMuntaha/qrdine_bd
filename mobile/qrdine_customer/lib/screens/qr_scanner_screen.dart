import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter/foundation.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../data/api_client.dart';
import '../theme/apple_theme.dart';
import 'menu_screen.dart';

class QrScannerScreen extends StatefulWidget {
  const QrScannerScreen({
    super.key,
    required this.api,
    required this.themeController,
  });

  final QrDineApiClient api;
  final ThemeController themeController;

  @override
  State<QrScannerScreen> createState() => _QrScannerScreenState();
}

class _QrScannerScreenState extends State<QrScannerScreen> {
  final TextEditingController _codeController = TextEditingController();
  bool _resolving = false;
  bool _handledScan = false;
  String? _error;

  bool get _supportsCameraScanner =>
      !kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS);

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
  }

  Future<void> _resolve(String raw) async {
    if (_resolving) return;
    setState(() {
      _resolving = true;
      _error = null;
    });
    try {
      final res = await widget.api.resolveQr(raw);
      if (!mounted) return;
      if (!res.valid || res.restaurantSlug == null) {
        setState(() {
          _error = res.message ?? 'This QR code is inactive. Ask restaurant staff for help.';
          _resolving = false;
          _handledScan = false;
        });
        return;
      }
      await Navigator.of(context).pushReplacement(
        CupertinoPageRoute<void>(
          builder: (_) => MenuScreen(
            api: widget.api,
            themeController: widget.themeController,
            slug: res.restaurantSlug!,
            tableId: res.tableId,
            tableNumber: res.tableNumber,
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _resolving = false;
        _handledScan = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final secondaryLabel = CupertinoColors.secondaryLabel.resolveFrom(context);
    final primary = CupertinoTheme.of(context).primaryColor;

    return CupertinoPageScaffold(
      navigationBar: const CupertinoNavigationBar(
        middle: Text('Scan Table QR'),
      ),
      child: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            if (_supportsCameraScanner)
              ClipRRect(
                borderRadius: BorderRadius.circular(22),
                child: SizedBox(
                  height: 300,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      MobileScanner(
                        onDetect: (capture) {
                          if (_handledScan || _resolving) return;
                          final value = capture.barcodes
                              .map((b) => b.rawValue)
                              .firstWhere((v) => v != null && v.isNotEmpty, orElse: () => null);
                          if (value != null) {
                            _handledScan = true;
                            _resolve(value);
                          }
                        },
                      ),
                      IgnorePointer(
                        child: Center(
                          child: Container(
                            width: 210,
                            height: 210,
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(20),
                              border: Border.all(
                                color: CupertinoColors.white.withValues(alpha: 0.9),
                                width: 2.5,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              )
            else
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 32),
                decoration: BoxDecoration(
                  color: CupertinoColors.secondarySystemGroupedBackground.resolveFrom(context),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(
                    color: CupertinoColors.separator.resolveFrom(context),
                    width: 0.5,
                  ),
                ),
                child: Column(
                  children: [
                    Container(
                      width: 58,
                      height: 58,
                      decoration: BoxDecoration(
                        color: primary.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Icon(CupertinoIcons.qrcode_viewfinder, color: primary, size: 32),
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'Enter QR Code Below',
                      style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Live camera scanning is available on iOS and Android devices. Paste a table QR code or URL below.',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 13.5, color: secondaryLabel),
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 24),
            Text(
              'TABLE QR CODE OR LINK',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: secondaryLabel,
                letterSpacing: 0.4,
              ),
            ),
            const SizedBox(height: 8),
            CupertinoTextField(
              controller: _codeController,
              placeholder: 'e.g. qr-demo-t1 or full /q/ link',
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
              clearButtonMode: OverlayVisibilityMode.editing,
              textInputAction: TextInputAction.go,
              onSubmitted: _resolve,
              decoration: BoxDecoration(
                color: CupertinoColors.secondarySystemGroupedBackground.resolveFrom(context),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: CupertinoColors.separator.resolveFrom(context),
                  width: 0.6,
                ),
              ),
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(
                _error!,
                style: TextStyle(
                  fontSize: 13.5,
                  color: CupertinoColors.systemRed.resolveFrom(context),
                ),
              ),
            ],
            const SizedBox(height: 16),
            CupertinoButton.filled(
              borderRadius: BorderRadius.circular(14),
              padding: const EdgeInsets.symmetric(vertical: 14),
              onPressed: _resolving ? null : () => _resolve(_codeController.text),
              child: _resolving
                  ? const CupertinoActivityIndicator(color: CupertinoColors.white)
                  : const Text(
                      'Open Menu',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                    ),
            ),
            const SizedBox(height: 10),
            CupertinoButton(
              color: CupertinoColors.tertiarySystemFill.resolveFrom(context),
              borderRadius: BorderRadius.circular(14),
              padding: const EdgeInsets.symmetric(vertical: 13),
              onPressed: _resolving
                  ? null
                  : () {
                      _codeController.text = 'qr-demo-t1';
                      _resolve('qr-demo-t1');
                    },
              child: Text(
                'Use Demo Table T1 (qr-demo-t1)',
                style: TextStyle(
                  fontSize: 14.5,
                  fontWeight: FontWeight.w600,
                  color: CupertinoColors.label.resolveFrom(context),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
