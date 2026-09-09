# Rora — Database-Only VPS Migration and Candidate Certification

**Date:** 2026-08-31
**Executor:** Claude Opus
**Candidate:** `rora-data-vps` — OVH Public Cloud, `100.115.119.16`, `tag:rora-data-candidate`
**Verdict:** **Migration GREEN. Candidate certification INCOMPLETE — blocked on IPv6.**
**Production changes:** none. Managed Supabase remains primary, the WSL node is untouched, no Railway variable changed, no cutover.

---

## Executive Summary

The database and Storage now live on the VPS, restored from the portability
bundle and verified to the byte. Row counts are **identical across 211 tables**,
all **460 Storage objects** match their source SHA-256, and the host survives a
real reboot with **no manual intervention**.

What went well is easy to state. What went wrong is more useful:

- **My Phase-A dump was subtly wrong.** I took it with `--no-owner
  --no-privileges`, which looked tidy and discarded the schema ACLs Supabase's
  own services depend on. GoTrue and Storage restart-looped on the VPS with
  errors that named neither privileges nor ownership. Re-dumped with ownership
  and privileges — **675 ACL entries**, TOC 2527 → 3202 — and both recovered.
  The bundle and `restore-database.sh` are corrected.
- **My verifier had a false positive.** It stripped the baseline CSV's header by
  *position*, but that header sorts into the middle of the file, so it discarded
  a real data row and then reported it as a difference. Fixed to strip by
  content. A verifier that can fail for reasons unrelated to what it verifies is
  worse than none.

**The blocker is the VPS itself, and it is the reason this migration exists.**
This instance has **no IPv6 at all** — no address, no route, and an explicit
Router Solicitation gets *"No response"*. The managed Supabase direct endpoint is
IPv6-only, so §21's mandatory proof cannot be run and §29 cannot be GREEN. This
is an OVH-side allocation, not host configuration: it is an OpenStack Public
Cloud instance, where IPv6 must be attached to the instance's network.

Trading a Windows host that cannot do IPv6 for a Linux host that also cannot do
IPv6 solves the boot, tooling and reliability problems — which are real and now
demonstrably solved — but not the one that motivated the move.

---

## Locked Role Separation

The VPS holds the data plane and nothing else. Verified after transfer, not assumed:

```
.git             0        node_modules   0
rora-frontend    0        backend-logic  0
package.json     0
```

The 2 GB working-tree archive stayed on the development machine, per §4. The VPS
received an **82 MB, 511-file** payload: dump, roles, row-count baseline, 460
object binaries, Supabase config, restore scripts, manifests. No application
source, no Git history, no IDE, no Redis, no workers.

| Platform | Role | Changed? |
|---|---|---|
| Local WSL | development + rollback reference | untouched |
| Vercel | production frontend | untouched |
| Railway | production application plane | untouched |
| **OVH VPS** | **private data plane** | **created** |
| Managed Supabase | production PRIMARY | untouched |

---

## VPS Recon

```
distro    Ubuntu 26.04 LTS (resolute)      kernel  7.0.0-14-generic
cpu       6 vCPU Intel Haswell             memory  11 GiB (10 available)
disk      96 GB ext4, 94 GB free           swap    none
IPv4      40.160.137.98/32 via 40.160.137.1
IPv6      NONE — no address, no route
chassis   OpenStack Nova · DNS 213.186.33.99 · search openstacklocal
```

**26.04 is much newer than the 24.04 the brief anticipated**, so §7's
compatibility question was answered before anything was installed rather than
assumed:

```
download.docker.com/linux/ubuntu/dists/resolute    HTTP 200
pkgs.tailscale.com/stable/ubuntu/dists/resolute    HTTP 200
```

Both publish for `resolute`, and Supabase runs in containers where the host
distro is nearly irrelevant. §7 says keep the current release absent a concrete
incompatibility; there is none. **No reinstall.**

Access was proven before any mutation: SSH as `ubuntu` with the migration key,
**passwordless sudo**, and an scp round-trip. The address lives in `~/.ssh/config`
as `rora-vps` and **not** in any repository file, per §6.

---

## Minimal Payload

`~/rora-data-vps-package/` — 82 MB, 511 files, all checksums verifying at both ends.

| Directory | What |
|---|---|
| `database/` | custom-format dump, roles (`--no-role-passwords`), exact row-count baseline |
| `storage/` | 460 object binaries + manifest with per-object SHA-256 |
| `infra/` | Supabase compose + bindings override, pooler/gateway/init config, private DNS, health tooling, systemd |
| `scripts/` | bootstrap, install, restore ×2, import/verify storage, verify |
| `manifests/` | source snapshot, restore order, bundle provenance |

Deliberately excluded: the PostgreSQL data directory (§15), the raw Storage
volume (§17), `.env` (§12), and `.env.example` — that last one ships upstream
demo JWTs and the real `.env` arrives separately, so it added only noise to the
secret scan.

---

## Tailnet Candidate Identity

Joined as `rora-data-vps` → `100.115.119.16`, carrying **`tag:rora-data-candidate`
only**.

The policy gained the tag, an operator-only grant, and — more importantly — an
executable assertion that the candidate is isolated from production authority:

```hujson
{ "src": ["josh-laptop", "rora-server"], "dst": ["tag:rora-data-candidate"],
  "ip": ["tcp:22", "tcp:53", "udp:53", "tcp:8000", "tcp:6543"] },

// test
{ "src": "tag:rora-backend-egress",
  "deny": ["tag:rora-data-candidate:8000",
           "tag:rora-data-candidate:6543",
           "tag:rora-data-candidate:5432"] }
```

That deny is the one that matters. It fails the whole policy if anyone grants the
production egress identity access to the candidate before promotion — which would
let the live backend reach a half-restored database. The production grants still
target the old WSL node, unchanged.

The enrolment key was **non-reusable, non-ephemeral** (a long-lived server, unlike
the Railway bridges), **1-hour expiry**, written to a 0600 file, transferred by
scp, consumed, then shredded on both ends. It never appeared on a command line.

---

## Transfer Verification

```
rsync    657 files, 83,526,962 bytes, 37 seconds
on VPS   sha256sum -c SHA256SUMS.txt  ->  ALL 511 CHECKSUMS VERIFY
```

Secrets went separately (§12): the self-hosted `.env` by scp, installed 0600, the
temp copy shredded. Verified by fingerprint rather than by eye —
**7/7 security-relevant values transferred intact**, with no value printed:

```
POSTGRES_PASSWORD f50f458fdf2eaf19   JWT_SECRET      feda7c0449205396
ANON_KEY          63eacde30912c690   SERVICE_ROLE_KEY e0fe5f95296ba021
SECRET_KEY_BASE   e4537d0a619fc28c   VAULT_ENC_KEY   39f31bf1b42cd9c5
POOLER_TENANT_ID  bf68e21930448784
```

---

## Native Linux Bootstrap

`bootstrap-host.sh`, one run, idempotent. Installed versions match the source
exactly — which is the point of a host migration:

| | VPS | Source |
|---|---|---|
| Docker | 29.7.2 | 29.7.2 |
| Compose | 5.5.0 | 5.5.0 |
| Tailscale | 1.102.3 | 1.102.3 |

sshd set to keys-only, `ufw` default-deny with **only OpenSSH and `tailscale0`**,
unattended security updates on, `/opt/rora-data/` created as a data-only layout.

Docker was configured with **IPv6 enabled** (`fixed-cidr-v6: fd00:d0c::/64`,
`ip6tables`) at bootstrap rather than later. That is deliberate: the container is
the replication initiator, so it needs its own route. The configuration is
correct and waiting; it has no host IPv6 to work with yet.

---

## Supabase Deployment

Exactly the pinned stack (§13). No opportunistic upgrades.

```
PostgreSQL 17.6      Storage API 1.60.4   Supavisor 2.9.5
PostgREST 14.12      Envoy 1.39.0         GoTrue 2.189.0
Realtime 2.102.3     CoreDNS 1.14.7       self-hosted/v0.8.0
```

The bindings override needed one change: it pinned the *WSL* Tailscale address.
`RORA_TAILNET_IP` now comes from `tailscale ip -4` at deploy time, so the same
file works on any host.

---

## Database Restore

Three attempts, and the second and third are the interesting ones.

**Attempt 1** — `--single-transaction --exit-on-error` failed on
`schema "_realtime" already exists`. The Supabase image runs its own init SQL on
first start, so the destination is never an empty cluster. Rolled back cleanly,
nothing half-applied.

**Attempt 2** — `--clean --if-exists` restored with **0 errors**, and 179/177/162
matched immediately. But **GoTrue and Storage restart-looped**:

```
auth    : "no schema has been selected to create in (SQLSTATE 3F000)"
storage : relation "migrations" does not exist
```

Neither message mentions privileges, and the obvious suspects were wrong.
`search_path` was **identical** on both hosts (`auth`, `storage` respectively).
Schema ownership was **near-identical**. The measurement that found it:

```
has_schema_privilege('supabase_auth_admin','auth','CREATE')
  source  t
  VPS     f
```

**The cause was my own Phase-A dump**, taken with `--no-owner --no-privileges`.
That discards the ACLs, and Supabase's services depend on them: without CREATE on
`auth`, GoTrue cannot create its migrations table and reports it as "no schema
selected"; without USAGE on `storage`, the Storage API cannot see
`storage.migrations`.

**Attempt 3** — re-dumped **with** ownership and privileges (**675 ACL entries**,
TOC 2527 → 3202), re-transferred, restored. Six errors, all
`cannot drop inherited constraint` on Realtime's daily partitions, all classified
benign by the script. Both services recovered.

`restore-database.sh` now preserves ownership and privileges and explains why in
a comment at the decision point.

## Database Fidelity

**Zero unexplained differences.**

```
row counts vs the source baseline: identical across 211 tables
```

| Check | Source | VPS |
|---|---|---|
| PostgreSQL | 17.6 | **17.6** |
| public tables | 179 | **179** |
| RLS tables | 177 | **177** |
| policies | 162 | **162** |
| extensions | 8 | **8** |
| `public` rows | 97,826 | **identical, table by table** |
| `rora_posts` | 3,069 | **3,069** |
| `storage.objects` | 460 | **460** |
| pgvector | 0.8.2 | **0.8.2** |

The comparison is exact `count(*)` per table via `query_to_xml`, not
`n_live_tup` estimates — a restore verified against estimates is not verified.

One difference that is explained: **31 roles on the VPS against 16 in the dump**.
The Supabase image creates its own role set at init, and the dump adds the rest.
Every role the application uses is present with matching `rolconfig`.

## Storage Restore

Uploaded through the Storage API, never as a volume copy:

```
uploaded 460, failed 0, hash mismatches 0
```

Each object's SHA-256 is verified **before** upload, so a bundle corrupted in
transfer fails at import rather than surfacing later as a broken image.

**The version rule held.** `storage.objects.version` names the physical file and
the local Storage service owns it. The database restore wrote the *source*
host's values; uploading through the API made this host assign its own and update
those rows. Nothing reapplied the old snapshot afterwards — which would have left
metadata pointing at objects this host never wrote.

## Storage Fidelity

Every object **fetched and hashed**, not counted:

```
storage: 460 object(s) fetched — missing 0, size 0, hash 0
```

| Bucket | Visibility | Objects | Expected |
|---|---|---|---|
| `rora-media` | public | 448 | 448 ✅ |
| `rora-resource-private` | private | 4 | 4 ✅ |
| `channel-hub-attachments` | private | 8 | 8 ✅ |
| **total** | | **460** | **460 ✅** |

Behavioural proofs beyond byte equality:

| Check | Result |
|---|---|
| public read, **no credential** | HTTP 200, 83,760 bytes, **sha256 matches manifest** |
| Range `bytes=0-99` | **HTTP 206**, 100 bytes |
| HEAD | HTTP 200 |
| private object via the **public** route | HTTP 400 — correctly refused |
| disposable upload → read → delete → confirm gone | 200 → 200 → 200 → 400 |

A note on method: an earlier public-read check returned 400 and looked like a
failure. It was my test using the first `list` entry, which is a **folder** (null
`id`), not an object. Re-run against a real key from the manifest it returns 200.
The same folder trap is handled in the exporter, which recurses.

---

## Listener / Public Exposure Matrix

Measured from **outside**, over the public IP, from the development machine:

| Port | From the public internet | Over the Tailnet |
|---|---|---|
| 22 | OPEN (SSH, temporary per §9) | — |
| **8000** | **BLOCKED** | HTTP 200 |
| **6543** | **BLOCKED** | OPEN |
| **5432** | **BLOCKED** | **closed** |
| 53 | **BLOCKED** | operator-granted |
| 3000, 8443 | BLOCKED | — |

Host listeners are `127.0.0.1:8000` and `127.0.0.1:6543` only. **No `:5432` on
any interface. No wildcard bind. No public data listener.**

Publication is **Tailscale Serve**, both mappings marked *(tailnet only)*; the
direct Docker binds to the Tailscale address were removed once Serve was proven,
so Serve is the sole publisher. **Funnel: 0 public entries.**

## Private DNS Candidate

CoreDNS deployed on the VPS, bound to `100.115.119.16:53` only, answering for
`data.rorasocial.com` with the **VPS** address and refusing everything else:

```
data.rorasocial.com A -> NOERROR [100.115.119.16]
google.com          A -> REFUSED
```

**The production split-DNS route was not switched.** It still points at the WSL
node, which stays canonical until promotion. Candidate testing uses the MagicDNS
name `rora-data-vps.tail3e8e6b.ts.net`.

---

## Native IPv6 / Managed DB Proof — **BLOCKED**

§21 is mandatory and cannot be satisfied on this instance.

```
ip -6 addr show scope global   ->  (nothing)
ip -6 route show default       ->  (nothing)
tcpdump icmp6 RA, 20s          ->  0 packets
rdisc6 -1 ens3 (explicit RS)   ->  Timed out. Timed out. Timed out. No response.
```

Netplan *asks* for `dhcp6: true` and `accept-ra: true`, and the kernel's global
`accept_ra` is 1 — the host is configured correctly and **the network is not
answering**. An explicit Router Solicitation getting no response is conclusive:
there is no IPv6 router on this segment.

This is an **OVH Public Cloud** instance (`OpenStack Nova`, `openstacklocal`).
IPv6 there is attached to the instance's network by the provider; it is not
something the guest can configure into existence. Docker is already configured
for IPv6 and is waiting on a host route that does not exist.

Consequently the managed-endpoint proof and the logical-replication catalog recon
(§21's second half) were **not run**. They are downstream of a connection that
cannot be opened.

**This is the same class of blocker that motivated leaving WSL.** The Windows
host could not give the VM IPv6 because of the OS; this host cannot because of
the provider network. The migration fixed everything else it was meant to fix.

---

## Railway Candidate Path · Real Rora Integration · Performance

**Not performed.** §22–24 are downstream of a certification that cannot complete
while §21 is blocked, and each would create Railway services and drive traffic
for a candidate that cannot yet be promoted.

The prerequisites are in place: the candidate serves `:8000` and `:6543` over the
Tailnet, `verify-rora-data.sh` is proven, and the integration suites exist and
pass against the source. When IPv6 is provisioned, these run unchanged with
`PERF_TARGET` and the bridge `TARGET_ADDR` pointed at
`rora-data-vps.tail3e8e6b.ts.net`.

Deferring them is deliberate. §24 says explicitly not to promote because the VPS
was already purchased, and measuring a candidate that cannot pass its mandatory
gate would produce numbers that invite exactly that.

---

## Reboot Certification — **PASSED**

A real `reboot`, with OVH console recovery known beforehand.

```
host down after            4s
SSH answering again after 18s
data plane ready after     0s more
manual service commands    none
```

Everything came back on its own:

| | |
|---|---|
| Tailnet | Running, `100.115.119.16`, `tag:rora-data-candidate` — same address |
| Gateway `:8000` | HTTP 401 to an unauthenticated request — the healthy answer |
| Supavisor `:6543` | up |
| Tailscale Serve | 2 tailnet-only mappings restored |
| Funnel | 0 public entries |
| Private DNS | resolving |
| Containers | 12 running, 11 healthy (the 12th, CoreDNS, has no healthcheck) |
| systemd units | all three active |

Post-reboot fidelity re-checked, not assumed: **179 tables, 162 policies, 3,069
`rora_posts`, 460 storage objects, 8 extensions** — unchanged.

Three units carry this, installed and enabled:
`rora-tailscale-address` (polls for the address, no sleep) →
`rora-data-plane` (compose bring-up) → `rora-tailscale-serve` (re-asserts, after
waiting for the local listeners to exist).

**~18 seconds from reboot to a fully serving private data plane** — against a
WSL host whose equivalent was never measured because it needed a Windows logon.

---

## Source WSL Preservation

Untouched and still serving as rollback and reference.

```
standby-health.py  ->  DEGRADED — 23 ok, 1 warn, 0 fail
```

Identical to before this session. The single warn is the known Tailscale Serve
gap on that host. Its Tailnet identity, production grants and split-DNS route are
unchanged, and the production bridges still resolve to it.

---

## Known Limitations

1. **No IPv6 on the VPS.** Provider-side; blocks §21, §29 and the later
   replication phase.
2. **§22–24 not performed** — Railway candidate bridges, real Rora integration,
   performance certification. Deferred behind §21.
3. **Managed physical replication recon not collected** — needs the direct
   connection §21 cannot open.
4. **Public SSH is open** on `:22`, which §9 permits during bootstrap. Once
   Tailnet SSH is granted for the candidate it can be closed.
5. **Tailscale SSH is unusable to the candidate** — the tailnet's `ssh` block
   allows `autogroup:member → autogroup:self`, and a tagged node has no user
   owner. Regular SSH works; add an explicit rule if Tailnet SSH is wanted.
6. **The restore leaves 6 benign `cannot drop inherited constraint` errors** on
   Realtime's daily partitions. Classified, not suppressed.
7. **`storage.objects.version` on the VPS is locally owned** — correct, and it
   means the VPS copy is not byte-identical in that column. By design.
8. **Only `ubuntu` has passwordless sudo.** Fine for now; worth review before
   the VPS is canonical.

---

## Promotion Readiness

Against §29:

| Criterion | |
|---|---|
| VPS contains only data-plane responsibilities | ✅ verified after transfer |
| Full Rora repo not deployed as VPS runtime | ✅ 0 matches for `.git`, source, `node_modules` |
| Candidate Tailnet identity isolated from production | ✅ tag + executable deny assertion |
| No public data ports | ✅ measured from outside |
| Correct pinned Supabase stack healthy | ✅ 11/12 healthy, versions match exactly |
| DB restore zero unexplained differences | ✅ 211 tables identical |
| All 460 Storage objects verify byte-for-byte | ✅ 0 missing, 0 size, 0 hash |
| Destination Storage versions locally owned | ✅ |
| Raw Postgres and host `:5432` unexposed | ✅ |
| `:8000`/`:6543` Tailnet-private | ✅ via Serve, funnel off |
| **supabase-db has native IPv6 to managed** | ❌ **no IPv6 on the instance** |
| Candidate Railway path works | ❌ not attempted |
| Real Rora integration suites pass | ❌ not attempted |
| Performance acceptable vs managed | ❌ not measured |
| Native Linux reboot auto-recovers | ✅ ~18 s, no manual commands |
| Old WSL node untouched | ✅ |
| Managed Supabase remains primary | ✅ |
| No production cutover | ✅ |

**The migration is GREEN. The candidate is not certified**, and the gap is one
provider-side allocation plus the three tests that sit behind it.

### What unblocks this

**Attach IPv6 to the instance in the OVH Public Cloud console** — the network the
instance is on needs an IPv6 subnet, or the instance needs an IPv6-capable
network attached. Once `ip -6 route show default` returns a route:

1. `docker compose up -d` picks up the already-configured Docker IPv6.
2. Run §21's proof from inside `supabase-db`.
3. Run §22–24 unchanged.

If OVH cannot provide IPv6 on this product, the alternatives are the same three
the previous phase costed: buy Supabase's IPv4 add-on for the direct endpoint
(cheapest, changes nothing else), use a different instance type or provider that
does IPv6, or accept a relay in the replication path.

---

## Evidence Index

| Evidence | Location |
|---|---|
| Minimal payload | `~/rora-data-vps-package/` (82 MB, 511 files) |
| Payload manifest | `~/rora-data-vps-package/MIGRATION-MANIFEST.md` |
| Restore order | `~/rora-data-vps-package/manifests/RESTORE-ORDER.md` |
| Restore + verify tooling | `infra/vps/` and `/opt/rora-data/payload/scripts/` on the VPS |
| Fidelity baseline | `~/rora-data-vps-package/database/row-counts-*.csv` |
| Storage manifest with per-object SHA-256 | `~/rora-data-vps-package/storage/storage-manifest.json` |
| Tailnet policy incl. candidate isolation | `infra/tailnet/policy.hujson` |
| Rollback copy | `infra/tailnet/policy.before-vps-candidate.hujson` |
| VPS boot units | `/etc/systemd/system/rora-*.service` |
| SSH route (outside the repo, per §6) | `~/.ssh/config` host `rora-vps` |
| Source snapshot | `docs/reports/infrastructure/vps-migration-source-snapshot.md` |
| Why IPv6 matters | `docs/reports/infrastructure/pre-activation-operator-closure-report.md` |
| Open operator actions | `docs/reports/infrastructure/OPERATOR-ACTIONS.md` |
