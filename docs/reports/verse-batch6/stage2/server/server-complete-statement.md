# Server-complete statement, VERSE-B6S2 Stage 2 (ready in turn 36; final source turn 38, corrected in turn 40, 27 Oct 2026)

**Status: prepared, declared next.**
- The final server-source is the turn-40 correction: product code `625ad32b`, docs-only after it. It fixes the one finding of the iMac's cumulative server review (#977, SR-CHANNEL-KIND-01 alias boundary) on top of turn 38's `7fee5a87`. The round-contract on android's `02a61e7b` (#969) found nothing for the server.
- The `server-complete` declaration (`review-pass` satisfies `server-complete`, source = that exact commit) follows on its own task.
- After it, the server changes only for a review finding (the iMac's final server review, the ios-review) or one freeze delta from android's candidate (only if CP09-SETUP-BACK-01 or CP06-INFO-LEGACY-01 moves a frozen body). Either would mean a new source and a new declaration.
- Nothing here is applied to production. Migrations #1–#5 stay unapplied until the owner's written grant at release (`release-proposal-stage2.md`).

## 1. What the server half proves

Each item has its strongest evidence:
- **D:** a disposable database (`postgres:17` or embedded) through the real route, service or function;
- **I:** real handlers over in-memory tables, or the real serializer;
- **C:** source.

| Package | Proven | Proof |
|---|---|---|
| **CP-01** contracts | The versioned bundle `contracts.md` C6-S2-* (revisions S2-1 to S2-28): command result states (C6-S2-RS), governance (roles, assignment, O7, timeouts, history, reports, invites, access), resources and media (library vs managed, visibility vs bytes, held/clean/refused, deletion, paging/search, RES-OPS settlement, pendingMine admission), information (metrics with N/A, Health freshness, Activity kinds, `setup_summary`, About), recovered POS/FAV/NOTES, the W-2 five-image contract | Fixtures generated from the real serializers with drift tests (`verseB6S2ContractFixtures`) |
| **CP-03** integrity | Managed images are out of the generic library and refused by its writes, including direct HTTP. Public→members narrowing is refused truthfully. The byte gate issues no URL on refusal. Refused writes change no row and claim no purge | **D** RI 80/80 (P1–P12, G10/G12/G16); the CP-03 negative controls |
| **CP-04** people, roles, reports, access | Leave, archive and restore; roles on the identity function (#2) with compare-and-set; invites stored as hash and tail; report decisions atomic (#4) and conflict-safe; member actions under O7; Verse reports; channel access approve, decline and withdraw; roster and member context per tier (notes never served); assignment through the HTTP schema; mark reviewing; escalate (owner-only resolution); restricted channels | **D** PW 109/109 (L, A, R, I, D, M, F, C, P, S, X, V, G1–G8, G23, SR-CHANNEL-KIND-01 with its alias boundary); role identity; ReportDecision T1–T6 |
| **CP-05** resources, media, appearance, lifecycle | Create, edit, visibility, attach, archive, restore and remove; keyed creates with settlement (#5); held uploads re-queued from stored bytes; design visuals upload → screen → release → live; the admin config route (customize, reset, Reader identity, search image); add-on lifecycle; packs for the recipe only (O10) | **D** RI, DU 31/31, AdminConfig, outlet 17/17, Reader curator 6/6; **I** packs 59/59 |
| **CP-06/07** information and recipe controls | Insights per recipe, real serializer (N/A kept distinct); Health availability and freshness; Activity authored vs system; the true Setup count (owner only); declarations applied (O13, no `autoFocus`) and carried to existing Verses by item 14; Reader and Showcase work creation; Showcase work mutations; Reader feature; Hub rooms and channels field by field | **I** Increment4, setup-summary contract 8/8 (5/8 on the old client); **D** item 14 K1–K7 9/9, WorkCreate W1–W5, showcaseWorkMutation 26/26, readerWorkMutation 13/13, PW C1–C7, G23 |
| **CP-08** withheld items | W-1 diagnosed (human-review hold as designed; the author sees `media_held`); W-2 source-fixed, enabled only after #1's live receipt; W-4 recovered fixes consumed once (POS, FAV, NOTES) | the contracts; **D** for W-2's admission chain |
| **CP-09** proof | The population inventory: the server answers depend on recipe × tier × capability only. The combined 142-row proof table with the three gates and the A16 task results (#966) | `cp09-population-inventory.md`, `cp09-proof-table.md` |
| **CP-10** release | The runbook: migrations #1–#5 in order with checks and data-preserving rollbacks, old-client compatibility, item 14, E1/E2, deploy-verified checks, phone smoke, standby | `release-proposal-stage2.md` |
| **Freeze** | Reconciled with every client round; 9813/9813 on `ac94b2eb` and on `02a61e7b` with this backend (`625ad32b` checked in turn 40) | Phase 2 and the source contracts on the combined tree |

**Baselines:**
- Backend vitest 2925/2931: 6 inherited failures (SR-TEST-INH-01), none new.
- `checkLegalRelease`: 4 inherited issues; `activationAllowed=false`.

## 2. Deferred-with-disposition (named limits, not closed)

| ID | What | Why not now | Disposition |
|---|---|---|---|
| G11 | Resource paging and search on a database | Both use PostgREST `or()` trees, which `pgRestSubset` doesn't parse | I (RES-PAGING tests); a harness extension later |
| G13 | Pack list, preview and import on a database | Pack catalog and import tables are outside the proofs | I `resourcePacksContract` 59/59 |
| G14 | The add-on offer filter (`409 SERVICE_NOT_OFFERED`) on a database | Function-level outlet proof only | I S11 fixtures |
| G15 | Reader notes refusal on a database | The Reader notes tables are outside the proofs | I C6-S2-RNOTES; observed refusing on the iPhone (#962) |
| G17 | The work-create route layer (authority, screening, Showcase image binding) | The service is D; the route stack isn't in the harness | I ReaderCreateReplay and Showcase SC-OP |
| G18 | The `setup_summary` read on a database | The recipeState route reads many tables | I Increment4 and the setup contract |
| G19 | Metric reads on a database | The telemetry rollups are outside the proofs | I INSIGHTS 3/3 (real serializer) |
| G20 | The audit read projection on a database | The writes are D; the read projection is I | I (turn 2 ACT) |
| G21 | The comments setting route on a database | It runs on Main's card loader (outreach guard, containment, publications, friends, `or()` seat filters) | Table D (B5 D8); route I; observed on both phones |
| G22 | The About and profile read projection on a database | It runs on the enter projection | I (C6-S2-ABOUT, TERM-04); observed on both phones |
| SR-ORPHAN-VIS-01 | Replaced creation visuals are not removed | Removing them deletes bytes an earlier config revision may still reference | Harmless today (unlisted; the generic routes refuse them); a Design-side cleanup with a reference check, later |
| CP06-INFO-LEGACY-01 | The legacy `OPEN_VERSE_INFO` handler copies the panel-open path without its shell and its PANEL_DISABLED refusal | Delegating changes a frozen body hash; no command emits that intent now | One freeze delta whenever android delegates it |
| CP06-ATTN-REVIEWONLY-01 | A review-only custom role sees no "Reports needing you" count | The count rides the analytics read; a separate count read is a contract change | Reports stays reachable; no false claim |

Also named, not server-closable here:
- **Health "current" (E2):** needs E1 at release, then a live read.
- **Item 14's live counts:** the release `plan`.
- **Live W-2 enabling:** after #1's receipt.

## 3. What this statement does not claim

- **Installed behaviour on either phone (P):** that is android's and the iMac's (CP-09 gates).
- **Owner acceptance (B6-2.14).**
- Any production state.
- **The cumulative iMac review of S2-25..S2-28 (#943)** is still to come. A finding there is answered in the final source before this statement is declared.
