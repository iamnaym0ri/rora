# Update016 — exact successor scrolling and Android keyboard source review

**PASS for source review** of client `eeaf3a881d2396bfa2bdd883013bbe9853a83f58`, frontend tree `062c36c7120abf38165230e7d37dda5f8b33979a`. **IOS-REVIEW-LATEST-REENTRY is closed for source review. Android keyboard source review passes. Physical corrected-build R-EDIT remains open.** This is not an installation receipt or physical-iPhone certification.

## Identities and reconstruction

- Proposed branch: `android/c7-edit-reveal`; report pinned at documentation head `1b993a58851b623fc5ee42e3b208f768c3bf546c`.
- Superseded proposal: `8d7dac39fa3d1f184936b67b1d6423c270127b42`, frontend `0189f23b7545fe5ba32315900edc5c7eac4e9595`.
- Installed R2 is unchanged: R `1605270d40847ee95a9d9c869b7c0fa3496cd683`, C `caf423b2f4fd4d6ab202467500c793b26f311a9c`, combined frontend `21f1ab9f43597c8418f3456e8425e307145f4cd1`. Preserve account28, drafts, app container and signing.
- Isolated review location: `/Users/josh/Projects/rora-ios-c7-successor-review`. Authorized GitHub connector supplied exact comparison and report. The R2-based worktree restores the accepted client contract-test blob, applies the prior8d7 patch and the successor patch. Git's written index frontend subtree matches the pinned frontend and GitHub tree exactly. Tracked working files match that index.
- HEAD deliberately remains R2: this is a verified complete frontend reconstruction, **not** a claim of a full repository checkout at eeaf. It is sufficient for this frontend review, not a future exact-R build.
- Relative to8d7, the only runtime changes are `src/platform/nativeKeyboard.js` and `src/main/messages/hooks/useMessageScroll.js`. The other frontend changes are the history spec and new keyboard spec. Documentation changes are separate.
- Local runner overlays select dedicated localhost ports, desktop WebKit, one worker and no server reuse. Original update014 reproducer is retained unchanged; a second overlay extends renewed takeover stability. No runtime patch or live endpoint fixture was introduced.

## Scrolling disposition

The additional `followLatestRef.current = true` is inside the existing automatic-arrival condition. It does not widen that condition: the reader must already be near latest, have sent a genuinely new newest message, or be in the initial bottom settling interval. Older-page additions retain the newest identity and do not gain own-message permission. Actual wheel/pointer/touch/key takeover continues to clear following; restoration and pagination anchor logic is unchanged.

The original independent update014 manual-return/arrival/late-growth reproducer passes both motion modes on this source. It establishes a real wheel displacement over300px, manually returns to within2px, appends a mocked incoming row, requires automatic arrival within2s/2px, waits2100ms, adds180px inside that row, and again requires2s/2px. The later1200ms stability assertion passes. The original old-source180px failures remain historical evidence, not erased or rerun.

An additional independent extension repeats those preconditions, wheels away again, grows the newest row another180px, and waits2100ms before asserting the older reader's scrollTop is within2px and still more than300px from latest. Both modes pass. This extends the supplied test's250ms takeover observation beyond the settling interval.

The supplied affected history cases also exercise Back/profile and Verse restoration, incoming messages during a detour, late-media anchors, early Jump in both modes, post-Jump row growth and real user takeover, pagination/retry and edit-mode Jump exclusion. Assertions retain the two-second/two-pixel bounds where applicable. This is the affected history file, not an unrelated baseline rerun.

## Keyboard disposition

`reports` still requires a window, bundled/native mode via `isNativeTrial()`, and `Capacitor.getPlatform() === "android"`. The two event registrations remain inside this guard. iOS and website clients do not register this handler. NativePlatformBridge imports it, while MainShell and Verse continue using the unchanged useKeyboardInset subscription/fallback paths.

For an inline editor, the measured rectangle is now the whole enclosing `.main-chat-inline-edit` form, covering textarea and Save/Cancel. Its lower boundary is the smaller of keyboard top and actual scroll-container bottom, less the existing16px margin. Ordinary fields keep their own rectangle and prior keyboard boundary. The correction adds no new listeners, observers or polling. Existing temporary padding/transform restoration runs on keyboard close or when changing the adjusted element; existing subscription cleanup is unchanged.

All three consumers have the matching form/actions structure: Main DM in MessagesSection, Look Into in MessagesSection, and channel/discussion LookIntoNativeConversation. Their runtime bytes, platform guards and inset consumers match installed R2. The Main interaction test runs actual React/CSS/hook/module code with only the Android reports guard forced; it checks visible and hit-testable controls, edit-mode Jump exclusion, older-reader retention through late row growth, Cancel preserving text, composer focus, and padding cleanup.

Module fixtures separately cover both motion modes, a scroller ending above the keyboard, focus while keyboard already open, an already-visible editor, ordinary fields, auth transform restoration, and iOS/browser/nonbundled-Android guards. These are simulated native events in desktop WebKit. They do not establish actual Android IME geometry, physical iPhone behavior, or separately render all three production editors.

R-EDIT is a confirmed installed-R2 Android defect: normal-path instrumented obstruction plus owner observation "Partly hidden or obstructed." The former owner-confirmation-pending label is removed. Source PASS does not close corrected-build physical acceptance.

## Verification and evidence

| Check | Result |
|---|---|
| Original update014 reproducer | 2/2 WebKit PASS |
| Independent extended renewed takeover | 2/2 WebKit PASS |
| Supplied affected history/interaction file | 19/19 WebKit PASS |
| Keyboard module fixtures | 10/10 WebKit PASS |
| olderHistory + c6MessagesPolish contracts | 13/13 PASS |
| Both changed runtime files ESLint; staged diff whitespace | PASS |
| Independent old-R2 keyboard module control | Expected FAIL in both modes; asserts obstruction |

The counts above include overlapping coverage and must not be advertised as33 unique product cases. Android's prior Chromium/physical evidence remains separately attributed. Source tests use authenticated local mocks, synthetic row growth and simulated keyboard events. No physical phone proof or real image-decoding proof is inferred.

An initial CLI invocation selected a nonexistent named project; it stopped before running tests. Corrected runs explicitly use `--browser webkit`. This harness error is retained and excluded from results. Passing successor runs retain logs; no successor failure trace was produced. An independent old-R2 keyboard-module control fails the same visibility assertion in both modes, proving that the supplied keyboard fixture detects the old obstruction. Those negative-control traces are retained locally and hashed in the evidence manifest. Original update014 failing traces remain preserved in that evidence directory.

Evidence directory: `docs/reports/codex-c7-ios-successor-review-2026-10-10-evidence/`. It includes source verification, pinned Android report, original and extended reproducers/configuration, commands, logs and manifest. Publication commit is the commit containing this report and receipt; the owner evidence's publication.json records the exact guarded publication SHA after creation.

## Carry-forward, remaining acceptance and owner handoff

Unrelated accepted C2 durability/deletion source review at `fa7ffa1ba6f0d05cfb294c2de3771b2703b07ca3`, R2 migration/normal-relaunch/install evidence and closed historical A1/iPhone A7 remain valid within their scope. They do not prove abrupt-stop durability. Photo312 is not repeated. Android video323 evidence belongs to Android's ledger, not an iPhone export pass.

The coordinator/server can use this source PASS to prepare the next coherent candidate. Its actual combined frontend and runtime equivalence must be verified in the new receipt; this review does not approve a build, installation or deployment and supplies no R3 identity.

Affected physical acceptance on an agreed successor remains: latest opening, manual return plus incoming arrival and delayed growth in both motion modes, subsequent older-reader takeover, Back/Verse restoration, early Jump, pagination and edit exclusion. Android must accept the corrected editor reveal across all three renderers, tighter scroll boundaries, keyboard-already-open and ordinary composer paths. The Android-only handler does not itself require repeating physical iPhone keyboard acceptance; existing unrun iPhone keyboard/accessibility obligations remain explicit.

The earlier independent iPhone subset reached only a read-only preparation snapshot (update015). No offline/export/accessibility case began; no app launch or test instrumentation was started, and no settings changed. Durable pending state/live-account/instrumentation checks were incomplete, so finish that safety preflight before device actions. Cold offline startup/reconnect, existing-fixture destination export, VoiceOver and increased-text checks remain unrun. Android's independently authorized R2 cases keep separate evidence and both subsets yield at safe boundaries for an agreed successor.

No installation, production action, test send, upload, account change, notification action, recipient-thread inspection or collector was performed for this review. No competing shared implementation was created.
