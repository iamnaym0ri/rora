-- Migration 054: Permanent hard cap for backer codes and backer badge grants
-- Guarantees two invariants at the database layer:
--   1. `backer_claim_codes` can never exceed 1000 lifetime rows
--   2. `rora.is_backer = true` can never exceed 1000 accounts

CREATE OR REPLACE FUNCTION enforce_backer_code_hard_cap()
RETURNS TRIGGER AS $$
DECLARE
  cap constant integer := 1000;
  issued_total integer;
BEGIN
  -- Serialize code issuance across concurrent admin sessions/processes.
  PERFORM pg_advisory_xact_lock(53001001);

  SELECT COUNT(*) INTO issued_total FROM backer_claim_codes;
  IF issued_total > cap THEN
    RAISE EXCEPTION USING
      MESSAGE = 'backer_code_cap_reached',
      DETAIL = format('Rora is permanently capped at %s lifetime backer codes.', cap),
      HINT = 'No additional backer codes can be generated.';
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_backer_code_hard_cap ON backer_claim_codes;
CREATE TRIGGER trg_backer_code_hard_cap
  AFTER INSERT ON backer_claim_codes
  FOR EACH ROW
  EXECUTE FUNCTION enforce_backer_code_hard_cap();

CREATE OR REPLACE FUNCTION enforce_backer_badge_hard_cap()
RETURNS TRIGGER AS $$
DECLARE
  cap constant integer := 1000;
  granted_total integer;
BEGIN
  IF NEW.is_backer IS DISTINCT FROM true THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND COALESCE(OLD.is_backer, false) = true THEN
    RETURN NEW;
  END IF;

  -- Serialize badge grants so concurrent claims cannot race past the cap.
  PERFORM pg_advisory_xact_lock(53001002);

  SELECT COUNT(*) INTO granted_total FROM rora WHERE is_backer = true;
  IF granted_total > cap THEN
    RAISE EXCEPTION USING
      MESSAGE = 'backer_badge_cap_reached',
      DETAIL = format('Rora is permanently capped at %s backer badge accounts.', cap),
      HINT = 'No additional accounts can receive the backer badge.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_backer_badge_hard_cap ON rora;
CREATE TRIGGER trg_backer_badge_hard_cap
  AFTER INSERT OR UPDATE OF is_backer ON rora
  FOR EACH ROW
  EXECUTE FUNCTION enforce_backer_badge_hard_cap();
