# Read-only live catalog reads before writing migration 27 (exec server-mvyh2y03-3pxog, 1 Nov 2026)

Identity: the audit role `rora_audit_ro` through `evidence/catalog/ro-client.mjs` (`RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY`, `transaction_read_only = on`). Catalog only; no table row, no value.

Queries (verbatim):
1. `SELECT c.relname, t.tgname, pg_get_triggerdef(t.oid) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('verse_resources','rora_posts') AND NOT t.tgisinternal`
2. `SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.verse_resources'::regclass`
3. `SELECT to_regclass('public.composer_stage_consumers'), to_regclass('public.verse_resource_stage_consumers')`
4. `SELECT p.oid::regprocedure, pg_get_functiondef(p.oid), p.prosecdef, pg_get_userbyid(p.proowner), p.proconfig FROM pg_proc p ... WHERE proname IN ('mutate_reader_work_v1','finalize_media_upload_reference_v1','media_reference_guard_v1')`
5. `SELECT attname, format_type(atttypid, atttypmod) FROM pg_attribute WHERE attrelid IN ('public.rora_posts','public.verse_resources')` (names and types)
6. `SELECT pg_get_functiondef(...)` for `media_reference_guard_v1`, `guard_account_content_write`, `media_reference_write_v1`, `media_authority_change_v2`, `queue_deleted_resource_media_v1`

Results (names only):
- `rora_posts` triggers: guard_account_content_write, media_cache_invalidation, media_reference_fence, media_reference_index, media_upload_finalize, record_client_operation, rora_posts_enforced_classification, rora_posts_publication_edit_hold, rora_posts_publication_hold.
- `verse_resources` triggers: guard_account_content_write, media_cache_invalidation, media_reference_fence, media_reference_index, media_upload_finalize, queue_deleted_resource_media.
- `verse_resources` CHECKs: content, moderation (clean|removed), status (active|archived|deleted), storage_access_mode (public|private), title, type, visibility (owner_only|members|public); PK id; FK recipe_instance_id.
- Columns used by 27: rora_posts id bigint, user_id integer, verse_id text, verse_subaccount_id integer, visibility text, metadata jsonb; verse_resources id uuid, verse_id bigint, created_by_user_id bigint, status, moderation_status, visibility text, metadata jsonb.
- Migration 26's table is not live yet (expected: applied at the 2.2.2 grant).
- `mutate_reader_work_v1` (definer, owner postgres): the live body is **byte-identical** to `TRACK_B_2026-10-03_publication_gate_edits.sql` (sha256 of the body cfb5d1370a487d65c4a1562fb3dbbf99ddb190ada013c9c0ba54a0b7d38e5764, length 10985; equal: True). Migration 27 does not change it.
- The guards the promotion UPDATE fires (`media_reference_guard_v1` → `guard_media_reference_values_v1`, `guard_account_content_write`) compare media reference values and the account state; the promotion changes neither.
