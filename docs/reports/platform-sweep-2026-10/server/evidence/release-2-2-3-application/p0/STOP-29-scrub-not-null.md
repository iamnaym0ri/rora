# PLATFORM-SWEEP release 2.2.3: STOPPED after migration 29 (2 Nov 2026, 15:53Z)

**Applied and verified:** migrations 28 and 29. **Not done:** the API deploy, the web deploy, the smoke, the receipt commit. Production runs R2.2.2 (API `3cd52db2`, web `dpl_BkGhTMSNtLjex8VdPnVpJymb5bp9`, worker `8cba9d56`); `prod-pin` = `a69e9868`. No code was edited.

## What ran

- **P0 MATCH** (15:43–15:47Z), after the owner re-ran the flaky CI job: `rel.mjs ci R2.2.3` ok (Rora Baseline Checks 41468419663 attempt 2, Secret Scan 41468420153, Rora Backend Suites 41468419831: every required job success); `/health` ok on R2.2.2 19/19; API `3cd52db2` the only active (canRollback), 1 trigger, variables `9606481c`; envnames 13/13; worker `8cba9d56` 0 triggers; web `dpl_BkGhTMSN…` on the three hosts; §1.3 trees all equal; legal 356/356, `activationAllowed=false`; migration hashes 28 `83414ca8…`/`a90c92ec…`, 29 `6c0e95a3…`/`7361df0e…` MATCH; prerequisite reads all PASS (`p0/prereq223.json`).
- **Restore point:** `rora-recovery-20261102T041828Z.cms` (local + off-site `copied`/`download`).
- **Migration 28** (15:47:53–15:47:55Z, exit 0): verify **10/10**: v4 md5 **`24efe4ded642666129bc61c2e184ef2d`**, the marker 3×, no original anchor left, owner/SECURITY DEFINER/`search_path=public` kept, EXECUTE {postgres, service_role}; D-066: `service_role` (READ ONLY) executes `authorize_owned_media` (a set; 0 rows for a nonexistent object), anon/authenticated 42501. API logs since: 0 ERROR/WARN.
- **Migration 29** (15:48:32–15:48:34Z, exit 0; NOTICE **`PS-SWEEP 29 backfill: 1 admission(s) of deleted resources settled`**, = the expected 1): verify **15/15**: `verse_resources_content_chk` VALID with the three live branches and `OR (status = 'deleted'::text)` (new md5 `ea9eee9a…`); `settle_deleted_resource_admission` AFTER UPDATE OF status, row, enabled; the function SECURITY DEFINER, `search_path = pg_catalog, public`, EXECUTE {postgres}; admission `7c1f0cca` `cancelled`; 0 operational holds on deleted resources. Deletion manifest 6/6 (128/136).

## What failed: 29's D-066 (the scheduler completes the 3 open removal steps)

- After 29 the R2.2.2 API's scheduler retried the 3 steps at 15:48:46Z, 15:49:46Z, 15:51:01Z and 15:52:16Z (and again since); **every attempt still failed** (`kind=resource`, `media_cleanup_failed`; attempts 526→529, 466→469, 527→530). The CDN invalidation reached `complete` at 15:50:02Z and the failures continued. Open resource steps: **3** (`apply/removal-steps-watch.jsonl`).
- **Cause (live catalog, read-only):** `verse_resources.storage_access_mode` is **NOT NULL** (`2026-06-21_verse_resource_private_storage.sql`: `ADD COLUMN storage_access_mode text NOT NULL DEFAULT 'public'`). The scrub patch sets `storage_access_mode: null` (R2.2.2's inline patch and R2.2.3's `resourceCleanupPatch.js` are the same fields). So the final UPDATE fails the NOT NULL (23502) whatever the CHECK says. Migration 29 removed the first blocker (23514) and exposed this second one.
- **Why the reviewed proof passed:** `tests/resourceDeletionCompletes.pgproof.mjs` builds its own `verse_resources` with `storage_access_mode text` (no NOT NULL), so the live column rule was not in the proof.
- **Deploying R2.2.3 would not fix it:** its patch nulls the same column; it would only name the step (`resource_row_scrub_failed`, pgCode 23502) in its error.
- **User impact:** none new. The 3 resources are `deleted`, their storage objects are already gone (0) and fenced `removed` (P0); only the row scrub keeps retrying, as it has since 2.2.2.

## What each rollback would do (none was run)

- **29's rollback** (`7361df0e…`): lock first; drop the settle trigger and function; restore the old CHECK (VALIDATED: no row was scrubbed); the cancelled admission stays cancelled. It gains nothing (the scrub fails either way) and loses the settle of future deleted resources' operational holds (069 extension).
- **28's rollback** (`a90c92ec…`): restore md5 `1592aaed…`. It brings back 732 (room images refused in Verses 1–4). 28 is verified and not involved.
- **API / web:** not deployed; nothing to roll back.

## The fix (not made here: no code edits in this grant)

The scrub must not set a NOT NULL column to NULL (e.g. keep `storage_access_mode`, or set it to `'private'`), or a migration must allow it for deleted rows; and the pgproof's table must carry the live NOT NULL (better: build it from the live catalog). Through the reviewed relay path.
