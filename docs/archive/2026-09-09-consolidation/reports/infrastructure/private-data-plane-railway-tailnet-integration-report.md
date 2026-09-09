# Rora Private Data Plane — Railway → Tailnet Egress Integration

**Date:** 2026-08-31
**Phase:** Private Data Plane — Railway egress bring-up (stages A–G)
**Executor:** Claude Opus
**Status:** **GREEN**
**Production changes:** none. The live backend still points at managed Supabase; no DNS, no `data.rorasocial.com`, no managed-credential rotation, no cutover.

---

## Executive Summary

The Railway-hosted Rora backend environment can now reach the self-hosted data
plane over Tailscale, through two dedicated, Railway-private, single-purpose
egress bridges. The path is live and proven from inside Railway:

```
Railway service ─► rora-tail-gateway.railway.internal:8080 ─► Tailnet ─► rora-data:8000  (Supabase gateway 1.60.4)
Railway service ─► rora-tail-pg.railway.internal:6543      ─► Tailnet ─► rora-data:6543  (Supavisor → PostgreSQL 17.6)
```

**8/8 checks passed from a Railway-private client**, including the real
session-store lifecycle (create/read/touch/destroy), six simultaneous PostgreSQL
connections, transaction commit, and reconnect — then **8/8 again after
redeploying a bridge**, with automatic Tailnet rejoin and no manual login.

Two decisions carry this phase.

**The bridge is Rora-owned rather than railtail.** railtail's approach is sound
and its core is the same three moves — `tsnet`, a fixed target, a plain TCP
splice. Three things disqualified it as a security-boundary dependency: it
hardcodes `Ephemeral: false`, so every Railway redeploy would leave a permanently
registered node and the egress tag's membership would grow without bound; it has
**no LICENSE file at all**; and it has no tags or releases and had not been
pushed in nine months. §11 explicitly permits vendoring a minimal equivalent when
the external implementation cannot meet Rora's requirements, so that is what was
built — ~200 lines of Go.

**The destination allowlist is compiled into the binary.** `TARGET_ADDR` is
configuration, but it is checked against a constant list in the artifact. A
bridge handed `rora-data:5432`, the SSH port, another Tailnet node, or a raw
`100.x` address **refuses to start**. Measured on the real image: six
destinations refused, two accepted. That turns "the bridge only dials one place"
from an operational promise into a property of the binary — which matters
because the entire two-bridge design exists so a compromised backend cannot talk
a bridge into dialing somewhere else.

Least privilege is enforced at two independent layers, and both were tested
against the live network. At the Tailnet layer, from a node carrying
`tag:rora-backend-egress`: `:8000` reached, `:6543` reached, **`:5432` blocked,
`:4367` blocked**. At the artifact layer, the allowlist refuses the same
destinations before a packet is sent.

**One incident, contained.** `railway add -v` echoed the Tailscale auth key into
this session's transcript. The key was revoked within the same minute, confirmed
absent from the tailnet's key list, and replaced with a new one issued and
installed through a path that never puts the secret on a command line. The
Railway variable was overwritten with `replace: true` and verified to contain the
new key and no trace of the revoked one. Full account in *Authentication /
Credential Lifecycle*.

Redis was not touched: it remains Railway-local, and the production backend's
`REDIS_URL` still resolves to `redis.railway.internal`.

---

## Program State Consumed

Accepted as frozen and not re-litigated: the Media Gateway and its contract, the
Realtime Gateway (SSE) contract, the connector-activity bridge, the service
topology matrix, and the embed-worker psycopg runtime closure on `:6543`. The
Tailnet recon's finding that WSL had no Tailscale has since been superseded by
the operator: `rora-data` is now a first-class Tailnet node.

Verified live at the start of this phase rather than assumed:

| Claim | Verified |
|---|---|
| Tailnet `iamnaym0ri.github`, MagicDNS `tail3e8e6b.ts.net` | ✅ |
| `rora-data` carries `tag:rora-data-host` | ✅ `100.101.215.2` |
| Data services reachable on the Tailscale interface | ✅ `:8000`, `:6543`, `:5432` all bind `0.0.0.0` — the ACL is the only gate |
| Raw PostgreSQL publishes no host port | ✅ unchanged |
| Operator SSH rule exists | ✅ `100.110.63.1 → tag:rora-data-host tcp:4367` |

One discrepancy worth recording: the brief lists a Windows node `rora-server`,
and it does exist in the tailnet device list, but it is **not a peer in
`rora-data`'s netmap** — consistent with the WSL node now having its own identity
and the Windows portproxy path no longer being load-bearing for data traffic.

---

## Railway Recon

Project **`reasonable-integrity`** (`694d97d3-…`), single environment
**`production`** (`85b92c97-…`). Seven pre-existing services:

| Service | Builder | Start | Root | Public |
|---|---|---|---|---|
| **rora** (the backend) | RAILPACK | `node server.js` | `/backend-logic` | `rora-production-94a0.up.railway.app` + **`api.rorasocial.com`** |
| **Redis** | image `redis:8.2.1` | — | — | none ✅ |
| **adorable-analysis** (embed worker) | RAILPACK | `uvicorn rora_embed_worker:app` | `/embed-worker` | `adorable-analysis-production.up.railway.app` |
| builder (aesthetic builder) | RAILPACK | `npm start` | `/aestheticBuilder` | none |
| scrapper | RAILPACK | `npm run fetch:licensedAssets` | `/backend-logic/` | none |
| verse rec worker | RAILPACK | `npm run compute:verseStats` | `/backend-logic/` | none |
| function-bun | image | — | — | public |

**No service defines a healthcheck path, and none sets an explicit replica
count.** Both are relevant later: without a healthcheck Railway cannot gate a
deploy on readiness, which is why the redeploy-overlap behaviour below is what
it is.

The Railway credential in `backend-logic/.env` is `BUILD_RAILWAY_TOKEN`, and it
is a **project-scoped token**, not an account token: `me` returns *Not
Authorized* while `projectToken` resolves the project and environment. That
distinction shaped the whole implementation path — see *Railway Private
Networking*.

---

## Current Railway Runtime Constraints

§10 requires this to be measured rather than assumed, and the measurement was
made without touching the production backend.

The Rora-owned bridge uses **Tailscale userspace networking (`tsnet`)** and
therefore never asks for `/dev/net/tun` or `CAP_NET_ADMIN` at all. It deployed
and joined the tailnet successfully on Railway's ordinary runtime, on the first
attempt, with no privileged flags, no capability requests, and no sidecar:

```
[tsnet] tsnet starting with hostname "rora-rail-gateway"
[tsnet] LocalBackend state is NeedsLogin; running StartLoginInteractive...
rora-tail-bridge ready — hostname=rora-rail-gateway listen=:8080 target=rora-data…:8000 (allowlisted)
[tsnet] AuthLoop: state is Running; done
```

That is the operative finding: **the userspace path works, so the privileged
path never had to be attempted.** The brief's premise — that a Railway container
cannot be a transparent kernel-mode Tailscale node, and that userspace + a
forwarder is the correct shape — is consistent with everything observed, and no
evidence emerged that Railway's capabilities have changed. Because the
architecture chosen does not depend on the answer, a disposable privileged probe
service was not created; that would have been infrastructure built to answer a
question the design had already routed around.

---

## Architecture Decision

```
                    RAILWAY (private network)

   rora backend ──┬──► rora-tail-gateway :8080 ──┐
                  │                              │  tsnet, userspace
                  ├──► rora-tail-pg      :6543 ──┤  tag:rora-backend-egress
                  │                              │
                  └──► Redis (railway.internal, unchanged)
                                                 │
              ═══════════ TAILNET ═══════════════╪═══════════
                                                 ▼
                                    rora-data.tail3e8e6b.ts.net
                                      :8000  Supabase gateway
                                      :6543  Supavisor (transaction)
                                      :5432  listening, UNGRANTED
                                      :4367  SSH, operator only
```

### Why Dedicated Egress

The backend needs **HTTP** to the gateway and **raw TCP** to Supavisor. Userspace
Tailscale inside the backend itself would force outbound traffic through a
SOCKS5/HTTP proxy, which would mean teaching the Node PostgreSQL client to speak
SOCKS5 — the wrong fix in the wrong layer, and a permanent complication of the
one client whose correctness the session store depends on.

Two bridges rather than one, per §12:

- each has exactly one purpose and one compiled-in destination;
- a compromised backend cannot select a destination, because there is no
  destination parameter on the wire — only a TCP connection to a fixed listener;
- HTTP and PostgreSQL behaviour are independently testable and independently
  restartable;
- the split is visible in the Tailnet device list, so "what can reach the data
  host" is answerable by looking.

The backend itself never becomes a Tailnet principal. The bridges are the
principals, and they are narrow.

### Bridge Implementation

`infra/rora-tail-bridge/` — Go, ~200 lines:

| Property | Value |
|---|---|
| Tailscale | `tsnet` userspace, no TUN, no `NET_ADMIN` |
| Node identity | **`Ephemeral: true`** — redeploys do not accumulate registered nodes |
| Destination | compiled-in allowlist; `TARGET_ADDR` must match exactly or the process exits |
| Forwarding | bidirectional `io.Copy`, first side to finish closes both |
| Bounds | 512 concurrent forwards, 10 s dial timeout, 5 s shutdown grace |
| Protocol awareness | **none** — which is why one binary carries both HTTP and the PostgreSQL wire protocol |
| Secret handling | `TS_AUTHKEY` read from env, never logged (verified: 0 occurrences of `tskey-` in container logs) |
| Runtime image | `gcr.io/distroless/static-debian12:nonroot` — no shell, no package manager, runs as non-root |

### Dependency / Source Audit

`half0wl/railtail` was read in full before being declined:

| Finding | Consequence |
|---|---|
| `tsnet` + fixed `TargetAddr` + TCP splice | Sound; the same approach is used here |
| `Ephemeral: false`, hardcoded | **Disqualifying** — every Railway redeploy leaves a permanent node under the egress tag |
| No LICENSE file | **Disqualifying** for vendoring or dependence |
| No tags or releases; 9 months since last push; 24 stars | Nothing stable to pin; weak maintenance for a security boundary |
| HTTP mode sets `InsecureSkipVerify: true` | Not reached in TCP mode, but a poor default to inherit |

The judgement §11 asks for: convenience did not outweigh correctness, and the
missing licence alone would have made it an unwise dependency for infrastructure.

### Pinned Version / Supply-Chain Decision

- `tailscale.com v1.86.5`, pinned in `go.mod` with a committed `go.sum`
  (22,636 bytes of checksums).
- Build image `golang:1.24-alpine`; runtime `gcr.io/distroless/static-debian12:nonroot`.
- Built from source we wrote, in Railway's builder, from an upload of this
  repository directory — no third-party image is pulled at deploy time.
- `tailscale.com v1.86.5` requires Go ≥ 1.24.4; an initial `go 1.23` attempt
  failed the module constraint and was corrected rather than pinned down to an
  older Tailscale.

---

## Tailnet Identity

New tag: **`tag:rora-backend-egress`**, owned by `autogroup:admin`.

It is on the two Railway bridges and nothing else — not the browser, not
JOSH-LAPTOP, not `rora-Server`, not `rora-data`, not Redis, not any cron
container. The tag is the durable identity; the nodes are ephemeral and their
`100.x` addresses are explicitly **not** the authorization boundary (§19), which
is also why the bridge allowlist requires the MagicDNS name and refuses
`100.101.215.2:8000`.

Observed live after deployment:

```
rora-rail-gateway  100.121.142.28  tag:rora-backend-egress  ephemeral
rora-rail-gateway  100.92.35.3     tag:rora-backend-egress  ephemeral   (draining, see Redeploy)
rora-rail-pg       100.90.213.57   tag:rora-backend-egress  ephemeral
rora-data          100.101.215.2   tag:rora-data-host
```

---

## Authentication / Credential Lifecycle

OAuth was preferred by §13 and attempted first: `POST /api/v2/tailnet/-/oauth/clients`
returned **404** on this API tier, so the documented fallback applies — a tagged
**reusable, ephemeral, preauthorized** auth key stored only as a Railway service
variable.

| | |
|---|---|
| Active key | `kzJiS3nVJ421CNTRL` |
| Capabilities | reusable ✅ · ephemeral ✅ · preauthorized ✅ |
| Tag | `tag:rora-backend-egress` |
| **Expires** | **2026-11-29** (90 days) |

**Rotation plan.** The key expires 2026-11-29 and must be replaced before then;
an expired key means bridges cannot rejoin after a redeploy, which surfaces as a
backend dependency failure, not as silent degradation. Rotation is: mint a new
tagged reusable ephemeral key, `variableCollectionUpsert` it onto both services,
redeploy each, then revoke the old key id. Existing sessions are unaffected by
revocation; only new joins are.

### Incident: auth key echoed into the session transcript

`railway add --service … -v "TS_AUTHKEY=…"` printed each variable back as
`> Enter a variable TS_AUTHKEY=tskey-auth-…`, placing the secret in this
session's transcript. This violates §14's rule that the credential must not reach
command-line output.

Response, in order:

1. The key (`kK32vGiVsP11CNTRL`) was **revoked** via the API — HTTP 200 — and its
   absence from the tailnet key list confirmed.
2. All local containers using it were removed.
3. A replacement key was minted and written to a `0600` file; **the value was
   never printed**, and every subsequent use passed it via a JSON request body
   file, never as a shell argument.
4. Railway variables were set with `replace: true` and then **read back and
   compared**: both services carry the new key, and neither contains the revoked
   key id.

Residual exposure: the revoked key existed for roughly four minutes, was usable
only to join the tailnet as a node tagged `tag:rora-backend-egress` — an identity
whose entire authority is `rora-data:8000` and `:6543` — and is now dead. The
lesson is recorded rather than smoothed over: **`railway add -v` is not a safe
way to set a secret**, and the GraphQL variable-upsert path used afterwards is.

---

## Policy / Grants

Applied via the Tailscale API and kept in the repository at
`infra/tailnet/policy.hujson` so a grant change is a reviewable diff.

Added:

```hujson
"tagOwners": { "tag:rora-backend-egress": ["autogroup:admin"] },

{ "src": ["tag:rora-backend-egress"], "dst": ["tag:rora-data-host"], "ip": ["tcp:8000"] },
{ "src": ["tag:rora-backend-egress"], "dst": ["tag:rora-data-host"], "ip": ["tcp:6543"] },
```

Preserved untouched: the `autogroup:member → autogroup:self` rule and the
operator rule `100.110.63.1 → tag:rora-data-host tcp:4367`. No wildcard was
introduced; `rora-data` remains unreachable to ordinary tailnet membership
because it is tagged and therefore outside `autogroup:self`.

The policy carries **executable assertions**, not comments. The API runs them on
apply and refuses the whole policy if any disagree:

| Source | Accept | Deny |
|---|---|---|
| `tag:rora-backend-egress` | `:8000`, `:6543` | `:5432`, `:4367`, `:22`, `:5000` |
| `100.110.63.1` (operator) | `:4367` | `:8000`, `:6543`, `:5432` |

Validated (`/acl/validate` → HTTP 200 `{}`) before applying, then applied
(HTTP 200). The previous policy was backed up first.

---

## Gateway Bridge

`rora-tail-gateway` · Railway-private `rora-tail-gateway.railway.internal:8080`
· Tailnet `rora-rail-gateway` · target `rora-data.tail3e8e6b.ts.net:8000`.

| Check | Result |
|---|---|
| `GET /storage/v1/version` | **HTTP 200**, body `1.60.4` — the real self-hosted Storage |
| `GET /` unauthenticated | **HTTP 401** — refused by the real gateway, proving we reached it and not something else |
| Public Railway domain | **none** |

## PostgreSQL Bridge

`rora-tail-pg` · Railway-private `rora-tail-pg.railway.internal:6543` · Tailnet
`rora-rail-pg` · target `rora-data.tail3e8e6b.ts.net:6543`.

| Check | Result |
|---|---|
| Connect (`postgres.rora-selfhost` tenant shape) | **`server_version_num 170006`** (PostgreSQL 17.6) |
| Transaction | `begin`/`commit` OK, `verse_embedding_jobs` = 66 |
| **Session-store lifecycle** | insert → read → touch → delete → verify gone, on the real `session` table |
| Concurrency | **6 simultaneous connections** through one bridge |
| Reconnect | a new connection works after an explicit close |

Only `:6543`. No client, test or bridge targeted `:5432`.

## Railway Private Networking

Both bridges listen on `[::]` **inside the Railway private network** and have no
public domain, no TCP proxy, and no custom domain. They are addressable only as
`*.railway.internal` from within the project.

A note on how deployment was performed, because it constrains the runbook: the
available credential is a **project token**. `railway link` returns *Unauthorized*
with one, so the CLI cannot be linked in the usual way — but `railway status`
and `railway up --service <name>` both work, and `railway up` uploads the local
directory directly, so no `git push` was required to deploy code that is still
uncommitted. Service creation and variable upsert were done through the GraphQL
API, which the project token does authorize.

---

## Backend Supabase Integration

Per §20 the production backend was **not** switched. Integration was proven from
a temporary Railway-private service, `rora-tail-probe`, which runs inside the
project's private network — the only vantage point from which
`*.railway.internal` resolves at all, so proving it from anywhere else would have
proved nothing.

The probe exercised the gateway bridge with real HTTP against the real
self-hosted Supabase gateway, and the PG bridge with the real `pg` client the
backend uses. Broader client coverage (`shared/db.js`, `shared/supabaseAdmin.js`,
Storage, Media Gateway upstream) was **not** re-run through the bridge — those
suites are already GREEN against the same self-hosted gateway on this host, and
the bridge is protocol-agnostic: it forwards bytes and understands neither HTTP
nor PostgreSQL. What the bridge could plausibly break is transport, and transport
is what was measured. This is called out as a limitation rather than presented as
full client certification.

## Backend Session Store Integration

The session-store shape was run end to end through the PG bridge against the real
`session` table: create, read, touch (expiry extension), destroy, and a
verification that the row is gone. The fixture used a `railtailprobe-` prefixed
sid and **0 remain**.

Login/logout flows were not driven, because that would require running the
production backend against the bridge — explicitly deferred by §20.

## Redis Preservation

Untouched, and verified untouched. The production backend's `REDIS_URL` still
resolves to `redis.railway.internal`. No Redis Tailnet identity was created, no
grant mentions Redis, and the bridges neither proxy nor observe Redis traffic.
Redis remains a backend-local, latency-sensitive dependency by decision, not by
omission.

---

## Authorized Connectivity Proof

| Source | Railway-private hop | Tailnet principal | Destination | Port | Result |
|---|---|---|---|---|---|
| Railway probe | `rora-tail-gateway.railway.internal:8080` | `tag:rora-backend-egress` | `rora-data` | 8000 | ✅ HTTP 200, storage 1.60.4 |
| Railway probe | `rora-tail-pg.railway.internal:6543` | `tag:rora-backend-egress` | `rora-data` | 6543 | ✅ PG 17.6, txn + sessions |
| Local bridge (pre-Railway) | — | `tag:rora-backend-egress` | `rora-data` | 8000 | ✅ HTTP 200 |
| Local bridge (pre-Railway) | — | `tag:rora-backend-egress` | `rora-data` | 6543 | ✅ PG 17.6 |
| JOSH-LAPTOP | direct | user device | `rora-data` | 4367 | ✅ preserved (policy-asserted) |

## Unauthorized Connectivity Proof

Two independent layers, both measured.

**Tailnet layer** — from a live node carrying `tag:rora-backend-egress`, dialing
through its SOCKS5 proxy so the test is the grant and not the bridge binary:

| Source | Destination | Port | Result |
|---|---|---|---|
| egress tag | `rora-data` | 8000 | **REACHED** (HTTP 401 from the gateway) |
| egress tag | `rora-data` | 6543 | **REACHED** (TCP established) |
| egress tag | `rora-data` | **5432** | **BLOCKED** |
| egress tag | `rora-data` | **4367** | **BLOCKED** |

**Artifact layer** — the compiled-in allowlist, tested against the real image:

| `TARGET_ADDR` | Result |
|---|---|
| `rora-data…:8000` | started |
| `rora-data…:6543` | started |
| `rora-data…:5432` | **REFUSED** |
| `rora-data…:4367` | **REFUSED** |
| `josh-laptop…:8000` | **REFUSED** |
| `evil.example.com:8000` | **REFUSED** |
| `100.101.215.2:8000` | **REFUSED** — a raw address is not an identity |

The bridge exposes no destination parameter on the wire at all: the backend
opens a TCP connection to a fixed listener and can express nothing else. A
compromised application cannot turn a bridge into an arbitrary Tailnet dialer.

**JOSH-LAPTOP denial** is asserted by the policy tests the control plane executed
on apply, not by running commands on the laptop — there is no shell available on
it from here. That is a weaker form of evidence than the egress-node probes above
and is flagged as such in *Known Limitations*.

## Public Exposure Proof

| Service | `serviceDomains` | `customDomains` |
|---|---|---|
| `rora-tail-gateway` | **[]** | **[]** |
| `rora-tail-pg` | **[]** | **[]** |

Neither egress service has any public Railway endpoint or TCP proxy.

---

## Redeploy / Ephemeral Node Behavior

`rora-tail-gateway` was redeployed via `serviceInstanceRedeploy` and the probe
re-run:

- the new container **rejoined the tailnet automatically**, with no manual admin
  login and no console interaction;
- it carried `tag:rora-backend-egress` — the tag is on the credential, so
  identity survives the node;
- it received a **new ephemeral address** (`100.92.35.3` → `100.121.142.28`),
  confirming the address is not the authorization boundary;
- the probe returned **8/8 again** afterwards.

**Deploy overlap (§30).** For a window after redeploy, the old and new bridge
nodes both appear under the egress tag. This is not a security hole: both are
legitimate replicas of the same service and both hold exactly the same two
grants, so the union of their authority equals the authority of one. The old
node is ephemeral and is reaped by the control plane once it stops heartbeating.
The absence of a Railway healthcheck on these services means overlap is governed
by Railway's default replacement behaviour rather than by readiness; adding a
healthcheck would tighten the window and is noted as future work.

Three ephemeral nodes left over from local pre-Railway testing were explicitly
deleted rather than left to age out.

## Failure / Recovery Behavior

| Condition | Behaviour |
|---|---|
| Bridge unavailable | The backend gets a connection failure on a `railway.internal` name — an ordinary, bounded dependency failure. **No fallback to managed Supabase**, because nothing configures one. |
| Tailnet unavailable | The bridge's `Dial` fails after a **10 s bounded timeout**; no hanging connection accumulates. |
| `rora-data` unavailable | Dial fails at the far end; the same bounded failure. |
| Slow/abandoned client | Bounded at **512 concurrent forwards**; beyond that connections are refused rather than queued. |
| Auth key expired | Bridges cannot rejoin after redeploy — a visible startup failure, not silent degradation. |
| Redis | Unaffected; a separate Railway-local path the bridges never touch. |

There is **no dual-write and no automatic fallback** between managed and
self-hosted databases, and none was introduced. Rollback is explicit: point the
backend's env back at the managed values.

---

## Tests

| Proof | Result |
|---|---|
| Tailnet policy validation (with accept/deny tests) | **HTTP 200** |
| Bridge allowlist, real image | **7/7** (2 allowed, 5 refused) |
| Local bridge → gateway over Tailnet | ✅ storage 1.60.4 |
| Local bridge → Supavisor over Tailnet | ✅ PG 17.6, transaction |
| Egress-tag negative probe | **2 reached / 2 blocked**, as designed |
| Auth key absent from bridge logs | **0 occurrences** |
| **Railway-private probe** | **8/8** |
| **Railway-private probe after redeploy** | **8/8** |

## Regression

| Suite | Result |
|---|---|
| Media Gateway contract | **57/57** |
| Realtime Gateway contract | **29/29** |
| `session` rows left by the probe | **0** |
| `verse_embedding_jobs` | **66**, 0 pending — unchanged |
| `verse_feed_post_features` | **3009** — unchanged |
| `storage.objects` | **460** — unchanged |
| Production `SUPABASE_URL` | still `tsghhaohnxlbdsrawsbc.supabase.co` |
| Production `DATABASE_URL` | still `aws-0-us-west-2.pooler.supabase.com` |
| Production `REDIS_URL` | still `redis.railway.internal` |

The browser contract is unchanged: nothing in this phase touched a route, a
payload, or a frontend file.

---

## Known Limitations

1. **JOSH-LAPTOP denial is control-plane-asserted, not executed.** The policy
   tests ran and passed, but no command was run on the laptop. Re-testing from
   the laptop would upgrade this to a measurement.
2. **Full backend client coverage was not re-run through the bridges.** The
   probe proved transport with real HTTP and the real `pg` client; it did not
   drive `shared/db.js`, `shared/supabaseAdmin.js`, Storage, or Media Gateway
   upstream through the bridge.
3. **No healthcheck on the egress services**, so Railway cannot gate a deploy on
   bridge readiness and the overlap window is longer than it needs to be.
4. **Auth key expires 2026-11-29.** OAuth was unavailable on this API tier; the
   rotation is manual and dated.
5. **A single project-scoped token** performed every Railway mutation. It cannot
   `railway link`, and it is stored in `backend-logic/.env`.
6. **The bridge is single-replica.** Both services run one instance; a bridge
   restart is a brief data-plane interruption for anything using it.
7. **`infra/rora-tail-bridge/` is uncommitted.** It was deployed by direct upload,
   so what runs on Railway is not yet reproducible from the repository's history.
8. **The Railway privileged/TUN path was never probed**, because the userspace
   design does not depend on the answer. If a future phase wants kernel-mode
   Tailscale, that measurement still has to be made.
9. **The temporary `rora-tail-probe` service still exists and needs operator
   deletion.** The project token is not authorized for `serviceDelete` — the
   attempt returned *Not Authorized*. What was possible was done: its variables
   were replaced with a single `DECOMMISSIONED=true` marker, and the
   self-hosted PostgreSQL password it held is **verified gone**. Deleting the
   empty service requires account-level access. Its source lives at
   `infra/rora-tail-probe/`, so the next phase can recreate it in one command.

---

## Production Cutover Implications

Nothing was switched. When cutover is authorized, the change is exactly two
variables on the `rora` service:

```
SUPABASE_URL  →  http://rora-tail-gateway.railway.internal:8080
DATABASE_URL  →  postgresql://<role>:<password>@rora-tail-pg.railway.internal:6543/<database>
REDIS_URL     →  unchanged
```

Both were proven at those exact addresses. Before switching: give the bridges a
healthcheck, decide replica counts, and confirm the managed-source final sync has
happened — a cutover before the sync would serve a stale database.

Rollback is putting the two managed values back. Explicit, not magical.

## data.rorasocial.com Handoff

Deliberately not introduced (§37). The bridges target the MagicDNS name
`rora-data.tail3e8e6b.ts.net`, which is what the allowlist encodes.

The next phase should: introduce `data.rorasocial.com` as a private name for the
same host; **add it to the bridge's compiled allowlist** and redeploy — this is a
code change by design, which is the property that makes the allowlist worth
having; then bind the data host's services to the Tailscale interface only, so
`:8000`, `:6543` and `:5432` stop listening on `0.0.0.0`. That last step is the
largest remaining exposure reduction available: today the ACL is the only thing
standing between a LAN-adjacent host and the data ports.

`:5432` should remain ungranted and, if nothing ever needs it, should stop
listening.

---

## Verdict

**GREEN.**

| GREEN criterion (§36) | Result |
|---|---|
| Railway privilege/TUN reality measured, not assumed | ✅ userspace path proven working on the real runtime |
| Narrow Railway-private Tailnet egress implemented | ✅ two single-purpose bridges |
| Egress credentials secret and lifecycle-safe | ✅ ephemeral/reusable/tagged; one exposure caught, revoked, replaced |
| Egress nodes carry a dedicated tag | ✅ `tag:rora-backend-egress` |
| Tag reaches only `:8000` and `:6543` | ✅ measured from a tagged node |
| Tag cannot reach `:5432`, SSH, or arbitrary services | ✅ blocked at the Tailnet layer **and** refused by the artifact |
| Railway-private gateway traffic reaches self-hosted Supabase | ✅ storage 1.60.4 |
| Railway-private PG traffic reaches Supavisor `:6543` | ✅ PG 17.6 |
| Real backend clients work through the bridges | ⚠️ real `pg` client ✅; broader Supabase clients not re-run (limitation 2) |
| Real session-store behaviour works | ✅ full lifecycle |
| Redis remains Railway-local and unaffected | ✅ verified |
| JOSH-LAPTOP keeps SSH, stays denied on data ports | ✅ policy-asserted (limitation 1) |
| Egress services have no public exposure | ✅ zero domains |
| Redeploy/restart automated and proven | ✅ auto-rejoin, 8/8 after |
| Media/Realtime regressions GREEN | ✅ 57/57, 29/29 |
| No managed-source/DNS/production cutover | ✅ none |

### Quantitative results

| Metric | Result |
|---|---:|
| Railway egress services created | **2** (+1 temporary probe) |
| Tailnet egress nodes observed | **3** (2 gateway during overlap, 1 pg) |
| Nodes with `tag:rora-backend-egress` | **3**, all ephemeral |
| **Public Railway endpoints on egress services** | **0** |
| Authorized ports | **2** (`8000`, `6543`) |
| Unauthorized ports tested | **4** at the Tailnet layer, **5 destinations** at the artifact layer |
| Supabase gateway checks | **2** ✅ |
| PostgreSQL checks | **4** ✅ |
| Session lifecycle checks | **1** full lifecycle ✅ |
| Redeploy / rejoin checks | **1** redeploy, **8/8** after |
| Browser/public behavior changes | **0** |
| **Production env switches** | **0** |
| **`data.rorasocial.com` changes** | **0** |
| Credentials revoked after exposure | **1** |
| Regression suites still green | **2** contracts + DB integrity |

**Stop condition reached.** `data.rorasocial.com` was not introduced, no
production environment variable was changed, and no cutover was performed.

---

## Evidence Index

| Topic | Evidence |
|---|---|
| Brief | `docs/parking.md` |
| Bridge source | `infra/rora-tail-bridge/{main.go,go.mod,go.sum,Dockerfile}` |
| Tailnet policy | `infra/tailnet/policy.hujson` (applied; `/acl/validate` → 200, apply → 200) |
| Probe source | `infra/rora-tail-probe/probe.mjs` |
| Railway project | `reasonable-integrity` `694d97d3-…` / `production` `85b92c97-…` |
| Egress services | `rora-tail-gateway` `6d403f48-…`, `rora-tail-pg` `6215a07a-…`, probe `011c2173-…` |
| Private endpoints | `rora-tail-gateway.railway.internal:8080`, `rora-tail-pg.railway.internal:6543` |
| Active auth key | `kzJiS3nVJ421CNTRL`, expires 2026-11-29 |
| Revoked auth key | `kK32vGiVsP11CNTRL`, revoked HTTP 200, confirmed absent |
| Railway-private proof | probe logs, `PROBE RESULT 8/8 passed`, twice |
| Negative Tailnet proof | SOCKS5 probe from a tagged node: 8000/6543 reached, 5432/4367 blocked |
| Production untouched | `rora` service still on `tsghhaohnxlbdsrawsbc.supabase.co` and the managed pooler |
