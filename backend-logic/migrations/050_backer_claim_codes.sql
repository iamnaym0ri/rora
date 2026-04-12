-- Migration 050: Backer Claim Codes — Unique one-time claim code system
-- Replaces shared KICKSTARTER_BACKER_KEY with per-backer unique codes.
-- Preserves existing entitlement model on rora table.

-- ════════════════════════════════════════════════════════════════════
-- 1. Create backer_claim_codes table
-- ════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS backer_claim_codes (
  id              bigserial       PRIMARY KEY,
  code_hash       text            NOT NULL UNIQUE,
  code_prefix     text            NULL,
  code_last4      text            NULL,
  badge_tier      text            NOT NULL DEFAULT 'kickstarter_gradient',
  grant_source    text            NOT NULL DEFAULT 'kickstarter_code_v1',
  status          text            NOT NULL DEFAULT 'active',
  claimed_by_user_id  bigint      NULL,
  claimed_at      timestamptz     NULL,
  reserved_for_signup_token text  NULL,
  reserved_at     timestamptz     NULL,
  reservation_expires_at timestamptz NULL,
  issued_to_email text            NULL,
  issued_to_kickstarter_backer_id text NULL,
  metadata        jsonb           NOT NULL DEFAULT '{}'::jsonb,
  revoked_at      timestamptz     NULL,
  revoke_reason   text            NULL,
  created_at      timestamptz     NOT NULL DEFAULT now(),
  updated_at      timestamptz     NOT NULL DEFAULT now()
);

-- ════════════════════════════════════════════════════════════════════
-- 2. Status constraint
-- ════════════════════════════════════════════════════════════════════

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'backer_claim_codes_status_check'
      AND table_name = 'backer_claim_codes'
  ) THEN
    ALTER TABLE backer_claim_codes
      ADD CONSTRAINT backer_claim_codes_status_check
      CHECK (status IN ('active', 'reserved', 'redeemed', 'revoked', 'expired'));
  END IF;
END $$;

-- ════════════════════════════════════════════════════════════════════
-- 3. Indexes
-- ════════════════════════════════════════════════════════════════════

CREATE INDEX IF NOT EXISTS idx_backer_claim_codes_status
  ON backer_claim_codes (status);

CREATE INDEX IF NOT EXISTS idx_backer_claim_codes_claimed_by
  ON backer_claim_codes (claimed_by_user_id)
  WHERE claimed_by_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_backer_claim_codes_reservation
  ON backer_claim_codes (reserved_for_signup_token)
  WHERE reserved_for_signup_token IS NOT NULL AND status = 'reserved';

CREATE INDEX IF NOT EXISTS idx_backer_claim_codes_reservation_expiry
  ON backer_claim_codes (reservation_expires_at)
  WHERE status = 'reserved' AND reservation_expires_at IS NOT NULL;

-- ════════════════════════════════════════════════════════════════════
-- 4. updated_at trigger
-- ════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION update_backer_claim_codes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_backer_claim_codes_updated_at ON backer_claim_codes;
CREATE TRIGGER trg_backer_claim_codes_updated_at
  BEFORE UPDATE ON backer_claim_codes
  FOR EACH ROW
  EXECUTE FUNCTION update_backer_claim_codes_updated_at();

-- ════════════════════════════════════════════════════════════════════
-- 5. RLS policies (service role bypass, no direct user access)
-- ════════════════════════════════════════════════════════════════════

ALTER TABLE backer_claim_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on backer_claim_codes" ON backer_claim_codes;
CREATE POLICY "Service role full access on backer_claim_codes"
  ON backer_claim_codes
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
