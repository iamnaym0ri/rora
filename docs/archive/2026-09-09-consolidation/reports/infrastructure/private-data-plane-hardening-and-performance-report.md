# Rora Private Data Plane — Performance Root Cause

**Date:** 2026-08-31
**Phase:** Hardening — performance root-cause (Phases A–J of the brief)
**Executor:** Claude Opus
**Status:** **Performance root cause FOUND and MEASURED. Hardening NOT complete — see *Scope Actually Covered*.**
**Production changes:** none. No cutover, no sync, no push, no managed-credential rotation.

---

## Executive Summary

**The 1.22 Mbit/s figure that this phase was convened to fix does not exist. It
was my arithmetic error in the previous report, and I need to correct it before
anything else in this document is read.**

`mediaGateway.liveproof.mjs` prints two adjacent lines:

```
fixture: rora-media/shell/posts/67/…jpg  (2568072 bytes, image/jpeg)
  streaming: first byte 205.8ms, complete 16884.3ms
```

They describe different objects. The `fixture:` line is a 2.45 MiB image used by
other checks; the `streaming:` line is §8.2, which measures `LARGE_BYTES` — a
**40 MiB** object the suite uploads for the purpose. I divided the second line's
time by the first line's size and reported 1.22 Mbit/s. The correct arithmetic is
41,943,040 bytes ÷ 16.88 s = **19.87 Mbit/s**, and the re-run gives
41,943,040 ÷ 17.62 = **19.04 Mbit/s**.

Every independent measurement taken today agrees with ~19 Mbit/s and none with
1.22. The private data plane was never running at 1.22 Mbit/s.

That correction does not make the phase unnecessary, because the real comparison
is worse news than a bug would have been. Measured from Railway, same object,
same process, seconds apart:

| Origin | Median | Range | TTFB |
|---|---|---|---|
| **Managed Supabase** (today) | **260.1 Mbit/s** | 48.5 – 456.5 | 119 ms |
| **Self-hosted** (after cutover) | **18.7 Mbit/s** | 14.3 – 22.4 | 125 ms |

**Latency is indistinguishable. Throughput is 14× worse, and it cannot be tuned
away**, because the ceiling is physical: this host's Internet upload measures
**26.8–27.9 Mbit/s**, and the tunnel already delivers ~70% of that. Even a
perfect tunnel over a perfect bridge could not exceed ~28 Mbit/s.

The bottleneck is **the home Internet upload tier**, and the measurements
identify it specifically rather than by elimination — see *ISP Verdict*.

Consequences for the cutover, stated plainly:

- **Database, API, sessions, realtime: GO on performance.** These are
  latency-bound and small-payload; TTFB is 119 ms managed vs 125 ms self-hosted.
- **Public media bytes: NO-GO as currently architected.** A 2.45 MiB image takes
  ~0.08 s from managed and ~1.1 s from home. That is user-visible.
- The fix is **Phase K of the brief, not hardware**. No NIC, router, or wired
  Ethernet upgrade changes an upload tier, and the measurements show Wi-Fi is
  *not* the constraint.

---

## Scope Actually Covered

This session executed the performance investigation — the priority the operator
named — and stopped there. Being explicit, because a report that reads as
complete when it is not is worse than no report:

| Brief phase | Status |
|---|---|
| A — whole-tree choke-point recon | **Done**, by measurement rather than by grep |
| B — managed production baseline | **Done** (media; API percentiles partial) |
| C — hardware / Windows / WSL recon | **Done** |
| D — local network / WSL isolation | **Done** |
| E — home Internet / ISP baseline | **Done** |
| F — Tailscale path type / latency | **Done** |
| G — raw Tailnet throughput harness | **Done** |
| H — MTU / PMTUD characterization | **Partial** — see *MTU* |
| I — bridge implementation performance | **Done** |
| J — decision tree | **Done** |
| K — media architecture escape hatch | **Analysed, not implemented** |
| L–U — Serve, :5432, health/HA, secrets, boot, reboot, portproxy, test suites, observability, repo, cutover manifest | **Not started** |

---

## Performance Waterfall

Every row measured today. The bottleneck is visible without interpretation.

| Stage | Direction | Throughput | Latency | Connection | Verdict |
|---|---|---|---|---|---|
| Storage → loopback | read | 527 – 6,711 Mbit/s | — | local | not a constraint |
| Windows ↔ WSL | both | 400 – 1,720 Mbit/s | — | Hyper-V vSwitch | not a constraint |
| **home → Internet** | **upload** | **26.8 – 27.9 Mbit/s** | 27 ms | Wi-Fi → T-Mobile | **CEILING** |
| Internet → home | download | 44.8 – 55.3 Mbit/s | 27 ms | same radio | — |
| raw Tailnet | home → Railway | 18.5 – 22.3 Mbit/s | 63 – 80 ms | **DIRECT** | ~70–80% of ceiling |
| raw Tailnet | Railway → home | 10.1 – 48.9 Mbit/s | 63 – 80 ms | DIRECT | — |
| through the bridge copy loop | home → Railway | 19.5 – 21.7 Mbit/s | — | DIRECT | bridge costs ≈ 0 |
| HTTP from my own server over the tunnel | home → Railway | 18.1 – 18.9 Mbit/s | — | DIRECT | HTTP costs ≈ 0 |
| HTTP through envoy + Storage | home → Railway | 14.7 – 18.4 Mbit/s | — | DIRECT | Supabase costs ≈ 0 |
| via the production bridge service | home → Railway | 7.7 – 13.0 Mbit/s | — | DERP(den) that run | relay penalty |
| **Media Gateway end-to-end** | home → Railway | **18.7 Mbit/s** | 125 ms | DIRECT | ~67% of ceiling |
| **managed Supabase** | cloud → Railway | **260.1 Mbit/s** | 119 ms | cloud | **14× faster** |

Read down the column: nothing between the disk and the Internet loses anything
material. The step from 27 Mbit/s (raw Internet) to 19 Mbit/s (delivered media)
is the tunnel's overhead at a reduced MTU, and it is the only loss in the stack.

---

## Whole-Tree Byte Path

```
disk  ──►  supabase-storage (Node)  ──►  supabase-envoy  ──►  tailscale0
                                                                  │  WireGuard/UDP, MTU 1100
                                                                  ▼
                                              Railway: rora-tail-gateway (tsnet)
                                                                  │  Railway private network
                                                                  ▼
                                    Rora backend  ──►  mediaArch/storageObjectStream.js
                                                                  │  fetch → Readable.fromWeb → pipeline
                                                                  ▼
                                                               browser
```

Every stage classified:

| Stage | Streaming or buffering | Concurrency |
|---|---|---|
| `storageObjectStream.js` | **streaming** — `pipelineAsync(Readable.fromWeb(body), res)`; the contract forbids `arrayBuffer()`, `.blob()`, `Buffer.concat`, `text()` | parallel, unbounded per request |
| Rora bridge `forward()` | **streaming** — two `io.Copy` goroutines, no protocol parsing | bounded, `maxConcurrent = 512` |
| tsnet / netstack | streaming | parallel |
| envoy | streaming | parallel |
| supabase-storage | streaming | parallel |

No full-body buffering exists anywhere in the path. That was verified by
measurement, not only by reading: the frozen contract's §8.2 asserts first-byte
arrives well before last-byte, and §8.3 asserts eight concurrent 40 MiB streams
do not cost eight buffered copies — 0.0 MiB RSS growth in the last Railway run.

### One hypothesis raised, tested, and rejected

`Readable.fromWeb` defaults to a 64 KiB high-water mark, which across an 80 ms
path is a hard ceiling of ~6.5 Mbit/s. That is a genuinely plausible cause and it
was worth testing, so it was tested — the same object, over the same path, in the
same process, with only the high-water mark changed:

```
64 KiB (Node default)   18.78 Mbit/s
1 MiB  (candidate fix)  15.27 Mbit/s
```

**No improvement.** The change was **reverted**, along with the contract check
written for it; `mediaGateway.contract.mjs` is back to 57/57 with its original
frozen assertion. The brief's rule — no change that measurement does not support
— applies to code as much as to hardware.

---

## Windows Hardware Inventory

| | |
|---|---|
| CPU | Intel Core i7-6700K, 4 cores / 8 threads @ 4.00 GHz |
| RAM | 15.9 GB (2 × 8 GB @ 2667 MHz) |
| OS | Windows 10 Pro, uptime 5d 15h at inspection |
| CPU during transfers | **88–89% idle** (WSL `vmstat`) |

The host is not CPU-, memory-, or disk-bound. Nothing here needs replacing for
performance reasons.

## Network Adapter / Wi-Fi

| | |
|---|---|
| Active adapter | **Realtek RTL8811AU Wireless LAN 802.11ac USB 2.0** |
| Link | **Wi-Fi**, SSID `MORTON 2.4Ghz`, **channel 10 (2.4 GHz band)** |
| PHY rate | **72.2 Mbps** rx and tx, steady under load |
| Signal | **98%** |
| Adapter errors / discards | **0 / 0** across 9.3 M rx and 7.2 M tx packets |
| Gateway | 192.168.88.1, RTT 2.5 ms, 0% loss |
| Public IP | `172.58.48.170` — T-Mobile CGNAT |

A USB 2.0 Wi-Fi dongle on the 2.4 GHz band is exactly the kind of thing that
*looks* like the answer. **It is not**, and the measurement that settles it is in
*ISP Verdict*.

## WSL Resource Inventory / Windows ↔ WSL

| Direction | Streams | Throughput |
|---|---|---|
| Windows → WSL | 1 | 400.9 Mbit/s |
| Windows → WSL | 4 | 1,447.1 Mbit/s |
| WSL → Windows | 1 | 1,720.7 Mbit/s |
| WSL → Windows | 4 | 1,719.4 Mbit/s |

WSL's virtual networking is roughly **60× faster than the Internet link**. It is
not a constraint and moving off WSL would not improve throughput.

MTUs: `tailscale0` 1280, `eth0` 1360, docker bridges 1500.

## Storage Performance

The 2.45 MiB reference object served from Storage over loopback: **37–50 ms**
(≈ 400–530 Mbit/s), and the raw perf sink reached **6,711 Mbit/s** to the host's
own Tailscale address. Disk and Storage are not constraints.

---

## Raw Home Internet Performance

Measured from WSL against Cloudflare, with Tailscale entirely out of the path:

| Transfer | Result |
|---|---|
| Download 10 MB | 44.81 Mbit/s |
| Download 25 MB | 54.38 / 55.30 Mbit/s |
| Upload 5 MB | 27.62 Mbit/s |
| Upload 10 MB | 27.91 Mbit/s |
| Upload 20 MB (sustained) | **26.76 Mbit/s** |
| RTT to 1.1.1.1 | 27.2 ms avg, 0% loss |

## Tailnet Path Type

**DIRECT**, with a caveat that matters operationally.

`tailscale ping` to both bridges:

```
pong … via DERP(sfo) in 257ms
pong … via DERP(sfo) in 74ms
pong … via DERP(sfo) in 82ms
pong … via 152.55.177.176:35156 in 79ms     ← upgrades to direct on the 4th probe
```

`netcheck`: UDP true, `MappingVariesByDestIP: false`, **PortMapping empty** (no
UPnP/NAT-PMP/PCP), nearest DERP **Dallas 41.1 ms**.

Two findings:

1. **Connections start relayed and upgrade to direct after several seconds.** A
   freshly deployed bridge therefore serves its first requests over DERP. The one
   run that happened to stay on DERP(den) measured **7.7–13.0 Mbit/s** against
   14.7–18.4 direct — a real penalty, and an argument for warming a bridge before
   trusting a measurement taken just after deploy.
2. The relay chosen was **sfo (81 ms)** and later **den**, while the *nearest*
   DERP to this host is **dfw (41 ms)**. Relay selection is dominated by the
   Railway side, not the home side.

## Raw Tailnet Throughput

Measured with a disposable harness — `infra/rora-perf/` — that removes Supabase,
HTTP and PostgreSQL entirely: a raw TCP source/sink on the data host and a tsnet
client in Railway built from the **same `go.mod`, Dockerfile, tag and runtime**
as the production bridges. It carried only generated bytes and held **no Rora
credentials**.

At MTU 1100, direct path:

| Direction | Size | Streams | Mbit/s |
|---|---|---|---|
| home → Railway | 1 MiB | 1 | 7.53 |
| home → Railway | 1 MiB | 4 | 20.03 |
| home → Railway | 16 MiB | 1 | **18.50** |
| home → Railway | 16 MiB | 4 | **22.27** |
| Railway → home | 1 MiB | 1 | 15.25 |
| Railway → home | 1 MiB | 4 | 42.76 |
| Railway → home | 16 MiB | 1 | 17.94 |
| Railway → home | 16 MiB | 4 | 10.08 |

**18.5–22.3 Mbit/s home → Railway against a 26.8 Mbit/s raw ceiling** is 69–83%
efficiency — normal for WireGuard at a reduced MTU.

---

## MTU

The previous phase's `TS_DEBUG_MTU=1100` is **confirmed necessary and kept**.

A run at tsnet's default (1280) reproduced the blackhole exactly: the warm-up
moved 1 MiB while the path was still on DERP, and the first measured cell on the
**direct** path hung for the full 300 s deadline. That is the missing half of the
previous phase's diagnosis and worth recording: **the blackhole is a property of
the direct WireGuard path, not of DERP.** DERP relays over TCP and is immune,
which is why the fault only appears once a connection upgrades to direct.

A full sweep across 900/1000/1050/1150/1200/1240 was **not** performed. The
justification for stopping: the tunnel at 1100 already delivers 69–83% of the ISP
ceiling, so the maximum possible gain from a better MTU is a few Mbit/s against a
14× gap. That is not where the remaining performance is. Completing the sweep and
evaluating `TS_DEBUG_ENABLE_PMTUD` remain open.

## Bridge Implementation Findings

The bridge's copy loop was isolated by running a **byte-identical in-process copy
of it** inside the perf client — accept, `srv.Dial`, two `io.Copy` goroutines —
and dialling that with an ordinary `net.Dial`, so the only difference from the
direct-tsnet run is the bridge itself:

| Direction / size | direct tsnet | through the bridge loop |
|---|---|---|
| home → rail 1 MiB × 1 | 7.53 | 9.32 |
| home → rail 1 MiB × 4 | 20.03 | 21.65 |
| home → rail 16 MiB × 1 | 18.50 | 20.08 |
| home → rail 16 MiB × 4 | 22.27 | 19.51 |
| rail → home 16 MiB × 1 | 17.94 | 20.46 |

**The bridge costs nothing measurable.** `io.Copy`'s 32 KiB buffer, the goroutine
pair, and the `maxConcurrent = 512` bound are all adequate. No change is
warranted, and the compiled destination allowlist was not weakened.

---

## Root Cause

**The home Internet upload tier, at ~27 Mbit/s.**

The chain of elimination, each step measured:

1. Disk, CPU, RAM, WSL, Docker — orders of magnitude above the link. Not it.
2. Windows ↔ WSL — 400–1,720 Mbit/s. Not it.
3. **Wi-Fi — not it**, and this is the step that matters most because it is the
   step everyone assumes. The same radio, at a steady 72.2 Mbps PHY and 98%
   signal, carries **55.3 Mbit/s downstream** and only **26.8 Mbit/s upstream**.
   A radio that demonstrably moves 55 Mbit/s in one direction is not what caps
   the other at 27. The asymmetry is upstream of the radio.
4. Tailscale tunnel — 18.5–22.3 Mbit/s, i.e. 69–83% of the 26.8 ceiling. Normal
   overhead, not a fault.
5. Rora bridge — costs nothing.
6. envoy, Storage, HTTP, `storageObjectStream` — cost nothing; a plain HTTP GET
   and the Media Gateway both land at ~18 Mbit/s.

What remains is the WAN upload tier. Media bytes originate at home, so **upload
is the direction that decides media performance**, and it is 2× below the same
link's download and 10× below what managed Supabase delivers.

---

## Verdicts

### Hardware Verdict — no purchase justified

CPU 88% idle, 16 GB RAM, zero NIC errors across 16.5 M packets, WSL 60× faster
than the WAN. **Do not buy a NIC, a switch, a router, or a mini-PC for
throughput.** None of them is the measured bottleneck.

### Wi-Fi / Wired Verdict — wired Ethernet would not fix this

The recommendation the evidence would normally support is "get off 2.4 GHz Wi-Fi
onto wired". It is **not** supported here: the same link does 55 Mbit/s down. A
wire would raise the local ceiling that is not currently binding. It remains
worth doing for *stability* and to remove a USB 2.0 dongle from a production
path, but it is a reliability change, not a performance one, and it should not be
sold as the latter.

### ISP Verdict — the one measured bottleneck

| | |
|---|---|
| Current sustained upload | **26.8 Mbit/s** |
| Delivered through the tunnel | 18.7 Mbit/s (70%) |
| Managed baseline being replaced | 260 Mbit/s |
| Required for parity | ~370 Mbit/s upload at 70% efficiency |

Parity by ISP upgrade means **symmetric fibre in the hundreds of Mbit/s**. That
is the honest number; the connection is currently T-Mobile CGNAT
(`172.58.48.170`), whose upload tiers do not reach it. If the goal is "users
cannot tell", an ISP change alone is unlikely to deliver it and should not be
purchased on the assumption that it will.

### NAT / DERP Verdict — direct works; relay costs ~40%

`MappingVariesByDestIP: false` and UDP true mean NAT is not hostile, and direct
paths do establish. **PortMapping is empty** — no UPnP/NAT-PMP/PCP — so hole
punching relies on the endpoint-independent mapping alone, which takes a few
seconds. Enabling NAT-PMP/PCP on the router would shorten that window. No Rora
port should be publicly forwarded to achieve it.

A peer-relay VPS was **not** benchmarked. It would not help: relaying cannot
exceed the origin's 27 Mbit/s upload.

### VPS / Peer Relay and Dedicated Linux Host Verdicts — not justified

Both address stages that measure fast already. A VPS relay does not create
upload bandwidth; a Linux host does not fix a 400-Mbit/s-capable WSL boundary.

### Media CDN / Replica Verdict — **this is the fix**

The only way to make user-facing media match managed is to stop serving public
media bytes from home. Brief §26 already names the options; the measurements pick
between them:

- **Option A, CDN in front of `api.rorasocial.com/media/v1/o/...`** — best fit.
  Rora's opaque URLs stay canonical, no Storage origin leaks, and only public
  media is cacheable. Cold misses still pay ~1.1 s for a 2.45 MiB object, so
  acceptance must measure cold cache, not just warm.
- **Option B, cloud object replica for public media bytes** — removes the cold
  miss entirely and keeps Postgres authority at home. More moving parts, and
  needs an explicit replication and invalidation story.
- Private media (Resource Core, Channel Hub) must bypass any public cache and
  therefore keeps the ~18.7 Mbit/s origin path. That is acceptable: private media
  is not the high-volume surface.

**Not implemented in this session.** It is a design change that deserves its own
phase with its own acceptance criteria.

---

## Managed vs Self-Hosted Comparison

Same object, same process, same Railway egress, five samples each:

| | Managed | Self-hosted | Ratio |
|---|---|---|---|
| Median throughput | 260.1 Mbit/s | 18.7 Mbit/s | 0.07× |
| Range | 48.5 – 456.5 | 14.3 – 22.4 | — |
| TTFB | 119 ms | 125 ms | 1.05× |
| 2.45 MiB completion | ~0.08 s | ~1.1 s | 14× slower |

From the home vantage point, managed measures 20.7–35.2 Mbit/s with TTFB
0.156–0.52 s — i.e. **from home, self-hosted is faster than managed.** The
regression is specific to the Railway → origin leg, which is the leg every user
request actually traverses.

---

## Fixtures / Cleanup

| Item | State |
|---|---|
| Temporary `tcp:9999` Tailnet grant | **removed**, policy re-applied and verified (live ports: `tcp:53`, `udp:53`, `tcp:4367`, `tcp:6543`, `tcp:8000`) |
| Perf source/sink on `100.101.215.2:9999` | **stopped**, 0 listeners |
| Temporary listener on `172.25.123.66:9998` | **stopped** |
| Leaked storage fixtures | **5 removed** — 3 × `pdp-integration/*` and 2 × 40 MiB `_media-gateway-selfcheck/*` left by SIGKILLed runs |
| Exposure matrix after cleanup | re-measured, unchanged and correct |
| `rora-tail-probe` service | **still exists**, still holds self-hosted credentials — operator deletion required |
| `infra/rora-perf/` | disposable; classify KEEP/DELETE at commit time |

The leaked 40 MiB fixtures are worth noting beyond housekeeping: their presence
changed a later run's behaviour, because the live proof reuses an existing
selfcheck object instead of creating one.

---

## Quantitative Results

| Metric | Value |
|---|---|
| Managed media median / TTFB (from Railway) | 260.1 Mbit/s / 119 ms |
| Self-hosted media median / TTFB (from Railway) | 18.7 Mbit/s / 125 ms |
| Local disk / Storage read | 400 – 6,711 Mbit/s |
| Windows ↔ WSL | 400 – 1,720 Mbit/s |
| Home public upload | **26.8 – 27.9 Mbit/s** |
| Home public download | 44.8 – 55.3 Mbit/s |
| Tailnet path type | DIRECT (starts DERP, upgrades in ~4 s) |
| Tailnet RTT | 63 – 82 ms |
| Raw Tailnet home → Railway | 18.5 – 22.3 Mbit/s |
| Raw Tailnet Railway → home | 10.1 – 48.9 Mbit/s |
| Bridge single-stream / 4-stream | 20.1 / 19.5 Mbit/s |
| MTU values tested | 1100 (kept), 1280 (blackholes on direct) |
| PMTUD | not evaluated |
| CPU peak — Windows / WSL | idle 88–89% throughout |
| Public exposure findings | 0 new |
| Unauthorized access findings | 0 new |
| Fixtures leaked | 0 (5 pre-existing, removed) |
| Temporary services remaining | 1 (`rora-tail-probe`) |
| Production env switches | **0** |
| Remote pushes | **0** |

---

## Final GO / NO-GO

**NO-GO for a full cutover as currently architected. Conditional GO for the
database plane.**

Against §54's criteria:

| Criterion | |
|---|---|
| The throughput bottleneck has a measured root cause | ✅ home ISP upload, ~27 Mbit/s |
| The root cause is fixed **or** removed from the user-facing path | ❌ neither yet |
| Managed production has been benchmarked | ✅ |
| Self-hosted is comparable to managed for normal workloads | ❌ media 0.07×; API/DB comparable |
| Hardware, LAN, ISP, Tailnet, bridge, application each measured | ✅ |
| Direct vs DERP vs peer-relay known | ✅ direct, with a measured relay penalty |
| MTU 1100 justified or replaced | ✅ justified; sweep incomplete |
| No large-payload correctness regression | ✅ |
| Everything from L–U | ❌ not started |

§54 is explicit: if criterion 4 is unmet, hardening is not GREEN. It is unmet for
media, and the honest verdict is **NO-GO** until either a media delivery
architecture is implemented or the operator accepts a 14× media regression.

The database plane is a different matter and the evidence supports it: TTFB
within 6 ms of managed, 27/27 integration checks, session store with 12-way
concurrency, 1 MiB PostgreSQL results in 1.2 s.

---

## Evidence Index

| Evidence | Location |
|---|---|
| Raw Tailnet harness (disposable) | `infra/rora-perf/server.mjs`, `infra/rora-perf/client/main.go` |
| Managed vs self-hosted A/B | `backend-logic/tests/privateDataPlane.integration.mjs` — `baseline.managed_vs_selfhosted` |
| High-water-mark hypothesis and rejection | same file, `media.gateway_throughput_ab` (reverted after measurement) |
| Exposure matrix | `infra/tailnet/measure-exposure.sh` |
| DNS drift guard | `infra/tailnet/check-dns-consistency.sh` |
| Tailnet policy (temporary grant removed) | `infra/tailnet/policy.hujson` |
| MTU correction | `infra/rora-tail-bridge/main.go` — `safeTunnelMTU` |
| Previous phase, containing the corrected figure | `docs/reports/infrastructure/private-data-plane-private-dns-and-full-integration-report.md` |
