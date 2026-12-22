-- ============================================================================
-- Migration 0019: Visual Floor Plan & Layout Editor
-- Adds waiter assignment to restaurant_tables and architectural floor_fixtures
-- ============================================================================

ALTER TABLE restaurant_tables
  ADD COLUMN IF NOT EXISTS assigned_waiter_user_id UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_tables_waiter
  ON restaurant_tables(restaurant_id, assigned_waiter_user_id);

CREATE TABLE IF NOT EXISTS floor_fixtures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  zone_id UUID REFERENCES table_zones(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('wall', 'door', 'kitchen', 'bar', 'cashier', 'restroom', 'pillar')),
  label TEXT NOT NULL DEFAULT '',
  pos_x INTEGER NOT NULL DEFAULT 40,
  pos_y INTEGER NOT NULL DEFAULT 40,
  width INTEGER NOT NULL DEFAULT 120,
  height INTEGER NOT NULL DEFAULT 48,
  rotation_deg INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_floor_fixtures_rest
  ON floor_fixtures(restaurant_id, zone_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON floor_fixtures TO qrdine_app;

ALTER TABLE floor_fixtures ENABLE ROW LEVEL SECURITY;
ALTER TABLE floor_fixtures FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON floor_fixtures;
CREATE POLICY tenant_isolation_policy ON floor_fixtures
  USING (app_is_super_admin() OR restaurant_id = app_current_restaurant_id())
  WITH CHECK (app_is_super_admin() OR restaurant_id = app_current_restaurant_id());

-- Match 0008_supabase_hardening.sql: block direct PostgREST exposure on Supabase
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON floor_fixtures FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON floor_fixtures FROM authenticated;
  END IF;
END $$;
