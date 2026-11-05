# Server review — PS-UX-IOS-720 baseline and binding fold

Verdict: **REVIEW-PASS** on `8736a8b3fb4503856fb1c97f65daf38ebf98f821`
(`server/platform-sweep`), delta from accepted server
`7bff04a5208d3b596a9767588555051c91cccf03` (#1539, carried in #1557).
PLATFORM-SWEEP r3 / `imac-review-server`, execution `imac-mvwruufy-pw61a`;
input #1572, causation `3691256f-50df-430d-b4a8-291dc36ba400`.

This verdict accepts the server-owned records for Android's exact
`8c76f5018be2b935750ba35dbb26b5f044f20f41`. It does not certify the client
navigation correction or close PS-UX-IOS-720. The finding remains P1/open pending
the corrected, buildable client-source and its scoped physical parity.
Criterion carried: WCAG 2.2 AA / Apple HIG navigation, pinned 2026-10-28;
Command Panel audience/Exit invariant and the r3 coordinator checklist.

## Exact scope and source proof (C)

Fetched both refs from origin and reviewed the pinned commits. Against the last
passed server source there are exactly three non-documentation changed paths:

| Path | Accepted change |
| --- | --- |
| `backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json` | Three `bodyHash` fields |
| `backend-logic/tests/commandPanelFreeze/frozen/command-inventory.json` | 126 `handlerBodyHash` fields |
| `shared/legal/release.json` | One existing verseNav source binding |

The other 14 paths are server review/context/evidence records. No backend runtime,
authority, contract, migration, test assertion, dependency or native file changes.
All unchanged #1539/#1557 facets carry by exact source identity.
Android's backend-logic, shared, infra, rora-admin-portal and .github trees equal
the accepted server base. The request SHA-256 is
`493b68184f494000d806d159b0e0b0118066b4720e7fb0372df13b091d996468`.

## Independent recomputation (C)

The attached verifier reads git blobs directly and materializes only explicit
source paths in a temporary snapshot under `.b6-builds`. It runs Android's exact
`buildAll()` generator with Node v22.23.3, no dependency installation, network,
database or app build. The initial minimal snapshot omitted two transitive source
imports; adding their source trees resolved that setup issue before verification.
The managed checkout's product files were not modified.

| Intent | Previous bodyHash | Recomputed and committed bodyHash |
| --- | --- | --- |
| EXIT_VERSE | `030c6f51e47e07ae` | `42189610aa38e494` |
| OPEN_COMMAND_PANEL | `edfb6d6c3198855c` | `cb72f1a0f2de8e21` |
| OPEN_COMMAND_HELP | `f0aa822a4d5fbc61` | `24cba4422525cbfb` |

All 126 requested inventory rows match exactly, including unique recipeKey/id,
intent, old hash and required hash: 119 OPEN_COMMAND_PANEL and 7 OPEN_COMMAND_HELP.
Recursive whole-object comparison establishes that every other committed field
is unchanged, including authority, endpoint and payload properties.

The regenerated two files match all non-positional fields. The only differences
between regenerated output and the narrowly committed fold are 130 intent
line/bodyChars fields and 207 inventory verseNavLine fields. The original freeze
contract deliberately excludes those positional properties; the server preserved
their committed values. Destination-behaviour, dynamic-templates and matrix-summary
are byte-identical to regeneration. No broad baseline replacement occurred.

With only the reviewed two frozen files folded into that exact Android snapshot,
the original, unchanged `commandPanelFreeze.contract.mjs` passes **9813/9813**.
Output is retained in `evidence/server-review-8736a8b3/freeze-contract.txt`.
No broader historical suite was repeated; the client runtime correction's tests
and behavior belong to the upcoming client review.

## Legal binding and guard checks (C)

The raw release.json delta is exactly the existing
`sourceBindings["rora-frontend/src/verseNav.jsx"]` hash replacement:

- Previous: `6b64024ea37594fcf944c257c3ca5d09c77565dfe4ce88ebd252c89ed33e02bb`.
- Required and independently hashed exact Android bytes:
  `373856b7ebbe8509d89cca250089cf8df19343acbd7b3ea056621019aaf160d0`.

Every other release field is unchanged; `activationAllowed=false`.
All three Vercel deployment guards are false at the base, server source, Android
source and iMac documentation base. No production, environment, migration,
archive, upload, app build, install or phone action occurred.

## State and handoff

PS-UX-IOS-720 server baseline/binding dependency is independently reviewed;
its physical finding stays open. PS-3.11 remains in_progress. No new finding or
owner action is introduced. The five inherited untracked entries remain intact.
Skills used: none. MAIN UI TOUCHED: none. Social-ledger delta: zero.

Android incorporates this fold once, runs the guarded ordinary exact-lock build,
required suites and CI, and publishes one cumulative client-source. Server then
reviews only the actual 720 client delta; iMac checks the corrected launcher,
audience shell/Exit and touched Back path on the iPhone. Accepted unaffected
facets, including server #1569's R3C-5/R3C-6 verdict, carry.

Old combined R68c9945a remains unrepaired. A new combined R requires its own full
CI/release/install gates. Live/provider/store conditions, O-16 deletion revocation,
717 cleanup and the final seal remain separate. This source pass makes no claim
of release, installation or owner acceptance.

Current phone receipt remains 31 Oct 18:40:43Z: client53483b81 + native2f5ea072,
account28, all five recovery rows and push state preserved, Feed; automation stopped.
There is no fresh phone observation in this turn.

## Artifacts

- `evidence/server-review-8736a8b3/verify.py`: reproducible exact-blob audit.
- `evidence/server-review-8736a8b3/verification.json`: comparison receipt.
- `evidence/server-review-8736a8b3/freeze-contract.txt`: original contract output.
- `context.md`: current resume point, next action and preservation limits.
