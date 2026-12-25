import 'dart:async';

import 'package:cupertino_ui/cupertino_ui.dart';

import '../data/api_client.dart';
import '../data/models.dart';
import '../theme/apple_theme.dart';
import 'order_track_screen.dart';

class MenuScreen extends StatefulWidget {
  const MenuScreen({
    super.key,
    required this.api,
    required this.themeController,
    required this.slug,
    this.tableId,
    this.tableNumber,
  });

  final QrDineApiClient api;
  final ThemeController themeController;
  final String slug;
  final String? tableId;
  final String? tableNumber;

  @override
  State<MenuScreen> createState() => _MenuScreenState();
}

class _MenuScreenState extends State<MenuScreen> {
  MenuBundle? _bundle;
  bool _loading = true;
  String? _error;
  String _search = '';
  String? _selectedCategoryId;
  final List<CartEntry> _cart = [];
  List<String> _recentTokens = const [];
  String? _serviceNotice;
  String? _serviceBusy;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        widget.api.fetchMenu(widget.slug),
        widget.api.loadRecentTokens(widget.slug),
      ]);
      if (!mounted) return;
      final bundle = results[0] as MenuBundle;
      setState(() {
        _bundle = bundle;
        _recentTokens = results[1] as List<String>;
        _selectedCategoryId = null;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  int get _bagCount => _cart.fold<int>(0, (s, c) => s + c.quantity);
  int get _bagSubtotal => _cart.fold<int>(0, (s, c) => s + c.lineTotalPoisha);

  int _itemQty(String itemId) {
    return _cart
        .where((c) => c.item.id == itemId)
        .fold<int>(0, (s, c) => s + c.quantity);
  }

  void _addToCart(
    MenuItemModel item, {
    MenuVariant? variant,
    List<MenuAddon> addons = const [],
    String? note,
  }) {
    final key = CartEntry.makeKey(
      item.id,
      variant?.id,
      addons.map((a) => a.id).toList(),
    );
    setState(() {
      final idx = _cart.indexWhere((c) => c.key == key);
      if (idx >= 0) {
        _cart[idx] = _cart[idx].copyWith(quantity: _cart[idx].quantity + 1);
      } else {
        _cart.add(
          CartEntry(
            key: key,
            item: item,
            variant: variant,
            addons: addons,
            quantity: 1,
            note: note,
          ),
        );
      }
    });
  }

  void _updateQty(String key, int delta) {
    setState(() {
      final idx = _cart.indexWhere((c) => c.key == key);
      if (idx < 0) return;
      final next = _cart[idx].quantity + delta;
      if (next <= 0) {
        _cart.removeAt(idx);
      } else {
        _cart[idx] = _cart[idx].copyWith(quantity: next);
      }
    });
  }

  Future<void> _sendService(String type) async {
    final rest = _bundle?.restaurant;
    final tblId = widget.tableId;
    if (rest == null || tblId == null || tblId.isEmpty) return;
    setState(() {
      _serviceBusy = type;
      _serviceNotice = null;
    });
    try {
      await widget.api.sendServiceRequest(
        restaurantId: rest.id,
        tableId: tblId,
        requestType: type,
      );
      if (!mounted) return;
      final labels = {
        'call_waiter': 'Waiter has been notified.',
        'water': 'Fresh water requested for your table.',
        'bill': 'Bill request sent to staff.',
      };
      setState(() => _serviceNotice = labels[type] ?? 'Request sent.');
    } catch (e) {
      if (!mounted) return;
      setState(() => _serviceNotice = e.toString());
    } finally {
      if (mounted) setState(() => _serviceBusy = null);
    }
  }

  void _openItemSheet(MenuItemModel item) {
    final bundle = _bundle;
    if (bundle == null) return;
    showCupertinoModalPopup<void>(
      context: context,
      builder: (_) => _ItemDetailSheet(
        item: item,
        orderingEnabled: bundle.restaurant.orderingEnabled,
        onAdd: (variant, addons, note) => _addToCart(
          item,
          variant: variant,
          addons: addons,
          note: note,
        ),
      ),
    );
  }

  void _openCheckoutSheet() {
    final bundle = _bundle;
    if (bundle == null || _cart.isEmpty) return;
    showCupertinoModalPopup<void>(
      context: context,
      builder: (sheetCtx) => _CheckoutSheet(
        api: widget.api,
        bundle: bundle,
        tableId: widget.tableId,
        tableNumber: widget.tableNumber,
        cart: _cart,
        onUpdateQty: (key, delta) {
          _updateQty(key, delta);
          if (_cart.isEmpty && Navigator.of(sheetCtx).canPop()) {
            Navigator.of(sheetCtx).pop();
          }
        },
        onPlaced: (token) async {
          final updated = await widget.api.saveRecentToken(widget.slug, token);
          if (!mounted) return;
          setState(() {
            _cart.clear();
            _recentTokens = updated;
          });
          if (sheetCtx.mounted) {
            Navigator.of(sheetCtx).pop();
          }
          await Navigator.of(context).push(
            CupertinoPageRoute<void>(
              builder: (_) => OrderTrackScreen(
                api: widget.api,
                themeController: widget.themeController,
                orderToken: token,
              ),
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const CupertinoPageScaffold(
        navigationBar: CupertinoNavigationBar(middle: Text('Loading Menu…')),
        child: Center(child: CupertinoActivityIndicator(radius: 14)),
      );
    }

    if (_error != null || _bundle == null) {
      return CupertinoPageScaffold(
        navigationBar: const CupertinoNavigationBar(middle: Text('Menu')),
        child: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    CupertinoIcons.exclamationmark_circle,
                    size: 44,
                    color: CupertinoColors.systemRed.resolveFrom(context),
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    'Menu Unavailable',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    _error ?? 'Could not load restaurant menu.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 14,
                      color: CupertinoColors.secondaryLabel.resolveFrom(context),
                    ),
                  ),
                  const SizedBox(height: 18),
                  CupertinoButton.filled(
                    onPressed: _load,
                    child: const Text('Retry'),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }

    final bundle = _bundle!;

    return CupertinoTabScaffold(
      tabBar: CupertinoTabBar(
        items: [
          const BottomNavigationBarItem(
            icon: Icon(CupertinoIcons.book),
            activeIcon: Icon(CupertinoIcons.book_fill),
            label: 'Menu',
          ),
          const BottomNavigationBarItem(
            icon: Icon(CupertinoIcons.bell),
            activeIcon: Icon(CupertinoIcons.bell_fill),
            label: 'Service',
          ),
          BottomNavigationBarItem(
            icon: Stack(
              clipBehavior: Clip.none,
              children: [
                const Icon(CupertinoIcons.clock),
                if (_recentTokens.isNotEmpty)
                  Positioned(
                    right: -4,
                    top: -2,
                    child: Container(
                      width: 8,
                      height: 8,
                      decoration: BoxDecoration(
                        color: CupertinoTheme.of(context).primaryColor,
                        shape: BoxShape.circle,
                      ),
                    ),
                  ),
              ],
            ),
            activeIcon: const Icon(CupertinoIcons.clock_fill),
            label: 'Orders',
          ),
          const BottomNavigationBarItem(
            icon: Icon(CupertinoIcons.slider_horizontal_3),
            label: 'Settings',
          ),
        ],
      ),
      tabBuilder: (context, index) {
        switch (index) {
          case 0:
            return _buildMenuTab(context, bundle);
          case 1:
            return _buildServiceTab(context, bundle);
          case 2:
            return _buildOrdersTab(context);
          default:
            return _buildSettingsTab(context, bundle);
        }
      },
    );
  }

  Widget _buildMenuTab(BuildContext context, MenuBundle bundle) {
    final rest = bundle.restaurant;
    final primary = CupertinoTheme.of(context).primaryColor;
    final secondaryLabel = CupertinoColors.secondaryLabel.resolveFrom(context);
    final query = _search.trim().toLowerCase();

    final filteredItems = bundle.items.where((item) {
      if (_selectedCategoryId != null && item.categoryId != _selectedCategoryId) {
        return false;
      }
      if (query.isEmpty) return true;
      return item.name.toLowerCase().contains(query) ||
          (item.description ?? '').toLowerCase().contains(query) ||
          item.dietaryLabels.any((d) => d.toLowerCase().contains(query));
    }).toList();

    final visibleCats = bundle.categories
        .where((c) => filteredItems.any((i) => i.categoryId == c.id))
        .toList();

    return CupertinoPageScaffold(
      navigationBar: CupertinoNavigationBar(
        leading: CupertinoButton(
          padding: EdgeInsets.zero,
          onPressed: () => Navigator.of(context).pop(),
          child: const Icon(CupertinoIcons.back, size: 22),
        ),
        middle: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              rest.name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
            ),
            Text(
              widget.tableNumber != null ? 'Table ${widget.tableNumber}' : 'Counter Menu',
              style: TextStyle(fontSize: 11, color: secondaryLabel),
            ),
          ],
        ),
        trailing: ThemeCycleButton(controller: widget.themeController),
      ),
      child: Stack(
        children: [
          SafeArea(
            child: CustomScrollView(
              slivers: [
                CupertinoSliverRefreshControl(onRefresh: _load),
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 6),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // Status row
                        Row(
                          children: [
                            StatusPill(
                              label: rest.operationalStatus,
                              color: statusColor(rest.operationalStatus, context),
                            ),
                            const SizedBox(width: 8),
                            Icon(CupertinoIcons.time, size: 14, color: secondaryLabel),
                            const SizedBox(width: 4),
                            Text(
                              '~${bundle.settings.defaultPrepMinutes + (rest.operationalStatus == 'busy' ? rest.busyExtraPrepMinutes : 0)} min',
                              style: TextStyle(fontSize: 12.5, color: secondaryLabel),
                            ),
                            if (rest.city != null) ...[
                              const SizedBox(width: 8),
                              Text('· ${rest.city}', style: TextStyle(fontSize: 12.5, color: secondaryLabel)),
                            ],
                          ],
                        ),
                        if (!rest.orderingEnabled) ...[
                          const SizedBox(height: 10),
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: CupertinoColors.systemOrange.resolveFrom(context).withValues(alpha: 0.12),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Text(
                              rest.pauseReason ?? 'Ordering is temporarily paused.',
                              style: const TextStyle(fontSize: 13),
                            ),
                          ),
                        ],
                        if (bundle.activeCoupons.isNotEmpty) ...[
                          const SizedBox(height: 10),
                          SizedBox(
                            height: 30,
                            child: ListView.separated(
                              scrollDirection: Axis.horizontal,
                              itemCount: bundle.activeCoupons.length,
                              separatorBuilder: (_, _) => const SizedBox(width: 8),
                              itemBuilder: (_, idx) {
                                final cp = bundle.activeCoupons[idx];
                                final off = cp.discountType == 'percentage'
                                    ? '${cp.discountValue}% off'
                                    : '${formatBdt(cp.discountValue)} off';
                                return Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 10),
                                  decoration: BoxDecoration(
                                    color: primary.withValues(alpha: 0.12),
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  alignment: Alignment.center,
                                  child: Text(
                                    '${cp.code} · $off',
                                    style: TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                      color: primary,
                                    ),
                                  ),
                                );
                              },
                            ),
                          ),
                        ],
                        const SizedBox(height: 12),
                        CupertinoSearchTextField(
                          placeholder: 'Search dishes or dietary…',
                          onChanged: (v) => setState(() => _search = v),
                        ),
                        if (bundle.categories.length > 1) ...[
                          const SizedBox(height: 10),
                          SizedBox(
                            height: 34,
                            child: ListView(
                              scrollDirection: Axis.horizontal,
                              children: [
                                _CategoryChip(
                                  label: 'All',
                                  selected: _selectedCategoryId == null,
                                  onTap: () => setState(() => _selectedCategoryId = null),
                                ),
                                for (final cat in bundle.categories) ...[
                                  const SizedBox(width: 8),
                                  _CategoryChip(
                                    label: cat.name,
                                    selected: _selectedCategoryId == cat.id,
                                    onTap: () => setState(() => _selectedCategoryId = cat.id),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
                if (visibleCats.isEmpty)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.all(36),
                      child: Center(
                        child: Text(
                          'No matching dishes found.',
                          style: TextStyle(fontSize: 15, color: secondaryLabel),
                        ),
                      ),
                    ),
                  )
                else
                  for (final cat in visibleCats)
                    SliverToBoxAdapter(
                      child: CupertinoListSection.insetGrouped(
                        header: Text(cat.name.toUpperCase()),
                        children: [
                          for (final item in filteredItems.where((i) => i.categoryId == cat.id))
                            _buildDishRow(context, bundle, item),
                        ],
                      ),
                    ),
                SliverToBoxAdapter(
                  child: SizedBox(height: _bagCount > 0 ? 112 : 40),
                ),
              ],
            ),
          ),
          // Floating Bag Bar
          if (_bagCount > 0)
            Positioned(
              left: 16,
              right: 16,
              bottom: 14,
              child: SafeArea(
                top: false,
                child: GestureDetector(
                  onTap: _openCheckoutSheet,
                  child: Container(
                    height: 52,
                    padding: const EdgeInsets.symmetric(horizontal: 18),
                    decoration: BoxDecoration(
                      color: primary,
                      borderRadius: BorderRadius.circular(999),
                      boxShadow: [
                        BoxShadow(
                          color: CupertinoColors.black.withValues(alpha: 0.22),
                          blurRadius: 16,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: CupertinoColors.white.withValues(alpha: 0.22),
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                '$_bagCount',
                                style: const TextStyle(
                                  color: CupertinoColors.white,
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            const Text(
                              'View Bag',
                              style: TextStyle(
                                color: CupertinoColors.white,
                                fontSize: 15.5,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                        Row(
                          children: [
                            Text(
                              formatBdt(_bagSubtotal),
                              style: const TextStyle(
                                color: CupertinoColors.white,
                                fontSize: 15.5,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(width: 6),
                            const Icon(
                              CupertinoIcons.chevron_right,
                              color: CupertinoColors.white,
                              size: 16,
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildDishRow(BuildContext context, MenuBundle bundle, MenuItemModel item) {
    final primary = CupertinoTheme.of(context).primaryColor;
    final secondaryLabel = CupertinoColors.secondaryLabel.resolveFrom(context);
    final qty = _itemQty(item.id);
    final canOrder = bundle.restaurant.orderingEnabled && !item.isSoldOut;

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => _openItemSheet(item),
      child: Opacity(
        opacity: item.isSoldOut ? 0.55 : 1.0,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.name,
                      style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w600),
                    ),
                    if (item.description != null && item.description!.isNotEmpty) ...[
                      const SizedBox(height: 3),
                      Text(
                        item.description!,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 13, color: secondaryLabel, height: 1.3),
                      ),
                    ],
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 4,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(
                          formatBdt(item.pricePoisha),
                          style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700),
                        ),
                        if (item.spicyLevel > 0)
                          Text(
                            'Spicy ${item.spicyLevel}',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w500,
                              color: CupertinoColors.systemRed.resolveFrom(context),
                            ),
                          ),
                        if (item.isSoldOut)
                          StatusPill(
                            label: 'Sold Out',
                            color: CupertinoColors.systemRed.resolveFrom(context),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  if (item.imageUrl != null && item.imageUrl!.startsWith('http'))
                    ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: Image.network(
                        item.imageUrl!,
                        width: 68,
                        height: 68,
                        fit: BoxFit.cover,
                        errorBuilder: (_, _, _) => const SizedBox.shrink(),
                      ),
                    ),
                  if (canOrder) ...[
                    const SizedBox(height: 6),
                    if (qty > 0 && !item.hasOptions)
                      Container(
                        decoration: BoxDecoration(
                          color: primary,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            CupertinoButton(
                              padding: const EdgeInsets.all(6),
                              minimumSize: const Size(28, 28),
                              onPressed: () => _updateQty(CartEntry.makeKey(item.id, null, const []), -1),
                              child: const Icon(CupertinoIcons.minus, color: CupertinoColors.white, size: 14),
                            ),
                            Text(
                              '$qty',
                              style: const TextStyle(
                                color: CupertinoColors.white,
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            CupertinoButton(
                              padding: const EdgeInsets.all(6),
                              minimumSize: const Size(28, 28),
                              onPressed: () => _addToCart(item),
                              child: const Icon(CupertinoIcons.plus, color: CupertinoColors.white, size: 14),
                            ),
                          ],
                        ),
                      )
                    else
                      CupertinoButton(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                        minimumSize: const Size(44, 30),
                        color: primary.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(999),
                        onPressed: () {
                          if (item.hasOptions) {
                            _openItemSheet(item);
                          } else {
                            _addToCart(item);
                          }
                        },
                        child: Text(
                          qty > 0 ? 'Add ($qty)' : '+ Add',
                          style: TextStyle(
                            color: primary,
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                  ],
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildServiceTab(BuildContext context, MenuBundle bundle) {
    final hasTable = widget.tableId != null && widget.tableId!.isNotEmpty;
    final primary = CupertinoTheme.of(context).primaryColor;
    final secondaryLabel = CupertinoColors.secondaryLabel.resolveFrom(context);

    return CupertinoPageScaffold(
      navigationBar: CupertinoNavigationBar(
        middle: const Text('Table Service'),
        trailing: ThemeCycleButton(controller: widget.themeController),
      ),
      child: SafeArea(
        child: ListView(
          children: [
            if (_serviceNotice != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                child: Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: CupertinoColors.systemGreen.resolveFrom(context).withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Text(
                    _serviceNotice!,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: CupertinoColors.systemGreen.resolveFrom(context),
                    ),
                  ),
                ),
              ),
            if (!hasTable)
              Padding(
                padding: const EdgeInsets.all(24),
                child: Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: CupertinoColors.secondarySystemGroupedBackground.resolveFrom(context),
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: Text(
                    'Scan the QR code placed on your table to enable waiter, water, and bill requests.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 14.5, color: secondaryLabel),
                  ),
                ),
              )
            else
              CupertinoListSection.insetGrouped(
                header: Text('TABLE ${widget.tableNumber ?? ''}'),
                children: [
                  for (final svc in const [
                    ('call_waiter', 'Call Waiter', 'Request staff assistance at your table', CupertinoIcons.bell_fill),
                    ('water', 'Request Water', 'Fresh drinking water brought to you', CupertinoIcons.drop_fill),
                    ('bill', 'Request Bill', 'Ask staff to bring your check', CupertinoIcons.doc_text_fill),
                  ])
                    CupertinoListTile.notched(
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                      leading: Icon(svc.$4, color: primary),
                      title: Text(svc.$2, style: const TextStyle(fontWeight: FontWeight.w600)),
                      subtitle: Text(svc.$3),
                      trailing: _serviceBusy == svc.$1
                          ? const CupertinoActivityIndicator()
                          : const CupertinoListTileChevron(),
                      onTap: _serviceBusy == null ? () => _sendService(svc.$1) : null,
                    ),
                ],
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildOrdersTab(BuildContext context) {
    final secondaryLabel = CupertinoColors.secondaryLabel.resolveFrom(context);

    return CupertinoPageScaffold(
      navigationBar: const CupertinoNavigationBar(middle: Text('Your Orders')),
      child: SafeArea(
        child: ListView(
          children: [
            CupertinoListSection.insetGrouped(
              header: const Text('RECENT ON THIS DEVICE'),
              children: [
                if (_recentTokens.isEmpty)
                  Padding(
                    padding: const EdgeInsets.all(24),
                    child: Text(
                      'Orders you place will appear here for live status tracking.',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 14, color: secondaryLabel),
                    ),
                  )
                else
                  for (int i = 0; i < _recentTokens.length; i++)
                    CupertinoListTile.notched(
                      leading: const Icon(CupertinoIcons.ticket_fill),
                      title: Text(i == 0 ? 'Latest Order' : 'Order ${i + 1}'),
                      subtitle: Text(
                        'Token ${_recentTokens[i].substring(0, _recentTokens[i].length > 10 ? 10 : _recentTokens[i].length)}…',
                      ),
                      trailing: const CupertinoListTileChevron(),
                      onTap: () {
                        Navigator.of(context).push(
                          CupertinoPageRoute<void>(
                            builder: (_) => OrderTrackScreen(
                              api: widget.api,
                              themeController: widget.themeController,
                              orderToken: _recentTokens[i],
                            ),
                          ),
                        );
                      },
                    ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSettingsTab(BuildContext context, MenuBundle bundle) {
    return CupertinoPageScaffold(
      navigationBar: const CupertinoNavigationBar(middle: Text('Settings')),
      child: SafeArea(
        child: ListView(
          children: [
            CupertinoListSection.insetGrouped(
              header: const Text('APPEARANCE'),
              children: [
                Padding(
                  padding: const EdgeInsets.all(14),
                  child: ThemeSegmentedControl(controller: widget.themeController),
                ),
              ],
            ),
            CupertinoListSection.insetGrouped(
              header: const Text('CURRENT SESSION'),
              children: [
                CupertinoListTile(
                  title: const Text('Restaurant'),
                  additionalInfo: Text(bundle.restaurant.name),
                ),
                CupertinoListTile(
                  title: const Text('Table'),
                  additionalInfo: Text(widget.tableNumber ?? 'Counter'),
                ),
                CupertinoListTile.notched(
                  title: Text(
                    'Switch Restaurant',
                    style: TextStyle(color: CupertinoTheme.of(context).primaryColor),
                  ),
                  onTap: () => Navigator.of(context).pop(),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _CategoryChip extends StatelessWidget {
  const _CategoryChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final primary = CupertinoTheme.of(context).primaryColor;
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14),
        decoration: BoxDecoration(
          color: selected ? primary : CupertinoColors.tertiarySystemFill.resolveFrom(context),
          borderRadius: BorderRadius.circular(999),
        ),
        alignment: Alignment.center,
        child: Text(
          label,
          style: TextStyle(
            fontSize: 13,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
            color: selected ? CupertinoColors.white : CupertinoColors.label.resolveFrom(context),
          ),
        ),
      ),
    );
  }
}

class _ItemDetailSheet extends StatefulWidget {
  const _ItemDetailSheet({
    required this.item,
    required this.orderingEnabled,
    required this.onAdd,
  });

  final MenuItemModel item;
  final bool orderingEnabled;
  final void Function(MenuVariant? variant, List<MenuAddon> addons, String? note) onAdd;

  @override
  State<_ItemDetailSheet> createState() => _ItemDetailSheetState();
}

class _ItemDetailSheetState extends State<_ItemDetailSheet> {
  MenuVariant? _variant;
  final List<MenuAddon> _addons = [];
  final TextEditingController _noteCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    if (widget.item.variants.isNotEmpty) {
      _variant = widget.item.variants.firstWhere(
        (v) => v.isDefault,
        orElse: () => widget.item.variants.first,
      );
    }
  }

  @override
  void dispose() {
    _noteCtrl.dispose();
    super.dispose();
  }

  int get _unitPrice =>
      widget.item.pricePoisha +
      (_variant?.priceDeltaPoisha ?? 0) +
      _addons.fold<int>(0, (s, a) => s + a.pricePoisha);

  @override
  Widget build(BuildContext context) {
    final bg = CupertinoColors.systemGroupedBackground.resolveFrom(context);
    final cell = CupertinoColors.secondarySystemGroupedBackground.resolveFrom(context);
    final secondary = CupertinoColors.secondaryLabel.resolveFrom(context);
    final canOrder = widget.orderingEnabled && !widget.item.isSoldOut;

    return Container(
      constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.88),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const SizedBox(height: 8),
            Container(
              width: 36,
              height: 5,
              decoration: BoxDecoration(
                color: CupertinoColors.systemGrey3.resolveFrom(context),
                borderRadius: BorderRadius.circular(999),
              ),
            ),
            Flexible(
              child: ListView(
                padding: const EdgeInsets.all(18),
                shrinkWrap: true,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Text(
                          widget.item.name,
                          style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w700),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Text(
                        formatBdt(widget.item.pricePoisha),
                        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                      ),
                    ],
                  ),
                  if (widget.item.description != null) ...[
                    const SizedBox(height: 6),
                    Text(widget.item.description!, style: TextStyle(fontSize: 14, color: secondary)),
                  ],
                  if (widget.item.variants.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    CupertinoListSection.insetGrouped(
                      margin: EdgeInsets.zero,
                      header: const Text('CHOOSE OPTION'),
                      children: [
                        for (final v in widget.item.variants)
                          CupertinoListTile(
                            title: Text(v.name),
                            additionalInfo: Text(
                              v.priceDeltaPoisha == 0 ? 'Included' : '+${formatBdt(v.priceDeltaPoisha)}',
                            ),
                            leading: Icon(
                              _variant?.id == v.id
                                  ? CupertinoIcons.checkmark_circle_fill
                                  : CupertinoIcons.circle,
                              color: CupertinoTheme.of(context).primaryColor,
                            ),
                            onTap: () => setState(() => _variant = v),
                          ),
                      ],
                    ),
                  ],
                  if (widget.item.addons.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    CupertinoListSection.insetGrouped(
                      margin: EdgeInsets.zero,
                      header: const Text('ADD-ONS'),
                      children: [
                        for (final a in widget.item.addons)
                          CupertinoListTile(
                            title: Text(a.name),
                            additionalInfo: Text('+${formatBdt(a.pricePoisha)}'),
                            leading: Icon(
                              _addons.any((x) => x.id == a.id)
                                  ? CupertinoIcons.checkmark_square_fill
                                  : CupertinoIcons.square,
                              color: CupertinoTheme.of(context).primaryColor,
                            ),
                            onTap: () => setState(() {
                              if (_addons.any((x) => x.id == a.id)) {
                                _addons.removeWhere((x) => x.id == a.id);
                              } else {
                                _addons.add(a);
                              }
                            }),
                          ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 18),
                  CupertinoTextField(
                    controller: _noteCtrl,
                    placeholder: 'Kitchen note (optional)',
                    padding: const EdgeInsets.all(13),
                    decoration: BoxDecoration(
                      color: cell,
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 6, 18, 16),
              child: SizedBox(
                width: double.infinity,
                child: CupertinoButton.filled(
                  borderRadius: BorderRadius.circular(14),
                  onPressed: !canOrder
                      ? null
                      : () {
                          widget.onAdd(_variant, List.of(_addons), _noteCtrl.text.trim());
                          Navigator.of(context).pop();
                        },
                  child: Text(
                    widget.item.isSoldOut
                        ? 'Sold Out'
                        : !widget.orderingEnabled
                            ? 'Ordering Paused'
                            : 'Add to Bag · ${formatBdt(_unitPrice)}',
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CheckoutSheet extends StatefulWidget {
  const _CheckoutSheet({
    required this.api,
    required this.bundle,
    required this.tableId,
    required this.tableNumber,
    required this.cart,
    required this.onUpdateQty,
    required this.onPlaced,
  });

  final QrDineApiClient api;
  final MenuBundle bundle;
  final String? tableId;
  final String? tableNumber;
  final List<CartEntry> cart;
  final void Function(String key, int delta) onUpdateQty;
  final Future<void> Function(String token) onPlaced;

  @override
  State<_CheckoutSheet> createState() => _CheckoutSheetState();
}

class _CheckoutSheetState extends State<_CheckoutSheet> {
  late String _paymentMethod;
  final TextEditingController _nameCtrl = TextEditingController();
  final TextEditingController _phoneCtrl = TextEditingController();
  final TextEditingController _couponCtrl = TextEditingController();
  final TextEditingController _notesCtrl = TextEditingController();
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final s = widget.bundle.settings;
    _paymentMethod = s.allowCashPayment
        ? 'cash'
        : s.allowPayAfterMeal
            ? 'pay_after_meal'
            : 'online';
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    _couponCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (widget.cart.isEmpty) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final token = await widget.api.placeOrder(
        restaurantId: widget.bundle.restaurant.id,
        tableId: widget.tableId,
        paymentMethod: _paymentMethod,
        cart: widget.cart,
        customerName: _nameCtrl.text,
        customerPhone: _phoneCtrl.text,
        notes: _notesCtrl.text,
        couponCode: _couponCtrl.text,
      );
      await widget.onPlaced(token);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _submitting = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.bundle.settings;
    final subtotal = widget.cart.fold<int>(0, (sum, c) => sum + c.lineTotalPoisha);
    final tax = s.taxInclusive ? 0 : ((subtotal * s.taxRateBps) / 10000).round();
    final service = ((subtotal * s.serviceChargeBps) / 10000).round();
    final total = subtotal + tax + service;
    final bg = CupertinoColors.systemGroupedBackground.resolveFrom(context);
    final cell = CupertinoColors.secondarySystemGroupedBackground.resolveFrom(context);

    final methods = <(String, String)>[
      if (s.allowCashPayment) ('cash', 'Cash at Counter'),
      if (s.allowPayAfterMeal) ('pay_after_meal', 'Pay After Meal'),
      if (s.allowOnlinePayment) ('online', 'Online Payment'),
    ];

    return Container(
      constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.92),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: SafeArea(
        top: false,
        child: Column(
          children: [
            const SizedBox(height: 8),
            Container(
              width: 36,
              height: 5,
              decoration: BoxDecoration(
                color: CupertinoColors.systemGrey3.resolveFrom(context),
                borderRadius: BorderRadius.circular(999),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 12, 12, 8),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    widget.tableNumber != null ? 'Your Bag · Table ${widget.tableNumber}' : 'Your Bag',
                    style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                  ),
                  CupertinoButton(
                    padding: EdgeInsets.zero,
                    onPressed: () => Navigator.of(context).pop(),
                    child: const Icon(CupertinoIcons.xmark_circle_fill, size: 24),
                  ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
                children: [
                  if (_error != null) ...[
                    Container(
                      padding: const EdgeInsets.all(12),
                      margin: const EdgeInsets.only(bottom: 12),
                      decoration: BoxDecoration(
                        color: CupertinoColors.systemRed.resolveFrom(context).withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        _error!,
                        style: TextStyle(color: CupertinoColors.systemRed.resolveFrom(context), fontSize: 13),
                      ),
                    ),
                  ],
                  CupertinoListSection.insetGrouped(
                    margin: EdgeInsets.zero,
                    children: [
                      for (final ci in widget.cart)
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(ci.item.name, style: const TextStyle(fontWeight: FontWeight.w600)),
                                    Text(formatBdt(ci.lineTotalPoisha), style: const TextStyle(fontSize: 13)),
                                  ],
                                ),
                              ),
                              Row(
                                children: [
                                  CupertinoButton(
                                    padding: const EdgeInsets.all(6),
                                    minimumSize: const Size(30, 30),
                                    onPressed: () => setState(() => widget.onUpdateQty(ci.key, -1)),
                                    child: const Icon(CupertinoIcons.minus_circle, size: 22),
                                  ),
                                  Text('${ci.quantity}', style: const TextStyle(fontWeight: FontWeight.w700)),
                                  CupertinoButton(
                                    padding: const EdgeInsets.all(6),
                                    minimumSize: const Size(30, 30),
                                    onPressed: () => setState(() => widget.onUpdateQty(ci.key, 1)),
                                    child: const Icon(CupertinoIcons.plus_circle_fill, size: 22),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  CupertinoListSection.insetGrouped(
                    margin: EdgeInsets.zero,
                    header: const Text('PAYMENT METHOD'),
                    children: [
                      for (final m in methods)
                        CupertinoListTile(
                          title: Text(m.$2),
                          leading: Icon(
                            _paymentMethod == m.$1
                                ? CupertinoIcons.checkmark_circle_fill
                                : CupertinoIcons.circle,
                            color: CupertinoTheme.of(context).primaryColor,
                          ),
                          onTap: () => setState(() => _paymentMethod = m.$1),
                        ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  CupertinoTextField(
                    controller: _couponCtrl,
                    placeholder: 'Promo code (optional)',
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(color: cell, borderRadius: BorderRadius.circular(12)),
                  ),
                  const SizedBox(height: 10),
                  CupertinoTextField(
                    controller: _nameCtrl,
                    placeholder: 'Your name (optional)',
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(color: cell, borderRadius: BorderRadius.circular(12)),
                  ),
                  const SizedBox(height: 10),
                  CupertinoTextField(
                    controller: _phoneCtrl,
                    keyboardType: TextInputType.phone,
                    placeholder: 'Phone number (optional)',
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(color: cell, borderRadius: BorderRadius.circular(12)),
                  ),
                  const SizedBox(height: 10),
                  CupertinoTextField(
                    controller: _notesCtrl,
                    placeholder: 'Order note for kitchen (optional)',
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(color: cell, borderRadius: BorderRadius.circular(12)),
                  ),
                  const SizedBox(height: 16),
                  CupertinoListSection.insetGrouped(
                    margin: EdgeInsets.zero,
                    children: [
                      CupertinoListTile(title: const Text('Subtotal'), additionalInfo: Text(formatBdt(subtotal))),
                      if (tax > 0) CupertinoListTile(title: const Text('VAT'), additionalInfo: Text(formatBdt(tax))),
                      if (service > 0)
                        CupertinoListTile(title: const Text('Service Charge'), additionalInfo: Text(formatBdt(service))),
                      CupertinoListTile(
                        title: const Text('Estimated Total', style: TextStyle(fontWeight: FontWeight.w700)),
                        additionalInfo: Text(
                          formatBdt(total),
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 6, 16, 16),
              child: SizedBox(
                width: double.infinity,
                child: CupertinoButton.filled(
                  borderRadius: BorderRadius.circular(14),
                  onPressed: _submitting ? null : _submit,
                  child: _submitting
                      ? const CupertinoActivityIndicator(color: CupertinoColors.white)
                      : Text(
                          'Place Order · ${formatBdt(total)}',
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                        ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
