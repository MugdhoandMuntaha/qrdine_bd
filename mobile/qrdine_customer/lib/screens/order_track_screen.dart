import 'dart:async';

import 'package:cupertino_ui/cupertino_ui.dart';

import '../data/api_client.dart';
import '../data/models.dart';
import '../theme/apple_theme.dart';

class OrderTrackScreen extends StatefulWidget {
  const OrderTrackScreen({
    super.key,
    required this.api,
    required this.themeController,
    required this.orderToken,
  });

  final QrDineApiClient api;
  final ThemeController themeController;
  final String orderToken;

  @override
  State<OrderTrackScreen> createState() => _OrderTrackScreenState();
}

class _OrderTrackScreenState extends State<OrderTrackScreen> {
  static const List<(String, IconData)> _steps = [
    ('Placed', CupertinoIcons.checkmark_alt),
    ('Accepted', CupertinoIcons.hand_thumbsup_fill),
    ('Preparing', CupertinoIcons.flame_fill),
    ('Ready', CupertinoIcons.bag_fill),
    ('Done', CupertinoIcons.checkmark_seal_fill),
  ];

  static const Map<String, int> _stepMap = {
    'submitted': 0,
    'awaiting_verification': 0,
    'accepted': 1,
    'preparing': 2,
    'delayed': 2,
    'ready': 3,
    'collected': 4,
    'completed': 4,
  };

  OrderDetail? _order;
  bool _loading = true;
  String? _error;
  String? _actionMsg;
  bool _busy = false;
  Timer? _pollTimer;

  @override
  void initState() {
    super.initState();
    _fetch();
    _pollTimer = Timer.periodic(const Duration(seconds: 8), (_) => _fetch(silent: true));
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    super.dispose();
  }

  Future<void> _fetch({bool silent = false}) async {
    if (!silent) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final order = await widget.api.fetchOrder(widget.orderToken);
      if (!mounted) return;
      setState(() {
        _order = order;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      if (!silent) {
        setState(() {
          _error = e.toString();
          _loading = false;
        });
      }
    }
  }

  Future<void> _ping() async {
    setState(() {
      _busy = true;
      _actionMsg = null;
    });
    try {
      await widget.api.pingOrder(widget.orderToken);
      if (!mounted) return;
      setState(() => _actionMsg = 'Kitchen notified for an update.');
      await _fetch(silent: true);
    } catch (e) {
      if (!mounted) return;
      setState(() => _actionMsg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _confirmCancel() async {
    final confirmed = await showCupertinoDialog<bool>(
      context: context,
      builder: (ctx) => CupertinoAlertDialog(
        title: const Text('Cancel Order?'),
        content: const Text('This cannot be undone once the kitchen removes your ticket.'),
        actions: [
          CupertinoDialogAction(
            isDefaultAction: true,
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Keep Order'),
          ),
          CupertinoDialogAction(
            isDestructiveAction: true,
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Cancel Order'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    setState(() {
      _busy = true;
      _actionMsg = null;
    });
    try {
      await widget.api.cancelOrder(widget.orderToken);
      if (!mounted) return;
      setState(() => _actionMsg = 'Order cancelled.');
      await _fetch(silent: true);
    } catch (e) {
      if (!mounted) return;
      setState(() => _actionMsg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _openFeedbackSheet() {
    final order = _order;
    if (order == null) return;
    showCupertinoModalPopup<void>(
      context: context,
      builder: (_) => _FeedbackSheet(
        api: widget.api,
        restaurantId: order.restaurantId,
        orderToken: widget.orderToken,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final primary = CupertinoTheme.of(context).primaryColor;
    final secondary = CupertinoColors.secondaryLabel.resolveFrom(context);
    final cell = CupertinoColors.secondarySystemGroupedBackground.resolveFrom(context);

    if (_loading) {
      return const CupertinoPageScaffold(
        navigationBar: CupertinoNavigationBar(middle: Text('Order Status')),
        child: Center(child: CupertinoActivityIndicator(radius: 14)),
      );
    }

    if (_error != null || _order == null) {
      return CupertinoPageScaffold(
        navigationBar: const CupertinoNavigationBar(middle: Text('Order Status')),
        child: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Text('Tracking Link Invalid', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 6),
                  Text(_error ?? 'Order not found', textAlign: TextAlign.center, style: TextStyle(color: secondary)),
                  const SizedBox(height: 16),
                  CupertinoButton.filled(onPressed: _fetch, child: const Text('Retry')),
                ],
              ),
            ),
          ),
        ),
      );
    }

    final order = _order!;
    final currentIdx = _stepMap[order.status] ?? 0;

    return CupertinoPageScaffold(
      navigationBar: CupertinoNavigationBar(
        middle: Text('#${order.tokenNumber}'),
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            ThemeCycleButton(controller: widget.themeController),
            CupertinoButton(
              padding: const EdgeInsets.all(6),
              minimumSize: const Size(34, 34),
              onPressed: () => _fetch(silent: false),
              child: const Icon(CupertinoIcons.refresh, size: 19),
            ),
          ],
        ),
      ),
      child: SafeArea(
        child: ListView(
          padding: const EdgeInsets.only(bottom: 32),
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: cell,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(
                    color: CupertinoColors.separator.resolveFrom(context),
                    width: 0.5,
                  ),
                ),
                child: Column(
                  children: [
                    Text(order.restaurantName, style: TextStyle(fontSize: 14, color: secondary)),
                    const SizedBox(height: 4),
                    Text(
                      '#${order.tokenNumber}',
                      style: const TextStyle(fontSize: 38, fontWeight: FontWeight.w700, letterSpacing: -1),
                    ),
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      alignment: WrapAlignment.center,
                      children: [
                        StatusPill(label: order.status, color: statusColor(order.status, context)),
                        StatusPill(
                          label: '${order.paymentMethod} · ${order.paymentStatus}',
                          color: statusColor(order.paymentStatus, context),
                        ),
                      ],
                    ),
                    if (!order.isTerminalFail) ...[
                      const SizedBox(height: 22),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          for (int i = 0; i < _steps.length; i++)
                            Column(
                              children: [
                                Container(
                                  width: 34,
                                  height: 34,
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    color: i <= currentIdx
                                        ? primary
                                        : CupertinoColors.tertiarySystemFill.resolveFrom(context),
                                  ),
                                  child: Icon(
                                    _steps[i].$2,
                                    size: 16,
                                    color: i <= currentIdx ? CupertinoColors.white : secondary,
                                  ),
                                ),
                                const SizedBox(height: 5),
                                Text(
                                  _steps[i].$1,
                                  style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: i <= currentIdx ? FontWeight.w600 : FontWeight.w400,
                                    color: i <= currentIdx
                                        ? CupertinoColors.label.resolveFrom(context)
                                        : secondary,
                                  ),
                                ),
                              ],
                            ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ),
            if (_actionMsg != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                child: Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: primary.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(_actionMsg!, style: TextStyle(fontSize: 13.5, color: primary, fontWeight: FontWeight.w600)),
                ),
              ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Column(
                children: [
                  SizedBox(
                    width: double.infinity,
                    child: CupertinoButton.filled(
                      borderRadius: BorderRadius.circular(14),
                      onPressed: _openFeedbackSheet,
                      child: const Text('Rate or Report Issue'),
                    ),
                  ),
                  if (order.canPing) ...[
                    const SizedBox(height: 8),
                    SizedBox(
                      width: double.infinity,
                      child: CupertinoButton(
                        color: CupertinoColors.tertiarySystemFill.resolveFrom(context),
                        borderRadius: BorderRadius.circular(14),
                        onPressed: _busy ? null : _ping,
                        child: Text(
                          'Ask Kitchen for Update',
                          style: TextStyle(color: CupertinoColors.label.resolveFrom(context), fontWeight: FontWeight.w600),
                        ),
                      ),
                    ),
                  ],
                  if (order.canCancel) ...[
                    const SizedBox(height: 4),
                    CupertinoButton(
                      onPressed: _busy ? null : _confirmCancel,
                      child: Text(
                        'Cancel Order',
                        style: TextStyle(color: CupertinoColors.systemRed.resolveFrom(context)),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            CupertinoListSection.insetGrouped(
              header: const Text('ORDER SUMMARY'),
              children: [
                for (final it in order.items)
                  CupertinoListTile(
                    title: Text('${it.quantity}× ${it.name}'),
                    subtitle: it.variantName != null ? Text(it.variantName!) : null,
                    additionalInfo: Text(formatBdt(it.lineTotalPoisha)),
                  ),
                CupertinoListTile(
                  title: const Text('Subtotal'),
                  additionalInfo: Text(formatBdt(order.subtotalPoisha)),
                ),
                if (order.discountPoisha > 0)
                  CupertinoListTile(
                    title: const Text('Discount'),
                    additionalInfo: Text('-${formatBdt(order.discountPoisha)}'),
                  ),
                if (order.taxPoisha > 0)
                  CupertinoListTile(
                    title: const Text('VAT'),
                    additionalInfo: Text(formatBdt(order.taxPoisha)),
                  ),
                if (order.serviceChargePoisha > 0)
                  CupertinoListTile(
                    title: const Text('Service Charge'),
                    additionalInfo: Text(formatBdt(order.serviceChargePoisha)),
                  ),
                CupertinoListTile(
                  title: const Text('Total', style: TextStyle(fontWeight: FontWeight.w700)),
                  additionalInfo: Text(
                    formatBdt(order.totalPoisha),
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ],
            ),
            if (order.notifications.isNotEmpty)
              CupertinoListSection.insetGrouped(
                header: const Text('UPDATES'),
                children: [
                  for (final n in order.notifications)
                    CupertinoListTile(
                      title: Text(n.title, style: const TextStyle(fontWeight: FontWeight.w600)),
                      subtitle: Text(n.body),
                    ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class _FeedbackSheet extends StatefulWidget {
  const _FeedbackSheet({
    required this.api,
    required this.restaurantId,
    required this.orderToken,
  });

  final QrDineApiClient api;
  final String restaurantId;
  final String orderToken;

  @override
  State<_FeedbackSheet> createState() => _FeedbackSheetState();
}

class _FeedbackSheetState extends State<_FeedbackSheet> {
  String _mode = 'feedback';
  int _rating = 5;
  final TextEditingController _commentCtrl = TextEditingController();
  bool _submitting = false;
  bool _done = false;
  String? _error;

  @override
  void dispose() {
    _commentCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_commentCtrl.text.trim().length < 3) {
      setState(() => _error = 'Please write a short comment.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await widget.api.submitFeedback(
        mode: _mode,
        restaurantId: widget.restaurantId,
        orderAccessToken: widget.orderToken,
        foodRating: _mode == 'feedback' ? _rating : null,
        category: 'other',
        comment: _commentCtrl.text,
      );
      if (!mounted) return;
      setState(() => _done = true);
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
    final bg = CupertinoColors.systemGroupedBackground.resolveFrom(context);
    final cell = CupertinoColors.secondarySystemGroupedBackground.resolveFrom(context);

    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: SafeArea(
        top: false,
        child: _done
            ? Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    CupertinoIcons.checkmark_circle_fill,
                    color: CupertinoColors.systemGreen.resolveFrom(context),
                    size: 46,
                  ),
                  const SizedBox(height: 10),
                  const Text('Thank You!', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 6),
                  const Text('Your feedback has been sent to the restaurant.'),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: CupertinoButton.filled(
                      onPressed: () => Navigator.of(context).pop(),
                      child: const Text('Done'),
                    ),
                  ),
                ],
              )
            : Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 36,
                    height: 5,
                    decoration: BoxDecoration(
                      color: CupertinoColors.systemGrey3.resolveFrom(context),
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                  const SizedBox(height: 14),
                  const Text('Feedback & Support', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 14),
                  SizedBox(
                    width: double.infinity,
                    child: CupertinoSlidingSegmentedControl<String>(
                      groupValue: _mode,
                      onValueChanged: (v) {
                        if (v != null) setState(() => _mode = v);
                      },
                      children: const {
                        'feedback': Padding(padding: EdgeInsets.all(6), child: Text('Rate Order')),
                        'complaint': Padding(padding: EdgeInsets.all(6), child: Text('Report Issue')),
                      },
                    ),
                  ),
                  const SizedBox(height: 14),
                  if (_mode == 'feedback')
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        for (int i = 1; i <= 5; i++)
                          CupertinoButton(
                            padding: const EdgeInsets.symmetric(horizontal: 6),
                            onPressed: () => setState(() => _rating = i),
                            child: Icon(
                              i <= _rating ? CupertinoIcons.star_fill : CupertinoIcons.star,
                              color: CupertinoColors.systemYellow.resolveFrom(context),
                              size: 30,
                            ),
                          ),
                      ],
                    ),
                  const SizedBox(height: 10),
                  CupertinoTextField(
                    controller: _commentCtrl,
                    maxLines: 3,
                    placeholder: _mode == 'feedback'
                        ? 'What did you enjoy?'
                        : 'Tell staff what went wrong…',
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(color: cell, borderRadius: BorderRadius.circular(12)),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 8),
                    Text(_error!, style: TextStyle(color: CupertinoColors.systemRed.resolveFrom(context), fontSize: 13)),
                  ],
                  const SizedBox(height: 14),
                  SizedBox(
                    width: double.infinity,
                    child: CupertinoButton.filled(
                      onPressed: _submitting ? null : _submit,
                      child: _submitting
                          ? const CupertinoActivityIndicator(color: CupertinoColors.white)
                          : const Text('Submit'),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}
