# Command Panel canonical issue register (intake, 25 Oct 2026)

One row per finding. The ID is the canonical key; the source rows and full records are in the two investigation files and their drafts. Kinds: **logic** (from file 2 §3) and **ux** (from file 1 §3).

- Combined rows in the reports are split into a canonical ID plus aliases.
- **Register state** starts at `reported` (or `reproduced` where the A16 or a TEST proved it). It moves through: source-fixed → reviewed → dependency-live → installed → owner-accepted, or deferred-with-disposition.
- Package = the plan's CP package (`C:\rw\verse-s2\docs\reports\verse-batch6\stage2\cp-plan-external-2026-10-25.md` §6). The coordinator owns this file; agents propose state changes in their handoffs.

**Counts at intake:**
- **88 logic rows** (the report's summary says 87; the extra displayed row is LG-ALL-HOME-02b, a hypothesis kept as its own row).
- **62 UX rows**, plus aliases (the UX summary's 63 counted combined rows separately).

**Alias resolution:**
- the UX file's `LG-ALL-TEL-01` = LG-ALL-HOME-01 + LG-ALL-INS-01 (platform metrics per recipe);
- `LG-ALL-ANA-03` = the Insights/Analytics merge (design change under LG-R/C-ANA-01, decision O15);
- `LG-ALL-DIAG-04` = a new health-summary contract under LG-ALL-DIAG-01/02 (decision O14);
- `LG-ALL-RCPT-07` is its own logic row;
- `LG-uxb-*` IDs are ux-b's dependency records (file 1 §6 / ux-b.md §3.5), merged into the logic rows they duplicate.

**Two easily confused IDs:** **L13** = the Stage 1 serious limitation (no stored-image position-only API; server fix C6-S2-POS). **L-13** = the Stage 1 ledger item "owner log heading overstates scope" (LG-ALL-LOG-01).


## CP-03 (21)

| Canonical ID | Aliases | Kind | Severity | Control / page | State at intake (R · C · S, or UX score) | Fix owner / needs | Register state |
|---|---|---|---|---|---|---|---|
| UX-ALL-RCPT-01 | — | ux | P0 (UX audit) | In-panel receipt | score 1.0 | needs LG-ALL-RCPT-07, TERM-02 | reported |
| UX-ALL-SRCH-02 | — | ux | P0 (UX audit) | Search › "View Verse info" | score 1.0 | needs LG-ALL-TERM-04 (now BROKEN) | reported |
| LG-ALL-res-05 | — | logic | P0 asset/privacy | Edit incl. visibility | MISLEADING / privacy · same · same | Srv, A | reported |
| LG-ALL-res-13 | — | logic | P0 asset/privacy | Managed images in the library (Showcase work images, Design hero/background images, Channel Hub profile avatars and banners) | BROKEN (hero listed, Dev) · BROKEN (avatars, source) · BROKEN (work images listed, Dev) | Srv, A | reproduced |
| LG-ALL-AUD-03 | — | logic | P1 safety/truth | Report this Verse (member) | BROKEN + MISLEADING Dev · BROKEN · UNREACHABLE (no row) | A, O1 | reproduced |
| LG-ALL-SRCH-06 | — | logic | P1 truth | Command descriptions | MISLEADING copy · same · same | A | reported |
| LG-ALL-SECT-01 | — | logic | P2 function | Section resolution | WORKS (resolution) / PARTIAL (yield) · same · same | A, O1 | reported |
| LG-ALL-TERM-02 | — | logic | P2 function | Receipts | PARTIAL · PARTIAL · PARTIAL | A, O17 | reported |
| LG-ALL-TERM-03 | — | logic | P2 function | "Open command help" | NO-OP · NO-OP · NO-OP | A | reported |
| LG-ALL-TIER-02 | — | logic | P2 function | Denied rows removed vs dimmed | PARTIAL · PARTIAL · PARTIAL | A, Srv (descriptor text) | reported |
| LG-ALL-RCPT-07 | — | logic | P2 reachability | Receipt kept across pages | BROKEN Dev · BROKEN · BROKEN | A | reproduced |
| LG-ALL-TERM-04 | — | logic | P2 reachability | "View Verse info" | BROKEN Dev · (same route) · (same route) | A, Srv | reproduced |
| LG-C-HOME-03 | — | logic | P2 reachability | Channel Hub Home declared controls | — · BROKEN (presentation) Dev · — | A | reproduced |
| LG-uxb-09 | — | logic | P2 reachability | "+ Invite" button (Channel Hub) | — · BROKEN (render + Dev) · — | A | reproduced |
| LG-ALL-TERM-01 | — | logic | UX | Search: typed commands run | WORKS · WORKS · WORKS | A | reported |
| LG-ALL-TIER-01 | — | logic | UX | Actor and tier; launcher vs panel | SW · SW · SW | — | reported |
| UX-ALL-AUD-03 | UX-ALL-resources-06 | ux | UX | Your resources (member) | score 2.0 | needs LG-ALL-AUD-05, owner decision O4 | reproduced |
| UX-ALL-shared-01 | — | ux | UX | The page header | score 3.0 | needs — | reported |
| UX-ALL-shared-02 | — | ux | UX | Caption | score 1.0 | needs — | reported |
| UX-ALL-SRCH-01 | — | ux | UX | Search results | score 2.0 | needs LG-ALL-TERM-01, SRCH-06 | reported |
| UX-ALL-STATE-01 | — | ux | UX | Empty and failed states | score 3.0 | needs LG-ALL-LOG-01 | reported |

## CP-04 (40)

| Canonical ID | Aliases | Kind | Severity | Control / page | State at intake (R · C · S, or UX score) | Fix owner / needs | Register state |
|---|---|---|---|---|---|---|---|
| UX-ALL-AUD-05 | — | ux | P0 (UX audit) | You & this Verse › Report this Verse | score 1.3 | needs LG-ALL-AUD-03 (L-2) | reported |
| UX-ALL-members-05 | — | ux | P0 (UX audit) | Roles editor | score 1.5 | needs LG-ALL-members-03/04/07 | reported |
| UX-C-members-01 | — | ux | P0 (UX audit) | Channel Hub | recipe-specific | A | reported |
| UX-C-moderation-03 | — | ux | P0 (UX audit) | Channel Hub | recipe-specific | A | reported |
| UX-C-moderation-04 | — | ux | P0 (UX audit) | Channel Hub | recipe-specific | A | reported |
| LG-ALL-members-07 | — | logic | P1 safety/truth | Change role → custom role | BROKEN (TEST) · BROKEN · BROKEN | Srv | reproduced |
| LG-ALL-mod-01 | — | logic | P1 safety/truth | Report form in the panel | MISLEADING Dev (owner self-report) · UNREACHABLE on phone · — | O2, A | reproduced |
| LG-ALL-mod-08 | — | logic | P1 safety/truth | Automated review add-on | MISLEADING Dev (MY LIBLARY has it attached: "active … never pulled", filing into a queue Reader cannot show) · UNREACHABLE on phone Dev · absent | A, O1/O2 | reproduced |
| LG-C-members-12 | — | logic | P1 safety/truth | Access requests: queue and ChannelAccessPage | — · MISLEADING + UNREACHABLE Dev · — | A, O9 | reproduced |
| LG-C-mod-05 | — | logic | P1 safety/truth | Resolve & remove / Restore resource | — · UNREACHABLE on phone · — | A | reported |
| LG-R-mod-06 | — | logic | P1 safety/truth | Reader report queue | UNREACHABLE · — · — | A, O2 | reported |
| LG-S-mod-07 | — | logic | P1 safety/truth | Showcase queue | — · — · UNREACHABLE + MISLEADING receipt | O1, Srv (catalog), A | reported |
| LG-ALL-members-08 | — | logic | P1 truth | Owner note | MISLEADING · MISLEADING · MISLEADING | A, O8 | reported |
| LG-ALL-members-10 | — | logic | P1 truth | Report member | MISLEADING · SW · MISLEADING | O1/O2, A | reported |
| LG-C-members-13 | — | logic | P1 truth | Channel access request form in Members | — · MISLEADING · — | A, Srv S15 | reported |
| LG-ALL-AUD-05 | — | logic | P2 function | Your resources (member) | NO-OP (always empty) · NEEDS-SERVER S6 · NO-OP | O4 | reported |
| LG-ALL-members-04 | — | logic | P2 function | Roles editor: edit an id | PARTIAL · PARTIAL · PARTIAL | A (lock id) / Srv (rename) | reported |
| LG-ALL-members-09 | — | logic | P2 function | Member history | PARTIAL · PARTIAL · PARTIAL | Srv / A | reported |
| LG-C-mod-02 | — | logic | P2 function | Reports queue | — · SW / PARTIAL · — | Srv, A | reported |
| LG-uxb-01 | — | logic | P2 function | Custom role on a roster row | PARTIAL · PARTIAL · PARTIAL | A | reported |
| LG-ALL-AUD-04 | — | logic | P2 reachability | Leave this Verse | SW (members) / UNREACHABLE (mods) · same · same | A, S10 | reported |
| LG-ALL-AUD-06 | — | logic | UX | People | SW · SW · SW | — | reported |
| LG-ALL-members-01 | — | logic | UX | Roster, search, refresh | SW · SW · SW | Srv, A | reported |
| LG-ALL-members-02 | — | logic | UX | Member detail | SW · SW · SW | A (UI) | reported |
| LG-ALL-members-03 | — | logic | UX | Roles editor: create / label / capabilities / save | SW (styling broken Dev) · SW · SW | A | reproduced |
| LG-ALL-members-05 | — | logic | UX | Delete a role | SW · SW · SW | — | reported |
| LG-ALL-members-06 | — | logic | UX | Timeout / End timeout / Kick / Ban / Unban | SW · SW · SW | Srv, O7 | reported |
| LG-ALL-members-11 | — | logic | UX | "+ Invite" / invite form | hidden · SW (form) · hidden | A, O3 | reported |
| LG-C-mod-03 | — | logic | UX | Report decisions | — · SW · — | — | reported |
| LG-C-mod-04 | — | logic | UX | Restricted channels | — · SW · — | A (UI) | reported |
| UX-ALL-AUD-04 | — | ux | UX | People (member) | score 3.2 | needs — | reported |
| UX-ALL-members-01 | — | ux | UX | Members › roster | score 2.3 | needs LG-ALL-members-01, uxb-01 | reported |
| UX-ALL-members-02 | — | ux | UX | Member detail | score 1.8 | needs — | reported |
| UX-ALL-members-03 | — | ux | UX | Member actions | score 2.3 | needs LG-ALL-members-06/07 | reported |
| UX-ALL-members-04 | — | ux | UX | Owner note + history | score 2.7 | needs LG-ALL-members-08/09 | reported |
| UX-ALL-members-06 | — | ux | UX | Report member | score 2.7 | needs LG-ALL-members-10 | reported |
| UX-C-moderation-01 | — | ux | UX | Channel Hub | recipe-specific | A | reported |
| UX-C-moderation-02 | — | ux | UX | Channel Hub | recipe-specific | A | reported |
| UX-R-moderation-01 | — | ux | UX | Reader | recipe-specific | A | reported |
| UX-S-members-01 | — | ux | UX | Showcase | recipe-specific | A | reported |

## CP-05 (37)

| Canonical ID | Aliases | Kind | Severity | Control / page | State at intake (R · C · S, or UX score) | Fix owner / needs | Register state |
|---|---|---|---|---|---|---|---|
| UX-ALL-resources-02 | — | ux | P0 (UX audit) | Resource detail | score 1.3 | needs LG-ALL-res-02/07 | reported |
| UX-ALL-resources-07 | — | ux | P0 (UX audit) | Resources › managed images | score 1.0 | needs LG-ALL-res-13 (destructive) | reported |
| UX-C-SVC-02 | — | ux | P0 (UX audit) | Channel Hub | recipe-specific | A | reported |
| LG-ALL-design-01 | — | logic | P1 truth | Hero / background image | MISLEADING · MISLEADING · MISLEADING | A, O12, Srv S16 | reported |
| LG-ALL-res-04 | — | logic | P1 truth | Upload file | MISLEADING · MISLEADING · MISLEADING | A, Srv, O11 | reported |
| LG-ALL-res-07 | — | logic | P1 truth | Remove from library | MISLEADING (static note) · same · same | A | reported |
| LG-ALL-res-09 | — | logic | P1 truth | Report a resource | MISLEADING · SW · MISLEADING | O1/O2 | reported |
| LG-ALL-LIFE-01 | — | logic | P2 function | Archive this Verse | PARTIAL · PARTIAL · PARTIAL | A, O6 | reported |
| LG-ALL-LIFE-02 | — | logic | P2 function | Exit Verse + unsaved-form guard | PARTIAL · PARTIAL · PARTIAL | A | reported |
| LG-ALL-res-01 | — | logic | P2 function | List, search, filters | PARTIAL · PARTIAL · PARTIAL | A | reported |
| LG-ALL-res-08 | — | logic | P2 function | Attach / Detach | PARTIAL · PARTIAL · PARTIAL | A | reported |
| LG-ALL-res-10 | — | logic | P2 function | Starter packs | PARTIAL · PARTIAL · PARTIAL | A, O10 | reported |
| LG-ALL-design-03 | — | logic | P2 reachability | Move a live image | UNREACHABLE · UNREACHABLE · UNREACHABLE | Srv (merge C6-S2-POS) → A | reported |
| LG-ALL-SVC-01 | — | logic | P2 reachability | Add-ons view / attach / pause / resume / detach | SW · SW (desktop) / UNREACHABLE (phone, Moderation) · UNREACHABLE (no host) | A, O1 | reported |
| LG-S-res-12 | — | logic | P2 reachability | Showcase "Add a material" | — · — · BROKEN Dev | A | reproduced |
| LG-ALL-design-02 | — | logic | UX | Verse search image | SW · SW · SW | Srv S16 | reported |
| LG-ALL-design-04 | — | logic | UX | Open Design Studio | SW Dev · SW Dev · SW Dev | — | reproduced |
| LG-ALL-design-05 | — | logic | UX | Legacy "Customize design" | SW · SW · — (no legacy) | A (UI) | reported |
| LG-ALL-design-06 | — | logic | UX | Reset design | sheet-local · SW (confirmed) · — | — | reported |
| LG-ALL-res-02 | — | logic | UX | Detail, Open file | SW · SW · SW | A (UI: detail opens off-screen) | reported |
| LG-ALL-res-03 | — | logic | UX | Create link / text | SW · SW · SW | — | reported |
| LG-ALL-res-06 | — | logic | UX | Archive | SW · SW · SW | A | reported |
| LG-R-res-11 | — | logic | UX | Reader "Add a reference" | SW · — · — | — | reported |
| UX-ALL-design-01 | — | ux | UX | Design › images | score 2.3 | needs LG-ALL-design-01/03 | reported |
| UX-ALL-design-02 | — | ux | UX | Design › Design Studio | score 1.8 | needs — | reported |
| UX-ALL-design-03 | — | ux | UX | Legacy "Customize design" | score 2.5 | needs LG-ALL-design-05/06 | reported |
| UX-ALL-LIFE-01 | — | ux | UX | Leave this Verse | score 2.5 | needs LG-ALL-AUD-04 | reported |
| UX-ALL-LIFE-02 | — | ux | UX | Archive Verse | score 2.0 | needs LG-ALL-LIFE-01 (L-12) | reported |
| UX-ALL-LIFE-03 | — | ux | UX | Exit vs Leave | score 3.5 | needs — | reported |
| UX-ALL-resources-01 | — | ux | UX | Resources › list | score 1.8 | needs LG-ALL-res-01 | reported |
| UX-ALL-resources-03 | — | ux | UX | Create link / note / file | score 2.2 | needs LG-ALL-res-03/04 | reported |
| UX-ALL-resources-04 | — | ux | UX | Edit / archive / remove / attach | score 2.3 | needs LG-ALL-res-05/08 | reported |
| UX-ALL-resources-05 | — | ux | UX | Starter packs | score 1.7 | needs LG-ALL-res-10 | reported |
| UX-ALL-SVC-01 | UX-ALL-moderation-01 | ux | UX | Add-ons | score 2.0 | needs LG-ALL-SVC-01 | reported |
| UX-C-design-01 | — | ux | UX | Channel Hub | recipe-specific | A | reported |
| UX-S-design-01 | — | ux | UX | Showcase | recipe-specific | A | reported |
| UX-S-resources-01 | — | ux | UX | Showcase | recipe-specific | A | reported |

## CP-06 (35)

| Canonical ID | Aliases | Kind | Severity | Control / page | State at intake (R · C · S, or UX score) | Fix owner / needs | Register state |
|---|---|---|---|---|---|---|---|
| UX-ALL-SET-02 | — | ux | P0 (UX audit) | Setup (moderator) | score 1.7 | needs LG-ALL-SETUP-01, LG-C-SET-02 | reported |
| UX-C-recipe-03 | — | ux | P0 (UX audit) | Channel Hub (moderator) | recipe-specific | A | reported |
| LG-ALL-AUD-02 | — | logic | P1 truth | Your access | MISLEADING Dev · SW · MISLEADING Dev | A | reproduced |
| LG-ALL-HOME-02 | — | logic | P1 truth | Quick Access | MISLEADING Dev · SW · MISLEADING | A, O | reproduced |
| LG-ALL-HOME-03 | LG-ALL-recipe-05 | logic | P1 truth | "Comments: members only" | MISLEADING · MISLEADING · MISLEADING | A, O5, O18 | reported |
| LG-ALL-LOG-01 | — | logic | P1 truth | Verse Logs | MISLEADING · MISLEADING · MISLEADING | A, Srv | reported |
| LG-ALL-LOG-02 | — | logic | P1 truth | Verse Logs: system events | MISLEADING Dev · MISLEADING Dev · MISLEADING Dev | Srv (S26), A | reproduced |
| LG-ALL-SETUP-01m | — | logic | P1 truth | Setup (moderator) | MISLEADING · MISLEADING · MISLEADING | A | reported |
| LG-ALL-SETUP-02 | — | logic | P1 truth | "Open setup checklist" / "Continue setup (N remaining)" | NO-OP + MISLEADING Dev · NO-OP on phones Dev (the panel closes; the floating checklist exists in the page but is 0×0 in the phone layout) / count wrong · NO-OP + MISLEADING Dev | A | reproduced |
| LG-ALL-SETUP-03 | — | logic | P1 truth | Setup › Pins, Invites | NO-OP / MISLEADING Dev · SW · NO-OP / MISLEADING | A, O3 | reproduced |
| LG-ALL-DIAG-02 | — | logic | P1 unknown | Production monitoring coverage | NEEDS-SERVER Dev · NEEDS-SERVER Dev (Another Lay: the same 287/287, "Checked 710 hours ago") · ? | Srv | reproduced |
| LG-ALL-HOME-02b | — | logic | P1 unknown | Home reads analytics without a capability gate | HYP · HYP · HYP | A | reported |
| LG-ALL-AUD-07 | — | logic | P2 function | About this Verse | PARTIAL Dev · PARTIAL · PARTIAL Dev | A (+Srv S5) | reproduced |
| LG-ALL-DIAG-01 | — | logic | P2 function | Diagnostics | PARTIAL · SW · SW | Srv | reported |
| LG-ALL-HOME-01 | — | logic | P2 function | Home gauges + Refresh | PARTIAL Dev · SW · PARTIAL | Srv (`not_applicable` per recipe) or A | reproduced |
| LG-ALL-INS-01 | — | logic | P2 function | Insights | PARTIAL Dev · SW · PARTIAL | Srv / A | reproduced |
| LG-R/C-ANA-01 | — | logic | P2 function | Analytics | PARTIAL · SW · — | Srv / A | reported |
| LG-C-recipe-03 | — | logic | P2 reachability | Channel activity | — · BROKEN Dev · — | A (+ fixture) | reproduced |
| LG-C-SET-02 | — | logic | P2 reachability | Mod step bound to the wrong command | — · BROKEN (TEST) · (enabled targets) | A | reproduced |
| LG-ALL-AUD-01 | — | logic | UX | Your Verse profile | SW · SW · SW | A (UI) | reported |
| LG-ALL-SETUP-01 | — | logic | UX | Checklist + Open (owner) | SW Dev (3 of 6 done) · SW · SW | A, Srv | reproduced |
| UX-ALL-ANA-01 | — | ux | UX | Analytics | score 1.7 | needs LG-ALL-ANA-03 | reported |
| UX-ALL-AUD-01 | — | ux | UX | You & this Verse | score 2.2 | needs LG-ALL-AUD-07, AUD-02 | reported |
| UX-ALL-AUD-02 | — | ux | UX | About this Verse (visitor) | score 2.4 | needs NEEDS-SERVER S21 | reported |
| UX-ALL-DIAG-01 | — | ux | UX | Diagnostics | score 1.8 | needs LG-ALL-DIAG-01, NEEDS-SERVER S3 | reported |
| UX-ALL-HOME-01 | — | ux | UX | Verse Home | score 2.2 | needs LG-ALL-HOME-01/02, TEL-01 | reported |
| UX-ALL-HOME-03 | UX-ALL-comments-01 | ux | UX | Verse Home › "Comments: members only" | score 1.8 | needs LG-ALL-recipe-05 | reported |
| UX-ALL-INS-01 | — | ux | UX | Insights | score 2.2 | needs LG-ALL-INS-01, HOME-01 (L-11) | reported |
| UX-ALL-LOGS-01 | — | ux | UX | Verse Logs | score 1.9 | needs LG-ALL-LOG-01, S7 | reported |
| UX-ALL-LOGS-02 | — | ux | UX | Verse Logs: system events | score 1.0 | needs LG-ALL-LOG-02, S26 | reported |
| UX-ALL-SET-01 | — | ux | UX | Setup | score 2.5 | needs LG-ALL-SETUP-01/02/03 | reported |
| UX-ALL-TEL-02 | — | ux | UX | Window picker + Refresh | score 2.7 | needs — | reported |
| UX-C-ANA-02 | — | ux | UX | Channel Hub | recipe-specific | A | reported |
| UX-C-HOME-02 | — | ux | UX | Channel Hub | recipe-specific | A | reported |
| UX-C-recipe-02 | — | ux | UX | Channel Hub | recipe-specific | A | reported |

## CP-07 (17)

| Canonical ID | Aliases | Kind | Severity | Control / page | State at intake (R · C · S, or UX score) | Fix owner / needs | Register state |
|---|---|---|---|---|---|---|---|
| UX-C-recipe-04 | — | ux | P0 (UX audit) | Channel Hub | recipe-specific | A | reported |
| UX-R/S-recipe-03 | — | ux | P0 (UX audit) | Reader, Showcase (moderator) | recipe-specific | A | reported |
| LG-R-recipe-02 | — | logic | P1 truth | Edit archive identity | PARTIAL + MISLEADING · — · — | A (+Srv) | reported |
| LG-R-recipe-03 | — | logic | P1 truth | Edit curator profile | PARTIAL + MISLEADING · — · — | A, Srv (S2-R-FAV) | reported |
| LG-R-recipe-04 | LG-uxb-11 | logic | P1 truth | Recipe page for a moderator | MISLEADING (dev copy) · MISLEADING · MISLEADING (render) | A | reported |
| LG-C-recipe-05 | — | logic | P2 reachability | Content and identity raises the keyboard on open | — · BROKEN Dev · — | Srv (catalog `autoFocus`), A (ignore on a multi-form page) | reproduced |
| LG-S-recipe-02 | — | logic | P2 reachability | Statement, works, series, materials, share; series and featured management | — · — · UNREACHABLE (search-only) / no control | Srv (declare an identity control), A, O13 | reported |
| LG-C-recipe-01 | — | logic | UX | Rooms and channels: create / edit / archive / permissions | — · SW · — | A (UI) | reported |
| LG-C-recipe-04 | — | logic | UX | Invites (Members) | — · SW · — | — | reported |
| LG-R-HAND-01 | LG-S-HAND-01 | logic | UX | Reader and Showcase runtime hand-offs | SW · — · SW | A | reported |
| LG-R-recipe-01 | — | logic | UX | Publish a new work | SW · — · — | — | reported |
| LG-S-recipe-01 | — | logic | UX | Add a new work | — · — · SW | — | reported |
| UX-C-recipe-01 | — | ux | UX | Channel Hub | recipe-specific | A | reported |
| UX-R-recipe-01 | — | ux | UX | Reader | recipe-specific | A | reported |
| UX-R-recipe-02 | — | ux | UX | Reader | recipe-specific | A | reported |
| UX-S-recipe-01 | — | ux | UX | Showcase | recipe-specific | A | reported |
| UX-S-recipe-02 | — | ux | UX | Showcase | recipe-specific | A | reported |

## Withheld and fact items

W-1…W-6 (file 2 §7), S1–S27 (file 2 §5) and O1–O18 (file 2 §6.2) are tracked in their own tables. Each one is linked to the package that consumes it (brief revision 2, §5–§6).
