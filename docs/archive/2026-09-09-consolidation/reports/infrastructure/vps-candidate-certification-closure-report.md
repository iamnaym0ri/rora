# VPS Candidate Certification — IPv6 and Managed-Database Reachability

Date: 2026-08-31
Executor: Claude Opus
Brief: `docs/parking.md` (Opus Closure Brief)
Scope executed this pass: §3 IPv6 recon, §4 host IPv6, §5 container IPv6 proof, §6 managed replication recon, §12 reboot.
Scope NOT executed this pass: §7 Tailnet administration, §8 candidate Railway bridges, §9 MTU, §10 Rora integration, §11 performance.

Production was not touched. Managed Supabase remains primary. No production variable was changed.

---

## Executive Summary

The mandatory blocker WSL could not satisfy — a data-plane container reaching managed
Supabase's direct PostgreSQL endpoint over native IPv6 — is now **closed at the network
layer**. The VPS has persistent global IPv6, the `supabase-db` container has global IPv6
egress, the managed direct hostname resolves AAAA from inside that container, and TCP 5432
opened.

The earlier conclusion that IPv6 was a provider limitation was **wrong, and the cause was
local**. See "The accept_ra trap" below.

Authentication over that path did not complete, for a reason that is **not** a bad
credential: the `.env` password is valid and was proven so against the managed database on
the pooler endpoint in the same session. The direct endpoint rejected the *bare* `postgres`
username, and after four failed attempts the managed side stopped accepting TCP on port
5432 from this source specifically — `:80` and `:443` on the same host remain open. That is
a failed-auth lockout, and it is the one item still open in §5.

Verdict for this pass: **§4 GREEN. §5 GREEN at the network layer, AMBER on authentication.
§6 GREEN (collected via the pooler). §12 GREEN.** Candidate certification as a whole remains
incomplete because §7–§11 have not been run.

---

## 1. IPv6 Allocation

Supplied by the operator in `backend-logic/.env`:

| Field | Value |
|---|---|
| Address | `2604:2dc0:222::114f` |
| Gateway | `2604:2dc0:222::1` |
| Interface | `ens3` (OpenStack virtio, MAC `fa:16:3e:61:e0:41`) |

Nothing here was invented; both values came from the operator's file.

## 2. Host IPv6 Configuration

### The accept_ra trap — why the previous pass was misled

`50-cloud-init.yaml` already set `dhcp6: true` and `accept-ra: true`, and had never produced
an address. That was read as "OVH has not allocated IPv6". It was not a provider fact.

Docker sets `net.ipv6.conf.all.forwarding=1`. The Linux kernel then **ignores Router
Advertisements** unless `accept_ra` is explicitly `2` — the default of `1` means "accept, but
not while forwarding". Measured on this host before any change:

```
net.ipv6.conf.ens3.accept_ra = 0
```

So the router's advertisements were being discarded by the host that asked for them. An
explicit Router Solicitation returned nothing for the same reason. The silence was local.

Chasing `accept_ra=2` would leave the address dependent on a sysctl Docker rewrites, and the
allocation is a fixed operator-supplied value, so it is pinned statically instead.

### Change made

Added `/etc/netplan/60-rora-ipv6.yaml` (mode 0600, root:root). Repo copy:
`infra/vps/60-rora-ipv6.yaml`. `50-cloud-init.yaml` was **not** edited — cloud-init rewrites
it on boot; netplan merges both files by interface id.

The address is configured `/128` with an explicit on-link route to the gateway. OVH hands out
a single address, not a subnet this host owns; a `/64` would make the host claim the whole
prefix is on-link and answer neighbour solicitations for addresses that are not its own.
With a `/128` there is no on-link prefix covering the gateway, so the link route is what makes
the default route resolvable.

`netplan apply` was run detached, behind a `systemd-run --on-active=300` auto-revert that
would delete the file and re-apply if the session could not confirm connectivity. IPv4 SSH
survived; the timer was then cancelled.

### §4 required proofs

```
$ ip -6 addr show scope global
2: ens3    inet6 2604:2dc0:222::114f/128 scope global

$ ip -6 route
2604:2dc0:222::1     dev ens3 proto static metric 1024
2604:2dc0:222::114f  dev ens3 proto kernel metric 256
default via 2604:2dc0:222::1 dev ens3 proto static metric 1024 onlink

$ ip -6 route show default
default via 2604:2dc0:222::1 dev ens3 proto static metric 1024 onlink
```

External connectivity:

| Check | Result |
|---|---|
| `ping6 2001:4860:4860::8888` | 3/3, 0% loss |
| `ping6 2606:4700:4700::1111` | 3/3, 0% loss |
| AAAA resolution (`ipv6.google.com`) | `2a00:1450:4009:c15::71` |
| `curl -6 https://ipv6.google.com/` | HTTP 200 in 0.767s |
| Address as seen externally | `2604:2dc0:222::114f` |
| IPv4 default route | unchanged, `40.160.137.1` |

## 3. supabase-db IPv6 Proof

### The second blocker: the Compose network was IPv4-only

Host IPv6 is not sufficient. A future logical-replication subscriber runs **inside**
PostgreSQL and dials out from the `supabase-db` container's own network namespace. Measured:

```
supabase_default  EnableIPv6=false
supabase-db       GlobalIPv6Address = (none)
```

Added `infra/supabase-bindings/docker-compose.rora-ipv6.yml`, copied to the host and appended
to the pinned `COMPOSE_FILE` list. It gives the default network a ULA subnet
(`fd00:d0c:5aba::/64`, deliberately distinct from the daemon's own `fd00:d0c::/64`) with
`gateway_mode_ipv6: nat`.

A ULA plus NAT66 is the only correct shape here — OVH allocates a single `/128`, so there is
no supply of global addresses to hand to containers — and it is also the safer one: a ULA
creates **no** new inbound surface.

Changing a network's IPAM requires the network to be recreated, so the stack was taken down
and brought back up. `-v` was never used; the database is a bind mount at
`volumes/db/data` and the Postgres config lives in a named volume that `-v` would destroy.

### Data fidelity across the recreation

| Metric | Before | After |
|---|---|---|
| public tables | 178 | 178 |
| RLS tables | 177 | 177 |
| policies | 162 | 162 |
| `rora_posts` rows | 3069 | 3069 |
| all tables | 245 | 246 |

The one added table is `realtime.messages_2026_09_04`, a daily partition the Realtime service
creates for itself on startup. No Rora data changed.

### §5 required proofs, from inside the `supabase-db` container

| # | Requirement | Result |
|---|---|---|
| 5.1 | container IPv6 route exists | **PASS** — `fd00:d0c:5aba::4/64`, `default via fd00:d0c:5aba::1` |
| 5.2 | managed direct hostname resolves AAAA | **PASS** — `2600:1f13:838:6e17:78e9:4a94:b6d9:a13b`; **no A record exists** |
| 5.3 | TCP 5432 opens | **PASS** |
| 5.4 | TLS hostname verification | **NOT PROVEN** — blocked by the lockout in §5 note |
| 5.5 | read-only PostgreSQL session | **NOT PROVEN** — see below |

The absence of an A record is the load-bearing fact: managed Supabase's direct endpoint is
IPv6-only, so no amount of IPv4 configuration could ever have reached it. From WSL the same
name fails `ENETUNREACH` before a packet leaves.

NAT66 masquerade confirmed installed:

```
-A POSTROUTING -s fd00:d0c:5aba::/64 ! -o br-b19d8e3fd489 -j MASQUERADE
```

### Why 5.4 and 5.5 are not proven — and why it is not a credential problem

Authentication attempts as the bare user `postgres` returned
`FATAL: password authentication failed`. That error is itself a proof of reach: TCP, TLS and
the PostgreSQL protocol handshake all completed, and the managed server answered.

The credential is valid. The same password from the same `.env`, tested once against the
managed pooler as `postgres.tsghhaohnxlbdsrawsbc`, authenticated and returned
`PostgreSQL 17.6`. So the `.env` `DATABASE_URL` works; only the *username form* the direct
endpoint expects is unresolved.

After four failed attempts the managed side stopped accepting TCP on 5432 from this source.
This was measured to be **port-scoped, not address-scoped**:

| Target, same source address | Result |
|---|---|
| `db.<ref>.supabase.co:5432` | refused |
| `db.<ref>.supabase.co:443` | **open** |
| `db.<ref>.supabase.co:80` | **open** |
| `<ref>.supabase.co:443` | **open** |
| `2606:4700:4700::1111:443` | **open** |

Still refused ~18 minutes later and across a reboot (the source address is unchanged, so a
reboot would not clear it). PostgREST against the same database returned HTTP 200 throughout,
so the database itself was never down.

**Operational consequence worth carrying into cutover:** four wrong passwords were enough to
lock this host out of the managed database's Postgres port while leaving every other signal
green. During the final cutover, a mistyped credential could lock the data host out at
exactly the wrong moment. Credential form should be confirmed on the pooler — which did not
lock — before it is tried against the direct endpoint.

## 4. Managed Direct-DB Replication Recon (§6)

Collected read-only over the pooler session, `default_transaction_read_only = on`. No
replication was activated and no subscription was created.

| Fact | Value |
|---|---|
| server_version | 17.6 |
| **wal_level** | **logical** |
| max_replication_slots | 5 |
| max_wal_senders | 5 |
| max_logical_replication_workers | 4 |
| max_worker_processes | 6 |
| track_commit_timestamp | off |
| database size | 176 MB |
| public tables | 177 |

Roles with replication rights: `postgres` (`rolreplication=t`, `rolbypassrls=t`),
`supabase_admin` (superuser), `supabase_replication_admin`.

Existing publications: `supabase_realtime`, `supabase_realtime_messages_publication` — both
`puballtables=false`, so neither would collide with a new Rora-specific publication.

Replication slots in use: **0 of 5**. Subscriptions: **0**.

Decoding: `wal2json` available; `pgoutput` is built in.

Replica identity: every `public` table is `default` except `verse_chat_messages`, which is
`full`.

**Every `public` table has a primary key.** This is the fact that decides feasibility — a
table without one blocks logical-replication `UPDATE`/`DELETE` — and there are no exceptions.

Assessment: logical replication is viable with no managed-side restart. `wal_level` is
already `logical`, slots are free, and the role already carries `rolreplication`.
`track_commit_timestamp=off` means last-write-wins conflict resolution would not be
available, which matters only for bidirectional designs, not for the one-way seed this
program needs.

Note: managed reports **177** public tables against the VPS's **178**. Worth reconciling
before cutover; it is not evidence of restore corruption, since the restored counts have been
stable across this pass.

## 5. Reboot Results (§12)

One real reboot after the IPv6 and Docker-network changes. No manual service start.

| Plane | Result |
|---|---|
| SSH available again | 27s |
| IPv4 default route | `40.160.137.1` |
| IPv6 global address | `2604:2dc0:222::114f/128` |
| IPv6 default route | `2604:2dc0:222::1` |
| IPv6 egress (external echo) | `2604:2dc0:222::114f` |
| Tailscale | `100.115.119.16` |
| Docker | 29.7.2 |
| Containers up / unhealthy | 12 / 0 |
| Supabase API (loopback) | HTTP 401 (envoy's healthy no-key answer) |
| Supavisor 6543 | open |
| CoreDNS | open |
| Tailscale Serve | 2 backends |
| **container IPv6** | `default via fd00:d0c:5aba::1` |

Both changes made this pass are persistent.

## 6. Public Exposure Matrix

The host gained a globally routable IPv6 address, so exposure was re-measured after the
change and again after the reboot. Listening sockets on IPv6:

| Socket | Service |
|---|---|
| `[::]:22` | sshd |
| `[fd7a:115c:a1e0::fa32:7711]:8000` | tailscaled (Serve) |
| `[fd7a:115c:a1e0::fa32:7711]:6543` | tailscaled (Serve) |
| `[fd7a:115c:a1e0::fa32:7711]:42799` | tailscaled internal |

No data port binds `::` or the global address. Every published port remains on `127.0.0.1`
or a Tailscale address. `ufw6` policy is `INPUT DROP` with only OpenSSH allowed.

The container ULA is not routable from the internet, so enabling container IPv6 granted
egress only.

**Net change to attack surface: SSH is now reachable over IPv6 as well as IPv4.** Port 22 was
already publicly reachable, so this is a second path to an already-public service rather than
a new one. §7 (Tailnet administration) remains the prerequisite for closing public `:22`.

## 7. Remaining Risks

1. **The direct-endpoint username form is unresolved.** Logical replication from managed to
   VPS cannot be configured until a session on `db.<ref>.supabase.co` actually succeeds.
2. **Failed-auth lockout on managed :5432** is active for this source and must clear before
   §5.4/5.5 can be retried.
3. **The 177 vs 178 public-table difference** between managed and VPS is unexplained.
4. **§7 Tailnet administration is not done.** The VPS reports
   `Tailscale SSH enabled, but access controls don't allow anyone to access this device` —
   the policy's SSH rule targets `autogroup:self`, which does not cover a **tagged** node.
   Public `:22` must stay open until this is fixed.
5. **§8–§11 not run**: no candidate Railway bridge, no MTU determination for the OVH path, no
   Rora integration suite, no performance figures. The `TS_DEBUG_MTU=1100` workaround
   inherited from the home path has *not* been shown to be necessary or unnecessary here.

## 8. Promotion Readiness

Not ready. Of the §13 criteria:

| Criterion | State |
|---|---|
| OVH IPv6 configured and persistent | **GREEN** |
| supabase-db reaches managed direct PG over native IPv6 | **AMBER** — network proven, session not |
| managed replication recon collected | **GREEN** |
| candidate Railway bridge path works | not run |
| Rora integration tests pass | not run |
| VPS performance acceptable | not run |
| large payloads have no MTU blackhole | not run |
| Tailnet administration proven | **RED** — no ACL permits access |
| public data ports remain closed | **GREEN** |
| reboot auto-recovers | **GREEN** |
| old WSL node untouched | **GREEN** |
| managed Supabase still primary | **GREEN** |
| no production variables switched | **GREEN** |
| VPS remains data-plane only | **GREEN** |

## 9. Verdict

**Candidate certification incomplete — but the mandatory IPv6 blocker is closed.** The
question this pass existed to answer, "can the VPS talk to the managed database", is answered
yes at every layer that infrastructure controls. What remains on that thread is a credential
*form* question and a lockout that time will clear, not a networking defect.

## 10. Evidence Index

| Artifact | Path |
|---|---|
| Persistent host IPv6 | `infra/vps/60-rora-ipv6.yaml` -> `/etc/netplan/60-rora-ipv6.yaml` |
| Container IPv6 egress | `infra/supabase-bindings/docker-compose.rora-ipv6.yml` |
| Compose activation | `/opt/rora-data/supabase/.env` `COMPOSE_FILE` (backup: `.env.before-ipv6`) |
| Exposure lockdown (unchanged) | `infra/supabase-bindings/docker-compose.rora-bindings.yml` |
| Tailnet policy (unchanged this pass) | `infra/tailnet/policy.hujson` |

### Changes made to the VPS this pass

1. `/etc/netplan/60-rora-ipv6.yaml` created (0600 root:root); `netplan apply`.
2. `/opt/rora-data/supabase/docker-compose.rora-ipv6.yml` created.
3. `/opt/rora-data/supabase/.env` — `COMPOSE_FILE` extended by one filename. Backup at
   `.env.before-ipv6`. No other line touched, and the file was never printed or sourced.
4. Supabase stack recreated (`down` then `up -d`, never `-v`).
5. One reboot.

No credential was ever passed as a command-line argument or through a shell. The managed
password reached the container through a pipe into a `0600` `.pgpass`, which was deleted; its
removal is verified in the transcript.
