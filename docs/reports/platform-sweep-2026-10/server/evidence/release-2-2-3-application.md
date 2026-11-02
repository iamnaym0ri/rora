# PLATFORM-SWEEP release 2.2.3: application receipt (owner grant, 2 Nov 2026)

- **Release commit R2.2.3:** `758c6998ea84b949c58b2170a53b20fbe8b2620d` on `server/platform-sweep-22-r` (release-source #1804; product commit `2b3db113` + one docs commit), following `release-proposal-2-2-3.md` at R2.2.3, in its order.
- **Where:** the owner-granted direct session on rora-Server, in its own clone (`~/rora-ps-release22/wt`, fast-forwarded to R2.2.3) and a git archive of R2.2.3 (`~/rora-ps-release223/src`, 40,577 files = the tree). The shared checkout `~/projects/rora-main-b4` was not touched; `~/projects/rora` was only read (the backend `.env`).
- **No code was edited.** `prod-pin` was not moved; the worker, portal (beyond the API), variables, the re-check switch and the off-site backup were not touched.
- **Two stops, both on the owner's word:** (1) at the CI gate (a flaky test, §1); the owner re-ran the job; (2) after migration 29, whose runtime proof failed (§3, 070); the owner chose to keep 28 and 29 and continue, with 070 recorded as still open.
- **Times:** all UTC, 15:17Z–16:40Z on 2 Nov.
- **Evidence:** `evidence/release-2-2-3-application/` (tools with diffs and `tools-sha256.txt`, catalog results, the stop records, the smoke ledger). The 8 files the repo ignores (`*.log`, `logs/`: the two apply logs, the API deploy log, the CI job log, the web request/response/run logs) are kept, secret-scanned, on rora-Server in `~/rora-ps-release223/`, as in 2.2.2; their results are quoted here.

## Result

| Unit | Result | Rollback target (proposal §5 order) |
|---|---|---|
| **API** | **`51080854-0fe6-44ec-a706-c3ebb9664274`**, SUCCESS on **R2.2.3** (carries the rebuilt portal dist); `/health` ok, **19/19** workers at 16:34Z (18/18 at 16:23Z and 16:30Z, before `drift`'s first tick); G-0 holds | step 1: Railway rollback to **`3cd52db2-d3d7-4741-ad88-9c9680db3c9c`** (R2.2.2, the P0 deployment) with `tools/rollback-api223.mjs`; then `e5fde932` (R2.2.1), `f2b5aab7` (R2.2), `98264d5f` (R2.1). Never `446995f5`, `79b56524` or `4d2327da`. After the phones install 2.2.3 a rollback is the owner's call |
| **Web** | **`dpl_Gn6ydkAcNNfzZFeZEY5kcD6Vhs9Z`** (R2.2.3) READY on rorasocial.com, app. and www.; both interim notices live | step 2: promote **`dpl_BkGhTMSNtLjex8VdPnVpJymb5bp9`** (P0) |
| **Embed worker** | **unchanged**: `8cba9d56-433e-4431-b69b-ceab29cd781c` (its tree is R2.2.2's = R2.2.1's; §3.5) | — |
| **Migration 28** `room_media_seat_binding` (732) | **applied and verified, 10/10**; v4 md5 `24efe4de…` | step 4 (only if 28 misbehaves): `…28….rollback.sql` restores `1592aaed…` (brings 732 back) |
| **Migration 29** `resource_deletion_completes` (070/069) | **applied and verified, 15/15**; backfill **1** (= expected); **its runtime proof failed: the 3 open resource removals still fail (a second blocker, §3), 070 stays open** | step 3 (only if 29 misbehaves): `…29….rollback.sql` (restores the old CHECK, VALIDATED: no row was scrubbed; drops the settle trigger) |
| **Smoke** | S1, S2 (with a repeat for the held case), S3, S5, S6, S7, S8, S9, S10 **pass**; **S4 fails (070, known)**; the Overview part of S2 is not observable for a self-Verse persona (§6 note) | — |
| Restore point | **`rora-recovery-20261102T041828Z.cms`** (local + off-site `copied` / verified by download) | — |

## 1. P0 (read-only): MATCH, after one stop

- **First gate (15:17Z): red.** `rel.mjs ci R2.2.3`: Rora Baseline Checks **41468419663** (attempt 1) failed in job Protected Data Codec: `tests/protectedTokens.test.mjs:134` ("a damaged seal yields a dead card"). The test "damages" a random sealed token by replacing its last two base64url characters with `AA`, which by chance can leave it byte-identical, so it still opens. The test and every module it imports are unchanged since R2.2.2 (last touched 13 Sep / 20 Oct). **The session applied nothing and stopped** (`p0/STOP-ci-red.md`).
- **The owner re-ran the failed job. Second gate (15:43Z): ok.** Rora Baseline Checks **41468419663 attempt 2** (every job success, Protected Data Codec included), Secret Scan **41468420153**, Rora Backend Suites **41468419831**: **all 10 required jobs green** on the exact sha; `Public Schema Exposure Gate` skipped by its own `if:`.

| Check | Result |
|---|---|
| `/health` | ok on R2.2.2 `a69e9868`, 19/19 workers, knownContent `ready`, holds 0/0 |
| API / triggers / variables | active **`3cd52db2`** (SUCCESS, canRollback, the only active): **the prior and rollback target**; 1 trigger (`prod-pin`); `origin/prod-pin` = `a69e9868`; fingerprint `9606481ce9f8bc4e`; envnames 13/13 |
| Worker | `8cba9d56` (SLEEPING) on R2.2.1's tree, 0 triggers, `0e38658832554144` |
| Web | **`dpl_BkGhTMSNtLjex8VdPnVpJymb5bp9`** on the three hosts: **the web rollback target** (the Vercel CLI session had expired at 12:24Z and was renewed through its own refresh token) |
| Trees (§1.3) | backend-logic `89f41c94`, priv-portal-dist `2f5d266f`, portal `44ae2b9c`, shared `5738bfc0`, .github `40b691e6` = `f33abfde`; rora-frontend `2ad3fc79` = `f147a603`; ios `50736967`, android, worker `f2e7284e`, infra, scripts, landing, waitlist = R2.2.2. Files vs R2.2.2: 31 / 2 / 2 / 1 / 1 / 33; `2b3db113` = `f33abfde` outside the client (0 files) and = `f147a603` + exactly the 37 server files. `git diff 2b3db113 R2.2.3` = 4 docs files. SQL since R2.2.2: exactly the 4 migration files. Locks unchanged; Vercel guards false ×3 |
| Legal | integrity PASS **356**, `activationAllowed=false`, effectiveDate 2026-12-02; `checkLegalRelease` = the 4 inherited issues |
| Hashes | 28 `83414ca8…` / `a90c92ec…`, 29 `6c0e95a3…` / `7361df0e…`: MATCH; `rel.mjs` `83ab9619…`, `ciGate.mjs` `91201d7b…` |
| Prerequisite reads (`p0/prereq223.json`) | **all PASS.** Audit role: v4 md5 **`1592aaed…`**, the 28 marker absent, **each of the 3 anchors exactly once**, `media_resolve_verse_v1` present, `authorize_owned_media` calls v4 only; v4 owner `postgres`, SECURITY DEFINER, `search_path=public`, EXECUTE {postgres, service_role}. `verse_resources_content_chk` md5 **`e3cc54e4…`** VALID; the settle trigger and function absent. Privileged READ ONLY counts: **open resource removal steps = 3** (`c51ea882`, `44838202` — the 2.2.2 smoke's S5 discard and S6 resource deletion — and `46b2756c`; ~460–525 attempts each, `media_cleanup_failed`); their rows `deleted` with the storage key still set; **storage objects for their keys 0; fences `removed` ×3**; **operational holds on deleted resources = 1** (admission `7c1f0cca`, `awaiting_review` / `screening_unavailable`, 0 pending jobs) |
| Re-check (recorded) | mode `on`, cycle 1 complete (511), withholds `{complete: true, count: 0}` |
| Restore point | `rora-recovery-20261102T041828Z.cms`: local, and off-site `copied` / `download`; 7 local points; 2 off-site |

## 2. Migration 28 (15:47:53–15:47:55Z, exit 0)

`tools/apply223.sh 28 83414ca8…` (exactly as written; the file's own md5 and anchor guard passed: output `BEGIN, SET, DO, COMMIT`). **Verify 10/10** (`tools/verify-mig223.mjs`, READ ONLY, rolled back): v4 md5 **`24efe4ded642666129bc61c2e184ef2d`** (the proposal's patched md5); the marker `/* PS-SWEEP 28 732 */` **3×**; none of the three original anchors remains; owner `postgres`, SECURITY DEFINER, `search_path=public` kept; v4 and `authorize_owned_media` EXECUTE {postgres, service_role}; `authorize_owned_media` still calls v4 only. **D-066 (a):** as `service_role` (READ ONLY) `authorize_owned_media(<random uuid>, 0)` executes and returns 0 rows (it is `SETOF owned_media_objects`; nothing for an object that does not exist); anon and authenticated → 42501. **(b)** the live room image is the phones' (§3.8). API logs since 28: 24 lines, 0 ERROR/WARN. (A first run of the check expected one row from the set-returning function; the predicate was corrected, not the database.)

## 3. Migration 29 (15:48:32–15:48:34Z, exit 0) — verified; its runtime proof failed

`tools/apply223.sh 29 6c0e95a3…`: `LOCK TABLE, DO, CREATE FUNCTION, REVOKE, COMMENT, DROP TRIGGER (does not exist, skipping), CREATE TRIGGER`, NOTICE **`PS-SWEEP 29 backfill: 1 admission(s) of deleted resources settled`** (= the expected 1), `COMMIT`.

**Verify 15/15:** `verse_resources_content_chk` VALID, the three live branches (link url, text body, file/image/pdf storage key) kept and `OR (status = 'deleted'::text)` added (new md5 `ea9eee9a…`); `settle_deleted_resource_admission` AFTER UPDATE OF status, row, enabled; `settle_deleted_resource_admission_v1` SECURITY DEFINER, `search_path = pg_catalog, public`, EXECUTE {postgres} only; admission `7c1f0cca` **`cancelled`** (decided); operational holds on deleted resources **0**; `service_role` sees the trigger and is refused the function (42501). Deletion manifest **6/6** (128 / 136, unchanged).

**The runtime proof (29's D-066: the scheduler completes the 3 open steps) FAILED.** Watched every 20 s from 15:49Z (`apply/removal-steps-watch.jsonl`): the R2.2.2 API retried all three at 15:48:46, 15:49:46, 15:51:01 and 15:52:16Z and **every attempt still failed** (`kind=resource`, `media_cleanup_failed`); the CDN invalidation reached `complete` at 15:50:02Z and changed nothing.
- **Cause (live catalog, read-only):** `verse_resources.storage_access_mode` is **NOT NULL** (`2026-06-21_verse_resource_private_storage.sql`: `ADD COLUMN storage_access_mode text NOT NULL DEFAULT 'public'`), and the scrub patch sets **`storage_access_mode: null`** (R2.2.2's inline patch and R2.2.3's `resourceCleanupPatch.js` are the same fields). So the scrub fails the NOT NULL (23502) whatever the CHECK says: 29 removed the first blocker (23514) and exposed this one.
- **Why the reviewed proof passed:** `tests/resourceDeletionCompletes.pgproof.mjs` builds its own `verse_resources` with `storage_access_mode text` (no NOT NULL).
- **R2.2.3 does not fix it** (same patch). After the API deploy the 3 steps still retry: **3 open at 16:28Z** (attempts 558 / 498 / 559).
- **User impact:** none. The 3 resources are `deleted`, their bytes already removed (0 objects) and fenced; only the row scrub retries in the background, about once a minute each. **Each future Reader resource deletion will leave the same hidden row** until fixed.
- **The session stopped** (`p0/STOP-29-scrub-not-null.md`), stated what each rollback would do, and **the owner chose to keep 28 and 29 and continue**, with 070 recorded as open. **The fix (2.2.4, reviewed relay path):** the scrub must not null a NOT NULL column (keep `storage_access_mode`, or set it to `'private'`), and the pgproof's table must carry the live NOT NULL (better: built from the live catalog).

## 4. API deploy (§3.4)

`tools/rel.sh deploy 758c6998… 3cd52db2-d3d7-4741-ad88-9c9680db3c9c a69e9868…` (hash-checks `rel.mjs` and `ciGate.mjs`). CI ok 16:13:00Z; preconditions (prior `3cd52db2` active, canRollback, `/health` ok on `a69e9868`, variables `9606481c`); started **`51080854-0fe6-44ec-a706-c3ebb9664274`** 16:13:03Z; SUCCESS 16:16:42Z; **PASS** 16:16:44Z (`/health` R2.2.3, variables unchanged, unrelated unchanged including the worker, 1 trigger). After: the only active API deployment; G-0 (16:17:03Z) direct 403 / Cloudflare 200; logs on `51080854` (16:16Z → 16:30Z): **648 lines, all info, 0 ERROR / 0 WARN**, 0 hits for `authorize_owned_media`, `reader_work_file`, `42501`, `42883`, `23502`, `23514`, `PGRST`, `WARNING`. **No worker deploy** (§3.5). The staged `tools/rollback-api223.mjs` (target `3cd52db2` / `a69e9868`) was not used.

## 5. Web deploy (§3.6, right after the API)

`web/w1-deploy.mjs` = round 3's (`953375b0…`) with only the header, log path, source/ref (R2.2.3) and rollback (`dpl_BkGhTMSN…`) changed. One `POST /v13/deployments` at 16:17:08Z → **`dpl_Gn6ydkAcNNfzZFeZEY5kcD6Vhs9Z`** READY 16:19:34Z. **Pass (`web/v-check223.mjs`, all three hosts):** production on rorasocial.com, app. and www.; **`gitSource.sha` = R2.2.3**; `/privacy` shows `backups-interim` (**`4d97ea25…`**) and `safety-checks-interim` (**`254dba5b…`**) in the rendered page and the served static HTML; the v2 reader carries `backups-interim`.

## 6. Smoke (§3.7), account 50 in Verse 293, plus unauthenticated requests

`smoke/smoke223.mjs`, `smoke/s2-held-focus.mjs` (the S2 repeat), `smoke/probe-overview.mjs` (read-only). Ledger: `smoke/ledger.jsonl`, `social-ledger.md`.

| # | Check | Result |
|---|---|---|
| S1 | `/health` | ok on R2.2.3, 18/18 workers at 16:23Z and 16:30Z, **19/19** at 16:34Z once `drift` ran; knownContent `ready`, holds 0/0. **PASS** |
| S2 | The author's own Only-me and held posts | (a) Only-me text post **3503** (`visibility: private`, created 200) and (b) a staged-PNG post **3504** (stage `stored`; create 200, `review: in_review / automated / checking`). As account 50: **Post Focus 200** and lists it (both); the **persona profile list** 200 and lists both, **with media for (b)**; **the watch page 200** for both (**072**: it answered 500 before); **comments 200** for both; the Verse post pool 200 and lists both. The first run read 4–8 s after Create, when (b) had already been released. So a **repeat (post 3505)** read it immediately: the database had it `soft_hidden` / `pending_review`, and **Post Focus answered 200** with `_moderation` = `soft_hidden` / **`under_review_notice`** / admission `checking` / stage **`automated`**, and the profile list listed it with the same held projection (**R222-A1**). **PASS** (Overview: see note) |
| S3 | Nobody else (unauthenticated) | For 3503 and 3504: Post Focus, the profile list, the watch page, comments, the Overview content and `/verses/posts` → **401**, **no content** in any body; the public share resolver → **403 `verse_post_not_public`**, no caption or media (also after (b)'s release). **PASS** |
| S4 | 070 completes | **FAIL (known, §3):** open resource removal steps **3** (attempts 558 / 498 / 559, `media_cleanup_failed`); their storage objects 0 |
| S5 | 069: the files-hold admission settled | admission `7c1f0cca` **`cancelled`** (NOTICE count 1), 0 pending jobs, **0** operational holds on deleted resources remain. **PASS** (the portal queue reads admissions that await review; this one no longer does — no portal action) |
| S6 | 732 (28), the server half | §2's catalog checks, 10/10. The live room image is the phones'. **PASS** |
| S7 | G-0 | direct (69.46.46.98) `/rora/main/legal/catalog`, `/auth/signup/mode`, `/auth/providers` → **403 `origin_not_allowed`**; through Cloudflare → **200**; `/health` direct ok on R2.2.3. **PASS** |
| S8 | Version and geo | `minimumVersion` null on ios and android, `updateRequired` false; signup mode through Cloudflare `{mode: public, available: true}`. **PASS** |
| S9 | Web | §5, all three hosts. **PASS** |
| S10 | Reverse | posts 3503, 3504 and 3505 deleted (200), then Post Focus and GET **404**; every session dropped. Residue (account 50's): 2 published composer stages, 2 prescreen jobs (`done/completed`), 2 consumption rows. 0 withholds. **PASS** |

**Note (S2, Overview):** `GET /rora/main/overview/subaccount/<persona>/content?contentType=posts` answers 200 with **`capability: "unavailable"` and no items for every `aesthetic_club` (self-Verse) persona** of account 50 (read-only probe of all of them); only the predefined-Verse persona (21, `aesthetics`) is `full`. Overview content is a Main surface for predefined-Verse personas, so the owner projection there (735) **cannot be observed with Verse 293**; testing it would need a post in a public predefined Verse, outside this smoke. It rests on the fixtures and the phones.

## 7. After this receipt

- **`prod-pin` → R2.2.3** (owner, part B). Not moved by this session.
- The gate; the deploy verification; the phones (732's room image in a Verse 1–4 room, the cross-account reader rule, 733 keyboard, 731 focus, R222-A1/A2); then the owner's walkthrough.
- **Open:** **070** (the scrub's NOT NULL blocker, §3) for 2.2.4; the flaky `protectedTokens.test.mjs:134` damage (P3).

## Not done

- No code edit; no SQL beyond the proposal's reads, migrations 28 and 29 with their verification and D-066 reads, and the read-only smoke counts.
- No variable or secret set, changed or printed; no worker or separate portal deploy; no push to `main`; no `prod-pin` move; no legal activation; no store build; no phone action; no dashboard Deploy; no email.
- No rollback was run.
