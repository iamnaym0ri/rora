# iPhone successor review — four UX corrections

28 October 2026. VERSE-B6S2 r2, task `imac-adapt-round`, execution `imac-mvrti16v-9esh0`, input #1033. Exact client **d93fdbeac51881d472f40163ef78a14793559ae5**, base **f9f3b6e0dafe6d237e34ba2b2fa3a7104273d301**, prior review #1024 / iMac documentation **5071453b4e949f12408a80eb62628e89bc06d766**. API R2a87ede232 is the supplied live pin; no production or database operation by iMac.

## Verdict

**CHANGES REQUIRED: one residual P2 on FILTER-01.** The source now computes44pt and all four native tests at21pt from centre pass. The right fractional-boundary tap at21.5pt still focuses Search instead of opening Filters, reproduced twice. SHEET-BACK-02, SCROLL-03 and the Visibility picker correction pass their scoped installed checks below. The ordinary app remains installed; no native change is indicated. Batch the residual hit-area correction with the next substantive shared-client turn; no owner blocker.

Implemented: exact d93fdbea, unchanged by iMac. Independently reviewed: the five-file delta and four rows. Installed and observed: signed ordinary build, exact152assets, owner Reader and member Hub. Owner accepted: not claimed for this successor or the iPhone. Unverified: existing-item edit picker on an empty resource shelf; source trace only for upload Type and edit Visibility; no new write proof.

## Scope and source

Five product files change: `Verse.jsx`, `commandPanelBlock.jsx`, `commandPanelResourcesSection.jsx`, `commandChoice.css`, `commandResources.css`. Independent C review covers the entire delta. Main (including `swipeGestures.js`), `verseNav.jsx`, backend, shared contracts/legal and iOS native are source-equal to the previous round. Deployment guards remain disabled. Client/native composition uses existing native tree **3c19c1672ae73f92c270ef583e5d9100c39490c8**, frontend tree **4ab615c47300e6608f9ba21d5e19a2efbc62df6f**. No client/native/product change by iMac.

- FILTER-01: the 30pt visual stays; pseudo-element inset changes from -7 to -8, counting from the 28pt padding box, giving 44pt.
- SHEET-BACK-02: the new listener attaches only to the full-screen panel-sheet root. Start must be within32pt, native trial or browser edge allowance, no upper layer and no conflicting horizontal control. Long/fast release calls the existing dismissal; short release settles back. It does not weaken Main's modal guard. Nested Rora pickers are upper layers.
- SCROLL-03: phone section changes reset both actual content and fallback body scrollers; Setup records the actual scroll offset and restores it with its focused row.
- Resources: Type and create/edit Visibility use `CommandChoice`, preserve option values/disabled conditions/setters, add no HTTP request, and use full-width choice rows. Main defaults unchanged.

## Build and preservation

A full exact detached worktree `.b6-builds/ux-d93fdbea` builds an ordinary signed app with production site/API configuration and no fixtures. Existing signing team9W8CN9V8NR is preserved. `check_go(ios-build)` and `check_go(ios-install)` both allowed. One build, one in-place install. I:17filesclean,18/18operations,9813/9813freeze (no regeneration); Vite/Capacitor/Xcode/signing pass;67textassets,0forbidden findings. D:152/152installed assets match, no fixture markers, activationAllowed=false. Exact hashes:

- ZIP: `1afbd2eac4406087849282c2a3a57537720ec39df5d5acbb8084fb94ddefc9bf`.
- Executable: `8c37ea906be03ca5b82b5684865abf0e9411cc7cfe8fa90930987a8a5428a2cc`.
- Signed-app manifest: `e8fc655a0ad0992b923ee46c1ba80c5a955c483313c21ee5ca44fb1d67b02bc3`.

Build configuration is Debug with ordinary release-channel profile, version1.0.0/build1; hashes and installation URL identify the source, not the reused version label. Generated SPM paths change only in the build checkout. Gates and final receipt are recorded in `ux-d93fdbea-evidence/`.

WDA attempt1 timed out enabling automation. The owner then reported entering the passcode; attempt2 connected. No passcode was requested, entered or stored by the agent. No phone input/install occurred before the prerequisite cleared. First preservation at07:59:14Z: account28,0drafts/3failedactions/0mutations; journal `2d1bd4a73f3e24b840f18dd4a73b6adcc507e5f94bfca283e086c244b20541f8`, durable/push and each row equal prior #1024. Independent copied-WebKit proof uses SQLite mode=ro; snapshots and raw captures stay private.

Final preservation **2026-10-28T08:15:40.332Z**: same account/counts/journal/durable/push and every row; Feed/BODY/0dialogs/0keyboard. Independent copied-storage read agrees. WDA and forwards stopped; holder null. Installed identity `file:///private/var/containers/Bundle/Application/524A1B68-F63B-4B80-A140-ED4A42B2F98F/ordinary.app/`, sequence5308; `116` private screenshots indexed by hash. No temporary form text remained.

## Four-row installed proof

P2 means fresh-screen native WDA input/capture; I means read-only geometry/state or passive native-event observation; C means source; D means artifact/install identity; O means the owner's prerequisite confirmation. The device is iPhone11,414×896pt. Complete screenshots/UI data stay private; published evidence carries only needed measurements and capture hashes.

| Correction / canonical register IDs | New installed evidence | Proposed state |
|---|---|---|
| FILTER-01 / LG-ALL-res-01, UX-ALL-resources-01, D12 | C/I pseudo-element44×44, visual30. P2 left/right/top/bottom at±21pt each opens Filters, no keyboard, then Close. P2 right+21.5pt focuses Search on two attempts; first raw assertion failure retained. Passive once-only touchstart observation reports x394.5,y373,target resource-filter-open; final focus resource-search-input, keyboard388. No synthetic event, DOM click or value change; observer sample removed. | **Partially fixed, residual reproduced**. Effective native boundary not certified solely by computed geometry. |
| SHEET-BACK-02 / LG-ALL-SECT-01, UX-ALL-shared-01, LG-ALL-AUD-03 | P2 member Paper Two→Settings→Report a channel→Channel picker. Edge3→339pt/380ms leaves both picker and report open, panel translate empty. Close picker; same long edge returns Settings without Exit. Short25pt/650ms stays, quick107pt/60ms/no hold returns Settings. All report fields untouched. | **Reviewed and installed, scoped**; Main modal isolation preserved. |
| SCROLL-03 / LG-ALL-SECT-01, UX-ALL-shared-01 | P2/I owner Anotherr R: Insights content scroll302→index→Members: scroll0, headingy184.70 below toolbar bottom159. Setup scrolled204→Add first reference (blank Add link)→Back: exact204 restored. No resource created. | **Reviewed and installed, scoped**. |
| Rora pickers / LG-ALL-res-03, UX-ALL-resources-03 | P2 Add→Link→Visibility: three full-width372pt rows,53pt high; Members selected. Close restores the same Members value; Cancel exits without Save. I no keyboard/outer pan. C upload Type and edit Visibility use the same unchanged option/setter/disabled semantics. | **Reviewed and installed for create Visibility; source-reviewed for upload/edit**. |

**Residual FILTER-01 reproduction:** iPhone11 on ordinary d93fdbea, Reader owner Resources at top. Filter border-box x358,y358.1875,30×30; native touch x394.5,y373.1875 is21.5pt right of its centre. Expected Filters, observed Search focus and keyboard. The paired Inspector hit test says filter and the native touchstart target is filter, so the source-size error is corrected but the remaining native activation behavior is real. Cause beyond that is not established; do not relabel it as a passing test or proven coordinate-rounding issue. Shared-writer suggestion: make the actual button44×44 and draw the30pt circle inside it, then repeat the same boundary check. Evidence: `filter-edges.json` (raw failed run), `filter-edges-21.json` (4/4), `filter-coordinate.json` (native observation), private paired screenshots.

Other evidence: `report-picker-edge.json`, `report-long-edge.json`, `report-short-edge.json`, `report-quick-edge.json`, `report-flick-edge.json`; `insights-scrolled.json`, `members-from-insights.json`, `setup-origin.json`, `setup-back1.json`; `visibility-open.json` plus private `visibility-cancel.json`. Native source is unchanged, so this remains shared-client work.

**Proof chain:** declaration/tier/capability C unchanged + installed owner/member entry; destination P2 above; request/server authorization/persistence/fresh read C and prior fixture/disposable-DB proof carried unchanged, including explicit partials; receipt no new save claimed; Back/re-entry P2 above. The only additional runtime observer records one native touchstart, then removes its sample; it sends no request and changes no form/app value. No new fixture/build.

**Harness outcomes retained:** an initial77pt/100ms gesture with80ms hold stayed open; its delivered release velocity was not measured, so it is not called a failed qualifying flick. The107pt/60ms/no-hold gesture subsequently verifies the fast branch below the120pt distance threshold. A scripted Exit expected the earlier gesture to close; fresh target lookup refused the missing Exit and sent no input. Navigation was re-read and completed. The failed filter assertion and native focus outcome remain failures; the separate4/4 inset-edge run does not rename them.

## Carry and limits

Only these four corrections are newly checked. All other #1024 rows carry unchanged, including safe areas/keyboard, schemes, picture loading, owner/member visibility and no real writes. Earlier #1010/#1008/#1004, #950/#962/#996, #1001/#1000 native and #983 server evidence carry. Existing eighteen partial proof rows and withheld-item dispositions remain partial. #1032's server reconciliation is context, not a new iMac verification or scope expansion. R2 release acceptance remains withheld; no batch-verified.

No send/save/upload/report/invite/join/leave/role change, account switch, network change, uninstall or clearing. Existing membership entry may produce normal entry/read/presence telemetry; this is not a claim of zero HTTP writes. OS text size unchanged. Empty resources cannot prove an installed existing-item Edit path; source-equal picker wiring and prior operation proofs carry with that installed coverage limit.

MAIN UI TOUCHED: none. VERSE DIRECTION: D12 filter hit area and nested Back are the scoped targets; no redesign. Skills-used: **rora-iphone** exclusive `imac-managed` lock, fresh screen/target before input and independent preservation; **Impeccable08d5b470** operate/adapt.native-ios/layout/typeset/harden/audit.native (text only,123/123 kit proof carried). These guide edge-boundary measurement, nested-layer isolation and source-versus-physical claims. No native UI edit; no launcher/hooks.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at the pushed documentation commit in the handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/ux-d93fdbea-review.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/ux-d93fdbea-evidence/install-receipt.json
