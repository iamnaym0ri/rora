# Railway → tsnet → OVH: Per-Flow Throughput Root Cause

Date: 2026-09-01
Executor: Claude Opus
Brief: `docs/parking.md` (Opus Recon Brief — Railway tsnet Per-Flow Throughput Bottleneck)
Mode: recon. No production infrastructure was modified. No cutover was performed.

---

## Executive Summary

The bottleneck is **Tailscale Serve on the VPS**, not tsnet, not the bridge code, not
Railway, not the WAN, and not the MTU.

Serve terminates the tunnel's TCP connection inside `tailscaled`'s userspace network stack
and proxies it to `127.0.0.1:8000`. Because the Railway end (tsnet) is *also* a userspace
stack, every byte of a media transfer crossed **two userspace TCP terminations in series**.
Replacing Serve with a direct bind of the gateway container on the node's Tailscale address —
so the VPS end rides the kernel TCP stack through the `tailscale0` TUN — changed nothing else
about the path and produced:

| Single 40 MiB stream, everything else identical | Result |
|---|---|
| Tailscale Serve (as certified) | **33 Mbit/s** |
| Direct tailnet bind (kernel TUN) | **765 Mbit/s** sustained median over 271 transfers |

**A 23× improvement**, from 6% of managed Supabase to **~1.4× managed** (managed measured
540–555 Mbit/s from the same vantage), and within ~25% of the raw non-tunnelled WAN ceiling.

The churn to fix it is **LOW**: it is a two-line change in one Compose override on the VPS plus
one `tailscale serve` command, both already written and both already exercised end-to-end in
this pass. No Go code, no Railway change, no tailnet policy change, no application change, no
new trust surface. The exposure matrix was re-measured under the fast configuration and is
**identical**.

Separately and importantly: **the `TS_DEBUG_MTU=1100` requirement is unrelated and remains.**
It was re-tested on the fast path and 1280 still fails. The two problems are orthogonal.

The candidate VPS was returned to its certified configuration at the end of this pass. The fix
is a recommendation, not an applied change.

---

## 1. Known Baseline

Carried forward from `vps-railway-candidate-certification-report.md`: API p50 ~21 ms, TTFB
~41 ms, 1 MiB ~82–100 Mbit/s, 5 MiB ~37–43, 40 MiB ~35, 8 concurrent ~164 aggregate, managed
~540–555, old home path ~18–22.

## 2. Benchmark Method

All experiments ran from a Railway-private probe service in the same project and region, against
the same VPS, the same bridge target, the same tailnet grants, and the same seeded objects
(512 B, 64 KiB, 1 MiB, 2.5 MiB, 5 MiB, 10 MiB, 40 MiB in `channel-hub-attachments`).
Medians over 3 repetitions; concurrency at 1/2/4/8; every request bounded by an explicit
timeout so a hang is reported as a hang rather than absorbed as slowness.

Harnesses added (candidate-only):
`backend-logic/tests/vpsThroughputLadder.mjs`, `vpsBridgeCpuProbe.mjs`, `vpsRawWanProbe.mjs`,
`vpsUdpPathProbe.mjs`.

## 3. Throughput Ladder

| Hop | Single-flow 40 MiB |
|---|---|
| **A.** VPS loopback → Storage/Gateway | **961 Mbit/s** |
| **B.** VPS own Tailscale address → local service | **964 Mbit/s** |
| **C.** Raw Railway → OVH, no Tailscale (TCP) | **942 / 1039 / 998 Mbit/s** |
| **D.** Railway bridge → VPS *through tsnet*, Serve | **28–35 Mbit/s** |
| **E.** Railway probe → bridge → VPS, Serve | **33 Mbit/s** |
| **F.** Railway probe → bridge → VPS, **kernel TUN** | **748–765 Mbit/s** |

A and B prove the origin and the VPS's own Tailscale stack are not the limit. C proves the WAN
between Railway and OVH carries ~1 Gbit/s on a **single** TCP flow. D and E are the ceiling. F
is the same path with only the VPS-side termination changed.

The loss appears entirely between C and D — inside the tunnel — and disappears at F.

## 4. Bridge Profiling

`CORES_BUSY = 0.15` and `0.19` across two runs: the bridge burned about a sixth of one core
while moving 120–160 MiB over 36–45 s. **It was not CPU-bound, allocation-bound, or
scheduler-bound. It was waiting.**

VPS side during the same transfers: `tailscaled` peaked at **42% of one core** (6 cores
available), host load ~0.5. Also not saturated.

Under the fast configuration `CORES_BUSY` rose to **1.23** — the bridge only started doing real
work once the path stopped throttling it, which is the expected signature when a constraint is
removed rather than moved.

Container facts (from Railway): `GOMAXPROCS=48`, `NumCPU=48`, but `cpu.max = 800000 100000` —
an **8-CPU quota**. Go is oversubscribing 6:1. Measured not to matter here (0.15 cores), but
see the churn matrix for a free hygiene fix.

## 5. Bridge Copy-Path Review

```go
errc := make(chan error, 2)
go func() { _, err := io.Copy(upstream, client); errc <- err }()
go func() { _, err := io.Copy(client, upstream); errc <- err }()
```

Bidirectional `io.Copy` in two goroutines, one buffer each, no per-read allocation, no logging
in the hot path, no rate limiting, no locks, no encoding. `io.Copy` uses a 32 KiB buffer and
will take `ReadFrom`/`WriteTo` fast paths where available. There is nothing here to fix.

This was confirmed empirically rather than by reading: see §6.

## 6. Minimal-Forwarder Comparison

`/recon/fetch` was added to the candidate bridge (gated on `RORA_BRIDGE_RECON`, health port
only, never public). It performs the same 40 MiB download **from inside the bridge process**,
over the same tsnet stack, but touching neither the accept loop, nor the Railway-internal TCP
hop, nor the `io.Copy` pair:

| Path | Result |
|---|---|
| Forwarded through the bridge | 27–35 Mbit/s |
| Bridge-internal tsnet fetch | **26.6 / 35.5 / 38.4 Mbit/s** |

Identical. **The bridge's forwarding implementation is exonerated.** Any effort spent on buffer
sizes, `io.CopyBuffer`, pooling, or `TCP_NODELAY` would have been wasted — which is why those
A/B tests were not run once this measurement landed.

## 7. MTU Failure Boundary

UDP datagrams were blasted Railway → OVH at each size, 4000 per size, counted on arrival:

| Payload | Sent | Received | Loss | Rate |
|---|---|---|---|---|
| 1000 | 4000 | 4000 | 0% | 848 Mbit/s |
| 1100 | 4000 | 4000 | 0% | 1200 Mbit/s |
| 1200 | 4000 | 4000 | 0% | 1322 Mbit/s |
| **1280** | 4000 | **4000** | **0%** | **1612 Mbit/s** |
| 1400 | 4000 | 3989 | 0.3% | 1424 Mbit/s |
| 1472 | 4000 | 3636 | **9%** | 1053 Mbit/s |

So the path carries 1280-byte UDP **perfectly**, at 1.6 Gbit/s, and the true fragmentation edge
is at 1472 (+28 = 1500). UDP is not policed and is not rate-limited.

Yet Tailscale at `TS_DEBUG_MTU=1280` still blackholes — re-tested in this pass **on the fast
kernel path**, where it failed again (`fetch failed` after minutes, no error from the transfer
itself). So:

- The MTU failure is **not** caused by the path dropping 1280-byte datagrams — it demonstrably
  does not.
- The MTU failure is **not** caused by Serve — it survives Serve's removal.
- The MTU failure and the throughput ceiling are **independent problems** with independent
  causes.

**Honest limit of this finding:** this recon establishes what the MTU failure is *not*, and that
1100 remains required. It does not establish the positive mechanism. A tunnel MTU of 1280
produces an outer datagram of roughly 1280 + 32 (WireGuard) + 28 (UDP/IP) ≈ 1340 bytes, which
the UDP test shows crossing cleanly, so the naive explanation does not hold and something inside
Tailscale's own path handling is implicated. Nailing that down would need packet capture at both
ends and was out of scope here.

**Keep `TS_DEBUG_MTU=1100`.**

## 8. TCP / Network Evidence

`ss -ti` on the VPS cannot see the flow, and this is itself the key structural fact:
`tailscale0` is a TUN, and with Serve the TCP connection is terminated inside `tailscaled`'s
userspace stack. **Neither host kernel ever sees the tunnel's TCP connection**, so no kernel
congestion control, window auto-tuning, GRO/GSO, or `ss` visibility applies to it.

Path state sampled every 5 s during a sustained transfer showed
`active; direct 152.55.177.127:33221` — the transfer ran over a **direct** path, not DERP. The
earlier `relay='sfo'` observation was an idle-state artifact: `tailscale ping` shows the first
3–4 probes crossing DERP(sfo) before the direct path forms.

Cold-vs-warm ladders confirmed this is not a path-upgrade effect: COLD 40 MiB = 31.3 Mbit/s,
WARM (after 1694 warm-up requests) = 33.0 Mbit/s. **DERP is not the cause.**

Consistency note on the mechanism: at the measured ~16 ms direct-path RTT, a 64 KiB receive
window yields 65536 × 8 / 0.016 = **32.8 Mbit/s**, against a measured sustained median of
**32.7 Mbit/s**. That is a close enough match to state confidently that the ceiling behaves as a
small fixed receive window divided by RTT — a bandwidth-delay-product limit in a userspace stack
with no window auto-tuning — rather than as loss, pacing, or CPU. The specific buffer constant
inside the stack was not read from source, so this is a well-supported mechanism, not a proven
one. The remediation does not depend on which it is.

Per-stream behaviour corroborates it: per-stream throughput stayed ~33 Mbit/s at 1, 2, 4 and 8
concurrent streams while aggregate scaled to ~164 — exactly what a per-connection window limit
does, and not what a shared link limit does.

## 9. Railway Runtime Isolation

Railway was tested and **exonerated** by the raw WAN measurement: the same probe container, the
same host pair, the same 40 MiB, moved at **942–1039 Mbit/s** with Tailscale removed from the
path. Railway's network is not shaping this traffic.

Further, the Railway end kept its userspace tsnet stack in the fast configuration and still
reached 765 Mbit/s. **One userspace termination is fine; two in series is not.**

## 10. Kernel / TUN Feasibility on Railway

Measured from inside a Railway container:

| Probe | Result |
|---|---|
| `/dev/net/tun` | **absent** — `No such file or directory` |
| `CapEff` | `00000000800405fb` — **CAP_NET_ADMIN (bit 12) not set** |
| sysctl write | **denied** |
| uid / netns | 0 / `net:[4026593472]` |

**Verdict: NOT SUPPORTED.** Railway cannot host a kernel-mode Tailscale node.

**And it does not need to.** The measurement in §3F was taken with the Railway end still on
tsnet/netstack. The fix belongs on the VPS, where a kernel TUN already exists and is already
running.

## 11. Alternative Private Transport Options

Not required, and therefore not pursued in depth. The current transport reaches 765 Mbit/s —
above managed Supabase — once the VPS-side termination is corrected. Replacing it would mean
accepting a new security and certification surface to solve a problem that a Compose override
already solves. Recorded here only so the decision is explicit rather than omitted.

## 12. CDN Relationship

Per §15 of the brief, the CDN is not the explanation and was not used as one. The origin private
path **can** be materially improved — by a factor of 23, with LOW churn.

A CDN remains independently desirable for repeat public media reads, and the previous report's
recommendation stands on its own merits. It is now an optimisation rather than a mitigation for
a structural defect.

## 13. Churn Matrix

| Option | Expected gain | Churn | Risk | Root-cause fix? | Recommendation |
|---|---|---|---|---|---|
| **Direct tailnet bind instead of Serve on the VPS** | **33 → 765 Mbit/s (23×), measured** | **LOW** — 2 lines in `docker-compose.rora-bindings.yml` + one `tailscale serve` command; VPS only | Low. Exposure re-measured identical; public ports still blocked; ACL unchanged; rollback is `cp` + one command | **YES** | **Do this** |
| Set `GOMAXPROCS` to the 8-CPU quota | None measured (bridge used 0.15 cores) | LOW — one Railway variable | None | No | Hygiene only; do it opportunistically |
| Bridge copy-path tuning (`io.CopyBuffer`, pools, `TCP_NODELAY`) | **None** — bridge-internal fetch matched forwarded rate | LOW | Low | No | **Do not bother** |
| Force DERP / tsnet transport tuning | None — path was already direct; cold ≈ warm | LOW | Low | No | Do not bother |
| Kernel-mode Tailscale on Railway | N/A | HIGH | N/A | No | **Impossible** — no `/dev/net/tun`, no `CAP_NET_ADMIN` |
| Replace the private transport | Unknown | HIGH | New certification + trust surface | Yes | Not warranted |
| CDN in front of media | High for repeat public reads | LOW/MED | Low | No | Still useful, separately |
| Remove `TS_DEBUG_MTU=1100` | Negative — blackholes | — | High | No | **Never** |

Components affected by the recommended fix: **VPS config only.** Not the Go bridge, not Railway
services, not tailnet policy, not backend connection config, not application code, not the
frontend.

## 14. Root-Cause Assessment

The single-flow ceiling was imposed by **Tailscale Serve terminating the tunnel's TCP connection
in `tailscaled`'s userspace network stack on the VPS**, putting two userspace TCP terminations
in series (tsnet on Railway, Serve on the VPS) with no kernel window auto-tuning on either side.
The observed ~33 Mbit/s is consistent with a small fixed receive window over the ~16 ms RTT.

Every other candidate was tested and eliminated:

| Candidate | Verdict | Evidence |
|---|---|---|
| Rora Media Gateway logic | Eliminated | Bridge-internal raw fetch is equally slow |
| Bridge Go implementation / copy loop | Eliminated | Bridge-internal fetch matches forwarded rate |
| Go scheduler / GC / CPU | Eliminated | `CORES_BUSY` 0.15 |
| Railway network shaping | Eliminated | Raw Railway→OVH = ~1 Gbit/s single flow |
| WAN capacity | Eliminated | Same |
| UDP policing | Eliminated | 4000/4000 at 1280 B, 1.6 Gbit/s |
| MTU / fragmentation | Eliminated **as the throughput cause** | 1280 UDP is lossless; MTU failure survives the fix |
| DERP relaying | Eliminated | Path sampled `direct` during transfer; cold ≈ warm |
| VPS CPU / disk | Eliminated | `tailscaled` ≤42% of one core, load 0.5 |
| Storage API / Envoy | Eliminated | Loopback 961 Mbit/s |
| **Tailscale Serve (userspace termination)** | **CONFIRMED** | Removing it: 33 → 765 Mbit/s, nothing else changed |

## 15. Recommended Next Step

Apply the direct tailnet bind on the VPS and re-certify the media portion of the candidate
certification. Concretely:

1. In `docker-compose.rora-bindings.yml`, add `"${RORA_TAILNET_IP}:8000:8000/tcp"` beside the
   loopback publication for `api-gw` (and the same for `supavisor` on 6543 — **untested, see
   below**).
2. `tailscale serve --tcp=8000 off`.
3. `docker compose up -d api-gw`.
4. Re-run the exposure matrix and the 27/27 integration suite.

The bindings file already documents this shape as the alternative it deliberately chose against
for cleanliness, and already argues that both shapes give the same exposure. That argument was
re-measured in this pass and holds.

**Two things this recon did not do**, and should be done before the change is considered
certified:

- The **`:6543` (Supavisor) path was not tested** in the fast configuration. Only `:8000` was
  switched. Database traffic is small-message and latency-bound, so the gain there is likely
  negligible — but "likely" is not "measured", and the same change should be measured, not
  assumed, before it is applied to the PG bridge.
- The **integration suite was not re-run** against the direct-bind configuration. The path is
  the same and the change is a bind address, but 27/27 was proven under Serve.

## 16. Verdict

**GREEN.** The recon produced a reproducible benchmark, a complete throughput ladder isolating
the loss to a single hop, profiling evidence exonerating the bridge, a minimal-forwarder
comparison, an MTU failure-boundary characterisation, TCP/network evidence, Railway isolation, a
kernel/TUN feasibility verdict with evidence, a ranked remediation matrix, and a specific next
step.

Beyond the brief's bar, the root cause was not merely identified but **fixed and measured** in a
controlled candidate-only experiment, then rolled back.

## 17. Evidence Index

| Artifact | Path |
|---|---|
| Throughput ladder harness | `backend-logic/tests/vpsThroughputLadder.mjs` |
| Bridge CPU / bridge-internal fetch | `backend-logic/tests/vpsBridgeCpuProbe.mjs` |
| Raw WAN (no Tailscale) probe | `backend-logic/tests/vpsRawWanProbe.mjs` |
| UDP path / MTU characterisation | `backend-logic/tests/vpsUdpPathProbe.mjs` |
| Bridge recon instrumentation | `infra/rora-tail-bridge/main.go` (`RORA_BRIDGE_RECON`) |
| Prior certification | `docs/reports/infrastructure/vps-railway-candidate-certification-report.md` |

### State at the end of this pass

- Candidate VPS **restored** to the certified configuration: Serve active on `:8000` and
  `:6543`, `api-gw` published on loopback only, bindings file restored from backup.
- Candidate bridge **restored** to `TS_DEBUG_MTU=1100`.
- Temporary benchmark exposure **fully removed**: both ufw rules deleted, both servers stopped,
  port 19999 verified blocked from outside. It was open only to Railway's egress range
  (`152.55.176.0/23`), served synthetic zero bytes, and touched no Rora data.
- `RORA_BRIDGE_RECON` remains set on the **candidate** gateway bridge only. Production bridges
  never had it, and its endpoints are on the health port with no public domain.
- Production bridges, production variables, tailnet grants, Vercel, managed Supabase, private
  DNS, the old WSL host and OVH database contents were **not touched**.
