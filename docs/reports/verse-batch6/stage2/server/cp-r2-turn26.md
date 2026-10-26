# VERSE-B6S2 revision 2: server turn 26 (26 Oct 2026), the contract answer to android CP03-FREEZE-05

Task `server-contract-request` (exec `server-mvpphxt6-7jn98`). Android sent #909, which the coordinator rebound as #911. It carries client `6992502cb33135aa6688c98e70d382483ca026fe` (product `727e5d6c`), built on `3c2f9194` and my turn-25 source `000327ca`.

**Coordinator:** answer with ONE server-source on `000327ca` that supplies the whole CP-05 family delta at once. It covers four things:
1. the freeze;
2. Phase 6 on the owner-gated page;
3. a settlement for every lost answer;
4. a desk check of the CP-05 adapters.

**Commits:**
- `188186c5`: the freeze and Phase 6;
- `9587e45a`: the recovery contract and migration #5;
- `961b472f`: a non-UUID key is ignored (§3, "The client already keys uploads");
- then this report's commit, which is the published source.

## 1. CP03-FREEZE-05: the freeze is reconciled with `6992502c`

The reconcile path is the usual one:
- a `git archive` of the client, with my backend and shared added;
- `regenerate.mjs` run **in the scratch tree only**;
- a walk-diff over the non-line paths.

That gives 13 comparisons and 20 values. Each one traces to android's source, so all were applied by value. Nothing was regenerated wholesale, nothing was relaxed, and no line key changed.

| Comparison | Values | Traces to |
|---|---|---|
| `showcase:add-material` (11) | intent `OPEN_COMMAND_PANEL`, payload `{initialSection, resourceAction}`, `embeddedSection: resources`, the Resources section's shapes and components, `confirmDestructive` (RESOURCE_ARCHIVE / DELETE / DETACH), `inlineError` and busy outcome, `terminalAuthority: client-only` | LG-S-res-12: "Add a material" now opens the Resources create in the panel (android #909). **Capability and role states are unchanged** |
| Panel HTTP (1) | `sheets.commandPanel.http.direct` + `GET /verses/archived`, `POST /verses/:x/restore`, `PATCH /verses/:x/design/visuals/position` | the Danger zone in `CommandVerseLifecyclePage` (O6; C6-S2-LIFE); the position save in `commandPanelDesignSection` (C6-S2-POS) |
| Resource helper inventory (1) | `viaImportedHelper` + `notifyResourceChanged`, `resourceChangeMatches`, `resourceRemovalMessage`, `useCommandOperation`, `useCommandPageBack` | the CP-05 resource core's new helpers (C6-S2-RES-SCOPES, -LIFE) |

**Result on `6992502c`:**
- freeze **9813/9813**;
- operations 18/18;
- isolation 17 clean;
- scanner 24/24.

## 2. CP05-PHASE6-01: Phase 6 proves the owner gate, not just the file path

Archive moved into `CommandVerseLifecyclePage`. Phase 6's archive check now accepts the earlier audience shape, or that page **only if** all four of these hold:
1. the page returns `null` for a non-owner **before** it renders (`if (!actor?.isCanonicalOwner) return null;` precedes `return <div`);
2. its read opens only for the canonical owner (`useCommandRead(… actor?.isCanonicalOwner === true && open)`);
3. Archive is confirmed through `confirmDestructive(VERSE_LIFECYCLE_ACTION.VERSE_ARCHIVE…)`;
4. it posts to `/verses/:id/archive`.

**Three negative controls run inside the check, and each must fail the predicate:**
- the gate removed;
- the gate moved after the render;
- the read opened to everyone.

The server half of the gate is `POST /verses/:id/archive` → `403 not_verse_owner` for anyone else (C6-S2-LIFE; I-PG A-series, fixture `lifecycle.archive.refused-permission`).

Android's final label-only commit also renamed the member's section from "Your resources" to "Resources" under the "You & this Verse" group. That is true to O4: it's a shared shelf, and members don't contribute. The check accepts either label.

**Phase 6: 39/39** on `6992502c` and on `3c2f9194`.

## 3. CP05-RECOVERY-01: every lost answer has a settlement (contract C6-S2-RES-OPS, S2-22)

**The rule** is the same classes as RC-S211-01 and C6-S2-RS: read first, and resend only what the read proves safe. A key is added only where no read can settle the outcome.

| Write | Settles with | Resend | Class |
|---|---|---|---|
| **Resource create: text, link, upload** | **new:** `GET /verses/:id/resources/operations/:operationId` → `committed` (with the resource, held state) / `not_found` / `committed_removed` | `Idempotency-Key`: the same key and payload replay with no write; a different payload is `409 idempotency_conflict`; committed then removed is `409 operation_committed_unavailable` (`committed:true`) | **K** (key): a title isn't unique, and the item may be held or in flight, so no list read can settle it |
| Remove a resource | `GET …/resources/:id` (owner): `status:"deleted"` | a repeat is `replayed`: no row rewrite, `deleted_at` unchanged, no event; byte cleanup reruns only if incomplete | R (read) |
| Archive a resource | the detail's `status:"archived"` | a repeat is `replayed` with no write | R |
| Restore a resource | the detail's `status:"active"` | the same value is written again | R |
| Visual upload | `GET …/design/visuals` `pending.<slot>` / live URL | a resend supersedes the earlier pending image (U8); the latest decides | U |
| Visual position | `GET …/design/visuals` | idempotent with `expectedUrl` | R |
| Verse archive / Restore | `GET /verses/archived` / the Verse | a repeat is `changed:false`, nothing written (A9) | R |
| Leave | none needed | a repeat is `400 VERSE_ALREADY_LEFT` (left), or 200 | R |
| An older client's unkeyed create | the library | none (unconfirmed; the person checks) | N, disposition stated |

**How the key is stored:**
- **Schema:** on the resource row. Migration #5 adds `client_operation_id uuid` and `client_request_hash text`, plus a partial unique index on (verse, creator, key).
- **Digest:** the request hash is B5's keyed verifier digest (`client-operation` purpose) over the body plus the file's name, type, size and sha256. It is never returned.
- **Order:** the lookup runs before any storage write.
- **A race:** caught by the unique index (23505). The loser's uploaded object is deleted, and it answers the replay.
- **Without #5:** a keyed create is `503 reliable_operation_unavailable` before any write. Unkeyed creates are unchanged.
- **Why not B5's `client_operation_receipts` ledger:** its live `kind` CHECK list can't be read through the relay, and the row itself is the record.

**The client already keys uploads (found this turn).**
- **What:** since `6beda348` (in production), the shared axios interceptor adds `Idempotency-Key` to every `FormData` request: `crypto.randomUUID()`, or `client-<time>-<hex>` where that is missing. The key is reused per `FormData` object.
- **Consequences:**
  - My first cut answered a non-UUID key with `400 invalid_operation_identity`, which would have refused uploads that work today. In `961b472f`, a non-UUID key on create is **ignored**: the create is unkeyed, as before. The fixture is now `resources.create.legacy-key`, and a test shows a PNG sent twice under such a key uploads twice.
  - **Without #5, every resource upload is refused (503).** The release proposal now says so, and #5 precedes the API.
  - A UUID-keyed upload from today's client that is resent with the same `FormData` object now replays instead of duplicating.
  - `verseResourcesCore` builds a new form per call, so today's resends are new operations. Android adopts an explicit, journaled key.

**Migration #5:**

| | sha256 |
|---|---|
| `B6S2_2026-10-26_verse_resource_operation_identity.sql` | `b8214b3a74c2f8e24ecb88922e9745330a7a35aad16e8f8dfdd8703174c28287` |
| its rollback | `6193ade8a8e6008f76dd578b5fed8c7ff83af31bdda90e278dae5f13c39ca065` |

- **Sensitivity:** low and additive. There is no rewrite, no RLS or grant change, and no FK, so the purge manifest is unaffected.
- **Status:** written and proven, **not applied**. It is in the release proposal (§2, the order, the owner-run checks and deploy step 2) and in the migration ledger.

**Proof:**
- **I-PG resource integrity P11** on postgres:17 (10 checks; the file is **65/65**, was 55/55):
  - the 503 before #5 with no write, and #5 applied twice;
  - the keyed create, its replay with no write, and the 409 conflict;
  - the settlement read: committed, `not_found`, and another user's `not_found`;
  - a two-way race committing one row;
  - archive and remove repeated with no write;
  - `committed_removed`, and the resend's 409.
- **Fixtures from the real controller:** `resources.create.replayed`, `.create.idempotency-conflict`, `.create.legacy-key`, `resources.operation.committed`, `.operation.not-found`, `resources.delete.replayed`.
  - A keyed PNG sent twice uploads once.
  - A different file under the same key is 409 with no upload.
  - A non-UUID key uploads twice (unkeyed).

  Fixtures **23/23**; the C6-S2-RS whole-folder check covers them.

## 4. Desk check of the CP-05 adapters (`6992502c` against `cp05-contract-map.md`)

**Pass:**
- packs: `withheldIncompatible` is used, the import hint is gone, and only the "Library only" mode label remains;
- add-ons are hosted per `panelSection`, with `SERVICE_NOT_OFFERED` handled;
- `pendingMineState`;
- `changedScopes`;
- `includeArchived` with Restore;
- `expectedUrl` / `VISUAL_SLOT_CHANGED`;
- `content_refused`;
- `favouriteWorkIds`;
- `VERSE_ALREADY_LEFT`.

**Finding CP05-RECOVERY-CLIENT-01 (android; P2 for CP-05 completion):**
- `verseResourcesCore` create and upload set no explicit `Idempotency-Key`. Text and link creates get none, and uploads get the interceptor's per-form key, which is lost on a rebuild. Set a UUID explicitly, journaled with the draft. On `uncertain`, read the operation first, then resend only on `not_found`.
- The lifecycle page's `check()` settles only archive. Restore should settle the same way, or resend (a repeat is `changed:false`).
- Leave's uncertain branch blocks. It should offer a resend of the same body.
- Remove and archive should settle with the detail read, then resend (each is a replay).

## 5. Tests

Full record: `stage2/evidence/s2-r2-turn26-tests.txt`.

| Run | Result |
|---|---|
| Freeze on `6992502c` | **9813/9813**, operations 18/18, isolation 17 clean; scanner 24/24 |
| Phase 6 | **39/39** on `6992502c` and `3c2f9194` |
| Other source contracts on `6992502c` | inherited only: Execution 146/150, Phase 4 17/18 (`storedBytes`), Interpretation 35/36; Phase 8 408/408; authority 6/6, 7/7 |
| Resource integrity I-PG | **65/65** (P11 new), twice: on `9587e45a` and on `961b472f` |
| Fixtures + readiness | 23/23 + 100/100 (123) |
| Whole backend vitest | **2884/2890** at `961b472f`, the same 6 inherited failures |
| Legal | the 3 resource files re-bound (the service again at `961b472f`); `checkLegalRelease`: the 4 inherited issues; `activationAllowed=false` |

## 6. Proposed register states

| ID | Proposed |
|---|---|
| CP03-FREEZE-05 | reported → **accepted** (20 values traced; 9813/9813 on `6992502c`) |
| CP05-PHASE6-01 | reported → **source-fixed** (owner gate proven, with negative controls) |
| CP05-RECOVERY-01 | reported → server **source-fixed** (C6-S2-RES-OPS, migration #5 written and proven); client: CP05-RECOVERY-CLIENT-01 |
| CP05-RECOVERY-CLIENT-01 (new, android) | reported (P2 for CP-05 completion) |
| LG-S-res-12 | freeze trace **confirmed** (capability and role states unchanged) |
| CP-05 adapters | desk check **pass**, except the finding above |

## 7. Limits

- Migration #5 isn't applied; it waits for the release grant, as #1–#4 do. The deployed API ignores the header, so nothing changes until the release. The release applies #5 before the API, because today's client keys every upload. If the order were broken, uploads would be a typed 503 (`unavailable`, nothing written).
- No production access, deploy or environment change.
- Windows isn't run here. Android's Windows freeze run carries.
- Still open, server: SR-ORPHAN-VIS-01, SR-TEST-INH-01.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Test error scenarios" and concurrency: a lost answer is settled by a read, and a key exists only where no read can settle it. The race is caught by the index, not by a check-then-insert. **Decision:** C6-S2-RES-OPS, with 409 rather than 410 for committed-then-removed.
- *clarify* › "Errors and permissions": each answer names what happened ("saved, then removed", "this retry differs from the original"). **Decision:** the codes in C6-S2-RES-OPS.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn` (contracts and freeze; recipe identity unchanged).
