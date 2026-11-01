# Round 2 server review: changes required

Review of **fa6070fd54abb53035a4897f15cab73fd41d68a0**, server-source #1163,
against **240c52d2cf85d59462956ccfa03bd1d5293dc70a**. Task
`imac-review-server`, execution `imac-mvtvluaf-r0tvm`, PLATFORM-SWEEP revision 2.
The exact source and four supplied artifact hashes were fetched and checked.
This is a source/fixture/disposable-DB review, with no production or phone actions.

**Verdict: changes-required.** PS-SAFE-API-011 has two executable coverage gaps
and a committed-operation regression. The accepted portions below carry into
the next delta review. The independent L1 pass on exact `656d99b1` remains #1162
(carrying #1103); this verdict does not revoke it or authorize a release.

## Required corrections

### 011-A — screen the actual forwarded text and staged Look Into text (P0)

Canonical register ID: **PS-SAFE-API-011**, supersedes R-015. Criterion: Apple
1.2 pinned 28 Oct 2026; ASVS 5.0.0 L2; owner Part 4 pre-delivery text filtering.

At `backend-logic/roraArch/mainController.js:1445`, forwarding screens `body`.
However, `roraArch/schemas/mainMessageMutationSchema.js:17` accepts only source
and destination identifiers and rejects an added `body`. The gate therefore
always sees no text. `roraArch/services/messagingService.js:1209` then copies
`source.body` into the new message, with moderation occurring after the insert.

**Fixture reproduction:** a visible, authorized synthetic source containing
only the operator canary passes the exact registered gate and the actual
forwarding service returns 201. The mocked write contains the canary and
`held=false`. This is a pre-existing text row being forwarded, not a forbidden
new account or real production message.

Also, `mainController.js:1692` mounts
`POST /messages/look-into/operations/:operationId/send` without the new gate.
`roraArch/services/stagedLookIntoMessage.js:97` seals the request text and calls
`commit_staged_verse_dm_v1` before the asynchronous moderation hook at line 108.
This route is absent from the purported complete 29-route inventory.

**Fixture reproduction:** the real registered staged route and service commit
the canary in the mocked RPC, return a committed receipt, and only then call
the moderation double. The fixture supplies attachment metadata only; it does
not read/upload media bytes. Its existing media hold is not the new synchronous
text refusal. No actual delivery claim is made from this mock.

**Change:** screen the authorized source text in forwarding before a new write;
screen staged Look Into text before a new commit. Expand behavioral coverage
to these paths. Preserve authorization, media admission and receipt recovery.
Use canaries only. Gate-presence tests alone cannot detect the forward-field
mismatch.

### 011-B — resolve committed operations before issuing a new refusal (P1)

Canonical register ID: **PS-SAFE-API-011**. Criterion: owner reliable-action
contract (same ID/payload, status-first recovery) and truthful outcomes.

The new `screenTextBeforeWrite` middleware on `mainController.js:1443-1444`
runs before `messagingService.js:924` reads the existing operation receipt.
After a term-list change or deploying the first filter, a retry of a previously
committed message can now receive `422 content_refused`. The new client
contract says that response means nothing was stored and to keep the draft.
The same problem applies to screening errors returning 503 before receipt
resolution, and the placement must be checked on the other reliable routes.

**Fixture reproduction:** with an existing same-ID synthetic receipt, the
actual messaging service returns its existing success (201) and makes zero
new inserts. The new route gate instead returns 422 without reaching that
service. The receipt remains committed. This demonstrates incorrect outcome
reporting, not a duplicate insert in this fixture.

**Change:** preserve current-authority checks and existing committed/conflict/
expired outcomes before screening new writes. An uncommitted request must
still fail closed. Add replay-after-policy-change and screening-unavailable
tests at the complete route/service boundary, including Main staged sends,
Channel Hub and native discussions as applicable. Do not return stored text
without its existing visibility checks.

### Register correction — unfinished implementation stays open

**PS-SAFE-API-011 and PS-SAFE-API-012 remain open P0s**, with accepted partial
implementation listed separately. `fixed-unverified` should not describe a
whole finding that still needs product implementation.

The source itself says 011 ships only a nonsense canary, no maintained language
lists, no hold path, and no settings-persona/identity fail-closed completion.
For 012, copy removal by hash and failed-alert recovery are still to come.
Those are acknowledged scope limits, not new discoveries or demands to redo
working code in this correction. Amend the proposed states and handoff so
release reconciliation cannot mistake these for verification-only work.

## Additional observations for the same fix round

- **011-C (P2, source + fixture):** `textScreening.js:51` defaults a missing term
  ID to the normalized term itself. `textScreeningGate.js:52` logs `matched`
  values. A supported no-ID term therefore becomes raw matched text in the
  log despite the documented IDs-only promise. The shipped canary has an ID,
  so this is not a claim of current production leakage. Require a distinct
  opaque ID or derive a non-content identifier; prove no-ID inputs cannot
  place text in logs when the curated lists are added. The fourth reviewer
  reproduction confirms the current fallback with a nonsense canary.
- **012-A (P2, source only):** `TakedownRequestsScreen.jsx:30-38,69-70` renders
  the server's `remainingMs` and `overdue` snapshot. There is no timer or
  refresh control, and loads occur on mount, filter change or a decision.
  An open page therefore does not advance its countdown or show newly received
  notices. Derive the displayed clock from immutable `dueAt` and current time;
  provide bounded refresh or a visible refresh control. The database deadline
  remains correct. No rendered-browser verification is claimed here.

## Accepted evidence that carries

**008 root-only deletion review:** source trace and independent fixtures cover
active-root authority, action-bound intents, task/subject binding, stale hashes,
bounded SQL batches, partial-apply counts, attestation requirements and audit
ordering. Migration 05 uses the existing record-review writer and preserves
the purge/child-safety gates. Its rollback removes only the three new functions,
preserving the decisions and tasks. **15/15 fixtures, 11/11 disposable-DB checks**
pass. Proposed state remains fixed-unverified, not live verified. The reported
inherited substring/nonconvergence limit is carried, not silently closed;
requests 3/4, O-16 completion, portal rendering and live catalog checks remain.

**012 intake and record:** the strict anonymous schema, receipt replay/conflict,
lookup/status privacy, address rate limit, minimized alert payload, admin
authority and audit path pass **10/10 fixtures**. Migration 06's database-fixed
48-hour clock, immutable receipt, constraints, uniqueness, grants and populated-
table rollback refusal pass **7/7 disposable-DB checks**, including a read as
`service_role` with BYPASSRLS and refusal of anon/authenticated reads and runtime
DELETE. This accepts the intake/record subset, not complete takedown handling.
No notice, email or moderation action was sent outside fixtures.

**011 implemented subset:** **40/40 supplied fixtures** pass, including the
listed 29 gates. These establish presence and the listed fields, not complete
path coverage; 011-A demonstrates that limitation. Existing attachment route
regressions add **41/41** passing tests. Total focused candidate fixtures:
**106/106**.

**Legal bindings:** all 11 changed hashes match exact blobs: four backend blobs
at fa6070fd and seven client blobs at fetched
`5a839678b814c1d3309162d751796ebdb54ab59a`. All other release fields are unchanged,
including `activationAllowed=false`. This is hash verification, not a fresh
whole-repository legal checker pass or acceptance of the client behavior.

**Migration proposals:** all four SQL/rollback hashes match the report.
Sensitivity, prerequisites, catalog/runtime reads and data-preserving rollback
are documented. Migration 06's legal notice retention semantics should be
labelled sensitive under the repo rule; the owner's A3 approval already covers
that class, so no new permission is requested. Neither migration was applied
to production by this reviewer.

## Verification method and limits

Candidate files were extracted from the fetched source into an isolated
snapshot under `.b6-builds/platform-sweep-review-fa6070fd/source`. No environment
file or forbidden parking file was opened. Only existing local dependencies
were reused, with loopback Supabase configuration and a synthetic key for
module initialization. Test doubles prevent provider/database actions.

The exact candidate SQL proofs ran through the included adapter using local
disposable **PostgreSQL 18.4**. The server's supplied proof is PostgreSQL 17;
this independent run is explicitly a different version. Both databases were
stopped and removed. No Docker, production database or host service was used.
The four reviewer assertions confirm defects; their passing result is not a
product acceptance result. Initial harness setup errors and their corrections
are recorded in `verification-results.json`.

No build, install, live probe, whole-suite rerun, portal login or browser pass
was performed. The previously reported seven inherited whole-suite failures
are not independently reclassified. The next review should cover only the
corrections above and touched surfaces, carrying the accepted evidence.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: zero; account 28, installed
build, drafts and pending work untouched. Skills used: none (repository review
and isolated test tools only). No owner action is required for these fixes.

Reports and evidence:

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-fa6070fd.md

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-fa6070fd/

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
