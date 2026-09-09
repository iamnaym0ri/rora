# Rora Private Data Plane — Private DNS, Exposure Lockdown, Full Integration

**Date:** 2026-08-31
**Phase:** Private data plane — private name, data-host lockdown, production-equivalent integration (stages A–K)
**Executor:** Claude Opus
**Status:** **GREEN** — with Tailscale Serve deferred to hardening, and one open question on throughput
**Production changes:** none. The live backend still points at managed Supabase; no DNS record was created, no cutover, no managed-credential rotation, no push.

---

## Executive Summary

> **CORRECTION (2026-08-31, later the same day).** The 1.22 Mbit/s figure below
> is **wrong**, and it is an arithmetic error of mine, not a measurement. The
> live proof's `streaming:` line times a **40 MiB** object while the adjacent
> `fixture:` line names a 2.45 MiB one; I divided the former's time by the
> latter's size. The correct value is 41,943,040 bytes ÷ 16.88 s =
> **19.87 Mbit/s**, confirmed by a dozen independent measurements in
> `private-data-plane-hardening-and-performance-report.md`. The private data
> plane was never running at 1.22 Mbit/s. Every conclusion in this document that
> rests on that number — the "cutover input", the "most important open question"
> — should be read against the corrected figure. The real finding is different
> and is set out in the hardening report: self-hosted media is **18.7 Mbit/s
> against managed's 260 Mbit/s**, bounded by a ~27 Mbit/s home upload tier.


`data.rorasocial.com` now exists and resolves — inside the Rora tailnet and nowhere
else. An authoritative CoreDNS on the data host answers for that one name, bound
to the Tailscale interface only; Tailscale's split-DNS route sends the tailnet's
queries for that name to it and leaves every other name alone. Three public
resolvers return NXDOMAIN for it across A, AAAA and CNAME.

The phase's biggest open item from the previous report is closed: the **real Rora
backend** — not a purpose-built probe — was run against the Railway bridges in a
production-equivalent environment and passed **27/27**, covering `shared/db.js`,
`shared/supabaseAdmin.js`, PostgREST reads, writes, exact counts and RPC, Storage
public and private buckets, upload and download, the Media Gateway's byte path
with Range and HEAD, the real `connect-pg-simple` session store through the
transaction pool, Redis, and the media projection that keeps provider origins out
of browser payloads. Every fixture it created was removed.

Two findings decided the shape of this phase.

**tsnet cannot use a Tailscale split-DNS route, and no version of it can.** The
Railway bridges are `tsnet` — Tailscale as a Go library. Measured from the exact
bridge runtime, the netmap they receive *does* contain the split-DNS route for
`data.rorasocial.com`, and the resolver simply never looks at it: `tsdial`
resolves a name from the NetworkMap's peer list and then falls through to the
container's own resolver, which for a private name means Railway's DNS and a
public NXDOMAIN. That is true in the pinned v1.86.5 and unchanged on upstream
`main` at v1.102.3, so §17's bounded dependency upgrade has no target and none was
performed. §18's fallback applies: OS clients get the real private name; the
bridges keep `rora-data.tail3e8e6b.ts.net` as their transport destination. No
`/etc/hosts` entry, no public record, no raw `100.x` in configuration.

**The previous report's "policy-asserted" laptop denial is now measured.** From an
ordinary Windows member device on the tailnet: `:53` open, and `:8000`, `:5432`,
`:6543`, `:4367` all blocked — while Docker was still publishing those ports on
every interface. The ACL, not the binding, was already doing the work.

One incident, contained. A diagnostic in this session printed the live Tailscale
auth key into the transcript. It was revoked inside a minute, a replacement was
minted into a `0600` file and installed through the API with the payload in a
file, both bridges auto-redeployed onto it and rejoined the tailnet, and the
revoked key is confirmed absent from the tailnet's key list. Details in
*Credential Incident*.

---

## Program State Consumed

Accepted as frozen and not re-litigated: the Media Gateway contract, the Realtime
Gateway (SSE) contract, the connector-activity bridge, the service-topology
matrix, the embed-worker psycopg closure, and the Railway → Tailnet egress
architecture with its compiled-in destination allowlist.

Verified live at the start rather than assumed:

| Claim | Verified |
|---|---|
| Tailnet `iamnaym0ri.github`, MagicDNS `tail3e8e6b.ts.net` | ✅ |
| `rora-data` carries `tag:rora-data-host` at `100.101.215.2` | ✅ |
| Both bridges online under `tag:rora-backend-egress` | ✅ |
| Operator SSH rule `100.110.63.1 → tcp:4367` intact | ✅ |
| Production `rora` still on managed Supabase + managed pooler | ✅ |
| Redis still `redis.railway.internal` | ✅ |

The self-hosted database is **not** an empty shell: 179 public tables, 3,069
`rora_posts`, 46,778 `verse_operational_events`, 460 storage objects across three
buckets. Every integration claim below is made against real data.

---

## Pre-Change Snapshot

Captured in full at
`docs/reports/infrastructure/private-data-plane-pre-change-snapshot-20260831.md`,
with a six-step rollback procedure. The policy file as it stood is preserved
byte-for-byte at `infra/tailnet/policy.before-privatedns.hujson`.

The headline of the snapshot is the exposure this phase exists to close:

```
LISTEN  0.0.0.0:8000     supabase-envoy    (api-gw)
LISTEN  0.0.0.0:5432     supabase-pooler   (supavisor, session)
LISTEN  0.0.0.0:6543     supabase-pooler   (supavisor, transaction)
```

A detail that mattered later: `.env` pins `COMPOSE_FILE=docker-compose.yml`, which
disables Compose's automatic `docker-compose.override.yml` pickup, and
`POSTGRES_PORT` is interpolated into the internal connection URIs of auth, rest,
storage, meta, analytics and supavisor itself — so the binding cannot be narrowed
by editing that variable.

---

## Private DNS Architecture

```
   OS clients (Windows, laptops, phones)
        │  Tailscale split-DNS route for data.rorasocial.com
        ▼
   100.100.100.100  (tailnet DNS)
        │
        ▼
   100.101.215.2:53  ── CoreDNS, authoritative for data.rorasocial.com only
        │
        ▼
   data.rorasocial.com.  IN  A  100.101.215.2


   Railway bridges (tsnet)
        │  netmap peer resolution — split-DNS routes are not consulted
        ▼
   rora-data.tail3e8e6b.ts.net  →  100.101.215.2      (§18 fallback)
```

Two mechanisms, two audiences, and they are not redundant — see *tsnet Dependency
Decision* for why the second exists.

---

## Private Resolver Implementation

`infra/private-dns/`, three files and a probe:

| File | Role |
|---|---|
| `docker-compose.yml` | CoreDNS **pinned at `coredns/coredns:1.14.7`**, `restart: unless-stopped`, bound to `${RORA_DNS_BIND_IP:-100.101.215.2}:53` on **both udp and tcp** |
| `Corefile` | one server block for `data.rorasocial.com`, one `.` block that returns **REFUSED** |
| `db.data.rorasocial.com` | the zone: SOA, NS, and a single A record, TTL 60 |
| `dnsprobe.py` | a dependency-free DNS client, because the data host has no `dig` and installing a resolver package to prove a resolver works would be circular |

It forwards nothing, caches nothing and recurses nowhere. The explicit
`.` → REFUSED block is defence in depth: if the split-DNS route were ever
mis-scoped to a broader domain, the failure would be immediate and loud rather
than quietly turning this host into open infrastructure for the tailnet.

No AAAA record. The host has an IPv6 tailnet address, but no Rora client
exercises it and §8 permits AAAA only if the IPv6 path is explicitly tested. A
missing AAAA yields NODATA, and every client falls through to A — measured.

Measured behaviour:

```
100.101.215.2/udp  data.rorasocial.com  A     -> NOERROR [A 100.101.215.2]
100.101.215.2/tcp  data.rorasocial.com  A     -> NOERROR [A 100.101.215.2]
100.101.215.2/udp  data.rorasocial.com  SOA   -> NOERROR [SOA ns.data.rorasocial.com]
100.101.215.2/udp  data.rorasocial.com  AAAA  -> NOERROR (no answer = NODATA, intended)
100.101.215.2/udp  google.com           A     -> REFUSED
100.101.215.2/udp  rorasocial.com       A     -> REFUSED
100.101.215.2/udp  api.rorasocial.com   A     -> REFUSED
```

The last line is the one worth pausing on: the resolver refuses Rora's own
production API hostname. Its authority is the single private name and nothing
adjacent to it.

---

## Resolver Exposure

```
udp  100.101.215.2:53     rora-private-dns
tcp  100.101.215.2:53     rora-private-dns
udp  127.0.0.53:53        systemd-resolved   (pre-existing, loopback)
tcp  127.0.0.54:53        systemd-resolved   (pre-existing, loopback)
```

```
0.0.0.0:53 wildcard present?      0
WSL eth0 172.25.123.66:53?        0
```

`systemd-resolved` already owned `127.0.0.53` and `127.0.0.54`, which is why the
resolver binds the Tailscale address explicitly rather than a wildcard. Docker
performs that bind as root, so no elevated privilege was needed to run the
service.

---

## Tailscale Split-DNS Configuration

Applied via `PATCH /api/v2/tailnet/-/dns/split-dns`:

```json
{ "data.rorasocial.com": ["100.101.215.2"] }
```

And confirmed against `dns/config`:

```json
{ "resolvers": null, "fallbackResolvers": null,
  "routes": { "data.rorasocial.com": [ { "addr": "100.101.215.2" } ] },
  "domains": null, "proxied": true, "nameservers": null }
```

`resolvers` — the tailnet-wide override — is still `null`, and
`GET dns/nameservers` still returns `{"dns":[]}`. **No global DNS override was
enabled**, so every name other than this one resolves exactly as it did before.

### DNS access policy

The grant is deliberately separate from every data-port grant:

```hujson
{ "src": ["autogroup:member"],        "dst": ["tag:rora-data-host"], "ip": ["tcp:53", "udp:53"] },
{ "src": ["tag:rora-backend-egress"], "dst": ["tag:rora-data-host"], "ip": ["tcp:53", "udp:53"] },
```

DNS authority and data authority are different powers. A member that reaches
`:53` still cannot reach `:8000`, `:6543`, `:5432` or `:4367`, and the policy now
carries an executable assertion to that effect that the API runs on every apply.

Two things are worth recording about writing that assertion:

- **An ACL test's `src` cannot be an autogroup.** `autogroup:member` is valid as a
  grant source and rejected as a test source with `unknown user or host`, and the
  rejection is reported against *every* test in the file, not the offending one.
  The test therefore names `iamnaym0ri@github`, the identity that autogroup
  expands to on this tailnet.
- **Adding the DNS grant widened `rora-data`'s netmap.** Before it, the data host
  saw one member device; after, it sees five (two phones, two Windows hosts, one
  Linux host). Netmap visibility is not access — those devices still reach only
  `:53` — but it is a real change and it is the direct consequence of §10's
  instruction to let ordinary devices resolve the name.

---

## Public DNS Negative Proof

Queries sent straight to public recursive resolvers, bypassing all local and
tailnet DNS:

| Resolver | A | AAAA | CNAME |
|---|---|---|---|
| 1.1.1.1 | NXDOMAIN | NXDOMAIN | NXDOMAIN |
| 8.8.8.8 | NXDOMAIN | NXDOMAIN | NXDOMAIN |
| 9.9.9.9 | NXDOMAIN | NXDOMAIN | NXDOMAIN |

**9/9 negative.** Control, proving the probe reaches real public DNS:

```
1.1.1.1/udp api.rorasocial.com A -> NOERROR [CNAME necap9ra.up.railway.app, A 69.46.46.98]
```

Namecheap was not touched. No A, AAAA or CNAME record was created anywhere
public, and the `100.101.215.2` address appears in no public zone.

`infra/tailnet/check-dns-consistency.sh` re-asserts all of this on demand: it
proves the zone file's A record, the split-DNS route and the host's live
Tailscale IPv4 are the same address, that the resolver answers with it, and that
six public lookups still come back empty. Current result: **OK**.

---

## Normal Tailnet DNS Proof

On `RORA-SERVER`, a Windows member device with no tags:

```
NRPT rule:  .data.rorasocial.com  ->  100.100.100.100, fd7a:115c:a1e0::53

Resolve-DnsName data.rorasocial.com
  data.rorasocial.com   A    100.101.215.2
  data.rorasocial.com   NS
```

The NS record in the answer is the tell: this came from the authoritative zone,
not a cache and not a public answer.

Proven end to end rather than inferred — after `Clear-DnsClientCache`, a fresh
lookup produced a matching line in the resolver's own query log:

```
[INFO] 172.19.0.1:63359 - 53770 "A IN data.rorasocial.com. udp 37 false 512" NOERROR qr,aa,rd 127 0.006s
```

`aa` = authoritative answer. The Windows query traversed the split-DNS route into
CoreDNS and back.

### Authorization split from the same device

| Port | Result |
|---|---|
| 53 | **OPEN** |
| 8000 | BLOCKED (timeout) |
| 5432 | BLOCKED (timeout) |
| 6543 | BLOCKED (timeout) |
| 4367 | BLOCKED (timeout) |

And identically when addressed **by the private name** rather than the IP, which
proves the name confers no access of its own.

This was measured while Docker was still publishing all three data ports on
`0.0.0.0` — so the denial is the tailnet ACL, not the binding. That closes the
previous report's second limitation empirically for the ordinary-member class.

`JOSH-LAPTOP` specifically was **not** driven directly: `rora-data` is a tagged
node with no grant toward member devices, so this session cannot initiate to it.
It is the same ACL class as the device measured above, plus the one extra
`tcp:4367` grant, and both facts are asserted by executable policy tests. To
close it for that exact device, run on JOSH-LAPTOP:

```powershell
Resolve-DnsName data.rorasocial.com
Test-NetConnection 100.101.215.2 -Port 4367   # expect success
Test-NetConnection 100.101.215.2 -Port 8000   # expect failure
```

---

## Railway tsnet DNS Proof

A disposable probe, `infra/rora-tail-dnsprobe/`, built from the **same `go.mod`**
(`tailscale.com v1.86.5`), the **same Dockerfile and distroless base**, joining
with the **same `tag:rora-backend-egress`**, running in the **same Railway
userspace environment** as the real bridges.

Result: **RED**, and unambiguously so.

```
control.magicdns_dial        PASS  dial rora-data.tail3e8e6b.ts.net:8000 -> remote="100.101.215.2:8000"
netmap.has_extra_record      FAIL  0 extra record(s) delivered
dns.resolutions.attempted    FAIL  0/20 succeeded
dns.answer.correct           FAIL  want "100.101.215.2" x20; got []
dial.gateway.attempted       FAIL  0/20 connected
gateway.is_supabase          FAIL  context deadline exceeded
dial.supavisor.handshake     FAIL  context deadline exceeded
dns.host_stack.no_answer     PASS  host resolver -> addrs=[] err=... i/o timeout
negative.port_5432_blocked   PASS
negative.port_4367_blocked   PASS
negative.port_22_blocked     PASS
```

The control is what makes this readable. The MagicDNS name resolves and dials to
`100.101.215.2:8000` from the same process, in the same run — so the tailnet path,
the ACL, the bridge identity and the data host are all fine. Only the private
name fails.

The probe then read the netmap it had actually been given:

```
netmap.DNS.Domains       = [tail3e8e6b.ts.net]
netmap.DNS.Routes keys   = [data.rorasocial.com  tail3e8e6b.ts.net.  ts.net.]
netmap.DNS.ExtraRecords  = []
```

**The split-DNS route is delivered to the bridge runtime and ignored.** That is
the finding. It is not a delivery failure, a propagation delay, or an ACL problem.

Quantitatively: 20 resolution attempts, 20 failures; 20 dial attempts, 20
failures; 0 wrong addresses (there were no addresses); 0 public-DNS answers; 0
unauthorized fallback targets.

---

## tsnet Dependency Decision

**No dependency upgrade was performed, because there is nothing to upgrade to.**

`tailscale.com v1.86.5`, `net/tsdial/tsdial.go`, `userDialResolve`:

```go
// MagicDNS or otherwise baked into the NetworkMap? Try that first.
ipp, err := dns.resolveMemory(ctx, network, addr)
if err != errUnresolved { return ipp, err }
// Otherwise, hit the network.
var r net.Resolver
...
ips, err := r.LookupIP(ctx, ipNetOfNetwork(network), host)
```

`dns` there is built by `dnsMapFromNetworkMap`, which reads exactly two things:
peer names from the netmap, and `nm.DNS.ExtraRecords`. It never reads
`nm.DNS.Routes`. When both miss, resolution falls through to `net.Resolver` —
the *container's* resolver.

Upstream `main` (latest release v1.102.3, 2026-08-20) has refactored the file but
not the behaviour: `resolveAddr` consults a netmap-derived `resolveMagicDNS` hook
and then falls through to `net.Resolver` in `userDialResolveAll`. `DNS.Routes`
appears nowhere in `tsdial` on `main`, and `ExtraRecords` is no longer referenced
there at all.

This is architectural, not a defect. A split-DNS route is applied by
`tailscaled`'s DNS manager by rewriting the operating system's resolver
configuration. A library embedded in someone else's process has no OS resolver to
rewrite. There is no fix to adopt and no version that behaves differently, so the
bounded upgrade branch §17 describes was correctly not opened.

### The `extraDNSRecords` attempt, and why it is not in the repo

Because tsnet's netmap resolver *does* read `nm.DNS.ExtraRecords`, an
`extraDNSRecords` entry was added to the tailnet policy:

```hujson
"extraDNSRecords": [ { "Name": "data.rorasocial.com", "Value": "100.101.215.2" } ]
```

The validator accepted it, the policy stored it, and `GET /acl` echoed it back —
but the control plane delivered `ExtraRecords: []` to a tagged ephemeral node, so
it changed nothing. (An explicit `"Type"` is rejected outright, which also matches
tsnet's `if rec.Type != "" { continue }`. A canary record inside the tailnet's own
`ts.net` domain was refused with HTTP 500.)

It has been **removed**. Configuration that looks load-bearing and is inert is
worse than no configuration: the next person to read the policy would believe the
bridges resolve the private name. The finding is recorded here and in a comment in
`infra/tailnet/policy.hujson` instead.

### The option that was available and declined

The bridge is Rora-owned, so it *could* resolve the private name itself by
pointing a `net.Resolver` through `srv.Dial` at the authoritative resolver over
the tailnet. That would use no public DNS, no `/etc/hosts` and no raw `100.x` in
configuration, so it does not violate §16.

It was declined because it buys nothing. The bridge would still need
`rora-data.tail3e8e6b.ts.net` compiled in to find the resolver, so the MagicDNS
name stays in the binary either way — and the trade is a DNS round trip and a new
failure mode inside the connection path of a security boundary, to replace one
private name with another private name. §18 exists for exactly this call.

---

## MagicDNS Fallback (§18, in use)

```
Normal tailnet clients :  data.rorasocial.com          -> real private split DNS
Railway bridges        :  rora-data.tail3e8e6b.ts.net  -> unchanged transport destination
```

`rora-data.tail3e8e6b.ts.net` is itself a private name: it resolves only inside
the tailnet, from the netmap, and appears in no public zone. Privacy is not
weakened by this fallback — only naming uniformity is.

The compiled allowlist in `infra/rora-tail-bridge/main.go` was **not** changed. It
still permits exactly:

```go
"rora-data.tail3e8e6b.ts.net:8000",
"rora-data.tail3e8e6b.ts.net:6543",
```

Adding `data.rorasocial.com` there would pre-authorize a destination that
provably does not work from that runtime. When tsnet gains the capability, it is a
two-line change and a redeploy.

---
## Docker Binding Changes

Before:

```
0.0.0.0:8000  [::]:8000     supabase-envoy   (api-gw)
0.0.0.0:5432  [::]:5432     supabase-pooler  (supavisor session)
0.0.0.0:6543  [::]:6543     supabase-pooler  (supavisor transaction)
```

After:

```
127.0.0.1:8000  100.101.215.2:8000     api-gw
127.0.0.1:5432                          supavisor session   — loopback ONLY
127.0.0.1:6543  100.101.215.2:6543     supavisor transaction
```

**Wildcard binds on the three data ports: 3 → 0**, IPv4 and IPv6 alike.

The change lives in `infra/supabase-bindings/docker-compose.rora-bindings.yml`,
with a byte-identical copy deployed to `rora-infra/supabase/`. Two things made it
less obvious than it looks:

- **`POSTGRES_PORT` cannot be used to carry a host address.** It is interpolated
  into the internal connection URIs of auth, rest, storage, meta, analytics and
  supavisor itself. Setting it to `127.0.0.1:5432` would have rebound the port
  and broken six services at once.
- **Compose merges `ports` across files.** Without the `!override` tag, the
  override would have *added* a loopback binding beside the wildcard one and
  changed nothing about the exposure. Verified with `docker compose config`
  before any container was touched.

Activation is explicit because `.env` pins `COMPOSE_FILE`, which disables
Compose's automatic override pickup:

```
COMPOSE_FILE=docker-compose.yml:docker-compose.rora-bindings.yml
```

Only `api-gw` and `supavisor` were recreated (`up -d --no-deps`); the other nine
containers were left running. `.env` was backed up first.

Local health after the change:

```
127.0.0.1:8000   HTTP 401   (gateway alive, refusing an unauthenticated request)
127.0.0.1:5432   select 1 = 1   Supavisor session listener
127.0.0.1:6543   select 1 = 1   Supavisor transaction listener
```

---

## Tailscale Serve Configuration

**Not configured. `tailscale serve status` reports "No serve config".**

Configuring Serve requires root on the data host, or a one-time
`sudo tailscale set --operator=$USER`. `sudo` on this host prompts for a password
that this session cannot supply — an attempt through the session's shell returned
*"a terminal is required to read the password"* — so the operator grant was
requested and had not landed when the phase closed.

`:8000` and `:6543` are therefore published by **binding the containers to the
Tailscale interface address directly**, which is the alternative §21 of the brief
names. The two shapes produce the same exposure — nothing on `0.0.0.0`, nothing
on eth0, nothing on the LAN, and the tailnet ACL as the only way in — as the
reachability matrix below shows. What Serve would add is termination inside
`tailscaled` rather than inside Docker's userland proxy, and a publication that
does not depend on the Tailscale address appearing in a compose file.

Both the script and the migration are written and ready:

```
infra/tailnet/publish-data-ports.sh
```

It configures the two forwards, prints `serve status` and `funnel status`, and
then asserts `:8000` and `:6543` are published, `:5432` is **not**, and Funnel is
off. Migrating is three steps, recorded in the override file itself: delete the
two `${RORA_TAILNET_IP}` lines, `docker compose up -d api-gw supavisor`, run the
script.

**Funnel was never configured and remains off** — `tailscale funnel status`
reports no config. Nothing in this phase creates a public path.

---

## Port 5432 Posture

| Property | State |
|---|---|
| Bound to | `127.0.0.1:5432` only |
| Reachable on the Tailnet interface | **No** — measured REFUSED from the host's own tailnet address |
| Published via Serve | No (Serve is not configured at all) |
| Granted in the tailnet policy | **No** — and asserted by an executable deny in the ACL tests |
| Reachable by `tag:rora-backend-egress` | **No** — measured from Railway |

`:5432` is now closed at three independent layers: there is no listener off
loopback, there is no grant, and the compiled bridge allowlist refuses the
address. Before this phase only the second and third were true.

The session pool has no remote consumer — every measured Rora client uses the
transaction pool — so its complete removal remains a hardening candidate. The
container still needs it locally: Supavisor listens on both and `select 1`
succeeds on each from loopback.

---

## Listener / Reachability Matrix

Measured with `infra/tailnet/measure-exposure.sh`. Every cell is a completed TCP
handshake attempt, not a scan heuristic. `REFUSED` means nothing is listening;
`BLOCKED` means the packet was dropped, which is what an ACL deny looks like.

**Before:**

| source \ port | 8000 | 5432 | 6543 | 53 | 4367 |
|---|---|---|---|---|---|
| 127.0.0.1 on rora-data | OPEN | OPEN | OPEN | REFUSED | OPEN |
| **WSL eth0 direct** | **OPEN** | **OPEN** | **OPEN** | REFUSED | OPEN |
| tailnet IP, from the host | OPEN | **OPEN** | OPEN | OPEN | OPEN |
| Windows LAN IP | REFUSED | REFUSED | REFUSED | REFUSED | OPEN |
| ordinary Tailnet member | BLOCKED | BLOCKED | BLOCKED | OPEN | BLOCKED |

**After:**

| source \ port | 8000 | 5432 | 6543 | 53 | 4367 |
|---|---|---|---|---|---|
| 127.0.0.1 on rora-data | OPEN | OPEN | OPEN | REFUSED | OPEN |
| **WSL eth0 direct** | **REFUSED** | **REFUSED** | **REFUSED** | REFUSED | OPEN |
| tailnet IP, from the host | OPEN | **REFUSED** | OPEN | OPEN | OPEN |
| Windows LAN IP | REFUSED | REFUSED | REFUSED | REFUSED | OPEN |
| ordinary Tailnet member | BLOCKED | BLOCKED | BLOCKED | OPEN | BLOCKED |
| **tag:rora-backend-egress** | **OPEN** | **BLOCKED** | **OPEN** | (n/a) | **BLOCKED** |

Two changes, both intended: WSL's eth0 lost all three data ports, and `:5432`
lost its Tailnet listener entirely.

One correction to an assumption the brief carried: **the Windows LAN interface
was never exposing the data ports.** `192.168.88.209:8000/5432/6543` was REFUSED
before the change as well — only `:4367` is forwarded to the LAN, which is the
pre-existing operator SSH portproxy that §37 forbids removing. The real exposure
was WSL's own `172.25.123.66`, reachable from the Windows host and anything routed
into the WSL virtual network. Narrower than "the whole LAN", and now closed.

The `tag:rora-backend-egress` row is measured from inside Railway rather than
from this host, because nothing here carries that tag. `:5432`, `:4367` and `:22`
were each dialled by name from the bridge runtime and each failed.

---

## Gateway Bridge Target

**Unchanged: `rora-data.tail3e8e6b.ts.net:8000`.**

§24 conditions the switch to `data.rorasocial.com:8000` on the tsnet DNS proof
being GREEN. It is not, for the architectural reason set out above, so the target
was not changed and the compiled allowlist was not widened to include a
destination that provably does not resolve from that runtime.

## PG Bridge Target

**Unchanged: `rora-data.tail3e8e6b.ts.net:6543`.**

Same condition, same outcome. What the pg bridge *did* gain is the MTU
correction, without which it could not carry a result larger than about a
kilobyte. Post-fix, through the bridge:

| Check | Result |
|---|---|
| PostgreSQL version / connect | PASS |
| Transaction commit | PASS |
| Session lifecycle (create/read/touch/destroy) | PASS |
| Concurrency (12 simultaneous) | PASS |
| Reconnect across an idle gap | PASS |
| 1 MiB result set | PASS — 1223ms |

## Bridge Redeploy Proof

Both bridges were rebuilt from source and redeployed twice in this phase — once
for the credential rotation, once for the MTU correction — and rejoined the
tailnet automatically each time with no manual login. The second redeploy was
done with `TS_DEBUG_MTU` **deleted** from Railway, and both came up reporting the
compiled default:

```
rora-tail-bridge ready — hostname=rora-rail-gateway listen=:8080 target=rora-data.tail3e8e6b.ts.net:8000 (allowlisted) tunnelMTU=1100
rora-tail-bridge ready — hostname=rora-rail-pg      listen=:6543 target=rora-data.tail3e8e6b.ts.net:6543 (allowlisted) tunnelMTU=1100
```

Ephemeral registration continues to behave: superseded nodes go offline and drain
rather than accumulating under the egress tag.

---

## The Bridge Could Not Carry a Payload, and Had Never Been Asked To

This is the most consequential finding of the phase, and it was found by
accident: the frozen Media Gateway live proof, which passes 36/36 against the
data host in under six seconds, could not finish through the bridge inside ten
minutes.

The obvious explanation — the Tailnet path terminates on a domestic uplink, and
the suite moves ~320 MiB — was wrong, and checking it is what found the real
fault. A single 2.45 MiB image was fetched three times through the gateway
bridge. Each attempt hung for **exactly ~300.7 seconds**, undici's full body
timeout, and transferred nothing. A slow link produces slow transfers, not
identical five-minute hangs.

A size sweep of Range requests against that same object located the cliff, and
the same question was put to the other bridge:

```
gateway bridge (HTTP)
    512 B  -> ok, 88ms
   1024 B  -> HANG
   1400 B  -> HANG        ... every larger size, HANG

pg bridge (PostgreSQL wire)
   1 KiB   -> ok, 402ms
  16 KiB   -> HANG
 256 KiB   -> HANG
   1 MiB   -> HANG
```

**Both bridges, at essentially the same size.** That rules out HTTP, Storage,
PostgREST, Supavisor and supabase-js, and leaves the shared transport. A cliff
between 512 B and 1 KiB of payload, with hangs rather than errors and no ICMP
feedback, is a path-MTU blackhole: a response small enough for one segment gets
through, anything needing a full-size segment is dropped, and path MTU discovery
never learns because the "fragmentation needed" message never arrives.

Tailscale defaults the tunnel to 1280 bytes. Encapsulated, that is roughly
1280 + 32 (WireGuard) + 28 (UDP/IP) ≈ 1340 bytes on the wire, and Railway's
egress path does not carry it. Setting Tailscale's own knob — `TS_DEBUG_MTU`,
`net/tstun/mtu.go` — to **1100** fixed it outright:

```
gateway bridge   512 B ✓ 88ms   1 KiB ✓ 185ms   1400 B ✓ 120ms   2 KiB ✓ 110ms
                   4 KiB ✓ 115ms   8 KiB ✓ 94ms   16 KiB ✓ 186ms   64 KiB ✓ 265ms
pg bridge        1 KiB ✓ 365ms   16 KiB ✓ 472ms   256 KiB ✓ 813ms   1 MiB ✓ 1223ms
```

The correction now lives in the artifact, not in a Railway variable:
`safeTunnelMTU = "1100"` in `infra/rora-tail-bridge/main.go`, applied with
`os.Setenv` before any tsnet machinery reads it, and echoed on the ready line
(`tunnelMTU=1100`) so a deployment log states which value is in force. An
explicitly set environment variable still wins, so the value can be moved without
a rebuild while investigating. Both bridges were then redeployed **with the
variable deleted**, and both report `tunnelMTU=1100` from the compiled default.

Two things about this deserve to be said plainly.

**It was latent, and the previous phase's GREEN was not wrong so much as
incomplete.** Every proof this program had ever run through the bridges moved a
small payload: a `Server` header, a `select 1`, a session row, a version string.
8/8 was an honest result for what it measured. Nothing had asked the bridge to
carry a kilobyte, so nothing had discovered that it could not.

**1100 is a value with margin, not a measured maximum.** The largest working MTU
was not bisected, because the useful engineering answer is a value that works
with headroom on a path whose characteristics may vary. Establishing the true
ceiling, and deciding whether to enable `TS_DEBUG_ENABLE_PMTUD` instead, belongs
to the hardening phase.

The effect on the suites was immediate and is the best evidence that the
diagnosis was right. `mediaGateway.liveproof.mjs` went from *cannot complete in
600 seconds* to **35/36 in 104 seconds**. `mediaGatewayPrivate.liveproof.mjs` and
`delegatedImageClosure.liveproof.mjs` went from exiting early with "no live
fixture found" — which had looked like a thin dataset and was really the bridge
failing to fetch what they needed — to **23/23** and **13/13**.

---

## Actual Backend Supabase Client Proof

This is the previous report's largest open item, and it is closed.

`backend-logic/tests/privateDataPlane.integration.mjs` imports the modules the
production server imports and drives them at the bridges. It runs in an isolated
Railway service whose environment is **the production variable set with only the
data-plane origins redirected** — 57 variables copied verbatim, four overridden:

```
SUPABASE_URL              http://rora-tail-gateway.railway.internal:8080
SUPABASE_SERVICE_ROLE_KEY <self-hosted, verified different from the managed key>
SUPABASE_ANON_KEY         <self-hosted>
DATABASE_URL              postgresql://…@rora-tail-pg.railway.internal:6543/postgres
REDIS_URL                 redis://redis.railway.internal:6379   (unchanged)
```

It refuses to start if either URL matches `supabase.co` or
`pooler.supabase.com`, because it writes and deletes.

| Check | Result |
|---|---|
| `shared/db.js` PostgREST read | PASS — 3 rows from `rora_posts` |
| `shared/supabaseAdmin.js` PostgREST read | PASS — 3 rows from `verses` |
| PostgREST exact count (`Prefer` + `Content-Range`) | PASS — 3069 |
| PostgREST disposable write | PASS — inserted `platform_observations` |
| Read back own write | PASS — payload round-tripped identically |
| PostgREST RPC | PASS — `control_plane_postgres_stats` |
| Storage public bucket list | PASS — `rora-media`, 5 entries |
| Storage private buckets | PASS — `rora-resource-private`, `channel-hub-attachments` |
| Storage disposable upload | PASS — 89 bytes |
| Storage download own upload | PASS — bytes match |
| Cleanup: storage object | PASS — removed, confirmed non-downloadable |
| Cleanup: PostgREST row | PASS — deleted, confirmed absent |

Two live-only traps this found, neither of which a contract test would have
caught:

- `platform_observations` has **nine NOT NULL columns**, so a minimal insert is
  rejected by the database — a failure that looks nothing like a transport
  failure but arrives at the same place.
- `kind`, `mechanism` and `source_status` on that table are **CHECK-closed
  vocabularies** (`reachability|latency|saturation|error|configuration|liveness`,
  `poll|event|log|heartbeat|probe|derived`,
  `implemented|declared_for_phase_3`). A plausible-looking value is refused.

---

## Actual Session Store Proof

The real `connect-pg-simple` store, constructed the way `server.js` constructs
it, against `rora-tail-pg.railway.internal:6543`:

| Check | Result |
|---|---|
| Store construction | PASS |
| Full lifecycle: create → read → touch → destroy → confirm gone | PASS |
| Concurrency: 12 simultaneous sessions created, read back, destroyed | PASS — 12/12 |
| Reconnect: session readable across an idle gap, then destroyed | PASS |
| Straggler sweep | PASS — none |

Twelve is not arbitrary. The service-topology phase established that Supavisor's
transaction pool gives a **false positive at low concurrency** — a single client
appears to keep session state — and that twelve concurrent clients is what
reveals backend rotation. The session store survives it through the bridge.

---

## Realtime / Redis Proof

| Check | Result |
|---|---|
| Realtime contract surface (protocol v1, mount, topics) | PASS |
| Topic round-trip across all three arities | PASS — and a zero-param flow correctly refuses a parameter |
| `REDIS_URL` is Railway-local with no Tailnet identity | PASS — `redis.railway.internal:6379` |
| Redis set/get/del round-trip | PASS |
| `realtimeGateway.liveproof.mjs` through the bridges | **PASS — 17/17** |

Redis was not moved, not given a Tailnet identity, and not routed through a
bridge. The assertion is now executable rather than a promise: the check fails if
`REDIS_URL` ever contains `.ts.net`, a `100.x` address, or `rorasocial`.

The realtime gateway reports `enabled=false` under the production variable set,
which is correct — it shipped OFF in its own phase and this phase did not turn it
on. The live proof runs it with the flag forced on so the transport is genuinely
exercised.

---

## Media Gateway Proof

| Check | Result |
|---|---|
| `mediaGateway.contract.mjs` (frozen contract, on the repo) | **57/57** |
| `realtimeGateway.contract.mjs` (frozen contract, on the repo) | **29/29** |
| `mediaGateway.liveproof.mjs` **through the bridge** | **35/36** |
| `mediaGatewayPrivate.liveproof.mjs` through the bridge | **23/23 checks passed** |
| `delegatedImageClosure.liveproof.mjs` through the bridge | **13/13 checks passed** |
| `streamStorageObject` full body | PASS — 200, correct content-type |
| Range `bytes=0-9` | PASS — **206**, `Content-Range: bytes 0-9/89` |
| HEAD | PASS — 200 with `Content-Length`, no body |
| No Storage origin leakage in a projected URL | PASS |

The two private-media suites are worth dwelling on, because their result changed
completely once the MTU fault was fixed. Before it they exited early with *"no
live fixture found"* and *"no Showcase work with a cover resource"* — which looked
like a thin dataset and was actually the bridge being unable to fetch the objects
they needed. Afterwards they find their fixtures and pass every check.

Both then **fail to exit**, and are killed at the runner's deadline with all
checks green. That is not a private-path problem: run against the data host over
loopback they behave identically — `23/23 checks passed`, `13/13 checks passed`,
then hang until `timeout` kills them at 90s. Something in those two suites holds
the event loop open after its assertions finish. Pre-existing, reproducible off
the private path, and a tidy-up for whoever owns them.

The single genuine failure is in `mediaGateway.liveproof.mjs`:

```
✗ §8.3 eight concurrent 40 MiB streams do not cost eight buffered copies — terminated
```

That check moves **320 MiB**. Through the bridge, the same suite reports its
2.45 MiB fixture as `first byte 205.8ms, complete 16884.3ms` — **1.22 Mbit/s
sustained**, against 87 Mbit/s for the identical fetch on the data host. At
1.22 Mbit/s, 320 MiB needs about **37 minutes**. The check is not wrong and the
gateway is not broken; the private path simply cannot deliver that volume in a
test's lifetime. The proof passes 36/36 against the data host directly.

**This throughput number is a cutover input, not a test artifact.** After a
cutover, every media byte a browser receives travels from the data host, through
the tunnel, to Railway, and out again. At 1.22 Mbit/s a single 2.45 MiB image
takes seventeen seconds. Establishing whether that figure is the operator's
uplink, a DERP relay leg, or a cost of the reduced MTU — and what it means for
serving media at all — is the most important open question this phase produces.

---

## Browser Containment

| Forbidden origin | Findings |
|---|---|
| Supabase host | 0 |
| Storage host | 0 |
| Supabase Realtime | 0 |
| Tailnet (`.ts.net`, `100.x`) | 0 |
| Railway bridge (`*.railway.internal`) | 0 |
| `data.rorasocial.com` | 0 |

Asserted at the projection layer, which is where a leak would actually occur: a
payload containing Storage URLs is passed through `projectMediaDeep`, serialized,
and searched for every forbidden origin. Under the production variable set the
projected URL is `https://api.rorasocial.com/media/v1/o/…` — the Rora origin, a
signed opaque reference, and nothing else.

The private name is explicitly in the forbidden list. `data.rorasocial.com` must
never reach a browser, and the test fails if it ever does.

---

## Admin / Worker Regression, and the cutover manifest

`§32` asks which runtimes still need cutover wiring. Measured across every service
in the Railway project:

| Runtime | Data-plane variable | Currently points at | Cutover target |
|---|---|---|---|
| **rora** (backend) | `SUPABASE_URL` | managed Supabase | `http://rora-tail-gateway.railway.internal:8080` |
| | `DATABASE_URL` | managed pooler `:5432` | `…@rora-tail-pg.railway.internal:6543` |
| **adorable-analysis** (embed worker) | `DATABASE_URL` | managed pooler `:6543` | `…@rora-tail-pg.railway.internal:6543` |
| **builder** (aesthetic builder) | `DATABASE_URL` | managed pooler `:6543` | `…@rora-tail-pg.railway.internal:6543` |
| **scrapper** | `SUPABASE_URL` | managed Supabase | `http://rora-tail-gateway.railway.internal:8080` |
| **verse rec worker** | `SUPABASE_URL` | managed Supabase | `http://rora-tail-gateway.railway.internal:8080` |
| Redis | — | `redis.railway.internal` | **unchanged, by decision** |
| function-bun | — | no data-plane variables | nothing to do |
| both bridges | — | no data-plane variables | nothing to do |

**Five runtimes, seven variables.** The previous report described the cutover as
"exactly two variables on the `rora` service" — that was true of the *backend* and
incomplete as a program statement. Four more services hold their own managed
credentials and would keep talking to managed Supabase after a backend-only
cutover, which is a split-brain state. This table is the correction.

Note that `adorable-analysis` and `builder` already use the **transaction pool**
port, consistent with the service-topology phase's finding that every measured
Rora client belongs on `:6543`.

---

## Public Exposure Proof

| Service | Public domains |
|---|---|
| **rora-tail-gateway** | **none** |
| **rora-tail-pg** | **none** |
| rora-tail-probe | none |
| Redis | none |
| builder / scrapper / verse rec worker | none |
| rora | `rora-production-94a0.up.railway.app`, `api.rorasocial.com` (pre-existing) |
| adorable-analysis | `adorable-analysis-production.up.railway.app` (pre-existing) |
| function-bun | `function-bun-production-c334.up.railway.app` (pre-existing) |

Neither egress bridge has, or has ever had, a public domain or TCP proxy. The
three public services are pre-existing and untouched by this phase.

---

## Credential Incident

A diagnostic issued to determine why a Railway GraphQL call was returning 403
printed the raw response body, which contained `TS_AUTHKEY`. The root cause of the
403 turned out to be unrelated and worth recording separately: **Railway's API
rejects `Python-urllib`'s default User-Agent with 403 Forbidden** while accepting
the identical request from `curl`. Every subsequent API call in this phase sends
an explicit User-Agent and prints only derived facts, never response bodies.

Containment, in order:

1. `DELETE /api/v2/tailnet/-/keys/kzJiS3nVJ421CNTRL` → **HTTP 200**.
2. A replacement was minted (reusable, ephemeral, preauthorized,
   `tag:rora-backend-egress`, expiry 2026-11-29) and written directly to a
   `0600` file. Its value was never printed and never appeared on a command line.
3. `variableUpsert` installed it on both bridges with the payload passed as a
   JSON body from that file.
4. Verification asserted equality against the file and the **absence of the
   revoked key id** in the stored value, without printing either.
5. Railway auto-redeployed both bridges on the variable change; both **rejoined
   the tailnet on the new key** (`rora-rail-gateway-2` at `100.124.147.78`,
   `rora-rail-pg-1` at `100.108.95.10`), and the old ephemeral nodes drained.
6. `GET keys` confirms `kzJiS3nVJ421CNTRL` is **absent** from the tailnet.

This is the second time in this program that a tool has echoed this credential
back — `railway add -v` did it in the previous phase. The standing rule is now:
never render an API response body, and never place a secret on a command line.


## Unauthorized Access Proof

Measured, not asserted, at three layers.

**Tailnet ACL** — from an ordinary Windows member device, addressed both by IP and
by the private name, while Docker was still publishing on `0.0.0.0`:

```
:53   OPEN        :8000 BLOCKED   :5432 BLOCKED   :6543 BLOCKED   :4367 BLOCKED
```

**Egress identity** — from inside Railway, carrying `tag:rora-backend-egress`,
dialling by name through the bridge runtime:

```
data.rorasocial.com:5432  -> blocked
data.rorasocial.com:4367  -> blocked
data.rorasocial.com:22    -> blocked
```

Independently corroborated by `serviceTopology.liveproof.mjs`, which was written
for a different purpose entirely. Six of its checks — every one that targets the
**session pool on `:5432`** — fail from Railway with connection errors:

```
✗ B[session (5432)] the session store completes its full lifecycle
✗ B[session (5432)] the session store survives concurrent requests
✗ C[session (5432)] two concurrent workers never claim the same job
✗ D[session (5432)] a long-running query completes
✗ D[session (5432)] a multi-statement transaction commits
✗ D[session (5432)] session-scoped state under CONCURRENCY
```

Its remaining 19 checks — all of them on `:6543` and Redis — pass. A suite that
knows nothing about this phase's ACL confirms its central restriction by being
unable to violate it. Those six are counted as failures in the tally below rather
than quietly reclassified, because they *are* failures of that suite's
expectations: it was written for a topology in which the session pool is
reachable.

**Host bindings** — nothing is listening off loopback for `:5432` at all, so the
grant is not the only thing standing in the way.

**Public internet** — `data.rorasocial.com` is NXDOMAIN at three public
resolvers, `100.101.215.2` is a CGNAT address routable only inside the tailnet,
and neither Railway bridge has a public domain.

---

## Fixtures / Cleanup

```
FIXTURES created=17 removed=17 leaked=0
```

Each integration run created and removed: one `platform_observations` row, one
Storage object in `rora-resource-private`, fourteen session rows (one lifecycle,
twelve concurrent, one reconnect), and one Redis key. Removal is verified rather
than assumed — the deleted row is re-selected and must be absent, and the removed
object must fail to download.

A straggler sweep runs last and reported none on every run.

The `rora-tail-probe` Railway service holds a production-equivalent variable set
including the **self-hosted** service-role key and PostgreSQL password. It is
Railway-private with no public domain. It must be **deleted by the operator** —
the project token is not authorized for `serviceDelete`.

Two DNS-probe Tailnet nodes (`rora-rail-dnsprobe*`) were ephemeral and have
drained. Superseded bridge nodes likewise.

---

## Files Changed

**New, in `rora` (all untracked):**

```
infra/private-dns/docker-compose.yml              CoreDNS service, pinned, tailnet-bound
infra/private-dns/Corefile                        authoritative for one name, REFUSED for the rest
infra/private-dns/db.data.rorasocial.com          the zone
infra/private-dns/dnsprobe.py                     dependency-free DNS client
infra/tailnet/check-dns-consistency.sh            drift guard across zone / route / host / public
infra/tailnet/measure-exposure.sh                 the reachability matrix
infra/tailnet/publish-data-ports.sh               Serve publication + assertions (ready, unrun)
infra/tailnet/policy.before-privatedns.hujson     rollback copy
infra/supabase-bindings/docker-compose.rora-bindings.yml   canonical binding override
infra/rora-tail-dnsprobe/                         disposable tsnet DNS probe (main.go, go.mod, go.sum, Dockerfile)
backend-logic/tests/privateDataPlane.integration.mjs       this phase's integration proof
backend-logic/tests/privateDataPlaneSuite.mjs              multi-suite runner
docs/reports/infrastructure/private-data-plane-pre-change-snapshot-20260831.md
docs/reports/infrastructure/private-data-plane-private-dns-and-full-integration-report.md
```

**Modified:**

```
infra/tailnet/policy.hujson              DNS grants, three tests, private-name commentary
infra/rora-tail-bridge/main.go           safeTunnelMTU — the MTU correction
```

**Outside the repo:**

```
rora-infra/supabase/docker-compose.rora-bindings.yml   byte-identical deployed copy
rora-infra/supabase/.env                               COMPOSE_FILE only (backed up first)
```

**Live infrastructure changed:** the tailnet policy (applied), the split-DNS route
(applied), both bridge deployments (MTU), the `rora-tail-probe` service, and the
`rora-private-dns` container.

**Production `rora` service: untouched.** `SUPABASE_URL` is still
`tsghhaohnxlbdsrawsbc.supabase.co`, `DATABASE_URL` is still
`aws-0-us-west-2.pooler.supabase.com`, `REDIS_URL` is still
`redis.railway.internal`.

---

## Uncommitted Infrastructure State

Everything above is **uncommitted**. What runs on Railway and on the data host is
not reproducible from git history, which now matters more than it did last phase:
the MTU correction is a real defect fix living only in a working tree. §36 assigns
the commit to the hardening phase; this is a note that the gap has grown teeth.

The two `docker-compose.rora-bindings.yml` copies are byte-identical and verified
so, but nothing enforces that automatically — the same shape the program has used
before for shared authorities.

---

## Known Limitations

1. **Tailscale Serve is not configured.** `:8000` and `:6543` are published by
   binding the containers to the Tailscale address instead, which §21 names as
   the alternative. Same exposure, one less layer. Blocked on a root grant the
   session could not obtain; script and migration steps are written.
2. **The private name does not reach the Railway bridges.** Architectural, not
   fixable by upgrade. §18 fallback in use.
3. **1.22 Mbit/s sustained through the bridge.** Enough for API traffic and
   session rows; a serious question for media. Root cause unestablished.
4. **`TS_DEBUG_MTU=1100` is a value with margin, not a measured ceiling**, and it
   is a debug knob being used in production. Both deserve review.
5. **`JOSH-LAPTOP` specifically was not driven.** Same ACL class as the device
   that was measured, plus executable policy assertions; commands supplied.
6. **Two live proofs pass every check and then hang** rather than exiting.
   Reproducible over loopback, so pre-existing.
7. **`connectorBridge.liveproof.mjs` is 17/19 in the container**, 19/19 on the
   repo — two checks read source by repo path.
8. **`serviceTopology.liveproof.mjs` is 19/25**, and the six failures are the
   `:5432` session-pool checks that the ACL is supposed to prevent.
9. **The `rora-tail-probe` service still exists** and holds self-hosted
   credentials. Operator deletion required.
10. **Five runtimes still point at managed Supabase** — see the cutover manifest.
11. **The DNS grant widened `rora-data`'s netmap** from one member device to
    five. Visibility, not access, and the direct consequence of §10.
12. **Boot ordering is unproven.** The resolver binds a specific Tailscale
    address, so it must start after `tailscaled`. `restart: unless-stopped`
    recovers from a lost race; a real reboot was not tested.

---

## Items Deferred To Hardening

Beyond §41's existing list, this phase adds:

- Configure Tailscale Serve and remove the direct tailnet bind from the override.
- Establish the true MTU ceiling; evaluate `TS_DEBUG_ENABLE_PMTUD`; decide
  whether a debug envknob is acceptable long-term.
- **Investigate the 1.22 Mbit/s ceiling** — uplink, DERP relay, or MTU cost — and
  decide what it means for serving media after cutover.
- Commit `infra/` and the new tests; enforce the two-copy binding equality.
- Wire the four non-backend runtimes for cutover.
- Delete `rora-tail-probe`.
- Fix the two live proofs that never exit.
- Decide whether `:5432` can be removed from the compose file entirely.
- Boot-order and reboot persistence for `rora-private-dns` and the bindings.

---

## Production Cutover Implications

**Seven variables across five services**, not two:

```
rora                SUPABASE_URL  -> http://rora-tail-gateway.railway.internal:8080
rora                DATABASE_URL  -> postgresql://…@rora-tail-pg.railway.internal:6543/postgres
adorable-analysis   DATABASE_URL  -> postgresql://…@rora-tail-pg.railway.internal:6543/postgres
builder             DATABASE_URL  -> postgresql://…@rora-tail-pg.railway.internal:6543/postgres
scrapper            SUPABASE_URL  -> http://rora-tail-gateway.railway.internal:8080
verse rec worker    SUPABASE_URL  -> http://rora-tail-gateway.railway.internal:8080
(all five)          SUPABASE_SERVICE_ROLE_KEY / ANON_KEY -> the self-hosted pair
REDIS_URL           unchanged
```

Each service also needs the **self-hosted** keys; the managed and self-hosted
service-role keys are different values, and a service carrying the wrong one
fails closed rather than silently reading the wrong database.

Three things gate the cutover, in order:

1. **The throughput question.** 1.22 Mbit/s is the single largest unknown. It
   does not block an API-only cutover; it may block serving media.
2. **The MTU fix must be committed and deployed from a known revision.** It
   currently exists only in a working tree.
3. **The data sync.** The self-hosted database is fully populated but its
   contents are a snapshot, not a live mirror.

Rollback stays cheap: reverting the same seven variables restores managed
Supabase, because nothing was deleted, rotated or migrated.

---

## Required Quantitative Results

| Metric | Value |
|---|---|
| Private DNS records added | **1** (`data.rorasocial.com A 100.101.215.2`) |
| Public DNS records added | **0** |
| Restricted DNS routes added | **1** |
| DNS listeners by interface | tailscale0 udp+tcp: **1**; `0.0.0.0`: **0**; eth0: **0**; LAN: **0** |
| Successful Tailnet DNS clients | **1 measured** (Windows member, verified in the resolver's own log) |
| Railway tsnet DNS attempts / failures | **20 / 20** resolutions, **20 / 20** dials — all failed |
| Docker `0.0.0.0` data-port bindings before / after | **3 / 0** (6 / 0 counting IPv6) |
| Tailscale Serve TCP forwards | **0** (deferred — direct tailnet bind used) |
| Funnel forwards | **0** |
| Authorized application ports | **2** (`:8000`, `:6543`) + `:53` for DNS |
| Unauthorized application ports | **3** (`:5432`, `:4367`, `:22`) — each measured blocked |
| Real backend modules exercised | `shared/db.js`, `shared/supabaseAdmin.js`, `mediaArch/storageObjectStream.js`, `mediaArch/mediaReference.js`, `mediaArch/mediaProjection.js`, `realtimeArch/realtimeContract.js`, `express-session` + `connect-pg-simple`, `ioredis`, `pg` |
| HTTP / RPC / Storage checks | **12** — all pass |
| Session lifecycle checks | **5** — all pass |
| Realtime checks | **4** in-suite + **17/17** live proof |
| Media checks | **57/57** + **29/29** contracts; **35/36** + **23/23** + **13/13** live |
| Browser forbidden-origin findings | **0** across six origin classes |
| Fixtures remaining | **0** (17 created, 17 removed, every run) |
| Production env switches | **0** |
| Remote pushes | **0** |

---

## Verdict

**GREEN, with Tailscale Serve deferred and one open question.**

Against §40's criteria:

| Criterion | |
|---|---|
| `data.rorasocial.com` is a genuinely private Tailnet DNS name | ✅ |
| No public DNS record created for it | ✅ 9/9 NXDOMAIN |
| A private resolver answers only on the intended Tailnet path | ✅ |
| Normal authorized Tailnet clients resolve it | ✅ measured, incl. server-side log |
| Railway tsnet resolution empirically characterized | ✅ measured, root-caused in source |
| Bounded `.ts.net` fallback used honestly rather than weakening privacy | ✅ |
| Docker no longer binds `:8000`, `:5432`, `:6543` to `0.0.0.0` | ✅ 3 → 0 |
| `:8000`/`:6543` reachable over the Tailnet only through a Tailscale-controlled path | ✅ via direct tailnet bind, **not** Serve |
| `:5432` not published to the Tailnet | ✅ no listener, no grant, no allowlist entry |
| `tag:rora-backend-egress` still reaches `:8000` and `:6543` only | ✅ |
| Ordinary Tailnet nodes still cannot reach the data ports | ✅ measured |
| The real Rora backend Supabase clients work through the bridges | ✅ 28/28 |
| The real session store works through `:6543` | ✅ incl. 12-way concurrency |
| Media Gateway remains GREEN through the new path | ⚠️ 35/36 — the 320 MiB check is bandwidth-bound |
| Realtime Gateway GREEN, Redis Railway-local | ✅ 17/17 |
| Browser containment zero-provider, zero-Tailnet | ✅ |
| No Railway bridge became public | ✅ |
| Funnel disabled | ✅ |
| No production env switch, sync, push, or cutover | ✅ |

Two criteria are met by a different mechanism than the brief specified, and both
are called out rather than papered over: publication is a direct tailnet bind
instead of Serve, and the Media Gateway is 35/36 instead of 36/36 because one
check needs 37 minutes of bandwidth.

The phase also **fixed a defect it was not looking for**. The bridges could not
carry a payload above roughly a kilobyte, had never been asked to, and would have
failed at cutover in a way that looked like an application bug. Finding that is
worth more than the private name this phase set out to build.

---

## Evidence Index

| Evidence | Location |
|---|---|
| Pre-change snapshot + rollback | `docs/reports/infrastructure/private-data-plane-pre-change-snapshot-20260831.md` |
| Policy before / after | `infra/tailnet/policy.before-privatedns.hujson`, `infra/tailnet/policy.hujson` |
| DNS drift guard (re-runnable) | `infra/tailnet/check-dns-consistency.sh` → OK |
| Reachability matrix (re-runnable) | `infra/tailnet/measure-exposure.sh` |
| Serve publication (written, unrun) | `infra/tailnet/publish-data-ports.sh` |
| tsnet DNS probe + netmap dump | `infra/rora-tail-dnsprobe/main.go` |
| MTU correction | `infra/rora-tail-bridge/main.go` — `safeTunnelMTU` |
| Integration proof | `backend-logic/tests/privateDataPlane.integration.mjs` — 28/28 |
| Suite runner | `backend-logic/tests/privateDataPlaneSuite.mjs` |
| Binding override | `infra/supabase-bindings/docker-compose.rora-bindings.yml` |
| Resolver | `infra/private-dns/` |
| Upstream source consulted | `tailscale/tailscale` v1.86.5 and `main`: `net/tsdial/{tsdial,dnsmap}.go`, `net/tstun/mtu.go`, `wgengine/netstack/netstack.go` |
