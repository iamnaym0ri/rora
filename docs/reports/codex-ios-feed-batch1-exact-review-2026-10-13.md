# Feed Batch 1 — independent iPhone/client review

**Disposition: changes requested on client C `6587ccc7b5c9f57a5b42ebe08a163e9ec0d0604b`.** Three concrete shared-client findings below must be returned to Android, the primary implementer. This publication contains review/evidence only; no competing React/CSS or native implementation. No combined candidate has been approved or installed.

## Exact source and installed boundary

- Reviewed Android branch: `android/feed-repair-batch1`, pinned complete client C above.
- Root tree: `af8cde586eb2d59594809433763c0275bd281345`.
- Frontend tree: `154c2490ecade00e34ff7220efd1adc76f607ffe`.
- Local exact checkout: `/Users/josh/Projects/rora-ios-feed1-c6587` (clean tracked source).
- All 62 changed blobs were retrieved at C, decoded and checked against their Git blob IDs. Overlaying them onto complete R7 reconstructed the exact full root and frontend trees. Reconstructed commit bytes also hash to C; this is not a frontend-only approximation. Dependency symlink uses the existing local R7 installation; dependency manifests are unchanged.
- Installed iPhone remains accepted R7 R `6da463d5717148160dd05c243ae3f38c6b3d2b39`, C `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6`, account28. The coordinator reports Android also remains R7. No device was polled, built for, installed, cleared or mutated during this review. Historical three-draft receipts are not a fresh replacement-boundary inspection.
- Server contract reviewed at B `97a42fada8ce9c43ff4fcd91a02ace3e05ed5b75`, `docs/reports/feed-batch1-server-contracts.md`. It remains a proposed backend source, not proof of API/function rollout. C must not be installed before reviewed combined assembly and the operator's rollout receipt.
- Website W `deddcfb937bbd2327cf7d319259a76a187b6f057` remains separate and must be preserved during later integration. No deployment or environment change occurred here.

## Findings for Android

### IR-FB1-01 — P1: an older reconciliation read overwrites an acknowledged save

Source: `rora-frontend/src/main/sections/FeedSection.jsx:1399` (especially 1405–1411), save acknowledgment at 1730–1733; like recovery at 1698. Requirements F4.8, F6.4, F6.6 and truthful state feedback.

Independently reproduced in the real React UI in desktop WebKit, using controlled fixture responses only:

1. Start a Reader like POST and a save PUT; hold both responses.
2. Lose the like response. Its recovery GET captures the post before the save commits, with `isSaved:false`; hold that GET response.
3. Acknowledge the save with `{saved:true}`. The button becomes **Saved** and confirmation appears.
4. Release the older GET. The button becomes **Save**, despite the later confirmed save.

`packetVersions` advances at action start, but not at the acknowledgment. The GET begins after both starts, so its version remains valid even after save acknowledgment. It then writes *both* action states and all stats. The same shared path serves generic non-idempotent save toggles; presenting an already-saved item as unsaved can make a subsequent explicit toggle perform the opposite of the displayed intent.

Correction should protect acknowledged mutations from older reads, and scope reconciliation/uncertainty clearing to the action or fields it can authoritatively resolve. Check concurrent like/save/comment-count consumers together. Retain the existing endpoint contracts and no-blind-toggle rule. The focused regression is `a like reconciliation cannot overwrite a later acknowledged save` in the evidence test file; it fails on the final Saved assertion after observing Saved successfully before releasing the old GET.

### IR-FB1-02 — P2: Escape closes Reader preview underneath its comments sheet

Source: `rora-frontend/src/main/sections/FeedSection.jsx:2146` (unconditional window Escape listener), newly nested preview comment action at 2913–2915. Requirements F4.4, F5.13, F6.3 and hardware-keyboard dismissal.

Open Reader preview, open its new comments action, then press Escape in the comment composer. Both comments and the underlying preview disappear. The preview is correctly inert while comments are open, and the composer is the actual hit target; the independent observation proves this is dismissal arbitration, not z-index failure. The shared comments focus hook closes the top sheet, then the preview's window listener processes the same event without checking whether another modal owns Escape.

Route Escape through the modal owner or gate the preview listener while covered/inert. Review the analogous Share path from this newly expanded preview action area. One dismissal should close the upper sheet and restore preview focus/context; closing the preview is a separate action. Automated regression: `Reader preview comments are above the preview and Escape closes only the top sheet`.

### IR-FB1-03 — P2: Inbox's new focus hook does not isolate the background

Source: `rora-frontend/src/main/components/MainInboxOverlay.jsx:135`–137 and returned fragment at 513 onward; shared hook's layer assumption in `rora-frontend/src/main/mobile/useModalFocus.js:99`–110. Requirements F6.3 and accessibility within the changed Inbox scope.

The hook assumes the dialog container's parent is a dedicated modal layer. Inbox passes an `aside` whose parent is the entire `.main-shell-root`, with its scrim as a sibling. In the actual app DOM the hook therefore changes **zero** inert nodes; Feed remains outside an inert ancestor. The aside also has no `role="dialog"` or `aria-modal`. Tab trapping alone does not provide screen-reader isolation.

Provide the expected layer boundary (or explicitly support Inbox's structure in the shared hook), preserve the scrim, and expose the modal semantics. Verify underlying controls are excluded while open and restored after exit. This is an incomplete newly added modal adaptation in changed scope; the review does not claim R7 already offered correct Inbox isolation. Automated regression: `Inbox modal hides underlying controls from accessibility and releases them on close`.

## Independent verification

Evidence lives beside this report in `codex-ios-feed-batch1-exact-review-2026-10-13-evidence/`.

- **56/56 focused Node tests pass independently** on exact C: Feed gesture/resource/IME/thread model, recovery journal including paired native operation retry, inbox API/rows/action boundaries and reduced motion. `focused-tests.txt` records the complete run.
- **Eight of eleven distinct final WebKit checks pass**: seven of nine core checks, plus the clipboard check. Core failures are IR-FB1-02 and IR-FB1-03; the separately added cross-action check fails on IR-FB1-01. Failure assertions retain the desired behavior; they were not converted to expected-bug passes. See `core-webkit-results.json`, `core-webkit-run.txt`, `cross-action-results.json`, `cross-action-run.txt`, `clipboard-results.json` and `clipboard-run.txt`.
- Composition-confirmation Enter causes zero POSTs; Shift+Enter causes none; ordinary Return submits once. Accepted text appears once and the submitted draft clears.
- A held old comments GET cannot erase a newer accepted comment. The optimistic outer row identity survives acknowledgment, and a newer composer draft is preserved.
- Search renders all 12 returned users internally. A nested synthetic touch scroll leaves the sheet open. The dedicated handle measures 104×36, restores position on pointer cancellation and closes upward through actual WebKit mouse pointer capture. Keyboard opener focus is restored.
- The half-height comments sheet measures 195 px with a 390 px visible viewport at offsetTop 60. The composer bottom is 441.98 within visible bottom 450; content scrolls internally. Reduced-motion close releases all inert nodes and restores a keyboard-focused opener. This is a CSS viewport proxy, not iOS keyboard proof.
- Reader and Showcase lost-ack recovery each use one POST with identical body `operationId` / `Idempotency-Key`. Recovery checks the work ID/text/parent, suppresses the generic Main persona, and hydrates the Verse persona through the typed read. A filtered empty native page advances to its cursor. A newer local draft survives.
- Friends' ordinary list height equals five complete rows (535 px in this fixture). Real router Back restores its open sheet and scrollTop 120. Explicit close retires restoration; reload does not reopen it.
- Reader preview is centered at y84.4 with height675.19 (80% of844) and its nested comments is the top hit target. Its Escape issue remains open above.
- Clipboard rejection and a held write produce no success pill; resolving the write produces Copied. Repeating a successful copy coalesces to one pill. Share Escape releases inert state and restores its keyboard opener. The clipboard was stubbed: no host clipboard was changed. This exercises the web toast host, not the native AppNoticeHost/OS permission path.

The first exploratory four-test run had two **harness expectation failures**, retained in `initial-*`: Safari/WebKit mouse clicks do not focus ordinary buttons, so demanding restoration to the clicked trigger conflated mouse and keyboard modality. The corrected tests explicitly focus/activate the trigger with the keyboard and pass; this correction is not counted as a client fix. The Search and comment gesture/layout assertions before those focus checks had already passed. No repaired-source success is inferred from the earlier R7 negative reproductions.

The initial clipboard fixture incorrectly returned `url` instead of the existing `canonicalUrl` contract and correctly left Copy disabled. Correcting only that mock produced the passing run; its initial log/JSON is retained and excluded from client findings.

The earlier iMac baseline findings IOS-FEED01 (nested Search scroll steals dismissal), IOS-FEED02 (composition submits), and IOS-FEED03 (late GET erases an acknowledgment) are **fixed in proposed source and independently verified in desktop WebKit** above. Their physical iPhone verification is deferred to the combined candidate. The new findings remain **open**; overall review is partially passed. No source-identity mismatch was found.

Android's full frontend build and four existing R7 lint errors are carried evidence, not independently reauthored here. No broad historical suite was restarted. The narrower independent tests identify release-relevant failures despite the existing suite being green.

## iOS/platform and shared-contract disposition

- No Swift/Capacitor/config/signing change is justified by the source inspected so far. The three corrections belong to Android's shared client files. If a subsequent actual iOS requirement needs native code, assign it explicitly and have Android review the authored delta.
- Dedicated handles remove the R7 outer-body touch listener that stole nested Search scrolls. Pointer cancellation and reversed/short gestures are covered by source plus focused checks. Trusted WKWebView finger scrolling, iOS edge Back arbitration and touch cancellation still require the final combined phone build.
- Existing viewport offset/height variables are reused; the keyboard proxy above checks offsetTop as well as height. Software Return/Send, real IME, physical/hardware keyboard, safe-area/notch placement, Dynamic Type and VoiceOver remain device checks, not certified by desktop emulation. Broader accessibility remains recorded separately.
- Native share: installed dependency `@capacitor/share`8.0.2 resolves only completed UIActivity outcomes and rejects cancellation. New caller displays no delivery success for chooser open/cancel; completion is not proof of recipient delivery. Actual iOS share/clipboard permissions remain device checks. Clipboard source awaits the write before confirmation; attribution remains non-blocking. The new native `AppNoticeHost` branch recognizes the shared confirmation ID; physical accessibility/position remains pending.
- Server/native reliability: native POSTs require the paired body/header UUID and new atomic RPC; the original JSON/parent shape is retained on retry. Recovery retains uncertainty for access/expiry/unavailability rather than issuing a new ID. No migration or rollout was attempted by this agent. Native discussion notification parity, generic parent-author notification and existing pagination/fanout limitations stay explicit in the server contract.
- Search/session guards, account-keyed comment resources, typed native capability checks and shared reliable-action consumers were inspected. Focused existing boundary tests remain green; this is not a fresh end-to-end phone account/session certificate.

## Handoff and remaining delivery work

Android owns IR-FB1-01 through03. Publish the corrected complete client and concise evidence; iMac will recheck the exact delta and failing regressions, including shared consumers. Then the server assembles one reviewed combined R and records required operator rollout. Build/install that exact R only at the coordinated owner stopping point, with a **fresh** account28/session/draft/pending-state inspection and matching signing. Preserve legitimate intervening state; no uninstall or clearing.

No owner retry is needed now. Both apps remain R7. Photo312, Video323/event1928, closed recovery proof and forbidden operations `0947aa67` / `20dcb1ce` were untouched. All browser application/WS traffic was locally mocked or blocked; no live sends, calls, destructive inbox actions, faults or fixtures were used. Android's policy-blocked temporary logs were not accessed or removed. Local test browsers/servers are stopped; no diagnostics were installed on a phone.

The accompanying requirement-dispositions table tracks all 61 product requirements without promoting source review, carried evidence, or desktop proxies to installed/owner acceptance.
