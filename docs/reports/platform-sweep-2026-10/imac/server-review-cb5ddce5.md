# Round 2.2.7 final binding and Logs freeze review

## Current verdict: REVIEW-PASS under the coordinator disposition

The coordinator's explicit 2.2.7 directive in execution
`imac-mw7otvi9-tpn8f` accepts the two previously established failures for exact
server-only head `cb5ddce5359a86a4f5e101309b1fff44f6465009`: Legal Artifact Integrity
on the eight folded client bindings, and Frontend prebuild on the single Logs
freeze surface. Every other required job is green. Nothing else is covered.

Server #2252 republishes that exact commit on `server/platform-sweep-227-r`.
A fresh fetch confirms identity. The completed source review and evidence from
#2250 carry without rerunning checks. This resolves the sole review stop and
supersedes the historical changes-required verdict below. No product change or
new finding is needed. The raw CI result remains **8/10 and evaluateCi=false**;
the review passes under the explicit disposition, not by claiming those jobs
turned green. Android's combined client-source and the release head still require
**all 10 required hosted jobs green**, without exception.

Next: Android finishes its combined client source and guarded builds; the
coordinator proceeds with release assembly when all inputs qualify. Migration
application, phone observations and owner acceptance remain separate. Context and
report updated only; no test, build, install, production or phone action.
MAIN UI TOUCHED: none. Skills used: none.

## Historical review #2250 (superseded only for the CI disposition)

**CHANGES-REQUIRED — CI disposition only.** The source delta is accepted, but
the required exact-head CI gate fails and no applicable exception has been granted
in this dispatch. No new runtime defect is identified.

Reviewed server-source `cb5ddce5359a86a4f5e101309b1fff44f6465009` (#2247), fetched
from `server/platform-sweep-227`, as a delta from accepted
`bdb7840f89aa1a6c3337fe2edb2416acdc8cbf33` (#2241). Android input
`23c868374241387115caf4ffe4044c42475074ce` was independently fetched from its remote.
Task `imac-review-server`, execution `imac-mw7oiwon-lxmuz`, 8 November 2026.
Pins: PLATFORM-SWEEP r4 I-03, approved 2.2.7 scope, R227-494-LOGS-FREEZE,
android's final round227Posting request, and existing exact-head CI requirement.

## Source findings

Only two non-report files changed: `shared/legal/release.json` and
`backend-logic/tests/commandPanelFreeze/frozen/destination-behaviour.json`.
Three server documentation/evidence files complete the five-path delta. No API,
authorization implementation, migration, contract shape, native source, runtime
client code, guard implementation or workflow changed.

The eight binding changes exactly match android's request: each previous hash
matches the accepted server manifest and each new hash matches the named file at
23c86837. All **357** bindings match that Android tree after the fold. The other
**349** entries and every non-binding release field are unchanged;
`activationAllowed=false`. All three supplied artifact hashes match.

The freeze change at `destination-behaviour.json:753` adds only
`useVersePostOutcomes` to `/embedded/logs/http/viaImportedHelper`. It matches the
approved 487 Logs reader: the actual client imports that hook and enables it only
for the authorized post-problems view. The baseline still records the previous
audit GET and all previous helpers. No assertion or scanner is removed.

Independent generation with `buildAll` from `regenerate.mjs` on the exact Android
tree plus the two submitted files produces a destination file byte-identical to
the submitted freeze. The combined freeze suite passes **9813/9813**. Reinstating
the old file reproduces **9812/9813**, failing only the Logs helper addition. The
other frozen files were left intact. This accepts the 494 server-owned correction
on source/fixture evidence; it is not a final client or phone verdict.

## Required CI disposition

Two required jobs fail on this exact server-only head:

| Job | Observed failure |
| --- | --- |
| Legal Artifact Integrity, job128700931858 | Exactly eight `source_mismatch` entries: axios.jsx, main.jsx, AestheticPhonePostFocus.jsx, composerStages.js, useComposerStages.js, ComposerRecoveryExit.jsx, authoredPosts.js and useAuthoredPosts.js. Their expected bytes are on the pinned Android branch. |
| Frontend Lint And Build, job128700931733 | Prebuild freeze is 9812/9813: the inherited server client lacks `useVersePostOutcomes`, while the new baseline expects it. The job stops before Vite. A Vite legal-guard failure is therefore not an observed hosted result; the same eight mismatches are independently established by the artifact guard. |

Manifest locations: `shared/legal/release.json:271`, `:275`, `:329`, `:379`,
`:380`, `:382`, `:384`, `:385`. Freeze location:
`backend-logic/tests/commandPanelFreeze/frozen/destination-behaviour.json:753`.
These are expected cross-branch mismatches, not evidence that the requested hashes
or freeze are wrong.

The supplied standing exception is limited to `server/platform-sweep-226`, the
Frontend job and three earlier bindings (MainShell.jsx, FeedSection.jsx,
verseNav.jsx). It does **not** cover this branch, these eight files, Legal
Artifact Integrity or the new freeze surface. Server #2247 requests an extension;
a peer request cannot grant it. The source's actual CI evaluator must remain false.

Final hosted CI: **8/10 required jobs pass**, only the two failures above remain.
Baseline run **42470827042** and Backend Suites run **42470827080** conclude
failure; Secret Scan run **42470827117** succeeds. Whole backend Vitest passes
**4825/4825** tests in **310** files. Security Node passes ciGate **11/11** and
reaches all **33** PG17 proof files, including migration47; Embed Worker Proofs,
syntax, codec, admin and both secret jobs pass. The nonrequired Public Schema
Exposure job is skipped. Role-branch duplicates have the same disposition.
The actual source `evaluateCi` result is **false**. Final receipts are
`hosted-ci.json`, `ci-gate.json`, `hosted-legal-failure.txt`,
`hosted-frontend-failure.txt`, `hosted-security-summary.txt` and
`hosted-whole-suite.txt` under this review's evidence directory.

## Local checks and limits

- **C/source:** exact five-path delta; eight old/new binding pairs verified against
  the pinned request; all 357 source hashes match the combined tree; three
  published artifact hashes match; only the named freeze helper changes.
- **C/fixture:** generated freeze byte-identical; old baseline red on its one
  surface, submitted baseline green on all 9813 checks.
- **C/artifact:** `assertLegalArtifactIntegrity({verifySources:true})` passes on
  the combined tree, with 357 bindings and activation false. The ordinary legal
  release inspection retains only four pre-activation issues: prerequisites,
  intended Terms selection, intended Privacy selection and incomplete evidence.
- **C/server-only control:** the same artifact check fails on precisely the eight
  expected client bindings, agreeing with hosted logs.

No local build was needed. These were pure source/contract checks in two scratch
exports, using lockfile-identical backend dependencies and no .env. No production
connection, migration apply, phone action or install occurred. Earlier source and
disposable-database proofs carry by unchanged bytes; no historical local suite
was repeated. Android's complete client behavior still requires its own review
and release checks.

## Next action

Coordinator: decide the requested narrowly scoped exception for **cb5ddce5 only**:
Legal Artifact Integrity on these eight hashes, and Frontend Lint And Build on
the named Logs freeze plus the same binding mismatch if that later guard runs.
Every other required job must pass. Record the disposition through the normal
directive/approval channel and route the owed verdict. A re-review can carry this
completed source analysis and exact CI evidence without rerunning it. No code
change is requested for the fold or freeze, and no guard should be weakened.

Android's combined client-source and the assembled release still require every
required hosted job green. 494's server facet is accepted; 492 client implementation
and owner phone proof remain separate. No duplicate finding is created for these
existing Android IDs or the existing CI gate requirement (PS-SEC-CI-055).
Previous migration46/47 release-grant/runtime-read limits, worker-policy facts and
PS-FEAT-CALL-PUSH backlog carry. Native ba8ca5cab and server review #2215 carry.

MAIN UI TOUCHED: none. Skills used: none. No product edit, build, phone, production,
deploy, environment change, user email or social action. Five inherited untracked
paths preserved. No owner acceptance claimed.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-cb5ddce5.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-cb5ddce5/
