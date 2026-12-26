class RestaurantSummary {
  const RestaurantSummary({
    required this.id,
    required this.slug,
    required this.name,
    required this.city,
    required this.operationalStatus,
    required this.onboardingStatus,
  });

  final String id;
  final String slug;
  final String name;
  final String? city;
  final String operationalStatus;
  final String onboardingStatus;

  factory RestaurantSummary.fromJson(Map<String, dynamic> json) {
    return RestaurantSummary(
      id: json['id']?.toString() ?? '',
      slug: json['slug']?.toString() ?? '',
      name: json['name']?.toString() ?? 'Restaurant',
      city: json['city']?.toString(),
      operationalStatus: json['operational_status']?.toString() ?? 'open',
      onboardingStatus: json['onboarding_status']?.toString() ?? 'approved',
    );
  }
}

class QrResolution {
  const QrResolution({
    required this.valid,
    this.restaurantSlug,
    this.restaurantName,
    this.tableId,
    this.tableNumber,
    this.qrType,
    this.message,
  });

  final bool valid;
  final String? restaurantSlug;
  final String? restaurantName;
  final String? tableId;
  final String? tableNumber;
  final String? qrType;
  final String? message;

  factory QrResolution.fromJson(Map<String, dynamic> json) {
    return QrResolution(
      valid: json['valid'] == true,
      restaurantSlug: json['restaurantSlug']?.toString(),
      restaurantName: json['restaurantName']?.toString(),
      tableId: json['tableId']?.toString(),
      tableNumber: json['tableNumber']?.toString(),
      qrType: json['qrType']?.toString(),
      message: json['message']?.toString(),
    );
  }
}

class RestaurantInfo {
  const RestaurantInfo({
    required this.id,
    required this.slug,
    required this.name,
    this.address,
    this.city,
    this.phone,
    required this.operationalStatus,
    this.pauseReason,
    this.busyExtraPrepMinutes = 0,
    required this.orderingEnabled,
    this.logoUrl,
    this.bannerUrl,
  });

  final String id;
  final String slug;
  final String name;
  final String? address;
  final String? city;
  final String? phone;
  final String operationalStatus;
  final String? pauseReason;
  final int busyExtraPrepMinutes;
  final bool orderingEnabled;
  final String? logoUrl;
  final String? bannerUrl;

  factory RestaurantInfo.fromJson(Map<String, dynamic> json) {
    return RestaurantInfo(
      id: json['id']?.toString() ?? '',
      slug: json['slug']?.toString() ?? '',
      name: json['name']?.toString() ?? 'Restaurant',
      address: json['address']?.toString(),
      city: json['city']?.toString(),
      phone: json['phone']?.toString(),
      operationalStatus: json['operational_status']?.toString() ?? 'open',
      pauseReason: json['pause_reason']?.toString(),
      busyExtraPrepMinutes: _toInt(json['busy_extra_prep_minutes']),
      orderingEnabled: json['orderingEnabled'] != false,
      logoUrl: json['logo_url']?.toString(),
      bannerUrl: json['banner_url']?.toString(),
    );
  }
}

class RestaurantSettings {
  const RestaurantSettings({
    this.taxRateBps = 0,
    this.taxInclusive = false,
    this.serviceChargeBps = 0,
    this.allowCashPayment = true,
    this.allowOnlinePayment = false,
    this.allowPayAfterMeal = true,
    this.defaultPrepMinutes = 15,
  });

  final int taxRateBps;
  final bool taxInclusive;
  final int serviceChargeBps;
  final bool allowCashPayment;
  final bool allowOnlinePayment;
  final bool allowPayAfterMeal;
  final int defaultPrepMinutes;

  factory RestaurantSettings.fromJson(Map<String, dynamic> json) {
    return RestaurantSettings(
      taxRateBps: _toInt(json['tax_rate_bps']),
      taxInclusive: json['tax_inclusive'] == true,
      serviceChargeBps: _toInt(json['service_charge_bps']),
      allowCashPayment: json['allow_cash_payment'] != false,
      allowOnlinePayment: json['allow_online_payment'] == true,
      allowPayAfterMeal: json['allow_pay_after_meal'] != false,
      defaultPrepMinutes: _toInt(json['default_prep_minutes'], fallback: 15),
    );
  }
}

class MenuCategory {
  const MenuCategory({
    required this.id,
    required this.name,
    this.description,
    this.sortOrder = 0,
  });

  final String id;
  final String name;
  final String? description;
  final int sortOrder;

  factory MenuCategory.fromJson(Map<String, dynamic> json) {
    return MenuCategory(
      id: json['id']?.toString() ?? '',
      name: json['name']?.toString() ?? 'Category',
      description: json['description']?.toString(),
      sortOrder: _toInt(json['sort_order']),
    );
  }
}

class MenuVariant {
  const MenuVariant({
    required this.id,
    required this.name,
    required this.priceDeltaPoisha,
    this.isDefault = false,
  });

  final String id;
  final String name;
  final int priceDeltaPoisha;
  final bool isDefault;

  factory MenuVariant.fromJson(Map<String, dynamic> json) {
    return MenuVariant(
      id: json['id']?.toString() ?? '',
      name: json['name']?.toString() ?? '',
      priceDeltaPoisha: _toInt(json['price_delta_poisha']),
      isDefault: json['is_default'] == true,
    );
  }
}

class MenuAddon {
  const MenuAddon({
    required this.id,
    required this.name,
    required this.pricePoisha,
  });

  final String id;
  final String name;
  final int pricePoisha;

  factory MenuAddon.fromJson(Map<String, dynamic> json) {
    return MenuAddon(
      id: json['id']?.toString() ?? '',
      name: json['name']?.toString() ?? '',
      pricePoisha: _toInt(json['price_poisha']),
    );
  }
}

class MenuItemModel {
  const MenuItemModel({
    required this.id,
    required this.categoryId,
    required this.name,
    this.description,
    required this.pricePoisha,
    this.imageUrl,
    required this.availabilityStatus,
    this.preparationMinutes = 15,
    this.dietaryLabels = const [],
    this.allergens = const [],
    this.spicyLevel = 0,
    this.variants = const [],
    this.addons = const [],
  });

  final String id;
  final String categoryId;
  final String name;
  final String? description;
  final int pricePoisha;
  final String? imageUrl;
  final String availabilityStatus;
  final int preparationMinutes;
  final List<String> dietaryLabels;
  final List<String> allergens;
  final int spicyLevel;
  final List<MenuVariant> variants;
  final List<MenuAddon> addons;

  bool get isSoldOut =>
      availabilityStatus == 'sold_out' || availabilityStatus == 'temporarily_unavailable';

  bool get hasOptions => variants.isNotEmpty || addons.isNotEmpty;

  factory MenuItemModel.fromJson(Map<String, dynamic> json) {
    return MenuItemModel(
      id: json['id']?.toString() ?? '',
      categoryId: json['category_id']?.toString() ?? '',
      name: json['name']?.toString() ?? '',
      description: json['description']?.toString(),
      pricePoisha: _toInt(json['price_poisha']),
      imageUrl: json['image_url']?.toString(),
      availabilityStatus: json['availability_status']?.toString() ?? 'in_stock',
      preparationMinutes: _toInt(json['preparation_minutes'], fallback: 15),
      dietaryLabels: _toStringList(json['dietary_labels']),
      allergens: _toStringList(json['allergens']),
      spicyLevel: _toInt(json['spicy_level']),
      variants: (json['variants'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(MenuVariant.fromJson)
          .toList(),
      addons: (json['addons'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(MenuAddon.fromJson)
          .toList(),
    );
  }
}

class ActiveCoupon {
  const ActiveCoupon({
    required this.code,
    required this.title,
    required this.discountType,
    required this.discountValue,
    required this.minOrderPoisha,
  });

  final String code;
  final String title;
  final String discountType;
  final int discountValue;
  final int minOrderPoisha;

  factory ActiveCoupon.fromJson(Map<String, dynamic> json) {
    return ActiveCoupon(
      code: json['code']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      discountType: json['discount_type']?.toString() ?? 'percentage',
      discountValue: _toInt(json['discount_value']),
      minOrderPoisha: _toInt(json['min_order_poisha']),
    );
  }
}

class MenuBundle {
  const MenuBundle({
    required this.restaurant,
    required this.settings,
    required this.categories,
    required this.items,
    required this.activeCoupons,
  });

  final RestaurantInfo restaurant;
  final RestaurantSettings settings;
  final List<MenuCategory> categories;
  final List<MenuItemModel> items;
  final List<ActiveCoupon> activeCoupons;
}

class CartEntry {
  const CartEntry({
    required this.key,
    required this.item,
    this.variant,
    this.addons = const [],
    required this.quantity,
    this.note,
  });

  final String key;
  final MenuItemModel item;
  final MenuVariant? variant;
  final List<MenuAddon> addons;
  final int quantity;
  final String? note;

  int get unitPricePoisha {
    final addonsSum = addons.fold<int>(0, (sum, a) => sum + a.pricePoisha);
    return item.pricePoisha + (variant?.priceDeltaPoisha ?? 0) + addonsSum;
  }

  int get lineTotalPoisha => unitPricePoisha * quantity;

  CartEntry copyWith({int? quantity}) {
    return CartEntry(
      key: key,
      item: item,
      variant: variant,
      addons: addons,
      quantity: quantity ?? this.quantity,
      note: note,
    );
  }

  static String makeKey(String itemId, String? variantId, List<String> addonIds) {
    final sorted = List<String>.from(addonIds)..sort();
    return [itemId, variantId ?? '', ...sorted].join('|');
  }
}

class OrderLineItem {
  const OrderLineItem({
    required this.id,
    required this.name,
    this.variantName,
    required this.quantity,
    required this.lineTotalPoisha,
    this.specialInstructions,
  });

  final String id;
  final String name;
  final String? variantName;
  final int quantity;
  final int lineTotalPoisha;
  final String? specialInstructions;

  factory OrderLineItem.fromJson(Map<String, dynamic> json) {
    return OrderLineItem(
      id: json['id']?.toString() ?? '',
      name: json['item_name_snapshot']?.toString() ?? '',
      variantName: json['variant_name_snapshot']?.toString(),
      quantity: _toInt(json['quantity'], fallback: 1),
      lineTotalPoisha: _toInt(json['line_total_poisha']),
      specialInstructions: json['special_instructions']?.toString(),
    );
  }
}

class OrderNotificationItem {
  const OrderNotificationItem({
    required this.id,
    required this.title,
    required this.body,
    required this.createdAt,
  });

  final String id;
  final String title;
  final String body;
  final String createdAt;

  factory OrderNotificationItem.fromJson(Map<String, dynamic> json) {
    return OrderNotificationItem(
      id: json['id']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      body: json['body']?.toString() ?? '',
      createdAt: json['created_at']?.toString() ?? '',
    );
  }
}

class OrderDetail {
  const OrderDetail({
    required this.id,
    required this.restaurantId,
    required this.restaurantName,
    required this.restaurantSlug,
    required this.tokenNumber,
    required this.status,
    required this.paymentStatus,
    required this.paymentMethod,
    required this.subtotalPoisha,
    required this.discountPoisha,
    required this.taxPoisha,
    required this.serviceChargePoisha,
    required this.totalPoisha,
    this.estimatedReadyAt,
    this.cancellationReason,
    this.tableNumber,
    this.items = const [],
    this.notifications = const [],
  });

  final String id;
  final String restaurantId;
  final String restaurantName;
  final String restaurantSlug;
  final String tokenNumber;
  final String status;
  final String paymentStatus;
  final String paymentMethod;
  final int subtotalPoisha;
  final int discountPoisha;
  final int taxPoisha;
  final int serviceChargePoisha;
  final int totalPoisha;
  final String? estimatedReadyAt;
  final String? cancellationReason;
  final String? tableNumber;
  final List<OrderLineItem> items;
  final List<OrderNotificationItem> notifications;

  bool get isTerminalFail => status == 'cancelled' || status == 'rejected';
  bool get canCancel =>
      status == 'submitted' || status == 'awaiting_verification' || status == 'accepted';
  bool get canPing =>
      status == 'accepted' || status == 'preparing' || status == 'delayed';

  factory OrderDetail.fromJson(Map<String, dynamic> root) {
    final order = (root['order'] as Map<String, dynamic>?) ?? const {};
    return OrderDetail(
      id: order['id']?.toString() ?? '',
      restaurantId: order['restaurant_id']?.toString() ?? '',
      restaurantName: order['restaurant_name']?.toString() ?? 'Restaurant',
      restaurantSlug: order['restaurant_slug']?.toString() ?? '',
      tokenNumber: order['token_number']?.toString() ?? '',
      status: order['status']?.toString() ?? 'submitted',
      paymentStatus: order['payment_status']?.toString() ?? 'pending',
      paymentMethod: order['payment_method']?.toString() ?? 'cash',
      subtotalPoisha: _toInt(order['subtotal_poisha']),
      discountPoisha: _toInt(order['discount_poisha']),
      taxPoisha: _toInt(order['tax_poisha']),
      serviceChargePoisha: _toInt(order['service_charge_poisha']),
      totalPoisha: _toInt(order['total_poisha']),
      estimatedReadyAt: order['estimated_ready_at']?.toString(),
      cancellationReason: order['cancellation_reason']?.toString(),
      tableNumber: order['table_number']?.toString(),
      items: (root['items'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(OrderLineItem.fromJson)
          .toList(),
      notifications: (root['notifications'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(OrderNotificationItem.fromJson)
          .toList(),
    );
  }
}

class AuthUser {
  const AuthUser({
    required this.userId,
    this.email,
    required this.fullName,
    this.isSuperAdmin = false,
  });

  final String userId;
  final String? email;
  final String fullName;
  final bool isSuperAdmin;

  String get firstName {
    final trimmed = fullName.trim();
    if (trimmed.isEmpty) return 'Account';
    return trimmed.split(RegExp(r'\s+')).first;
  }

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      userId: (json['userId'] ?? json['id'])?.toString() ?? '',
      email: json['email']?.toString(),
      fullName: json['fullName']?.toString() ?? json['email']?.toString() ?? 'User',
      isSuperAdmin: json['isSuperAdmin'] == true,
    );
  }
}

class AuthActionResult {
  const AuthActionResult({
    required this.ok,
    this.user,
    this.requiresEmailConfirmation = false,
    this.message,
    this.authProvider,
  });

  final bool ok;
  final AuthUser? user;
  final bool requiresEmailConfirmation;
  final String? message;
  final String? authProvider;
}

int _toInt(dynamic value, {int fallback = 0}) {
  if (value is int) return value;
  if (value is num) return value.round();
  if (value is String) {
    return int.tryParse(value) ?? double.tryParse(value)?.round() ?? fallback;
  }
  return fallback;
}

List<String> _toStringList(dynamic value) {
  if (value is List) {
    return value.map((e) => e.toString()).where((s) => s.isNotEmpty).toList();
  }
  return const [];
}
