-- ============================================================================
-- Migration 0024: Track temporary passwords issued by Restaurant Admins
-- Additive, idempotent migration compatible with Supabase PostgreSQL & PGlite
-- ============================================================================

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;
