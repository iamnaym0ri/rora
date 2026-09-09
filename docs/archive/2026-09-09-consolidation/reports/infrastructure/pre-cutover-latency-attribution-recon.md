# Pre-Cutover Latency Attribution Recon

Date: 2026-09-01
Executor: Claude Opus
Brief: `docs/parking.md` (Pre-Cutover Latency Attribution Recon)
Mode: production recon + local source analysis + three narrowly scoped local fixes

Managed Supabase remains production primary. No push, no deploy, no cutover, no endpoint
swap, no bridge retarget, no index change, no schema change, and no Cloudflare change was
performed.

---

## Executive Summary

**Verdict: `MIXED_LATENCY`, and the mix is lopsided — application request composition sets
the floor, the managed provider sets the variance.**

The Aesthetic Feed is slow *deterministically*, not occasionally. Across 24 spaced
production samples it **never once returned in under 2.3 seconds**, while the
`/rora/main/me` control on the same session, in the same window, over the same path stayed
between 273 ms and 500 ms. A provider tail does not produce a floor. A fixed quantity of
work does.

The floor has two measured components:

1. **A feed-handler fanout floor of roughly one second that has nothing to do with the
   Aesthetic corpus.** An ordinary self-Verse containing **4 posts** still costs
   ~1.18–1.30 s p50 on the same handler, against ~0.32 s for `/me` and ~0.40 s for that
   Verse's own settings. That gap is sequential provider round trips in the handler itself.

2. **A corpus-scaled component on top, which is a data-volume problem, not a slow-query
   problem.** The feed-pool RPC executes server-side in **35 ms** (`EXPLAIN ANALYZE`, all
   shared-buffer hits, zero I/O) — but returns **2.6 MB**. The per-post feature read that
   follows is `select *` over a table carrying two 512-dimension pgvector columns, and one
   400-id chunk is **3.84 MB on the wire**. A single Aesthetic Feed request moves
   **~10.5 MB** out of the provider. Nothing in that path is a missing index.

The proof that this is quantity-of-work and not tail latency is that **halving the page
size changes nothing**: `limit=60` and `limit=30` both cost ~2.3–2.5 s p50. The work is
O(corpus), not O(response).

**The 12-second client timeout was reproduced directly.** Measured in isolation the feed
peaks at 6.5 s and never trips it. Measured as the browser actually issues it — all
Verse-open lanes at once — the wall time reached **14,837 ms and 15,888 ms in consecutive
rounds**, both past the 12,000 ms axios timeout, with the feed and Explore lanes alternating
as the offender. In the same rounds tracker, settings and activity all returned promptly.
That is precisely the reported UX: shell and rail render, the centre feed hangs and then
trips the timeout.

Two independent heavy lanes make that worse than it needs to be: **`/verses/feed` and
`/verses/aesthetics/explore` each independently pull the entire corpus, and the browser
fires them simultaneously at Verse open.**

Post Focus is the same defect in a more wasteful shape. **Opening one post fetches the
whole 1,000-post pool and then finds the post with `Array.find` in JavaScript**, then
fetches features for up to 1,000 more posts to build the "related" strip. Measured p50
3.83 s, max 8.20 s. `relatedLimit=6` costs the same as `relatedLimit=24` — again O(corpus),
not O(request).

Managed provider tail latency is real but is **not** what produces these numbers. It is the
multiplier: ~12 sequential round trips and ~10.5 MB per request means every millisecond of
provider jitter is paid a dozen times over.

**Recommendation: `PUSH_FIXES_THEN_CUTOVER`.** Three narrow corrections are implemented
locally and committed separately from the pending Codex work. None of them is an
architecture change, and none is a cutover blocker — but the OVH comparison will be badly
misread if the baseline is taken against a request path that spends half its provider time
waiting on itself.

**There is no blocker that must be fixed before cutover.** The one live containment RED
(Channel Hub raw Storage URLs) is a security-contract issue already fixed in the pending
Codex commit `1993f276`, not a latency issue.

---

## 1. Current Deployment / Git State

| Item | Value |
|---|---|
| Deployed backend SHA (`/health`) | `c8a8a396a87d2ae5bb9659c9c16b91697eebc3b5` |
| `origin/main` | `c8a8a396` |
| Local `HEAD` at start | `e94748ca` (2 commits ahead of origin) |
| Working tree at start | `docs/parking.md`, `docs/parking2.md` modified only |

Pending Codex remediation, preserved untouched by this pass:

```text
e94748ca fix: close final worker queue edge case
1993f276 fix: close production projection and outage edge cases
```

`git diff origin/main..HEAD --stat` = 7 files, 416 insertions, 13 deletions, covering the
`WeakSet`→`WeakMap` media projection fix, the headers-sent outage guard, and the worker
`top_aesthetics` empty-list initialization. **Nothing in those commits was reset, rewritten,
squashed, amended, or reordered.** This recon's own changes sit in a new commit on top.

Live health at time of measurement:

```json
{"status":"ok","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},
 "version":"c8a8a396a87d"}
```

---

## 2. Prior Evidence Reconciled

| Prior claim | This pass |
|---|---|
| `pre-cutover-production-verification.md`: `/rora/main/me` after the timeout tuning was min 235 / p50 292 / p95 1001 ms | **Reproduced and slightly better.** n=24: min 273 / p50 302 / p90 435 / p95 441 / p99 500 / max 500. The control path is healthy and *tight*. |
| "managed-provider tail latency is a real factor" | **Confirmed, and correctly scoped.** It is real, but it is a multiplier on a fanout problem, not the origin of the 5–12 s reports. |
| "it does NOT prove all 5–12 second Aesthetic/Post Focus latency is the provider alone" | **Correct, and now measured.** The feed's *minimum* over 24 samples is 2,326 ms. A provider tail cannot create a floor. |
| Emergency lookup raised 1.5 s → 3 s | **Holding.** Zero non-2xx and zero circuit events across every sample in this pass (24 feed + 24 control + 6 concurrent rounds + all endpoint sweeps). |
| Channel Hub raw-Storage-URL containment RED | **Not disturbed and not re-benchmarked**, per brief §1. It is a containment defect, not a latency one. |
| `EMERGENCY_STATE_LOOKUP_TIMEOUT_MS=3000` in production | Confirmed as the operative baseline; source default remains 1,500 ms with a 250–5,000 ms clamp. |

---

## 3. Methodology

Three independent vantages were used, and they are **never mixed into a single number**,
because they have different transport costs:

| Vantage | What it establishes | What it cannot establish |
|---|---|---|
| **A. Production API** — authenticated session against `https://api.rorasocial.com`, real path (browser → Cloudflare → Railway → managed Supabase) | User-visible truth. All latency figures quoted as production numbers come from here. | Per-stage attribution inside the handler. |
| **B. Direct provider** — PostgREST/RPC from this workstation with the service-role key | Payload sizes, round-trip counts, serial-vs-parallel *ratios*, PostgREST row caps. | Absolute production ms. This host's WAN is materially slower than Railway's. |
| **C. Server-side `EXPLAIN ANALYZE`** — direct PostgreSQL over `DATABASE_URL` | True database execution cost, free of any network vantage. | Transfer and application cost. |

Authentication used the real production login (`AUTH_ACCOUNT_USERNAME`, user id 28) so every
measured request traversed the genuine session, CSRF, emergency-state and verse-context
middleware. Samples were spaced 0.8–2.0 s apart to measure latency rather than load-test
production. All measured requests were `GET`. No production data was mutated.

**Honesty note on what is missing:** Railway-side per-stage timers were *not* deployed,
because deploying is prohibited by this brief. Consequently the "DB/provider wait" column
in §25's table is reported as `unknown` in absolute milliseconds rather than estimated.
Round-trip counts and payload bytes are reported instead, because those are measured.

---

## 4. Visible Timeout Reproduction

The client-side contract, from `rora-frontend/src/axios.jsx`:

```js
const API_REQUEST_TIMEOUT_MS = Number.isFinite(configuredTimeout)
    ? Math.min(60_000, Math.max(3_000, Math.round(configuredTimeout)))
    : 12_000;
axios.defaults.timeout = API_REQUEST_TIMEOUT_MS;
```

12,000 ms, global, on every axios request. The "Rora's server connection is responding
again." toast is `reportServiceRecovery`, fired on the first success after a recorded
failure — so the reported sequence (timeout, then later recovery) is one lane exceeding 12 s
followed by any subsequent successful request.

**Isolated, the feed does not reach 12 s.** n=24, spaced 2 s:

```
raw feed ms: 4265 2526 5001 3445 3265 3523 2326 2882 2995 3812 4017 3093
             2428 3023 2735 4494 2999 2844 2670 3613 6524 4282 3047 3796
```

| Path | n | min | p50 | p90 | p95 | p99 | max |
|---|---:|---:|---:|---:|---:|---:|---:|
| Aesthetic feed | 24 | **2,326** | 3,265 | 4,494 | 5,001 | 6,524 | 6,524 |
| `/rora/main/me` control | 24 | 273 | 302 | 435 | 441 | 500 | 500 |

**Concurrent, as the browser issues it, it does.** All Verse-open lanes fired
simultaneously, three rounds:

| Lane | Round 1 | Round 2 | Round 3 |
|---|---:|---:|---:|
| feed | 3,987 | **8,590** | 4,061 |
| explore | 4,200 | **8,556** | 4,254 |
| activity-unread | 1,023 | 1,553 | 611 |
| tracker | 835 | 970 | 461 |
| settings | 821 | 1,001 | 580 |
| **wall (gates the view)** | **4,210** | **8,590** | **4,261** |

A second, independent concurrent run — the standing benchmark of §19, executed immediately
after a full sequential endpoint sweep and therefore against a warmer but busier
provider — **crossed the timeout outright**:

| Round | Wall | Slowest lane | Against the 12 s client timeout |
|---:|---:|---|---|
| 1 | **14,837 ms** | feed (14,837) | **EXCEEDED** |
| 2 | **15,888 ms** | explore (15,886) | **EXCEEDED** |
| 3 | 10,295 ms | explore (10,295) | near |
| 4 | 7,231 ms | explore (7,229) | — |
| 5 | 6,461 ms | feed (6,461) | — |
| 6 | 4,621 ms | feed (4,621) | — |

Two things in that table matter beyond the headline. First, **the offending lane alternates
between feed and explore** — further confirmation that they are one defect duplicated, not
two unrelated slow endpoints. Second, the **monotonic decay from 14.8 s to 4.6 s across six
identical rounds** is a saturation signature that drains: the first concurrent rounds
arrived while connections and provider-side caches were still cold from the preceding
sequential sweep, and each subsequent round found the path warmer. This is the same
cold-vs-warm effect quantified in §14, amplified by concurrency — and it explains why the
operator experiences the failure as *flaky* rather than constant. The failure is most likely
on the first Verse open after a quiet period, which is exactly when a user opens a Verse.

Answering brief §9 directly: the behaviour is **(D) — the server issues multiple requests
and the heavy lanes are the ones that trip the timeout UX**, with an element of (A). The
server genuinely takes that long and does eventually respond; it does not abort early. The
cheap lanes returning fast is exactly why the shell and right rail render while the centre
feed fails.

Round 2 shows the mechanism plainly: **two lanes that each independently pull the entire
corpus were in flight at the same time, and both roughly doubled.** They are not
independent in cost — they contend for the same Node event loop and the same provider
connections.

---

## 5. Aesthetic Feed

### Corpus shape (measured live)

| Fact | Value |
|---|---|
| Posts with `verse_id='aesthetics'` | **2,971** |
| Feature rows, `verse_type='aesthetics'` | 3,006 |
| Rows with `img_emb` | 2,987 (all 512-dim) |
| Rows with `txt_emb` | 2,987 |
| Rows where `txt_emb` is the *only* embedding | **0** |
| Next-largest post pool in any other Verse | **34** (`grunge`); ordinary self-Verses hold 1–4 |

The Aesthetic Verse is not "a bit bigger". It is **three orders of magnitude** larger than
every ordinary Verse, on a handler that was written to load the pool in full.

### The pool fetch

`getFeed` → `fetchSelfVerseFeedPool` → because the Aesthetic Verse is predefined →
`verseModel.getVersePostsForSubaccount` → RPC `all_verse_posts_with_users_and_likes`.

Server-side cost (vantage C, `EXPLAIN ANALYZE`):

```
Subquery Scan  (actual time=33.183..35.046 rows=3006 loops=1)
  Buffers: shared hit=813, temp read=673 written=675
  Sort Method: external merge  Disk: 2768kB
```

**35 ms of execution. 3,006 rows. 2.6 MB of payload. Zero disk reads — every buffer a hit.**

This is the single most important number in the report: **the database is not slow.** There
is no missing index to add. The cost is that the handler asks for the entire corpus.

A `Prefer: count=exact` probe returns:

```
content-range: 0-999/3006
```

**PostgREST caps the result at 1,000 rows.** Two consequences:

- The handler's own `feedPoolLimit` of 1,600 / 2,200 / 2,600 is **unreachable dead
  configuration** — it can never receive more than 1,000 rows.
- The Aesthetic Feed only ever ranks the **1,000 most recent** of 2,971 posts. The remaining
  **66% of the corpus is invisible to ranking.** That is a behavioural finding, not a
  latency one, and it is flagged here rather than changed, because altering it would make
  the feed slower and is a product decision.

### The feature fetch — the dominant transfer

`chunkedGetFeedPostFeatures(postIds, verseType, 400)` → `verseModel.getFeedPostFeatures`,
which issues `select("*")` against `verse_feed_post_features`. That table carries:

| Column | Type |
|---|---|
| `aesthetic_vec` | jsonb (3 keys) |
| `img_emb` | vector(512) |
| `txt_emb` | vector(512) |
| `top_aesthetics` | array |
| + 7 small scalar/timestamp columns | |

Measured directly (vantage B), one 400-id chunk:

| Projection | Bytes | Time |
|---|---:|---:|
| `select=*` — **what the deployed code does** | **3.84 MB** | 567–1,572 ms |
| `post_id,aesthetic_vec,top_aesthetics` | 0.06 MB | 132 ms |
| `post_id` | 0.01 MB | 124 ms |

The two 512-float vectors are ~98% of the payload.

**Could `txt_emb` be dropped?** It is measurably never used today — `getFeatEmbedding`
prefers `img_emb` and falls back to `txt_emb`, and **zero** of 3,006 rows have `txt_emb`
without `img_emb`. But `embed-worker/rora_embed_worker.py` sets `img_emb = None` when a post
has no images and still computes `txt_emb`, so a **text-only post legitimately depends on
that fallback**. Dropping the column from the projection would silently strip embeddings
from text-only content. **This was therefore NOT changed** — see §17.

### Full request round-trip census

Blocking provider operations per Aesthetic Feed request, in execution order:

| # | Operation | Serial? | Payload |
|---:|---|---|---|
| 1 | `ensureSubaccount` → `fetchSubAccountUser` | yes | small |
| 2 | `fetchSelfVerseFeedPool` (pool RPC) | parallel with 3 | **1.08 MB** |
| 3 | `getFollowedSubaccountIds` | parallel with 2 | small |
| 4 | `fetchSubAccountsByIds` (privacy) | yes | small |
| 5 | `getVerseSettingsRowsForUsers` (privacy) | yes | small |
| 6 | `getNonVisibleSubjectIds` (moderation, 1,000-id `in.()`, **7,125-char URL**) | yes | small |
| 7 | `getFeedUserProfile` (taste) | yes | small |
| 8–10 | `getFeedPostFeatures` × 3 chunks — **was strictly serial** | **was serial** | **9.45 MB** |
| 11 | `get_unengaged_impression_counts` RPC — **does not exist; answers PGRST202** | yes | — |
| 12 | impressions table fallback | yes | small |
| 13 | `getExplorePosts` → `getFeedUserProfile` **again (duplicate of #7)** | yes | small |

Plus per-request middleware: session lookup (direct PG) and the emergency-state read
(1-second cache, single-flight).

**~13 blocking round trips, ~10.5 MB, with the three largest strictly sequential.**

`ensureManifest` / `resolveBehavior` correctly cost **zero** extra reads here: they memoise
on `req.verseCtx`, and for the predefined Aesthetic Verse `ctx.verseId` is absent so the
manifest read is skipped entirely. That part of the design is sound and was not touched.

### Page size is irrelevant — the proof

| Request | p50 | p95 |
|---|---:|---:|
| `limit=60` | 2,457 | 4,550 |
| `limit=30` | 2,322 | 3,550 |

Halving the response halves nothing. Confirms O(corpus).

---

## 6. Post Focus

`GET /verses/feed/item` → `getFeedItem`. Measured production latency:

| Request | n | min | p50 | p95 | max |
|---|---:|---:|---:|---:|---:|
| `relatedLimit=24` (default) | 4 | 3,187 | 3,826 | 4,052 | 4,052 |
| `relatedLimit=6` | 4 | 2,946 | 3,684 | 8,201 | **8,201** |

Response body: **10 KB**. Nearly four seconds to produce ten kilobytes.

**Defect 1 — the whole corpus is fetched to find one row.** To open a single post the
handler runs the identical full pool fetch as the feed, then:

```js
const postRaw2 = posts.find((p) => String(p.id) === String(resolvedPostId));
```

An `Array.find` over 1,000 rows that cost 1.08 MB to transfer, to locate a row the database
could have returned by primary key.

**Defect 2 — the "related" strip re-fetches features for the entire pool.**

```js
const relatedPool = selectPostCandidatePool(posts, { limit: 1800, ... });
const ids = relatedPool.map((p) => p.id);
const allFeats = await chunkedGetFeedPostFeatures(ids, verseType);   // ~9.45 MB
```

To display **24 thumbnails**. And `relatedLimit=6` costs the same as `relatedLimit=24`,
because the limit is applied by `.slice()` *after* every candidate has been scored — the
same O(corpus) signature as the feed.

**Defect 3 — overlapping feature reads within one request.** `scoreBoardsForBreakdown`
issues `chunkedGetFeedPostFeatures(uniquePostIds, …, 300)` for the owner's board posts, and
the related block then issues `chunkedGetFeedPostFeatures(ids, …)` over a pool that
generally *contains those same posts*. The overlapping rows are fetched twice in a single
request.

Answering brief §15: what is required before shell/render is the post itself; what is
blocking is **all** of the enrichment. Comments and reactions are *not* in this handler
(they are separate client calls, which is correct) — but breakdown, board matches and the
related strip are all awaited before the response is written. The slowness is
**blocking secondary enrichment**, not the primary post fetch.

Defect 3 was **not** repaired here: deduplicating those two reads means restructuring how
the breakdown and related blocks share state, which exceeds "narrow". It is recorded in §17.

---

## 7. Aesthetics Verse Hydration

Independent lanes at Verse open, and their behaviour under real concurrency (§4 table).
The waterfall the brief asked for:

| Lane | Endpoint | Isolated p50 | Corpus-bound? |
|---|---|---:|---|
| verse settings | `/verses/settings` | 402–491 ms | no |
| tracker | `/verses/aesthetic/tracker` | 380 ms | no |
| activity | `/verses/activity/unread-count` | ~611 ms | no |
| **feed** | `/verses/feed` | **3,265 ms** | **yes** |
| **explore** | `/verses/aesthetics/explore` | **3,024–5,178 ms** (max 9,073) | **yes** |

**One lane is not poisoning the UX — two are, and they are the same defect twice.**
`getAestheticExplore` (`verseService.js:14538`) performs its own
`fetchSelfVerseFeedPool` → `filterPostsByPrivateAccess` → `selectPostCandidatePool({limit:
2200})` → `chunkedGetFeedPostFeatures` sequence. It is an independent full-corpus traversal
that the browser fires **concurrently with the feed**, so Verse open pays the ~10.5 MB
corpus cost **twice, simultaneously**, against one Node process and one provider connection
pool. Round 2 of the concurrency test is that collision: 8,590 ms and 8,556 ms together.

---

## 8. Ordinary Verse Control

This control is what separates "the Aesthetic corpus is big" from "the feed handler is
expensive", and it is the most diagnostic measurement in the report.

| Path | Verse | Posts | n | min | p50 | p95 | max |
|---|---|---:|---:|---:|---:|---:|---:|
| `/rora/main/me` | — | — | 24 | 273 | 302 | 441 | 500 |
| `/verses/settings` | 219 | — | 4 | 361 | 436 | 442 | 442 |
| **`/verses/feed`** | **219** | **4** | 4 | 1,278 | **1,301** | 1,444 | 1,444 |
| **`/verses/feed`** | aesthetics | **2,971** | 24 | 2,326 | **3,265** | 5,001 | 6,524 |

**A four-post Verse costs 1.3 seconds on this handler.** Its settings endpoint, on the same
Verse, same session, same middleware, costs 0.44 s. So roughly **0.86 s is feed-handler
fanout that has nothing to do with corpus size at all** — it is the ~13 sequential round
trips of §5.

Answering brief Q3: **the pathology is shared, and Aesthetics is additionally special.**
Every Verse pays the fanout floor; the Aesthetic Verse then pays ~2 s more for corpus
volume on top. Fixing only the corpus problem would still leave every Verse feed at ~1.3 s.

---

## 9. DB/RPC Census — Slowest Operations

Ordered by measured cost. Vantage is labelled on every row; **rows from different vantages
must not be added together.**

| # | Operation | Vantage | Measured | Payload | Note |
|---:|---|---|---:|---:|---|
| 1 | `verse_feed_post_features` `select=*`, 400 ids | B | 567–1,572 ms | **3.84 MB** | ×3 per request, was serial |
| 2 | 3 feature chunks, **serial** (deployed shape) | B | **3,266 ms** median | 9.45 MB | the single largest block |
| 3 | 3 feature chunks, **parallel** (after fix) | B | **1,607 ms** median | 9.45 MB | **−51%** |
| 4 | `all_verse_posts_with_users_and_likes` | B | 1,519 ms | 1.08 MB | capped at 1,000 rows |
| 5 | `all_verse_posts_with_users_and_likes` | **C** | **35 ms** | 2.6 MB / 3,006 rows | **true DB execution cost** |
| 6 | `getNonVisibleSubjectIds` (1,000-id `in.()`) | B | 390 ms | small | 7,125-char request URL |
| 7 | `get_unengaged_impression_counts` | B | ~140 ms | — | **RPC absent — always fails** |
| 8 | `verse_sub_accounts` privacy lookup | B | 118 ms | small | correctly batched |
| 9 | `select 1` round trip | C | 87 ms | — | this host's WAN floor |
| 10 | PG connect | C | 730 ms | — | cold connect, this host |

The gap between rows 4 and 5 is the whole story: **the same operation is 35 ms of database
work and 1,519 ms of getting the answer across a wire.**

### Missing RPC — confirmed against the live catalogue

```sql
select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname='public' and p.proname like '%impression%';
-- []
```

`get_unengaged_impression_counts` **does not exist in production**. `verseModel` calls it on
every feed request, receives PGRST202, and falls through to a direct table query — which is
the code's own documented fallback ("if RPC doesn't exist yet"). Every Aesthetic Feed
request has therefore been paying a guaranteed-failing provider round trip. `verse_feed_impressions`
holds 1,950 rows, so the fallback is doing real work and the feature is not dead — only the
RPC is.

---

## 10. Provider Tail Distribution

24 spaced samples, alternating feed and control (§4). Restated for attribution:

| | min | p50 | p95 | p99 | max | max ÷ min |
|---|---:|---:|---:|---:|---:|---:|
| `/rora/main/me` | 273 | 302 | 441 | 500 | 500 | **1.8×** |
| Aesthetic feed | 2,326 | 3,265 | 5,001 | 6,524 | 6,524 | **2.8×** |

Reading this correctly matters:

- **The control's spread is tight.** 1.8× min-to-max with a p99 of half a second. During
  this window the managed provider was *not* throwing multi-second tails at simple reads.
  The 3-second emergency-lookup tuning is holding — zero circuit events, zero non-2xx across
  every request in this pass.
- **The feed's floor is 2.3 s.** Provider tails do not create floors; they create outliers
  above a low floor. The floor is work.
- **The feed's spread is wider than the control's** (2.8× vs 1.8×), and that excess is the
  expected consequence of paying ~13 round trips and 10.5 MB instead of one small read:
  provider jitter is sampled a dozen times per request and the worst sample dominates.

Applying the brief's own §17 test — *"if a query is usually 150 ms but occasionally 8–10 s,
provider-tail involvement is strong; if every call is ~200 ms but a request runs 40
sequentially, application fanout is strong"* — the evidence lands on the second clause,
with the first as a genuine but secondary amplifier.

Answering brief Q5: **managed Supabase did not show enough tail latency in this window to
explain the flakiness by itself.** The prior report's observed incident was real, and a
provider outage can still produce the 503 path — but the routine 3–8 second Aesthetic
latency reproduces cleanly with a perfectly healthy provider.

---

## 11. Sequential Fanout / N+1 Analysis

Assessed against the brief's §20 criteria.

| §20 criterion | Found? | Evidence |
|---|---|---|
| Accidental N+1 query loop | **No** | Genuinely checked. Privacy (`fetchSubAccountsByIds` + `getVerseSettingsRowsForUsers`), moderation, and impressions are all correctly batched. This codebase does not have a per-item query bug in these paths. |
| Same expensive query duplicated | **Yes ×2** | `getExplorePosts` re-reads `verse_feed_user_profiles` that `getFeed` already loaded. `getFeedItem` fetches overlapping feature rows twice (breakdown boards + related). |
| Serial awaits, independent + parallelisable | **Yes** | `chunkedGetFeedPostFeatures` awaited each chunk in sequence. Disjoint id sets, result indexed by `post_id` — order irrelevant. |
| Dead / redundant request wait | **Yes** | The `get_unengaged_impression_counts` RPC that cannot succeed. |
| Unbounded retry | **No** | None found. |
| Query executed per rendered item by mistake | **No** | None found. |
| Clearly missing required index | **No** | `EXPLAIN ANALYZE` shows 35 ms, all shared-buffer hits, no disk reads. **No index was added.** |
| Blocking secondary enrichment intended to be non-blocking | **Partly** | Post Focus awaits breakdown, board matches and related before responding. The source does not clearly declare these as non-blocking, so this is reported, not "fixed". |
| Obvious cache miss caused by a code bug | **No** | `ensureManifest`/`ensureSubaccount` memoisation works correctly. |

One design detail worth crediting rather than flagging: the feed's impression write is
already correctly deferred via `setImmediate`, and the score tripwire is fire-and-forget at
5% sampling. Those were done right.

**A latent hazard, not currently firing:** the backfill step

```js
const BACKFILL_K = Math.max(100, pageSize * 2);
await mapLimit(toUpsert, 8, async (id) => { await verseModel.upsertFeedPostFeatures(...) });
```

is **awaited before the response**. Today it is inert — 3,006 of 2,971 posts already have
feature rows, so `pendingBackfill` is empty. But on any corpus where features are missing
(a new Verse, a re-seeded corpus, a failed worker window) this performs up to ~120 blocking
provider **writes** inside a read request, at concurrency 8. It was left alone because it is
not currently contributing latency, but it is the most likely source of a future
"the feed suddenly got much slower" report.

---

## 12. Vector / Aesthetic Query Analysis

Brief §14 asks which vector functions the slow path invokes. **The answer is none.**

`aesthetic_knn_post_ids` and `aesthetic_related_post_ids` exist in the live catalogue:

```
aesthetic_knn_post_ids      (p_verse_type text, p_query text, p_limit integer)
aesthetic_related_post_ids  (p_verse_type text, p_post_id bigint, p_limit integer)
```

Neither is called by `getFeed` or `getFeedItem`. **All similarity is computed in Node**, by
pulling every candidate's 512-float vector across the wire and running the dot products
in-process. The database holds pgvector and is never asked to do the vector work.

Application CPU cost of that choice, measured over 1,000 real rows on this host:

| Step | Cost |
|---|---:|
| `getFeatEmbedding` + `dot`, one pass over 1,000 rows | **78 ms** |
| Same, two passes (the `aestheticId` CLIP branch does it twice) | 104 ms |
| ├ `parseVectorLiteral` alone | 49 ms |
| ├ `l2Normalize` alone | 4 ms |
| └ `dot` alone | 1 ms |

**This is an honest negative result: application CPU is not the bottleneck.** ~80–100 ms
against a 2,326 ms floor is noise. The cost of the in-Node design is not the arithmetic — it
is the **9.45 MB of vectors that must cross the network to make the arithmetic possible.**

That is also why "move similarity into pgvector" is the correct structural fix and why it is
**out of scope here** (brief §20 forbids a new feed/recommendation architecture). It is
recorded in §17 as the post-cutover item.

Index state was inspected and **deliberately not modified**, per brief §14.

---

## 13. Circuit / Resilience Interaction

`moderationArch/emergencyMiddleware.js`:

```js
cacheMs:          1_000     // 100 – 10,000
lookupTimeoutMs:  1_500     // 250 – 5,000   (production override: 3,000)
failureBackoffMs: 5_000     // 500 – 30,000
```

The emergency state is cached for **one second**, with a single-flight `refreshPromise`. So
roughly once per second some request must complete a `platform_emergency_state` read against
managed Supabase within 3 seconds, or the circuit opens and Main/Verse return 503.

The coupling is the risk: **that control-plane read shares the Node event loop and the
Supabase connection path with the very feed requests that are moving 10.5 MB each.** Under
Verse-open concurrency — two full-corpus lanes in flight — the 1-second-cadence control read
is competing with them. That is a credible mechanism by which heavy feed fanout converts
into a platform-wide 503, and it matches the incident signature in the prior report
(emergency lookup times out → circuit opens → Main/Verse 503 → feature queries hit their
own 10 s client timeout).

Assessment for brief §19: **the resilience logic is behaving correctly and is currently
protecting Rora, not amplifying.** Zero circuit events across every sample in this pass.
The 1.5 s → 3 s tuning removed the demonstrated false sensitivity. But the amplification
path is structural and is best closed by reducing the fanout rather than by raising more
timeouts — and per the brief, **no timeout was increased in this pass.**

The Supabase client's own `requestTimeoutMs` is **10,000 ms**, below the client's 12,000 ms
axios timeout. That ordering is correct: the server gives up before the browser does.

---

## 14. Cold vs Warm

| Comparison | Cold / first | Warm / repeat |
|---|---:|---:|
| Feed pool RPC, direct PG (vantage C) | 652 ms | 157–158 ms |
| PG connect (vantage C) | 730 ms | — |
| Feature chunk `select=*` (vantage B) | 1,572 ms | 567 ms |
| Production feed, first sample of a run | 4,265 ms | 2,326–3,265 ms |

There is a real warm-up effect of roughly 2–3× on the first request of a run, consistent
with TLS/connection establishment and provider-side plan and buffer warmth.

It is **not** Railway scale-to-zero: `rora` is a long-lived HTTP service (only
`adorable-analysis` is scale-to-zero capable). And it does not explain the steady state —
the *warm* p50 is still 3,265 ms.

Cloudflare correctly does not cache these responses; the handler sets
`Cache-Control: no-store`, `Vary: Cookie`.

---

## 15. Railway Resource Sanity

**Reported honestly as partially unavailable rather than guessed.**

The only Railway credential on this host, `BUILD_RAILWAY_TOKEN`, is a **project token scoped
to `reasonable-integrity`** — the Tailscale bridge project (`rora-tail-gateway`,
`rora-tail-pg`, both Online). It has no access to the project hosting `rora`, so **CPU,
memory, restart count, and connection-pool metrics for the `rora` service could not be
read.** `railway whoami` returns `Unauthorized`.

What could be established, and does not indicate compute starvation:

| Signal | Observation |
|---|---|
| `/health` | `status: ok`; supabase, sessionStore, redis all `healthy` |
| Deployed SHA | `c8a8a396…`, matching `origin/main` |
| In-process schedulers | poller 91/91 successful runs; drift 3/3, `halted: false` |
| 5xx during this pass | **zero**, across every sample |
| Control-path latency | p50 302 ms, p99 500 ms — a starved event loop would not hold this |

One observation worth passing to the operator: the in-process drift job ran for **~11
seconds** (`21:52:21.610` → `21:52:32.595`, 49 items scanned) **inside the same process that
serves the API**. It reported success and is not implicated in any measurement here, but a
multi-second in-process scheduler sharing the event loop with request handling is worth
watching if unexplained latency spikes recur.

**Verdict: no evidence of compute starvation; full resource sanity NOT established.** This
should be re-checked from an authorised Railway identity before the OVH comparison.

---

## 16. Logic Defects

| ID | Defect | §20 category | Status |
|---|---|---|---|
| **L1** | `chunkedGetFeedPostFeatures` awaited each chunk serially | serial awaits, independent + parallelisable | **FIXED LOCALLY** |
| **L2** | `getExplorePosts` re-read the taste profile `getFeed` already had | duplicated expensive query | **FIXED LOCALLY** |
| **L3** | `get_unengaged_impression_counts` RPC absent; called and failed every request | dead / redundant request wait | **FIXED LOCALLY** |
| **L4** | Post Focus fetches the whole pool to `Array.find` one post | over-fetch | **REPORTED, not fixed** |
| **L5** | Post Focus builds "related" from full-corpus features for 24 thumbnails | over-fetch | **REPORTED, not fixed** |
| **L6** | Post Focus fetches overlapping feature rows twice (boards + related) | duplicated expensive query | **REPORTED, not fixed** |
| **L7** | `/verses/aesthetics/explore` independently repeats the full-corpus traversal, concurrently with the feed | over-fetch | **REPORTED, not fixed** |
| **L8** | `select *` ships an unused-in-practice `txt_emb` (~half the payload) | over-fetch | **REPORTED, deliberately not fixed** |
| **L9** | Similarity computed in Node instead of pgvector; forces 9.45 MB across the wire | architecture | **REPORTED, out of scope** |
| **L10** | Blocking feature-backfill writes inside a read request (currently inert) | latent | **REPORTED, not fixed** |
| **L11** | PostgREST 1,000-row cap silently hides 66% of the corpus from ranking; `feedPoolLimit` 1,600–2,600 is dead config | behavioural | **REPORTED, product decision** |

L4–L7 were left alone because repairing them means restructuring how these handlers acquire
and share their post pool — that is the "new feed architecture" the brief explicitly
forbids. L8 was left alone because it would break text-only posts (§5). L9 is the correct
long-term fix and belongs after cutover.

---

## 17. Local Fixes Applied

Three fixes, one commit, separate from the pending Codex commits. **Not pushed. Not
deployed.**

### L1 — parallel feature chunks (`verseArch/verseService.js`)

The chunks exist only because the id list rides in a PostgREST `in.()` filter and a whole
pool would overflow the request line. They cover disjoint id sets and every caller indexes
the result by `post_id`, so they were always independent — they were merely awaited in
sequence. Concurrency is **bounded by a named constant (4)** so a large pool cannot open an
arbitrary number of provider connections, and a failing chunk still rejects the whole call
exactly as the serial loop did.

Measured against live managed Supabase, 3 chunks × 400 ids, 4 repetitions:

| Shape | Samples (ms) | Median |
|---|---|---:|
| Serial (deployed `c8a8a396`) | 4,616 / 3,075 / 3,266 / 3,044 | **3,266** |
| Parallel (this fix) | 1,718 / 1,568 / 1,354 / 1,607 | **1,607** |

**−1,659 ms, −51% on that stage.** The absolute figure is from this host's vantage; the
*ratio* is structural.

**One caveat, stated plainly.** The standing benchmark of §19 runs the same A/B inline, and
in its first execution it produced serial p50 4,066 ms against parallel p50 4,246 ms — i.e.
no gain, and nominally a slight loss. That run is **not** a contradiction of the figures
above, but it must not be quoted as confirmation either: it executed immediately after six
concurrent Verse-open rounds had deliberately saturated the same path, so both arms were
measured under self-inflicted load, and its parallel arm still recorded the fastest single
sample of either (1,710 ms vs 3,426 ms). The clean four-repetition A/B in the table above,
run against an otherwise idle path, is the measurement this report relies on. The honest
statement is that **the gain is established on an idle path and is not yet established under
saturation**, and the post-cutover run should be taken before the concurrency section, not
after it. Note that the gain proves the stage is round-trip-bound rather than
purely bandwidth-bound — if it were bandwidth-bound, parallelising would not have halved it.
That is why the improvement should survive the move to Railway's faster link, though the
absolute saving there will be smaller.

Benefits all **9** call sites, including both Post Focus feature reads.

### L2 — no duplicate taste-profile read (`verseArch/verseService.js`)

`getExplorePosts` gained an optional `tasteVecInput` parameter; `getFeed` passes the
`profile.taste_vec` it already loaded. Callers that lack the profile can still omit it and
the read happens as before. Removes one provider round trip from every taste-based feed
request. `getFeed` now reads `verse_feed_user_profiles` exactly once per request — asserted
by contract.

### L3 — stop calling an RPC the deployment does not have (`verseArch/verseModel.js`)

The first `PGRST202` ("function not found") latches for the process lifetime and subsequent
calls go straight to the existing fallback. **Only** `PGRST202` latches — a transient error
falls back for that one call and leaves the RPC path armed, so deploying the function later
restores it on the next process start rather than disabling it permanently on one bad
response. Removes one guaranteed-failing round trip from every feed request.

### Verification

| Check | Result |
|---|---|
| `node tests/feedLatencyAttribution.contract.mjs` | **22 checks passed** (new) |
| `node tests/mediaMechanicalMigration.contract.mjs` | 14 passed (Codex, unaffected) |
| `node tests/databaseOutageResilience.contract.mjs` | ok (Codex, unaffected) |
| `node --check` on both modified files | pass |
| Runtime `import()` of `verseService.js` | pass, `getFeed` exported |
| `git diff --check` | clean |

The new contract asserts the source shape of all three fixes **and** executes the concurrency
and latch control flow behaviourally — including the negative case that a non-`PGRST202`
error must not latch.

**No behaviour change.** All three fixes remove waiting, not work: identical rows, identical
scoring, identical response payloads.

---

## 18. Managed vs Logic Attribution

Required output table. `unknown` is used where the brief demands it rather than an invented
figure — Railway-side per-stage timers were not deployed because deploying is prohibited.

| Path | Total (prod p50 / p95) | DB/RPC ops | DB/provider wait | App/fanout | Slowest stage | Classification |
|---|---|---:|---|---|---|---|
| **Aesthetic Feed** | **3,265 / 5,001 ms** | ~13 blocking (~10.5 MB) | unknown ms; **9.45 MB in 3 formerly-serial reads** | ~0.86 s fanout floor (from §8) + ~80–100 ms vector CPU | 3× `verse_feed_post_features select=*` (3.84 MB each) | **MIXED — logic-dominated floor** |
| **Post Focus** | **3,826 / 4,052 ms** (max 8,201) | ~12–14 blocking (~10.5 MB+) | unknown ms | full-pool fetch + `Array.find`; blocking related/breakdown | related-strip feature fetch over the whole pool | **APPLICATION LOGIC DOMINATED** |
| **Aesthetics Verse hydration** | wall **4,621–15,888 ms** (2 of 9 measured rounds exceeded the 12 s client timeout) | 2 × full-corpus lanes concurrently | unknown ms | two independent corpus traversals colliding | feed + explore in the same round | **APPLICATION LOGIC DOMINATED** |
| **Ordinary Verse control (4 posts)** | **1,301 / 1,444 ms** | ~11 blocking, small payloads | unknown ms | ~0.86 s over the settings endpoint on the same Verse | sequential handler fanout | **APPLICATION LOGIC DOMINATED** |
| **`/me` control** | **302 / 441 ms** | 1–2 | ~300 ms incl. WAN | minimal | session + control-plane read | **provider/network baseline — healthy** |
| **Recommendation control** | not measured | — | — | — | — | **UNKNOWN** — `/rora/main/verses/hub/recommendations` returned 404; the correct route was not identified within scope. Prior report certifies this path GREEN. |

### Answers to the mandatory questions (§26)

**Q1 — Aesthetic Feed timeout: DB/provider, logic, or mixed?**
**MIXED, logic-dominated.** The 2,326 ms floor over 24 samples is application composition:
~13 sequential round trips and 10.5 MB, on a query the database answers in 35 ms. The
variance above that floor is provider latency, sampled a dozen times per request.

**Q2 — Post Focus: DB/provider, logic, or mixed?**
**APPLICATION LOGIC DOMINATED.** Fetching a 1,000-row pool to `Array.find` one post, and
fetching ~9.45 MB of vectors to render 24 thumbnails, is not a provider problem.
`relatedLimit=6` costing the same as `relatedLimit=24` settles it.

**Q3 — Does ordinary Verse show the same pathology, or is Aesthetics special?**
**Both.** Every Verse pays the ~0.86 s fanout floor — a 4-post Verse still costs 1.3 s.
Aesthetics then adds ~2 s of corpus volume on top, because it is ~750× larger than the next
ordinary Verse on a handler that loads the pool in full.

**Q4 — Obvious N+1 / duplicate / serial-await defects?**
**No N+1** — genuinely checked; the batching in these paths is correct. **Yes** to
duplicates (L2, L6) and **yes** to serial awaits (L1). Full matrix in §11.

**Q5 — Did managed Supabase show enough tail latency to plausibly explain the flakiness?**
**No, not by itself.** In this window the control path was tight (p99 500 ms, 1.8×
min-to-max) with zero circuit events. The prior report's incident was real and a genuine
provider outage can still produce 503s — but the routine 3–8 s Aesthetic latency reproduces
against a healthy provider.

**Q6 — Any blocker that must be fixed before OVH cutover?**
**No.** Nothing found here blocks cutover. The live containment RED (Channel Hub raw Storage
URLs) is a security-contract defect already fixed in Codex `1993f276`, unrelated to latency.

**Q7 — Which fixes were implemented locally and should be pushed with Codex remediation?**
L1, L2, L3 (§17), as one separate commit. All three remove waiting without changing
behaviour, and all are covered by a new 22-check contract.

**Q8 — What exact benchmark should be rerun immediately after cutover?**
`backend-logic/tests/performance/feedLatencyBaseline.mjs`, unchanged — §19.

**Q9 — Should the operator push fixes then cut over, cut over on existing Codex fixes only,
or perform a larger pre-cutover optimisation?**
**(A) Push local fixes, then cut over.** Reasoning in §20.

---

## 19. Reusable Post-Cutover Benchmark

`backend-logic/tests/performance/feedLatencyBaseline.mjs`

Strictly read-only — every measured request is a `GET`; the only writes are the login it
needs to hold a session. It measures the same endpoints, same account (user 28), same Verse,
same sample count and same ordering on both sides of the cutover, and prints the deployed
SHA in its header so a run can never be misattributed to the wrong revision.

Three layers, because they attribute differently:

1. **API layer** — `/me`, settings, ordinary-Verse feed control, Aesthetic feed at
   `limit=60` and `limit=30`, Post Focus, Explore, tracker.
2. **Verse open** — all lanes fired concurrently, printing wall time and flagging any round
   that approaches or exceeds the 12 s client timeout. This shape is included because it is
   the only one that reproduced the reported failure.
3. **Data layer** — the provider operations behind the feed, including the feed-pool
   `content-range` (so the 1,000-row cap stays visible) and an explicit
   **serial-vs-parallel** feature-chunk comparison, so the L1 fix can be re-verified on the
   new data plane.

```bash
# before cutover (managed baseline)
LABEL=managed-baseline N=24 node tests/performance/feedLatencyBaseline.mjs > managed.txt

# after cutover, unchanged, same vantage
LABEL=ovh-baseline     N=24 node tests/performance/feedLatencyBaseline.mjs > ovh.txt

diff managed.txt ovh.txt
```

**The comparison is only valid if the file is not edited between the two runs.** Do not
"improve" the endpoint list, sample count, or ordering in between.

Run it from the same machine both times. A cutover run from a different vantage measures the
vantage, not the cutover.

### What the OVH run should show if this report is right

| Measurement | Managed (this pass) | Expected after OVH | Meaning if it does not move |
|---|---:|---|---|
| `/me` p50 | 302 ms | modest improvement | control path was never the problem |
| Aesthetic feed **min** | **2,326 ms** | **must fall substantially** | if the floor stays ~2.3 s, the remaining cost is application composition, not the provider — proceed to L4–L9 |
| Aesthetic feed p95 | 5,001 ms | should tighten toward the floor | the variance is the provider's contribution |
| Ordinary Verse feed p50 | 1,301 ms | should fall | this is the pure fanout floor |
| Feature chunks serial vs parallel | 3,266 → 1,607 ms | ratio should persist | — |
| Verse-open wall | 4,210–8,590 ms | should drop below the 12 s risk band | — |

That table is the actual decision instrument: **the feed's minimum is the number to watch.**

---

## 20. Pre-Cutover Recommendation

**`PUSH_FIXES_THEN_CUTOVER`.**

1. **Push** the existing Codex commits (`1993f276`, `e94748ca`) together with this pass's
   commit. Push authority remains the operator's blocker — `Permission denied (publickey)`
   on this host, unchanged from the prior report and not a code failure.
2. **Confirm** Railway deploys that exact SHA, then rerun the prior report's closure
   sequence (Channel Hub containment census, headers-sent absence, worker requeue).
3. **Capture the managed baseline** with `feedLatencyBaseline.mjs` on the deployed
   post-fix SHA. This is important: the baseline in this report is against `c8a8a396`,
   which does **not** contain L1–L3.
4. **Cut over.**
5. **Rerun the benchmark unchanged** and diff.
6. **Then** decide on L4–L9 with a clean provider underneath, so structural work is not
   confused with transport gains.

**Why not (B), cut over on the Codex fixes only?** The comparison would be taken against a
request path that spends roughly half its feature-fetch time waiting on itself. OVH would be
credited with a serial-to-parallel win it did not produce, and the residual application floor
would be hidden exactly when it most needs to be visible.

**Why not (C), a larger optimisation first?** The remaining defects (L4–L9) are worth real
latency, but fixing them means restructuring how the feed and Post Focus acquire their post
pool and moving similarity into pgvector. That is the feed-architecture work the brief
prohibits, it is a poor thing to attempt under cutover pressure, and it is much safer to
undertake once the data plane is stable and measurable.

**Not recommended:** raising any further timeouts. The 1.5 s → 3 s emergency tuning was
correct and is holding; going further would mask the fanout rather than fix it, and the brief
warns against it directly.

---

## 21. Verdict

```
MIXED_LATENCY
```

Application request composition sets a hard floor the provider cannot explain — the Aesthetic
Feed never returned faster than 2,326 ms across 24 samples, on a pool query the database
executes in 35 ms, while the control path stayed under 500 ms throughout. Managed-provider
latency is a genuine and material amplifier, because ~13 sequential round trips and ~10.5 MB
per request sample that latency a dozen times over. Neither factor alone accounts for the
observed behaviour; the floor is logic and the variance is the provider.

```
PUSH_FIXES_THEN_CUTOVER
```

---

## 22. Evidence Index

| Evidence | Where |
|---|---|
| Deployed SHA, dependency health | `GET https://api.rorasocial.com/health` |
| Feed-pool RPC server-side cost (35 ms, 3,006 rows, 2.6 MB) | `EXPLAIN (ANALYZE, BUFFERS)` over `DATABASE_URL` |
| PostgREST 1,000-row cap | `content-range: 0-999/3006` with `Prefer: count=exact` |
| Corpus sizes (2,971 aesthetics vs 34 next-largest) | `rora_posts` group-by over `DATABASE_URL` |
| Embedding coverage; `txt_emb`-only = 0 | `verse_feed_post_features` aggregate |
| `get_unengaged_impression_counts` absent | `pg_proc` × `pg_namespace` catalogue query |
| Feature payload 3.84 MB vs 0.06 MB | live PostgREST projection comparison |
| Serial 3,266 ms vs parallel 1,607 ms | live 4-repetition A/B against managed Supabase |
| Vector CPU 78 / 104 ms per 1,000 rows | production helpers run over 1,000 real feature rows |
| Feed tail n=24; control n=24 | authenticated production sampling, 2 s spacing |
| `limit=60` vs `limit=30` equivalence | authenticated production sampling |
| Post Focus p50 3,826 ms; `relatedLimit` equivalence | authenticated production sampling |
| Ordinary-Verse control 1,301 ms on 4 posts | authenticated production sampling, verse 219 |
| Concurrent Verse-open 8,590 / 8,556 ms | authenticated production, 5 lanes in parallel, 3 rounds |
| 12,000 ms client timeout | `rora-frontend/src/axios.jsx` |
| Emergency cache 1 s / timeout 3 s / backoff 5 s | `moderationArch/emergencyMiddleware.js` |
| Supabase client `requestTimeoutMs: 10000` | `shared/supabaseAdmin.js` runtime output |
| Railway metrics unavailable for `rora` | `railway status` under `BUILD_RAILWAY_TOKEN` |
| Fix verification | `tests/feedLatencyAttribution.contract.mjs` (22 checks) |
| Reusable benchmark | `tests/performance/feedLatencyBaseline.mjs` |
| **Direct 12 s timeout exceedance (14,837 / 15,888 ms walls)** | standing benchmark, concurrent Verse-open section, `LABEL=managed-baseline N=6` |

### Reproduction

```bash
cd backend-logic
node tests/feedLatencyAttribution.contract.mjs            # 22 checks
LABEL=managed N=24 node tests/performance/feedLatencyBaseline.mjs
```

---

## Implementation Status

**Fixed locally, tested, NOT pushed, NOT deployed**
- L1 parallel feature chunks — `verseArch/verseService.js`
- L2 duplicate taste-profile read removed — `verseArch/verseService.js`
- L3 missing-RPC latch — `verseArch/verseModel.js`
- New contract — `tests/feedLatencyAttribution.contract.mjs`
- New benchmark — `tests/performance/feedLatencyBaseline.mjs`

**Reported, deliberately not fixed (out of the brief's narrow-fix scope)**
- L4–L7 full-corpus over-fetch in Post Focus and Explore
- L8 `txt_emb` in `select *` — would break text-only posts
- L9 similarity in Node rather than pgvector
- L10 latent blocking backfill writes in a read path
- L11 1,000-row cap hiding 66% of the corpus; dead `feedPoolLimit` config

**Not established**
- Railway CPU/memory/restart/pool metrics for `rora` — token scoped to the wrong project
- Per-stage server-side timings — would require deploying instrumentation
- Recommendation-control latency — route returned 404; not identified within scope

**Untouched by design**
- Pending Codex commits `1993f276`, `e94748ca`
- All indexes, schema, timeouts, environment variables, Cloudflare, bridges, DNS
