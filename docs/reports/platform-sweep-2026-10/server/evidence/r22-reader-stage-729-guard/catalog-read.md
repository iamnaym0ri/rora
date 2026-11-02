# Read-only live catalog reads (exec server-mvykkckt-tzeka, 2 Nov 2026)

Identity: `rora_audit_ro` through `evidence/catalog/ro-client.mjs` (`RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, `REPEATABLE READ READ ONLY`). Catalog only.

1. `SELECT pg_get_functiondef(p.oid) FROM pg_proc ... WHERE proname IN ('decide_reviewed_post_v1', 'post_review_version_v1')`:
   - the live bodies are **byte-identical** to `MEDIA_SAFETY_2026-10-06_09_human_decisions.sql` and `TRACK_B_2026-10-05_reviewed_post_decisions.sql`;
   - the proof loads exactly those files.
2. `SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.moderation_subject_state'::regclass AND NOT tgisinternal`:
   - result: `media_cache_invalidation`, `media_safety_release_guard`;
   - the new `reader_work_file_release_guard` is a third, independent BEFORE UPDATE trigger.
3. Error handling, from source:
   - SQLSTATE `RMS01` is already mapped to a typed 409 by `moderation/repository.js` (`mapAdmissionGuardError`) and `mediaSafety/humanAdmissionDecision.js`;
   - `privilege/reviewedPostService.js` now maps `reader_work_file_release_required` to 409.
