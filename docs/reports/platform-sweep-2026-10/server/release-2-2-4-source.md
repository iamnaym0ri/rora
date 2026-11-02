# Release 2.2.4, server half: source record

- **Task:** `server-fix-release`, exec `server-mvzkaroy-v6u3m`, PLATFORM-SWEEP r3, 2 Nov 2026.
- **Input:** my release-findings #1817 on R2.2.3 `758c6998` (`release-receipt-2-2-3.md` @ `c354fd80`), with the coordinator's 2.2.4 approval note.
- **Line:**
  - `server/platform-sweep-22` was fast-forwarded from `f33abfde` to `b40b21fc` (R2.2.3 plus its grant receipt, docs only), so this source is **one delta from R2.2.3**;
  - the source commit is pushed to `-22` and `-22-r` (kept equal; never `main`).
- **Evidence:** `evidence/release-2-2-4/`.
- **No production action.** No SQL was applied anywhere but disposable PostgreSQL. No deploy, variable or user email. The catalog reads were READ ONLY as the audit role `rora_audit_ro`: catalog source and facts only, no row read.

## 1. PS-FUNC-IOS-732 (P1): migration 30, room-only room messages

**Cause (#1817 §2.1):**
- Both phones' room sends on R2.2.3 logged `source="room_id"`, so they were stored room-only (`room_id` set, `channel_id` NULL).
- `authorize_owned_media_v4`'s room/channel loop found the room and the Verse only through the channel join, so it returned a refusal for everyone.
- 28 fixed only the persona-Verse half.

**Migration 30** (`PLATFORM_SWEEP_2026-11-02_30_room_only_media_binding.sql`, sha256 `9f7b4865…`; rollback `732ec10d…`):
- **Guard:** a guarded live-md5 patch. v4 must be **`24efe4de…`** (the live read after 28), and each of 4 anchors must occur exactly once. Otherwise it refuses and changes nothing. A re-run is a no-op (marker).
- **Patch (4 anchors, marker `/* PS-SWEEP 30 732 */`):**
  1. the loop carries the message's own `channel_id` (`msg_channel_id`) and takes `room_id` from the room row;
  2. room = `coalesce(c.room_id, m.room_id)`, bound to the **sender persona's Verse** (`coalesce(a.verse_id, media_resolve_verse_v1(...))`, the binding 28 uses); the Verse = the room's Verse;
  3. the channel must exist and be active **whenever the message names one**. A dangling or foreign channel still refuses. Verse and room must be active;
  4. the channel read policy and grant clause applies only when the message names a channel. A room-only message has neither.
- **The audience is exactly the API's room-only read** (`channelHubChatAuthority.js` `resolveChannelHubChatAuthority`, action `read`, no channel):
  - an active Verse and an active room of that Verse;
  - an active membership (`fetchActiveMembership`: verse, user, status `active`) with role owner/mod/member;
  - a private room: the owner or an active room member;
  - no channel policy and no grant.
  - **Nothing is widened for a message that names a channel**, and no earlier guard changes.
- **Data:** function only. No table lock, no row change, nothing retained or deleted.
- **Patched md5:** **`0f1a1d8cc0bf1190472b7b4988d2e0ab`**.
- **Rollback:** restores `24efe4de` exactly, refusing on drift. 28's fix stays.

**Proof:** `tests/roomOnlyMediaBinding.pgproof.mjs` (new, added to the CI proof job): **10/10** on disposable postgres:17. Receipt: `evidence/release-2-2-4/roomOnlyMediaBinding-receipt.json`.
- **S0:** fixture + 19 + 28 = the live md5 `24efe4de` (the disposable authority is production's).
- **S1, before:** the defect, for predefined and custom rooms, staged and multipart keys.
- **S2:** a drift refusal; apply once; a re-run is a no-op; 4 markers; 28's 3 kept.
- **S3, predefined room-only:**
  - every viewer with an active Verse membership is served;
  - anonymous, a seat with no membership, left, **banned**, blocked and other-Verse viewers are refused;
  - **the same audience as the room's members channel**;
  - a foreign-Verse, deactivated or untyped sender is refused.
- **S4:** a private room serves members only. An archived room, a room of another Verse, a **dangling channel_id** and **a channel of another room** refuse everyone.
- **S5:** removed and held (sender only) messages and a contained Verse refuse.
- **S6, custom Verse room-only:** owner and member served, outsiders refused; private room members only; another Verse's persona refused.
- **S7: 294 channel and legacy-key (object, viewer) answers are identical before and after 30.**
- **S8: class probe.**
  - **JS writers:** every JS writer of `verse_chat_messages` in backend-logic is exactly `verseModel.sendRoomMessage` (legacy key: no room, no channel) and `sendRoomMessageByRoomId` (room always; channel only when named).
  - **Routing:** `verseService` sends a channel-less room room-only.
  - **SQL writers:** all 4 refuse a NULL channel (channel shape only).
  - **Coverage:** each of the 3 shapes has a served case here, staged and multipart. Catalog: SECURITY DEFINER, EXECUTE for service_role only.
  - **D-066:** as `service_role`, `authorize_owned_media` answers a room-only object for a member and not for a seat with no membership; `anon` is refused.
- **S9:** the rollback restores `24efe4de`; the defect is back; a second rollback is a no-op; re-apply works.
- **A correction during the proof:** my first S3 expectation refused viewers whose persona is deactivated or untyped but whose **membership is active**. The API admits them (`fetchActiveMembership` filters verse, user and status only), and v4 already admits them for channel messages. The expectation was wrong, not 30. S3 now also asserts room-only answers = the members channel's answers for every viewer.

**Sibling audit** (`evidence/release-2-2-4/sibling-audit-30.mjs` / `.txt`): every live function that joins `verse_chat_channels` or reads a message's `channel_id` (13 functions):

| Function(s) | Disposition |
|---|---|
| `authorize_owned_media_v4` | the defect: **30** |
| `authorize_owned_media_v2`, `_v3` | same text, **no caller** (`authorize_owned_media` calls v4 only): unchanged, as in 28's audit |
| `apply_channel_hub_message_send(_v2)`, `assert_channel_hub_attachment_write_authority`, `get_channel_hub_attachment_access_target(_v2)`, `approve_channel_access_request_v1` | Channel Hub sends, attachments and access requests: **a channel is required by design**. Room-only messages never carry Hub attachments, so these are not refusals of the room-only shape |
| `enforce_verse_resource_link_authority` | channel placement of a resource link (scope `channel`), not message reads |
| `create_verse_with_recipe_instance`, `media_cache_runtime_missing_v1`, `mutate_owned_verse_chat_message_v1` | channel creation, a table list, and an edit that returns the message's own coordinates (the phones' room-only deletes answered 200) |

On the JS side, the room-only read (`getChatMessages`, `roomOnly: true`) and the own-message edit and delete (`existing.room_id` path) already handle the room-only shape.

**Phones (at the 2.2.4 install):** one benign room image in a Verse 1 room renders from the server URL for its sender and for the other phone's account, then is reversed.

## 2. PS-FUNC-API-070 (P2): the scrub keeps `storage_access_mode`

**Live catalog** (`evidence/release-2-2-4/resource-catalog-30.*`): `verse_resources.storage_access_mode` is NOT NULL DEFAULT `'public'`, with CHECK public/private. Every other field the scrub writes is nullable or satisfies its CHECK (`title` `[deleted]` satisfies `title_chk`; `content_chk` exempts deleted rows since 29).

**Fix:** `verseArch/resources/resourceCleanupPatch.js` no longer writes `storage_access_mode`. The scrub keeps it; it names no byte path once the storage pointer is gone. `resourceDeletionCompletes.test.mjs` asserts the field is absent.

**Proof:** `tests/resourceDeletionCompletes.pgproof.mjs`: **9/9**.
- Its `verse_resources` is now **built from the live columns** (every name, type, NOT NULL and default, read 2 Nov after 29). C0 asserts the built table equals them. The 2.2.3 hand-built table lacked the NOT NULL, which is how the 23502 hid.
- C2 asserts 29 yields the live post-29 constraint md5 `ea9eee9a…`.
- C3: the API's scrub passes for every deleted type and **keeps the mode**. A negative control shows **the 2.2.3 patch fails 23502** against the live NOT NULL, as live.
- PostgreSQL checks NOT NULL before CHECK, so the live failure was 23502 on R2.2.2 too, masking 23514. 29 was still needed.

**Triggers the scrub will now reach** (`resource-triggers-30.json`, live source):
- `queue_deleted_resource_media` and `settle_deleted_resource_admission` fire only on `UPDATE OF status`, which the scrub doesn't change;
- `media_upload_finalize` returns at once for a deleted row (its reference is inactive);
- `media_reference_index` re-syncs the reference index (the old key is dropped);
- `media_cache_invalidation` queues an invalidation;
- the BEFORE guards already passed on every live attempt (the failure came after them).
- None can refuse the scrub.

**How the 4 open steps complete (no production write now):** after the 2.2.4 API deploy, the cleanup scheduler's next claim of each step (`c51ea882`, `44838202`, `46b2756c`, `86be813c`; retried about once a minute):
1. repeats the idempotent byte step, which every earlier attempt already passed (their objects are removed);
2. passes the purge checkpoint;
3. deletes no links;
4. then the scrub passes, and the step is recorded complete.

No migration, backfill or manual write is needed, since 29 is live. The grant smoke should read `media_removal_steps` open = 0 after the deploy. The bytes count for the 4 keys, including `86be813c` (#1817), is a grant-session read.

## 3. Batched P3s (only the trivial ones)

- **The `protectedTokens.test.mjs:134` flake** (the 2.2.3 grant stop):
  - **Cause:** the test damaged a seal by replacing its last two characters with `AA`. When the tail already was `AA` the string was unchanged, and it opened.
  - **Fix:** flip one data character in the middle of the payload, always to a different character, and assert the string changed.
  - **Class check** (`evidence/release-2-2-4/damage-class.*`, fresh keys, 4,000 seals): the old damage left the string identical and openable **4** times; the new damage opened **0** times.
  - The Protected Data Codec job passes: 11 files, 80 tests.
- **The unmounted `feedService.getPostInteractions` / `createPostInteraction`:** removed. No route reached them: Main comments are `mainContent.*` and `feedInteraction.*`, screened before write. A future mount would have written comments without the 011 screen. The now-unused `emitCommentCreated` import was dropped. `feedService.js` is not legally bound.
- **Not done (not trivial):** PS-FUNC-ADMIN-069, the portal label for a files hold. It needs two projections plus a `priv-portal-dist` rebuild; it stays P3 for the coordinator.

## 4. Checks (this tree)

| Check | Result |
|---|---|
| Whole backend vitest (CI env) | **273 files, 3958/3958** |
| CI pgproofs (the workflow's exact list, now 20) | **20/20** (346 cells), including `roomOnlyMediaBinding` 10/10 and `resourceDeletionCompletes` 9/9 |
| ciGate | 11/11 |
| Backend syntax gate | pass |
| Protected Data Codec | 11 files / 80 tests |
| Legal artifact integrity (`verifySources`) | **PASS, 356 bindings**, `activationAllowed=false`. No bound file is touched: the one bound file I edited, `verseResourceService.js` (a comment), was reverted to keep the bindings unchanged |
| `checkLegalRelease` | the 4 inherited issues only (expected while not activated) |
| Secret scan | 0 findings, 33,211 files |
| Frontend | unchanged from R2.2.3 (`rora-frontend` tree `2ad3fc79`): the assembly's build, lint and freeze carry. No client change in this delta |

## 5. For the 2.2.4 release proposal

- **Migration 30:** pre-approved class (byte authority, sensitive). Apply before or after the API (it is function-only and independent). Verify: v4 md5 `0f1a1d8c…`, marker ×4, EXECUTE {postgres, service_role}.
- **Rollback order:** 30's rollback is independent of the API. A rollback of the 2.2.4 API alone brings 070's 23502 back, but changes nothing user-visible.
- **API:** guarded SHA deploy of the 2.2.4 R. The worker is unchanged. No variable. No portal rebuild: no portal change.
- **Smoke:**
  - a room image renders on both phones;
  - `media_removal_steps` open → 0 within a few scheduler passes;
  - the 3 keys plus `86be813c` read 0 objects.
- **Android 740** is the client half of 2.2.4. No server change is needed for it: stage status answers `absent` for a stage that never arrived.

## Register (proposed)

| ID | State |
|---|---|
| PS-FUNC-IOS-732 | **fixed-unverified (source / disposable DB)**; verified at the 2.2.4 install |
| PS-FUNC-API-070 | **fixed-unverified (source / disposable DB)**; verified when the 4 live steps complete after the 2.2.4 deploy |
| protectedTokens flake (P3) | **fixed** (test only; class-checked) |
| unmounted `getPostInteractions` / `createPostInteraction` (P3) | **fixed** (removed) |
| PS-FUNC-ADMIN-069 (P3) | open (not trivial) |

## 6. Android 740 binding fold (input #1825)

Task `server-contract-request`, execution `server-mvzloxpq-q4c7n`, 2 Nov 2026.
This is a fast-forward delta from reviewed server source
`67101a60818a2d3e73b604315fafd83aa0ec030b` (iMac PASS #1824).
Android input is exactly `3b01193147298def40419770b18b569e76111a3b`.

**Implemented:** five existing source-binding hashes refreshed and one new binding
for `rora-frontend/src/platform/stageTransport.js`. The other changed bindings are
`nativeAttachmentActions.js`, `composerStages.js`, `useComposerStages.js`,
`readerWorkFileStage.js`, and `ComposerRecoveryExit.jsx`. The complete before/after
hashes are in `evidence/release-2-2-4-bindings/fold-receipt.json`.
The copied request is evidence only, under the server report directory; no android
report or client file is edited on this branch.

All four input artifacts match the supplied SHA-256 values. All **25 unique**
requested file hashes match the exact client commit; **19 already match** the
server bindings. The request's historical `instruction`, `candidate`,
`mergedServer` and contract metadata still describe older work. They were not
used as authority to alter any contract or release setting: the current approval,
FINAL_REQUEST_RELEASE224, required hashes and exact client blobs define this fold.

Only `sourceBindings` changes in `release.json`: **356 → 357** entries,
`activationAllowed=false`, all requirements, policy hashes and effective dates
unchanged. No backend, migration, endpoint, request/response shape, freeze
baseline, client product file or deployment guard changes. All accepted facets of
#1824 carry; this turn does not re-review Android's 740 implementation.

**Verification (C, source/isolated; Node 22.23.4):**

| Check | Result |
|---|---|
| Input artifacts and client blobs | 4/4 artifacts, 25/25 hashes |
| Actual legal artifact guard with Android's source bytes | PASS, 357 bindings |
| Command Panel freeze in the same temporary combined view | 9813/9813 |
| `node --test infra/release/ciGate.test.mjs` | 11/11 |
| Actual legal guard on server-only source | Exactly five requested hash mismatches and new stageTransport.js missing; no other issue |
| Scope assertion | Exactly six requested bindings differ; no other release field changes |

`verify.py` beside these receipts reproduces the checks. It creates and removes its
own source-only validation directory inside the managed worktree. Client bytes
are used only in that disposable view, never carried on the server branch.
No product test was added for this mechanical fold. Whole backend and migration
proofs from #1824 carry unchanged; exact-head push CI is read after publication
and its run/job IDs and conclusions are recorded in the structured handoff.
The server-only CI exception is limited to this fold in Legal Artifact Integrity
and the frontend Vite legal guard. Every other job must pass; the final combined
client/release source must pass every job without exceptions.

`check_go("client-build-check")` was denied: this task allows only
`backend-dependency-update` and `admin-portal-build`. No local client build was
run and no guard was bypassed. Android runs its ordinary build after incorporating
this source; the existing push CI runs as configured. SSH dry-run push succeeded
before verification; disk had 785 GiB available. No protected credentials were read.

**Proposed state:** PS-FUNC-IOS-740 remains fixed-unverified as Android reported;
this fold removes its binding dependency only. PS-3.26 remains in_progress.
Implemented binding work, independent client review, installed/live evidence and
owner acceptance remain separate. The iMac's native-picker reproduction is
still separate; this source does not close it. No social action or ledger change.

**Next:** Android incorporates this exact source once, completes guarded ordinary
build plus exact-head CI, and publishes one cumulative 2.2.4 client-source delta
from `f147a603bdddcc5e4b3a200181e975c6bc0e6abc`. The iMac reviews only this binding
delta and carries #1824; coordinator handles client contract/security review.
Assembly and the release grant remain separate tasks.

MAIN UI TOUCHED: none by server. Android's approved 740 UI changes remain on its
branch. Skills used: none (direct repository and verification tools).
No production action, deployment, variable change, migration apply or user email.
