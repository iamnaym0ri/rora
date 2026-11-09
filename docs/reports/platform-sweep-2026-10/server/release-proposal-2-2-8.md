# Release 2.2.8 ("Pexels as posts"): combined source and owner grant proposal

PLATFORM-SWEEP r4, round 2.2.8 (owner decision 8 Nov 23:58Z). `server-assemble` / `server-mw8kdg9d-4tifo`, after the iMac's
PASS #2316 (`e76f4696`) and #2320 (`1d87fca8`), android's client-source #2323 (`2537407b`, all 10 required hosted jobs green)
and the coordinator's lean review PASS.

**Nothing in this turn is deployed, applied to production, activated or installed.** R is the exact release-source SHA in
the structured handoff: the head of `server/platform-sweep-228-r`. The product is exactly
`2537407b8d0573a6d02376ddb93d2c96f0bdfb76`; only server documentation sits above it.

## 1. Exact assembly and review boundary

| Input | Exact SHA | Review |
|---|---|---|
| Live R2.2.7, prod-pin, required ancestor | `1813399ec330a78223034c69073ac228effcea32` | deploy-verified #2294; installed on both phones (#2297, #2298) |
| Final server-source | `1d87fca820350e6139d3f0ea96f25d1ffcab1e48` = `7aff4fd2` (2.2.8) + `e76f4696` (iMac #2308: 778/779) + the android #2310 fold | iMac PASS #2316 on `e76f4696` (hosted 10/10 there), PASS #2320 on `1d87fca8` under the coordinator's CI disposition for that server-only head |
| Final client-source = the product | `2537407b8d0573a6d02376ddb93d2c96f0bdfb76` (android/platform-sweep-226-r) | android #2323: ALL 10 required hosted jobs green on this exact commit (the owner's reruns, attempt 2; PS-OPS-CI-500 resolved); coordinator lean review PASS |
| iOS native | unchanged | `rora-frontend/ios` = R = `ios/platform-sweep` head `2d4721aa` |

**How the product was formed:** android merged the reviewed server-source `1d87fca8` once (`ef83b7ca`) and finalised its
client on top (`2537407b`). The product therefore already contains R, the whole server-source and the client. No further
merge was made. R is one docs-only commit on top of it, so `prod-pin` (`1813399e`) and `server/platform-sweep-228-r` (at
`1d87fca8`) both fast-forward to R. No force push, no `main` or prod-pin push.

**Trees** (`evidence/release-2-2-8-assembly/assembly-inputs.json`, all true):
- `backend-logic`, `shared`, `infra`, `scripts`, `.github` and the server docs = server-source `1d87fca8`.
- `rora-frontend` = android `b18d4d5e`, the client the fold was taken from.
- `embed-worker` = R: **no worker deploy**.
- `rora-admin-portal` and `backend-logic/priv-portal-dist` = R: **no portal rebuild**.
- The native projects (`rora-frontend/ios`, `rora-frontend/android`) = R.
- 357 legal bindings, `activationAllowed=false`.

**Dependencies and variables:** the root, `backend-logic`, `rora-frontend` and `rora-admin-portal` lockfiles and the
worker's `requirements.txt` equal R. There is **no dependency change, and no variable is set or changed.**

## 2. What ships

**Server** (`round-228.md` §1–§8; contract `pexels-as-posts-2026-11-09.2`):
- **128 (owner decision 2.2.8).** The Pexels images were already posts by the official @rora account: the 5-minute
  promoter has run since March, and the feed lists posts only. Nothing is backfilled. New in this release:
  - the credit (`curation`, `seed_curation_v1`: @rora, "Curated by Rora", Pexels creator, source and licence links) on
    feed items and in Post Focus;
  - a `seed:<uuid>` id lands on its post (made on first use; one post per asset);
  - the old seed-event like is an idempotent post like (never an unlike) with the post's counts;
  - no like or comment notification to the official account.
- **776:** a `seed:` exclude id no longer empties the feed page; seed hides keep their post out.
- **777:** the promotion job records the posts it created.
- **778 (iMac's ID):** the seed-event like runs the like route's own authority (`resolvePostPrivateAccess`) before any
  write.
- **779 (iMac's ID):** a post made from a seed asset and the carry of its earlier seed likes commit together
  (migration 50).
- **499:** the fold of android's 4 client bindings and the `OPEN_POST_FOCUS`/`OPEN_POST` freeze bodyHash.

**Client** (android #2321/#2323):
- **497:** a staged post whose Create never committed is released; the recovery exit sits inside the notice.
- **498:** Pexels posts in the Aesthetic phone feed and focus are ordinary posts: like and unlike, comments, board save
  and unsave, the standard report, the carried `likedByMe`/counts, numeric excludes, the "Curated by Rora" and Pexels
  credit.

**Not shipped / unchanged:** the embed worker; the portal; native iOS and Android; Main (MAIN UI TOUCHED: none).

**Register:** server 128, 776, 777; the iMac's 778, 779; android's 497, 498, 499. All are fixed-unverified (source,
disposable PostgreSQL 17 and fixtures). None is live-verified yet.

## 3. Local checks on the exact product export (`evidence/release-2-2-8-assembly/local-checks.txt`)

All on a `git archive` export of `2537407b` (lockfiles = R, so the existing dependency trees are linked; CI placeholder
environment where needed):
- **Frontend Lint And Build:** `check_go client-build-check` go.
  - `npm run build` passes: the prebuild Command Panel isolation, operations 18/18 and **freeze 9813/9813**; the Vite
    legal guard; the private-data bundle assertion (96 assets, 0 findings).
  - Lint: 0 errors. Nothing is committed from the build.
- **Backend Vitest:** **4849/4849**, 311 files, 0 failed.
- **Security Node Suites:** **all 34** proofs in `backend-suites.yml` on disposable `postgres:17`, 0 failures
  (`pexelsAsPosts` 11/11); `ciGate.test` exit 0.
- **Baseline:** `check:syntax`, `test:protected-data`, `test:privilege:phase1..4`, `test:privilege` and
  `test:command-panel-phase6`: all exit 0.
- **Worker proofs** (`--ci`): **9/9** (the worker is unchanged).
- **Legal:** `assertLegalArtifactIntegrity({verifySources:true})` OK; `checkLegalRelease` = the 4 pre-activation issues
  only, with no source mismatch. There is no legal document step in this release.
- **Hosted CI** must pass EVERY required job on R itself, with no exception. The push of R starts it; P0 checks it
  with `rel.mjs ci R`. The product `2537407b` already ran 10/10.

## 4. P0: the owner's direct session, after a one-time grant

1. **Pin R** to the handoff SHA. Verify every input and tree as in section 1, the 357 bindings,
   `activationAllowed=false` and the docs-only delta over the product. Then `node infra/release/rel.mjs ci R`: every
   required job successful on exactly R; no override, exception, skipped or missing check. Hand rel.mjs the read-only
   GitHub token at use; never print it.
2. **API** (`rel.mjs rail` and `dep`):
   - the active API deployment is expected to be **`3c80867a-7a34-48ec-bb5a-b327c2c5cc7c`** on `1813399e`, the rollback
     target; re-read the full id and require canRollback=true;
   - exactly one prod-pin trigger; prod-pin = `1813399e`;
   - record the variable fingerprint (2.2.7 receipt: `9606481ce9f8bc4e`).
   - If live differs, stop and reconcile before any write. Never use the Railway dashboard Deploy. Never redeploy
     `446995f5`, `79b56524` or `4d2327da`.
3. **Web and worker:**
   - Record the web production deployment on rorasocial.com, app. and www., expected
     **`dpl_G2q2ZgYM7fpEfDTcj2VF2WoScd7h`**: the web rollback target.
   - Record the worker deployment, expected `8934d6d5` on `1813399e`. It is NOT redeployed (its bytes are unchanged).
   - Record the latest verified backup and restore receipt, read fresh immediately before migration 48.
4. **Prerequisite reads** with `rora_audit_ro`, `BEGIN TRANSACTION READ ONLY`, names and counts only, every query
   recorded. Rerun the committed `evidence/round-228/live-read.mjs`, `live-runtime.mjs` and `live-triggers.mjs` and
   compare them with their committed `.json`:
   - `promote_seed_asset_to_post` md5 **`d97f63cd`**, `toggle_like` **`8e8d8352`** and `account_is_hidden`
     **`cf7e8f77`** unchanged (migration 50 calls the first; the proofs ran against these exact bodies);
   - no `ensure_post_like_v1`, `carry_seed_asset_likes_v1` or `promote_seed_asset_with_likes_v1`;
   - the `verse_seed_assets` / `rora_post_likes` keys and indexes as recorded (`rora_post_likes` PK `(post_id, user_id)`,
     the unique partial `verse_seed_assets_promoted_post_id_uidx`);
   - `service_role` holds SELECT/INSERT/UPDATE on `rora_post_likes`, `rora_posts`, `verse_seed_assets`,
     `verse_seed_asset_events`, `verse_sub_accounts`, EXECUTE on `account_is_hidden` and `promote_seed_asset_to_post`,
     and BYPASSRLS;
   - PG 17.

## 5. Migrations, in order, BEFORE the API

Apply with the sha-checked method (`tools/apply.sh <NN> <sha256>`, i.e. `psql -X -v ON_ERROR_STOP=1 -f <file>` exactly as
written; each file is one transaction with `lock_timeout 5s`). Stop before any deploy on any failure. All are
pre-approved, proven on disposable PostgreSQL 17 (`tests/pexelsAsPosts.pgproof.mjs`, 11 steps), and never applied yet.

| File (`backend-logic/scripts/sql/`) | sha256 |
|---|---|
| `PLATFORM_SWEEP_2026-11-09_48_post_like_functions.sql` | `160c9db4efa09a10f468da14d48539467e7769b98efd68f315df1d40e6c0024d` |
| `…_48_post_like_functions.verify.sql` | `631042d063436726f98d6815b5642c0161fde77cd49ea4f2ce5c59a1a43c7723` |
| `…_48_post_like_functions.rollback.sql` | `d4b9b2aac871aed44f39e1816a473c71c875b515f99c925273ddfaa01df63af9` |
| `PLATFORM_SWEEP_2026-11-09_50_seed_promotion_with_likes.sql` | `2fc27f177f46f23db74120452891bee79c1ac1b3a55116da10739dd0d78a4617` |
| `…_50_seed_promotion_with_likes.verify.sql` | `41a659bf5b641188c01b188e035992e04142e3e97f000b4e268d21c1066ac7ef` |
| `…_50_seed_promotion_with_likes.rollback.sql` | `e52888e4a787c98985da21d21032eafca085980c45d593aa32227606c74deb78` |
| **OWNER'S CHOICE (default NOT applied):** `PLATFORM_SWEEP_2026-11-09_49_seed_like_carryover.sql` | `54af962f9eda01398645c39e717acd4d0bd2fdda7c9c55d7755110025e8eec45` |
| `…_49_seed_like_carryover.verify.sql` | `fd4d6b838c83532bc86b669d344ef5fa91fc89dafaba05bd2e4556cc63353246` |
| `…_49_seed_like_carryover.rollback.sql` | `ceebb012462c7d91eb470e734ecca239ee2b65595de8bd7158c7858d5900b197` |

**48: two like functions (NOT sensitive).**
- **What it does:** `ensure_post_like_v1(post, user)` is an idempotent like that can never become an unlike.
  `carry_seed_asset_likes_v1(asset)` carries one asset's one-way seed likes onto its post: one per person, dated at the
  first seed like; hidden accounts, existing likes, other event kinds and not-yet-post assets are skipped. Both are
  SECURITY INVOKER with search_path pinned, EXECUTE for `service_role` only.
- **Writes and locks:** no table, column, RLS or table-grant change; no row touched at apply; catalog locks only.
- **Then the verify** (`631042d0`): it must end with **`migration_48_verify_passed`**. It checks both functions, their
  settings and rights, and the runtime privileges they need.
- **D-066 (no new table; runtime calls that write nothing):** in a transaction that is rolled back,
  `SET LOCAL ROLE service_role`; then:
  - `SELECT * FROM public.ensure_post_like_v1(0, 0)` must raise `22023 ensure_post_like_invalid` (it reaches the
    function under the runtime identity before any write);
  - `SELECT public.carry_seed_asset_likes_v1('00000000-0000-4000-8000-000000000000')` must answer 0.
  - `ROLLBACK`.
- **Rollback** (`d4b9b2aa`): drops both functions. Roll back 49 (if applied) and 50 first.

**50: the post and its seed-like carry in one transaction (NOT sensitive).**
- **What it does:** `promote_seed_asset_with_likes_v1(<the promote arguments>)` calls the live
  `promote_seed_asset_to_post` unchanged and, only when that call created the post, `carry_seed_asset_likes_v1`, in the
  same transaction. A failing carry makes nothing, and the next use makes both; an existing post is never carried
  again. SECURITY INVOKER, search_path pinned, EXECUTE for `service_role` only. Requires 48.
- **Writes and locks:** no table, column, RLS or grant change on a table; no row touched at apply; catalog locks only.
- **Then the verify** (`41a659bf`): it must end with **`migration_50_verify_passed`**.
- **D-066:** in a rolled-back transaction as `service_role`,
  `SELECT * FROM public.promote_seed_asset_with_likes_v1('00000000-0000-4000-8000-000000000000', 1, 1, 'aesthetics', NULL, '[]'::jsonb, NULL, '{}'::jsonb)`
  must raise `Seed asset … not found` (the live promote under the runtime identity; nothing written); then `ROLLBACK`.
- **Rollback** (`e52888e4`): drops the function. The API then makes no NEW post from a seed asset (fail-closed); existing
  posts are unaffected.

**49: the one-time carry-over of the old one-way seed likes (SENSITIVE; the owner decides; default NOT applied).**
- **What it does:** for every seed asset that is already a post and has one-way 'like' events, it calls
  `carry_seed_asset_likes_v1` once. That INSERTs likes on existing posts in the name of the people who seed-liked, and
  moves their stored counter by the same UPDATE `toggle_like` runs. It records itself in the function comment and refuses
  a second run. Nothing else depends on it.
- **Size:** live, 56 seed events of all six kinds, all older than 1 Jun 2026; the like share is reported by its NOTICE.
- **Known limit:** someone who seed-liked and later unliked the same image as a post gets the like back (no record of an
  unlike exists).
- **If the owner applies it:**
  - name the verified restore point first (its rollback is a row delete);
  - apply after 48 (and 50);
  - run its verify (`fd4d6b83`), which must end with `migration_49_verify_passed`;
  - the receipt records the NOTICE counts (`assets=…`, `likes_inserted=…`).
- **Rollback** (`ceebb012`), lock-first: removes exactly the likes carrying the carry marker (dated at a first seed like)
  and restores the counter. A like made through the post routes stays.

**Order:** 48 → its verify and D-066 → 50 → its verify and D-066 → (49 only on the owner's word) → the API. Each step has
its own sha, application, catalog and runtime receipt before the next. No DROP, row delete, lossy type change or backfill
in 48/50.

## 6. Deploy and verification sequence

1. **API:** `node infra/release/rel.mjs deploy R <P0 active prior id> 1813399ec330a78223034c69073ac228effcea32`, the guarded
   GitHub-sourced method; the owner moves prod-pin (fast-forward from `1813399e`), never the relay. Require:
   - SUCCESS;
   - `/health` deployedSha = R and every worker healthy (`account_deletion` stays non-ok while review-pending, as in
     2.2.7);
   - the variable fingerprint unchanged;
   - the served portal hashes equal the committed dist (unchanged from live).
2. **Web:** a deliberate owner-granted Vercel production deploy from exact R, with the existing configuration and
   guards. Verify that the three hosts serve the new bundle and that `/.well-known` is unchanged.
3. **Worker:** none (bytes unchanged; `8934d6d5` stays).
4. **Smoke** (below). Reverse every grant-owned action.
5. **One deployment receipt** with every source, migration, deployment and rollback id. The owner confirms Backend live
   on R. The relay verifies read-only. Then both phones build and install this same R under fresh availability and
   preservation terms.

| Smoke | Required evidence (account 30, on an existing @rora Pexels post in the Aesthetic Verse; no user email; never a child-safety, self-harm or threat reason) |
|---|---|
| Health, legal | R served; workers healthy except the expected review-pending; 357 bindings; `activationAllowed=false` |
| Feed | `GET /verses/feed` as account 30: every @rora Pexels item carries `curation` (`seed_curation_v1`, Pexels creator and licence links); no `seed:` id; no two items share a cover image or `curation.seedAssetId` |
| Like, then unlike | `POST /verses/posts/:postId/like` twice: `liked:true` then `liked:false`; `counts.likeCount` back to its start; no activity row for the official account (read-only count) |
| Comment, then delete | a benign `[sweep-test]` comment: 200 with `counts`; then deleted by its author (200 `deleted:true`) |
| Board save, then unsave | `POST /verses/boards/:boardId/items {postId}` on account 30's own board, then `DELETE …/items/:postId` |
| Report sheet | opened on the phone or web only, never submitted |
| Seed-like refusal on a private account (read-only) | Live, every seed post is by the official account, so a live refusal can't be provoked without a write. Instead: (a) deployedSha = R, whose 778 gate is proven by `pexelsAsPosts228` (private 403, block 409, held 409, each with no write); (b) read-only, the official account has no private persona (count 0, names and counts only), so no live private seed post exists |
| Migrations | 48 and 50 verifies passed; D-066 runtime calls as above; 49 only if the owner chose it, with its NOTICE counts and verify |

## 7. Explicit rollback order

1. **Stop further release actions.** Capture state read-only; delete nothing.
2. **Web:** promote P0's production deployment (expected `dpl_G2q2ZgYM7fpEfDTcj2VF2WoScd7h`).
3. **API:** roll back to P0's active deployment (expected `3c80867a` on `1813399e`) through the guarded path, and verify
   health and source.
4. **SQL, only if reverting schema,** sha-checked, in order **49 (if applied; a row delete, restore point named) → 50 →
   48**. The 2.2.7 API uses none of them, so 48 and 50 can stay. Verify the catalog after each.
5. **Reconcile prod-pin** under the owner. Phones: separate instructions if needed; no uninstall, data clearing or user
   email.

Never roll back to `446995f5`, `79b56524` or `4d2327da`.

## 8. Old-client compatibility

The installed phones run 2.2.7 (`1813399e`) until the post-release install.
- **Additive:** `curation` on feed items and in Post Focus (ignored by old builds); `postId` on `/feed/seed-item` and the
  seed-event answers.
- **Answers that may differ:**
  - an old build's seed-event like is now a like on the post (idempotent, never an unlike);
  - its refusals are 409 `seed_asset_unavailable`, the like route's 403 on a private account, or 503 to retry;
  - a `seed:` exclude id hides that image's post instead of emptying the page.
- **Unchanged:** every post route (like toggle, comments with screening and holds, boards, report); a curated post was
  already a post for every build.
- Nothing requires a client data reset.

## 9. Owner choices (not blocking)

1. **Migration 49:** default NOT applied (section 5).
2. **The 5-minute promoter** of newly eligible images: stays (the feed lists only posts, so stopping it would hide new
   images). No asset has become eligible since 15 Sep.

PS-3.11 and PS-3.26 remain in progress. Implemented, reviewed, live-verified and owner-accepted states are kept separate.
MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta 0 (the smoke actions are the grant session's and are reversed). Skills
used: none.
