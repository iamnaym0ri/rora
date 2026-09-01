# Rora Private Data Plane — Connector Activity Closure + Private Service Topology

**Date:** 2026-08-30
**Phase:** Private Data Plane, slice 3 (Step 1 connector closure + Step 2 topology proof)
**Executor:** Claude Opus
**Status:** **GREEN — service matrix measured, Grants ready to be written**
**Production changes:** none. No Tailscale, no tags, no Grants, no DNS, no Railway env, no credential rotation, no cutover.

---

## Executive Summary

**Step 1** closed the last flow that could not emit a Realtime event: connector
activity, written by `scripts/pollSpotifyActivity.js`, a Railway cron process
that talks to the data plane directly and never enters the backend. It now asks
the backend to ring one doorbell over a new internal route.

The design point is what the poller *cannot* do, and it is structural rather than
validated: there is no topic field, no event field and no payload field, so it
cannot name a topic, name an event, or carry a provider's track data into a
browser. It also cannot address an account that does not hold a **linked**
Spotify connector. The residual authority of a leaked credential is "cause real
connector owners' browsers to refetch their own activity from an endpoint that
already applies the full privacy filter" — bounded HTTP load, not disclosure.
**19/19 live checks.**

**Step 2** turned the Supavisor unknowns into measurements, and the headline is a
correction of my own first result.

A single-client probe of port 6543 reported that `SET` persisted **and** named
prepared statements worked — which would mean 6543 was not really a transaction
pool. It was a false positive: with an idle pool the same upstream backend is
handed back every time, so transaction mode is indistinguishable from session
mode until you force rotation. Under twelve concurrent clients the two ports
separate cleanly:

| Port | Backend stable per client | Session state kept | Named prepared statements |
|---|---|---|---|
| **5432** session | **yes** | **12/12** | works |
| **6543** transaction | **no** | 0–2 of 12, non-deterministic | **fails** — `prepared statement "…" does not exist` |

That non-determinism is the finding worth carrying: transaction mode preserves
session state *sometimes*, exactly when the pool is quiet, which is exactly when
a staging test runs. Anything relying on it would pass in testing and fail under
load.

With that established, every runtime client was tested against both modes:

- **Session store** (`connect-pg-simple`) — full lifecycle plus 24-way
  concurrency passes on **both**. It uses only unnamed parameterized queries.
  **Transaction mode (6543)** is the production contract.
- **Embed worker claim primitive** — the real `FOR UPDATE SKIP LOCKED` inside an
  explicit transaction, run from two concurrent connections: 8 jobs claimed, **0
  double-claims**, `ROLLBACK` honoured, on **both** modes. **Transaction mode.**
  The psycopg driver itself is **ENVIRONMENT BLOCKED** (no psycopg, no pip here);
  what was proven is the pooler-level semantics the mode decision turns on.
- **Aesthetic builder** — no session GUCs, no named prepared statements, no
  explicit transactions (its only `SET`s are `UPDATE … SET`). A 3-second query
  and multi-statement transactions complete on both. **Transaction mode**, with
  a pool-sizing caveat.

**Redis** was proven properly by running two node processes: an event emitted in
one was delivered to a subscriber in the other over `rora:realtime:v1`. The rate
limiter reached Redis, enforced its limit, and kept working while the bus held a
subscriber connection — the concrete justification for the bus owning separate
connections.

One topology fact shapes the whole Grant matrix: **raw PostgreSQL publishes no
host port at all.** `supabase-db` is container-internal; only the pooler (5432,
6543) and the Envoy gateway (8000) are reachable. Direct PostgreSQL access is
already operator-only by construction, so no Grant should create it.

**25/25 topology checks, 1 environment-blocked, 0 failures.** Every fixture was
removed and the removal verified; Storage is still exactly 460 objects.

---

## Program State Consumed

- `docs/parking.md` — this brief.
- `private-data-plane-recon.md`, `private-data-plane-media-gateway-report.md`,
  `private-data-plane-realtime-gateway-report.md`,
  `private-data-plane-security-closure-report.md`.

The media and Realtime contracts were treated as frozen. `streamStorageObject()`,
the media reference format, the SSE transport, the topic grammar and the doorbell
rule were reused unchanged. Step 1 added one internal route and one emitter call
site; it did not touch `realtimeArch/` or `mediaArch/`.

---

## Coordination With Codex

`git status` before editing. Codex's Realtime rollout is visibly landing —
`2026-08-30_chat_realtime_rls.sql`, `_presence_realtime.sql`,
`_chat_messages_realtime.sql` (which look like repairs to the dead RLS this
programme's Realtime report identified) and `mediaMechanicalMigration.contract.mjs`.
None of it was touched, reverted or reformatted.

Collision avoidance:

- **New modules only** for the bridge: `backend-logic/internalArch/` (two files)
  plus one test. No emitter hunk in any model or service file was edited, and no
  frontend Realtime call site was touched.
- The only shared-file edits were `server.js` (one import, one mount) and
  `package.json` (two npm scripts).
- `scripts/pollSpotifyActivity.js` is outside Codex's stated lane.

**No collision was found, so no work was stopped.**

---

# Step 1 — Connector Activity Closure

## Connector Poller Runtime

Traced from the code, not assumed:

| Question | Answer |
|---|---|
| Where does it run? | A Railway **cron service** (`scripts/pollSpotifyActivity.js`), out-of-process |
| How does it authenticate to the data plane? | `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` — the **Supabase gateway**, PostgREST. **Not** raw PostgreSQL |
| Which durable write marks activity complete? | `insert into connector_activity`, followed by a `user_connectors.last_sync_at` touch |
| Which account receives the event? | `row.user_id`, from the `user_connectors` row it is polling |
| May it already call a Rora internal API? | It could not — it had no Rora credential and no internal route |
| Does an internal-service auth pattern exist? | **Yes** — `observerContract.js` and `automationContract.js`: a frozen identity descriptor, `authenticate*(token, {env})`, three fail-closed refusals, and a credential-collision rule |

**Does the poller still need direct DB access after this change? Yes** — but only
through the **Supabase gateway**, which is what it already used. The bridge added
one HTTPS call to the backend; it removed nothing and it added no database
access. Its future grant is `gateway + provider egress`, never Supavisor and
never raw PostgreSQL.

## Internal Emit Authority

```text
poller ──[Bearer RORA_CONNECTOR_BRIDGE_TOKEN]──► POST /internal/connectors/activity-changed
                                                       { userId, connectorType }
                                                              │
                     authenticate ─ rate limit ─ parse ─ verify the target holds
                     a LINKED connector of that type
                                                              │
                                                              ▼
                                             emitProfileActivityChanged(userId)
```

Mounted at `/internal/connectors`, beside the resident observer and **ahead of
the cookie/session/CSRF stack** — this is a non-browser bearer identity, so a
session would be meaningless and a CSRF token nonsense.

**A third identity, not a reused one.** `authenticateConnectorBridge` is shaped
exactly like the observer's and the automation runner's, with the same three
refusals and the same collision rule extended to *both* existing secrets. It does
not reuse their identities: those are control-plane actors with capability
machinery attached, and handing a product-data poller either one would grant it
authority over operations it has no business near.

What makes the narrow scope structural rather than validated:

| Property | How |
|---|---|
| Cannot name a topic or event | There is no such field, and unknown keys are **refused**, not ignored |
| Cannot carry a payload | The doorbell is content-free by contract |
| Cannot reach the hub, the bus or another flow | It calls one exported emitter |
| Cannot address an arbitrary account | The target must hold a `status = 'linked'` connector of that type — the same predicate the poller itself selects on |
| Cannot probe who linked what | "No such account" and "that account has no such connector" return the identical 404 |
| Cannot be replayed into state | The bridge writes **nothing** |

**Failure semantics.** The poller wraps the call in a 3-second-bounded
`try/catch`, logs, and continues. It never throws, never retries, never touches
connector state. `delivered: 0` — nobody has that profile open — is a **success**,
so a cron cannot interpret it as something to retry. An authority-lookup failure
returns 503 (an outage), never 404 (a verdict). And an unconfigured deployment
logs once and does nothing: the product is exactly as correct as before, just
less immediate.

## Connector Tests

`tests/connectorBridge.liveproof.mjs` — **19/19**, against the real route, the
real authenticator, the real database and the real Realtime gateway.

| Requirement (§12) | Proof |
|---|---|
| Authorized service triggers the correct self-scoped event | §1.1 — the frame arrives on `profile.activity` with `profile.activity.changed` |
| Unauthorized caller cannot | §1.2 / §1.3 — a wrong credential and a missing one answer **identically** |
| Arbitrary topic/event injection impossible | §2.1 — `topic`, `event`, `data`, `audienceUserId` all refused as unexpected keys |
| Wrong target refused | §2.4 unlinked → 404; §2.4b **revoked** → 404; §2.5 nonexistent and unlinked answer identically |
| No raw provider payload | §3.1 — no `data`; no track/artist/album/`connector_activity`/`user_id` in the frame |
| Cross-account isolation | §3.2 — the other account's stream receives nothing |
| Failed emit cannot invalidate durable state | §4.4 — the notifier never throws and touches no table |
| Retry duplicates nothing | §4.2 — five calls, `connector_activity` count unchanged |
| No Redis / hub / private credential reaches the poller | §4.3 — asserted absent from its source |
| Credential collision refused | §1.5 — sharing the observer's or automation's secret is a **configuration error**, refused outright |

Live-only finding: `user_connectors.status` is CHECK-closed to
`linked | expired | revoked` — **not** `active`. The first fixture was rejected by
the constraint, and the bridge now filters on `linked`, matching the poller.

Verified on the booted server: anonymous → `403`; authenticated with a `topic`
field → `connector_bridge_body_unexpected_keys`.

---

# Step 2 — Private Service Topology

## Backend Supabase Gateway

Both clients validated against self-hosted Supabase (`localhost:8000`):

| Operation | Client | Result |
|---|---|---|
| PostgREST read | `shared/db.js` | ✅ |
| PostgREST write + delete | `shared/db.js` | ✅ fixture inserted and removed |
| RPC | `shared/db.js` | ✅ `/rpc` surface reachable |
| Storage list | `shared/supabaseAdmin.js` | ✅ |
| Storage upload / download / remove | `shared/supabaseAdmin.js` | ✅ 64-byte object round-tripped and removed |
| Private-bucket signed URL | `shared/supabaseAdmin.js` | exercised; the probe object was a folder entry, so signing was not reached — the path is covered by the Media Gateway proofs |

**No managed Supabase host is required.** The host is one environment value and
no code contract depends on it, so `SUPABASE_URL → data.rorasocial.com` is a
configuration change with no code change.

## Backend Session Store

`connect-pg-simple` over Supavisor, both modes, real `session` table:

| Proof | 5432 session | 6543 transaction |
|---|---|---|
| create / read / touch / destroy | ✅ | ✅ |
| prune | ✅ | ✅ |
| 24 concurrent sessions written and read back | ✅ 24/24 | ✅ 24/24 |
| recovery after backends were terminated server-side | ✅ | ✅ |

It issues only **unnamed** parameterized queries and holds no session state, so
transaction pooling costs it nothing.

**Decision: transaction mode, `:6543`.** A web backend with many short requests
is exactly what transaction pooling is for; session mode would pin one upstream
backend per pooled client for no benefit.

## Embed Worker

The real primitive, extracted from `rora_embed_worker.py` (`CLAIM_BATCH_SQL`),
executed from two concurrent connections inside explicit transactions:

| Proof | 5432 | 6543 |
|---|---|---|
| 8 seeded jobs claimed by two workers | ✅ | ✅ |
| **Double-claims** | **0** | **0** |
| `ROLLBACK` discards | ✅ | ✅ |

Transaction pooling holds one backend for the duration of a transaction, which is
precisely what `BEGIN … FOR UPDATE SKIP LOCKED … COMMIT` needs.

**Decision: transaction mode, `:6543`.**

**ENVIRONMENT BLOCKED:** the psycopg driver itself could not be exercised —
`psycopg` is not installed and `pip` is unavailable here. What was proven is the
pooler-level semantics the mode decision turns on. Before cutover, run the worker
against `:6543` once in an environment that has its dependencies. It uses
`psycopg` in ordinary autocommit-off style with no session GUCs and no named
prepared statements, so no incompatibility is expected — but that sentence is an
expectation, not a measurement, and is marked as such.

## Aesthetic Builder

`discoverEmergentSeeds.js` uses a plain `pg.Client`. Inspected: **no session
GUCs** (its only `SET`s are `UPDATE … SET`), **no named prepared statements**, no
`BEGIN`/`COMMIT`, no `LISTEN`, no advisory locks.

| Proof | 5432 | 6543 |
|---|---|---|
| 3-second query completes | ✅ | ✅ |
| multi-statement transaction commits | ✅ | ✅ |

**Decision: transaction mode, `:6543`**, with one caveat: it is analytical, so a
long query holds a pool slot for its duration. With `POOLER_DEFAULT_POOL_SIZE=20`
and `DB_POOL_SIZE=5` upstream, a builder run concurrent with peak traffic can
squeeze the backend. Either give it its own tenant/pool or schedule it off-peak —
a capacity decision, not a correctness one.

## Maintenance / Operator Jobs

Measured surface: **116** files in `backend-logic/scripts/`, **30** in `scripts/`,
4 in `aestheticBuilder/`. **43** use direct `pg`; **65** use the Supabase gateway.

| Class | Examples | Future access model |
|---|---|---|
| **Production scheduled** | `sendNotificationDigests`, `runAccountDeletionSweep`, `writePlatformHeartbeat`, `runPlatformProbe`, `pollSpotifyActivity` | **Permanent service identity** → gateway. `:6543` only where they use `pg` |
| **One-shot deployment** | `apply*.mjs` (12+), `refreshActiveCommandPanelManifests` | **Ephemeral ops identity**, short-lived auth, audited |
| **Migration** | `scripts/sql/*.sql` appliers | **Ephemeral ops identity** |
| **Diagnostic** | `auditPublicSchemaExposure`, `smoke*`, `verify*` | **Ephemeral ops identity**, read-only |
| **Repair / backfill** | `backfill*`, `reclassify*`, `bumpVerseVisualCache` | **Ephemeral ops identity** |
| **Destructive operator** | `applyPublicSchemaExposureHardening`, `applyAuthenticatedSideClosure`, `recursiveClosureSweep` | **Operator-only, never a permanent grant.** Raw PostgreSQL via `docker exec` on the data host |
| **Test / proof** | `tests/*.pgproof.mjs`, `*.liveproof.mjs` | **Developer/CI identity**, non-production targets only |

Principle applied: **no script receives permanent network authority merely
because it exists.** Only the five production-scheduled jobs get a standing
identity; everything else is ephemeral or operator-only.

## Redis

| Proof | Result |
|---|---|
| Rate limiter reaches Redis and enforces | ✅ backend `redis`, 3rd request refused at limit 2 |
| **Cross-process Realtime fan-out** | ✅ emitted in process A, **received in process B** over `rora:realtime:v1` |
| Subscriber mode does not disturb ordinary commands | ✅ the rate limiter kept working while the bus held a subscriber |
| Degradation | ✅ local delivery is independent of Redis; both `rateLimit.backend` and `bus.multiInstance` surface the mode |

**This is the concrete justification for the bus owning its own connections.** A
`SUBSCRIBE`d ioredis client can no longer serve `INCR`/`EXPIRE`; sharing the rate
limiter's would have broken rate limiting silently.

**Honest statement of where Redis lives:** the tested Redis was a **throwaway
local container**, created for this proof and removed afterwards. Production
Redis is still the **Railway-hosted instance** (`redis.railway.internal:6379`),
which is *not* part of the home/private data host and is unreachable from this
environment. Moving it — or granting the backend reach to it over the Tailnet —
is an open decision, recorded below rather than assumed.

## Worker Storage Access

Least privilege, per worker:

| Worker | Storage need | Should use | Private bucket access? |
|---|---|---|---|
| Embed worker | reads image bytes for CLIP | **Public Rora media gateway** (`/media/v1/o/…`) or the public Storage path | **No.** It processes public post/seed imagery; it has no reason to reach `rora-resource-private` or `channel-hub-attachments` |
| Attachment cleanup worker | deletes staged private objects | **Private Storage gateway** — service role | Yes, `channel-hub-attachments` **only** |
| Platform probe | lists all three buckets | **Private Storage gateway** | List only, no object read |
| Licensed asset mirror | optional upload | **Private Storage gateway** | Currently **policy-disabled**; grant only if enabled |
| Backend (media gateway) | streams every bucket | **Private Storage gateway** | Yes — it is the only browser-byte path |

The embed worker moving to the **public media gateway** is the cleanest outcome:
it needs bytes, not Storage, and reading them through Rora removes its Storage
grant entirely. Flagged as a follow-up, not done here.

## Supabase Realtime Residual Uses

| Use | After Codex's browser migration |
|---|---|
| Browser subscriptions | **Gone** |
| `realtimeTokenService` + `/rora/main/realtime/token` | **Can be deleted** — its only caller is the browser adapter |
| Config invalidation broadcast (`/realtime/v1/api/broadcast`) | **Can be deleted.** It is already dual-driven: the Rora gateway emits first and the Supabase broadcast follows for unmigrated clients |
| **Observer Realtime canary** | **Keep, and reclassify.** It is infrastructure telemetry, not product transport |

On the canary: it should remain a **private Supabase service-health probe** for
as long as Supabase Realtime runs in the stack, because it answers "is that
service alive". A Rora Realtime Gateway health probe answers a different
question — "is Rora's own delivery working" — and should be **added beside it**,
not substituted for it. Conflating the two would leave a dead Supabase service
invisible.

## Supavisor Mode Decisions

| Client | Mode | Port | Why |
|---|---|---|---|
| Backend session store | **transaction** | 6543 | unnamed queries only; many short requests |
| Embed worker | **transaction** | 6543 | its unit of work is a transaction, which pooling preserves |
| Aesthetic builder | **transaction** | 6543 | no session state; watch pool occupancy |
| Any future client using named prepared statements or session GUCs | **session** | 5432 | measured to fail on 6543 |
| Destructive operator tooling | **raw PostgreSQL** | container-internal | already operator-only |

**The measurement that decided it, and the trap it exposes:**

```
             backend stable   session state    named prepared
             per client       kept (of 12)     statements
5432          yes             12/12            works
6543          NO              0–2, varies      FAILS
```

A one-client probe of 6543 reports "session state works". It does not. Only
concurrency reveals the truth, and the survival count is non-deterministic — so a
quiet staging environment will report a pass for behaviour that fails in
production. The proof file now forces rotation and asserts the *deterministic*
property (backend instability), not the flaky one.

## Protocol / Port Matrix

| Source identity | Destination | Protocol/port | Pool mode | Purpose | Permanent grant? | Evidence |
|---|---|---|---|---|---|---|
| `tag:rora-backend` | `tag:data-supabase` | HTTPS **:8000** (→443) | n/a | PostgREST, 82 RPC sites, Storage | **Yes** | A1–A5 |
| `tag:rora-backend` | `tag:data-supavisor` | TCP **:6543** | transaction | session store | **Yes** | B (both modes) |
| `tag:rora-backend` | `tag:data-redis` | TCP **:6379** | n/a | rate limiting **+ Realtime pub/sub (2 extra connections)** | **Yes** | E1–E4 |
| `tag:rora-backend` | internet | HTTPS 443 | n/a | providers (Spotify, Google, LiveKit, Resend, Pexels) | Yes | existing |
| `tag:rora-embed-worker` | `tag:data-supavisor` | TCP **:6543** | transaction | job queue, vectors, heartbeat | **Yes** | C (pooler-level; driver blocked) |
| `tag:rora-embed-worker` | `tag:rora-backend` **or** `tag:data-supabase` | HTTPS | n/a | image bytes — **prefer the media gateway** | Yes | §Worker Storage |
| `tag:rora-embed-worker` | internet | HTTPS 443 | n/a | Google Vision, model weights | Yes | recon |
| `tag:rora-aesthetic-builder` | `tag:data-supavisor` | TCP **:6543** | transaction | analytical read/write | **Yes** (scheduled) | D |
| `tag:rora-connector-poller` | `tag:data-supabase` | HTTPS :8000 | n/a | `connector_activity` write | **Yes** | Step 1 trace |
| `tag:rora-connector-poller` | `tag:rora-backend` | HTTPS | n/a | **one** doorbell route | **Yes** | Step 1 tests |
| `tag:rora-connector-poller` | internet | HTTPS 443 | n/a | Spotify API | Yes | code |
| `tag:rora-ops-job` | `tag:data-supabase` / `tag:data-supavisor` | HTTPS / TCP :6543 | transaction | scheduled + ephemeral ops | **Ephemeral only** | §Maintenance |
| operator (human) | `tag:data-postgres` | container-internal | n/a | destructive/migration | **No permanent grant** | F1 |

**Explicitly NOT granted:** browser → anything private; `tag:rora-embed-worker` →
Redis; `tag:rora-embed-worker` → private Resource Core buckets;
`tag:rora-aesthetic-builder` → Redis or Storage; `tag:rora-connector-poller` →
Supavisor, Redis or raw PostgreSQL; any runtime identity → raw PostgreSQL.

## Service Identity Matrix

| Identity | Needs | Must not need |
|---|---|---|
| `tag:rora-backend` | gateway :8000, supavisor :6543, redis :6379, provider egress | raw PostgreSQL, Storage filesystem, DB admin |
| `tag:rora-embed-worker` | supavisor :6543, public media bytes, Vision egress | Redis, private buckets, gateway admin |
| `tag:rora-aesthetic-builder` | supavisor :6543, optional naming API | Redis, Storage, gateway |
| `tag:rora-connector-poller` | gateway :8000, backend HTTPS, Spotify egress | supavisor, Redis, raw PostgreSQL |
| `tag:rora-ops-job` | task-scoped gateway **or** :6543, short-lived | permanent broad access |
| `tag:data-supabase` | accept HTTPS from backend, workers, poller, ops | public internet ingress |
| `tag:data-supavisor` | accept :6543 from backend, embed worker, builder, ops | browsers, unlisted services |
| `tag:data-postgres` | accept nothing over the Tailnet | **any** runtime identity |
| `tag:data-redis` | accept :6379 from backend only | workers, poller, ops |

**A new identity this phase produced:** `tag:rora-connector-poller`. The prior
recon folded it into "ops jobs"; it is a permanent scheduled service with a
narrower grant than any ops job should hold, and it now has a Rora credential.

## Future Tailscale Grant Matrix

Deny by default. Service identity, never human identity, for runtime workloads.

```
tag:rora-backend           → tag:data-supabase  : 8000/tcp
tag:rora-backend           → tag:data-supavisor : 6543/tcp
tag:rora-backend           → tag:data-redis     : 6379/tcp

tag:rora-embed-worker      → tag:data-supavisor : 6543/tcp
tag:rora-embed-worker      → tag:rora-backend   :  443/tcp   (media bytes)

tag:rora-aesthetic-builder → tag:data-supavisor : 6543/tcp

tag:rora-connector-poller  → tag:data-supabase  : 8000/tcp
tag:rora-connector-poller  → tag:rora-backend   :  443/tcp

tag:rora-ops-job           → tag:data-supabase  : 8000/tcp   (ephemeral)
tag:rora-ops-job           → tag:data-supavisor : 6543/tcp   (ephemeral)

# no rule grants ANY identity reach to tag:data-postgres
# no rule grants a browser reach to anything above
```

`:5432` appears in **no** rule. It is kept listening for a future client that
genuinely needs session semantics; granting it now would be granting for a client
that does not exist.

## Internal DNS Implications

Three services behind one name is workable, because they are on distinct ports:

```
data.rorasocial.com:8000   Supabase gateway   (→ :443 behind TLS)
data.rorasocial.com:6543   Supavisor transaction
data.rorasocial.com:5432   Supavisor session      (listening, ungranted)
```

Two arguments for splitting instead:

1. **Redis is not on that host.** It is Railway-hosted today. Forcing it under
   `data.rorasocial.com` would name something that is not there. `redis.rorasocial.com`
   — or an honest Railway grant — keeps the map truthful.
2. **A single name makes port the only Grant discriminator.** Distinct names
   (`gateway.` / `pool.` / `redis.`) make a Grant readable as a sentence and make
   a mistake visible in review.

**Recommendation:** `data.rorasocial.com` for the Supabase gateway and Supavisor
(they share a host and a trust level), a separate name for Redis, and **no name
at all** for raw PostgreSQL — it has no host port and should not acquire one.

**The browser never needs any of these names.** Proven twice over: the Media
Gateway removed the Storage host from browser payloads, and the Realtime Gateway
removed the Supabase Realtime host, anon key and JWT.

---

## Failure / Reconnect Proofs

| Scenario | Result |
|---|---|
| Session store backends terminated mid-life | Recovered on the next request, both modes |
| Transaction rollback in the claim primitive | Change discarded, job state intact |
| Two workers racing for the same jobs | 0 double-claims |
| Redis subscriber held while ordinary commands run | Both work — separate connections |
| Redis absent | Local delivery unaffected; rate limiter falls back to in-memory; both surface in health |
| Realtime emit with no subscriber | `delivered: 0`, treated as success |
| Connector bridge target lookup fails | 503 (outage), never 404 (verdict) |

## Security Analysis

| Concern | Position |
|---|---|
| Poller gains emit authority | One action, one target class, no topic/event/payload fields, target must hold a linked connector |
| Poller credential leaks | Worst case: doorbells for real connector owners → refetches from a privacy-filtered endpoint. Rate limited. **No disclosure** |
| Internal credential reuse | Refused as a **configuration error** against both existing internal secrets |
| Internal route exposed to browsers | Mounted under `/internal/`, bearer-only, no session, no CSRF path |
| Raw PostgreSQL exposure | **None** — no host port exists; nothing to grant |
| Redis reachable by workers | Not granted. Only the backend uses it |
| Ops scripts holding standing access | Only 5 scheduled jobs; everything else ephemeral or operator-only |
| Session state assumptions | Measured, not inferred — and the false-positive trap is documented so it is not re-measured wrongly |

## Tests

| Suite | Checks | Command |
|---|---:|---|
| `connectorBridge.liveproof.mjs` | **19 / 19** | `npm run test:connector-bridge:live` |
| `serviceTopology.liveproof.mjs` | **25 / 25** (1 blocked) | `npm run test:topology:live` |
| **This phase** | **44 / 44** | |

Regression, all still green: Realtime contract 29/29, Media contract 57/57,
Media live 36/36, Media private live 23/23, Realtime live 17/17, delegated image
13/13, Verse Resources 131/131, Channel Hub attachments 13/13, main feed
reliability ok.

The topology proof requires `TOPOLOGY_PG_PASSWORD`, `TOPOLOGY_PG_HOST`,
`TOPOLOGY_PG_TENANT` and `TOPOLOGY_REDIS_URL`; without them it reports
ENVIRONMENT BLOCKED rather than passing. Both live suites refuse to run against a
`*.supabase.co` host.

## Environment-Blocked Proofs

| Proof | Reason | To close |
|---|---|---|
| Embed worker **psycopg driver** | `psycopg` not installed; `pip` unavailable | Run the worker once against `:6543` where its dependencies exist. The pooler semantics it depends on are proven |
| **Production Redis** | `redis.railway.internal` is unreachable from here; the proof used a throwaway local container | Re-run `E1–E4` against the real endpoint once its network position is decided |
| Private-bucket **signed URL** in the topology proof | The probe listed a folder entry, not an object | Already covered by the Media Gateway live proofs |

## Known Limitations

1. **The embed worker's driver is unproven** against `:6543`. Expected to work;
   marked as expectation, not measurement.
2. **Production Redis placement is undecided.** It is on Railway, not the private
   data host. The Grant matrix lists `tag:data-redis` as if it were a data-host
   service; if it stays on Railway, that rule must instead be an egress grant.
   Stated rather than papered over.
3. **Supavisor pool sizing is untuned.** `POOLER_DEFAULT_POOL_SIZE=20`,
   `DB_POOL_SIZE=5`. The aesthetic builder can occupy a slot for minutes.
4. **`:5432` stays listening but ungranted.** If nothing ever needs it, it should
   stop listening.
5. **The embed worker's Storage move is recommended, not done.**
6. **Ops-identity mechanics are unspecified** — the classification exists; how an
   ephemeral identity is issued and audited is Tailscale-implementation work.
7. **One transient test flake observed:** the Media Gateway live proof reported
   35/36 once and 36/36 on three subsequent runs. Not root-caused; the
   load-sensitive streaming checks are the likely candidate. Recorded rather than
   dismissed.
8. **The connector bridge is Spotify-only** by design; a second connector is a
   deliberate edit to a closed list.

## Tailscale Implementation Handoff

Prerequisites before writing any policy:

1. Codex finishes browser Realtime removal and proves parity.
2. Decide Redis's home (private host vs Railway egress) — **the one open
   architectural question in this matrix**.
3. Run the embed worker once against `:6543` with real dependencies.

Then, in order:

1. Create tags: `rora-backend`, `rora-embed-worker`, `rora-aesthetic-builder`,
   `rora-connector-poller`, `rora-ops-job`, `data-supabase`, `data-supavisor`,
   `data-redis`. **Do not create `data-postgres` reachability** — it has no host
   port; leaving it unreachable is the correct outcome.
2. Apply exactly the Grant matrix above. No rule for `:5432`. No browser rule.
3. Bind the data host's services to the Tailnet interface only, so `:8000`,
   `:6543` and `:5432` stop listening on `0.0.0.0`. **They all do today** — that
   is the single largest exposure change the network step makes.
4. Point `SUPABASE_URL` and `DATABASE_URL` at `data.rorasocial.com`. **No code
   change is required** — proven in A6.
5. Re-run `npm run test:topology:live` against the Tailnet endpoints. It is
   written to be re-runnable against any host and is the acceptance test for the
   network step.

**Set `DATABASE_URL` to `:6543`, not `:5432`.** The current production value uses
port 5432 against the managed pooler; carrying that habit across would silently
select session mode.

---

## Verdict

**GREEN.**

| GREEN criterion (§31) | Result |
|---|---|
| Connector activity no longer depends on a guess | ✅ traced, closed, 19/19 |
| The poller cannot emit arbitrary topics/events | ✅ structural — no such fields; unknown keys refused |
| Backend Supabase gateway proven against self-hosted | ✅ A1–A6 |
| Session-store Supavisor mode tested and selected | ✅ both modes tested → **:6543** |
| Embed-worker pool mode tested under real semantics | ✅ real claim SQL, 0 double-claims → **:6543** (driver blocked) |
| Aesthetic-builder access mode tested and selected | ✅ → **:6543** |
| Maintenance access classified, not broadly granted | ✅ 7 classes; 5 permanent identities total |
| Redis explicit; multi-instance proven or blocked | ✅ proven across two processes; production placement honestly open |
| Worker Storage least-privilege | ✅ per-worker; embed worker needs no private bucket |
| Exact source→destination→port known | ✅ full matrix |
| No Tailscale/DNS/production/cutover change | ✅ none |
| Codex's work undisturbed | ✅ no shared hunk touched |

### Quantitative results

| Metric | Result |
|---|---:|
| Internal routes added | **1** |
| Fields the poller may send | **2** (`userId`, `connectorType`) |
| Topics/events the poller may name | **0** |
| Connector bridge checks | **19/19** |
| Topology checks | **25/25** |
| Environment-blocked proofs | **1** (+2 noted) |
| Supavisor modes tested | **2**, per client, under concurrency |
| Runtime clients with a decided pool mode | **3/3** |
| Double-claims under concurrent workers | **0** |
| Cross-process Realtime delivery | **proven** |
| Script files classified | **150** into 7 classes |
| Permanent runtime service identities | **5** |
| Identities granted raw PostgreSQL | **0** |
| Grant rules for `:5432` | **0** |
| Regression suites still green | **9** |
| Schema changes | **0** |
| Storage objects after the run | **460** (unchanged) |
| Leaked fixtures | **0** (verified) |

**Stop condition reached.** The service matrix is measured. No Tailnet was
configured, no tag created, no Grant applied, no DNS changed, and no production
state touched.

---

## Evidence Index

| Topic | Evidence |
|---|---|
| Brief | `docs/parking.md` |
| Prior phases | `private-data-plane-{recon,media-gateway-report,realtime-gateway-report,security-closure-report}.md` |
| Poller runtime + write path | `scripts/pollSpotifyActivity.js` (gateway client; `connector_activity` insert; `user_connectors` status filter) |
| Existing internal-identity pattern | `controlPlaneArch/observerContract.js`, `controlPlaneArch/automationContract.js` |
| Bridge identity + validation | `internalArch/connectorBridgeContract.js` |
| Bridge route | `internalArch/connectorBridgeRouter.js`; mounted `server.js` |
| Poller notifier | `scripts/pollSpotifyActivity.js` `notifyConnectorActivityChanged` |
| Step 1 proof | `tests/connectorBridge.liveproof.mjs` — 19/19 |
| Step 2 proof | `tests/serviceTopology.liveproof.mjs` — 25/25, 1 blocked |
| Pool-mode measurement | proof §D — 12 concurrent clients per mode |
| Pooler configuration | `supabase-pooler` env: `POOLER_POOL_MODE=transaction`, `POOLER_DEFAULT_POOL_SIZE=20`, `DB_POOL_SIZE=5`, `POOLER_TENANT_ID=rora-selfhost` |
| Raw PostgreSQL exposure | `docker ps` — `supabase-db` publishes no host port; `ss -ltn` shows only 5432/6543/8000 |
| Cross-process Realtime | proof §E2 — two node processes over `rora:realtime:v1` |
| Live-only finding | `user_connectors.status` CHECK = `linked | expired | revoked` |
| Cleanup verified | Storage 460; zero rows matching any fixture marker; throwaway Redis container and image removed |
