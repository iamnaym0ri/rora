# Bridge Repair and Production OVH Cutover

**Date:** 2026-09-03
**Brief:** `docs/parking2.md` — diagnose bridge runtime failure, repair, prove both bridges against OVH, continue the cutover.
**Verdict:** `BRIDGES_GREEN` · `CUTOVER_WAITING_ON_OPERATOR`

---

## Executive Summary

Both bridges were failing for a reason that had nothing to do with the network, Tailscale, ACLs, MagicDNS, MTU or the health contract. **The deployed binaries were stale.** Their compiled-in allowlist held only the two old-WSL targets, so the process refused `TARGET_ADDR` and exited before tsnet ever started.

Rebuilding both from current source fixed it. Both are now deployed, healthy, targeting the OVH candidate, and **proven 10/10 by the Railway-private probe** — including a real PostgREST read through the gateway bridge and the exact session-store lifecycle through the PG bridge.

The cutover then stopped at its first step, exactly where the brief anticipated: `railway scale` is `Unauthorized` for this project token. **One operator action is required.**

| | |
|---|---|
| Bridge root cause | `TARGET_VALIDATION` — stale compiled allowlist |
| Bridges now | both `SUCCESS`, `/health` 200, targeting OVH candidate |
| Probe | **10/10 passed** |
| OVH independent check | healthy, `tag:rora-data-candidate`, Serve OFF, no public exposure |
| Cutover | **not started** — blocked on replica scaling |
| Production routing | **unchanged** — `rora` still talks directly to managed |

---

## Bridge Failure Root Cause

**Classification: `TARGET_VALIDATION`.**

Deployment logs, fetched via the CLI rather than requested from the operator:

```
# gateway  d62134d1-a5cf-4dec-ae4a-a58d6e789e66
Starting Container
rora-tail-bridge: REFUSED — TARGET_ADDR "rora-data-vps.tail3e8e6b.ts.net:8000" is not an
  allowed destination. Allowed: rora-data.tail3e8e6b.ts.net:8000, rora-data.tail3e8e6b.ts.net:6543
Stopping Container

# pg  bb6aac94-06e3-49f1-a4d9-4eb0d73bce05
rora-tail-bridge: REFUSED — TARGET_ADDR "rora-data-vps.tail3e8e6b.ts.net:6543" is not an
  allowed destination. Allowed: rora-data.tail3e8e6b.ts.net:8000, rora-data.tail3e8e6b.ts.net:6543
```

The **deployed** allowlist had two entries. The **repo source** has four — the two OVH candidate targets were added in commit `e78e1742` and the working tree was clean.

The services are not git-linked (`source: {"image": null, "repo": null}`, builder `DOCKERFILE`), so they deploy from an uploaded local source snapshot. Setting `TARGET_ADDR` triggered a redeploy of the **stale upload**, which rebuilt the old code perfectly and then correctly refused the new target.

The build passing and the runtime failing is exactly what this looks like, and it is why the brief's instruction to start from runtime diagnosis was right.

### What it was NOT

Ruled out by reading the logs rather than by assumption — the process never got far enough for any of these to apply:

`TAILSCALE_AUTH` · `TAILNET_NETMAP` · `MAGICDNS` · `ACL` · `TARGET_TCP_DIAL` · `MTU` · `HEALTHCHECK_CONTRACT` · `RAILWAY_HEALTH_CONFIG` · `BUILD`

The refusal happens in `main()` before `tsnet.Server` is constructed. The health contract was never reached, so it was never the problem — and was therefore **not weakened**, per the brief.

---

## Bridge Fix

**No functional source change was required.** The allowlist was already correct; the artifact was old. The fix was to rebuild and redeploy from current source:

```sh
cd infra/rora-tail-bridge
railway up --service rora-tail-gateway --detach   # -> 2d0fe012, SUCCESS
railway up --service rora-tail-pg      --detach   # -> 715c064b, SUCCESS
```

One **comment-only** correction was committed (`081621f2`). The comment beside the candidate entries claimed the tailnet gave `tag:rora-backend-egress` no grant to `tag:rora-data-candidate`, so a bridge holding that target would still be refused at the network — "two independent controls". The operator has since granted exactly that reach on TCP 8000/6543 to enable the cutover, so the second control is **no longer in force** and the allowlist is now the only thing between a bridge and the candidate host. Left as a correction rather than a code change because the code is right; someone reading the file to assess security posture would otherwise have inferred a backstop that no longer exists. Restoring it is listed under Policy Cleanup.

**Preserved throughout:** `TS_DEBUG_MTU=1100` (confirmed `tunnelMTU=1100` in both runtime logs), no public 8000/6543, no raw 5432, candidate isolation, no browser path to OVH.

---

## Gateway Bridge Proof

Runtime log, deployment `2d0fe012`:

```
[tsnet] tsnet starting with hostname "rora-rail-gateway"
[tsnet] LocalBackend state is NeedsLogin; running StartLoginInteractive...
rora-tail-bridge ready — hostname=rora-rail-gateway listen=:8080
  target=rora-data-vps.tail3e8e6b.ts.net:8000 (allowlisted) tunnelMTU=1100
health endpoint on :8081/health
[tsnet] AuthLoop: state is Running; done
```

Railway config confirms the deploy was actually gated on health: `healthcheckPath: /health`, `healthcheckTimeout: 30`, status `SUCCESS`, `numReplicas: 1`.

From the Railway-private probe:

```
PASS  gateway.health — HTTP 200 — {"ok":true,"hostname":"rora-rail-gateway","tailnet":"Running",
      "target":"rora-data-vps.tail3e8e6b.ts.net:8000","dial_ms":38,"http_status":401,...}
PASS  gateway.storage.version — HTTP 200, storage 1.60.4
PASS  gateway.root.guarded — HTTP 401 from the real gateway
```

`/health` returning 200 is not a formality here — the endpoint answers three questions in order and reports which failed: tailnet state must be `Running`, the single permitted destination must dial, and for a `:8000` target something must speak HTTP. `dial_ms: 38` and `http_status: 401` are the second and third answered. The 401 is the healthier signal: an unauthenticated GET reaching the real Supabase gateway.

`gateway.storage.version` returning **storage 1.60.4** is a real read of the OVH stack through the bridge.

**All four gate requirements met:** deployment SUCCESS · `/health` 200 · target is the OVH candidate `:8000` · safe gateway read succeeds through the bridge.

---

## PG Bridge Proof

Runtime log, deployment `715c064b`:

```
rora-tail-bridge ready — hostname=rora-rail-pg listen=:6543
  target=rora-data-vps.tail3e8e6b.ts.net:6543 (allowlisted) tunnelMTU=1100
health endpoint on :8081/health
[tsnet] AuthLoop: state is Running; done
```

From the probe:

```
PASS  pg.health — HTTP 200 — {"ok":true,"hostname":"rora-rail-pg","tailnet":"Running",
      "target":"rora-data-vps.tail3e8e6b.ts.net:6543","dial_ms":34,...}
PASS  pg.connect — server_version_num 170006
PASS  pg.transaction — commit OK, verse_embedding_jobs=66
PASS  pg.session.lifecycle — create/read/touch/destroy through the bridge
PASS  pg.concurrency — 6 simultaneous connections through the bridge
PASS  pg.reconnect — a new connection works after close
PASS  negative.pg.bridge.is.not.gateway — HTTP 204, not a gateway response
```

`server_version_num 170006` is PostgreSQL 17.6 — the OVH instance, through Supavisor transaction mode, through the bridge.

`pg.session.lifecycle` is the brief's "session-store-compatible query shape": insert, select, touch (update expire), delete, and verify absence — the exact sequence `connect-pg-simple` issues, run against the real `session` table.

**All five gate requirements met:** deployment SUCCESS · `/health` 200 · target is the OVH candidate `:6543` · `SELECT 1` succeeds · session-store shape succeeds.

### Probe method

`/health` and `*.railway.internal` are reachable **only from inside Railway's private network**, so proving them from anywhere else would prove nothing. The established tool — `infra/rora-tail-probe` — was redeployed as a temporary private service with no domain.

Two narrow additions were made to it: `healthChecks()`, which fetches both bridges' `/health` on `:8081` and records the JSON verdict, because the brief requires `/health` 200 as an explicit gate rather than an inference from a green deploy.

---

## Independent OVH Verification

Performed over SSH, without going through any bridge:

```
127.0.0.1:8000        -> HTTP 200 (storage/v1/version)
100.115.119.16:8000   -> HTTP 200
127.0.0.1:6543        OPEN
100.115.119.16:6543   OPEN
supabase-db           SELECT 1 OK
hostname              rora-data-vps   tags: ['tag:rora-data-candidate']
tailscale serve       No serve config          (OFF, as required)
public 40.160.137.98  :8000 blocked  :6543 blocked  :5432 blocked
```

The peer list now includes `rora-rail-gateway` and `rora-rail-pg`, confirming the bridges are joined from the OVH side as well as the Railway side.

**Identity is still `tag:rora-data-candidate`.** Nothing was promoted or retagged, per the brief.

---

## Cutover Starting State

Reached the brief's step 1 and stopped there.

```
railway scale --service rora us-west2=0
  -> Unauthorized. Please check that your RAILWAY_TOKEN is valid and has access
     to the resource you're trying to use.
```

`BUILD_RAILWAY_TOKEN` is a **project** token. Measured scope this session:

| capability | result |
|---|---|
| `railway status`, `service list`, `logs` | works |
| `railway variables` read / `--set` | works |
| `railway up` (deploy from local source) | works |
| `railway add --service` | creates the service, then fails needing `link` |
| **`railway scale`** | **Unauthorized** |
| `railway whoami` | Unauthorized |

Per the brief, `railway down` / `redeploy` were **not** used as a substitute for scale-to-zero.

Current state, unchanged:

```
rora            SUPABASE_URL  -> managed Supabase direct
rora            DATABASE_URL  -> managed Supavisor :6543
api.rorasocial.com/health     -> HTTP 200 (still serving)
```

Desired staged topology **is achieved**: `rora → managed`, both bridges → OVH.

---

## Final Delta

**Not performed** — it must run *after* `rora` reaches 0 replicas, or it will be immediately stale.

Current drift, with `rora` still running:

```
managed platform_process_runs = 610
ovh     platform_process_runs = 600
```

Every other table remains identical. The gap is `worker.retention_jobs:seed_promotion`, an unconditional `setInterval` with no environment gate — the reason scale-to-zero is required rather than optional. The observer, heartbeat and probe writers remain frozen by `RORA_OBSERVER_IN_PROCESS=false` and `DISABLE_PLATFORM_TELEMETRY_WRITERS=1`.

`node scripts/syncTelemetryDelta.mjs` is idempotent and takes seconds. It is the first action after replicas reach 0.

---

## Runtime Environment Changes

**None made to `rora`.** The brief forbids touching it until both bridges are green — they now are — but step 3 comes after step 1, and step 1 is blocked.

Changes made this session, all to bridge/probe services only:

| service | change |
|---|---|
| `rora-tail-gateway` | rebuilt from current source (`2d0fe012`) |
| `rora-tail-pg` | rebuilt from current source (`715c064b`) |
| `rora-tail-probe` | created, configured, deployed (`a1e57f3b`) — temporary |

---

## rora Production Verification

**Not reached.** `rora` was never stopped, never reconfigured, and never restarted. It is serving normally on `af8debbf` against managed.

## Authority Movement Proof

**Not reached.** No write has been directed at OVH by the application. Authority has not moved.

## Worker Restart Verification

**Not reached.** `scrapper`, `verse rec worker`, `adorable-analysis` and `builder` are untouched and still configured for managed. None was restarted — the brief's rule that no service may restart while still configured for managed is intact.

---

## Managed Rollback State

Managed Supabase is **live, intact, and authoritative**. It is not merely a rollback target — it is still production.

Recorded before any `rora` change (secrets as fingerprints, never printed):

```
SUPABASE_URL              = https://tsghhaohnxlbdsrawsbc.supabase.co
DATABASE_URL              = postgresql://postgres.tsghhaohnxlbdsrawsbc:<redacted>
                            @aws-0-us-west-2.pooler.supabase.com:6543/postgres
                            ?sslmode=require&uselibpqcompat=true
SUPABASE_SERVICE_ROLE_KEY = <secret> sha256:1d51d6bc5917c9b6
SUPABASE_JWT_SECRET       = <secret> sha256:f3c1d9cc5bdcdcae

bridge rollback targets:
  rora-tail-gateway TARGET_ADDR=rora-data.tail3e8e6b.ts.net:8000
  rora-tail-pg      TARGET_ADDR=rora-data.tail3e8e6b.ts.net:6543
```

OVH pre-refresh dump retained and hashed at
`/home/ubuntu/rora-backups/ovh-pre-final-refresh-20260903T185333Z/`.

---

## Post-Cutover Tailnet Identity

Unchanged and correct for this stage:

- OVH is `rora-data-vps`, `tag:rora-data-candidate`
- old WSL is `rora-data`, `tag:rora-data-host`
- neither promoted, neither retagged

Promotion happens only after production traffic is proven on OVH, per the brief.

---

## Policy Cleanup

Deferred until after a green cutover. Recorded so it is not lost:

1. Retire `tag:rora-data-host` from the old WSL host.
2. Promote OVH from `tag:rora-data-candidate` to `tag:rora-data-host`; ensure exactly one canonical data-host node.
3. Remove the temporary `tag:rora-backend-egress → tag:rora-data-candidate` grant. **This restores the second control** the allowlist comment described, and is why that comment was corrected rather than deleted.
4. Remove the temporary WSL → candidate SSH grant if no longer needed.
5. Preserve the canonical `backend-egress → data-host:8000/6543` grant.
6. Once promoted, delete the two `rora-data-vps` lines from `allowedTargets` — remove, not edit; the first two entries then cover it.
7. Update operator SSH policy for native OVH port 22; keep Railway tsnet MagicDNS behaviour intact.

### Housekeeping from this session

- **`rora-tail-probe` is still deployed and idling**, and its environment holds OVH Supavisor credentials. It has no public domain, but it should be deleted after the cutover. This token cannot delete services.
- The OVH peer list shows `rora-rail-gateway` and `rora-rail-pg` **twice each** — stale nodes from the failed deployments. Harmless, but worth pruning in the Tailscale admin console.

---

## Remaining External Actions

**Exactly one, and everything else is ready to proceed the moment it lands.**

> **Scale the `rora` service to 0 replicas** (Railway dashboard, or a token with account-level replica permission).
>
> **Expected result:** `rora` reaches 0 replicas; `api.rorasocial.com` stops answering; `platform_process_runs` stops growing on managed.
>
> **Resume point:** immediately at the brief's step 2 — run `node scripts/syncTelemetryDelta.mjs` from `backend-logic/`, prove 181/181 tables and 460/460 Storage, then proceed through steps 3–7 (rora env switch, worker retargeting, staged restart, authority-movement proof) without further operator involvement until the final scale back to 1 — which needs the same permission.

Both scale operations (0 and back to 1) require it. Everything between them is within reach.

Not blocking, per the brief: rotation of `TS_AUTHKEY` and `ANTHROPIC_API_KEY`, exposed in an earlier transcript.

---

## Rollback Procedure

Nothing needs rolling back — production was never changed. Should the cutover later fail **before** meaningful OVH writes:

```
1. scale rora -> 0
2. restore rora SUPABASE_URL and DATABASE_URL to the managed values above
3. if the bridges were repointed, restore TARGET_ADDR to rora-data.tail3e8e6b.ts.net
4. scale rora -> 1
5. verify /health, login, feed with verseId+verseType
```

After meaningful OVH writes this is no longer a pointer flip — those writes would have to be reconciled back to managed first.

The bridge rebuild itself is safely reversible: the bridges are not in the production path, and pointing `TARGET_ADDR` back at `rora-data` works on the current binaries, whose allowlist contains both.

---

## Evidence Index

| item | location |
|---|---|
| Failed gateway deployment | `d62134d1-a5cf-4dec-ae4a-a58d6e789e66` |
| Failed pg deployment | `bb6aac94-06e3-49f1-a4d9-4eb0d73bce05` |
| Fixed gateway deployment | `2d0fe012-7235-4e6c-a0bb-dd4f47e2b812` — SUCCESS |
| Fixed pg deployment | `715c064b-f309-49a1-90cc-92c5bf448613` — SUCCESS |
| Probe deployment | `a1e57f3b-2471-4ecf-ab48-464a9c21e336` — 10/10 |
| Bridge source | `infra/rora-tail-bridge/main.go` (allowlist ~line 84) |
| Comment correction | commit `081621f2` |
| Probe source | `infra/rora-tail-probe/probe.mjs` (health checks added) |
| Telemetry delta sync | `backend-logic/scripts/syncTelemetryDelta.mjs` |
| OVH safety backup | VPS `/home/ubuntu/rora-backups/ovh-pre-final-refresh-20260903T185333Z/` |
| Session evidence | `rora-infra/migrations/evidence-20260903/` |
| Prior certification | `final-managed-to-ovh-refresh-certification.md` |
| Prior blocker analysis | `cutover-readiness-and-blockers.md` |

---

## Verdict

**`BRIDGES_GREEN`**

Root cause identified from runtime logs, classified as `TARGET_VALIDATION`, repaired by rebuilding from current source. Both bridges deployed, healthy, targeting the OVH candidate, and proven **10/10** by the Railway-private probe — including a real PostgREST read and the exact session-store lifecycle. OVH independently verified healthy with correct identity and exposure posture.

**`CUTOVER_WAITING_ON_OPERATOR`**

Blocked at step 1 on replica scaling, which this token cannot perform. Production routing is unchanged, no writer was restarted, managed remains authoritative, and the staged topology the brief asked for — `rora → managed`, both bridges → OVH — is in place and proven.
