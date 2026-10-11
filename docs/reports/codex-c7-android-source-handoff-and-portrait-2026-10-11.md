# C7 Android source/evidence handoff and portrait successor

## Coordinator disposition

**Source handoff complete; installed Android remains pr-14 / R4 / account 30.** The requested `233e00c4` proposal is preserved on its published branch. A subsequent owner request to prevent rotation adds one Android manifest attribute in a separate successor. Neither proposal is installed or a combined release candidate. No phone access, new traffic, collector, build, installation or deployment was performed for this handoff. iPhone retains the owner slot.

| Identity | Exact value |
| --- | --- |
| Installed R4 R | `f68cfcbfa0cc1cd392928c4f02184bbca8de5451` |
| Installed R4 C | `41d97a3a574d97d79fa651478e250cd389ee4be3` |
| Installed combined frontend | `6336fb88af7e7dfd6b99d4bfd94aca8ae9a3051f` |
| Installed root | `62fbfeed7dca34eb1b90fd0923f07b6536627c3a` |
| Preserved UI/zoom proposal C | `233e00c47cd90f2b9936176c47b56907a5d6ef57` |
| Preserved proposal frontend | `1b3396484a3ed399fc8a663796d5d90e06a1df57` |
| Preserved branch | `android/c7-inbox-header-row` |
| **New portrait successor C** | **`b13a92a2802b95c3536d74e4a9f093daaa69ceca`** |
| **Successor frontend** | **`aa08da8909dd7132bda1bbc280cf3064da7d8dc1`** |
| Successor root | `cc011e5eee38ec4b2e76f5aeda255d516deb948e` |
| Successor branch | `android/c7-portrait-lock` |

The successor adds only `android:screenOrientation="portrait"` to `.MainActivity`. It proposes supersession of `233e00c4` for the next repair batch; it does not supersede accepted R4. The original branch remains pinned. Exact-source review and a coordinator-selected combined candidate are still required. iMac can carry shared-runtime evidence by the unchanged web/config files, while explicitly accounting for the Android-native delta. No iOS orientation source was changed by Android; the owner’s app-orientation preference should be relayed to the iOS owner for its platform disposition.

## Published records to fetch

All paths below are repo-relative and committed on `android/phase8b-device-testing`. The immutable publication commits identify which records to read even if later documentation advances. The verification file in this handoff resolves 31 selected references against published documentation head `c4e5f7f9449c4047f5807908ce6f20097bc91d03`, recording their Git blob IDs and SHA256 of committed bytes.

| Records | Publication |
| --- | --- |
| [R4 inbox/Edit-Cancel and header/Look Into report](codex-c7-android-r4-pass1-and-header-polish-2026-10-11.md); `docs/mobile/product-readiness/c7-2026-10-08/android-physical-pass1.json` | `f98d4643b7846b3c533d0070a01c1cd72a5ef022` |
| [UI/zoom report](codex-c7-android-core-status-and-zoom-2026-10-11.md); `docs/mobile/product-readiness/c7-2026-10-08/android-ui-polish-source.json` | `660b1ce27ad61d83106deb4a4736afedf6026e94` |
| [Core functional completion](codex-c7-android-core-finish-2026-10-11.md); `docs/mobile/product-readiness/c7-2026-10-08/android-core-status.json` | `c4e5f7f9449c4047f5807908ce6f20097bc91d03` |
| [R4 installation report](codex-c7-android-install-r4-2026-10-10.md); `docs/mobile/product-readiness/c7-2026-10-08/android-install.json` | `2695e3fab2c25597280ddf4800a776d8ce4398d2` |

The original `android-ui-polish-source.json` continues to describe exact `233e00c4`; it was not silently repointed. The new `android-source-evidence-handoff.json` identifies both that proposal and the portrait successor.

Evidence abbreviations in this report resolve beneath:

`docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/`

- **H**: `r4-pass1-hands-on-20261011/`
- **A**: `r4-pass1-20261010/`
- **U**: `header-polish-local-20261011/`
- **Z**: `zoom-policy-20261011/`
- **F**: `r4-core-finish-20261011/`
- **S**: `source-handoff-20261011/` — this handoff’s verification, exact patches and reference hashes.

## Recorded owner requirements and complete runtime delta

The header/filter request is retained verbatim in **H/owner-observations.jsonl**, received `2026-10-11T01:43:05.280Z`: place Inbox/Rora Main opposite the right-side controls; keep selection filters visible on one row and cap their size before wrapping. **H/owner-enlarged-header.json**, its PNG, and `enlarged-untouched.json` retain the actual fontScale 1.5 failure: header height 120.711px, title/actions on different vertical lines, filter height 61.42px/two rows. This was a new owner layout requirement after R4’s earlier reachability repair.

Other owner instructions retained in the conversation and preceding reports:

> reduce the size of the enter verse and the info button in the look into so the username can show fully intead of trailing off

> all testing done? the important stuff? not talkback or enlarged text. Also disable zooming in the app for quality control

Latest additional request:

> Also i noticed when i tilt phone , if i dont have auto rotate disabled it rotates the app and the UI breaks since it wasnt designed for all that soo lets remove that please , the app must never rotate regardless , just keeps its UI as it is

The default functional priority is recorded in **H/owner-observations.jsonl** at `2026-10-11T01:45:53.529Z`. The later core-functional scope supersedes the older limited-window wording for work already performed. Broader TalkBack/enlarged-text acceptance is **deferred**, neither passed nor silently waived.

### Runtime changes from installed client C to preserved proposal 233e00c4

| File/change | Classification and platform reach |
| --- | --- |
| `rora-frontend/src/main/main.css`: phone inbox header kept on one flex line; left title column centered opposite right controls; kicker margin removed; local header-control font caps | Cosmetic alignment/owner layout policy. Shared Android/iOS and narrow browser phone layout. Title labels can stack within the left column. |
| Same CSS: six filters stay in a 32px row; padding/gaps reduced; filter and badge font sizes capped using existing `--rora-text-scale` | Owner-requested single-row layout with functional reachability constraints. This replaces R4 wrapping; it does not claim the original hidden-filter defect was still present in R4. Content/row text continues to follow system enlargement. Tab keyboard behavior, roving tabindex and selected panels are unchanged. |
| Same CSS: Look Into actions compacted to 32px; Enter Verse 122px minimum removed; narrower spacing, 36px avatar, no extra avatar margin; names wrap without ellipsis | Cosmetic compaction plus full-name readability. Shared phone Look Into headers, including legacy and native presentation. Back remains 40px. Main DM call controls and desktop/tablet sizes are unchanged. |
| `rora-frontend/capacitor.config.ts`: explicit `zoomEnabled: false` | Bundled Android/iOS policy. Capacitor already defaults to false; this makes intent explicit. No OS accessibility preference changed. |
| `rora-frontend/vite.mobile.config.mjs`: mobile HTML viewport sets min/max scale 1 and user-scalable=no | Bundled app zoom behavior policy. Website HTML/zoom remains unchanged. No touch interception or Java/Swift implementation added. |

The only other files changed by `233e00c4` are focused tests: `tests/visual/inbox-large-text.spec.ts` and `tests/visual/mobile-messages-phase3.spec.ts` under `rora-frontend/`.

### Additional runtime change in b13a92a2

`rora-frontend/android/app/src/main/AndroidManifest.xml` now fixes `.MainActivity` to portrait from launch. Previously orientation was unspecified; existing `configChanges` handles configuration changes but does not prevent rotation. The activity hosts Rora’s Android screens, so this also applies when opening a deep link or returning to the app. There is no orientation plugin/runtime override in the checked source. Shared JS/CSS, keyboard handling, manifests’ other attributes, signer and storage code are unchanged.

This is an Android functional correction for the owner-reported rotation/layout break. The implementation uses the platform’s [portrait activity orientation](https://developer.android.com/guide/topics/manifest/activity-element#screenOrientation). It does not control external camera/picker/share activities, the browser or iOS. Android/OEM large-screen and multi-window policies can override orientation restrictions; a universal guarantee on every display is not claimed. Target API remains 36; no tablet compatibility opt-out or resizability change was introduced. The A16 portrait behavior must be accepted on the next agreed installation.

**S/complete-runtime.patch** contains all four runtime files relative to R4 client C. **S/portrait-additional.patch** contains the single-attribute delta relative to `233e00c4`. `useMessageScroll.js`, `nativeKeyboard.js`, `durableRecoveryStorage.js` and `reliableActions.js` remain unchanged; the verification records their hashes. Backend, account and recovery contracts are unchanged.

### Separate inherited inbox row/footer correction

“Filter row” above is distinct from the accepted R4 inbox **item footer** repair. The earlier [row-layout report](codex-c7-android-inbox-row-layout-2026-10-10.md) and `docs/reports/codex-c7-inbox-row-layout-2026-10-10-evidence/` document that functional repair already in C `41d97a3a` and installed R4. Its footer/metadata/action wrapping and keyboard ownership correction carry unchanged in both proposals.

That investigation used valid representative mention/conversation/invitation data and actual components. At 384px/150%, MAIN metadata collided with Mark read or Accept; 320px/200% had additional unreadable metadata and keyboard activation defects. The bounded correction allows footer metadata/actions to reflow and gives nested controls their own keyboard ownership. Its source evidence covers four layout cases/12 row variants, two keyboard-ownership cases and two adjacent header/list/gesture cases. Those eight scoped passes include documented harness corrections and are not physical enlargement or production mutation certification. Matching iMac review was `fbce96de8331ff0f16eb01a2b6d53b880cfb14d7`.

## Focused verification and negative controls

These prior checks are carried by unchanged source; unrelated suites were not repeated.

| Check | Evidence/result and limit |
| --- | --- |
| Inbox header/filter | **U/initial-run.json**: 12 focused passes, widths 320/384/412 and browser text-size-adjust 1/1.5/2. Initial visibility/hit testing before assisted reveal; all six activations, matching panel/roving focus, Arrow/Home/End; populated 99+ header, list access, touch/dismissal. Browser scaling model, not physical OS font-scale proof. |
| Look Into | **U/look-into-final.json**: final focused pass at 320/384/412; name <=2 lines at320 and one at384/412; 32px controls, hit testing, info open/close and Enter Verse route. Earlier geometry-only pass allowed four short lines at320; visual review led to the final spacing correction. |
| Old CSS negative | **U/old-css-negative.json**: two expected failures using accepted C CSS: filter wraps at384/1.5; at320 the username glyph right261.421875 exceeds name boundary128. |
| Harness limitation | Initial Look Into assertion incorrectly expected `data-phone-view=details`; actual UI opens a MobileBottomSheet. Corrected assertion passed separately. These records are not an entirely green unmodified suite. |
| Zoom | **Z/verification.json**: actual Capacitor config loader and Vite HTML transform, disposable Chromium. Unrestricted control pinch scale1→1.789132; bundled viewport pinch/double-tap stays1; ordinary button activation and 235px pan pass. Earlier invalid gesture probes are retained in Z. Native Android/iOS acceptance remains pending. |
| Portrait | **S/verify.py**, **S/verification.json**: namespace-aware XML parsing, old source lacks orientation/new source is portrait; removing the one attribute produces identical XML; only one app manifest/no runtime orientation override; prior runtime files equal. `git diff --check` passes. Source-only verification; no merged manifest, APK or device test claimed. |
| Provenance/reference audit | **S/verification.json**: 31 committed reference hashes checked; two original draft tuples preserved across the recorded transition to three and through final cleanup. No phone read or migration rerun. |

One handoff fetch inspected iOS `0ca07eb70eceed88e8cb309d2c19cd7698643143` and server `9fad1fca452c40032d72746ee0e268f8faf1f519`. These were R4 preparation/reconciliation documentation, not exact review or a combined candidate for the new proposals. No additional polling was performed.

## Exact R4 physical coverage carried forward

The authoritative receipt is `android-physical-pass1.json`, with **H/owner-observations.jsonl** separating owner answers from measured geometry and helper limitations.

### Inbox

- **PASS, normal text:** actual fontScale1.0; six filters inspected before assisted scroll/focus. Owner tapped All, Unread, Requests, Content, Mentions and Social; captured selected panels agree. Existing activity/conversation/friend-request metadata and footers readable. Friend requests are not invitation coverage.
- **PASS, scoped navigation:** owner reported swipes across all sections; All→Unread and final All were captured, not every intermediate transition. Last-row event2 was measured at footer bottom533.939 inside list bottom554.711 after physical scroll (**H/owner-normal-bottom-held.json**). Close/reopen and upward dismissal were reported; earlier capture limitations remain in the receipt.
- **NOT_RUN:** representative live invitation row; Mark Read/Dismiss/Accept/Decline or other nested mutation activation. Focus alone does not close those cases.
- **DEFERRED:** broader real TalkBack speech/activation/system-screen comparison and enlarged-text acceptance. Actual 1.5 layout failure/request is retained. Neither source models nor normal-size passes certify those obligations.

### Inline editors — two renderers passed, third missing

| Renderer/fixture | Passed cases and evidence | Limits |
| --- | --- | --- |
| Main DM form in `src/main/messages/MessagesSection.jsx`; message320/thread210 | Normal Edit with keyboard initially closed and open-starting path, owner sees both buttons, physical Cancel leaves original content unchanged. **H/owner-main-edit-entry.json**, `owner-main-cancel.json`, `owner-main-keyboard-open-entry.json`, `owner-main-keyboard-open-cancel.json`. Action row bottom389.189 < keyboard top474. | No Save. Open-start menu closes IME; Edit autofocus reopens it. Continuous keyboard/tighter-scroller path not separately certified. |
| Legacy Look Into DM form in the same `MessagesSection.jsx`; message `6db3a320-5ea8-471b-9bb9-e5a105a10a74`, thread `50a596f5-9edb-40b9-8550-f450a7908417`, verse1/selfSubaccount12 | Closed/open-start entries, owner visibility, physical Cancel/content preservation. **H/owner-lookinto-closed-entry.json**, `owner-lookinto-closed-cancel.json`, `owner-lookinto-keyboard-open-entry-settled.json`, `owner-lookinto-keyboard-open-cancel.json`. Row bottom388.383 < keyboard top474. | Same IME limit. Account30 retained. Earlier unsettled helper attempt is not the final result. |
| `src/main/messages/components/LookIntoNativeConversation.jsx` native channel/work-discussion editor | **NOT_RUN** — account30 had no qualifying existing fixture. | Main/legacy passes do not certify this third renderer. No fixture manufactured. |

Owner visibility records are Oct11 01:46:36/01:49:19 UTC for Main and01:53:11/01:56:53 for legacy Look Into; Cancel checks ended01:47:20/01:51:02 and01:54:21/01:57:58 respectively. These are received/check times, not independently measured tap timestamps. No post-entry scroll/refocus helper was used. Original legacy text hash remains `c96f9aff39bbd75e9c64eb33d6e3bc90a69982d4aef60007aa4a76ef8757652f`.

## Two installed drafts → three current recorded drafts

This is resolved by intervening evidence, not deletion or another migration test:

1. **install-r4/after-install.json**, Oct10 22:44:31–22:44:40 UTC: two durable drafts, zero actions. **A/entry-preflight.json**,23:16:20–23:16:30: same two.
2. **A/lookinto-edit-controller.json** begins23:29:38.972 with those two. Its ordinary open-keyboard case starts23:29:48.461; **A/lookinto-edit.mjs** taps the previously unused composer. The component’s selection callback records selection0 through the existing draft path. By controller completion23:29:51.468 there are three rows, with the original two unchanged. The exact transaction instant was not measured.
3. The third row is an empty Look Into draft: text length0, reply null, files0, selection0. **A/cleanup.json** explicitly records that provenance. **A/end-journal.json**,23:32:54.201, verifies working and durable raw hashes agree and zero actions. The helper’s strict count-equality failure is retained; it is reconciled rather than relabelled as a clean raw run.
4. All three are preserved in **H/final-cleanup.json**, Oct11 01:57:58.958, and **F/cleanup-complete.json**,03:23:54.501. A separate Main Cancel array-order assertion is resolved by key/account/value equality in **H/main-cancel-draft-order-disposition.json**.

| Account30 draft key SHA256 | Value SHA256 | Provenance |
| --- | --- | --- |
| `7a6277bdb7cf2f43f38b9da2420c8dd4dd420edceaead6a6c008f12372b6980d` | `5ebc17b382991fe026a69c487a771a90171c0f0c48385bda3b4cd3234eb1ae6c` | Original installation row, unchanged |
| `0ef9b5025fa5156b6535723973277ccabcafcea485aec91ec9d90a7a3c6f77c1` | `5ebc17b382991fe026a69c487a771a90171c0f0c48385bda3b4cd3234eb1ae6c` | Original installation row, unchanged |
| `e775a472d58ed462d7bf58ec2d63cde274a603999d29b472b205d605e3d873b8` | `30ffab53af69aa8b620385f4f362159db0ffe0fd561de4a9b11694ea15a3ba0d` | Empty UI-produced Look Into draft during autonomous R4 check |

The installation receipt’s count of two remains correct for that time. No original draft was lost, overwritten or removed; all three are to be preserved at the next transition. Pending-action migration is not certified: no historical pending action existed.

## Affected reruns and remaining gates

On the next agreed combined installation only:

1. Phone inbox title/action alignment and single-row six-filter initial visibility, safe activation/focus, populated99+ header, list/last-row access, supported swipe and close/reopen. Broad accessibility/enlargement remains separately deferred.
2. Legacy/native Look Into long-name headers, info open/close, Enter Verse/Back; available ordinary Edit/Cancel and composer placement after possible header-height changes. Missing native editor requires an existing authorized fixture.
3. Bundled Android/iOS pinch and double-tap suppression with normal pan/tap/swipe/keyboard focus. Desktop/browser zoom should remain available. Native platform evidence remains necessary.
4. **New Android portrait check:** with auto-rotate enabled, launch while sideways, tilt both directions and upside down, background/resume and return from an existing camera/picker flow without sending. App remains upright with usable layout and keyboard; restore original system settings. This is queued, not an owner action now.

Carry the scoped R4 camera/picker, Bluetooth export destination/file/opening, existing-conversation latest, Back and early-Jump passes from the core report. The reduced-motion result used CDP media override; it does not certify the actual Android OS preference. Fresh-arrival/manual-reentry/late-growth, remaining durability boundaries, calls and privileged/server-led cases stay explicit in the existing queue. None are started by this handoff.

Photo312, Video323/event1928 and closed recovery/cancellation/reconnect correlations remain closed. Never replay0947aa67 or20dcb1ce. The installed artifact/signature/session and last recorded three-draft/zero-action safe state are retained. Production, Main and Fable are unchanged. Overall beta readiness is not asserted.

## New handoff artifacts

- `docs/mobile/product-readiness/c7-2026-10-08/android-source-evidence-handoff.json`
- `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/source-handoff-20261011/verification.json`
- The same directory’s `verify.py`, `complete-runtime.patch` and `portrait-additional.patch`.

All three Vercel deployment guards remain false on the proposed source. The next coordinator action is exact-source review/integration disposition, including the new portrait request; this report is not an installation or release cue.
