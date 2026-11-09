# Server delta review: Pexels as posts, 2.2.8

**CHANGES REQUIRED** on `7aff4fd2d266b57e9ccf953d9ac18d20fe514174`, fetched from
`server/platform-sweep-228` and `server/platform-sweep-228-r`. Base is exact release
`1813399ec330a78223034c69073ac228effcea32`; the source is its direct child.
Task `imac-review-server`, execution `imac-mw8iwkqd-2gs6c`, source message #2305.
Review scope is the coordinator's six points only, under owner decision 8 Nov
23:58Z and contract `pexels-as-posts-2026-11-09.1`. Earlier source passes carry.

## Two defects introduced by this delta

### PS-SEC-API-778 — legacy seed like bypasses ordinary post authority (P1)

`backend-logic/verseArch/verseService.js:13116-13122` checks
`viewerMayReadPost`, then writes through `ensurePostLike`. That reader helper
explicitly leaves contact and private-account authority to its caller
(`services/postReaderAccess.js:17-18,139-143`). The new caller does not perform
`resolvePostPrivateAccess`, which the normal like route does at `verseService.js:15400`.

**I/isolated handler fixture:** using the source's real handlers and services,
with the same post and actor:

| Fixture authority | Normal post like | New seed-event like | Like rows afterward |
|---|---:|---:|---:|
| Official persona private; viewer not mutually following | 403 | 200 | 1 |
| Contact-authority RPC denies this post | 404 | 200 | 1 |

The former seed-event path did not mutate `rora_post_likes`; this new bypass is
inside the reviewed delta. The production official account need not currently
be private for the missing contact gate to matter. No production exploit was
attempted. Existing moderation/visibility filtering is not a substitute for
these independent restrictions.

**Required correction:** reuse the ordinary post mutation's contact/private
authority before the idempotent write, retaining the new moderation/reader
check and indistinguishable denial. Prove both denied cases make no like or
taste mutation, alongside allowed and held-post controls. Do not relax existing
post gates to make the routes agree.

### PS-FUNC-API-779 — a failed creation-time carry is permanently abandoned (P2)

`seedAssetPromotionService.js:468` calls the new carry only when the promotion
RPC says `created=true`. At `:647-657`, a failed carry logs and returns `null`,
which its caller ignores. The post/link already committed. Later calls take
the `already_promoted` return at `:417-426`, so they never try that carry again.

**I/isolated handler fixture:** asset S2 has a historical like from A. B first
likes it while only the carry RPC returns a synthetic transient database error.
First request and retry both return 200. A subsequent focus read for A reports
`liked_by_me=false`, count 1 (B only). The carry RPC was called exactly once,
even though the retry's database is available. This contradicts contract §3's
claim that new materializations carry earlier likes. Migration 49 is a one-time
operation and cannot repair a future creation after it has run.

**Required correction:** make successful carry part of materialization's
transaction, or give it a durable completion marker and recovery that runs until
success. Preserve later explicit unlikes; blindly carrying on every read would
restore them. Add transient-failure/recovery and unlike-preservation regressions.

## Six-point disposition

1. **Materialization identity/concurrency accepted at source.** The existing
   promotion RPC locks the asset FOR UPDATE and returns the same post with
   `created=false` to the second caller. Unique promoted-post linkage and
   `(post_id,user_id)` uniqueness are exercised by actual SQL proofs. No new
   alternate post-creation implementation was introduced.
2. **Migration SQL, access and stated sensitivity reviewed.** Migration 48 adds
   two invoker functions, fixed search path, EXECUTE only for service_role;
   no table/RLS change. Migration 49 is explicitly sensitive: inserts historical
   likes and adjusts counters. Its rollback deletes timestamp-marked carried
   likes and requires a named restore point. Apply/verify/rollback, repeated
   apply refusal, hidden-account skips and runtime privileges pass supplied PG17
   proofs. No migration was applied outside a disposable database. The owner
   still decides migration 49 and its disclosed re-like limitation.
3. **Ordinary comments/boards/reports retained; new like adapter fails 778.**
   Existing comment route still uses auth, rate limit, validation,
   `screenTextBeforeWrite("verse_comment")`, and runtime context. Existing
   holds/report handling and board/report target authority remain unchanged.
   The new official-author notification skips affect activity creation only.
4. **Happy-path historical carry accepted; failure recovery fails 779.** SQL
   groups by user, uses the first seed-like timestamp, skips hidden and already
   liked accounts; normal toggle can unlike/re-like it. Owner choice on 49 is
   distinct from the new future-materialization defect.
5. **Feed/attribution delta accepted at source.** Posts-only feed remains; a
   single authoritative promoted-post link supplies nested public `curation`.
   Legacy seed exclusions resolve to numeric post IDs, avoiding null entries
   in the SQL exclusion array. Fixture covers each image once, prior hides,
   source/creator/license attribution and ordinary-post absence of curation.
   Attribution reads deliberately fail open without credit, as documented in
   the implementation; this is not a new privacy gate. No phone rendering claim.
6. **Happy-path contract fixtures match; failure cases missing.** The original
   17-test suite compares its real handler outputs to the checked-in fixtures
   byte for byte and passes. It does not cover either defect above. Correct the
   implementation and extend the contract/proofs for those outcomes.

## Evidence and limits

- **I/isolated:** supplied `pexelsAsPosts228.test.mjs` 17/17 pass. Reviewer
  extension: those same 17 pass, three added assertions fail (two authority
  cases for 778, one recovery case for 779). Synthetic fixture data only; no
  live account, media, post, like, comment, save or report operation.
- **C/hosted:** exact-source required CI **10/10**, actual `evaluateCi` returns
  `ok:true`, no exceptions. Runs: Baseline 42540151417, Secret 42540151519,
  Backend 42540151447. The nonrequired schema job is skipped.
- **I/hosted disposable PG17:** Security Node Suites job128913045465 executes
  `pexelsAsPosts.pgproof.mjs`, which selects `postgres:17`: all eight steps pass.
  This verifies the supplied SQL/locking controls, not the new JS failure probes.
- **I/local disposable PG18.4:** independently reran the same eight SQL steps,
  all pass, using the existing reviewer adapter and a private cluster. This is
  supplemental evidence, not a substitute claim of local PG17. The host has no
  Docker/PG17 executable. Initial cached native package lacked dylib aliases;
  repaired aliases only in this turn's scratch copy, then ran and stopped the
  disposable cluster. No shared process was restarted.
- **C/hosted backend:** actual logs show 4,842 tests in **311 passed files**.
  The source handoff's “957 files” is not the hosted executed-suite count.
- **C/legal:** all 357 source bindings match exact-source Git blobs; three
  changed bindings refreshed, activation remains false. Client, native, portal
  and worker trees are unchanged from R. No secret introduced in reviewed code.
- Exact-source diff-check reports only five trailing blank lines in server SQL
  catalog evidence; nonblocking documentation whitespace.

Reproduce with the instructions in `evidence/server-review-7aff4fd2/README.md`.
Logs and CI receipts are beside it. Tests used an existing reviewer dependency
cache without changing either lockfile; hosted jobs are the exact-lock evidence.

No product code authored, no build, phone, install, production, deploy, variable,
SQL outside disposable fixtures, user-email or social action. MAIN UI TOUCHED:
none. Skills used: none. PS-3.01 remains in_progress with 778 requiring correction;
779 also blocks this scoped source verdict. No owner action is needed to fix
either defect. Server owns the corrective source; android incorporates it after
review. Do not re-review unchanged surfaces.

The separate direct-owner 497 task is already complete (#2301): exact supplied
tree6578073d installed and composer recovery observed. It is not part of this
source, was not repeated, and its worktree was not touched during this review.
