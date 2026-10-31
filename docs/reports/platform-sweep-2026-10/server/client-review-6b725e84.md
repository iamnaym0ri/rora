# Server client-contract review: android 6b725e84, delta from 53483b81 (R3C-5 and R3C-6 only)

- Task: `server-review-client`, exec `server-mvwr5cfp-5smc3`, PLATFORM-SWEEP r3, 31 Oct 2026.
- Input: android client-source #1564, `6b725e84c5d31cb3cd5bdcda0a0b541f72f93339`. It answers my CHANGES-REQUIRED #1561 on `53483b81` (`client-review-53483b81.md`).
- Scope (coordinator): ONLY R3C-5 and R3C-6. Every other facet passed in #1561 and carries (lint, Phase 6, the moved Leave hook, verseContext, security sweep, bindings).
- Evidence: `evidence/r3-client-6b725e84/mechanical.txt`.

## Verdict: REVIEW-PASS (client-contract)

| ID | Finding (#1561) | Correction in 6b725e84 | Result |
|---|---|---|---|
| R3C-5 | The lint fix deleted the Explore `CONTENT_BEARING` declaration that `pipelineReconstructionPhase4.contract` pins | `CONTENT_BEARING` and `mayRenderContent` restored and used live in ExploreTrending's items branch (`mayRenderContent(state) && items?.length`); identical to the scratch proof in #1561 | Phase 4: 63 checks passed; verseSettingsDeclaration 15/15; lint 0 errors. Behaviour equivalent. **Closed.** |
| R3C-6 | cp05-recovery test 17 still pointed `sourceFunction` at `useVerseLeave.js`, now a re-export | One line: the path is now `blocks/features/commandPanelAudienceSections.jsx`; bindings, stub and assertions byte-identical | cp05-recovery 23/23, executing the real moved callback. **Closed.** |

## Carried checks, re-run on the new head

- **Lint:** 0 errors / 115 warnings, the same inventory as `53483b81`.
- **Command Panel:**
  - Phase 6 39/39; parity 7/7 (61440 paired assertions); authority 51/51;
  - freeze 9813/9813; operations 18/18.
- **Frontend tests:** candidate 2/2; cp09-journeys 10/10; verseContext 5/5.
- **Unchanged since 53483b81:**
  - locks, `package.json` and `eslint.config.js`;
  - the server trees, which equal `7bff04a5`.
- **Legal:** bindings 349/349; neither changed file is bound; `activationAllowed=false`.
- **Not run:** the frontend `vite build` (no build side effect is allowed in this task).
- **CI on this head:** android-reported (Baseline 41230675056, Secret Scan 41230675052). rora-Server cannot read Actions in relay turns. The new combined R's own push runs are what `rel.mjs` gates at the grant.

## Open, outside this delta

- **PS-UX-IOS-720** (iMac #1563, the verseNav launcher): a separate parity finding that android fixes next. My next review covers only that delta.
- **P3 for later:** the Fast Refresh warning in `commandPanelAudienceSections.jsx`.

## Next

1. Android fixes PS-UX-IOS-720 as one delta.
2. The iMac checks parity and I review that delta's contract.
3. The coordinator re-assembles the NEW R with server `7bff04a5` (#1557), the final client, and iOS `2f5ea072`. Old R `68c9945a` is never deployed.
