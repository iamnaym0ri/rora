# Post-Cutover Closeout and Certification

**Date:** 2026-09-03
**Follows:** [`bridge-repair-and-production-ovh-cutover.md`](./bridge-repair-and-production-ovh-cutover.md)
**Scope:** the five closeout steps, plus a CDN / pipeline-stability / managed-vs-OVH comparison.

**Verdict:** `CLOSEOUT_GREEN` · no blocking action remains; two operator-held items noted in §8.

---

## 1. Executive summary

Production runs on OVH and is healthy: **30/30** HTTP 200 with p50 **299 ms**,
p95 393 ms. The old WSL data plane is stopped and marked retired. Every
candidate identity is gone from the tailnet policy. A verified recovery baseline
exists on the OVH host.

Two things were found that the cutover itself did not surface:

1. **A 2.5× latency regression on the hot feed path**, caused by PostgreSQL
   switching to a generic plan on the sixth execution of the candidate function.
   Fixed and measured (§6). This was *not* an OVH fault — it would have appeared
   on managed too, and the first cross-plane comparison mis-read it as one.
2. **The local `backend-logic/.env` pointed at managed Supabase** while
   production ran on OVH. Now switched, which also required granting the
   workstation the data ports it had never had (§7).

Tailscale refused to untag the retired node over the API; the operator
re-authenticated it interactively, so `tag:rora-data-host` now has exactly one
holder and no temporary policy entries remain (§8).

---

## 2. Tailnet — candidate identities retired

Every rule referencing `tag:rora-data-candidate` or
`tag:rora-backend-candidate-egress` pointed at a tag **no device held**, verified
against the device list before removal.

Removed: 2 tagOwners, 5 grants, 2 ssh rules, 4 test assertions — **73 code lines,
zero added**. The steady state is now the single line it was always meant to be:

```
tag:rora-backend-egress  ->  tag:rora-data-host  :  tcp:8000, tcp:6543
```

Also corrected: the 2026-09-03 operator-SSH grant had landed *inside* the
Railway-egress comment block, leaving that header describing a rule it does not
cover. Split into its own section.

Applied at HTTP 200 — the API runs the policy's own tests and refuses the file
if any disagree, so acceptance is itself the proof. Verified after: production
`/health` 200 ×4 through both bridges, tailnet SSH to OVH OK.

`infra/tailnet/policy.hujson` is now **byte-identical to the live policy**. It had
drifted through console-side edits; the pre-cleanup state is preserved as
`policy.before-candidate-retirement.hujson`.

Commit `72c7130e`.

---

## 3. Recovery baseline — verified

`/home/ubuntu/rora-backups/ovh-post-cutover-20260903T221207Z` (31 MB)

```
sha256sum -c SHA256SUMS
  ovh-post-cutover.dump: OK
  storage-census.csv: OK

pg_restore -l   exit=0
  TOC entries 3261 · TABLE DATA 246 · INDEX 498 · FUNCTION 538 · ACL 690
```

Checksums pass and the dump's table of contents is readable, which is the
cheapest real proof that it is restorable rather than merely present.

The earlier `ovh-pre-final-refresh-20260903T185333Z` (27 MB) is untouched, as
required.

> A first attempt read 0 TOC entries. That was the measurement, not the backup:
> piping a custom-format dump through `/dev/stdin` gives `pg_restore` a
> non-seekable stream. Re-read from a real path it is intact.

**Not done:** a provider-level OVH snapshot. That needs OVH console credentials
this session does not hold.

---

## 4. Old WSL data plane — retired

This machine (`rora-data`, `100.101.215.2`) *was* the old data plane. Before
touching it:

| check | result |
|---|---|
| Railway services referencing it | **0 of 9** — all checked for `rora-data.tail3e8e6b`, `100.101.215.2`, `data.rorasocial.com` |
| External DB connections | **0** — every connection was the stack's own containers |
| Gateway requests in the prior hour | **0** |
| Heartbeats | stopped 2026-08-30 |
| Content | 179 tables (prod has 181), newest post 2026-08-28 — six days stale |

It was the migration rehearsal target, never production authority.

**`data.rorasocial.com` resolved only on this WSL/Windows pair.** It did *not*
resolve from the OVH host, while a MagicDNS control name did — so it was never
tailnet-wide, and retiring it here retires it entirely. No production runtime
consumes it: the bridges deliberately use MagicDNS instead
(`infra/rora-tail-bridge/main.go:101`).

All 12 containers stopped cleanly (`supabase-db` exit 0), volumes intact.
Restart policy is `unless-stopped`, so an explicit stop survives a daemon or host
restart — this stays down with no further action. Marked with
`rora-infra/supabase/RETIRED.md`.

> One HTTP sample failed immediately after stopping the DNS container (`000`
> after 9.8 s), then recovered. That was this box's own resolver, not
> production: name resolution is now instant and the next 55 samples were all
> 200. Also worth recording — `dig` is not installed here, so several earlier
> "no answer" readings in this session were the missing binary, not a missing
> DNS record.

---

## 5. Authority — moved, and staying moved

All 181 tables compared, exact counts via `query_to_xml`:

```
8 tables differ, every one OVH-ahead

  table                          managed       ovh    delta
  verse_feed_impressions           16738     16885     +147
  platform_process_runs              615       626      +11
  friend_activity_events             460       464       +4
  verse_tracker_tripwire             884       888       +4
  session                             59        62       +3
  verse_feed_events                 8513      8515       +2
  user_verse_activity_events         462       463       +1
  verse_hub_events                   665       666       +1
```

Every differing table is activity, telemetry or sessions. **No user-content
table diverged** — posts, users, comments, likes and all 460 storage objects are
identical. Live user activity lands on OVH only.

**Managed is frozen.** `worker.retention_jobs:seed_promotion` wrote to managed at
12 rows/hour until **21:25:40**, then stopped dead — the old deployment being
reaped. Nothing has written since; OVH is current to the minute.

Byte-for-byte parity no longer holds and cannot: managed holds 15 rows OVH lacks
(written during the deployment overlap) and OVH holds 26 managed lacks. That is
the documented, expected cost of rollback after live writes.

---

## 6. Performance — the real finding

### 6.1 The two databases are equivalent at query level

Warm, server-side `EXPLAIN ANALYZE` time on identical queries:

| query | managed (pgvector 0.8.0) | OVH (0.8.2) |
|---|---:|---:|
| KNN limit 30 | 0.80 ms · HNSW | 0.89 ms · HNSW |
| KNN limit 200 | 16.7 ms · HNSW | 16.6 ms · Seq Scan |
| KNN 30, `ef_search=200` | 14.1 ms | 12.5 ms |
| indexed page (30 rows) | 1.22 ms | 0.83 ms |
| `count(*)` over 16.8k | 1.50 ms | 1.50 ms |

Raw CPU, OVH is **~20% faster** (6 cores, 11 GB): `cpu_loop` 511 vs 636 ms,
`cpu_math` 393 vs 497, `cpu_text` 345 vs 442.

> Managed first reported **1,443 ms** on the `ef_search` row — a 115× gap. It was
> cold cache; six repeats settle at 13.8–14.5 ms with `read=0`. This program has
> now been misled by a cold first sample three times, which is why every number
> above is a warm repeat.

### 6.2 The generic-plan regression — found and fixed

`verse_feed_candidates_v1` takes 18 parameters, most optional, and its body is a
lattice of `p_x IS NULL OR ...` branches. With real values the planner prunes
them; with a **generic** plan it cannot, because it does not know which are NULL.

PostgreSQL's default `plan_cache_mode = auto` builds custom plans for five
executions, then adopts a generic one if its *estimated* cost is no worse. The
estimate is wrong here:

```
plan_cache_mode = auto           37, 24, 25, 25, 26, 74, 66, 62 ms
                                  ^ generic plan takes over at execution 6
plan_cache_mode = force_custom   24, 25, 25, 26, 26, 25, 27, 25 ms
```

Fixed by pinning the two functions (not the database — re-planning costs 1–2 ms,
worth paying here, not worth imposing system-wide).

**p50 across 10 samples per shape, OVH:**

| shape | before | after |
|---|---:|---:|
| `for_you` (30) | 63.0 ms | **25.5 ms** |
| `latest` (12) | 62.5 ms | **25.7 ms** |
| `trending` (12) | 64.0 ms | **21.3 ms** |
| `related` (24) | ~93 ms | **40.2 ms** |
| `aesthetic` filter (12) | 40–95 ms | **38.7 ms** |
| post detail by id | 0.07 ms | 0.07 ms |

The variance goes with it. `latest` ran `25 25 26 28 25` then `72 64 63 63 63`;
it is now flat at 24–26 across ten runs. For how a feed *feels*, that matters
more than the median.

Artifact: `backend-logic/scripts/sql/2026-09-03_feed_candidates_plan_cache_mode.sql`,
with a rollback block. Commit `83214ef8`.

**This was never an OVH defect.** It is a plan-cache threshold that the managed
measurement never crossed, because the first comparison ran only three samples
per shape. Four hypotheses were tested and disproven before the real one —
missing statistics, `effective_cache_size`, Supavisor transaction mode, and
parallel workers — each at session scope, so nothing global was changed on a
guess.

### 6.3 What was ruled out along the way

- **Statistics.** 128 of 181 tables had never been analyzed (`pg_restore` does
  not carry statistics). A database-wide `ANALYZE` took 2.1 s and now all 181
  have them — but it changed no timing. Worth having regardless.
- **`effective_cache_size = 128 MB`** on an 11 GB host is badly under-declared
  and still worth raising, but setting it to 8 GB at session scope changed
  nothing here.
- **Supavisor.** A direct connection bypassing it showed the same ~66 ms.
- **Indexes.** Identical on both planes, including the partial
  `verse_feed_impressions (user_id, post_id) WHERE engaged = false`.

### 6.4 CDN

Cloudflare + Vercel, unchanged by the cutover.

| asset | wire (brotli) | TTFB | total | cache |
|---|---:|---:|---:|---|
| `index.css` | 310 KB | 293 ms | 426 ms | HIT |
| `index.js` | 852 KB | 227 ms | 508 ms | HIT |
| `vendor.js` | 227 KB | 223 ms | 367 ms | HIT |

~1.39 MB of JS/CSS on the wire. The HTML shell is `x-vercel-cache: MISS` by
design (`max-age=0, must-revalidate`).

API through Cloudflare: DNS 3 ms, TLS 80 ms, TTFB 250–420 ms, `cf-cache-status:
DYNAMIC`, edge DFW.

> Measured without `--compressed` the bundles read 1.9 MB / 3.4 MB / 816 KB. That
> is not what a browser sees; the table above requests encoding, as a browser
> does.

### 6.5 End-to-end

30 samples: **30/30 HTTP 200**, min 251 ms, p50 **299 ms**, p90 391 ms,
p95 393 ms, max 515 ms.

Against the pre-reconstruction managed baseline of 3,265 ms feed p50, and the
post-Phase-7 managed figure of 766 ms, production is now faster than at any
measured point in this program. The ~50 ms database difference is not
user-visible inside a ~300 ms round trip.

---

## 7. Pipeline correctness

`infra/vps/pipeline-probe.sql` — **14 PASS / 0 FAIL** on OVH, re-run after the
plan-cache change to confirm correctness was unaffected:

- predefined scoping — the empty-feed bug stays fixed (`p_verse_id=NULL` → 30
  rows; the old `'1'` → 1)
- `latest`, `aesthetic` filter, `related`, `trending` all return
- aesthetic filter ordered most-matching-first, **0 inversions**
- an aesthetic with no content returns nothing rather than padding
- `related` returns 24 neighbours and never the seed post
- no future-dated post ranked as trending
- 124/124 seeds carry vectors
- **no private post of another user, and no moderation-hidden post, reaches the
  feed**

The harness is ported from a throwaway cutover script whose visibility check
referenced `rora_posts.moderation_state` — **a column that does not exist**, so
that check had never run. The real surfaces are `rora_posts.visibility` and
`moderation_subject_state.visibility_state`, and both are now checked.

Self-Verse queue: 2 jobs, both `done`. Tracker: 1 snapshot.

### Local development moved to OVH

`backend-logic/.env` pointed at **managed** while production ran on OVH, so
anything run locally read and wrote the frozen rollback database. Switched at
the operator's request.

It was not only an edit. The workstation had `tcp:22` to the data host and
nothing else, so the data ports had to be granted first:

```
rora-wsl  ->  tag:rora-data-host  :  tcp:8000, tcp:6543
```

Measured before and after — `:8000`/`:6543` blocked, then open; `:5432` and
`:4367` still denied, which is the point of asserting them in the policy tests
rather than trusting that no rule was written.

| | |
|---|---|
| `SUPABASE_URL` | `http://rora-data-vps.tail3e8e6b.ts.net:8000` |
| `DATABASE_URL` | `postgres.rora-selfhost@rora-data-vps.tail3e8e6b.ts.net:6543` |
| keys | production's own OVH values; only the network address differs |
| `SUPABASE_ACCESS_KEY`, `SUPABASE_SECRET_A_KEY` | **disabled** |

The last row matters. Those are managed-only key formats with no self-hosted
equivalent, and at least one script resolves
`SUPABASE_SERVICE_ROLE_KEY || SUPABASE_SECRET_A_KEY`. Left in place they would
be a silent path back to the frozen database, so they are commented out rather
than deleted.

Verified by fingerprint, not by reading the file back: `pgvector 0.8.2` (managed
is 0.8.0), `verse_feed_impressions` 16,885 (managed 16,738), `session` 62
(managed 59). PostgREST 200 through `:8000`, PostgreSQL 17.6 through `:6543`.

Prior values are preserved in `backend-logic/.env.managed-backup-20260904T002435Z`.
Both it and `.env` are covered by the `.env.*` ignore rule — checked, because the
backup holds managed credentials.

**This removes the isolation local development used to have.** A local run now
writes what production writes. `rora-data-vps` MagicDNS resolves on that box
despite `--accept-dns=false`, because WSL forwards DNS to the Windows host, which
runs its own Tailscale client — so the name works, but it depends on the Windows
side being up.

---

## 8. Tailnet identity — closed

**`tag:rora-data-host` now has exactly one holder**, the live OVH node.

The API refused to untag the retired WSL node:

```
POST /device/4819277311025032/tags  {"tags":[]}
  -> 400  "tagged nodes cannot be untagged without reauth"
```

Tailscale will not untag a node that authenticated with a tagged auth key, so
the operator re-authenticated it interactively. Two details mattered:
`tailscale up` requires every non-default flag to be restated
(`--accept-dns=false --hostname=rora-data`), and keeping the hostname kept the
node on `100.101.215.2`, which is what keeps its host alias valid.

```
rora-data-vps   100.115.119.16   ['tag:rora-data-host']
rora-data       100.101.215.2    (untagged — user-owned)
```

With that, the last TEMPORARY entries came out:

- `tag:rora-data-host` removed from the ssh rule's `src`. It existed only
  because a **tagged** node carries no user identity and therefore matches no
  autogroup — the reason SSH broke mid-closeout with *"tailnet policy does not
  permit you to SSH to this node"*. Untagged, the node matches
  `autogroup:admin`; that was verified **before** the entry was removed.
- `rora-wsl-migration` renamed to `rora-wsl`, and its `tcp:22` grant **kept**.
  Its purpose changed rather than ended: it is an operator workstation, not
  migration scaffolding, and `autogroup:self` cannot cover it because the data
  host is tagged and so has no user owner to be "self" to.

Verified after apply: policy accepted (the API runs its own accept/deny tests),
SSH to OVH OK, pipeline probe 14 PASS, production `/health` 200 ×4.
`infra/tailnet/policy.hujson` is byte-identical to live. Commit `e769063d`.

### Still outstanding

| item | why not done here |
|---|---|
| Rotate `TS_AUTHKEY` and `ANTHROPIC_API_KEY` | operator-held; explicitly out of scope for this pass |
| Provider-level OVH snapshot | needs OVH console credentials this session does not hold |
| — | `backend-logic/.env` now points at OVH; see §7 |

---

## 9. Rollback

Managed Supabase is intact, frozen since 21:25, and remains the rollback
authority. Recorded env is in
`rora-infra/migrations/evidence-20260903/ROLLBACK-rora-managed.env` and
`ROLLBACK-writers-managed.env`.

Rollback is no longer a pointer flip: 147 impressions, 3 sessions and 11 job
runs written on OVH would have to be reconciled or accepted as lost.

---

## 10. Evidence index

| item | location |
|---|---|
| Tailnet policy (live == repo) | `infra/tailnet/policy.hujson` |
| Pre-cleanup policy | `infra/tailnet/policy.before-candidate-retirement.hujson` |
| Plan-cache fix | `backend-logic/scripts/sql/2026-09-03_feed_candidates_plan_cache_mode.sql` |
| Pipeline probe (14 checks) | `infra/vps/pipeline-probe.sql` |
| Shape benchmark | `infra/vps/shape-benchmark.sql` |
| Remote SQL runner | `infra/vps/rsql.sh` |
| Retirement marker | `rora-infra/supabase/RETIRED.md` |
| Recovery baseline | `ovh:/home/ubuntu/rora-backups/ovh-post-cutover-20260903T221207Z` |
| Prior safety backup | `ovh:/home/ubuntu/rora-backups/ovh-pre-final-refresh-20260903T185333Z` |
| Commits | `72c7130e` (tailnet), `83214ef8` (perf + harness) |
