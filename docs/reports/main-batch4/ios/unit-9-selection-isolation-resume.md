# MAIN-B4 iPhone unit 9 — native editing, isolation snapshots and restoration

**The device-readiness blocker is resolved for this bounded session.** Installed R12 supports the sampled native caret reposition/insertion, internal comment scroll, half/full detents, keyboard dismissal and sheet-close restoration. The keyboard still pans the document by 388 pt and the initial empty half-mode caret is painted above the input. Background inert ownership remains present in these samples; nine named Main controls disappear from the native accessibility tree while the sheet is open. This does not establish universal tap isolation or actual VoiceOver navigation, and no candidate fix is certified.

## Source, device and safe entry

Task `imac-continue-after-source`, execution `imac-mvbhv5q3-5pd0z`, causation `28168a71-2edd-43e5-be2a-57e1a08b981e` (#141). Fetched exact `d3a0d724f4cd57ed95fe189487e43922aed11acb`; all five supplied artifact hashes match. The clean managed branch began at `cb7483146b90c515217aba1e3c196439d26387b5`; intervening server-review documentation is preserved.

Native observations: **2026-10-16 21:44–21:51 UTC**, USB iPhone 11 / iOS 27.0 (24A437), WDA 16.15.0 XCTest, 414×896 pt / 828×1792 px. Existing WDA reused; no start/build/install. Initial screenshot showed unlocked Home, not the Camera screen from the [earlier blocked unit 9 attempt](unit-9-selection-isolation.md). Rora was state 2/background suspended. Under exclusive `iphone hold --owner imac-managed`, authorized activation resumed Rora to Profile. After fresh preservation inspection, native Feed navigation opened the existing account's Joined Feed. No other app, notification or setting was opened.

The current asset is `index-CJbl8o7d.js`, matching carried R12 installation evidence (`8de78a8b100e91055ed02401c9864bdb53af21c2`); no fresh binary-byte rehash is claimed. Canonical inspected resource is **Verse 303 / Reader work 3452**, key `303:reader:3452`, account 28. Its ordinary draft was freshly empty before typing. All six runtime trees remain R12; this source changes only iMac reports/probes/index.

## Observations and limits

| Check | Actual result |
| --- | --- |
| Native AX baseline | Before opening comments, nine named controls occur: Search, Friends Corner, inbox, menu, Feed, Messages, Verse Hub, Overview, Profile. |
| Half/keyboard/full isolation samples | Those nine controls are absent from six native AX snapshots. DOM inspections retain 33 inert nodes; background header, stage and dock are inert. The dialog/composer remain outside inert. This is an AX projection observation, not a VoiceOver traversal test. |
| Keyboard focus | Half sheet424→460pt; document/visual offset0→388pt; visual height896→508. Initial empty caret again appears above the field. Inert ownership remains33, so this reproduction does not show loss of inert as the cause of the pan. |
| Native caret editing | Native type `alpha beta`: length10, caret10. An 800 ms native long press at60,478 moves caret to4. A follow-up tap does not show a Select menu. Native `z` inserts at that position: length11, caret5. Native tap205,478 moves caret to11, then11 backspaces restore length0/caret0. No JS focus, selection or value assignment. No Return/Send. |
| Normal keyboard dismissal | Accessory Done closes keyboard, document returns0, half sheet stays open at424pt, background still inert. After blur, activeElement is BODY in the sampled DOM; no background control is focused. |
| Internal scrolling | Native swipe300,754→300,584 moves sheet-body scrollTop0→152 while document remains0 and sheet remains open. |
| Scrim/background tap | Native tap249,76 at the obscured Search control dismisses the sheet through its scrim. Search does not open; route remains `/main/feed`, dialogs empty, inert0, document0. Focus returns to the originating `main-feed-packet-shell` fallback, not the tapped Search button. |
| Reopen/full/close | Comments reopen empty and usable. One grip tap does not expand; the subsequent native grip drag207,487→207,150 reaches `is-expanded`,848pt full detent. Native Close379,97 restores the Feed packet focus, inert0 and document0. |

Range selection, selection handles, clipboard operations, IME composition, actual VoiceOver traversal, child-overlay layering and background activation during the original lower-left keyboard swipe were **not certified**. One unsuccessful long-press/tap attempt to open a selection menu is retained; it does not establish a product selection defect. The native caret reposition and insertion do establish this narrower editing behavior. The scrubbed AX summaries retain only relevant standard control labels, metadata and counts; raw trees include comment contents and stay private.

Four **unmodified original native PNGs** are published for review:

- [Empty keyboard composer](unit-9-selection-isolation-resume/captures/focused-empty-capture.png): the caret is visibly above the input; this repeats unit8 without adding frame timing claims.
- [After long press](unit-9-selection-isolation-resume/captures/selection-menu-capture.png): caret sits within `alpha beta`; despite the attempted-capture name, **no selection menu appears**.
- [Actual full detent](unit-9-selection-isolation-resume/captures/full-detent-capture.png): full comments body and empty composer.
- [Returned Feed](unit-9-selection-isolation-resume/captures/returned-feed-capture.png).

The `full-reopened-*` records precede the successful drag and measure424pt half mode. Their attempt-based names are not evidence of expansion. The later `full-detent-*` records show848pt. Native capture receipt times are host timestamps, not exact compositor timing.

## Preservation and evidence

Fresh before 21:44:43.863Z and after 21:51:02.528Z `/me` reads returned 200/account 28. All **24 draft/reply values** match by account/type/key, including the unrelated one-character Aesthetic draft and reply targets. Four push/device binding hashes match. Working and durable journals agree at both boundaries; actions0, mutations0, unknown types0. These are local recovery-state observations, not a network-write audit. Existing automatic resume traffic is not claimed write-free; no social/send/save/like/share/delete/report control or keyboard-send was submitted.

The whole journal changed from `3be62f4619ad693db065da6dd984834cf594a7db6ce667331a2b76f351e07ff8` to `533b9dfa96c02dd5ba6cead739c09426a5036995dd6b2f8e35233779429e1cc6` following the temporary ordinary draft. No byte-equality or exhaustive metadata-equality claim is made.

The final read-only cleanup inspection reports loaded Main Feed, document0, visual896/offset0, no editable focus/dialog/inert or settled diagnostic globals. [Lock receipt](unit-9-selection-isolation-resume/lock-release.json) has no holder. Device and keyboard settings remain unchanged.

One capture bookkeeping failure occurred: the first driver process asserted on a duplicate `focused-empty` result name after the successful inspection. It stopped **before** attempting that screenshot, overwrote nothing and released its lock. The lock was reacquired and the screenshot taken under a unique name; the focus input was not replayed. The 59 successful command receipts remain chronological across those two lock sessions. This is disclosed separately from product findings.

- [Evidence](unit-9-selection-isolation-resume/evidence.json), [59-command ledger](unit-9-selection-isolation-resume/actions.jsonl), [verification](unit-9-selection-isolation-resume/verification.json).
- [Verifier](unit-9-selection-isolation-resume/verify-evidence.py): local raw-receipt and `--published` PASS; 18 JS inspections / 15 state samples, 8 native AX snapshots, 14 capture hashes, 4 original published PNGs, 5 input pins, 24 preserved values and 4 binding hashes. Published mode verifies summaries/source/PNG hashes; it cannot reproduce omitted private pixels/AX or the phone's state.
- [Compact read-only probe](unit-9-selection-isolation-resume/state.js); the reused capture driver, prior modal probe, preservation probe and cleanup probe are hash-bound in evidence. No persistent collector or live CSS experiment was installed.

Reproduce the offline evidence checks from repository root:

```sh
python3 docs/reports/main-batch4/ios/unit-9-selection-isolation-resume/verify-evidence.py
python3 docs/reports/main-batch4/ios/unit-9-selection-isolation-resume/verify-evidence.py --published
```

## Ledger contribution and next action

Android owns the ledger. Record **B4-01.1/.2/.3** as narrower baseline evidence: sampled background controls inert/absent from AX, one scrim tap prevents Search activation, focus does not move to a background control. Keep universal interaction and VoiceOver acceptance open. **B4-01.8** gains native caret insertion, keyboard dismissal, internal scroll and drag-detent observations; selected ranges/IME remain open. **B4-01.9** gains two dismissal/restoration samples and successful reopening; no retained lock observed. **B4-03.6** remains reproduced on R12, not fixed.

Preserve these behaviors when integrating the shared viewport correction. Geometry, inert state and AX must remain separate from caret painting and actual accessibility navigation. Existing source places modal inert ownership in `useModalFocus` and portal/detent handling in `MobileOverlayPrimitives`; these unchanged files are hash-bound, not runtime corrections from this turn. No additional iOS-native patch is justified by these samples alone. Server should independently review this exact evidence-only successor. Combined-candidate native rechecks, remaining range/IME/VoiceOver limits and delivery stay open; no `ios-complete` or owner-acceptance declaration is made here.
