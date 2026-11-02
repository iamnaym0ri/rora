# PLATFORM-SWEEP Release 2.2.3 proposal: predefined-Verse room media (732, migration 28), resource deletion completes and its stale check settles (070/069, migration 29), the post reader rule everywhere (071 audit, 734, 735, 736, 737, 072, comments by post id), the author's own held posts (#286, R222-A1/A2), the 738/739 test fixes, and android's 2.2.3 client

**Nothing is deployed or applied.**
- Migrations 28 and 29 have not run on production.
- No environment variable, Railway setting, Vercel deployment or data-host file has been set or changed.
- Nothing has been pushed to `main` or `prod-pin`. No email has been sent.

Every production step below is the owner's, as **one** grant for the server's direct session.

**The release commit R2.2.3 is the commit that adds this file.** It is the head of `server/platform-sweep-22-r` at publication, and the release-source message names it as `source.commit`.
- R2.2.3 = the product commit **`2b3db113f25dcb81883471688cde23828d7ac4de`** (the assembly merge) plus one docs-only commit. That commit adds this proposal, `release-2-2-3/assembly-checks.txt` and `release-2-2-3/pgproofs-assembly.txt`, and updates the context file.
- R2.2.3 gets the push CI run that `rel.mjs` requires (`*-r` runs every job), so **R2.2.3 is what is deployed**.
- `server/platform-sweep-22` stays at the server-source `f33abfde`. `server/platform-sweep-r` stays at the 2.1 receipt `5549b386`. Neither is moved.

Criteria (pinned 28 Oct 2026):
- OWASP ASVS 5.0.0 L2: V8 authorization (the post reader rule on every reader), V14 data protection;
- the batch migration rules: disposable-database proof, data-preserving rollback, live catalog check, D-066 runtime read;
- the owner's triage decisions (29 Oct), the child-safety addendum (30 Oct, CS-6), and the owner's 1 Nov rule #286: scanning is invisible, so a post shows to its author as posted and to nobody else until it clears.

## 1. The source

### 1.1 Inputs (coordinator approval for this turn)

| Input | Commit | Review |
|---|---|---|
| Live release | R2.2.2 **`a69e98682a25c5ad6f5e21218ba994c8e9228e5b`** | receipt `c0ec4b4a`. Production: API **`3cd52db2-d3d7-4741-ad88-9c9680db3c9c`**, worker **`8cba9d56-433e-4431-b69b-ceab29cd781c`** (R2.2.1 tree), web **`dpl_BkGhTMSNtLjex8VdPnVpJymb5bp9`**; migrations up to 27 applied; `prod-pin` = R2.2.2 (read 2 Nov: `origin/prod-pin` = `a69e9868`, `/health` `deployedSha` = `a69e9868`, 19 workers) |
| Server source | **`f33abfdedc98b6bd307a2a4e164f3131d8ec65c2`** (`server/platform-sweep-22`; base R2.2.2) | iMac **REVIEW-PASS #1772** (`73bce26d`, delta 1) and **#1799** (`f33abfde`, delta 5). Its changes-required verdicts were all addressed: #1780 (734), #1791 (735/736/737), #1795 (738). Exact-head CI on `f33abfde` (run 41439065546): every job green except the two #283 legal-guard jobs, which fail only because the server-only head lacks android's client fold. Report: `release-2-2-3-source.md` §1-§12 |
| Client source | **`f147a603bdddcc5e4b3a200181e975c6bc0e6abc`** (`android/platform-sweep`; cumulative from `65c5bb7a`; contains server `a0e2b791`) | server **client-contract REVIEW-PASS #1789**; iPhone parity **#1788**, source and fixture. The physical checks (733 keyboard, 731 direct focus) run at the 2.2.3 `ios-release`, on this R |
| iOS native | unchanged: `rora-frontend/ios` equals **`35b27392`** = R2.2.2 | server ios-review PASS #1600 |

No outside investigation tree is included.

### 1.2 Assembly

| Commit | What |
|---|---|
| **`2b3db113`** | `git merge-tree --write-tree f33abfde f147a603` → tree `5802dfeb`, no conflict. Since `a0e2b791`, android changed 120 paths and the server changed 37, with **no overlap**. Then `git commit-tree 5802dfeb -p f33abfde -p f147a603`. Outside `rora-frontend` and `docs/reports/platform-sweep-2026-10/android`, the tree equals `f33abfde` (0 files differ). Against `f147a603` it differs by exactly the 37 server files of `a0e2b791..f33abfde`. **No client byte changed in the merge** |
| R2.2.3 | docs only: this proposal, the assembly checks and the context file |

**Legal:**
- No bound file changed in the assembly. `release.json` is `f33abfde`'s: **356 bindings**, including android's 8 files from the #1771 fold.
- On the combined tree, `assertLegalArtifactIntegrity({verifySources: true})` PASSES (**356/356**, `activationAllowed=false`). `checkLegalRelease` shows only the 4 inherited issues.
- **Both legal guards pass on this tree:** the Legal job and the frontend build's Vite guard. The #283 server-only exception does **not** apply to R2.2.3.

### 1.3 Tree checks (product commit `2b3db113`)

| Path | Tree | Equals | Files vs R2.2.2 |
|---|---|---|---|
| `backend-logic` | `89f41c94…` | `f33abfde` | 31: 071 reader rule and audit, 734-737, 072, the comment gate, held-post reads, 069/070 code, migrations 28 and 29, tests |
| `backend-logic/priv-portal-dist` | `2f5d266f…` | `f33abfde` | 2 (`index-DYLFmCtH.js`, rebuilt from reviewed source in delta 1 under `check_go admin-portal-build` GO) |
| `rora-admin-portal` | `44ae2b9c…` | `f33abfde` | 2 (069: the files-hold stage label) |
| `shared` | `5738bfc0…` | `f33abfde` | 1 (`legal/release.json`: bindings only) |
| `.github` | `40b691e6…` | `f33abfde` = `f147a603` | 1 (`backend-suites.yml`: the pgproofs `roomMediaSeatBinding` and `resourceDeletionCompletes`) |
| `rora-frontend` | `2ad3fc79…` | `f147a603` | 33 (`src/**` and client tests) |
| `rora-frontend/ios` | `50736967…` | `35b27392` = R2.2.2 | 0 |
| `rora-frontend/android`, `embed-worker`, `infra`, `scripts`, `rora-landing`, `rora-waitlist` | `67e061c2`, `f2e7284e`, `f4f81a22`, `da2e5c60`, `b7f56922`, `fa1f440d` | R2.2.2 | 0 |

- **Lockfiles:** all unchanged: backend `c71cf5a5…`, frontend `2105a67b…`, portal `3181c4b5…`.
- **Vercel guards:** `git.deploymentEnabled: false` on all three sites.
- **`rel.mjs` / `ciGate.mjs`:** `83ab9619…` / `91201d7b…`, unchanged (`infra` = R2.2.2).
- **SQL since R2.2.2:** exactly 4 files, migrations 28 and 29 with their rollbacks.
- **Deploy units:**
  - **migrations 28 and 29**, in that order, both before the API;
  - the **API**, which also serves the portal dist;
  - the **web** (android's 2.2.3 client).
- **Not deployed:**
  - **the embed worker:** its tree is R2.2.2's, so it stays `8cba9d56`;
  - **no separate portal step:** the rebuilt dist is committed and served by the API;
  - **no variable and no dependency change.**

### 1.4 Assembly checks (`release-2-2-3/assembly-checks.txt`, `release-2-2-3/pgproofs-assembly.txt`)

Every check ran on a `git archive` of `2b3db113` in /tmp; nothing was committed from it. Each CI job in `ciGate.REQUIRED` was run locally the way CI runs it:

| CI job | Local result |
|---|---|
| Frontend Lint And Build | `check_go client-build-check`: GO.<br>- `npm ci`: 287 packages;<br>- `npm run build` exit 0: isolation 17 files clean; operations 18/18; freeze **9813/9813**; the Vite legal guard ran; **2992 modules**;<br>- private data plane: 94 text assets, **0 findings**; 0 source maps; `public-legal/privacy.html` carries `backups-interim` and `safety-checks-interim`;<br>- lint: 0 errors (114 inherited warnings).<br>The log's `vite:dep-scan` "server is being restarted or closed" lines come from `publicDocumentsPlugin.mjs` closing its temporary Vite server. The build config is unchanged since R2.2.2 (whose CI passed this job) and the output is complete: log noise, P3 |
| Backend Syntax Gate | `check:syntax` exit 0 |
| Protected Data Codec | `test:protected-data` exit 0 |
| Admin Control Plane | privilege phase 1 144/144, phase 2 33/33, phase 3 4/4, phase 4 15/15, `test:privilege` 29/29; Command Panel Phase 6 39/39 plus the Verse authority contract 51/51. **Portal build step:** the portal tree and lock equal `f33abfde`'s, whose exact-head run passed this job (job 125256071293) |
| Backend Vitest (whole suite) | **3958/3958**, 875 suites, 273 files (CI placeholder env) |
| Security Node Suites | `ciGate.test` **11/11**. The workflow's **19/19 proofs, 336 checks**, on disposable `postgres:17` in list order. They include `roomMediaSeatBinding` 10 (migration 28) and `resourceDeletionCompletes` 9 (migration 29) |
| Embed Worker Proofs | `run_worker_proofs.py --ci` **6/6** (worker unchanged) |
| Legal Artifact Integrity | PASS 356, `activationAllowed=false` (§1.2); `legalArtifactGuard` node:test 2/2 |
| Secret Scan | the regression-config contract and both scanner self-tests pass. `scan-secrets.mjs --path` over the **261 files** changed since R2.2.2: **0 findings**. The tracked and history scans run in CI |
| **GitHub CI on R2.2.3** | **NOT READ from rora-Server** (no token in relay turns). **`node infra/release/rel.mjs ci R2.2.3` at P0 is the gate.** It requires every required job green on a push run of the exact sha, with **no exception** for this head. If any job is red or missing, the session stops before any write |

## 2. Owner prerequisites (before the grant session writes anything)

- **A. Railway variables:** no change. The session re-checks names only (`rel.mjs envnames`):
  - the L1 names (`ARACHNID_SHIELD_USERNAME`, `ARACHNID_SHIELD_PASSWORD`, `RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY`, `RORA_CHILD_SAFETY_ALERT_EMAIL`, `RORA_MEDIA_ALERT_EMAIL`);
  - `RORA_ERROR_TRACKER_DSN` and `RORA_ORIGIN_LOCK_SECRET`;
  - the six `APPLE_*` variables.
- **B. Never press the Railway dashboard Deploy.** `prod-pin` is protected and equals R2.2.2. Only the guarded SHA method deploys.
- **C. The restore point:** the session records the newest backup point (local and off-site) before migration 28. Neither migration deletes data, and neither rollback does (§5).
- **D. No owner decision is needed** beyond the grant. 29's backfill is pre-approved (class A3) and listed separately in §3.3.

## 3. Production steps, in order (the owner-granted direct session)

### 3.1 P0 (read-only)

- **API `/health`:** `deployedSha` R2.2.2 `a69e9868…`; every worker ok (19); knownContent `ready`; holds 0. `essential.account_deletion: failed`, if shown, is the known copy-review wait (PS-DEL-API-008/009), not a mismatch.
- **`rel.mjs rail`:**
  - the API's **active deployment**, expected **`3cd52db2-d3d7-4741-ad88-9c9680db3c9c`** (SUCCESS, R2.2.2). **That deployment is the deploy's prior and this release's API rollback target**, whatever it is at P0;
  - exactly one deploy trigger, branch `prod-pin`, with `origin/prod-pin` = the live commit (expected `a69e9868`);
  - the variables fingerprint, recorded;
  - the embed worker: active `8cba9d56`, no trigger. This release does not change it.
- **`rel.mjs envnames`:** every §2.A name.
- **R2.2.3:**
  - `origin/server/platform-sweep-22-r` head = R2.2.3, and R2.2.3^ = `2b3db113`;
  - §1.3's trees (`git rev-parse R2.2.3:<path>`);
  - `git diff --name-only 2b3db113 R2.2.3` lists only `docs/reports/platform-sweep-2026-10/server/` files;
  - `checkLegalRelease` = the 4 inherited issues; 356 bindings; `activationAllowed=false`;
  - **`node infra/release/rel.mjs ci R2.2.3` green for every required job** (Rora Baseline Checks, Secret Scan, Rora Backend Suites; 10 jobs). Record the run IDs. If CI can't pass, the owner decides; the gate is never routed around;
  - `rel.mjs` sha256 `83ab9619…`.
- **Migration files** against R2.2.3's export:

  | # | Forward sha256 | Rollback sha256 |
  |---|---|---|
  | 28 | `83414ca804a8b4ecd0238c7fbc5b3bf39a38f37c819372e6af26f2e7373dc3f0` | `a90c92ec78c4301a4ae4039f07c1ffa29fec7795d589da0d2be326a9f845b747` |
  | 29 | `6c0e95a345eefc3de09a8ae13642f0cfafb9dae774b2b10965a1887ad607e6e6` | `7361df0e962f90ac38142f5c0554c3235edb07d8cf76a0002cea4a90dada06c0` |

- **The live web:** the production deployment on rorasocial.com, app. and www. (expected `dpl_BkGhTMSNtLjex8VdPnVpJymb5bp9`) is recorded as the **web rollback target**.
- **Prerequisite reads** (audit role `rora_audit_ro`, `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, BEGIN TRANSACTION READ ONLY, names and counts only; each query recorded):
  - **28:**
    - `md5(pg_get_functiondef('authorize_owned_media_v4(uuid,bigint)'))` = `1592aaed67aacbe012d5030725b3fbe1`;
    - the 28 marker is absent;
    - `media_resolve_verse_v1` is present;
    - `authorize_owned_media` calls v4.
  - **29:**
    - the md5 of `pg_get_constraintdef(verse_resources_content_chk)` = `e3cc54e42e29517b4b218b103459d1bf`;
    - open `media_removal_steps` for resources = **3**;
    - `verse_resource` admissions on deleted resources that are `awaiting_review` for an operational reason = **1** (the backfill's expected count; the 2.2.2 grant's S5 stage);
    - the trigger `settle_deleted_resource_admission` and the function `settle_deleted_resource_admission_v1` are absent;
    - **one privileged read-only count** (database owner, READ ONLY) for the 3 open steps' object keys: storage objects present (**expect 0**) and their fence states (**expect `removed`**). It confirms the bytes are already gone and only the row scrub was failing (`release-2-2-3-source.md` §2).
  - Any mismatch stops the session before §3.2.

### 3.2 The restore point first

Before migration 28, record the newest backup point on the data host (`/var/lib/rora-recovery/status.json`: name, time, `offhost.state`; read only) as this release's restore point.

### 3.3 Migrations 28 then 29, each verified before the next (both before the API)

**Method (each):** the release 2 `tools/apply.sh <n> <sha>` pattern.
- It sha-checks the file against R2.2.3's export, then runs `psql -X -v ON_ERROR_STOP=1 -f <file>` exactly as written.
- Each file is one transaction, READ COMMITTED, `lock_timeout 5s`; a lock wait fails fast and is retried.
- **Both are pre-approved (A3) and both are SENSITIVE:** 28 patches a byte-authority function, and 29 changes a CHECK on an existing table and rewrites rows in its backfill.

| # | Purpose | Locks and backfill | Verify (live catalog, READ ONLY) | D-066 runtime read | Rollback (data-preserving) |
|---|---|---|---|---|---|
| **28** `room_media_seat_binding` (PS-FUNC-IOS-732, P1) | room images in the predefined Verses (1-4) were refused to everyone, including the sender: `authorize_owned_media_v4` bound the channel through the sender seat's NULL `verse_id`. **Guarded patch:** the live md5 must be `1592aaed…` and each of 3 anchors must occur exactly once. It binds a seat through `media_resolve_verse_v1`, and the legacy branch's viewer must hold an active membership in the **message's** Verse. For every persona with a `verse_id`, every predicate is unchanged. **The viewer rule is not widened** | `CREATE OR REPLACE FUNCTION` only: no table lock, no row change, no backfill | md5(v4) = **`24efe4ded642666129bc61c2e184ef2d`**; the marker occurs 3 times; owner, SECURITY DEFINER and `search_path` kept; EXECUTE for `service_role` only | (a) a `service_role` session (READ ONLY) can EXECUTE `authorize_owned_media`, and anon/authenticated cannot. (b) **The runtime proof is the phones' (§3.8):** one benign room image in a predefined-Verse room renders from the server URL for its sender and for the other phone's member | `…28….rollback.sql`: restores md5 `1592aaed…` exactly and refuses on drift. Independent of the API, in either order. It brings 732 back, so run it only if 28 itself misbehaves |
| **29** `resource_deletion_completes` (PS-FUNC-API-070, P2; PS-FUNC-ADMIN-069 extension, P3) | (1) **CHECK swap:** `verse_resources_content_chk` becomes `(<live expression>) OR (status = 'deleted')`. The scrub of a deleted resource then succeeds; until now no resource deletion has ever completed. Guard: the live def md5 must be `e3cc54e4…`. (2) **The settle trigger** `settle_deleted_resource_admission` (AFTER UPDATE OF status, row) on `verse_resources` → `settle_deleted_resource_admission_v1`. When a resource becomes `deleted`, its admission that is `checking`, or `awaiting_review` for an operational reason only (no person's decision, not child-safety restricted), is cancelled and its pending jobs are skipped. Classifier holds, a person's holds, refusals and restricted checks are untouched | ACCESS EXCLUSIVE on `verse_resources` (a small table) for the swap and the trigger. The validation reads every row once; no `verse_resources` row changes. **(3) BACKFILL, SENSITIVE, listed separately:** the same settle for admissions of resources that are **already** deleted. **Expected: exactly 1 row.** Record the NOTICE `PS-SWEEP 29 backfill: N admission(s) …`; anything other than 1 is recorded and the session stops before the API | `pg_get_constraintdef` = the new definition, VALID; the trigger is enabled; the function is SECURITY DEFINER with `search_path = pg_catalog, public` and no EXECUTE for PUBLIC, anon, authenticated or service_role; operational `awaiting_review` admissions on deleted resources = **0** | **The API's own scheduler completes the 3 open steps:** first the still-running R2.2.2 API, which needs no new code because the scrub now passes. Open `media_removal_steps` for resources: 3 → **0** after its next runs. API logs show no further `kind=resource … media_cleanup_failed`. The 3 resource rows are `deleted` and content-free (count) | `…29….rollback.sql`: lock first; drops the trigger and function; restores the live CHECK, **VALIDATED when no row violates it, otherwise NOT VALID, so scrubbed rows are kept** (no row is lost). Cancelled admissions stay cancelled. Independent of the API. It brings 070 back for new deletions, so run it only if 29 itself misbehaves. No backup is needed (nothing is deleted) |

- **Between the migrations and the API deploy,** the R2.2.2 API runs on the new schema, and both are compatible with it:
  - 28 changes only who may read a predefined room's bytes, toward the reviewed rule;
  - 29 lets R2.2.2's own scrub succeed and settles stale checks.
  - No signature or result shape changes.
- **After 29:** no new table, so the deletion manifest gains no entry.
- **API logs since 28:** 0 ERROR and 0 WARN from these paths.

### 3.4 Backend deploy (the guarded SHA method)

`node infra/release/rel.mjs deploy R2.2.3 <the API deployment active at P0> <the live sha at P0>`. Expected:

`node infra/release/rel.mjs deploy R2.2.3 3cd52db2-d3d7-4741-ad88-9c9680db3c9c a69e98682a25c5ad6f5e21218ba994c8e9228e5b`

- Run it through the release 2 `tools/rel.sh`, which hash-checks `rel.mjs` (`83ab9619…`) and `ciGate.mjs` (`91201d7b…`).
- **Guards:**
  - the CI gate on R2.2.3;
  - variables unchanged during the deploy (fingerprint before = after);
  - unrelated services unchanged, including the embed worker;
  - exactly one `prod-pin` trigger;
  - then `/health` = R2.2.3.
- **No dependency change:** lock `c71cf5a5…`; Railway runs `npm ci`. The portal dist ships inside this deploy.
- **After:** `/health` 200 ok, `deployedSha` R2.2.3; every worker ok (19); knownContent `ready`.

### 3.5 No embed worker deploy

The worker tree equals R2.2.2's, which equals R2.2.1's. It stays `8cba9d56`.

### 3.6 Web deploy (android's 2.2.3 client)

- The round 3 `w1-deploy.mjs` (sha256 `953375b0…`), retargeted to **R2.2.3** on `server/platform-sweep-22-r`, root `rora-frontend`, rollback `dpl_BkGhTMSN…`. It makes exactly one `POST /v13/deployments`, target production; Vercel builds from GitHub at R2.2.3. The guard reads the project first and records the request, so it cannot run twice.
- **Order: right after §3.4.** The 2.2.3 client calls no route that R2.2.2 lacks: the client delta adds no API path, and no backend route file changed. The order is therefore not a compatibility need; it keeps one release state.
- **Pass:**
  - the new deployment is READY and aliased to rorasocial.com, app. and www.; `gitSource.sha` = R2.2.3;
  - `/privacy` still shows `backups-interim` (`4d97ea25…`) and `safety-checks-interim` (`254dba5b…`).
- **Rollback:** promote the P0 production deployment (Vercel instant rollback, "Promote to Production", not "Redeploy").

### 3.7 After the deploys (smoke, ledgered and reversed)

**Who and where:**
- **Account:** the designated test account **mr.test (50)**, through R2.2.3's `scripts/intelligence/e2eSession.mjs` (a new session row, dropped after), plus **unauthenticated** requests.
- **Where:** its private test Verse **293** (50 is the only member; the 2.2.2 grant's S2 posted there with `verseType=aesthetic_club&verseId=293`) and its Reader Verse **229** (counts only).
- Each action goes into `social-ledger.md` and is reversed.
- Only generated media (a colour square); no person and no real content.

**Limit, stated plainly:** no second agent account exists. So "another signed-in viewer is refused" cannot be shown here.
- Every fixed route is behind `requireAuth`, so an unauthenticated request gets 401 before any lookup. That proves only that nothing is served anonymously.
- **The signed-in cross-account refusal is proven by the phones (§3.8: account 30 reads account 28's test posts and vice versa),** on top of the reviewed fixtures (`heldPostReads` 42/42 and the iMac's reviewer extensions).

| # | Check | Pass when |
|---|---|---|
| S1 | `/health` | `deployedSha` R2.2.3; every worker ok (19); knownContent `ready`; holds 0 |
| S2 | **The author's own Only-me and held posts (#286, R222-A1, 072, comments).** In Verse 293, create (a) an Only-me text post `[sweep-test] 2.2.3 only-me` and (b) a post with one staged benign PNG, read at once while its automated check holds it | As account 50, for both posts, **at once**:<br>- Post Focus `GET /verses/feed/item?postId=` → **200** with the content (the held one with `_moderation.viewerVisibility` `under_review_notice` / admission `checking`, rendered as posted);<br>- the persona profile list `GET /verses/users/subacc/<own>/posts` lists both, with media for (b);<br>- the watch page `GET /verses/posts/<id>/watch` → **200** (072; it answered 500 before);<br>- `GET /verses/posts/<id>/comments` → **200** (author unchanged);<br>- the Overview `GET /rora/main/overview/subaccount/<own>/content?contentType=posts` shows both, in the owner projection (735) |
| S3 | **Nobody else, unauthenticated** | For S2's ids: the profile list, `/verses/posts`, Overview content, `/verses/feed/item`, `/verses/posts/<id>/watch` and `/verses/posts/<id>/comments` → **401**, with no body content. The public share resolver for each id → refused (`403 verse_post_not_public` or 404), with no caption, media or `[sweep-test]` in the body |
| S4 | **070 completes** (counts; privileged READ ONLY, as in 2.2.2) | open `media_removal_steps` for resources **0** (3 at P0); the 3 rows `deleted` and content-free; no further `kind=resource` failures in the logs. **The completion happened through the API's own scheduler** (29's D-066) |
| S5 | **069: the files-hold admission settled** | the 1 operational `awaiting_review` admission of a deleted resource is `cancelled` (NOTICE count 1); its pending jobs `skipped`; 0 such admissions remain; the portal review queue no longer lists it (read only, no portal action) |
| S6 | **732 (28), the server half** | the catalog checks of §3.3. **The live image proof is the phones' (§3.8)** |
| S7 | G-0 | direct to the Railway edge → **403 `origin_not_allowed`**; through Cloudflare → 200; `/health` direct 200 |
| S8 | Version and geo | `minimumVersion` null on ios and android, `updateRequired` false; `/auth/signup/mode` through Cloudflare reports available (no header value logged) |
| S9 | Web | §3.6's pass conditions, on all three hosts |
| S10 | Reverse | S2's posts deleted (`GET` 404); the session dropped. Expected residue (account 50's, purged with that account): one published composer stage, one prescreen job (pruned after 7 days), one consumption row |

No portal action and no phone action happen in this session.

### 3.8 After deploy-verified

- **`prod-pin` → R2.2.3** (owner), so the dashboard can only redeploy what is live.
- **Phones** (`phones-available`; coordinator; SWEEP-SOCIAL: accounts 30 and 28 only, `[sweep-test]`, generated images only, every step reversed):
  - **Both rebuild R2.2.3 and install in place:** the client changed. `rora-frontend/ios` is R2.2.2's, so the iMac needs no native change.
  - **732 live (28's D-066):** in a predefined-Verse room both accounts belong to, one benign generated image sent from one phone renders from the server URL on both.
  - **The reader rule, signed in, cross-account** (071/734/737/072, comments). Account 28 creates an Only-me post in a Verse both accounts belong to. Account 30 then checks:
    - 28's profile list and the Verse post pool do not list it;
    - Post Focus by its id, the watch page and its comments by id answer 404;
    - 28 still sees and opens it.
    - Reverse.
    - The Overview board path is covered by the fixtures. Saving another account's post to a board would be a new social action, so it is not done.
  - **The iMac's 733 (keyboard) and 731 (direct focus)** physical checks.
  - **R222-A1/A2:** a fresh post appears to its author at once and renders in the profile viewer.

## 4. Old-client compatibility (installed R2.2.2 builds until the phones update)

| Area | What an R2.2.2 client sees on the R2.2.3 API |
|---|---|
| Wire | unchanged: no route, request shape or response field was removed or renamed (contracts `cs6-send-2026-11-02.6` → `.10` are read-side) |
| Others' posts | posts the viewer may not read (held, removed, Only-me, outside a self-Verse audience) stop appearing in profile lists, pools, boards, saved, feeds, Focus, related, trending, explore, the watch page and the legacy Main feed. Comment reads and creates on such a post answer `404 Post not found`, the answer those routes already give for a post outside the viewer's audience |
| The author's own posts | held own posts open in Post Focus; own posts in boards, saved and Overview arrive in the owner projection (a removed own post shows the removal notice, the approved Main correction under #286) |
| The watch page | answers 200 on every allowed read (it answered 500) |
| Predefined room images | served to the room's members (refused to everyone before) |
| Version floor | unchanged (null): no client is told to update |

**The reverse:** the 2.2.3 client on the R2.2.2 API (after an API rollback) loses only the server fixes above. It needs no 2.2.3 route, so nothing breaks. **The API and the web can be rolled back independently.**

## 5. Rollback (per unit, in this order)

| Step | What | How |
|---|---|---|
| 1 | **API** | Railway rollback to **the deployment active at P0** (expected **`3cd52db2-d3d7-4741-ad88-9c9680db3c9c`** = R2.2.2). Use the release 2 `tools/rollback-api.mjs` pattern retargeted to that ID: it refuses any other target and refuses `446995f5`, `79b56524` and `4d2327da`, then waits for `/health` = `a69e9868`. Further fallbacks: `e5fde932-bf87-413e-b88e-4d4589892014` (R2.2.1), then `f2b5aab7-3161-429f-ba55-8fb2b23b29e3` (R2.2), then `98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0` (R2.1). **Never `446995f5`, `79b56524` or `4d2327da`.** After the phones install 2.2.3 an API rollback stays safe (§4), but it re-opens the fixed read paths, so it is the owner's call |
| 2 | **Web** | promote the P0 production deployment (expected `dpl_BkGhTMSNtLjex8VdPnVpJymb5bp9`, same notices), after step 1 or alone |
| 3 | **Migration 29** (only if 29 itself misbehaves) | `…29….rollback.sql` (sha-checked): lock first; drops the trigger and function; restores the live CHECK, NOT VALID if scrubbed rows exist (none lost). Independent of the API. Afterwards new resource deletions stall again (070) |
| 4 | **Migration 28** (only if 28 itself misbehaves) | `…28….rollback.sql` (sha-checked): restores md5 `1592aaed…` exactly, and refuses on drift. Independent of the API. Afterwards predefined room images are refused again (732) |
| — | **`prod-pin`** | if the API is rolled back after `prod-pin` moved, the owner moves it back to `a69e9868` |
| — | **Worker, portal (beyond the API), variables, re-check switch, off-site copy** | not changed by this release; nothing to roll back |
| — | **Legal** | nothing is activated; `activationAllowed=false` |

Never run a rollback that is not sha-checked against R2.2.3. Rollback files never run unless that rollback is needed.

## 6. What this release carries (to verify live and close by ID)

| ID | What | State after this release, if the checks pass |
|---|---|---|
| PS-FUNC-IOS-732 (P1) | predefined-Verse room images served to the room (migration 28) | verified by the 28 catalog check and the phones' room image (§3.8) |
| PS-FUNC-API-070 (P2) | resource deletion completes (migration 29) | verified by S4 |
| PS-FUNC-ADMIN-069 (P3) + extension | files-hold stage shown as checking; a deleted resource's stale check settles (29) | verified by S5 and the 29 backfill count |
| PS-SEC-API-071 (P1) + the audit (737 P1, 734, 735, 736) | the post reader rule on every reader; the owner projection everywhere | fixed-unverified (source/fixture; iMac #1772 #1791 #1799) → verified by S2/S3 and the phones' cross-account checks |
| PS-FUNC-API-072 (P2) | the watch page answers allowed reads | verified by S2 |
| comments by post id (071 class) | refused to a viewer who may not read the post | S2 (author 200), S3, and the phones (404 cross-account) |
| R222-A1/A2 (#286) | the author's own held post opens and renders | S2 and the phones |
| PS-TEST-API-738, PS-TEST-API-739 (P2, tests) | the scheduler proof waits for the durable completion; a fixture time bomb removed | verified by the exact-head CI run at P0 (`rel.mjs ci`) |
| android 2.2.3 client (733, R222-A1/A2, P3s; contract #1789) | the client half | the phones (§3.8) |
| PS-SEC-API-067 (P3) | the create response echoes `metadata.moderationGate` | stays open (post-launch) |

## 7. Limits and open items (none blocks the grant)

- **GitHub CI on R2.2.3 is not read here** (§1.4). `rel.mjs ci R2.2.3` at P0 is the gate, with no exception.
- **Signed-in cross-account refusal** is proven by the phones and the fixtures, not by the grant smoke (§3.7 limit).
- **The Overview board path's cross-account case** is fixture-proven only. A live check would need a new social action (saving another account's post to a board).
- **P3s (not blocking):**
  - the frontend build log's dep-scan noise (§1.4), android's;
  - `feedService.getPostInteractions` / `createPostInteraction` are unmounted and ungated: delete or gate them if they are ever wired;
  - `listProfileBoards` `itemCount`/`postIds` and the Verse aggregate stats count every post (ids and counts only, `release-2-2-3-source.md` §9.2).
- **Open owner follow-ups, carried:**
  - the root review of deletion requests 3 and 4, then O-16;
  - O-14;
  - the 036 restore proof on another host.
- **No live verification happened here:** everything above is source, fixture, build or disposable DB. This proposal claims no owner acceptance.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-proposal-2-2-3.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-3/assembly-checks.txt
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-3/pgproofs-assembly.txt
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-3-source.md
