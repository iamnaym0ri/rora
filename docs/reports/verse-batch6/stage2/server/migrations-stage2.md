# Stage 2 migrations (VERSE-B6S2): written, proven, NOT applied

Each migration below is written in the repository and proven on a disposable PostgreSQL. **None is applied.** They are applied only at release (B6-2.13), under the owner's written grant, in the server's direct session. Never through the relay. The release proposal lists them in this order.

| # | File | sha256 | Purpose | Sensitivity | Proof | State |
|---|---|---|---|---|---|---|
| 1 | `backend-logic/scripts/sql/B6S2_2026-10-26_channel_hub_multi_attachment.sql` | `7386eb3227436a0bbbe7bee2d320c6a015785beb3538f9278271f2dfa34b1cd6` | W-2: up to five attachments per Channel Hub message (C6-S2-W2) | widens two CHECKs on existing tables; patches two SECURITY DEFINER functions by exact token (refuses on drift); adds a nullable column; adds one function. No DROP, no row rewrite, no backfill. Pre-approved (owner, 25 Oct); named for the owner's grant | disposable `postgres:17`, 25/25: `stage2/evidence/s2-w2-multi-attachment-pgproof.txt` | written + proven |
| 1r | `backend-logic/scripts/sql/B6S2_2026-10-26_channel_hub_multi_attachment.rollback.sql` | `9d314a2d6c039af4632e1f0a2b7ee95413db91bab6d86ba4e4af9dd1c1eb7600` | rollback of #1 | refuses while any multi-attachment row exists; keeps the column (data retention) | the same proof, M8 | written + proven |
| 2 | `backend-logic/scripts/sql/B6S2_2026-10-26_verse_custom_role_identity.sql` | `ef15dec2e54ac1d70087be675ec7810dfe23797a3c84481fd7fe65aa5a8106d0` | SR-D55-01/02: role definitions and holder clears in one transaction (`apply_verse_custom_roles_v1`); the assignment RPC refuses an id that isn't defined (RL001) and reads the Verse `FOR SHARE` (C6-S2-GOV-ROLES) | **auth semantics, named separately for the owner's decision**: drift-guarded token patch of the SECURITY DEFINER `mutate_self_verse_membership_v1` (one check added, one lock added); one new SECURITY DEFINER function, `service_role` only. No DROP, no backfill, no row rewrite at apply time (a holder is cleared only when an owner confirms a removal). Implements the owner's custom roles (pre-approved, 22 Oct) | disposable `postgres:17`, 15/15 (`stage2/evidence/s2-sr-d55-role-identity-pgproof.txt`) + route-level R1–R6 (`s2-cp09-panel-writes-pgproof.txt`) | written + proven |
| 2r | `backend-logic/scripts/sql/B6S2_2026-10-26_verse_custom_role_identity.rollback.sql` | `0ee8223425b132474cee5a480efaf7f93116d82970728a2fceefe95b375dc8fd` | rollback of #2 | drops the function; restores the RPC's two tokens; holders already cleared keep `custom_role_previous` (data retention) | the same proof, R8 | written + proven |

**Owner-run checks after applying #1** (read-only):
1. `pg_get_constraintdef` of `channel_hub_attachment_stages_ordinal_slot_chk` (0–15) and `channel_hub_message_attachments_ordinal_position_chk` (0–4); no `CHECK ((ordinal = 0))` left on either table.
2. `channel_hub_send_receipts.attachment_stage_ids` exists, `uuid[]`, nullable.
3. `pg_get_functiondef` of `allocate_channel_hub_attachment_stage` contains `p_ordinal NOT BETWEEN 0 AND 15`; that of `get_channel_hub_attachment_access_target` contains `ANY(coalesce(r.attachment_stage_ids`.
4. `has_function_privilege`: `service_role` may EXECUTE `apply_channel_hub_message_send_v2(...)`; `anon`, `authenticated` and PUBLIC may not.
5. The runtime identity's read (D-066 sense): the backend calls v2 as `service_role`. One fixture-free check is `SELECT has_function_privilege(current_user, ...)` from the API's connection.
6. **Before** the drift guard runs: the live definitions must still contain exactly one `OR p_ordinal <> 0 OR` and one `AND r.attachment_stage_id=s.id`. If the live catalog drifted, the migration stops and changes nothing.

**Enabling** (after the owner's live receipt): android sets `CHANNEL_HUB_ATTACHMENT_RELEASE.maxFiles = 5` with the receipt in the same commit, and the iPhone build carries it. Release smoke: one 3-image send on a fixture Verse in the owner's direct session. It checks that the media-admission hold covers all three, and that each image's bytes are held until release, then served.

**Owner-run checks after applying #2** (read-only):
1. **Before**, the drift guard: the live `mutate_self_verse_membership_v1` holds exactly one `SELECT * INTO v_verse FROM public.verses WHERE verse_id = v_membership.verse_id;` and one `IF v_next_status = 'active' THEN`. If either drifted, the migration stops and changes nothing.
2. `pg_get_functiondef` of `mutate_self_verse_membership_v1` contains `custom_role_undefined` once and `FOR SHARE` on that Verse read.
3. `has_function_privilege`: `service_role` may EXECUTE `apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[])`; `anon`, `authenticated` and PUBLIC may not.
4. The runtime identity (D-066 sense): the same check as `current_user` from the API's connection.
5. Smoke on a fixture Verse with no holders: `PUT /verses/:id/roles` → 200; `GET` reads the roles back.

**Order with the API:** either. Without #2 the API uses its complete paged fallback (C6-S2-GOV-ROLES); with #2 and the old API, nothing calls the new function. The new check refuses only a write that changes `custom_role` to an id the Verse doesn't define; a write that drops or keeps the current id passes, so the old API's writes are unaffected.
