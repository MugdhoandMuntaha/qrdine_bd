-- ============================================================================
-- Migration 0022: Per-restaurant Admin Panel theme preset
-- Additive, idempotent migration compatible with Supabase PostgreSQL & PGlite
-- ============================================================================

ALTER TABLE restaurant_settings
  ADD COLUMN IF NOT EXISTS admin_theme_preset TEXT NOT NULL DEFAULT 'apple_glass';

ALTER TABLE restaurant_settings
  DROP CONSTRAINT IF EXISTS restaurant_settings_admin_theme_preset_check;

ALTER TABLE restaurant_settings
  ADD CONSTRAINT restaurant_settings_admin_theme_preset_check
  CHECK (admin_theme_preset IN ('apple_glass', 'emerald_bento'));
