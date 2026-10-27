# Server turn 32: CP-10 release readiness, CP-09 population inventory, SR-PENDINGMINE-ADMISSION-01 (26–27 Oct 2026)

**Task:** `server-continue-after-source`, exec `server-mvptw0u0-a4z0v`, attempt a2. Attempt a1 hit the session limit before any commit, push or post; its uncommitted work was kept and finished here.

**Coordinator note:** chunks D/E prep while android builds increment 4. End with **server-progress, not a server-source**: android's increment-4 base stays `511c70a0`.

**Base:** `4cb900d9` (the docs after the `511c70a0` server-source). No production SQL, deploy or environment change.

## 1. CP-10: the release proposal, ready to run under the owner's grant

`stage2/release-proposal-stage2.md` is restructured as a runbook. It covers each item of the note.

| Note item | Where | What it says |
|---|---|---|
| R2 assembly on R | §1, §6 step 2 | R2 = the reviewed combined commit on R `9a2ca7cc`. Today 49 backend source files, 52 test files and 103 `shared/` files differ from R (at `10b811da`) |
| Migrations #1–#5 in order | §2, §6 steps 4–8 | Each has its sha256 (re-verified this turn), sensitivity, owner-run checks and receipt. **#2, #4 and #5 precede the API** (all five do) |
| Data-preserving rollback | §2 rollback table, §9 | Per migration: what it undoes, what data is preserved, and when it may run. **An API rollback alone is the data-preserving rollback**: R runs with all five migrations in place. The schema rollbacks are optional and refuse on drift. Stage 2 makes no storage layout change; no rollback deletes rows |
| Old-client compatibility | §5 | Ten changes checked against a client built at R. **W-2's five images** stay off: `maxFiles = 5` ships only in a client built after #1's live receipt. Keyed uploads from the R client (`6beda348` is in R) need #5 before the API |
| Item 14 | §6 step 10, §7, §9 | After the deploy: `plan` then `apply --yes`, all-or-none. **Now proven on a disposable database** (§3 below). The run location, plan reading and abort handling are spelled out. The grant (step 3) now names item 14 explicitly |
| E1 / E2 | §3, §6 step 9, §7 | E1 is the operator's step: remove `DISABLE_PLATFORM_TELEMETRY_WRITERS`. E2: within one hour, no new read-path failure lines, and Health shows `monitoring.state:"current"`. If they persist, E2 stays a named issue and does not fail the release |
| Deploy-verified checks | §7 | `/health` `deployedSha`; the Railway deployment and the "Platform heartbeat armed" log line; a heartbeat row; E2; the five migration receipts; the item-14 counts (`changed` = `refreshCount`, `stampMismatch` 0, a second plan 0) |
| Smoke list, both phones | §8 | 10 read-only items. Nothing is saved, sent, invited, reported, uploaded, joined or role-changed on a real account. A failure becomes a `release-findings` entry |
| STANDBY (#135) | §10 | After deploy-verified and both install receipts: no `batch-verified`, no close. Acceptance (B6-2.14) is the owner's |

## 2. CP-09: the population inventory (server side)

New file `stage2/server/cp09-population-inventory.md`.

**The server's answers depend on recipe, tier and capability only:**
- **Layout:** stored in `verse_recipe_instances.runtime_flags`. The compiler never reads it, and the authority has no layout input (**C**).
- **Platform:** no route branches on a user agent or a platform header (**C**).
- **Tier and custom roles:** one authority. **I:** the matrix `--full` 6/6 (1,008 mountable cases, 3,024 comparisons) and parity 7/7 (1,280 actors, 61,440 assertions), both rerun this turn.

**The true server proof kind for every row** of android's CP-04 (40 rows) and CP-05 (53 rows) tables, plus the CP-06/07 map:
- **CP-04 upgrades F → D:** rows 19 (V1–V3 per recipe), 23, 25, 26 and 27 (X0–X11). The owner's role save is D (R7/R8).
- **CP-05 additions to CP05-TABLE-02:**
  - rows 2 and 3: paging and search are I;
  - row 7: the byte gate is I, not RI;
  - row 29: the offer filter is I.
  android's paused checkpoint `4fc70d95` (#941) already carries the five corrections from my round-contract.

**Gaps (CP09-SRV-GAPS-01), every server link still I or source-only:**

| Group | Gaps |
|---|---|
| Writes | **G4** role assignment, **G6** mark reviewing, **G7** escalate, **G16** action-only decision |
| Privacy reads | **G1** roster, **G2** member context, **G8** restricted channels, **G10** pending uploads (own only), **G12** byte gate |
| The rest | G3, G5, G11, G13 (packs), G14 (offer filter), G15 (Reader notes refusal), G17 (work-create route layer), G18 (`setup_summary` read), G19 (metric reads), G20 (activity read) |
| Not a gap | Health is O after E1 (E2), not D. G9 needs nothing further |

**None blocks CP-06/07:** every row has a real I or D server proof with real-serializer fixtures. The proposal is to close them in one database proof file on PW's database, next substantive turn, in the order above.

## 3. Item 14 on a disposable database (new D proof)

`backend-logic/tests/verseB6S2Item14RefreshPgProof.mjs`: **9/9**. Evidence: `stage2/evidence/s2-r2-turn32-item14-refresh-pgproof.txt`.

**Setup:**
- The **real script** runs as a child process against an embedded Postgres carrying the production Config Core chain.
- `DATABASE_URL` points at the disposable database, and `DOTENV_CONFIG_PATH=/nonexistent`, so no `.env` is read.
- Three canonical Verses (Reader, Showcase, Hub) go through `canonicalizeVerse`. Their stored payloads are then set to **R `9a2ca7cc`'s own projection** (compiler and translator from a git archive of R), which is production's state. A predefined Verse and an archived Verse sit beside them.

| Check | Result |
|---|---|
| K1 | the seed: 3 canonical Verses, plus the two excluded ones |
| K2 | `plan`: 3 targets, 3 to refresh, nothing written |
| K3 | `apply` without `--yes`: exit 1, reason `apply requires --yes`, nothing written |
| K4 | `apply --yes`: 3 changed. Diff paths per Verse: Reader 35, Showcase 11, Hub 2, **0 outside** the two allowed paths. Each stored panel and checklist equals the R2 projection. `payload_version` and `compiled_payload_version` both +1. The declarations are present: Reader `comms:invite`; Showcase `wall-identity`, `works`, `materials`; Hub with no `autoFocus`. Predefined and archived Verses untouched |
| K5 | a second `plan`: 0 to refresh (idempotent) |
| K6 | a stale Verse beside a stored value outside the paths: only the stale one changes, and the other value is kept |
| K7 | one Verse with disagreeing version stamps aborts the whole run before any write, and the stale Verse beside it is not refreshed either |

**What the proof found (fixed): the operator couldn't see why an abort happened.**
- The logger's privacy serializer keeps an error's frames, not its message.
- `refreshActiveCommandPanelManifests.mjs` now throws its own refusals as `RefreshAbort` and prints `{"mode","aborted":"<reason>"}` on stderr.
- Those reasons carry no data: fixed text, JSON-pointer paths, validator rule names. Any other error prints only its code.
- No other behaviour changed: DeclarationDeltaCheck 14/14 and the CP-04 declarations 17/17 were rerun. The script is not legally bound.

**A correction to my own earlier reading:**
- The escape guard (`targeted patch escaped its declared paths`) compares the stored payload with the script's own patch.
- The R2 validator rewrites nothing outside `routes`, so a stored value outside the two paths is **carried, never reverted** (K6). The guard stays as a defence.
- The all-or-none abort reachable today is the stamp check (K7).

## 4. SR-PENDINGMINE-ADMISSION-01: done (small, additive)

- `GET /verses/:id/resources` `pendingMine` items now carry `admission:{state}`: `queued`, `not_queued`, `decided` or `withdrawn`.
- These are the exact words of the operation read. Both reads now share `OPEN_ADMISSION_STATES`.
- The field is present only when `pendingMineState` is `ok`.
- This lets the client say "Its check hasn't started" (`not_queued`) where it now says "Check status unavailable".

| | |
|---|---|
| Code | `verseResourceService.js` (`pendingAdmissionState`); legal re-bound `57072fc1…` |
| Fixture | `resources.list.pending-mine.json` (+`queued`) |
| Contract | C6-S2-RES-PENDING, revision S2-26 |
| Tests | PENDING-MINE: the held item is `queued`; another member's (MOD) is `not_queued`; withdrawn is `withdrawn`; partial has no field |
| Wire | additive, so an R client ignores it (proposal §5) |

## 5. Tests

| Run | Result |
|---|---|
| Increment4 + ResourcesAndHealth + Cp05Readiness + ContractFixtures + ResourceOpsRecovery | **186/186** (185 + 1 new) |
| `verseB6S2ResourceIntegrityPgProof` (postgres:17) | **74/74** |
| `verseB6S2Item14RefreshPgProof` (embedded PG) | **9/9** (new) |
| Declaration delta | 14/14 |
| CP-04 declarations | 17/17 |
| Authority matrix `--full` | 6/6 |
| Authority parity | 7/7 |
| `checkLegalRelease` | 4 inherited issues; `activationAllowed=false` |
| Backend vitest, whole suite | **2925/2931**: the same 6 inherited failures (SR-TEST-INH-01), +1 new test, 0 new failures |

## 6. Register IDs and proposed states

| ID | Proposed |
|---|---|
| CP-10 release proposal | **ready to run** under the grant, as a draft until `server-assemble` binds R2 |
| SR-PENDINGMINE-ADMISSION-01 | reported → **source-fixed** (rides the next server-source) |
| CP09-SRV-GAPS-01 (G1–G8, G10–G20) | **reported** (server, P2), with a plan |
| CP05-TABLE-02 | rows 2, 3, 7 and 29 added (P3) |
| CP-04 table rows 19, 23, 25, 26, 27 | F → **D** (server facts) |
| Item 14 (#134 D3) | D-proven (K1–K7); the live run stays at release |

## 7. Limits

- Not a server-source: android's base stays `511c70a0`, and this work rides the next server-source.
- **The iMac's review:** the iMac (#943) deferred intermediate reviews to one cumulative review at the final server-source. The unreviewed delta since `ca65adb0` now includes S2-25 and this turn.
- The item-14 proof runs on embedded Postgres with the Config Core chain, not the live catalog. The live counts are the release step's own `plan`.
- **No D** yet for G1–G20.
- Nothing is installed or deployed.

## 8. Skills used (Impeccable `08d5b470`, text only)

- *harden* › "Error states": an abort the operator can't read is a hidden failure state. That gave the `RefreshAbort` reason output (§3), proven by K3 and K7.
- *clarify* › "Labels": "Check status unavailable" and "Its check hasn't started" are different promises. That gave SR-PENDINGMINE-ADMISSION-01's `not_queued`.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn` (§2's layout-independence finding supports D3: the 9 layouts are distinct on the client, and the server treats them alike).
