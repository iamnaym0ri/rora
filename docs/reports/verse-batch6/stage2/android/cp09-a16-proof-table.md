# CP-09 A16 acceptance and setting proof delta

**27 October CP-04/CP-05 numbered sweep:** [Rows 1–93 device column](cp09-settings-a16-table.md), [report](cp09-settings.md), [receipt](cp09-settings-evidence/android-install-receipt.json). A16 **69 P / 23 P½ / 1 —**; FT75 met/14 part/4 gaps, UP79 met/14 part, DB45 both/47 half/1 none, using carried independent columns. Product `b2ebe9bcfaef7941a818a50f403628941c6f1ea1` changes only pending access-request copy (LG-C-members-13 source-fixed, component4/4; native row23 unverified). Native fixture source otherwise equals prior product741bef2a. New proposed CP09-A16-STUDIO-BACK-01: Studio hardware Back returns to recipe root. Favourites row76 has no post-save runtime GET and stays partial. Freeze9813 unchanged; ordinarycdafef8a restored, account30/session/durable journal preserved, smokePASS, lock/forwardsnull. Rows94–142, release prerequisites, TalkBack, second-device and real-account writes remain unverified. No candidate or acceptance claim.

**27 October fixture-only journey delta:** fixture/build `d9383cfe29d41e6b7f28123cb97b3dcc3058ab88` on `b3c942e4`; product tree unchanged. [Report and complete setting chains](cp09-journeys.md), [receipt](cp09-journeys-evidence/android-install-receipt.json). R4 fresh reopen after Main exit/re-entry, R5 moderator decision/queue, H2 same-channel restricted read and H3 approval/withdrawal/history now pass P/F on the isolated A16. Seven tests; freeze9813; ordinary92e28825 restored/account30 preserved. Three failed harness captures are excluded from pass evidence. Second-device R5 conflict, TalkBack, real-account/deployed writes and all other gaps remain UNVERIFIED. No candidate or acceptance claim.

**27 October image-read/lifecycle delta:** product `741bef2a72ad8a29aad5e3dfd4817e2173afebf7`, on `112bb58f`, corrected FINAL server `5f938b1e` unchanged. [Report and per-setting chain](cp09-images.md), [native read/state proof](cp09-images-evidence/native-failures.json), [state guidance](cp09-images-evidence/native-states.json). CP09-A16-IMAGE-READ-01 and UX-ALL-LIFE-01 propose source-fixed with scoped A16 observations. S4's current-value/next-action clause now passes for these fixtures only; historical failures below retain their source. Unknown reads block editing, expose Retry and never assert empty; held/refused states have their own guidance. TalkBack, second-device, real-account/deployed writes and all other unobserved clauses remain UNVERIFIED. Not a candidate, whole CP09 pass or owner acceptance.

**27 October later target/fixture delta:** product `96b873335672b6da223dc8134faae49f0341d7d0`, corrected FINAL server `5f938b1e404fe4aa74aef1602b747cb0bb70eb19`. [Target correction and setting chains](cp09-targets.md), [receipt](cp09-targets-evidence/android-install-receipt.json). CP09-A16-TARGETS-01 is source-fixed with scoped A16 observations at OS1.0 and1.08 (restored1.0). H5 duplicate/unknown refusal, S3 full Showcase material journey and S5 Leave/Main/rejoin now have native fixture evidence. Image503/404 reads are observed but their current-value/next-action clause remains partial, new proposed CP09-A16-IMAGE-READ-01. Population has72 source/fixture rows plus native entry records, not72 repeated phone journeys. TalkBack, concurrent second-device, real-account/deployed writes and remaining explicit gaps stay UNVERIFIED. No complete CP09 or owner acceptance claim.

**Earlier 27 October correction delta:** final product `ed47ded9c15fed730fa28bd230f4c2d4ed40d2a3`, final server `7c4e6cc45c8d5ab65874c657125518112866cdb1`. [Correction report and per-setting chain](cp09-fixes.md), [new receipt](cp09-fixes-evidence/android-install-receipt.json). Setup Back and Reader report safe area are now scoped PASS on A16; Resources edit at OS1.08 is observed. Target measurements expose two controls below44px, CP09-A16-TARGETS-01; the universal48dp clause fails, with the accepted44px convention distinguished. Historical failures below remain attributed to their original source. Other gaps are unchanged; no complete CP09 or owner-acceptance claim.

26 October 2026 laptop / 27 October UTC. Product `c5ec369a4866483a3a44e06c0e2a4ca3f8c94ee2`, base `ac94b2ebbb88e879a5bf508e0aac6e415204a1ff`, server `2a31e55ec30759b0eb82c84332f706cba6caec33`. Three successive fixture-only commits have the same shared product tree. [Report](cp09-a16.md), [receipt](cp09-a16-evidence/android-install-receipt.json).

This supplements, rather than replaces, the CP04/05/0607 setting chains. S = source; F = controlled fixture; D = supplied disposable-database proof, not rerun here; P = native A16 input on the isolated fixture. Every new P write uses an in-memory transport. It establishes device behaviour and client requests/results, **not backend authorization, deployed persistence or production readiness**. D attributions remain in the original tables. A later read here is a fresh request to that fixture, not a database restart.

PASS means only the named acceptance clause was observed. FAIL means a reproduced product behaviour contradicts it. UNVERIFIED means the clause lacks the required observation. These were agent-scripted native tasks, not an uncoached person's usability test; no time-to-first-tap or human comprehension result is claimed. The iPhone column at source ac94b2eb remains independent, with its limits intact.

## 1. Usability acceptance, line by line

Task text/acceptance comes from server `cp09-proof-table.md` §3 at `f5d3f4cb88072199e204f69eda2385487801317f`, copied in [evidence](cp09-a16-evidence/cp09-server-proof-table.md). Evidence names below identify both PNG and JSON in `cp09-a16-evidence/` unless stated otherwise.

| Task / register IDs | Acceptance clause | Result and exact evidence |
|---|---|---|
| R1 — LG-ALL-SETUP-01/02/03; CP06-SETUP-COUNT-01 | Overview shows the true remaining count | PASS P/F: final full-host owner Overview → Setup, 3 left; `setup-fullhost` shows 2/6 complete, 3 remaining, 1 not checked. Earlier missing count was fixture owner identity, corrected in fixture3. |
| R1 | Reader applicable steps and done/to do/not checked | PASS P/F: `setup-fullhost`. |
| R1 | Next step opens its editor | PASS P/F: Add first reference → `setup-reference-editor`. |
| R1 | Back returns to Setup | **PASS P/F at ed47ded9: CP09-SETUP-BACK-01 source-fixed.** New `cp09-fixes-evidence/setup-final-back` returns to Setup with origin row focused; `setup-final-index-clear` excludes stale origin. Visible Back also observed on3d8a1f88. Historical **FAIL** at c5ec369a: `setup-reference-back` is Resources; `setup-back2` is index. |
| R2 — LG-R-recipe-02 | Name and description show current values | PASS P: actual Reading Room identity editor; `reader-identity-saved/reopen`. |
| R2 | Each operation has an accurate save result | PASS P/F success: name/description PATCH and notes PUT; result read in `reader-identity-saved`. Refusal/uncertainty distinguished separately in curator delta below. |
| R2 | Fresh open shows saved values | PASS P/F: `reader-identity-reopen`, name ends CP09; description ends Verified fixture. |
| R2 | Back returns to panel page | PASS P: native return/reopen sequence in `actions.jsonl`; dirty guard separately exercised. |
| R3 — S2-R-NOTES; LG-R-recipe-02 | Refusal identifies Note 2 | PASS P/F: `reader-note-refused`: “Note 2 was not accepted”. |
| R3 | No notes saved; draft kept | PASS P/F: exact notes refusal, unchanged fixture notes and retained typed field; receipt explicitly says no notes saved. No server write proof claimed from mock. |
| R4 — LG-R-recipe-04 | Panel opens archive's own feature operation | PASS P/F: Broadsheet search “featured” → native works operation → one POST; `reader-feature-saved`. |
| R4 | Returns to panel | PASS P: two nested Backs, `reader-feature-panel-return`. |
| R4 | Featured work visible after fresh open | **PASS scoped P/F at d9383cfe:** `cp09-journeys-evidence/r4-final-fresh-list` follows Exit Verse → Main → Enter and a new active works GET returning9002 featured; `r4-final-still-featured` offers Remove from Featured. Earlier short reopen was cached and is not fresh-read proof. |
| R5 — LG-R-mod-06; LG-C-mod-02/03 | Moderator sees reason and target together | **PASS scoped P/F at d9383cfe:** synthetic mod, actual panel operator; `cp09-journeys-evidence/r5-mod-target-reason` and `r5-mod-resolved` retain target/reason. Source/fixture actor record in actions journal; no real moderator account. |
| R5 | Decision updates queue with truthful result | **PASS scoped P/F at d9383cfe:** moderator one PATCH with note, truthful no-content-change receipt; new open queue excludes7, resolved queue includes7, detail GET retains note. `cp09-journeys-evidence/r5-mod-resolved`, `r5-open-queue-fresh`, `r5-final-resolved-queue`. |
| R5 | Second-device decision reports someone else decided | UNVERIFIED P. Existing F conflict cases carry. Launcher “Report conflict” uses an unknown/lost reply variant, not a second-device conflict, and was not used for this acceptance. |
| R6 — LG-ALL-AUD-03; LG-ALL-mod-01; LG-ALL-AUD-07 | Member report reaches destination | PASS P/F: canonical member fixture3, `reader-member-report-entry/sent`, one POST `/verses/990884/moderation/reports`, `target_type:verse`, truthful confirmed fixture receipt. No real report sent. |
| R6 | About has archive description and only member actions | PASS P/F: `reader-member-about`; four member permissions and no staff tool. |
| R7 — LG-ALL-LOG-01/02; LG-ALL-DIAG-01/02 | Authored Activity shows actor/action/time | PASS scoped P/F: `os-larger-activity`; earlier technical/Back proof carried unchanged. Not a full-host activity mutation proof. |
| R7 | Technical activity is one level down | PASS carried P/F from ac94b2eb `a16-activity-*`; source unchanged. |
| R7 | Health availability and freshness; stale never healthy | PASS P/F: `os-larger-health`, stale summary; prior details/Back proof unchanged. |
| H1 — LG-C-recipe-01; CP07-AUTOFOCUS-01 | Focused create page opens without keyboard | PASS P: Stage Forward Rail full host, native entry; Switchboard edit CSS200 focuses heading in `hub200-entry`. |
| H1 | Fields and Save reachable above open keyboard | PASS P: `hub-create-field-keyboard`, `hub-stage-create-save-keyboard`; Stage Save bottom425 ≤ keyboard boundary474. CSS200 edit field bottom465.64 ≤474, `hub200-field-keyboard`; Save visible after internal scroll in `hub200-save-keyboard`. |
| H1 | New channel listed after Save | PASS P/F: one POST `/verses/9625/rooms/1000/channels` and fresh rooms; `hub-stage-create-back2`. The earlier `hub-created` capture is a failed fixture1 route, not a pass. |
| H1 | Back returns to list | PASS P: keyboard/nested Back handled, `hub-stage-create-back2`. |
| H2 — LG-C-recipe-01; LG-C-mod-04 | Policy current value, change and saved result | PASS P/F: `hub-read-policy`, new Stage channel read policy changed members → mods, one PATCH; current words visible. |
| H2 | Restricted list reflects that same channel in words | **PASS scoped P/F at d9383cfe:** stateful fixture; one PATCH2010 changes name to general-cp09/read mod, subsequent restricted GET and native `cp09-journeys-evidence/h2-final-restricted-policy` show that exact channel and policy. Historical static capture is not this proof. |
| H3 — LG-C-members-12; CP04-GRANTS-UNAVAILABLE-01 | Waiting summary → request | **PASS scoped P/F at d9383cfe:** `cp09-journeys-evidence/h3-waiting-summary` waiting1 → `h3-pending-request` names Lamplighter/start-here/request799. |
| H3 | Approve shows grant, fresh read agrees | **PASS scoped P/F at d9383cfe:** one approval PATCH; `cp09-journeys-evidence/h3-approved-fresh-reopen` includes separate recipeState GET with approved request/active grant9000. D X0–X11 remains separate. |
| H3 | Withdraw retained as history, fresh read agrees | **PASS scoped P/F at d9383cfe:** one DELETE; fresh recipeState has no active grants and retains approved request. `cp09-journeys-evidence/h3-final-withdrawn-fresh-history`, `h3-final-summary` waiting0. Unknown read separately PASS P/F `grants-unavailable`; no withdrawal-history UI invented. |
| H4 — LG-ALL-members-06; UX-ALL-members-03 | Named member and consequence before 30-minute timeout | PASS P/F moderator: `timeout-review`, native field changed 60 →30. |
| H4 | Timeout shows, then none after ending | PASS P/F: `timeout-saved`, `timeout-ended`, fresh member requests. |
| H4 | Moderator cannot act on peer | PASS P/F: `moderator-peer`, peer has no action controls. Server enforcement remains supplied D, not proven by hiding UI. |
| H5 — LG-ALL-members-03/07; UX-ALL-members-05 | Grouped worded permissions | PASS P: `helper-permissions`, `os-larger-roles`. |
| H5 | Assigned custom role persists on fresh open | PASS P/F: `custom-role-assigned`, `custom-role-reopen`, Helper via owner confirmation. |
| H5 | Unknown or duplicate change refused in place | **PASS scoped P/F at96b873335:** `cp09-targets-evidence/duplicate-role-refused` shows one revision-bound PUT and duplicate-identity refusal at the action; `unknown-role-before/confirm/refused/state` shows one set_role request, unknown-role refusal, refreshed choices and unchanged member. The duplicate case is a role-definition refusal, not a duplicate assignment write. |
| H6 — LG-ALL-HOME-03; CP07-COMMENTS-STUCK-01 | Current value and result say what changed | PASS P/F for uncertain/not-applied branch: `comments-unconfirmed-visible`, `comments-settled`. Successful write branch carried source/F, not newly P. |
| H6 | Check current setting settles without stuck control/resend | PASS P/F: one PATCH, GET returns original false, “Your change was not applied”, control enabled. |
| S1 — LG-S-recipe-02; CP07-SHOWCASE-LINKS-01 | Wall identity opens wall editor | PASS P: Home Rail actual runtime, `showcase-statement-keyboard`. |
| S1 | Save returns to panel page | PASS P/F: one PATCH, `showcase-statement-return`. Save above IME after internal scroll: `showcase-save-keyboard`. |
| S1 | Fresh open shows statement | PASS P/F: `showcase-statement-reopen`, CP09 suffix. |
| S2 — LG-S-recipe-02 | Panel opens existing work operations | PASS P: Cabinet actual work → Manage; `showcase-featured`, `showcase-series-saved`. |
| S2 | Feature one unfeatures prior work | PASS P/F: one feature POST, fixture works8101 false/8102 true, UI featured; `showcase-featured`. Supplied D remains separate. |
| S2 | Change series, Back returns to panel | PASS P/F: one PATCH and updated Long Horizons CP09; `showcase-series-saved`, `showcase-works-panel-return`. |
| S3 — LG-S-res-12; LG-ALL-res-04 | Add material appears on Showcase shelf | **PASS P/F at96b873335:** actual Home Rail panel Add material → one link POST with scope_type:verse → fresh detail says Verse library → Back → Studio Materials shows the new title. `cp09-targets-evidence/material-final-*`; scope-filtered memory transport, no live/DB write inferred. |
| S3 | Held/pending status accurate, never Done | PASS scoped P/F: `resource-admission`, `appearance-held`; inherited recovery proof carries. Not a fresh native file upload this turn. |
| S4 — LG-ALL-design-01/02; LG-ALL-res-04 | Held/refused/failed/not-found distinct with next action | **PASS scoped P/F at741bef2a:** `cp09-images-evidence/503-*`, `404-*`, `network-*`, `unknown-*` show unavailable values, held editing, explicit Retry and fresh live values; `checking-*`, `review-*`, `refused-*` show separate status and next step; `empty-*` is a valid empty read with Choose image. 404 means unknown/unavailable, never proven empty. Historical **PARTIAL** at112bb58f (`cp09-targets-evidence/images-*`) remains: unknown values read Not set and lacked Retry. These are isolated negative reads, not real missing/held media or production outages. |
| S4 | No internal token in visible outcome | PASS scoped P/F for those two captures; not an all-path security certificate. |
| S5 — LG-S-mod-07; LG-ALL-AUD-04 | Member report reaches wall destination | PASS P/F: `showcase-member-report-sent`, one Verse9700 report POST. |
| S5 | Leave confirms once and names Verse | PASS P/F component: `leave-confirmation`, `leave-result`, single leave POST. |
| S5 | Lands on Main; persona kept for rejoin | **PASS scoped P/F:** `cp09-targets-evidence/leave4-confirm/receipt/main/library/preview/rejoined/persona-restored` traverses the actual client. One leave; Main Joined removes the Verse; Library → preview → Join → runtime enter; before/after persona identical. Join and runtime opening each POST enter, recorded separately. Supplied D proves real retention separately; no real-account leave/join. Initial `<time>` and missing-catalog fixture failures retained. |

## 2. New physical links in the setting chains

All rows retain **S declaration → S/F tier/capability → S/F destination → F request → D/I authorization → D persistence → F fresh read → F receipt → S/F Back** from their existing CP04/05/0607 table. This column adds only the specific P links observed here; it does not convert D into installed backend proof.

| Settings / register IDs | Newly observed P links | Remaining links |
|---|---|---|
| Curator profile/favourites — CP07-IOS-CURATOR-01; LG-R-recipe-03; S2-R-FAV | Destination → two exact requests → per-operation refusal/uncertainty → retained draft. `curator-mixed-outcome` | No success/write persistence claimed; iPhone successor recheck pending. |
| Hub create/edit — CP07-IOS-HUB-SCROLL-01; CP0607-A16-HARNESS-01; LG-C-recipe-01 | Heading/no-auto-IME → native edit → Save above IME → PATCH/create POST → fresh rooms → receipt → Back list | Four built-in tiers/custom role combinations and every field not repeated. |
| Member timeout/end/role — LG-ALL-members-06/07 | Tier/person/consequence → request → fresh member → truthful result → re-entry (`timeout-*`, `custom-role-*`) | Edited note, built-in assignment, history older page, other assignment branches remain; exact unknown/duplicate refusal gap closed in the later target turn below. |
| Standalone report resolve — LG-C-mod-03; LG-R-mod-06 | Target/reason → note/confirmation → request → fresh resolved queue | Moderator proof added at d9383cfe in cp09-journeys; concurrent second-device proof remains UNVERIFIED. |
| Member Verse report — LG-ALL-AUD-03; LG-ALL-mod-01; LG-S-mod-07 | Actual Reader and Showcase member entry → native form → POST → confirmed fixture receipt | No phone-to-DB or real queue mutation. Reader safe-area failure corrected and observed at ed47ded9 below; independent iPhone check pending. |
| Link title / attach / detach / archive / restore — LG-ALL-res-03/05/06/08 | `resource-link-created`, `resource-edit-saved`, `resource-attached/detached/archived/restored`: requests, refreshed detail and receipt; Back list | Description-specific write, visibility, purge, report-resource and full shelf return anchor retain original gaps. |
| Pack preview/default import — LG-ALL-res-10 | `pack-imported`: preview → default import → receipt | Alternate modes not tested; mock summary says2 while items[] empty, so actual shelf population NOT proven. |
| Add-on connect/pause/resume — LG-ALL-SVC-01 | `addon-connected`, `addon-pause-settled`, `addon-resumed` | `addon-paused` is only confirmation. Detach and full-host target-size proof remain. |
| Archive/Restore Verse — LG-ALL-LIFE-01 | Named confirmation → request → archived list → Restore → active; `verse-archived/restored` | Full Main integration and live dependencies unchanged/unverified. |
| Leave — LG-ALL-AUD-04 | Named confirmation/retention explanation → one POST → action receipt | Full Main landing and persona restoration now have later P/F evidence in `leave4-*`; D remains separately attributed. |
| Appearance admission — LG-ALL-design-01/02; CP05-PENDING-ADMISSION-CLIENT-01 | Held/refused/admission categories rendered in actual pages | File picker/upload, search, position change and every state not newly physically tested. |

## 3. Normal-range OS text-size pass

Original A16 font scale **1.0**, slider description2. Two native Increase commands were issued, but the effective observed scale was **1.08**, slider3: **one normal-range step**. Do not report two effective steps or 130%. The page pass used1.08; one Decrease restored1.0 immediately afterwards, verified by screenshot/UI and `font-restored-scale.txt`, then `font-final-scale.txt` after ordinary restoration. No other setting changed. Owner directive146 authorizes this range. Extreme OS sizes were not used; **CSS200 Hub** above is separate.

| Requested page family | Evidence at1.08 | Finding/limit |
|---|---|---|
| Overview | `os-larger-overview` | Visible labels/values, no horizontal overflow. |
| Insights | `os-larger-insights` | Same, scoped Reader serializer fixture. |
| Health | `os-larger-health` | Stale summary still legible. |
| Activity | `os-larger-activity` | Authored rows visible. |
| Members roster → detail | `os-larger-members`, `os-larger-member-detail` | Named member visible. |
| Roles editor | `os-larger-roles` | Long role/permission content scrolls internally. |
| Reports decision | `os-larger-report-detail/decision/keyboard` | Detail, note and action accessible; resolved after confirmation. |
| Resources detail **and edit** | Original `os-larger-resource-detail`; new `cp09-fixes-evidence/resource-larger-edit-keyboard/save-keyboard/saved/reopen` | **PASS P/F for the named edit clause:** OS1.08, title input, Save bottom443.86 ≤ IME474, one PATCH, fresh GET/reopen with saved title. Observed on3d8a1f88; Resources product file equal at finaled47ded9. Description/visibility and every error state not inferred. |
| Setup | `os-larger-setup` | Counts/steps legible in component fixture; full-host count later verified at1.0. |
| About | `os-larger-about` | Public/member information visible. |
| Hub focused form | `os-larger-hub-form` | Heading/target accessible; full keyboard Save proof additionally at CSS200/OS1.0. |
| Reader report sheet vs keyboard | Historical `os-larger-reader-report-keyboard`; new `cp09-fixes-evidence/report-final-keyboard/send-keyboard/result` | **PASS P/F at ed47ded9, OS1.08:** Close top48.71 ≥ safeTop36; Details bottom370.04 and Send438.76 ≤ IME474; outer0; one synthetic report POST with truthful receipt. Original **FAIL** retained at c5ec369a and intermediate3d8a1f88. |

Text-scale acceptance after the27Oct delta: (1) the named report clipping and Resources edit gaps are **scoped PASS P/F** at OS1.08; original failures remain in raw evidence; (2) Save/errors reachable — scoped PASS for observed report/Hub/Resources controls, not every page's failure branch; (3) document scroll0 and report sheet contained at finaled47ded9; (4) every target ≥48dp — **FAIL in the measured sample**, not UNVERIFIED. D12 explicitly accepts44px controls; do not silently redefine that convention. Full-host search input42.58px and Hub room selector38px also fall below44, new **CP09-A16-TARGETS-01 P2 reproduced**, proposed coordinator scheduling. Detailed sample and limits in `cp09-fixes.md`; component-only measurements do not certify every host/tier; (5) screen-reader order and toggle announcements — **UNVERIFIED**, TalkBack was not enabled. The full text-scale/usability gate remains incomplete. Original1.0 restored after the new1.08 pass, then confirmed on ordinary APK87dc5ea3.

## 4. Remaining physical inventory / dispositions

The original CP04/05 P cells remain authoritative wherever not explicitly advanced above. CP04 still lacks edited timeout **note**, permission-toggle write, built-in-role assignment, member history older page, other role/assignment branches, full member-report target paths, Reader/Showcase invites and full-host invite Back, access approve/decline/withdraw, report status pagination/review/escalate/dismiss and second-device conflict. Prior action-only remove/restore and role-refusal proofs carry unchanged.

CP05 still lacks the complete filter/search/type/visibility matrix, full member shelf permissions, all text/file/PDF additions and recovery branches on this source, visibility narrowing, managed-asset denial through each surface, purge/report-resource, alternate pack modes and real imported shelf contents, complete reference journeys and remaining material variants (the full-host link-material journey now passed), image search/position/picker and all admission states, Design Studio legacy/V1/V2 physical round-trips, add-on detach, and other lifecycle variants; the full-host Leave/Main/rejoin client journey now passed in memory fixtures. Existing P passes are not erased; unobserved links are not inferred from shared components.

CP0607 retains its exact iOS72-row evidence at ac94b2eb and source/fixture/DB chains. Missing full Main Overview/Look Into/preview/share/Library chains, all-layout/actor write coverage and owner usability acceptance remain open. The later turn adds a72-row source/fixture population inventory and native entries; it does not infer every setting from those entries. Final server-source7c4e6cc4 is incorporated; final candidate still awaits final ios-source and independent delta checks. Freeze-changing legacy info delegation stays deferred; no extra contract request.

Propose CP09-PHONE-01/CP09-TEXTSCALE-01 partial installed evidence only; CP09 and M35–M37 stay incomplete. **CP09-SETUP-BACK-01** (LG-ALL-SETUP-01/02; UX-ALL-SET-01/02) and **CP09-A16-REPORT-SAFEAREA-01** (LG-ALL-mod-01; UX-ALL-AUD-05) advance from reproduced to source-fixed with A16 installed observations; independent review remains. New **CP09-A16-TARGETS-01** is reproduced and proposed for coordinator scheduling. No owner action requested by this Android turn; no `blocked` handoff.

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-a16-proof-table.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-a16-evidence/
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-fixes.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-fixes-evidence/

## 5. Later target and fixture evidence (27 October)

`cp09-targets.md` is the exact per-setting delta and source map. Native layout records confirm Ink Archive/Reading Room/Broadsheet, Switchboard/Stage Forward Rail/Community Map, Home Rail/Cabinet/Promenade. The population inventory crosses nine layout names with eight populations using the actual actor/command/section resolvers. Canonical custom-role metadata and legacy read projection resolve equally. Native population evidence is a coverage inventory: it does not replace the full write/error/return chains.

All eleven top-level pages plus index were visited in each recipe atOS1.0/1.08. Twenty-seven shared nested editor/sheet cases were measured at each size. Three additional undersized target types found during the first pass (Health disclosure, resource link and checkbox label) were corrected in the same CSS-only chunk; raw failing captures remain. The later63 raised-size and27 default nested captures pass the accepted44px minimum. Main integration captures are excluded from the Verse target pass. Everytarget48dp remains FAIL; TalkBack remains UNVERIFIED. Originalfont1.0 restored immediately after the raised-size pass.

CP09-A16-TARGETS-01 proposes source-fixed with scoped installed A16 observations, not independent review. CP09-A16-IMAGE-READ-01 proposes reproduced P2 under LG-ALL-design-01/02 and UX-ALL-STATE-01, for coordinator placement: read errors should not assert Not set, and next actions need clarification. The existing Leave confirmation names the Verse but still says Yes, do it; UX-ALL-LIFE-01 worded action-copy requirement is not claimed closed. No frozen-body change in this CSS chunk. All earlier unmodified evidence and explicit gaps carry. Corrected server5f938b1e is incorporated unchanged; final candidate still waits for finalios-source.

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-targets.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-targets-evidence/android-install-receipt.json


## 6. Latest scoped disposition — 27 October image/lifecycle chunk

The preceding target-chunk disposition is historical at112bb58f. At741bef2a, CP09-A16-IMAGE-READ-01 and UX-ALL-LIFE-01 propose **source-fixed**, with A16 fixture observations separate from independent review or owner acceptance. S4's named state/next-action clause is scoped PASS: unavailable + Retry + editor hold, valid empty + Choose image, checking/human review + return for status, refusal + choose another. Leave/Archive confirmations name the Verse; Cancel writes nothing. [Per-setting chain](cp09-images.md) and [36-capture receipt](cp09-images-evidence/android-install-receipt.json). Source/fixture authority and persistence links from CP05 remain carried; this delta makes no write claim. All unobserved clauses and historical failures above remain, with their original source attribution.
