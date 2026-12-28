import 'package:cupertino_ui/cupertino_ui.dart';

import '../data/api_client.dart';
import '../data/models.dart';
import '../theme/apple_theme.dart';
import 'auth_screen.dart';
import 'menu_screen.dart';
import 'qr_scanner_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({
    super.key,
    required this.api,
    required this.themeController,
  });

  final QrDineApiClient api;
  final ThemeController themeController;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final TextEditingController _codeController = TextEditingController();
  AuthUser? _currentUser;
  bool _openingCode = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadCurrentUser();
  }

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
  }

  Future<void> _loadCurrentUser() async {
    final me = await widget.api.fetchMe();
    if (!mounted) return;
    setState(() => _currentUser = me);
  }

  Future<void> _openAuth() async {
    await Navigator.of(context).push<AuthUser?>(
      CupertinoPageRoute<AuthUser?>(
        builder: (_) => AuthScreen(
          api: widget.api,
          initialUser: _currentUser,
        ),
      ),
    );
    await _loadCurrentUser();
  }

  Future<void> _openByCode() async {
    final raw = _codeController.text.trim();
    if (raw.isEmpty) {
      setState(() => _error = 'Enter a table QR code or link first.');
      return;
    }
    setState(() {
      _openingCode = true;
      _error = null;
    });
    try {
      final resolved = await widget.api.resolveQr(raw);
      if (!mounted) return;
      if (!resolved.valid || resolved.restaurantSlug == null) {
        setState(() {
          _error = resolved.message ?? 'This QR code is unavailable or expired.';
          _openingCode = false;
        });
        return;
      }
      _codeController.clear();
      await Navigator.of(context).push(
        CupertinoPageRoute<void>(
          builder: (_) => MenuScreen(
            api: widget.api,
            themeController: widget.themeController,
            slug: resolved.restaurantSlug!,
            tableId: resolved.tableId,
            tableNumber: resolved.tableNumber,
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
      });
    } finally {
      if (mounted) {
        setState(() => _openingCode = false);
      }
    }
  }

  void _openScanner() {
    Navigator.of(context).push(
      CupertinoPageRoute<void>(
        builder: (_) => QrScannerScreen(
          api: widget.api,
          themeController: widget.themeController,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final primary = CupertinoTheme.of(context).primaryColor;
    final secondaryLabel = CupertinoColors.secondaryLabel.resolveFrom(context);
    final label = CupertinoColors.label.resolveFrom(context);

    return CupertinoPageScaffold(
      navigationBar: CupertinoNavigationBar(
        leading: CupertinoButton(
          padding: EdgeInsets.zero,
          minimumSize: Size.zero,
          onPressed: _openAuth,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                _currentUser != null
                    ? CupertinoIcons.person_crop_circle_fill
                    : CupertinoIcons.person_crop_circle,
                size: 22,
              ),
              const SizedBox(width: 4),
              Text(
                _currentUser != null ? _currentUser!.firstName : 'Sign In',
                style: const TextStyle(fontSize: 15),
              ),
            ],
          ),
        ),
        middle: const Text('QR Dine'),
        trailing: ThemeCycleButton(controller: widget.themeController),
      ),
      child: SafeArea(
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 24, 20, 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 52,
                      height: 52,
                      decoration: BoxDecoration(
                        color: primary,
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: const Icon(
                        CupertinoIcons.qrcode_viewfinder,
                        color: CupertinoColors.white,
                        size: 28,
                      ),
                    ),
                    const SizedBox(height: 16),
                    Text(
                      'Scan, order,\nand enjoy.',
                      style: TextStyle(
                        fontSize: 32,
                        fontWeight: FontWeight.w700,
                        letterSpacing: -0.8,
                        height: 1.08,
                        color: label,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Scan the QR code on your restaurant table to open that venue’s menu, customize dishes, and track preparation live.',
                      style: TextStyle(
                        fontSize: 15,
                        height: 1.4,
                        color: secondaryLabel,
                      ),
                    ),
                    const SizedBox(height: 20),
                    SizedBox(
                      width: double.infinity,
                      child: CupertinoButton.filled(
                        borderRadius: BorderRadius.circular(14),
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        onPressed: _openScanner,
                        child: const Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(CupertinoIcons.qrcode, size: 19),
                            SizedBox(width: 8),
                            Text(
                              'Scan QR Code',
                              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: CupertinoTextField(
                            controller: _codeController,
                            placeholder: 'Enter table QR code or link…',
                            autocorrect: false,
                            clearButtonMode: OverlayVisibilityMode.editing,
                            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                            onSubmitted: (_) => _openByCode(),
                          ),
                        ),
                        const SizedBox(width: 8),
                        CupertinoButton(
                          color: CupertinoColors.tertiarySystemFill.resolveFrom(context),
                          borderRadius: BorderRadius.circular(12),
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                          onPressed: _openingCode ? null : _openByCode,
                          child: _openingCode
                              ? const CupertinoActivityIndicator()
                              : Text(
                                  'Open',
                                  style: TextStyle(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w600,
                                    color: label,
                                  ),
                                ),
                        ),
                      ],
                    ),
                    if (_error != null) ...[
                      const SizedBox(height: 14),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: CupertinoColors.systemRed.resolveFrom(context).withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(
                            color: CupertinoColors.systemRed.resolveFrom(context).withValues(alpha: 0.25),
                          ),
                        ),
                        child: Text(
                          _error!,
                          style: TextStyle(
                            fontSize: 13,
                            color: CupertinoColors.systemRed.resolveFrom(context),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            SliverToBoxAdapter(
              child: CupertinoListSection.insetGrouped(
                header: const Text('HOW IT WORKS'),
                children: [
                  _GuideTile(
                    icon: CupertinoIcons.qrcode_viewfinder,
                    color: primary,
                    title: 'Scan table QR',
                    subtitle: 'Point your camera at the QR code placed on your table.',
                  ),
                  const _GuideTile(
                    icon: CupertinoIcons.square_list,
                    color: CupertinoColors.systemOrange,
                    title: 'Open restaurant menu',
                    subtitle: 'Only that venue’s dishes, prices, and theme load.',
                  ),
                  const _GuideTile(
                    icon: CupertinoIcons.bell_fill,
                    color: CupertinoColors.systemGreen,
                    title: 'Track order live',
                    subtitle: 'Place orders, call a waiter, and follow prep updates.',
                  ),
                ],
              ),
            ),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
                child: Column(
                  children: [
                    ThemeSegmentedControl(controller: widget.themeController),
                    const SizedBox(height: 10),
                    Text(
                      'API: ${widget.api.baseUrl}',
                      style: TextStyle(fontSize: 12, color: secondaryLabel),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _GuideTile extends StatelessWidget {
  const _GuideTile({
    required this.icon,
    required this.color,
    required this.title,
    required this.subtitle,
  });

  final IconData icon;
  final Color color;
  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return CupertinoListTile.notched(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      leading: Container(
        width: 38,
        height: 38,
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.14),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Icon(icon, size: 20, color: color),
      ),
      title: Text(
        title,
        style: const TextStyle(fontWeight: FontWeight.w600),
      ),
      subtitle: Text(subtitle),
    );
  }
}
