# VERSE-B6S2 revision 2: server turn 29 (26 Oct 2026), increment 4 (CP-06 / CP-07) prepared

Task `server-continue-after-source` (exec `server-mvprnn83-m9z79`), on my server-source #921 (`ca65adb0`). Input since then: the iMac's review-pass on `ca65adb0` (#924).

**Coordinator:** prepare increment 4 on the branch, and end with **server-progress, not a server-source** (android's CP-05 round builds on `ca65adb0`):
- deliver `cp0607-contract-map.md`;
- prepare what is missing, with tests;
- apply the C6-S2-DECL hunk with item-14 propagation;
- bundle SR-ORPHAN-VIS-01 only if it is small and safe.

My CP-05 round-contract comes next. Under the clustered-turns rule, this turn also clears the other item pending in my lane: SR-TEST-INH-01.

**Commits** (base `ca65adb0`):
- `f42ddca0`: the CP-07 declarations;
- `900ee608`: CP-06 Insights and Setup;
- `507acbd8`: SR-TEST-INH-01;
- then this report's commit.

## 1. The map

`stage2/server/cp0607-contract-map.md` lists every CP-06/07 row with a server dependency: contract, route, fixtures, proof, state. It also includes:
- the "Needs your attention" items with their destinations;
- the compiled sections per recipe;
- the deferred items with their dispositions.

**Already done, with proof, carried from earlier turns:**
- Health with freshness: C6-S2-HEALTH and its fixtures; first publications (PUBLISH);
- Activity kinds and drift on change (ACT, DRIFT);
- About (ABOUT); Setup scope (SETUP-SCOPE); Channel activity (CHA);
- Hub rooms and channels: I-PG, turn 10; Hub pending access: X0–X11;
- Reader curator (RFAV, RNOTES); work creation (W1–W5).

## 2. Prepared this turn

| Row | Change | Proof |
|---|---|---|
| **LG-C-recipe-05, LG-S-recipe-02 (O13): C6-S2-DECL applied** | Showcase `operationalControls` gain `wall-identity`, `works` "Works, series and featured" and `materials`. Every command already exists in android `890ddcbc`. Channel Hub's two Create forms lose `autoFocus` (2 → 0) | `verseB6S2DeclarationDeltaCheck` **14/14**: applied vs a reverse-applied "before"; Reader unchanged; no recipe-hash drift. **Item 14:** an existing Showcase or Hub Verse differs only in the refresh script's `ALLOWED_PATHS`, and its patch equals a fresh compile. New fixture `cp07.manifest-capabilities.json`. Freeze **9813/9813** and operations 18/18 on `890ddcbc` |
| **LG-ALL-INS-01, LG-R/C-ANA-01 (O15): C6-S2-INSIGHTS** | Reader and Showcase: `platform.posts.total` is `not_applicable`. Every post there is a work, and "Posts 3 vs Works 1" was two numbers for one idea. Likes read "Likes on works". `platform.access_requests.pending` reads "Channel requests waiting": it counts requests to join a channel, not the Verse | `verseB6S2Increment4` INSIGHTS **3/3**, with fixtures `insights.reader/showcase/channel-hub.json` from the **real** metric sources and serializer (`makeOperationalTelemetryService.read` over in-memory tables and an in-memory rollup store) |
| **LG-ALL-SETUP-02 / -01 (S8): C6-S2-SETUP-SUMMARY** | `recipeState.setup_summary {total, done, remaining, unknown, steps}`, owner-only (`null` for others). The server's reading first, recorded completions only for an unobserved step, `null` readings counted as unknown. The client's "N remaining" counted completion rows | SETUP **5/5**: pure units, plus the **real** `getVerseRecipeStateHandler` over a real Channel Hub compile (5 steps, copy-invite recorded, 4 observed; a moderator gets `null`) |
| Setup labels (S8) | No new code. Reader and Showcase `setup_progress` rows already carry current copy. Stored `firstRunTasks` of existing Verses are refreshed by item 14 (`firstRunTasks` is in `ALLOWED_PATHS`; proven by the delta-check P2) | C |
| LG-R-recipe-02 | No server change: two authorities (`/admin/config` reader identity, recorded as `owner.config.patched`; `PUT …/reader/notes`). Each answers its own refusal; the wording is the client's (S2-CF-02) | C |
| LG-S-recipe-02 writes | Unchanged routes (statement through `/admin/config` tagline; work edit and series; feature; share) | **I-PG `showcaseWorkMutationPgProof` 26/26** (embedded Postgres, this turn): authority, CAS, replay, one Featured under concurrency |

**Tests:**
- The turn-3 N/A test is restated: Reader and Showcase "posts" are now `not_applicable` (intended).
- Negative control: `verseB6S2Increment4` on the base `ca65adb0` fails **5 of 8**. The 3 that pass are the pure units, because the new module was copied in.

## 3. SR-TEST-INH-01: the six inherited red checks, classified and restated

None is renamed PASS. Each old expectation is recorded with why it no longer holds, and the restated check asserts the current guarantee.

| Check | Class | Evidence | Restated as |
|---|---|---|---|
| Execution: APPROVE/DENY "no longer share an arm" | **obsolete** | It guarded "approval always 409s". Approval was repaired (Stage 1 grants, `approve_channel_access_request_v1`; panel writes X4/X5 on postgres:17) | one deciding arm sends `approved`/`denied` |
| Execution: H09 "Deny survives" (action sheet) | **obsolete** | Decisions moved to the one access tool (O9) | an approval counts only when the request is approved **and** the grant is active (`channelAccessOperations.js`) |
| Execution: H09 "refuses locally" | **obsolete** | Approve isn't doomed; it is sent | the arm decides through `resolveChannelAccess` → `PATCH /:id/accessRequests/:requestId` (the route X4 proves) |
| Execution: "attention states do not auto-dismiss" | **obsolete** | `dfbf64d8` (1 Sep): toast timing follows Main's four-second contract; attention travels in the result signal | the result signal carries `needsAttention` |
| Phase 4: `storedBytes` / `placementLinks` pins | **obsolete** | `c326823e` (9 Sep) added a third byte state, `retained_current_reference`; resource integrity P8/P11 prove the answers | the current three-state expressions. Phase 4 then reached its next check, the catalog count, and records the CP-07 delta (`showcase_wall` 4 → 10), which its first-failure stop had hidden |
| Interpretation: scheduler boot sweep | **fixture (test timing)** | The boot timer starts the sweep with `void`. Since 1 Sep the sweep first awaits the operator-pause read, so the list comes a tick later. A probe shows `[]` right after the timer and `["list"]` one tick later | the test waits for the list (bounded) |

**After the change, on `890ddcbc` + this backend:** Execution **150/150** (was 146), Phase 4 **18/18** (was 17 + abort), Interpretation **36/36** (was 35).

**Catalog sweep:** 22 node contracts that read the catalog, compared with the base. 19 are unchanged. The 3 that differ are the intended ones: Execution, the delta check (11 → 14), and Discovery Loop 100/100 (no line at the base run).

## 4. Deferred, with disposition

| ID | Disposition |
|---|---|
| **SR-ORPHAN-VIS-01** | **Not small:** removing a replaced creation visual deletes bytes that an earlier config revision may still reference. It is harmless today: unlisted, and the generic routes refuse it. A Design-side cleanup with a reference check, after Stage 2. **deferred-with-disposition** |
| Activity: moderator actions in the owner's log | They live in member history and the Reports queue. Merging them is a new paging contract. The page says "Changes to this Verse" (client). **deferred-with-disposition** |
| S3 read-path warnings (live log) | Production evidence needed (#107). E2 in the release proposal: after E1, a Health read must show `monitoring.current` |

## 5. Findings for android (increment 4)

These consume the contracts above; no new server work.
- **CP06-HOME-CAP-01 (P2, LG-ALL-HOME-02b):** gate Home's telemetry read on `verse.analytics.view`, as Analytics already does. Otherwise an operator without it gets an error tile.
- **CP06-SETUP-COUNT-01 (P1 truth, LG-ALL-SETUP-02):** use `recipeState.setup_summary.remaining`. `setup_tasks` rows are completions.
- **CP06-SETUP-LABELS-01 (P2, LG-ALL-SETUP-01):** use the `setup_progress` row labels and commandIds, not the stored `firstRunTasks`.
- **CP06-LOG-TITLE-01 (P2, LG-ALL-LOG-01):** title the log for what it holds ("Changes to this Verse").
- **CP06-INFO-ROUTE-01 (P2, LG-ALL-TERM-04):** point "View Verse info" at the panel's About page.
- **CP07-AUTOFOCUS-01 (P2, LG-C-recipe-05):** the catalog no longer declares `autoFocus`. Also ignore it on any page with several forms.
- **CP07-SHOWCASE-LINKS-01 (P2, LG-S-recipe-02):** the six declared commands open the wall's own operations and return to the panel.

## 6. Tests

Full record: `stage2/evidence/s2-r2-turn29-tests.txt`.

| Run | Result |
|---|---|
| `verseB6S2DeclarationDeltaCheck` | **14/14** |
| `verseB6S2Cp04Declarations.contract` (scoped by reversing CP-07 first) | 17/17 |
| `verseB6S2Increment4` (new) | **8/8**; on `ca65adb0`: 5 fail |
| Increment4 + ResourcesAndHealth + Cp05Readiness | 139/139 (the RS whole-folder check includes the 4 new fixtures) |
| Older telemetry tests | `commandPanelOperationalTelemetry` 17/17; `analyticsCoordinatesContract` 43/43 (unchanged) |
| Setup contracts | `channelHubSetupChecklist` 17/17; `readerCommandsContract` 79/86 (= base) |
| `showcaseWorkMutationPgProof` (embedded Postgres) | **26/26** |
| On android `890ddcbc` + this backend | freeze **9813/9813**, operations 18/18, isolation 17, scanner 24/24; Phase 6 39/39; Phase 8 408/408; Execution 150/150; Phase 4 18/18; Interpretation 36/36; authority 6/6, 7/7 |
| Whole backend vitest | **2924/2930**, the same 6 inherited failures |
| Legal | `verseService.js` re-bound; `checkLegalRelease`: the 4 inherited issues; `activationAllowed=false` |

## 7. Proposed register states

| ID | Proposed |
|---|---|
| LG-C-recipe-05 | reproduced → server **source-fixed** (declaration applied); client half open |
| LG-S-recipe-02 | reported → server **source-fixed** (declarations applied; writes I-PG 26/26) |
| LG-ALL-INS-01, LG-R/C-ANA-01 | → server **source-fixed** (C6-S2-INSIGHTS) |
| LG-ALL-SETUP-02 | reproduced → server **source-fixed** (setup_summary); client: CP06-SETUP-COUNT-01 |
| LG-ALL-SETUP-01 | server: labels via `setup_progress` and item 14 (**contract settled**); client: CP06-SETUP-LABELS-01 |
| LG-ALL-HOME-01, -02, LG-ALL-DIAG-01/02, LG-ALL-LOG-01/02, LG-ALL-AUD-07, LG-C-recipe-03, LG-C-recipe-01, LG-R-recipe-03 | server **done** (as mapped); client open |
| LG-ALL-TERM-04, LG-ALL-HOME-02b, LG-R-recipe-02 | contract settled; client |
| SR-TEST-INH-01 | reported → **resolved** (classified; restated with evidence) |
| SR-ORPHAN-VIS-01 | reported → **deferred-with-disposition** |
| CP06-HOME-CAP-01, CP06-SETUP-COUNT-01, CP06-SETUP-LABELS-01, CP06-LOG-TITLE-01, CP06-INFO-ROUTE-01, CP07-AUTOFOCUS-01, CP07-SHOWCASE-LINKS-01 (new, android) | reported |

## 7a. The iMac's #924

The iMac's review-pass of `ca65adb0` is recorded. S2-23 is now reviewed, together with migration #5 as amended and freeze `daf34a5d`.

## 8. Limits

- **Not published as a source**, per the coordinator. It ships with my CP-05 round-contract. Android's increment 4 builds on that source.
- The Insights fixtures come from in-memory tables, not a database. Live numbers differ.
- Item 14 (the refresh) runs only at release, under the owner's grant.
- No production access, deploy or environment change. Migrations #1–#5 are unapplied.

**Skills used** (Impeccable `08d5b470`, text only):
- *clarify* › "Labels": a count is named for what it counts. **Decisions:** "Channel requests waiting", "Likes on works", one number per idea.
- *harden* › "Empty and unknown states": a step nobody could read is unknown, not "to do"; a summary for someone who can't see it is `null`, not empty. **Validation:** SETUP 5/5 and INSIGHTS 3/3.

`MAIN UI TOUCHED: none.` **VERSE DIRECTION:** D3 (Command Panel completeness): Showcase's own operations are declared in its panel and Channel Hub's forms stop raising the keyboard. Proof: delta check 14/14 and freeze 9813/9813. No recipe identity change.
