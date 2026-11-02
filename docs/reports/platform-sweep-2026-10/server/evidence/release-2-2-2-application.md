# PLATFORM-SWEEP release 2.2.2: application receipt (owner grant, 2 Nov 2026)

- **Release commit R2.2.2:** `a69e98682a25c5ad6f5e21218ba994c8e9228e5b` on `server/platform-sweep-22-r` (release-source #1757; product commit `67452fb5` + one docs commit), following `release-proposal-2-2-2.md` at R2.2.2, in its order.
- **Where:** the owner-granted direct session on rora-Server, in its own clone (`~/rora-ps-release22/wt`, fast-forwarded from the 2.2 receipt `d2132d35` to R2.2.2) and a git archive of R2.2.2 (`~/rora-ps-release222/src`, 40,366 files = the tree). The shared checkout `~/projects/rora-main-b4` was not switched, edited or committed in; `~/projects/rora` was only read (the backend `.env`, for credentials).
- **No code was edited in this session** (the grant authorizes none). `prod-pin` was not moved; the worker, the portal, the variables, the re-check switch and the off-site backup were not touched.
- **Times:** all UTC, 04:23Z–04:58Z on 2 Nov.
- **Evidence:** `evidence/release-2-2-2-application/` (tools with their diffs against the reused originals and `tools-sha256.txt`, logs, catalog results, the smoke ledger).

## Result

| Unit | Result | Rollback target (proposal §5 order) |
|---|---|---|
| **Migration 26** `composer_stage_consumers` | **applied and verified, 55/55**; D-066: `service_role` refused (42501, by design) and the live runtime proof in S2/S3 | step 4: `…_26_….rollback.sql` (`688677d8…`), **after** the API rollback; keeps the table (3 consumption rows now exist) with the guard off |
| **Migration 27** `reader_work_file_stages` | **applied and verified, 56/56**; D-066: `service_role` sees the 3 triggers, no EXECUTE on any definer (42501); the live runtime proof in S5/S6 | step 1: `…_27_….rollback.sql` (`ebfd23ae…`), **before** the API rollback; fences never-published picks, keeps both guards |
| **API** | **`3cd52db2-d3d7-4741-ad88-9c9680db3c9c`**, SUCCESS on **R2.2.2**; `/health` ok, 19/19 workers; G-0 holds | step 2: Railway rollback to **`e5fde932-bf87-413e-b88e-4d4589892014`** (R2.2.1, the P0 deployment) with `tools/rollback-api222.mjs`; then `f2b5aab7-3161-429f-ba55-8fb2b23b29e3` (R2.2), then `98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0` (R2.1). Never `446995f5`, `79b56524` or `4d2327da`. **After the phones install 2.2.2, an API rollback is the owner's decision** (§4 of the proposal) |
| **Web** | **`dpl_BkGhTMSNtLjex8VdPnVpJymb5bp9`** (R2.2.2) READY on rorasocial.com, app. and www.; both interim notices live | step 3: promote **`dpl_3NQNSjGc6T4wBfoS8GbD7g2G4h3g`** (the P0 production, same notices), right after step 2 |
| **Embed worker** | not deployed (§3.5): **`8cba9d56-433e-4431-b69b-ceab29cd781c`** on R2.2.1, unchanged; it served all 3 new `message_stage` prescreens | — |
| **Smoke** | **S1–S6 and S8–S11 pass; S7 not run** (no Look Into thread for account 50; none created). Four expectation mismatches in the proposal's §3.7 wording are recorded in §6, none a defect | — |
| Restore point | **`rora-recovery-20261102T041828Z.cms`**: local, and off-site `copied` / verified by download (04:19:16Z) | — |

## 1. P0 (04:23–04:27Z, read-only): MATCH

| Check | Result |
|---|---|
| **CI** (`rel.mjs ci R2.2.2`, `ciGate.mjs` `91201d7b…`, ok=true) | Rora Baseline Checks **41382103666**, Secret Scan **41382103653**, Rora Backend Suites **41382103588**: **all 10 required jobs success** on push runs of the exact sha (attempt 1). Every job that ran is success; `Public Schema Exposure Gate` is skipped by its own `if:` (main/PR only), as on every role-branch push since R2.1 |
| `/health` | 200 ok, `deployedSha` R2.2.1 `e298456f…`; 18/19 workers ok, the one `failed` = `essential.account_deletion`, the known copy-review wait named by the proposal (not a mismatch); knownContent `ready`, holds 0/0 |
| API active deployment | **`e5fde932-bf87-413e-b88e-4d4589892014`**: SUCCESS, R2.2.1, prod-pin, canRollback; the only active one. **The deploy's prior and the API rollback target** |
| Triggers / variables | exactly 1 (`prod-pin`); `origin/prod-pin` = `e298456f`; variables fingerprint `9606481ce9f8bc4e` |
| `envnames` | 13/13 present (the L1 five, `RORA_ERROR_TRACKER_DSN`, `RORA_ORIGIN_LOCK_SECRET`, the six `APPLE_*`; names only) |
| Embed worker | `8cba9d56` on R2.2.1 (SLEEPING), 0 triggers, worker variables `0e38658832554144`, `/health` ok |
| Web | production **`dpl_3NQNSjGc6T4wBfoS8GbD7g2G4h3g`** READY on rorasocial.com, app. and www.: **the web rollback target**. (The Vercel CLI session had expired at 02:01Z; `vercel whoami` from the cached CLI renewed it through its own refresh token, as in 2.2.) |
| R2.2.2 | branch head = R2.2.2; R2.2.2^ = `67452fb5`; `git diff --name-only 67452fb5 R2.2.2` = the 4 docs files under `server/` |
| §1.3 trees | all equal: backend-logic `8a482415`, shared `74a1449e`, .github `699fa62a` = `85990d77`; rora-frontend `64be3318` = `65c5bb7a`; ios `50736967` = `35b27392`; embed-worker `f2e7284e`, infra `f4f81a22`, scripts, portal, priv-portal-dist, landing, waitlist, android = R2.2.1. Files vs R2.2.1: 34 / 1 / 1 / 43. Outside `rora-frontend` and the android docs, `67452fb5` = `85990d77` (0 files). Locks `c71cf5a5…`, `2105a67b…`, `3181c4b5…` unchanged; `git.deploymentEnabled: false` ×3 |
| Legal | `assertLegalArtifactIntegrity({verifySources: true})` PASS, **352** bindings, `activationAllowed=false`, effectiveDate 2026-12-02; `checkLegalRelease` = the 4 inherited issues |
| Hashes | `rel.mjs` `83ab9619…`; 26 `5a23d17e…` / `688677d8…`, 27 `73112ee4…` / `ebfd23ae…` (forward / rollback): all MATCH. Since R2.2.1 the SQL directory changed in exactly these 4 files |
| Re-check (recorded only) | mode `on`; **cycle 1 complete** (started 1 Nov 20:06:23Z, completed 2 Nov 00:24:23Z; 511 checked, 0 due); withholds `{complete: true, count: 0}` |
| Prerequisite reads | `p0/prereq222.json` (every query and result). As `rora_audit_ro`, READ ONLY: **all PASS**:<br>- **26:** `composer_stage_consumers`, its function and its triggers absent; `media_upload_stages` with `id uuid`, `intended_use`, `status`, `bucket`, `object_key`; `finalize_media_upload_reference_v1` and both `media_upload_finalize` triggers present; the three functions 26 calls present;<br>- **27:** the six functions, the four triggers and `reader_work_file_stage_closed_v1` absent; `rora_posts_publication_hold` present; the columns 27 reads present on `rora_posts`, `verse_resources`, `media_admissions`, `moderation_subject_state` and `moderation_events`; `account_is_hidden` present;<br>- **live bodies = the reviewed definitions:** `pg_proc.prosrc` byte-identical (md5 and length) to the body in the repo file for `mutate_reader_work_v1` (`TRACK_B_2026-10-03_publication_gate_edits.sql`, 10,985 chars), `post_review_version_v1` (`TRACK_B_2026-10-05_reviewed_post_decisions.sql`, 625), `decide_reviewed_post_v1` (`MEDIA_SAFETY_2026-10-06_09_human_decisions.sql`, 11,443) and `rora_post_publication_hold_v1` (`TRACK_B_2026-09-23_publication_gate.sql`, 2,206).<br>The row counts the audit role cannot make (it counts whole tables only), as the database owner in a READ ONLY transaction, counts and ids only: composer stages before 2.2.2 = **0**; `verse_resources` with authority `reader.work_file` = **0**; fenced rows = **0** |
| **D.1** | account 50 already owns **12** Reader Verses (217–223, 227–229, 238, 291). The proposal creates one only "if none exists", so **none was created**: the smoke used **Verse 229** (`the-long-field-g6tmc`, active, invite-only, 50 the only member, 0 posts and 0 resources; its Reader runtime answered 200). It is left as account 50's test content, as it was |

## 2. The restore point (§3.2, before 26)

Data host (read only, 04:27:34Z): newest point **`rora-recovery-20261102T041828Z.cms`** (succeeded 04:18:51Z, 45.1 s, 261,965,852 bytes, 513 objects); **`offhost.state = copied`, `verified = download`** at 04:19:16Z (the 04:15Z timer run made the copy itself); review clean; 7 local points; `offsite-backups` holds 2 points (1 Nov 18:49Z and 2 Nov 04:18Z).

## 3. Migrations 26 then 27 (owner-approved), each verified before the next

`tools/apply222.sh <n> <sha>` (the 2.2 `apply22.sh`, retargeted; diff in the evidence): sha-check against R2.2.2's export, then `psql -X -v ON_ERROR_STOP=1 -f <file>` (postgres:17 client) **exactly as written**, in each file's own `BEGIN ISOLATION LEVEL READ COMMITTED; SET LOCAL lock_timeout = '5s'; … COMMIT`. No lock wait occurred. Verification: `tools/verify-mig222.mjs` (the 2.2 `verify-mig22.mjs` with the §3.3 checks for 26 and 27; every file parsed with 0 unparsed statements; an `--expect-absent` run before the applies passed 4/4 and 9/9), one REPEATABLE READ READ ONLY transaction, rolled back.

| # | Applied (UTC) | psql | Verify | D-066 |
|---|---|---|---|---|
| **26** | 04:29:02.2–04:29:05.3 | `CREATE TABLE … LOCK TABLE, CREATE TRIGGER ×2, COMMIT`, exit 0 | **55/55** (36 grant checks): RLS on; **no privilege for PUBLIC, anon, authenticated, service_role or rora_media_worker**; `PRIMARY KEY (stage_id)`, `FOREIGN KEY (stage_id) REFERENCES media_upload_stages(id) ON DELETE CASCADE`, the `parent_table` CHECK (`rora_posts`, `verse_chat_messages`) and the `parent_id` CHECK (1..64); 0 rows; `composer_stage_single_parent_v1` SECURITY DEFINER, `search_path = pg_catalog, public`, EXECUTE {postgres} only; `composer_stage_single_parent` AFTER INSERT OR UPDATE, row, enabled, on both tables | (a) `service_role` (rolled back) → **42501** on `SELECT`, the designed refusal; anon/authenticated 42501. (b) **runtime: S2** left exactly one consumption row for its stage, and **S3's race was refused by this rule** |
| **27** | 04:29:40.7–04:29:46.1 | the re-apply statements were no-ops on this first apply (`DROP … IF EXISTS`: "does not exist, skipping" ×5; **`UPDATE 0`**), then `CREATE FUNCTION ×6`, the REVOKEs, `CREATE TRIGGER ×3`, `COMMIT`, exit 0 | **56/56** (24 grant checks): the six functions SECURITY DEFINER with `search_path = pg_catalog, public`, EXECUTE {postgres} only (no PUBLIC, anon, authenticated or service_role); `rora_posts_reader_work_files` AFTER INSERT OR UPDATE **OF metadata**, row, enabled, and it fires after `rora_posts_publication_hold` (both AFTER INSERT row triggers, name order); `reader_work_file_verdict` AFTER INSERT OR UPDATE **OF state**, row, enabled, on `media_admissions`; **`reader_work_file_release_guard` BEFORE UPDATE, row, enabled, on `moderation_subject_state`**; `reader_work_file_stage_closed(_v1)` absent; 0 `reader.work_file` rows (the UPDATE touched nothing) | `service_role` (READ ONLY) sees the 3 triggers enabled; `reader_work_file_waiting_v1`, `…_parent_v1`, `…_settle_v1` → **42501** for `service_role`. **Runtime: S5/S6** (the 2.2.2 API's own writes drove staging, consumption, the hold, the guard and the release) |

- **After 27:** the live deletion-manifest proof (`tests/accountDeletionManifest.pgproof.mjs` from R2.2.2's export, catalog only) **6/6**, **128 entries / 136 columns** (unchanged: 26's table cascades from its stage; 27 adds no table).
- **API logs** (R2.2.1 `e5fde932`, 04:29:02Z → 04:30:24Z, running on the new schema): 30 lines, all info, **0 ERROR / 0 WARN**, 0 hits for `media_upload_already_used`, `composer_stage`, `reader_work_file`, `RMS01`, `P0001`, `42501`, `42883`, `trigger`, `PGRST`, `WARNING`. `/health` 19/19.

## 4. API deploy (§3.4)

`tools/rel.sh deploy a69e9868… e5fde932-bf87-413e-b88e-4d4589892014 e298456f…` (hash-checks `rel.mjs` `83ab9619…` and `ciGate.mjs` `91201d7b…`). **No worker deploy** (§3.5).

| Time (UTC) | Step |
|---|---|
| 04:30:50 | CI gate ok (the three runs above) |
| 04:30:51 | Preconditions: one prod-pin trigger; prior `e5fde932` = active, canRollback; `/health` ok on `e298456f`; `varsBefore` `9606481c` |
| 04:30:52 | Started **`3cd52db2-d3d7-4741-ad88-9c9680db3c9c`** |
| 04:34:16 | SUCCESS on R2.2.2 |
| 04:34:17 | **PASS**: `/health` 200 ok on R2.2.2; variables unchanged; unrelated services unchanged (the worker `8cba9d56` included); 1 trigger |

After: `3cd52db2` the only active API deployment; G-0 (04:34:36Z) direct 403 / Cloudflare 200; `/health` 18/18 at 04:40Z, **19/19 at 04:53Z** (`drift` on its 15-minute tick), knownContent `ready`, holds 0/0. API logs on `3cd52db2` (04:34Z → 04:53Z, the whole smoke): **495 lines, all info, 0 ERROR / 0 WARN**. The staged rollback tool `tools/rollback-api222.mjs` (target `e5fde932` / `e298456f`) was not used.

## 5. Web deploy (§3.6, right after the API)

`web/w1-deploy.mjs` = round 3's `w1-deploy.mjs` (`953375b0…`) with only the header, log path, source/ref (R2.2.2, `server/platform-sweep-22-r`) and rollback (`dpl_3NQNSjGc…`) changed (diff in the evidence). Guard: production = `dpl_3NQNSjGc…`, team, root `rora-frontend`, repo 1120928789. One `POST /v13/deployments` at 04:34:40Z → **`dpl_BkGhTMSNtLjex8VdPnVpJymb5bp9`** READY 04:36:37Z.

**Pass (`web/v-check222.mjs`, headless Chromium, an ordinary visitor, all three hosts):** production = `dpl_BkGhTMSNtLjex8VdPnVpJymb5bp9` on rorasocial.com, app. and www.; **`gitSource.sha` = R2.2.2**; on every host `/privacy` shows **`backups-interim`** (sha256 **`4d97ea25…`** = catalog) and **`safety-checks-interim`** (**`254dba5b…`** = catalog), in the rendered page and in the served static HTML; the `/legal/upcoming` v2 reader carries `backups-interim` (first section; v2 has no Overview, as recorded in 2.2).

## 6. Smoke (§3.7), account 50

`smoke/smoke222.mjs`: real HTTP through Cloudflare; one new session (R2.2.2's `e2eSession.mjs`), dropped after; every step in `smoke/ledger.jsonl` and `social-ledger.md`. Counts scoped to (owner, digest), stage, post or message ran on the privileged connection in READ ONLY transactions (the audit role counts whole tables only), as in 2.1 and 2.2. The guard probe ran as the database owner in a transaction that was rolled back, as §3.7 S6 directs.

| # | Check | Result |
|---|---|---|
| S1 | `/health` | ok on R2.2.2, 19/19 workers, knownContent `ready`, holds 0/0. **PASS** |
| S2 | Staged Verse post (066 + 065/#286 + 728) | `POST /verses/aesthetic/posts/uploads/<op>/0?verseType=aesthetic_club&verseId=293`: **201 `stored`** (`composer-stage-2026-11-01.2`); the status read `stored`; stage `c38e7501…`, stored digest `8018e341…` (re-encoded server-side). Prescreen job 4 (`message_stage`) **`done / completed`** ~5 s later. Create with `meta.stagedMedia` and **no files**: 200, post **3496**, 1 medium, `review: {status: in_review, reason: uncertain_result, stage: **automated**, admission: checking}`. **The author's own read shows it at once** (`soft_hidden` / `under_review_notice` / `checking`, stage `automated`: the 2.2.2 client renders an automated hold as posted, #286). **Released by the checks ~7 s after Create** (`visible` / `full` / `released`), with no person. The stage then reads **`published` + `reconciliationRequired: true`**; **exactly 1 `composer_stage_consumers` row** for it (26's runtime proof); `media_screening_results` for (50, `8018e341…`) **1 before Create = 1 after** (the prescreen answer was reused). **PASS** |
| S3 | 728 live | (i) **a second Create naming S2's stage, after it: 503 `media_upload_transient` / `attachment_status_required`**, no second post (posts 1 → 1), still 1 consumption row. (ii) **The race: two concurrent Creates on one fresh stage: one 200 (post 3497), the other 409 `media_upload_key_conflict` / reason `media_upload_already_used`**: one post, **1 consumption row**. **PASS** (see note 1) |
| S4 | Staged room message (066 rooms) | `POST /verses/chat/uploads/<op>/0`: 201 `stored`; keyed `POST /verses/chat/send` (`Idempotency-Key` = op, `stagedMedia`, no file): 200, message `b425180b…`, `replayed: false`; the same key again: 200, **same message, `replayed: true`**, `routing.source: operation_receipt`; 1 message row, 1 receipt, **1 consumption row**; admission **`released`**. **PASS** |
| S5 | Reader private file (D.1, Verse 229) | `POST /verses/229/reader/work-files/<op>`: **201 `staged`** (`reader-work-file-stage-2026-11-01.2`, review `pending`), resource `c51ea882…`; the owner's status read **`staged`**; **in no list** (the Verse library `GET /verses/229/resources` and the Reference Shelf `?scope_type=verse`); the generic resource, `/access` and `/content` routes **404 to the signed-in owner** and **401 to an unauthenticated request**; the row is `owner_only`, `reader.work_file`, `staged`. Discarded after (200 `discarded`). **Never readable by others before Publish. PASS** (see note 2) |
| S6 | Reader Publish + the guard (D.1) | A second stage (`44838202…`) published **at once**: 200, work **3499**, held (`awaiting_attached_file`, stage `human`, admission `awaiting_review`; note 4). **The file was still checking, so the guard probe ran:** `reader_work_file_waiting_v1(3499)` = 1, and `UPDATE moderation_subject_state SET visibility_state = 'visible', decision_state = 'clean'` for the work was **refused with `RMS01` `reader_work_file_release_required`**; the state stayed `soft_hidden` / `pending_review`; rolled back. **The work was then released by the rule ~6 s later, with no person:** `visible` / `clean`, `readerWorkFiles.decision = released`, **1 system `cleared` event**; the stage was **consumed in the work's transaction** (`consumedBy` 3499, `owner_only`, `authority`/`bindingStatus` removed; the stage status `consumed`, `workId` 3499; the resource 200 to its owner). **PASS** |
| S7 | Look Into pick-start | **Not run:** account 50 has no Look Into thread (`dm_members`/`dm_threads` read: 0), and none is created. The required live proof is the phones' (§3.8) |
| S8 | G-0 | direct to the Railway edge (69.46.46.98) `/rora/main/legal/catalog`, `/auth/signup/mode`, `/auth/providers` → **403 `origin_not_allowed`**; through Cloudflare → **200**; `/health` direct 200 on R2.2.2. **PASS** |
| S9 | Version and geo | `minimumVersion` null on ios and android, `updateRequired` false; `/auth/signup/mode` through Cloudflare `{mode: public, available: true}` (no header value logged). **PASS** |
| S10 | Web | §5, on all three hosts. **PASS** |
| S11 | Reverse | work 3499 deleted (200, then GET 404); its resource deleted (200; row `deleted`); message `b425180b…` deleted (200); posts 3496 and 3497 deleted (200, then GET 404); stage A discarded; the session dropped. Read-only balance: 0 of these remain; Verse 229 holds 0 posts and 0 active resources, as before. **Residue (account 50's):** 3 consumption rows, 3 published composer stages (cleaner), 3 prescreen jobs (`done/completed`, pruned after 7 days), 1 room receipt. 0 withholds. **PASS** |

**Notes (proposal §3.7 wording vs the code; none is a defect):**
1. **S3:** the proposal expects 409 `media_upload_already_used` for "a second create". A second Create **after** the first is refused earlier, by the API's own stage read (503 `attachment_status_required`, `shared/composerStagedMedia.js`); the database rule is reached only when two Creates race past that read. Both were run: the read refused the sequential one, and **migration 26's rule refused the racing one (409)**. Either way no second post.
2. **S5:** the proposal expects 404 for an unauthenticated request; every Resource route is behind `requireAuth`, so an unauthenticated request gets **401** before any lookup, and the **signed-in owner gets 404** on every generic route (the stronger check).
3. **S2:** "an unauthenticated read sees nothing until the checks clear, then sees it" is not observable in a private Verse: the anonymous share resolver answers `403 verse_post_not_public` before and after release. Others' visibility therefore rests on the author/other split of the read filter (`soft_hidden` until released) and the tests.
4. **S6:** a Reader work held for its files reports `review.stage: "human"` (the `awaiting_attached_file` reason is not on the automated list), not `"automated"`; the rule nevertheless released it with no person. For the client owner: whether the 2.2.2 Reader client renders that as "posted" or as "in review".

## 7. After this receipt

- **`prod-pin` → R2.2.2:** the owner (part B of the grant). Not moved by this session.
- The gate, the deploy verification, the phones (Android and iPhone build R2.2.2; Look Into presend, a staged Verse post shown as posted, R221-A2), then the owner's walkthrough.
- **Once the phones have 2.2.2, an API rollback is the owner's call** (their media posting needs the 2.2.2 routes).

## Not done

- No code edit; no SQL beyond the proposal's reads, migrations 26 and 27 with their verification and D-066 reads, the smoke reads and the rolled-back guard probe.
- No Railway or Vercel variable or secret set, changed or printed (envnames: names only).
- No worker or portal deploy, no push to `main`, no `prod-pin` move, no legal activation (`activationAllowed=false`), no store build, no phone action, no dashboard Deploy, no email.
- The re-check switch and the off-site backup were only read.
- No rollback was needed or run.
- No Verse was created (D.1 used existing Verse 229, §1).

## Amendment (2 Nov 2026, `server-fix-release` exec `server-mvyw2q0i-htwhd`; docs only)

The S11 residue list above is incomplete. Read-only counts (audit role) in the deploy verification (#1760) and the release verification (#1766, `release-receipt-2-2-2.md` on `server/platform-sweep`) found these further inert records of test account 50. They are purged with that account, and none is visible to anyone:

| Record | Count | State | What settles it |
|---|---|---|---|
| Reader storage stages (S5 stage A, S6 stage) | 2 | `published` (the cleaner claims only `reserved`/`stored`/`cleanup`) | inert; account purge |
| Reader resource rows (S5 discarded, S11 the work's file deleted) | 2 | `deleted` | their byte removal is done; the row scrub is completed by migration 29 (below) |
| Subject-state rows of deleted subjects (posts 3496, 3497, work 3499, message `b425180b…`) | 4 | `visible` / `clean` | inert (same pattern as the 2.1 residue of post 3490); account purge |
| **S5's media admission** (admitted 04:51:56–04:52:03Z, the stage discarded at 04:52:02Z) | 1 | `awaiting_review` / `screening_unavailable` | migration 29's backfill sets it `cancelled` (the file was removed before it could be screened; PS-FUNC-ADMIN-069 extension) |
| **Open `media_removal_steps`** of the 2 deleted Reader resources | 2 (plus 1 from the Android install test) | open, retrying `media_cleanup_failed` | migration 29 (PS-FUNC-API-070): the scrub no longer violates `verse_resources_content_chk`, and the scheduler's next claim completes each step |

**Correction to note 4 and to #1760/#1766 (attribution):** the stale admission is S5's discarded stage, not S6's work 3499. S6's work was released by 27's rule and left no open admission. The 2.2.3 source records this correction (`release-2-2-3-source.md` §3).
