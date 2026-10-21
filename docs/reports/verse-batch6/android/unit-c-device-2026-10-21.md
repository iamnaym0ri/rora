# Unit C second progress — Reader layouts on the A16

This is a **client-progress** checkpoint. Product source is `68492bf30bf8ae9794ee279d001b6ce4027d776d`; exact server `ad661a16398d68ed4161e6e840d2ce7a45274da5` is merged at `3ed2df9e20ed753481dfaaad587dc36fb5366e80`. The server-owned freeze now passes without bypass. Unit C still needs its remaining contract-generation editing cases, native Studio/creator input evidence and independent iPhone review before its complete slice. No owner acceptance or production change is claimed.

## Implemented and carried source [C]

The first Unit C product `106f865e` supplied the two homes and Add Reference routing. This turn preserves that direction and fixes the issues found during Android verification:

- **B6-1.09/.10/.19/.24:** Reading Room has its rooms-and-topics index and topic shelf; Broadsheet has its compact official title, lead work, Also in this edition and catalogue. Both use compact work rows on phones, keeping owner tools at the work rather than crowding the list. Small topic/meta text and form placeholders use the Verse's readable text tokens. Selected visibility uses its own foreground/background tokens. No fonts or configured palettes were replaced.
- **B6-1.05/.06:** the new roots explicitly register root native Back to the stored Main origin. Nested Reading Room Back returns to its home, work Back restores the live list. At 200%, composer visibility choices wrap inside the form. This addresses a measured dark Private-control overflow at the earlier `c7e305505` build; the pre-correction capture remains available.
- **B6-1.16/.17/.23:** Resources Close, Cancel, Edit, Save, Open file, Report, storage information and Retry are labelled icons with 44-pixel minimum targets. The inherited full-width Close rule is contained inside Reader's resource form. Quiet reads replace manual Refresh, defer while a create/edit operation is open, and ignore superseded requests. A transient refresh preserves content; a definitive loss of access clears retained resources and open edits. Add Reference uses the existing in-panel Resources/create destination and server authority. No creation lock or permission is changed.
- **B6-1.22/.23, owner Q10 21 Oct:** a group edit can persist name/description before rejecting its avatar. On the typed refusal, the client reads the group once, hands back the persisted thread and shows “this file can't be used”. It neither retries the mutation nor suggests the metadata was rolled back. The first-turn Main message/profile refusal mapping and Q5 mute are unchanged.

No shared phone-frame rewrite, new backend implementation, native source, dependency, signing or deploy-guard change is introduced. The server merge contains reviewed contract documentation and freeze expectations. No legal-bound source changed in this turn; the existing legal check reports four inherited readiness issues and zero binding mismatches, with `activationAllowed=false`.

Visual follow-up `24b80d3c5` contains two more narrow layout fixes: Reading Room's decorative ordinal stays on one line at 200%, and Broadsheet's navigation wraps so Curator remains visible. The Resource Save/Open controls complete the icon consolidation in that same delta. Reading Room's full journey matrix is from `868e1f340`; its changed home and Resource utilities have separate `24b80d3c5` captures. Broadsheet's full matrix is repeated on `24b80d3c5` because the wrapped navigation changes available vertical space. Final product `68492bf30` changes only the new phone roots' topic-container radius from an inherited pill to 12px corners, avoiding clipping when its filters wrap; four final-artifact captures cover this last change. Neither configured fonts nor text scaling are reduced to hide a problem.

## Browser and contract evidence [I/C]

Evidence is in [unit-c-device](evidence/unit-c-device/):

| Evidence | Result and scope |
|---|---|
| `browser.txt` | 23/23 Reader Unit C/Q10 cases pass, including owner/member destinations, both new homes, list returns, failed index, telemetry copy and partial group update readback. |
| `resource-browser.txt` | 1/1 quiet refresh, open draft preservation and definitive resource-access denial. |
| `native-root-browser.txt` | 2/2 new-root native dismissal-stack exits and enlarged composer containment. This is an isolated browser check, not physical Back proof. |
| `polish-browser.txt` | 3/3 final ordinal single-line, wrapped navigation, enlarged composer and native dismissal-stack checks; two repeat affected cases and one new case. There are 27 unique Reader/Q10 cases across the focused runs. |
| `design-current.txt` | 12/12: actual V2 Studio Apply/reload for all three layouts, plus nine persisted phone projections (three layouts × unbound/V1/V2). |
| `creator-current.txt` | 3/3 current describe-first Creator generate/result/Enter/reload journeys, one server-projected Reader layout per case. |
| Delivery build logs | Ordinary isolation 17 files; operations 18/18; freeze 9568/9568; Vite/Gradle pass. |
| `lint-final.txt`, `legal.txt` | Touched JSX lint clean; four inherited legal readiness issues only. |

The V2 Apply tests prove one reload, one runtime, the same locked layout, exact work/topic URL and changed painted appearance. The nine projection tests prove reload compatibility, **not** an editing round-trip for V1/unbound. The Creator is the current describe-first flow (`VerseGenerateFlow.jsx`); fixture responses select the canonical layout. These tests do not claim a manual layout picker or that generation always follows a requested layout. The old `reader-layout-selection` tests target the retired wizard and fail at its missing controls; `design-browser.txt` retains that historical test mismatch. No Main UI change was made to satisfy stale expectations.

## Android physical evidence [P2 Android component + I]

The A16 (Android 16, 1080×2340, CSS 384×832) has **84 full-journey captures**, plus **12 final home/Resource captures** and **four final filter captures**. There are 2,540 heading/control horizontal-bound measurements and 6,912 enabled text-role measurements across the journey views (repeated roles, not unique controls). No measured horizontal overflow or outer-page pan remains in the selected acceptance captures. Minimum enabled body-text contrast is **4.510:1 in cream** and **6.125:1 in dark**. The furthest focused-field bottom is 465.845px, within the 474px usable keyboard frame.

Every journey covers arrival, work title at scroll 0, discussion focus/keyboard, return, Menu/task pages, composer focus, Menu search, Add Reference focus, Menu exit and native root Back. Broadsheet additionally captures Also in this edition and the catalogue. Main-origin behavior outside these route checks is carried from the exact Unit B review; this is not a new long-background-lifecycle claim.

| Layout | Palette | Scale | Live shelf position before → after | Full-journey source |
|---|---|---|---|---|
| reading_room | daylight | 100% | 199.822 → 199.822 | `868e1f340` |
| reading_room | daylight | 200% | 799.289 → 799.289 | `868e1f340` |
| reading_room | night | 100% | 200.889 → 200.889 | `868e1f340` |
| reading_room | night | 200% | 993.422 → 993.422 | `868e1f340` |
| broadsheet | daylight | 100% | Edition return observed | `24b80d3c5` |
| broadsheet | daylight | 200% | Edition return observed | `24b80d3c5` |
| broadsheet | night | 100% | Edition return observed | `24b80d3c5` |
| broadsheet | night | 200% | Edition return observed | `24b80d3c5` |

Final home/Resource images use `24b80d3c5`; final filter images use `68492bf30`. Earlier Reading Room home images are superseded for ordinal wrapping, and earlier catalogue images for the topic-container corner. The complete file/geometry/source matrix is in [verification.json](evidence/unit-c-device/verification.json). Its offline receipt check passes **549/549**.


The scale method is isolated fixture CSS text scaling, with recorded 16→32px probes and viewport scale 1; no phone system setting changed. The fixture has its own origin and synthetic records. All taps are located from fresh screen/DOM geometry and executed natively; keyboard entry is empty field focus or the synthetic Menu search. There are no real messages, saves, publications or social actions. Normal native scrolling, keyboard, Menu exit and hardware Back are observed, but this is not a real elapsed background-lifecycle test.

The contrast receipt composites alpha and inherited opacity. It reports enabled text separately from the disabled empty-composer Publish control, whose sub-4.5 ratio is retained as an inactive-control exemption rather than hidden. Checkbox/radio/file/range non-text values are excluded; their visible labels remain measured. Image text and OS font-setting behavior are not certified.

The first exploratory passes exposed a cramped Close control and a 200% visibility-button overflow, repaired before final delivery. They also exposed test-runner issues (hidden desktop duplicate, an empty first fixture topic, large swipe steps, a process output-buffer limit, and the first post-install read arriving before the fixture document loaded). These were corrected in the capture helper; failed attempts remain distinguishable in the source-bound event log and `pre-correction/`. Dark 200% Broadsheet reached its visible Cancel control on the last permitted swipe; the helper stopped before checking the newly visible target. The bounded swipe limit was increased and `capture-resume.mjs` completed that unchanged journey from its saved nine captures, rather than pretending the earlier attempt completed. Only the identified source/artifact-bound matrix and final polish are acceptance evidence for this checkpoint.

## Build, preservation and cleanup [C/I, Android observation]

Final ordinary source **68492bf30bf8ae9794ee279d001b6ce4027d776d**, APK/installed SHA-256 **`8716476c893800fb2c6c45b65dca212f81d8eb12477ae5809ee01a27a75c1f8e`**. The in-place installation succeeded and the pulled installed APK matches exactly. All **152 packaged assets** match the synced native asset tree; **150** match `dist-mobile`, and the other two are Capacitor's generated `cordova.js`/`cordova_plugins.js`. The ordinary hostname is `localhost`; fixture hooks are absent. Signer SHA-256 remains `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`. Final ordinary and fixture builds both pass the mandatory gate; no bypass.

Before **2026-10-21T10:49:14.100Z**, after **2026-10-21T11:41:46.290Z**: account **30**, **12 drafts, 0 actions**, every retained row and local/durable value identical. Journal SHA-256 remains `3ad100fcecea82067a53344afc70f6c4bfe55591dee44b1b9844ca9b7e722304`. The sign-in and push cookie hashes are identical. The raw cookie-store snapshots differ: the prior CSRF session token is absent from the disk-only after snapshot. A separate read-only live `Network.getCookies` inventory confirms an active **secure CSRF session token with a renewed hash**, and the exact unchanged `connect.sid`. This is recorded as token renewal; it is not falsely reported as complete cookie byte equality. No cookie was set or removed by the evidence scripts.

The restored ordinary app reports account30 on `/profile/mr.jj`, origin `https://localhost`, fixture false, scale1 and no text-adjust override. It was returned to the launcher. The keyboard, device lock and adb forwards are clear. No uninstall, storage clear, account switch, system/network setting change or real social mutation occurred. Four unrelated untracked paths present at dispatch remain untouched and uncommitted. The final build is a development checkpoint, not combined R or production delivery.


## Review state and remaining work

The iMac's #660 **passes Unit B** at exact `a4662cfa6fda4b5117abdebb01bfd3ccd45fb9e2` (review documentation `d04facd092557ac0294d73f64e8a9ce9c87196a9`). SLICE-01 through SLICE-05 are closed; its unchanged frame/color evidence is carried by scoped source equality. That pass does not certify this Unit C delta. The iPhone baseline is 26 drafts plus three failed actions per that receipt.

- **B6-C-FREEZE-01 closed:** server ad661a16 reconciles the intended Add Reference command handler, and the mandatory build now passes 9568/9568.
- **Unit C remains in progress:** complete V1/unbound Studio editing round-trips, every supported secondary operation/role, native creator/Studio inputs and both-phone layout review. Existing source/config projections remain intact; no lock is unlocked. NR-1 is proven here only for the captured A16 discussion, composer, Menu search and Add Reference fields.
- I6-C-CMD-01 telemetry engineering copy was repaired in the first Unit C source and is carried. Full Command Panel task/operation coverage still belongs to the Unit C slice; this report does not call every visible operation complete.
- Backend changes remain undeployed. Status-first recovery and same-key/payload discipline remain in force; no new blind create retry is enabled. Unit D grants/history UI and Unit E Showcase are not expanded here.
- H1, O1, incident #531, M1, legal readiness and the owner's B5 natural checks remain carried. Development installation is not Stage 1 release delivery.

**VERSE DIRECTION:** D1/D2/D4/D5: distinct homes and each Verse's own identity/palette; D3: list, Menu and native-root returns; D6: Resources/Add Reference task behavior; D7: Creator projections and V2 Apply with locks; D8: enlarged text, readable state roles and keyboard containment; D10: Main frozen outside the approved Q10 outcome. The evidence and its platform limits are above.

**MAIN UI TOUCHED:** “owner Q10 21 Oct” only in this turn (group avatar refusal/persisted metadata readback); Q5 carried unchanged. **NEW SYSTEM:** none. V18 word exceptions are destination rows, Link/Text/File and visibility choices, consequential Create/Upload/Import starter pack/Archive/Remove/Publish actions, and the owner's standing Exit Verse exception.

Skill record: Android phone skill for exclusive access, native inspection, preservation and cleanup; Playwright skill for isolated browser/contract checks. No new design-kit decision: composition follows the iMac's approved Q1–Q3 direction.

C:\rw\main-b4\docs\reports\verse-batch6\android\unit-c-device-2026-10-21.md
C:\rw\main-b4\docs\reports\verse-batch6\android\evidence\unit-c-device
C:\rw\main-b4\docs\reports\verse-batch6\ledger.md
