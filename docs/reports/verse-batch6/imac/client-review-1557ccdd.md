# Corrected client candidate — focused independent review

**REVIEW-PASS**, 22 October 2026. **I6-F-AESTHETIC-01 is closed. NR-1/C6-NATIVE-01 is cleared for all required surface classes**, using this focused physical correction and unchanged earlier evidence. This is client acceptance for the exact source below, not release installation or owner acceptance.

Task `imac-review-client`, execution `imac-mvj80kju-1fpb7`, causation #738 / `1d4451dc-7ee2-4e86-a734-32630c36fefb`. Requirements advanced: B6-1.06, B6-1.24, B6-1.25. Coordinator directive95: delta only; #728 passes carry.

## Source and boundaries [C]

- Reviewed client **1557ccdd41e4cea68de20f2ae39e7ece0485ebfe**, product **d2a386cc1e86b3756e73cd0c338a97115ddad068**, compared with **1a41e69613a1d44c3db769445d5ff09d554f3991**.
- Ordinary iPhone composition **dbfde83294eefae24c6ea120d53e7a360a55b8b2**, pushed `ios/review-1557c-combined`, adds only the three native files from **1a00eb448dc2ff5ff0695c1a3799c8689ed527c8**. Its iOS tree **3c19c1672ae73f92c270ef583e5d9100c39490c8** equals reviewed ios-source **79221d4155078dd3d8fad16f86b65fc720256ef2**. This is a development review composition, not combined R.
- Exactly two shared-client files change: `verseNav.jsx` passes the existing `useKeyboardInset` React state into `AestheticPhoneShell.jsx`; the shell removes its synchronous CSS mirror and duplicate event listeners. The original greater-than80 threshold remains. The rAF publisher, native bridge and outer-origin hold are unchanged. There is one shell caller, now supplied with that state.
- Main, platform, recipe blocks, commands, Studio, pages/Creator, backend, admin and both native trees are byte-identical in the client delta. CSS and other product paths are unchanged. Only the existing VerseNav legal binding changes; its hash matches, `activationAllowed=false`.

All six validated input hashes and all **51** Android evidence-manifest blobs match the fetched commits. [Source map](evidence/client-review-1557ccdd/source-verification.json), [input hashes](evidence/client-review-1557ccdd/validated-inputs.json), [legal delta](evidence/client-review-1557ccdd/legal-delta.json). No product source was edited by iMac.

## Focused physical result [P2]

iPhone11/iOS27,414×896 CSS, ordinary build above; A16/Android16,384×832 CSS, ordinary productd2a386cc, APK `dc6337f865a6aa3d1a4ed89ddd64cdf5b5891dc678f03a703421375177fdc68e`. iPhone input is WDA/XCTest native touch and native accessory Done. A16 input is Android's native trace, independently reviewed here; dismissal uses hardware Back. Inspector measurements supplement actual captures, not replace them.

| Exact state | iPhone observation | A16 observation |
|---|---|---|
| Empty Search focus | Inset388; keyboardOpen=true; bar hidden/inert; field and Close visible | Inset358; same state; field and Close visible |
| Native Done / Back | Inset0; keyboardOpen=false; navigation visible at y804–896 | Inset0; keyboardOpen=false; bar y726–832 |
| Close Search | Navigation remains visible | Same |
| Next Feed tab, then Compose | Both native-tappable without exiting/re-entering Verse | Same |
| Empty caption focus / dismissal | Bar stays hidden/inert because Compose owns the screen; input and Post visible | Same |
| Close Compose | Navigation restored | Same |
| Exit | Exact Main origin `/main/verses`, same scroll0; then safe Feed | Exact Main origin `/main/verses` |

Every captured outer scroll and viewport offset is0. No text entered, query submitted, post sent, media chosen, draft changed, or social action performed. Compose's field bottom518.156 is physically above the floating keyboard accessory even though visualViewport reports508; the existing conservative geometry mismatch is not a clipping defect. Native screenshots establish full visibility. No background tap was attempted; inertness and native navigation ownership were checked.

**10 iPhone captures, 2 focus/Done sequences, 62 state/geometry/digest assertions pass.** Android's supplied receipt has78 checks; **60 independently recomputed assertions pass**, plus direct native screenshot inspection. The focused [paired board](evidence/client-review-1557ccdd/review-board.html), [iPhone proof](evidence/client-review-1557ccdd/native-verification.json), and [A16 recomputation](evidence/client-review-1557ccdd/android/independent-verification.json) identify exact captures. Selected iPhone empty Search screenshots are published unmodified; remaining live originals stay private with hashes and absolute locators in receipts.

## Native gate and carried proof [C, P2]

[NR-1/C6-NATIVE-01 gate receipt](evidence/client-review-1557ccdd/native-gate.json) maps each class to its original proof:

| Surface class | Disposition |
|---|---|
| Reader work, discussion, dialogs, composer | Earlier UnitB/C physical passes carry by source equality |
| Channel Hub three layouts, composer, sheets/profile | FinalD/E slice plus #728 profile correction passes carry |
| Showcase three layouts, composer, discussion/edit | FinalD/E slice plus #728 form correction passes carry |
| Command Panel all recipes | UnitB–E and #728 corrections carry |
| Design Studio inspector | UnitC Preview correction and finalD/E/#728 coverage carry; Studio tree unchanged |
| Aesthetic inputs | This ordinary-build focus/dismissal/navigation correction passes on both phones |
| Live legacy | #728 Music Verse139 empty Search vibes focus/Done proof carries; the retired geometry flag stays retired |

This clears the seven required **surface classes**, not exhaustive every legacy/configuration variant or OS text/accessibility setting. Combined R must retain these reviewed product/native bytes. No repeated recipe/layout/Studio/Main matrices were run. All #718 corrections and five follow-ups closed by #728 remain closed.

## Build, preservation and cleanup [C, I]

One ordinary Xcode build after `check_go(ios-build)`; command gates17/18/9603 pass as mandatory build steps. Android's exact-source six Chromium/WebKit cases and single compatibility case were inspected and carried, not rerun; old-source negative controls reproduce both opening and final-scroll dismissal failures. Those browser results are I, not phone proof.

ZIP **7e3bb6fd93c59cfbbd2a27079d06d95b9676121ac3e9f5e502034e0bb036aa18**; existing certificate **f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4**, unchanged entitlements, normal site origin `https://rorasocial.com`. Codesign validates; ordinary artifact has152 assets and no fixture markers. One in-place install after fresh ios-build/ios-install gates; **152/152 installed assets match**. No fixture was built or installed this turn. [Artifact](evidence/client-review-1557ccdd/artifacts.json), [install](evidence/client-review-1557ccdd/ordinary-install.json), [installed assets](evidence/client-review-1557ccdd/phone/ordinary-installed-assets.json).

First WDA start encountered the actual XCTest Enable UI Automation passcode prompt. DVT captured it; no agent input or install occurred. The owner replied **“passcode entered”** in this turn. A fresh start succeeded, and preservation/readiness was rechecked before installing. This is a resolved device prerequisite, not a product defect. Initial source-map helper lookups used two nonexistent shared paths; they were corrected before verification, with no source mutation. After activation, the app was on its own Profile; a freshly located Feed control returned it to Feed before the test. No cause for that launch route is asserted.

Fresh pre-install07:37UTC and final07:41UTC: account28/me200, **19 drafts + 3 failed actions, 0 mutations**. **All22 rows, whole journal, durable copy and push hashes unchanged**; journal `7cf019f54586aa314eee681546199a7d51d608694feee5e184e6dc95545cc73b`. Ordinary build remains installed, Main Feed/no dialog/keyboard,896/top0/scale1. WDA, USB forwards and exclusive lock released. [Preservation](evidence/client-review-1557ccdd/phone/preservation-receipt.json), [cleanup](evidence/client-review-1557ccdd/phone/cleanup.json).

Skill used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md), unchanged SHA256 `5ceb5dec338fd9571f3879d20fa98e8189017a017593c4c43613560aedf51690`: exclusive native input, fresh target lookup and passcode-stop handling. No new design-kit decision.

## Direction and remaining gates

**VERSE DIRECTION:** D3 and D8 pass on both phones for restored navigation and Compose isolation. D10 passes by Main source equality; only carried owner Q5/Q10/Q12 21Oct changes exist. D1/D2/D4/D5/D6/D7/D9 passes carry the exact #728 source map and earlier paired boards: no composition, configuration, identity, command, Studio or asset delta. No failed D-check in this focused correction. No new word-button exception or system.

- **Implemented:** android's Aesthetic keyboard consumer correction; native1a00 unchanged.
- **Independently reviewed:** exact1557ccdd passes; I6-F-AESTHETIC-01 closed and NR-1/C6-NATIVE-01 cleared with scoped carry.
- **Installed and observed:** ordinary development composition on iPhone and Android's ordinary candidate; not combined-R delivery.
- **Owner accepted:** no implementation acceptance claimed. Passcode assistance is not product acceptance.
- **Unverified or carried:** serious L13 position-only stored-image API/reselection limitation; diagnostics happy-state and broader OS Dynamic Type/assistive/performance limits retain their earlier dispositions. None is newly introduced by this correction. Formal ios-complete for79221d415 follows in the assigned completion run; assembly, operator release/Backend-live, deployment verification and both exact-R installs remain. B6-1.26 stays open. No production or migration action.

MAIN UI TOUCHED: none this delta. NEW SYSTEM: none. Server can consume this client-review with server-source0381fde8 and ios-source79221d415 once formal ios-complete matches. Next release checks are exact-build verification and short smoke only, not another full review.

Fresh session: [iMac context](../../../batch6/agent-context/imac.md) and [iMac index](../index.md).

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/client-review-1557ccdd.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/client-review-1557ccdd/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
