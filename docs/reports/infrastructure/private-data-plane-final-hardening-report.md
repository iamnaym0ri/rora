# Rora Private Data Plane — Final Hardening (Warm Standby)

**Date:** 2026-08-31
**Phase:** Standby-grade hardening — scope A–O of the brief
**Executor:** Claude Opus (Lane 1, parallel with Codex Lane 2)
**Status:** **GREEN-PENDING-OPERATOR-ACTION**
**Production changes:** none. Managed Supabase remains primary and untouched.

---

## Executive Summary

Every non-interactive hardening task is done. What remains is a short list of
things a human has to do, written up in
`docs/reports/infrastructure/OPERATOR-ACTIONS.md` with exact commands,
verification and rollback for each.

The work that moved the needle:

- **`:5432` is gone from the host.** Not denied — absent. There is no session-pool
  socket on any interface, so the ACL is no longer the only thing standing
  between the egress identity and the session pool.
- **DNS authority narrowed from five devices to two.** The `autogroup:member`
  grant was giving `:53` to the operator's phones, iPad and sysd3ck, and — because
  a grant creates visibility in both directions — had expanded `rora-data`'s
  netmap from one member device to five. It is now two named hosts, and the
  netmap shrank from 11 peers to 5.
- **The bridges have readiness that means something.** `/health` distinguishes
  process-alive from tailnet-authenticated from target-reachable, and the gateway
  additionally proves something speaks HTTP on the far end. Both report
  `ok:true` with a 72 ms dial.
- **Two live proofs that had never exited now exit in 2–3 seconds**, and fixing
  them turned up a real production bug: a failed Redis init left an **orphaned
  ioredis client retrying forever** with no reference to it.
- **The test suite matches the final topology.** 8/8 suites, **210/210 checks**,
  all exiting cleanly in ~29 seconds. Previously two hung for 240 s each and the
  topology proof reported 19/25 because six checks failed for the reason the
  design intends.
- **A standby health surface exists** — one command, JSON or human-readable,
  covering nine planes including bridge readiness and credential expiry.

Three findings were not on the brief's list and matter more than some things that
were:

1. **A live Anthropic API key is hardcoded in `C:\wsl-watchdog.ps1`**, a
   world-readable file executed at every logon. **Revoke it** — Operator Action 1.
2. **The Tailscale API token expires 2026-09-01 03:53 UTC**, within hours of this
   report. Every Tailscale operation in the program depends on it — Action 6.
3. **code-server is open on the LAN** at `192.168.88.209:8080` — browser VS Code
   with a terminal, on the machine holding the standby. The data-plane lockdown
   did not cover it because `:8080` is not a data port — Action 8a.

The HA question was answered by measurement rather than assumption, and the
answer was **no**: two replicas did not share load, so the second one bought
nothing. See *Bridge HA Decision*.

---

## Strategic Role: Warm Standby

```
Managed Supabase   PRIMARY, authoritative, untouched
rora-data          WARM STANDBY — restart-safe, least-privilege, observable
```

The ~27 Mbit/s home upload ceiling established in the performance report is a
constraint on a *full cutover with media*, not on standby readiness. A standby's
job is to be correct, current and recoverable; it is not serving user media
today, and the throughput that would matter if it were is a decision for the
media-architecture phase.

No replication object of any kind was created by this lane.

---

## Program State Consumed

Both prior reports were read in full. Carried forward as settled:

| Fact | Source |
|---|---|
| Managed media 260 Mbit/s vs self-hosted 18.7, TTFB within 6 ms | performance report |
| The 1.22 Mbit/s figure was an arithmetic error, superseded | performance report |
| Home upload ~27 Mbit/s is the ceiling; Wi-Fi is not the cause | performance report |
| `TS_DEBUG_MTU=1100` fixes a real blackhole on the **direct** path | private-DNS + performance reports |
| tsnet never consults `nm.DNS.Routes`; §18 fallback stands | private-DNS report |
| Private DNS, split DNS, public NXDOMAIN | private-DNS report |

`TS_DEBUG_MTU=1100` is retained unchanged. No MTU sweep was run: the ISP ceiling
dominates, and the brief explicitly declines to make an exhaustive sweep a
standby blocker.

---

## Tailscale Serve

**Not configured.** It needs root, and `sudo` on this host requires a password
that cannot be supplied from an agent session — an attempt returns *"a terminal
is required to read the password"*.

`:8000` and `:6543` are published instead by binding the containers to the
Tailscale address directly, which §21 of the earlier brief names as the
alternative and which produces the same exposure matrix. `standby-health.py`
reports this as **WARN, not OK** — the difference is real and is not being
papered over.

Everything needed is written and waiting:

- `infra/tailnet/publish-data-ports.sh` — configures both forwards, then asserts
  `:8000` and `:6543` are served, `:5432` is **not**, and Funnel is off.
- `infra/systemd/rora-tailscale-serve.service` — re-asserts on boot, after
  waiting for the local listeners to exist. Installed but deliberately **not
  enabled** until the grant exists, because a unit that fails on every boot
  teaches people to ignore failed units.
- Operator Action 2 has the one-line command.

Migration is three steps, recorded in the override file itself: delete the two
`${RORA_TAILNET_IP}` lines, `docker compose up -d api-gw supavisor`, run the
script.

**Funnel is off and has never been configured.** `tailscale funnel status`
reports no configuration.

---

## Final Listener Matrix

Measured with `infra/tailnet/measure-exposure.sh`. Every cell is a completed TCP
handshake attempt. `REFUSED` = nothing listening; `BLOCKED` = packet dropped.

| source \ port | 8000 | 5432 | 6543 | 53 | 4367 |
|---|---|---|---|---|---|
| 127.0.0.1 on rora-data | OPEN | **REFUSED** | OPEN | REFUSED | OPEN |
| WSL eth0 direct | REFUSED | REFUSED | REFUSED | REFUSED | OPEN |
| tailnet address, from the host | OPEN | **REFUSED** | OPEN | OPEN | OPEN |
| Windows LAN IP | REFUSED | REFUSED | REFUSED | REFUSED | OPEN |
| ordinary Tailnet member (`rora-server`) | BLOCKED | BLOCKED | BLOCKED | **OPEN** | BLOCKED |
| `tag:rora-backend-egress` | OPEN | BLOCKED | OPEN | *(ungranted)* | BLOCKED |

Changes from the previous phase: `:5432` moved from `OPEN` on loopback to
**`REFUSED` everywhere**, and the egress identity's `:53` grant was removed.

Wildcard binds on the three data ports: **0**, IPv4 and IPv6 alike.

`:4367` remains reachable on the LAN — that is the operator SSH portproxy, and
retiring it before reboot certification is how a remote host becomes an in-person
visit. Operator Action 8b.

---

## Port 5432

A repository-wide search for `:5432`, `POSTGRES_PORT`, `pooler`, `Supavisor` and
`session mode` found **no Rora runtime that uses the session pool**. The backend,
embed worker, aesthetic builder, scrapper and verse rec worker all use the
transaction pool. The only references were a test that dialled both modes to
compare them, and the binding override itself.

Final posture, four independent layers:

| Layer | State |
|---|---|
| Host publication | **removed** — no socket on any interface |
| Tailnet grant | none |
| Compiled bridge allowlist | refuses the address |
| Container-internal | Supavisor still listens, so a future consumer can be given a path deliberately |

Verified after the change: `127.0.0.1:6543` and `100.101.215.2:6543` both answer
`select 1`; `127.0.0.1:5432` gives `ECONNREFUSED`.

The topology proof now asserts this rather than exercising it — see *Test Suite
Cleanup*.

---

## DNS Grant Minimization

Before: `autogroup:member → tag:rora-data-host tcp:53, udp:53`.

That was too broad in two ways. It gave `:53` to every device the operator owns —
two phones, an iPad, sysd3ck — none of which has any reason to resolve the data
host. And because a grant creates netmap visibility in both directions, it had
expanded `rora-data`'s peer list from one member device to five.

After:

```hujson
"hosts": {
  "josh-laptop": "100.110.63.1",
  "rora-server": "100.70.158.44",
},
{ "src": ["josh-laptop", "rora-server"], "dst": ["tag:rora-data-host"],
  "ip": ["tcp:53", "udp:53"] },
```

The Railway bridges were **removed** from the DNS grant entirely. They are tsnet,
which resolves from the NetworkMap and never consults `nm.DNS.Routes`, so the
split-DNS route is delivered to them and ignored — measured in the previous
phase. A `:53` grant would have been authority they cannot use.

**Result: rora-data's netmap went from 11 peers to 5** — itself, the two operator
devices, and the two live bridges.

Verified after: `rora-server` still resolves `data.rorasocial.com` to
`100.101.215.2` (confirmed in the resolver's own query log after a cache clear),
and the same device is still blocked on `:8000`, `:5432`, `:6543` and `:4367`.

---

## Tailnet Policy Audit

Live state, five grants:

```
autogroup:member          -> autogroup:self       *          (Tailscale's own default)
josh-laptop               -> tag:rora-data-host   tcp:4367   (operator SSH, one principal)
josh-laptop, rora-server  -> tag:rora-data-host   tcp:53,udp:53
tag:rora-backend-egress   -> tag:rora-data-host   tcp:8000
tag:rora-backend-egress   -> tag:rora-data-host   tcp:6543
```

Three executable tests, run by the API on every apply:

| `src` | accepts | denies |
|---|---|---|
| `tag:rora-backend-egress` | 8000, 6543 | **5432, 4367, 53, 22, 5000** |
| `josh-laptop` | 4367, 53 | 8000, 6543, 5432 |
| `rora-server` | 53 | 8000, 6543, 5432, **4367** |

A test's `src` cannot be an autogroup — the API rejects it with `unknown user or
host` and reports the rejection against *every* test in the file rather than the
offending one. That is recorded in a comment in the policy, because it cost time
to discover twice.

Rollback copies: `policy.before-privatedns.hujson`, `policy.before-dnsmin.hujson`.

---

## Bridge Health / Readiness

Both bridges expose `GET /health` on a **separate port** (`:8081`). The
forwarding port carries raw TCP — HTTP bound for envoy on one, the PostgreSQL
wire protocol on the other — so answering health there would mean parsing and
possibly corrupting proxied traffic.

The check answers three questions separately and says which one failed:

1. **Tailnet authenticated** — `BackendState == Running`. A tsnet server still in
   `NeedsLogin` accepts connections and fails every dial, which is the worst
   thing to present to a load balancer.
2. **Target reachable** — a bounded dial of the compiled destination.
3. **The far end is what it should be** — for the gateway only, an HTTP request
   whose status is read and whose body is discarded.

Live, from inside Railway:

```json
{"ok":true,"hostname":"rora-rail-gateway","tailnet":"Running",
 "target":"rora-data.tail3e8e6b.ts.net:8000","dial_ms":72,"http_status":401}
{"ok":true,"hostname":"rora-rail-pg","tailnet":"Running",
 "target":"rora-data.tail3e8e6b.ts.net:6543","dial_ms":73}
```

`http_status: 401` is the healthy answer — envoy refusing an unauthenticated GET
proves a live HTTP speaker, which a bare TCP connect does not. The pg bridge does
TCP only, as §12 prefers: no session is created, no row is written.

Results are cached for 5 s so that a health probe every few seconds does not
become a source of load on a tunnel whose whole point is that it is narrow.
Nothing writes; the endpoint is safe on a schedule.

**Railway configuration:** `healthcheckPath=/health`, `healthcheckTimeout=30`,
`PORT=8081` (what Railway probes) with `LISTEN_PORT` unchanged (what consumers
address). Both deployments passed the health gate on first try.

---

## Bridge HA Decision

**Decision: one replica, plus Railway's automatic restart and the healthcheck
above.** Reached by measurement, not preference.

The gateway was scaled to `numReplicas: 2`. Both replicas came up as **distinct
ephemeral tagged Tailnet nodes** (`100.110.121.15`, `100.68.2.57`), each built
from the same image and therefore the same compiled allowlist — so the security
properties held. Then 40 requests were driven through the Railway private domain
while the data host's per-peer counters were watched:

```
before   rora-rail-gateway-3   tx 1972    rx 2324
after    rora-rail-gateway-3   tx 16600   rx 20552
         rora-rail-gateway-2   (no counters — never contacted)
```

**40/40 requests succeeded and all of them went to one replica.** Railway's
private DNS returns multiple records; a single long-lived client resolves once
and pins. So a second replica does not share load for this topology.

What it would buy is failover during a restart — but Railway already restarts a
failed replica automatically, and the new healthcheck now gates a deploy on the
bridge actually being able to reach `rora-data`. What it costs is a second
ephemeral node on the egress tag, which is the security identity of the whole
path, permanently doubled for a benefit that was not demonstrated.

Scaled back to 1. Revisit if the consumer pattern ever becomes many short-lived
clients, where per-connection resolution would distribute.

---

## Bridge Authentication Lifecycle

**Scoped OAuth is still unavailable.** `POST /api/v2/tailnet/-/oauth/clients`
returns **404** on this API tier — retested this phase, not assumed from last
time. So §17's fallback applies: the tagged ephemeral-key model is retained.

Current credential, metadata only — the value was never read:

| | |
|---|---|
| id | `kvRgotEoon11CNTRL` |
| capabilities | reusable, **ephemeral**, preauthorized |
| tags | **`tag:rora-backend-egress`** only |
| expires | 2026-11-29 (**89 days**) |

Ephemeral matters: Railway replaces containers on every deploy, and a
non-ephemeral key would leave a permanently registered node behind each time,
growing the egress tag's membership without bound.

**Expiry is now monitored.** `standby-health.py` reads it on every run and
degrades on a schedule: OK above 21 days, WARN at 21, **FAIL at 7**. It also
fails outright on a key with no expiry, so the easy shortcut the brief warns
against cannot pass silently.

Rotation is proven — it was performed twice under incident conditions during this
program. The procedure is in the private-DNS report.

**Separately: the Tailscale API access token expires within hours** — Operator
Action 6. It is not the bridge key; it is what every policy apply, key rotation
and health check uses to talk to the API at all.

---

## Secret Guardrails / Secret Scan

The bridge credential has been exposed and revoked **twice**, both times the same
way: a diagnostic printed an API response body. Neither was a careless `echo` —
one was `railway add -v` echoing its own input, the other was a 403 investigation
that dumped a response to find out why the call failed. The dangerous act is
*printing a response*, not *handling a secret*.

`infra/tools/safe_diag.py` makes the safe thing the easy thing:

- `variable_names()` returns **names only**. There is deliberately no values
  variant, so no helper in this repository can return a Railway variable map.
- API errors surface **status codes, never bodies** — the failure path is where
  credentials leak.
- Credentials are read from `.env` in-process, never through a shell, so they
  never reach `ps`, shell history, or a command line Railway records.
- An explicit `User-Agent` is sent, because Railway answers Python-urllib's
  default with 403 — and chasing that 403 caused one of the two leaks.
- `redact()` is the backstop: 10 credential classes plus a generic
  `KEY=<long opaque run>` rule. Self-test: **5/5 sample secrets redacted**.

`infra/tools/secret_scan.py` reports **paths and classes only**, never a value,
not even truncated. It distinguishes **commit-eligible** (tracked + untracked but
not ignored) from **ignored**, because a secret in `backend-logic/.env` is
expected and a secret in a report is not.

**Result: 3,181 files scanned, 0 findings in commit-eligible files.**

Getting there required tuning it twice, which is worth recording. It first
flagged five files; all five were false positives — `${...}` template
interpolation in a test, a deliberately invalid a deliberately non-routable `postgresql://` fixture
URL, and the scanner's own sibling tool's self-test data. A scanner that cries
wolf about its neighbours gets muted, so it now understands interpolation syntax
and inert literals, and `safe_diag`'s samples are all marked `EXAMPLE`.

Ignored-file findings, reported separately and **not blocking**:
`backend-logic/.env` (tailscale-apikey, anthropic-key, jwt, 2 url-credential),
a `.env` backup, and `.claude/settings.local.json`.

---

## Windows Startup

**Not changed by this lane. It needs attention, and here is exactly why.**

Four scheduled tasks already exist, all running as `roras` at `Highest`:

| Task | Trigger | Action | Last result |
|---|---|---|---|
| `Rora Watchdog` | **logon** | `C:\wsl-watchdog.ps1` | `267014` (terminated) |
| `WSL2 KeepAlive` | every 5 min | `sudo service ssh start` | **`2` (failing)** |
| `WSL2 SSH Forward` | **logon** | recreates the `:4367` portproxy | `0` |
| `WSL2 SSH Start` | **logon** | `sudo service ssh start` | **`2` (failing)** |

Three problems:

1. **Two tasks fail every time.** `sudo service ssh start` needs a password the
   task cannot supply. The fix is not a better task — it is enabling the systemd
   unit, which `infra/systemd/install.sh` does.
2. **The triggers are `logon`, not `boot`.** The data plane does not come up
   until someone logs into Windows. For a standby that is a real gap, and it is
   why Operator Action 4 says to log in as part of the reboot test.
3. **The watchdog holds a plaintext Anthropic key** — Action 1.

The brief asks for *one* durable mechanism. There are already four overlapping
ones, and adding a fifth would make it worse. The recommendation is to let
systemd own service lifecycle inside WSL and leave Windows with the single job of
starting WSL — but changing scheduled tasks needs elevation this session does not
have, so it is written up rather than done.

---

## WSL / systemd Boot Graph

systemd **is** enabled (`/etc/wsl.conf` has `systemd=true`, PID 1 is systemd),
and the foundations are already sound:

| Unit | Enabled at boot | Active |
|---|---|---|
| `docker.service` | yes | yes |
| `containerd.service` | yes | yes |
| `tailscaled.service` | yes | yes |
| `ssh.service` | **no** | yes (started by hand) |

All twelve containers carry `restart: unless-stopped`.

Two real gaps, and three units written to close them:

**The race.** The private DNS container binds `100.101.215.2:53`, and the data
ports bind `100.101.215.2:8000` / `:6543`. A bind to an address the interface
does not yet carry fails outright, and at boot Docker and `tailscaled` start in
parallel. `unless-stopped` recovers it by retry, but "eventually, by retry, with
backoff" is not a property a standby should depend on.

- `rora-tailscale-address.service` — polls for the actual address, **no blind
  sleep**, 120 s bounded, fails loudly rather than letting the boot proceed
  half-up. Everything else orders after it.
- `rora-data-plane.service` — brings both compose stacks up in order. It has no
  `ExecStop` on purpose: stopping the unit must not tear down the standby, so a
  `systemctl restart` re-asserts desired state without a window where the data
  plane is down.
- `rora-tailscale-serve.service` — waits for the **local listeners** before
  publishing them, because Serve would happily advertise a port with nothing
  behind it.

All three pass `systemd-analyze verify`. Both waiting predicates were executed
for real and satisfied immediately, and the address predicate was given a bogus
interface to confirm it fails rather than passing vacuously.

**`ssh.service` is disabled** — the operator's recovery path does not survive a
reboot. `install.sh` enables it.

**Installation needs root** — Operator Action 7.

---

## Private DNS / Serve Ordering

```
tailscaled ──► rora-tailscale-address ──► docker ──► rora-data-plane ──► rora-tailscale-serve
                  (address exists)                    (listeners exist)      (publish)
```

Each arrow is a real dependency with a checked predicate, not a delay.

---

## Controlled WSL Restart

**Not performed — it would terminate this session.** `wsl --shutdown` kills the
WSL instance this agent runs inside, so the restart and the verification of it
cannot both be done from here.

Everything needed to perform and judge it exists:

```bash
# from a Windows terminal
wsl --shutdown && wsl -d Ubuntu -e true

# then, inside WSL
python3 /home/iamnaym0ri/projects/rora/infra/standby-health/standby-health.py --wait 300
```

`--wait` polls until READY and prints the elapsed seconds, which is the
time-to-ready measurement §23 asks for. Recovery commands if it does not come
back on its own are in Operator Action 4.

## Windows Reboot Certification

**Operator-presence gate, not performed.** Action 4 has the checklist, the
local-console prerequisite, the expected readiness and the post-reboot probe.

**Time to ready: not yet measured.** It cannot be, without a reboot.

This is the single largest reason the verdict is GREEN-PENDING rather than GREEN.

## Windows Reliability Settings

Inspected, not changed:

| | |
|---|---|
| CPU / RAM | i7-6700K 4C/8T, 15.9 GB — 88–89% idle under load |
| NIC | Realtek RTL8811AU **USB 2.0**, Wi-Fi 2.4 GHz, 72.2 Mbps PHY, 98% signal |
| NIC errors / discards | **0 / 0** across 9.3 M rx and 7.2 M tx packets |
| Disk | 899.7 GiB free (89%) |

A wired connection is worth recommending for **reliability** — it removes a USB
2.0 dongle from a production path, and USB Wi-Fi adapters are subject to
selective-suspend and driver resets that Ethernet is not. It would **not** raise
throughput: the same radio carries 55 Mbit/s down against 27 up, so the ceiling
is the ISP, not the link. Do not buy it expecting speed.

---

## Portproxy Retirement

Inventoried and classified; **removal requires elevation this session does not
have**, so all four remain. Operator Action 8.

| Port | Backend | Classification |
|---|---|---|
| 5000 | **nothing listening** | **OBSOLETE — remove** |
| 5173 | Vite dev server (`rora-frontend`) | **OBSOLETE on a data host — remove** |
| 8080 | **code-server** (browser VS Code) | **REPLACE with Tailnet access** |
| 4367 | sshd | **KEEP** until reboot certification passes |

**`:8080` is the finding here.** Measured from Windows, `192.168.88.209:8080` is
**OPEN** — browser-based VS Code, with a terminal, on the machine that holds the
standby data plane, reachable by anything on the home network. The data-plane
lockdown did not cover it because `:8080` is not a data port. It already listens
on `0.0.0.0:8080` inside WSL, so it can be reached over Tailscale instead and the
LAN rule simply deleted — with a grant added first, so browser IDE access is not
lost in between.

Rollback commands for every rule are in Action 8.

---

## Test Suite Cleanup

### The hanging proofs — and the production bug underneath

`mediaGatewayPrivate.liveproof.mjs` and `delegatedImageClosure.liveproof.mjs`
were killed by their runner at 240 s with **every assertion already green**.

Two causes:

1. **`server.close()` waits for keep-alive sockets.** Every request went through
   global `fetch`, which keeps its sockets alive, so the close callback never
   fired. Fixed by severing connections first
   (`closeIdleConnections` / `closeAllConnections`).
2. **An orphaned ioredis client.** `shared/rateLimit.js` constructed a client and,
   when `await client.connect()` rejected, dropped the reference **without
   calling `disconnect()`**. ioredis kept retrying forever on a connection nobody
   held — keeping the event loop alive, unreachable, and emitting
   `Unhandled error event` on a cycle.

The second is a genuine production defect, not a test artifact: a Railway deploy
draining the backend could not release that connection either. Fixed by
disconnecting in the catch, attaching the `error` listener **before** the connect
that can fail, and exporting an idempotent `closeRateLimitRedis()`.

Both proofs now exit **0 in 2–3 seconds** with zero error spam. No
`process.exit(0)` was used.

### Final topology contract

`serviceTopology.liveproof.mjs` no longer exercises session mode. Six of its
checks used to fail from Railway because the egress identity is denied `:5432` —
the ACL working as designed, reported as red. Since `:5432` is now absent from the
host entirely, those checks could not pass under any correct configuration.

They are replaced by one inverted assertion, **A6**, which fails if `:5432` ever
becomes reachable. Check count went 25 → 16: a contract change, not a regression.

The connector proof's container path assumptions were left alone — it is **19/19
on the repo**, and its two container-only failures are a path-root artifact of
running a source-shape assertion inside a deploy that uploads `backend-logic` as
the root. That is documented rather than papered over.

### Final tests

| Suite | Result | Time |
|---|---|---|
| `mediaGateway.contract.mjs` | **57/57** | 0 s |
| `realtimeGateway.contract.mjs` | **29/29** | 1 s |
| `mediaGateway.liveproof.mjs` | **36/36** | 4 s |
| `mediaGatewayPrivate.liveproof.mjs` | **23/23** | 6 s |
| `delegatedImageClosure.liveproof.mjs` | **13/13** | 3 s |
| `realtimeGateway.liveproof.mjs` | **17/17** | 9 s |
| `connectorBridge.liveproof.mjs` | **19/19** | 1 s |
| `serviceTopology.liveproof.mjs` | **16/16** | 5 s |

**8/8 suites, 210/210 checks, every one exiting cleanly, ~29 s total.**

---

## Observability / Alerting

`infra/standby-health/standby-health.py` — one command, nine planes, exit code
`0 READY / 1 DEGRADED / 2 DOWN`, `--json` for machines, `--wait N` to poll until
ready (this is the time-to-ready measurement), `--notify` to post on failure.

Every check reports **what it observed**, not just pass/fail, because "gateway
unhealthy" and "gateway answered 500 in 4 s" lead to different next actions.
Nothing writes; it is safe to run on a schedule against a production standby.

Current live result:

```
[tailnet]      backend state Running · address ok · tag ok · both bridges online
[dns]          data.rorasocial.com resolves · refuses out-of-zone
[listeners]    :8000 published · :6543 published · :5432 unpublished · no wildcard binds
[data]         gateway 1ms · supavisor 0ms · gateway speaks HTTP (401)
[publication]  tailscale serve WARN (direct tailnet bind in use) · funnel disabled
[containers]   12 running · none unhealthy
[host]         899.7 GiB free (89%) · 2.9/7.7 GiB memory · load 0.54/8 · internet 57ms
[bridges]      rora-tail-gateway SUCCESS · rora-tail-pg SUCCESS
[credential]   bridge auth key expires in 89 days

DEGRADED — 23 ok, 1 warn, 0 fail
```

The single WARN is Tailscale Serve, which is the known operator gate. **This is
the correct output** — it should not read READY while a documented gap remains.

**Alert sink:** the operator already has one — `C:\wsl-watchdog.ps1` posts to
`https://ntfy.sh/rora-watchdog`. `--notify` reuses it rather than adding a SaaS
for a checkbox, with the topic overridable via `RORA_NTFY_TOPIC`. That default
topic is **public and unauthenticated**: anyone who learns the name can read
alerts and publish false ones (Action 5). No scheduler is installed — that
depends on the boot mechanism decision above.

**Designed for the sync phase:** `SECTIONS` is the extension point. Replication
lag, Storage freshness and schema drift each become one function and appear in
the human output, the JSON, and the exit code automatically.

---

## Temporary Infra Cleanup

| Artifact | State |
|---|---|
| `tcp:9999` diagnostic Tailnet grant | **removed**; live policy verified to have only `53`, `4367`, `6543`, `8000` |
| Perf source/sink on `:9999` | **stopped**, 0 listeners |
| Temporary listener on `172.25.123.66:9998` | **stopped** |
| `rora-tail-probe` variables | **stripped** — only `DECOMMISSIONED=true`; every credential class verified absent |
| `rora-tail-probe` start command | cleared |
| `rora-tail-probe` service | **still exists** — needs account-level deletion (Action 3) |
| Perf/DNS probe Tailnet nodes | ephemeral, drained |
| `infra/rora-perf/` | retained as evidence; classified **ARCHIVE** in the cross-lane requests |

---

## Operator Actions

`docs/reports/infrastructure/OPERATOR-ACTIONS.md`, ordered by urgency:

1. **URGENT — revoke the Anthropic API key** in `C:\wsl-watchdog.ps1`
2. Grant the Tailscale operator role (unblocks Serve)
3. Delete the `rora-tail-probe` Railway service
4. **Windows reboot certification** (presence gate)
5. Optional — replace the public ntfy topic
6. **URGENT-ish — the Tailscale API token expires 2026-09-01 03:53 UTC**
7. Install the boot units (`infra/systemd/install.sh`)
8. Retire the obsolete portproxy rules; **8a** covers the LAN-open code-server
9. Note — `backend-logic/.env` holds an Anthropic key too

Each has exact command, why, expected output, verification and rollback.

## Hardening File Manifest

`docs/reports/infrastructure/HARDENING-FILE-MANIFEST.md` — generated from the
working tree and live infrastructure, with SHA-256 prefixes, git status, live
Railway configuration, the applied Tailnet policy, and host-local deployment
state. It records the byte-identical check between the repository copy of the
binding override and the copy deployed in `rora-infra/`.

Cross-lane requests: `HARDENING-CROSS-LANE-REQUESTS.md`.

---

## Known Limitations

1. **Tailscale Serve is not configured.** Publication is a direct tailnet bind.
   Same exposure, one less layer. Reported as WARN, not hidden.
2. **The boot units are written but not installed.** Needs root.
3. **No restart or reboot certification.** A controlled WSL restart would kill
   this session; a reboot is a presence gate. **Time-to-ready is unmeasured.**
4. **The portproxy rules all remain**, including the LAN-open code-server.
5. **Windows auto-start is logon-triggered**, and two of the four existing tasks
   fail every run.
6. **Scoped OAuth is unavailable** (404). The tagged ephemeral key stands, now
   with monitored expiry.
7. **HA is one replica by decision.** A second was tested and bought nothing for
   a single pinned client.
8. **No alert scheduler is installed.** The command and the sink exist; nothing
   runs it periodically.
9. **`connectorBridge.liveproof.mjs` is 17/19 in a container**, 19/19 on the
   repo — a path-root artifact.
10. **`infra/` remains uncommitted.** Codex owns commit preparation.

---

## Future Full-Cutover Performance Gate

Unchanged by this phase and restated so it is not lost: self-hosted media
delivers **18.7 Mbit/s** against managed's **260 Mbit/s**, bounded by a ~27 Mbit/s
home upload tier. TTFB is within 6 ms. A full cutover that serves public media
from home remains **NO-GO** until a CDN or cloud media replica removes the home
uplink from the user-facing path. None of that blocks warm-standby operation.

## Warm-Standby Handoff

This lane created **no** publication, replication slot, subscription or Storage
mirror, and did not touch `infra/standby/`, `scripts/standby/`, `tools/standby/`,
`docs/archive/` or `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/reports/repository-cleanup/`.

What the sync lane inherits: a data plane that is least-privilege at four layers,
observable through one command designed to grow the exact checks replication
needs, reproducible from the repository except for the systemd install, and with
managed Supabase still authoritative.

---

## Verdict

**GREEN-PENDING-OPERATOR-ACTION.**

Every non-interactive task in scope A–O is complete and verified. Against §36:

| Criterion | |
|---|---|
| Final publication mechanism established for `:8000`/`:6543` | ✅ direct tailnet bind; Serve pending Action 2 |
| Funnel off | ✅ |
| No broad Docker data bindings | ✅ 0 wildcard binds |
| `:5432` minimum final posture | ✅ removed from the host entirely |
| DNS grants least-privilege | ✅ 5 devices → 2; netmap 11 → 5 peers |
| Tailnet tests enforce the final contract | ✅ 3 executable tests |
| Bridges have meaningful readiness | ✅ 3-stage, live-verified |
| HA/restart topology tested and decided | ✅ measured; 1 replica |
| Auth renewal safe | ✅ tagged ephemeral, expiry monitored, FAIL at 7 days |
| Secret diagnostics guarded | ✅ `safe_diag`, 5/5 self-test |
| Secret scan clean for commit-eligible material | ✅ 0 of 3,181 files |
| WSL auto-start installed | ⚠️ exists but logon-triggered and partly failing |
| Boot ordering deterministic | ⚠️ units written and verified, **not installed** |
| Controlled WSL restart auto-recovers | ❌ **not performed** |
| Full Windows reboot auto-recovers | ❌ **not performed** — presence gate |
| Time-to-ready measured | ❌ **requires the reboot** |
| Obsolete portproxy retired | ❌ needs elevation |
| Tests match final topology and exit cleanly | ✅ 8/8, 210/210, ~29 s |
| Standby health observable | ✅ |
| Temporary credential-bearing probes deleted | ⚠️ credentials stripped; **service deletion needs Action 3** |
| All live changes in the manifest | ✅ |
| Managed Supabase remains primary | ✅ verified at the end |
| No remote push | ✅ |
| No replication activated by this lane | ✅ |

§36 permits GREEN-PENDING-OPERATOR-ACTION "only after every non-interactive task
is finished and final verification is ready". Both conditions hold. The four
unmet criteria are the reboot gate, the two privileged installs, and a service
deletion needing account-level access — every one of them written up with exact
commands.

---

## Evidence Index

| Evidence | Location |
|---|---|
| Operator actions (9, with rollback) | `docs/reports/infrastructure/OPERATOR-ACTIONS.md` |
| Live-infra ↔ repo manifest | `docs/reports/infrastructure/HARDENING-FILE-MANIFEST.md` |
| Cross-lane requests | `docs/reports/infrastructure/HARDENING-CROSS-LANE-REQUESTS.md` |
| Standby health (re-runnable) | `infra/standby-health/standby-health.py` |
| Exposure matrix (re-runnable) | `infra/tailnet/measure-exposure.sh` |
| DNS drift guard (re-runnable) | `infra/tailnet/check-dns-consistency.sh` |
| Secret scanner / safe diagnostics | `infra/tools/secret_scan.py`, `infra/tools/safe_diag.py` |
| Boot units + installer | `infra/systemd/` |
| Serve publication (written, unrun) | `infra/tailnet/publish-data-ports.sh` |
| Bridge readiness | `infra/rora-tail-bridge/main.go` — `checkHealth` |
| Tailnet policy + rollback copies | `infra/tailnet/policy*.hujson` |
| Final `:5432` posture | `infra/supabase-bindings/docker-compose.rora-bindings.yml` |
| Performance root cause | `docs/reports/infrastructure/private-data-plane-hardening-and-performance-report.md` |
| Private DNS + integration (carries a correction block) | `docs/reports/infrastructure/private-data-plane-private-dns-and-full-integration-report.md` |
