# Server client-contract review: android 53483b81 (release-2 CI fix), delta from cc2bb412

- Task: `server-review-client`, exec `server-mvwqgf9n-0ua7x`, PLATFORM-SWEEP r3, 31 Oct 2026.
- Input: android client-source #1558 (`6ca56eae-57fd-49e3-9ed6-7d37d91fa286`), `53483b81cc657786cc558970771d4d385f39ead1` on `android/platform-sweep`. It answers release findings #1551 on R `68c9945a`.
- Base verdict carried: my REVIEW-PASS #1547 on `cc2bb412` (`client-review-cc2bb412.md`). The coordinator scoped this review to the touched files only.
- Evidence: `evidence/r3-client-53483b81/` (`mechanical.txt`, both lint inventories, the two failure outputs).

## Verdict: CHANGES-REQUIRED (two narrow test regressions; every other facet passes)

The fix does what #1551 asked:
- lint goes from 18 errors to 0;
- the Phase 6 audience-shell/Exit contract goes from 38/39 to 39/39;
- no CI job, lint rule or CI test changed;
- the behaviour of the moved code is unchanged.

But two existing tests that pass on `cc2bb412` fail on `53483b81`. The delta caused both. Neither runs in GitHub CI, so CI shows green. A release must not carry known red tests (#1309), and the coordinator's criterion is "no test weakened, skipped or disabled". Each correction below is small and proven on a scratch copy.

### R3C-5: `pipelineReconstructionPhase4.contract` regressed (P2, blocking for release 2)

- **What happened:** `backend-logic/tests/pipelineReconstructionPhase4.contract.mjs:214` pins `const CONTENT_BEARING = new Set([SECTION_STATE.SUCCESS, SECTION_STATE.STALE_REFRESH]);` in `exploreBlock.jsx`. That is the Phase 4 "Explore truth closure" rule: only SUCCESS and STALE_REFRESH may carry content. The lint fix deleted `CONTENT_BEARING` and `mayRenderContent` as unused.
- **Results:** `cc2bb412`: 63 checks passed. `53483b81`: AssertionError at :214, and the contract stops there.
- **Correction (android; keeps lint at 0 errors):** restore the two declarations and make the guard live instead of dead. Use it in `ExploreTrending`'s items branch: `) : mayRenderContent(state) && items?.length ? (`.
  - Scratch proof: Phase 4 63 checks passed; `eslint` on `exploreBlock.jsx` 0 errors.
  - Behaviour is equivalent. That branch is reached only after ERROR, SUCCESS_EMPTY and `loading` are excluded. State there is therefore SUCCESS, or LOADING when `items` is not an array, where `items?.length` is already falsy.
- **Not acceptable:** editing the server contract to drop the pin. That would weaken a test.

### R3C-6: `verseCommandPanel.cp05-recovery` test 17 regressed (P2, blocking for release 2)

- **What happened:** test 17, "Leave uncertainty resends original body; already-left settles without replacing it", executes the real `leave` callback through `sourceFunction('commands/pages/useVerseLeave.js', 'leave', …)`. That file is now only a re-export.
- **Results:** `53483b81` 22/23, failing with `commands/pages/useVerseLeave.js: unique executable leave 0 !== 1`. `cc2bb412` 23/23.
- **Correction (android, one line in its own test):** point the test at the leave callback's new home, `sourceFunction('blocks/features/commandPanelAudienceSections.jsx', 'leave', …)`. This updates a path; the assertions stay the same.
  - Scratch proof: 23/23. The test still executes the real moved callback: a same-body resend, and VERSE_ALREADY_LEFT settles the operation without a replacement receipt.

## Passing facets (carry to the next delta)

- **Ancestry and scope:**
  - one commit on top of `cc2bb412`;
  - `backend-logic`, `shared`, `infra`, `rora-admin-portal` and `.github` are identical to server `7bff04a5`;
  - the locks and `package.json` are unchanged;
  - native code is unchanged;
  - MAIN UI TOUCHED: none.
- **Restored invariant:**
  - the audience shell again owns the Leave POST (`axios.post("/rora/main/verses/leave"`) and its `confirmDestructive(VERSE_LIFECYCLE_ACTION.VERSE_LEAVE`;
  - the operator-only opt-out guard and `command-panel-exit-verse` in `commandPanelBlock.jsx` are unchanged.
- **Contract truth of the moved hook:**
  - the body is the same apart from quote style and the export form;
  - the same standing and owner gates apply;
  - the same durable operation, saved body and retry of the same request;
  - the receipt still requires the API's `canRejoinBefore`;
  - VERSE_ALREADY_LEFT is still terminal;
  - the date and text helpers are unchanged.
- **verseContext rules-of-hooks:** the new 5/5 selector test also passes 5/5 against the base implementation, so the fix is behaviour-equivalent.
- **Lint inventory:**
  - all 18 errors are removed;
  - one new warning, `react-refresh/only-export-components` in `commandPanelAudienceSections.jsx` (dev Fast Refresh only; non-blocking P3);
  - no suppression comments;
  - `eslint.config.js` only gives `vite.config.js` its Node globals; no rule changed.
- **Security sweep of the delta:**
  - no new XSS sink, URL construction, storage or token use, and no endpoint or payload change;
  - only removed unused bindings, plus the hook move.
- **CI commands reproduced locally (Node 24.14.1):**
  - lint 0 errors;
  - freeze 9813/9813; operations 18/18;
  - privilege phases 1–4 and `test:privilege` all pass;
  - Phase 6 39/39, parity 7/7 (61440 assertions), authority 51/51;
  - syntax pass; protected-data 80/80;
  - whole backend vitest 3696/3696.
- **Not run here:**
  - the frontend `vite build`: `check_go client-build-check` was DENIED for this task;
  - the admin portal build: portal source equals `7bff04a5`.
  - android reports both builds green, in GitHub runs 41229057982 and 41229057993. rora-Server cannot read Actions in relay turns (no token). The new combined R's own push runs are what `rel.mjs` gates at the grant.
- **Legal:**
  - 349/349 bindings; no changed file is bound;
  - `activationAllowed=false`;
  - `checkLegalRelease` shows the 4 inherited issues only.

## Other source contracts that read the touched files

All give the same result on base and reviewed trees, except the two above:
- collectionAtlasFrontendSource: 2 inherited failures;
- verseSettingsDeclaration: 15/15;
- commandPanelExecution: 150/150;
- mediaMechanicalMigration: 11;
- verseTaskCelebration: 8/10, inherited;
- collectionAtlasCommands: 58/58;
- readerCatalogCompiler: 66/67, inherited;
- collectionAtlasCatalogCompiler: 98/98;
- readerParticipation: 11/14, inherited;
- the frontend candidate test: 2/2;
- cp09-journeys: 10/10.

The inherited failures are unchanged by this delta and predate release 2's scope. They are recorded, not raised here.

## Next

1. **Android:** apply R3C-5 and R3C-6 as one small delta from `53483b81`. Confirm:
   - lint 0 errors;
   - Phase 4 63/63;
   - cp05-recovery 23/23;
   - Phase 6 39/39;
   - CI green on the new head.

   Then publish one client-source.
2. **Server:** the next review covers only that delta.
3. **Coordinator:** re-assemble the new combined R with server `7bff04a5` (#1557) and iOS `2f5ea072`.
