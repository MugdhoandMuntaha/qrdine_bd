-- Migration 0026: Search & Sort Performance Indexes
-- Adds trigram (GIN) indexes for substring ILIKE searches and composite B-tree indexes for sorted/filtered queries.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Orders: token & customer name search + sorting by created_at / total_poisha / status
CREATE INDEX IF NOT EXISTS idx_orders_token_trgm
  ON orders USING gin (token_number gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_orders_customer_name_trgm
  ON orders USING gin (customer_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_orders_rest_total_sort
  ON orders (restaurant_id, total_poisha DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_customer_status_created
  ON orders (customer_user_id, status, created_at DESC);

-- Menu Items & Categories: name search + published sort order
CREATE INDEX IF NOT EXISTS idx_menu_items_name_trgm
  ON menu_items USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_menu_items_rest_sort
  ON menu_items (restaurant_id, is_published, sort_order ASC, name ASC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_menu_categories_rest_sort
  ON menu_categories (restaurant_id, is_active, sort_order ASC, name ASC)
  WHERE deleted_at IS NULL;

-- Customers: name search + spend/recency sorting
CREATE INDEX IF NOT EXISTS idx_customers_display_name_trgm
  ON customers USING gin (display_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_customers_rest_spent_sort
  ON customers (restaurant_id, total_spent_poisha DESC, last_order_at DESC);

-- Loyalty Accounts & Transactions: leaderboard sort + expiry sweep scan
CREATE INDEX IF NOT EXISTS idx_loyalty_accounts_rest_points
  ON loyalty_accounts (restaurant_id, points_balance DESC, lifetime_points DESC);

CREATE INDEX IF NOT EXISTS idx_loyalty_tx_expiry_scan
  ON loyalty_transactions (restaurant_id, loyalty_account_id, expires_at ASC)
  WHERE tx_type = 'earn' AND remaining_points > 0;

-- Order Item Modifiers: fast batch join by order_item_id
CREATE INDEX IF NOT EXISTS idx_order_item_modifiers_item
  ON order_item_modifiers (order_item_id);
