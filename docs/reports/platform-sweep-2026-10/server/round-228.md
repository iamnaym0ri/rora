# Round 2.2.8: "Pexels as posts" (server)

`server-contract-request` / `server-mw8hmyk1-8f4mf`. It answers android #2303 and the owner's decision of 8 Nov 23:58Z.
- **Branch:** `server/platform-sweep-228`, from R `1813399e` (fast-forward only).
- **Client contract:** `contracts/pexels-as-posts-2026-11-09.md`, with fixtures `contracts/pexels-as-posts-2026-11-09.fixtures.json`.
- **Status:** source + isolated proofs only. Nothing was applied, deployed or released.

## 1. What production actually does (read-only; an audit mismatch with the premise)

The decision assumes the feed serves `seed:<uuid>` items that are not posts yet. The live system does not.

**Counts and catalog only** (audit role `rora_audit_ro`, READ ONLY; every query is in `evidence/round-228/*.mjs`, results
beside them):
- **The feed is posts only.** `verse_feed_candidates_v1` (live md5 `f3a872f2`) selects from `rora_posts`, and the feed
  meta says `curatedBlendEnabled: false`. No route builds a `seed:` feed item: `toSeedAssetFeedItem` is used only by
  `/feed/seed-item`.
- **Every eligible image is already a post.** `server.js` runs `promoteEligibleSeedAssets` every 5 minutes (since March,
  `ee65f3e2`). It promotes up to 60 eligible assets without a post into `rora_posts` rows by @rora.
  - 4,560 seed assets exist; 2,849 are feed-eligible.
  - The unique `promoted_post_id` partial index estimates about 3,188 linked assets.
  - The "eligible and not a post" index has been scanned 18,911 times and returned 354 rows in total.
  - No asset has been published since 15 Sep. New fetches are all ineligible (276 updated since 1 Nov, all `false`).
  - Post creation dates track asset publication: 247 vs 242 since 1 Sep, 2,029 vs 1,955 since 1 Jun.
  - The live API logs show no promotion line, success or failure, since its deployment: nothing was left to promote.
- **One-way seed likes are historical.** `verse_seed_asset_events` has 56 rows of all six kinds, every one older than
  1 Jun 2026. The like share is not countable by the audit role.
- **Every count a client sees comes from like rows** (`count(DISTINCT rora_post_likes.user_id)`): feed, focus
  (`verse_post_detail_v1`, md5 `d1af9fb0`) and the after-action counts (`post_counts_for_reader_v1`). The stored
  `rora_posts.like_count` is shown nowhere: `withPostMutationCounts` overwrites the toggle's value.

**Consequences:**
- There is nothing to backfill, and the feed already shows each image once.
- The work is the credit, the notifications, the carry-over and the seed-id paths.
- **Owner decision point (not blocking):** the 5-minute promoter stays as it is. It is what makes a newly eligible image
  appear at all, because the feed lists only posts. Stopping it ("strictly lazy") would need the feed to serve seed
  items again, a feed change that is not proposed here.

## 2. What changed (backend; files I author)

| File | Change |
|---|---|
| `verseArch/seedAssetPromotionService.js` | `isOfficialSystemAuthor` (the @rora user id, cached 10 min; a failed lookup answers false, so notifications are unchanged); `buildSeedCuration` / `attachSeedCuration` / `getSeedCurationForPost` (`seed_curation_v1`, public credit fields, http(s) links only, never a gate); `carrySeedLikesForAsset` (calls migration 48's carry; never fails the promotion); a promotion that CREATES a post carries that asset's seed likes |
| `verseArch/seedAssetModel.js` | `listSeedAssetsByPromotedPostIds` (credit by the unique link) and `listSeedAssetPromotedPostIds` |
| `verseArch/verseModel.js` | `ensurePostLike` (rpc `ensure_post_like_v1`) |
| `verseArch/verseService.js` | feed: `resolveFeedExclusions` and `curation` on curated items; Post Focus: `curation` (in parallel with the authority pass); `getSeedAssetItem` answers `postId` (no materialization on read); `logSeedAssetEvent` like → `likeSeedAssetAsPost` (lazy promotion, the reader rule, idempotent like, taste signal, post counts); other seed events answer `postId`; no like or comment notification to the official account |
| `server.js` | the promotion job records the posts it created (it always recorded 0: the service answers an array, and `promotedCount` never existed) |

Unchanged:
- every post route (like toggle, comments with `screenTextBeforeWrite`, boards, report);
- the promotion RPC;
- moderation sync;
- the publication gate and layer one;
- Main.

## 3. Migrations (each with verify and rollback, proven on PostgreSQL 17)

| # | File | What | Sensitivity |
|---|---|---|---|
| 48 | `PLATFORM_SWEEP_2026-11-09_48_post_like_functions.sql` | `ensure_post_like_v1(post, user)`: an idempotent like, never an unlike. `carry_seed_asset_likes_v1(asset)`: one like per person on the asset's post, dated at the first seed like; hidden accounts, existing likes, other kinds and not-yet-post assets are skipped; the asset is locked FOR SHARE. Both SECURITY INVOKER with search_path pinned; EXECUTE for `service_role` only | **Not sensitive**: two new functions; no table, constraint, RLS or grant change on a table; no row touched at apply |
| 49 | `PLATFORM_SWEEP_2026-11-09_49_seed_like_carryover.sql` | Once: runs the carry for every asset that is already a post and has seed likes. It records itself in the function comment and refuses a second run | **SENSITIVE**: it INSERTs likes on existing posts in the name of the people who seed-liked, and moves `like_count` (the UPDATE `toggle_like` runs). Listed separately for the owner; nothing else depends on it |

**Rollback:**
- **48** drops both functions. It needs 49 rolled back first.
- **49** is a ROW DELETE, so the restore point must be named first. It deletes only the likes carrying the marker (a
  seed liker's like dated exactly at their first seed like). A like made through the post route stays. It restores the
  counter and clears the applied record.

**Disclosed limit of 49:** a person who seed-liked and later unliked the same image as a post gets the like back.
`toggle_like` keeps no record of an unlike.

**Locks and size:**
- 48: catalog only.
- 49: row locks on the touched assets and posts, `lock_timeout` 5 s, one transaction, at most 56 source rows.

**D-066:** no table is created. The proof calls both functions as `service_role`. The live catalog shows `service_role`
already holds SELECT/INSERT/UPDATE/DELETE on the five tables, EXECUTE on `account_is_hidden`, and BYPASSRLS
(`evidence/round-228/live-runtime.json`). 48's verify re-checks this after the apply.

## 4. Proofs

| Proof | Result |
|---|---|
| `tests/pexelsAsPosts.pgproof.mjs` (PostgreSQL 17, docker; the real 48/49 files and the live bodies of `promote_seed_asset_to_post`, `toggle_like` and `account_is_hidden`, md5 = catalog) | **8/8**. Materialize race: two first promotions, the second waits on the row lock and gets the same post with `created=false`; one post; one asset per post (23505); an ineligible asset is refused. Ensure-like: concurrent double inserts once. Carry: skips; `toggle_like` unlikes and relikes. 49: once, records itself, refuses a re-run, verify passes and fails closed when a like is missing; rollback is exact and allows a re-run. Rights: anon/authenticated 42501. Verify 48 fails closed before the apply and after the rollback |
| `tests/pexelsAsPosts228.test.mjs` (vitest; real handlers and services over memory tables; android fixtures) | **17/17**. Feed credit, each image once, no seed id, old-client `seed:` exclude, seed hide. Focus credit and the `seed:` identity map. Clear 4xx: 404 / 400 / 409, and 400 on post routes. Seed-item `postId` without making a post. Carried like → `likedByMe`/count, then toggle unlike/relike. Seed-event like: lazy, one post, idempotent, never `toggle_like`. First-like race: one post, two likes. Comment, board save and report target as any post. No notification to @rora (member authors still notified). Fixtures stable |
| Negative control (in place, then restored byte-equal) | Without the credit, the exclusions or the two notification skips: **7 of 17 fail** (feed ×3, seed-event like, like notification, comment notification, fixtures) |
| Whole backend vitest (CI placeholder env) | **4,842/4,842**, 957 files, 0 failed |
| node:test files that import the changed modules | designStudioDefaultBindingPolicy 7/7, msgMediaSafetyRelease 14/14, modMediaSafetyNormalizer 11/11, privPortalMount 10/10, realtimeSessionRevocation 12/12 |
| CI pgproof chain (every proof in `backend-suites.yml`, now including `pexelsAsPosts`) and `ciGate.test` | **34/34 proofs exit 0**; ciGate exit 0 (`evidence/round-228/ci-local.txt`) |
| Backend Syntax Gate, Secret Scan, Legal Artifact Integrity | `check:syntax` exit 0; `scan-secrets --path` on all 36 changed and new files: 0 findings; `assertLegalArtifactIntegrity({verifySources:true})` OK |
| Legal | the 3 bound files changed (`server.js`, `verseModel.js`, `verseService.js`) are refreshed; `activationAllowed=false`; only the 4 inherited issues remain |

The coordinator's proof list maps as follows:
- materialize race: pgproof and vitest;
- like/unlike: vitest and pgproof;
- comment: vitest, as any post. The route chain asserted includes `screenTextBeforeWrite`; the hold and report paths
  are the unchanged comment ones;
- board save and report: vitest;
- carry-over: pgproof and vitest;
- feed once: vitest;
- older client with a seed id: vitest (works, or 404/400/409).

**Not proven here:** a phone, the live database and the live API. The proofs above are source and isolated proofs.

## 5. Register

| Id | Status |
|---|---|
| PS-FUNC-API-128 (owner decision 2.2.8) | fixed-unverified: server source + contract; android client work and the owner's 49 decision open |
| PS-FUNC-API-776 (`seed:` exclude id emptied the feed page) | fixed-unverified |
| PS-FUNC-API-777 (promotion job recorded 0 rows every run) | fixed-unverified |

## 6. Release notes for the proposal (when assembled)

- Apply 48 before the API deploy; run its verify.
- 49 only on the owner's word. It is sensitive: name the restore point; run it and its verify; the receipt records the
  NOTICE counts.
- The API deploy needs 48. Without it, the seed-event like answers 503 and a new promotion logs "not carried". No env
  change.
- Live check after: `/health`; a feed page carries `curation` on @rora posts. Read-only, as in earlier verifications.

MAIN UI TOUCHED: none. SWEEP-SOCIAL delta 0: no real like, comment, save, report or post was made.
