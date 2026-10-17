# MAIN-B4 iPhone unit 4 — Messages navigation and Look Into row toggle

**Status: reproduced on installed R12; shared corrections and candidate rechecks remain open.** This unit supplies native evidence for B4-07.1–07.4, part of 07.6/07.7, and 09.1/09.2. It changes no runtime source and does not declare `ios-complete` or owner acceptance.

## Binding and method

- Task `imac-continue-after-source`, execution `imac-mvar2n8h-0pwxt`, causation `eb0b0d10-8e20-4e70-aa75-f547ac6b5e86` (#78).
- Fetched input `71fab4996b7b72099f44236a1b3a41dec483ed09` from origin. Its three supplied artifact hashes match. Work began at clean `36ee13f3ac1500fd015b80236c10a70aed3f73cd`, preserving the independent server review added after that input.
- iPhone 11, iOS 27.0 (24A437), UDID `00008030-000C4D5C346B402E`, USB; WebDriverAgent 16.15.0 XCTest input, screen414×896 points /828×1792 pixels. Observation09:29–09:35 UTC, 2026-10-16.
- Installed R12 lineage `8de78a8b100e91055ed02401c9864bdb53af21c2`; current bundle entry `index-CJbl8o7d.js` agrees with the existing installation receipt. No fresh installed executable rehash claimed. Frontend, native and backend trees remain identical to R12.
- Used the `rora-iphone` skill and exclusive `iphone hold --owner imac-managed`. Every navigation, swipe and tap below is native XCTest input. JavaScript only inspected route, geometry, ARIA state and preservation data; it did not dispatch inputs or change product state.
- [Command receipts](unit-4-messages/actions.jsonl), [sanitized observations](unit-4-messages/evidence.json), [offline verifier](unit-4-messages/verify-evidence.py). All53 commands succeeded;18 state samples and8 unmodified native PNG hashes retained. No inspector retry was needed in this unit.

The PNGs and one native accessibility tree contain existing conversation previews. Their raw bytes stay in the ignored local `unit-4-messages/private/` directory. The publication contains sanitized observations and capture hashes, not those private previews. The iMac inspected the native captures; a reviewer of the published source cannot independently re-inspect their pixels. No images were edited or synthesized.

## Native results

### Swipe direction and actual page history

All list swipes were horizontal,250 points,450ms,80ms initial hold. Ordinary gestures started in the noninteractive list heading at x80 or330, y181/187; they avoided conversation activation, contact inputs and media. The one edge-start gesture began at x8,y187 and ended at x330,y187.

| Native step | Settled observation | Requirement implication |
|---|---|---|
| Feed → Messages using bottom dock | `/main/messages`, history index4, DMs active | Known actual Main-page origin |
| Swipe left from DMs | DMs stays active, same route/index | B4-07.1 reproduced |
| Swipe right from DMs | Look Into becomes active, same route/index | Reversed order; does not return to Feed |
| Swipe right from Look Into | Look Into stays active | B4-07.2 reproduced |
| Swipe left from Look Into | DMs becomes active | Confirms installed inverse mapping |
| Feed → Verses → Messages using dock | Verses index6, Messages index7 | Establishes Verses as the previous actual Main page |
| Open Messages menu; swipe right on its scrim | Menu stays open; underlying DMs and index7 unchanged | Bounded positive overlay-isolation observation |
| Menu → Settings, then native Settings Back button | `/settings` index8 → `/main/messages` index7 | Settings retains its own Back behavior |
| Edge-start right swipe from those DMs | Look Into becomes active, Messages index7 remains | No return to Verses; no additional page transition in this sample |

The history numbers are read-only React Router/browser observations, not a proposed history algorithm. A corrected client must distinguish actual Main pages from Settings, profiles, Verse previews and overlays. This run proves absence of the required page-back action on R12; it does **not** prove how a future history implementation handles every overlay or a missing prior page.

### Tab list position

Native vertical swipe on Look Into's left margin, `(8,714)→(8,380)` over500ms, moved its internal list from scrollTop0 to512. Native taps DMs → Look Into then returned that same list to0. The document itself stayed at scrollY0 throughout all18 snapshots.

This is a concrete loss of the tab's **list position** relevant to B4-07.7. Inner conversation reading anchors and selected conversations were not tested in this run. Durable drafts were checked independently and preserved. Do not convert this list result into a claim that message bodies or drafts were lost.

### Look Into row toggle

The tested row is **Verse303 / `v:303`, Reader**, with the available dropdown targets `work:3452` and `work:3449`. Display title is My Library (the installed label spells it “MY LIBLARY”). The probe extracts canonical coordinates from current component props; it does not match a Verse by name.

1. Native tap `(205,391)` on the row body opens the dropdown. Row `aria-expanded=true`; row height275.1875pt, dropdown height115pt.
2. Native tap the same body coordinate again. Both the next native screenshot and the later settled inspection still show it open with the same dimensions and `aria-expanded=true`.
3. Native tap the inner dropdown toggle `(207,507)`. It closes; all Verse-row expanded states are false in the settled inspection.

Thus B4-09.1 is reproduced for an exact native Reader row. No dropdown child target, conversation, Enter Verse control or send action was activated. The capture sequence proves the second tap fails to leave the row closed. It does not resolve the sub-frame collapse/reopen timing; that causal ordering below comes from source inspection.

## Source findings for Android

These paths and line numbers refer to unchanged R12, with source hashes in the evidence file.

1. `rora-frontend/src/main/messages/MessagesSection.jsx:4299–4329`: the list touch handler explicitly routes positive deltaX from DMs to Look Into and negative deltaX from Look Into to DMs. It has no navigation callback for previous Main page. The native observations match this code exactly.
2. `MessagesSection.jsx:157–179`: existing exclusions cover buttons, links, fields, media/carousels and sheets. The list handler is separate from `useSwipeBack` used for open conversations. Reversing the signs alone will not supply page history or guarantee one gesture has one owner. Preserve exclusion, selection, row-gesture and overlay behavior when adding page navigation.
3. `MessagesSection.jsx:2480–2515`: tab switches reset selected thread state, Look Into rows/cursor and reply target. `MessagesSection.jsx:4460–4492` conditionally unmounts one rail and mounts the other. The native list512→0 result is consistent with this remount; conversation/draft retention requires deliberate review rather than assuming the tab buttons only change visibility.
4. `rora-frontend/src/main/messages/components/LookIntoRail.jsx:114–139,190–213,260–269`: the document `pointerdown` outside-dismiss handler only exempts the inner `dropdownRef`. The enclosing Verse row body is outside that ref. Its later click calls `toggleTargetPicker`. Source inference: tapping the open row first clears `openTargetKey` on pointerdown, then the row click can observe the closed state and reopen it. The inner toggle sits inside the ref, consistent with its successful native close. Scope the outside boundary/toggle ownership so a row tap is one toggle; retain child stop-propagation and accurate ARIA state. This run did not install event listeners to capture that exact ordering.
5. `rora-frontend/src/main/settings/SettingsPage.jsx:817–843`: Settings Back already uses its own history return, and its swipe hook closes a sub-section first. `MainShell.jsx:3160–3169` uses Main dock navigation. A new Main page stack should not treat those transient returns as new page destinations.

No native-only modification is justified by these results. The observed behavior is directly represented in shared React logic. Android owns the correction; iMac will review and recheck the eventual combined source.

## Preservation and cleanup

Fresh `/rora/main/me` returned account28/200 before and after. All24 existing draft/reply value hashes match, including the legitimate nonempty draft; the entire recovery journal and all five inspected push/installation/binding storage hashes match. Durable journal equals working journal at both boundaries. Actions0, mutations0, unknown row types0. No text was entered, attachment selected, conversation row opened, message/comment sent, or settings field changed.

Returned to Main Feed with no keyboard, editable focus, dialog or inert residue; visual viewport896/offset0, document0. The immediate return screenshot catches Feed loading; the later preservation read still confirms Feed and the existing session. No claim is made that this screenshot proves all Feed data loaded.

Cleaned three settled inspector result slots left from earlier bounded inspection timeouts. The current wrapper slot was skipped and the inspector deletes its own completed result. Cleanup returned no remaining settled slots. No persistent diagnostic listener was installed. Driver exited normally and `iphone lock-status` reported `holder:null`. No build, install, deployment, dependency installation, social mutation, account switch or storage clear occurred.

## Ledger contribution and limits

| IDs | Outcome to carry into Android's live ledger |
|---|---|
| B4-07.1/07.2/07.3 | Native R12 failures reproduced. Correct source and installed acceptance remain open. |
| B4-07.4 | Menu isolation and Settings Back sampled successfully; correct future page-history exclusions remain open. Profiles/Verse previews not exercised here. |
| B4-07.5 | No-history fallback unverified; did not reset owner navigation/session to manufacture it. |
| B4-07.6 | One edge-start gesture and one modal scrim gesture observed. Media controls, message-row gestures, selection and comprehensive edge arbitration remain unverified. |
| B4-07.7 | Look Into list position loss512→0 reproduced. All durable draft values preserved; per-conversation position/selection unverified. |
| B4-09.1/09.2 | Exact Verse303 row toggle failure reproduced; competing pointerdown/click explanation is source-derived. Inner toggle closes; child activation/VoiceOver/full accessibility acceptance still open. |
| B4-09.3/09.4 | Work preview/media not exercised in this unit. |

Verification: `python3 docs/reports/main-batch4/ios/unit-4-messages/verify-evidence.py` packages only checked local receipts; `--published` checks the committed sanitized evidence, hashes/command bindings and unchanged runtime sources without needing private captures. Both modes must pass. This is evidence validation, not a new application test or a fix certification.

Remaining iMac work: attachment picker and local previews, actual Look Into work preview, remaining avatar surfaces, review corrections when assigned, source reviews and candidate native rechecks including comments/Create. Initial-frame caret, IME, VoiceOver and comprehensive keyboard/background-isolation guarantees stay open. No owner acceptance claimed.
