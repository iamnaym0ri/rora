# CP-06/07 iPhone review checkpoint — ac94b2eb

**Latest: retry a2 below supersedes the a1 owner prerequisite. The account prompt is resolved; XCTest now requires the owner’s passcode on the device. Full-app fixture remains installed; no ordinary restoration or final parity verdict.**

26 October 2026 local / 27 October UTC. Task `imac-adapt-round`, execution `imac-mvq1citc-31w0e.a1`, input #955. **Blocked by an iOS account credential prompt. No final round-parity verdict. The full-app fixture remains installed; the ordinary build is built and must be restored in place after the owner dismisses the prompt.** No product changes were authored.

The completed delta checks include both CP-05 corrections, differing-value comments recovery, the information pages, and Hub form interaction in an isolated component fixture. Reader/Showcase full-app editor outcomes, full-app Hub keyboard/Back, and the ordinary restore are still pending. The [per-setting table](../android/cp0607-setting-proof-table.md) has a separate iPhone column for all 72 rows: 49 settings, 18 setup shortcuts and five carry rows. All 587 original Android data cells are preserved exactly; none of its supplied proofs became an independent iMac result.

## Retry a2 — 27 October 2026, 02:42–02:46 UTC

**Blocked: CP0607-IOS-AUTOMATION-01, an observed XCTest UI Automation passcode prerequisite.** CP0607-IOS-PROMPT-01 (the earlier account credential prompt) is resolved by fresh screen evidence. The owner retry did not repeat a build, app installation, test suite, native test gesture or fixture mutation.

Before starting automation, read the execution’s board through #960 and inspected remote heads: Android remains `ac94b2eb`, iOS is `d09a17945`, server is `f5d3f4cb`. The actual installed application URL is unchanged from a1: `C890EF92-0E2F-4955-8E5C-EB35CA770687/fullhost-bundled.app`. The ordinary app is still not installed. A fresh read-only WebKit copy again proves account 28’s three drafts and three failed actions, zero mutations, exact whole journal, push state and durable recovery. Native DVT screenshot shows the expected Reader panel search with the account prompt gone. See [a2 preflight receipt](cp0607-ac94b2eb-evidence/a2-preflight-and-blocker.json) and [a2 preservation](cp0607-ac94b2eb-evidence/a2-preservation-preflight.json).

`check_go(ios-build)` allowed the existing WDA `test-without-building` startup, with this verified state supplied. One startup failed with **“Timed out while enabling automation mode.”** A new read-only native screenshot confirms **“Enter iPhone Passcode for ‘XCTest’ — Enable UI Automation”**: [screen](cp0607-ac94b2eb-evidence/a2-xctest-prerequisite.png), [failure](cp0607-ac94b2eb-evidence/a2-xctest-failure.txt). No prompt control or credential was touched. The local tunneld screenshot route was unavailable; a process-local userspace connection captured the screen without restarting any daemon or changing phone networking.

After observing the prompt, cancelled only this attempt’s waiting start helper; the test runner had already failed. Stopped owned forwards 33698/33699. Final status: WDA absent, runner absent, ports 8100/9100 absent, holder null. The phone remains on the system prerequisite over the same fixture, not Feed. The full-app checks and ordinary restoration remain exactly the outstanding work from a1.

**Owner action:** on the iPhone, enter its passcode into the **XCTest / Enable UI Automation** system prompt, then leave it unlocked and idle in Rora. Run:

```text
relay admin request VERSE-B6S2 2 iphone-observation imac "XCTest UI Automation authorized; iPhone unlocked and idle in Rora; safe to finish CP-06/07 checks and restore ordinary build in place."
```

The [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) explicitly says: “If the phone is locked or shows an OS passcode/trust prompt, stop and request that one owner prerequisite.” This screenshot establishes that exact condition. The passcode belongs only in the phone’s system prompt.

**Reconciliation:** server #958 independently reports the same line-ending mismatch as **CP0607-LEGAL-EOL-01 (P2)**. Treat CP0607-IOS-BUILD-01 as its duplicate evidence, using that canonical ID/severity for the release candidate. Its table attribution upgrades (CP0607-TABLE-01), G23 D proof and SR-CHANNEL-KIND-01 remain supplied server findings; no server proofs were rerun or promoted by this retry. The 72-row iOS table and all completed a1 observations carry unchanged. The newer standing directive permits normal-range OS text-size checks in the scheduled CP09 phone turn; no phone setting changed here and no OS-scale claim is added.

**Register proposal:** CP0607-IOS-PROMPT-01 resolved as an owner prerequisite; CP0607-IOS-AUTOMATION-01 open owner prerequisite; CP0607-LEGAL-EOL-01 reproduced (duplicate evidence); all other proof states unchanged. **MAIN UI TOUCHED: none. VERSE DIRECTION: none this retry.** Skills: rora-iphone prompt boundary and exclusive cleanup determined the stop; native DVT screen and receipt validate it. Impeccable `08d5b470` adapt.native/audit.native carry the distinction between observed phone state and unperformed interactions; prior 123/123 kit verification carries. No native, shared-client or backend change. No owner acceptance or final review verdict.

## Exact sources and evidence boundaries

| Input | Exact identity |
| --- | --- |
| Reviewed client, fetched from origin | `ac94b2ebbb88e879a5bf508e0aac6e415204a1ff`, `android/verse-b6-s2` |
| Previous reviewed client | `755fc0508d7913c6d3e18ad94a4e54aab6281685`, iMac #950 |
| Shared client tree | `c13ccc3e796d4eba808e42949b8851a4fe4ab1ce` |
| Current native composition | `3c19c1672ae73f92c270ef583e5d9100c39490c8`, equal in client and iOS branch |
| Supplied server binding | `2a31e55ec30759b0eb82c84332f706cba6caec33`, S2-27/#951 |
| iOS report branch parent | `c8c12f9ed9758539c299591e44b10d9cb764f532` |

All five validated input hashes match. Independent source reading covers the 23 changed shared-client files and their consumers; `delta.patch.gz` records that scope. No iOS-native change is required by the evidence collected so far. The component fixture uses the round's actual components, compiled manifests and synthetic memory adapter. Its recipe editor destination is a placeholder, so it cannot prove the actual Reader or Showcase editor journey. The later full-app fixture uses the real app entry, runtime and phone host, with existing synthetic CP00 data and a deny-by-default adapter; that old dataset is not proof of current contracts.

**P2** means installed native screenshot/input; **I** means fixture setup, adapter, Inspector geometry or simulation; **C** means source. **D** below is explicitly supplied server disposable-database evidence, not rerun here. **O:** no new owner acceptance or text-size permission. Inspector setup/query selection is I even when the resulting screen was observed on the phone. Fixture persistence never means production persistence.

## Completed delta observations

All screenshot and JSON names in this report resolve under [the evidence folder](cp0607-ac94b2eb-evidence/). Native input guards reread the screen, target geometry, hit target and foreground app before each tap. Raw interrupted attempts remain alongside corrected fixture runs.

| Requirement / register IDs | Installed observation and limits | Evidence |
| --- | --- | --- |
| CP05-IOS-01; LG-ALL-res-01, UX-ALL-resources-01/02 | P2: Load more, open item 61 “Beyond fifty”; I quiet focus/refresh trigger; first-page and cursor-50 reads retain the open detail. Native Back returns with item 61 visible. Correction reviewed in fixture scope. | `resource-page2-detail-before-refresh`, `resource-page2-detail-after-refresh`, `resource-page2-refresh-receipts.json`, `resource-page2-return` |
| CP05-IOS-02; UX-ALL-RCPT-01, UX-ALL-resources-03 | P2: Check saved resource → Open saved upload → Back → Continue draft. The draft title remains; the old “Remove it here” receipt is absent. | `stored-upload-old-notice`, `stored-draft-no-old-notice`, corresponding receipts |
| CP07-COMMENTS-STUCK-01; LG-ALL-HOME-03, UX-ALL-HOME-03, LG-ALL-recipe-05 | P2: toggle → uncertain → Check reads false, different from requested true. Result says not applied, the toggle is enabled and the operation journal is empty. I request trace has exactly one PATCH and the status GET, no resend. Real Main comment projection is unobserved. | `comments-uncertain`, `comments-not-applied`, `comments-not-applied-receipts.json` |
| LG-ALL-HOME-01/02, LG-C-HOME-03 | All three recipe Overview screens observed. Native owner/mod report attention → Reports → Back; Hub requests attention → access page. Member/visitor/no-analytics fixture variants issue no analytics read. Empty queue destinations only; no moderation action or live count proof. | `*-overview`, `overview-tier-*`, `attention-reports-*`, `attention-channel-access*` |
| LG-ALL-INS-01, LG-R/C-ANA-01, UX-ALL-INS-01 | P2 all three recipe serializer projections, plus denied/unavailable. I supplied data, no new aggregation. Window, history and channel breakdown controls remain unobserved. | `*-insights`, `insights-denied`, `insights-unavailable` |
| LG-ALL-DIAG-01/02, UX-ALL-DIAG-01 | P2 stale/fine/outage projections distinguish availability and freshness; stale is never good. Native Technical details opens. No live freshness diagnosis or refresh-transition proof. | `health-stale`, `health-fine`, `health-outage`, `health-technical` |
| CP06-LOG-TITLE-01, LG-ALL-LOG-01/02, UX-ALL-LOGS-01/02 | P2 authored activity shows actor/action/target/time and excludes system entries. Native Technical activity → system entry → nested Back returns authored. Empty state also observed. | `activity-authored`, `activity-technical`, `activity-return`, `activity-empty` |
| CP06-SETUP-COUNT-01, CP06-SETUP-LABELS-01, LG-ALL-SETUP-01/01m/02/03 | Native Overview → Setup → panel in all recipes. Remaining, unknown and complete stay distinct; old-contract unknown total is not completion; missing command says to act in the Verse. Individual setup shortcut → write chains remain gaps. | `*-setup`, `*-setup-return`, `setup-old-contract`, `setup-no-command` |
| CP06-INFO-ROUTE-01, LG-ALL-TERM-04, LG-ALL-AUD-02/07 | P2 visitor About for all three recipes, no privileged reads; long About at fixture CSS 200% does not horizontally overflow. Source-deferred legacy intent delegation remains deferred. Member profile edit/access and Main integration were not re-exercised. | `*-visitor-about`, `about-long-200`, tier receipts |
| Hub rooms/channels; LG-C-recipe-01, UX-C-recipe-01, CP07-AUTOFOCUS-01 | P2 fixture list → focused form starts without keyboard, native typing/scrolling/Save at CSS 100% and 200%; outer document stays zero. Save can be scrolled above the still-open keyboard, then one PATCH → fresh rooms → saved list → Back. Room edit similarly persists in the adapter. Full-app native host confirmation is still pending. | `hub-form-*`, `hub-channel-typing-*`, `hub-save-above-keyboard-*`, `hub-saved-*`, `hub-room-*` |

The Hub 200% Save screenshot has its bottom at **471.52 CSS px**, below the visible viewport boundary of 508 px. The focused name field has scrolled offscreen by then: this proves access to Save through internal scrolling, **not simultaneous field-and-Save visibility**. Field visibility during typing has its separate capture. CSS scaling is not OS Dynamic Type. The phone text-size setting was never changed; owner item 26 is still pending. The analogous A16 full-host gap `CP0607-A16-HARNESS-01` is not closed by this iPhone fixture result.

## Findings and proposed register states

| Finding | Severity / state proposal | Exact failure, expected behavior and next owner |
| --- | --- | --- |
| CP0607-IOS-PROMPT-01 | Owner prerequisite; no product-defect severity | Full-app fixture ZIP777ae09a, Reader panel search “edit archive”, before selecting the editor. Foreground became SpringBoard; screenshot showed a system account credential prompt. Expected unblocked Rora for safe native input. Guard refused the tap. Owner dismisses prompt; no prompt button, settings, password or account control was touched by the agent. |
| CP0607-IOS-BUILD-01 | P3, reproduced; ride release candidate | Exact Git LF checkout fails legal guard for `src/verseNav.jsx`, while its binding matches CRLF bytes. Expected normal checkout to reproduce binding. Build snapshot only was serialized to those exact bound CRLF bytes; normalized content equals the Git blob. No tracked source, binding, guard or activation flag changed. Android should normalize/reconcile the binding in its release-candidate work. `legal-binding-check.json`, `ordinary-mobile-initial-failure.txt`. |
| CP0607-IOS-PROOF-01 | P2 evidence gap, reported; no complete-family claim | Actual Reader identity/curator partial/refused outcomes, Showcase operations and return labels, full-app Hub keyboard/Back and edge behavior remain unobserved. The component host cannot certify these. Complete remaining full-app checks after prompt dismissal; the per-setting table retains additional CP09 control/shortcut/tier gaps. |
| CP05-IOS-01/02; CP07-COMMENTS-STUCK-01 | Propose reviewed / installed **for the named fixture links only** | Corrections reproduced successfully above. No whole-setting, server-deployed, ordinary-build or owner-accepted promotion. |

No new P1 product failure was established. This is not a final functional, presentation or device gate pass. Main Overview/Look Into/previews/share/Library remain source/seam attribution or carried evidence where unchanged; this turn supplies no new complete physical Main integration chain. CP06-INFO-LEGACY-01 remains Android's proposed deferral. Historical suite failures and server pending items retain their existing dispositions; this turn neither renames them nor schedules unrelated work.

## Fixture corrections and raw failures

The small CP06 fixture initially lacks the production phone marker, overlay ancestors and viewport-fit metadata, and has an inline 100% height. Its Back lands under the status bar and its Save under the keyboard. Input guards refuse those taps. `raw-header-under-statusbar`, `raw-hub-save-under-keyboard` and `raw-host-geometry.json` preserve these results.

`host-scaffold.js` adds the source-shaped phone/overlay ancestors and viewport metadata and removes the fixture height override/debug bar; it changes no product CSS. The corrected component runs support the scoped results above. Reparenting later conflicts with React at a placeholder recipe destination; that blank-root attempt remains in `physical-recipe-corrected.txt` and is not called a product failure or a pass. A separate full-app fixture was then built. Its first missing-dataset failure and first missing-export setup failure are also retained. The existing synthetic dataset is published compressed with provenance, not substituted for a current contract fixture.

`physical-information-resume.txt`, `physical-carries-resume.txt` and `physical-attention.txt` record completed scoped runs. `physical-full-reader-resume.txt` ends at the foreground guard, before the next input. No failed attempt is included as a pass.

## Builds, verification and preservation

Independent tests: `node --test tests/contracts/verseCommandPanel.cp0607-final.test.mjs tests/contracts/verseCommandPanel.cp0607.test.mjs` **58/58**. Mobile build gates: isolation **17**, operation declarations **18/18**, freeze **9813/9813**; Vite and Xcode succeeded. Ordinary private-data-plane scan: **67 text assets, zero forbidden findings**. See `focused-tests.txt` and `build-verification.json`. Android's 118/118 and six browser journeys are supplied, not rerun. Server PW98/98 and RI80/80, negative baselines 95/98 and 78/80 are supplied D/I attributions from #951, not this review's tests. No production access, database action or migration.

| Artifact | ZIP SHA256 | State |
| --- | --- | --- |
| Ordinary ac94b2eb | `3cb500894ef64bcf12c25d0af3669c17cd29947a89f3dba2768ac7d344840d49` | Built, 152 packaged assets, fixture markers absent; **not installed** |
| Component fixture | `e75fab7c250c7d02f7fe81e7bc6947629ea737ee004870daa92a5d0e0fd4920f` | Installed first; 105/106 readback matches, one known fixture extensionless AASA URL serves SPA fallback; never an ordinary artifact |
| Full-app fixture | `777ae09abcdf0195cc12873fcdad5eecfb1acaaadf1ae12a4a13c8d2295ee09c` | **Currently installed**, 158/158 asset readback matches |

Every build/install was preceded by an allowed `check_go`. Installs were in place with fresh preservation, no owner activity observed at those boundaries. Signer entitlement SHA `1c64f49fad4e0126a1d006d2a98019434d3640a9d7e615c5e817008a71adb6e0` matches the preceding ordinary build. Before the first fixture install, real account 28, `/me` 200, three drafts, three failed actions, zero mutations, push and durable recovery were checked. Before the full-app fixture install, a fresh read-only WebKit copy again proves all six rows and push/durable state exact: journal SHA `eaa5cfb7a44a336be376c9f0e20ee00ae96a9cd707c7409aaf6c708c43747070`. See `preservation-before.json`, `preservation-preinstall.json`, `before-fullhost-real-origin.json` and `signing-check.json`.

Real-origin account/session verification **after final ordinary restoration is pending**, because that restoration has not happened. No real save/send/report/invite/upload/role/join/social operation was used. Fixtures have separate origins and synthetic actors. Private storage copies and the system-prompt screenshot are outside Git. WDA and owned forwards were stopped; local status shows no runner/8100/9100 and lock holder null. The phone has not been returned to Feed. `ios-install-checkpoint.json` is a checkpoint, not an install-completion receipt.

## Historical a1 resume and owner action (superseded by a2)

The [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) says: “If the phone is locked or shows an OS passcode/trust prompt, stop and request that one owner prerequisite.” A system credential prompt is treated as that same boundary.

Owner: dismiss the system account prompt with **Cancel**, leave the iPhone unlocked and idle in Rora, then run:

```text
relay admin request VERSE-B6S2 2 iphone-observation imac "System account prompt dismissed; iPhone unlocked and idle in Rora; safe to finish CP-06/07 checks and restore ordinary build in place."
```

Resume only the outstanding full-app Reader/Hub/Showcase delta, then freshly inspect preservation and obtain `check_go` before restoring the already-built ordinary app in place. Confirm its assets/account/session/journal, short smoke, Feed, automation cleanup. Do not repeat the completed component paths or 58 tests unless the source changes. A final parity verdict belongs to that completion, not this checkpoint.

**MAIN UI TOUCHED: none. VERSE DIRECTION:** none newly closed this turn; observed recipe colours, nested component Back, field/scroll behavior and outcome labels remain scoped by the full-host and OS text-size gaps. No shell redesign or new native dependency.

**Skills used:** Impeccable `08d5b470`, kit SHA256SUMS **123/123** verified; SKILL/operate, adapt.native/ios, layout/typeset, harden, audit.native read as text. They changed the review by separating fixture geometry from actual host behavior, checking status-first recovery and stale states, and retaining raw failures. Artifacts: host scaffold/raw captures, comments receipts, Health captures and per-setting table. `rora-iphone` supplied the fresh-target/foreground guard that stopped input at the credential prompt and the owned-lock cleanup. No kit launcher or hooks; no native UI edit, so no craft-floor edit step.

**Implemented:** Android's input, no iMac product patch. **Independently reviewed:** source delta and scoped tests/observations above. **Installed and observed:** fixture builds only this turn; ordinary pending. **Owner accepted:** no new claim. **Unverified/blocked:** full-app delta, ordinary restoration and table gaps above.

**CONTEXT FILE:** `docs/batch6/agent-context/imac.md` at the iOS report commit published with this checkpoint; fresh-session memory and exact local artifacts are there. The iMac section of `docs/reports/verse-batch6/index.md` links this report.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/cp0607-ac94b2eb-review.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/android/cp0607-setting-proof-table.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/cp0607-ac94b2eb-evidence/
