# iPhone FILTER-01 geometry correction review

28 October 2026. VERSE-B6S2 r2, CP-05/09 and B6-2.04. Execution `imac-mvrvxniv-gtf7o`, input #1042. Reviewed client **ccee4b3f49c8df3767257d44e2a45bd81913d373**, base **7da3332d39e904e9d88e579901241e1e1a670a0f**. Prior iMac verdict #1041 and documentation **f489576907ae44d8b7ec4b64359ec842a88fc975**.

## Verdict

**REVIEW PASS for this delta. CP-UX-IOS-FILTER-01 is reviewed and installed.** Both exact right +21.5pt native taps now open Filter resources without the keyboard. The other three edge taps pass. A middle-field tap still focuses Search; native Done dismisses the keyboard, with no text entered in Resources. The 30pt circle is unchanged in size, position and its captured pixels.

Proposed register update: `LG-ALL-res-01` / `UX-ALL-resources-01`, **FILTER-01 residual → reviewed and installed**. This scoped result does not close every item in those broader rows. Prior failed trials remain failures on their prior sources. No iMac product edit, native correction, owner blocker, owner acceptance or batch-verified claim. Standby after the one round-parity handoff.

## Exact source and build

C: fetched the exact pushed client into the full detached checkout `.b6-builds/ux-ccee4b3f`. Delta from #1041 is one product file, `rora-frontend/src/commands/pages/commandResources.css`, plus Android's report. The actual transparent filter button changes from 44×44/right1 to 46×46/right0; its pseudo-element inset changes from7 to8. Button centre, visible30pt circle, accessible labels, handlers and capabilities remain unchanged. No new route, API, permission, operation, receipt or persistence contract.

Native tree **3c19c1672ae73f92c270ef583e5d9100c39490c8** equals current iMac source. Shared-client tree **e9ad35a38ecef22f12a66a0f5dbe779abbeae72e**. Main, backend, shared/legal and native trees equal the reviewed base. All three automatic deployment guards remain false. No legal binding changed; activationAllowed=false. iMac changes only its evidence, report, context and index. Capacitor's generated SPM paths differ only in this build checkout and are recorded, not committed as product changes.

D/I: check_go ios-build and ios-install both allowed. **One ordinary signed build and one in-place install**, Debug configuration with the existing release-channel profile/signing team9W8CN9V8NR, `com.rorasocial.app`, version1.0.0/build1. No fixture markers. Site origin `https://rorasocial.com`, API `https://api.rorasocial.com`; R2a87ede232 is the supplied API pin, not a new production verification. No deployment, SQL or environment change.

- ZIP SHA256: `527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`.
- Executable SHA256: `a06f76996191df6d3d065f9e4d390f66f3950673257b3655485fc660860b6216`.
- Signed-app manifest SHA256: `15be6a753fb8ec490ee92ac7749eee0ea604ae2481a647e740817495bcc12d0f`.
- Operations isolation17 files clean, operations18/18, freeze9813/9813 without regeneration. Vite, Capacitor, Xcode and signing pass. Bundle scan67 text assets, zero forbidden findings. **152/152 installed assets match**.
- Install sequence5356, URL `6397C3B3-AA0A-43F5-A474-3E40AB2248CA/ordinary.app/`.

## Requested physical checks

P2: iPhone11, iOS27.0, 414×896pt, WDA16.15.0 native XCTest input under `imac-managed`. Fresh screenshot, current target and foreground check before each input. I: Inspector reads and passive event samples supplement physical results; geometry alone is not phone proof.

State: owner Reader → Command Panel → Resources, top of page, default filters untouched. Actual button x350,y350.1875,w46,h46, right396. Centre remains373,373.1875. Circle remains x358,y358.1875,w30,h30. Input and button retain Search resources / Filters accessible names, DIV wrapper and no associated label.

| Native trial | Point (pt) | Actual outcome |
|---|---|---|
| right-1 | 394.5, 373.1875 | PASS: Filter resources open, keyboard 0 |
| right-2 | 394.5, 373.1875 | PASS: Filter resources open, keyboard 0 |
| left | 351.5, 373.1875 | PASS: Filter resources open, keyboard 0 |
| top | 373, 351.6875 | PASS: Filter resources open, keyboard 0 |
| bottom | 373, 394.6875 | PASS: Filter resources open, keyboard 0 |
| Middle of Search field | 207,373.1875 | PASS: Search focuses, keyboard388; native Done closes to0, value remains empty |

Outer scroll remains0 throughout. Every filter opening closes through Close. All types / All visibility / Active remain unchanged; no filter selection, Show resources action, resource save or upload. The filter was not active, so the earlier active/lit-state physical coverage limit stays source-only.

**Native event sample, right trial2:** pointerdown/touchstart/pointerup/touchend are trusted at x394.5,y373 on `BUTTON/resource-filter-open`; mousedown/mouseup/click are trusted at rounded x395,y373 on that same button. This was the coordinate that previously targeted Search. Focusin is now on the Command Panel DIV, and the resulting sheet is open with keyboard0. All sampled events have defaultPrevented=false. Once-only passive listeners/sample were removed; no synthetic event, preventDefault, form edit or application-state override.

**Unchanged circle:** `circle-comparison.json` confirms equal computed border rectangles and centre. Offline comparison of the circle's native screenshot pixels (rectangle716,716–776,777 at2× scale) gives identical SHA256 `a727c3a9f031b5b29c4d94abebe04ac9873561d66cc0b080c8fef0d981f62a41`. No screenshot was modified. The page and open sheet were also visually inspected.

Evidence: `filter-edges.json`, `right-native-events.json`, `search-mid-field.json`, `circle-comparison.json`, `review-results.json`. Forty-seven native screenshots and other raw UI captures remain private under `.b6-builds/ux-ccee4b3f-artifacts/private/`;64 private files are hash-indexed. The A16's same-source evidence is supplied in #1042 (s2-ux2r,46caa42f, right+21.5/+22.5 pass); iMac did not operate that phone.

## Preservation and cleanup

First WDA start connected without a prompt. Before-build09:03:08Z, preinstall09:05:38Z, postinstall09:06:24Z and final09:11:03Z preserve **account28, zero drafts / three failed actions / zero mutations**, every row, durable journal and push state, matching #1041. Journal SHA256 **2d1bd4a73f3e24b840f18dd4a73b6adcc507e5f94bfca283e086c244b20541f8**. Copied WebKit SQLite files were independently read in mode=ro; whole-journal and durable-record equality pass. No raw storage is committed.

Final **Feed / BODY / zero dialogs / zero keyboard**. WDA, runner and forwards are stopped; holdernull. No uninstall, data clearing, logout, account switch, networking or OS-setting change. No real save/send/invite/report/upload/join/role action. Navigation used the existing owner search entry; no text was entered in Resources. Normal read/entry/presence telemetry may occur.

One foreground guard refused before sending a tap while a notification banner made activeAppInfo report SpringBoard. The banner was untouched; a later fresh Rora read passed. Two local analysis-reader mistakes are recorded separately in `harness-notes.json`: deploymentEnabled was initially looked up at the wrong JSON level, and system Python lacked PIL; the existing schemas/venv resolved them. These are harness issues, not product failures or renamed test passes.

## Carried proof and remaining limits

Carry every unchanged #1024/#1035/#1038/#1041 pass: sheet long/flick/short/nested isolation, Members start/Setup return, create Visibility and all other round1/2 rows. Earlier #1010/#1008/#1004/#950/#962/#996/#1001/#1000/#983 and eighteen partial CP09 rows/W dispositions remain. No unchanged suite was rerun beyond the ordinary build's mandatory gates.

Per-setting proof-table impact: declaration → tier/capability → destination → request → authorization → persistence → fresh read → receipt source/fixture/disposable-DB evidence is unchanged. This turn adds installed native filter entry, Close/re-entry and search focus/dismissal. No new resource-write proof, all-tier claim or full-batch verdict. No unresolved correction in this delta; active/lit-state and earlier wider limits remain explicit.

MAIN UI TOUCHED: none. VERSE DIRECTION: D12 native target boundary now passes while the accepted circle, typography and Verse scheme remain unchanged. Other D-checks carry.

Skills-used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md) fresh native input/lock/preservation; **Impeccable08d5b470** SKILL/operate/adapt.native/ios/layout/typeset/harden/audit.native, read as text only, existing123/123 kit verification carried. Decision: preserve the visual and test the measured rounded-click boundary on hardware; distinguish source geometry from native activation. Artifacts and validation are the six trials, passive event sample and circle comparison. No launcher, hooks, native dependency or native UI edit.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at the pushed documentation commit named in the handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/ux-ccee4b3f-review.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/ux-ccee4b3f-evidence/install-receipt.json
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/ux-ccee4b3f-evidence/right-native-events.json
