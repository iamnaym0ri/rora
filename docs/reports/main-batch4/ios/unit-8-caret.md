# MAIN-B4 iPhone unit 8 — initial comment caret reproduced

**B4-03.6 is now reproduced on installed R12, not fixed.** On two native focuses of the empty Joined Feed Reader composer in half mode, the insertion caret appeared above the textarea border. Typing two temporary characters placed it inside the field without changing the measured field geometry. A full-mode comparison showed the caret inside the field. This supersedes the earlier “misplaced caret not captured” observation in unit 1, without certifying any candidate correction.

## Source and device

- Task `imac-continue-after-source`, execution `imac-mvaurzep-gvauc`; input #116 / `c257da51-c980-433a-befb-9ec369b15386`.
- Fetched exact input `b52f373197f1717c21525c644f62a67ce4f393b8` from origin. Four supplied artifact hashes match; the managed branch was clean at that commit.
- Installed R12 `8de78a8b100e91055ed02401c9864bdb53af21c2`, matching carried installation evidence and current script `index-CJbl8o7d.js`. No new installed-byte rehash, build, installation or deployment was performed.
- USB iPhone 11, iOS 27.0 (24A437), WebDriverAgent 16.15.0 / XCTest; 414×896 points, captures 828×1792 pixels. Existing runner reused under exclusive `iphone hold --owner imac-managed`.
- Native work 2026-10-16 10:58–11:06 UTC. Account28, My Library **Verse303 / Reader work3452**, canonical resource `303:reader:3452`. Display name was not used to construct a request.
- Runtime trees remain R12: frontend `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`, iOS `af508e9da20986263f57b0d3c49b4418c2e5b64e`, backend `42a5b36b0708e8428afd36fa468943a7db7401fe`. This publication changes only iMac reports/index.

## Native reproduction and comparison

1. Starting on Feed, freshly inspect the recovery state and confirm this ordinary composer’s durable draft is empty. Tap its discussion control at89,325. In half mode, the sheet is424pt tall and the empty input is at13,818,342×44pt.
2. Start a six-second native MJPEG recording; after its first frame arrives, native-tap the input at74,840. This overlaps the focus and keyboard transition without JavaScript focus, selection or layout changes.
3. The half-mode recording shows the caret above the field, including the final frame. Native-type `zz`, capture, then native-backspace twice. Measured lengths/selection are0/0 →2/2 →0/0. **No Enter or Send**, including keyboard-send, was activated.
4. Dismiss the keyboard with native accessory Done369,542. The sheet returns to half, document0. A tap on the grip did not expand it; an upward grip drag did. Verify `is-expanded`,848pt sheet height, then record another focus tap into the still-empty composer. This full-mode sample shows the caret inside the input.
5. Done, close the sheet, reopen. R12 retained full detent; collapse it with a native downward grip drag and verify half424pt before the next recording. The empty caret again appears above the input. No second text probe was needed.
6. Done, close, verify preservation/cleanup, capture Main Feed, release lock.

The following are **unmodified native captures**, published so reviewers can inspect the visual finding. They show the same owned Reader fixture used in unit1, not private Messages. Coordinates below are physical pixels, twice the point coordinates in the DOM inspection.

| Case | Capture | Observed caret |
|---|---|---|
| First half-mode focus, empty | [last recorded frame](unit-8-caret/captures/half-empty-misplaced.jpg) | Blue caret at approximately x52–55,y863–904, entirely above the textarea outline at about y912. |
| Same focus after typing `zz` | [native PNG](unit-8-caret/captures/half-typed-inside.png) | Caret beside the two characters, x82–85,y934–975, inside the field. |
| Full-mode focus, empty | [native PNG](unit-8-caret/captures/full-empty-inside.png) | Caret inside at the placeholder’s start. The recording also shows it inside on sampled visible frames. |
| Reopened and collapsed to half, empty | [native PNG](unit-8-caret/captures/reopened-half-misplaced.png) | Caret at x52–55,y862–905, again above the textarea. |

Both half recordings contain the misplaced caret across several blink cycles. First-half frames14–55 include visible samples around y863–904; reopened-half settled samples have the same position. Blank/blink-off frames are not evidence of a missing caret. The earlier `half-focused-native` PNG happened to catch a blink-off state; the recording supplies the visible evidence.

All three settled focus inspections report document `scrollY`/html scrollTop388, visual height508/offsetTop388, sheet bottom508, and textarea rect **x13,y456,width342,height44**. The empty selection is0/0. After typing, the same textarea rect remains and selection becomes2/2. Thus valid DOM selection and apparently correct field geometry alone did not establish correct native caret paint.

## Source correlation, not a proven cause

In R12 [MainCommentsSheet.jsx](../../../../rora-frontend/src/main/feed/MainCommentsSheet.jsx), the ordinary composer is the existing controlled textarea (lines393–408), and `MobileBottomSheet` receives `resizeWithHandle` (line392). There is no separate ordinary-focus handler in that textarea. Edit/reply and IME were not exercised in this unit.

[MobileOverlayPrimitives.jsx](../../../../rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx) computes half/full heights, increases the half minimum while typing, and updates the variables from layout/viewport observers (lines100–139). [feedBatch.css](../../../../rora-frontend/src/main/feed/feedBatch.css) animates sheet height and transform for260ms (lines233–236). [useKeyboardInset.js](../../../../rora-frontend/src/main/mobile/useKeyboardInset.js) publishes the visual viewport changes on animation frames. Input, sheet and all sampled ancestors have computed `transform:none` after settling; the sheet still has its height transition. This is not proof that no transform existed during the transition.

The half sheet grows **424→460pt**, a36pt increase. The empty misplaced caret is approximately36pt above the correctly painted position; full mode has different starting geometry and did not reproduce in this sample. **Inference:** sheet resizing during keyboard focus may leave native insertion geometry stale until text input refreshes it. These measurements support examining that sequence alongside the already-reproduced root pan. They do not isolate a WebKit cause, prove which observer/animation is responsible, or establish that disabling one transition will fix every surface. No live CSS experiment or native inset change was made.

Android should incorporate this baseline into the shared viewport/sheet correction and recheck the exact native sequence on the combined candidate. Preserve selection, IME, detents and ordinary drafts; this evidence does not justify blur/refocus loops, selection resets or continuous root-scroll forcing. No speculative native runtime patch is proposed.

## Preservation and verification

Fresh before/after `/me` returned200/account28. **All24 draft/reply values match by account/type/key**, including the pre-existing one-character Aesthetic draft and all reply targets. The tested ordinary draft is empty again. Both working and durable stores agree; pending actions0, mutations0, unknown types0. Push binding, push taps, installation and notification-owner hashes match.

The whole recovery journal hash changed from `12668927c3df4e8a5848ef3606b95c73922269d345af0d07ea8ef6f28b0d58bf` to `3be62f4619ad693db065da6dd984834cf594a7db6ce667331a2b76f351e07ff8`. The touched draft moved in row order after the text probe. The probe does not capture every row’s timestamps/metadata, so no exhaustive metadata-delta or byte-equality claim is made. Value equality is checked independently of row order.

Returned to loaded Main Feed: document0, visual896/offset0, no editable focus, dialogs, inert elements or settled diagnostic globals. [Lock receipt](unit-8-caret/lock-release.json) records no holder. No social action submitted, Verse/work detail opened, session created or settings changed. Local pending counts are not a full network-write audit.

- [Sanitized evidence](unit-8-caret/evidence.json), [43-command ledger](unit-8-caret/actions.jsonl), [verification results](unit-8-caret/verification.json).
- [Offline verifier](unit-8-caret/verify-evidence.py): local raw hashes/pixels PASS; portable `--published` PASS; portable `--published --pixels` PASS. It verifies18 JS inspections,13 geometry samples,3 recordings/170 frame hashes,9 PNG hashes,4 published captures,24 preserved values, input pins and pinned runtime trees. Pixel recomputation requires Pillow; ordinary published mode uses the standard library and Git.
- Portable checks rehash the four published images and match them to their original capture/stream records. The remaining raw receipts and frames stay local. Their hashes and sanitized summaries are provenance, not independent reconstruction of omitted material.
- The blue-color ROI measurement is a narrow corroboration of manual image inspection, not a general caret detector. MJPEG is lossy and sampled at about10fps. Frame names use host receipt times; recorded tap start/end are command bounds, not exact touch delivery/compositor times. The precise first rendered frame is still not guaranteed.
- Retained unsuccessful intent: `full-before-focus` / `full-before-native` were named before the grip tap was found ineffective; their actual geometry is half. `reopen-half-before` was actually retained full. Assertions use the subsequent verified drag states, not those names. A local source read initially used the wrong `MobileOverlayPrimitives.jsx` path and was corrected; it did not touch the device.

## Ledger contribution and remaining work

| Requirement | Current outcome |
|---|---|
| B4-03.6 initial misplaced caret | **Reproduced** twice in half-mode ordinary Reader composer; full comparison sampled inside. Correction and installed candidate acceptance remain open. |
| B4-01 keyboard/root geometry | Corroborates388pt focus pan and correct-looking DOM rect despite misplaced native caret; no isolation or root-scroll fix claimed. |
| Draft/focus cleanup | Temporary0→2→0 text verified, all24 values preserved, final Feed restored. This does not verify unsent edit/reply dismissal or uncertain mutations. |

IME, multiline comments, native selection gestures, first edit/reply paint, other recipes and fonts, reduced motion, accessibility and the exact first compositor frame remain unverified. Existing units1–7, pending evidence-review corrections, shared-client/backend reviews, `ios-complete`, corrected-delivery observation and combined-R installation gates remain open. This unit supplies a consumable reproduction, not a complete native-contribution declaration or owner acceptance.
