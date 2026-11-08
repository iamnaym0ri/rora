# PLATFORM-SWEEP release 2.2.7 application receipt

Release commit R2.2.7: **`1813399ec330a78223034c69073ac228effcea32`** on `server/platform-sweep-227-r` (release-source #2291,
manifest revision 4; product exactly `7aa8fb40e61fa75cc2f15a431712762befeb0f30`, docs only above it). Owner-granted
direct operator session, rora-Server, 8 November 2026 UTC. Operator checkout: `/home/iamnaym0ri/rora-ps-release22/wt`
(new local branch tracking `origin/server/platform-sweep-227-r`, HEAD = R, no force). Exact Git archive:
`/home/iamnaym0ri/rora-ps-release227/src` (44,778 files = R's tree minus `docs/parking*`, which was excluded and never
opened). The superseded candidates `54b3f268`, `0265966a` (release) and `4aeb6b01`, `8358469a`, `2548eb28` (server-source)
were never applied.

## Final status — COMPLETE, 8 November 2026, 21:57 UTC

**R2.2.7 is live.** Migrations 46 and 47 are applied and verified: 46's verify printed `migration_46_verify_passed`,
47's printed `migration_47_verify_passed`, and D-066 passed for both through `service_role`. The embed worker, API and
web serve R. The worker reports the default mapping `sfw-2026-11-08.2` for images and videos. M-1 needed **no write**
(no pin). M-2 counted 4 held items; nothing was released. Smoke passed and its one post was reversed. `prod-pin` = R,
and Railway SKIPPED its pin-triggered build. Nothing was rolled back.

| Component | Active deployment / source | Rollback target |
| --- | --- | --- |
| API | `3c80867a-7a34-48ec-bb5a-b327c2c5cc7c` / `1813399e…` (SUCCESS 21:47:21Z) | `bb003461-1c4b-4507-8c35-89141bb5d0a9` / `f8b758bf…`, canRollback=true re-read after replacement (21:56:58Z) |
| Embed worker | `8934d6d5-f6a4-4e64-90d9-d65919ba91f2` / `1813399e…` (SUCCESS 21:43:17Z) | `577d7bc1-b4c8-4cbf-b1f7-10e4aa77bcfb` / `9f9cb210…`, canRollback=true re-read after replacement (21:43:36Z) |
| Web, all three hosts | `dpl_G2q2ZgYM7fpEfDTcj2VF2WoScd7h` / `1813399e…` (READY 21:50:05Z) | `dpl_Bsm1i7YR6HSZgJjpsj6QE7oktNJy` / `f8b758bf…` |
| Database | migrations 05–47 | SQL rollbacks pinned below (47 → 46) |
| Moderation policy pin (M-1) | unpinned (NULL): the worker default `.2` applies | nothing to restore (prior value NULL) |
| `prod-pin` | `1813399ec330a78223034c69073ac228effcea32` (from `f8b758bf`, fast-forward) | — |

Throughout, there was one prod-pin trigger and the API variable HMAC stayed **`9606481ce9f8bc4e`** (P0 through the final
read); the worker's stayed **`0e38658832554144`** across its deploy. Of the unrelated Railway services only the embed
worker changed (this release). **No variable was set, changed or printed. No PhotoDNA or NCMEC variable exists** (by
name, before and after): both stay OFF.

## P0 (read-only), 21:13–21:38Z

| Check | Result | Evidence |
| --- | --- | --- |
| SSH / fetch | ED25519 listed; `origin/server/platform-sweep-227-r` = R; `origin/prod-pin` = `f8b758bf`; local branch created tracking origin, HEAD = R | — |
| **CI on exact R** | **10/10 required jobs success**, Legal Artifact Integrity included. Baseline **42523687190**, Secret Scan **42523687166**, Backend Suites **42523687143**. The first read (21:14Z) had Backend Vitest in progress; re-read green at ~21:30Z and again at 21:38:24Z, before any write | `p0/ci-initial-in-progress.json`, `p0/ci.json` |
| **Railway auth** | First `rail` (21:17:48Z): **Not Authorized** (the CLI token had expired 07:49:12Z). Stopped before any write; the stored refresh token was not used. The owner refreshed the login; every Railway read from 21:37Z ran on it | `p0/preflight-auth-stop.json` |
| Railway | API active = `bb003461` only, SUCCESS on `f8b758bf`, branch prod-pin, **canRollback=true**; 1 trigger; HMAC `9606481ce9f8bc4e`. Worker `577d7bc1` on `9f9cb210`, canRollback=true, 0 triggers, HMAC `0e38658832554144`, health ok | `p0/rail-before.json`, `p0/prior.json`, `p0/worker-before.json`, `p0/worker-prior.json` |
| Variable names | `PHOTODNA_SUBSCRIPTION_KEY`, `PHOTODNA_ENDPOINT`, `PHOTODNA_RUNTIME_PINS`, `NCMEC_CYBERTIP_USERNAME`, `_PASSWORD`, `_ENVIRONMENT` all absent; `RORA_MEDIA_ALERT_EMAIL` present | `p0/envnames.json` |
| Health / G-0 | 200/ok on `f8b758bf`, 19 workers, only `essential.account_deletion` non-ok (`deletion_review_pending`, 2 completed deletions pending verification: the expected 2.2.6 state). 3 protected paths direct 403 `origin_not_allowed` / Cloudflare 200; version floors null. Known content ready, `arachnid_shield` on, `photodna` off | `p0/health-before.json`, `p0/transport-before.json` |
| Web | `dpl_Bsm1i7YR6HSZgJjpsj6QE7oktNJy` READY production on `f8b758bf`, all three hosts. The Vercel CLI renewed its own login (`whoami`, output discarded) after a first 403 | `p0/web-before.json` |
| Worker baseline | authenticated capability report: default and effective mapping `sfw-2026-10-06.1` (launch); image (Google Vision) and video (Video Intelligence) configured; lanes idle | `deploy/worker-capabilities-before.json` |
| **Source integrity** | **92/92**. R^ = `7aa8fb40`; R docs-only over it; `f8b758bf`, `54b3f268`, `0265966a`, `4204a891`, android `5a061584` and every listed commit are ancestors. Since `0265966a` only `embed-worker/` changed; since `54b3f268` only the worker, the 3 island files and the one `rora_embed_worker.py` binding in `release.json` (now `279a3ef6…`). Trees equal `assembly-inputs.json`; `infra`, `scripts`, `rora-admin-portal`, `supabase` = live. `RoraCallDevice.swift` = `ba8ca5ca`'s blob `e67322fa`. Root, backend, frontend and portal locks and the worker's `requirements.txt` = live. Portal dist = live and its hashes match. 3 Vercel guards false. **357 legal bindings, `activationAllowed=false`**, effective 2026-12-02, the 4 expected pre-activation issues | `p0/source-integrity.json` |
| **Migration hashes** | 46 `f68c8987…` (verify **`9a900d6f…`**, rollback **`b5a602dd…`**); 47 `9ce11d0d…` (verify **`03eb24eb…`**, rollback **`17e9b1b0…`**), each in the export and the git blob. The superseded 46 verify `95fcdf47` exists only as `backend-logic/tests/fixtures/migration46-superseded/verify-04d43b91.sql` and was never used. Worker files match `migration-hashes.txt` | `p0/source-integrity.json` |
| **Prerequisite catalog** | **48/48**. The queries of `round-227/m46-and-moderation-catalog.mjs` and `m47-catalog.mjs`, loaded verbatim from their committed captures, as `rora_audit_ro`; owner-log counts, the deletion state and locks on the operator connection, READ ONLY | `p0/catalog.json` |
| **M-1 read** | **active 1, active_pinned 0, active_mapping NULL** (the M-1 rollback value is NULL) | `p0/catalog.json` |
| Restore point | **`rora-recovery-20261108T042012Z.cms`**, completed 04:20:37Z, **278,655,173 bytes**, local file present, off-site copy verified by download (7 off-site points), no review required. Read at 21:21Z and **again at 21:38:27Z, immediately before 46**; backup untouched | `p0/restore-point.json`, `p0/restore-point-pre46.json` |

Prerequisite catalog detail (proposal section 4 item 4), all as expected on 8 Nov:
- **46:** no `verse_owner_audit_post_%` index and no `verse_post_outcome%` function or trigger anywhere;
  `moderation_subject_state` triggers are exactly `media_cache_invalidation`, `media_safety_release_guard`,
  `reader_work_file_release_guard`; the owner log has 3 indexes and no trigger; 1,021 rows, **0 `verse.post.*`** (nothing
  in the new indexes' scope).
- **47:** `composer_stage_consumers` exists, RLS on, no SELECT for anon, authenticated or service_role;
  `media_upload_stages.request_key` unique (`media_upload_stages_request_key_key`); no `composer_stage_consumer_v1`.
- PG 17.6. No other session held a lock on any target relation.
- Counts beside the design: 4 admissions awaiting review (expected 4); 2 policy rows, 1 active.

## Migrations — applied in order, before the worker and the API

Each file came unedited from the exact archive: sha256-checked against the export and the git blob at R (and its
rollback's), framing-checked, run once with `psql -X -v ON_ERROR_STOP=1 -f` in `postgres:17`. Forward files are one
transaction with lock timeout 5 s; the verify files are their own `BEGIN TRANSACTION READ ONLY … ROLLBACK`. The
connection string stayed in memory and the logs are redacted. Each step was gated on the previous one's success and
catalog/D-066 receipt.

| Step | Time (UTC) | Result | Verification |
| --- | --- | --- | --- |
| 46 `f68c8987` | COMMIT 21:38:41 | APPLIED (exit 0; BEGIN, SET, DO, CREATE INDEX ×2, CREATE FUNCTION, REVOKE, CREATE TRIGGER, COMMIT; no notice or warning) | **14/14** (21:38:59). Both indexes on `verse_owner_audit_events` by `indrelid`, unique, valid, ready, with the exact definitions. Trigger `verse_post_outcome_removed` enabled, `AFTER INSERT OR UPDATE OF visibility_state … FOR EACH ROW`; the table's triggers are the 3 existing + it. `verse_post_outcome_note_removed_v1()` SECURITY DEFINER, exactly `search_path=pg_catalog, public`, owner postgres, no PUBLIC EXECUTE (ACL `postgres` only). Every relation's owner, RLS, forced RLS and ACL, every policy and table privilege, and all existing indexes and triggers unchanged since P0. **D-066 PASS:** `service_role` (READ ONLY) `SELECT count(*) … WHERE action_type LIKE 'verse.post.%'` = 0, no error |
| **46 verify `9a900d6f`** | 21:38:50 (ROLLBACK) | **PASSED** | exit 0, printed **`migration_46_verify_passed`**, rolled itself back |
| 47 `9ce11d0d` | COMMIT 21:39:12 | APPLIED (exit 0; CREATE FUNCTION, REVOKE ×2, GRANT, COMMENT, COMMIT) | **17/17** (21:39:24). `composer_stage_consumer_v1(bigint, text[])` SECURITY DEFINER, STABLE, set-returning `TABLE(request_key, parent_table, parent_id)`, exactly `search_path=pg_catalog, public`, owner postgres, comment present; EXECUTE `service_role` only (ACL `postgres=X, service_role=X`; not PUBLIC, anon or authenticated). `composer_stage_consumers` still private (no API-role SELECT/INSERT/UPDATE/DELETE) with RLS on. 46's objects intact; every other relation, policy, privilege, index and trigger unchanged since P0. **D-066 PASS:** `service_role` (READ ONLY) `composer_stage_consumer_v1(30, ARRAY['receipt-probe-not-a-key'])` = 0 rows, no error |
| **47 verify `03eb24eb`** | 21:39:14 (ROLLBACK) | **PASSED** | exit 0, printed **`migration_47_verify_passed`**, rolled itself back |

No DROP, row deletion, rewrite or backfill. No refusal, so no rollback was considered.

## Worker, M-1, API and web

- **Worker**, by the 2.2.5 method (`rel-worker.mjs deploy R 577d7bc1… 9f9cb210…`; the API was not deployed until it had
  passed). The guard re-read 10/10 CI on R, 0 worker triggers, the prior active with canRollback=true, health ok and
  the HMAC. It triggered **`8934d6d5`** (21:39:42Z): BUILDING → DEPLOYING → **SUCCESS 21:43:17Z** on exactly R; health
  200 ok (database present); the only active worker deployment; variables and unrelated services unchanged; 0 triggers.
  Evidence: `deploy/worker.jsonl`.
  - **Capability report** (authenticated, credentials from the local backend `.env` in memory; the URL is the worker
    host): boot 21:43:05Z (this deployment); **default `mappingVersion` = `sfw-2026-11-08.2`**; the active policy
    (`99af5178…`, version 1.1.0) resolves to **`sfw-2026-11-08.2`** with required `suitability.image` and
    `suitability.video`, no unknown requirement; Google Vision and Video Intelligence configured; admission ledger and
    screening results readable; lanes idle. R's `media_policy.py` (`86516d17…`, deployed by commitHash) maps
    `sfw-2026-11-08.2` to `unchecked_passes = (image, video)`. Evidence: `deploy/worker-capabilities-after.json`.
  - Worker logs (7 lines, 21:43:05–21:43:45Z): **0** `42501`, permission denied, Traceback, ERROR or "Active policy
    unreadable". Evidence: `deploy/worker-logs.json`.
- **M-1** (proposal section 6 step 2): the step 1 read was NULL, and a re-read at 21:44:00Z with the same SELECT gave the
  same (1 active, 0 pinned, NULL). **No write**: the worker default `.2` applies. Rollback value NULL: nothing to put
  back. Evidence: `deploy/m1.json`.
- **API**, by `rel.mjs deploy R bb003461… f8b758bf…`. The guard re-read 10/10 CI, the single prod-pin trigger, the prior
  as the active deployment with canRollback=true, and health ok on the prior. It triggered **`3c80867a`** (21:44:16Z):
  BUILDING → DEPLOYING → **SUCCESS 21:47:21Z** on exactly R. Health 200/ok with deployedSha = R; variables and unrelated
  services unchanged; 1 trigger. Evidence: `deploy/api-deploy.jsonl`.
  - G-0 after the deploy: direct 403 / Cloudflare 200 on all 3 paths; direct and Cloudflare health on R; version floors
    null. Evidence: `deploy/transport-after-api.json`.
  - Workers at the final read (21:56:58Z): **18 reported, 17 ok**; `essential.account_deletion` failed with
    **`deletion_review_pending`** (2 completed deletions await your verification in the portal), as after 2.2.6. The
    `drift` scan (15-minute interval) had not reported yet after boot, as in 2.2.6. Evidence: `deploy/health-final.json`,
    `deploy/account-deletion-state.json`.
  - **Served portal hashes: not read directly.** The portal is mounted under the path in the `PRIV_PORTAL_TOKEN` Railway
    variable, whose value is not read (as in 2.2.6). Instead: the API was built from exact R (deployment commitHash = R),
    whose `priv-portal-dist` sha256 values match the committed dist and equal live `f8b758bf` byte for byte
    (source integrity). This is a source-level proof, not a served read.
- **Web:** one production POST from exact R, ref `server/platform-sweep-227-r`, with the existing configuration and
  guards (production target re-checked = `dpl_Bsm1i7YR…` first). **`dpl_G2q2ZgYM7fpEfDTcj2VF2WoScd7h`** READY at
  21:50:05Z; Vercel identity shows the production target with `gitSource.sha` = R, and `rorasocial.com`, `app.` and
  `www.` all point to it. Evidence: `web/logs/W1-*.json` (gitignored, kept in the checkout), `web/verification.json`.
  - All 6 `/.well-known` files return 200 `application/json`, no redirect, exact source hashes (unchanged since live).
  - `/privacy` on all three hosts renders all 6 notices with their catalog sha256 (`safety-checks-interim`,
    `release-2-interim`, `backups-interim`, `provider-gifs-privacy`, `deletion-interim`, `cloudflare-edge-check`).
    Screenshots in `web/`.
  - **One-line call island (126):** the served bundle on all three hosts now contains `incoming-call-island-line` and
    `--incoming-call-line-scale` (`/assets/index-DR2Jf8Bl.js`, `/assets/index-CVQZhc5a.css`). The pre-deploy baseline
    had neither, although the crawl reached the old island module (`index-DYfcVJtl.js`). Evidence: `web/verify-before.json`.

## M-2: held images and videos (counts only)

The proposal's section 6 step 5 query (lines 275–311 of `release-proposal-2-2-7.md`, sha256 `a76334c2…`), extracted at
run time, byte-identical to the disposable-proven `m2-query-check.sql`, run once unedited (`psql -f`, its own
READ ONLY transaction, rolled back) at 21:50:55Z:

| Class | Count |
| --- | ---: |
| A likelihood hold (publishes under .2) | **3** |
| B image or video: answered incompletely (publishes under .2) | 0 |
| C image or video: error or timeout (publishes under .2) | 0 |
| D stays held: setup (401, 403, RPC 7/16, no key), Rora read or limit, unsupported, other | **1** |
| Total awaiting review | **4** (expected 4) |

So **3** of the 4 held items would have published under the new rule; **1** stays held. **Nothing was released, cleared
or re-judged.** You decide each item in the portal's review queue. The count was 4 again after the smoke. Evidence:
`smoke/m2-counts.json`.

## Smoke — passed, reversed, ledgered (21:51–21:53Z)

Owner-controlled fixture **account 28** only, plus unauthenticated requests and generated benign images. Account 30 owns
no plain Aesthetic Verse (its only Verse, 313, is a public Reader), so the proposal's "Account 30 (or 28)" resolved to
**28 posting to its own existing plain Aesthetic Verse 140**: `aesthetic_club` with no recipe (the
`AestheticPhoneComposer` path that 117 fixes), invite-only, active members fixtures only, posted to before. The post used
the composer's own "Only me" visibility. Sessions came fresh from R2.2.7's `e2eSession.mjs` (sha256 = R's blob):
**3 minted / 3 dropped / 0 drop failures, 0 errors**. Every line is in `social-ledger.md` (section "Release 2.2.7
operator smoke") and `smoke/ledger.jsonl`.

| Smoke | Result |
| --- | --- |
| Health, legal | `/health` 200 ok on R; only the expected `account_deletion` non-ok. Legal catalog: upcoming r10 pair, effective 2026-12-02; 357 bindings and `activationAllowed=false` (source). **PASS** |
| Aesthetic posting (117, 492) | Operation `190528a6-01fb-4d8a-8ff7-2a26323f45d8`: 2 generated 128×128 PNGs staged, **201 `stored` ×2**, each status 200 `stored` / `consumer.state: none`. Create `POST /verses/aesthetic/posts/create` with the composer's exact meta and `Idempotency-Key` → **200, post 3523**, response media 2. DB: one post in Verse 140 by 28, `private`, **2 media**. Each slot's status: `published`, **`consumer.state: post`, `post.id: 3523`, `posted`**. Moderation state visible/clean. **Reversed:** the author's `DELETE` 200; 0 post rows; both slots then answer post 3523 `unavailable` (terminal); 0 stage rows, 0 stored objects, 0 consumer rows remain. **PASS** |
| Verse Logs (122, 46) | `GET /verses/140/admin/audit?kind=post_outcomes` as owner 28 → **200, `available: true`**, 0 entries. No refusal provoked. The 46 runtime read is in the migration table. **PASS** |
| Calls (490) | First a count-only read: 0 live ringing v2 calls. `GET /calls/incoming` (28) → **200 `{available:true, calls:[]}`**; unauthenticated → 401. Call tables unchanged (18 sessions, 58 events). No call placed, joined or answered. **PASS** |
| Moderation (124, 125, 127) | Worker capability report: `sfw-2026-11-08.2`, images and videos (above). M-1 recorded (no write); M-2 class counts recorded. Nothing uploaded to provoke a refusal. **PASS** |
| Call island (126) | Served web bundle contains the one-line island on all three hosts (above). No call placed. **PASS** |
| NCMEC, PhotoDNA | `/health` known content: `photodna` enabled=false, state `off`; no `PHOTODNA_*` / `NCMEC_*` variable exists (names only, re-read after the deploy). **PASS** |
| G-0 final | 21:53Z: direct 403 / Cloudflare 200 on all 3 paths; health on R; version floors null. **PASS** |

Observation, not a gate: the bounded watch of the worker's decision on post 3523 found no `media_admissions` row keyed
`subject_type='post'` for it, so the worker's screening of these two images was not observed by that query. The
post's moderation state read visible/clean. Evidence: `smoke/fixtures.json`, `smoke/residue.json`, `smoke/summary.json`.

## prod-pin (step 8)

The gates in `tools/pin227.sh` all passed: P0, both migrations and verifies, the worker and its `.2` report, M-1, the
API and its rollback target, web, M-2, smoke and the final transport, no rollback recorded, HEAD = R, and SSH. Then the
fetch: prod-pin `f8b758bf`, branch = R. The grant's check printed **`fast-forward ok`** before the one non-forced push,
`f8b758bfb..1813399ec → prod-pin` (completed by 21:53:47Z). **`git ls-remote`: `refs/heads/prod-pin` =
`1813399ec330a78223034c69073ac228effcea32`.** Evidence: `deploy/prod-pin-push.txt`.

Railway's pin-triggered job **`ca3c2be1-c489-4b51-badd-8edfcc1c608f`** was BUILDING at 21:54:00Z and was left
untouched; it was **SKIPPED** by **21:56:43Z**. The final read at 21:56:58Z confirms **`3c80867a` is still the only active
API**, on R, with 1 trigger, HMAC unchanged, and only the embed worker changed among the other services since P0.
`bb003461` keeps canRollback=true. Evidence: `deploy/pin-trigger-observations.jsonl`, `deploy/rail-final.json`,
`deploy/api-prior-final.json`, `deploy/health-final.json`.

## Rollback guidance (none run)

Proposal section 8, with this release's IDs:
1. Stop further release actions; capture state read-only; delete nothing.
2. **Web:** promote `dpl_Bsm1i7YR6HSZgJjpsj6QE7oktNJy`.
3. **API:** guarded rollback to `bb003461-1c4b-4507-8c35-89141bb5d0a9` (`f8b758bf`, canRollback=true). The old API uses
   neither migration, so 46 and 47 can stay.
4. **Worker:** roll back to `577d7bc1-b4c8-4cbf-b1f7-10e4aa77bcfb` (`9f9cb210`, launch mapping, canRollback=true). M-1
   wrote nothing, so there is no policy value to restore first.
5. SQL, only if the schema must be reverted, sha-checked, in the order 47 → 46:
   - 47 (`17e9b1b0…`) drops `composer_stage_consumer_v1` only; the API then answers the `.2` stage status;
   - 46 (`b5a602dd…`) drops the trigger, its function and both indexes, lock-first; every owner-log row stays.
6. Reconcile prod-pin under you.

Never use `446995f5`, `79b56524` or `4d2327da`.

## History

**8 Nov, 21:17:48Z: Railway Not Authorized at the first `rail` read** (the CLI token had expired at 07:49:12Z). No write
had occurred. The stored refresh token was not used. Read-only P0 work went on (source integrity, catalog, M-1, G-0,
web, worker baseline, restore point) and every write tool was prepared and syntax-checked. You refreshed the login;
everything from `rail` onward (21:37Z) ran on it. Evidence: `p0/preflight-auth-stop.json`.

## Tools

All 15 published 2.2.6 tool hashes (`tool-hashes.json` at `64d4b3ea`), all 36 of 2.2.5's
`application-tool-hashes-final.json` and all 11 of the canonical-erasure `tool-hashes.json` were re-verified before reuse.
`rel.mjs` `83ab9619…`, `ciGate.mjs` `91201d7b…`, `web-read.mjs` `e4ede77b…` and `e2eSession.mjs` `9ba62edf…` are
unchanged. Retargets and new tools, with their sha256, are in `release-2-2-7-application/tool-hashes.json`.

Local corrections before first use (no failed run; none changed SQL or product code or weakened a check): the
`db.mjs` provenance comment; the smoke's Verse Logs read (`audit.available` / `audit.entries`, per
`ownerAuditService.js`) and its admission ordering (`media_admissions` has no `created_at`). The migration verify steps
use their own read-only framing check (the 46/47 verify files open with `BEGIN TRANSACTION READ ONLY` and carry no lock
timeout).

The redacted psql logs (`apply/*.log`) and the web deployment records (`web/logs/`) are gitignored. As in 2.2.6 they
stay in the operator checkout, and their results are in the published `apply/apply-*.json` (including both verifies'
notices) and `web/verification.json`. The publication secret scan (`publication-secret-scan.json`) covered every file:
0 findings.

`social-ledger.md`: the 2.2.6 operator smoke section (79 lines) exists only on `64d4b3ea`, which is not an ancestor of
R. It was carried over verbatim (R's ledger is an exact prefix of that version) before the 2.2.7 section was appended.

## Not performed / not touched

- No variable, secret or Railway/Vercel setting was set, changed or printed. Railway values were read in memory only for the guards' HMAC.
- No PhotoDNA/NCMEC or moderation-threshold setting. No M-1 write (not needed).
- No held item released, cleared or re-judged.
- No product code edit. No push to `main`.
- No dashboard Deploy; worker and API were never deployed concurrently.
- No legal activation.
- No Cloudflare notice or report submitted.
- No real call; no user email.
- Backup and the re-check untouched.
- No store build or phone action.
- No social action beyond the ledgered, reversed smoke.
- No relay checkout or service touched, and no relay board tool used. `~/projects/rora` was only read, for `backend-logic/.env`.
- The two pre-existing untracked helpers under `release-2-2-5-deletion/` were preserved and not published.

Next, per the grant's part B: confirm the backend-live gate, have both phones install R2.2.7, then run your phone
checklist. The 3 class-A held items (and the 1 class-D) are yours to decide in the portal review queue. Verifying the 2
review-pending deletions in the portal clears `essential.account_deletion`.
