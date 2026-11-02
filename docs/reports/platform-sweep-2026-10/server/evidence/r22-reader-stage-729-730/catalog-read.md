# Read-only live catalog reads for the 729 coupling (exec server-mvyj31y0-2im91, 1 Nov 2026)

Identity: `rora_audit_ro` through `evidence/catalog/ro-client.mjs` (`RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, `REPEATABLE READ READ ONLY`, `transaction_read_only = on`). Catalog only; no row, no value.

Queries:
1. `pg_attribute` and `pg_constraint` (c, u, p) for `moderation_subject_state`, `moderation_events` and `media_admissions`.
2. `pg_trigger` for the same three tables.
3. `pg_get_functiondef` for:
   - `rora_post_publication_hold_v1`, `media_safety_release_guard_v1`, `media_safety_admission_job_v1`;
   - `guard_media_reference_values_v1`, `media_reference_row_v1`, `authorize_public_resource_media_v3`, `request_media_removal_v1`;
   - the names of the `media_safety_*` functions.
4. Foreign keys referencing `verse_resources`.

Results (names only):
- `moderation_subject_state`:
  - visibility values: visible, soft_hidden, quarantined, removed;
  - decision values: clean, flagged, pending_review, actioned;
  - triggers: `media_cache_invalidation` (AFTER) and `media_safety_release_guard` (BEFORE UPDATE). The guard checks open admissions of the SAME subject only.
- `moderation_events` event types include `auto_removed` and `cleared`; actor types include `system`.
- `media_admissions`:
  - states: checking, awaiting_review, refused, released, cancelled, superseded, failed;
  - triggers: `media_safety_admission_job` (AFTER INSERT OR UPDATE OF state), `media_safety_admission_supersede` (AFTER INSERT) and `media_safety_write_guard` (BEFORE).
  - A Resource refusal only sets `state` (migrations 08 and 09); the Resource row does not change, so the coupling watches `media_admissions`.
- `rora_post_publication_hold_v1` live body = `TRACK_B_2026-09-23_publication_gate.sql`.
- `media_reference_row_v1` for `verse_resources` depends only on bucket, key and status/deleted, so changing `verse_id` leaves the reference row unchanged. `authorize_public_resource_media_v3` joins `verses` on `verse_id`, so a negative id is unreachable.
- Only `verse_resource_links` references `verse_resources`; stages have no links.
