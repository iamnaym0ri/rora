# CP09 scoped Android corrections and final server incorporation

27 October 2026. Task `android-incorporate-server`, execution `android-mvq7pnr4-1y4e1`, causation `2b85aeb6-3f40-4874-86a2-86ea22606761` (#971). **Client-progress**, as directed; not a round, candidate, combined release or owner acceptance.

Both scheduled P2 corrections are implemented and observed on the A16. The final server-source is incorporated unchanged. Resources editing at a raised normal OS text size now has physical evidence. Target measurements replace the earlier unknown with a failing universal-48dp result and two specific small-control findings; the full CP09 gate is not passed.

## Exact sources

- Client base: `02a61e7bdfe86b416e817beea5ac01bd928b51a7` (#966, server review #969).
- Fetched and merged server: `7c4e6cc45c8d5ab65874c657125518112866cdb1` (#971). Product backend tree `3fc64319ab6e34bf4200f8636c6f1e7855a2f927` and shared/contracts equal that source. No backend/contract edits authored here, no production reads or writes, migrations or deployment.
- Merge and initial fixes: `3d8a1f88ec637eb9d178ca5c0eb97ea93e09874c`.
- Report specificity correction: `4e1f5ad59`; final Setup index-origin correction and **final product**: `ed47ded9c15fed730fa28bd230f4c2d4ed40d2a3`.
- Final shared-client tree: `1ef92c7abbb9c2245243498e2f8578966d9ffaa3`. Publication adds reports/context/evidence only. Exact publication SHA is the relay source.
- Only three client product files changed: `commandPanelBlock.jsx`, `commandPanelResourcesSection.jsx`, `verse.css`. The first two retain the panel origin and its existing Back/dirty/pending guards; the stylesheet scopes keyboard bounds to Verse `reportTarget` sheets. No Main/native/layout redesign. Eleven inherited untracked paths preserved.

## Corrections and proposed register states

| Finding / canonical rows | Result | Proposed state |
|---|---|---|
| CP09-A16-REPORT-SAFEAREA-01; LG-ALL-mod-01, UX-ALL-AUD-05 | The report panel and body fit between the existing safe-top and keyboard insets. Header stays outside the scrolling form; report controls have the existing 44px minimum. At OS1.08 + IME: safe top36, header/Close top48.71, Details bottom370.04, Send bottom438.76 ≤ IME top474, outer scroll0. Native typing, internal scroll and synthetic Send observed. | source-fixed; A16 installed and observed. Independent iPhone delta pending. |
| CP09-SETUP-BACK-01; LG-ALL-SETUP-01/02, UX-ALL-SET-01/02 | Overview → Setup → Add first reference → visible Back or hardware Back returns directly to Setup, with origin row focus/scroll. A later index → About → Back returns to the index, not stale Setup. Resources edit → detail and dirty/pending guards retained. | source-fixed; A16 installed and observed. Independent review pending. |
| SR-CHANNEL-KIND-01; LG-C-recipe-01 | Consumed S2-28; existing mapper already classes `400 CHANNEL_FIELD_INVALID {field,allowed,error}` as `refused_invalid`, preserves the reason, keeps input and does not resend. Declared kind/policy options/defaults match the server vocabulary. Native fixture sends one allowed-value request and renders the forced refusal. No new client contract or frozen body. | client-consumed and fixture/device-checked; server source-fixed state carried, not dependency-live. |
| CP09-TEXTSCALE-01; LG-ALL-res-01/03, UX-ALL-resources-01/03 | Full-host Resources detail → edit at OS1.08, Title typed above IME, Save bottom443.86 ≤474, one PATCH, fresh detail GET/reopen with changed title. | This named UNVERIFIED clause becomes scoped PASS P/F. Full gate remains partial. |
| CP09-A16-TARGETS-01 (new P2 under CP09-TEXTSCALE-01; UX-ALL-RCPT-01, UX-C-recipe-01) | Command Panel search input42.58px; Hub Create channel room selector38px. Other sampled controls include accepted44px circles/rows. No all-target48dp pass. | reproduced; proposed deferral to coordinator for candidate bundling. No shell redesign or global control-size change in this scoped turn. |

## Per-setting proof delta

S = source, F = isolated fixture, D/I = supplied disposable/integration proof in the existing family tables, P = installed A16 native input plus capture. P/F writes are in-memory only. No new installed-backend persistence or authorization claim. Unchanged links retain the CP04/05/0607 tables at base02a61e7b and final server7c4e6cc4; this table adds only the named links.

| Setting / ID | Declaration → tier/capability | Destination → request | Server authorization → persistence | Fresh read → accurate receipt | Back/re-entry |
|---|---|---|---|---|---|
| Add first reference / CP09-SETUP-BACK-01, LG-ALL-SETUP-01/02 | S: Reader first-run task; S/F: canonical-owner Setup and existing resource-create authority | P/F: Overview count → Setup → resource link editor. This proof performs no creation request. | Unchanged S/D/I resource chain in `cp05-setting-proof-table.md`; navigation itself writes nothing | No new saved-value claim; Setup summary remains 2 complete,3 remaining,1 unknown. S/F empty editor and no new mutation | P: visible Back and hardware Back → Setup; row `add-first-reference` focused; final unrelated index navigation clears origin. `setup-return`, `setup-hardware-return`, `setup-final-back`, `setup-final-index-clear` |
| Member Verse report / CP09-A16-REPORT-SAFEAREA-01, LG-ALL-mod-01, LG-ALL-AUD-03 | S/F: member `reader:report-archive` and unchanged report capability | P/F: actual Reader member panel → reportTarget; native Details/scroll/Send; one POST `/verses/990884/moderation/reports` | Unchanged source and supplied Governance proof from CP04 table; fixture confirms request/result only, not DB authorization/persistence | P/F: successful response renders “Your report has been sent to the verse moderators.” New queue reload not exercised | P: Close/header remain within safe area; existing close handler unchanged. Normal Close was exercised on first build. Final sheet result in `report-final-result`; final Close tap not separately claimed |
| Resource title / LG-ALL-res-03, UX-ALL-resources-03, CP09-TEXTSCALE-01 | S/F: ordinary library item, owner canManage | P/F: full-host Resources → Source Link → Edit; one PATCH `/resources/res-link` at OS1.08 | Existing CP05 S/D/I chain unchanged; in-memory fixture mutation only | P/F: fresh GET and reopen shows `Source Link CP09 raised`; truthful saved receipt. `resource-larger-saved/reopen` | P: detail → library → fresh detail. Save above open keyboard in `resource-larger-save-keyboard`. Observed on3d8a1f88; resource product file identical at finaled47ded9 |
| Channel create field refusal / SR-CHANNEL-KIND-01, LG-C-recipe-01 | S/F: owner create declaration; kind text/announcements/rules/media, read/write members/mod/owner, posting free/announcements | P/F: full-host Stage create page; one POST with text/members/members/free; fixture forces exact S2-28 400 shape | S at finalserver; supplied D PW G23 104/104, not rerun. Refused synthetic request creates no fixture row | P/F: “NOT SAVED. INVALID KIND: EXPECTED ONE OF …”; draft retained, no resend. `channel-field-refusal` | Existing guards unchanged; new refusal-specific Back not claimed. No real channel or account action |

The channel error is displayed by the existing form's field-result machinery (beside the edited Name, with the kind reason in full). No claim of a new field-specific placement adapter. The code fields/vocabulary and result classification are verified; server mutation protection is supplied evidence.

## Verification and retained failures

| Code | Evidence | Result |
|---|---|---|
| C/I | `tests/contracts/verseCommandPanel.cp09-fixes.test.mjs` | 11/11. Origin capture/consumption, index exclusion, detail Back, busy/dirty guard, S2-28 classification and four declared vocabularies. |
| I | Same tests on base02a61e7b via `CP_TEST_SOURCE_REF` | 9 pass /2 fail; retained `negative.txt`, establishes missing origin/exit behaviour. |
| I | CP05 tests + new tests | 71/71, `tests-focused.txt`. Prior unchanged family checks carried, not re-run wholesale. |
| C/I | Final ordinary build gate | Isolation17, operations18/18, **freeze9813/9813**, Vite, mobile artifact guard, Capacitor sync and Gradle pass; `build-final3.txt`. Freeze files unchanged. No contract request. |
| C | Changed JSX lint; legal | Lint0. Legal exactly four inherited readiness issues, activationAllowed=false. Three changed product paths have no existing release source binding; no unrelated bindings added. Merge carries both branches' existing bindings, including verseNavLF and server files. |
| P2 | Native A16 | Report keyboard safe area, Setup origin and index boundary, Resources raised-OS save/reopen, channel refusal, target inventory. `actions.jsonl`, screenshots and read-only measurements. |
| I/C | `receipt.mjs` | Exact installed hash, signer, isolated/ordinary markers, source trees, named native request counts/outcomes, fonts and preservation assertions pass. |
| D/O | Existing server proof / owner terms | D carried only. O authorizes normal-range font setting; no new owner acceptance. |

First report correction failed physically: generic selector specificity still won the panel's max-height/padding. `report-larger-keyboard.png` and `report-larger-targets.json` retain Close top−8.71. The corrected selector passes in `report-final-send-keyboard.png` and measurements. An intermediate Setup pass revealed an origin capture from the index; finaled47ded9 limits capture to the open Setup page and tests both paths. Neither failed intermediate is described as passed.

The native helper refused some hidden/covered targets (the dev-only clock/launcher can cover them). Own stale forwards were removed under the held lock; targets were freshly located again. No real-account mutation. Receipt checker first expected “Report received”; actual existing copy is “Your report has been sent to the verse moderators.” Corrected that assertion to the unchanged component copy; product was not changed for the checker.

## Normal-range text size and target inventory

Original1.0, one native Increase to1.08, one Decrease to1.0 immediately after the phone text pass. Original/raised/restored UI captures and scale files retained; final ordinary confirms1.0. This is **not OS130% or200%**. Prior in-app200 evidence unchanged; no new200 claim.

Twelve families visited: Overview, Insights, Health, Activity, Members/detail, Roles editor, Reports decision, Resources/detail/edit, Setup, About, Hub form, Reader report sheet. Full-host captures for the information pages, Resources, Hub and Reader report; member-detail/Roles/report-decision captures use the existing component fixture. The full-host Members sample is its unavailable-list state, not a populated roster certification. A failed universal-size criterion can be established from the measured full-host controls without claiming every target/platform was inventoried.

| Measurements | Result |
|---|---|
| Full-host sampled panel pages | Search input height42.58px; new CP09-A16-TARGETS-01 P2. Other controls commonly44px. |
| Hub focused Create channel | Room select38px; same P2. Other named choice controls44px; create action48px. |
| Report sheet after correction | Five controls, none below44px; four below48px (44px accepted convention). |
| Resources edit | Save/Cancel44px and fields≥44px; shell search input42.58px. Save reached above IME by internal scrolling. |
| Member detail/Roles/report decisions component fixture | None below44px; not a full-host/native accessibility certificate. |

The prior “every target≥48dp” clause is now **FAIL for the sampled app**, not UNVERIFIED, with D12's44px owner convention explicitly distinguished. Do not change accepted44px toolbar circles to48 solely to make that clause green. The two below44 controls need coordinator disposition; no permission question or new round raised. TalkBack, announcements and full tier/layout population remain unverified.

## Installed artifacts and preservation

[Receipt](cp09-fixes-evidence/android-install-receipt.json) binds final ordinary and fixture3 to finaled47ded9. Final ordinary `s2-cp09-fixes-final3.apk` SHA256 **87dc5ea33d4e893b708c352de0e23818256874c4b777e083214328deb05b66be**, installed in place 27 Oct00:18:04 local. Fixture3 SHA256 **041050a69248bb9e6dc6cc6ee9ee1f13d4823df44caa114600d7981844e1180c**. Earlier fixture1e0cfba1 is superseded; intermediate ordinary/final/fixture2 builds were not installed. Every build/install had a fresh allowed relay check.

Account30, `/profile/mr.jj`, zero drafts/actions and whole-journal hash64cd6a43… exact before/after. Sixteen local-storage hashes, session and push-cookie hashes exact. XSRF-TOKEN is absent in the final disk snapshot, as in the prior turn; do not claim all cookies equal. Signing SHA2562883ac87… unchanged. Final APK has localhost origin and no fixture markers; ordinary menu/hardware Back smoke passes. Font1.0, keyboard hidden, lock null, forwards null. No uninstall, data clearing, logout, account switch, networking change, production action or real social write.

## Limits and continuation

- Independent iPhone checks/final ios-source still required. The last context-only iMac update #974 requires its owner's XCTest passcode step; this Android task is not blocked by it and does not republish that blocker.
- CP09 remains incomplete: all prior proof inventory gaps remain unless explicitly advanced here. The table does not imply an uncoached human usability test, all9layouts×tiers coverage, all target sizes, TalkBack, all error variants, or live-server authority/persistence.
- CP06-INFO-LEGACY-01 stays deferred, preserving freeze9813. No new contract request.
- Coordinator should place CP09-A16-TARGETS-01 (42.58px input/38px selector) in the next authorized correction bundle. No P1 found.
- Next candidate must postdate the final ios-source as well as incorporated finalserver7c4e6cc4. This source is **client-progress only**. No release or batch closure; after installs the batch remains on standby for the owner's review.

**MAIN UI TOUCHED: none. VERSE DIRECTION:** D3 nested task Back, D8 safe-area/keyboard containment, D12 measured named controls. Accepted shell, schemes and layouts retained.

**Skills used:** Impeccable08d5b470, text only: operate/distill kept scope inside existing sheets/pages; layout/harden/adapt.native/android required separate header and form scroll within existing insets; clarify retained the server's refusal reason; typeset/craft-floor required actual raised-text renders. Vercel command063bee94 / rules434b7f91: focus must not be covered, native inputs remain reachable. Android-phone skill: lock, fresh target location, preserved account/data and restored setting. Validation: report before/after, Setup return, resource keyboard captures and exact receipt. No skill launcher/hooks/installers run.

CONTEXT FILE: `docs/batch6/agent-context/android.md` at this publication commit.

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-fixes.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-a16-proof-table.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-fixes-evidence/android-install-receipt.json
C:/rw/main-b4/docs/batch6/agent-context/android.md
