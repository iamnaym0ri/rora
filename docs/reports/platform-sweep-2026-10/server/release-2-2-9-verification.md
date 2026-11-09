# Release 2.2.9: deploy verification (read-only)

`server-verify-deploy` / `server-mw8xp28y-87guj`, on the owner's backend-live confirmation (#2335).
- **Release commit R:** **`4b679c6d2d87ff67f0890fc0ebfed2393c2fe747`** (release-source #2334; product `bd44b3e7`, docs only
  above it). One server fix: PS-FUNC-API-501.
- **Operator receipt:** `evidence/release-2-2-9-application.md` at `1292cdef` on `server/platform-sweep-229-r` (docs only
  over R: 0 paths outside `docs/reports/platform-sweep-2026-10/server/`).

**Verdict: DEPLOY-VERIFIED.** The live deployment matches the receipt and the proposal. PS-FUNC-API-501 is verified
live for the positive paths (the receipt's smoke, confirmed independently from the request log and the database
counts). Its refused cases are proven in source only.
- Nothing was written, deployed, switched or released, and no variable value was read.
- **Production reads:**
  - `/health` and passive public web fetches;
  - Railway and Vercel read-only listings;
  - the API deployment log and one HTTP-log window, aggregated (raw output deleted);
  - the audit role `rora_audit_ro` in one REPEATABLE READ READ ONLY transaction: 79 queries, all recorded in
    `evidence/release-2-2-9-verification/catalog.json`.

## 1. Checks

| Check | Result | Evidence |
|---|---|---|
| `/health` | 200 ok, `deployedSha` = R, 19 workers. Only `essential.account_deletion` is non-ok (`failed`; the audit count shows its error code `deletion_review_pending`, with 2 purged deletions awaiting the owner, as since 2.2.6). Known content `ready`: Arachnid on, PhotoDNA `off`; 0 `not_ready` and 0 `matcher_error` holds | `health.json`, `catalog.json` counts |
| API | `3a0d981b` SUCCESS on R. The prod-pin build `f9960f68` (R) was SKIPPED. Rollback target `9782c7b5` (on `dd94c0f1`): REMOVED with its image kept. Its canRollback=true is carried from the receipt's 06:37Z re-read (the CLI list doesn't show it) | `railway-deployments.json` |
| Embed worker | `8934d6d5` on `1813399e`, unchanged (SLEEPING is its normal idle state). Not deployed: R carries no worker change | `railway-deployments.json` |
| prod-pin, main | `prod-pin` = R (fast-forward from `dd94c0f1`); `main` = `b4642c05`, unchanged | `git ls-remote` |
| Web | `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e` READY production on rorasocial.com, app. and www., unchanged; earlier rollback `dpl_G2q2ZgYM7fpEfDTcj2VF2WoScd7h` READY | `vercel.json` |
| Web content | 6/6 `/.well-known` files 200 JSON with no redirect, bytes = R's source. 18/18 legal pages 200, and `/privacy` carries every current notice with its catalog sha256. The bundle on all 3 hosts carries the 2.2.8 and 2.2.7 markers. R's client = R2.2.8's, so no web deploy was needed | `web.json` |
| Database: no migration | Every 2.2.8 check of 05–50 passes unchanged: A–E (05–47), G (48, 50, 49), 648 ordinary public functions with the same newest five, and target relations, privileges and policies as captured. **66/66 checks pass** | `catalog.json` |
| `get_verse_post` untouched | One signature `get_verse_post(integer,bigint)`, SECURITY DEFINER, definition md5 **`2943e622feeb8ab5b09f9c8831a8f6ca`** (= the 2.2.8 read), still author-only. 2.2.9 fixed the viewer routes in code and left the rpc as it was | `catalog.json` H |
| D-066 | Not applicable: 2.2.9 creates no table or function. The 2.2.8 grants the runtime uses are still held by `service_role` (G) | `catalog.json` G |
| Smoke (receipt), confirmed independently | **Log:** in the HTTP window 06:31–06:35Z on post 3441, like `POST` ×2 → 200, comment `POST` → 200, comment `DELETE` → 200. The board routes answered: create 201, item add 200, item remove 200, delete 200. There were 0 5xx in the window (108 requests). **Database:** rows created since the smoke start (06:32:00Z) = **0** in each of `rora_post_likes`, `rora_comments`, `verse_boards` and `verse_board_items` (`added_at`), so nothing remains. `rora_post_likes` totals 119, as after 2.2.8 | `api-log-aggregate.json`, `catalog.json` I |
| No notification to @rora | The deployment log has 2 WARN lines in 1,815: `activityDebug` `likeVersePost.activity.weird` and `createVersePostComment.activity.weird`, both `write_returned_null`, at the smoke's like and comment. This is the intended 2.2.8 system-author skip (`isOfficialSystemAuthor` returns null). The generic wrapper `activityGuardedWrite` flags any null result as "weird". The receipt read 0 official activity rows before and after. There are 0 ERROR lines | `api-log-aggregate.json`; `verseService.js` 15442, 1574, 6026 (at R) |
| Legal | 357 bindings, `activationAllowed=false`. The two refreshed bindings equal R's blobs (`verseService.js` `bfdb0811…`, `verseModel.js` `024ade60…`). The receipt's legal catalog read (upcoming r10 pair, effective 2026-12-02) is carried | R source, receipt |
| Variables | Not read. The HMAC `9606481ce9f8bc4e` (unchanged at P0 and at the final read) and the variable-name check are carried from the receipt | receipt |
| Verify mismatches | **None** | — |

**Method note (honesty):** the first verifier run checked `verse_board_items` for a `created_at` column. That table has
`added_at` instead, so the run failed on my own check, not on production. I fixed the column map and re-ran it; the
second run is the committed `catalog.json`. Both runs were read-only and rolled back.

## 2. Register

**PS-FUNC-API-501: fixed-unverified → verified** (live positive paths at 2.2.9: receipt `1292cdef` plus this
verification). The refused cases (private 403; Only-me, held, removed, blocked and hidden 404, each with no write) are
proven in source and fixtures only (`viewerPostRoutes229`, run green in the hosted Backend job on R). They weren't
provoked live, because that would need another account's restricted content.

## 3. Observations (not findings)

- **Log noise (P3, backlog):** `activityGuardedWrite` logs a WARN `…activity.weird` / `write_returned_null` for every
  like or comment on an @rora post, because the system-author skip returns null by design. It is harmless, but it hides
  real `write_returned_null` cases. A one-line fix: treat the skip as a skip, not a null write. Not in this release.
- **Feed page-boundary repeat:** the known repeat of one post across a page boundary (receipt; as in 2.2.8). The
  client merges pages by id.

## 4. Carried from the receipt (not re-read here)

- canRollback=true for `9782c7b5` (06:37Z).
- The variable HMAC and the variable names.
- The CI on exact R: 10/10 (Baseline 42572085005, Secret 42572085059, Backend 42572085013).
- The served portal hashes (source-level).
- The restore point `rora-recovery-20261109T041932Z.cms` and its verified off-site copy.
- The smoke's per-account and per-id residue reads.
- The 4 sessions minted and dropped.

## 5. Next

1. Both phones install R2.2.9 in place under `phones-available` (it carries the 2.2.8 client).
2. The owner checks the report sheet on the phones.
3. Then `server-verify-release`.

MAIN UI TOUCHED: none (verification). SWEEP-SOCIAL delta 0 for this turn. The receipt's smoke actions are the operator
session's, ledgered and reversed. Skills used: none.
