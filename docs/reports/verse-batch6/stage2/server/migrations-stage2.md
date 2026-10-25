# Stage 2 migrations (VERSE-B6S2): written, proven, NOT applied

Each migration below is written in the repository and proven on a disposable PostgreSQL. **None is applied.** They are applied only at release (B6-2.13), under the owner's written grant, in the server's direct session. Never through the relay. The release proposal lists them in this order.

| # | File | sha256 | Purpose | Sensitivity | Proof | State |
|---|---|---|---|---|---|---|
| 1 | `backend-logic/scripts/sql/B6S2_2026-10-26_channel_hub_multi_attachment.sql` | `7386eb3227436a0bbbe7bee2d320c6a015785beb3538f9278271f2dfa34b1cd6` | W-2: up to five attachments per Channel Hub message (C6-S2-W2) | widens two CHECKs on existing tables; patches two SECURITY DEFINER functions by exact token (refuses on drift); adds a nullable column; adds one function. No DROP, no row rewrite, no backfill. Pre-approved (owner, 25 Oct); named for the owner's grant | disposable `postgres:17`, 25/25: `stage2/evidence/s2-w2-multi-attachment-pgproof.txt` | written + proven |
| 1r | `backend-logic/scripts/sql/B6S2_2026-10-26_channel_hub_multi_attachment.rollback.sql` | `9d314a2d6c039af4632e1f0a2b7ee95413db91bab6d86ba4e4af9dd1c1eb7600` | rollback of #1 | refuses while any multi-attachment row exists; keeps the column (data retention) | the same proof, M8 | written + proven |

**Owner-run checks after applying #1** (read-only):
1. `pg_get_constraintdef` of `channel_hub_attachment_stages_ordinal_slot_chk` (0–15) and `channel_hub_message_attachments_ordinal_position_chk` (0–4); no `CHECK ((ordinal = 0))` left on either table.
2. `channel_hub_send_receipts.attachment_stage_ids` exists, `uuid[]`, nullable.
3. `pg_get_functiondef` of `allocate_channel_hub_attachment_stage` contains `p_ordinal NOT BETWEEN 0 AND 15`; that of `get_channel_hub_attachment_access_target` contains `ANY(coalesce(r.attachment_stage_ids`.
4. `has_function_privilege`: `service_role` may EXECUTE `apply_channel_hub_message_send_v2(...)`; `anon`, `authenticated` and PUBLIC may not.
5. The runtime identity's read (D-066 sense): the backend calls v2 as `service_role`. One fixture-free check is `SELECT has_function_privilege(current_user, ...)` from the API's connection.
6. **Before** the drift guard runs: the live definitions must still contain exactly one `OR p_ordinal <> 0 OR` and one `AND r.attachment_stage_id=s.id`. If the live catalog drifted, the migration stops and changes nothing.

**Enabling** (after the owner's live receipt): android sets `CHANNEL_HUB_ATTACHMENT_RELEASE.maxFiles = 5` with the receipt in the same commit, and the iPhone build carries it. Release smoke: one 3-image send on a fixture Verse in the owner's direct session. It checks that the media-admission hold covers all three, and that each image's bytes are held until release, then served.
