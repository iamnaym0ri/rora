# Command Panel UX rounds 1+2 — independent iPhone review

28 October 2026. VERSE-B6S2 revision 2, `imac-adapt-round`, execution `imac-mvrrfr44-yru3u`, input #1022. Review binds to **f9f3b6e0dafe6d237e34ba2b2fa3a7104273d301**, `android/verse-b6-s2`. Baseline: installed R2 `f02d252d59dccdc2b92b4cc285495b340b8ee91f`. API R2a is the coordinator's live pin; this review performs no deployment or production database access.

## Verdict

**CHANGES REQUIRED**, scoped to the shared-client touch target and full-screen sheet edge Back below. The requested ordinary build is installed and remains on the phone. No native fix is justified by the measurements. Both findings are P2 with working visible controls; batch their corrections in the next substantive client turn. This is not an owner blocker or a release/owner-acceptance declaration.

**Implemented:** Android's exact accepted source, unchanged. **Independently reviewed:** the 28-file presentation delta, build guards and the installed table below. **Installed and observed:** one ordinary f9f3b6e0 build, three recipe schemes, owner and member views. **Owner accepted:** A16 acceptance is supplied by #1022; no iPhone acceptance claimed. **Unverified:** new persistence actions, dense rosters, populated resources and chart trends absent from these existing Verses.

## Composition and preservation

Ordinary signed app built from a full exact-source worktree `.b6-builds/ux-f9f3b6e0`, using the existing iMac native source. Client native tree and iMac tree both **3c19c1672ae73f92c270ef583e5d9100c39490c8**; frontend tree **e452fee9d80349e27ea14b1b6bd5b5ff97ca899e**. No shared-client, native, Main, backend or legal product edit by iMac. Capacitor sync changes only generated SPM dependency paths in the build checkout.

- ZIP SHA256: `ffcf0c47490d0d38730b087b70ffc1f5faf731505bdb02f8837244b2aec907b8`.
- Executable SHA256: `cce0aecd2704e53568f904182f7aadc826093299cbb66882955d33e735f63de5`.
- Complete signed-app manifest SHA256: `22c09b3aebc5822746958fd469c5feb17c2c28d04b859745c2ea584b897814c7`.
- Existing signing team `9W8CN9V8NR`, app `com.rorasocial.app`, version/build `1.0.0/1`. This reused version label is not the source identity; use the hashes and installation URL in the receipt.
- Site `https://rorasocial.com`, API `https://api.rorasocial.com`; `activationAllowed=false`; no fixture markers. Installed readback **152/152 assets match**.
- `check_go(ios-build)` and `check_go(ios-install)` allowed. One ordinary build, one in-place install. WDA first start succeeded; post-install start remained ready. No passcode prompt.
- Fresh pre-build and immediate pre-install reads: **account 28, 0 drafts, 3 failed actions, 0 pending mutations**. Whole journal `2d1bd4a73f3e24b840f18dd4a73b6adcc507e5f94bfca283e086c244b20541f8`, durable journal, all rows and push hashes unchanged. Post-install and final 07:25:04Z reads match every field and row. Final Feed, BODY focus, zero dialogs and keyboard; WDA/forwards stopped, lock holder null. Copied WebKit databases are inspected with SQLite `mode=ro` and remain private.

Phone was idle on Home before Rora activation, then remained on its prior Profile screen without focused fields or dialogs before installation. Current membership GETs established existing personas before runtime entry. Normal entry/read/presence telemetry can occur; this is not a claim of zero HTTP writes. No real send/save/invite/upload/report/join/leave/role change, network change, account switch, logout, data clearing or uninstall. OS text size unchanged.

## Findings

**CP-UX-IOS-FILTER-01 — P2, reproduced (canonical LG-ALL-res-01 / UX-ALL-resources-01; D12).** iPhone 11, ordinary f9f3b6e0, Reader owner Resources, no filters. The intended 30pt visual filter circle is correct, but its `::after` is **42×42pt**, not the claimed 44pt. The 30pt border box has 1pt borders; `inset:-7px` expands the 28pt padding box to 42pt. Native tap at center+21.5pt horizontally—inside a centered 44pt target—focuses the resource search field and raises the keyboard instead of opening Filters. Expected: keep the 30pt visual and make all 44pt of its target activate Filters. C: `commands/pages/commandResources.css:91–92`. Shared-client writer: correct the hit-area box/inset and verify all four edges. Evidence: `reader-resource-geometry.json`, `filter-edge-result.json`; private paired `filter-edge-before.png` / `filter-edge-after.png`. Keyboard dismissed without typing.

**CP-UX-IOS-SHEET-BACK-02 — P2, reproduced (canonical LG-ALL-SECT-01 / UX-ALL-shared-01 / LG-ALL-AUD-03).** iPhone 11, ordinary f9f3b6e0, Paper Two member → Settings → Report a channel → channel picker opened and cancelled. Two fresh physical left-edge swipes leave the full-screen report sheet open. Cancel and × return to Settings correctly, so there is a safe workaround. Expected for the new full-screen panel flow: edge Back returns to its opening page, as the visible dismissal and Android Back do. C: `Verse.jsx:638–656` gives this full-screen `panelSheet` `role=dialog` and `aria-modal=true`; `verseNav.jsx:1057–1068` uses the shared swipe helper, whose existing `overlayOpen()` guard (`main/mobile/swipeGestures.js:22–25,307`) intentionally blocks modal swipes. This is a shared Verse-host adaptation gap, not measured evidence for changing Swift. Provide Verse-scoped Back integration while preserving modal isolation; do not weaken Main's global overlay guard. Evidence: `report-edge-result.json`, private `member-report-edge-return.png` / `member-report-edge-second.png` and successful `member-report-cancel.png`. Native report input stayed blank; no submit.

**CP-UX-IOS-SCROLL-03 — P2 observation, proposed deferred triage (canonical UX-ALL-shared-01 / LG-ALL-SECT-01).** After scrolling Insights to Over time, returning to the index, then opening Members, the Members heading is above the body viewport: y95–139 behind the fixed chrome ending near y159. The screenshot starts at Search members. The page remains usable and the owner/member row opens. The baseline also has no explicit section-scroll reset here; introduction by this UX round is not established. Carry for coordinator placement instead of expanding this review into a navigation rewrite. Evidence: `scroll-observation.json`, `reader-members-geometry.json`, private `reader-members.png`.

**Reconciled hypothesis CP-UX-ACCESS-H1 — no required finding (LG-C-members-13).** An isolated `RequestAccessSheet` render with one available channel and no payload ID has no picker and keeps Send disabled. However, the real provider (`channelHubCommands.js:133–143`) declares the command only with an active channel ID and supplies it in the payload. Member Settings forwards that payload. On installed Paper Two, the current channel is preselected, the multi-channel picker opens and closes correctly, and the submit control is enabled. The omitted-ID probe therefore does not establish a reachable Settings defect. Keep the raw six-case probe and this reconciliation; do not promote it to a blocker or claim a production write. Evidence: `probe-request-access.mjs`, `request-access-probe.json`, `member-hub-access-geometry.json`, private native captures.

**Known carried presentation issue — Add link Visibility (LG-ALL-res-03 / UX-ALL-resources-03).** The unchanged native `<select>` opens an iOS system **popover**, not a wheel on this device. Opened and dismissed without changing Members. This matches the Android handoff's already-recorded mismatch with the preferred Rora picker. It is usable; no new native defect. Writer can batch the existing CommandChoice conversion with a substantive client correction.

## Installed delta map and proof boundaries

P2 below means physical iPhone input/capture; I means Inspector/isolated measurement; C means source; D means the signed artifact and installed readback; O means the supplied owner decision. Source is always f9f3b6e0, iPhone 11, 414×896 CSS points. The native input log records 94 taps and 11 swipes; 214 private native screenshots are hashed in `private-capture-index.json` (fresh-target captures included). All taps located targets anew. No scripted DOM click, focus, state injection or API mutation was used.

The table follows all 23 rows of `android/cp-ux-round2.md`; the People picture follow-up is separate. Canonical IDs locate existing findings; this review proposes **installed, scoped presentation only** for passing cells, **reproduced** for FILTER-01/SHEET-BACK-02, and **deferred-with-disposition (coordinator to place)** for SCROLL-03. It does not rewrite canonical register states or close entire rows whose write proofs remain partial.

| Round row / canonical IDs | Installed observation or limit | Exact capture stem / evidence |
|---|---|---|
| 1,6 / UX-ALL-shared-01/02 | P2 crumb spacing, title/subtitle icons in Reader, Hub, Showcase; schemes retained. Long Content and identity crumb wraps without horizontal overflow. | `reader-content`, `member-hub-settings`, `showcase-members` |
| 2,3 / LG-ALL-res-01, UX-ALL-resources-01 | P2 member subtitle “Shared Resources Available”; centered empty shelves in all three recipes. | `member-resources`, `reader-resources`, `showcase-resources` |
| 4 / LG-ALL-res-01 | **P2/I FILTER-01:** visual 30pt; hit area 42pt; boundary tap opens keyboard. | `reader-resource-geometry.json`, `filter-edge-result.json` |
| 5 / LG-ALL-res-02 | C resource-row chevron exists; installed shelves empty, so populated row not exercised. | `source-identity.json`, exact shared delta |
| 7 / LG-ALL-AUD-03 | P2 member Verse/channel reporting has full-screen scheme, sentence, reason pills, safe close and cancel. No submit. | `member-report-verse`, `member-report-channel` |
| 8 / LG-ALL-SECT-01 | P2 Cancel/×/pinned Close return to opening Settings. **SHEET-BACK-02:** full-screen report native edge gesture fails twice. Resource editor edge Back succeeds. | `member-report-x-return`, `member-report-cancel`, `member-pinned-close`, `report-edge-result.json`, `reader-link-edge-return` |
| 9 / LG-C-members-13 | P2 current channel preselected; native open/cancel Rora picker with nine channels; optional note focuses without outer pan. No request. | `member-hub-access`, `member-channel-choices`, `member-access-keyboard-geometry.json` |
| 10 / LG-ALL-AUD-03, LG-C-members-13 | P2 Settings groups access/pinned/report/membership; pinned sheet opens and closes correctly. | `member-hub-settings`, `member-pinned`, `member-pinned-close` |
| 11 / LG-ALL-AUD-04/01/07 | P2 Leave is final Settings row and absent from Overview; own profile remains Overview and absent About. Leave never tapped. | `member-placement.json` |
| 12 / LG-ALL-AUD-03 | P2 Report channel picker opens/cancels without changing channel or submitting. | `member-report-channel-picker`, `member-report-picker-closed` |
| 13 / UX-ALL-shared-02 | P2 Overview/Content/roles/images group icons; membership and identity semantics unchanged by C review. | `owner-reader-overview`, `reader-content`, `reader-members`, `reader-hero` |
| 14 / LG-ALL-SECT-01 | P2 Overview→Manage Resources→Back returns Overview→Back index. | `reader-overview-to-resources`, `reader-resources-to-overview`, `reader-index-again` |
| 15 / UX-ALL-shared-01 | P2 Overview title/refresh share a row; explicit refresh shows outcome toast. | `reader-overview-refreshed` |
| 16 / LG-ALL-INS-01 | P2 Insights refresh/toast, Rora History window open/cancel, expanding Over time. | `reader-insights-refresh`, `reader-insights-window`, `reader-charts` |
| 17 / LG-ALL-INS-01 | C shared plotted-field scale, year and dates, trend colours/deltas. P2 only two live points 0/1; five-point horizontal scroll and downtrend remain unexercised. | `reader-charts`, exact telemetry delta |
| 18 / LG-ALL-res-03/04/10, UX-ALL-resources-03 | P2 one Add and info; centered Add and storage dialogs; Link editor→edge Back returns Resources. URL keyboard closes normally, outer scroll zero. Visibility native popover opens/dismisses unchanged. No text/file/import/create. | `reader-add`, `reader-storage-note`, `reader-add-link`, `reader-link-keyboard-geometry.json`, `reader-visibility-picker`, `showcase-add` |
| 19 / UX-ALL-shared-02 | P2 inline Danger zone and display-name Archive row; no archive or restore action. | `reader-danger-zone` |
| 20 / LG-ALL-members-01/02/03, UX-ALL-members-01/05 | P2 owner first; member detail and Back; Roles own empty page/Create visible. C five-row cap and custom-capability ordering; no dense/custom-role live sample. SCROLL-03 retained as separate observation. | `reader-members-refreshed`, `reader-owner-member-page`, `reader-member-edge-back`, `reader-roles`, `member-people`, `showcase-members-geometry.json` |
| 21 | No change; prior moderation proofs carry. | #1010 and family reports |
| 22 / UX-ALL-shared-02 | P2 Design→Hero image row, icon/label, rounded control and return; no image chooser/upload/save. | `reader-design`, `reader-hero`, `reader-hero-back` |
| 23 / LG-ALL-DIAG-01/02 | P2 Health title/refresh and outcome toast; C shared picker component. Technical detail unchanged/carried; current monitoring coverage not recertified. | `reader-health`, `reader-health-refreshed` |
| Picture follow-up / LG-ALL-members-01, LG-ALL-AUD-06 | P2/I Reader API image736px; Hub local default512/API736; Showcase both API736/514. All complete, approved API/local hosts. C failure state bound to image URL; no artificial network failure. | `reader-members-geometry.json`, `member-people-geometry.json`, `showcase-members-geometry.json` |

**Per-setting proof chain:** declaration and tier/capability → C current commands plus installed owner Reader/Showcase and member Hub availability; destination → P2 above; request → C unchanged operation wiring (reads only installed); server authorization → carried exact backend source, not a new HTTP-denial proof; persistence/fresh read → earlier family/CP09 tables carry with their explicit partial cells; receipt → P2 explicit refresh outcomes, no new save receipt asserted; Back/re-entry → P2 above, with SHEET-BACK-02 and SCROLL-03 qualified. These are presentation changes over existing operations. Moving Settings/Leave and sheet origins does not establish new write proof. The 18 earlier partial rows stay partial. No blank or fabricated write evidence is promoted to installed.

**Device boundaries:** full-screen panel/sheets use y48..862 with 48pt top and 34pt bottom safe area. At URL and request-note native focus, visible viewport falls from896 to508, keyboard388; outer `scrollY=0`, viewport offset0/scale1. Inputs and dismiss controls remain accessible; sheet body scroll is internal. Initial sheet entry has no auto-focused keyboard. Nested picker cancel isolates the underlying report. Source and installed checks cover owner Reader, owner Showcase and member Hub; no account switch/moderator/visitor action, OS text change or repeat of unchanged prior raised-text checks.

All complete UI records and screenshots stay private under `.b6-builds/ux-f9f3b6e0-artifacts/private/`; published captures index carries paths/hashes. Final session and independent copied-storage proofs: `final-preservation.json`, `storage-final.json`; installed identity and cleanup: `install-receipt.json`, `wda-final.json`, `lock-final.json`.

## Source and build evidence

C: independently read all 28 changed product files. The delta includes titles/icons, section origins, sheet return/host, resource filters/Add/info, charts/window picker, People pictures/roles, inline lifecycle, member Settings and extracted leave logic. Native, Main files, `verseNav.jsx` and legal release bindings are unchanged from R2. No command freeze regeneration. Source equality carries prior authority/persistence proofs; a presentation review does not replace them.

I: mobile build isolation **17 files clean**, operations **18/18**, freeze **9813/9813**; Vite/Capacitor/Xcode build and code signing pass. Private-data-plane bundle guard: 67 text assets, zero forbidden findings. The request-access isolated probe reproduces one unsupported state; it is not labelled a passing product test. The Android resource 503-copy audit mismatch and unrun environment-dependent Phase4 suite remain as reported, not renamed PASS.

Harness notes: initial Inspector enumeration found no foreground Rora page; native Home screen inspection and activation resolved it. The copied preservation helper assumed Feed; it was adjusted to accept the observed idle Profile screen. A nonexistent visibility selector refused input before the actual select was located. These are harness assumptions, not product failures. No rebuild or reinstall was needed.

## Carry and limits

Carry #1010 candidate physical/source proof, #1008 source/build, #1004 Resource/About, #1001/#1000 native completion/review, #983 server review and #950/#962/#996 phone/text-size evidence on unchanged inputs. #1021 release read/Health/resource coverage findings and the earlier 18 partial proof rows and withheld-item dispositions remain open. No historical suite, mutation flow or full-app sweep repeated. Current live content cannot certify populated resource rows, more-than-five-member scrolling, every custom-role ordering or every chart trend; do not manufacture content to fill those gaps.

MAIN UI TOUCHED: **none**. VERSE DIRECTION: accepted schemes, panel shell, nested Back, last Exit preserved in the scoped checks; 44pt exception above. No redesign or owner-acceptance claim.

Skills-used: **rora-iphone** native input, exclusive `imac-managed` lock, fresh screenshot/target per action, independent preservation. **Impeccable08d5b470** `operate`, `adapt.native`/`ios`, `layout`, `typeset`, `harden`, `audit.native` read as text only; kit **123/123**, no launcher/hooks. The decision changed: verify the rendered hit area instead of accepting a CSS comment, distinguish a native popover from a claimed wheel, and retain unavailable coverage separately from passes. Artifacts are paired native captures/geometry and isolated source probes.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at the pushed documentation commit in the handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/ux-f9f3b6e0-review.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/ux-f9f3b6e0-evidence/
