# Release 2.2.5 — R225-CI-1 diagnosis and owner-input stop

PLATFORM-SWEEP r3; server-address-review `server-mw1qjclb-rjis4`.
Reviewed product source: `1411632c32059fc8865cc54895d19303249fed7a`.
Input review: #1969, `c69e8538-7278-4ff8-a97c-30c59e4beaa0`, report/evidence
commit `1b7049fd3322054f2bb067e9d8a0791e33898e6f`.
This report's checkpoint is the commit containing it, recorded in the handoff.

## Outcome

**R225-CI-1 remains unresolved.** The three required hosted workflows have ten
failed required jobs, all with zero recorded steps. A separate, configured
schema gate is skipped. Fresh reads confirm the iMac's observation. No product
failure or account/billing cause is established; the cause is **UNKNOWN**.
The existing release gate correctly refuses this source. It is not weakened.

The iMac accepted all reviewed source and fixture facets in #1969 and found no
confirmed product defect. Its verdict is changes-required solely for hosted CI.
Those accepted facets carry unchanged. No runtime, test, migration, workflow,
legal-binding, client or native file is changed in this checkpoint. The older
coordinator-note wording “2.2.4 / server/platform-sweep-22” does not replace the
validated 2.2.5 input or authorize work in another checkout; all work stays in
the dispatched managed `server/platform-sweep-22-r` tree.

## Fresh read-only evidence

Start check: context/directives/AGENTS and batch Part1 read; clean exact source;
source and review commits fetched; all five supplied review artifact hashes
match. Push dry-run succeeds. Grouped1962–1969 read together; #1964 is delivered,
not an owed handoff. Android1962 keeps the same two already-applied freeze GETs
and explicitly requests no intermediate binding fold. It adds no server defect.

The documented private release credential at
`~/.config/rora-release/github-token` was read at use only for GitHub GETs.
Its mode is0600. No credential value was printed/copied; backend `.env` was
neither read nor used. `read-ci.mjs` persists only selected Actions/check fields
and read statuses. It has no mutation or rerun request. Fresh results:

| Workflow / exact-source run | Required jobs | Result |
| --- | --- | --- |
| [Rora Baseline Checks,41782807029](https://github.com/iamnaym0ri/rora/actions/runs/41782807029) | Backend Syntax Gate; Frontend Lint And Build; Admin Control Plane; Protected Data Codec | Four failures, zero steps each; Public Schema Exposure Gate separately skipped |
| [Rora Backend Suites,41782806933](https://github.com/iamnaym0ri/rora/actions/runs/41782806933) | Legal Artifact Integrity; Backend Vitest; Security Node Suites; Embed Worker Proofs | Four failures, zero steps each |
| [Secret Scan,41782807080](https://github.com/iamnaym0ri/rora/actions/runs/41782807080) | History Secret Scan; Tracked Source Secret Guardrail | Two failures, zero steps each |

All runs are attempt1, completed/failure, push events on exact1411632c. REST
Actions run/job reads succeed. REST commit check-runs returns403 with this
read-only credential. The GitHub connector can read those eleven check records:
ten failures each advertise two annotations, but title/summary/text are null.
The connector rejects the annotation endpoint as unsupported (HTTP400). The
owner-visible annotation text therefore remains unavailable here. The iMac's
previous BlobNotFound log result is carried, not repeated as a fresh log read.

The real `evaluateCi` function was evaluated against the fresh run/job snapshot:
`ok=false`, three failed workflows and ten failed required jobs. This is current
evidence of gate refusal, not another passing hosted run or a new product test.
`ci-exact-head.json`, `connector-checks.json`, `annotation-access.json` and
`gate-evaluation.json` retain the exact source, URLs, IDs and access limits.

## Rerun gate and exact action needed

Before any rerun, `check_go` was called with `github-actions-rerun`. It returned:

> action "github-actions-rerun" is not in task server-address-review.allowed_side_effects ["backend-dependency-update","admin-portal-build"]

`rerun-gate.json` records GO=false. No workflow rerun, dispatch, alternate action
name, direct REST POST or setting change followed. There is no evidence-backed
source repair to perform. Repeating local tests cannot satisfy hosted execution.

**Owner input is needed:** open one of the linked failed runs and inspect its
annotations; resolve the stated execution cause, then rerun the three existing
required workflows on1411632c. Do not assume billing is the cause. The owner can
instead provide the annotation text first if a decision is needed; never send a
credential value. When execution is restored and the runs are available, use:

`admin retry server server-mw1qjclb-rjis4`

**Coordinator follow-up:** if the agent is to rerun workflows itself on retry,
add an explicit CI-rerun capability to the task's allowed side effects first.
Otherwise the owner performs the reruns. Do not relabel the rerun as a dependency
update or portal build. This is an owner-input stop for an unfinished review
correction, not a source-ready claim and not a production grant.

## Preserved verification and register state

CARRIED by exact input/source identity: server whole Vitest4,609/4,609,
disposable PostgreSQL110/110; iMac independent final per-file1,187/1,187 in46
files,5/5 Node stage checks,7/7 worker proof files; accepted source boundaries,
migration/rollback review,357bindings and portal105hashes. These are not rerun
or promoted into hosted success. No local suites are repeated for a docs-only
checkpoint. Source/hash/gate checks for this checkpoint are in `checks.txt`.

PS-SEC-CI-102 gains this evidence but stays fixed-unverified. PS-SEC-CI-021/055
and other register states carry. R225-CI-1 is a review requirement, not a new
duplicate product finding. PS-3.01/3.11/3.25 remain in_progress. No issue is
marked fixed, verified, done or owner-accepted by this diagnosis.

Final client bindings, combined CI/build,31–37 grant/catalog/D-066, www200JSON,
C-PRIV/provider/portal/live checks, phone parity, legal/store/seal remain separate
gates. E2EE stays OFF. No call expansion, secret grant or production action.

MAIN UI TOUCHED:none. SWEEP-SOCIAL ledger delta:0, no reversal. Skills used:none
applicable; GitHub connector used read-only. No phone/install/build/deploy,
production SQL/read/write, environment change or user email. Preserved media,
closed recovery evidence, guards and legal activation remain unchanged.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/server/context.md` at this
checkpoint. Next review is only actual changes plus successful exact-source CI.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-ci-review.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-ci-review/
