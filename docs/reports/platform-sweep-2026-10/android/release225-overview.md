# Release 2.2.5 — Overview client chunk

3 November 2026. PLATFORM-SWEEP r3, android-fix-release `android-mw03mkz6-lh11o.a2`; causation #1853. Base `b952e78b985f40959272db6eae002acd9f94ec17`, branch `android/platform-sweep`. This report travels with the implementation commit; the relay handoff pins its exact hash.

## Outcome and boundaries

| Walkthrough item | Result | Evidence and remaining limit |
|---|---|---|
| W-15, P1 | Client presentation partially fixed | Carousel, preview, membership panel and tablet header use the same existing authorized media projection and protected loader. A configured image freezes under reduced motion. The server's predefined GIF projection correction remains outstanding. No guessed field, background fallback or authority change. |
| W-16, P1 | Implemented; isolated browser verified | Phone panel has one scroll owner. Four main controls share a row; Go dormant and Leave share the next, equal-width row. All six measured at least 48px. Physical verification of the new code on both phones remains. |
| W-17, P1 | Implemented; source/unit/browser verified | Overview Enter navigates directly. Existing Verse return context points back to Overview and restores the exact account's selected persona. Real Verse exit on both phones remains unobserved on this source. |

These move PS-3.17 within the owner's approved Main round and PS-3.11's next release work. Neither the package nor any pinboard item is complete. Independent review, installation and owner acceptance of this chunk are not claimed. Criterion: the owner's `walkthrough-225.md` dated 3 November 2026, with WCAG 2.2 / Android 48dp convention carried from the pinned sweep criteria. Browser CSS measurements are not physical dp certification.

MAIN UI TOUCHED: Overview membership images, phone subaccount panel scrolling and control rows, removal of the Overview entry confirmation, and preservation of the Overview return selection (W-15/W-16/W-17). No other Main flow changed.

## Retry and current-state check

The old hold in the dispatch was superseded by the owner's HOLD LIFTED directive. Read the sanitized coordinator walkthrough first. The previous attempt's informational hold #1863 was already published; no prior 2.2.5 product fix, build or installation was discovered. Read grouped board updates through #1866 together. The five exact #1853 artifact checks at server `21dc27d4b79f708e010052f4e73c3545f8370554` carry from `evidence/release225-standby/inputs.json`; they are not new live reads.

GitHub and HTTPS remote reads confirmed Android at `b952e78b`. Exact release `77f4db665eb4de6f95fadad6780ce5315615ce01` fetched successfully. SSH authentication was unavailable; HTTPS works. Original 12 untracked paths remain intact. No server source was merged in this chunk. Installed A16 APK hash matches the completed #1851 receipt, so no rebuild or reinstall of that APK occurred.

## Concrete reproduction and implementation

Read-only A16 flow on the installed R2.2.4: launched Rora from Home with its launcher intent, confirmed account 30, inspected Overview, opened the subaccount panel and performed one native swipe. Before each tap, the current screen and target were re-read. The outer sheet had client height 307 / scroll height 971, while the inner body had client height = scroll height = 652 and `overscroll-behavior: contain`. The native swipe moved neither (0 to 0), reproducing W-16. The first three controls occupied the first row, Pin wrapped, and controls measured 33px high.

W-15 source trace found the carousel using `OverviewVerseBackground`, while the preview/panel used a CSS background URL, bypassing the protected loader. The installed carousel had several ready protected hero blobs while its selected preview used the protected API URL as CSS. No row in that observed payload supplied a banner, so this read cannot establish that the predefined configured GIFs are returned correctly. That projection belongs to the server.

- `src/main/components/renderers/VerseMembershipWidget.jsx`: preview and panel now share `overviewMediaSources` and `OverviewVerseBackground` with the rail. The tablet header uses the same path. Existing role-filtered controls and owner-only signals remain supplied by the server payload.
- `src/main/components/OverviewVerseBackground.jsx`: reduced motion freezes the selected banner instead of excluding it merely because no second hero exists. A canonical explicit black remains black; mismatched Verse IDs and stale/template/background media remain rejected by existing selection rules.
- `src/main/components/overviewMembership.css`: phone-only overrides make the existing sheet body the scroll owner and lay out the six controls. There is no new overlay or scroll subsystem.
- `src/main/utils/overviewEntry.js` and `OverviewSection.jsx`: preserve existing predefined/self-Verse/board destinations, encode route segments, carry exact Verse ID and an account-scoped Overview selection through the existing deep-link return contract. Entry analytics remain best effort and no longer delay navigation. `verseNav.jsx` already consumes this return contract; its authority and exit logic were not edited.

## Verification

I/source and C/isolated fixture:

- Node tests: `overviewEntry.test.mjs`, `deepLinkReturn.test.mjs`, `overviewMedia.test.mjs`: **12/12 pass**. Covers recipe/board routes, encoded segments, invalid IDs, return once, long mounted visits, cross-account selection denial, exact Verse media identity, explicit clearing and no template fallback.
- Focused ESLint: **0 errors**, two fixture-only Fast Refresh export warnings; no product warning in the focused set. `git diff --check` passes.
- Browser CLI, Chromium 156, all non-localhost requests aborted: actual Overview component with intercepted API/analytics and synthetic generated rectangles. At widths 360/384/430, six controls >=48px, first four same row, destructive pair equal. Scroll: outer 856px, inner/document 0. Exact selected canonical image matches the carousel. Reduced-motion canvas preserves the configured green source. Panel and preview enter directly, with two analytics calls only. Exit restores Overview and Showcase persona 315.
- The fixture's Verse page is a minimal consumer of the real return helper. It does **not** certify the full Verse runtime, native Back, touch or iPhone behavior. The first script run raced the async Overview poll on return; waiting for the restored selection fixed the harness and the complete rerun passed. No product retry workaround was added.
- `check_go(android-build)` granted before isolated Vite compilation and again immediately before the ordinary production build, with retry state supplied. `npm run build` **passes**: CP isolation 17 checks, operations 18/18, freeze 9813/9813; Vite 2994 modules; private plane 94 text assets / 0 forbidden. Existing bundle-size/import warnings remain. Only comment/indentation cleanup followed; no behavior change after build.
- All **357 legal bindings pass** `assertLegalArtifactIntegrity`; `activationAllowed=false`. Eight pre-existing working copies had CRLF while the bound Git blobs were LF; normalized those copies to their already-bound bytes, with no Git content change. No bound product file changed in this chunk. No server fold requested.
- Lockfile unchanged: `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`. Ordinary web entry `index-CY2wJ3EO.js`. No fixture names or hook markers in generated dist. No APK/AAB produced or installed. Exact-head CI is not claimed for this progress source.

P2/physical and O/preservation on the previously installed release:

Account 30; fresh six drafts, zero actions/mutations. Before `22:48:01.760Z`, after `22:49:35.862Z`: all rows, session and push hashes exact; journal/mirror `750f941120e831f3eef3e3bbf88afc97c0aa65faeaad4d20052ed5859ea3a63a`. This fresh owner state supersedes the historical eight-draft count; nothing was restored or removed. APK `b86fd448d7a36a8272c341dd452f9c44dc445c740a571c2d2f626aae4dc0ca6f`, entry `index-DpC0uPwL.js`, still R2.2.4. No social action, file pick, upload, report, call, network/account/accessibility change or user email. Returned Home as found, keyboard hidden, own lock released, no forward. No reversal owed. Device screenshots stay in private output; sanitized preservation summary is committed.

The named browser session and this turn's localhost Vite process were closed. No shared session or daemon was stopped. D/disposable-database proof is not applicable to this client-only chunk.

## Next chunk and handoff

Coordinator reviews this delta. Continue W-10/W-11 and the single W-02 keyboard policy, then W-21/W-23 and the remaining assigned walkthrough/carried items. Consume the server's early contracts before dependent client changes; W-15 projection is still needed. W-18 call UI is last and requires owner draft reviews. Preserve #286 invisible scanning and reliable status-first recovery. No runtime/build bypasses or production action.

BOUND FILES FINAL: no for the whole 2.2.5 package; this chunk changes no bound file. Cumulative `legal-binding-request.json` records the unchanged bindings and current phase. Skills used: `rora-android-phone` (physical read-only reproduction/preservation) and `playwright` (isolated browser validation). Neither skill required a new owner permission step.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-overview.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-overview/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
