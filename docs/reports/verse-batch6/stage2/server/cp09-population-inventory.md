# CP-09 population inventory, server side (turn 32, 26 Oct 2026)

Coordinator note, turn 32, item (2): map the population (3 recipes × 9 layouts × 4 tiers × 2 platforms + custom roles) to the per-setting tables for CP-04 and CP-05, ready for CP-06/07, and list every setting whose server link is still I or source-only and needs a D or installed proof.

**Inputs:**
- android's tables at `755fc050`: `stage2/android/cp04-setting-proof-table.md` (40 rows) and `cp05-setting-proof-table.md` (53 rows);
- my `cp0607-contract-map.md` (published at `511c70a0`);
- `cp09-write-proof-inventory.md` (the SOURCE-WORKS write proofs, turns 10–15).

This file adds the population view and the true server proof kind per row. It does not replace either input.

**Evidence codes:**
- **D**: a disposable database (embedded Postgres or `postgres:17`) through the real route, service or function.
- **I**: real handlers or functions over in-memory tables, or a pure function.
- **C**: source.
- **P**: installed on a phone. That is android's and the iMac's, never the server's.

## 1. The population, and what the server's answer depends on

| Axis | Values | Does a server answer depend on it? | Evidence |
|---|---|---|---|
| Recipe (3) | Reader, Showcase, Channel Hub | **Yes**, in two places: the compiled panel declaration, and the recipe-only routes (Hub rooms, channels and access; the Reader curator and notes; Showcase works) | I: `cp04`/`cp07` fixtures equal the real compiler (DeclarationDeltaCheck 14/14, CP-04 declarations 17/17, rerun this turn). **D: the item-14 refresh K1–K7 (new, §4)** |
| Layout (9) | Reader `ink_archive`, `reading_room`, `broadsheet`; Showcase `homeRail`, `promenade`, `cabinet`; Hub `switchboard`, `stage_forward_rail`, `community_map` | **No**, except the read-only `recipeState.layoutKey`. A layout is stored in `verse_recipe_instances.runtime_flags`, which the template compiler never reads (0 references in `verseArch/templateCompiler`). `verseArch/authority/verseAuthority.js` has no layout input (its one mention is a comment) | C |
| Tier (4) | owner, moderator, member, visitor (non-member) | **Yes**, through one authority shared by the panel and the server | I: authority matrix `--full` **6/6** (1,008 mountable cases, 3,024 panel/server comparisons) and parity **7/7** (1,280 actors, 61,440 paired assertions), both rerun this turn |
| Custom roles | review only, resolve only, resource manager, no analytics, partial moderation, revoked | **Yes**, per capability, through the same authority | I: the same sweeps (14 role inputs). D: PW D1/D2/D10 (review-only and resolve-only), RI P7 (a custom role with `verse.resources.manage`), role identity R1–R10 (migration #2) |
| Platform (2) | Android, iOS | **No.** No route under `verseArch` branches on a user agent or a platform header. The only hit is a Design Studio comment that says "no user-agent test" | C |

**What this means:**
- For every **server** link, the population reduces to **recipe × tier/custom role × capability**.
- A route that is the same for every recipe (members, roles, reports, invites, resources, lifecycle, admin config) answers alike for all three. The recipe enters only through the declaration, which is checked per recipe at compile time.
- So one database proof per route, plus one per recipe-specific route, covers the 9 layouts and 2 platforms **on the server side**.
- It does **not** cover the installed half: reachability, Back, keyboard, sheets and receipts. That stays per layout × platform on the phones, with android and the iMac.

**Where each database proof ran:**
- PW seeds a Channel Hub for its governance, room, channel and access checks. Its V1–V3 Verse-report checks and its lifecycle fixtures (LF) run for **each** of the three recipes.
- Admin-config ran on Reader and Hub; the curator proof on Reader; the design-visual proof on Hub.
- RI and the report-decision proof seed recipe-neutral rows.

## 2. CP-04 (40 rows): true server proof per row

Rows whose server links are **D** as tabled carry unchanged: 8, 9, 11–18, 20, 22, 28, 32–36, 39.

**Corrections (the table understates: these are D now):**

| Row | Setting | Table says | True server proof |
|---|---|---|---|
| 19 | Report Verse / archive / wall | F; "no Verse-target DB proof claimed" | **D**: PW **V1–V3**, run per recipe (Reader, Showcase, Hub): a member's Verse report reads back open with `target_type verse`; the duplicate is one row; a non-member is refused with no write |
| 23 | Request Hub channel access | F GRANT | **D**: PW **X0–X2** (the request reads back pending; a second is `409 REQUEST_PENDING`) |
| 25 | Approve access | F | **D**: PW **X4–X6** (one grant tied to the request; the lost reply is replayed; the exact grant read) |
| 26 | Decline access | F | **D**: PW **X10–X11** (declined; the repeat replays; approving a declined request is `404`, no grant) |
| 27 | Withdraw channel grant | F | **D**: PW **X8–X9** (revoked and kept as history; the repeat is `404` with no write) |
| 4–7 | Role create, rename, permissions, save | auth F | **D** for the owner's save: PW R7/R8 through `apply_verse_custom_roles_v1`. The validator refusals stay **I**, which is the right level: they are pure validation before any read or write |

**Still I or source-only on the server (the CP-04 gap list):**

| # | Row | Server path | Today | Needs |
|---|---|---|---|---|
| G1 | 1 Roster, search, refresh | `GET /verses/:id/members`: tier projection; the owner's historical members only | I (`verseB6S2Governance`, members.list.operator) | **D**: a roster read per tier on a database |
| G2 | 2 Member context | the restriction projection for operators only; private notes absent | I | **D**, with G1 |
| G3 | 3 Role list, denial | `GET /verses/:id/roles` for non-owners | I (the owner's read is D: PW R6/R8) | D, small (with G1) |
| G4 | 10 Assign a built-in or custom role | `PATCH …/members/:userId` role → the membership's service metadata | auth I (strict HTTP schema); persistence **C** (only the role-identity race is D) | **D**: the assignment reads back on the membership; a moderator assigning a custom role is refused with no write |
| G5 | 29 Report target, reason, detail | `target_summary` projection on the reports read | I | D, small (on PW's report rows) |
| G6 | 30 Mark reviewing | `PATCH …/reports/:id {status:"reviewing"}` | I; persistence C (PW only proves that a resolved report **cannot** be reopened) | **D**: open → reviewing reads back; who and when are kept |
| G7 | 31 Escalate | the owner escalation gate | I; persistence C | **D**: the escalation reads back; a moderator's attempt is refused with no write |
| G8 | 37 Restricted channels | `GET …/channels/restricted` (owner only; `available:false` when the vocabulary is unreadable) | C; the unavailable shape is I | **D**: the owner's read lists exactly the restricted channels; a moderator is refused |
| G9 | 24 Access request and grant lists | the owner projection; `503` when unreadable | D for the reads after X1 and X6; the `503` shape is I (an injected failure) | none further: an injected-failure fixture is the right level |

## 3. CP-05 (53 rows): true server proof per row

**Table corrections from my review of `755fc050` (CP05-TABLE-02, P3):**
- **Row 11 (pending uploads, own-only projection):** I, not D RI.
- **Row 21 (import pack):** I.
- **Row 26 (position existing image):** D **DU** U9, not PW.
- **Row 37 (Reader notes refusal):** I.
- **Row 47 (action-only decision on a decided report):** I.
- **Row 42:** RI is 74 checks, not 65.

**Added this turn:**

| Row | Table says | True server proof |
|---|---|---|
| 2, 3 List, search, type and visibility filters | D RI | Per-actor visibility and managed-row exclusion are **D** (RI P3). **Paging and search are I**: RI has no cursor or search check |
| 7 Open stored file | D RI byte-access negatives | **I**: the signed-access byte gate is not in RI. RI P5 proves only that narrowing a public file is refused without a byte leak, which is the visibility write. The byte gate itself is an inherited in-memory proof |
| 29 Add-ons list and placement (section-offer filter) | D outlet 17/17 | **I** for the offer filter and the route's `409 SERVICE_NOT_OFFERED`. The outlet proof is function-level and covers attach, pause, resume and detach (row 30), not the offer |

**The CP-05 gap list:**

| # | Row | Server path | Today | Needs |
|---|---|---|---|---|
| G10 | 11 Pending uploads (own-only) | `GET …/resources` → `pendingMine`, `pendingMineState`, and **this turn's `admission.state` per item** (SR-PENDINGMINE-ADMISSION-01) | I (PENDING-MINE, 23/23) | **D**: the uploader sees their own held rows with their admission state; another member sees none (on RI's P12 rows) |
| G11 | 2, 3 Paging and search | the `cursor`/`q` path on the library list | I | D, small (RI's rows) |
| G12 | 7 Open stored file | the signed-access byte gate (members-only bytes to a non-member) | I (inherited) | **D**: a refused byte read writes no access row and issues no URL |
| G13 | 20, 21 Pack list, preview, import | the compatibility gate; the import's rows | I (`resourcePacksContract` 59/59) | **D**: an import reads back its rows; an incompatible pack is refused with no write |
| G14 | 29 Add-on offer filter | which services each panel host offers; `409 SERVICE_NOT_OFFERED` | I | D, small (on the outlet proof's database) |
| G15 | 37 Reader notes refusal | `PUT …/reader/notes` → `422 content_refused` | I (C6-S2-RNOTES) | **D**: the refused notes write nothing; a screened save reads back |
| G16 | 47 Action-only decision on a decided report | `PATCH {resolution_action}` alone: the target changes, the report is untouched | I (`verseB6S2Governance`) | **D**: on RI P10's resolved report, the report row's version is unchanged and the resource changes |

The client-only rows (31, 35, 40, 41, 50, 52, 53: journal, draft and dirty guards) have no server link to prove.

## 4. CP-06/07: server proof per row

| Row | Server proof today | Kind | Needs |
|---|---|---|---|
| LG-C-recipe-05, LG-S-recipe-02 (C6-S2-DECL), new Verses | compile (fixtures equal the compiler) | I | none: the compiler is a pure function |
| **The same, existing Verses (item 14)** | **`verseB6S2Item14RefreshPgProof` K1–K7, 9/9 (new this turn):** the real script, as a child process, on embedded Postgres with the production Config Core chain, against stored payloads compiled by **R `9a2ca7cc`'s own projection** | **D** | the live counts, at release (§6 step 10 of the proposal) |
| LG-R-recipe-02 Edit archive identity | `displayName`/`description`: AdminConfig **R1–R2** (D). Notes: G15 | D + I | G15 |
| LG-R-recipe-03 Curator profile | Reader curator 6/6 | D | none |
| LG-C-recipe-01 Rooms and channels | PW C1–C7 | D | none |
| LG-R/S-recipe-01 Publish or add a work | WorkCreate W1–W5 (service); route layer I | D + I | the route layer (authority, screening, the Showcase image binding) on a database: **G17** |
| LG-ALL-SETUP-01..03 Setup, `setup_summary` | task writes: PW S1–S3 (D). The summary read (`summarizeSetup`): `verseB6S2Increment4` (I) | D + I | **G18**: the `recipeState` read on a database, showing the owner a true remaining count and moderators `null` |
| LG-ALL-HOME-01, LG-ALL-INS-01, LG-R/C-ANA-01 Insights | INSIGHTS 3/3 over the real sources and serializer, in memory | I | **G19**: the metric reads on a database (one per recipe, including `not_applicable`) |
| LG-ALL-HOME-02b The analytics gate | the matrix covers `verse.analytics.view`; the route guard is C | I | none (an authority decision, swept in §1) |
| LG-ALL-DIAG-01/02 Health | HEALTH (I) | I | **O**, not D: after E1, a live Health read shows `monitoring.state:"current"` (proposal §7, E2) |
| LG-ALL-LOG-01/02 Activity | the audit **writes** are D (AdminConfig D1, PW R5/X5/X8). The `activity.kind` read projection is I | D + I | **G20**: the audit read on a database |
| LG-C-recipe-03 Channel activity | I (turn 1) | I | G19 |
| LG-ALL-AUD-07 About; LG-ALL-TERM-04 | C and live S5; I | C/I | none: read projections; the destination is the client's |

## 5. Readiness for CP-06/07

- **Nothing in §2–§4 blocks CP-06/07 client work.** Every row has a real server proof: a database proof, or the real handler over in-memory tables, with fixtures produced by the real serializer.
- **The gaps G1–G8 and G10–G20 are the server's** (G9 needs nothing further). They are database proofs of reads and writes that are already correct in source and in I. None needs a contract change or a migration.
- **Proposal:** close them in one proof file in the next substantive server turn, on the PW database. Priority:
  1. the four writes: **G4, G6, G7, G16**;
  2. the privacy reads: **G1, G2, G8, G10, G12**;
  3. the rest.
- **The installed half** of every row (P) is android's and the iMac's: per recipe, per layout where the layout changes the page, per platform. §1 shows the server answer does not vary with the layout or the platform. Only the recipe, tier and capability need a server case.

**Proposed register states:**

| ID | Proposed |
|---|---|
| CP-09 (server inventory) | delivered: population and true proof kinds (this file) |
| CP09-SRV-GAPS-01 (G1–G8, G10–G20) | reported (server, P2), with a plan |
| CP05-TABLE-02 | android's checkpoint `4fc70d95` (#941, paused) carries the five corrections; **add rows 2, 3, 7 and 29** (P3) |
| CP-04 table rows 19, 23, 25, 26, 27 | upgraded F → **D** (server facts; android's table to carry) |

## 6. Turn 33: gaps closed on a database (CP09-SRV-GAPS-01)

Every check below ran on a disposable `postgres:17` through the real handler or service. Each group has a negative control: the same proof run against a scratch backend with the gate removed fails.

| Gap | Proof | Result | Negative control |
|---|---|---|---|
| **G1** roster | PW **G1** ×2: the owner lists the active members, and only the owner's `include_historical` adds the departed one; a member's history request is ignored; a non-member and a departed member get 403 with no list; reads write nothing | D | — |
| **G2** member context | PW **G2**: the owner and a moderator see `restriction.mutedUntil`; a member's rows carry no `restriction`; no read carries `mute_note` or `ban_note` | D | `includeRestriction = true` → **G2 fails** |
| **G3** role list | PW **G3**: the gate is `verse.members.view` (the owner and a member read it, consistent with the enter payload's governance); a non-member is refused | D | — |
| **G4** role assignment | PW **G4** ×4, through `moderateChannelHubMemberHandler` with its strict schema. Refusals write nothing: a moderator (403 `owner_only`), a malformed id, a missing `targetRole`, an unknown role (400). The custom role reads back in `metadata.custom_role` with who and when; repeating it is `role_unchanged` with no write; a built-in grade clears the custom role | D | — |
| **G5** target summary | PW **G5**: the moderator's queue carries reason, details and `target_summary`, and no reporter id | D | — |
| **G6** mark reviewing | PW **G6**: open → reviewing reads back with no `resolved_at`/`resolved_by`; one `status_changed` row by the moderator | D | — |
| **G7** escalate | PW **G7** ×3: the moderator escalates (one `escalated` row); the moderator's resolve of an escalated report is 403 with no write; the owner resolves it | D | escalation gate removed → **G7 fails** (×2) |
| **G8** restricted channels | PW **G8** ×2: the owner's list equals exactly the active channels off the members baseline (an archived restricted channel is excluded); a moderator gets 403 with no list | D | — |
| **G10** pending uploads | RI **G10** ×2: the uploader sees their held uploads with `admission.state` (`queued`, `not_queued`); a moderator and a member get `[]`, and neither list carries the held rows | D | uploader filter removed → **G10 fails** |
| **G12** byte gate | RI **G12** ×2: a member asking for an owner-only file or another's held upload, and a non-member, get 404 with no URL; a viewer gets an API content URL, never the storage key; no read writes | D | view gate removed → **G12 fails** |
| **G16** action-only decision | RI **G16** ×2: `{resolution_action}` alone on a resolved report removes, then restores, the resource; the report row keeps the same `xmin`, status and note, and gains no history row | D | — |

**Totals:** PW **98/98** (16 new); RI **80/80** (6 new). Under the mutations: PW 95/98, RI 78/80.

**Still I, with the reason:**
- **G11 (paging, search):** both use PostgREST `or()` logic trees, which `pgRestSubset` does not parse. Extending the harness is its own piece of work.
- **G13 (packs), G14 (offer filter), G15 (Reader notes refusal), G17 (work-create route layer), G18 (`setup_summary` read), G19 (metric reads), G20 (audit read):** each needs tables or routes outside these two proofs. Their I proofs stand: `resourcePacksContract` 59/59, the S11 fixtures, C6-S2-RNOTES, the ReaderCreateReplay and Showcase SC-OP tests, Increment4 (SETUP-SUMMARY, INSIGHTS) and the turn-2 ACT tests.
- **Proposed:** deferred-with-disposition to CP-09's final pass. None is an unproven write path. G20's owner-only gate is a privacy read, proven in memory (turn 2, the 403 for non-owners); the others are not privacy reads.
