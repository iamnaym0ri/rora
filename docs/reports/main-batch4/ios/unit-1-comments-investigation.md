# MAIN-B4 iPhone unit 1 — baseline and comments investigation

Date: 2026-10-16. Role: iMac. Task: `imac-start`, execution `imac-mvan4mbw-sboyj`. Input: owner kickoff message `1890666d-29ec-440d-ad09-f051fcb64411` (#42).

**Historical first-turn report; superseded in part by the [native reproduction receipt](unit-1-native.md) at 08:35 UTC.** R12 source and app registration match the accepted receipt. This turn originally lacked native input; the new authorized driver now removes that blocker. The original claim of a missing Main document-containment rule was incorrect: `main.css:55–69` and `MainShell.jsx:930–947` already provide it. Native evidence shows that the existing rule fails to prevent iOS document panning. The original hypotheses and observation request below are retained as historical context, not current conclusions. No runtime fix or owner acceptance was claimed by this initial turn.

## Baseline and fresh device boundary

Fetched the exact R12, iPhone-receipt, and operative-control commits from origin before relying on their contents. The worktree began clean on `ios/main-batch4`; its only worktree is `/Users/josh/Projects/rora-main-b4`. No other checkout was changed. Remote pins at the initial check still matched the preparation baseline; no newer accepted combined release was found.

| Item | Verified value |
| --- | --- |
| Combined R | `8de78a8b100e91055ed02401c9864bdb53af21c2` |
| Complete client, ancestor of R | `5d8e78da4ccc2918678b1d188a42be6913d9bd04` |
| Root tree | `617da20b62e52fe179324703d13dc4a852dd1aad` |
| Frontend tree | `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f` |
| Backend tree | `42a5b36b0708e8428afd36fa468943a7db7401fe` |
| Operative controls and handoff | `a85ec0effb3f2ff05771f36682f68afce669bc63` |
| Published iPhone receipt | `3a1c2cb63d762d88995cc9d4ba77c04924836853` |
| Device | iPhone 11 / iPhone12,1, iOS 27.0 / 24A437 |
| Fresh connection | Paired, booted, connected over USB; developer mode and DDI available |
| App | `com.rorasocial.app`, 1.0.0 (1), developer build |

The fresh app registration equals the receipt's entire `after` object, including installation directory `2262F636-9BFC-45A8-AB9B-0D670797E528`. This ties the currently registered app to the prior successful R12 in-place installation. That receipt records executable SHA256 `6d8964dbc8fadf3777cd594f9e814d7190791ba72931942ffe6a45a9c07c46f7` and a verified 159-file installed web manifest SHA256 `bdc25c791771ed90bf730d9e6802a88553bfcb6a4269a1702c894c59c2a4028c`. Those byte checks are carried evidence; there was no fresh native extraction or installed-web rehash this turn. Version 1.0.0 (1) by itself would not distinguish releases.

The bounded Web Inspector attempt returned `no Rora page (app not running, or not an inspectable build)`. This result does not identify whether the app is stopped, inaccessible, or not exposed to inspection. I did not launch it, navigate it, read credentials/storage, or alter a draft to obtain access. Current account, session, drafts, and durable pending work were **not** inspected; the receipt's account28/19 rows remain historical and cannot authorize a later replacement boundary.

Read the three operative JSON controls, R12 handoff, Android Batch 3 ledger at `69b976ad`, and the full iPhone receipt. The controls still say iPhone pending because they predate its receipt; that is an audit mismatch for server reconciliation, not evidence that R12 was never installed. Initial caret, trusted touch/keyboard, IME, VoiceOver and enlarged-text limits remain open.

The read-only relay context checkout is at `6df216266e4bb9f17c8fb4199f2a68793a5f3197`, rather than the brief's `3ec3a784751ceb72739cfed574edf12a6d53dfbd`. Both objects exist locally. Exact comparisons prove `INJECTION-TEMPLATE.md`, `baseline.md`, `workflow.md`, and `ledger.md` byte-identical to the requested pin. The checkout was not changed. This resolves the applicable-document mismatch without switching or writing the context checkout.

Machine-readable evidence and audit command: [baseline-audit.json](unit-1/baseline-audit.json), [baseline-audit.py](unit-1/baseline-audit.py). The script performs only read-only source/device checks and a transient inspector snapshot; it never launches or installs an app.

## Source findings for the shared-client owner

All line references below are against exact R12. These are source findings and hypotheses, not new physical observations. The owner's kickoff already reports actual R12 symptoms A and B, but contains no simultaneous viewport trace.

| Finding | Evidence | Implication / next check |
| --- | --- | --- |
| Withdrawn finding: Main omits permanent document containment | The initial audit missed `src/main/main.css:55–69` and `MainShell.jsx:930–947`. See the native follow-up for live style and scroll measurements. | Do not duplicate a supposedly missing rule. Existing overflow containment fails under native focus/swipe; correct that measured failure. |
| Temporary modal lock is narrower than the required root contract | `src/main/mobile/useBodyScrollLock.js:1–48` reference-counts html/body overflow and sets body `touchAction=none`; it does not constrain root geometry/position. Comments acquire it through `MobileBottomSheet` even though `MainShell`'s separate `mobileOverlayActive` list omits comments. | Do not report comments as having no lock. Preserve nested lock ownership; investigate root panning/keyboard focus independently of overflow. Avoid adding another blanket touch suppression or a scrollTop correction loop. Existing body-wide touch policy also needs a text-selection/internal-scroll regression check. |
| Comments use a viewport-height layer with a bottom inset | `src/main/feed/feedBatch.css:196–211`: fixed layer, bottom `--mobile-keyboard-inset`, height `--mobile-visible-height`; absolute scrim fills only that layer. `useKeyboardInset.js:7–29` computes `L=max(document.clientHeight,innerHeight+offsetTop)`, inset `L-(visual.height+offsetTop)`, clamped at zero. | Measure the actual fixed containing block and document pan while focus changes. If its height is L, bottom/height algebra puts the layer at offsetTop; if WKWebView's effective fixed geometry differs during keyboard movement, the same inset can shift it twice. This is a conditional hypothesis, not a demonstrated double-count. Don't blindly remove offsetTop, switch to top anchoring, or patch the gap with an opaque strip. Keep scrim interception independent of moving panel geometry. |
| Edit and Reply take distinct focus paths | `src/components/discussion/CommentEditor.jsx:7–60` focuses the new inline textarea with `preventScroll`, then reveals it only inside a discovered scroller. It responds to visual viewport resize/scroll and stops revealing on user scroll. `MainCommentsSheet.jsx:310` focuses the ordinary composer without `preventScroll`. Recipe rows reuse the editor. | Owner's Edit/Cancel difference is consistent with keyboard focus/viewport movement, but the cause remains unmeasured. B4-02's unified composer removes the second editor path. Preserve selection, focus ownership and IME; unifying it does not by itself close B4-01.7's lower-left Reply swipe. |
| Isolation exists, but its coverage must be measured | `MobileOverlayPrimitives.jsx:14–49` portals to the committed Main phone shell. `useModalFocus.js:112–132` snapshots and marks the layer's existing direct siblings inert; its cleanup reference-counts ownership. It does not observe future sibling insertion or walk outer ancestor sibling branches. | Preserve the existing portal/retiring-host and overlapping-modal protections. During the actual gap, record inert ancestors, active focus and all layer bounds. Geometry alone cannot prove underlying taps or VoiceOver access are blocked. Dynamic sibling/outer-branch coverage is an audit boundary, not yet the demonstrated owner repro. |

Source/native inspection also rules out a simplistic missing-bounce-setting diagnosis. The pinned Capacitor 8.5.2 implementation sets `WKWebView.scrollView.bounces=false`, applies `contentInsetAdjustmentBehavior`, and sets `isScrollEnabled` from configuration. Its default scrolling value is true. Rora already uses `ios: { contentInset: 'never' }`; `SceneDelegate.swift:87–92` adds background styling and does not override scrolling. No Capacitor Keyboard plugin is present in the SPM package. `nativeKeyboard.js` handles Android reports only, so iOS uses the visual viewport path above. [Native-source hashes](unit-1/native-source.json) identify the locally inspected 8.5.2 package files; they are not a live UIScrollView state capture.

Do not globally disable WebView scrolling speculatively: that has broader route, field reveal, accessibility, and selection implications. A native adaptation needs actual evidence of remaining root pan after the shared Main containment and viewport work. No native change is proposed as fixed or independently reviewed in this publication.

## Prepared observation and one owner request

[viewport-snapshot.js](unit-1/viewport-snapshot.js) is ready for the existing `wi.py` tool when Rora is inspectable. It reads layout/visual viewport dimensions, offsetTop/pageTop, root and sheet rectangles/scroll metrics, active field selection offsets, CSS viewport variables, and inert coverage. It records no typed content, storage, cookies, message text, network payloads, or image URLs; it does not focus/scroll/navigate. No collector or event listener was left running. Inspector setup cannot attach to an absent page, so it is prepared rather than falsely claimed active.

The role brief requires a blocked handoff when physical input is indispensable, and relay limit L3 allows only one `iphone-observation` wake per revision. The following is one grouped **baseline observation** request, not an install or a certification of future fixes. Please leave existing drafts intact, type nothing, send/save/create/delete nothing, and skip a step if it would disturb an existing working draft. Report skipped steps explicitly.

1. With the iPhone connected by USB, unlock it and open Rora. In Joined Feed, use an existing Aesthetic comment you own: open half-height comments, tap Edit, observe the first caret and keyboard gap, Cancel, expand to full height, and repeat. Then Reply without typing and swipe downward near the lower-left composer just above the keyboard. Note whether the Main title moves, a gap opens, or underlying controls become reachable. Repeat the Reply swipe in My Library Reader. Close/reopen comments and note whether normal scrolling/focus returns. A tap on a harmless Main navigation control can establish background reachability; do not use Like, Send, Share-send or Report as a test target.
2. Open Create Verse without creating anything. Focus an upper field and then the lower multiline description, close/reopen the keyboard, and return. Observe outer-title movement, automatic field reveal and the first caret; do not change existing text.
3. From Feed, open Messages and try left/right/right swipes; note each destination. Open and close Settings or a preview and repeat the page-back step. Tap a Look Into Verse row twice; note whether it stays closed. If an existing work discussion is accessible, note whether the compact work preview appears. Open an attachment picker in an empty composer, note whether multiple selection is offered, and Cancel; do not select/send or disturb an existing attachment draft.
4. Open Share on an existing post and scroll its content without selecting recipients/sending; note the top sliver and friend avatars. In Search, reveal the recent-history X without deleting. If convenient, note missing Reader/book-info avatars. End by reproducing the Aesthetic Edit gap again and leaving that sheet and keyboard visible, with the phone connected/unlocked and Rora foregrounded. If it will not reproduce, leave the comments composer visible and say so.

Then send all observations in the single command (replace the quoted text with what happened):

```text
relay admin request MAIN-B4 1 iphone-observation imac "Comments half/full Edit: ...; first caret: ...; Reply swipe Aesthetic/Library: ...; close cleanup: ...; Create keyboard: ...; Messages swipes/history: ...; Look Into toggle/preview: ...; picker Cancel/multiselect: ...; Share/Search/avatars: ...; current open surface: ...; skipped: ..."
```

The agent can then attempt a read-only geometry snapshot of the retained failure state, consume the owner's actual observations with their correct evidence class, and publish a consumable `ios-source`. Later candidate/device checks still must distinguish unchanged baseline observations from proof of a fix.

## Ledger contribution and disposition

| IDs | Current evidence | Status |
| --- | --- | --- |
| B4-01.1–01.4 | Existing isolation implementation inspected; owner's original background-interaction report carried | Unverified on the current device; physical interaction/accessibility not certified |
| B4-01.5 | Initial missing-containment claim withdrawn; existing containment's native failure is recorded in the follow-up | Open; Android-owned shared correction needed |
| B4-01.6–01.7 | Original owner Edit and Reply-swipe reproductions; measurement plan prepared | Blocked on grouped owner observation; no new agent repro |
| B4-01.8–01.9 | Detent/lock/focus ownership paths inspected | Unverified physical regression/cleanup |
| B4-01.10 | Initial omission claim withdrawn; viewport/isolation hypotheses were unmeasured in this turn | See follow-up native evidence; no fix yet |
| B4-01.11 | No actual touch input available to the agent this turn | Blocked; programmatic focus is not substituted |
| B4-01.12 | Android owner evidence from brief only | Android regression remains its platform lead's responsibility |
| B4-03.6 | R12 explicitly left caret open | Unverified; included in the single observation request |

Implemented: no runtime fix. Independently reviewed: no Batch 4 source clearance. Installed and observed: current R12 registration verified; prior R12 signed/install/asset chain carried. Owner accepted: none claimed. Deferred within batch: shared corrections, native decision after measurement, subsequent iPhone units, candidate reviews and final delivery. Audit mismatch: stale iPhone-pending server controls and older context checkout, both explained above. No unrelated work was implemented.

Verification: `python3 docs/reports/main-batch4/ios/unit-1/baseline-audit.py` checks exact trees, client ancestry, full app-registration equality, and byte equality of applicable context documents. Inspector failure remains explicit in its JSON. The JavaScript probe is syntax-checked as an async-function body without executing it. Documentation-only changes require no app build or historical suite restart. No diagnostics remain on the phone, and no app data was changed by this turn.
