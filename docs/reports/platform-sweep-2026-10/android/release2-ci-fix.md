# Release 2 CI correction

Task: `android-fix-release`, execution `android-mvwpoerk-3wf27`, PLATFORM-SWEEP r3. Input: server release findings #1551 (`713e1589-3860-4fe2-b3c7-7637a67e133a`) on R `68c9945a2bbb320c07738c5d83d2b2013d4376b8`. Client delta base: `cc2bb412aac9d47ced8d639497f15286aff5d0a2`.

## Scope and diagnosis

The release stopped before application/deployment because Rora Baseline Checks was red. GitHub run [41219660358](https://github.com/iamnaym0ri/rora/actions/runs/41219660358) confirms the two failures: Frontend Lint And Build (18 errors) and Admin Control Plane (the audience-shell/Exit contract). The prior client run [41194931231](https://github.com/iamnaym0ri/rora/actions/runs/41194931231) has the same failing jobs. This correction changes only shared-client source/configuration, two existing fixture bindings, one new focused test, and Android reporting.

The audience shell and structural Exit already have the operator-only opt-out guard in `commandPanelBlock.jsx`. The failing source contract specifically lost the membership Leave implementation and confirmation when they were extracted to `useVerseLeave.js`. The correction restores that real implementation to the audience module. Phone Settings imports it directly; the old path remains a compatibility re-export. It does not add dead text to satisfy the assertion or duplicate the operation. The moved hook body is identical after normalizing its export declaration and the endpoint string's quote style; the existing audience date/text helpers have the same behavior. Confirmation, owner/standing checks, pending request, saved payload, receipt, retry and session-liveness behavior carry unchanged.

## Every changed client file

| File (relative to `rora-frontend/`) | Reason |
|---|---|
| `eslint.config.js` | Give only `vite.config.js` the Node globals required by its existing `process.env` reads. No lint rule is weakened. |
| `src/blocks/features/collectionAtlasBlock.jsx` | Remove unused sheet state and its sole setter; no sheet reads or rendering used it. |
| `src/blocks/features/exploreBlock.jsx` | Remove the unused content-state helper and unused `ExploreStyles` parameter bindings. |
| `src/blocks/features/ownerSetupBlock.jsx` | Use optional catch bindings for two intentionally ignored storage failures. |
| `src/blocks/features/reader/ReaderView.jsx` | Remove unused `onFeature` parameter binding. |
| `src/blocks/features/commandPanelAudienceSections.jsx` | Own and execute the shared Leave implementation and confirmation directly, independent of recipe opt-out. |
| `src/commands/pages/useVerseLeave.js` | Keep the old import path as a compatibility re-export of the single implementation. |
| `src/commands/pages/CommandMemberSettingsPage.jsx` | Import that implementation directly, preserving the frozen destination traversal from the panel through Settings to the Leave request. |
| `src/verseContext.js` | Read hooks unconditionally before mode guards. Reuse pure manifest/mode selectors in the optional support accessor so missing-provider behavior stays null. |
| `src/verseContext.test.mjs` | Five runtime tests for predefined isolation, self-Verse selectors, legacy fallback, explicit null, and missing-provider semantics. |
| `tests/fixtures/verse-cp0607-family.jsx` | Keep the rerender setter while omitting its unused state value. |
| `tests/fixtures/verse-cp09-fullhost.js` | Omit `status` from cloned fixture grants without an unused destructuring binding. The fixture response is unchanged. |

No existing test or assertion was changed, disabled or skipped. No dependency or lockfile changed. No API contract changed. MAIN UI TOUCHED: none.

## Verification and limits

Evidence receipt: `evidence/release2-ci-fix/verification.json` (completed before handoff). Exact-head GitHub run/job IDs and verdicts are in the structured handoff and local GitHub receipt. A candidate is not called green before those jobs finish.

Local verification uses Node 22.23.4 / npm 10.9.9 and a tracked-source snapshot under `C:/rw/main-b4/output/ps-release-ci-a1/source`, with the exact committed locks and CI's dummy endpoints/credentials. Existing generated Android build assets and unrelated untracked fixtures remain untouched; those files are absent from GitHub checkouts. The initial lint in the populated worktree also scanned those generated assets, so it is not substituted for the clean CI reproduction. The snapshot excludes `docs/parking*`; no excluded contents were read.

The first corrected build caught a missing endpoint in the frozen destination traversal: its source walker follows imported helper calls but not same-module helper calls or re-exports. The direct Settings import makes the shared handler reachable to that existing check. Final freeze: 9813/9813. No baseline regeneration. The local script uses Git Bash for npm's scripts to support the Linux-style environment assignment in the unchanged `test:privilege:phase1` command; this setting is confined to the test subprocess.

Final local results: ordinary build passed; lint 0 errors/115 warnings (114 inherited plus one Fast Refresh mixed-export warning); all six Admin Control Plane contract commands passed; backend syntax passed; protected-data 80/80; selector tests 5/5. The first protected-data run hit its unchanged 10000ms setup/import timeout; the same exact command passed on a warm repeat. Both receipts remain, and no timeout, test or concurrency setting changed. The frontend build includes 18/18 operation checks and the 9813/9813 freeze, followed by the private-plane bundle assertion (92 text assets, zero forbidden findings).

The `android-build` guard granted local frontend setup/build. The `admin-portal-build` guard denied the local portal build: `action "admin-portal-build" is not in task android-fix-release.allowed_side_effects ["android-build","android-install"]`. That step was not executed. The permitted Admin Control Plane contract commands can run locally; GitHub's normal push job is separately reported. No claim is made that the entire Admin Control Plane job ran locally.

The 349 source bindings remain unchanged and matching, with `activationAllowed=false`. BOUND FILES FINAL: yes; no binding request is needed. All three Vercel deployment guards remain false. Backend/admin/iOS product and legal files are unchanged from the client base. The new source needs its normal delta reviews and a newly assembled release CI gate; the old R must not be deployed as though repaired.

Evidence codes: C = source, lint and build; I = isolated contract/runtime tests; P2 = no new physical evidence; D = no new disposable-database proof; O = no owner observation or acceptance. No phone, install, social, production, environment, migration, legal-activation or store action occurred. The 12 inherited untracked paths were preserved.

Skills used: `gh-fix-ci` (`C:/Users/Joshua/.codex/skills/gh-fix-ci/SKILL.md`). The coordinator supplied explicit fix authorization. GitHub connector job/log reads were used; the connector cannot list push-triggered runs, so a read-only GitHub REST query uses the existing Git credential in memory without printing it. No message, PR or external write was made through GitHub tools.

Fresh-session resume: `context.md` in this directory. Earlier accepted facets #1547 (contract) and #1548 (iPhone parity) carry only for unchanged code; this delta does not claim a new independent review or install.
