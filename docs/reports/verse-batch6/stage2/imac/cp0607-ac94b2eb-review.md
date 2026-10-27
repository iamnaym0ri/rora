# CP-06/07 iPhone review — ac94b2eb

**Verdict: changes required on `ac94b2ebbb88e879a5bf508e0aac6e415204a1ff`.** The requested iPhone delta pass is complete. Two P2 shared-client findings ride in the release candidate: curator refusal categorization and the initial scroll position of a long Hub form. Neither requires an iOS native change. The ordinary build is restored in place; the final receipt below records installed assets and account preservation. This is a development review, not a release or owner acceptance.

27 October 2026 UTC. Task `imac-adapt-round`, execution `imac-mvq1citc-31w0e`, input #955 (`2397d39a-a59e-4035-b109-59da2d962101`). Direct retry follows checkpoints a1/#959 and a2/#961. Both system prerequisites are resolved: the owner authorized XCTest after asking to bring up the prompt. No credential was requested in chat or entered by the agent. Current work resumes the missing native checks; completed a1 tests and observations were not repeated.

## Sources and proof boundaries

| Input | Exact identity |
| --- | --- |
| Client reviewed, fetched from origin | `ac94b2ebbb88e879a5bf508e0aac6e415204a1ff`, `android/verse-b6-s2` |
| Previous client pass / delta base | `755fc0508d7913c6d3e18ad94a4e54aab6281685`, iMac #950 |
| Shared client tree | `c13ccc3e796d4eba808e42949b8851a4fe4ab1ce` |
| iOS native tree, equal in client and iOS branch | `3c19c1672ae73f92c270ef583e5d9100c39490c8` |
| Server contract binding | `2a31e55ec30759b0eb82c84332f706cba6caec33`, S2-27/#951 |
| Report branch parent for this completion | `2ead1444bb11b9d3e5a79d80d7bddf80cb734e7d`, `ios/verse-b6-s2` |

All five input hashes match. Independent reading covers 23 changed client files and their consumers (`delta.patch.gz`). No product/native/shared-client/backend source was authored. `activationAllowed=false` and the native outer-scroll hold remain unchanged. No freeze regeneration, Main change, production access, migration, deploy, account switch or phone setting change.

**P2** is installed native input/rendering, **I** is fixture setup/Inspector/simulation, **C** is source, **D** is explicitly supplied server disposable-DB evidence, **O** is owner permission or acceptance. P2 is an evidence code, distinct from severity P2. All writes here used isolated synthetic actors. No fixture result claims production persistence. No new O acceptance.

The component fixture proves individual information/carry paths. Its corrected scaffold supplies omitted production-shaped wrappers/phone marker, not a new product layout. The full-app fixture uses the actual entry, runtime, native hooks and recipe editors with the existing CP00 synthetic dataset. Hub's old fixture lacked operational controls, so its isolated enter response was supplied the **exact current compiled `manifest.runtime.commandPanel`** from `tests/fixtures/verse-cp0607-payloads.json` at the client commit (SHA `894132c2ba4eb38194f6394281e4ba483f1cee38e1445a9ce2be8f38ca119904`). This is an I contract-fixture correction, not a product edit or a real server read. The memory adapter permits only scoped synthetic requests and retains deny-by-default behavior. See `retry3-contract-provenance.json` and `retry3-hub-adapter.js`.

## Installed delta observations

All filenames below resolve in [the evidence folder](cp0607-ac94b2eb-evidence/). Native taps reread the screen, target, hit region and foreground app. Setup navigation and injected responses are I; screenshots/gestures/native keyboard are P2.

| Requirement / register IDs | Observation and limit | Evidence names |
| --- | --- | --- |
| CP05-IOS-01; LG-ALL-res-01; UX-ALL-resources-01/02 | Native page 2 → item 61 “Beyond fifty”; quiet first-page/cursor-50 refresh retains detail; native Back shows item 61. | `resource-page2-detail-before-refresh`, `resource-page2-detail-after-refresh`, `resource-page2-return`, receipts |
| CP05-IOS-02; UX-ALL-RCPT-01; UX-ALL-resources-03 | Check saved upload → Open → Back → Continue draft. Draft remains and old “Remove it here” receipt is absent. | `stored-upload-old-notice`, `stored-draft-no-old-notice`, receipts |
| CP07-COMMENTS-STUCK-01; LG-ALL-HOME-03; UX-ALL-HOME-03; LG-ALL-recipe-05 | One PATCH → uncertain → Check reads different false value → not-applied receipt, toggle enabled, journal empty, no resend. Real Main comment projection unobserved. | `comments-uncertain`, `comments-not-applied`, receipts |
| LG-ALL-HOME-01/02; LG-C-HOME-03 | All three Overviews. Owner/mod attention opens Reports and returns; Hub attention opens access. Member/visitor/no-analytics variants issue no analytics read. Empty queue navigation only. | `*-overview`, `overview-tier-*`, `attention-*` |
| LG-ALL-INS-01; LG-R/C-ANA-01; UX-ALL-INS-01 | All three recipe serializer projections, denied and unavailable screens. History/window/breakdown controls unobserved. | `*-insights`, `insights-denied`, `insights-unavailable` |
| LG-ALL-DIAG-01/02; UX-ALL-DIAG-01 | Stale, fine and outage keep availability/freshness separate; stale never reads healthy. Native technical destination. No live worker diagnosis. | `health-stale`, `health-fine`, `health-outage`, `health-technical` |
| CP06-LOG-TITLE-01; LG-ALL-LOG-01/02; UX-ALL-LOGS-01/02 | Authored actor/action/target/time; system events in technical view; native technical → Back; empty state. | `activity-authored`, `activity-technical`, `activity-return`, `activity-empty` |
| CP06-SETUP-COUNT-01/LABELS-01; LG-ALL-SETUP-01/01m/02/03 | All three Overview → Setup → Back. Remaining/unknown/complete distinct; old unknown total is not complete; missing command has truthful direction. Individual shortcut write chains remain gaps. | `*-setup`, `*-setup-return`, `setup-old-contract`, `setup-no-command` |
| CP06-INFO-ROUTE-01; LG-ALL-TERM-04; LG-ALL-AUD-02/07 | Visitor About for all recipes with no privileged reads; long About CSS200 without horizontal overflow. | `*-visitor-about`, `about-long-200` |
| LG-R-recipe-02; S2-R-NOTES | Actual Reader editor: native name/note text → config422 + notes422. Separate “not saved” outcomes, both edits retained. Cancel displays correct dirty guard; discard synthetic edits returns real panel. Name field bottom298.94 ≤ keyboard viewport508, outer0. No success/partial installed claim. | `full-reader-identity-*`, `retry3-full-reader.txt`, `retry3-full-reader-resume.txt` |
| LG-R-recipe-03; S2-R-FAV | Actual curator: native name text → profile422 + companion favourites503. Draft retained; dirty guard/close returns panel. Field bottom277.5 ≤508, outer0. Categorization finding below; no image/bio/favourite-selection write claim. | `full-reader-curator-*`, receipts, `retry3-full-hub.txt` |
| LG-C-recipe-01; UX-C-recipe-01; CP07-AUTOFOCUS-01 | Actual full host CSS200 list → #general focused task, no auto keyboard. Native focus/type; field bottom297.75 ≤508, outer0. Internal scroll makes Save accessible above still-open keyboard; one PATCH then fresh rooms includes generalIOS; Back saved list, then native edge Back to index. Initial heading clipping is a finding below. | `full-hub-*`, `retry3-hub-contract-base64.txt`, saved receipts |
| LG-S-recipe-01/02; CP07-SHOWCASE-LINKS-01 | Real statement editor: native text →422, editable draft, no uncertain retry; close returns panel. New-work entry has no keyboard and close returns panel. Series frame says Back to Command Panel and returns. Works → detail → Manage work → existing editor → close → detail → Works → edge Back → panel. No work publish/edit/feature mutation. | `full-showcase-statement-*`, `full-showcase-new-work*`, `full-showcase-series*`, `full-showcase-work*` |
| LG-S-res-12; LG-S-recipe-02 | Add material opens existing Resources/Add link form; nested Back returns shelf. CP05 write proofs carry, not repeated. | `full-showcase-add-material*`, `retry3-pre-ordinary-corrected.txt` |
| CP07-PANEL-BACK-LABEL-01 | Actual Reader settled-editor return; Showcase Series/Works frame says Back to Command Panel. Composer/detail generic Back intentionally handles the nested close first; no false label failure. Other layout roots carry source equality, not new phone coverage. | Reader/Showcase captures above |

The component Hub CSS100/200 and room-name fixture passes carry from a1. The full-app Hub run closes the **iPhone host** uncertainty; it cannot close `CP0607-A16-HARNESS-01`. The focused field and Save were each visible above the keyboard at different scroll positions; this is **not simultaneous visibility**. CSS200 is not OS Dynamic Type. The owner has now authorized normal-range OS testing for the scheduled CP09 turn; the phone's setting stayed unchanged here.

## Findings and proposed register states

| Finding | Severity/state proposal | Exact issue and next action |
| --- | --- | --- |
| **CP07-IOS-CURATOR-01**, LG-R-recipe-03 / S2-R-FAV | **P2 reproduced; candidate batch** | Full-app ZIP777ae09a: profile PATCH422 is a definite refusal; companion favourites PUT503 is uncertain. UI combines both as “Neither change could be confirmed. Your edits are kept.” Expected per-operation categories and the actionable refusal reason. `useReaderRuntime.js:1127–1178` reduces both settlements to fulfilled booleans. Draft is preserved and no false saved is shown. Android should distinguish refusals from uncertain outcomes without widening the editor work. `retry3-findings.json`, `full-reader-curator-refused*`. |
| **CP07-IOS-HUB-SCROLL-01**, LG-C-recipe-01 / UX-C-recipe-01 | **P2 reproduced; candidate batch** | Actual Hub form at CSS200 opens with Edit channel, current target and Channel name label above the clipped viewport. The first visible content is the existing name input. Expected task heading/current target visible on entry, list position preserved only for return. `commandPanelBlock.jsx:543–561` centers the entire oversized form before focusing it; `CommandTaskPage.jsx:10` focuses its heading with preventScroll. This source-supported cause replaces the initial hypothesis of a retained list offset. Android should scope entry scroll to the task heading. Keyboard and subsequent Save/Back pass. `full-hub-form-200.png/json`. |
| **CP0607-LEGAL-EOL-01** (alias CP0607-IOS-BUILD-01) | **P2 reproduced**, canonical server #958 | Git LF `verseNav.jsx` fails legal binding, which matches CRLF. Build snapshot was serialized to exactly those bound CRLF bytes; normalized content equals Git. No tracked source/binding/guard change. Android reconciles this for the candidate. Original failure and hash evidence retained. |
| CP0607-IOS-PROOF-01 | **P2 evidence gap; narrowed, still open** | Actual host/editor/keyboard/Back observations above now exist. The per-setting table still names unobserved write-success/partial, exact-field, setup-shortcut, tier, Main projection and OS-scale links. Do not mark the whole family or CP09 complete. |
| CP05-IOS-01/02; CP07-COMMENTS-STUCK-01 | **Propose reviewed / installed for named fixture links** | Corrections observed on exact client. No whole-setting, server-live or owner-accepted promotion. |
| CP0607-IOS-PROMPT-01 / AUTOMATION-01 | **Owner prerequisites resolved** | Historical a1 account prompt and a2 XCTest passcode prompt resolved; native review resumed. No product defect or current blocker. |

No new P1 was established. P2/P3 findings ride in the release candidate per the coordinator. Server #958's CP0607-TABLE-01, SR-CHANNEL-KIND-01 and supplied G23 proofs retain their own attribution. CP06-INFO-LEGACY-01 remains the scheduled deferral. Cumulative server-source review after ca65 is outside this dispatch. No unrelated flaky/baseline suite was rerun or renamed PASS.

The [per-setting table](../android/cp0607-setting-proof-table.md) has **72 iOS rows** (49 settings, 18 setup mappings, five carries). **All 587 original Android data cells are exact**, including their limits; all table headers/separators also remain exact except the added iOS column. Fifteen iOS cells advance this retry. See `proof-table-integrity-final.json`. CP09 assembles these scoped links; it must not infer coverage from a green build. Main Overview/Look Into/previews/share/Library remain source/seam or carried evidence; no new complete physical Main chain is claimed.

## Builds, installation and preservation

Independent a1 tests: focused CP0607 contracts **58/58**. Mobile gates **17 isolation**, **18/18 operations**, **9813/9813 freeze**; Vite and Xcode pass. Ordinary guard **67 text assets, zero forbidden findings**. This retry reuses that artifact; no app rebuild or suite repetition. Android's 118/118 and browser journeys, server PW98/98 and RI80/80 (negative baselines95/98 and78/80) remain supplied evidence. G23 is also supplied, not rerun.

| Artifact | ZIP SHA256 | Disposition |
| --- | --- | --- |
| Ordinary ac94b2eb | `3cb500894ef64bcf12c25d0af3669c17cd29947a89f3dba2768ac7d344840d49` | Final ordinary app, restored once in place this retry; exact readback/preservation in final receipt |
| Component fixture | `e75fab7c250c7d02f7fe81e7bc6947629ea737ee004870daa92a5d0e0fd4920f` | Retired;105/106 asset readback, known extensionless AASA SPA fallback retained as a limit |
| Full-app fixture | `777ae09abcdf0195cc12873fcdad5eecfb1acaaadf1ae12a4a13c8d2295ee09c` | Retired by ordinary restoration;158/158 asset readback; isolated origin only |

Before retry mutations, remotes, board through #961, actual installed fixture URL and real-origin app storage were inspected. No uncertain installation was repeated. Before ordinary restoration: fresh own-fixture safe stopping point, Rora foreground, keyboard closed, no owner activity observed; read-only WebKit copy proves account28, **3 drafts +3 failed actions,0 mutations**, entire journal SHA `eaa5cfb7a44a336be376c9f0e20ee00ae96a9cd707c7409aaf6c708c43747070`, push and durable state exact. Ordinary ZIP,152 packaged hashes and signature were checked. Signer entitlement hash `1c64f49fad4e0126a1d006d2a98019434d3640a9d7e615c5e817008a71adb6e0` matches the preceding ordinary app.

Both required `check_go(ios-build)` and `check_go(ios-install)` allowed reuse/restoration with the verified state. Install receipt URL is `318F4382-C5F2-42E7-A8A2-98DA5CFE1190/ordinary.app`. See [final receipt](cp0607-ac94b2eb-evidence/ios-install-receipt.json), `ordinary-preinstall-preservation.json`, `ordinary-installed-assets.json` and `preservation-final.json`. Final readback is **152/152**, fixture markers absent, ordinary origin correct. `/me` returns200 for account28; all six rows, whole journal, push and durable state match before installation. Final screen is Feed, keyboard closed, no dialogs. WDA runner33834 and owned forwards33832/33833 stopped; status shows no runner/ports and holder null. Real screenshots/storage copies stay private outside Git. No real save/send/report/invite/upload/role/join/social test action occurred.

## Raw attempts and skills

Raw failures remain evidence, not renamed passes: omitted component wrappers/viewport and the later scaffold React-reparenting failure; full-host fixture missing dataset/export; old CP00 operational controls absent; oversized Inspector JSON setup timeouts (state inspected before bounded base64 continuation); Reader test's premature return assertion stopped at the correct dirty guard; Showcase test expected panel-specific Back inside a composer although source intentionally uses generic nested Back; material test expected “Add a link” although the form is “Add link”. The corrected runs are separately named. None is a product PASS for the failed attempt. Earlier a1/a2 checkpoint receipts/screens remain; historical reports are retrievable at d09a1794/2ead1444.

**Skills used:** Impeccable **08d5b470**, kit **123/123 SHA256SUMS**, SKILL/operate, adapt.native/ios, layout/typeset, harden and audit.native read as text only. Adapt/audit required actual host keyboard/edge evidence after the component scaffold; layout/typeset exposed the CSS200 entry-scroll defect; harden separated refusal/uncertain outcomes and kept preservation checks status-first. Artifacts: `full-hub-*`, `full-reader-curator-refused*`, native event log and final receipt. The rora-iphone skill supplied own-device lock, fresh-target native input, prompt stop and cleanup. No launcher/hooks or native UI edit, so no craft-floor edit step was needed.

**MAIN UI TOUCHED: none. VERSE DIRECTION:** D3 nested Back/edge and D8 keyboard/internal scrolling advance through actual host captures; recipe schemes, accepted shell and 44pt frame targets observed unchanged. Nine layout identities/Design Studio carry unchanged-source evidence; no new all-layout or owner-acceptance claim.

**Next:** Android batches the two P2 findings and canonical legal binding fix in the release candidate. Coordinator records proposed states and retains table gaps/Android host/normal-range OS tasks in CP09. No batch closure. CONTEXT FILE: `docs/batch6/agent-context/imac.md` at this report's publication commit.
