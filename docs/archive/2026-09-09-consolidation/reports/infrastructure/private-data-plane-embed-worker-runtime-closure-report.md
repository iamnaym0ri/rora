# Rora Private Data Plane — Embed Worker Runtime Closure

**Date:** 2026-08-30
**Phase:** Private Data Plane, closure pass (single blocker)
**Executor:** Claude Opus
**Status:** **GREEN — the `:6543` decision is confirmed by the real runtime**
**Production changes:** none. No Railway env, no production `DATABASE_URL`, no worker config, no Tailscale, no tags, no Grants, no DNS, no managed Supabase.

---

## Executive Summary

The service-topology phase selected **Supavisor transaction mode, `:6543`** for the
embed worker and proved its queue primitive at the pooler level — but could not
run the worker's actual Python runtime, because psycopg was not installed and
`pip` was unavailable. That was the one environment-blocked proof in the
programme. It is now closed.

The blocker was bootstrappable: `python3 -m venv` works, `ensurepip` does not, so
a `--without-pip` venv plus `get-pip.py` produced a working pip, and the worker's
own dependency spec (`psycopg[binary]`) installed cleanly. **Python 3.12.3,
psycopg 3.3.4, bundled libpq 18.0.0.**

The proof runs the **real worker module with no stubbing at all**.
`rora_embed_worker.py` is lazy-import hardened — torch, open_clip, Pillow and
psycopg are all deferred — so only `fastapi` and `pydantic` are needed to import
it. Nothing is faked: the connection comes from the worker's own
`_lazy_psycopg()`, the claim uses its own `CLAIM_BATCH_SQL` inside its own
`autocommit=False` → `commit()` boundary, the heartbeat calls its own
`_record_worker_run()`, and the vector read uses its own `GET_EXISTING_EMB_SQL`.

**17/17 checks passed.** Four concurrent claimers took **12/12 fixtures, 0
double-claims, 0 unrelated rows touched**. Commit persisted, rollback discarded,
the heartbeat wrote and read back, a 512-dimension pgvector column read through
the worker's SQL, a similarity query returned neighbours at distance 0.1485, and
the label/vector write was proven inside a transaction and rolled back so no real
feature row was modified.

**The architecture decision stands unchanged.** The real psycopg runtime works on
`:6543`. Nothing in it needs session state: the worker opens a connection per
operation and its unit of work is a transaction, which is exactly what
transaction pooling preserves.

Two corrections were made along the way, both to my own instruments rather than
to the worker:

1. My first commit/rollback check used a **temp table** — session state, the
   precise quiet-pool artifact this programme was already caught by once. It now
   proves commit and rollback against a real durable table, read back **on a
   different connection**.
2. The connection-drop check assumed `pg_terminate_backend` targets another
   client. In transaction mode it does not: backends are shared, so the
   terminating connection can be handed the very backend it is killing and die
   with it. That is a genuine property of the mode, and the check now accepts
   either observer.

The topology proof was also repaired so it stays honest as the Tailscale
acceptance test: an **absent** service (Redis, removed after the previous phase)
now reports ENVIRONMENT BLOCKED rather than FAIL, and the stale embed-worker
block is replaced by a measured confirmation of this closure. It scores
**25/25 with Redis present, 21/21 + 1 blocked without it**.

---

## Prior Blocker

From `private-data-plane-service-topology-report.md`:

> **ENVIRONMENT BLOCKED:** the psycopg driver itself could not be exercised —
> `psycopg` is not installed and `pip` is unavailable here. What was proven is
> the pooler-level semantics the mode decision turns on. […] no incompatibility
> is expected — but that sentence is an expectation, not a measurement.

This report replaces that expectation with a measurement.

---

## Environment Used

Per §5's preference order: no existing worker virtualenv was present, so an
isolated one was created **specifically for this proof**.

| Step | Detail |
|---|---|
| Existing venv? | None (`embed-worker/.venv` and `venv` both absent) |
| `python3 -m venv` | Fails — `ensurepip` is missing (Debian splits it into `python3-venv`) |
| Workaround | `python3 -m venv --without-pip` succeeds, then `get-pip.py` bootstraps pip **inside the venv** |
| Dependency spec used | The worker's own `requirements.txt` entry: **`psycopg[binary]`** |
| Also installed | `fastapi`, `pydantic` — required to *import* the module, nothing more |
| **Not** installed | `torch`, `open_clip_torch`, `pillow`, `requests`, `uvicorn` — not needed for DB paths |
| Global installs | **None.** Everything is inside `embed-worker/.venv` |
| Committed? | **No** — `.gitignore` now carries `embed-worker/.venv/` and `embed-worker/proofs/__pycache__/`, verified with `git check-ignore` |

| Measurement | Value |
|---|---|
| Python | **3.12.3** |
| psycopg | **3.3.4** |
| libpq | **binary impl, 18.0.0** (bundled — no system libpq exists here) |
| Target | `postgres.rora-selfhost@127.0.0.1:6543` |
| PostgreSQL | `server_version_num = 170006` (17.6) |
| SSL | Not used — the pooler is loopback-local in this proof. Over the Tailnet the transport is the Tailscale tunnel, so `sslmode` remains a deployment decision, not a code one |

---

## Actual Worker Code Path

The module is imported by path with `importlib`, **no stubbing, no monkeypatching**:

| What the proof uses | Where it comes from |
|---|---|
| Connection | `worker._lazy_psycopg()` → `psycopg.connect(worker.DATABASE_URL, …)` |
| Claim SQL | `worker.CLAIM_BATCH_SQL` |
| Claim boundary | `connect(autocommit=False)` → execute → `conn.commit()`, copied from `process_queue` |
| Completion | `worker.DONE_SQL` |
| Heartbeat | `worker._record_worker_run(...)` — called, not reimplemented |
| Heartbeat key | `worker.HEARTBEAT_PROCESS_KEY` (`worker.embed`) |
| Vector read | `worker.GET_EXISTING_EMB_SQL` |
| Label/vector write | `worker.UPDATE_LABEL_SQL` |

**Deliberately never called:**

- `process_queue` — the full pipeline. It needs torch and model weights, and it
  claims *arbitrary live jobs*. §4 forbids exactly that.
- `reap_stale_jobs` / `reap_stale_seed_jobs` — they rewrite **every** row stuck in
  `processing` past a threshold, which would touch unrelated restored data.
- Anything touching Vision, Pexels, model weights or image bytes (§15), or
  Storage (§16).

The claim boundary is the one place the proof restates worker code rather than
calling it, because the only function containing it is `process_queue`, which
must not run. The five lines are reproduced verbatim and the SQL is the worker's
own constant — the shape is asserted, not re-authored.

**No production-behaviour change was made to the worker.** No test hook was
needed: the module's existing lazy-import design made it importable as-is.

---

## Actual psycopg Connection

| Proof | Result |
|---|---|
| §1.1 Connect to `:6543` and `SELECT` | ✅ `server_version_num = 170006` |
| §1.2 Commit persists, rollback discards | ✅ on a **real durable table**, read back on a **different connection** |
| §1.3 Closed connection followed by a healthy new one | ✅ |

§1.2 originally used a temp table. That is session state, and this programme has
already been caught once by transaction mode preserving session state whenever
the pool happens to be quiet — so a temp table surviving between statements would
have proven nothing about commit semantics. It now inserts a real row, commits,
inserts a second, rolls back, and reads both back **on another connection**, where
the answer cannot come from a backend that happened to stay attached.

---

## Fixture Isolation

The worker's real `CLAIM_BATCH_SQL` is `where status = 'pending' … limit N` with
**no worker or marker filter**. It will claim whatever is pending.

So the proof refuses to seed unless the queue is provably quiescent:

```
select count(*) from verse_embedding_jobs where status = 'pending'
  → must be 0, or the proof exits with REFUSED
```

Measured: **0 unrelated pending jobs** (66 total: 35 `done`, 31 `error`). The
fixtures were therefore the only claimable rows in existence, and the assertion
`claimed ⊆ fixture_ids` proves nothing unrelated was taken.

Two separate cleanup sets are tracked so they cannot contaminate each other:
`fixture_ids` (12 claimable `pending` jobs) and `extra_cleanup_ids` (the §1.2
probe row, seeded as `error` so it was never claimable). An early version
appended the probe row to the claim set and the proof correctly failed.

Safety guards, all checked **before** any fixture exists:

- refuse any host matching `supabase.co`;
- refuse any port other than `6543` unless `PROOF_ALLOW_ANY_PORT=1`;
- refuse if the worker module resolved a different `DATABASE_URL` than the harness;
- never print a password or a full connection string — only `user@host:port`.

---

## Claim Primitive

| Measurement | Value |
|---|---:|
| Fixture jobs created | **12** |
| Concurrent claimers | **4** (each its own connection) |
| Fixtures uniquely claimed | **12 / 12** |
| **Double-claims** | **0** |
| Lost fixtures | **0** |
| Unrelated rows touched | **0** |

Each claimer runs the worker's boundary in a loop until it gets an empty batch,
requesting 2 jobs at a time so the four contend repeatedly rather than each
taking one large batch.

Post-conditions verified on a fresh connection (§3.2): every fixture is
`status = 'processing'`, `locked_by` equals the claimer that took it, and
`attempts = 1` — the worker increments attempts **on claim**, so a job that
crashes a worker mid-scan still counts its try and cannot spin forever.

---

## Concurrency

§11 warns against accidentally reproducing the quiet-pool false positive. Four
simultaneous claimers, each opening its own connection per claim round against a
pooler whose upstream `DB_POOL_SIZE` is 5, is genuinely contended — and the
contention is visible in the result, since the 12 fixtures were distributed
across the four claimers rather than swept by the first.

The same run of the topology proof independently reports the pool rotating:
`session state kept by 2–3 of 12 concurrent clients · one backend per client =
false`. The two measurements agree.

---

## Commit / Rollback

| Proof | Result |
|---|---|
| §1.2 real-table commit persists, rollback discards, read on another connection | ✅ |
| §3.2 the committed claim persisted with correct ownership and status | ✅ |
| §3.3 a rolled-back claim change leaves no state behind | ✅ status stayed `processing`, ownership unchanged |
| §3.4 the worker's real `DONE_SQL` commits a status transition | ✅ → `done` |
| §5.3 a label/vector write is visible inside its transaction and gone after rollback | ✅ |

---

## Heartbeat / Status Update

| Proof | Result |
|---|---|
| §4.1 `_record_worker_run()` writes through `:6543` and reads back | ✅ `outcome = succeeded`, `rows_affected = 1`, `detail.workerId` matches |
| §4.2 a failing heartbeat is swallowed, never raised | ✅ pointed at an unreachable host; returned normally |

§4.2 matters as much as §4.1: the worker's own comment says *"a heartbeat must
never break the batch"*, and that contract is now tested rather than trusted. The
run id was scoped to this proof's marker so the rows could be removed precisely.

The heartbeat uses `autocommit=True` on its own connection — a different path
from the claim's `autocommit=False`, and §12 asks for that path to be tested
too. It was.

---

## Vector Operation

pgvector through the real runtime, all on `:6543`:

| Proof | Result |
|---|---|
| §5.1 read via the worker's `GET_EXISTING_EMB_SQL` | ✅ **512 dimensions**, `emb_version = 1` |
| §5.2 cosine similarity (`<=>`) over `verse_feed_post_features` | ✅ 3 neighbours, nearest **0.1485**, all distances in `[0, 2]` |
| §5.3 the worker's `UPDATE_LABEL_SQL` write | ✅ `rowcount = 1`, visible inside the transaction, **rolled back** |

§13 requires that no real production-like feature row is permanently modified.
The write is proven *and* discarded: the row's `top_aesthetic` was read before,
overwritten inside the transaction, rolled back, and re-read after — identical.
Verified independently afterwards: **0 of 3009** feature rows carry the marker.

---

## Reconnect / Failure Behavior

| Proof | Result |
|---|---|
| §1.3 close, then a fresh connection | ✅ |
| §6.1 a failed transaction, then a healthy operation | ✅ |
| §6.2 a terminated pooled backend, then recovery | ✅ |

§6.2 produced a genuine finding. Terminating a backend in **transaction mode is
not a targeted act**: the pooler shares upstream backends, so the connection
issuing `pg_terminate_backend` can be handed the very backend it is killing and
die with it. The first version of this check assumed the victim would observe the
error and failed with `AdminShutdown` raised at the *terminator*. Both outcomes
are the same underlying event, and the check now accepts either and records which
occurred (in this run: the terminator).

The recovery property is structural rather than implemented: the worker opens a
**connection per operation**, so a dropped pooled connection cannot outlive the
operation that owned it. There is no pool to poison and no reconnect logic to get
wrong. That is a favourable interaction with transaction pooling and is one more
reason the `:6543` decision holds.

No Supavisor configuration was modified.

---

## Cleanup

| Check | Result |
|---|---:|
| §7.1 every fixture removed, removal verified | ✅ |
| §7.2 the queue left exactly as found | ✅ |
| Fixture jobs remaining | **0** |
| Heartbeat rows remaining | **0** |
| `verse_embedding_jobs` total | **66** (35 `done`, 31 `error` — as found) |
| Pending jobs after | **0** (as before) |
| `verse_feed_post_features` carrying the marker | **0 / 3009** |
| `storage.objects` | **460** (untouched) |
| Throwaway Redis container / image | removed |

Cleanup runs in a `finally`, so it executes even if a check throws, and the
verification is itself an asserted check rather than a hope.

---

## Regression

| Suite | Result |
|---|---|
| Realtime Gateway contract | **29/29** |
| Media Gateway contract | **57/57** |
| Service topology live proof (Redis present) | **25/25** |
| Service topology live proof (Redis absent) | **21/21 + 1 ENVIRONMENT BLOCKED** |

The Supavisor measurements are **unchanged** by this closure:

```
session (5432):      session state kept 12/12 · one backend per client = true  · prepared stmts work
transaction (6543):  session state kept  2–3/12 · one backend per client = false · prepared stmts FAIL
```

Two repairs were made to the topology proof so it remains trustworthy as the
Tailscale acceptance test:

1. **An absent service is now ENVIRONMENT BLOCKED, not FAIL.** Redis was removed
   at the end of the previous phase, and the proof was reporting a hard failure
   for a service that simply is not running. It now probes reachability first. A
   proof that cries wolf when a service has not been stood up yet is worse than
   useless when it is about to be pointed at a Tailnet.
2. **The stale embed-worker block is gone**, replaced by a measured line that
   detects the worker virtualenv and records this closure.

Database integrity confirmed independently after the run: job counts, statuses,
feature-row count and Storage object count all exactly as found.

---

## Architecture Decision

**CONFIRMED — no change.**

```
embed worker  →  Supavisor TRANSACTION mode  →  :6543
```

The real psycopg runtime produced no evidence contradicting it. Positively:

- its unit of work is a transaction, which transaction pooling preserves whole;
- `FOR UPDATE SKIP LOCKED` behaved correctly under four concurrent claimers;
- it uses **no session GUCs** and **no named prepared statements** — the two
  things measured to break on `:6543`;
- it opens a **connection per operation**, so it holds no session state to lose
  and needs no reconnect logic.

`:5432` remains listening and **ungranted**. §3's instruction not to drift to it
"merely because it looks more familiar" stands: nothing in the worker asks for
session semantics.

**Carry into the Tailscale phase unchanged:**

```
tag:rora-embed-worker → tag:data-supavisor : 6543/tcp
```

and set the worker's `DATABASE_URL` to the `:6543` endpoint.

---

## Remaining Limitations

1. **The embedding pipeline itself is unproven**, deliberately. This is DB-driver
   closure (§15). torch, open_clip, Vision and model weights were not installed
   and `process_queue` was never called.
2. **`reap_stale_jobs` is untested.** It is a real production path, but it
   rewrites unrelated rows by design and could not be run safely against restored
   data. It uses the same `autocommit=True` connection pattern as the heartbeat,
   which *is* proven.
3. **The queue-quiescence precondition is environment-specific.** With 0 pending
   jobs the isolation is airtight; on a busy queue this harness refuses to run.
   That is the correct behaviour, but it means the proof is not re-runnable
   anywhere at any time.
4. **The claim boundary is restated, not called** — because its only container is
   `process_queue`, which must not run. The SQL is the worker's own constant.
5. **No SSL/TLS behaviour was exercised.** The proof is loopback-local; over the
   Tailnet the tunnel provides transport security and `sslmode` stays a
   deployment decision.
6. **The venv is local and uncommitted.** A fresh environment must recreate it;
   the exact steps are in *Environment Used*. `ensurepip` being absent is the
   non-obvious part.
7. **Redis remains unreachable here**, so its four checks are blocked in the
   default local configuration. That is placement, not breakage — see below.

---

## Redis Placement — Locked Context Acknowledged

Per §23, recorded so the network phase does not re-litigate it:

**Redis stays on Railway.** It is an intentional backend-local dependency for
latency-sensitive ephemeral coordination — distributed rate limiting, Realtime
cross-instance fanout — and is deliberately *not* part of the
`data.rorasocial.com` Tailnet data-host path. It is not unfinished migration
work, and it must not be moved for architectural symmetry.

For this closure specifically: **the embed worker does not require Redis**, no
Redis Tailnet identity or Grant is to be created, and the production `REDIS_URL`
architecture is preserved. The service-topology report's `tag:data-redis` row
should be read as an **egress grant to a backend-local service**, not as a
data-host service.

---

## Verdict

**GREEN.**

| GREEN criterion (§22) | Result |
|---|---|
| The real Python runtime loads with its real psycopg dependency | ✅ python 3.12.3, psycopg 3.3.4, libpq 18 |
| The real worker connects to self-hosted Supavisor `:6543` | ✅ `server_version_num = 170006` |
| Its real claim primitive runs inside its real transaction boundaries | ✅ `CLAIM_BATCH_SQL`, `autocommit=False` → `commit()` |
| Concurrent workers produce zero double-claims | ✅ 4 claimers, 12/12, **0** |
| Commit persists correctly | ✅ verified on a second connection |
| Rollback discards correctly | ✅ claim, label/vector and real-table cases |
| Heartbeat / status updates work | ✅ written and read back; failure swallowed |
| A representative vector operation works | ✅ 512-dim read, similarity query, rolled-back write |
| Connection/failure handling is sane and bounded | ✅ incl. a real terminated backend |
| No unrelated restored jobs/data consumed | ✅ precondition asserted; 0 unrelated rows touched |
| All fixtures removed, cleanup verified | ✅ 0 remaining, integrity re-checked |
| No managed/production/Tailscale/DNS state touched | ✅ none |
| The `:6543` decision confirmed or contradicted with evidence | ✅ **confirmed** |

### Quantitative results

| Metric | Result |
|---|---:|
| Python version | **3.12.3** |
| psycopg version | **3.3.4** (libpq binary 18.0.0) |
| Target port | **6543** |
| Worker connections used | 4 concurrent claimers + per-operation connections |
| Fixture jobs created | **12** (+1 non-claimable probe row) |
| Fixture jobs uniquely claimed | **12 / 12** |
| **Double-claims** | **0** |
| Unrelated rows touched | **0** |
| Rollback checks | **3** |
| Heartbeat / update checks | **3** |
| Vector checks | **3** |
| Reconnect / failure checks | **3** |
| Total checks | **17 / 17** |
| **Fixture rows remaining after cleanup** | **0** |
| **Managed-host attempts** | **0** |
| Environment-blocked proofs remaining for the embed worker | **0** |
| Schema changes | **0** |
| Storage objects after the run | **460** (unchanged) |

**Stop condition reached.** The last environment-blocked proof in the programme
is closed. No Tailscale implementation was begun.

---

## Evidence Index

| Topic | Evidence |
|---|---|
| Brief | `docs/parking2.md` |
| Prior blocker | `private-data-plane-service-topology-report.md` § Environment-Blocked Proofs |
| Proof harness | `embed-worker/proofs/db_runtime_proof.py` — 17/17 |
| Real worker module | `embed-worker/rora_embed_worker.py` — `_lazy_psycopg`, `CLAIM_BATCH_SQL`, `DONE_SQL`, `_record_worker_run`, `HEARTBEAT_PROCESS_KEY`, `GET_EXISTING_EMB_SQL`, `UPDATE_LABEL_SQL` |
| Dependency spec | `embed-worker/requirements.txt` → `psycopg[binary]` |
| Venv exclusion | `.gitignore` → `embed-worker/.venv/`, verified with `git check-ignore` |
| Topology proof repairs | `backend-logic/tests/serviceTopology.liveproof.mjs` — Redis reachability probe; embed-worker driver detection |
| Pool-mode agreement | topology proof: `6543` keeps session state for 2–3/12 concurrent clients, backend not stable, prepared statements fail |
| Integrity after the run | 66 jobs (35 done / 31 error), 0 pending, 0 marked feature rows of 3009, 460 Storage objects |
| Run command | `DATABASE_URL="postgresql://<role>:<password>@<host>:6543/<database>" embed-worker/.venv/bin/python3 embed-worker/proofs/db_runtime_proof.py` |
