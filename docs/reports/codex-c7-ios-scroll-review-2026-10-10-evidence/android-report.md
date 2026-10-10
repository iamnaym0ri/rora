# C7 R2 — latest-message scrolling repair

## Disposition

**SOURCE FIX VERIFIED; REVISED PHONE ACCEPTANCE PENDING.** Proposed source **8d7dac39fa3d1f184936b67b1d6423c270127b42**, frontend tree **0189f23b7545fe5ba32315900edc5c7eac4e9595**, on guarded `android/c7-reconnect-fix` in `C:/rw/c7reconnect`.

This extends client C `caf423b2f4fd4d6ab202467500c793b26f311a9c` for the next coordinated candidate. It does not supersede the installed candidate. Android remains **pr-12 / R 1605270d40847ee95a9d9c869b7c0fa3496cd683 / revision 2**, combined frontend `21f1ab9f43597c8418f3456e8425e307145f4cd1`. No APK build, installation, backend edit or deployment occurred for this repair. The server's combined frontend includes its documented contract-test correction; this source tree must not be described as that combined tree.

## Observed defect and cause

During authorized C7-A R2, immediate Jump after a canonical Verse return passed with normal motion. Under an explicit installed-WebView `prefers-reduced-motion` override, it reached the bottom and subsequently ended **337.6px above it**. The failure reproduced twice. This exercises the installed app's reduced-motion branch; it does not certify Android's OS preference plumbing.

The accepted early-Jump correction correctly cancelled the old reading anchor. However, the reduced-motion path then made only one bottom assignment. The captured media `load` handler could run before React's final row dimensions. The existing row ResizeObserver was restricted to an active restoration anchor and disconnected after its initial interval. With that anchor cancelled, late row growth could leave the latest message below the viewport. The normal-motion completion snap happened to cover the physical sample's timing; a controlled delayed-layout reproducer failed both motion modes on the old hook.

Preserved physical evidence: `jump-reduced-webview.json` and `jump-reduced-trace.json` in the sibling `r2-latest-scroll` evidence folder. The trace includes row/scroll height changes after the initial bottom position, including a 338px gap at approximately 1,938ms. The original physical failures remain failures on pr-12; source tests do not relabel them.

## Correction

Only `src/main/messages/hooks/useMessageScroll.js` changes application runtime:

- Record the latest-message destination when opening at latest or explicitly using Jump. Clear it when restoring an older reading position or when the reader takes control through existing touch, pointer, wheel or navigation-key handling.
- Continue observing message-row dimensions while the conversation is mounted. An active older-reading anchor retains its existing bounded restoration behavior. A latest destination follows late row growth after smooth scrolling finishes, including growth after the initial settle interval.
- Use the same destination during layout-induced scroll events so browser anchoring cannot convert late media growth into a false older-reading position.
- Disconnect the observer when its effect is cleaned up. Preserve the existing smooth-scroll completion, older-page ownership cancellation, reduced-motion path and message-load behavior.

No extra persistence delay, network request, journal change, native interface, authentication change or backend contract is involved.

## Focused verification

Evidence: `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r2-latest-scroll/`.

| Check | Result |
| --- | --- |
| New post-load row-growth reproducer on old runtime, normal/reduced motion | **2 FAIL**, both at the post-growth bottom assertion; retained red log and traces |
| First corrected focused run: both growth cases plus edit exclusion | **3 PASS** |
| Affected Chromium history/navigation file, including early Jump, late-media anchor, user takeover, edit exclusion and older paging | **14 PASS**, 3.1 minutes |
| Owner-requested automatic latest scrolling: initial open, fresh mocked incoming row, late dimensions, then preserving an older reader on another arrival; normal/reduced motion | **2 PASS**, 43.8 seconds |
| `olderHistory.test.mjs` and `c6MessagesPolish.test.mjs` | **13 PASS** |
| ESLint of changed runtime hook and `git diff --check` | **PASS** |

The final file has 16 cases: the 14 affected cases and the two subsequently added automatic-scroll cases were run in those two groups. All browser traffic in these source checks used local fixtures. The first red command named a nonexistent Chromium project and is retained as a harness error; the corrected red command ran the default Chromium project and produced the two real failures. No full baseline suite or interim APK was run.

## Required review and affected physical reruns

Through the owner/coordinator, request iMac review of this exact source and focused WebKit coverage. The next combined candidate remains the coordinator/server's responsibility. Preserve the prior journal, removal, recovery and server fixes, and the applicable server test correction.

On the agreed revised installation, rerun only affected scrolling behavior:

1. Open a conversation at latest and retain the bottom through late media dimensions.
2. Fresh incoming message while already at latest; preserve position when reading older messages instead. A live send requires fresh server readiness and the coordinated cue.
3. Back from canonical Verse/profile to an older anchor while media settles; finger takeover must win.
4. Immediate Jump after Back in normal and reduced motion, retaining the **2-second / 2-pixel** initial acceptance bound and remaining at latest through later layout. Distinguish actual OS preference from an instrumented media-query override.
5. Confirm older pagination and edit-mode Jump exclusion remain intact.

Carry independent R2 recovery/removal/reconnect and incoming-video evidence forward within its actual scope. Photo312 remains closed. Do not replay0947aa67 or20dcb1ce. Source verification is not permission to install or deploy this proposal.
