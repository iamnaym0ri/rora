# PLATFORM-SWEEP Release 2.2.2 proposal: invisible scanning on every post surface (065, #286), stage-on-attach for Verse posts, Main posts, native rooms and Reader private files (066, migrations 26 and 27), Look Into proven live, R221-A2, PS-FUNC-WEB-068

**Nothing is deployed or applied.**
- Migrations 26 and 27 have not run on production.
- No environment variable, Railway setting, Vercel deployment or data-host file has been set or changed.
- Nothing has been pushed to `main` or `prod-pin`. No email has been sent.

Every production step below is the owner's, as **one** grant for the server's direct session.

**The release commit R2.2.2 is the commit that adds this file.** It is the head of `server/platform-sweep-22-r` at publication, and the release-source message names it as `source.commit`.
- R2.2.2 is the product commit **`67452fb5218532aedc713e2710cc535545b0a69f`** (the assembly merge) plus one docs-only commit. That commit adds this proposal, `release-2-2-2/assembly-checks.txt` and `release-2-2-2/pgproofs-assembly.txt`, and consolidates the old "no migration" lines in `release-2-2-2-source.md`.
- R2.2.2 gets the push CI run that `rel.mjs` requires (`*-r` runs every job), so **R2.2.2 is what is deployed**.
- `server/platform-sweep-22` stays at the server-source `85990d77`; `server/platform-sweep-r` stays at the 2.1 receipt `5549b386`. Neither is moved.

Criteria (pinned 28 Oct 2026):
- OWASP ASVS 5.0.0 L2 (V8 authorization, V15.4 safe concurrency, V14 data protection);
- the batch migration rules: disposable-database proof, data-preserving rollback, live catalog check, D-066 runtime read;
- the owner's triage decisions (29 Oct), the child-safety addendum (30 Oct, CS-6), and the owner's 1 Nov rules #286 (scanning is invisible: a post shows to its author as posted), #287/#288 (066 posts and native rooms), #289 (the 066 migration pre-approved), #290 (Look Into proven live).

## 1. The source

### 1.1 Inputs (coordinator approval for this turn)

| Input | Commit | Review |
|---|---|---|
| Live release | R2.2.1 **`e298456f4e6fdee3d46066e6f6bc922e0e666d42`** | release-verified (#1695). Production: API **`e5fde932-bf87-413e-b88e-4d4589892014`**, worker **`8cba9d56-433e-4431-b69b-ceab29cd781c`**, web **`dpl_3NQNSjGc6T4wBfoS8GbD7g2G4h3g`**; migrations 22-25 applied; `prod-pin` = R2.2.1; the re-check switch ON (owner decision (a), 1 Nov) |
| Server source | **`85990d77da000e29e3323805effcc92604307da8`** (`server/platform-sweep-22`; base R2.2.1) | iMac **REVIEW-PASS** #1711 (`5872dd53`, 728), #1731 (`6923ae85`, 729 guard), #1738 (`700de4fb`), **#1750** (`85990d77`, the 068 binding fold). Report `release-2-2-2-source.md` §1-§13 |
| Client source | **`65c5bb7a531aeea579dd32947528dc7ada789c1c`** (`android/platform-sweep`; cumulative from `9b6e919c`) | server **client-contract REVIEW-PASS #1754** (068 fixed; every #1742 facet carries). iPhone parity **#1744** (`7dfa382b`) and **#1755** (the 068 delta) |
| iOS native | unchanged: `rora-frontend/ios` equals **`35b27392`**, as in R2.2.1 | server ios-review PASS #1600 |

No outside investigation tree is included.

### 1.2 Assembly

| Commit | What |
|---|---|
| **`67452fb5`** | `git commit-tree 65c5bb7a^{tree} -p 85990d77 -p 65c5bb7a`. Android's head already contains `85990d77` (it merged it as `bd537b89`) and R2.2.1, so the merged tree is exactly `65c5bb7a`'s. There is no conflict and nothing was re-resolved. Outside `rora-frontend` and `docs/reports/platform-sweep-2026-10/android` it equals `85990d77` (0 files differ) |
| R2.2.2 | docs only: this proposal, the assembly checks, and the consolidation note in `release-2-2-2-source.md` |

**Legal:**
- No bound file changed in the assembly. `release.json` is `85990d77`'s: 352 bindings, including android's 068 fold from `b5fa62d1`.
- On the combined tree: `assertLegalArtifactIntegrity({verifySources: true})` PASS, **352/352**, `activationAllowed=false`. `checkLegalRelease` shows only the 4 inherited issues.
- **Both legal guards pass on this tree:** the Legal job and the frontend build's Vite guard. The #283 server-only exception does not apply to R2.2.2.

### 1.3 Tree checks (product commit `67452fb5`)

| Path | Tree | Equals | Files vs R2.2.1 |
|---|---|---|---|
| `backend-logic` | `8a482415…` | `85990d77` | 34 (065, #286, 066 stage routes and consumers, the Reader stage, migrations 26 and 27, tests) |
| `shared` | `74a1449e…` | `85990d77` | 1 (`legal/release.json`: bindings only) |
| `.github` | `699fa62a…` | `85990d77` | 1 (`backend-suites.yml`: the two new pgproofs `composerStageConsumers` and `readerWorkFileStages` in Security Node Suites) |
| `rora-frontend` | `64be3318…` | `65c5bb7a` | 43 (`src/**` and client tests) |
| `rora-frontend/ios` | `50736967…` | `35b27392` = R2.2.1 | 0 |
| `embed-worker`, `infra`, `scripts`, `rora-admin-portal`, `backend-logic/priv-portal-dist`, `rora-landing`, `rora-waitlist`, `rora-frontend/android` | `f2e7284e`, `f4f81a22`, `da2e5c60`, `587bf0b6`, `91e52c02`, `b7f56922`, `fa1f440d`, `67e061c2` | R2.2.1 | 0 |

- **Lockfiles:** all unchanged: backend `c71cf5a5…`, frontend `2105a67b…`, portal `3181c4b5…`.
- **Vercel guards:** `git.deploymentEnabled: false` on all three sites.
- **`rel.mjs`:** sha256 `83ab9619…`, unchanged (`infra` = R2.2.1).
- **Deploy units:**
  - **migrations 26 and 27**, in that order, both before the API;
  - the **API**;
  - the **web** (android's 2.2.2 client).
- **Not deployed:** the **embed worker** (its tree is R2.2.1's: 066's stages use the existing `message_stage` prescreen surface) and the **portal** (source and committed dist are R2.2.1's). No variable changes.

### 1.4 Assembly checks (`release-2-2-2/assembly-checks.txt`, `release-2-2-2/pgproofs-assembly.txt`)

Every check ran on a `git archive` of `67452fb5` in /tmp; nothing was committed from it. Each CI job in `ciGate.REQUIRED` was run locally the way CI runs it:

| CI job | Local result |
|---|---|
| Frontend Lint And Build | `check_go client-build-check`: go.<br>- `npm ci` on lock `2105a67b…` (287 packages); `npm run build` exit 0;<br>- isolation 17 files clean; operations 18/18; freeze **9813/9813**; the Vite legal guard ran (`buildStart`);<br>- **2988 modules**;<br>- private-data-plane: 94 text assets, 9470585 bytes, **0 findings**;<br>- `public-legal/privacy.html` carries `backups-interim` and `safety-checks-interim`; 0 source maps;<br>- lint: 0 errors (114 inherited warnings) |
| Backend Syntax Gate | `check:syntax` exit 0 |
| Protected Data Codec | `test:protected-data` exit 0 |
| Admin Control Plane | privilege phase 1 144/144, phase 2 33/33, phase 3 4/4, phase 4 15/15, `test:privilege` 29/29; Command Panel Phase 6 39/39 plus the Verse authority contract 51/51. The portal build step was not re-run: the portal tree and lock are R2.2.1's, whose CI run passed it |
| Backend Vitest (whole suite) | **3902/3902**, 860 suites, 270 files (CI placeholder env) |
| Security Node Suites | `ciGate.test` **11/11**; **17/17 proofs, 317 checks** on disposable `postgres:17`, the workflow's list in order:<br>- the 15 carried from R2.2 (271);<br>- **`composerStageConsumers` 14** (migration 26, with its negative control before 26);<br>- **`readerWorkFileStages` 32** (migration 27: consumption, 729 parent decisions, the release guard, the 730 fence rollback) |
| Embed Worker Proofs | `run_worker_proofs.py --ci` **6/6** (worker unchanged) |
| Legal Artifact Integrity | PASS 352, `activationAllowed=false` (§1.2); `legalArtifactGuard` node:test 2/2 |
| Secret Scan | the regression-config and scanner self-tests pass; `scan-secrets.mjs --path` on the 368 files changed since R2.2.1 (356 text files): **0 findings**. The tracked and history scans run in CI |
| **GitHub CI on R2.2.2** | **NOT READ from rora-Server** (no token in relay turns). **`node infra/release/rel.mjs ci R2.2.2` at P0 is the gate**: it requires every one of the 10 required jobs green on a push run of the exact sha. **If any job is red or missing, the session stops before any write.** No exception applies to this head |

## 2. Owner prerequisites and decisions (before the grant session writes anything)

**A. Railway variables.** No variable changes in 2.2.2: the new code reads no new variable (`SUPABASE_MEDIA_BUCKET` already exists and has a default). The session re-checks names only (`rel.mjs envnames`):
- the L1 names: `ARACHNID_SHIELD_USERNAME`, `ARACHNID_SHIELD_PASSWORD`, `RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY`, `RORA_CHILD_SAFETY_ALERT_EMAIL`, `RORA_MEDIA_ALERT_EMAIL`;
- `RORA_ERROR_TRACKER_DSN`, `RORA_ORIGIN_LOCK_SECRET`;
- the six `APPLE_*` variables.

**B. Never press the Railway dashboard Deploy.** `prod-pin` is protected and equals R2.2.1. Only the guarded SHA method deploys.

**C. The restore point.** The daily encrypted backup and its off-site copy (036) are live. The session records the newest backup point as this release's restore point before migration 26 (§3.2). Neither migration deletes data, and neither rollback does (§5).

**D. Owner decision (yes/no), recorded in the receipt:**
1. **The live Reader smoke (S5, S6).** It needs a Reader Verse that the test account mr.test (50) owns. P0 reads whether one exists (§3.1). If none exists:
   - **(a)** create one private, invite-only Reader Verse `[sweep-test] reader 2.2.2` for account 50 in this session. It stays as account 50's test content and is purged with that account;
   - **(b)** skip S5/S6 live. 729/730 then rest on the disposable-database proof (32/32, real `decide_reviewed_post_v1`) and the Reader vitest (26/26).
   - **Recommendation: (a).** The Reader file stage and its release guard are this release's most sensitive change, and only a live run shows that another viewer cannot reach a pick before Publish.

## 3. Production steps, in order (the owner-granted direct session)

### 3.1 P0 (read-only)

- **API `/health`:** `deployedSha` R2.2.1 `e298456f…`; every worker ok (19 at R2.2.1, including `essential.media_recheck`); knownContent `ready`; holds `not_ready`/`matcher_error` 0. `essential.account_deletion: failed` is the known copy-review wait (PS-DEL-API-008/009), not a P0 mismatch.
- **`rel.mjs rail`:**
  - the API's **active deployment** (expected **`e5fde932-bf87-413e-b88e-4d4589892014`**, SUCCESS, R2.2.1). **That deployment is the deploy's prior and this release's API rollback target**, whatever it is at P0;
  - exactly one deploy trigger, branch `prod-pin`, with `origin/prod-pin` = the live commit (expected `e298456f`);
  - the variables fingerprint, recorded;
  - the embed worker: active **`8cba9d56-433e-4431-b69b-ceab29cd781c`** on R2.2.1, no trigger. It is not changed by this release.
- **`rel.mjs envnames`:** every §2.A name.
- **R2.2.2:**
  - `origin/server/platform-sweep-22-r` head = R2.2.2, and R2.2.2^ = `67452fb5`;
  - §1.3's trees (`git rev-parse R2.2.2:<path>`);
  - `git diff --name-only 67452fb5 R2.2.2` lists only `docs/reports/platform-sweep-2026-10/server/` files;
  - `checkLegalRelease` = the 4 inherited issues; 352 bindings; `activationAllowed=false`;
  - **`node infra/release/rel.mjs ci R2.2.2` green for every required job** (10 jobs in Rora Baseline Checks, Secret Scan and Rora Backend Suites). Record the run IDs. If CI can't pass, the owner decides; the gate is never routed around;
  - `rel.mjs` sha256 `83ab9619…`.
- **Migration files** against R2.2.2's export:

  | # | Forward sha256 | Rollback sha256 |
  |---|---|---|
  | 26 | `5a23d17e4a6c366ebccbcda77a5809a0affc49405a4be19f1dc3631785168d58` | `688677d8114a8747d699f8160172cc51f61c67c1220d1ab0eaaf3a40850fa088` |
  | 27 | `73112ee452d45d2104e2301d12e4e839999155d5b2c91df67226a7d8496ecb21` | `ebfd23aea116d6327e2149a535e05f08e5925913bc23b3a5b743db21e0632023` |

  The earlier hashes of 27 in `release-2-2-2-source.md` §8.3 and §9.3 (`451e4913…`, `7b6b1b19…`) are superseded by §11's, which are the ones above.
- **The live web:** the production deployment on rorasocial.com, app. and www. (expected `dpl_3NQNSjGc6T4wBfoS8GbD7g2G4h3g`) is recorded as the **web rollback target**.
- **The re-check switch and the first pass:** `media_recheck_status_v1()` mode and cycle counts, and withholds/events counts. These are recorded only; 2.2.2 does not touch them.
- **Prerequisite reads** (audit role `rora_audit_ro`, `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, BEGIN TRANSACTION READ ONLY, names and counts only; each query recorded):
  - **26:**
    - `composer_stage_consumers` and `composer_stage_single_parent_v1` are absent;
    - no trigger `composer_stage_single_parent` on `rora_posts` or `verse_chat_messages`;
    - `media_upload_stages` is present with `id uuid`, `intended_use` and `status`;
    - `finalize_media_upload_reference_v1` and its `media_upload_finalize` triggers are present on both tables;
    - the count of stages whose `intended_use` starts with `verse_post-media-v1:`, `main_post-media-v1:` or `verse_room-media-v1:` is 0, because no API before 2.2.2 writes them.
  - **27:**
    - the six functions are absent (`reader_work_file_stage_consume_v1`, `reader_work_file_parent_v1`, `reader_work_file_settle_v1`, `reader_work_file_verdict_v1`, `reader_work_file_waiting_v1`, `reader_work_file_release_guard_v1`);
    - the triggers `rora_posts_reader_work_files`, `reader_work_file_verdict`, `reader_work_file_release_guard` and `reader_work_file_stage_closed` are absent;
    - `rora_posts_publication_hold` is present (27's post trigger is named to fire after it);
    - `mutate_reader_work_v1`'s live body md5 equals the repo file (`TRACK_B_2026-10-03_publication_gate_edits.sql`), and `decide_reviewed_post_v1` and `post_review_version_v1` live bodies equal the definitions the pgproof ran;
    - `verse_resources` rows with authority `reader.work_file`: 0;
    - `media_admissions.state` and `moderation_subject_state` are present, with the columns the guard reads (`state`, `review_status`, the subject keys).
  - **D.1:** the count of Reader-layout Verses that account 50 owns (IDs only).
  - Any mismatch stops the session before §3.2.

### 3.2 The restore point first

Before migration 26, record the newest backup point on the data host (`/var/lib/rora-recovery/status.json`: name, time, `offhost.state`; read only) as this release's restore point.

### 3.3 Migrations 26 then 27, each verified before the next (both before the API)

Method (each): release 2's `tools/apply.sh <n> <sha>` pattern. It sha-checks the file against R2.2.2's export, then runs `psql -X -v ON_ERROR_STOP=1 -f <file>` exactly as written. Each file is one transaction, READ COMMITTED, `lock_timeout 5s`; a lock wait fails fast and is retried. **Both are pre-approved (owner #289, A3) and both are SENSITIVE** (triggers on existing write-path tables).

| # | Purpose | Locks and backfill | Verify (live catalog, READ ONLY) | D-066 runtime read | Rollback (data-preserving) |
|---|---|---|---|---|---|
| **26** `composer_stage_consumers` (PS-FUNC-API-728) | a composer stage (066: a file a Verse post, Main post or native room composer staged on attach) has exactly ONE consuming parent, decided atomically with the parent's insert. A second create racing on the same stage is refused (`media_upload_already_used`, API 409 `media_upload_key_conflict`) and writes nothing | SHARE ROW EXCLUSIVE on `rora_posts` and `verse_chat_messages` while the triggers are created. No backfill (no composer stage exists before 2.2.2). The shared finalizer is unchanged; multipart uploads, forwards and every other parent are unaffected | `composer_stage_consumers`: RLS on; no privilege for PUBLIC, anon, authenticated or service_role; PK `stage_id` with an FK to `media_upload_stages` ON DELETE CASCADE; the `parent_table` and `parent_id` CHECKs. `composer_stage_single_parent_v1`: SECURITY DEFINER, pinned `search_path`, no EXECUTE for any API role. Triggers `composer_stage_single_parent`: AFTER INSERT OR UPDATE, row, enabled, on both tables | **By design no API role reads the table;** the backend writes it only through the definer trigger. (a) A `service_role` session (rolled back) gets 42501 on `SELECT` from it: the expected refusal. (b) **The runtime proof is S2:** account 50's staged post (a `service_role` insert by the 2.2.2 API) leaves exactly one consumption row for its stage. The count is read by the audit role, or by the database owner in a READ ONLY transaction if the audit role has no SELECT | `…26….rollback.sql`, **after the API rollback**: lock-first; drops the triggers and the function; drops the table only if it is empty, otherwise keeps it with the guard off (the record stays) |
| **27** `reader_work_file_stages` (R222-READER-RESOURCE-STAGE; PS-FUNC-API-729, PS-FUNC-DB-730) | a Reader work file staged on pick:<br>- is consumed by exactly one work, atomically with that work's write;<br>- is never an ordinary reference while it is a stage;<br>- a work published while a claimed file is still being checked is shown to nobody but its author until every claimed file clears;<br>- a refused file removes the work;<br>- **the release guard** refuses ANY write that makes such a work readable to others first (SQLSTATE `RMS01`, `reader_work_file_release_required` → typed 409): the reviewed Clear, restore and overturn, the portal, the worker, appeals | SHARE ROW EXCLUSIVE on `rora_posts`, `verse_resources`, `media_admissions` and `moderation_subject_state` while the triggers are created. No table, no column, no backfill | 6 functions: SECURITY DEFINER, `search_path=pg_catalog, public`, no EXECUTE for PUBLIC, anon, authenticated or service_role. 3 triggers:<br>- `rora_posts_reader_work_files` (AFTER INSERT OR UPDATE OF metadata, row, on `rora_posts`; it fires after `rora_posts_publication_hold`);<br>- `reader_work_file_verdict` (AFTER INSERT OR UPDATE OF state, on `media_admissions`);<br>- `reader_work_file_release_guard` (BEFORE UPDATE, row, on `moderation_subject_state`).<br>All enabled, with the column lists as written | No new table. A `service_role` session (READ ONLY) sees all three triggers enabled and has no EXECUTE on any of the 6 functions. **The runtime proofs are S5/S6:** the 2.2.2 API's own writes (`service_role`) drive consumption, the parent decision and the guard through the definers | `…27….rollback.sql`, **BEFORE the API rollback**:<br>- closes staging;<br>- **fences** every never-published stage (verse_id negated, `metadata.stageFence`; no bytes, rows or admissions deleted, nothing queued; accounts pending deletion are skipped);<br>- decides held works once more;<br>- drops the consume and verdict rules;<br>- **keeps** the closing guard and the release guard.<br>Re-applying 27 restores the fenced stages. No backup is needed for this step (nothing is deleted) |

- **Between 27 and the API deploy,** the R2.2.1 API runs on the new schema. Both migrations are inert for it:
  - it writes no composer intent, so 26 never records;
  - it writes no `stageClaims` and no files hold, so 27's consumption and parent rules never fire;
  - with no claimed files, the release guard always allows.
- **After 27:** the live deletion-manifest proof (`node tests/accountDeletionManifest.pgproof.mjs` against the live catalog) still passes. 26's table has no user column and no FK to `rora` (it cascades from `media_upload_stages`), and 27 adds no table, so the manifest gains no entry.
- **API logs since 26:** 0 ERROR and 0 WARN from these paths.

### 3.4 Backend deploy (the guarded SHA method)

`node infra/release/rel.mjs deploy R2.2.2 <the API deployment active at P0> <the live sha at P0>`, expected:

`node infra/release/rel.mjs deploy R2.2.2 e5fde932-bf87-413e-b88e-4d4589892014 e298456f4e6fdee3d46066e6f6bc922e0e666d42`

- Run through the release 2 `tools/rel.sh`, which hash-checks `rel.mjs` (`83ab9619…`).
- **Guards:**
  - the CI gate on R2.2.2;
  - variables unchanged during the deploy (fingerprint before = after);
  - unrelated services unchanged, including the embed worker;
  - exactly one `prod-pin` trigger;
  - then `/health` = R2.2.2.
- **No dependency change:** lock `c71cf5a5…`; Railway runs `npm ci`.
- **After:** `/health` 200 ok, `deployedSha` R2.2.2; every worker ok (count recorded; 19 expected); knownContent `ready`.

### 3.5 No embed worker deploy

The worker tree equals R2.2.1's. 066's stages enqueue the existing L2 prescreen with surface `message_stage`, which the live worker already serves. The worker stays `8cba9d56`.

### 3.6 Web deploy (android's 2.2.2 client)

- The round 3 `w1-deploy.mjs` (sha256 `953375b0…`), retargeted to **R2.2.2**. It makes exactly one `POST /v13/deployments`, target production, with `gitSource` = this repository at R2.2.2 on `server/platform-sweep-22-r`, root `rora-frontend`. Vercel builds from GitHub at that commit. The guard reads the project before the POST and records the request first, so it cannot run twice.
- **Order: right after §3.4.** The 2.2.2 web client stages files on attach through routes only the 2.2.2 API has, so it must not go live before the API.
- **Pass:**
  - the new deployment is READY and aliased to rorasocial.com, app. and www.; `gitSource.sha` = R2.2.2;
  - `/privacy` still shows `backups-interim` (`4d97ea25…`) and `safety-checks-interim` (`254dba5b…`).
- **Rollback:** promote the P0 production deployment (Vercel instant rollback, "Promote to Production", not "Redeploy"). It carries the same notices, so the off-site copy is not affected.

### 3.7 After the deploys (smoke, ledgered and reversed)

**Account:** the designated test account **mr.test (50)**, through R2.2.2's `scripts/intelligence/e2eSession.mjs` (a new session row each time, dropped after). **Where:** its private test Verse **293** (channel_hub recipe; 50 is the only member; room 164 / channel 225) and, under D.1, its Reader Verse. Each action goes into `social-ledger.md` and is reversed. Only generated media (colour squares, test patterns); no person, no real content. "Another viewer" means an unauthenticated request; no other account is used.

| # | Check | Pass when |
|---|---|---|
| S1 | `/health` | `deployedSha` R2.2.2; every worker ok; knownContent `ready`; holds 0 |
| S2 | **Staged Verse post (066 + 065/#286 + 728):** stage one benign PNG on `POST /verses/aesthetic/posts/uploads/<op>/0` (Verse 293), read its status, then create the post with `meta.stagedMedia` and no files | the stage answers `stored` (contract `composer-stage-2026-11-01.2`); the prescreen job for (50, that sha256) reaches `done`; the create returns the post, with no files uploaded at Create. **The author sees it as posted:** the response carries `review.stage: "automated"` or no review, and the author's own read shows it. An unauthenticated read sees nothing until the checks clear, then sees it, with no change for the author. The stage reads `published` + `reconciliationRequired`. **Exactly one** `composer_stage_consumers` row exists for that stage (26's runtime proof). The `media_screening_results` count for (50, sha256) is unchanged by Create (the prescreen answer is reused) |
| S3 | **728 live:** a second create naming the same `stagedMedia` | 409 `media_upload_key_conflict`, reason `media_upload_already_used`; no second post (counts) |
| S4 | **Staged room message (066 rooms):** stage one PNG on `POST /verses/chat/uploads/<op>/0` (Verse 293), then a keyed `POST /verses/chat/send` with `Idempotency-Key` = op and `stagedMedia`; then the same key again | stored; the message is created with no file upload at Send; the repeat is `replayed: true` with no new row; one consumption row; the message is released once its checks clear |
| S5 | **Reader private file (D.1):** stage one benign PNG as a Reader work file on `POST /verses/<id>/reader/work-files/<op>`; then read it as another viewer | the owner's status read is `staged`; the stage is in no list (Verse resources, the Reference Shelf); the generic resource and byte routes answer 404 to an unauthenticated request. It is never readable by others before Publish |
| S6 | **Reader Publish + the guard (D.1):** publish a work claiming that stage. **If the file is still checking at Publish:** run the guard probe, as the database owner in a transaction that is rolled back: `UPDATE moderation_subject_state` setting the work `visible` and not `pending_review` | the stage is consumed in the same transaction (an ordinary library Resource, visibility mapped from the work). The work is released by the rule once every file clears, with no person involved. The probe is refused with `RMS01` `reader_work_file_release_required` and nothing changes. **If the file had already cleared at Publish** (the prescreen usually finishes while composing), the guard is not observable live: record that, plus the catalog check of the guard (§3.3) and the pgproof (the reviewed Clear refused while a file checks) |
| S7 | **Look Into pick-start (#290):** the stage route `POST /rora/main/messages/look-into/<verseKey>/threads/<threadId>/uploads/<op>/<slot>` (and its `/status`) answers on R2.2.2 for an existing Look Into thread of account 50, if one exists (P0 read; none is created) | stored on pick; the prescreen job reaches `done`. **The required live proof is the phones' (§3.8)** |
| S8 | G-0 | direct to the Railway edge → 403 `origin_not_allowed`; through Cloudflare → 200; `/health` direct 200 |
| S9 | Version and geo | `minimumVersion` null on ios and android (057; unchanged); `/auth/signup/mode` reports available through Cloudflare (the country headers reach the API; no header value is logged) |
| S10 | Web | §3.6's pass conditions, on all three hosts |
| S11 | Reverse | S2's post and S4's message are deleted (`GET` 404); S6's work is deleted; the S5/S6 Reader Verse is left (D.1 (a)) as account 50's test content; sessions are dropped. **Expected residue** (account 50's, purged with that account): the consumption rows, the prescreen jobs (pruned after 7 days), the room receipt and tombstone |

No portal action and no phone action happen in this session.

### 3.8 After deploy-verified

- **`prod-pin` → R2.2.2** (owner), so the dashboard can only redeploy what is live.
- **Phones** (`phones-available`; coordinator):
  - **Android:** the client changed, so android builds R2.2.2 and installs in place (debug signing as before).
  - **iPhone:** the client changed and `rora-frontend/ios` is R2.2.1's. The iMac builds R2.2.2 and installs in place.
  - **On each phone** (accounts 30 and 28, SWEEP-SOCIAL, `[sweep-test]`, generated images only, reversed):
    - **Look Into presend live (#290):** attach one generated image in an existing Look Into conversation; the upload starts at pick and the prescreen answer is reused on Send;
    - **a staged Verse post** that shows to its author as posted with no review notice (#286, 065);
    - **068:** none needed live (fixture-proven; no lost response is manufactured);
    - R221-A2: a deleted post clears its focus.

## 4. Old-client compatibility (installed R2.2.1 builds until the phones update; the web updates at §3.6)

| Area | What an R2.2.1 client sees on the R2.2.2 API |
|---|---|
| Verse, Main and Showcase posts | R2.2.1 clients upload multipart at Publish, which is unchanged. The create response gains `review.stage`/`admission` (065, additive); an R2.2.1 client still shows its old "in review" notice until it updates |
| Native room sends | unkeyed or keyed multipart sends work as today. 26 only records composer-intent stages, which only the 2.2.2 stage routes write |
| Reader | R2.2.1 clients upload work files at Publish (the old path). 27's consumption and parent rules need `stageClaims`, which only the 2.2.2 API writes from a 2.2.2 client. The release guard allows every work without claimed files |
| Look Into, Main DM, Hub | unchanged since 2.2 |
| Version floor | unchanged (null): no client is told to update |

**The reverse matters for a rollback:** a 2.2.2 client (the web after §3.6, and the phones after §3.8) stages on attach through routes that R2.2.1 does not have. On an API rollback, its media posts fail with "not confirmed" (nothing duplicates, and the draft is kept) until its client is rolled back too. So the web is rolled back together with the API (§5), and **an API rollback after the phones have installed 2.2.2 is an owner decision**, because it leaves the phones' media posting unavailable until they rebuild.

## 5. Rollback (per unit, in this order)

| Step | What | How |
|---|---|---|
| 1 | **Migration 27** | `…27….rollback.sql` (sha-checked), **BEFORE the API rollback**. Data-preserving: it fences never-published picks (no deletion), keeps the release guard and the closing guard, and re-applying 27 restores the picks. While it holds, the still-running 2.2.2 API answers its Reader stage routes with a retryable error and stores nothing |
| 2 | **API** | Railway rollback to **the deployment active at P0** (expected **`e5fde932-bf87-413e-b88e-4d4589892014`** = R2.2.1), with the release 2 `tools/rollback-api.mjs` pattern retargeted to that ID. It refuses any other target and refuses `446995f5`, `79b56524` and `4d2327da`, then waits for `/health` = `e298456f`. Further fallbacks are the 2.2.1 chain: `f2b5aab7-3161-429f-ba55-8fb2b23b29e3` (R2.2), then `98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0` (R2.1). **Never `446995f5`, `79b56524` or `4d2327da`** |
| 3 | **Web** | promote the P0 production deployment (expected `dpl_3NQNSjGc6T4wBfoS8GbD7g2G4h3g`, which carries the same notices), right after step 2 |
| 4 | **Migration 26** | `…26….rollback.sql` (sha-checked), **after the API rollback** (without 26, a stage could be consumed twice under a race, so it must not be removed while a 2.2.2 API runs). Lock-first; it keeps the table if any consumption was recorded |
| — | **`prod-pin`** | if the API is rolled back after `prod-pin` moved, the owner moves it back to `e298456f` |
| — | **Worker, portal, variables, the re-check switch, the off-site copy** | not changed by this release; nothing to roll back |
| — | **Legal** | nothing is activated; `activationAllowed=false` |

Never run a rollback that is not sha-checked against R2.2.2. Rollback-only files never run unless that rollback is needed.

## 6. What this release carries (to verify live and close by ID)

| ID | What | State after this release, if the checks pass |
|---|---|---|
| PS-FUNC-API-065 (P2) | a held post's create answers the review stage and the owner admission view; automated holds render as posted | server half fixed; verified live by S2 (author view) and the phones (§3.8) |
| #286 / PS-SAFE-API-912 item 2 (CS-6; PS-3.26) | every hold renders to its author as posted; others see nothing until it clears | verified live by S2, S4 and the phones |
| PS-FUNC-API-066 (P2) / CS-6 item 1 on posts, Main posts, native rooms and Reader files | stage on attach, L1 at stage, L2 prescreen reused at Create/Send | verified live by S2, S4, S5/S6 (D.1) and the phones |
| PS-FUNC-API-728 (P2, iMac) | one consuming parent per stage (migration 26) | verified by the 26 catalog check, S2's single consumption row and S3's refusal |
| PS-FUNC-API-729 (P1, iMac) | a still-checking Reader file holds its work; no path releases it first (migration 27's guard) | verified by the 27 catalog check and S6 (or, if the file cleared before Publish, the recorded limit plus the pgproof) |
| PS-FUNC-DB-730 (P2, iMac) | 27's rollback preserves every never-published pick | fixed-unverified on source and disposable DB (never run live) |
| PS-FUNC-WEB-068 (P2) | a frozen Verse post stage reconciles status-first | fixed-unverified (fixture, client-contract #1754); no lost response is manufactured live |
| Look Into presend (#290; 912) | pick-time staging and prescreen reuse, end to end | verified live by the phones (§3.8); S7 if a thread exists |
| R221-A2 (P3, android) | a deleted post clears its focus | the phones (§3.8) |
| PS-SEC-API-067 (P3) | the create response echoes `metadata.moderationGate` | stays open (post-launch) |

## 7. Limits and open items (none blocks the grant)

- **GitHub CI on R2.2.2 is not read here** (§1.4). `rel.mjs ci R2.2.2` at P0 is the gate, with no exception.
- **S6's guard probe is only observable if the file is still checking at Publish.** Otherwise the guard rests on the catalog check and the pgproof.
- **D.1** (the Reader test Verse) is the owner's decision.
- **The client P3s from #1754:** the generic mount-time recovery copy; no user exit from a persistent unknown; the draft kept after a recovery; the dead `VersePostNotice` branch.
- **Open owner follow-ups, carried:**
  - the root review of deletion requests 3 and 4, then O-16;
  - O-14;
  - the 036 restore proof on another host;
  - the re-check first pass (PS-U.05) running under the owner's switch.
- **No live verification happened here:** everything above is source, fixture, build or disposable DB. This proposal claims no owner acceptance.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-proposal-2-2-2.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-2/assembly-checks.txt
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-2/pgproofs-assembly.txt
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-2-source.md
