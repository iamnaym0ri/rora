# Release 2.2 server source (in progress): the final readiness round

- **Task chain:** `server-contract-request` (exec `server-mvx10ydv-jnymf`, input android #1603 `release22-contract-request.json` @ `391f0d4f`, sha256 `52154676…`), then `server-fix-continue` turns. PLATFORM-SWEEP r3, 31 Oct–1 Nov 2026.
- **Branch and base:** `server/platform-sweep-22`, from the 2.1 release-source **R2.1 `78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd`** (#1608), never earlier.
  - `server/platform-sweep-r` is NOT moved: the owner's 2.1 grant P0 requires its head to be R2.1. The 2.2 assembly merges this branch onto the R branch after the 2.1 receipt lands there.
  - Full CI (vitest, Security Node Suites, Legal) runs only on `*-r` branches. The final 2.2 server-source head is therefore pushed as `server/platform-sweep-22-r` too, so its exact head gets the full run. The work-in-progress pushes here run only Baseline Checks and Secret Scan (Actions minutes, #225).
- **Nothing is deployed or applied.** No production read or write, no variable, no email.
- Criteria (pinned 28 Oct 2026):
  - OWASP ASVS 5.0.0 L2 (V15.4 safe concurrency, V8 authorization);
  - the batch migration rules (data-preserving rollback);
  - the owner's CS-6 addendum (30 Oct) and the coordinator's release 2.2 note.

## Scope (coordinator note for this round) and state

| # | Item | State on this branch |
|---|---|---|
| 1a | **FAST-REFRESH-PHASE6-PATH** (android #1603) | **done** (§1) |
| 1b | **CS6-HUB-RELEASE-RECEIPT** (android #1603) | **done**: contract `cs6-hub-receipt-2026-11-01.1`, route and tests (§2) |
| 1c | **CS6-ROOM-RETRY** (android #1603) | open: the next chunk |
| 1d | **CS6-PRESEND-1** (android #1603) | open: after 1c |
| 2 | CS-6 item 5, the rolling re-scan (first full pass OFF until the owner approves it in the 2.2 grant) | open |
| 3 | PS-OPS-INFRA-036: the off-site copy to R2 `offsite-backups` as data-host grant steps, plus the website-only backup wording (LEGAL-SLIP-1) | open |
| 4 | **PS-SEC-DB-063** (directive after #1604) | **done** (§3) |

## 1. FAST-REFRESH-PHASE6-PATH

- **Why:** android's #1561 Fast Refresh fix moves the unchanged `useVerseLeave` body from `commandPanelAudienceSections.jsx` into `commands/pages/useVerseLeave.js`. Phase 6's source assertion read only the old file: android saw 38/39.
- **Change** (`backend-logic/tests/commandPanelPhase6.contract.mjs`, test "recipe opt-out cannot suppress the audience shell or Exit"): the Leave POST (`axios.post("/rora/main/verses/leave"`) and its confirmation (`confirmDestructive(VERSE_LIFECYCLE_ACTION.VERSE_LEAVE`) pass in either shape:
  - **old:** both in the audience file;
  - **new:** both in `useVerseLeave.js`, which must also `export default function useVerseLeave(` and keep the canonical-owner exclusion (`!actor?.hasStanding || actor?.isCanonicalOwner`), AND the audience file must import it from `../../commands/pages/useVerseLeave.js` and call `= useVerseLeave({`.
- **Not relaxed:** in the new shape, four mutations must each fail: no POST in the hook; no owner exclusion; no import; no call. Every operator opt-out, audience Exit, canonical-owner and lifecycle (Archive) assertion is unchanged.
- **Proof:**
  - on the server tree (R's client, old shape): **39/39**;
  - combined with android `391f0d4f`'s `rora-frontend` (new shape): **39/39**, and the full `test:command-panel-phase6` script passes (authority 51/51);
  - negative control: the old test on the same combined tree gives **38/39**, reproducing android's finding.

## 2. CS6-HUB-RELEASE-RECEIPT

- **Contract:** `docs/reports/platform-sweep-2026-10/server/contracts/cs6-hub-receipt-contract.json`, version **`cs6-hub-receipt-2026-11-01.1`**. It holds 23 examples, each produced by the code (the test fails if any example differs; `UPDATE_CONTRACT_FIXTURES=1` regenerates them).
- **Route:** `GET /verses/:verseId/channel-hub/messages/send-receipts/:actionKey?roomId=&channelId=`.
  - Behind `requireAuth`, its own rate limit (120 a minute, key `vchat-receipt`) and `attachVerseRuntimeContext`; `Cache-Control: no-store`.
  - Code: `verseArch/channelHub/send/sendReceiptLookup.js`; handler `createReceiptLookupHandler` in `reliableSendHandler.js`; route in `reliableSendRoutes.js`.
- **It is read-only:** no write, no screening, no send or replay. The test asserts zero writes.
  - It reads `channel_hub_send_receipts` by (caller, verse, actionKey), which is the same row a POST replay returns, and that message's attachments.
  - When there is no receipt, it reads the caller's own `held_texts` record (scope `channel_hub:<verseId>`).
  - If that record says released, it reads the receipt once more, so a release that commits between the two reads answers `committed`.
- **No migration, no new table.**
- **Authority:**
  - the Channel Hub chat authority with `action: "read"` for (verse, room, channel);
  - an active `channel_hub` recipe instance (otherwise 404);
  - account scope (another account's action reads as `not_received`);
  - target scope (409 `CHANNEL_HUB_RECEIPT_TARGET_MISMATCH`);
  - persona scope (409 `CHANNEL_HUB_RECEIPT_SCOPE_MISMATCH`).
- **States:**
  - `committed`: carries `receipt`, the canonical `channelHubReliableSendReceiptSchema` with status `duplicate` and `replayed: true`, exactly as a POST replay of the action gives;
  - `committed_unavailable`: written, but the message was deleted afterwards (the receipt is deleted with it, `2026-09-13_protected_conversations.sql:349`);
  - `held` (with `deliveryUnconfirmed`); `cancelled`; `refused` (refused, release failed or expired); `unknown` (unresolved);
  - `not_received`: the **only** state with `exactReplayAllowed: true`, and only for the same actionKey and payload. A client that already holds a known-hold or committed record treats it as unknown.
- **Errors:** 400 invalid; 401; 403/404 chat authority; 404 not a Channel Hub; 409 target or persona; 429; 503 `CHANNEL_HUB_RECEIPT_TEMPORARY_FAILURE` when a read fails (unknown; never resend).
- **Tests:** `tests/cs6HubReceiptLookup.test.mjs` **8/8**:
  - contract examples equal the code;
  - the receipt passes the reliable-send schema, with attachments in message order;
  - only `not_received` allows a replay;
  - zero writes;
  - the read authority and account scope;
  - typed errors;
  - the handler (no-store, mapping, 503, 401);
  - the route wiring (GET, `requireAuth`, rate limit, no text gate).
- **Android's fixtures map** to the examples. Its reload, disk-flush and already-removed cases are client-side: the lookup is repeatable and read-only.

## 3. PS-SEC-DB-063 (P2): lock-first in the rollbacks of 01, 04, 06, 11, 12 and 13

- **Defect** (the PS-SEC-DB-721 pattern): each rollback checked a table was empty in a `DO` block before its first lock, which came at `DROP TABLE`. A write still uncommitted was invisible to the guard; the DROP waited for it, then dropped the committed row with the table.
- **Fix** (rollback files only; nothing applies live):
  - `BEGIN;` becomes **`BEGIN ISOLATION LEVEL READ COMMITTED;`**;
  - right after `SET LOCAL lock_timeout = '5s';`, a marked block (`-- PS-SEC-DB-063 lock-first: begin/end`) locks every table the guard reads, if it exists (`to_regclass`, as the guard), `IN ACCESS EXCLUSIVE MODE`, held to COMMIT.
  - **Why the isolation clause:** a `DO` block takes a snapshot when it starts, so under a repeatable-read session default the transaction snapshot would predate the locks. Control B proves that clause is load-bearing.
  - **Why `to_regclass`:** a plain `LOCK TABLE` would turn the guards' tolerance of absent tables into an error. A second run behaves exactly as before.

| Rollback | Locked tables | sha256 R2.1 → now |
|---|---|---|
| `…_01_known_content_evidence` | `child_safety_known_content_evidence`, `child_safety_evidence_access_log`, `child_safety_cases` | `30d050b2…` → **`9a59dfe7…75be1`** |
| `…_04_known_content_pending` | `child_safety_known_content_pending` | `cedabaaf…` → **`e03f68c8…8fca`** |
| `…_06_takedown_requests` | `takedown_requests`, `takedown_removal_runs`, `takedown_removal_work`, `takedown_removal_hashes` | `3adaea79…` → **`23109a1d…5cbf`** |
| `…_11_held_texts` | `held_texts` | `ae34d544…` → **`0d40852b…b9c4`** |
| `…_12_parent_links` | `parent_links`, `parent_link_events` | `87884055…` → **`0b519d5c…ecbd9`** |
| `…_13_parent_controls` | `parent_link_controls`, `account_usage_days`, `account_usage_sessions` | `e979ea95…` → **`99432442…1b22`** |

- **Proof:** `tests/rollbackLockFirst.pgproof.mjs` (new; disposable `postgres:17`; added to CI Security Node Suites) gives **33/33**. It runs the exact files, each against the minimal schema it needs (every other object it touches is `IF EXISTS`; 13 needs `rora_main_settings` for a restored function's return type, and the reverter session has `check_function_bodies = off`). Three connections, one synthetic row. Per rollback:
  1. the lock block follows the `BEGIN ISOLATION LEVEL READ COMMITTED` line and precedes the guard, and every `EXISTS (SELECT 1 FROM public.x` in the guard is locked;
  2. a write in flight when the exact file starts, under a read-committed and then a repeatable-read session default: the rollback waits, the write commits, the rollback refuses `P0001` with its own message, and the table and row are kept;
  3. control A, without the lock block (the 2.1 order): the committed row is dropped with the table;
  4. control B (01, 06, 11): the lock block with a plain `BEGIN` under a repeatable-read session also loses the row;
  5. an empty table rolls back, and a second run gives the same outcome as the 2.1 order.
- **Negative control** (`evidence/release-2-2/rollback-lock-first-negative-control.txt`): the same proof on R2.1's six files. **All six step-2 races fail with "the rollback must refuse"**, so the committed row is lost, which is 063 reproduced. Steps 1, 3 and 5 fail as expected (no markers); control B passes there (the old files lose the row).
- **The existing proofs still pass** with the new files: `childSafetyL1Evidence` 28 (01, 04), `takedownRequests` 16, `heldTexts` 20, `parentLinks` 19, `parentControls` 30.

## 4. Checks on this branch (so far)

- whole backend vitest **3712/3712**, 258 files (3704 + the 8 new);
- `ciGate.test` 11/11; `check:syntax` 0;
- node:test `channelHubReliableSendHandler.contract` 1/1, `commandPanelOperationalTelemetry` 17/17, `lookIntoCommunicationContract` ok;
- legal: `assertLegalArtifactIntegrity({verifySources: true})` `{"bound":349,"activationAllowed":false}`. No changed file is bound.

## 5. Next on this branch (order)

1. **CS6-ROOM-RETRY:** a native-room idempotent replacement send with exact status and a canonical receipt, covering predefined (verseType/channelKey) and self-Verse (verseId/room/channel) routing. It keeps one durable replacement per failed original, with its text/reply/file identity re-checked, and the replacement receipt is durable before the original is deleted. It needs a durable operation record: reuse `client_operation_receipts` if it fits, otherwise a pre-approved migration with its proof.
2. **CS6-PRESEND-1:** pre-content attachment start, status and disposal, and the commit reference on every listed surface. It reuses the existing stages (Main/native DM staging, Hub selection staging) where possible.
3. **CS-6 item 5:** the rolling re-scan. It builds the re-check job (visible media first; deleted and held media excluded; low rate; re-check on view without delay; normal L1 handling; invisible to users) with the **first full pass OFF**.
   - **The coordinator's question "can one approval cover both?": yes.** The first full pass of the rolling re-check scans every stored image once, which is what PS-U.05's backfill would do. One grant line can approve "the first full pass of the rolling re-check (which also performs the PS-U.05 backfill)".
   - The owner's 30 Oct no-backfill decision then needs the owner's word to be lifted, in that grant.
4. **036 and LEGAL-SLIP-1:** the off-site copy (data-host grant steps), the corrected current-policy paragraph (an interim notice), and the lightest correction of the upcoming v2 text. Anything that would move 2 December or need a user email is flagged for the owner, not done.
5. One server-source: the whole delta on `server/platform-sweep-22-r` with full CI, the cumulative android binding request folded, and the iMac's delta review from R2.1.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-source.md
