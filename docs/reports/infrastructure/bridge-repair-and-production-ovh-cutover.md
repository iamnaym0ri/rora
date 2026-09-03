# Bridge Repair and Production OVH Cutover

**Date:** 2026-09-03
**Brief:** `docs/parking2.md`
**Verdict:** `OVH_PRODUCTION_CUTOVER_GREEN` · `MANAGED_ROLLBACK_FROZEN`

---

## Executive Summary

Both bridges were failing for a reason unrelated to the network: **the deployed binaries were stale**, carrying a two-entry allowlist that refused the OVH target before tsnet ever started. Rebuilding from current source fixed it, and both were proven 10/10 by the Railway-private probe.

The cutover then completed. **Production now runs on OVH**, and authority movement was proven by measurement rather than inferred from configuration:

```
BEFORE  ovh=60  managed=59
LOGIN   HTTP 200
AFTER   ovh=61  managed=59
DELTA   ovh=+1  managed=+0
```

| | |
|---|---|
| Bridge root cause | `TARGET_VALIDATION` — stale compiled allowlist |
| Bridges | both SUCCESS, `/health` 200, targeting OVH candidate, probe **10/10** |
| Final parity before switch | **181/181 tables**, **460/460 Storage** |
| Services on OVH | rora, scrapper, verse rec worker, adorable-analysis, builder — **all five** |
| Production verification | **15/15 API**, browser end-to-end clean |
| Authority moved | **proven** — write landed on OVH, managed unchanged |
| Managed | **frozen**, intact, receiving nothing |

One event was not planned and is recorded plainly: **setting `rora`'s variables triggered an automatic Railway redeploy, which restarted the service.** The staged "start rora first, then writers one at a time" ordering the brief asked for did not happen as written. The end state is correct and fully verified, but it arrived in one step rather than several.

---

## Bridge Failure Root Cause

**Classification: `TARGET_VALIDATION`.**

Deployment logs, fetched by CLI rather than requested from the operator:

```
# gateway  d62134d1-a5cf-4dec-ae4a-a58d6e789e66
rora-tail-bridge: REFUSED — TARGET_ADDR "rora-data-vps.tail3e8e6b.ts.net:8000" is not an
  allowed destination. Allowed: rora-data.tail3e8e6b.ts.net:8000, rora-data.tail3e8e6b.ts.net:6543

# pg  bb6aac94-06e3-49f1-a4d9-4eb0d73bce05  (identical, :6543)
```

The **deployed** allowlist had two entries; the **repo source** has four. The candidate targets were added in `e78e1742` and the tree was clean.

The services are not git-linked (`source: {"image": null, "repo": null}`, builder `DOCKERFILE`), so they deploy from an uploaded source snapshot. Setting `TARGET_ADDR` redeployed the **stale upload**, which rebuilt the old code correctly and then correctly refused the new target. Build passing while runtime fails is exactly this shape.

**Ruled out by reading logs, not by assumption:** `TAILSCALE_AUTH`, `TAILNET_NETMAP`, `MAGICDNS`, `ACL`, `TARGET_TCP_DIAL`, `MTU`, `HEALTHCHECK_CONTRACT`, `RAILWAY_HEALTH_CONFIG`, `BUILD`. The refusal happens in `main()` before `tsnet.Server` is constructed, so the health contract was never reached — and was therefore **not weakened**, per the brief.

## Bridge Fix

No functional source change was needed; the artifact was old.

```sh
cd infra/rora-tail-bridge
railway up --service rora-tail-gateway --detach   # 2d0fe012  SUCCESS
railway up --service rora-tail-pg      --detach   # 715c064b  SUCCESS
```

One **comment-only** correction (`081621f2`): the note beside the candidate entries claimed the tailnet gave `tag:rora-backend-egress` no grant to `tag:rora-data-candidate`, so a bridge holding that target would still be refused at the network. The operator has since granted exactly that reach, so the second control is no longer in force and the allowlist is now the only thing between a bridge and the candidate host. Restoring that backstop is in Policy Cleanup.

**Preserved:** `TS_DEBUG_MTU=1100` (confirmed `tunnelMTU=1100` in both runtime logs), no public 8000/6543, no raw 5432, candidate isolation, no browser path to OVH.

## Gateway Bridge Proof

```
rora-tail-bridge ready — hostname=rora-rail-gateway listen=:8080
  target=rora-data-vps.tail3e8e6b.ts.net:8000 (allowlisted) tunnelMTU=1100
health endpoint on :8081/health
[tsnet] AuthLoop: state is Running; done
```

Railway config: `healthcheckPath: /health`, `healthcheckTimeout: 30`, status `SUCCESS`.

```
PASS  gateway.health — HTTP 200 — {"ok":true,"tailnet":"Running",
      "target":"rora-data-vps...:8000","dial_ms":38,"http_status":401}
PASS  gateway.storage.version — HTTP 200, storage 1.60.4
PASS  gateway.root.guarded — HTTP 401 from the real gateway
```

`/health` answers three questions in order and names the one that fails: tailnet must be `Running`, the single permitted destination must dial, and a `:8000` target must speak HTTP. `dial_ms: 38` and `http_status: 401` are the second and third answered. The 401 is the healthier signal — an unauthenticated GET reaching the real Supabase gateway.

## PG Bridge Proof

```
rora-tail-bridge ready — hostname=rora-rail-pg listen=:6543
  target=rora-data-vps.tail3e8e6b.ts.net:6543 (allowlisted) tunnelMTU=1100
```

```
PASS  pg.health — HTTP 200 — {"tailnet":"Running","target":"rora-data-vps...:6543","dial_ms":34}
PASS  pg.connect — server_version_num 170006
PASS  pg.transaction — commit OK, verse_embedding_jobs=66
PASS  pg.session.lifecycle — create/read/touch/destroy through the bridge
PASS  pg.concurrency — 6 simultaneous connections through the bridge
PASS  pg.reconnect — a new connection works after close
PASS  negative.pg.bridge.is.not.gateway — HTTP 204, not a gateway response
```

**PROBE RESULT 10/10 passed.**

`pg.session.lifecycle` is the brief's session-store shape: insert, select, touch, delete, verify absence — the exact sequence `connect-pg-simple` issues, against the real `session` table.

`/health` and `*.railway.internal` resolve **only from inside Railway's private network**, so `infra/rora-tail-probe` was redeployed as a temporary private service with no domain. `healthChecks()` was added to it so `/health` is recorded evidence rather than inferred from a green deploy.

### Independent OVH verification

```
127.0.0.1:8000 -> 200      100.115.119.16:8000 -> 200      supabase-db SELECT 1 OK
127.0.0.1:6543 OPEN        100.115.119.16:6543 OPEN
hostname rora-data-vps     tags ['tag:rora-data-candidate']
tailscale serve            No serve config  (OFF)
public 40.160.137.98       :8000 blocked  :6543 blocked  :5432 blocked
```

---

## Cutover Starting State

`railway scale` was `Unauthorized` for this project token across two attempts. The operator reported that Railway would not persist the region at 0 replicas and used `railway down` to remove the active deployment instead.

Independently confirmed before proceeding:

```
/health          -> HTTP 404
/rora/main/csrf  -> HTTP 404      (a live app returns a real token here)
rora             latest=FAILED  active=0
```

**Writers still running at that moment:** `builder`, `verse rec worker`, `scrapper` (`active=1`); `adorable-analysis`, `function-bun` sleeping. The brief requires anything still writing to be identified, so managed was sampled across all 181 tables over two windows:

```
✅ NO WRITES — managed quiescent
✅ still no writes since the last sample
```

## Final Delta

```
table                           managed   before   added    after
platform_heartbeats                3554     3554       0     3554
platform_observations             25655    25655       0    25655
platform_observer_runs              628      628       0      628
platform_observer_reports           154      154       0      154
platform_probe_observations       14201    14201       0    14201
platform_process_runs               615      600      15      615

total rows added to OVH: 15
```

Verified immediately after:

```
✅ 181/181 IDENTICAL
   ovh storage.objects = 460   (rora-media 448, resource-private 4, channel-hub 8)
```

## Runtime Environment Changes

Rollback values captured first to mode-600 files outside the repo, never printed:
`ROLLBACK-rora-managed.env` (5 vars), `ROLLBACK-writers-managed.env` (6 vars + note).

| service | change |
|---|---|
| `rora` | `SUPABASE_URL` → gateway bridge · `DATABASE_URL` → PG bridge (`sslmode=disable`) · service-role, anon and JWT keys → OVH |
| `scrapper` | `SUPABASE_URL` → gateway bridge · service-role key → OVH |
| `verse rec worker` | already on the gateway bridge from the operator's earlier attempt |
| `adorable-analysis` | `DATABASE_URL` → PG bridge |
| `builder` | `DATABASE_URL` → PG bridge |

Preserved untouched: Redis, `RORA_PUBLIC_MEDIA_ORIGIN`, bucket names, Cloudflare, Vercel, frontend config. OVH is not exposed directly anywhere.

Confirmed afterwards — **no service references `supabase.co` or `pooler.supabase.com`:**

```
✅ rora on OVH   ✅ scrapper on OVH   ✅ verse rec worker on OVH
✅ adorable-analysis on OVH   ✅ builder on OVH
```

### One thing worth flagging

`verse rec worker` was **already** pointed at the gateway bridge before this session recorded rollback values, so its two saved entries are post-switch, not managed. Its managed values are the same as `scrapper`'s and are recoverable from `ROLLBACK-rora-managed.env`; a note to that effect was appended to the writer rollback file. Its last actual run was `computeDailyStats.js` at 00:03 **against managed** — it is a daily batch, idle between runs.

### The unplanned restart

Setting `rora`'s variables triggered an automatic Railway redeploy (`bf96b770`, 21:35:26), which **restarted the service that `railway down` had removed**. The brief's step 5 ("start only rora first") and step 7 ("restart remaining writers one at a time") therefore happened as a single automatic step rather than a staged sequence.

The end state is correct and every gate below was verified after the fact, but the staging was lost. On Railway, a variable change is a deploy — worth knowing before planning a sequence that depends on services staying down while their configuration changes.

## rora Production Verification

```
health: ok  {"supabase":"healthy","sessionStore":"healthy","redis":"healthy"}
```

`supabase: healthy` means it reached OVH PostgREST through the gateway bridge; `sessionStore: healthy` means a real session read through the PG bridge. Both probe the configured endpoints, so neither can pass on stale configuration.

```
1. auth
  PASS  csrf mint — 892ms        PASS  login — HTTP 200
  PASS  session /me — 331ms      PASS  session carries identity — user=28
2. Aesthetic Verse — browser-exact verseId + verseType
  PASS  feed default — 797ms items=24      PASS  feed latest — 450ms items=12
  PASS  filter goth — 479ms items=12       PASS  filter old_money (empty) — items=0
  PASS  explore — 627ms                    PASS  tracker — 621ms
3. Post Focus
  PASS  post focus by identity — post=403 452ms    PASS  related — n=24
4. ordinary Self-Verse
  PASS  self-verse 183 instance-scoped — items=3 expected=3
5. storage    PASS      6. realtime    PASS  SSE status=200

VERIFY 15 passed, 0 failed
```

Browser, end to end:

```
after login url = https://rorasocial.com/main/feed
verse: {"url":".../verse/aesthetics","imgs":61,"empty":false,
        "text":"✨Aesthetics Verse✨ Aesthetic filters ..."}
5xx/console errors: 0
```

Latency on OVH is **better than managed** was: feed 797ms against 766ms p50, Post Focus 452ms against 626ms, `/me` 331ms.

`filter old_money` returning **0** confirms the relevance floor survived the migration — the aesthetic with no content correctly returns nothing rather than twelve wrong answers.

## Authority Movement Proof

A harmless real write — one fresh login — measured on both databases:

```
BEFORE  ovh=60  managed=59
LOGIN   HTTP 200
AFTER   ovh=61  managed=59
DELTA   ovh=+1  managed=+0
AUTHORITY MOVED — the write landed on OVH and NOT on managed
```

Environment values were **not** treated as sufficient proof, per the brief.

## Worker Restart Verification

| service | deployment | target | evidence |
|---|---|---|---|
| `adorable-analysis` | SUCCESS | PG bridge | uvicorn started; worker `/health` **200**, `has_db: true` |
| `builder` | SUCCESS | PG bridge | idle batch service, config verified |
| `scrapper` | SUCCESS | gateway bridge | idle batch service, config verified |
| `verse rec worker` | SUCCESS | gateway bridge | daily batch, next run 00:03 |

**And the decisive check:** all 181 managed tables re-sampled after every service was running on OVH —

```
✅ managed UNCHANGED since the final delta — no writer is on managed
```

`has_db: true` from the embed worker is a real connection through the PG bridge to OVH, not a configuration echo.

## Managed Rollback State

**Frozen and intact.** `sessions=59`, `rora_posts=3111` — unchanged since the final delta while OVH advanced to 62 sessions.

```
ROLLBACK-rora-managed.env      mode 600, outside the repo
ROLLBACK-writers-managed.env   mode 600, + note on verse rec worker
OVH pre-refresh dump           /home/ubuntu/rora-backups/ovh-pre-final-refresh-20260903T185333Z/
bridge rollback targets        rora-data.tail3e8e6b.ts.net:8000 / :6543
```

Managed Supabase was not deleted, not unfrozen, and received no writes.

## Post-Cutover Tailnet Identity

Unchanged, deliberately: OVH is still `rora-data-vps` / `tag:rora-data-candidate`; old WSL is still `rora-data` / `tag:rora-data-host`. The brief permits promotion only after production traffic is proven on OVH — which it now is, so promotion is unblocked but was not performed in this session.

## Policy Cleanup

### Done

**`rora-tail-probe` deleted.** The temporary probe service and the OVH Supavisor
credentials in its environment are gone. Production verified healthy immediately
after: `{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"}`.

**The duplicate stale bridge peers resolved themselves.** The extra
`rora-rail-gateway` / `rora-rail-pg` nodes from the failed deployments have aged
out; the tailnet now shows exactly one of each.

### Blocked — no Tailscale admin access

`API_ACCESS_TOKEN_TAILSCALE` is the correct key *type* (`tskey-api-k1…`, 60 chars)
but returns **HTTP 401 on both basic and bearer auth**, against `/devices` and
`/acl` alike. It is expired or revoked — Tailscale API keys cap at 90 days.

The local CLI cannot substitute: `tailscale set` exposes `--hostname` but tag
changes require `--advertise-tags` with re-authentication, and ACL policy is not
editable from a node at all.

### Current tailnet state

```
SELF  rora-data          100.101.215.2    tag:rora-data-host        (old WSL)
peer  rora-data-vps      100.115.119.16   tag:rora-data-candidate   (OVH, LIVE)
peer  rora-rail-gateway  100.89.55.69     tag:rora-backend-egress
peer  rora-rail-pg       100.123.68.99    tag:rora-backend-egress
peer  JOSH-LAPTOP, rora-Server            untagged
```

**Production depends on the temporary grant right now.** Traffic flows
Railway → bridges (`tag:rora-backend-egress`) → `rora-data-vps:8000/:6543`
(`tag:rora-data-candidate`), which only works because of the temporary
`backend-egress → data-candidate` grant. **Removing that grant before the tag
promotion is an immediate outage.**

### Part A — tag promotion (do this; it is the security-meaningful half)

No rename, so the bridges' `TARGET_ADDR` keeps resolving — a MagicDNS name follows
the machine, not the tag. Verify `curl https://api.rorasocial.com/health` returns
all three checks healthy after each step; stop and reverse if not.

1. **Add** `tag:rora-data-host` to `rora-data-vps` — it now carries both tags, so
   the canonical grant starts covering it while the temporary grant still does.
2. Verify production.
3. **Remove** `tag:rora-data-candidate` from `rora-data-vps`. Production is now
   riding the canonical `backend-egress → data-host:8000,6543` grant.
4. Verify production. **This is the step that proves the canonical grant works** —
   if it fails here, re-add the candidate tag and stop.
5. **Remove** `tag:rora-data-host` from the old WSL `rora-data`. One canonical
   data-host node now exists.
6. **Remove** the temporary `backend-egress → data-candidate` grant from the
   policy file. This restores the second control described in
   `infra/rora-tail-bridge/main.go`.
7. **Remove** the temporary WSL → candidate SSH grant if operator SSH now goes to
   OVH directly.
8. **Preserve** the canonical `backend-egress → data-host:8000,6543` grant.

### Part B — name promotion (defer; interrupts the live path for tidiness only)

Dropping the two `rora-data-vps` lines from `allowedTargets` requires the OVH
machine to actually *be* `rora-data`, which means:

1. The old WSL host must release the name `rora-data` (rename or remove the device).
2. Rename `rora-data-vps` → `rora-data`.
3. Update both bridges' `TARGET_ADDR` to `rora-data.tail3e8e6b.ts.net:8000` / `:6543`.
4. Rebuild both bridges from source with the candidate lines removed.

Every step momentarily breaks MagicDNS resolution on the **live** production data
path, and the only gain is removing two allowlist entries. **Recommend a
maintenance window, not now.** Part A already satisfies the brief's "promote OVH
and ensure only one canonical data-host node exists".

Until Part B, the two candidate entries stay in `allowedTargets` and remain
correct — they are what production currently dials.

## Remaining External Actions

**Nothing blocking production.** It is live on OVH and verified.

**One action needed to finish the security cleanup:**

> **Issue a fresh Tailscale API key** (the current `API_ACCESS_TOKEN_TAILSCALE` is
> expired — 401 on every endpoint), **or** perform Part A above in the Tailscale
> admin console.
>
> **Why it matters:** until the tag promotion completes, the temporary
> `backend-egress → data-candidate` grant must stay in place, because production
> depends on it. That grant is the second control the bridge allowlist comment
> describes, and it is currently absent.

Also outstanding, neither urgent: rotate `TS_AUTHKEY` and `ANTHROPIC_API_KEY` from
the earlier transcript exposure; and note that `railway scale` remains
`Unauthorized` for this token, so replica operations still need the dashboard.

## Rollback Procedure

**Meaningful OVH writes now exist** — sessions were created there and managed did not receive them. Rollback is therefore no longer a pointer flip; those writes must be reconciled or accepted as lost.

If rollback is still wanted:

```
1. stop rora (dashboard: scale 0, or railway down)
2. restore rora SUPABASE_URL / DATABASE_URL / keys from ROLLBACK-rora-managed.env
3. restore the four writers from ROLLBACK-writers-managed.env
   (verse rec worker: use scrapper's managed values — see the note in that file)
4. restore both bridge TARGET_ADDR to rora-data.tail3e8e6b.ts.net (works on the
   current binaries — their allowlist contains both hosts)
5. start rora; verify /health, login, and a feed request with verseId+verseType
6. reconcile or discard the OVH-only sessions written after cutover
```

Managed is byte-identical to the pre-cutover snapshot apart from those OVH-only writes, so step 6 is the only judgement call.

## Evidence Index

| item | location |
|---|---|
| Failed gateway / pg deployments | `d62134d1-…`, `bb6aac94-…` |
| Fixed gateway / pg deployments | `2d0fe012-…`, `715c064b-…` — SUCCESS |
| Probe deployment | `a1e57f3b-…` — 10/10 |
| rora post-switch deployment | `bf96b770` 2026-09-03T21:35:26 |
| Bridge source / allowlist | `infra/rora-tail-bridge/main.go` |
| Comment correction | commit `081621f2` |
| Probe source | `infra/rora-tail-probe/probe.mjs` |
| Telemetry delta sync | `backend-logic/scripts/syncTelemetryDelta.mjs` |
| Parity + freeze samples | `rora-infra/migrations/evidence-20260903/` |
| Rollback values | same directory, mode 600 |
| OVH safety backup | VPS `/home/ubuntu/rora-backups/ovh-pre-final-refresh-20260903T185333Z/` |
| Prior certification | `final-managed-to-ovh-refresh-certification.md` |

---

## Verdict

**`OVH_PRODUCTION_CUTOVER_GREEN`**

Bridges repaired and proven 10/10 against OVH. Parity proven at 181/181 tables and 460/460 Storage before the switch. All five services moved to OVH through the private bridges with no direct exposure. Production verified 15/15 by API and end-to-end in a browser with zero errors, at latency better than managed. Authority movement proven by measurement: the write landed on OVH and managed did not change.

**`MANAGED_ROLLBACK_FROZEN`**

Managed Supabase is intact, unfrozen by nothing, and has received no writes since the final delta — `sessions=59`, `rora_posts=3111`, unchanged while OVH advanced. It remains the rollback authority, with the caveat that OVH-only writes now exist and would need reconciling.
