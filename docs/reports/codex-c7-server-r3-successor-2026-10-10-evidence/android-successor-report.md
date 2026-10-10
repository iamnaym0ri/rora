# C7 Android — R-EDIT disposition and scrolling review successor

## Coordinator handoff

**R-EDIT: FAIL on installed pr-12/R2, now confirmed through the ordinary edit entry and owner observation. SOURCE CORRECTION VERIFIED LOCALLY; revised physical acceptance remains NOT RUN.**

Proposed replacement client source: **`eeaf3a881d2396bfa2bdd883013bbe9853a83f58`**, frontend tree **`062c36c7120abf38165230e7d37dda5f8b33979a`**, published on guarded **`android/c7-edit-reveal`** from isolated worktree `C:/rw/c7edit`.

This explicitly extends/supersedes **the next-source proposal** `8d7dac39fa3d1f184936b67b1d6423c270127b42`; coordinator adoption and exact-source review remain pending. The original `android/c7-reconnect-fix` review branch/worktree remains unchanged at documentation head `979b99b16377640bb4a935dcef8480352f695415`, frontend `0189f23b7545fe5ba32315900edc5c7eac4e9595`.

**Scrolling-hook answer:** the keyboard-only commits `d9db9240` / `ec86d326` left it byte-for-byte unchanged. At the meaningful handoff fetch, iMac review `352ac10f532c5cd61aaeb1fb4a9af327b7605aea` introduced **IOS-REVIEW-LATEST-REENTRY**. The final successor adds one assignment plus two explanatory comment lines in the legitimate automatic-arrival scroll path. The original late-layout fix, anchor behavior and takeover handlers are retained. See the separate review-response section below; this is an explicit additional delta, not a relabeling of the pinned source.

**Android remains installed on pr-12 / combined R2. No new build, installation, deployment, production fault injection, account change or measured traffic occurred.** The owner confirmed relaying the finding through the coordinator during this task. This report supplies the replacement SHA that was not yet available in that initial injection.

| Identity | Value |
| --- | --- |
| Installed R / revision | `1605270d40847ee95a9d9c869b7c0fa3496cd683` / **2** |
| Installed client C | `caf423b2f4fd4d6ab202467500c793b26f311a9c` |
| Installed combined frontend | `21f1ab9f43597c8418f3456e8425e307145f4cd1` |
| Installed build / account | **pr-12**, Samsung A16, account **30** |
| Retained APK SHA-256 | `2662c7b8ef3f7987fdd8ab810c8c43ec9ea2fe2005b1ec480d582800c4747173` |
| Retained debug signer SHA-256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Fresh identity check | Loaded `/assets/index-B8u4Z57v.js`, unchanged session fingerprint |

APK/signer identities carry the existing installation receipt; this narrow check did not repeat the completed installed-byte verification. The server candidate receipt fetched at entry remained current, non-superseded revision2 with matching R/C/frontend. It was not treated as a new installation cue.

## One normal physical entry

The controlled, already accepted message **320**, thread **210**, was used only to enter Edit and Cancel. Its original text was compared privately against the retained fixture; it was never typed, changed or saved. There was one actual edit entry:

1. Open the conversation through the app UI. Position the existing message before editing, select the row and tap its menu and **Edit message** with actual ADB taps.
2. Allow the application's real `autoFocus` and Android keyboard handling. **No textarea click, scrollIntoView, refocus, viewport override or post-entry scrolling.**
3. Record geometry and native keyboard state, then ask the owner to inspect without scrolling or saving.
4. After the answer, blur only for cleanup so the covered Cancel button can be reached, tap Cancel, verify unchanged text and background the app.

All times below are **2026-10-10 UTC**.

| Event | Time / result |
| --- | --- |
| Edit tap boundary | **19:11:00.671** |
| First layout capture | **19:11:03.082**; native IME shown; textarea focused |
| Settled read-only capture of the same entry | **19:11:40.520**; identical obstruction, no further interaction |
| Owner observation | **“Partly hidden or obstructed”**; received before cancellation, independently recorded in `owner-observation.json` |
| Cleanup blur / Cancel boundary | **19:14:31.911 / 19:14:32.111** |
| Read-only cleanup verification | **19:15:14.745**; edit absent, keyboard cover0, original drafts preserved |

The exact time the owner looked at the phone was not independently measured. The owner answer and machine geometry are separate evidence.

### Actual geometry and accessibility limits

Measurements are CSS pixels; viewport **384 × 832**, native keyboard cover **358**, keyboard top **474**. Android intentionally retains the full layout viewport behind the IME, so visualViewport height alone does not prove visibility.

| Element | Top | Bottom | Result |
| --- | ---: | ---: | --- |
| Chat scroller | 100.00 | 484.00 | Its lower edge also exceeds the keyboard top |
| Focused textarea | 390.26 | 458.08 | Revealed approximately to the existing 16px keyboard margin |
| Save edit | 466.08 | **494.43** | **20.43px behind the keyboard**, 10.43px beyond the scroller; center hit-test failed |
| Cancel | 466.08 | **494.43** | Same obstruction; center hit-test failed |

Both buttons were enabled and exposed as named, focusable buttons in the WebView accessibility tree. That semantic exposure does **not** make obstructed controls physically reachable. TalkBack, large text and other accessibility configurations were not certified here. The floating Jump button was correctly absent during Edit.

The prior helper-influenced hidden-button report remains preserved. Its ambiguity is resolved by this fresh normal-path failure; the earlier successful geometry-only capture remains a valid sample, not a universal guarantee. This report supersedes the older **unconfirmed R-EDIT** disposition in the coordinator status report.

## Cause and scoped source correction

Runtime path: **`rora-frontend/src/platform/nativeKeyboard.js`**, `revealFocusedField()`.

The Android handler measured only the focused textarea. It scrolled that field to the keyboard margin while omitting the action row directly below it. The settled physical sample aligns with this mechanism: textarea bottom458.08, target458, while action bottom494.43 remains covered.

The correction measures the enclosing `.main-chat-inline-edit` form when present, and uses the smaller of the keyboard top and containing scroller's bottom, with the existing margin. Ordinary fields continue using their own rectangle. Existing scroll padding, smooth reveal and keyboard-close restoration remain in place. The Android-only native-report guard remains unchanged; no iOS/native bridge, CSS, server, journal, auth semantics or request/response contract changes are introduced.

New focused test: **`rora-frontend/tests/visual/native-keyboard-inline-edit.spec.ts`**. The complete successor delta from `8d7dac39` has four frontend files: this test, `nativeKeyboard.js`, the three-line scrolling-hook correction, and added cases in `tests/visual/messages-profile-return-history.spec.ts`. Existing tests retain their thresholds and assertions.

### Consumers and platform impact

The trace is retained in `platform-impact.json`.

| Consumer / target | Impact |
| --- | --- |
| `main.jsx` → `NativePlatformBridge.jsx` side-effect import | Registers the keyboard module before screens, including login; unchanged |
| `nativeKeyboard.js` guard | Requires bundled/trial flag plus `Capacitor.isNativePlatform()`, and platform `android`; listeners are registered only when this is true |
| `useKeyboardInset.js` → `MainShell.jsx` / `verseNav.jsx` | Existing Main-phone and Verse-phone cover subscriptions/CSS dimensions; unchanged |
| Main DM edit in `MessagesSection.jsx` | Entire inline form now revealed on bundled Android |
| Look Into edit in `MessagesSection.jsx` | Same selector; affected on bundled Android |
| Channel/discussion edit in `components/LookIntoNativeConversation.jsx` | Same selector; affected on bundled Android |
| Other fields, including composer/auth | Existing field-only reveal behavior, margin and restoration retained |
| iOS, browser, non-bundled Android | Do not enter this Android keyboard handler; three guard tests pass |

The keyboard correction adds no new listener, observer or polling loop. Real row/menu pointer and touch entry already relinquish the scrolling hook's held destination. The full Main fixture verifies the editor stays reachable after later row growth, then cancellation, composer focus and padding restoration. It runs the actual module, React consumer, CSS and scrolling hook with only the native-report guard forced for desktop simulation. The **separate scrolling correction affects shared clients**, so it requires iMac/WebKit review.

## Focused verification

Evidence folder: [r-edit-20261010](codex-c7-android-main-media-closure-2026-10-08-evidence/r-edit-20261010/).

| Check | Result |
| --- | --- |
| Original real module, normal/reduced motion, full-editor bottom assertion | **2 FAIL** at bottom494 versus allowed459; `source-red-verified.log` and retained traces |
| Corrected real module, same two modes | **2 PASS** |
| Scroller clipping above keyboard; focus with keyboard already open; already-visible editor stationary | **3 PASS** |
| Ordinary-field reveal and padding restoration; auth-field shift restoration; iOS guard stays inactive | **3 PASS** |
| First corrected module run | **8 PASS**, 9.5 seconds, `source-green.log` |
| Platform boundary follow-up | **3 PASS**: iOS, browser, non-bundled Android; one overlaps the original run; **10 unique module cases** total |
| Actual Main edit/reveal/late-row-growth/Cancel/composer interaction | **PASS**, `main-integration.log`; rerun with final hook in `reentry-green.log` |
| Changed runtime ESLint / diff check | **PASS** |
| Original review branch and deployment guards | **UNCHANGED**; final successor has the explicit three-line hook delta; three Vercel deployment flags false; guard ancestor retained |

These are **isolated desktop Chromium tests** of the real module with its native-platform imports and IME event simulated. Fixture focus uses preventScroll to isolate the reveal behavior. They establish the scoped correction under real browser layout, not physical Android keyboard certification or actual OS reduced-motion selection. No baseline suite was repeated.

## IOS-REVIEW-LATEST-REENTRY response

At the handoff-boundary fetch, iMac publication **352ac10f** reported that its 16 supplied WebKit cases passed, while an independent manual-return case failed in both motion modes. The pinned proposal and accepted C both retained a pre-existing 180px late-growth gap. The review and blocker are saved under `ios-review/`; iMac's separate keyboard-takeover experiment was inconclusive and is not treated as another confirmed defect.

Android reproduced the manual-return case against the unchanged `8d7dac39` hook in the keyboard-only successor: **2 FAIL** at the post-growth assertion, `reentry-red.log`, with retained traces. Real wheel input first established an older position, returned to within2px of bottom, and a mocked incoming row reached latest within2s. Only the subsequent180px expansion after2100ms failed. No test sends were used.

Cause: takeover clears `followLatestRef`; manual return updates `atBottomRef`, and the subsequent automatic arrival scroll did not restore `followLatestRef`. The row observer therefore had no latest destination to retain. The successor sets `followLatestRef.current = true` only inside the existing condition that already authorizes automatic scrolling for a new arrival. It does not reenable it on every scroll event or force an older reader to bottom. Existing pointer/touch/wheel/key takeover remains unchanged.

Focused positive coverage (`reentry-green.log`): both motion modes retain the original **2-second / 2-pixel** checks, remain at latest after the late expansion and another1200ms, and then respect a later real wheel move to older content during further growth. The two existing automatic-latest/older-reader cases and the Android edit/composer interaction case passed alongside them: **5 PASS**, 1.3 minutes. Together with the 10 unique keyboard-module cases, the final focused evidence covers **15 unique passing cases**. The independent iMac finding is **source-corrected locally, awaiting exact-source iMac review**, not declared physically closed.

### Retained harness limitations

- `entry.json`: foreground-loading identity assertion ran before module scripts were available. It ended before any edit entry; the later capture performed the single actual entry.
- `entry-verified.json`: its geometry is a genuine failure. A subsequent overly strict traffic assertion also labelled ordinary realtime/presence posts as an error. The raw file is retained and is interpreted explicitly here.
- `cancel.json`: Cancel succeeded and unchanged text was verified before the assertion misclassified an ordinary push-registration POST. The independent read-only `cleanup-verified.json` confirms completion. No send or message-edit request was recorded.
- `source-red.log`: the first local test run overlapped a runtime edit and produced mixed-source results; it is excluded. The stable old-source run in `source-red-verified.log` is the authoritative two-failure control. No such overlap occurred in the corrected eight-pass run.

The harness's foreground-post classification and initial-load wait were corrected for future use. The physical edit was not repeated to obtain prettier logs.

## Cleanup, carried evidence and scope

Cancel left message320 unchanged. The existing session fingerprint matched. The durable journal still held **two original drafts with matching hashes and zero actions**. Native keyboard cover was0; no edit, temporary case globals or ADB forward remained. The app was backgrounded. No watcher or collector was started. Ordinary automatic presence, realtime subscription, conversation-read and push-registration requests are recorded, rather than described as zero network traffic.

**Photo312 and incoming video323/event1928 remain CLOSED.** Carry the scoped preparation, attempt, receipt reconciliation, cancellation, ownership and reconnect passes and other unaffected evidence. No historical operation, including `0947aa67` or `20dcb1ce`, was replayed. Privileged/account cases remain C7-S; camera/call/export and other unrun work were not resumed by this cue.

## Smallest affected rerun list and next handoff

For this new keyboard correction, on a coordinator-agreed revised installation:

1. Enter Edit normally near the lower visible edge. Confirm full Save/Cancel bounds and owner reachability above both keyboard and chat clipping; Jump remains absent. Cancel without saving, verify unchanged message and keyboard-close cleanup.
2. Repeat the edit focus transition with the keyboard already open and a tighter scroller boundary. Confirm ordinary composer focus still works without sending. Keep enlarged-text/TalkBack acceptance separate if performed.
3. Smoke edit/Cancel in each applicable Look Into renderer using an existing harmless owned fixture; record NOT RUN if none is available. This selector also covers those Android editors. Do not create traffic solely for setup under this narrow cue.

Add the iMac-reported transition to the existing scrolling reruns: **manually leave and return to latest, receive a controlled incoming row, retain latest through later media layout, then prove a new older-reading gesture wins**, in both motion modes. Keep latest-on-open, Back/Verse anchor/user takeover, immediate Jump, older paging/edit exclusion from [the scrolling report](codex-c7-latest-scroll-2026-10-09.md). These are focused affected cases, not another baseline suite. Any fresh incoming send still needs its separately coordinated window and server readiness.

Coordinator/iMac: review **eeaf3a881d2396bfa2bdd883013bbe9853a83f58 / frontend062c36c7120abf38165230e7d37dda5f8b33979a**, preserving the pinned scrolling review and carrying its valid checks. Review the Android guard/delta and shared latest-reentry correction before the next combined candidate. This publication authorizes neither installation nor deployment. **Installed R2 R-EDIT remains FAIL until revised physical acceptance.**
