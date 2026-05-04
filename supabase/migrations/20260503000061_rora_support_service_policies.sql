-- Migration 061: Phase 11A — Durable Rora Support Service Policy Table
--
-- Replaces the in-process Map in `supportPolicyStore.js` with a durable
-- per-service admin overlay. The catalog (`roraSupportCatalog.js`) is the
-- static contract; this table holds the runtime admin policy that the
-- privilege portal mutates at `/admin/support-services/:id/policy`.
--
-- Each row is keyed by the catalog `service_id` (text — see
-- RORA_SERVICE_KINDS in roraSupportCatalog.js). Missing rows fall back to
-- the catalog default through `normalizeAdminSupportPolicy()`.
--
-- `updated_by` is TEXT to match the privileged-account actor id surface
-- already used by `privilege_audit_log.actor_account_id`. The table is
-- service-role-only — no policy intentionally; admin reads/writes flow
-- through the privilege portal which itself audits via privilege_audit_log.
--
-- Reference: docs/parkingLot.md §TASK 1 — DURABLE SUPPORT POLICY STORAGE.

BEGIN;

CREATE TABLE IF NOT EXISTS public.rora_support_service_policies (
  service_id        TEXT PRIMARY KEY,
  platform_enabled  BOOLEAN,
  note              TEXT,
  policy            JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by        TEXT,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.rora_support_service_policies
  IS 'Phase 11A — durable admin overlay for the Rora support catalog. One row per catalog service id. Missing rows fall back to catalog defaults via normalizeAdminSupportPolicy().';

COMMENT ON COLUMN public.rora_support_service_policies.service_id
  IS 'Catalog service id (RORA_SERVICE_KINDS). Stable text key; not an FK because the catalog is code-defined.';

COMMENT ON COLUMN public.rora_support_service_policies.platform_enabled
  IS 'Admin platform-wide flag. NULL = follow catalog default; TRUE/FALSE = override.';

COMMENT ON COLUMN public.rora_support_service_policies.note
  IS 'Admin note (<= 500 chars). Surfaced to other admins in the portal.';

COMMENT ON COLUMN public.rora_support_service_policies.policy
  IS 'Reserved JSONB room for future per-service policy fields beyond the platform flag and note. Empty by default.';

COMMENT ON COLUMN public.rora_support_service_policies.updated_by
  IS 'Privileged-actor id of the last writer (matches privilege_audit_log.actor_account_id surface). NULL when written outside an actor context.';

ALTER TABLE public.rora_support_service_policies ENABLE ROW LEVEL SECURITY;
-- No policies: only service_role can access. Admin portal reads/writes
-- flow through the backend (which uses the service-role client) and are
-- audited via privilege_audit_log.

CREATE INDEX IF NOT EXISTS idx_rora_support_service_policies_updated_at
  ON public.rora_support_service_policies (updated_at DESC);

COMMIT;
