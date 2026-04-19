-- Migration 051: Username Reservations — Kickstarter username reservation system
-- Supports the closed-signup / waitlist-only phase by pre-reserving usernames
-- for Kickstarter backers, which are later claimed inside the public signup flow
-- via the `username/CLAIMCODE` input format.
--
-- Two tables:
--   1) username_reservation_requests — imported Kickstarter fulfillment data.
--   2) username_reservations         — successfully reserved usernames with optional hashed claim codes.
--
-- Raw claim codes are NEVER stored. Only sha256 hashes (plus prefix/last4 for debug).
-- Reservations may be created before any claim code has been issued; reopen
-- invites generate the final code later and persist only its hash.

-- ════════════════════════════════════════════════════════════════════
-- 1. username_reservation_requests — raw import data + processing status
-- ════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS username_reservation_requests (
  id                          bigserial       PRIMARY KEY,
  source                      text            NOT NULL DEFAULT 'kickstarter',
  reward_tier                 text            NOT NULL,
  kickstarter_backer_number   integer         NOT NULL,
  kickstarter_backer_name     text            NULL,
  kickstarter_email           text            NOT NULL,
  preferred_username          text            NOT NULL,
  backup_usernames            jsonb           NOT NULL DEFAULT '[]'::jsonb,
  status                      text            NOT NULL DEFAULT 'pending',
  reserved_username           text            NULL,
  reserved_username_normalized text           NULL,
  reservation_id              bigint          NULL,
  processed_at                timestamptz     NULL,
  notes                       text            NULL,
  metadata                    jsonb           NOT NULL DEFAULT '{}'::jsonb,
  created_at                  timestamptz     NOT NULL DEFAULT now(),
  updated_at                  timestamptz     NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'username_reservation_requests_reward_tier_check'
      AND table_name = 'username_reservation_requests'
  ) THEN
    ALTER TABLE username_reservation_requests
      ADD CONSTRAINT username_reservation_requests_reward_tier_check
      CHECK (reward_tier IN ('username_standard', 'username_priority'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'username_reservation_requests_status_check'
      AND table_name = 'username_reservation_requests'
  ) THEN
    ALTER TABLE username_reservation_requests
      ADD CONSTRAINT username_reservation_requests_status_check
      CHECK (status IN ('pending', 'reserved', 'needs_followup', 'claimed', 'released', 'failed'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'username_reservation_requests_source_backer_tier_uniq'
  ) THEN
    CREATE UNIQUE INDEX username_reservation_requests_source_backer_tier_uniq
      ON username_reservation_requests (source, kickstarter_backer_number, reward_tier);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_username_reservation_requests_tier_backer
  ON username_reservation_requests (reward_tier, kickstarter_backer_number);

CREATE INDEX IF NOT EXISTS idx_username_reservation_requests_email
  ON username_reservation_requests (kickstarter_email);

CREATE INDEX IF NOT EXISTS idx_username_reservation_requests_status
  ON username_reservation_requests (status);

-- ════════════════════════════════════════════════════════════════════
-- 2. username_reservations — actual reserved usernames + optional claim codes
-- ════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS username_reservations (
  id                          bigserial       PRIMARY KEY,
  source                      text            NOT NULL DEFAULT 'kickstarter',
  reservation_type            text            NOT NULL DEFAULT 'kickstarter_username',
  reward_tier                 text            NOT NULL,
  kickstarter_backer_number   integer         NOT NULL,
  reserved_for_email          text            NOT NULL,
  reserved_for_name           text            NULL,
  username                    text            NOT NULL,
  username_normalized         text            NOT NULL,
  claim_code_hash             text            NULL UNIQUE,
  claim_code_prefix           text            NULL,
  claim_code_last4            text            NULL,
  status                      text            NOT NULL DEFAULT 'reserved',
  reserved_at                 timestamptz     NOT NULL DEFAULT now(),
  confirmation_sent_at        timestamptz     NULL,
  opening_invite_sent_at      timestamptz     NULL,
  claim_window_started_at     timestamptz     NULL,
  claim_deadline_at           timestamptz     NULL,
  claimed_by_user_id          bigint          NULL,
  claimed_at                  timestamptz     NULL,
  released_at                 timestamptz     NULL,
  release_reason              text            NULL,
  metadata                    jsonb           NOT NULL DEFAULT '{}'::jsonb,
  created_at                  timestamptz     NOT NULL DEFAULT now(),
  updated_at                  timestamptz     NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'username_reservations_reward_tier_check'
      AND table_name = 'username_reservations'
  ) THEN
    ALTER TABLE username_reservations
      ADD CONSTRAINT username_reservations_reward_tier_check
      CHECK (reward_tier IN ('username_standard', 'username_priority'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'username_reservations_status_check'
      AND table_name = 'username_reservations'
  ) THEN
    ALTER TABLE username_reservations
      ADD CONSTRAINT username_reservations_status_check
      CHECK (status IN ('reserved', 'claimed', 'released', 'expired', 'cancelled'));
  END IF;
END $$;

-- Active reservations (status IN ('reserved','claimed')) must have a globally-unique
-- normalized username. Released/expired rows do not block reuse.
CREATE UNIQUE INDEX IF NOT EXISTS username_reservations_active_username_uniq
  ON username_reservations (username_normalized)
  WHERE status IN ('reserved', 'claimed');

CREATE INDEX IF NOT EXISTS idx_username_reservations_status
  ON username_reservations (status);

CREATE INDEX IF NOT EXISTS idx_username_reservations_reward_tier
  ON username_reservations (reward_tier);

CREATE INDEX IF NOT EXISTS idx_username_reservations_email
  ON username_reservations (reserved_for_email);

CREATE INDEX IF NOT EXISTS idx_username_reservations_claim_deadline
  ON username_reservations (claim_deadline_at)
  WHERE status = 'reserved' AND claim_deadline_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_username_reservations_claimed_by
  ON username_reservations (claimed_by_user_id)
  WHERE claimed_by_user_id IS NOT NULL;

-- ════════════════════════════════════════════════════════════════════
-- 3. FK from requests -> reservations (nullable)
-- ════════════════════════════════════════════════════════════════════

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'username_reservation_requests_reservation_fk'
      AND table_name = 'username_reservation_requests'
  ) THEN
    ALTER TABLE username_reservation_requests
      ADD CONSTRAINT username_reservation_requests_reservation_fk
      FOREIGN KEY (reservation_id)
      REFERENCES username_reservations (id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- ════════════════════════════════════════════════════════════════════
-- 4. updated_at triggers
-- ════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION update_username_reservation_requests_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_username_reservation_requests_updated_at
  ON username_reservation_requests;
CREATE TRIGGER trg_username_reservation_requests_updated_at
  BEFORE UPDATE ON username_reservation_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_username_reservation_requests_updated_at();

CREATE OR REPLACE FUNCTION update_username_reservations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_username_reservations_updated_at
  ON username_reservations;
CREATE TRIGGER trg_username_reservations_updated_at
  BEFORE UPDATE ON username_reservations
  FOR EACH ROW
  EXECUTE FUNCTION update_username_reservations_updated_at();

-- ════════════════════════════════════════════════════════════════════
-- 5. RLS policies (service role bypass, no direct user access)
-- ════════════════════════════════════════════════════════════════════

ALTER TABLE username_reservation_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on username_reservation_requests"
  ON username_reservation_requests;
CREATE POLICY "Service role full access on username_reservation_requests"
  ON username_reservation_requests
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

ALTER TABLE username_reservations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on username_reservations"
  ON username_reservations;
CREATE POLICY "Service role full access on username_reservations"
  ON username_reservations
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
