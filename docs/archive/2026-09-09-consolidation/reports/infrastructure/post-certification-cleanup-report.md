# Rora Post-Certification Infrastructure Cleanup

Date: 2026-09-01 UTC / 2026-08-31 America/Los_Angeles
Executor: Codex
Brief: `docs/parking2.md`
Mode: narrow cleanup / normalization; no production cutover

## Executive Summary

**Verdict: GREEN for the Codex-authorized scope, with Railway deletion deferred
to one owner-level UI action.** The brief explicitly permits GREEN when the
existing credential genuinely cannot delete the candidate services and the
operator is given exact service names, IDs, reasons, and minimal deletion steps.

Fixed:

- Public SSH TCP `22` was closed on the VPS for both public IPv4 and global
  public IPv6 by deleting the paired UFW `OpenSSH` rule.
- Tailnet administration was independently proved before and after the change
  from the authorized Windows `rora-server` identity.
- A live marker and repository bootstrap guard now prevent a future host
  bootstrap run from silently reopening public SSH.
- The supported data transport is documented as direct Tailnet IPv4 on TCP
  `8000` and `6543`; Tailscale Serve remains disabled and Tailnet IPv6 data
  publication remains unnecessary.

Deferred:

- Railway rejected `serviceDelete` with `Not Authorized` for the confirmed
  `rora-vps-probe` ID. The Railway CLI has no authenticated account session.
  Therefore the three certification services remain live and exact owner-level
  UI deletion steps are supplied below.
- Because those services remain live, their two active ephemeral Tailnet nodes
  and `tag:rora-backend-candidate-egress` policy are intentionally retained.

Audit mismatch:

- Live Railway also contains the older, already-decommissioned
  `rora-tail-probe` service. It is not one of the three services named by this
  brief. Its only custom variable is `DECOMMISSIONED`; it has no public domain
  and no Tailnet identity. It was not mutated in this narrow pass. A prior
  operator-action report already requests its deletion.

The VPS remains `tag:rora-data-candidate`; the old WSL `rora-data` remains
online as `tag:rora-data-host`; production bridges remain pointed at the old
host; managed Supabase remains the production primary. Vercel, Cloudflare,
managed Supabase, production variables, and database contents were not changed.

## Context Read

Read completely before mutation:

- `docs/parking2.md`
- `docs/reports/infrastructure/vps-direct-tailnet-bind-certification.md`
- `docs/reports/infrastructure/railway-tsnet-throughput-recon.md`
- `docs/reports/infrastructure/vps-railway-candidate-certification-report.md`
- `docs/reports/infrastructure/vps-candidate-certification-closure-report.md`
- `infra/tailnet/policy.hujson`
- `infra/supabase-bindings/docker-compose.rora-bindings.yml`
- `infra/supabase-bindings/docker-compose.rora-ipv6.yml`
- `infra/rora-tail-bridge/main.go`, `Dockerfile`, `go.mod`, `.dockerignore`
- relevant current VPS/bootstrap, health, safe API, and operator-action files

The latest direct-bind report was treated as authoritative. No restore,
migration, re-certification, CDN work, or production cutover was repeated.

## Pre-Cleanup Live State

VPS identity and architecture matched the brief:

| Item | Live observation |
|---|---|
| Tailscale name | `rora-data-vps` |
| Tailnet IPv4 | `100.115.119.16` |
| Tailnet IPv6 | `fd7a:115c:a1e0::fa32:7711` |
| Tailnet tag | `tag:rora-data-candidate` |
| Public IPv4 | `40.160.137.98/32` on `ens3` |
| Global IPv6 | `2604:2dc0:222::114f/128` on `ens3` |
| IPv6 default | `2604:2dc0:222::1`, on-link |
| Containers | 12 up, 0 unhealthy |
| Serve / Funnel | no configuration |

Before cleanup, UFW had exactly these inbound rules:

1. `OpenSSH` from anywhere (IPv4)
2. all inbound on `tailscale0` (IPv4)
3. `OpenSSH` from anywhere (IPv6)
4. all inbound on `tailscale0` (IPv6)

The default IPv4 and IPv6 input policies were `DROP`. Public IPv4 TCP `22` was
independently observed open before mutation. Data ports were already private.

Repository/live hashes matched before mutation:

| Authority | SHA-256 |
|---|---|
| host and repo `60-rora-ipv6.yaml` | `1b59f647a09decba13b6e1229876ba39b74e187230c56ed0d138d80ca0c7e582` |
| host and repo `docker-compose.rora-ipv6.yml` | `f5c5b46c1f49d200d7452f8f3424e6740053988afe489aaeba864fab1a333156` |
| host and repo `docker-compose.rora-bindings.yml` | `f3c660d38b6bf9922cdd186cf725258fa418ab6ec908a646aa074eea76042f15` |

## Public SSH Closure

Before changing UFW, the complete UFW rules and the IPv4/IPv6 iptables state
were saved on the VPS at:

`/root/rora-firewall-before-public-ssh-closure-20260901T0545Z/`

Saved files:

- `user.rules`
- `user6.rules`
- `ufw`
- `iptables-save.txt`
- `ip6tables-save.txt`

A public SSH session was held open as the rollback path. The exact mutation was:

```bash
sudo ufw --force delete allow OpenSSH
```

UFW confirmed `Rule deleted` and `Rule deleted (v6)`. Final UFW state contains
only the IPv4 and IPv6 `tailscale0` allows. The public interfaces fall through
to the default inbound `DROP` policy.

The persistent closure marker is live at:

`/etc/rora/public-ssh-closed` (`0644`, `root:root`)

Rollback, from OVH console/rescue or an already-open administration session:

```bash
sudo ufw allow OpenSSH
sudo rm /etc/rora/public-ssh-closed
sudo ufw status numbered verbose
```

The rollback was not needed.

## Tailnet Administration Proof

The executing WSL shell is the tagged old data node and is not authorized to
reach the candidate. The authorized Windows identity on the same machine was
used instead, so the proof originated as `rora-server` (`100.70.158.44`), an
explicitly permitted operator device.

Before closure, Windows Tailscale SSH to `ubuntu@rora-data-vps` returned:

- user `ubuntu`
- host `vps-b16b28cb`
- Tailnet address `100.115.119.16`

After the public UFW rule was removed, a fresh Tailscale SSH session returned
the same values. A separate fresh public IPv4 SSH attempt timed out with exit
255. The rollback connection was released only after these checks and the
health checks below passed.

## Host IPv6 Decision

The OVH global IPv6 allocation is retained unchanged:

- `2604:2dc0:222::114f/128`
- default route via `2604:2dc0:222::1`
- `/etc/netplan/60-rora-ipv6.yaml` retained (`0600`, `root:root`)

The database-only Docker IPv6 egress network is also retained:

- network `supabase_rora-ipv6-egress`
- ULA `fd00:d0c:5aba::/64`
- `supabase-db` address `fd00:d0c:5aba::2/64`
- container default route via `fd00:d0c:5aba::1` on `eth1`
- NAT66 configuration unchanged

This is outbound capability, not inbound Rora data publication.

## Tailnet IPv4 Transport Contract

The supported internal transport contract is now documented in
`docs/runbooks/vps-private-administration.md`:

```text
Railway bridge
  -> Tailscale MagicDNS
  -> Tailnet IPv4 100.115.119.16
  -> Gateway TCP 8000 / Supavisor transaction TCP 6543
```

Tailnet IPv6 publication for `8000`/`6543` is not required. Host global IPv6
remains enabled for outbound connectivity. No direct-bind, Serve, MTU, Docker
IPv6, or database setting was changed.

## Railway Service Inventory

Project: `reasonable-integrity` (`694d97d3-76cc-4fac-a1e0-1c376221b722`)
Environment: `production` (`85b92c97-449a-42ec-9919-0be2d81e43b8`)

All state below was read live through the existing project-scoped credential.
`domain=none` means no Railway-provided or custom public domain.

| Service | ID | Purpose | Deployment | Domain | Tailnet identity/tag | Decision and reason |
|---|---|---|---|---|---|---|
| `rora` | `6c69ae7e-7a42-40a1-9cf7-45936d7e298c` | production backend | SUCCESS | Railway + `api.rorasocial.com` | none | KEEP; production application |
| `Redis` | `7ed61081-a7d9-4ab4-bf4c-880285068281` | Railway-local Redis | SUCCESS | none | none | KEEP; production dependency |
| `adorable-analysis` | `93baea88-56c5-4451-b0dd-e87c3256c05a` | embed worker | SLEEPING | Railway domain | none | KEEP; existing worker |
| `builder` | `86116cb2-35ff-4192-a6cc-d988384dd828` | aesthetic builder | CRASHED | none | none | KEEP; existing service, unrelated state |
| `scrapper` | `20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38` | licensed-asset worker | SUCCESS | none | none | KEEP; existing worker |
| `verse rec worker` | `26a2ef99-1d85-41e3-abd9-410055bc19cc` | recommendation worker | SUCCESS | none | none | KEEP; existing worker |
| `function-bun` | `8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496` | existing function service | SLEEPING | Railway domain | none | KEEP; unrelated existing service |
| `rora-tail-gateway` | `6d403f48-740f-43b0-a4ac-68fc5a8bde28` | production gateway bridge | SUCCESS | none | `rora-rail-gateway-3`, `tag:rora-backend-egress` | KEEP; target remains old `rora-data:8000` |
| `rora-tail-pg` | `6215a07a-009c-43d1-b433-46413f67cb18` | production PG bridge | SUCCESS | none | `rora-rail-pg-3`, `tag:rora-backend-egress` | KEEP; target remains old `rora-data:6543` |
| `rora-vps-probe` | `058dd736-43b3-4a71-8a5f-bb3b22e42637` | candidate benchmark/integration vantage | SUCCESS, idle sleep command | none | none | DELETE; certification-only |
| `rora-tail-gateway-vps` | `c668f951-53e2-4f1c-a938-809712012dec` | candidate gateway bridge | SUCCESS | none | `rora-rail-gateway-vps-6`, `tag:rora-backend-candidate-egress` | DELETE; certification-only |
| `rora-tail-pg-vps` | `1f8fcf24-1f75-4d16-8a45-166536801d11` | candidate PG bridge | SUCCESS | none | `rora-rail-pg-vps-4`, `tag:rora-backend-candidate-egress` | DELETE; certification-only |
| `rora-tail-probe` | `011c2173-e1f3-4014-a029-d6d30f0ef0b4` | older decommissioned diagnostic | SUCCESS | none | none | AUDIT MISMATCH / DEFER; outside named three, prior deletion action remains |

Deletion preconditions for the named three were proved:

- all three are certification-only;
- none has a public domain;
- no non-candidate Railway service variable references any candidate service
  name or internal hostname;
- only `rora-vps-probe` references the two candidate bridge hostnames;
- the probe start command is idle (`echo probe idle; sleep 86400`);
- no active certification job was found.

## Candidate Railway Service Cleanup

Deletion was attempted in the safest order, probe first:

```text
rora-vps-probe
058dd736-43b3-4a71-8a5f-bb3b22e42637
serviceDelete -> Not Authorized
```

The existing credential is project-scoped. The already-installed Railway CLI
reports `Unauthorized. Please login with railway login`, so there is no separate
authenticated account session to use. No broader token was created.

Minimal owner-level UI action:

1. Open Railway project `reasonable-integrity` and environment `production`.
2. Open each service below, select **Settings**, then its **Delete Service** /
   danger action, and confirm the displayed service name.
3. Delete the probe first, then the two bridges:

| Order | Service | Exact ID | Why safe |
|---|---|---|---|
| 1 | `rora-vps-probe` | `058dd736-43b3-4a71-8a5f-bb3b22e42637` | idle certification-only probe; no public domain; only candidate references |
| 2 | `rora-tail-gateway-vps` | `c668f951-53e2-4f1c-a938-809712012dec` | candidate-only bridge to VPS `:8000`; production uses a different bridge and target |
| 3 | `rora-tail-pg-vps` | `1f8fcf24-1f75-4d16-8a45-166536801d11` | candidate-only bridge to VPS `:6543`; production uses a different bridge and target |

Optional same-pass audit cleanup: delete the previously decommissioned
`rora-tail-probe` (`011c2173-e1f3-4014-a029-d6d30f0ef0b4`) after confirming the
name. It has no public domain, no Tailnet identity, and only the
`DECOMMISSIONED` custom variable. This fourth item is not one of this brief's
three candidate services.

No production Railway service was edited, redeployed, stopped, or deleted.

## Tailnet Ephemeral Node Cleanup

No stale candidate nodes were present. The two candidate bridge identities were
online because Railway deletion was blocked:

| Node | Tag | State | Decision |
|---|---|---|---|
| `rora-rail-gateway-vps-6` | `tag:rora-backend-candidate-egress` | online | retain until service deletion |
| `rora-rail-pg-vps-4` | `tag:rora-backend-candidate-egress` | online | retain until service deletion |

Removing either online identity would only force its still-running Railway
container to reauthenticate and create another numbered node. No Tailnet device
was deleted. After the owner deletes the Railway services, these ephemeral nodes
should be allowed to disappear naturally; remove them manually only if they are
clearly offline and persist beyond normal ephemeral cleanup.

Protected devices verified online and untouched:

- `rora-data-vps` — `tag:rora-data-candidate`
- `rora-data` — `tag:rora-data-host`
- `rora-rail-gateway-3` — `tag:rora-backend-egress`
- `rora-rail-pg-3` — `tag:rora-backend-egress`
- operator/dev devices

## Tailnet Policy Cleanup

No policy mutation was appropriate while candidate services and their nodes are
still active. Retained unchanged:

- `tag:rora-data-candidate`
- `tag:rora-backend-candidate-egress`
- candidate egress grants to only TCP `8000` and `6543`
- the production-egress denial against the candidate
- candidate denials against old data host, TCP `5432`, SSH, and DNS
- operator Tailscale SSH rule

Live policy and repository authority had the same relevant four tag owners,
eight grants, two SSH rules, and six policy tests. The live policy validated at
HTTP 200. The repository HuJSON was independently submitted to the Tailscale
validation endpoint and also returned HTTP 200. No live/repository drift was
introduced.

## Recon Instrumentation Status

Production bridge variables were inspected live:

| Service | `RORA_BRIDGE_RECON` | MTU | Target |
|---|---|---|---|
| `rora-tail-gateway` | absent | artifact default `1100` | `rora-data...:8000` |
| `rora-tail-pg` | absent | artifact default `1100` | `rora-data...:6543` |

Candidate gateway still has `RORA_BRIDGE_RECON=1`; it remains only because the
service deletion is owner-blocked. It has no public domain. Removing the
variable would redeploy a service whose intended next action is deletion and
would create more ephemeral node churn, so it was not changed.

The gated Go diagnostics were retained. Production does not enable them.

## Repository / Live-State Reconciliation

Files changed by this pass:

- `infra/vps/bootstrap-host.sh`
  - added `/etc/rora/public-ssh-closed` awareness;
  - a UFW-reset/bootstrap rerun now preserves private-only SSH when the marker
    exists;
  - corrected the firewall comment to the certified direct Tailnet IPv4 path.
- `docs/runbooks/vps-private-administration.md`
  - documented private administration, public-SSH closure/rollback, IPv4 data
    transport, Serve-off posture, and IPv6 decisions.
- `docs/reports/infrastructure/post-certification-cleanup-report.md`
  - this report.

Live durable state created:

- `/etc/rora/public-ssh-closed` (`0644`, `root:root`)
- firewall rollback snapshot under `/root/...0545Z/`

`bash -n infra/vps/bootstrap-host.sh` passed. Existing unrelated working-tree
changes were not staged, reverted, or modified.

## Final Listener Matrix

| Address / port | Final state | Evidence |
|---|---|---|
| `127.0.0.1:8000` | LISTEN | Docker proxy |
| `100.115.119.16:8000` | LISTEN | Docker proxy; Windows Tailnet TCP test true |
| `127.0.0.1:6543` | LISTEN | Docker proxy |
| `100.115.119.16:6543` | LISTEN | Docker proxy; Windows Tailnet TCP test true |
| host `:5432` | ABSENT | no host listener; internal container port only |
| host/public `:5000` | ABSENT | storage container-internal only |
| global IPv6 `:8000/:6543` | ABSENT | no listener on `2604:...:114f` |
| Tailnet IPv6 `:8000/:6543` | ABSENT by design | unsupported/not required |
| `0.0.0.0:22`, `[::]:22` | sshd still LISTEN | public interfaces blocked by UFW; Tailnet administration preserved |
| Tailscale Serve | ABSENT | `No serve config` |
| Funnel | OFF | `No serve config` |

## Final Public Exposure Matrix

| Port | IPv4 external result | IPv6 result / method | Verdict |
|---|---|---|---|
| TCP `22` | timeout / BLOCKED | external IPv6 checker timed out; no UFW public allow | BLOCKED |
| TCP/UDP `53` | TCP BLOCKED | no global listener; UFW default drop covers both protocols | BLOCKED |
| TCP `5000` | BLOCKED | no global listener; UFW default drop | BLOCKED |
| TCP `5432` | BLOCKED | no host/global listener | BLOCKED |
| TCP `6543` | BLOCKED | Tailnet IPv4 listener only; no global listener | BLOCKED |
| TCP `8000` | BLOCKED | Tailnet IPv4 listener only; no global listener | BLOCKED |

IPv4 was tested from outside OVH with a fresh TCP attempt to every listed port.
For IPv6, an external Check-Host node (`ir3`) timed out on `:22`; several other
selected nodes could not resolve the temporary AAAA helper name, so they were
not counted as evidence. The definitive IPv6 evidence is the live UFW6 state:
default input drop, no `OpenSSH (v6)` rule, only the `tailscale0` allow, and no
global-address data listeners.

## VPS Health

Final health evidence:

| Check | Result |
|---|---|
| Tailscale | active, online, correct name/tag/IP |
| Docker | active |
| `rora-data-plane.service` | active |
| Containers | 12 up / 0 unhealthy |
| CoreDNS | `data.rorasocial.com A` -> `100.115.119.16` |
| Gateway/API | authenticated `/auth/v1/health` -> HTTP 200 |
| PostgreSQL | local `select 1` -> `1` |
| Storage | authenticated read of an existing `storage.objects` row -> HTTP 200 |
| Serve | no configuration |
| Funnel | off |
| Host global IPv6 | present with correct default route |
| DB-only IPv6 | ULA and default route present in `supabase-db` |

No fixture, row, object, bucket, database setting, or container was created or
changed for these checks. Storage used an existing object and discarded the
response body.

## Production Preservation

- Production `SUPABASE_URL` still points to managed `*.supabase.co`, not a
  Railway candidate bridge.
- Production `DATABASE_URL` still points to the managed Supabase pooler, not a
  Railway candidate bridge.
- Production gateway deployment remained SUCCESS at
  `2026-08-31T16:56:59.456Z` with the old-host target.
- Production PG deployment remained SUCCESS at
  `2026-08-31T16:57:00.846Z` with the old-host target.
- No production service variable references a candidate service.
- Production bridges have no recon variable.
- `TS_DEBUG_MTU=1100` behavior remains embedded in the bridge artifact; no MTU
  variable or code was changed.
- `rora-data-vps` remains `tag:rora-data-candidate`.
- Old WSL `rora-data` remains `tag:rora-data-host` and online.
- Managed Supabase was not contacted for mutation and remains primary.
- Vercel and Cloudflare were not touched.

## Remaining Work

Operator action required now:

- Delete the three exact Railway candidate services listed in the required
  order above using an owner-authorized Railway UI session.
- Optionally remove the older decommissioned `rora-tail-probe` in the same pass.
- After deletion, allow the two active candidate egress Tailnet identities to
  expire naturally. Recheck before manually deleting any node.
- Only after no live node uses `tag:rora-backend-candidate-egress`, a future
  narrow pass may remove the unused candidate-egress grants/tests/tag owner. It
  is safer to leave them while the services remain active.

Program milestone after that action:

1. Wait for Cloudflare nameserver activation.
2. Give Opus the separate CDN/cache brief.
3. Later perform the explicitly authorized managed-Supabase-to-VPS cutover.

This pass does not begin any of those milestones.

## Verdict

**GREEN under the brief's credential-blocked deletion exception.** Public SSH is
closed on both address families, private administration works, the direct IPv4
fast path is intact, the global/DB IPv6 egress design is intact, public data
ports are blocked, VPS health is green, and production authority is unchanged.

The only incomplete physical cleanup is deletion of three Railway services.
That is **deferred**, not falsely reported fixed: the existing project token
returned `Not Authorized`, the CLI has no account session, and exact minimal
owner actions are supplied.

## Evidence Index

| Evidence | Location / command result |
|---|---|
| Cleanup brief | `docs/parking2.md` |
| Certified direct-bind authority | `docs/reports/infrastructure/vps-direct-tailnet-bind-certification.md` |
| Tailnet policy authority | `infra/tailnet/policy.hujson`; repo validation HTTP 200 |
| Direct binds | `infra/supabase-bindings/docker-compose.rora-bindings.yml`; matching host SHA-256 |
| DB-only IPv6 | `infra/supabase-bindings/docker-compose.rora-ipv6.yml`; matching host SHA-256 |
| Host IPv6 | `infra/vps/60-rora-ipv6.yaml`; matching host SHA-256 |
| Firewall bootstrap guard | `infra/vps/bootstrap-host.sh`; `bash -n` pass |
| Admin/firewall runbook | `docs/runbooks/vps-private-administration.md` |
| Live closure marker | VPS `/etc/rora/public-ssh-closed` |
| Firewall rollback state | VPS `/root/rora-firewall-before-public-ssh-closure-20260901T0545Z/` |
| Private SSH proof | Windows `rora-server` -> Tailscale SSH -> `rora-data-vps` before/after |
| Public IPv4 proof | all six tested TCP ports reported BLOCKED |
| Public IPv6 SSH spot-check | Check-Host request `4992bb7ak745`, `ir3` timeout |
| Railway deletion denial | `serviceDelete(058dd736-...)` -> `Not Authorized` |
| Production preservation | live Railway deployments/variables; no candidate references |
| Tailnet node state | live Tailscale device API at final verification |
| Functional health | Gateway 200, PG `1`, Storage 200, CoreDNS answer, 12/0 containers |
