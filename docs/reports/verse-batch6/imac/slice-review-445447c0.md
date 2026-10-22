# Combined Reader correction and Channel Hub review — 445447c0

**Verdict: changes-required.** The Reader Preview correction and approved Main Creator contrast fix pass. Channel Hub's three compositions, roles, history and principal navigation work within the tested scope, but the acceptance defects below prevent a Unit D pass. This is one consolidated review, not a new design proposal or a Stage 1 release receipt.

Review date: 21 October 2026. FRESH SESSION: yes. Task `imac-review-slice`; execution `imac-mvim82ge-pk0bt`; input #695 / `3e6db868-3e16-4701-92a6-4b0bb5bb7a5a`.

## Exact sources and evidence

| Item | Identity |
| --- | --- |
| Reviewed client | `445447c031fa76975965d89659258683d954075d`, `android/verse-b6` |
| Executable product | `bd9b9c9e0d2a222de8ab7f28aa38e15823ef69b6`; executable trees equal the publication |
| Native contribution | `1a00eb448dc2ff5ff0695c1a3799c8689ed527c8` |
| iPhone composition | `53a5b800fd63f66220cfc8f811ef4a253e915ca8`, `ios/review-445447-combined`; exact client plus only the three native files |
| Phone | iPhone 11, iOS 27.0, 414×896 CSS points; native XCTest input through rora-iphone |
| Android evidence | Galaxy A16, exact #695 packet; reviewed remotely through Android's receipts and native captures |

All four validated artifact hashes and all **866** supplied evidence-file hashes match. [Source verification](evidence/slice-review-445447c0/source-verification.json) records full trees and the exact #689 carry map. Reader runtime/layouts, Reader phone CSS, shared discussions, Main sections/feed and Creator JSX equal the reviewed Unit C source. Their unaffected passes carry; changed Menu, routing, Studio chrome, Hub and Q12 were reviewed here. The client-only iOS tree is **not** the tested iPhone native composition.

[Review board](evidence/slice-review-445447c0/review-board.html) links the actual phone captures, two configured Verses on each layout, corrected Preview, Q12 and the findings. [Evidence directory](evidence/slice-review-445447c0/) contains scripts, measurements and provenance. Native input/screenshots are physical evidence; Inspector measurements supplement them. **P2** means the paired scope explicitly described below; iPhone-only extensions are labeled as such. **I** is isolated browser/operation evidence, **C** source evidence. **D:** no migration or deployment. **O:** existing direction approvals carry; no owner implementation acceptance.

## Acceptance defects for Android

### I6-D-INPUT-01 — enlarged Hub composer clips

B6-1.06/.13/.24; D8. **iPhone physical + C**, composition53a5b800, all three layouts and both Foundry/Porcelain configurations, conversation at200% text, keyboard closed and open. Expected the icon controls to fit the composer while retaining44pt targets. Send's right edge is **422.1875pt against414pt viewport**; width69.1875 exceeds its44pt grid track. Attachment/GIF/history controls also inflate. The global `button` padding `.6em 1.2em` becomes16.8/33.6px with28px text, while Hub constrains the box without resetting padding.

Apply a Hub-scoped icon-box/padding correction; preserve text scaling, minimum targets and Main defaults. Native iPhone rendering is authoritative here: the desktop WebKit probe did not reproduce this inflation. Evidence: `switchboard-foundry-conversation-200.{png,json}`, `switchboard-porcelain-composer-200-keyboard.{png,json}`, all six conversation200 captures, and `switchboard-foundry-inline-edit-200-keyboard.json` computed control CSS. Recheck both phones at100/200%, including keyboard open.

### I6-D-ICON-01 — Porcelain GIF Close loses contrast

B6-1.13/.24; D5/D8. **P2/I/C**, Porcelain GIF picker100/200%, same iPhone composition and Android#695. Expected the enabled Close icon to remain discernible against its own surface. Its stroke `rgba(244,247,255,.98)` on `rgb(220,220,217)` measures **1.276233577:1**, below3:1. Main's `.main-gif-close-btn svg` sets a fixed stroke; Hub overrides `color` but not that stroke.

Correct the Hub-scoped SVG cascade using the configured foreground, leaving Main's shared default unchanged. Evidence: `switchboard-porcelain-gif-search-{100,200}-keyboard.{png,json}`, `android-gif-search-200-keyboard-board.jpg`, `I-porcelain-control-probe.json`, `independent-control-probe.txt` (one deliberately failing Porcelain assertion; Foundry passes). Earlier text-contrast assertions did not inspect this glyph.

### I6-D-UTILITY-01 — legacy management buttons violate V18

B6-1.16/.24; D6/D8 and V18. **iPhone physical + C**, owner Menu → Create room/Create channel/Edit room, both schemes100/200%. Expected routine utilities to use named icons with44pt targets. The forms retain worded Cancel, and Edit room retains worded Save. These are explicit V18 acceptance defects, not grounds to redesign the forms or change their operations.

Use a Hub-scoped utility presentation and retain dirty-state/consequence handling. Consequential Archive and explicit creation confirmations can remain words; required **Exit Verse** remains worded, last in the product Menu index. Navigation rows retain their labels. Evidence: `roles-owner-foundry-owner-edit-room.{png,json}`, `roles-owner-porcelain-owner-create-room.{png,json}` and `actionSheetBlock.jsx`. The measured form fields themselves stay visible with outer scroll0. A16 coverage of these additional forms must accompany the correction.

### I6-D-PROFILE-01 — profile escapes the phone frame and host identity

B6-1.04/.06/.13/.24; D2/D3/D5/D8, NR-1. **iPhone physical + I/C**, People → self profile → Edit, composition53a5b800,100/200%. Expected a safe-area-aware, keyboard-sized profile whose default chrome belongs to the current Verse. The standalone portal still uses `100dvh`: Close occupiesy12–56 under the status area and the Preview/Edit controls starty20. With the keyboard visible, the panel remains896pt while available height is508pt; the200% About textarea extends toy541.5625. Even at100%, focused Canvas hex/stop fields remain entirely behind the keyboard (one fieldy579–623, another631–675 against508 visible). Outer scroll stays0, so expanding the native hold is not the correction. Adapt this existing overlay's inset, scroll and keyboard ownership, keeping modal isolation and dirty-state protection.

The portal also resolves hard-coded Switchboard defaults outside the configured runtime. Preserve member canvas choices and existing contracts while carrying the host Verse's existing scheme into its chrome; do not add editable Studio coordinates. `profile_overlay` has zero mutable properties in the current preset contract, so this is a consumer/frame repair, not authority to unlock it. Foundry and Porcelain both render profile chrome `rgb(21,21,22)` and IBM Plex Sans, despite host beds `rgb(20,18,15)` / `rgb(242,242,239)` and Archivo / Inter. The same member's personal canvas stays a separate supported setting; the finding concerns default surrounding chrome. `profile-summary.json` records both configurations. Native Close was not tapped while it intersected the status area; fixture-only route reload is cleanup, **not** a passing dismissal result. Add paired profile open/edit/keyboard/dismissal proof to the correction.

Evidence: `profile-foundry-view-100.{png,json}`, `profile-foundry-identity-100-field0-keyboard.{png,json}`, `profile-foundry-about-200-field0-keyboard.{png,json}`, the Porcelain profile captures, and `ChannelHubProfileOverlay.jsx` / `profile.css` / `profileEdit.css`. Profile's worded Save is also covered by I6-D-UTILITY-01.

## Closed findings and carried Reader proof

**I6-C-STUDIO-01 closed — C/P2.** All32 fresh iPhone captures pass: V1/V2, night/daylight,100/200%, Preview plus Frame/State/View popovers. Status now says “Preview · not applied”; scope and selector labels remain readable and contained. [Preview verification](evidence/slice-review-445447c0/preview-verification.json) has32/32, no failures. Android fresh100 and source-equal200 evidence were independently inspected/recalculated. Shared Reader Menu/search and nested return were exercised on the four journeys. #689's unaffected Reader reading/list/Focus/discussion evidence carries by exact source equality. Android's changed native Back adapter has13 focused regressions and fresh Hub hardware-Back cases; no fresh Reader hardware-Back result is invented.

**I6-C-MAIN-01 / owner Q12 closed — C/P2.** Five targeted Creator placeholder/hint samples at each size have a native iPhone minimum **5.949403882146134:1**, matching the inspected A16 results. The source delta changes only the approved Creator foreground token; layout, copy and controls stay unchanged. Evidence `Creator-{100,200}.{png,json}` and `creator-contrast.js`. No field was typed and no Verse created. The measurement addresses Q12's targeted classes, not every label in Main.

## Hub coverage and direction score

The primary iPhone matrix covers Switchboard, Stage Forward Rail and Community Map × Foundry/Porcelain ×100/200%. The supplied Android packet covers the same six configured journeys. A16 had198 Hub captures,84 keyboard captures and12 immediate native Back cases. Independent recalculation of its accessible receipt assertions passes **771/771**; Android's own complete receipt is863/863. Android reports ordinary APK `c51f271f23757b0c25e3b65b07d663b7876365cc8e8c760712ac8161ba050034`,152/152 assets, unchanged signer and account30 with12drafts/0actions. Installation/signing/preservation remains attributed to Android's evidence, not an APK examination on this iMac.

The final iPhone aggregation contains **326 measured captures and122 keyboard captures**. All326 keep outer scroll0. All82 keyboard captures outside the profile keep the measured focused field within the visible frame. The40 profile keyboard captures include24 clipped fields,18 entirely below the keyboard. The60 profile captures retain background inertness but fail safe-area/viewport/configuration handling; these are not reported as NR-1 passes. See `native-verification.json` and `profile-summary.json`.

Native iPhone main-matrix input coverage includes search, composer, GIF, inline edit, Menu search, report note and Studio color at both sizes in both Switchboard schemes. All six layout/configuration pairs additionally exercise search/composer and enlarged inline edit. The four remaining combinations capture their shared auxiliary pages at200%; common-component source equality carries their already-tested input behavior. Additional owner create/edit fields, member/reviewer task pages, activity and profiles extend this matrix. Do not interpret the capture count as that many different input classes.

Main matrix: all six histories extend50→100 without a visible jump (anchor301→301.6875pt); MenuExit returns exactly to Main Verses offsets1327,4127,2391,4648,3004,5151 respectively. Root-exit/activity receipts supplement these. Native Hub journeys do not claim an artificial28-minute advance: that clock control is Reader-only. The isolated Hub suite proves the28-minute return boundary. Media tests use the actual receipt→blob consumer with isolated512×512 bytes and honest withheld/unavailable states; no production URL or identity substitution.

| Direction | Review disposition |
| --- | --- |
| D1 Arrival | P2/C pass in tested Hub homes: native identity, own scheme and channel-first activity. Reader passes carry. |
| D2 Whole Verse screen | Main Hub pages/menus preserve their schemes; **fail** in profile chrome (I6-D-PROFILE-01). |
| D3 Pages, Back and Main origin | P2 main journeys pass exact return; iPhone activity/root receipts supplement. Overlay/profile limits remain explicit. |
| D4 Distinct layouts | P2/C pass Unit D: Switchboard room tabs/list, Stage Forward Rail compact index, Community Map grouped room terraces. Reader three layouts carry; Showcase three await Unit E. This is not a nine-layout implementation pass. |
| D5 Same layout, different Verses | P2 main journeys retain configured scheme/fonts/name/content. Light GIF and profile failures prevent an all-surfaces pass. |
| D6 Complete role-aware Menu | I/C and bounded native role pages pass filtering and meaningful destinations; V18 management utilities need correction. Owner/moderation mutations are isolated tests, not native submissions. |
| D7 Design Studio | I nine V1/V2/unbound Apply/reopen combinations pass; P2 Preview/configuration/keyboard proof passes. No native Apply was submitted. Existing locked coordinates stay locked. |
| D8 Main-level craft | **Fail** for the named acceptance defects; these cannot be deferred to Stage2. |
| D9 Aesthetic principles only | C/P2 no copied Aesthetic assets, labels, sparkles or Reader bottom-tab template. Existing accepted principles/boards carry. |
| D10 Main frozen | C/P2 approved Q12 verified; Q5/Q10 carry. No other Main UI change identified in this delta. |

Earlier inventory findings are reconciled as follows: **I6-CH-01/02** original root safe-area/composer outer-pan failures are corrected in the tested main Hub frame; the newly measured profile and enlarged composer defects remain separately named. **I6-CH-03/04** original floating command/discovery obstruction and lost Main scroll are closed within these paired journeys and isolated modal regressions. **I6-CH-05** the earlier missing dense/media fixture now has isolated authorized bytes, unavailable states and paired captures; this is not a claim of production upload verification. **I6-CH-06** now has C6-CH-HIST keyset continuation, independent ordering/race tests and50→100 native receipt evidence on both phones. It no longer blocks the bounded history acceptance; no unbounded “all messages” claim is made.

## Independent isolated checks

**I:**94/94 Hub Playwright tests pass independently on this iMac: layouts/configuration, role/capability filtering, denied context, protected media consumer, long-history ordering/late responses, draft and origin restoration, access grants, status-first report recovery without duplicatePATCH, local persistence refusal, quiet-refresh access loss, desktop/tablet and nine Studio version round-trips. Thirteen Back/keyboard tests pass. Mandatory isolation17/operations18/freeze9561 pass. Ordinary and isolated fixture Xcode builds pass. The separate contrast probe deliberately fails Porcelain; it is not hidden by the larger suite pass. Two profile data-probe cases establish the supported People entry in isolated WebKit, not phone behavior.

**C:** legal check retains exactly the four inherited readiness issues, no binding mismatch, `activationAllowed=false`. No product files were edited by iMac; automatic deployment guards and signing remain unchanged. This client review does not grant an independent backend review to every merged server source.

## Limits and named follow-ups

- **F6-D-FORM-A11Y:** Create room Name/Topic lack associated labels; Private's wrapped target measures22.296875pt. Associate labels and enlarge the target during the same form cleanup. DOM evidence in Porcelain `formTargets`; no VoiceOver claim. Named follow-up, not a separate acceptance gate in this verdict.
- **F6-D-PAIR-EXTRAS:** the supplied A16 matrix lacks fresh native profile/extra create-edit form/member-reviewer captures. Add affected A16 observations to the corrective source; do not promote iPhone-only extensions to P2.
- Native successful saves, moderation, media uploads and intentional failures were not performed. Isolated regression cases provide their operation evidence.200% is isolated CSS text sizing on real phones, not changed OS accessibility settings. Broad screen-reader, reduced-motion and performance certification remains outside this bounded review.
- **NR-1:** native1a00 is combined here. Reader and the measured Hub input classes advance; profile corrections and remaining Showcase/Aesthetic/live legacy classes still require focused physical evidence before release.
- **C6-BACKEND-LIVE / C6-CH-GRANT / R2-overlap:** source contracts do not prove production deployment. Preserve grants-before-API/report-index-after ordering and the owner's separate sensitive migration grant. No production work happened here.
- Unit E, final client review, exact combinedR, independent release installs and owner acceptance remain outstanding. C6-RESOURCE-RESTORE remains a carried contract limitation; no restore capability was invented.

## Harness provenance and safety

Used rora-iphone skill `/Users/josh/.codex/skills/rora-iphone/SKILL.md`. Existing pinned design-direction decisions carry; no new design-kit application or new product system is claimed. Every native tap uses a new screenshot, fresh target/hit test and foreground check under an exclusive device hold. No real send, join, like, report, save, account switch, networking change or data clearing.

Fixture origin is separate from the real origin, all real transport is denied and writes refuse. The profile fixture adds a synthetic self9001 projection through the supported People entry. The noninteractive author span was a harness assumption, not a product bug. A narrowly gated synthetic media endpoint adapter handles the HTTPS/Capacitor fixture-origin mismatch; it never rewrites production hosts. Broad Inspector contrast payloads stalled; general Hub measurements therefore explicitly say `contrastMeasured:false`. Targeted glyph/Q12 measurements are separate. A stale overlay-copy artifact failed strict codesign verification, was quarantined and never installed; a clean Xcode artifact replaced it. Native rebuild UUIDs differ; source equality is not binary equality.

## Artifact and preservation receipt

The normal signed development artifact is built from composition53a5b800, normal site origin `https://rorasocial.com`. Certificate remains `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`. [Artifact manifest](evidence/slice-review-445447c0/artifacts.json) records source/configuration, signing/entitlements and every public asset hash.

| Artifact | ZIP SHA256 | Disposition |
| --- | --- | --- |
| Ordinary | `a9ab4471df225c81af31e2c463001627e8f75f59fcd6e63a86b3d456ec23d18f` | Restored in place after review; final verification below |
| Isolated Hub | `97d5afb62e61d2c8ef87941a6ebce194f0b6f8c4df40c72de88e42ebdaa4bc23` |153/153 installed assets verified; superseded |
| Expanded isolated profile | `611872b710b0637f9e42cb0ac31c32c4f83a8cd1bd883f0e3ba33b30287eaf32` |153/153 installed assets verified; superseded by ordinary |

Every build/install used the required check_go gate, and every install freshly inspected the safe surface and retained state. The ordinary artifact was reused for restoration, not rebuilt after the fixture. Real state behind the isolated origin was checked by read-only WebKit storage copies before each replacement. No uninstall, logout, account switch or storage clear. Private real screenshots/rows/database snapshots remain outside Git; public evidence contains counts and hashes.

**Final preservation: pass**,21:23:08→22:47:02 UTC. Account28 remains authenticated;26drafts +3failed actions,0mutations, all29rows, whole journal, durable copy and push hashes are unchanged. Journal SHA256 `3031897531c6577c3d45c2253b73e0a45bd152952e2da408e3af55bb85be8fcb`. No expiry or draft loss occurred in this turn; historical30→26 expiries stay in their earlier receipts. Ordinary152/152 assets match, fixturefalse, no text-size override, Main Feed, BODY focus, no dialog/keyboard, outer0. WDA and both forwards stopped. See `preservation-receipt.json`, `ordinary-installed-assets.json`, `ordinary-cleanup.json`, `automation-stop.json` and `automation-final-status.json`.

## Delivery distinction and handoff

Implemented by Android: Unit D and the two corrections. Independently reviewed here: exact445447, **changes-required** for the consolidated acceptance list. Installed and observed: isolated development composition and ordinary restoration documented in the receipt below; not Stage1 delivery. Owner accepted: existing design direction only. Unverified/blocked: named limits above; no owner action blocks this review.

MAIN UI TOUCHED: none by iMac. Reviewed client delta: **owner Q12 21 Oct** Creator foreground token only; prior approved **owner Q5 21 Oct** and **owner Q10 21 Oct** carry. All other Main presentation stays frozen.

VERSE DIRECTION: D1–D10 scored above; D4 distinct Hub composition and D7 Studio correction advance, D5/D6/D8 retain the named failures. NEW SYSTEM: none. Worded-button exceptions: required Exit Verse; consequential Archive and unambiguous creation confirmations. No exception for routine Save/Cancel.

Android should repair the consolidated list in one coherent delta, provide paired affected captures and preserve the unchanged passing evidence. Coordinate the focused correction check with the remaining Unit E review budget; no whole-Reader rerun is requested.


CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md`; publication commit is supplied in the relay handoff. Fresh sessions read it first, then this report and the iMac index.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/slice-review-445447c0.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-445447c0/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/index.md
