# VPS Direct Tailnet Bind — Applied and Certified

Date: 2026-09-01
Executor: Claude Opus
Brief: `docs/parking.md` (Apply Direct Tailnet Bind + Full Re-Certification)

Managed Supabase remains production primary. No production service, variable, bridge target,
DNS record, or Vercel setting was changed. No cutover was performed.

---

## Executive Summary

The proven fix is applied to both candidate data ports and the candidate re-certifies **GREEN**.

Tailscale Serve terminated the tunnel's TCP connection inside `tailscaled`'s userspace network
stack. Because the Railway end (tsnet) is also userspace, every transfer crossed two userspace
TCP terminations in series. Both ports now publish directly on the node's Tailscale address, so
inbound tailnet traffic is handled by the host kernel through the `tailscale0` TUN.

| Measure | Serve (previous certification) | Direct bind (this pass) |
|---|---|---|
| 40 MiB single stream | **33 Mbit/s** | **723–792 Mbit/s** |
| Sustained single stream | 32.7 Mbit/s (13 transfers) | **792.0 Mbit/s** (281 transfers) |
| 5 MiB | 32.7 | **421–540** |
| 2.5 MiB | 38.9 | **409** |
| API p50 / p95 / p99 | 21 / 22 / 23 ms | **20 / 22 / 23 ms** |
| PG connect median | 96 ms | **71 ms** |
| `select 1` p50 / p95 | 23.3 / 24.6 ms | **17.3 / 18.1 ms** |
| transaction | 70.5 ms | **52.5 ms** |
| 1 MB result set | 187 ms | **121 ms** |
| 8 concurrent connections | 125 ms | **106–109 ms** |

Media improved **~23×**. The brief did not expect a database gain — "correctness and stability
are required", not speed — but Supavisor got roughly **25% better on every latency measure**,
because it was crossing the same double-userspace path.

Real Rora integration: **27/27 PASS**, fixtures `created=17 removed=17 leaked=0`.
Public exposure: **unchanged**, on both IPv4 and IPv6. Reboot: **fully automatic**, direct-bind
architecture restored with no manual command. `TS_DEBUG_MTU=1100` preserved throughout.

**Verdict: GREEN.**

---

## 1. Applied Configuration

`infra/supabase-bindings/docker-compose.rora-bindings.yml`, deployed to
`/opt/rora-data/supabase/` (backup: `docker-compose.rora-bindings.yml.before-directbind`):

```yaml
api-gw:
  ports: !override
    - "127.0.0.1:8000:8000/tcp"
    - "${RORA_TAILNET_IP}:8000:8000/tcp"

supavisor:
  ports: !override
    - "127.0.0.1:6543:6543"
    - "${RORA_TAILNET_IP}:6543:6543"
```

The session pool `:5432` remains unpublished on every interface, as before.

Two notes on how this was applied:

**The repository copy already contained this shape.** It predates the migration to Serve. It
also carried `${RORA_TAILNET_IP:-100.101.215.2}` — a default pointing at the **old WSL host's**
tailnet address. That default was removed rather than updated: a fallback that silently binds
the wrong host is worse than none, and an unset variable should fail the container start
loudly.

**Ordering matters and cost one failed attempt.** The first `docker compose up` returned
`failed to bind host port 100.115.119.16:6543: address already in use`, because Serve still
held the tailnet port. Serve must be disabled *before* the containers are recreated. The
aborted attempt also left `supabase-pooler` crash-looping (`restarts=9`,
`hostname: Temporary failure in name resolution`); `--force-recreate` cleared it. Recorded
because the pooler's error text points nowhere near the actual cause.

`docker compose down -v` was never used.

## 2. Serve Removal

```
tailscale serve --tcp=8000 off
tailscale serve --tcp=6543 off
tailscale serve status  ->  No serve config
tailscale funnel status ->  No serve config
```

## 3. Boot Graph

```
Linux boot
  -> tailscaled
  -> rora-tailscale-address.service   (polls tailscale0 for a 100.x address, up to 120s)
  -> rora-data-plane.service          (docker compose up -d; direct binds on the tailnet IP)
  -> CoreDNS / health
  -> READY
```

`rora-tailscale-serve.service` is **stopped and disabled**. The unit file is retained on disk,
plus a `.disabled-history` copy, per the brief's instruction to preserve rather than delete.
Nothing in `/etc/systemd/system/` references it any more.

**One dependency was strengthened, and this change made it necessary.** `rora-data-plane.service`
declared `Wants=rora-tailscale-address.service`. Under Serve the tailnet address was needed only
by the Serve unit, which waited for it itself, so a slow address was harmless to the data plane.
With a direct bind the address is load-bearing for **container startup** — Docker cannot publish
`100.115.119.16:8000` before that address exists, and the failure mode is a crash-looping
gateway rather than a clear error. It is now `Requires=`, so the data plane refuses to start
rather than starting broken. Backup: `rora-data-plane.service.before-directbind`.

## 4. Listener Matrix (§6)

| Assertion | Result |
|---|---|
| `127.0.0.1:8000` LISTEN | **PASS** |
| `100.115.119.16:8000` LISTEN | **PASS** |
| `127.0.0.1:6543` LISTEN | **PASS** |
| `100.115.119.16:6543` LISTEN | **PASS** |
| raw `:5432` not published | **PASS** |
| no wildcard `0.0.0.0` data listener | **PASS** |
| no wildcard `[::]` data listener | **PASS** |
| no public-IPv4 data listener | **PASS** |
| no public-IPv6 data listener | **PASS** |
| Serve `:8000` / `:6543` absent | **PASS** |
| Funnel off | **PASS** |

Every listening socket on the host: `0.0.0.0:22`, `0.0.0.0:41641`, `100.115.119.16:53`,
`100.115.119.16:61518`, `100.115.119.16:6543`, `100.115.119.16:8000`, `127.0.0.1:323`,
`127.0.0.1:6543`, `127.0.0.1:8000`, `127.0.0.53%lo:53`, `127.0.0.54:53`,
`40.160.137.98%ens3:68` (DHCP client), `[::1]:323`, `[::]:22`, `[::]:41641`,
`[fd7a:115c:a1e0::fa32:7711]:42799`. 12 containers, 0 unhealthy.

**One consideration for cutover, not a defect.** Under Serve, `:8000`/`:6543` were reachable on
the node's tailnet **IPv6** (`fd7a:…`) as well as its IPv4. Docker publishes on the IPv4 tailnet
address only, so those IPv6 listeners are gone. Every measurement in this pass went over IPv4
and the bridges resolve and connect correctly, so this is proven working — but a tailnet peer
that resolved only AAAA would now fail. Worth deciding deliberately before promotion: either
add a second publication on the tailnet IPv6, or record that IPv4 is the supported tailnet
transport.

## 5. Tailnet Access (§7)

No policy change was made or needed. Live policy re-read from the API and confirmed:

- `tag:rora-backend-candidate-egress` → candidate `tcp:8000`, `tcp:6543` — **the only grants**
- production `tag:rora-backend-egress` → candidate: still **denied** (executable assertion)
- candidate egress → `tag:rora-data-host`, `:5432`, SSH, `:53`: still **denied**

Both permitted paths were exercised end to end by the functional suites below.

## 6. Public Exposure (§8)

Scanned from outside the tailnet against the public IPv4:

| Port | Result |
|---|---|
| 8000 | **BLOCKED** |
| 6543 | **BLOCKED** |
| 5432 | **BLOCKED** |
| 53 | **BLOCKED** |
| 5000 | **BLOCKED** |
| 22 | OPEN — documented; awaiting the operator's Tailnet SSH proof |

IPv6 could not be scanned from outside because this workstation has no IPv6, so it is
established by listener and firewall evidence instead: the complete IPv6 listener set is
`[::]:22`, `[::]:41641`, `[::1]:323` and `[fd7a:…]:42799` — **nothing on
`2604:2dc0:222::114f`** — with `ip6tables -P INPUT DROP` and ufw6 allowing only OpenSSH plus
`tailscale0`. Stated as method, not scan.

**The direct tailnet bind created zero new public exposure.**

## 7. Gateway Functional Re-Certification (§9)

Through Railway probe → `rora-tail-gateway-vps` → direct tailnet `:8000`: readiness, PostgREST
read, write, read-back, RPC, service-role request, public bucket list, both private buckets,
disposable upload/download/delete, `streamStorageObject`, Range (`206`, correct
`content-range`), HEAD, and payloads to 40 MiB — **all PASS**. Fixtures cleaned.

## 8. Supavisor / PostgreSQL Re-Certification (§10)

Through Railway probe → `rora-tail-pg-vps` → direct tailnet `:6543`, transaction mode. Raw
`:5432` neither published nor used.

| Check | Serve | Direct bind |
|---|---|---|
| connect median | 96 ms | **71 ms** |
| `select 1` p50 / p95 | 23.3 / 24.6 ms | **17.3 / 18.1 ms** |
| parameterized p50 | 23.4 ms | **17.4 ms** |
| transaction | 70.5 ms | **52.5 ms** |
| 1 MB result set | 187 ms | **121 ms** |
| connection reuse (20 q, one client) | OK | **OK** |
| 8 concurrent connections | 125 ms | **106–109 ms** |
| session store lifecycle | PASS | **PASS** |
| session concurrency 12/12 | PASS | **PASS** |
| idle / reconnect | PASS | **PASS** |

Correctness and stability held, and latency improved ~25% across the board.

## 9. Real Rora Integration — 27/27 (§11)

`backend-logic/tests/privateDataPlane.integration.mjs` against the direct-bind configuration:

```
RESULT 27/27 checks passed
VERDICT GREEN — the real Rora backend works through the private data plane
FIXTURES created=17 removed=17 leaked=0
```

Covering `shared/db.js`, `shared/supabaseAdmin.js`, PostgREST read/write/RPC, public and private
Storage, Media Gateway, Range, HEAD, session store, Realtime contract and topic round-trip,
Railway-local Redis, and browser containment of the projection.

No environment gap was accepted as a pass. `media.no_storage_origin_leak` produced a real signed
reference on the public origin — `https://api.rorasocial.com/media/v1/o/…` — and
`containment.no_provider_origin_in_projection` passed with the media-projection variables
present.

## 10. Performance Method (§12)

Same Railway project, region and probe service as the previous certification; same VPS; same
bridges with `TS_DEBUG_MTU=1100`; same seeded objects; medians across repetitions; every request
bounded so a hang reports as a hang.

## 11. Managed vs VPS — Same Run (§13)

Measured seconds apart, from the same process, over the same Railway egress, same 2.45 MiB
object, 5 samples each:

| Origin | Median throughput | TTFB |
|---|---|---|
| Managed Supabase | **342.4 Mbit/s** (range 73.6–513.6) | 94 ms |
| **VPS direct tailnet bind** | **281.4 Mbit/s** | **39 ms** |

The candidate is now in the same performance class as managed on throughput and **2.4× better on
TTFB**. Managed's own spread across five samples in this run (73.6–513.6 Mbit/s) is wider than
the gap between the two medians, which is the honest way to read this: the two origins are no
longer meaningfully different for a user, where under Serve they differed by an order of
magnitude.

Full ladder, direct bind, WARM medians:

| Size | Mbit/s | TTFB |
|---|---|---|
| 512 B | 0.2 | 25 ms |
| 64 KiB | 16.6 | 31 ms |
| 1 MiB | 234.5 | 29 ms |
| 2.5 MiB | 409.2 | 32 ms |
| 5 MiB | 539.8 | 37 ms |
| 10 MiB | 585.5 | 48 ms |
| 40 MiB | **723.8** (best 759.1) | 146 ms |
| sustained single stream, 120 s | **792.0** (281 transfers) | — |

## 12. Concurrency

| Streams (5 MiB) | Aggregate |
|---|---|
| 1 | 458–504 Mbit/s |
| 2 | 332 Mbit/s |
| 4 | 382–574 Mbit/s |
| 8 | 388–470 Mbit/s |

**Read these with care.** A 5 MiB object now completes in **83–100 ms**, so these figures are
dominated by connection setup and scheduling rather than transfer, and aggregate no longer rises
with stream count the way it did under Serve. That is the expected consequence of removing a
per-connection ceiling: previously each stream was pinned at ~33 Mbit/s and adding streams was
the only way to use the path, so aggregate scaled to ~164. Now a single stream already reaches
~500–790 Mbit/s, near the ~1 Gbit/s raw WAN limit measured in the recon, and there is little
headroom left for concurrency to exploit. No stream failed, hung, or collapsed.

## 13. MTU Guard (§14)

| Regression guard | Result |
|---|---|
| single-stream no longer ~33–35 Mbit/s | **PASS** — 723–792 Mbit/s |
| no collapse at larger sizes | **PASS** — throughput rises monotonically 1 MiB → 40 MiB |
| 8-stream concurrency healthy | **PASS** — no failures |
| no payload hangs | **PASS** — every size returned, all bounded |
| `TS_DEBUG_MTU=1100` active | **PASS** — both bridges log `tunnelMTU=1100` |

`TS_DEBUG_MTU` was not retuned. The recon established that 1280 still blackholes even on the
kernel path and that the MTU problem is independent of the Serve problem.

## 14. Reboot Results (§15)

`sudo reboot`, then verified with **no manual start or repair command**:

| Plane | Result |
|---|---|
| SSH available | 23 s |
| IPv4 default | `40.160.137.1` |
| IPv6 global / default | `2604:2dc0:222::114f/128` / `2604:2dc0:222::1` |
| Tailscale address | `100.115.119.16` — **same address** |
| Docker | 29.7.2 |
| Containers up / unhealthy | **12 / 0** |
| Gateway loopback `:8000` | PASS |
| Gateway **tailnet** `:8000` | **PASS** |
| Supavisor loopback `:6543` | PASS |
| Supavisor **tailnet** `:6543` | **PASS** |
| raw `:5432` absent | PASS |
| CoreDNS | PASS |
| Serve `:8000` / `:6543` absent | **PASS** |
| Funnel off | PASS |
| `rora-tailscale-serve.service` | **disabled** |
| `rora-data-plane.service` | active |

Post-reboot from Railway: gateway request **HTTP 200**, `select 1` p50 **17.4 ms**, PG connect
**73 ms**, 8 concurrent connections **106 ms**, 40 MiB media **735.3 Mbit/s**, API p50 **20 ms**,
fixtures `surviving=0`.

**The boot graph restores the fast architecture, not the slow one.**

## 15. Browser Containment (§16)

5,974,571 bytes of the deployed frontend re-scanned. Absent: `40.160.137.98`, `rora-data-vps`,
`tail3e8e6b.ts.net`, `data.rorasocial.com`, `railway.internal`, `100.115.119.16`,
`rora-tail-gateway`, `rora-tail-pg`, `2604:2dc0`, `storage/v1/object`.

`supabase.co` and the unused anon JWT are still present — the pre-existing
`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` build constants. **Unchanged by this phase.**
Vercel was not modified.

## 16. Remaining Pre-Cutover Items

1. Remove `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` from the Vercel build.
2. Operator proves laptop → VPS Tailnet SSH, then public `:22` can close.
3. Decide the tailnet-IPv6 publication question in §4 above.
4. Delete the three candidate Railway services when certification closes — the project-scoped
   token has no `serviceDelete`.
5. `RORA_BRIDGE_RECON` is still set on the **candidate** gateway bridge. Harmless (health port,
   no public domain) but it should not travel to production bridges.

## 17. Promotion Readiness

| §18 GREEN criterion | State |
|---|---|
| Gateway `:8000` direct tailnet bind | **GREEN** |
| Supavisor `:6543` direct tailnet bind | **GREEN** |
| Serve disabled for both ports | **GREEN** |
| boot graph does not re-enable Serve | **GREEN** |
| public exposure matrix unchanged | **GREEN** |
| raw `:5432` unexposed | **GREEN** |
| candidate grants least-privilege | **GREEN** |
| Gateway functional suite | **GREEN** |
| PG / Supavisor functional suite | **GREEN** |
| real Rora integration 27/27 | **GREEN** |
| fixtures cleaned | **GREEN** |
| `TS_DEBUG_MTU=1100` active | **GREEN** |
| no large-payload blackhole | **GREEN** |
| single-stream materially improved | **GREEN** — 33 → 792 Mbit/s |
| performance acceptable vs same-run managed | **GREEN** |
| reboot restores direct-bind architecture | **GREEN** |
| no production service switched | **GREEN** |
| VPS remains private data-plane only | **GREEN** |

## 18. Verdict

**GREEN.** The candidate data plane is production-class: media throughput now sits between the
managed origin and the raw WAN ceiling, TTFB is better than managed, the database path improved
as a side effect, the integration suite passes 27/27 with no leaked fixtures, exposure is
unchanged on both address families, and a real reboot restores all of it unattended.

The single open performance question from the previous certification — a 10–14× large-media
regression against managed — is **closed**.

Stopping before production cutover, per §20.

## 19. Evidence Index

| Artifact | Path |
|---|---|
| Bindings with direct tailnet binds | `infra/supabase-bindings/docker-compose.rora-bindings.yml` |
| VPS backups | `docker-compose.rora-bindings.yml.before-directbind`, `rora-data-plane.service.before-directbind` |
| Disabled Serve unit (retained) | `/etc/systemd/system/rora-tailscale-serve.service` (+ `.disabled-history`) |
| Integration suite | `backend-logic/tests/privateDataPlane.integration.mjs` |
| Ladder / perf harnesses | `backend-logic/tests/vpsThroughputLadder.mjs`, `vpsCandidatePerf.mjs` |
| Root-cause recon | `docs/reports/infrastructure/railway-tsnet-throughput-recon.md` |
| Prior certification | `docs/reports/infrastructure/vps-railway-candidate-certification-report.md` |
