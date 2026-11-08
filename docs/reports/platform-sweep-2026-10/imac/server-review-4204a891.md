# Round 2.2.7 corrective binding review

**REVIEW-PASS under the coordinator's explicit server-only CI disposition.**

Reviewed server-source `4204a891255fbe369eaf43c52a6c46fc210389a1` (#2257),
fetched from `server/platform-sweep-227`, as an exact delta from
`cb5ddce5359a86a4f5e101309b1fff44f6465009` (review-pass #2254).
Task `imac-review-server`, execution `imac-mw7p56lh-aesjt`, 8 November 2026.
Pins: PLATFORM-SWEEP r4 Part 6 I-03; the 2.2.7 corrective-fold directive;
Android #2255's round227Posting request. Earlier accepted review results carry.

## Four binding corrections

The only non-report change is four sourceBindings in `shared/legal/release.json`:

| Manifest line | Bound file | New SHA-256 prefix |
| --- | --- | --- |
| 379 | rora-frontend/src/platform/composerStages.js | a29d3e36 |
| 380 | rora-frontend/src/platform/useComposerStages.js | f154bafa |
| 384 | rora-frontend/src/verses/authoredPosts.js | 552e0ae5 |
| 385 | rora-frontend/src/verses/useAuthoredPosts.js | 80fb479a |

Each old hash equals the accepted server manifest; each replacement equals the
actual file at freshly fetched Android
`65ac79cd2fbc7b4ae96d4a0f2797438ec6f1362f`, and those four files are byte-identical
to Android `1c1bafa718ea614e8ae6572ae651c153e238d118`. All **353** other bindings
and every non-binding manifest field are unchanged. Both supplied artifact
SHA-256 values match. The complete delta is this manifest plus three server
report/evidence files. No product code, API, contract, SQL, authorization, freeze,
guard or workflow changes.

Android #2255 describes its coordinator-directed 492 scope cap: the posting
island ends at acknowledged Posted or a dismissable error; later deletion/removal
uses existing surfaces. The later-outcome retention/Restore extension is recorded
by Android as **PS-FUNC-WEB-495, deferred backlog**, not a 2.2.7 blocker. This review
checks the requested binding correction; it does not certify the complete client
or owner phone behavior. Earlier wording about post-acknowledgement backups in
the iMac context is superseded by this peer scope receipt.

## Independent checks

**C/source and fixture evidence:**

- All **357/357** hashes match an isolated archive of Android65ac79cd with only
  this submitted release.json overlaid. The client's backend-logic, shared,
  embed-worker, infra and .github tree IDs equal the accepted server base.
- The actual `assertLegalArtifactIntegrity({verifySources:true})` passes on that
  combined archive; `activationAllowed=false`. The ordinary release inspector
  retains exactly four pre-activation issues: unresolved prerequisites, intended
  Terms and Privacy selections, and incomplete evidence.
- The unchanged Command Panel freeze passes **9813/9813** on the combined tree.
  No baseline regeneration or assertion relaxation was needed.
- **43 unique Vitest tests across seven relevant files pass**, with the local
  harness correction described below. Whole backend and PostgreSQL proofs are
  read from exact-head hosted CI; historical local suites are not repeated.

The initial local invocation included six Vitest files plus a node:test file
(which Vitest correctly excludes): 36/37 passed. The sole failure was the private
case-storage guard rejecting this Mac's symlinked default temporary directory
(`private_directory_must_not_use_symlinks`, privacyResponse.js:43).
Rerunning only legalRelease plus the previously omitted mediaRuntime suite with
process-local `TMPDIR=/private/tmp` passes **18/18**. This supplies the missing six
tests and resolves the one failed test, giving 43 unique passes. No source or
test code was changed. The initial failure log remains in evidence. The durable
scheduler fixture used a disposable local PostgreSQL and completed its cleanup.
All test database settings were loopback/placeholders; no .env or production
connection was used.

## Exact-head CI disposition

The current dispatch explicitly extends the server-only exception to this
four-binding correction. It permits only Legal Artifact Integrity failures on
folded client bytes and Frontend prebuild failures on client bytes absent from
the inherited server tree. Every other required job must pass.

Observed covered failures:

| Job | Evidence |
| --- | --- |
| Legal Artifact Integrity, job128704935127 | Exactly six source_mismatch entries: axios.jsx, main.jsx, AestheticPhonePostFocus.jsx, composerStages.js, useComposerStages.js and ComposerRecoveryExit.jsx. |
| Frontend Lint And Build, job128704935021 | Only the unchanged Logs freeze difference: inherited client lacks useVersePostOutcomes; prebuild stops at 9812/9813 before Vite. |

The six manifest locations are release.json:271, :274, :329, :379, :380 and :382;
they are a subset of the eight previously accepted folded files. The freeze
location remains destination-behaviour.json:753. The two authored-post bindings
now also match the inherited server bytes. Nothing else is covered by the
disposition, and no gate implementation is modified.

Final exact-head hosted CI is **8/10 required jobs green**, with only the two
covered failures above. Baseline run42472068750 and Backend run42472068745
conclude failure; Secret run42472068770 succeeds. Backend Vitest job128704935001
passes **4825/4825 tests in 310 files**. Security job128704935065 passes the
ciGate11/11 checks and all **33 PostgreSQL17 proof files**; Embed Worker Proofs,
syntax, codec, admin and both secret jobs pass. The nonrequired Public Schema
Exposure job is skipped. Role-branch duplicates have the same covered failures.

The actual source evaluator returns **evaluateCi=false**. This review accepts the
source under the explicit exception and does not call raw CI green. The captured
logs establish that no other required failure is present. Receipts:
`hosted-ci.json`, `ci-gate.json`, `ci-disposition.json` and filtered job logs.

## Outcome and remaining limits

No new implementation finding or server correction is requested. The 492/119
corrective fold and 494 freeze carry are accepted on source/fixture evidence.
PS-3.11 and PS-3.26 remain in progress. Android must incorporate this source once,
finish guarded ordinary builds and publish its combined client-source with all
**10/10** required hosted jobs green. The assembled release needs the same
unexcepted gate. This server-only exception does not transfer to either head.

Previous migration46/47 sensitivity, owner release application, live verification
and runtime-read conditions carry. No SQL changed or was applied to production.
Worker-policy/provider facts and owner device proofs remain separate. Native
ba8ca5cab and server review #2215 carry. PS-FEAT-CALL-PUSH remains backlog;
490 is in-app answer only. Phone state was not freshly inspected or changed.
No owner acceptance is claimed.

MAIN UI TOUCHED: none. Skills used: none. Reports/evidence only; no product edit,
build, install, phone action, deployment, production environment change, user
email or social action. Five inherited untracked paths preserved.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-4204a891.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-4204a891/
