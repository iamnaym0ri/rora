# Release 2.2.3 deploy verification (read-only)

- **Task:** `server-verify-deploy`, exec `server-mvzhspx0-mbyeh`, PLATFORM-SWEEP r3, 2 Nov 2026 (16:47–17:00Z).
- **Inputs:**
  - release-source #1804, **R2.2.3 `758c6998ea84b949c58b2170a53b20fbe8b2620d`** (proposal `release-proposal-2-2-3.md` @ R2.2.3, sha256 `411e3e7b…`);
  - the owner's `backend-live` #1807;
  - the grant receipt **`b40b21fc`** on `server/platform-sweep-22-r` (`evidence/release-2-2-3-application.md`, the owner's 2.2.3 grant session, 15:17–16:40Z). It is docs-only on top of R2.2.3: 63 files, all under `docs/`.
- **Coordinator note:** verify read-only against the receipt; 070 is known open (owner: 2.2.4), so confirm by counts only that the same 3 steps fail, that no new step fails, and that nothing is user-visible.
- **Evidence:** `evidence/release-2-2-3-verify/` (`SHA256SUMS` lists every file):
  - `probes.py` / `probes.txt` (passive HTTP: G-0, version, providers, signup, legal catalog, the unauthenticated smoke-ID refusals), `legal-catalog.json`, `health.json`;
  - `railway-api.json`, `railway-worker.json`, `logs-summary.txt` (counts from the API and worker deployment logs; the raw logs are not committed);
  - `vercel-inspect.txt`, `page-hash.py` / `page-hashes.json`, `web-compare.py` / `web-compare.txt`;
  - `catalog-verify.mjs` with `catalog-verify-results.json` and `run.txt`; `admission-brackets.mjs` / `.txt`; `sweep-audit-fns*.mjs` / `.txt` (the helper signatures and the countable-column list the counts rely on);
  - `refs.txt` (`git ls-remote`, the trees, the migration hashes).
- **Method (read-only only):**
  - passive HTTP GETs through Cloudflare, plus direct to the Railway edge (`69.46.46.98`, from `getaddrinfo necap9ra.up.railway.app`) for G-0. No cookie, no session;
  - `railway deployment list` and `railway logs` (logs are read from the Railway-linked directory, which is read only);
  - `vercel inspect` (the cached CLI);
  - `git ls-remote`, `git rev-parse`, `git diff` on fetched commits;
  - **four READ ONLY transactions as the audit role `rora_audit_ro`** (`RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, so there is no privileged fallback; `current_user` = `rora_audit_ro`, `transaction_read_only` on, PostgreSQL 17.6). They read catalog facts, function and constraint source md5s, privilege inquiries, and counts through `sweep_audit.row_count` / `value_counts`. No row was read and no value was printed.
  - No write, deploy, variable read, portal login, phone action or email.

## Verdict: DEPLOY-VERIFIED (review-pass `deploy-verified`, bound to R2.2.3 `758c6998`)

Every check in the coordinator's list matches the receipt. 070 is open exactly as recorded: the same 3 steps fail, no new step was created, and nothing is user-visible. One documentation correction to my own 2.2.2 verification is in §3. It is not a deployment mismatch.

## 1. Checks

| Check (coordinator's list) | Result | Evidence |
|---|---|---|
| `/health` | 200 `status: ok`, **`deployedSha` = `758c6998`**, **19/19 workers ok**; supabase, sessionStore and redis healthy. `drift` 2/2, `essential.media_recheck` 16/16, `essential.account_deletion` 14/16 (the known copy-review wait for requests 3/4; its status is ok; 4 INFO `copy_review_required` lines in the API log) | `health.json` |
| knownContent | **`ready`**: Arachnid Shield enabled; PhotoDNA `not_configured` (by design); evidence key `present`, evidence store `ready`, alert route `present`. Holds: `not_ready` 0, `matcher_error` 0. Window: 3 scans, success rate 1, p95 314 ms; last error none | `health.json` |
| API | **The only active deployment is `51080854-0fe6-44ec-a706-c3ebb9664274`** (SUCCESS, with image, `758c6998`, source `prod-pin`). `a06a51da` is SKIPPED at 16:41:58Z with no image: that is the owner's `prod-pin` move ("No changes to watched files"), and it leaves `51080854` live | `railway-api.json` |
| Embed worker | **The only active deployment is `8cba9d56-433e-4431-b69b-ceab29cd781c`** (SLEEPING, on `e298456f`); there is no newer worker deployment, so it is **unchanged**. Its tree at R2.2.3 (`f2e7284e`) equals R2.2.1's, as the proposal says (§3.5) | `railway-worker.json`, `refs.txt` |
| `prod-pin` / `main` | **`prod-pin` = `758c6998`** (the owner's part-B move, after the receipt); **`main` = `b4642c05`** (unchanged; an ancestor of R). `server/platform-sweep-22` = `f33abfde`, `-22-r` = `b40b21fc` (the receipt), `server/platform-sweep-r` = `5549b386`: all as expected | `refs.txt` |
| Trees | backend-logic `89f41c94`, shared `5738bfc0` and admin portal `44ae2b9c` = server-source `f33abfde`; rora-frontend `2ad3fc79` = android `f147a603`. SQL from R2.2.2 to R2.2.3: exactly the 4 files of 28 and 29. Hashes: 28 `83414ca8…` (rollback `a90c92ec…`), 29 `6c0e95a3…` (rollback `7361df0e…`), the same as the receipt's P0 | `refs.txt` |
| API logs | `51080854`, 16:16:41Z–16:55:58Z: 1,215 lines, **1,214 INFO, 0 ERROR, 0 WARN** (1 non-level line). 0 lines for `authorize_owned_media`, `reader_work_file`, `42501`, `42883`, `23514`, `PGRST`, `media_withhold`. **96 INFO `Media cleanup will retry` lines** (`kind=resource`, `step=resource_row_scrub_failed`, `pgCode=23502`): the known 070 retries (§2). The only 4xx in the log are 6 `Share API resolve rejected` lines: the smoke's 3 (403) and my own 3 probes (404) | `logs-summary.txt` |
| Worker logs | `8cba9d56`: 166 lines since the 2.2.3 deploy, **0 `[ERROR]`/`[ERRO]`/`[WARN]`/Traceback**; 0 since migration 29 (15:48Z). See §3 for 8 older `[ERRO]` lines from 2.2.2 | `logs-summary.txt` |
| Web | **`dpl_Gn6ydkAcNNfzZFeZEY5kcD6Vhs9Z`**, production, Ready, on rorasocial.com, app. and www. (`vercel inspect`). The receipt's Vercel API read gives `gitSource.sha` = R2.2.3. `vercel inspect` shows no git source, so I also compared content: **`/privacy`, `/terms`, `/child-safety`, `/community-guidelines`, `/contact` and `/delete-account` as served are byte-identical to my local build of R2.2.3**, once the bundle file name is normalised (it is set by build-time env values). The build is the assembly's archive of `2b3db113`; its `rora-frontend` source equals R2.2.3's (`diff -rq` exit 0) | `vercel-inspect.txt`, `web-compare.txt` |
| `/privacy` hashes | 13,727 bytes on all three hosts (www. answers 307 to the apex). The paragraph hashes equal the catalog: **`safety-checks-interim` `254dba5b…`**, **`release-2-interim` `a555c602…`**, **`backups-interim` `4d97ea25…`**. Each catalog hash recomputes from its own paragraphs. `shared/legal/catalog.json` is unchanged from R2.2.2, so the hashes are **unchanged** | `page-hashes.json` |
| Migration 28 (732) | **8/8**, all against the reviewed body:<br>- `md5(pg_get_functiondef(authorize_owned_media_v4))` = **`24efe4ded642666129bc61c2e184ef2d`**;<br>- the marker `/* PS-SWEEP 28 732 */` occurs 3 times, and none of the three original anchors remains;<br>- v4 is owned by `postgres`, SECURITY DEFINER, `search_path=public`;<br>- v4 and `authorize_owned_media` EXECUTE: {postgres, service_role} only;<br>- `authorize_owned_media` still calls v4 only;<br>- privilege inquiry: `service_role` may execute `authorize_owned_media`; `anon` and `authenticated` may not | `catalog-verify-results.json`, `run.txt` |
| Migration 29 (070/069) | **13/13:**<br>- `verse_resources_content_chk` VALID, md5 **`ea9eee9a…`**; the three live branches (link url, text body, file/image/pdf storage key) are kept, `OR (status = 'deleted'::text)` is added, and it is the only constraint of that name;<br>- `settle_deleted_resource_admission` is AFTER UPDATE OF `status`, row, enabled, executing `settle_deleted_resource_admission_v1`;<br>- the function is owned by `postgres`, SECURITY DEFINER, `search_path=pg_catalog, public`, EXECUTE {postgres} only (the parsed REVOKE from PUBLIC, anon, authenticated and service_role all hold);<br>- privilege inquiry: `service_role` may not execute it (the receipt's 42501).<br>**Backfill:** the whole `media_admissions` table is **1 `cancelled` + 51 `released`**, and **exactly 1** admission was updated in [15:48:00Z, 15:49:00Z): it is `cancelled`. That is 29's NOTICE count of 1. No admission is `checking` or `awaiting_review`, so there are **0** operational holds anywhere, deleted resources included. `moderation_media_jobs`: `done` 79, `skipped` 51, 0 `pending` | same; `admission-brackets.txt` |
| Migrations 28/29: D-066 | The audit role cannot `SET ROLE service_role`, by design. So the runtime reads are the receipt's: as `service_role` (READ ONLY), `authorize_owned_media(<random uuid>, 0)` executes with 0 rows, and `anon`/`authenticated` get 42501; `service_role` sees 29's trigger and gets 42501 on the function. Here I confirmed them with the live privilege inquiries above, and the 2.2.3 API's own log shows 0 `authorize_owned_media`, `42501` or `42883` errors. **The live room image for 732 (28's part b) is for the phones' install** | receipt §2, §3; `logs-summary.txt` |
| Migrations 22–27 | **unchanged: 576/576** (22 89, 23 66, 24 262, 25 59, 26 50, 27 50), the same checks as the 2.2.2 verification, on files byte-identical to R2.2.2's. **Total 597/597, 0 failed** | `run.txt` |
| Re-check | **ON, cycle 1 complete**: one cycle started and one completed since the switch; **511** items checked since 20:05:47Z on 1 Nov; 0 since the completion at 00:24:23Z, because the next cycle waits for the minimum interval. `media_recheck_mode_log` has 1 entry. `essential.media_recheck` 16/16 runs on `51080854` | `run.txt`, `health.json` |
| Withholds | **0** withholds and **0** withhold events (whole table, since the switch, and since the 2.2.3 deploy) | `run.txt` |
| `/auth/providers` | Google, Discord, **Apple `available: true`** | `probes.txt` |
| G-0 | Direct to the Railway edge: `legal/catalog`, `app/version-policy`, `auth/signup/mode` and `auth/providers` all **403 `origin_not_allowed`**; `/health` direct 200 on `758c6998` (exempt). Through Cloudflare: all 200 | `probes.txt` |
| Version floor | ios and android: `minimumVersion: null`, `updateRequired: false`, `storeUrl: null` | `probes.txt` |
| Country gate | `/auth/signup/mode` through Cloudflare: `{mode: public, available: true}`. The visitor-country header reaches the API; no header value was read or logged | `probes.txt` |
| Legal | `current` is **unchanged** (`terms:2026-03-12:0fd2e027…`, `privacy:2026-09-05:067c5d43…`), so nothing was activated. `upcoming` is the v2 pair (`…r9:55c1b023…`, `…r9:9540fa37…`), `effectiveDate` **2026-12-02**, 31 days' notice, published 31 Oct 15:47:40Z, notified 15:49:18Z. Interim notices: `safety-checks-interim`, `release-2-interim`, `backups-interim`. `release.json` at R2.2.3: **`activationAllowed=false`**, 356 source bindings, 14 requirements | `probes.txt`, `legal-catalog.json` |
| Unauthenticated refusals (the receipt's smoke IDs only) | Posts **3503, 3504, 3505**, persona 378, Verse 293. Post Focus, the persona profile list, the watch page, comments, the Overview content, the Verse post pool and `aesthetic/posts/get` all answer **401 `unauthorized`**, with no tag or id in any body. The public share resolver answers **404 `verse_post_not_found`** (the posts were deleted in S10; before that it answered 403 `verse_post_not_public`) | `probes.txt` |
| Rollback chain | **API:** `3cd52db2` (REMOVED, with image, R2.2.2) → `e5fde932` (REMOVED, with image, R2.2.1) → `f2b5aab7` (REMOVED, with image, R2.2) → `98264d5f` (REMOVED, with image, R2.1). Superseded deployments that keep `imageDigest` remain rollback targets. `446995f5`, `79b56524` and `4d2327da` do not appear in the list. **Web:** `dpl_BkGhTMSNtLjex8VdPnVpJymb5bp9`, production, Ready. **Migrations:** 29's and 28's rollback files exist at R (hashes above), are not applied, and are needed only if a migration misbehaves. Once the phones have 2.2.3, an API rollback is the owner's decision | `railway-api.json`, `vercel-inspect.txt` |

## 2. 070 (known open; owner: 2.2.4): counts only

| Read (audit role, `sweep_audit.row_count`) | Count |
|---|---|
| `media_removal_steps`, whole table | **3** |
| …completed (`completed_at` set) | **0** |
| …so open | **3**, the receipt's 3 (`c51ea882`, `44838202`, `46b2756c`: open at P0, at 15:49Z and at 16:28Z by the privileged reads) |
| …requested since migration 29 (15:48:32Z) | **0** |
| …requested since the 2.2.3 deploy (16:13:03Z) | **0** |
| …next attempt at or after 10 minutes ago (still retrying) | **3** |
| …requested since 2 Nov 00:00Z | 3 |

- **Only the same 3 steps fail.** The table holds exactly 3 steps, none completed, and none was requested since 29. So no new failing step exists.
- **The failure is the recorded cause.** The API log has 96 `resource_row_scrub_failed` / `23502` retry lines in 39 minutes: 3 steps, about once a minute each. The catalog still has `verse_resources.storage_access_mode` NOT NULL, which is the cause the receipt found. 0 lines carry `23514`, so 29 removed the CHECK blocker.
- **Nothing is user-visible:**
  - no new removal was requested, so no new resource is affected;
  - the API log has 0 ERROR/WARN, and its only 4xx are the smoke's and my probes;
  - the 3 resources are `deleted`, their storage objects number 0, and their fences are `removed`. These are the receipt's privileged reads (P0, and S4 at 16:28Z). The audit role cannot read those rows, so they were not re-read here.
- **The fix stays as the receipt states (2.2.4, reviewed relay path):** the scrub must not null `storage_access_mode`, and the pgproof table must carry the live NOT NULL.

## 3. Correction to my 2.2.2 deploy verification (documentation only)

- **What I reported:** `release-2-2-2-deploy-verification.md` §1, "Worker logs" said 0 `[ERROR]`/`[WARN]`/Traceback lines for `8cba9d56`.
- **Why it was wrong:** that grep matched `[ERROR]` only. The worker's log level tag is the four-letter `[ERRO]`.
- **What was missed:** the same deployment's log has **8 `[ERRO]` lines** from 04:52:23Z to 05:20:22Z on 2 Nov, all `Could not read object for screening` (`error_type="HTTPError"`). No id appears in these lines.
- **What they fit:** the 2.2.2 smoke's Reader-file discard and deletion (S5/S6, about 04:4xZ), where the worker could not read an object that had just been removed. That object's files-hold admission was left `screening_unavailable` (`7c1f0cca`), and migration 29 settled it at 15:48Z. This fit is not proven by id.
- **Now:** there are 0 such lines after 05:20Z, 0 since 29 and 0 since the 2.2.3 deploy. This verification greps for `[ERRO]` as well.

## Not re-read here, and why (none is a mismatch)

- **The D-066 `service_role` executions and the 3 resource rows' status, objects and fences.** These need `SET ROLE service_role` or row reads, and the audit role has neither. They are carried from the receipt's privileged READ ONLY reads and confirmed here by privilege inquiries and counts.
- **The web deployment's `gitSource.sha`.** `vercel inspect` does not expose it. The content match with my R2.2.3 build and the receipt's Vercel API read cover it.
- **The Overview owner projection (735).** As the receipt notes, it cannot be observed for a self-Verse persona. It rests on the fixtures and the phones.
- **The off-site backup.** It is not in this release's change set and was not re-read. The restore point `rora-recovery-20261102T041828Z.cms` is the receipt's.

## Register (proposed states)

| ID | State |
|---|---|
| PS-FUNC-API-732 | **server half live on R2.2.3** (28 verified here); the room image on both phones remains for the 2.2.3 installs |
| PS-FUNC-API-070 | **open** (known, owner: 2.2.4): only the 3 recorded steps, 0 new, nothing user-visible |
| 069 settle (migration 29 backfill) | **live**: 1 admission cancelled, 0 operational holds |
| PS-SEC-API-071, PS-FUNC-API-734, 735, 736, PS-SEC-API-737, PS-FUNC-API-072, PS-TEST-API-738, PS-TEST-API-739, R222-A1 | **live on R2.2.3** (smoke S2, S3 and S10 in the receipt; the refusals re-checked here); to be closed at `release-verified` after the phones |
| flaky `protectedTokens.test.mjs:134` (receipt §1) | P3, open (test only) |

## Next

- Both phones build R2.2.3 and install it in place under `phones-available`, with:
  - **732:** a room image in a Verse 1–4 room;
  - the cross-account reader rule (the other phone does not see a held or Only-me post);
  - the author's Post Focus of a fresh post;
  - 733, 731, R222-A1 and R222-A2;
  - benign generated images only, reversed afterwards.
- Then `server-verify-release` bound to R2.2.3.
