# PLATFORM-SWEEP release 2.2.8 application receipt

Release commit R2.2.8: **`dd94c0f1dc834523c0decbea4075178ecac20318`** on `server/platform-sweep-228-r` (release-source #2325,
manifest revision 4; product exactly `2537407b8d0573a6d02376ddb93d2c96f0bdfb76`, docs only above it). Owner-granted
direct operator session, rora-Server, 9 November 2026 UTC. Operator checkout: `/home/iamnaym0ri/rora-ps-release22/wt`
(new local branch tracking `origin/server/platform-sweep-228-r`, HEAD = R, no force). Exact Git archive:
`/home/iamnaym0ri/rora-ps-release228/src` (44,902 files = R's tree). The reviewed inputs `7aff4fd2`, `e76f4696`,
`1d87fca8` and android's candidates were never deployed.

## Final status — COMPLETE with one recorded smoke failure, 9 November 2026, 04:44 UTC

**R2.2.8 is live on the API and the web; migrations 48, 50 and 49 are applied and verified; `prod-pin` = R and Railway
SKIPPED its pin-triggered build.** The smoke's like step failed (404, nothing written) and the session stopped at step 6
(04:20Z) as the stop rule says. The owner then decided (9 Nov): record health, legal, private-account check and feed
PASS; **like FAIL 404, a defect that predates this release (`get_verse_post` is author-only, the same in 2.2.7),
tracked as PS-FUNC-API-501**; comment and board save NOT RUN (same lookup); move `prod-pin` (step 8) and push this
receipt (step 9); no rollback, no gate, no phones. Nothing was rolled back. Evidence: `deploy/owner-decision-pin.json`.

| Component | Active deployment / source | Rollback target |
| --- | --- | --- |
| API | `9782c7b5-bc59-4eb4-b92b-85fadadc9dea` / `dd94c0f1…` (SUCCESS 04:11:26Z) | `3c80867a-7a34-48ec-bb5a-b327c2c5cc7c` / `1813399e…`, canRollback=true (re-read 04:20Z) |
| Web, all three hosts | `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e` / `dd94c0f1…` (READY 04:14:00Z) | `dpl_G2q2ZgYM7fpEfDTcj2VF2WoScd7h` / `1813399e…` |
| Embed worker | `8934d6d5-f6a4-4e64-90d9-d65919ba91f2` / `1813399e…`, **not redeployed** (unchanged; status SLEEPING, Railway's idle state, before and after) | — |
| Database | migrations 05–50 (48, 50, 49 applied this session) | SQL rollbacks pinned below (49 → 50 → 48) |
| `prod-pin` | **`dd94c0f1dc834523c0decbea4075178ecac20318`** (from `1813399e`, fast-forward, 04:40:24Z) | — |

Throughout, there was one prod-pin trigger and the API variable HMAC stayed **`9606481ce9f8bc4e`** (P0 through the final
read at 04:43Z). Every other Railway service, the worker included, is unchanged since P0. **No variable was set, changed or printed. No PhotoDNA or
NCMEC variable exists** (names only): both stay OFF.

## The smoke failure: PS-FUNC-API-501 (predates this release)

`POST /verses/posts/3441/like` (account 30, an @rora Pexels post with `likedByMe:false`) answered **404**; nothing was
written (0 like rows; read 04:17Z and 04:20Z). Read-only diagnosis (`tools/authority-diagnose.mjs`,
`smoke/authority-diagnose.json`):
- The post routes (like, comment create/read, board save) look the post up with `verseModel.getVersePost({userId:
  viewer, postId})` → rpc **`get_verse_post(p_user_id, p_post_id)`**, whose live body is
  `select * from rora_posts where id = p_post_id and user_id = p_user_id and scope = 'verse'`: it returns **only the
  viewer's own post** (otherwise an all-NULL row). `resolvePostPrivateAccess` then passes that NULL row to
  `filterContactContent`, which allows nothing, so the route answers 404 "Post not found".
- `GET /verses/posts/:postId/comments?verseType=aesthetics` as account 30 (same lookup, no write): @rora post 3441 →
  **404**; another member's public Aesthetic post 1417 → **404**; account 30's own post 57 → **200**. As service_role
  (READ ONLY), `get_verse_post(30, 3441)` returns the all-NULL row.
- **Not a 2.2.8 regression:** `shared/sharedModels.js` (the rpc), `roraArch/services/contactBoundary.js` and the post
  routes' lookup are byte-identical in live 2.2.7 (`1813399e`); the contact filter in `resolvePostPrivateAccess` dates
  from `e5e33529` (12 Sep). The 2.2.7 client already liked ordinary posts through `/verses/posts/:id/like`. 2.2.8's only
  change to `likeVersePost` is the @rora notification skip. Rolling back would not restore any working like; so, under
  the stop rule ("if it breaks something users already had, roll back first"), nothing was rolled back.
- **Effect on 2.2.8's purpose:** on the live server, liking, commenting on or saving another person's post through
  these routes (every @rora Pexels post included) answers 404. The server proof `pexelsAsPosts228` replaced
  `getVersePost` with a lookup by id, so it did not see this. Fixing it needs a code or SQL change: not authorized here.
  The owner tracks it as **PS-FUNC-API-501**.
- Comment and board smoke were **not run** (same lookup). No board was created.

## P0 (read-only), 03:16–04:07Z

| Check | Result | Evidence |
| --- | --- | --- |
| SSH / fetch | ED25519 listed; `origin/server/platform-sweep-228-r` = R; `origin/prod-pin` = `1813399e`; local branch created tracking origin, HEAD = R. `ios/platform-sweep` fetched (read) for the native tree check | — |
| **CI on exact R** | **10/10 required jobs success**, Legal Artifact Integrity included. Baseline **42554683701**, Secret Scan **42554683684**, Backend Suites **42554683697**. Re-read 04:07Z before any write | `p0/ci.json`, `p0/ci-recheck.json` |
| **Railway auth** | First `rail` (03:39Z): **Not Authorized** (the CLI token expired 01:00:01Z). Stopped before any write; the stored refresh token was not used. The owner refreshed the login; every Railway read from 04:06Z ran on it | `p0/preflight-auth-stop.json` |
| Railway | API active = `3c80867a` only, SUCCESS on `1813399e`, branch prod-pin, **canRollback=true**; 1 trigger; HMAC `9606481ce9f8bc4e`. Worker `8934d6d5` on `1813399e` (SLEEPING), canRollback=true | `p0/rail-before.json`, `p0/prior.json`, `p0/worker-before.json` |
| Variable names | `PHOTODNA_SUBSCRIPTION_KEY`, `PHOTODNA_ENDPOINT`, `PHOTODNA_RUNTIME_PINS`, `NCMEC_CYBERTIP_USERNAME`, `_PASSWORD`, `_ENVIRONMENT` all absent; `RORA_MEDIA_ALERT_EMAIL` present | `p0/envnames.json` |
| Health / G-0 | 200/ok on `1813399e`, 19 workers, only `essential.account_deletion` non-ok (`deletion_review_pending`; 2 completed deletions await verification). 3 protected paths direct 403 `origin_not_allowed` / Cloudflare 200; version floors null; `photodna` off | `p0/health-before.json`, `p0/transport-before.json` |
| Web | `dpl_G2q2ZgYM7fpEfDTcj2VF2WoScd7h` READY production on `1813399e`, all three hosts. Bundle crawl: the 3 markers of 2.2.8 absent; control: the same crawl finds the live Aesthetic composer's `av-phone-composer__alert--error` | `p0/web-before.json`, `web/verify-before.json` |
| **Source integrity** | **74/74**. R^ = `2537407b`; R docs-only over it; `1813399e`, `1d87fca8`, `e76f4696`, `7aff4fd2`, `b18d4d5e`, `ef83b7ca` ancestors. Changed paths live → product outside docs = `assembly-inputs.json` exactly. `backend-logic`, `shared`, `infra`, `scripts`, `.github` = `1d87fca8`; `rora-frontend` = `b18d4d5e`; `embed-worker`, `rora-admin-portal`, `priv-portal-dist`, native iOS/Android, `supabase`, `infra`, `scripts` = live; iOS = `ios/platform-sweep` `2d4721aa`. Root, backend, frontend and portal locks and the worker's `requirements.txt` = live. Portal dist hashes = live. 3 Vercel guards false. `release.json` since live: only the changed paths' bindings. **357 legal bindings, `activationAllowed=false`**, effective 2026-12-02, the 4 expected pre-activation issues | `p0/source-integrity.json` |
| **Migration hashes** | 48 `160c9db4…` (verify `631042d0…`, rollback `d4b9b2aa…`); 50 `2fc27f17…` (verify `41a659bf…`, rollback `e52888e4…`); 49 `54af962f…` (verify `fd4d6b83…`, rollback `ceebb012…`): export, git blob and `migration-hashes.txt` | `p0/source-integrity.json` |
| **Prerequisite reads** | **22/22**. The committed `round-228/live-read.mjs`, `live-runtime.mjs`, `live-triggers.mjs` rerun unedited as `rora_audit_ro` (from a scratch copy; they write beside themselves): runtime and triggers identical to the captures; live-read differs only in counts (seed assets 4,540 → 4,560; feed-eligible 2,853 → 2,849). md5 `promote_seed_asset_to_post` **`d97f63cd`**, `toggle_like` **`8e8d8352`**, `account_is_hidden` **`cf7e8f77`** (the committed `.sql` copies differ only in CRLF, normalized by git). None of the 3 new functions anywhere. `rora_post_likes` PK `(post_id, user_id)`; unique partial `verse_seed_assets_promoted_post_id_uidx`. `service_role` SELECT/INSERT/UPDATE on the 5 tables, EXECUTE on the 3 functions, BYPASSRLS. PG 17. No write-class lock by another session | `p0/catalog.json`, `p0/round-228-rerun/` |
| Counts (operator, READ ONLY) | Official @rora account id 54: 1 Aesthetic persona, **0 private**, **0 activity rows**, 3,188 posts. 3,187 promoted assets. **Seed events: `open` 13, `view` 43, `like` 0** (49's size: 0 assets, 0 pairs). Account 30: Aesthetic persona 1, Aesthetic boards 0. 4 admissions awaiting review | `p0/catalog.json` |
| Restore point | **`rora-recovery-20261108T042012Z.cms`**, **278,655,173 bytes**, local file present, off-site copy verified by download (7 off-site points), no review required. Read at 03:47Z and **again at 04:07:21Z, immediately before 48**; backup untouched | `p0/restore-point.json`, `p0/restore-point-pre48.json` |

## Migrations

Each file came unedited from the exact archive: sha256-checked against the export, the git blob at R and the proposal
(and its rollback's), framing-checked, run once with `psql -X -v ON_ERROR_STOP=1 -f` in `postgres:17`. Forward files are
one transaction with lock timeout 5 s; verify files are their own `BEGIN TRANSACTION READ ONLY … ROLLBACK`. The
connection string stayed in memory and the logs are redacted. D-066 ran exactly as section 5 states, `SET LOCAL ROLE
service_role` in a transaction that was rolled back (not READ ONLY: the carry takes `FOR SHARE` and promote `FOR
UPDATE`, which PostgreSQL refuses in a read-only transaction); `txid_current_if_assigned()` was NULL at the end, so no
transaction id was ever assigned and nothing was written.

| Step | Time (UTC) | Result | Verification |
| --- | --- | --- | --- |
| 48 `160c9db4` | COMMIT 04:07:27 | APPLIED (BEGIN, SET, DO, CREATE FUNCTION ×2, REVOKE ×4, GRANT ×2, COMMENT ×2, COMMIT; no notice) | **18/18**: `ensure_post_like_v1(bigint, bigint)` → `TABLE(liked boolean, inserted boolean)` and `carry_seed_asset_likes_v1(uuid)` → `integer`, both SECURITY INVOKER, VOLATILE, exactly `search_path=pg_catalog, public`, owner postgres, EXECUTE `service_role` only (not PUBLIC, anon, authenticated), comments present; only these 2 functions added, the other 645 public functions byte-identical (md5, ACL, SECURITY, config); the 9 target relations' ACL, RLS, policies, indexes, triggers and table privileges unchanged since P0. **D-066 PASS:** `ensure_post_like_v1(0, 0)` → `22023 ensure_post_like_invalid`; `carry_seed_asset_likes_v1('00000000-…')` → 0 |
| **48 verify `631042d0`** | 04:08:04 (ROLLBACK) | **PASSED** | exit 0, last notice **`migration_48_verify_passed`**. The first evaluation (04:07:31) had the same output but the tool's pattern did not allow psql's `psql:<file>:<line>: ` prefix and recorded a miss; the pattern was corrected and the read-only verify run once more (`apply/apply-48v.pattern-miss.json`) |
| 50 `2fc27f17` | COMMIT 04:08:16 | APPLIED (BEGIN, SET, DO, CREATE FUNCTION, REVOKE ×2, GRANT, COMMENT, COMMIT) | **20/20**: `promote_seed_asset_with_likes_v1(uuid, bigint, bigint, text, text, jsonb, text[], jsonb)` → `TABLE(post_id bigint, created boolean, carried integer)`, INVOKER, pinned search_path, owner postgres, EXECUTE `service_role` only; 48's functions unchanged; everything else unchanged since P0. **D-066 PASS:** the zero-uuid call → `P0001 Seed asset 00000000-0000-4000-8000-000000000000 not found` |
| **50 verify `41a659bf`** | 04:08:18 (ROLLBACK) | **PASSED** | exit 0, last notice **`migration_50_verify_passed`** |
| 49 `54af962f` | COMMIT 04:14:45 | APPLIED after the API and web passed, restore point named first (BEGIN, SET, DO, SELECT 0, DO, COMMIT). NOTICE **`migration_49 assets=0 likes_inserted=0`** | **20/20**: applied record in `carry_seed_asset_likes_v1`'s comment with the same counts; every function unchanged; 0 duplicate likes; `rora_post_likes` 119 rows |
| **49 verify `fd4d6b83`** | 04:14:49 (ROLLBACK) | **PASSED** | exit 0, last notice **`migration_49_verify_passed carried_likes_with_marker=0`** |

**49 carried nothing:** live has no one-way seed `like` event (only 13 `open` and 43 `view`, all from March), so no
like was added for anyone and no counter moved. Its only change is the applied record in the function comment.

## API and web

- **API**, by `rel.mjs deploy R 3c80867a… 1813399e…`. The guard re-read 10/10 CI, the single prod-pin trigger, the prior
  as the active deployment with canRollback=true, and health ok on the prior. It triggered **`9782c7b5`** (04:08:36Z):
  BUILDING → DEPLOYING → **SUCCESS 04:11:26Z** on exactly R. Health 200/ok with deployedSha = R; variables and unrelated
  services unchanged; 1 trigger. Evidence: `deploy/api-deploy.jsonl`.
  - G-0 after the deploy: direct 403 / Cloudflare 200 on all 3 paths; direct and Cloudflare health on R; version floors
    null (`deploy/transport-after-api.json`). Health: 18 workers reported, only `essential.account_deletion` non-ok
    (`deletion_review_pending`), the drift scan not yet reported after boot, as in 2.2.7 (`deploy/health-after-api.json`).
  - Worker and every other service unchanged; `8934d6d5` still the only active worker deployment
    (`deploy/worker-unchanged.json`).
  - **Served portal hashes: not read directly**, as in 2.2.6 and 2.2.7 (the portal path is the value of a Railway
    variable that is not read). The API was built from exact R, whose `priv-portal-dist` equals live byte for byte.
- **Web:** one production POST from exact R, ref `server/platform-sweep-228-r`, existing configuration and guards
  (production target re-checked = `dpl_G2q2ZgYM…` first). **`dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e`** READY 04:14:00Z;
  Vercel identity: production, `gitSource.sha` = R, `rorasocial.com`, `app.` and `www.` all on it. All 6 `/.well-known`
  files 200 `application/json`, exact source hashes; `/privacy` on all three hosts renders its notices with their catalog
  sha256. The served bundle on all three hosts now contains `curated-post-credit`, `seed_curation_v1` and
  `av-phone-composer__alert--recovery` (absent before). Evidence: `web/verification.json`, `web/logs/` (gitignored).

## Smoke (04:15–04:20Z), account 30, stopped at the like; recorded as the owner decided

Sessions from R2.2.8's `e2eSession.mjs` (sha256 = R's blob): 5 minted, 5 dropped, 0 drop failures. Every line is in
`social-ledger.md` ("Release 2.2.8 operator smoke") and `smoke/ledger.jsonl`.

| Smoke | Result |
| --- | --- |
| Health, legal | `/health` 200 ok on R; only the expected `account_deletion` non-ok; photodna off. Legal catalog: upcoming r10 pair, effective 2026-12-02; 357 bindings and `activationAllowed=false` (source). **PASS** |
| Feed | Unauthenticated → 401. As account 30, 3 pages × 48: **143 distinct posts, every one an @rora Pexels post with `curation` `seed_curation_v1`**, Pexels platform, creator and licence `http(s)` links, "Curated by Rora", `seedId = seed:<seedAssetId>`; 0 `seed:` ids; 0 top-level seed fields; **no two distinct posts share a cover or `seedAssetId`; no page repeats an id, cover or seedAssetId**. **PASS.** Observation: post 3349 is the last item of page 2 and the first of page 3 (two independent reads, `smoke/feed-diagnose.json`): the unchanged feed SQL (`f3a872f2`) pages with a strict `final_score < cursor` against scores decayed by `now()`, so the boundary post re-qualifies; the Aesthetic client merges pages by id. The first reads run counted that repeat as a duplicate and stopped (ledgered); the tool was corrected to the grant's criterion and the read-only step rerun |
| Like, then unlike | Target post 3441 (@rora, likes 1, `likedByMe:false`). **FAIL 404**, nothing written: a defect that predates this release (`get_verse_post` is author-only, the same in 2.2.7), **PS-FUNC-API-501** (above) |
| Comment, then delete | **NOT RUN** (same lookup) |
| Board save, then unsave | **NOT RUN** (same lookup); no board was created |
| Private-account check (read-only) | deployedSha = R (778 gate test-proven by `pexelsAsPosts228`); the official account has **0 private personas**. **PASS** |
| Migrations | 48, 50 and 49 verifies passed; D-066 for 48 and 50. **PASS** |
| Residue at the stop | 0 like rows and 0 comments by account 30 on 3441; account 30 Aesthetic boards 0; official activity rows 0 (unchanged); G-0 passes on R (`smoke/residue.json`, `smoke/transport-at-stop.json`) |

## prod-pin (step 8), on the owner's decision

The smoke gates of `tools/pin228.sh` encode the pre-decision criterion, so it was not run. Every other gate was
re-checked (CI, P0, the three migrations and verifies, the API and its rollback target, web, worker unchanged, residue,
no rollback, HEAD = R, SSH) and Railway re-read (one trigger, `9782c7b5` the only active API, HMAC unchanged). Then the
grant's step 8 commands as written: the fetch, prod-pin `1813399e`, and the check printed **`fast-forward ok`** before the
one non-forced push, `1813399ec..dd94c0f1d → prod-pin` (04:40:24Z). **`git ls-remote`: `refs/heads/prod-pin` =
`dd94c0f1dc834523c0decbea4075178ecac20318`.** Evidence: `deploy/owner-decision-pin.json`, `deploy/prod-pin-check.txt`,
`deploy/prod-pin-push.txt`.

Railway's pin-triggered job **`408fe3ab-9dc2-4b8b-971c-f70a7a2152e4`** (`dd94c0f1`, branch prod-pin) was BUILDING at
04:40:28Z and was left untouched; it was **SKIPPED** by **04:43:28Z**. The final read (04:43Z) confirms **`9782c7b5` is
still the only active API**, on R, with 1 trigger, HMAC unchanged, and every other service unchanged since P0;
`3c80867a` keeps canRollback=true. Health 200/ok on R, 19 workers, only `essential.account_deletion` non-ok
(`deletion_review_pending`, 2 completed deletions await verification); G-0 final passes. Evidence:
`deploy/pin-trigger-observations.jsonl`, `deploy/pin-trigger-final.json`, `deploy/rail-final.json`,
`deploy/api-prior-final.json`, `deploy/health-final.json`, `deploy/account-deletion-state.json`,
`smoke/transport-final.json`.

## Rollback guidance (none run)

Proposal section 7, with this release's IDs:
1. Stop further release actions; capture state read-only; delete nothing.
2. **Web:** promote `dpl_G2q2ZgYM7fpEfDTcj2VF2WoScd7h` (`1813399e`).
3. **API:** guarded rollback to `3c80867a-7a34-48ec-bb5a-b327c2c5cc7c` (`1813399e`, canRollback=true). The 2.2.7 API
   uses none of 48/50, so they can stay.
4. SQL, only if reverting the schema, sha-checked, in the order 49 → 50 → 48 (49 only on the owner's word):
   - 49 (`ceebb012…`): a row delete by the carry marker; with 0 likes carried it deletes nothing and clears the applied
     record; named restore point `rora-recovery-20261108T042012Z.cms`;
   - 50 (`e52888e4…`) drops the wrapper (the API then makes no new seed post: fail-closed);
   - 48 (`d4b9b2aa…`) drops both functions.
5. Reconcile prod-pin under the owner (now `dd94c0f1`; a rollback leaves it ahead of the API).

Never use `446995f5`, `79b56524` or `4d2327da`.

## Tools

All 20 published 2.2.7 tool hashes (`tool-hashes.json` at `6fccd605`) matched before retargeting. `rel.mjs`
`83ab9619…`, `ciGate.mjs` `91201d7b…`, `web-read.mjs` `e4ede77b…`, `e2eSession.mjs` `9ba62edf…` and the round-228 read
scripts are unchanged R blobs. Retargets and new tools, with their sha256 and their pre-use hashes where changed, are
in `release-2-2-8-application/tool-hashes.json`. Two corrections after a first run, both disclosed above and neither
changing SQL, product code or a grant criterion: `apply228.mjs`'s notice pattern (psql's prefix) and `smoke228.mjs`'s
feed duplicate criterion. `db.mjs`'s provenance comment was fixed before first use. `pin228.sh` was prepared and not
run (above). The publication secret scan (`publication-secret-scan.json`) covered every published file: 0 findings. The redacted psql logs
(`apply/*.log`) and `web/logs/` are gitignored and stay in the operator checkout.

`social-ledger.md`: the 2.2.6 and 2.2.7 operator smoke sections exist only on `6fccd605` (not an ancestor of R; R's
ledger is an exact 326-line prefix of that version). They were carried over verbatim before the 2.2.8 section was
appended.

## Not performed / not touched

- No variable, secret or Railway/Vercel setting was set, changed or printed.
- No worker deploy, no portal rebuild; no PhotoDNA/NCMEC or moderation setting.
- No held item released, cleared or re-judged. No report, Cloudflare notice or child-safety report submitted.
- No product code edit. No push to `main`. `prod-pin` moved only in step 8.
- No dashboard Deploy. No legal activation. Backup untouched.
- No backend-live gate confirmed. No store build or phone action. No user email.
- No social action beyond the ledgered smoke (no like, comment or board was written: the like was refused).
- No relay checkout or service touched; no relay board tool used. `~/projects/rora` was only read, for
  `backend-logic/.env`.
- The two pre-existing untracked helpers under `release-2-2-5-deletion/` were preserved and not published.
