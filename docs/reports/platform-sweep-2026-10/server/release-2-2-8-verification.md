# Release 2.2.8: deploy verification (read-only) and release findings

`server-verify-deploy` / `server-mw8u3hy9-y4k63`, on the owner's backend-live confirmation (#2326).
- **Release commit R:** **`dd94c0f1dc834523c0decbea4075178ecac20318`** (release-source #2325; product `2537407b`, docs only
  above it).
- **Operator receipt:** `evidence/release-2-2-8-application.md` at `eab8e6bd` on `server/platform-sweep-228-r`.

**Verdict: the deployment matches the receipt; it is NOT deploy-verified.** On the coordinator's note, this publishes
**release-findings PS-FUNC-API-501** (below). The phones must not install R yet.
- Nothing was written, deployed, switched or released. No variable value was read.
- **Production reads:**
  - `/health` and public web fetches;
  - Railway and Vercel read-only listings;
  - one filtered API log read (aggregated, raw deleted);
  - the audit role `rora_audit_ro` in one READ ONLY transaction: 70 queries, all recorded in
    `evidence/release-2-2-8-verification/catalog.json`, plus `fncount.json`.

## 1. Checks

| Check | Result | Evidence |
|---|---|---|
| `/health` | 200 ok, `deployedSha` = R, 19 workers; only `essential.account_deletion` non-ok (`deletion_review_pending`, the 2 completed deletions awaiting the owner, as since 2.2.6). Known content `ready`: Arachnid on, PhotoDNA `off`, 0 not-ready or matcher-error holds | `health.json` |
| API | `9782c7b5` SUCCESS on R, the only SUCCESS deployment. The prod-pin build `408fe3ab` (`dd94c0f1`) SKIPPED. Rollback `3c80867a` (on `1813399e`) REMOVED with its image kept. canRollback=true carried from the receipt (the CLI list does not show it) | `railway-deployments.json` |
| Embed worker | `8934d6d5` on `1813399e`, unchanged, the only non-removed deployment (SLEEPING is its normal idle state). Not redeployed: its bytes are unchanged in R | `railway-deployments.json` |
| prod-pin, main | `prod-pin` = R (fast-forward from `1813399e`); `main` = `b4642c05`, unchanged | `git ls-remote` |
| Web | `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e` READY production on rorasocial.com, app. and www.; rollback `dpl_G2q2ZgYM7fpEfDTcj2VF2WoScd7h` READY | `vercel.json` |
| Web content | 6/6 `/.well-known` files 200 `application/json`, no redirect, bytes = R's source. 18/18 legal pages 200; `/privacy` carries all 6 current notices with their catalog sha256. The served bundle on all 3 hosts carries `curated-post-credit`, `seed_curation_v1`, `av-phone-composer__alert--recovery` (2.2.8) and the one-line island (2.2.7). **Not re-derived here:** the legal pages' byte equality with a local build of R. `check_go client-build-check` is not allowed in this task; it is carried from the receipt's `web/verification.json` (`gitSource.sha` = R) | `web.json` |
| Migrations 48, 50 | Live = the operator's post-apply capture. `ensure_post_like_v1`, `carry_seed_asset_likes_v1` and `promote_seed_asset_with_likes_v1`: SECURITY INVOKER, volatile, exactly `search_path=pg_catalog, public`, owner postgres, **EXECUTE `service_role` only** (none for PUBLIC, anon, authenticated); comment, definition md5 and result type equal the capture. The 9 target relations' owner/RLS/ACL, indexes, triggers, table privileges and policies are unchanged | `catalog.json` G |
| Migration 49 | Applied record in the carry function's comment: `migration_49_applied … assets=0 likes=0` (live has no one-way seed `like` event). `rora_post_likes` = 119, as after 49: the smoke wrote no like | `catalog.json` G |
| Functions | 648 ordinary functions in `public` = the capture. The newest five by OID are 50's, 48's two, 47's and 46's: nothing else was added since 2.2.7. (`public` also holds 4 extension aggregates, which the operator's count excludes: `fncount.json`) | `catalog.json` G, `fncount.json` |
| D-066 | The runtime calls as `service_role` in rolled-back transactions are carried from the receipt (no xid assigned): `ensure_post_like_v1(0,0)` → 22023; carry(zero uuid) → 0; the wrapper → P0001 not found. Confirmed here: `service_role` holds EXECUTE on all three new functions and the live promote, INSERT on likes and UPDATE on posts. The audit role cannot switch roles | `catalog.json` G |
| 05–47 unchanged | The 2.2.7 verifier's sections A–E pass unchanged: 44/45 = their receipt; 43 storage facts; the 2.2.4 full-catalog baseline preserved with only named additions; 31–42 exact; 46/47 = their capture | `catalog.json` A–E |
| Legal | 357 bindings, `activationAllowed=false` (R source; R's `shared/` = the reviewed server-source's); the receipt's legal catalog read (upcoming r10 pair, effective 2026-12-02) carried | source, receipt |
| Logs | API `9782c7b5`: 3,034 lines; 1 error-like: `Platform probe observation write failed` at 04:26:16Z, an upstream connection reset on one heartbeat probe write (transient; not a release change). 0 seed promotion lines (nothing newly eligible) | `api-log-aggregate.json` |
| Verify mismatches | None. The function-count difference is a counting convention, as explained above | — |

## 2. Release finding PS-FUNC-API-501 (P1, server): a viewer's post actions answer 404 on every other person's post

**Observed (operator smoke, receipt):** as account 30:
- `POST /verses/posts/3441/like` (an @rora Pexels post) → 404, nothing written;
- `GET /verses/posts/:id/comments`: post 3441 → 404, a member's post 1417 → 404, own post 57 → 200.

**Cause (live definition confirmed here by name):**
- `get_verse_post(p_user_id integer, p_post_id bigint)` is `SECURITY DEFINER`, `LANGUAGE sql`, `RETURNS rora_posts`,
  definition md5 `2943e622`. Its body is
  `select * from rora_posts where id = p_post_id and user_id = p_user_id and scope = 'verse'`: it returns only the
  caller's own post.
- For anyone else it returns a NULL composite, which PostgREST answers as an all-NULL row. So the routes' `if (!post)`
  guards pass.
- `resolvePostPrivateAccess` then puts that row through `filterContactContent`, which allows nothing for a NULL id, and
  the route answers **404 "Post not found"**.
- `verseModel.getVersePost` → `sharedModels.getVersePost` → this rpc.

**Since when:**
- Not 2.2.8: the rpc, its model wrappers and these routes' lookups are unchanged since well before it.
- The contact gate at the head of `resolvePostPrivateAccess` arrived in **`e5e33529` (12 Sep, A01–A10 repairs)**. Before
  it, the all-NULL row had no `verse_id` and no owner, so the routes fell through to `canView: true` and acted by the
  URL's id. Non-author likes and comments worked by accident, and have answered 404 since that change, in every release
  up to and including 2.2.7.

**Why no test saw it:** the in-memory doubles in `tests/heldPostReads.test.mjs:110` and
`tests/pexelsAsPosts228.test.mjs:207` model `get_verse_post` as a lookup by id, not by author.

**Every use of `getVersePost`** (`backend-logic/verseArch/verseService.js`, the only caller):

| Route / function | Line | Kind | Live effect for a non-author |
|---|---:|---|---|
| `POST /verses/posts/:postId/like` (`likeVersePost`) | 15400 (+15428 the like activity) | **viewer action** | 404, no like (the activity read would also miss) |
| `GET /verses/posts/:postId/comments` (`getVersePostComments`) | 15602 | **viewer action** | 404 |
| `POST /verses/posts/:postId/comments` (`createVersePostComment`) | 15665 | **viewer action** | 404, no comment |
| `PATCH` / `DELETE /verses/posts/:postId/comments/:commentId` (`mutateVersePostComment`) | 15819 | **viewer action** (a commenter's own comment on another's post) | 404 "Comment not found" |
| `POST /verses/posts/:postId/view` (`viewVersePost`) | 15877 | **viewer action** | 404, no view |
| `GET /verses/posts/:postId/watch` (`getWatchPostItem`) | 13965 | **viewer read** | 404 |
| `POST /verses/boards/:boardId/items` (`addPostToBoard`) | 17559 | **viewer action** | 404, no save |
| `GET /verses/posts/:postId/saves` (`getPostSaves`) | 17695 | **viewer read** | 404 |
| `GET /verses/boards/my-saves` (`getMyBoardSavesForPost`) | 17736 | **viewer read** | 404 |
| `POST /verses/feed/seed-event` like (`likeSeedAssetAsPost`, 2.2.8) | 13119 | **viewer action** | 409 `seed_asset_unavailable` for everyone but @rora (the reader check refuses the NULL row) |
| `logFeedEvent` fallbacks; `applyTasteSignalFromPostInteraction` | 12717, 12751, 12809, 13181 | viewer taste fallbacks (only when a post has no feature row) | They compute from the all-NULL row: an empty vector. The feed-event fallback can upsert it as that post's feature row. Silent, best-effort |
| `fetchAuthorHeldPostDetail` | 13587 | **author-only by design** (the author's own held post in Post Focus) | correct |
| `projectTextOperationPost` | 14341 | **author-only by design** (the author's own text-post receipt) | correct |
| `updateAestheticPost` | 14952, 15037, 15088 | **author-only by design** (edit) | correct |
| `GET /verses/aesthetic/posts/get` (`getAestheticPost`) | 15329 | **author-only by design** (loads the composer for an edit) | correct |

**Effect on 2.2.8:** the release's purpose is likes, comments and board saves on @rora Pexels posts. Live, none of
them works for any viewer, and the same is true for every member's post. The feed, the credit, the private-account gate
and the migrations work.

**Responsible role: server** (backend lookup; no client change needed). The fix and its migration or code shape are
for the next fix turn, as scheduled by the coordinator. Not implemented here.

## 3. Other observations (not findings)

- **Feed pagination boundary (receipt):** post 3349 appeared as the last item of one page and the first of the next.
  The unchanged feed SQL (`f3a872f2`) pages with a strict score cursor against scores decayed by `now()`. The Aesthetic
  client merges pages by id, so nothing is shown twice.
- The `knownContent` scan window is 0 since the API's boot (no upload in the window).

## 4. Carried from the receipt (not re-read here)

- canRollback=true for `3c80867a`.
- The D-066 runtime calls.
- The variable HMAC (`9606481ce9f8bc4e`, unchanged).
- The served portal hashes (source-level; the portal path is a secret variable).
- The restore point `rora-recovery-20261108T042012Z.cms` and its verified off-site copy.
- The legal pages' byte equality with a build of R; `gitSource.sha` = R.

MAIN UI TOUCHED: none (verification). SWEEP-SOCIAL delta 0 (the receipt's smoke wrote nothing: the like was refused).
Skills used: none.
