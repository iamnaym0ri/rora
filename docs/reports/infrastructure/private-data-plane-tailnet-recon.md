# Rora Private Data Plane — Existing Tailnet + Windows/WSL Network Recon

**Phase:** read-only reconnaissance
**Date:** 2026-08-30
**Verdict:** **GREEN** — Option B is **READY WITH BOUNDED CONFIG CHANGES**
**Mutations performed:** **none**

---

## Executive Summary

The current networking reality is now fully established by direct evidence.

* Tailscale runs **only on Windows** (v1.102.2, service `Tailscale`, Running/Automatic).
  **WSL has no Tailscale whatsoever** — no binary, no package, no service, no
  process, no interface, no `100.x` address.
* The Tailnet is **`iamnaym0ri.github`**, MagicDNS enabled tailnet-wide with
  suffix **`tail3e8e6b.ts.net`**. Five nodes, **all online, all untagged**, no
  exit nodes, no subnet routers, **Serve and Funnel both unconfigured**.
* The current remote-development path was **proven live, on both sides
  simultaneously**, not inferred:

  ```
  JOSH-LAPTOP 100.110.63.1
      -> rora-Server Tailscale IP 100.70.158.44 : 4367
      -> Windows netsh portproxy   (svchost PID 2424, iphlpsvc)
      -> WSL 172.25.123.66 : 4367  (arrives from gateway 172.25.112.1)
      -> WSL sshd (socket-activated, Port 4367 — not 22)
      -> 21 VS Code remote-server processes
  ```

* **The Rora data services are not exposed to the Tailnet or the LAN today.**
  `:8000`, `:5432`, `:6543` are bound **loopback-only** on Windows by `wslrelay`
  and have **no portproxy rule**. Measured closed on both the LAN IP and the
  Tailscale IP. Raw PostgreSQL publishes **no host port at all**.
* Nothing blocks Option B. `/dev/net/tun` exists (mode 666), the `tun` module is
  loaded, systemd is PID 1, UDP 41641 is free, `iptables`/`nft` are present, and
  no subnet overlaps Tailscale's `100.64.0.0/10`.
* **One bounded config change is required**: `/etc/resolv.conf` is a symlink to
  the WSL-managed `/mnt/wsl/resolv.conf`, which will fight `tailscaled`'s DNS
  management. Resolved either by `--accept-dns=false` or by setting
  `generateResolvConf=false` in `/etc/wsl.conf`.

Two items are raised that the brief did not anticipate and that need a decision
before the implementation phase — see §22 (**Railway backend Tailnet membership**)
and §19 (**existing Tailnet exposure of four dev ports**).

---

## Program State Consumed

Accepted as GREEN from prior phases and not re-litigated here:

managed database dump · self-hosted PostgreSQL restore · Storage metadata restore ·
460/460 Storage binaries restored and verified · Storage URL local canonicalization ·
private-data-plane repository recon · repository credential security closure ·
Rora Media Gateway · mechanical HTTP media migration · delegated private-image
closure · Rora Realtime Gateway · mechanical Realtime migration · browser Supabase
Realtime removal · browser Supabase env/package removal · connector-activity
Realtime bridge · service-topology proof · embed-worker psycopg runtime proof on
Supavisor `:6543`.

Two prior findings were **re-verified** in this phase because they are load-bearing
for the network design:

| Prior claim | Re-verified now |
|---|---|
| raw PostgreSQL: no host port | **confirmed** — `docker inspect supabase-db` → `{"5432/tcp":null}` |
| gateway host-exposed; Supavisor 5432/6543 host-exposed | **confirmed** — but only *within WSL*; see §17–18 for the crucial Windows-boundary nuance |

Redis remains on Railway. That locked decision is untouched and no change to it
is proposed.

---

## Recon Scope

Read-only. Every forbidden mutation in §26 of the brief was avoided: no Tailscale
install, no `tailscale up`, no tag/ACL/Grant/SSH-policy edits, no Serve/Funnel
enablement, no route or MagicDNS change, no portproxy or firewall change, no WSL
networking-mode change, no edits to `/etc/wsl.conf` or `.wslconfig`, no Docker
binding change, no service restarts, no DNS change, no production env change.

Connectivity probing was bounded to named host/port pairs already known to this
program. No scanning was performed.

---

## Current Physical / OS Topology

```
WINDOWS  "rora-Server"   (Windows host / workstation)
├── Tailscale 1.102.2  service: Running/Automatic   PID 636 tailscaled
│      Tailscale iface : 100.70.158.44/32
│      Wi-Fi 2         : 192.168.88.209/24   (gw 192.168.88.1)
│      vEthernet (WSL) : 172.25.112.1/20
│      Ethernet 2      : 169.254.26.17/16  (APIPA, unused)
│
├── wslrelay  PID 7268 — binds 127.0.0.1 + ::1 only : 8000, 5432, 6543, 8080
├── portproxy svchost PID 2424 — binds 0.0.0.0      : 4367, 5000, 5173, 8080
│
└── WSL2  "rora-Server"  Ubuntu 24.04.4 LTS, kernel 6.18.33.2-microsoft-standard-WSL2
    ├── eth0 172.25.123.66/20   (default via 172.25.112.1)
    ├── docker0 172.17.0.1/16 (down) · br-04ce7e5259aa 172.18.0.1/16 (up)
    ├── sshd — socket-activated, 0.0.0.0:4367
    ├── Rora repository + backend dev environment
    └── self-hosted Supabase (11 containers, all healthy)
```

The Windows host and the WSL guest **share the hostname `rora-Server`**, which is
worth noting: the future WSL Tailnet node will need a *distinct* node name to
avoid operator confusion with the existing Windows node `rora-server.tail3e8e6b.ts.net`.

---

## Windows Tailscale Client

| Item | Value |
|---|---|
| Executable | `C:\Program Files\Tailscale\tailscale.exe` (on PowerShell PATH) |
| Version | `1.102.2-t6cac91817-g6ff0ddc72` |
| Windows service | `Tailscale` — **Running**, StartType **Automatic** |
| Processes | `tailscaled` (PID 636), `tailscaled` (PID 4316), `tailscale-ipn` (PID 12868) |
| BackendState | **Running** |
| TUN | true |
| HaveNodeKey | true |
| AuthURL | none (fully authenticated) |

`netcheck`: UDP **true**; IPv4 yes (`172.58.48.170:35023`); IPv6 no (OS supports);
`MappingVariesByDestIP: false` (endpoint-independent NAT — direct peer connections
are viable); PortMapping empty (no UPnP/PMP/PCP); nearest DERP **Dallas (dfw)
48.8 ms**.

---

## Existing Tailnet Identity

| Item | Value |
|---|---|
| Tailnet name | **`iamnaym0ri.github`** |
| MagicDNS | **enabled tailnet-wide** |
| MagicDNS suffix | **`tail3e8e6b.ts.net`** |
| Local node name | `rora-Server` |
| Local MagicDNS name | `rora-server.tail3e8e6b.ts.net` |
| Local Tailscale IPv4 | `100.70.158.44` |
| Local Tailscale IPv6 | `fd7a:115c:a1e0::c801:9ea7` |
| OS | windows |
| Online | true |
| Tags | **none (untagged)** |
| Advertised routes | **none** |
| Exit node | **no** (neither offering nor using) |
| Relay | `dfw` |
| Node ID | `n2dJfWmjvu11CNTRL` (public metadata) |

No auth keys, node keys, or private key material were read or recorded.

---

## Peer Inventory

Five nodes total (self + 4 peers). **All online. All untagged. None advertise
routes. None offer exit-node service.**

| Node | MagicDNS name | OS | Tailscale IPv4 | Online | Active | Tags |
|---|---|---|---|---|---|---|
| `rora-Server` *(self)* | `rora-server.tail3e8e6b.ts.net` | windows | `100.70.158.44` | yes | — | none |
| `JOSH-LAPTOP` | `josh-laptop.tail3e8e6b.ts.net` | windows | `100.110.63.1` | yes | **yes** | none |
| `sysd3ck` | `sysd3ck.tail3e8e6b.ts.net` | linux | `100.91.251.80` | yes | no | none |
| `localhost` (iPad) | `ipad-9th-gen-wifi.tail3e8e6b.ts.net` | iOS | `100.83.156.111` | yes | no | none |
| `localhost` (iPhone) | `iphone-11.tail3e8e6b.ts.net` | iOS | `100.115.48.34` | yes | no | none |

`JOSH-LAPTOP` is the only peer with `Active: true` — it is the live
remote-development client (§ *Current Remote Development Path*).

Two iOS nodes both report `HostName: localhost`; they are distinguishable only by
MagicDNS name. Any future Grant that needs to name them must use the DNS name or
a tag, not the hostname.

---

## Routes / Exit Node

* No node advertises subnet routes. `PrimaryRoutes` empty on every node.
* No node offers exit-node service; the local node is not using one.
* Windows holds **per-peer `/32` routes** on the Tailscale interface:
  `100.110.63.1/32`, `100.91.251.80/32`, `100.83.156.111/32`, `100.115.48.34/32`,
  `100.100.100.100/32` (MagicDNS resolver), and its own `100.70.158.44/32`.
* Windows default route: `0.0.0.0/0` via `192.168.88.1` on `Wi-Fi 2`.

**Implication:** there is currently no subnet router. The WSL data services are
*not* reachable over the Tailnet by route advertisement — only whatever Windows
explicitly forwards. This is the mechanism Option B replaces.

---

## Serve / Funnel

| Feature | State |
|---|---|
| `tailscale serve status` | **`No serve config`** |
| `tailscale funnel status` | **`No serve config`** |

**Neither is active.** Nothing to disable and nothing to preserve. Rora's private
database architecture does not currently depend on Funnel, and the recommendation
below keeps it that way.

---

## MagicDNS / DNS Visibility

From `tailscale dns status` on Windows:

| Item | Value |
|---|---|
| Tailscale DNS ("Use Tailscale DNS") | **enabled** on this device |
| MagicDNS | **enabled tailnet-wide**, suffix `tail3e8e6b.ts.net` |
| Coordination-server resolvers | **none configured** (system default used) |
| Split DNS routes | `ts.net.` → `199.247.155.53`, `2620:111:8007::53` |
| Search domains | `tail3e8e6b.ts.net` |
| System DNS nameservers | `1.1.1.1`, `1.0.0.1` |

**There is no split-DNS route, custom nameserver, or DNS record for
`rorasocial.com` or any Rora domain today.** The private-DNS machinery that
`data.rorasocial.com` would need does not yet exist — see *Private DNS
Recommendation*.

---

## Windows Network Listeners

Listeners on ports relevant to this program:

| Address | Port | Owner | Meaning |
|---|---|---|---|
| `127.0.0.1`, `::1` | **8000** | `wslrelay` (7268) | WSL localhost-forwarding — **loopback only** |
| `127.0.0.1`, `::1` | **5432** | `wslrelay` (7268) | **loopback only** |
| `127.0.0.1`, `::1` | **6543** | `wslrelay` (7268) | **loopback only** |
| `127.0.0.1` | 8080 | `wslrelay` (7268) | loopback only |
| `0.0.0.0` | **4367** | `svchost` (2424) | **portproxy** — reachable from LAN + Tailnet |
| `0.0.0.0` | 5173 | `svchost` (2424) | portproxy — Vite dev server |
| `0.0.0.0` | 5000 | `svchost` (2424) | portproxy |
| `0.0.0.0` | 8080 | `svchost` (2424) | portproxy |
| `100.70.158.44` | 58135 | `tailscaled` (636) | Tailscale's own listener |

Other `0.0.0.0` listeners are Windows RPC (135, 1536–1541), 5040, and 27036 (Steam).

**No Windows listener on port 22.** `sshd` service is **not installed**;
`ssh-agent` is **Stopped / Disabled**. RDP (`TermService`) is **Stopped** and
nothing listens on 3389.

**This is the single most important structural fact of the recon:** the two
Windows forwarding mechanisms are different and have different exposure.
`wslrelay` (loopback-only) carries the data ports; `portproxy` (0.0.0.0) carries
the dev ports. Only the latter is Tailnet-reachable.

---

## Windows Portproxy

`netsh interface portproxy show all` — **4 rules, all IPv4→IPv4:**

| Listen | Port | Connect to | Port | Purpose |
|---|---|---|---|---|
| `0.0.0.0` | **4367** | `172.25.123.66` | 4367 | **WSL sshd — the remote-dev path** |
| `0.0.0.0` | 5173 | `172.25.123.66` | 5173 | Vite dev server |
| `0.0.0.0` | 5000 | `172.25.123.66` | 5000 | dev service |
| `0.0.0.0` | 8080 | `172.25.123.66` | 8080 | dev service (node PID 324 in WSL) |

**There is no portproxy rule for 22, 8000, 5432, or 6543.**

Two observations worth carrying forward:

1. **The rules hard-code `172.25.123.66`**, the current WSL `eth0` address. WSL2
   NAT addresses are not stable across restarts, so these rules are inherently
   fragile — they must be rewritten whenever the WSL IP changes. Option B removes
   this fragility entirely.
2. Because they listen on `0.0.0.0`, these four ports are exposed to **both the
   LAN and the Tailnet**. See *Potential Conflicts*.

---

## Current Remote Development Path

**Proven, not inferred.** Live connection tables were captured on both sides at
the same moment:

Windows (`Get-NetTCPConnection -State Established`):

```
100.70.158.44 : 4367  <-  100.110.63.1 : 52527   OwningProcess 2424 (portproxy)
100.70.158.44 : 5173  <-  100.110.63.1 : 61601   OwningProcess 2424 (portproxy)
```

WSL (`ss -tnp state established sport = :4367`):

```
172.25.123.66 : 4367  <-  172.25.112.1 : 52213
```

WSL also shows **21 `code-*` VS Code remote-server processes**, consistent with an
active Remote-SSH session.

The path is therefore unambiguously the **second** of the three candidate shapes
in the brief:

```
Tailnet peer JOSH-LAPTOP (100.110.63.1)
   -> Windows Tailscale IP 100.70.158.44 : 4367
   -> Windows netsh portproxy (svchost 2424 / iphlpsvc)
   -> WSL 172.25.123.66 : 4367     [source rewritten to gateway 172.25.112.1]
   -> WSL sshd
```

Supporting detail: **WSL sshd listens on port 4367, not 22.** `ssh.socket` is
socket-activated and `enabled`, with a systemd generator drop-in at
`/run/systemd/generator/ssh.socket.d/addresses.conf` overriding the packaged
`ListenStream=0.0.0.0:22` with `ListenStream=0.0.0.0:4367`; `sshd_config` also
carries `Port 4367` / `ListenAddress 0.0.0.0`. `ssh.service` has been active since
2026-08-25.

This live capture also proves something the local `Test-NetConnection` probes
could not: the **Windows firewall does permit inbound 4367 and 5173 from the
Tailnet**, because a real peer is connected through both right now.

---

## WSL Distribution / Version

| Item | Value |
|---|---|
| Distribution | **Ubuntu 24.04.4 LTS (Noble Numbat)** |
| WSL version | **2** (`wsl -l -v` → `* Ubuntu  Running  2`) |
| Kernel | `6.18.33.2-microsoft-standard-WSL2` |
| Hostname | `rora-Server` (same as the Windows host) |
| `/etc/wsl.conf` | `[boot] systemd=true` |
| systemd | **PID 1**, state `degraded` |
| Only failed unit | `code-server@USER.service` — unrelated to networking |

---

## WSL Network Mode

**NAT (the WSL2 default).** Evidence:

* `.wslconfig` is **absent** — located safely via `$env:USERPROFILE`
  (`C:\Users\roras\.wslconfig`), not by guessing the username. No
  `networkingMode` is set anywhere, so the default applies.
* WSL holds its own distinct address `172.25.123.66/20` behind a **Hyper-V
  Virtual Ethernet Adapter** (`vEthernet (WSL)`, `172.25.112.1/20`) — the classic
  NAT topology. Mirrored mode would instead give WSL the Windows interfaces and
  addresses.
* WSL's default route is `via 172.25.112.1 dev eth0`, i.e. through the Windows
  virtual adapter.
* `/etc/resolv.conf` → `nameserver 172.25.112.1` (the Windows-side DNS proxy).

Tailscale is fully supported in WSL2 NAT mode, so this does not obstruct Option B.

---

## WSL Interfaces / Routes

```
lo               127.0.0.1/8   ::1/128
eth0             172.25.123.66/20            <- primary
docker0          172.17.0.1/16   (DOWN)
br-04ce7e5259aa  172.18.0.1/16   (UP)        <- Supabase compose bridge
veth* x11                                     <- container veths

default via 172.25.112.1 dev eth0
172.17.0.0/16   dev docker0          (linkdown)
172.18.0.0/16   dev br-04ce7e5259aa
172.25.112.0/20 dev eth0
```

**No `100.64.0.0/10` route and no `tailscale0`/`tun` interface exist in WSL.**
No WSL or Docker subnet overlaps Tailscale's CGNAT range.

### A finding the brief did not anticipate

WSL **already has outbound Tailnet reachability and MagicDNS resolution**, purely
as a side effect of Windows NAT — despite having no Tailscale identity:

```
getent hosts sysd3ck.tail3e8e6b.ts.net   -> 100.91.251.80
getent hosts josh-laptop.tail3e8e6b...   -> 100.110.63.1
ip route get 100.91.251.80               -> via 172.25.112.1 dev eth0
TCP connect 100.91.251.80:22 from WSL    -> OPEN
```

WSL resolves MagicDNS names through the Windows DNS proxy (which reaches the
Tailscale resolver `100.100.100.100`), and its packets to `100.64.0.0/10` are
NATed by Windows onto the Tailscale interface.

**This is outbound-only.** WSL holds no `100.x` address, so nothing on the Tailnet
can address it inbound. The distinction matters for the retirement map: the
Windows dependency is *bidirectional* today — inbound via portproxy, outbound and
DNS via NAT — and Option B replaces **both**.

---

## WSL DNS

| Item | Value |
|---|---|
| `/etc/resolv.conf` | **symlink → `/mnt/wsl/resolv.conf`** (WSL-managed) |
| Effective nameserver | `172.25.112.1` (Windows DNS proxy) |
| `systemd-resolved` | **active** |
| Stub listeners | `127.0.0.53:53`, `127.0.0.54:53` |
| `generateResolvConf` | **not set** in `/etc/wsl.conf` → WSL regenerates `resolv.conf` |
| MagicDNS resolution from WSL | **works today**, inherited via the Windows proxy |

**This is the one item requiring a bounded config change for Option B** —
`tailscaled` manages `/etc/resolv.conf`, and WSL regenerates it. See *Potential
Conflicts*.

---

## WSL SSH

| Item | Value |
|---|---|
| Package | `openssh-server 1:9.6p1-3ubuntu13.18` — installed |
| Unit | `ssh.service` **active (running)** since 2026-08-25, `TriggeredBy: ssh.socket` |
| Activation | **socket-activated**; `ssh.socket` enabled and active |
| Listen | **`0.0.0.0:4367`** (generator drop-in overrides the default `:22`) |
| `sshd_config` | `Port 4367`, `ListenAddress 0.0.0.0` |
| Binary | `/usr/sbin/sshd` |
| Live session | 1 established connection from `172.25.112.1` (the portproxy) |

`sshd` binds `0.0.0.0` **inside the WSL namespace**, which is not the same as
being reachable from the LAN or Tailnet — that reachability is supplied solely by
the Windows portproxy rule.

---

## WSL Existing Tailscale State

**None. Verified four ways:**

| Check | Result |
|---|---|
| `command -v tailscale` | not found |
| `command -v tailscaled` | not found |
| `dpkg -l \| grep tailscale` | no package installed |
| `systemctl status tailscaled` | `Unit tailscaled.service could not be found.` |
| running process | none |
| `tailscale0` / tun interface | none |
| `100.x` address on any interface | none |

The brief's expectation ("Tailscale is believed to be installed on Windows rather
than inside WSL") is **confirmed correct**.

---

## Docker / Supabase Bindings

11 containers, **all healthy**. Host port publications, from `docker ps` and
`docker compose config`:

| Container | Host binding | Container port | Host-exposed? |
|---|---|---|---|
| `supabase-envoy` (api-gw) | **`0.0.0.0:8000`, `[::]:8000`** | 8000 | **yes** |
| `supabase-pooler` (supavisor) | **`0.0.0.0:5432`, `[::]:5432`** | 5432 | **yes** |
| `supabase-pooler` (supavisor) | **`0.0.0.0:6543`, `[::]:6543`** | 6543 | **yes** |
| `supabase-db` | — | 5432 | **NO** |
| `supabase-storage` | — | 5000 | no |
| `supabase-rest` | — | 3000 | no |
| `supabase-studio` | — | 3000 | no |
| `supabase-meta` | — | 8080 | no |
| `supabase-imgproxy` | — | 8080 | no |
| `supabase-auth` | — | — | no |
| `supabase-realtime` | — | — | no |
| `supabase-edge-functions` | — | — | no |

`docker compose config` declares exactly three published ports — 8000, 5432, 6543
— with **no `host_ip` constraint**, hence `0.0.0.0` within the WSL namespace.
Restart policy on the exposed containers is `unless-stopped`.

### Gateway `:8000` Exposure

Bound `0.0.0.0:8000` **inside WSL**. On Windows it appears **only** as
`127.0.0.1:8000` / `[::1]:8000` via `wslrelay`. **No portproxy rule.**
Measured: **closed** from both the LAN IP and the Tailscale IP.
→ **Reachable only from the Windows host itself.**

### Supavisor `:5432` Exposure

Identical shape: `0.0.0.0:5432` in WSL, `127.0.0.1:5432` on Windows via
`wslrelay`, no portproxy, **closed** on LAN and Tailscale IPs.

### Supavisor `:6543` Exposure

Identical shape: `0.0.0.0:6543` in WSL, `127.0.0.1:6543` on Windows via
`wslrelay`, no portproxy, **closed** on LAN and Tailscale IPs.

### Raw PostgreSQL Exposure

**Confirmed not host-exposed.**

```
docker inspect supabase-db --format '{{json .NetworkSettings.Ports}}'
=> {"5432/tcp":null}
```

The container's 5432 has **no host binding**. The only host-visible `:5432` is
Supavisor's. Raw PostgreSQL is container-network-internal only, exactly as the
prior topology proof recorded.

---

## Current Reachability Matrix

Measured with `Test-NetConnection` (Windows) and bounded TCP connects (WSL).
Rows marked **live capture** are proven by an actual established connection.

| # | Source | Target | Port | Current path | Reachable now? | Mechanism / evidence |
|---|---|---|---|---|---|---|
| 1 | Windows host | WSL sshd | 4367 | `wslrelay`/portproxy → WSL | **YES** | `Test-NetConnection 127.0.0.1:4367` OPEN |
| 2 | Windows host | Supabase gateway | 8000 | `wslrelay` loopback | **YES** | `127.0.0.1:8000` OPEN |
| 3 | Windows host | Supavisor session | 5432 | `wslrelay` loopback | **YES** | `127.0.0.1:5432` OPEN |
| 4 | Windows host | Supavisor txn | 6543 | `wslrelay` loopback | **YES** | `127.0.0.1:6543` OPEN |
| 5 | LAN (via Win LAN IP) | WSL sshd | 4367 | portproxy `0.0.0.0` | **YES** | `192.168.88.209:4367` OPEN |
| 6 | LAN (via Win LAN IP) | gateway | 8000 | none | **NO** | `192.168.88.209:8000` closed/filtered |
| 7 | LAN (via Win LAN IP) | Supavisor | 5432 | none | **NO** | `192.168.88.209:5432` closed/filtered |
| 8 | LAN (via Win LAN IP) | Supavisor | 6543 | none | **NO** | `192.168.88.209:6543` closed/filtered |
| 9 | Tailnet (via Win TS IP) | WSL sshd | 4367 | Tailscale → portproxy → WSL | **YES** | **live capture**: `100.70.158.44:4367 ← 100.110.63.1:52527` |
| 10 | Tailnet (via Win TS IP) | Vite dev | 5173 | Tailscale → portproxy → WSL | **YES** | **live capture**: `100.70.158.44:5173 ← 100.110.63.1:61601` |
| 11 | Tailnet (via Win TS IP) | gateway | 8000 | none | **NO** | `100.70.158.44:8000` closed/filtered |
| 12 | Tailnet (via Win TS IP) | Supavisor | 5432 | none | **NO** | `100.70.158.44:5432` closed/filtered |
| 13 | Tailnet (via Win TS IP) | Supavisor | 6543 | none | **NO** | `100.70.158.44:6543` closed/filtered |
| 14 | Tailnet (via Win TS IP) | ssh | 22 | none | **NO** | `100.70.158.44:22` closed; no Windows sshd |
| 15 | Tailnet | WSL **directly** | any | none | **NO** | WSL holds no `100.x` address |
| 16 | WSL | Internet | 443 | NAT via Windows | **YES** | `https://tailscale.com` 200, `https://api.github.com` 200 |
| 17 | WSL | Tailnet peer `sysd3ck` | 22 | NAT via Windows Tailscale | **YES** | TCP connect `100.91.251.80:22` OPEN |
| 18 | WSL | MagicDNS resolution | 53 | Windows DNS proxy → `100.100.100.100` | **YES** | `getent hosts sysd3ck.tail3e8e6b.ts.net` → `100.91.251.80` |
| 19 | WSL | Windows Tailscale CLI | — | `/mnt/c` interop | **YES** | `tailscale.exe status --json` executed successfully |

**Honesty note on rows 5–8 and 11–14:** these were probed *from* the Windows host
*against its own* LAN/Tailscale addresses. That conclusively proves listener
binding (nothing is listening on those addresses), which is what makes the NO
rows sound. Firewall traversal by a genuine remote peer is separately proven for
rows 9–10 by live established connections; it was not separately re-tested for
rows 5 and 6–8/11–14 because a closed listener makes firewall state moot.

---

## Option B Compatibility

**Question: can WSL become a direct node in the same existing Tailnet?**

### Classification: **READY WITH BOUNDED CONFIG CHANGES**

| Condition | Finding | Classification |
|---|---|---|
| WSL networking mode | NAT (WSL2 default, `.wslconfig` absent) — fully supported by Tailscale | **NO CONFLICT** |
| systemd availability | PID 1 is systemd (`[boot] systemd=true`); `tailscaled.service` will install normally | **NO CONFLICT** |
| `/dev/net/tun` | **present**, `crw-rw-rw-` (mode 666); `tun` module loaded | **NO CONFLICT** |
| Existing `tailscaled` in WSL | none — no binary, package, unit, process, or interface | **NO CONFLICT** |
| Port collision (UDP 41641) | free; no UDP listener on 41641 | **NO CONFLICT** |
| TCP port collision | Tailscale needs no TCP host port; `:8000/:5432/:6543/:4367` unaffected | **NO CONFLICT** |
| Subnet / CGNAT overlap | WSL `172.25.112.0/20`, Docker `172.17.0.0/16`, `172.18.0.0/16` — none overlap `100.64.0.0/10` | **NO CONFLICT** |
| Container routing conflict | Docker bridge networks are independent of `tailscale0`; no route collision | **NO CONFLICT** |
| firewall restrictions (WSL) | no restrictive local firewall; `iptables 1.8.10 (nf_tables)` and `nft` both present for `tailscaled` to program | **NO CONFLICT** |
| Windows firewall | inbound from Tailnet already demonstrably permitted (live 4367/5173 sessions); WSL node traffic is outbound-initiated to DERP/peers | **LIKELY COMPATIBLE** |
| Tailnet capacity/policy | 5 nodes, all untagged, no ACL restrictions observable locally | **LIKELY COMPATIBLE** (admin-plane confirmation advised) |
| **DNS management** | `/etc/resolv.conf` → `/mnt/wsl/resolv.conf`, WSL-regenerated; `generateResolvConf` unset; `systemd-resolved` active. `tailscaled` will try to manage resolv.conf and WSL will overwrite it | **REQUIRES CONFIG CHANGE** |
| **Node naming** | WSL hostname is `rora-Server`, identical to the Windows node; would produce a confusing second `rora-server-N` MagicDNS name | **REQUIRES CONFIG CHANGE** |
| **Privilege escalation** | `sudo` requires a password — install cannot be fully non-interactive | **REQUIRES CONFIG CHANGE** (operator present at install) |
| WSL lifecycle | WSL does not auto-start on Windows boot without a trigger; a stopped WSL takes the data node offline | **UNKNOWN** — needs an operator decision on auto-start |
| Windows/WSL localhost forwarding assumptions | `wslrelay` loopback forwarding is independent of Tailscale and will continue to work | **NO CONFLICT** |

### Exact reasons for the classification

**Ready because:** every hard blocker is absent — tun device present, systemd
present, no existing installation, no port collision, no subnet overlap, netfilter
tooling available, and the Tailnet itself is small, healthy and unrestricted.

**Bounded config changes required:**

1. **DNS** — either run `tailscale up --accept-dns=false` (WSL keeps inheriting
   the Windows DNS proxy, which already resolves MagicDNS correctly today), or set
   `generateResolvConf=false` in `/etc/wsl.conf` and let `tailscaled` own DNS.
   The first is lower-risk and preserves currently-working behavior.
2. **Distinct node name** — pass an explicit `--hostname` (e.g. `rora-data`) so the
   WSL node does not collide with the Windows `rora-server`.
3. **Interactive sudo** at install time.
4. **A decision on WSL auto-start**, since a data host that disappears when WSL
   stops is not a production posture.

None of these is a blocker; all are ordinary install-time parameters.

---

## Potential Conflicts

Two items found that the brief did not list, both worth an explicit decision:

### 1. Four dev ports are already exposed to the Tailnet and the LAN

`0.0.0.0:4367`, `:5173`, `:5000`, `:8080` are reachable from **any** Tailnet node
and **any LAN host** — the Tailnet is untagged and has no observable ACL
restriction, so all five nodes (including two iOS devices) can reach WSL sshd and
the Vite dev server. This is pre-existing and is not a regression introduced by
this program, but the Grants phase should decide deliberately whether it remains.

### 2. Portproxy rules hard-code a volatile WSL IP

All four rules target `172.25.123.66`, which WSL2 NAT can change on restart.
The remote-development path silently breaks whenever that happens. Option B
removes this class of failure rather than papering over it.

### 3. Hostname collision (repeat, for emphasis)

Windows node and WSL guest are both named `rora-Server`. Without an explicit
`--hostname`, the Tailnet will contain two confusingly similar nodes.

---

## Windows Dependency Retirement Map

**Nothing is removed in this phase.** The current path must keep working until the
replacement is proven.

| Windows component | Purpose today | Retire after Option B? | Notes |
|---|---|---|---|
| portproxy `0.0.0.0:4367 → 172.25.123.66:4367` | inbound SSH/remote dev | **YES — retire last** | Only after direct Tailnet→WSL SSH is proven |
| portproxy `:5173`, `:5000`, `:8080` | inbound dev servers | **YES, optional** | Retire once peers reach WSL directly; also closes the LAN exposure |
| Windows NAT for WSL → `100.64.0.0/10` | WSL outbound Tailnet | **YES, implicitly** | WSL gains its own `tailscale0` route |
| Windows DNS proxy for MagicDNS | WSL MagicDNS resolution | **Conditional** | Only if WSL takes `--accept-dns=true`; otherwise deliberately retained |
| Windows Tailscale node `rora-server` | operator/workstation surface | **NO — keep** | Remains the workstation node per the target architecture |
| `wslrelay` loopback forwarding | Windows-host access to `:8000/:5432/:6543` | **NO — keep** | Independent of Tailscale; harmless, loopback-only, and useful for local operator work |

**Retirement sequence (mandatory ordering):**

1. Install Tailscale in WSL; join the **same** Tailnet; obtain a distinct identity.
2. Prove direct Tailnet → WSL SSH on the new node address.
3. Prove direct Tailnet → WSL `:8000` / `:6543` under the intended Grants.
4. **Only then** remove the `4367` portproxy rule.
5. Remove the remaining dev-port portproxy rules.
6. Never reverse steps 2–4.

---

## Admin-Plane Information Still Required

The local client cannot prove the following. Marked **ADMIN-PLANE VISIBILITY
REQUIRED LATER** rather than guessed:

| Item | Why the local client cannot show it |
|---|---|
| Full ACL / Grants policy document | `tailscale status` exposes no policy body; observed "everything reaches everything" may be a permissive default ACL, not proof of one |
| Tag ownership (`tagOwners`) | No tags exist yet; who may apply `tag:rora-data-host` is policy-side |
| Tailscale SSH policy | No `ssh` rules observable locally; current SSH is plain OpenSSH over the Tailnet, not Tailscale SSH |
| Auth-key policy (reusable / ephemeral / pre-authorized / expiry) | Needed to decide how the WSL node authenticates |
| Device-approval requirement | If enabled, the new WSL node needs manual approval |
| Key-expiry settings per node | A data host generally wants key expiry **disabled** |
| MagicDNS override / custom nameserver capability | Determines which private-DNS option is available |
| Tailnet plan/feature entitlements | Grants, split DNS and ACL-tag features vary by plan |
| Whether ACL currently restricts any peer | All 5 nodes appear mutually reachable, but absence of restriction is not proof of a permissive policy |

No Tailscale credentials were requested, read, or exposed.

---

## Private DNS Recommendation

**Not implemented — recommendation only, as required.**

Observed constraints: MagicDNS is enabled tailnet-wide (`tail3e8e6b.ts.net`), the
coordination server supplies **no custom resolvers**, the only split-DNS route is
Tailscale's own `ts.net.`, and there is **no existing private-DNS machinery for
`rorasocial.com`**.

Tailscale has no native "create an A record for an arbitrary non-`ts.net` domain"
feature, so `data.rorasocial.com` has three realistic mechanisms:

| Option | Mechanism | Assessment |
|---|---|---|
| **A. MagicDNS name (recommended first)** | Address the data node as `rora-data.tail3e8e6b.ts.net` | **Cleanest.** Zero new machinery — MagicDNS is already enabled. Resolves only inside the Tailnet; the public Internet gets nothing. Also unlocks automatic Tailscale-issued TLS certs for the `*.ts.net` name, which a custom domain would not get for free. |
| **B. Tailscale Split DNS** | Admin console: route `data.rorasocial.com` (or `rorasocial.com`) to a nameserver you run on the Tailnet | Preserves the desired hostname, still fully private. Cost: you must operate a resolver, which is a new always-on dependency for the data plane. Requires admin-plane confirmation that split DNS is available on this tailnet's plan. |
| **C. Public A record containing the Tailscale IP** | Public `data.rorasocial.com` → `100.x.y.z` | Satisfies "ordinary Internet gets no useful route" (CGNAT is unroutable off-Tailnet) and needs no resolver. **But** it publishes a Tailnet address in public DNS, and the brief explicitly forbids adding a Namecheap record now. Not recommended. |

**Recommendation:** adopt **Option A** for the implementation phase and treat
`data.rorasocial.com` as a later cosmetic/config-stability concern to be solved
with **Option B** if the custom hostname is genuinely required. Deciding between
A and B needs the admin-plane facts listed above.

### ⚠ Architectural gap this recon surfaced

The target architecture is:

```
Rora Backend --[ Tailscale ]--> data.rorasocial.com --> Supabase / Supavisor
```

The Rora backend runs on **Railway**. For that arrow to exist, **the Railway
backend must itself be a node in this Tailnet** (typically a userspace-mode
`tailscaled` sidecar authenticating with an ephemeral, tagged auth key). No such
node exists today — the peer inventory contains only the Windows host, a laptop,
a Linux box and two iOS devices.

This is not a blocker for Option B, and this phase deliberately does not solve it,
but the implementation phase must plan for it: **making WSL a Tailnet node makes
the data plane reachable by Tailnet members, and Railway is not one yet.** It also
shapes the Grants design (the backend node's tag is the principal that must be
allowed to reach `tag:rora-data-host` on `:8000`/`:6543`).

---

## Recommended Next Implementation Sequence

Aligned with §30 of the brief, adjusted for what the evidence showed:

1. Confirm the admin-plane facts above (auth-key policy, device approval, tag
   ownership, split-DNS availability).
2. Install Tailscale inside WSL (`tailscaled` as a systemd unit).
3. Join the **same** Tailnet `iamnaym0ri.github`, using
   **`--hostname=rora-data`** (avoid the `rora-Server` collision) and
   **`--accept-dns=false`** initially (WSL already resolves MagicDNS via Windows;
   this sidesteps the `resolv.conf` conflict).
4. Prove the WSL node has its own Tailscale identity and `100.x` address.
5. Preserve the Windows node untouched; **do not** remove any portproxy rule yet.
6. Prove direct Tailnet → WSL connectivity (SSH on 4367 to the new address).
7. Decide WSL auto-start / persistence posture for a data host.
8. Assign the service tag (e.g. `tag:rora-data-host`).
9. Establish private DNS (Option A first).
10. Add the Railway backend as a tagged Tailnet node.
11. Write least-privilege Grants: backend tag → data-host tag on `:8000`/`:6543`
    only; operator node → SSH.
12. Narrow the Docker host bindings from `0.0.0.0` to the Tailscale address
    (`host_ip` in compose) for `:8000`, `:5432`, `:6543`.
13. Prove authorized access succeeds and **unauthorized Tailnet nodes are denied**
    (the two iOS nodes are convenient negative-test principals).
14. Only then retire the Windows portproxy rules, SSH path last.

---

## Verdict

# GREEN

Every GREEN criterion in §31 is satisfied:

| Criterion | Status |
|---|---|
| Windows Tailscale identity and peer state known | **yes** — v1.102.2, `rora-Server`, `100.70.158.44`, 4 peers enumerated |
| Current remote-development path proven | **yes** — live established connections captured on both sides |
| Windows portproxy / Serve / Funnel state known | **yes** — 4 portproxy rules; Serve and Funnel both unconfigured |
| WSL version and network mode known | **yes** — WSL2, Ubuntu 24.04.4, NAT (`.wslconfig` absent) |
| WSL interfaces / routes / DNS known | **yes** |
| WSL SSH state known | **yes** — socket-activated `sshd` on **4367**, not 22 |
| WSL Tailscale presence/absence known | **yes** — definitively absent (4 independent checks) |
| Docker/Supabase bindings for `:8000/:5432/:6543` known | **yes** |
| Raw PostgreSQL exposure confirmed | **yes** — `{"5432/tcp":null}`, no host port |
| Current reachability mapped | **yes** — 19-row matrix, measured |
| Option B compatibility evidence-based | **yes** — READY WITH BOUNDED CONFIG CHANGES |
| Retireable Windows dependencies identified | **yes** — with mandatory ordering |
| Remaining admin-plane needs identified | **yes** — 9 items |
| No mutation occurred | **yes** |

**Option B assessment: READY WITH BOUNDED CONFIG CHANGES** — the changes being a
distinct `--hostname`, a DNS decision (`--accept-dns=false` recommended),
interactive sudo at install, and an operator decision on WSL auto-start.

---

## Evidence Index

| # | Evidence | Command / source |
|---|---|---|
| E1 | Windows Tailscale binary + version | `"C:\Program Files\Tailscale\tailscale.exe" version` |
| E2 | Tailnet identity, self node, 4 peers | `tailscale status --json` (parsed selectively; no key material) |
| E3 | Serve / Funnel unconfigured | `tailscale serve status`, `tailscale funnel status` |
| E4 | DNS / MagicDNS configuration | `tailscale dns status` |
| E5 | NAT type, DERP latency, LAN address | `tailscale netcheck` |
| E6 | Portproxy rules (4) | `netsh interface portproxy show all` |
| E7 | WSL distro list / version | `wsl -l -v` |
| E8 | Windows listeners + owning processes | `Get-NetTCPConnection -State Listen`, `Get-Process` |
| E9 | No Windows sshd; RDP stopped | `Get-Service sshd,ssh-agent,TermService` |
| E10 | **Live remote-dev proof (Windows side)** | `Get-NetTCPConnection -State Established` → `100.70.158.44:4367 ← 100.110.63.1` |
| E11 | **Live remote-dev proof (WSL side)** | `ss -tnp state established '( sport = :4367 )'` |
| E12 | WSL sshd port + activation | `systemctl cat ssh.socket`, `sshd_config`, `systemctl status ssh` |
| E13 | WSL distro / kernel / hostname | `uname -a`, `/etc/os-release`, `hostname` |
| E14 | WSL interfaces / routes | `ip -br addr`, `ip route`, `ip route get` |
| E15 | `.wslconfig` absent (located via `$env:USERPROFILE`) | PowerShell + filesystem check |
| E16 | Windows adapters / IPs | `Get-NetAdapter`, `Get-NetIPAddress` |
| E17 | Windows Tailnet routes (/32 per peer) | `Get-NetRoute -AddressFamily IPv4` |
| E18 | WSL DNS / resolv.conf management | `/etc/resolv.conf`, `systemctl is-active systemd-resolved`, `/etc/wsl.conf` |
| E19 | WSL MagicDNS resolution works | `getent hosts *.tail3e8e6b.ts.net` |
| E20 | WSL outbound Tailnet reachability | TCP connect `100.91.251.80:22` |
| E21 | WSL → Internet | `curl https://tailscale.com`, `https://api.github.com` |
| E22 | Docker host bindings | `docker ps --format`, `docker compose ps` |
| E23 | Compose published ports (3) | `docker compose config` |
| E24 | **Raw PostgreSQL not host-exposed** | `docker inspect supabase-db` → `{"5432/tcp":null}` |
| E25 | Reachability matrix | `Test-NetConnection` × 13 |
| E26 | Option B prerequisites | `/dev/net/tun`, `lsmod`, `ss -lunp`, `iptables --version`, `systemctl is-system-running` |
| E27 | WSL Tailscale absence | `command -v`, `dpkg -l`, `systemctl status`, `ip -br link` |
| E28 | Windows firewall posture | `Get-NetFirewallProfile`, `Get-NetConnectionProfile` |

**Security compliance:** no auth keys, node keys, machine private keys,
service-role keys, database passwords, Windows credentials, or SSH private keys
were read, printed, or stored. Tailscale IPs, MagicDNS names, and the local node
ID are public Tailnet metadata retained because the design work requires them.

---

## Stop Condition

Reconnaissance complete. **No mutation was performed.** Tailscale has **not** been
installed in WSL. Awaiting review before the Option B implementation phase.
