-- ============================================================================
-- Migration 0020: Link public.users to Supabase Auth users (auth.users.id)
-- Additive migration compatible with both live Supabase PostgreSQL and PGlite
-- (intentionally omits FK to auth.users because PGlite has no auth schema)
-- ============================================================================

ALTER TABLE users ADD COLUMN IF NOT EXISTS supabase_user_id UUID UNIQUE;

CREATE INDEX IF NOT EXISTS idx_users_supabase_user_id
  ON users (supabase_user_id)
  WHERE supabase_user_id IS NOT NULL;
