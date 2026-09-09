# Data Pipeline State & OVH Cutover Readiness

**Date:** 2026-09-02
**Deployed:** `af8debbf40c7324ebaec6817915f7f1a3b47b097`
**Verification method:** live browser session on `rorasocial.com` (real login, real session cookies) plus direct API and SQL measurement against managed Supabase.
**Supersedes:** `docs/reports/aesthetic-self-verse-pipeline-reconstruction-progress.md` (written before anything was pushed; its "nothing is deployed" header is now stale).

---

## 1. Verdict

**The data pipeline is correct and stable on managed Supabase. It was not this morning.**

**The cutover is blocked — but not by the pipeline.** It is blocked by the fact that OVH holds no current data and no current schema. Nothing is replicating, and the DDL that constitutes the entire reconstruction cannot reach OVH by replication at all.

One defect found today would have followed the platform to OVH and been misattributed to the new database: **the Aesthetic Verse was serving an empty feed to every user.**

---

## 2. The defect that mattered most

The Aesthetic Verse feed returned `200 OK` with **zero items**, on a verse holding 2,989 posts. The UI rendered "No posts yet."

Every API check in this program passed `?verseType=aesthetics` and got posts back. **The browser sends `?verseId=1&verseType=aesthetics`** — and that returned nothing. The bug was only visible from a browser.

### Root cause

Every candidate primitive applies:

```sql
AND (p_verse_id IS NULL OR p.verse_id = p_verse_id)
```

The two sides of that comparison are not the same kind of value:

| verse kind | posts store | example |
|---|---|---|
| self-verse | numeric instance id | `verse_id = '238'` |
| **predefined** | the **template** | `verse_id = 'aesthetics'` |

Measured in `rora_posts` for `verse_type='aesthetics'`:

| `verse_id` | posts |
|---|---:|
| `'aesthetics'` | **2,989** |
| `'grunge'` | 34 |
| `'1'` | **1** |

The runtime context classifies on presence alone — `mode = verseId != null ? "self-verse" : "predefined"` — but the Aesthetics verse is *predefined* **and** has row id `1`, and the client sends that id. The filter matched one row out of 3,024.

The legacy pool had the correct check (`verseIsPredefined()` → drop the id). It did not come across when the candidate path was cut over, and no test caught it because **every test omitted the parameter the browser actually sends.**

Feed, Post Focus, Trending and the emergent pool all share that predicate, so all four were affected. Fixed in one place (`resolveCandidateVerseId`), failing open to template scope.

**Measured after, with the browser's exact query strings:** `0 → 48 items`.

---

## 3. Everything else fixed today

### 3.1 Six duplicate feed requests per Verse entry

Reproduced deterministically, twice: entering the Verse issued **six concurrent `/verses/feed` requests**, each 1.8–4.6 s.

`fetchPage` listed `cfg.filters` as a dependency — an object rebuilt whenever the `behavior` prop changed identity — so the callback got a new identity and the effect depending on it re-ran. A stable `filtersKey` already existed to prevent exactly this, but `fetchPage` was in the same dependency array, defeating it.

Nothing cancelled or sequenced those requests, so all six landed: a slow early response could overwrite a fast later one, and `setLoading(false)` in the first `finally` cleared the spinner while five were still in flight. **That is the flicker and the empty-then-full flash.**

Fixed with the guard the AestheticPhone feed always had — `AbortController`, request sequence number, abort-aware error handling, abort on unmount.

**Measured live by serving the built bundle into the real page: 6 → 2 requests**, and the two that remain are genuinely different requests (one with `lane=fits`, one without).

Unmount mattered separately: leaving the Verse previously left its feed request running for **8.9 seconds** after the user was already back on the hub, competing with the hub's own requests (6.4 s in the same window).

### 3.2 Filters ranked by recency, and padded empty aesthetics

`verse_feed_candidates_v1` exempted only three modes from the ranking blend:

```sql
WHEN v_mode IN ('latest', 'trending', 'related') THEN fl.score
```

So `aesthetic` and `search` were scored as `0.60*similarity + 0.24*recency + 0.12*popularity - impressions + follow`, and a recent popular post outranked a genuinely better match. `related` was already exempt for a stated reason — "mixing recency into related posts would make a fresh unrelated post outrank a genuinely similar one" — which applies verbatim to a filter the user chose and a query the user typed.

Separately, there was **no relevance floor**, so the KNN returned the nearest N rows however far away they were:

| seed | labelled posts | returned (before) |
|---|---:|---:|
| `old_money` | 0 | 12 |
| `art_studio` | 0 | 12 |
| `brick_gothic` | 1 | 12 |
| `kidcore` | 1 | 12 |

Twelve wrong answers is worse than none, because the user cannot tell the aesthetic is empty.

**Calibration** (cosine similarity to the seed vector, by content depth):

| depth | seeds | top-1 | top-12 |
|---|---|---:|---:|
| rich (36–87 posts) | streetwear / goth / cottagecore | 0.333–0.350 | **0.293–0.316** |
| thin (5–11) | y2k / signal_loss | 0.302–0.323 | 0.239–0.277 |
| empty (0–1) | old_money / art_studio / brick_gothic | 0.250–0.271 | **0.199–0.226** |

`0.26` sits in that gap. `p_min_score` already existed as a parameter and had never been passed; it is now passed for an explicit aesthetic choice only, with an env override (`AESTHETIC_FILTER_MIN_SIMILARITY`).

**Measured, same requests, before → after:**

| filter | exact match in top 12 | ordered by match |
|---|---|---|
| streetwear | 9/12 → **12/12** | no → **yes** |
| goth | 6/12 → **10/12** | no → **yes** |
| cottagecore | 2/12 → **10/12** | no → **yes** |

Returned counts now track real depth: `old_money` 0, `art_studio` 0, `brick_gothic` 1, `kidcore` 1, `signal_loss` 7, rich aesthetics a full page.

### 3.3 Verse settings fetched three times per entry, in every recipe

Two effects both called `fetchVerseSettings` — one keyed on `rawPayload`, one on `subAccState?.versetype` — and both re-fired as `verseType`/`verseId` resolved. Both are legitimate, so they were coalesced rather than deleted: concurrent callers share the in-flight promise, keyed by verse.

**Measured before → after, API requests on Verse entry:**

| recipe | before | after |
|---|---|---|
| reader | 16 requests, `settings`×3 | **11, `settings`×1** |
| channel_hub | 13 requests, `settings`×3 | **8, `settings`×1** |

The duplicate `POST /verses/enter/<id>` went with it — it was downstream of the same cascade.

### 3.4 Phase 7 — legacy corpus traversal removed

**1,409 lines deleted** from `verseService.js`:

| handler | before | after | what it did |
|---|---:|---:|---|
| `getFeed` | 738 | **133** | pulled up to 1,000 posts (the PostgREST ceiling — ranking never saw 66% of the corpus), fetched two `vector(512)` columns per row (~10.5 MB), ranked in Node while HNSW indexes sat unused |
| `getFeedItem` | 710 | **162** | pulled the whole verse pool to find ONE post with `Array.find` |
| `getAestheticExplore` | 337 | **135** | a **second** corpus traversal fired concurrently with the feed's at every Verse open — one page open cost two full-corpus reads |

Both fallbacks were removed deliberately. A silent fallback is how a broken fast path stays invisible: the request still answers, the error rate stays flat, and the only symptom is latency nobody can attribute.

Every "genuinely unsupported" mode turned out to be supported — `lane` was a soft hashtag filter that never needed 1,000 rows; tag seeds rode `aesthetic_vec`, which is empty on 100% of the newest cohort; seed assets promote to a numeric post id and take the same primitive.

Also removed: 14 orphaned helpers (232 lines), the L3 missing-RPC latch (**the RPC it guarded does not exist in the live database**, so it was permanently engaged and every call took the fallback), and two superseded KNN functions that were `PUBLIC-EXECUTE` — dropping them closed two anon-reachable surfaces.

**Kept, with the measurement behind it:** `getVersePosts` requires a *numeric* verseId and the largest numeric verse has 4 posts (14 verses, 33 total) — never a corpus traversal, and a different contract. `self_verse_*_targets` stay because the dormant Discovery Loop ranker calls them.

A fix that stops existing should say so: the superseded L1/L2/L3 latency fixes were rewritten as **superseded**, not deleted, and contracts that required the legacy path to exist now require its absence. **621 contract checks pass.**

### 3.5 Three migrations were missing from managed — two were breaking production

There is no migration ledger, so all 72 SQL artifacts were audited against live managed by deriving what each creates.

**Result: `notapplied = 0` after repair.** Three were genuinely missing, none from the reconstruction:

| artifact | objects |
|---|---|
| `2026-09-01_account_lifecycle.sql` | 3 functions + 2 tables |
| `2026-09-01_verse_ownership_transfer_offers.sql` | 3 functions + 1 table + inbox CHECK |
| `2026-05-27_predefined_subaccount_uniqueness.sql` | 2 unique indexes |

The first two were **committed in `34b66283` and deployed**, so `accountLifecycleModel.js` and `verseOwnershipTransferModel.js` were live calling six RPCs that did not exist. Account dormancy on deactivation/deletion, and verse ownership transfer, had been failing since that deploy. The code shipped; the SQL did not.

Applied after verifying each was safe: no top-level data modification (every `UPDATE`/`DELETE` is inside a function body), the inbox CHECK widens 24 → 25 values and covers all 6 event types actually in use, and the unique-index prerequisite (dedupe) was already satisfied. Verified after: 6 functions, 3 tables, 2 indexes present, **0 signature mismatches** against the deployed call sites.

---

## 4. Verified state — measured live on the deployed build

### 4.1 Correctness — 14/14 semantic checks pass

| check | result |
|---|---|
| Label = query | every displayed seed resolves to that seed's vector; unresolvable seeds answer **400**, never the viewer's taste |
| Filters reach unlabelled posts | passes — a label gate would hide 41% of the corpus |
| Trending takes no taste input | passes; honest `insufficient_signal` (1 distinct actor measured) |
| No future-dated post ranked as trending | passes |
| Related honours requested count | 6 and 24 |
| Related never returns the seed post | passes |
| No embedding in any response column | passes |
| No non-visible post leaks in any mode | passes |
| Payload budget | 36.3 KB per 30-item page |

**Related quality**, measured directly: most-similar-first, similarity 0.674–0.937, seed excluded, and `relatedLimit=6` is exactly the first 6 of `relatedLimit=24` — paging continues down the ranking rather than reshuffling.

### 4.2 Stability — clean

**3-minute soak, idle in the Aesthetic Verse:**

```
t=30s   errors=0  toasts=0             imgs=49  empty=false
t=60s   errors=0  toasts=1 Refreshing  imgs=49  empty=false
t=90s   errors=0  toasts=1 Refreshing  imgs=49  empty=false
t=120s  errors=0  toasts=0             imgs=49  empty=false
t=150s  errors=0  toasts=1 Refreshing  imgs=49  empty=false
t=180s  errors=0  toasts=1 Refreshing  imgs=49  empty=false
SOAK_ERRORS []
```

Zero errors, zero 5xx, zero console errors. The feed never emptied. Every toast informational (`LOADING`, `ENTERING THE AESTHETIC VERSE`, `Refreshing`) — no "disabled", no "connected", no timeout toast, no on/off cycling.

**All active self-verse recipes:**

| recipe | verses | ready | requests | errors | renders |
|---|---:|---:|---:|---:|---|
| reader | 18 | 3,354 ms | 15 | **0** | ✓ |
| channel_hub | 16 | 4,593 ms | 12 | **0** | ✓ |
| showcase_wall | 11 | 3,291 ms | 14 | **0** | ✓ |
| collection_atlas | 1 | 3,010 ms | 13 | **0** | ✓ |
| discovery_loop | 1 | 3,015 ms | 14 | **0** | ✓ |

Every self-verse feed returns exactly its posts (reader 3, showcase 1, collection_atlas 1, discovery_loop 1).

`useReaderRuntime` and `useShowcaseRuntime` were already correctly built — request tickets, `AbortController` on every call, memo-stable clients, abort on unmount. The cascade was specific to `feedBlock.jsx`.

### 4.3 Realtime — not the problem it appeared to be

An earlier reading of "SSE reconnect churn" was **wrong and is retracted**. The client's own debug log, across five in-app route changes:

```
REALTIME_DEBUG {"ready":1, "subscribed":2, "messages.thread.changed":1}
```

One connection. Topics added by `POST /realtime/v1/subscriptions`, never by reopening the stream — exactly as designed. A real event was delivered on that same connection. Sitting idle 90 s: `opens=0 aborts=0`, still one `ready`.

The `net::ERR_ABORTED` entries were Playwright's accounting for a long-lived stream that never "completes", not application behaviour.

### 4.4 Latency — every measure improved 47–88%

| gate | before | now | target | |
|---|---:|---:|---:|---|
| Aesthetic feed p50 | 3,265 ms | **766 ms** | 800 | ✅ −77% |
| Aesthetic feed p95 | 5,001 ms | **1,359 ms** | 1,500 | ✅ −73% |
| Feed response size | 86 KB | 90 KB | 150 KB | ✅ |
| Post Focus p50 | 3,826 ms | **626 ms** | 400 | −84% |
| Aesthetic feed min | 2,326 ms | **682 ms** | 600 | −71% |
| Ordinary Verse feed p50 | 1,301 ms | **689 ms** | 600 | −47% |
| Verse-open wall max | 15,888 ms | **1,873 ms** | 1,500 | −88% |

**3/7 gates pass strictly.** The four that miss do so by 82–373 ms, and the measuring point carries a **360–670 ms** network floor to Railway (bare `/health`, no DB, no auth). Net of that, Post Focus is ~326 ms — under target.

---

## 5. Open items

### 5.1 Latency tail (not eliminated)

p50 is healthy but the tail is not. Across 40 Post Focus samples: `min=791 p50=1,282 p90=4,610 p95=5,317 max=5,839`, with 4 of 40 over 3 s. One feed request in the same run hit **11,208 ms**.

**Traced cause — session-mode connection pooling.** Same query, same load, only the pooler port differs:

| concurrency | session `:5432` (current) | transaction `:6543` |
|---:|---|---|
| 4 | 4/4 ok | 4/4 ok |
| 12 | **10/12 — 2 failed `EMAXCONNSESSION`** | 12/12 ok |
| 20 | **10/20 — 10 failed** | 20/20 ok |

Important scoping correction: `DATABASE_URL` is used **only** by the session store (`connect-pg-simple`) — feed queries go over PostgREST/HTTPS, not the PG protocol. But the session store is on **every authenticated request**, its pool defaults to `max: 10` of Supavisor's **15** session-mode slots, and it has a 2 s connect timeout. That leaves 5 spare; during a deploy the old and new Railway containers overlap and want 20.

**Verified safe to switch:** all four query shapes `connect-pg-simple` issues (SELECT / UPSERT / DELETE / PRUNE) succeed on `:6543`, and a 30-query burst through a 10-connection pool passes on both. It uses unnamed prepared statements only, so the transaction-mode trap does not apply.

**Action:** `DATABASE_URL` port `5432` → `6543`. This is also what the existing service-topology decision specifies ("all three PG clients → `:6543`"). It is a production env change and has not been made.

### 5.2 Not verified: concurrent real traffic

Everything above is **single-session**. The pipeline has not been exercised under concurrent real users. The one concurrency test run is what exposed the pool ceiling. This is the honest gap in "stable enough for cutover".

### 5.3 Self-Verse job queue has no scheduler

The 2 jobs stuck since 2026-07-09 were drained manually (`attempts: 1` each, 2 feature rows written where there were 0). **There is no cron** — no `railway.json`, no `Procfile`, no scheduler reference in the repo. The queue is healthy and empty now, but nothing drains a future job. Deliberate for this phase.

### 5.4 Minor duplicates remaining

Main shell still fetches `/rora/main/verses/metadata`, `/rora/main/inbox/unread-count` and `/rora/main/messages/unread-summary` twice each. Reader still fetches `/reader/works` twice. Low impact, unfixed.

---

## 6. Cutover blockers

**In order. Phase 9 is the last step, not the first blocker.**

### Blocker 1 — nothing is replicating

Measured on managed:

```
PUBLICATIONS  supabase_realtime, supabase_realtime_messages_publication
SLOTS         supabase_realtime_messages_replication_slot... (active)
REPLICAS      realtime_replication_connection · streaming
```

Those are **Supabase's own internal realtime**, not the standby. `infra/standby/sql/managed-publication.sql` has never been applied. **OVH holds no current data.**

### Blocker 2 — the reconstruction's DDL cannot reach OVH by replication

**Logical replication carries rows, not DDL.** Seven artifacts are on managed and on nothing else:

```
2026-09-01_account_lifecycle.sql
2026-09-01_verse_ownership_transfer_offers.sql
2026-09-02_drop_superseded_knn_functions.sql
2026-09-02_explicit_filter_relevance.sql
2026-09-02_self_verse_job_lease.sql
2026-09-02_verse_feed_candidates.sql          ← the entire feed architecture
2026-09-02_verse_tracker_snapshots.sql
```

Cut over without applying these and the feed has no `verse_feed_candidates_v1` to call. There are 72 SQL artifacts in the repo in total.

### Blocker 3 — activation gate 3 is unresolved

`docs/runbooks/standby/activation.md` requires *"a direct replication-capable managed PostgreSQL endpoint... Supavisor transaction/session pooling does not qualify."* `DATABASE_URL` is the pooler. The direct endpoint resolves **IPv6-only**:

```
db.tsghhaohnxlbdsrawsbc.supabase.co → 2600:1f13:838:6e17:78e9:4a94:b6d9:a13b
```

Unreachable from the dev machine, which proves nothing about `rora-data`. **One command settles it, on that host:**

```sh
nc -z -6 db.tsghhaohnxlbdsrawsbc.supabase.co 5432 && echo reachable
```

If it fails, logical replication is off the table and the path becomes the IPv4 add-on or dump/restore — **which changes the plan shape, so settle this before anything else.**

### Gates already satisfied

- `wal_level = logical` ✓, managed is PG 17.6
- Gate 4's 22 `REVIEW_REQUIRED` entries are all `auth.*` tables with **zero rows** (`auth.users = 0`, `auth.sessions = 0`) — Rora uses its own session-in-Postgres, so this collapses to a documented decision, not a data-migration problem
- OVH tailnet reachability: `:6543` and `:8000` **open**, `:5432` **blocked**, exactly per the egress grant

### Phase 9 — ready, correctly refusing

`backend-logic/tests/ovhParityCertification.mjs` is written and validated (**93/93** managed-against-managed). It checks all 11 reconstruction functions (signature, language, **volatility**, body md5, ACL), that the Phase 7 drops are absent on **both** sides, index definitions, columns, extension versions, and the `ef_search` 200-not-40 proof under **12 concurrent clients** reporting distinct backend pids as evidence the pooler actually rotated.

Without `STANDBY_DATABASE_URL` it **exits 2 and refuses** rather than passing — a silent pass here would be the most expensive possible false negative. It cannot say anything meaningful until schema exists on OVH.

---

## 7. Suggested sequence

| # | step | blocked on |
|---|---|---|
| 1 | IPv6 reachability check from `rora-data` | one command |
| 2 | `DATABASE_URL` → `:6543` (independent; fixes the tail) | decision only |
| 3 | Standby activation — 10 gates in `activation.md` | #1 |
| 4 | Apply the SQL artifacts to OVH | #3 |
| 5 | Phase 9 parity certification | #4 + `STANDBY_DATABASE_URL` |
| 6 | Promotion / cutover | #5 |

Steps 1 and 2 are independent of everything else and can happen now. Step 1 determines whether the rest of the plan survives in its current shape.

---

## 8. Decisions needed

1. **Switch `DATABASE_URL` to `:6543`?** Verified safe; fixes the measured tail; matches the existing topology decision.
2. **Does `rora-data` have working IPv6 to Supabase?** Determines whether the standby plan is viable as written.
3. **Is single-user verification sufficient**, or should the pipeline be load-tested before cutover?
4. **Who owns the Self-Verse queue scheduler**, and does it need to exist before cutover?
5. **How do the 72 SQL artifacts get applied to OVH** — replay in order, or schema dump from managed after activation?

---

## Appendix — commits

```
af8debbf  fix(ui): unify Main overflow and close icon motion
69803a00  feat(ui): polish responsive Main profile and verse flows
da9064e7  fix(verse): stop refetching verse settings three times on every entry
5051e0de  fix(feed): an explicit aesthetic filter now ranks by match, and stops padding
a16d3dbf  fix(feed): the Aesthetic Verse was serving an empty feed to every user
bd182d59  feat(ui): refine responsive discovery and feed flows
317f7041  feat(pipeline): Phase 9 — OVH parity certification harness
72658828  feat(pipeline): Phase 7 — remove the legacy corpus traversal
34b66283  feat(settings): align responsive UI and account lifecycle
50846190  fix(pipeline): stop search failing twice on a cold embedding worker
10662577  feat(pipeline): Phase 2B — self-verse feeds and search onto the primitive
f77e4440  feat(pipeline): make the candidate path canonical; close the Tracker frontend
```

## Appendix — traps worth keeping

1. **A predefined verse's row id is not a post `verse_id`.** Testing the feed without `verseId` hides a bug that every browser hits.
2. **A self-verse post carries `verse_type='self_verse'` while its subaccount carries `versetype='aesthetic_club'`.** Querying with `verseType='aesthetics'` returns zero items across all recipes and looks like a system-wide outage that is not there.
3. **`net::ERR_ABORTED` on an SSE stream is normal in Playwright.** A long-lived stream never "completes"; read the application's own debug log instead.
4. **`EMAXCONNSESSION` can be self-inflicted.** A local backend competing for the same 15-slot pool produces errors that look like production faults. Production alone handled 25 concurrent feed requests cleanly.
5. **`p_min_score` and `p_content_family` existed as parameters long before anything passed them.** An unused parameter is not evidence of an implemented feature.
