Rora Parallel Workflow — Integration Map

This is the coordination contract for the current parallel program.

LANE 1 — OPUS
Final hardening
    |
    +--> Tailscale Serve / listener finalization
    +--> :5432 final posture
    +--> DNS grant minimization
    +--> bridge health / HA
    +--> auth / secret guardrails
    +--> boot / restart / reboot
    +--> portproxy retirement
    +--> test normalization
    +--> observability
    |
    v
HARDENING-FILE-MANIFEST
FINAL-HARDENING-REPORT


LANE 2 — CODEX
Archive + repo cleanup + standby preparation
    |
    +--> archive >7-day reports/evidence
    +--> working-tree classification
    +--> secret scan
    +--> commit plan
    +--> logical replication feasibility
    +--> replication table manifest
    +--> sequence/promotion tooling
    +--> Storage sync dry-run tooling
    +--> schema drift checker
    +--> standby status tooling
    +--> failover inputs
    |
    v
CODEX-PREP-REPORT
STANDBY ACTIVATION PACKAGE


                 SNAP-TOGETHER GATE
                        |
                        | requires:
                        | Opus GREEN
                        | Codex GREEN-PREPARED
                        | hardening file manifest
                        | no replication blockers
                        | secret scan clean
                        v
               WARM-STANDBY ACTIVATION
                        |
                        v
             WARM-STANDBY-ACTIVATION-REPORT
                        |
                        v
              PHASE 4 — NEW CLAUDE INSTANCE
              Failover / Recovery Certification
                        |
                        +--> development fallback drill
                        +--> production promotion drill
                        +--> sequence reseed proof
                        +--> Storage freshness proof
                        +--> atomic multi-runtime failover
                        +--> failback/reconciliation drill
                        +--> RPO/RTO measurement
                        |
                        v
              DISASTER-RECOVERY CERTIFIED
                        |
                        v
              FINAL REPOSITORY RECONCILIATION
                        |
                        v
                 DELIBERATE COMMIT / PUSH
                        |
                        v
                  PRODUCTION TESTING

File Ownership During Parallel Work

Opus

infra/rora-tail-bridge/
infra/tailnet/ active hardening files
infra/private-dns/
infra/supabase-bindings/
live Railway bridge configuration
Windows/WSL startup and systemd
hardening/topology test edits

Codex

docs/archive/
/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/reports/repository-cleanup/
docs/runbooks/standby/
infra/standby/
scripts/standby/
tools/standby/

Git Safety

While both lanes run, neither lane may:

git commit
git push
git reset
git clean
git stash
git rebase
broad checkout/revert

Codex must not stage while Opus is mutating the working tree.

Cross-Lane Changes

If one lane needs a file owned by the other:

do not edit it
record the requested change
record why
record the expected patch/behavior
let the owner apply it

Opus request file:

docs/reports/infrastructure/HARDENING-CROSS-LANE-REQUESTS.md

Codex should record equivalent blockers/requests in its cleanup/standby report.

Snap-Together Rule

Live infrastructure wins only when it is represented reproducibly in the repository.

Repository cleanup wins only when it does not erase or overwrite newer live hardening.

At the gate:

1. consume HARDENING-FILE-MANIFEST
2. compare live/deployed files to working tree
3. resolve duplicates intentionally
4. rerun secret scan
5. rerun hardening tests
6. rerun standby preflight
7. only then activate replication

No agent is allowed to make the tree clean by deleting unexplained work.

Production Authority Throughout

Managed Supabase = PRIMARY
rora-data        = STANDBY candidate

No current lane performs a production cutover.