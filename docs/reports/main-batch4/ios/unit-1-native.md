# MAIN-B4 iPhone unit 1 — native reproduction and capability receipt

2026-10-16, 08:23–08:35 UTC. `imac-continue`, execution `imac-mvap8g7e-57r1o`, input #59 / `77df343c-a361-4f34-8033-b3855289d7a4`. Fetched exact input `2a01cedcf5ebddeec71cf27840f31fa50e2240ef` from origin. The managed worktree began clean on `ios/main-batch4`.

**Native input reproduced the Reader Edit gap, focus-driven document scrolling, and Aesthetic lower-left swipe document movement on installed R12.** These are baseline failures, not fixes. This publication gives Android usable measurements and corrects an earlier source-audit error. No app source changed, and no build, installation or deployment occurred.

## Device control and preservation

The new `rora-iphone` skill and its device-control README were read and used under the owner's autonomous-control authorization. The managed session held the exclusive device lock as `imac-managed`; WDA was already running. No tooling rebuild or installation was needed.

| Binding | Value |
| --- | --- |
| Device | iPhone 11, iOS 27.0 (24A437), USB, unlocked and Rora foregrounded |
| Native input | WebDriverAgent 16.15.0, XCTest-synthesised touches and keyboard input |
| Dimensions | 414 × 896 points; unmodified screenshots 828 × 1792 pixels |
| Installed source | R12 `8de78a8b100e91055ed02401c9864bdb53af21c2`; current script `index-CJbl8o7d.js` |
| Installation binding | Prior fresh registration equality to receipt `3a1c2cb6` carried from the first unit report; no fresh executable/asset rehash claimed |
| Current identity | Authenticated read `/rora/main/me`: 200, account28, before and after |

Managed capability proof: captured the initial Profile, tapped Feed, swiped the internal Feed, opened Search, tapped its empty field, typed `zz`, captured the software keyboard/caret, sent two native backspaces, and closed Search. Field lengths were 0 → 2 → 0. The native generic `dismiss-keyboard` helper failed; the visible Search Close control successfully dismissed it. Later comments checks used the native keyboard accessory Done control successfully. The failure is retained in the command log.

Freshly inspected working localStorage and durable IndexedDB recovery journals **before** touching any composer: 24 draft/reply records, zero action or mutation rows, no unknown row types. This differs from the historical 19-row installation boundary. The one nonempty Aesthetic draft and three existing reply targets were deliberately avoided. Tested only Reader303/work3452 and Aesthetic/work3444, whose ordinary drafts were empty and reply targets false. No comment text was changed or submitted; no Save, Send, Like, Share or Report control was used.

At capability cleanup, Reader cleanup and final cleanup, all 24 account/key/type/value hashes matched the original values. The overall journal hash changed after toggling Reply; it is **not** claimed byte-identical. Durable data matched the working journal at every checkpoint. Push ownership/binding/installation hashes stayed equal. Account28 remained authenticated; no login, logout or account switch occurred. These checks establish preservation of the inspected recovery records, not a claim about uninspected server-side drafts.

At return: Main Feed, keyboard closed, no editable focus, `scrollY=0`, viewport offsetTop=0, zero dialogs, zero inert elements. No persistent collector was installed. Each inspector call removed its temporary result slot; snapshots contain only their own current slot. The native driver exited after 92 recorded commands, and `iphone lock-status` returned `holder: null`. The existing shared WDA service was left running.

## Measured failures

Coordinates below are points. Native taps/swipes caused the transitions; the accompanying JavaScript snapshots only **measured** DOM/viewport state. They never focused, scrolled, navigated or changed application state.

| Case | Native sequence | Read-only measurement and visual result |
| --- | --- | --- |
| Reader half Edit | Open exact Reader Verse303/work3452 → tap first own comment's Edit | Before: sheet y472–896. After: sheet y48–508; visual height508/offsetTop0; innerHeight896; document scrollY0. Feed content is visibly exposed below the sheet, behind the floating native accessory. |
| Reader full Edit | Cancel → drag sheet handle upward → tap Edit | Same y48–508 sheet and background gap, with expanded class retained. Native Cancel restores the full sheet y48–896 when keyboard closes. |
| Reader Reply | Cancel Edit → native Reply on first own comment | Without a swipe, document/html scrollTop becomes388, html/body/root/Main shell y=-388; innerHeight508, visual height508/offsetTop388. Main chrome moves out of its normal position although overflow remains hidden. |
| Reader lower-left swipes | (30,475)→(30,550), 450ms; (8,493)→(8,565), 600ms | No additional root movement: scrollY remains388. This proves the focus failure but does **not** claim this bounded sequence reproduced the owner's exact Reader swipe transition. |
| Aesthetic ordinary composer | Open exact work3444 → tap empty composer | Comments read fails, including after one native safe Refresh. Edit/Reply cannot be selected. Empty ordinary composer still produces scrollY388/offsetTop388. |
| Aesthetic lower-left swipe | (30,475)→(30,550), 450ms, 80ms hold | Document/html scrollTop changes388→326; Main shell y=-326; innerHeight570, visual height508/offsetTop326. Sheet remains y48–508. Feed content and controls become visible beneath it. A second edge swipe (7,497)→(7,565) leaves326 unchanged. |
| Tap through Aesthetic gap | One harmless tap at (345,570), near the exposed Enter region below the accessory | Route remains `/main/feed`, dialog stays open, inert count33. No background navigation was reproduced by this probe. Visibility and document scrolling must not be reported as proof of successful background activation. |
| Cleanup | Native Cancel reply / Done / Close | Reader and Aesthetic return scrollY/offsetTop to0, release inert ownership, and restore normal Feed access. |

The Reader accessibility snapshot reports a native toolbar frame y518–566 and Keyboard element y593–838. The keyboard element is a key-region accessibility bound, **not** the entire keyboard's painted extent. Screenshots show the rounded keyboard background beginning around y577; the sheet ends at508 and exposes Feed below it. Do not substitute these accessibility bounds for a native keyboard occlusion contract.

In every open-sheet snapshot, 33 existing siblings were inert and the active textarea belonged to the sheet. Known Main navigation labels were absent from the Reader Edit native accessibility tree. This is bounded isolation evidence; VoiceOver traversal, dynamic sibling insertion and universal background tap/focus exclusion remain unverified.

## Correction and source implications for Android

**Withdraw the earlier claim that Main has no permanent root-containment rule.** Exact R12 has `MainShell.jsx:930–947` adding/removing `main-shell-viewport-lock`, and `main.css:55–69` gives html/body/root 100% dimensions, hidden overflow and overscroll none. The original audit inspected the standalone Verse rule and missed these Main rules. The live snapshots confirm all three classes and styles. The defect is that this existing containment **does not prevent actual iOS focus/swipe document panning**.

1. `MainCommentsSheet.jsx:310` focuses the bottom composer without `preventScroll`. Its native Reply transition correlates with scrollY388. `CommentEditor.jsx:41` uses `focus({preventScroll:true})`; both Edit detents remained at scrollY0 while still showing the gap. This separates two observed failure paths. Unifying editing in the composer must also fix focus/root ownership, or it can inherit the Reply failure.
2. `useKeyboardInset.js:7–29` measures layout height and visual offset. `feedBatch.css:196–211` gives the comments layer/scrim only the measured visual height, with a bottom inset. At scrollY0 this produces height508/inset388. At scrollY388 it produces height508/inset0; after the Aesthetic swipe it produces height508/inset62. The panel remains correctly at screen bottom508 in all three measured DOM states, but the **layer/scrim also ends there**. Native screenshots reveal app content in the accessory/keyboard region outside that coverage. The earlier speculative double-inset explanation is not established by these measurements.
3. Shared correction needs a real Main root-position/scroll contract plus isolation that covers the WebView area exposed during keyboard movement, with composer focus and internal field reveal owned separately. Keep half/full detents and selection; no continuously forced scrollTop, blanket touch cancellation, or added decorative strip should be presented as the fix. Android owns the exact shared implementation and its regression tests.
4. No evidence yet requires disabling the native WKWebView scroll view globally. Capacitor already disables bounce, and Rora sets `contentInset: never`. No speculative native runtime change is included. Recheck the resulting shared candidate natively; then decide whether a scoped iOS adaptation remains necessary.

Aesthetic3444's authorized comments read path is `/rora/main/feed/posts/3444/interactions` (`commentModel.js:3–16`). It displayed “Can't reach Rora” again after one safe read retry. HTTP status/cause was not captured, so this is **not** evidence of an access denial, missing work, or a proven backend regression. The top-left message with same-line Refresh also supplies baseline evidence for B4-03.3–03.4. Server can correlate this bounded 08:31–08:33 UTC failure; no resource or membership was changed to obtain coverage.

## Ledger contribution and remaining work

| IDs | Disposition |
| --- | --- |
| B4-01.1–01.3 | Existing inert and native accessibility evidence recorded; one gap tap did not activate background. Full tap/focus/accessibility guarantee remains open. |
| B4-01.4–01.5 | Actual document panning reproduced despite existing overflow containment. Open shared correction. |
| B4-01.6 | Native Reader half/full Edit gap reproduced. Aesthetic Edit unavailable because read failed. |
| B4-01.7 | Reader focus pan reproduced; bounded Reader swipes did not add movement. Aesthetic ordinary-composer swipe pans root62 points; actual Aesthetic Reply still untested. |
| B4-01.8–01.9 | Native detent expansion, Cancel, keyboard Done and dismissal cleanup observed. Full text-selection/IME/internal-comment-scroll regression remains open. |
| B4-01.10–01.11 | Two failure paths now measured through native input. Consumable findings, no fixed claim or candidate clearance. |
| B4-01.12 | Android regression remains Android's responsibility. |
| B4-03.6 | Sampled Search, Reader Edit/Reply and Aesthetic composer screenshots show a caret inside the active field; no misplaced caret captured. First-frame paint, multiline selection and IME remain unverified. |

Unit 1 has enough native evidence for early `ios-source`. The old grouped owner-gesture blocker #47 is superseded by the new capability; no routine owner touch request is needed. Subsequent native units (Create, Share, gestures, picker and other iPhone surfaces), candidate review, any necessary native adaptation, `ios-complete`, and final combined-R delivery remain pending. This is not complete native contribution clearance or owner acceptance.

## Reviewable evidence

- [Machine-readable measurements, preservation assertions, screenshot hashes and limitations](unit-1-native/evidence.json).
- [Native/inspection command ledger](unit-1-native/actions.jsonl), [bounded driver](unit-1-native/drive.py), [read-only preservation probe](unit-1-native/preservation.js), [UI coordinate probe](unit-1-native/ui-snapshot.js), [existing geometry probe](unit-1/viewport-snapshot.js).
- Unmodified native captures: [capability keyboard](unit-1-native/captures/capability-keyboard.png), [Reader half Edit](unit-1-native/captures/reader-half-edit.png), [Reader full Edit](unit-1-native/captures/reader-full-edit.png), [Reader Reply](unit-1-native/captures/reader-reply-before-swipe.png), [Aesthetic after lower-left swipe](unit-1-native/captures/aesthetic-composer-after1.png).
- [Local evidence verifier](unit-1-native/verify-evidence.py) PASS: 92 command receipts; 16 geometry samples; 24 preserved draft values; five published screenshot hashes. It explicitly records the failed generic keyboard-dismiss helper and one initial recorder-name collision (screenshot/source result JSON shared `initial`; actual PNG and accessibility capture remain intact). Raw UI/draft receipts and other screenshots stay ignored locally; their hashes/derived assertions are published without draft text or credentials.

Verification also syntax-checks the three JavaScript probes as async-function bodies without executing them and compiles the two Python helpers without running native commands. No application build is appropriate for documentation/evidence-only changes. Shared/native/backend/legal source trees remain unchanged from the starting commit.
