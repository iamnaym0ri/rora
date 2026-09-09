# VPS Railway Candidate Certification

Date: 2026-09-01
Executor: Claude Opus
Brief: `docs/parking.md` (Railway → VPS Candidate Integration + Performance Certification)

No production cutover was performed. Managed Supabase remains primary. No production
environment variable was changed. The production bridges were not redeployed.

---

## Executive Summary

Railway can use the OVH candidate data plane exactly as the final architecture requires.
Two isolated Railway-private bridge services reach the VPS over a purpose-built least-privilege
tailnet identity, and the **real Rora backend integration suite passes 27/27 through them**.

Three findings decide the verdict, and only the third is unresolved:

1. **The MTU workaround is required on the OVH path too.** This was the open question the
   brief asked, and the answer is not the convenient one. At native MTU the path blackholes.
2. **Enabling IPv6 on the shared Docker network broke the gateway**, in a way that passed
   every container health check. Found and fixed during this pass.
3. **Single-stream media throughput is ~35 Mbit/s against managed's ~550.** API and database
   latency are *better* than managed; large-object delivery is materially worse. The
   bottleneck is identified below.

Verdict: **AMBER — not GREEN.** Every structural criterion passes; performance does not clear
§14's acceptance rule for large media without a mitigation decision.

---

## 1. Candidate Tailnet Egress Identity

`tag:rora-backend-candidate-egress`, owner `autogroup:admin`.

It exists because the policy **denies** `tag:rora-backend-egress` any access to
`tag:rora-data-candidate`, and that denial is what stops a production backend reaching a
half-certified database. Reusing the production tag would have required deleting the denial —
the one line most worth keeping. Two tags let a candidate bridge exist while the assertion
stays true.

On promotion this tag is retired, not widened.

## 2. Tailnet Grants

Added:

| src | dst | ports |
|---|---|---|
| `tag:rora-backend-candidate-egress` | `tag:rora-data-candidate` | `tcp:8000` |
| `tag:rora-backend-candidate-egress` | `tag:rora-data-candidate` | `tcp:6543` |

Deliberately absent: `tag:rora-data-host` (any port), `tcp:5432`, `tcp:22`, `:53`.

Executable assertions now in the policy, all passing server-side (Tailscale rejects the whole
file if any disagrees with the rules):

```
src tag:rora-backend-candidate-egress
  accept  candidate:8000, candidate:6543
  deny    candidate:5432, candidate:22, candidate:53,
          rora-data-host:8000, rora-data-host:6543,
          rora-data-host:5432, rora-data-host:4367
```

The pre-existing denial proving `tag:rora-backend-egress` cannot reach the candidate is
preserved unchanged.

### §16 Tailnet administration

The VPS previously reported `Tailscale SSH enabled, but access controls don't allow anyone to
access this device`. Cause: the only `ssh` rule targeted `autogroup:self`, and
`autogroup:self` means devices a user **owns** — a **tagged** device has no owner.

Added an `ssh` rule: `autogroup:admin` → `tag:rora-data-candidate`, users `autogroup:nonroot`,
action `accept`. `accept` rather than `check` because `check` needs a periodic browser
re-auth, and this rule's purpose is to be the path that still works once public `:22` closes.

The health warning is now gone. **`src` had to be `autogroup:admin`, not the `josh-laptop` /
`rora-server` host aliases used elsewhere in the file** — an `ssh` rule's `src` must be a
principal, and the API rejects a `hosts` entry with `"josh-laptop": hosts are not allowed`.
Host aliases are an IP concept; SSH authorization is an identity one.

Public `:22` remains open and is **not** closed by this pass — the brief requires an operator
laptop → VPS Tailnet SSH proof first, and that must be performed interactively by the
operator, from a device this session cannot originate traffic from.

## 3. Candidate Railway Services

| Service | id | Role |
|---|---|---|
| `rora-tail-gateway-vps` | `c668f951-…12dec` | Railway-private `:8080` → candidate `:8000` |
| `rora-tail-pg-vps` | `1f8fcf24-…01d11` | Railway-private `:6543` → candidate `:6543` |
| `rora-vps-probe` | `058dd736-…22637` | Railway-side test vantage |

None has a public domain. All three are Railway-private only.

Tailnet identities: **preauthorized, ephemeral, service-specific**, one key per service, 30-day
expiry, tagged `tag:rora-backend-candidate-egress`.

**Deviation from the brief, deliberate:** keys are **reusable**. Railway restarts a container
on redeploy, crash-loop and platform migration, and its filesystem is ephemeral, so tsnet has
no persisted node state and re-authenticates from `TS_AUTHKEY` on every start. A single-use key
would authenticate exactly once and leave the service permanently unable to restart.
`ephemeral: true` is the property that actually matters — nodes leave the tailnet when they go
offline, so redeploys do not accumulate identities. (Four stale nodes from redeploy churn were
removed by hand during this pass; the rest age out.)

## 4. Bridge Allowlist

The compiled-in allowlist in `infra/rora-tail-bridge/main.go` gained exactly two entries:

```go
"rora-data-vps.tail3e8e6b.ts.net:8000",
"rora-data-vps.tail3e8e6b.ts.net:6543",
```

This is a code change on purpose — the allowlist is the security control, not configuration.
Two independent controls now stand between a production bridge and the candidate: the binary
refuses an unlisted `TARGET_ADDR`, and the tailnet refuses `tag:rora-backend-egress` at the
candidate regardless of what the binary would dial.

`data.rorasocial.com` is **not** used: the split-DNS route still resolves it to the WSL host,
and tsnet cannot consume a split-DNS route at any version (proven in an earlier phase).

## 5. Bridge Health

Both reported readiness with the allowlist enforced:

```
rora-tail-bridge ready — hostname=rora-rail-gateway-vps listen=:8080
    target=rora-data-vps.tail3e8e6b.ts.net:8000 (allowlisted) tunnelMTU=1100
rora-tail-bridge ready — hostname=rora-rail-pg-vps listen=:6543
    target=rora-data-vps.tail3e8e6b.ts.net:6543 (allowlisted) tunnelMTU=1100
health endpoint on :8081/health
[tsnet] AuthLoop: state is Running; done
```

## 6. MTU A/B Results

The brief asked not to assume OVH needs the home path's workaround. It does.

| Mode | Result |
|---|---|
| **A — `TS_DEBUG_MTU=1100`** | Full sweep 512 B → 40 MiB, **twice**, zero blackholes, `PROBE-COMPLETE` both runs |
| **B — `TS_DEBUG_MTU=1280` (tsnet native default)** | **HUNG at the first ~2.45 MiB transfer.** No error, no timeout, no ICMP. Still stuck after 15 minutes |
| **A again** (revert) | Full sweep completed again — the difference is causal, not incidental |

Mode B is native: the bridge only supplies 1100 when `TS_DEBUG_MTU` is unset, and Tailscale's
own default tunnel MTU is 1280, so setting 1280 explicitly is equivalent to leaving it unset.
The A/B needed no code change.

The stall signature is identical to the one that produced the constant originally: everything
small crosses, the first multi-megabyte body never returns. Note that in mode B the checks
*before* the large transfer all passed — a suite that only moved small payloads would have
called mode B healthy.

**Recommendation for cutover: keep `TS_DEBUG_MTU=1100` on the VPS path.** Do not treat it as
home-path baggage to be dropped on promotion.

## 7. Gateway / Supabase API Tests (§9)

Through `rora-tail-gateway-vps`, all passing:

readiness · PostgREST read (`shared/db.js`, `shared/supabaseAdmin.js`) · exact count header
(3069) · disposable write · read-back-own-write · RPC (`control_plane_postgres_stats`) ·
service-role authenticated request · public bucket list · both private buckets reachable ·
disposable upload / download / delete · `streamStorageObject` · Range (`206`, correct
`content-range`) · HEAD · media-sized payloads to 40 MiB.

Fixtures: `created=17 removed=17 leaked=0`, plus `created=6 removed=6 surviving=0` for the
performance sweep.

## 8. Supavisor / PostgreSQL Tests (§10)

Through `rora-tail-pg-vps` on Supavisor transaction mode `:6543`. Raw `:5432` was neither
published nor used.

| Check | Result |
|---|---|
| connect latency (median of 5) | **96 ms** |
| `select 1` p50 / p95 | **23.3 / 24.6 ms** |
| parameterized query p50 | **23.4 ms** |
| transaction (begin/select/commit) | **70.5 ms** |
| 1 MB result set | **187 ms**, 1000 rows |
| connection reuse | 20 queries on one client, all served |
| 8 concurrent connections | 8/8 in **125 ms** |
| session store (`connect-pg-simple`) | construct, create → read → touch → destroy, 12/12 concurrent, reconnect across an idle gap |

## 9. Real Rora Integration (§11)

`backend-logic/tests/privateDataPlane.integration.mjs`, run from the Railway-private probe
against the candidate bridges, importing the **actual** production modules.

**RESULT 27/27 checks passed — VERDICT GREEN.**

Covered: `shared/db.js`, `shared/supabaseAdmin.js`, PostgREST read/write/RPC, public and
private Storage, Media Gateway (`streamStorageObject`, `mediaUrlForObject`,
`projectMediaDeep`), Range, HEAD, session store through `:6543`, Realtime contract surface and
topic round-trip, Railway-local Redis round-trip, and browser containment of the projection.

An earlier run reported 25/27. Both failures — `media.no_storage_origin_leak` ("no URL
produced") and `containment.no_provider_origin_in_projection` (leaked `railway.internal`) —
were **probe environment gaps, not candidate defects**: `projectMediaDeep` needs
`RORA_PUBLIC_MEDIA_ORIGIN` and a reference secret to rewrite a storage URL into a signed
`/media/v1/o/...` reference, and with neither set it falls back to `SUPABASE_URL`, which in the
probe *is* the bridge host. With the variables supplied, the projection produces
`https://api.rorasocial.com/media/v1/o/…` and both checks pass. Recorded because the failure
mode is misleading: it looks exactly like a containment leak in the data plane.

Redis stayed Railway-local (`redis.railway.internal:6379`) and was not altered.

## 10. Performance (§13)

Vantage: Railway-private probe → candidate bridge → Tailscale → OVH. Two mode-A runs.

| Measurement | Run 1 | Run 2 |
|---|---|---|
| API p50 / p95 / p99 | **21 / 22 / 23 ms** | 21 / 22 / 23 ms |
| API TTFB median | **21 ms** | 21 ms |
| download 1 MiB | 99.8 Mbit/s | 82.5 Mbit/s |
| download 5 MiB | 36.7 Mbit/s | 42.5 Mbit/s |
| download 40 MiB | 35.2 Mbit/s (ttfb 152 ms) | 34.8 Mbit/s (ttfb 167 ms) |
| upload 40 MiB | 224.5 Mbit/s | 23.9 Mbit/s |
| 1 / 4 / 8 concurrent 5 MiB streams | 35.2 / 93.8 / **164.8** Mbit/s | 26.4 / 101.3 / **163.8** Mbit/s |
| pg connect median | 96 ms | 96 ms |

Managed baseline measured **in the same runs, from the same vantage** (2.45 MiB, 5 samples):

| | median throughput | TTFB |
|---|---|---|
| Managed Supabase | **540.6 / 555.3 Mbit/s** | 81 / 49 ms |
| Candidate VPS | **57.2 / 40.1 Mbit/s** | **42 / 41 ms** |
| Old home self-host (prior phase) | 18–22 Mbit/s | — |

### Reading these numbers

**Latency is better than managed.** API p50 of 21 ms beats the brief's managed baseline of
~119 ms TTFB, and candidate TTFB (41–42 ms) beat managed (49–81 ms) in the same runs. Anything
interactive — feeds, posts, settings, chat — would feel the same or faster.

**Large-object throughput is ~10–14× worse**, and that is the one real regression. A 5 MiB
image is ~1.0 s against managed's ~0.07 s; a 40 MiB video is ~9.6 s against ~0.6 s.

**The bottleneck is per-connection, not the link.** One stream reaches ~35 Mbit/s; eight
streams aggregate **164 Mbit/s** from the same probe at the same moment. The path therefore
carries at least 4.7× what any single connection gets. Combined with the MTU result — where a
larger tunnel MTU does not merely slow down but blackholes — this points at the userspace tsnet
bridge's per-flow packet path, not at VPS CPU, disk, or OVH bandwidth. Upload variance
(224 vs 24 Mbit/s for the same 40 MiB) is consistent with a userspace forwarder under
scheduling pressure rather than a saturated link.

## 11. Browser Containment (§12)

Scanned 5,974,571 bytes of the **deployed** artifact (`https://rorasocial.com` index plus its
served asset bundles).

Absent: VPS IP `40.160.137.98` · `rora-data-vps` · `tail3e8e6b.ts.net` ·
`data.rorasocial.com` · `railway.internal` · `rora-tail-gateway` · `rora-tail-pg` ·
`100.115.119.16` · `100.101.215.2` · `:6543` · `:8000`.

**Present, and pre-existing: `https://tsghhaohnxlbdsrawsbc.supabase.co` and an anon JWT**
(`role=anon`, `ref=tsghhaohnxlbdsrawsbc`), inlined at build time into
`/assets/index-pqc8SJv_.js`.

Assessed rather than assumed: the bundle contains **no `createClient`, no `supabase.auth`, no
`/rest/v1/`, no `/storage/v1/`, no `/realtime/v1/`**, and the origin appears exactly once. So
these are dead build-time constants (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` baked in
and unused), not a live browser→Supabase data path. An anon key is public by design and
RLS-gated.

Severity: **low, but it violates §1's rule that the browser remain ignorant of Supabase**, and
it is not caused by this phase. Remove the `VITE_SUPABASE_*` variables from the Vercel build so
the strings stop being inlined. Worth doing before cutover, when the identifiers become
actively misleading.

Public authorities remain `rorasocial.com` and `api.rorasocial.com`.

## 12. 177 vs 178 Table Reconciliation (§15)

The extra table exists on the VPS only: **`public.storage_url_rewrite_log`**.

22 rows, owner `postgres`, RLS off, columns `id, run_at, old_origin, new_origin, table_name,
column_name, rows_updated`. It is the audit trail of the Storage origin rewrite performed
during the restore. It is referenced nowhere in the repository.

Classification: **migration artifact — local-only by design.** It records work done *to* the
restored copy, so it correctly does not exist upstream. It must not be replicated to managed,
and it should be expected again after the final cutover restore. Nothing was mutated to force
the counts to match.

## 13. Public Exposure (§17)

Measured from outside the tailnet against the public IPv4:

| Port | Service | Result |
|---|---|---|
| 8000 | Supabase gateway | **blocked** |
| 6543 | Supavisor | **blocked** |
| 5432 | raw PostgreSQL | **blocked** |
| 53 | CoreDNS | **blocked** |
| 5000 | Storage origin | **blocked** |
| 22 | SSH | **OPEN — documented** |

SSH is intentionally still public during testing; §16 forbids closing it before an operator
Tailnet SSH proof. Tailscale Serve reports all published ports as `(tailnet only)`; Funnel is
off.

Production bridges verified untouched — still `target=rora-data.tail3e8e6b.ts.net`,
`tunnelMTU=1100`. `api.rorasocial.com` and `rorasocial.com` both HTTP 200 throughout.

## 14. Known Risks

1. **Large-media throughput regression** (~35 Mbit/s per stream vs ~550). The acceptance
   decision in §14 of the brief is not mine to make alone; options are below.
2. **`TS_DEBUG_MTU=1100` is mandatory**, and a future change that drops it will not fail
   loudly — it will blackhole payloads above ~1 MiB while small requests keep working.
3. **Public SSH is open** on the VPS and cannot close until the operator proves Tailnet SSH.
4. **The frontend still carries the managed Supabase origin and anon key**, unused.
5. **The three candidate Railway services still exist and cost money.** The project-scoped
   token has no `serviceDelete`, so removing them is an operator action.
6. **A defect this pass introduced and fixed** (§16 below) shows the stack can come up with a
   broken gateway while every container reports healthy.

### The regression this pass introduced, found, and fixed

Giving the shared Compose network IPv6 (last pass, to let `supabase-db` reach the v6-only
managed endpoint) broke the gateway. Docker's resolver began answering **every** intra-stack
service name with an AAAA first, and envoy's clusters are `STRICT_DNS` with the default
`dns_lookup_family: AUTO`, which prefers IPv6 when an AAAA exists. Measured:

```
/rest/v1/            503 upstream connect error
/storage/v1/bucket   503 upstream connect error
/auth/v1/health      200
```

The difference is the upstreams, not envoy: `supabase-storage` and `supabase-rest` have **no
IPv6 listener** (`/proc/net/tcp6` header-only), while `supabase-auth` has 19 rows and therefore
worked. Envoy was dialling a ULA nothing was bound to. **Restarting envoy did not fix it** —
this is not stale DNS, it is a working AAAA pointing at a socket that does not exist.

Fix: move IPv6 to a dedicated network attached to `db` alone
(`infra/supabase-bindings/docker-compose.rora-ipv6.yml`). `db` keeps global IPv6 egress on
`eth1`; every other service name resolves A-only again; all routes return 200.

**Every container reported `healthy` in both states.** Container health checks are
loopback-local and never traverse envoy's upstream path, so the whole stack looked correct
while two of its three data routes were down.

## 15. Promotion Readiness

| §18 criterion | State |
|---|---|
| candidate gateway bridge healthy | **GREEN** |
| candidate PG bridge healthy | **GREEN** |
| both Railway-private only | **GREEN** |
| candidate tag/grants least-privilege | **GREEN** |
| production bridges untouched | **GREEN** |
| production egress denied from candidate | **GREEN** (executable assertion) |
| Gateway/PostgREST/RPC/Storage tests | **GREEN** |
| Supavisor/PG/session-store tests | **GREEN** |
| real Rora integration suite | **GREEN** 27/27 |
| fixtures cleaned | **GREEN** 0 leaked |
| browser containment | **AMBER** — pre-existing managed origin + anon key |
| MTU behaviour understood | **GREEN** — 1100 required, proven by A/B/A |
| no large-payload blackhole | **GREEN** at 1100 |
| performance vs managed | **AMBER** — latency better, large media 10–14× worse |
| 177-vs-178 explained | **GREEN** |
| public data ports closed | **GREEN** (SSH open, documented) |
| managed Supabase still primary | **GREEN** |
| old WSL rora-data untouched | **GREEN** |
| no production env switched | **GREEN** |
| VPS data-plane only | **GREEN** |

## 16. Verdict

**AMBER — candidate certification is structurally complete but performance is not cleared.**

Everything the brief asked to *build* works, and the real backend passes 27/27 through it. The
open question is §14's: would normal Rora usage show a meaningful regression? For interactive
use, no — it would be faster. For large media, yes, measurably.

Three ways forward, for an operator decision rather than an executor one:

1. **Accept and put a CDN in front of media.** The Media Gateway already routes media through
   `api.rorasocial.com`, so a cache sits naturally there and the per-stream limit stops
   mattering for repeat reads. Highest leverage, no data-plane change.
2. **Parallelise transfers**, which the numbers say works — 8 streams reach 164 Mbit/s. Costs
   client complexity and helps only chunkable reads.
3. **Replace the userspace bridge with a kernel-mode Tailscale path** on the Railway side.
   Biggest potential gain, biggest change, and it would need its own certification.

Not recommended: promoting as-is and discovering the regression on real video traffic.

## 17. Evidence Index

| Artifact | Path |
|---|---|
| Candidate tag, grants, ssh rule, assertions | `infra/tailnet/policy.hujson` (rollback: `policy.before-candidate-egress.hujson`) |
| Bridge allowlist | `infra/rora-tail-bridge/main.go` |
| IPv6 network fix | `infra/supabase-bindings/docker-compose.rora-ipv6.yml` |
| Integration suite | `backend-logic/tests/privateDataPlane.integration.mjs` |
| Performance / MTU probe | `backend-logic/tests/vpsCandidatePerf.mjs` |
| Prior pass | `docs/reports/infrastructure/vps-candidate-certification-closure-report.md` |

### Operator actions arising

1. Delete `rora-tail-gateway-vps`, `rora-tail-pg-vps`, `rora-vps-probe` when certification
   closes — the project token cannot.
2. Prove operator laptop → VPS Tailnet SSH, then close public `:22`.
3. Remove `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` from the Vercel build.
4. Decide the media-throughput mitigation before cutover.

No credential was printed, placed in argv, or passed through a shell in this pass. Self-hosted
keys were read from the VPS `.env` directly into the deploying process and handed to Railway's
API; auth keys went from the Tailscale API into Railway variables without being written down.
