-- ============================================================================
-- Migration 0023: Add Helmora Editorial Admin Panel theme & make it default
-- Additive, idempotent migration compatible with Supabase PostgreSQL & PGlite
-- ============================================================================

ALTER TABLE restaurant_settings
  DROP CONSTRAINT IF EXISTS restaurant_settings_admin_theme_preset_check;

ALTER TABLE restaurant_settings
  ADD CONSTRAINT restaurant_settings_admin_theme_preset_check
  CHECK (admin_theme_preset IN ('helmora', 'apple_glass', 'emerald_bento'));

ALTER TABLE restaurant_settings
  ALTER COLUMN admin_theme_preset SET DEFAULT 'helmora';

UPDATE restaurant_settings
  SET admin_theme_preset = 'helmora';
