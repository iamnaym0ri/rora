# C7 Android journey repair — source handoff, 2026-10-11

## Disposition and exact identities

**Two confirmed defects are corrected in proposed source and pass focused local verification. Neither is closed on a repaired phone.** Request exact-source iMac review, then coordinator/server consideration of a combined repair candidate. No installation or deployment is requested by this publication.

| Identity | Value |
| --- | --- |
| Proposed client C | `ae96171b9248c3e730eb6c267ce483c2c55ed524` |
| Proposed frontend tree | `d425efa76a30e8953d72ec6114b87b370b731bc4` |
| Proposed root tree | `72081cd505d44c49006781799b48ad0ab0ffd964` |
| Source parent | Accepted C `afe687f6a2f644bf8d8d277c134998f3ec97de11` |
| Guarded publication branch | `android/c7-journey-repair` |
| Isolated checkout | `C:\rw\c7journey` |
| Installed Android, unchanged | **pr-15 / revision 5**, R `73e1f01db954f3ff482d79ee545d76d8c688e412` |
| Installed combined frontend / root | `6c1ef2825fad1a171e7ba5045f145ecfc80eb62a` / `e5e09ad760ffc5973eda6542b2f5c6df4bce6743` |

The later documentation head contains this report and evidence; it is not C. This source proposal succeeds accepted C for review only. It does not supersede R5 installation/control, old source receipts or physical evidence. R5 differs from source parent C only in `savedSubmissionsLive.test.mjs`, a server contract-test correction: retain that correction during integration. No backend source is imported into this client branch.

Receipt: [android-journey-repair-source.json](../mobile/product-readiness/c7-2026-10-08/android-journey-repair-source.json). Evidence directory: [journey repair evidence](codex-c7-journey-repair-2026-10-11-evidence/), called `E/` below. `source-verification.json` pins changed blobs, unchanged runtime paths, control receipts and evidence hashes. `client-repair.patch` is the complete five-file source/test delta from accepted C.

## Findings ledger update

This is an update for the server-owned `findings-ledger.json`, not a competing replacement ledger.

| Finding | Expected / reproduced behavior | Root cause / correction | Status |
| --- | --- | --- | --- |
| ANDROID-R5-FULLSCREEN-BACK | First Android Back exits video fullscreen while retaining its conversation. On pr-15 it closes the conversation to the list while `document.fullscreenElement` remains VIDEO with zero-size hidden bounds. | Native Back ran registered layers/modal/history without checking DOM fullscreen. New per-mount helper consumes Back while requesting/awaiting `exitFullscreen`; only a subsequent Back reaches normal layers. Rejection/synchronous failure keeps the underlying layer and shows actionable feedback. | **SOURCE FIXED, physical rerun pending** |
| C7-R5-LOOKINTO-VERSE-RETURN | Enter Verse, allow canonical detail, first Back to Verse inbox, subsequent Back to the original Main Look Into thread and reading position. R5 instead returns to Main DM list. | Enter Verse omitted the existing conversation snapshot and deep-link origin. It now records both. Look Into restoration restores the anchor and selected reply target. The general conversation-reset effect no longer erases a target just selected by the Look Into open/restore path. Legacy committed rows expose message IDs to the unchanged anchor hook. | **SOURCE FIXED, physical rerun pending** |
| Associated displayed-name mismatch | Physical Look Into title `iamnaym0ri`, Verse title `missMakim4`. | Look Into service chooses `profiledata.displayName || username`; Aesthetic phone DM normalization chooses `profiledata.name || username || thread.title`. Local fixture proves the same thread/peer can display different names with this policy. Actual account30/Verse1 mapping remains requested through owner/server. | **UNRESOLVED MAPPING; wrong-thread navigation not proved. No name-policy/backend patch.** |

Physical evidence remains at Android publication `b0e8b60aa9028d4bd4ba8a1e2f9c9e30e13ccc13`, branch `android/phase8b-device-testing`:

- `docs/mobile/product-readiness/c7-2026-10-08/android-r5-physical.json` (blob `ac818dc4b5751db6c74ce4d406dfbd915147fc62`).
- `docs/reports/codex-c7-android-r5-results-and-handoff-2026-10-11.md`.
- `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r5-physical-20261011/fullscreen-confirm.json`, entered/first-Back PNGs, `verse-return-confirm.json`, `verse-return-exit.json` and `lookinto-header.json`.

The first Verse Back is intentionally the detail-to-inbox step. The subsequent Back caused the Main-context failure. The fix retains that two-step history structure; it does not claim that one Back exits the entire Verse. Existing explicit Verse exit also returns the saved context, using the existing deep-link mechanism.

## Complete source delta and platform reach

1. `src/platform/fullscreenBack.js` — new small asynchronous exit guard; repeated Back while exit is pending stays consumed, even if the DOM element clears before its promise settles. No fullscreen means immediate fall-through. No listeners/timers or route rewrite added.
2. `src/platform/NativePlatformBridge.jsx` — invoke that guard before registered layers, modal Escape and history/minimize. Error uses existing toast utility. This handler is behind the existing native guard; Capacitor's installed `App` contract identifies `backButton` as **Android-only**. This does not change browser Back or claim to control iOS native video presentations.
3. `src/main/messages/MessagesSection.jsx` — shared Android/iOS/browser Look Into return context, selected-target ownership, and legacy row anchor IDs. Existing channel/work/self-Verse query construction is retained. Main/profile/shared-post paths reuse their existing snapshot mechanism. `useMessageScroll.js`, `nativeKeyboard.js`, `verseNav.jsx` and `AestheticPhoneMessages.jsx` are unchanged. Native Look Into renderer scrolling is not certified by the legacy fixture.
4. `src/platform/fullscreenBack.test.mjs` — six regression cases. Wiring checks execute the actual registered bridge callback, with browser/plugin boundaries stubbed; they do not merely test a separately rewritten priority list.
5. `tests/visual/messages-profile-return-history.spec.ts` — test-only wait correction in the shared-post Back case: wait for the canonical post route and visible Close post control before Back. Reading-position/count/tolerance assertions remain intact. The initial run matched the transient entry route and returned too early; its failure log/trace are retained.

All runtime changes are functional fixes. No cosmetic change, API contract, authentication, account-generation, storage/journal, native orientation, zoom, signing or backend change is included. The earlier R5 UI/portrait/connection work and all recovery protections carry by unchanged source. Selecting a different Look Into thread still goes through its explicit open/reset path; leaving Look Into still clears the reply target.

## Focused verification and negative controls

| Verification | Result / evidence |
| --- | --- |
| Back/platform contracts | **28/28 PASS**, `E/fullscreen-and-adjacent-pass.txt`: new six plus history, layer dismissal and native boundaries. Includes rejection, missing API, rapid Back, ordinary modal/history/minimize and independent remount state. |
| Same callback tests against exact old bridge | **4 expected fullscreen failures, 2 unaffected passes**, `E/fullscreen-baseline-negative.txt`. Old callback goes into layers/navigation instead of fullscreen exit. |
| Actual browser video Fullscreen API + production helper | **PASS**, `E/fullscreen-browser.json`: VIDEO enters fullscreen; helper exits without route change; subsequent call falls through; manual DOM fullscreen exit leaves subsequent Back available. Synthetic canvas stream, desktop Chromium155, no native-device certification. |
| Legacy Look Into history Back / explicit Exit, normal / reduced motion | **4/4 PASS**, `E/history-*-positive.json`, `E/exit-*-positive.json`. Wheel to latest then older reading; exact synthetic thread `look-aesthetic-1` requested in Verse; row20 offset -73.203125px restored exactly; deliberate earlier-row growth leaves <1px drift; next in-app Back reaches the Look Into list. Reduced motion is browser emulation. |
| Live rendered reply-target state after return | **PASS**, `E/selected-target-positive.json`: snapshot target9101 and actual rendered active target preserved before/after/after growth, not merely a saved intent field. |
| Same local journey against exact old MessagesSection | **Expected FAIL**, `E/history-baseline-negative.json`: same correct destination thread request, then Main `phoneView=list`, rail `dms`, no reading anchor. Old file temporarily substituted only in the isolated checkout, then exact repaired bytes restored. |
| Adjacent actual app tests | **6 distinct cases PASS**: profile return with newest mine/theirs, shared-post Back, partially-visible anchor with late media, immediate Jump normal/reduced. `E/adjacent-return-tests.txt` has 3 PASS plus the initial test synchronization failure; `E/adjacent-return-rerun.txt` has the corrected case plus 2 profile cases PASS. Do not describe the initial suite as unmodified/all passing. |
| Source hygiene | `git diff --check` PASS; exact five-file delta and unchanged source blobs in `E/source-verification.json`. No APK/build replacement or broad baseline suite. |

Local tests use disposable browser sessions and mocked API fixtures. CLI probes block external requests and all WebSockets (the resulting Vite HMR warning is a harness consequence). `prepare-cli.mjs` derives fixtures from the repository helper; `prepare-matrix.mjs` generates the four executable CLI journeys. `E/README.md` gives reproduction commands and limits. A reused CLI session initially stalled during navigation; a fresh isolated session per case resolved that harness issue. An early top-of-list probe was not used as older-reading proof; final cases explicitly establish row20 and scrollTop1568 before departure.

## Identity mapping, current control and cleanup

Actual mapping requested: account30, Verse1, thread `50a596f5-9edb-40b9-8550-f450a7908417`, counterpart ID and profile `name`/`displayName`/`username` versus Look Into summary. Owner confirmed relay; response has not arrived at publication. Do not reinterpret the fixture alias proof as that server response.

At 21:00:33.815–21:01:05.091 UTC a read-only attempt against the already-backgrounded phone could read loaded entry/session identity, but its journal snapshot did not complete. It stopped before any API mapping read. `E/identity-mapping.json` is **INCOMPLETE**, not a fresh zero-pending result. No launch, foreground navigation, API request or mutation followed; its ADB forward was removed. Do not reuse it as a safe-boundary inspection. The last successful phone cleanup remains the published 20:23:41UTC R5 physical record: account30, original signer/session, three preserved drafts, zero durable actions, no instrumentation, phone Home. No new owner phone actions were requested during this source repair.

At the publication boundary, one fetch obtained server `0d58d6450b96115670b8263619ea077fea0126bb` and iOS `607ecc758e981f948143b937e71c416f84b7c9f2`. Server control retains current non-superseded R5 and reconciles Android's 14 PASS/2 FAIL/6 NOT_RUN groups. iOS now publishes its R5 installation/preflight; it has not reviewed this successor. See receipt/blob hashes in source verification. Server preparation/documentation does not change the installed app.

Own CLI browser and Vite processes stopped; local ports47831/47832 no longer listen. No production collector started. Existing primary worktree edits and other worktrees preserved. No phone setting, draft, session, signer, installed artifact, production or Fable change.

## Smallest affected owner journeys after reviewed candidate/install

1. **Existing video → fullscreen → return (Android):** first system Back exits fullscreen and retains the same thread/video; subsequent Back closes the conversation normally. Include a rapid double Back and on-screen fullscreen exit, adjacent modal/composer Back as available. No fresh media send required.
2. **Look Into → Verse → return (both applicable clients):** existing already-read legacy fixture; capture intended/routed/resolved thread and peer IDs independently of names; park at an older row; enter/canonicalize; Back to Verse inbox then Main, and separately explicit Exit. Confirm same thread, selected target, reading position, then normal list Back. Actual native channel/work renderer only with a valid existing fixture; otherwise NOT_RUN.
3. **Adjacent reading/edit check:** one existing Main profile/shared-post detour and early Jump; verify media settling does not pull the reader, composer and ordinary Edit-Cancel remain usable. Carry unchanged historical evidence; fresh arrivals/manual-reentry/live late-growth still require their separate coordinated window.

Exact-source iMac review is the next source gate. Fullscreen native behavior, native Look Into, physical motion settings and successor installed acceptance remain pending. Missing/extreme-name fixtures, continuous-IME/tight-scroller coverage, calls, live inbox actions and broader accessibility retain their existing NOT_RUN/deferred status. The central server journey map remains the overall product coverage authority.

Preserve Photo312/event1917, Video323/event1928 and closed recovery/cardinality proofs. Never replay0947aa67 or20dcb1ce. Overall R5 affected acceptance remains not PASS until the open defects are closed on the agreed replacement.
