# Hardening — Live Infrastructure ↔ Repository Manifest

Generated from the working tree and live infrastructure. **Refreshed 2026-08-31 at
the end of the pre-activation closure pass**, correcting the three drifts the
parallel lane reported: a stale self-hash, a final report marked missing, and a
`rateLimit.js` staging label that disagreed with the Git index. **Opus staged and committed nothing.** This exists so the
commit lane can reconcile what runs against what is written down, per the
snap-together rule in `docs/parkingLot.md`.

Hashes are the first 16 hex of SHA-256, enough to compare two copies of the same
file without turning this into a checksum database.

---

## Repository files — created or modified by this lane

### Tailnet policy and tooling

| File | git | sha256:16 | Purpose |
|---|---|---|---|
| `infra/tailnet/policy.hujson` | untracked | `5b0eb0208fda3e04` | live policy: hosts map, narrowed DNS grant, 3 executable tests |
| `infra/tailnet/policy.before-dnsmin.hujson` | untracked | `2c3c1c05adff74c1` | rollback copy taken before DNS minimisation |
| `infra/tailnet/policy.before-privatedns.hujson` | untracked | `e011a6aa6b243e1b` | rollback copy from the private-DNS phase |
| `infra/tailnet/check-dns-consistency.sh` | untracked | `4af20ceef968564d` | zone / route / host / public-DNS drift guard |
| `infra/tailnet/measure-exposure.sh` | untracked | `3ab46118c0fea01b` | reachability matrix from four vantage points |
| `infra/tailnet/publish-data-ports.sh` | untracked | `46b48594329a3c30` | Tailscale Serve publication + assertions (written, unrun) |

### Private DNS

| File | git | sha256:16 | Purpose |
|---|---|---|---|
| `infra/private-dns/docker-compose.yml` | untracked | `392a8fb2b50aa157` | CoreDNS 1.14.7, bound to the Tailscale address only |
| `infra/private-dns/Corefile` | untracked | `821d6ec3e9f3b899` | authoritative for one zone, REFUSED for everything else |
| `infra/private-dns/db.data.rorasocial.com` | untracked | `5cbcb33afbbbfd34` | the zone file |
| `infra/private-dns/dnsprobe.py` | untracked | `6cbc21fc65b66673` | dependency-free DNS client used by the proofs |

### Data-host bindings

| File | git | sha256:16 | Purpose |
|---|---|---|---|
| `infra/supabase-bindings/docker-compose.rora-bindings.yml` | untracked | `f47c58cc46a71a77` | canonical override: no wildcard binds, :5432 unpublished |

### Railway egress bridge

| File | git | sha256:16 | Purpose |
|---|---|---|---|
| `infra/rora-tail-bridge/main.go` | untracked | `5cd1182679790681` | compiled allowlist, safeTunnelMTU=1100, /health readiness |
| `infra/rora-tail-bridge/Dockerfile` | untracked | `161534e0ea417b33` | distroless build |
| `infra/rora-tail-bridge/go.mod` | untracked | `385ea110aba5f1e0` | tailscale.com v1.86.5 |

### Boot persistence (systemd)

| File | git | sha256:16 | Purpose |
|---|---|---|---|
| `infra/systemd/rora-tailscale-address.service` | untracked | `97c27bc559c74c41` | waits for the Tailscale address; no sleep |
| `infra/systemd/rora-data-plane.service` | untracked | `d80563dfe30183f5` | ordered compose bring-up after the address exists |
| `infra/systemd/rora-tailscale-serve.service` | untracked | `136c8f7bce1dcc27` | Serve publication; NOT enabled until the operator grant |
| `infra/systemd/install.sh` | untracked | `bc16ecaa7b1161b5` | idempotent installer, also enables ssh.service |

### Secret guardrails and health

| File | git | sha256:16 | Purpose |
|---|---|---|---|
| `infra/tools/safe_diag.py` | untracked | `f3426f445d31c185` | redaction + API helpers that cannot return variable values |
| `infra/tools/secret_scan.py` | untracked | `b4f82d9e0bf66777` | path/class-only scanner over commit-eligible files |
| `infra/standby-health/standby-health.py` | untracked | `f418012aa270d905` | the standby health surface; --json, --wait, --notify |

### Diagnostics (disposable — see cross-lane request 3)

| File | git | sha256:16 | Purpose |
|---|---|---|---|
| `infra/rora-perf/server.mjs` | untracked | `bf90ab934fae0043` | raw TCP + HTTP source/sink used for the throughput waterfall |
| `infra/rora-perf/client/main.go` | untracked | `3c998f40f9efb674` | tsnet perf client: tsnet / bridge / http / plain modes |
| `infra/rora-tail-dnsprobe/main.go` | untracked | `f0e875e04c6f0e58` | tsnet split-DNS probe that produced the §15 verdict |

### Tests (hardening / topology behaviour)

| File | git | sha256:16 | Purpose |
|---|---|---|---|
| `backend-logic/tests/serviceTopology.liveproof.mjs` | untracked | `3ee5849a7ce0fa46` | final topology: session mode removed, A6 added |
| `backend-logic/tests/mediaGatewayPrivate.liveproof.mjs` | untracked | `510ad1606f2e4c24` | teardown fixed; exits 0 |
| `backend-logic/tests/delegatedImageClosure.liveproof.mjs` | untracked | `810b645f6c3dcad2` | teardown fixed; exits 0 |
| `backend-logic/tests/privateDataPlane.integration.mjs` | untracked | `10e4b84dd9eb77a7` | production-equivalent integration proof |
| `backend-logic/tests/privateDataPlaneSuite.mjs` | untracked | `86428a6fb0a11050` | multi-suite runner |

### Production code (see cross-lane request 1)

| File | git | sha256:16 | Purpose |
|---|---|---|---|
| `backend-logic/shared/rateLimit.js` | modified (staged) | `c155dc96c070ea96` | orphaned-ioredis leak fixed; closeRateLimitRedis() exported |

### Reports and operator documents

| File | git | sha256:16 | Purpose |
|---|---|---|---|
| `docs/reports/infrastructure/AUTH-CONTINUITY-DECISIONS.md` | untracked | `e6ea49587af150fa` | closes the 22 auth.* REVIEW_REQUIRED tables — LIVING until Codex applies them |
| `docs/reports/infrastructure/pre-activation-operator-closure-report.md` | unchanged | `missing` | this closure pass |
| `infra/tools/secret-scan-allowances.json` | untracked | `dc210ef77480b83e` | 13 fingerprint-scoped allowances; reconciles both lanes' scanners |
| `docs/reports/infrastructure/OPERATOR-ACTIONS.md` | untracked | `a02898b4311f51bc` | LIVING — has unactioned items incl. a key to revoke |
| `docs/reports/infrastructure/HARDENING-CROSS-LANE-REQUESTS.md` | untracked | `74d50b6854d1cc40` | LIVING — requests to the commit lane |
| `docs/reports/infrastructure/HARDENING-FILE-MANIFEST.md` | untracked | `0a4bda2b56124c62` | this file |
| `docs/reports/infrastructure/private-data-plane-final-hardening-report.md` | untracked | `9aa291a9b7a579ab` | the hardening report |
| `docs/reports/infrastructure/private-data-plane-hardening-and-performance-report.md` | untracked | `fb067507bd3ad2c0` | performance root cause |
| `docs/reports/infrastructure/private-data-plane-private-dns-and-full-integration-report.md` | untracked | `74f5413ebc9bdec7` | carries a correction block |
| `docs/reports/infrastructure/private-data-plane-pre-change-snapshot-20260831.md` | untracked | `882470b481c26d03` | rollback snapshot |

---

## Duplicated files — live copy vs repository copy

One file is deployed outside the repository and must stay byte-identical. Nothing
enforces that automatically; it is checked here and by
`infra/tailnet/check-dns-consistency.sh` for the DNS equivalent.

| Repository copy | Deployed copy | Match |
|---|---|---|
| `infra/supabase-bindings/docker-compose.rora-bindings.yml`<br>`f47c58cc46a71a77` | `/home/iamnaym0ri/projects/rora-infra/supabase/docker-compose.rora-bindings.yml`<br>`f47c58cc46a71a77` | **identical** |

`rora-infra/supabase/.env` was also modified — one line, `COMPOSE_FILE`, to
name the override. It is not reproduced here: it holds credentials and is outside
the repository.

---

## Live Railway configuration changed by this lane

| Service | Change | Now |
|---|---|---|
| `rora-tail-gateway` | readiness endpoint + healthcheck; rebuilt from source | replicas=1 · health=/health (timeout 30s) · public domains=0 · vars=['HEALTH_PORT', 'LISTEN_PORT', 'PORT', 'TARGET_ADDR', 'TS_AUTHKEY', 'TS_HOSTNAME'] |
| `rora-tail-pg` | readiness endpoint + healthcheck; rebuilt from source | replicas=1 · health=/health (timeout 30s) · public domains=0 · vars=['HEALTH_PORT', 'LISTEN_PORT', 'PORT', 'TARGET_ADDR', 'TS_AUTHKEY', 'TS_HOSTNAME'] |
| `rora-tail-probe` | decommissioned — every credential removed | replicas=1 · health=none (timeout -s) · public domains=0 · vars=['DECOMMISSIONED'] |
| `rora` (production) | **UNCHANGED** | 56 variables, still pointing at managed Supabase |

New variables on both bridges: `HEALTH_PORT=8081`, `PORT=8081`. `PORT` is what
Railway probes; the forwarding port is addressed explicitly by consumers, so
pointing `PORT` at health does not affect routing.

---

New variables on both bridges: `HEALTH_PORT=8081`, `PORT=8081`. `PORT` is what
Railway probes; the forwarding port is addressed explicitly by consumers, so
pointing `PORT` at health does not affect routing.

---

## Live Tailnet policy — applied state

```
hosts:
  josh-laptop    100.110.63.1
  rora-server    100.70.158.44
grants:
  ['autogroup:member']                       -> ['autogroup:self']       ['*']
  ['josh-laptop']                            -> ['tag:rora-data-host']   ['tcp:4367']
  ['josh-laptop', 'rora-server']             -> ['tag:rora-data-host']   ['tcp:53', 'udp:53']
  ['tag:rora-backend-egress']                -> ['tag:rora-data-host']   ['tcp:8000']
  ['tag:rora-backend-egress']                -> ['tag:rora-data-host']   ['tcp:6543']
tests: ['tag:rora-backend-egress', 'josh-laptop', 'rora-server']
```

Split DNS: `{'data.rorasocial.com': ['100.101.215.2']}`

---

## Host-local deployment (WSL, outside the repository)

| Path | State |
|---|---|
| `/home/iamnaym0ri/projects/rora-infra/supabase/docker-compose.rora-bindings.yml` | deployed copy of the binding override |
| `/home/iamnaym0ri/projects/rora-infra/supabase/.env` | `COMPOSE_FILE` names the override; backup kept alongside |
| `/etc/systemd/system/rora-*.service` | **NOT installed** — needs root, see OPERATOR-ACTIONS 7 |
| Windows scheduled tasks | **unchanged** — four pre-existing, two failing; see the report |
| Windows portproxy | **unchanged** — needs elevation, see OPERATOR-ACTIONS 8 |
| Tailscale Serve | **not configured** — needs the operator grant, see OPERATOR-ACTIONS 2 |

## Not done by this lane

No `git add`, `commit`, `push`, `reset`, `clean`, `stash`, `rebase` or checkout.
No report was moved or archived. `infra/standby/`, `scripts/standby/`,
`tools/standby/`, `docs/archive/` and `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/reports/repository-cleanup/` were not
touched. No replication object of any kind was created.
