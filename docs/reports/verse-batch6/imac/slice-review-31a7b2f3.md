# Ink Archive slice review — 31a7b2f3

21 October 2026 UTC. **Review finding: CHANGES REQUIRED, I6-SLICE-01. Publication is BLOCKED pending ordinary-build restoration after a device-availability interruption.** The light Verse’s Menu task page retains white text on a cream surface. The combined frame corrects the tested Reader keyboard and return journeys; those passes should carry into a focused correction review. This is the first Ink-only slice, not a complete Reader/Stage 1 review.

Reviewed client: **31a7b2f3cc27b0d4e2c753d8d82aa286717763b8** (`android/verse-b6`), product **e383b293ed7b53cfbf778f4e2d86687e7c3c2b8f**. Publication differs only in docs. iPhone composition: product plus native **1a00eb448dc2ff5ff0695c1a3799c8689ed527c8**, local detached **a1024064b71aba1de8e2e7479b95443e6b7d5daa**. [Source/tree receipts](evidence/ink-slice-31a7/sources.json); [artifacts and signing](evidence/ink-slice-31a7/artifacts.json). No product files changed in this review.

## 1. Required correction

### I6-SLICE-01 — light Menu task typography does not inherit the Verse palette

**B6-1.04, 1.16, 1.24; D2/D5/D8. Blocks this slice’s approval.**

- **Phone/build/state [P2 iPhone component + I]:** iPhone 11, iOS27.0, 414×896 points; exact composed fixture build above. Daylight Letters / Ivory Dossier → Menu → Content and identity. Reproduced at normal text size, independently of the enlarged-text probe. Night Margins’ dark equivalent is readable. No action was submitted.
- **Expected:** the task page retains the configured readable foreground, secondary text, hierarchy and surface through all its rows, as the Menu index and archive editor do.
- **Observed:** its introductory copy, Publishing controls / Archive identity headings, command labels and descriptions remain white over cream. These primary destinations are difficult to read: measured white/cream contrast is1.21:1;58%-white secondary copy is1.12:1 after compositing. [Calculation](evidence/ink-slice-31a7/contrast-ratios.json). [Normal capture](evidence/ink-slice-31a7/31b-light-content-100.png), [enlarged capture](evidence/ink-slice-31a7/31-large-content.png), [dark comparison](evidence/ink-slice-31a7/14-content.png), [fresh normal capture](evidence/ink-slice-31a7/45-content-normal.png), [computed colors](evidence/ink-slice-31a7/45-content-contrast.json).
- **Cause [C]:** at e383b293, `rora-frontend/src/verse-channel-hub.css:6865` defines `--cmd-title-color:#fff`, `--cmd-body-color:#fff` and a white meta color on `.v-command-panel`. `.v-command-panel-content` and the task-row typography consume those roles. `verse-reader-phone.css:109` maps the Reader palette into `--cmd-text`, `--cmd-muted`, etc., but leaves these typography roles behind. `commandPanelOperationalSections.jsx` renders the affected `.v-command-panel-insights-note`, `.v-command-panel-insights-subhead` and `.v-command-panel-control-command` rows.
- **Repair:** map all consumed command typography roles to the Verse palette at the appropriate phone boundary. Check the task rows, secondary copy, disabled states and other visible children in both configured schemes. Preserve the existing dark palette and Main presentation. Add a focused regression that enters the child page, not just the Menu index.
- **Re-review:** normal/large light Content and identity, its editor, dark counterpart, nested Back; capture both phones. Android’s supplied light capture covers the index, not this child page. Source predicts shared exposure, but this report does not invent an Android physical reproduction.

## 2. Physical scope and provenance

**[P2 scoped + I]** Native WDA v16.15 input on the iPhone, with fresh screen/unique DOM target/hit test before each tap; read-only Web Inspector measures the result. [Native event log](evidence/ink-slice-31a7/phone-events.jsonl), [capture helper](evidence/ink-slice-31a7/phone.py), [geometry probe](evidence/ink-slice-31a7/geometry.js). A refused selector/occluded target produced no tap; targets were reread before continuing. No typing, sends, saves, likes, calls, joins, requests or other social test actions.

The unchanged Android fixture supplies two synthetic owner Verses, Night Margins / Scholarly Slate and Daylight Letters / Ivory Dossier, synthetic works and discussion. Fixture origin `capacitor://b6-reader-fixture.local` separates its journal from the real account. Static API adapter, self-only CSP, network guards and inert realtime/native push hooks isolate the journey. A physical fixture proves native rendering/input against these exact components; it does not prove production API writes or every membership role.

**Android [P2 component via independently inspected peer evidence]:** exact source31a7, A16 Android16 / WebView155, 384×832 CSS pixels. [Received provenance and hashes](evidence/ink-slice-31a7/android-received/provenance.json), [native event log](evidence/ink-slice-31a7/android-received/phone-events.jsonl). The original [Android report](https://github.com/iamnaym0ri/rora/blob/31a7b2f3cc27b0d4e2c753d8d82aa286717763b8/docs/reports/verse-batch6/android/unit-b-ready-2026-10-21.md) identifies the earlier journey build26908a7f and final e383b293 Menu contrast delta; source equality carries the unaffected journey. I inspected the native captures and measurements, not a remote Android control session. Its final ordinary APK893e90ad… was pulled and byte-equal; account30,12 drafts/0 actions retained, journal3ad100fc…; fixture/launcher/lock/forward cleanup is receipted.

## 3. Paired journey findings

| Check | iPhone native observations | Android evidence | Disposition |
|---|---|---|---|
| Arrival / hierarchy | Native-font official title, distinct archive name, compact curator, Featured then Works; slate/gold and cream/gold configurations visibly distinct | Night/light home and source/configuration evidence | Pass for these two Ink fixtures, not nine layouts |
| Work start / reading | First open work9002 starts at title, `.rd-scroll=0`; continuous prose; Focus page1→2; close Focus returns near corresponding paragraph | First work starts at0; continuous and fitted Focus captured | Pass scoped; revisiting an already read work preserves its position |
| Collection return | Archive navigation restores Night list669 exactly; direct work Back restores1321 exactly at enlarged size | Hardware Back restores412.4445 | Pass scoped; position belongs to web inner scroller |
| Discussion / IME | Both schemes: outer0, visual top0, visible height508; field bottom435.5 and Send bottom487.5 remain visible above keyboard. Native Done restores896 | Outer0; field358.33 / Send410.33 within474px inner port | Reader instance of NR-1 passes; Send never pressed |
| Menu / nested pages | Index no autofocus; native Search focus stays visible with outer0. Content page Back→index; index Back→work. Light child typography fails | Index, search, editor, hardware/nested Back observed | Navigation passes; I6-SLICE-01 blocks visual pass |
| Editor / isolation | Native archive-title focus stays in508px visible viewport, outer0; background inert. Native Done then Close restores current work; no writes | Editor field284.44≤474; hardware Back dismisses keyboard then editor | Pass tested clean editor only; dirty/failure coverage remains isolated/browser |
| Main return | Native last-row Exit Verse returns Main Joined at220 exactly. Root exit check was interrupted by a non-Rora foreground transition; not certified |283.733→283.022 (subpixel rounding); no re-entry loop | Pass scoped |
| Safe areas / targets | Top48/bottom34 honored; Focus and sheets fit; inspected utility buttons44pt; search/editor use inner scroll owner | Supplied device geometry/targets | Pass tested states, not whole platform |
| Larger text | Physical device render using native bridge’s exact web scaling effect at200%; home/Menu/editor/continuous/Focus inspected. Fresh work starts0; Focus fits paragraph1/page1of30 | Default-size evidence only | I + physical iPhone render, not an OS Settings gesture or paired large-text certification |

Selected iPhone evidence: [arrival](evidence/ink-slice-31a7/03-night-home.png), [work title](evidence/ink-slice-31a7/05-work-title.png), [Focus](evidence/ink-slice-31a7/06-focus.png), [Reader keyboard](evidence/ink-slice-31a7/11-discussion-keyboard.png), [Menu search keyboard](evidence/ink-slice-31a7/13-menu-keyboard.png), [editor](evidence/ink-slice-31a7/15-identity.png), [collection return](evidence/ink-slice-31a7/21-list-return-geometry.json), [Exit Verse](evidence/ink-slice-31a7/22-menu-exit.png), [Main return](evidence/ink-slice-31a7/23-main-return-geometry.json), [light keyboard](evidence/ink-slice-31a7/28-daylight-keyboard.png), [200% home](evidence/ink-slice-31a7/34-light-home-200.png), [200% fresh work](evidence/ink-slice-31a7/40-large-fresh-work.png), [200% Focus](evidence/ink-slice-31a7/41-large-focus.png). All measurements have companion geometry JSON.

The work Back control scrolls with the title in continuous reading; the persistent Archive destination returns to the collection, and the root arrow is explicitly Exit Verse to Rora. This is not scored as a failed Back journey: both available routes match their declared destination. No native scroll-position repair is indicated by these results.

## 4. Direction score (D1–D12)

D11/D12 here name the current dispatch’s V18 and Exit Verse additions to the standing D1–D10 list.

| Check | Verdict on this Ink slice |
|---|---|
| D1 arrival | Scoped pass on both phones: title/font, archive/curator distinction, first useful work. |
| D2 Verse-owned screen | Partial: both own schemes across archive/work/Focus/editor; light Menu child fails I6-SLICE-01. |
| D3 own pages / Back / exit | Scoped pass for Menu exit/origin position and nested navigation. Final iPhone root-arrow attempt interrupted; not certified. |
| D4 distinct layouts | Ink composition follows Q1/Q3; other eight layouts excluded, not declared passed. |
| D5 two Verses on one layout | Changes required: identity and palette propagate through most observed surfaces, but child task text is flattened to white. |
| D6 working role-filtered Menu | Owner read-only navigation tested; full provider/action/role matrix and write outcomes remain Unit C. No essential tested destination was dead. |
| D7 Design Studio | Existing configuration visibly projects; legacy/V1/V2 authoring round-trips not established by this physical slice. |
| D8 quality parity with Main | Changes required for I6-SLICE-01. Reading, Focus and keyboard are substantially improved; no measured performance certification. |
| D9 Aesthetic principles | Scoped pass: immersive identity and owned pages without Aesthetic assets, sparkles, labels or copied bottom tabs. |
| D10 Main frozen | C + scoped P2 pass: Main changes are origin/context seams; no unapproved UI difference found. |
| D11 V18 icon buttons | Observed Back/Menu/Close/Focus/Discuss/More/Share/Save utilities have accessible names and44pt targets; exceptions below. |
| D12 Exit Verse | Worded last Menu-index entry, reachable in tested owner fixture and returns stored Main origin. Member availability follows unconditional source path; member physical capture remains outstanding. |

Word exceptions accepted within this scope: **Exit Verse** (explicit owner exception); Ink/Paper and reference-kind choices identify otherwise ambiguous modes; Publish / Save changes and destructive/dirty confirmations identify consequential writes; Check publication / Check previous changes / Tap to retry identify recovery. These operations were not activated. Navigation/list destinations retain their labels under V18. No new worded utility exception is proposed.

## 5. Source, build and integrity checks

**[C/I]** Separate clean product worktree, native-only cherry-pick; no source patch to obtain a pass. Both fixture and ordinary builds ran the mandatory command-panel checks: isolation17, operations18/18, freeze9568/9568; Vite and Xcode succeeded. [Ordinary build log](evidence/ink-slice-31a7/mobile-build.log), [fixture contract checks](evidence/ink-slice-31a7/fixture-contracts.log), [ordinary Xcode summary](evidence/ink-slice-31a7/xcode-build.log.summary.txt), [fixture Xcode summary](evidence/ink-slice-31a7/fixture-xcode.log.summary.txt). The first fixture command used the wrong npm prefix and failed before compilation; it was corrected and rerun under a fresh check_go, without bypassing any check.

The peer’s 21 browser cases have passing evidence across the full20/21 run, corrected obsolete accessible-label delta3/3 and final contrast2/2. This is not represented as one full21/21 run. I carried unchanged browser coverage rather than repeating it. Native route-policy66 checks and server’s native review carry by native-tree equality.

Main seam inspection: `VersesSection`/deep-link return preserve account-bound origin and scroll; no new Main presentation. ReaderDiscussionEntry’s icon option defaults false, preserving Main callers. Main/Look Into keep their established discussion renderer path. Native Main outer-scroll protection remains. No new dependency or migration.

Legal check: four inherited readiness issues only (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`); no new binding mismatch, `activationAllowed=false`. [Legal result](evidence/ink-slice-31a7/legal-check.txt).

## 6. Installation and preservation

Ordinary ZIP **e54b4fd7ede92b9026bc806f2cc55aa0630b2b285f2bdb2fdaa489f28f4c6211**. Fixture ZIP **6ad5ce11e682590d90d53cec6f890fbda43483ab1f682f65550828efa40b03b1**. Same bundle `com.rorasocial.app`,1.0.0/build1, signing certificate **f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4** and existing entitlements. Site origin remains `https://rorasocial.com`; normal iOS Capacitor host remains `app.rorasocial.com`. This is not the carried Android/iOS website-origin alignment work.

Before fixture installation, freshly observed baseline152/152 assets, account28, **28 drafts +3 failed actions**,0 mutations, journal **0ff31d78669cf46835838cfa819323c50aef1098d97c9371021a10e0a23e6419**. All31 row hashes and durable/push hashes match the start checkpoint. Actual initial surface was Profile; before installation the phone was safely on Main Feed. [Before](evidence/ink-slice-31a7/before-preservation.json), [immediate preinstall](evidence/ink-slice-31a7/preinstall-preservation.json). Historical30-draft count is not used; the two previously proven expirations are unchanged history.

**Restoration currently blocked by device availability.** At05:51:18Z the final root-exit check was interrupted by a non-Rora foreground transition. The immediately preceding screenshot and DOM target were Rora; the cause of the switch is not established. Active owner use cannot be ruled out, so no install or further input is allowed yet. WDA and both forwards were stopped. The ordinary artifact is ready, but the fixture is still installed. Fresh idle confirmation has been requested; then restore ordinary in place under check_go and compare all31 real rows/durable/push hashes. [Interruption receipt](evidence/ink-slice-31a7/restoration-interruption.json), [stopped status](evidence/ink-slice-31a7/interruption-device-status.json). Do not claim final preservation or a safe Main end surface until that receipt exists.

Private real-account screenshots remain local under `.b6-builds/ink-slice-artifacts/private/`; committed screenshots show synthetic fixtures. No real social operation, logout, account switch, network change or destructive cleanup occurred. The fixture host’s isolated empty composer state is not used as real-account preservation proof.

## 7. Remaining limits and next action

**Immediate completion dependency:** owner leaves iPhone unlocked and idle, then confirms readiness. Relay command: `relay admin request VERSE-B6 1 iphone-observation imac "iPhone unlocked and idle; restore ordinary Ink review build in place and finish preservation"`. Resume from the ready ordinary artifact, not a rebuild or repeated fixture review. Run fresh check_go immediately before restoration.

Android: correct I6-SLICE-01, capture the child page and editor in both schemes on both phones, then publish the exact corrective slice. Carry the unchanged Reader/Command keyboard and position passes; do not expand the other layouts before this slice gate is cleared.

NR-1 / C6-NATIVE-01 remains binding for the native hold’s other surface classes: Channel Hub, Showcase, Studio, Aesthetic and live legacy commands. This review closes the measured Reader discussion, Menu search and clean archive-identity editor cases only. Full Menu forms/role/action truthfulness, loading/denial/media faults, member physical view, Studio round-trips, OS-controlled larger text/VoiceOver and measured responsiveness remain explicit Stage1 work. No production API or write acceptance is claimed. Four legal/store items and B5 carried issues remain.

The backend57f162fc review is the next assigned turn; this review does not clear SR6-06 or Q4–Q6 backend changes. O means the prior design choices Q1–Q9 are accepted, not this implementation.

**IDs advanced:** B6-1.04/.05/.06/.07/.08/.16/.24/.25, all scoped review evidence; no whole-stage completion or installation delivery claim. **VERSE DIRECTION:** D1–D12 scored above; D2/D5/D8 changes required, D4/D6/D7 and role/accessibility limits explicit. **MAIN UI TOUCHED: none** by this review; no unapproved client difference found. **NEW SYSTEM: none.** Skill used: local `rora-iphone` with WDA16.15, for fresh native input/keyboard/capture; existing accepted design boards guide assessment, no new design kit decision.

Catch-up: [iMac index](../index.md#imac), [native frame contract](native-frame-contract.md), [Reader direction](reader-direction.md). Evidence hash and preservation checks are reproducible with the review verifier in the evidence folder.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/slice-review-31a7b2f3.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/ink-slice-31a7/
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/index.md
