-- Account deletion — the 30-day hold record.
--
-- WHY A TABLE AND NOT A COLUMN ON `rora`, OR A KEY IN SETTINGS:
--
--   * `rora_main_settings` is PURGED by the deletion manifest. A deletion
--     record stored there would delete itself partway through its own purge,
--     leaving an account half-erased with nothing left to say why.
--   * A column on `rora` would work, but the request carries state the user
--     row has no business holding — the heir choices, who asked, from where,
--     and the cancellation history. Keeping it separate also means a purge can
--     drop the `rora` row and still leave an auditable record that a deletion
--     completed.
--
-- STATUS VALUES
--   pending    the hold is running; the owner can still sign in and cancel
--   cancelled  the owner changed their mind inside the window
--   purged     the erasure ran to completion
--
-- One PENDING row per user at a time — the partial unique index below is what
-- stops a double-submit creating two holds with two different purge dates.
-- Cancelled and purged rows accumulate as history.

CREATE TABLE IF NOT EXISTS public.account_deletion_requests (
  id             bigserial PRIMARY KEY,
  user_id        bigint NOT NULL,
  status         text NOT NULL DEFAULT 'pending',
  requested_at   timestamptz NOT NULL DEFAULT now(),
  purge_after    timestamptz NOT NULL,
  cancelled_at   timestamptz,
  purged_at      timestamptz,
  -- Snapshot of what the owner was told would happen, so a dispute later can
  -- be answered with what they actually saw rather than a recomputation.
  plan_snapshot  jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Coarse request provenance. Same rule as session descriptors: a network
  -- prefix, never a full address.
  requested_from text,
  CONSTRAINT account_deletion_requests_status_check
    CHECK (status IN ('pending', 'cancelled', 'purged'))
);

-- At most one live hold per account.
CREATE UNIQUE INDEX IF NOT EXISTS account_deletion_requests_one_pending
  ON public.account_deletion_requests (user_id)
  WHERE status = 'pending';

-- The purge sweep's only query: pending rows whose hold has elapsed.
CREATE INDEX IF NOT EXISTS account_deletion_requests_due
  ON public.account_deletion_requests (purge_after)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS account_deletion_requests_user
  ON public.account_deletion_requests (user_id, status);

-- ─── Exposure ────────────────────────────────────────────────────────
--
-- This table is backend-only. The browser must never read it: it names every
-- account that is on its way out, which is exactly the list an abuser would
-- want. RLS on with NO policies means the anon and authenticated roles get
-- nothing regardless of grants, and the service role bypasses RLS as usual.
--
-- Grants are revoked as well as RLS enabled, because a bare RLS toggle without
-- a REVOKE has bitten this codebase before (see the 2026-08-20 system_settings
-- repair, where full grants made RLS the only gate).

ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_deletion_requests FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.account_deletion_requests FROM anon;
REVOKE ALL ON public.account_deletion_requests FROM authenticated;
GRANT ALL ON public.account_deletion_requests TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.account_deletion_requests_id_seq TO service_role;

-- ─── Verification (run after applying) ───────────────────────────────
--
--   SELECT relrowsecurity, relforcerowsecurity
--     FROM pg_class WHERE oid = 'public.account_deletion_requests'::regclass;
--   -- expect: t, t
--
--   SELECT has_table_privilege('anon','public.account_deletion_requests','SELECT'),
--          has_table_privilege('authenticated','public.account_deletion_requests','SELECT'),
--          has_table_privilege('service_role','public.account_deletion_requests','SELECT');
--   -- expect: f, f, t

-- ─── Two columns the purge needs to be able to null ──────────────────
--
-- Both rows must OUTLIVE the account that references them:
--
--   content_reports.reporter_user_id — a report this person filed ABOUT
--     somebody else. The subject's safety record must not evaporate because
--     the reporter left.
--   user_case_notes.user_id — moderation notes ABOUT this person. If these
--     went with the account, deleting and re-registering would launder a ban.
--
-- Both are NOT NULL today, so the purge cannot drop the identity in place and
-- would fail partway through. A tombstone account would be the alternative,
-- but that means a second kind of user every query has to reason about
-- forever. NULL already means "no longer attributable", which is exactly the
-- state we want.
--
-- Nothing else is required to make these nullable: neither column is part of a
-- key, and both are read defensively.

ALTER TABLE public.content_reports  ALTER COLUMN reporter_user_id DROP NOT NULL;
ALTER TABLE public.user_case_notes  ALTER COLUMN user_id          DROP NOT NULL;

--   SELECT table_name, column_name, is_nullable FROM information_schema.columns
--    WHERE (table_name, column_name) IN
--          (('content_reports','reporter_user_id'), ('user_case_notes','user_id'));
--   -- expect: YES, YES

-- ─── Follow-up: this table is subject to its own manifest ────────────
--
-- Caught by tests/accountDeletionManifest.pgproof.mjs immediately after the
-- first apply: `account_deletion_requests.user_id` is itself a user-referencing
-- column, and nothing classified it — so the record of a deletion would have
-- survived every purge still naming the person it erased.
--
-- Disposition is ANONYMISE: "an account was deleted on this date" is worth
-- keeping, and with user_id nulled it identifies nobody. Which requires the
-- column to be nullable.

ALTER TABLE public.account_deletion_requests ALTER COLUMN user_id DROP NOT NULL;
