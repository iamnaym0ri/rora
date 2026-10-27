# VERSE-B6S2 revision 2: server turn 27 (26 Oct 2026), addressing iMac #916 on `e0854ff5`

Task `server-address-review` (exec `server-mvpqsvaw-3qlbf`). The iMac's review was changes-required on my turn-26 source `e0854ff5`: report `stage2/imac/server-review-e0854ff5.md` at `8fc9d172`, sha256 `b02cfc1b…`.

**Coordinator:**
- address #916 on the branch;
- end with **server-progress, not a server-source**: android is building CP-05 on `e0854ff5`, and a new source would make that base stale;
- the fixed source is published with my CP-05 round-contract;
- give android the exact client-facing delta (directive #139).

**Commits:** `7a50a15b` (code, tests, fixtures, the amended migration #5, legal), then this report's commit.

The iMac's passes carry by source equality, because the files they cover didn't change: the CP03-FREEZE-05 freeze, the C6-S2-RES-OPS normal paths, and Legal. Migration #5 changed (one added column), so its review covers that delta. Phase 6's product predicate is unchanged; only the control changed.

## 1. SR-RESOPS-03 (P1, privacy): fixed

**Cause:** `readResourceOperation` projected the row after only the operation-ownership check. `loadContext` computes authority but refuses nobody.

**Fix** (`verseResourceService.js`):
1. The settlement read requires **current create authority** (`canCreateResource`: owner, co-host, moderator, or a custom role with `verse.resources.manage`). That is exactly who could resend.
2. A committed item is projected only after the **ordinary read's gate** (`canViewResource`; managed images excluded).
3. Anyone else gets the create route's own `403 {code:"FORBIDDEN"}`. The answer is the same for committed and never-committed keys, so it is no oracle, and it implies no resend (a resend gets the same 403).
4. Another manager reading someone else's key still gets `not_found`, because keys are per creator.

**Tests:**

| Case | Result |
|---|---|
| Creator left (private Verse) | read 403, ordinary read 404, resend 403. Neither the body text, the title nor the id appears |
| Committed vs never committed | identical 403 bodies |
| Demoted to member | 403 |
| Visibility narrowed to owner-only (a moderator still manages it) | the read's resource equals the ordinary read's |
| Another manager | `not_found` |
| A member | 403 |
| Unchanged gates | anonymous 401, malformed id 400 |
| **I-PG P12** (postgres:17) | a real membership UPDATE to `left`: 403, nothing disclosed, no write statement; back in role, it reads `committed` |

## 2. SR-RESOPS-01 (P2): fixed

**Cause:** replay always built `outcome:{state:"completed"}`, and the read had no outcome at all. The requested placement wasn't recorded anywhere the read could see it.

**Fix:**
- **Recording the placement:** a keyed create now stores the placement it asked for, as `client_requested_placement jsonb` (`{scopeType, scopeId}` or NULL), in the same INSERT. Migration #5 is amended to add it, before any application.
- **Rebuilding the result:** replay and read rebuild it from the link table:
  - attached → `completed`, both parts applied, `changedScopes` names the shelf;
  - not attached → `partially_applied`, `reason:"REQUESTED_PLACEMENT_NOT_ATTACHED"`, `notApplied:["requested_placement_attached"]`;
  - unreadable link list → `links:null` (not `[]`), `partially_applied`, `reason:"PLACEMENT_STATE_UNAVAILABLE"`, `unknown:["requested_placement_attached"]`. If no placement was asked, the create is `completed` with `links:null`.
- **No new writes:** nothing is attached again, and nothing is written on replay.

The replay describes the placement **now**. That is the truthful settlement: if someone detached it since, it isn't placed. The original failure reason (e.g. `CHANNEL_SCOPE_NOT_FOUND`) isn't stored; the rebuilt reason says what is true now.

**Tests:**
- HTTP: 4 cases.
- **I-PG P12** on the real link table: the failed placement replays and reads `partially_applied`, with 0 write statements and 0 link rows. The attached one replays `completed` with `changedScopes`, still with 1 link.
- Fixtures `resources.create.replayed-partial` and `resources.operation.committed-partial`.

## 3. SR-RESOPS-02 (P1, truth): fixed; the recovery is defined

**Cause:** the replay treated a missing or unreadable admission as "not held" and answered `completed`. Nothing ever queued the check.

**Fix:**
- **Check state:** a held upload's check is read as `queued`, `decided`, `withdrawn`, `not_queued` (no record) or `unknown` (the read failed).
- **Replay, not queued:**
  - The server **re-queues the check from the exact stored object**. A new seam, `readResourceObject` in `shared/resourceStorage.js`, reads the stored bytes back for server-side use only.
  - So the admission's sha256 is the stored bytes', never the resend's. The real normaliser may re-encode, which is why the stored bytes are used. There is no second upload, and nothing is released (only the release transaction sets `clean`).
  - Answer: `pending:true`, `_moderation`, `admission:{state:"queued"}`, `outcome.recovered:["media_check_queued"]`.
  - If re-queuing fails: `503 MEDIA_ADMISSION_UNAVAILABLE` with `details:{committed:true, resourceId, held:true}`.
- **Replay or read, unknown:** `503 MEDIA_ADMISSION_STATE_UNAVAILABLE` with the same details. Nothing is re-queued: a finished admission would otherwise be resubmitted (`admitSlotMedia` salts a new revision).
- **The read** queues nothing. For an unqueued check it answers `admission:{state:"not_queued"}` and `outcome:{state:"partially_applied", reason:"MEDIA_CHECK_NOT_QUEUED", notApplied:["media_check_queued"]}`.
- **Withdrawn by the Verse:** never re-queued.
- **The first answer** gains the same `details` (additive), so a keyed client knows the item is stored and held.
- **Disposition when re-queuing keeps failing:** the item stays held (only its uploader sees it), and the person may remove it. There is no automatic release and no new upload.

**Tests:**
- HTTP: 7 cases. Storage stores different bytes from the request, and the ledger's sha256 is the stored bytes'.
- **I-PG P12** into the **real** admission ledger (MS01's `media_admissions` table, its CHECKs and its unique revision):
  - 503 with details; read `not_queued`;
  - the resend queues one `checking` row with the stored sha256: one upload, one storage read, still `removed`;
  - a further resend re-queues nothing (2 admission calls in total);
  - a double failure is 503 again, still held.
- Fixtures: `resources.create.admission-unavailable`, `resources.create.replayed-requeued`, `resources.operation.not-queued`.

## 4. CP05-PHASE6-02 (P3): fixed

The second negative control now appends the guard after the render, and asserts that the mutation really did so before using it:
- the guard index is greater than the render index;
- the guard appears exactly once.

Phase 6 is **39/39** on `6992502c` + this backend.

## 5. The client-facing delta (directive #139)

The exact table is in `contracts.md` › C6-S2-RES-OPS › "S2-23", with fixtures for each new answer. In short:

| What | Answer | Fixture |
|---|---|---|
| Read without create authority | `403 FORBIDDEN` (stop) | `resources.operation.refused-permission` |
| Replay of a failed placement | `200 partially_applied` | `resources.create.replayed-partial` |
| Read of a committed create | adds `links` / `changedScopes` / `outcome` / `admission` | `resources.operation.committed`, `.committed-partial` |
| First 503 when the check can't be queued | gains `details:{committed, resourceId, held}` | `resources.create.admission-unavailable` |
| Replay of that upload | `200 pending` + `recovered`, or 503 with details | `resources.create.replayed-requeued` |
| Read of an unqueued check | `admission.state:"not_queued"` | `resources.operation.not-queued` |
| Check state unreadable | `503 MEDIA_ADMISSION_STATE_UNAVAILABLE` | none |

The rest of C6-S2-RES-OPS is unchanged: keys, the 409s, legacy keys, the race, remove/archive replays.

## 6. Migration #5 (amended before any application)

| | sha256 |
|---|---|
| `B6S2_2026-10-26_verse_resource_operation_identity.sql` | `7d5509f1cf731b889699e2fc8c42dcff963252581b44cce904e9074ea9b40aff` (was `b8214b3a…`) |
| rollback | `ae7d54364fd288d7643fd936c3871ed12072d0aca682b78501d91181e5414e78` (was `6193ade8…`) |

- **Delta:** one more nullable column, `client_requested_placement jsonb`. No default, no CHECK, no backfill. The rollback drops it too.
- **Sensitivity:** still low and additive.
- **Proof:** P11 checks three nullable columns, with #5 applied twice; P12 reads the column back as `{"scopeId":"999","scopeType":"channel"}`.
- **Status:** written, proven, **not applied**. The release proposal (§2, the rollback row, the owner-run checks: three columns, the D-066 read) and the ledger are updated.

## 7. Tests

Full record: `stage2/evidence/s2-r2-turn27-tests.txt`.

| Run | Result |
|---|---|
| `verseB6S2ResourceOpsRecovery` (new) | **17/17**. On `e0854ff5`: 14 failed, 3 passed (the 3 guard parity, unchanged gates, and "withdrawn re-queues nothing") |
| Resource integrity I-PG (postgres:17) | **74/74**, twice (P12: 9 new). On `e0854ff5`: 64/67 (stops at the missing column). With the new migration file: **66/74**, 8 of 9 P12 checks fail |
| Fixtures + readiness + recovery | 29/29 + 106/106 + 17/17 = **152/152**. No request digest or stored placement in any fixture |
| Phase 6 | **39/39** on `6992502c` |
| Resource contracts | identical to `e0854ff5` (all inherited): R1 129/131, R6 30/33, R4 18/26, R5 0/1, packs 59/59, R3 8/12, HC-R2 16/27 |
| Whole backend vitest | **2913/2919**, the same 6 inherited failures |
| Legal | re-bound `verseResourceService.js`, `verseResourceModel.js`, `shared/resourceStorage.js`; `checkLegalRelease`: the 4 inherited issues; `activationAllowed=false` |

## 8. Proposed register states

| ID | Proposed |
|---|---|
| SR-RESOPS-03 | reproduced → **source-fixed** (I + I-PG, negative controls) |
| SR-RESOPS-01 | reproduced → **source-fixed** |
| SR-RESOPS-02 | reproduced → **source-fixed** (recovery defined: re-queue from stored bytes, typed 503s, held disposition) |
| CP05-PHASE6-02 | reported → **source-fixed** |
| CP05-RECOVERY-01 / C6-S2-RES-OPS | server **source-fixed** (S2-22 + S2-23); awaiting the iMac's delta review |
| Migration #5 | amended, written and proven; not dependency-live |
| CP05-RECOVERY-CLIENT-01 (android) | reported; now includes the S2-23 consumption |

## 9. Limits

- **Not published as a source**, per the coordinator. It ships with my CP-05 round-contract. Android keeps `e0854ff5` as its base and adopts the S2-23 delta from the contract.
- Storage and admission run against doubles plus the real ledger table. The worker, the release transaction and real storage reads are not exercised. `readResourceObject` against live storage is a release-smoke item.
- Not stored: the original failure reason of a placement. The rebuilt reason describes the placement now.
- No production access, deploy or environment change. Migrations #1–#5 are unapplied.
- Open, server: SR-ORPHAN-VIS-01, SR-TEST-INH-01.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Error states" and "Permission states": every part of a command that can fail or be unreadable is named, never folded into success. Authority is checked at read time, not taken from operation ownership. **Decision:** the `unknown`/`not_queued` states, the 403 gate, re-queuing from stored bytes. **Validation:** P12, HTTP 17/17, the negative controls.
- *clarify* › "Errors": each answer says what is true ("saved, not placed where you asked"; "stored and held, its check isn't queued"). **Decision:** the reason codes and `details.held`.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
