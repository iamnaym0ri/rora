# Release 2 contract corrections R3C-5 and R3C-6

PLATFORM-SWEEP revision 3, `android-address-contract`, execution `android-mvwquvp8-3hc8r`, causation `ff007935-104c-4155-aeaf-19d2aac31e9f` (server review #1561). Exact review base: `53483b81cc657786cc558970771d4d385f39ead1`, fetched from `origin/android/platform-sweep`. The tracked tree was clean; all 12 inherited untracked paths remain preserved.

## Corrections

- **R3C-5, fixed on source:** restored `CONTENT_BEARING` and `mayRenderContent` above `deriveSectionState` in `exploreBlock.jsx`, and used the predicate in ExploreTrending's content branch. Only success and stale-refresh states may render content. Error, successful-empty and loading branches retain their existing precedence. The helper is executable product code, so restoring the contract does not reintroduce an unused-variable lint error.
- **R3C-6, fixed on source/fixture:** updated the source path in the existing Leave uncertainty test from the compatibility re-export to `commandPanelAudienceSections.jsx`, where the real `leave` function now lives. All assertions, the original-body retry, receipt checks and operation cleanup remain unchanged. The Leave implementation itself is unchanged.

These are the only product/test changes. No test is removed, skipped or weakened. Lint rules, workflow files, dependency locks, server code, native code and legal bindings are unchanged. MAIN UI TOUCHED: none.

## Verification

Both failures were reproduced on the exact review base before editing: pipeline Phase 4 failed the content-bearing assertion, and CP05 recovery passed 22/23 with `unique executable leave` failing. After the correction:

| Check | Result |
| --- | --- |
| `node backend-logic/tests/pipelineReconstructionPhase4.contract.mjs` | 63/63 |
| `node --test rora-frontend/tests/contracts/verseCommandPanel.cp05-recovery.test.mjs` | 23/23 |
| `npm --prefix backend-logic run -s test:command-panel-phase6` | Phase 6 39/39; parity 7/7 with 61,440 paired assertions; authority 51/51 |
| `npm --prefix rora-frontend run -s lint` | 0 errors, 115 unchanged warnings |
| `git diff --check` | Pass |

Local tests use Node 22.23.4. Lint runs in a tracked-source snapshot under `output/ps-address-contract-a1/source`, excluding inherited generated/untracked files as GitHub CI does. Its dependencies reuse the prior exact-lock installation via a directory junction; lock SHA verification precedes reuse. A Windows symbolic-link privilege refusal occurred before lint; the supported directory junction resolved it without installation or elevation. No test failure was hidden by this setup correction.

The source receipt is `evidence/release2-contract-corrections/verification.json`. The exact pushed-head GitHub run IDs and completed verdicts are published in the structured handoff and `output/ps-address-contract-a1/github-<head>.json`. This pre-push report does not assert an unobserved CI pass. The ordinary push workflows build and test the candidate; the backend whole-suite workflow is scheduled on combined release branches, not this role branch. The newly assembled R must pass its own full gates.

All 349 legal bindings match, `activationAllowed=false`, and all three Vercel deploy guards remain false. BOUND FILES FINAL: yes; no refresh request.

## Remaining gates and carried evidence

R3C-5/R3C-6 are proposed fixed-unverified pending independent delta review. PS-3.11 remains in progress. Server #1547 accepted facets and the passing portions of #1561 carry only for unchanged code; iMac #1548 does not certify a later source. Review this small delta, then reassemble with server `7bff04a5208d3b596a9767588555051c91cccf03` and native iOS `2f5ea072`. The failed release `68c9945a` has not been repaired in place or deployed. No new physical, installed, live or owner-acceptance evidence is claimed.

The existing mixed-export Fast Refresh warning is P3, carried for later as requested. There are no additional fixes in this turn. No phone interaction, social action, install, production/environment change, migration, legal activation or store operation occurred. Social ledger delta: zero.

Evidence codes: **C** source/lint; **I** isolated contract tests; **P2**, **D**, **O** none new. Skills used: `gh-fix-ci` at `C:/Users/Joshua/.codex/skills/gh-fix-ci/SKILL.md`; the task explicitly authorizes these fixes. The GitHub CLI is unavailable, and the connector cannot enumerate push-triggered runs; read-only REST uses the existing Git credential in memory, never prints it and records only run/job metadata.

Fresh-session resume: `context.md` beside this report.
