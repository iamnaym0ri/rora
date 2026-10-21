# Unit C Reader review — 56504e6f

**Changes required: I6-C-STUDIO-01.** Reader Design Studio's Preview status/scope strip clips on both phones; enlarged selectors also become cramped. This is the only confirmed Unit C acceptance defect from the consolidated pass. Android owns the correction. Keep the other passes below and re-review the affected preview chrome only, unless the correction changes a wider contract.

Reviewed source **56504e6f18b1e0e69a543ab235a31d847904b66e**, product **31d2dd6e5bf67067afd2cccc5ab553f78a8f3de6**. Task `imac-review-slice`, execution `imac-mvi5aanv-c5pig` retry a2; input #669, `caf52dbb-8369-4d10-a765-597add0cac10`. 21 October 2026. **FRESH SESSION: yes**, thread `01a15fa1-2f13-72c1-b893-20882beaad8a`. Later Android Unit D sources are outside this review.

## Finding to repair [P2/I/C]

**I6-C-STUDIO-01 — B6-1.18, B6-1.24, D8; Unit C acceptance defect.**

- **State:** Reader → Menu → Design Studio → Preview, V1 and V2, cream/dark, normal and isolated 200% text. iPhone11/iOS27.0, source56504 + native1a00 (composition below); Galaxy A16, Android's source-bound final Unit C captures.
- **Expected:** the preview's local/unapplied status and selected scope remain readable, with selectors displaying their values legibly. Preview tools meet Main's craft level while retaining the Verse's own styling.
- **Observed:** the status ends midway through “Authorized preview · local until applied”. At200%, the scope value disappears and “Default” splits into narrow fragments. The status retains internal authorization wording. A representative iPhone normal dark `.dsx-truth` measures303px content in248px; at200% it measures594px in248px. Width measurements supplement the actual screenshots, not replace them.
- **Evidence:** [iPhone V1 normal](evidence/slice-review-56504e6f/retry-a2/V1-night-100-preview.png), [iPhone V1 200%](evidence/slice-review-56504e6f/retry-a2/V1-night-200-preview.png), [iPhone V2 200%](evidence/slice-review-56504e6f/retry-a2/V2-night-200-preview.png), [A16 V2 200%](evidence/slice-review-56504e6f/retry-a2/android-selected/V2-daylight-200-preview.png), [A16 normal](evidence/slice-review-56504e6f/retry-a2/android-selected/V2-night-100-preview.png), [all captured footer measurements](evidence/slice-review-56504e6f/retry-a2/preview-clipping.json).
- **Repair boundary:** `src/designStudio/PreviewStage.jsx` status/scope/selectors, `DesignStudioOverlay.jsx` truth label and Reader-scoped `designStudio.css` phone layout. Use short, plain status and reflow the scope/selector rows at enlarged text. Retain every preview choice, actual draft colors, Apply/revision semantics and all versions/locks. Do not repair this by hiding scope or changing Main. No native change is indicated.
- **Recheck:** both phones, V1/V2 Preview, cream/dark100/200%, readable status and scope/value, no horizontal clipping, all selection/Close/Map targets accessible. Carry successful editor/input and nine-combination operation evidence by source equality.

## Exact sources and evidence boundary [C]

#671 already independently verified all six executable trees against product31d2dd6e, the three supplied artifacts and484 evidence hashes. Those checks carry unchanged; the retry did not download/hash them again. The earlier WDA timeout I6-C-DEVICE-01 is resolved by the owner reconnection and this native review, not an outstanding blocker.

Review checkout `.b6-builds/unit-c-56504` combines client56504 with native **1a00eb448dc2ff5ff0695c1a3799c8689ed527c8**, yielding **19d3d23629b3f84a85ad9b9c2a138322d800eb94**. Only the three native files from that contribution differ from the client input. No shared product edit was made by iMac. The branch `ios/verse-b6` publishes documentation/evidence only this turn.

Android's90 final physical capture receipts were independently checked: **513/513** selected geometry/keyboard/font/containment assertions pass; its broader receipt reports641 checks. Selected original screenshots were visually inspected, including Studio normal/200%, keyboard, legacy and Creator. The100 C2 Reading Room/Broadsheet captures at68492bf3 and549 peer checks carry because the roots/runtime/position source is identical at56504. [Independent Android readback](evidence/slice-review-56504e6f/retry-a2/android-independent.json). This does not claim direct iMac operation of the A16 or visual examination of every screenshot.

Unit B's [exacta4662cfa pass](slice-review-a4662cfa.md), including Ink collection/work/Focus, Main-origin restoration,11 command pages and corrected failure colors, remains valid within its unchanged scope. C2 evidence and fresh iPhone delta evidence extend it; the nine layouts across all recipes are not all accepted by a Reader checkpoint.

## Independent verification [I/C]

- **33/33 design/Creator tests:** actual V1 and V2 Apply→reload across all three Reader layouts; all nine persisted design projections and locks; three legacy edits preserve other fields; three current Creator results enter/reload the selected structure; phone chrome and pending/denied states. [Result](evidence/slice-review-56504e6f/retry-a2/design-tests.txt).
- **18/18 Reader operation tests:** owner/member/custom across all three layouts, failed save/conflict retains the draft, versioned lifecycle, Resource partial creation/failed edit/explicit retry/removal disposition. [Result](evidence/slice-review-56504e6f/retry-a2/operations-tests.txt). No live mutation was used.
- Ordinary and fixture builds independently pass mandatory isolation17, operations18 and freeze9568, then Vite/Xcode. No freeze bypass. Codesign strict verification and original certificate/entitlements match.
- Legal check: exactly the four inherited readiness issues, no binding mismatch; `activationAllowed=false`. [Result](evidence/slice-review-56504e6f/retry-a2/legal.txt). No migration/deploy/environment change.

Successful native Apply is deliberately not claimed: the physical fixture blocks writes. Browser isolation proves persisted operations; physical evidence proves actual touch, keyboard and composition. Owner/member/custom authority is tested in isolation; physical fixtures use the owner role. Existing server reviews establish the separate backend authority scope.

## Paired phone results [P2 with I fixture/text setup]

The iPhone set contains149 native captures/geometry supplements,30 keyboard cases,53 editor-isolation checks,43 sampled enabled button targets and8 work-start checks. All those containment/outer-origin/isolation/target/start assertions pass; all4 measured shelf returns are exact. The Preview status finding is separately recorded rather than hidden by those checks. The iPhone screenshots are native WDA captures; taps, swipes and keyboard input are native XCTest events with a freshly read screen, target and hit-test before every tap. USB Inspector supplies read-only geometry and isolated text-size setup, never synthetic click/focus evidence. [Native event log](evidence/slice-review-56504e6f/retry-a2/native-events.jsonl), [verification](evidence/slice-review-56504e6f/retry-a2/native-verification.json). The A16 component is the exact peer source/evidence above.

- **Design editors:** V2/V1/unbound × cream/dark ×100/200% gives12 new iPhone keyboard cases. V2's eight sections were inspected. Focused inputs remain visible, background Reader is inert, Done restores the viewport, and the outer page stays0. Studio/legacy stay within the phone viewport. The Preview footer defect remains distinct from the working editor host.
- **Reading Room:** index→Essays shelf→work5→Focus/discussion→Back returns to the same shelf at321,1015,333 and1011px respectively in cream100/200,dark100/200. Work starts at0. Rooms/topics form the home; it is not Ink Archive with renamed headings.
- **Broadsheet:** compact official native-font title, lead, Also in this edition and catalogue; no masthead or copied Aesthetic tabs. Work/Focus/discussion/return are checked in both schemes/text sizes. Captures carry `broad-*` names.
- **Creator and secondary forms:** native empty-field focus only; no live creation/publication/edit. Creator name/description, curator, compose and reference inputs extend NR-1, with native keyboard dismissal and nested Back/Exit coverage. All30 keyboard captures have outer0 and their fields within the508px visible viewport (maximum bottom500.766px); Done restores896px. Preservation is in the receipt below.
- **Identity/configuration:** cream/dark palette, body/UI fonts, names and configured content remain distinct through Reader, Menu and editing host. Intentional preview specimens retain their own draft palette. Synthetic catalog metadata names a different display font from its authoritative runtime manifest; the runtime title follows the manifest. This fixture inconsistency is recorded, not misreported as a product identity defect or proof of complete real-media/font parity.
- **Loading/failure:** cold Studio opening, unavailable/denied state, retained edit/conflict/partial cleanup and quiet refresh retain their isolated checks; source-equal failed command-page physical evidence carries. No live fault, outage or report was manufactured.

Harness corrections remain recorded in the native log: a missing target stops before any tap; the secondary sweep initially used Ink's explicitly labelled root Exit and correctly reached Main, then resumed from a fresh inspection using the composer's own Cancel. An initial fixture-clock overlay was removed with its isolated control; `room-daylight-100-home-clean` is the clean replacement arrival capture. Neither is presented as a product defect.

Text enlargement is **isolated CSS text-size-adjust200%, physical rendering at zoom1**, on both phones. It is not an OS Dynamic Type setting test. Safe areas and keyboard are physical; simulated/browser geometry alone is never P2. No unmeasured performance claim or full screen-reader audit is made.

## Direction score D1–D12

| Check | Unit C disposition | Evidence |
|---|---|---|
| D1 arrival/name/first action | Pass within Reader fixture scope | Native homes, compact official title, runtime-authoritative font; prior Ink pass |
| D2 whole-screen Verse identity | Pass | Reader/Command/editor schemes, no Main dock inside Verse |
| D3 pages/Back/Main exit | Pass | Shelf exact return, work start, nested command pages, root/Menu exits; carried Unit B long Main-origin proof |
| D4 distinct layouts | Pass for all3 Reader layouts | Collection-first Ink; rooms/topics index; editorial lead/Also/catalogue. Other6 belong to D/E |
| D5 two Verses same layout | Pass within stated fixture scope | Cream/dark physical surfaces and nine persisted projection tests; catalog-font fixture limit above |
| D6 visible command operations | Pass with named release limits |18 independent role/operation cases, freeze9568, carried11 physical pages; C6 limits below |
| D7 design combinations/locks | Pass |33 tests, nine combinations, Creator returns, native host/input evidence; no native successful Apply claim |
| D8 craft/readability/native interaction | **FAIL: I6-C-STUDIO-01** | Paired Preview clipping; other input/return/containment checks pass |
| D9 Aesthetic principles, no copied skin | Pass within changed source | Own recipe structure/palette; accepted principles board carried, no new Aesthetic study claimed |
| D10 Main freeze | Pass | Main delta restricted to approved Q10; Q5 carried. Creator contrast proposal unshipped |
| D11 V18 icons/targets | Pass within reviewed utilities | Accessible Back/Menu/Close/Share/Save/More; consequential Apply/Review/Confirm and value selectors/rows retain labels |
| D12 Exit Verse | Pass | Worded last Menu entry, root icon exit; owner exception carried and exercised |

V18 exceptions: consequential Apply/Review/Confirm and create/upload/removal confirmation actions; Custom opens text entry; tabs/modes/value selectors/navigation destinations retain their labels. **Exit Verse** is the owner's standing worded exception. Main buttons remain frozen. No new system or design-kit decision was introduced; the rora-iphone skill governed this evidence collection.

## Delivery, preservation and unresolved scope

Both ordinary and isolated apps were built once under `ios-build`; the fixture was installed once, then the ordinary app restored once under fresh `ios-build`/`ios-install` go:true gates. No reinstall was repeated. [Artifact/source/signing manifest](evidence/slice-review-56504e6f/retry-a2/artifacts.json).

| Artifact | SHA-256 | Installed proof |
|---|---|---|
| Ordinary ZIP | `f60623f6af0dfbbef1516a8623c2e3e3d3b780b210e237c5838304cb7a6ba091` |152/152 assets match; fixture markers absent |
| Isolated fixture ZIP | `59834254f28f5327b9cec5328f8767a2f21525375bae7ccbe8269e3a66574559` |153/153 assets matched before review |
| Original signing certificate | `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4` |Strict codesign and entitlements retained |

The pre-install ordinary read at18:08 UTC, read-only real-origin WebKit copy immediately before restoration at18:43, and authenticated after-read at18:47 establish **account28,26 drafts+3 failed actions,0 mutations**, all29 row hashes and the whole journal unchanged. Working and durable recovery match; all push hashes unchanged. Journal SHA-256: `3031897531c6577c3d45c2253b73e0a45bd152952e2da408e3af55bb85be8fcb`. [Preservation receipt](evidence/slice-review-56504e6f/retry-a2/preservation-receipt.json), [pre-restore proof](evidence/slice-review-56504e6f/retry-a2/fresh-real-preservation.json), [installed ordinary assets](evidence/slice-review-56504e6f/retry-a2/ordinary-installed-assets.json), [install result](evidence/slice-review-56504e6f/retry-a2/ordinary-install.json). The before/after private snapshots and ordinary screenshots are deliberately outside Git.

The ordinary app reopened on its preserved Profile surface; a fresh native Feed tap completed cleanup. Final `/main/feed`, ordinary `capacitor://app.rorasocial.com`, site origin `https://rorasocial.com`, fixturefalse, no text override, no dialog/keyboard, outer0. No uninstall, data clear, logout, account switch, real social mutation or network change. No active owner use was observed at either install boundary. WDA/owned forwards stopped and exclusive lock released; final status receipts accompany the evidence. Failed actions remain legitimate preserved state. Android's ordinary source31d2 APK `a4af74fa5a3a38bd5ae7b64ecfc773e916cd00ab707e7f36cd3f966cc75a3dc5`,152 verified assets and account30/12drafts/0actions preservation carry from its exact receipt; this turn did not reinstall the A16.

This is a **development review installation**, not an authorized Stage1 combined R release. Implemented: received Unit C shared client and previously reviewed native1a00. Independently reviewed: the exact source and bounded tests/phones above, with one acceptance defect. Installed/observed: ordinary review composition after fixture cleanup, receipt above. Owner accepted: Q1–Q3 direction is carried, **no implementation acceptance claimed**. Unit C gate remains changes-required; no Stage1 delivery or iOS-complete declaration.

Nonblocking named follow-ups, not additional Unit C acceptance defects:

- **I6-C-MAIN-01:** unchanged Main Creator placeholder/muted contrast proposal awaits coordinator/owner disposition under V14. No Main palette fix shipped here.
- **C6-BACKEND-LIVE:** backend/schema source awaits the owner's release grant; old service create recovery stays status-first/unknown, never blind replay.
- **R2-overlap:** server report uniqueness index remains a release prerequisite; no automatic report retry.
- **C6-RESOURCE-RESTORE:** no supported restore after removal; pending cleanup and references elsewhere remain truthful named limits, no invented undo.
- **NR-1 remaining classes:** Hub, Showcase, Aesthetic and live legacy still require their measured native input proof before release. Unit C closes Reader Studio/legacy/Creator inputs only; physical role coverage, OS large text, real protected media and broader performance/accessibility retain stated limits.

**MAIN UI TOUCHED: none by this review.** Client delta carries approved **owner Q5 21 Oct** and **owner Q10 21 Oct** only. The inspected new Main files map the typed unusable-file outcome, disable definite-refusal retry, and read back partial group metadata; no unrelated Main layout/style/control change was found.

**VERSE DIRECTION:** D1–D7,D9–D12 advanced with the bounded proof above; D8 fails I6-C-STUDIO-01. **NEW SYSTEM: none.** Fresh-session context: `docs/batch6/agent-context/imac.md`, committed with this report; exact documentation commit is in the relay artifact URI. Index: iMac section of `docs/reports/verse-batch6/index.md`.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/slice-review-56504e6f.md

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-56504e6f/retry-a2/

/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
