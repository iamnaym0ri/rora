# C7 Android R4 pass 1 and scoped header polish

## Coordinator disposition

**Available normal-size owner checks are complete and the A16 is cleanly parked.** The installed artifact remains **pr-14 / R4**. Main DM and the available Look Into DM now have owner visual confirmation of unobstructed Save/Cancel and physical Cancel preservation. Normal inbox filters, scrolling and available row readability passed within the scope below.

The owner requested two small UI refinements during this window: align the Inbox/Rora Main titles opposite the right-hand controls and keep all six filters on one capped row; compact Look Into's Enter Verse and info controls so the full name remains visible. A separate client successor is published for review, **not installed**. Broader enlarged-text and TalkBack acceptance was deferred at the owner's direction in favor of default-size functionality. This report does not certify all beta obligations.

## Identities — installed versus proposed

| Identity | Value |
| --- | --- |
| Installed Android | pr-14, revision 4, account 30, A16 SM-A166U / Android 16 |
| Installed R | `f68cfcbfa0cc1cd392928c4f02184bbca8de5451` |
| Installed C | `41d97a3a574d97d79fa651478e250cd389ee4be3` |
| Installed combined frontend | `6336fb88af7e7dfd6b99d4bfd94aca8ae9a3051f` |
| Installed root tree | `62fbfeed7dca34eb1b90fd0923f07b6536627c3a` |
| Installed APK SHA-256, carried from verified installation | `174878807df74f495d36c5c7982cedd112921b2ec91b7b04e4402fd6fb206000` |
| Existing signer SHA-256, unchanged | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Loaded R4 entry | `/assets/index-Cta_PeuW.js` |
| Entry SHA-256 | `cb335ccf4cf4c070e83d8d4a718184dfcb50c850ba6f5f2a84844361a4530fcc` |
| Proposed successor C | `2844af36be5f39931c4ae00f0ea473a16e1b0c7f` |
| Proposed frontend tree | `faf9cc8331982dd89b5889543abd4ab12eb54105` |
| Proposed branch / base | `android/c7-inbox-header-row` / installed client C above |

The signer value matches the existing R4 installation receipt. No APK was built or installed for this proposal. No production, environment, backend, Fable or iOS-native change occurred. Historical source-R control files do not supersede the current published candidate control. The handoff control check is retained with evidence.

## Hands-on case results on R4

Evidence root: `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r4-pass1-hands-on-20261011/` (H below). Prior autonomous evidence remains in `r4-pass1-20261010/`; its receipt is archived rather than rewritten as owner proof.

| Case | Disposition | Owner and measured evidence |
| --- | --- | --- |
| Fresh identity/journal/settings boundary | PASS | Account30, original session, three pre-existing draft rows and zero actions; entry, resumed-boundary and cleanup records |
| Normal inbox labels before assisted reveal | PASS | Owner “yes they are”; actual fontScale1.0; `normal-untouched.json` |
| Physical taps on All, Unread, Requests, Content, Mentions, Social | PASS | Six owner Done replies and matching selected tab/panel captures, `owner-normal-*.json` |
| Available row metadata/actions readability | PASS owner observation | “they do”; activity, conversation and friend-request fixtures; no mutation buttons activated |
| Last-row reachability | PASS | Owner scroll followed by held capture: scrollTop789.689, final event2 footer bottom533.939 inside list bottom554.711; `owner-normal-bottom-held.json` |
| Inbox section swipes | PASS within evidence scope | All→Unread captured. Owner reports “all swipes to all sections work”; final All captured. Intermediate owner exploration is not individually measured |
| Sheet close/reopen/upward dismissal | PASS owner report; autonomous corroboration carried | Owner reports button and upward close. The later owner-close snapshot is reopened, not a captured closure; autonomous close captured separately |
| Existing Verse invitation row | NOT_RUN | No representative invitation available. Friend requests are not substituted |
| Actual fontScale1.5 title/strip appearance | FAIL owner layout acceptance / requested refinement | Header wraps its actions below titles; filters wrap into two lines. Geometry and real A16 screenshot retained |
| Broader owner enlarged-text activation and TalkBack | NOT_RUN / DEFERRED | Owner prioritized default functionality. Earlier coordinate checks and semantics do not certify owner speech/focus/activation; R2 TalkBack issue remains unresolved |
| Main DM ordinary edit, initially closed keyboard | PASS | Owner “Both are fully visible”; entire action row bottom389.189, keyboard top474. Physical Cancel preserved message320 |
| Main DM keyboard-open starting path | PASS, bounded | Owner “yes”; same geometry. The row/menu closes the IME before Edit autofocus reopens it; continuous IME through menu is not certified |
| Look Into DM ordinary edit, initially closed keyboard | PASS | Owner “yes”; full action row bottom388.383, keyboard top474. Physical Cancel preserved original content |
| Look Into DM keyboard-open starting path | PASS, bounded | Owner “yes both are”; physical Cancel and unchanged content. Same continuous-IME limitation |
| LookIntoNativeConversation editor | NOT_RUN | Account30 has no channel/work-discussion fixture for this renderer |
| Edit Save / live nested inbox actions | NOT_RUN, outside window | No Save, Mark Read, live Dismiss, Accept or Decline |
| Cleanup/data preservation | PASS | All baseline settings restored; zero actions/editor/attachment/hooks/forwards; three identical draft key/account/value tuples; account30/session retained; Android Home parked |

### Fixtures, geometry and time boundaries

Main used existing owned/read **message320, thread210**. Look Into used existing owned/read message `6db3a320-5ea8-471b-9bb9-e5a105a10a74`, thread `50a596f5-9edb-40b9-8550-f450a7908417`, verse1/selfSubaccount12 while authenticated account stayed30. Its original text SHA-256 is `c96f9aff39bbd75e9c64eb33d6e3bc90a69982d4aef60007aa4a76ef8757652f`. Both paths entered through the normal row/menu/Edit action with application autofocus, without post-entry scroll/refocus/typing. Controls were hit-testable and inside the scroller. Owner pressed Cancel four times; every original content value was preserved. No Save behavior is claimed.

Inbox fixtures: conversations dm210/dm2/dm209; friend requests event1829/36/21; activity event19/8/7/2. No new fixture was manufactured. Fresh reads and ordinary lifecycle traffic included idempotent acknowledgements for already-read conversations. There was no test send, upload, account switch, live inbox mutation, submission cancellation, call or collector.

All times here are **UTC, October11**. Owner answers/verification were recorded from01:25:56 through01:57:58. Exact physical tap times were not independently measured. Main closed/open-start visibility answers:01:46:36 and01:49:19; Cancel verifications01:47:20 and01:51:02. Look Into visibility answers01:53:11 and01:56:53; Cancel verifications01:54:21 and01:57:58. Cleanup finished01:57:58.958. `owner-observations.jsonl` separates answers, measurements and limits.

## Owner layout finding and scoped correction

At actual Android fontScale1.5 / viewport384, header height120.711px, title y46, actions y80. The strip grows to61.42px with two rows and computed filter text13.92px. The owner rejected this placement, requested titles opposite the right-hand buttons and all six filters on one row, permitting a control-size cap. Evidence: H/`owner-enlarged-header.json`, `owner-enlarged-header.png`, `enlarged-untouched.json`. The earlier geometry-only reachability result is still true; it did not establish owner layout acceptance. This is an explicit changed layout requirement, not a retroactive claim that the old wrapping repair clipped every filter.

The owner then prioritized normal/default UI and functionality and deferred broader large-text/accessibility work. Android's original fontScale1.0 was restored. This correction is limited to the requested header/controls, not a redesign or a Rora-specific large-text mode.

Runtime delta, solely `rora-frontend/src/main/main.css`:

- Keep phone inbox header on one line of title/actions. Remove the kicker's default paragraph margin and center title content vertically. At narrow widths, the two title labels may stack within their own left column, opposite the buttons.
- Keep six filters on one 32px strip. Reduce horizontal padding/gaps and locally cap filter/badge/header-control fonts using the existing measured `--rora-text-scale`. Ordinary row/content text still follows platform enlargement. Roving tabindex, Arrow/Home/End, panel selection, list/swipe handlers and footer reflow are untouched.
- Scope compact Look Into actions to phone headers: remove Enter Verse's122px minimum, use32px-high Enter Verse and32×32px info, reduce horizontal header/nested spacing and redundant avatar margin, and use a36px Look Into avatar. Preserve both button labels/handlers. Permit long names to wrap without ellipsis; narrow layouts can need multiple lines. Back, Main DM call controls and desktop/tablet header sizing remain unchanged.

The final source explicitly supersedes interim proposal `d33dd8d09eb6ecddb0aa52c1423d31e4541aef71` on the same isolated branch. Visual review found that the interim source showed the whole name but used four short lines at320px. The final refinement reduces only Look Into header spacing/avatar size, retains the40px Back control and verifies at most two name lines at320px. The12 inbox passes carry through this refinement by unchanged CSS. Both interim and final evidence remain retained.

These selectors are **shared phone UI**: Android, iOS and narrow browser layouts. The keyboard handler, scroll hook, recovery store/action logic and all other runtime files remain byte-identical to accepted C. Matching iMac source review is still required; this Android Chromium evidence is not WebKit or physical iPhone acceptance.

## Focused local verification

- **12/12 inbox checks PASS**, widths320/384/412 and browser text-size-adjust1/1.5/2: single row, cap, visible hit-tested labels before programmatic reveal, six selections/panels, roving focus/Arrow/Home/End, aligned populated header,99+ badge, list access, touch gestures and sheet dismissal.
- **1/1 Look Into check PASS**, real mocked component at320/384/412: complete name bounds, compact32px controls, pointer hit tests, details-sheet open/close and correct Enter Verse route. Final fixture name uses two lines at320px and one line at384/412px, with no ellipsis.
- **2/2 expected negative failures with original C CSS**:384px/1.5 retains two filter rows;320px Look Into text right261.422 exceeds available name right128. The corrected CSS was restored byte-for-byte before publication.
- Initial combined run:12 passed and one harness failure. The Look Into geometry passed, but the test incorrectly expected an info click to change the thread view; the real handler opens a bottom sheet. Corrected the assertion and reran that one check successfully. This is13 passing focused cases across the recorded runs, not a wholly passing unmodified suite.
- Only one runtime file changed; scroll/native keyboard/durability/reliable-action hashes match accepted C. CSS compiled through Vite during actual component rendering. No APK build or unrelated baseline suites were repeated.

Local evidence: `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/header-polish-local-20261011/`. Full failure traces remain in the isolated worktree's ignored `rora-frontend/output/playwright/`; published JSON includes the failure details, geometry, screenshots and reproduction config.

No device CSS injection was used. Local browser APIs are synthetic and non-local HTTP/WebSockets are blocked. Browser text-size-adjust models are labelled as models; they are not native fontScale acceptance. The positive screenshots were visually inspected. Installed R4 evidence does not certify this successor.

## Preservation and evidence qualifications

The two original saved drafts remain unchanged. The third empty Look Into draft was created through normal composer focus during the prior autonomous stage and was already present at this hands-on entry; it remains empty and preserved. No direct storage cleanup or historical pending-action manufacture occurred. Main open-start Cancel initially tripped a harness array-order comparison: normal focus moved an existing draft's row ordering, while all three key/account/value hashes matched. `main-cancel-draft-order-disposition.json` retains the correct comparison alongside the raw failure.

Initial WebView attachment found no running app. Network radios were temporarily disabled before an offline cold launch to inspect storage without accidental recovery traffic. The shell helper expected a loaded shell and failed against the offline “Rora can't be reached” screen; the independent journal check then established zero actions and intact drafts. Radios were restored. A later stale Try again lookup found that the app had already reached its normal profile; no retry click is claimed. This setup is not a newly certified cold-offline case. Only the relevant route/shell/retry-absence summary is published from that profile inspection; unrelated profile labels are omitted.

The first Look Into open-start setup hit the selected group's embedded target strip rather than its main row; it never entered Edit. The corrected coordinate targeted the visible main-row area, then the ordinary menu. The settled entry record is authoritative; raw setup failure is retained. An initial screenshot attempt met an asleep screen and was retried after wake. None of these harness failures is labelled an app defect.

Final cleanup H/`final-cleanup.json`: account30 `/me`200; session fingerprint unchanged; three drafts/zero actions; native fetch/IDB transaction functions; no leftover hook/editor/attachment; all nine original settings match, including font1.0/TalkBack off/radios restored. All CDP connections/ADB forwards closed and the phone parked at Home. Signing and installation were not modified.

## Next handoff and smallest affected reruns

1. Coordinator/iMac: review exact successor C/tree and the single CSS runtime delta. Prior scroll, journal and Android keyboard source proofs carry by unchanged files. The earlier wrapping-only strip appearance proof is superseded by the owner's one-row requirement.
2. On a later agreed combined build: inspect default phone inbox title/action alignment, all six initially visible filters including99+ badge, safe filter activation/focus and close/swipe; confirm no adjacent list/footer regression. One bounded actual1.5 control check can confirm the requested cap if the owner elects to resume it; broad accessibility acceptance remains deferred, not passed.
3. On that build: inspect Look Into legacy and available native medium headers with a long name, tap info/open-close and Enter Verse/Back, and verify full name visibility at the phone's actual width. Because wrapping can increase header height, check one ordinary Look Into Edit/Cancel and visible composer position; no send or Save is needed.
4. Existing independent obligations remain explicit: native Look Into fixture coverage, live inbox nested mutations, real TalkBack/device comparison, remaining scrolling/late-arrival/durability/export/camera/call cases under their own cues. This report does not start them or authorize a replacement installation/deployment.

Photo312 and Video323/event1928 remain CLOSED; messages319–322 and valid recovery/cancellation/reconnect correlations carry in their original tested scope. Never replay operations0947aa67 or20dcb1ce. No new server correlation is needed for this pass. Android has reached a safe owner handoff for the iPhone's separately authorized work.

Machine receipts: `docs/mobile/product-readiness/c7-2026-10-08/android-physical-pass1.json` and `android-ui-polish-source.json`. The former is R4 physical evidence; the latter is an uninstalled successor proposal. Evidence manifest uses committed Git blob bytes, including line-ending normalization.
