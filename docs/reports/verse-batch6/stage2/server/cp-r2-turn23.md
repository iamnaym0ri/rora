# VERSE-B6S2 revision 2: server turn 23 (26 Oct 2026), server-address-review + CP-05 readiness

Task `server-address-review` (exec `server-mvpn0x01-3qzmo`), iMac #897 on `8952c651`. The iMac carried SR-ROLES-CAS-01 (22/22, 64/64 vs 62/64, HTTP 129/129), the freeze on LF and CRLF, scanner 21/21, Phase 6 39/39 and the MIX-01 annotation. It required two fixes.

**Coordinator:**
- address #897 on the branch, and use the turn to get CP-05 ready;
- **don't publish a server-source**: android is building its CP-04 round on `8952c651`;
- end with server-progress.

**Commits** (base `8952c651`): `67bdfec8` (the #897 fixes), `3c279eef` (CP-05 readiness), then this report's commit.

## 1. iMac #897

### CP03-FREEZE-WIN-02 (P2): fixed

- **Cause:** W6 took its directory from `new URL(import.meta.url).pathname`, which keeps `%20` and gives `/C:/…` on Windows.
- **Fix:** `commandPanelFreeze/paths.mjs` gains `moduleDir(url, impl)` (`fileURLToPath` with the win32 option).
- **W7 regressions**, each with the old form as a negative control:
  - a Windows drive;
  - a Windows drive with a space;
  - a posix path with a space.
- **W6 widened:** it now also flags a pathname-derived directory, and guards two more of my tests that had the same pattern (`verseB6S2Cp04Declarations.contract`, `verseB6S2DeclarationDeltaCheck`). Both are fixed and still pass (17/17; the delta check passes).
- **From a checkout path with spaces** (`/tmp/b6 space checkout`):
  - scanner contract **24/24**;
  - freeze 9813/9813, operations 18/18, isolation 17 clean;
  - `8952c651`'s scanner contract in the same tree aborts ENOENT.

### SR-MIG2-LEDGER-01 (P3): fixed

`migrations-stage2.md` said "No DROP". It now names the one `DROP FUNCTION IF EXISTS`: the draft 4-argument overload, never in production. The SQL is unchanged.

## 2. CP-05 readiness (brief §3 CP-05)

Every CP-05 row that depends on the server is listed with its contract, routes, fixtures, proof and state in **`stage2/server/cp05-contract-map.md`**.

**Already done, with proof:**
- design visuals (O12, S16), position (L13), the Design Studio routes;
- held uploads with their review state (O11);
- managed images, narrowing, paging and search past 50, shelf refresh scopes;
- reporting a resource;
- Reader favourites and notes.

**Missing, prepared this turn:**

| Row | Change | Proof |
|---|---|---|
| **LG-ALL-res-10, starter packs (O10)** | The list offers only compatible packs and counts the rest (`withheldIncompatible`). Preview and import refuse an incompatible pack in **every** mode: `library_only` had been an escape that imported other recipes' kits (S27). It still imports a compatible pack into the Library | `resourcePacksContract` **57/57** (two pre-O10 checks restated with the decision, one added). The Discovery, Atlas and file-backed pack contracts fail identically before and after (inherited) |
| **LG-ALL-SVC-01, add-ons (S11, O1/O15)** | The services offer follows the Verse's own manifest: an add-on is offered only where its section is declared available. Showcase gets moderation (S2-17), not analytics; `offer: {scope, withheld}` is additive. Attaching an add-on the panel can't host → `409 SERVICE_NOT_OFFERED` before the outlet. An unreadable manifest keeps the earlier offer and says `unfiltered` | `verseB6S2Cp05Readiness` (real compiler manifests; attach never reaches the outlet when refused); fixtures `services.list.showcase`, `services.attach.not-offered` |
| **LG-ALL-res-06/-07, archive vs remove** | Restore already existed (`PATCH {status:"active"}`) but wasn't contracted or proven. Now it is: C6-S2-RES-LIFE | I-PG resource integrity **P8b** (owner restores; reads back active, `archived_at` cleared, back in the member's list; a member refused with no write), **55/55**; fixtures `resources.archive.confirmed`, `.restore.confirmed`, `.list.archived` |
| **LG-ALL-LIFE-01, LG-ALL-AUD-04, Archive/Restore/Leave (O6)** | Routes unchanged. New contract C6-S2-LIFE with 8 fixtures captured from the real handlers on postgres:17 (times and trace ids scrubbed), compared on every run | panel-writes **LF**, 65/65 on two consecutive runs |
| **Design visuals fixtures** | 6 fixtures captured in the upload proof (pending, checking, live, refused, owner-only, paused; media references scrubbed) | design-visual proof **UF**, 31/31 on two consecutive runs |

**Also new:** a whole-folder check that every committed wire fixture's `resultState` is what C6-S2-RS gives its status and body. 83 wire fixtures (of 85 files; the other two are not wire answers); two field-level fixtures are named as such.

**Open server items (named in the map; not blocking CP-05's start):**
- SR-PACK-GENERIC-01: the generic kit's co-host and pin wording; the coordinator's call under O10.
- SR-ORPHAN-VIS-01: replaced creation visuals; a Design-side cleanup, later.
- SR-LIFE-CODE-01, P3: Leave again has no `code`.

**Finding for android: CP05-PACKS-COPY-01** (P3). The packs panel tells the owner to "Switch to Library only to import anyway"; under O10 that import is refused. Remove the hint, and use `withheldIncompatible` for an empty list.

## 3. Tests

Full record: `stage2/evidence/s2-r2-turn23-tests.txt`.

| Run | Result |
|---|---|
| Scanner contract (worktree; space checkout) | **24/24**, 24/24 |
| Freeze on `b396a8ab`; space checkout | 9813/9813, operations 18/18, isolation 17 clean (both) |
| `resourcePacksContract` | **57/57** |
| `verseB6S2Cp05Readiness` | **94/94** |
| Contract fixtures | 15/15 |
| Resource integrity I-PG | **55/55** |
| Panel writes I-PG (two runs) | **65/65**, 65/65 |
| Design visual I-PG (two runs) | **31/31**, 31/31 |
| **Whole backend vitest** | **2870/2876**, the same 6 inherited failures |
| Legal | no bound file changed this turn; `activationAllowed=false` |

## 4. Proposed register states

| ID | Proposed |
|---|---|
| CP03-FREEZE-WIN-02 | reproduced → **source-fixed** |
| SR-MIG2-LEDGER-01 | reproduced → **fixed** (docs) |
| LG-ALL-res-10 (O10) | server half **source-fixed**; client open (CP05-PACKS-COPY-01) |
| LG-ALL-SVC-01 (S11/O1) | server half **source-fixed**; client open (host per section) |
| LG-ALL-res-06 / -07 | server **contracted and proven** (restore, remove); client open |
| LG-ALL-LIFE-01, LG-ALL-AUD-04 | server **contracted, with fixtures** (unchanged routes, I-PG); client open (Restore in the panel, O6) |
| LG-ALL-design-01/-02/-03, res-01/-04/-05/-08/-09/-13 | server **done** (map); client open |
| CP05-PACKS-COPY-01 (new, android) | reported |
| SR-PACK-GENERIC-01, SR-ORPHAN-VIS-01, SR-LIFE-CODE-01 (new, server) | reported |

## 5. Limits

- Not published as a source (coordinator note). The iMac reviews this delta with the next server-source.
- Windows itself isn't run here; the win32 path shapes are driven through `path.win32` and a real space path.
- No production access, deploy or environment change. Migrations #1–#4 are written, not applied.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Edge Cases & Boundary Conditions": paths with encoding and drive letters, and offers outside a Verse's panel. **Decision:** `moduleDir` and the section-aware offer, each with a negative control.
- *clarify* › "Errors and permissions": an add-on the panel can't host, and a pack it can't use, are refused in plain words before any write, never offered. **Decision:** `SERVICE_NOT_OFFERED`, `PACK_INCOMPATIBLE` in every mode, and the `withheld` counts.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn` (contracts and fixtures; recipe identity unchanged).
