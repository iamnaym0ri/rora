# CP09 Android target correction and remaining fixture tasks

27 October 2026. `android-continue`, execution `android-mvq8vxov-oqv4g`, input #984. This is **client-progress**, not a family round or candidate. The candidate awaits the final iOS source and its findings.

## Source and scope

- Base: `5239afffb9bb6fefd2f1b51380a2ac93635fb510`.
- Corrected FINAL server, fetched and merged unchanged: `5f938b1e404fe4aa74aef1602b747cb0bb70eb19` (#979, server-complete #982, iMac review-pass #983). The alias-boundary validation is server-owned. Backend and shared-contract tree equality is recorded by the receipt; nothing here claims deployment.
- Product: `96b873335672b6da223dc8134faae49f0341d7d0`, shared client tree `497f713e660cd3512fd10b350866334dd8335a04`. Only `rora-frontend/src/verse-channel-hub.css` changes in Android product territory. Later fixture-only commits `e33ccdb93` and `04941dd1cb9e33f9fc1d370efbe173b9ee4edef2` have the identical product tree.
- MAIN UI TOUCHED: **none**. No native product change, migration, environment change, production action, freeze regeneration or contract request. `activationAllowed=false`.

## Implemented target correction

**CP09-A16-TARGETS-01**, under CP09-TEXTSCALE-01 / UX-ALL-RCPT-01 / UX-ALL-SRCH-01 / UX-C-recipe-01: propose **source-fixed**, with installed A16 fixture observations; independent iPhone review remains.

The phone Command Panel's input/select/button minimum is 44px. Its search wrapper allows a 44px input inside the border. The default-size sweep also found a 21px Health technical disclosure, a 20.16px resource link, and a 38px attachment checkbox label. The same Verse-scoped rule now gives disclosures, links and checkbox/radio labels a 44px hit area. The checkbox visual stays small; its associated label is the touch target. Schemes, layout, shell conventions and Main controls are preserved.

Raw pre-correction captures remain. `reader-100-health-targets`, `reader-100-resource-detail-targets` and the original checkbox capture describe the intermediate first build; the `final-100-*` and `extra-*` captures describe the corrected CSS. They are not retroactively renamed passes. The previous 42.58px search and 38px room selector remain documented in `cp09-fixes.md`.

Native input opens the real phone panel and its tasks. Read-only WebView geometry measures the resulting controls. Every action locates its target afresh. Target captures record width, height, disabled state, outer scroll and viewport. Checkbox/radio/file inputs use their associated label's hit box. Measurements include controls below the internal scroll viewport; they establish size, while native reveal/tap establishes reachability for the actual traversed controls. They do not establish TalkBack order or every failure-state layout.

All three recipes: index plus Overview, Insights, Activity, Resources, Content and identity, Members, Moderation, Design, Health, Setup and About. Shared nested coverage: roles list/editor, member detail/assignment/note/history/timeout, resource detail/edit/link/text/file/archive/remove/packs, all three image slots, Health detail, Hub create/edit room/channel and access, report detail/decision and member report sheet. The report decision uses the real component in the isolated wrapper; full-host report sheet and other named editor measurements use the real panel. A component wrapper is not a native host certificate.

The normal-range OS pass used exactly one native Increase from **1.0 to 1.08**, then one Decrease back to **1.0 immediately after the pass**. Screenshots and scale reads are in the evidence folder. No other setting changed. This is not 130% or 200%. The historical CSS200 proof remains separate. The 63 larger-size captures contain no target under44px. The universal48dp criterion still fails for intentionally accepted44px controls; it is not silently redefined.

## Setting proof delta

S = source, F = isolated memory transport, P = native A16 input on that fixture. D/I authorization and database evidence remain attributed to the existing CP04/05/0607 tables and final server CP09 table, **not** to this phone. A fresh read below is a new fixture request, not a database restart. No real role, report, upload, resource, leave or join action was performed.

| Setting / IDs | Declaration → tier/capability → destination | Request → authorization → persistence | Fresh read → receipt → Back/re-entry | Result |
|---|---|---|---|---|
| Panel search, room selector and shared targets — CP09-A16-TARGETS-01; UX-ALL-SRCH-01; UX-C-recipe-01; UX-ALL-resources-02/03/04; UX-ALL-DIAG-01 | S existing declarations/capabilities unchanged → P/F owner pages across recipes → native task navigation | No business request added; existing server authorization unchanged; no persistence involved | P geometry and native opening/Back at1.0/1.08; raw undersized failures retained | Source-fixed, installed scoped observations; independent review pending |
| Duplicate custom role — LG-ALL-members-03/07; UX-ALL-members-05 | S/F owner role declaration → P Roles → Helper editor | P/F one PUT `/verses/71/roles`, expected revision retained → existing D/I authority → F400 `duplicate_id`, no role mutation | P notice at the action, explicitly duplicate identity/refresh; no automatic resend. `duplicate-role-refused` | H5 exact duplicate-refusal clause now scoped PASS P/F; not a server duplicate-write proof |
| Unknown assignment — same IDs | S/F owner membership action → P Member persona → Change role → confirmation | P/F one POST `/members/9703/moderate` with `set_role/helper` → existing D/I authority → F400 `unknown_role`, member stays unchanged | P fresh roles removes Helper, clear refusal, no resend; `unknown-role-before/confirm/refused/state` | H5 unknown-role clause scoped PASS P/F |
| Showcase material — LG-S-res-12; LG-ALL-res-04 | S owner Add material declaration → P actual Home Rail panel → existing resource form | P/F one POST `/verses/9700/resources`, link and `scope_type:verse` → D/I carried → F resource plus placement stored | P fresh detail says Verse library; Back to wall → Studio Materials shows new title; scoped shelf GET. `material-final-*` | S3 full-host client journey scoped PASS P/F; no backend/live write claim |
| Image states — LG-ALL-design-01/02; UX-ALL-design-01; UX-ALL-STATE-01 | S/F owner Appearance → P synthetic checking/refusal/503/404 reads | Read-only GET; D/I owner authorization carried; no upload or held-media release | `images-held/refused/failed/missing`: Checking image / Not approved / Rora temporarily unavailable / could not load. See limitation below | PARTIAL; four reads observed, full next-action/current-value clause not passed |
| Leave/Main/rejoin — LG-ALL-AUD-04; UX-ALL-LIFE-01 | S/F member declaration → P actual Showcase Overview → named confirmation | P/F one leave POST → existing D authority/retention carried → fixture retained persona and concrete30-day receipt | P/F `leave4-*`: named confirmation → receipt → Main Joined removes row → Library preview Join → Verse Overview, identical persona. Join and normal runtime entry each POST enter. Initial `<time>` and missing-catalog fixture failures retained | S5 client journey scoped PASS P/F on fixture4; no real-account action |
| Layout/tier/custom-role population — CP09-PHONE-01; LG-ALL-AUD-01/02/03 | S/F nine layout names × owner/mod/member/visitor/no-analytics/resource-manager/partial-moderation/revoked | Actual command/section/actor resolvers; metadata representation and legacy projection role equality; capability assertions; no writes | `population.json` has72 source/fixture rows. Native records identify actual opened layouts/populations; no72-repeat claim | 72 S/F rows plus30 native entries (nine owner layouts; other populations sampled per recipe), not universal installed acceptance |

## Limits and observed mismatches

- **CP09-A16-IMAGE-READ-01, P2 proposed finding** under LG-ALL-design-01/02 and UX-ALL-STATE-01: the synthetic503/404 reads produce different error messages, but both list all image slots as “Not set” although the current values are unknown. The503 wording lacks an explicit retry action. The404 says try again before changing. These are negative read fixtures, not proof of a real missing asset or production404 contract. Entering an image editor clears the notice in current source, another reason not to treat this task as fully passed. No fabricated “four states all pass” claim. This correction chunk is CSS-only; the state/read repair needs coordinator placement, with any required server contract/freeze handling in that scheduled work.
- The Leave confirmation names the Verse but still uses “Yes, do it”; the worded action-copy clause in UX-ALL-LIFE-01 remains open. No frozen-body copy change in this CSS-only chunk.
- The first material fixture returned every resource in a scoped shelf. It was tightened to store placements and filter by scope before the final material task. Only `material-final-*` closes S3. Earlier `material-*` remains limited evidence.
- Native helpers refused missing/covered targets; raw failures remain in `actions.jsonl`. The member report section is named Report, not Moderation; its corrected native sequence is captured. Fixture launcher timing failures are not product failures.
- Existing Main integration, concurrent second-device decisions, TalkBack, real-account/production writes, complete Design Studio legacy/V1/V2 physical round-trips and owner usability acceptance remain UNVERIFIED unless the original tables supply their exact evidence. No new real account action is needed for this turn. CP09 is incomplete.

## Validation and preservation

The ordinary build passed operations isolation17, operations18/18 and the unchanged **freeze9813/9813**; Vite, bundle guard, Capacitor and Gradle passed. Focused `cp09-fixes.test.mjs`11/11 remains green. Population assertions pass72 rows, now using canonical `metadata.custom_role` and checking equality with the legacy read projection. Legal merge has exactly the four inherited issues: release prerequisites, terms selection, privacy selection, release evidence; activation remains false. Unchanged prior suite results carry by source equality, not by a new run.

Final ordinary APK: `C:/rw/verse-s2-out/s2-cp09-targets-final.apk`, SHA256 `486f914a0b799eaa43f85df3caf5aae3fa1c7dea3fc9b26d9dcf27f11eb7cbf9`, source96b873335. Installed in place at2026-10-27 01:35:00 local; [receipt](cp09-targets-evidence/android-install-receipt.json) and its executable checks pass. The real account30 ordinary origin and the synthetic fixture origin are separate. Account30, `/profile/mr.jj`, zero drafts/actions, whole journal64cd6a43… and local storage/session/push hashes match before/after. XSRF-TOKEN is absent from the final disk snapshot; all-cookie equality is not claimed. Installed APK SHA matches the named ordinary artifact; signer2883ac87… is unchanged; originlocalhost and fixture markers absent. Menu/nativeBack smoke passes. Final font1.0, keyboard hidden, locknull, forwardsnull. Four installed fixture artifacts are separately identified in the receipt and none is the ordinary artifact.

`population-native.json`:30 actual entry records; all9 layout roots match their requested layout. The3 member menus and3 moderator menus are captured; all9 custom-role menus omit Insights. All6 visitor/revoked entries deny private entry with no runtime GET. Those latter records prove the denied entry, not a visitor About task inside a private runtime. Canonical role metadata is used for these captures. No72-journey claim.

The receipt's first run had an obsolete expected rejoin route without `/feed`. The existing preview defaultSurface=feed appends that surface; the expectation was corrected to the exact observed route, with the original failure retained. No product change for the assertion. Private `ordinary-before.png` stays local and is excluded from the evidence commit.

## Skills and direction

Impeccable `08d5b470`: operate/harden/adapt.native Android and craft-floor changed the check from visible glyph size to a reachable native hit area; layout/typeset retained internal scrolling and tested the one-step OS text size. Clarify kept unconfirmed/read failures separate from success. Artifact: scoped CSS and before/after native target records. Vercel skill `063bee94`, rules `434b7f91`, command.md: use the existing CSS boundary and source-equal shared components; no extra state owner or application-wide override. Text only, no kit launcher/hooks.

VERSE DIRECTION: D8/D12 target and text-size evidence advanced; D3 nested Back exercised during the sweep. Recipe schemes and distinct layout roots preserved. No owner acceptance or complete device/usability gate claimed.

CONTEXT FILE: docs/batch6/agent-context/android.md at the publication commit.

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-targets.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-a16-proof-table.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-targets-evidence/
