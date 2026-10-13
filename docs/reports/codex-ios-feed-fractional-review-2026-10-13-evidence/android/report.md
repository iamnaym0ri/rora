# AND-R8-FRIENDS-01 — fractional Friends restoration correction

2026-10-13. Android/shared-client owner, `android/feed-repair-batch1`, `C:/rw/feed1`. **Fixed in proposed source; independent iMac recheck and any later combined candidate remain pending. Both installed phones remain exact R8.** Exact complete successor C and trees are recorded in the following documentation receipt, `source.json` and `../publication.md`.

## Cause and correction

Android R8 accepted and saved `scrollTop=10.311111450195312`, but its connected returned list reported integer `scrollHeight=218` and `clientHeight=208`. The old pre-assignment range check rejected the target because 10 was less than 10.311, leaving the live list at zero. The physical capture and failing exact-R8 regression remain in `../r8-android-install/`. iMac independently reproduced that regression at `c04c44d8ec99e7a7d7e0a037f145d302cc1ca43e`; its review boundary was read and retained.

The controller now allows one CSS pixel for the difference between rounded layout measurements and fractional scroll positions before attempting assignment. It then reads the actual position: completion requires the same connected, measurable node and an actual result within that tolerance. A nonzero target cannot complete at zero. That last guard covers a related subpixel case where an ignored/clamped write would otherwise fall inside the tolerance; the new negative regression first failed and now passes.

A range short by more than the rounding allowance remains pending without an assignment. Rejected writes and excessive clamping remain pending for a later measurement. No delay, forced reset, repeated timer or new retry loop was added. The existing controller and Feed lifecycle retain detached/zero-layout protection, ref replacement, current-session checks, dismissal/session cancellation, and no later overwrite of user scrolling. Portal host resolution, focus/isolation, event listeners and ResizeObserver ownership are unchanged.

## Complete-client delta

Against accepted C `3e4fb601cef7b55cd6be137a24e5f5ecf870a325`, exactly two frontend files differ:

| File | Change |
| --- | --- |
| `rora-frontend/src/main/feed/friendsScrollRestore.js` | Shared rounding allowance for eligibility and actual-result verification; reject zero results for nonzero targets. |
| `rora-frontend/src/main/feed/friendsScrollRestore.test.mjs` | Five focused rounding regressions; fake browser maximum can differ from integer metrics. The five existing lifecycle regressions remain intact. |

Other changes are this report/evidence and the current ledger/handoff/publication. No FeedSection, modal primitive, focus hook, CSS, native project, signing, dependency, API, backend or legal binding changed. The complete client retains all prior Batch 1 repairs; it is not a standalone combined server candidate. Final server S remains `ad5159af8b7157ff8a38319a364ca6b833403191`, including the saved-removal correction. The earlier final-contract reconciliation carries because no contract/action code changed.

## Focused evidence

| Check | Result |
| --- | --- |
| Original Android/iMac negative case | Import path alone adapted to this successor. PASS: saved and actual `10.311111450195312`, integer range10, restored true. `supplied-regression.mjs` / `.txt`. Original R8 failure remains preserved. |
| New unit negatives before repair | Four rounding regressions fail on the old strict range check, while five existing controller tests pass (`unit-before.txt`). The separately added subpixel-zero guard first fails on the initial tolerance-only change (`subpixel-before.txt`); this was corrected before publication. |
| Final state tests | **17/17 PASS**: ten controller cases plus seven existing Feed gesture, return-session, comment identity/recovery, IME and thread merge cases. `unit-after.txt`. |
| Real Chromium layout and scroll setters | CSS zoom2.8125 yields the exact Android target10.311111450195312 and integer range10. The same DOM reproduces R8 failure at0 and successor success at the exact target. Later scrolling stays3.9111111164093018; truly insufficient range remains pending and restores after expansion. No scroll getter/setter override. `fractional-browser.cjs` / `.txt`. |
| Supplied settled and bounded Friends journeys | **2/2 PASS** on final source, using the exact supplied assertions/timing and only existing local path adapters. Profile Back preserves target120 / clicked221. `supplied-friends.txt`, `.json`, `supplied-observations.json`. |
| Actual route Back with unavailable layout | Existing unchanged `../friends-correction/friends-live.cjs` passes on final source: zero-height return later restores120; current connected portal host, focus inside and Feed inert all true. `friends-live.txt`. |
| User scrolling and dismissal lifecycle | The same probe preserves user310 through a later resize; dismissal while restoration is pending retires the target, reopen starts0, reload remains closed, and isolation/body locks release after exit. |
| Required frontend build | Prebuild, Vite and postbuild PASS; 18 contract checks, 9526 existing freeze checks, 69 text assets and zero forbidden bundle findings. These are the required build gates, not a historical-suite restart. Existing large-chunk/npm-environment warnings remain. `build.txt`. |
| Targeted ESLint and whitespace | Both changed frontend files pass with exit0; `git diff --check` passes. `lint.txt`, `verification.json`. |

Browser work used isolated local Chromium with mocked accounts/API, blocked unmatched API/external traffic and WebSockets, and empty Vite environment. The fractional DOM fixture models physical-pixel quantization through CSS zoom; it is not a new native Android observation. All final evidence follows the final executable change. Reproduction steps are in `replay.md`.

## Carried evidence and limits

IR-FB1-01/02/03, prior IR04 detached-host correction and affected modal evidence carry from exact review `9b576644ab5ae1b9bd3cae6be4ca93b5f31c0145` and its predecessor. Search, IME, comment acknowledgments, clipboard, nested Reader/Share dismissal, Inbox isolation and no-blind-toggle behavior are untouched. No repeated baseline suite or new native implementation from iMac is included.

The previously ambiguous additional iMac session-reset/zero-height probe remains unexplained and explicit; the passing controller session tests do not retroactively resolve it. Successor WebKit review and native verification remain pending. Broader accessibility, live recovery/social writes, missing fixtures, notification/media routing and store obligations are not certified by this correction.

Both exact-R8 installation/preflight receipts were read separately: Android `743e48c52430c3917ff20e3184b1e2e36dfdccf4` and iPhone `9b55b6a709235a7b1ba3b8216a759ff4691cb42c`. They agree on R `aa0044689e4a893eb059b29e0f032c54745fc98a`, C `3e4fb601cef7b55cd6be137a24e5f5ecf870a325` and frontend `0dd4646e7d51d75fcaa22e845b24425600a2c92c`. Android account30/six drafts and iPhone account28/four drafts were preserved at their respective installation boundaries; those counts are historical receipts, not a fresh replacement-boundary inspection. Installation success remains separate from the open Friends defect in installed R8 and owner acceptance. Server retains responsibility for its own independent receipt reconciliation.

Verse-owned activity remains native Verse activity even from Main. Native delivery and same-event Overview aggregation, authorization/preferences, missing integrations and pagination/reply continuation remain deferred/unverified as recorded in `../verse-activity-follow-up.md`. No R8 notification/retry/pagination contract was changed. Separately deployed website W/Aesthetic is preserved.

## Handoff

Ready for iMac exact-source delta recheck, carrying unaffected evidence, then coordinator/server assembly. No successor app build or installation, phone access, owner interruption, account action, rollout, deployment, environment change, migration, collector or protected replay occurred. The owner continues naturally on installed R8; no retry checklist is requested. Any later replacement must await the matching reviewed combined candidate and a coordinated safe stop with fresh preservation checks. Automatic deployments remain disabled.
