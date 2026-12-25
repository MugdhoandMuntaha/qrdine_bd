import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'models.dart';

class ApiException implements Exception {
  ApiException(this.message, {this.statusCode});

  final String message;
  final int? statusCode;

  @override
  String toString() => message;
}

class QrDineApiClient {
  QrDineApiClient({String? baseUrl}) : _baseUrl = baseUrl ?? resolveDefaultBaseUrl();

  final String _baseUrl;

  String get baseUrl => _baseUrl;

  static String resolveDefaultBaseUrl() {
    const fromEnv = String.fromEnvironment('API_BASE_URL');
    if (fromEnv.isNotEmpty) {
      return fromEnv.replaceAll(RegExp(r'/+$'), '');
    }
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      return 'http://10.0.2.2:3000';
    }
    return 'http://localhost:3000';
  }

  Uri _uri(String path) => Uri.parse('$_baseUrl$path');

  Future<Map<String, dynamic>> _decodeJson(http.Response res) async {
    final decoded = jsonDecode(res.body);
    if (decoded is Map<String, dynamic>) {
      if (res.statusCode >= 400) {
        throw ApiException(
          decoded['error']?.toString() ??
              decoded['reason']?.toString() ??
              decoded['message']?.toString() ??
              'Request failed (${res.statusCode})',
          statusCode: res.statusCode,
        );
      }
      return decoded;
    }
    throw ApiException('Unexpected server response', statusCode: res.statusCode);
  }

  Future<List<RestaurantSummary>> fetchRestaurants() async {
    final res = await http.get(_uri('/api/public/restaurants')).timeout(const Duration(seconds: 15));
    final data = await _decodeJson(res);
    return (data['restaurants'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(RestaurantSummary.fromJson)
        .toList();
  }

  Future<QrResolution> resolveQr(String rawInput) async {
    final code = extractQrCode(rawInput);
    if (code.isEmpty) {
      throw ApiException('Enter or scan a valid QR code.');
    }
    final res = await http
        .get(_uri('/api/public/qr/${Uri.encodeComponent(code)}'))
        .timeout(const Duration(seconds: 15));
    final data = jsonDecode(res.body);
    if (data is Map<String, dynamic>) {
      return QrResolution.fromJson(data);
    }
    throw ApiException('Could not verify QR code.');
  }

  static String extractQrCode(String rawInput) {
    final trimmed = rawInput.trim();
    if (trimmed.isEmpty) return '';
    final match = RegExp(r'/q/([^/?#]+)').firstMatch(trimmed);
    if (match != null && match.group(1) != null) {
      return Uri.decodeComponent(match.group(1)!);
    }
    return trimmed;
  }

  Future<MenuBundle> fetchMenu(String slug) async {
    final res = await http
        .get(_uri('/api/public/restaurants/${Uri.encodeComponent(slug)}/menu'))
        .timeout(const Duration(seconds: 15));
    final data = await _decodeJson(res);
    return MenuBundle(
      restaurant: RestaurantInfo.fromJson(data['restaurant'] as Map<String, dynamic>),
      settings: RestaurantSettings.fromJson((data['settings'] as Map<String, dynamic>?) ?? const {}),
      categories: (data['categories'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(MenuCategory.fromJson)
          .toList(),
      items: (data['items'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(MenuItemModel.fromJson)
          .toList(),
      activeCoupons: (data['activeCoupons'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(ActiveCoupon.fromJson)
          .toList(),
    );
  }

  Future<String> placeOrder({
    required String restaurantId,
    String? tableId,
    required String paymentMethod,
    required List<CartEntry> cart,
    String? customerName,
    String? customerPhone,
    String? notes,
    String? couponCode,
    String? idempotencyKey,
  }) async {
    final res = await http
        .post(
          _uri('/api/public/orders'),
          headers: const {'Content-Type': 'application/json'},
          body: jsonEncode({
            'restaurantId': restaurantId,
            'tableId': tableId,
            'orderSource': tableId != null && tableId.isNotEmpty ? 'table_qr' : 'counter_qr',
            'paymentMethod': paymentMethod,
            if (customerName != null && customerName.trim().isNotEmpty)
              'customerName': customerName.trim(),
            if (customerPhone != null && customerPhone.trim().isNotEmpty)
              'customerPhone': customerPhone.trim(),
            if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
            if (couponCode != null && couponCode.trim().isNotEmpty)
              'couponCode': couponCode.trim().toUpperCase(),
            'idempotencyKey': idempotencyKey ?? _generateIdempotencyKey(),
            'items': cart
                .map(
                  (ci) => {
                    'menuItemId': ci.item.id,
                    'variantId': ci.variant?.id,
                    'addonIds': ci.addons.map((a) => a.id).toList(),
                    'quantity': ci.quantity,
                    if (ci.note != null && ci.note!.trim().isNotEmpty)
                      'specialInstructions': ci.note!.trim(),
                  },
                )
                .toList(),
          }),
        )
        .timeout(const Duration(seconds: 20));
    final data = await _decodeJson(res);
    final order = data['order'] as Map<String, dynamic>?;
    final token = order?['orderAccessToken']?.toString();
    if (token == null || token.isEmpty) {
      throw ApiException('Order was created without a tracking token.');
    }
    return token;
  }

  Future<OrderDetail> fetchOrder(String token) async {
    final res = await http
        .get(_uri('/api/public/orders/${Uri.encodeComponent(token)}'))
        .timeout(const Duration(seconds: 15));
    final data = await _decodeJson(res);
    return OrderDetail.fromJson(data);
  }

  Future<void> pingOrder(String token) async {
    final res = await http
        .post(
          _uri('/api/public/orders/${Uri.encodeComponent(token)}'),
          headers: const {'Content-Type': 'application/json'},
          body: jsonEncode({'action': 'ping'}),
        )
        .timeout(const Duration(seconds: 15));
    await _decodeJson(res);
  }

  Future<void> cancelOrder(String token) async {
    final res = await http
        .post(
          _uri('/api/public/orders/${Uri.encodeComponent(token)}'),
          headers: const {'Content-Type': 'application/json'},
          body: jsonEncode({'action': 'cancel'}),
        )
        .timeout(const Duration(seconds: 15));
    await _decodeJson(res);
  }

  Future<void> sendServiceRequest({
    required String restaurantId,
    required String tableId,
    required String requestType,
  }) async {
    final res = await http
        .post(
          _uri('/api/public/service-requests'),
          headers: const {'Content-Type': 'application/json'},
          body: jsonEncode({
            'restaurantId': restaurantId,
            'tableId': tableId,
            'requestType': requestType,
          }),
        )
        .timeout(const Duration(seconds: 15));
    await _decodeJson(res);
  }

  Future<void> submitFeedback({
    required String mode,
    required String restaurantId,
    required String orderAccessToken,
    int? foodRating,
    required String category,
    required String comment,
  }) async {
    final res = await http
        .post(
          _uri('/api/public/feedback'),
          headers: const {'Content-Type': 'application/json'},
          body: jsonEncode({
            'mode': mode,
            'restaurantId': restaurantId,
            'orderAccessToken': orderAccessToken,
            if (mode == 'feedback' && foodRating != null) 'foodRating': foodRating,
            'category': category,
            'comment': comment.trim(),
          }),
        )
        .timeout(const Duration(seconds: 15));
    await _decodeJson(res);
  }

  // Local recent order tokens per restaurant
  Future<List<String>> loadRecentTokens(String slug) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      return prefs.getStringList('qrdine_tokens_$slug') ?? const [];
    } catch (_) {
      return const [];
    }
  }

  Future<List<String>> saveRecentToken(String slug, String token) async {
    final current = await loadRecentTokens(slug);
    final next = [token, ...current.where((t) => t != token)].take(10).toList();
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setStringList('qrdine_tokens_$slug', next);
    } catch (_) {
      // Ignore storage error
    }
    return next;
  }

  static String _generateIdempotencyKey() {
    final rng = Random.secure();
    final bytes = List<int>.generate(16, (_) => rng.nextInt(256));
    return bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
  }
}
