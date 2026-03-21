-- Migration 019: RLS for pending_signups
ALTER TABLE pending_signups ENABLE ROW LEVEL SECURITY;

-- Intentionally no authenticated policies.
