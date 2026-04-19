-- Migration 053: System settings key/value store.
-- Holds runtime-operator-controlled platform toggles that should survive
-- redeploys without requiring env edits. Keys are short slugs; values are
-- free-form JSON so simple booleans, enum strings, and small structs all
-- round-trip through a single table. Consumers read via the
-- `systemSettings` contract which layers DB reads over env fallbacks.

CREATE TABLE IF NOT EXISTS system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by bigint,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS system_settings_updated_at_idx
  ON system_settings (updated_at DESC);
