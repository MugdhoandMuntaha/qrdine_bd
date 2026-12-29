-- ============================================================================
-- Migration 0025: Add Crispy Flame Cream customer QR menu theme
-- Additive, idempotent migration compatible with Supabase PostgreSQL & PGlite
-- ============================================================================

ALTER TABLE restaurant_settings
  DROP CONSTRAINT IF EXISTS restaurant_settings_theme_preset_check;

ALTER TABLE restaurant_settings
  ADD CONSTRAINT restaurant_settings_theme_preset_check
  CHECK (theme_preset IN (
    'minimal_editorial',
    'vibrant_fastfood',
    'cafe_modern',
    'food_pop_maroon',
    'fresh_market_green',
    'crispy_flame_cream'
  ));
