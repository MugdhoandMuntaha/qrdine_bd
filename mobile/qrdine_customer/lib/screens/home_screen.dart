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
  List<RestaurantSummary> _restaurants = const [];
  AuthUser? _currentUser;
  bool _loading = true;
  bool _demoLoading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadRestaurants();
    _loadCurrentUser();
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

  Future<void> _loadRestaurants() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await widget.api.fetchRestaurants();
      if (!mounted) return;
      setState(() {
        _restaurants = list;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Could not load restaurants. Make sure the API is running at ${widget.api.baseUrl}.';
        _loading = false;
      });
    }
  }

  Future<void> _openDemoQr() async {
    setState(() {
      _demoLoading = true;
      _error = null;
    });
    try {
      final resolved = await widget.api.resolveQr('qr-demo-t1');
      if (!mounted) return;
      if (!resolved.valid || resolved.restaurantSlug == null) {
        setState(() {
          _error = resolved.message ?? 'Demo QR code is unavailable.';
          _demoLoading = false;
        });
        return;
      }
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
        setState(() => _demoLoading = false);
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
            CupertinoSliverRefreshControl(onRefresh: _loadRestaurants),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 24, 20, 8),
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
                      'Scan your table QR code to browse the menu, customize dishes, and track preparation live.',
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
                    const SizedBox(height: 10),
                    SizedBox(
                      width: double.infinity,
                      child: CupertinoButton(
                        color: CupertinoColors.tertiarySystemFill.resolveFrom(context),
                        borderRadius: BorderRadius.circular(14),
                        padding: const EdgeInsets.symmetric(vertical: 13),
                        onPressed: _demoLoading ? null : _openDemoQr,
                        child: _demoLoading
                            ? const CupertinoActivityIndicator()
                            : Text(
                                'Try Demo Table T1',
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w600,
                                  color: label,
                                ),
                              ),
                      ),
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
                header: const Text('RESTAURANTS'),
                children: [
                  if (_loading)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 28),
                      child: Center(child: CupertinoActivityIndicator()),
                    )
                  else if (_restaurants.isEmpty)
                    Padding(
                      padding: const EdgeInsets.all(20),
                      child: Text(
                        'No restaurants available right now. Pull down to refresh.',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 14, color: secondaryLabel),
                      ),
                    )
                  else
                    for (final r in _restaurants)
                      CupertinoListTile.notched(
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                        leading: Container(
                          width: 40,
                          height: 40,
                          decoration: BoxDecoration(
                            color: primary.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(11),
                          ),
                          alignment: Alignment.center,
                          child: Text(
                            r.name.isNotEmpty ? r.name[0].toUpperCase() : 'R',
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                              color: primary,
                            ),
                          ),
                        ),
                        title: Text(
                          r.name,
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        subtitle: Padding(
                          padding: const EdgeInsets.only(top: 3),
                          child: Row(
                            children: [
                              Text(r.city ?? 'Bangladesh'),
                              const SizedBox(width: 8),
                              StatusPill(
                                label: r.operationalStatus,
                                color: statusColor(r.operationalStatus, context),
                              ),
                            ],
                          ),
                        ),
                        trailing: const CupertinoListTileChevron(),
                        onTap: () {
                          Navigator.of(context).push(
                            CupertinoPageRoute<void>(
                              builder: (_) => MenuScreen(
                                api: widget.api,
                                themeController: widget.themeController,
                                slug: r.slug,
                              ),
                            ),
                          );
                        },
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
