# Release 2.2.5 final combined client

PLATFORM-SWEEP r3 / android-incorporate-server / android-mw359o3j-osc2t. Input #2038, b931c46b-6871-499e-a310-37d2c957dd81. Previous handoff #2035 at add4e8a297130ef42773d9a73fb583143a5055a8.

## Result

The requested four-hash fold is incorporated. The ordinary build passes with every guard intact. All 357 source bindings and 25 cumulative requested hashes match the current source. No further contract or binding request remains. BOUND FILES FINAL: yes.

The exact source candidate is 5d5127165aa171777ca312deecc40ab9542c054c, pushed without [skip ci] to android/platform-sweep and its existing guarded CI branch android/platform-sweep-225-r. The latter is required by the unchanged backend workflow push filter (**-r). All ten required hosted jobs passed on that exact commit; the unchanged release gate reports ok=true with no exceptions. This later documentation checkpoint keeps that exact source commit as the reviewed/buildable candidate and changes no product bytes. No production deployment, phone install or release acceptance is claimed.

## Exact delta and incorporation

Fetched aeebc5afa3daec6372aacbb239c42231acce461e from the remote. All five supplied artifact hashes verified. Compared the manifest with add4e8a29's request: exactly composerStages.js, useComposerStages.js, ComposerRecoveryExit.jsx and authoredPosts.js bindings changed; all other 353 entries and all non-binding metadata are identical. The helper needs no new binding. Merged once at 06b109ac54f7dba4abeab3aa659aae722e3ee45d.

The cumulative client review base is 3863279de129cc8d2064596fd94fad43c4373f7f (#1996/#2009). The 83-file client diff since that candidate is recorded in evidence/release225-final-client/review-scope.json, including tests and debug preview files. Accepted earlier facets carry; review the subsequent correction and touched surfaces.

Relative to add4e8a29, the only product file changed is server-owned shared/legal/release.json, incorporated without edits. Client/native/backend implementation, contracts, migrations, lockfiles and workflows remain identical. The incoming server documentation records accepted backend review #2036 for c6294d6fa. iMac #2039 was a review-start for the binding fold at the single inbox read; this report does not infer a later verdict. The coordinator explicitly approved incorporation and hash-only review of the intermediate fold.

The combined source carries the approved W-18 design and adapters: shared titles/hydration, authorized profile/DM navigation with return, global call lifetime/minimized island, microphone gain, authoritative call lifecycle/history, confirmed-end return to the originating conversation and uncertain-exit recovery. Calls remain encrypted in transit and not recorded; E2EE stays OFF. No call redesign or adapter change was needed in this fold.

It also carries PS-FUNC-WEB-461 / PS-FUNC-IOS-722 and PS-UX-WEB-462 / PS-UX-IOS-742: frozen text-create identity and exact payload before transport, bounded status-only recovery to the same canonical post, no blind second create/replacement key, preservation of newer edits, departed-view/account callback fences, and normal author projection without upload percentage or scan/review UI. The implementation report and tests remain at release225-text-receipt-client.md and its evidence directory.

## Verification

- SOURCE/INTEGRITY: five fetched artifact SHA-256 checks, exact four-value comparison, 25 requested Git hashes, real legal guard 357/357. Activation remains false; all three Vercel deployment guards remain false.
- BUILD: check_go allowed; intact npm run build passed 17 isolation files, 18 operation checks, 9,813 freeze checks, the real Vite legal guard and postbuild private-data-plane assertion. The bundle contains 94 text assets / 9,661,673 bytes with zero forbidden findings. Normal chunk-size warnings remain; no prior renderer-close diagnostic occurred in this build. No bypass or altered build environment.
- LINT: all 2,105 tracked JS/TS source/fixture files considered, zero errors and 344 warnings. This avoids the eighteen inherited untracked entries that are not in a hosted checkout. No lint rule changed or suppression added. Hosted lint remains independently required.
- CARRIED SOURCE/FIXTURE: add4e8a29's 150 focused Node tests, 98 adjacent callback/recovery/projection tests and 16 isolated React Chromium checks. Product behavior is byte-identical, so those suites were not rerun for a hash-only fold. Prior physical/parity facets carry only for their original candidates.
- HOSTED: PASS on exact source 5d5127165aa171777ca312deecc40ab9542c054c. The repository's unchanged infra/release/ciGate.mjs reports ok=true: Rora Baseline Checks (four jobs), Secret Scan (two jobs), Rora Backend Suites (four required jobs). A configured skipped job is not one of those ten. No server-only CI exception applies to the combined client or release.

GitHub's connector discovery exposes pull-request workflow runs, while this gate requires push runs. The evidence reader therefore uses the existing repository gate and authenticated read-only GitHub API; credentials stay in memory and are never printed or saved. Prior add4e8a29 correctly has no required push runs because it was an intermediate [skip ci] head.

## Exact-source hosted receipt

Captured 2026-11-05T06:24:28.740Z. All three latest required push workflows completed successfully. Raw API responses and gate verdict are in ci-exact-head.json; compact job receipt is ci-summary.json. The same source was pushed to the existing Android -r branch because the backend push filter requires it; no workflow or deployment setting changed.

| Required job | Job ID | Result |
| --- | --- | --- |
| Frontend Lint And Build | [127085749108](https://github.com/iamnaym0ri/rora/actions/runs/41979399091/job/127085749108) | PASS |
| Backend Syntax Gate | [127085749209](https://github.com/iamnaym0ri/rora/actions/runs/41979399091/job/127085749209) | PASS |
| Protected Data Codec | [127085748924](https://github.com/iamnaym0ri/rora/actions/runs/41979399091/job/127085748924) | PASS |
| Admin Control Plane | [127085749348](https://github.com/iamnaym0ri/rora/actions/runs/41979399091/job/127085749348) | PASS |
| Tracked Source Secret Guardrail | [127085749676](https://github.com/iamnaym0ri/rora/actions/runs/41979399143/job/127085749676) | PASS |
| History Secret Scan | [127085749330](https://github.com/iamnaym0ri/rora/actions/runs/41979399143/job/127085749330) | PASS |
| Backend Vitest (whole suite) | [127085749473](https://github.com/iamnaym0ri/rora/actions/runs/41979399096/job/127085749473) | PASS |
| Security Node Suites | [127085749449](https://github.com/iamnaym0ri/rora/actions/runs/41979399096/job/127085749449) | PASS |
| Embed Worker Proofs | [127085749391](https://github.com/iamnaym0ri/rora/actions/runs/41979399096/job/127085749391) | PASS |
| Legal Artifact Integrity | [127085749154](https://github.com/iamnaym0ri/rora/actions/runs/41979399096/job/127085749154) | PASS |

This evidence-only [skip ci] checkpoint records completed CI; 5d5127165 remains the exact client-source. Its product trees match the ordinary-build merge 06b109ac5 and this evidence checkpoint. No extra build or test rerun is needed for these documentation changes.

## Unresolved and preserved

The client candidate still needs the server's contract/security review and targeted iMac parity. The combined release-source must independently pass every required CI job and receive the owner's release/migration/phone grants. Migration40 application after39, effective live grants/catalog/runtime D-066 proof, provider facts and installed/live verification remain release work, not assertions of this turn. The batch is not sealed.

PS461/722 and PS462/742 remain fixed-unverified on client source. Historical account28/persona1/Verse1 Only-me caption `[sweep-test] iPhone 225 cold-focus deletion 20261104`, attempted at 2026-11-04T21:11:14.350054Z, remains UNKNOWN. The new receipt cannot attest that earlier unkeyed attempt. Preserve ten original rows plus the new draft, working/durable hash d2c7f638f99300b73c7282a6cb893674529c5bb0feafafeabf74caa645e1dacd. Read-only server reconciliation must precede any retry or cleanup.

PS-SEC-WEB-466 remains OPEN/P2: carried audit snapshot 3 high / 9 moderate entries, all dev-only, production audit zero. Frontend lock SHA-256 remains 2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e. Compatible tooling remediation remains separately scheduled; no package change or new audit is claimed.

A16 untouched: carried owner preview APK e438cbbbb15c808f6f02ee26cf8632bebcf12ac7ab28e7c11fb5193727f225bb; account30/mr.jj, six drafts, zero actions/mutations, journal hash 750f941120e831f3eef3e3bbf88afc97c0aa65faeaad4d20052ed5859ea3a63a. This is not a fresh device read. No install, flow pass, real call, capture, social action, production write/deploy/environment change, migration apply or user email occurred. Eighteen inherited untracked entries preserved.

MAIN UI TOUCHED: none newly in this binding-only delta. The cumulative review includes the owner-approved W-18 call overlay, minimized island across Main navigation, call history cards and authorized profile/DM return adapters; earlier approved Main changes carry. SWEEP-SOCIAL ledger delta: zero. Skills used: none newly applicable; prior Playwright evidence carries. No subagents. Context: docs/reports/platform-sweep-2026-10/android/context.md at the source/evidence checkpoint identified in the final handoff. Evidence: docs/reports/platform-sweep-2026-10/android/evidence/release225-final-client/.
