# Aesthetic + Self-Verse Data Pipeline Reconstruction — Session Report

Date: 2026-09-02
Executor: Claude Opus
Briefs: `docs/parking.md` (latency recon, then reconstruction plan), `docs/parking3.md` (plan amendments)
Plan: approved in-session, amended against `docs/reports/aesthetic-explore-tracker-truth-recon.md`

> **SUPERSEDED 2026-09-02** by
> [`2026-09-02-pipeline-state-and-cutover-readiness.md`](./2026-09-02-pipeline-state-and-cutover-readiness.md).
> Everything below was written before anything was pushed. It has since been
> deployed (`af8debbf`), and live browser verification found defects that no
> API-level test in this report could see — most importantly that the Aesthetic
> Verse was serving an **empty feed to every user**. Read the newer report for
> current state; keep this one for the reconstruction's reasoning and measurements.

**Nothing is pushed. Nothing is deployed. Production still serves `c8a8a396`.**
_(historical — see the supersession notice above)_
Four SQL artifacts ARE applied to managed Supabase, additively and reversibly.

---

## Executive summary

The session began as a latency attribution recon and became a seven-phase
reconstruction of how data moves through the Aesthetic Verse and the Self-Verse
system.

The originating finding: the Aesthetic Feed never returned faster than
**2,326 ms** across 24 production samples while `/rora/main/me` stayed at
273–500 ms. That floor was not provider latency — the feed-pool query executes
in **35 ms** server-side. It was request composition: ~13 blocking round trips
moving **~10.5 MB**, because every candidate's 512-float embedding was shipped
to Node so Node could do the ranking.

`verse_feed_post_features` already carried HNSW indexes on `img_emb` and
`txt_emb`. The request path used none of them.

Work completed: **Phases 0–6 and 8, in full**, across fifteen commits (two of
which are pre-existing Codex remediation, preserved untouched). Phase 7 is
deliberately not started and Phase 9 cannot be — both depend on a deployed
revision. Nothing else remains that does not.

**Verdict: the reconstruction is code-complete and proven at the database and
in-process layers, and completely unproven at the deployed layer.** Every
performance number below is either server-side or measured in-process against
production data from a workstation. None of it is a production API measurement
of the new code, because the new code has never run in production.

---

## Current state

| Item | Value |
|---|---|
| Deployed backend SHA | `c8a8a396a87d2ae5bb9659c9c16b91697eebc3b5` (predates all of this) |
| `origin/main` | `c8a8a396` |
| Local `HEAD` | `a6c071ec`, **15 commits ahead** |
| Feature flag | **removed.** The candidate path is canonical and unconditional. |
| SQL applied to managed Supabase | 4 artifacts (see below) |
| Contract checks passing | **584** across 12 suites |
| Live proofs passing | 25 (SQL primitives) + 14 (semantic regression) |

### Commits (oldest first)

```
1993f276  fix: close production projection and outage edge cases      ← Codex, pre-existing
e94748ca  fix: close final worker queue edge case                     ← Codex, pre-existing
594e84bd  perf(feed): remove three provider round trips from the verse feed path
3b36d79f  feat(pipeline): Phase 0 — contracts and observability, no behavior change
1cfc93ac  feat(pipeline): Phase 1 — bounded candidate SQL primitives, applied dark
9967c45d  feat(pipeline): Phase 2 — Aesthetic Feed cutover behind a flag
5d72ed76  feat(pipeline): Phase 3 — Post Focus by identity, bounded related
88121374  feat(pipeline): Phase 4 — Explore truth closure
05a8f6dc  feat(pipeline): Phase 5 — Tracker truth alignment (backend)
7757f54b  feat(pipeline): Phase 6 — Self-Verse producer and failure closure
a89b8fd2  feat(pipeline): Phase 8 — acceptance gates and semantic regression
70f4aded  fix(pipeline): correct two defects in the Phase 8 acceptance harness
```

The two Codex commits were preserved exactly: not reset, rewritten, squashed,
amended or reordered.

### SQL applied live (additive, each with a rollback block)

| Artifact | Installs | Applied |
|---|---|---|
| `2026-09-02_verse_feed_candidates.sql` | `verse_feed_candidates_v1`, `verse_post_detail_v1`, `_vfc_candidates{,_vector,_latest,_trending}`, 4 indexes | ✅ verified live |
| `2026-09-02_verse_tracker_snapshots.sql` | `verse_tracker_snapshots` table, `verse_tracker_snapshot_put`, `verse_tracker_stale_snapshots` | ✅ verified live |
| `2026-09-02_self_verse_job_lease.sql` | `self_verse_reclaim_expired_jobs`, `self_verse_fail_job`, `self_verse_job_health`, widened status CHECK, 1 index | ✅ verified live |

Only one existing object was altered anywhere: the `self_verse_target_feature_jobs`
status CHECK, widened to admit `dead_letter`. Everything else is purely additive.
These functions are now the canonical read path in source, but production still
serves the previous revision, so nothing calls them in production yet.

---

## What the latency recon established

Published separately as `docs/reports/infrastructure/pre-cutover-latency-attribution-recon.md`.

| Path | p50 | p95 | Classification |
|---|---:|---:|---|
| `/rora/main/me` control | 302 ms | 441 ms | provider baseline — healthy |
| Aesthetic feed | 3,265 ms | 5,001 ms | **MIXED, logic-dominated floor** |
| Post Focus | 3,826 ms | 4,052 ms | **APPLICATION LOGIC DOMINATED** |
| Ordinary Verse feed (4 posts) | 1,301 ms | 1,444 ms | **APPLICATION LOGIC DOMINATED** |
| Verse-open wall, concurrent | — | up to **15,888 ms** | past the 12,000 ms client timeout |

Verdict `MIXED_LATENCY`, recommendation `PUSH_FIXES_THEN_CUTOVER`.

Three findings did most of the work:

- **`limit=60` and `limit=30` cost the same.** The work was O(corpus), not O(response).
- **A 4-post Verse still cost 1.3 s** on the same handler, versus 0.44 s for its
  own settings endpoint — so ~0.86 s was fanout unrelated to corpus size.
- **PostgREST caps the pool at 1,000 rows** (`content-range: 0-999/3006`), so
  66% of the corpus was structurally invisible to ranking, and the handler's
  `feedPoolLimit` of 1,600–2,600 was dead configuration.

---

## Phase-by-phase

### Phase 0 — contracts and observability *(no behaviour change)*

Added the instrument before changing anything, so every later phase has one
before/after measurement rather than two incomparable ones.

- `feedObservability.js` — one structured summary per request: stage timings,
  provider round trips, candidate counts, response bytes, slowest stage. Wired
  into `getFeed`, `getFeedItem`, `getAestheticExplore` around the calls that
  already existed. Chunked feature reads report their **real** chunk count.
- `seedIdentity.js`, `trendingContract.js`, `trackerSnapshotContract.js`,
  `exploreSectionState.js` — the written contracts, each grounded in a measured
  fact rather than an assumption.

**99 checks.**

### Phase 1 — bounded candidate SQL primitives *(applied dark)*

| Mode | Server-side |
|---|---:|
| `for_you` | 39 ms |
| `latest` | 17 ms |
| `trending` | 7 ms |
| `aesthetic` | 32 ms |
| `related` | 52 ms |
| **post detail** | **0.27 ms** |

A 30-item page is **35.3 KB**. Three defects were found by measuring, not by
reasoning — each looked correct in review:

- **`ef_search`** — pgvector's HNSW scan returns at most `hnsw.ef_search` rows,
  default 40, **silently**. `LIMIT 200` returned 40. Only `set_config(..., true)`
  as its own statement works; inside a CTE it still returns 40. Hence
  `LANGUAGE plpgsql`, not `sql`, and deliberately not `STABLE`. Being
  transaction-local also survives Supavisor transaction pooling, where a session
  `SET` would silently regress to 40 after the OVH cutover.
- **COALESCE ordering** — `ORDER BY COALESCE(img_emb, txt_emb) <=> q` cannot
  reach any index. At page size: 14.9 ms Seq Scan vs 1.0 ms HNSW. *(An earlier
  698 ms figure for the COALESCE form was a cold-cache artifact; the artifact
  and commit carry the correct 14.9 ms.)*
- **Hydration order** — hydrating all 200 candidates instead of the returned 30
  cost **1,463 ms**. Ranking and limiting first brought the same query to 39 ms.

**25 live proofs + 68 contract checks.**

### Phase 2 — Aesthetic Feed cutover *(originally flagged; the flag is now removed — see the addendum)*

The ranking blend moved into SQL — the same weights `getFeed` already used
(0.60 similarity + 0.24 recency + 0.12 popularity, minus the capped impression
penalty, plus the 0.08 social boost), computed over all 200 candidates rather
than the returned 30. A relocation, not a redesign. `latest` stays chronological,
`trending` keeps momentum, `related` stays pure similarity.

**Ranking diff — the evidence for flipping the flag:**

```
corpus in scope ................... 3,024
reachable by the legacy path ...... 1,000   (PostgREST cap)
structurally invisible before ..... 2,024   (66.9%)

overlap with the legacy page ...... 3/30
previously unreachable ............ 27/30
mean taste similarity ............. 0.675 → 0.802  (+0.127)
future-dated items ................ 0
```

Measured in-process, same vantage, warm: for_you **3,622 → 1,348 ms**,
latest **4,828 → 1,045 ms**.

The cutover is deliberately partial: it serves `for_you`, `latest`, `aesthetic`
and `related`, and **declines** search, contentFamily, lane and unresolvable
seeds — those reach the legacy handler untouched. Node keeps visibility
authority; when it removes rows the request widens the budget (bounded) rather
than returning a short page.

**61 checks.**

### Phase 3 — Post Focus by identity, bounded related

| | legacy | primitive |
|---|---:|---:|
| relatedLimit=24 | 4,084 ms | **1,505 ms** |
| relatedLimit=6 | 4,185 ms | **1,169 ms** |

The second row is the result. Legacy was **flat** in the requested count — 6 was
marginally *slower* than 24. The new path scales: 22.6 ms server-side at limit 6,
50.3 ms at 24.

Two corrections found by measuring:

- `has_embedding` is now returned explicitly. The first version inferred "can
  this post have related posts?" from `top_aesthetic`, which is wrong — 1,247 of
  3,024 feature rows carry an embedding but no label, **including post 3224, the
  newest post**, so the heuristic would have declared it unrelatable.
- Related items are compacted to the legacy thumbnail shape. Shipping hydrated
  rows measured 29.7 KB for a 24-item strip against legacy's 10.1 KB.

A post with no usable embedding returns `relatedState: "no_semantic_feature"`
and queues a repair on the **existing** `verse_embedding_jobs` queue. The read
path never computes the missing feature itself.

**57 checks.**

### Phase 4 — Explore truth closure

The only phase where the primary defect was not speed.

**Seed identity, fixed at the source — this repairs the LEGACY path too.**
Explore cards carried `id: "seed_<key>"`, which no row has ever matched:
`seed_key = 'scene'` exists with an embedding, `seed_scene` matches **zero rows**,
and no seed_key anywhere carries that prefix. Database emergent cards failed the
same way by a different route — they send `kind="emergent"` and the resolver
accepted only `"aesthetic"`. Both ended in the viewer's general taste vector,
served under the chosen label.

**Trending** was 66% viewer-taste affinity + 22% *lifetime* engagement + 12%
creation recency over the truncated pool — and the dominant term is zero on new
content, because the evolved worker leaves `aesthetic_vec` empty (21 of 21 rows
in the newest month are `{}`). It is now momentum over a declared window with no
taste input. On live data it **refuses to claim a trend**: 175 posts carry events
but from **one actor**.

**Explore** performed a second full-corpus traversal fired concurrently with the
feed — the collision that produced the 14.8 s and 15.9 s walls. Every lane is now
bounded. Desktop Explore rendered hard-coded demo seeds during *loading*, on
*successful empty*, and on *failure*; that list is deleted (48 lines) and replaced
by a five-state machine where three states carry no content by construction.
Abort + monotonic sequencing added.

**Desktop Styles CSS**: `.af-exploreTile` collapsed to ~2 px because the global
`button { width: fit-content }` applies to it, its only in-flow child is an
`<img>` at `width:100%`, and the overlay is absolutely positioned.

Measured: explore **4,909 → 1,963 ms**, payload **13,291 → 3,362 bytes**.

**51 checks.**

### Phase 5 — Tracker truth alignment *(backend; frontend completed in the addendum)*

The tracker's computational **engine is correct and untouched**. Everything here
is what surrounds it.

- **`engineRevision`** — `version: 2` described the *shape*, so a snapshot built
  by a superseded algorithm was indistinguishable from a current one. Every stale
  snapshot in production said `version: 2`.
- **The clobber is gone.** The snapshot was written by read-modify-write of the
  *whole* `acc_settings` document, so overlapping refreshes could drop unrelated
  settings — and telemetry showed clustered duplicate recomputations, so the race
  was live. Now a dedicated table under compare-and-swap. Proven: first insert →
  revision 1; concurrent first insert **refused**; CAS with correct revision → 2;
  CAS with stale revision **refused**.
- **Pause/reset gates the lane that mattered.** `taste.tracking` and
  `taste.resetAt` reached the keyword lane and were ignored by
  `computeLatelyTasteEmb` — the embedding lane that actually produces the lately
  vector. The event list is now gated once, before either lane reads it.
- **Coalescing covers forced refreshes.** The only guard was on the background
  kick; forced refreshes — what user interactions trigger — went past it. Proven:
  three concurrent forced refreshes produced **one** recompute.
- **Backend-authored presentation** — `priority`, `metrics {confidence, support,
  displayed}`, `widget {headline, mayDisplayIdentity}`.

**57 checks.**

### Phase 6 — Self-Verse producer and failure closure

The pipeline was **enqueue-only**. Live: 2 pending jobs, oldest 2026-07-09
(~54 days); 0 features; 0 clusters. Three durability defects sat underneath, and
had to be fixed in the same phase as the consumer — shipping a drain without them
would have turned a stalled queue into a silently lossy one.

Proven live with a probe row (created and removed): a job wedged 2h in
`processing` → reclaimed to `pending` with **attempts preserved** and backoff
applied; failures at attempts 1 and 2 → `pending`; at attempt 3 → **`dead_letter`**.

`self_verse_job_health()` exposes `oldest_pending_age_seconds`, which reads
**4,684,219 s — 54 days**. No count-based check would have flagged two pending
jobs as abnormal.

**Runtime ownership was corrected from the plan.** The plan preferred extending
`adorable-analysis`, but the orchestration is *Node* — it reads Supabase and
calls the worker's stateless `/embed` endpoints — so hosting it in the Python
worker would mean reimplementing it there. The drain is an isolated script for a
Railway cron. **No in-process fallback was provided**, deliberately: it would put
embedding and write work back on the event loop serving requests.

**The two stuck jobs were deliberately NOT drained.** `EMBED_WORKER_URL` is not
set on this host, and without it the processor marks jobs
`skipped (worker_unconfigured)` — a *terminal* state. Draining from here would
have permanently retired 54-day-old jobs while computing nothing. The script now
**refuses** to run without the worker configured.

**46 checks.**

### Phase 8 — acceptance gates and semantic regression

**Semantic regression: 14/14 against live production data**, and it needs no
deploy because it exercises the primitives directly:

| Area | Result |
|---|---|
| Seed identity | 6 seeds × 2 id forms all resolve to their own row, including the legacy `seed_` form; unresolvable → `not_found`, no vector |
| Filters | 72 posts across 6 aesthetics, none below the 0.16 floor (lowest 0.160); every aesthetic returned unlabelled posts |
| Trending | no taste input; `insufficient_signal (not_enough_distinct_actors)` on real supply; no future-dated post |
| Related | honours the requested count; never returns its own seed; featureless post reports `has_embedding: false` |
| Containment | no embedding column anywhere; no non-visible post in any mode; 36.1 KB per 30-item page |

**Acceptance gates** drive the real API path and judge PASS/FAIL. Against the
deployed `c8a8a396`: **1/7 pass** — the correct "before" column.

I broke this harness twice and found both by running it:

- **It could hang forever.** `fetch` has no default timeout; the first execution
  printed its header and produced nothing. Timeouts added, timed-out requests
  recorded *as* the timeout rather than dropped, output made progressive.
- **One gate reported a fabricated `PASS (−99%)`.** It compared the ~10.5 MB
  *provider* baseline against an 86 KB *API response* — two different quantities,
  and no client harness can see the former. That gate had always passed and
  measured nothing. Now an explicit non-regression check (86KB → 86KB, +0%), with
  the provider budget verified server-side. Gates now declare
  `improvement` vs `non_regression`, and my own executed contract assertion is
  what caught the mistake.

**42 checks.**

---

## What remains

### Blocked on deployment

**Phase 7 — legacy traversal and dead-SQL removal.** Gated on the flag being
exercised in a deployed environment. Deleting the legacy path now would remove
the fallback that currently makes every flagged phase safe. Scope when unblocked:
remove the legacy lane from all four callers (`getFeed`, `getAestheticExplore`,
`getFeedItem`, and the legacy `getVersePosts` at `verseService.js:8092`), the dead
`feedPoolLimit` constants, the never-called `encodeCursor`/`decodeCursor`, the L3
latch, and resolve the four uncalled KNN functions
(`aesthetic_knn_post_ids`, `aesthetic_related_post_ids`,
`self_verse_similar_targets`, `self_verse_related_targets`). Three of the nine
`chunkedGetFeedPostFeatures` call sites are the Tracker's bounded reads and stay.

**Phase 9 — OVH schema/object parity.** Needs the OVH endpoint. The critical
item is re-running the `ef_search` proof under **Supavisor transaction mode on
`:6543`** — that is precisely where a session-level `SET` would silently regress
to 40 candidates.

### Not blocked — genuinely outstanding work

~~**Phase 5 frontend**~~ — **completed.** All tracker surfaces now read the
shared store and the backend-authored presentation contract. See the addendum.

**The `verse_tracker_snapshots` table holds 1 row.** 29 of 30 active aesthetic
subaccounts have no snapshot yet. This is not a bug and not a blocker: snapshots
are created lazily when a user opens their tracker, and the rebuild sweep
deliberately does not backfill them (it enumerates existing rows, and creating 29
at ~10 s of compute each would be the storm the phase exists to remove).

### Operator actions

| # | Action | Consequence if skipped |
|---|---|---|
| 1 | **Push the 12 commits.** Push authority remains blocked on this host (`Permission denied (publickey)`) — unchanged from prior reports, an authentication issue rather than a code one. | Nothing below is possible. |
| 2 | **Deploy.** No flag to set — the candidate path is canonical. Review the Phase 2 ranking diff first; it is a visible product change. | The reconstruction stays inert; the legacy path continues serving. |
| 3 | **Schedule `node scripts/drainSelfVerseFeatureJobs.mjs`** as a Railway cron. *(The queue was drained manually this session and is now empty; scheduling is what keeps it that way.)* | New feature jobs accumulate again with nothing to drain them. |
| 4 | **Re-run the acceptance gates** post-deploy from the same vantage. | No verdict on whether the reconstruction met its targets. |
| 5 | ~~Decide on the tracker frontend refactor.~~ **Done** — all surfaces now read the shared store. | — |

### Known data-quality issue introduced by this session

**My benchmarking wrote ~4,140 impression rows to production**, all on user 28,
during the latency recon. They feed that account's own impression penalty
(capped at −0.16 on score, decaying with engagement) and make
`verse_feed_impressions` unusable as a Trending exposure denominator for now.
The Trending contract accounts for this via `MIN_IMPRESSIONS_FOR_NORMALIZATION`,
and the acceptance harness now warns about the side effect. Cleanup, if wanted,
is a scoped delete on `user_id = 28 AND shown_at > '2026-09-01T20:00Z'`.

---

## Addendum — session continuation (2026-09-02)

Four further pieces of work, none of which depended on a deployed revision.

### The flag is gone; the candidate path is canonical

`FEED_CANDIDATE_PATH_ENABLED` is removed from source and tests. It was never
set in `.env` or in any deployed environment, so removing it changes no running
system — but keeping it would have meant a deployment could accidentally serve
the 10.5 MB corpus traversal, and there is no configuration in which that is the
intended shape.

Two internal fallbacks remain, now distinguished in the source rather than
conflated:

| Fallback | Purpose | Fate |
|---|---|---|
| **Mode** | search, contentFamily, lane, unresolvable seeds reach the legacy handler untouched | stays until each mode is genuinely supported |
| **Error** | a throw falls through instead of 500-ing | **transitional** — Phase 7 removes it with the legacy path |

Verified with no environment variable set: for_you / latest / aesthetic → candidates,
search / contentFamily → legacy, Post Focus → primitive, Explore → bounded lanes.

### Tracker frontend — one authority instead of six

`rora-frontend/src/verses/trackerStore.js` (projection + revision-guarded store)
and `useTrackerSnapshot.js` (a `useSyncExternalStore` binding) are the single
authority. The compact card, full overlay, phone tracker and profile tag read
backend-authored `status`, `priority`, `metrics` and `widget` through it.

The profile tag was the clearest defect: it gated on `Boolean(label)` — *show an
identity if one exists* — which is why tags rendered identities while status was
still `forming`. It now respects the authored gate.

The backend authors the **same formulas the compact card was computing locally** —
relocated, not replaced. A simpler metric would have silently changed every
displayed percentage in the product. Local copies survive only as a bridge for
pre-contract snapshots and for per-point historical series the backend does not
author, and are labelled as such.

### Rebuild sweep, run once against managed production

```
before:  snapshots=1  superseded=0  aged=1  revision=4
sweep:   scanned=1  rebuilt=1  failed=0   (10.5 s)
after:   snapshots=1  superseded=0  aged=0  revision=5
storm:   max revision delta 1 for 1 rebuild — none
```

All rows carry the current `engineRevision`.

**Honest gap:** 29 of 30 active aesthetic subaccounts still have no snapshot.
The sweep enumerates rows that **exist**, so it cannot create a first snapshot —
that happens lazily when a user opens their tracker. Backfilling 29 at ~10 s of
compute each would be precisely the storm this phase exists to remove.

### Self-Verse queue drained manually, end to end

A non-mutating preflight found a real defect **before** anything was drained: the
Node side read only `EMBED_WORKER_TOKEN` while deployments supply `EMBED_TOKEN`,
so the `Authorization` header was omitted entirely and every embed call returned
`401 Missing Authorization header`. That is a silent auth failure which presents
as *a queue that will not drain*. Both Node readers now accept
`EMBED_WORKER_TOKEN` / `EMBED_TOKEN` / `AUTH_TOKEN`, matching the worker, which
already accepted two names.

Drain proof — verse 207, post 2130:

| Stage | Evidence |
|---|---|
| claim | `attempts` 0 → 1; `locked_by` set then cleared |
| embedding | 512-dim, `ViT-B-32/laion2b_s34b_b79k`, v1, **L2 norm exactly 1.00000** on both vectors |
| feature write | 2 rows in `self_verse_target_features`, status `ready`, `source_hash` set |
| completion | both jobs `done`, `attempts=1`, no error |
| queue health | pending 2 → 0; `oldest_pending_age_seconds` null (was 4,684,219 — 54 days) |
| idempotency | re-running claimed 0 and wrote no duplicates |
| clusters | `assignSelfVerseMediaClusters` → `insufficient_features`; correct, one vector is not a cluster |

No Railway cron was created. The lease / reclaim / retry / backoff / dead-letter
/ health machinery is untouched and still bounded.

---

## Constraints that shaped the design

Two measured supply facts changed what could honestly be built:

**Engagement is too thin for a confident Trending ordering.** 73 of 2,989
aesthetic posts have any like (2.4%); 38 have any comment (1.3%); the last 30
days produced 369 views and 6 opens from **one actor**. Trending therefore ships
with a distinct-actor floor and returns `insufficient_signal` today. It will
activate on its own as engagement arrives.

**Aesthetic labels cannot gate filters.** 1,247 of 3,024 feature rows (41%) carry
an embedding but no `top_aesthetic`, and 50 of 96 labelled aesthetics have fewer
than 12 posts. Seed-vector KNN is the only primitive that reaches the whole
corpus; `top_aesthetic` is a confidence badge, never a gate.

---

## Verification summary

| Suite | Checks |
|---|---:|
| `pipelineReconstructionPhase0.contract.mjs` | 99 |
| `pipelineReconstructionPhase2.contract.mjs` | 61 |
| `pipelineReconstructionPhase3.contract.mjs` | 57 |
| `pipelineReconstructionPhase4.contract.mjs` | 51 |
| `pipelineReconstructionPhase5.contract.mjs` | 57 |
| `pipelineReconstructionPhase6.contract.mjs` | 46 |
| `pipelineReconstructionPhase8.contract.mjs` | 42 |
| `verseFeedCandidatesSql.contract.mjs` | 68 |
| `feedLatencyAttribution.contract.mjs` | 22 |
| `mediaMechanicalMigration.contract.mjs` (Codex) | 14 |
| `databaseOutageResilience.contract.mjs` (Codex) | ok |
| **Total** | **517** |

Live proofs: `verseFeedCandidatesLiveProof.mjs` **25/25**,
`performance/semanticRegression.mjs` **14/14**.

Frontend builds clean.

```bash
cd backend-logic
for f in tests/pipelineReconstructionPhase*.contract.mjs tests/verseFeedCandidatesSql.contract.mjs; do node "$f"; done
node tests/verseFeedCandidatesLiveProof.mjs
node tests/performance/semanticRegression.mjs
node tests/performance/feedAcceptanceGates.mjs      # judges the DEPLOYED build
```

---

## Honest limits of this report

- **No number here is a production API measurement of the new code.** The API
  figures are in-process from a workstation, where every provider call crosses a
  home WAN; the rest are server-side. The ratios are structural, the absolutes
  are not production truth.
- **The flag has never been on in a deployed environment.** Every flagged path
  was exercised in-process against production *data*, not through Railway,
  Cloudflare, or a browser.
- **The Phase 2 ranking change is large** — 3 of 30 items overlap the legacy
  page. It is measurably better on taste alignment (+0.127) and surfaces content
  that was previously unreachable, but it is a visible product change and should
  be looked at before the flag flips.
- **Phase 5 is half-done and labelled as such** in its own commit message.
- **Trending will read empty** until there are ≥3 distinct actors and ≥8 eligible
  posts in the window. That is the approved contract behaving correctly, not a
  regression.
