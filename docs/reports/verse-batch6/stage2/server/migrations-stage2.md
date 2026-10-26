# Stage 2 migrations (VERSE-B6S2): written, proven, NOT applied

Each migration below is written in the repository and proven on a disposable PostgreSQL. **None is applied.** They are applied only at release (B6-2.13), under the owner's written grant, in the server's direct session. Never through the relay. The release proposal lists them in this order.

| # | File | sha256 | Purpose | Sensitivity | Proof | State |
|---|---|---|---|---|---|---|
| 1 | `backend-logic/scripts/sql/B6S2_2026-10-26_channel_hub_multi_attachment.sql` | `4c0c76cf5704bd20f598ea499d49d3e58fd6294773fc636bcb55f974a12fa777` (26 Oct, iMac SR-C00-02; was `7386eb32…`) | W-2: up to five attachments per Channel Hub message (C6-S2-W2) | replaces two CHECKs on existing tables with wider ones (DROP CONSTRAINT + ADD: **no data dropped or rewritten**); patches two SECURITY DEFINER functions by exact token (refuses on drift); adds a nullable column with a NULL-safe CHECK and one pure helper (`channel_hub_stage_ids_distinct`); adds one function. No row rewrite, no backfill. Pre-approved (owner, 25 Oct); named for the owner's grant | disposable `postgres:17`, **47/47**, including the CHECK negatives and the real admission/supersession/release chain: `stage2/evidence/s2-w2-multi-attachment-pgproof.txt` | written + proven |
| 1r | `backend-logic/scripts/sql/B6S2_2026-10-26_channel_hub_multi_attachment.rollback.sql` | `69d4f820e05aa205aa63bb53df70d4d32078bb2372de7fc9dc594b328db3ca6e` (26 Oct; was `9d314a2d…`) | rollback of #1 | refuses while any multi-attachment row exists; drops the helper with the CHECK; keeps the column (data retention) | the same proof, M8 | written + proven |
| 2 | `backend-logic/scripts/sql/B6S2_2026-10-26_verse_custom_role_identity.sql` | `ef15dec2e54ac1d70087be675ec7810dfe23797a3c84481fd7fe65aa5a8106d0` | SR-D55-01/02: role definitions and holder clears in one transaction (`apply_verse_custom_roles_v1`); the assignment RPC refuses an id that isn't defined (RL001) and reads the Verse `FOR SHARE` (C6-S2-GOV-ROLES) | **auth semantics, named separately for the owner's decision**: drift-guarded token patch of the SECURITY DEFINER `mutate_self_verse_membership_v1` (one check added, one lock added); one new SECURITY DEFINER function, `service_role` only. No DROP, no backfill, no row rewrite at apply time (a holder is cleared only when an owner confirms a removal). Implements the owner's custom roles (pre-approved, 22 Oct) | disposable `postgres:17`, 15/15 (`stage2/evidence/s2-sr-d55-role-identity-pgproof.txt`) + route-level R1–R6 (`s2-cp09-panel-writes-pgproof.txt`) | written + proven |
| 2r | `backend-logic/scripts/sql/B6S2_2026-10-26_verse_custom_role_identity.rollback.sql` | `0ee8223425b132474cee5a480efaf7f93116d82970728a2fceefe95b375dc8fd` | rollback of #2 | drops the function; restores the RPC's two tokens; holders already cleared keep `custom_role_previous` (data retention) | the same proof, R8 | written + proven |
| 3 | `backend-logic/scripts/sql/B6S2_2026-10-26_account_purge_verse_member_records.sql` | `e2fd9245064ce7e200031b2dfcefd51608fdfc60674b52542ca8f717608ddd9d` | S2-DEL-01 (B6-2.11): on a member's purge, `verse_audit_events` rows ABOUT them (owner notes, member moderation) keep the event and lose both ids and any note text (`target_erased`) | **account-deletion semantics, named separately for the owner's decision**; policy choice: the note text is erased, not kept anonymised. Drift-guarded token patch of `purge_account_database_v2(bigint, uuid, jsonb, text)`, one statement; no backfill | disposable `postgres:17`, 10/10 (`stage2/evidence/s2-del-account-purge-pgproof.txt`) | written + proven |
| 3r | `backend-logic/scripts/sql/B6S2_2026-10-26_account_purge_verse_member_records.rollback.sql` | `043f8a55b0f43985ff0f311e3fd556c4d79bb067fc18facbb4e9c9e05da9324d` | rollback of #3 | removes the statement by token; erasure already done stays done | the same proof, D4 | written + proven |

**Owner-run checks after applying #1** (read-only):
1. `pg_get_constraintdef` of `channel_hub_attachment_stages_ordinal_slot_chk` (0–15) and `channel_hub_message_attachments_ordinal_position_chk` (0–4); no `CHECK ((ordinal = 0))` left on either table.
2. `channel_hub_send_receipts.attachment_stage_ids` exists, `uuid[]`, nullable.
3. `pg_get_functiondef` of `allocate_channel_hub_attachment_stage` contains `p_ordinal NOT BETWEEN 0 AND 15`; that of `get_channel_hub_attachment_access_target` contains `ANY(coalesce(r.attachment_stage_ids`.
4. `has_function_privilege`: `service_role` may EXECUTE `apply_channel_hub_message_send_v2(...)`; `anon`, `authenticated` and PUBLIC may not.
5. The runtime identity's read (D-066 sense): the backend calls v2 as `service_role`. One fixture-free check is `SELECT has_function_privilege(current_user, ...)` from the API's connection.
6. **Before** the drift guard runs: the live definitions must still contain exactly one `OR p_ordinal <> 0 OR` and one `AND r.attachment_stage_id=s.id`. If the live catalog drifted, the migration stops and changes nothing.

**Enabling** (after the owner's live receipt): android sets `CHANNEL_HUB_ATTACHMENT_RELEASE.maxFiles = 5` with the receipt in the same commit, and the iPhone build carries it. The hold/release behaviour is now proven on the real trigger chain (A1–A6). The release smoke stays: one 3-image send on a fixture Verse in the owner's direct session, held, then served after release.

**Owner-run check added for #1 (read-only):** `pg_get_constraintdef` of `channel_hub_send_receipts_attachment_stage_ids_chk` contains `coalesce(`, `cardinality`, `array_lower` and `channel_hub_stage_ids_distinct`.

**Owner-run checks after applying #2** (read-only):
1. **Before**, the drift guard: the live `mutate_self_verse_membership_v1` holds exactly one `SELECT * INTO v_verse FROM public.verses WHERE verse_id = v_membership.verse_id;` and one `IF v_next_status = 'active' THEN`. If either drifted, the migration stops and changes nothing.
2. `pg_get_functiondef` of `mutate_self_verse_membership_v1` contains `custom_role_undefined` once and `FOR SHARE` on that Verse read.
3. `has_function_privilege`: `service_role` may EXECUTE `apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[])`; `anon`, `authenticated` and PUBLIC may not.
4. The runtime identity (D-066 sense): the same check as `current_user` from the API's connection.
5. Smoke on a fixture Verse with no holders: `PUT /verses/:id/roles` → 200; `GET` reads the roles back.

**Order with the API (corrected 26 Oct, iMac #805):** **#2 before the API.** Applied after the API, the API in the meantime refuses any role removal that would clear a holder (`503 ROLE_REMOVAL_UNAVAILABLE`, nothing written); everything else saves. That is safe, but the owner can't remove a held role until #2 is in. (The earlier "either" relied on a fallback clear that wasn't atomic.) With #2 and the old API, nothing calls the new function. The new check refuses only a write that changes `custom_role` to an id the Verse doesn't define; a write that drops or keeps the current id passes, so the old API's writes are unaffected.

## Release owner actions that aren't migrations

| # | Action | Why | Evidence |
|---|---|---|---|
| E1 | **Remove `DISABLE_PLATFORM_TELEMETRY_WRITERS` from the Railway API service** (environment change: the operator's). Then confirm the next start logs "Platform heartbeat armed" and `platform_heartbeats` gains a row within 5 minutes | the live API logged at start (22 Oct 17:10:43Z) that both platform writers are DISABLED by it. No production heartbeat since 3 Sep 19:35Z; Health reads "287/287 missed" (S3) | `cp-live-facts.md` S3 |
| E2 | Re-check the production heartbeat/probe **read** path after E1 ("earliest-tick read failed", "latest-observation read failed" in the live log) | a second, separate issue; not diagnosed in the O16 read | `cp-live-facts.md` S3 |

**Not a migration, but account-deletion semantics (S2-DEL-02):** `roraArch/contracts/accountDeletion.js` classifies `verse_engagement_settings.updated_by` as `anonymise`. Since D8 (19 Oct) created that FK to `rora`, the purge's unclassified-reference guard refused every account purge. This was reproduced with the live guard text (`s2-del-account-purge-pgproof.txt` D1). It ships with the API; owner decision in `release-proposal-stage2.md` §4.

**Owner-run checks for #3** (read-only): before applying, the live `purge_account_database_v2(bigint, uuid, jsonb, text)` contains `PERFORM finalize_deleted_owner_verses(uid);` once. After applying, it contains `target_erased` once, and EXECUTE is still `service_role` only.
