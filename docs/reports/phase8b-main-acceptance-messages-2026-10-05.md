# Main acceptance — attachment contract and older-history cursor

Status: **LOCAL_COMPLETE_DEPENDENCY_PENDING**. Helper implementation and isolated verification are complete; lead integration/deployment and affected phone acceptance remain. This is not `SERVER_MAIN_FOLLOWUP_READY` or `READY_MAIN`.

Worktree `/home/iamnaym0ri/projects/rora-main-acceptance-messages`, branch `server/main-acceptance-messages`, base `ad9c5d83c7e3d15bbb2475730cc33e5acba65f6a` (the lead's local tree of published server docs successor `62adecf95a53fdb87aa65c1f46442d877aab3b97`). Attachment prerequisite commit: `bccde3622558af873c33105dd05b0856ad0482e5`. Implementation: **`01a20dba00eabff780db92685f62f8a55e154347`**.

The helper read the entire updated `rora/docs/parking2.md`, including §2A inbox requirements, root AGENTS, supplied Android/iOS reports, previous server/privacy reports, relevant production source and published common-B pagination source. Inbox identity/counts belong to the other helper; Main deletion belongs to the lead. No phone/shared-app/native source, read writer, inbox behavior, message send path, push payload or production setting changed here.

## Attachment prerequisite

The separate `phase8b-main-acceptance-attachment-contract-2026-10-05.md` was committed and relayed before cursor work finished. It supplies the exact rules, MIME table, extension guidance, downstream byte restrictions and route differences.

Main send and Main Look Into both accept three `attachments` files, at most **12,582,912 bytes each**, with the existing fourteen MIME strings (including JPEG/MP3 aliases). No generic image/video/audio wildcard is safe: HEIC/AVIF/SVG, M4A/AAC and Office/ZIP/text-data offerings are outside this contract. Original filename extensions do not authorize files; MIME plus byte checks do. Protected storage and media projection stay intact. Native selection, real upload/retry and playback/export must still be proved on each phone.

The legacy Verse DM/chat route declarations now use `CHAT_ATTACHMENT_LIMITS.files` instead of the misleading literal four. The parser already capped them at three, so accepted input is unchanged. Those legacy handlers persist only the first supplied file: this existing limitation is explicitly documented, not represented as multi-file support. Clients on those paths should offer one file. Main/Look Into persist all three. The dedicated Channel Hub private attachment lifecycle retains its separate 10 MiB/six-type rules.

A single reviewed `verseController.js` fingerprint in `shared/legal/release.json` is refreshed. Legal text, approval/activation choices and every other fingerprint are unchanged by this helper.

## Older-history finding and repair

The production Main query sorted only `created_at DESC` and filtered older pages with `created_at < before`. The former millisecond writer permitted equal timestamps. Current database commit-order triggers make new ordinary sends strictly ordered, and the read-only production aggregate at **2026-10-05T18:40:09Z found zero existing tied instants** in either Main or Verse DM tables. No current live missing-message incident is claimed.

A real current-schema clone nevertheless reproduced the boundary defect with schema-valid historical rows: seven messages, five sharing the same exact microsecond timestamp, page size three. Following the real Main endpoint's `nextBefore` delivered **four of seven**, skipping three tied rows. Historical fixtures were inserted with the insert-order trigger disabled only inside that isolated clone transaction, then immediately re-enabled. This is the same historical-data mechanism used by the existing since-cursor regression; production triggers were never disabled or changed.

The repair orders Main's older query by `(created_at DESC, id DESC)` and resumes below both values. Main's in-memory response sort uses numeric bigint ordering at timestamp ties rather than lexical `10 < 9`. The development file fallback emits/consumes the same opaque cursor shape with its existing string IDs. No SQL migration or backfill is required.

### Exact compatible contract

Endpoint remains `GET /rora/main/messages/threads/:threadId`; `limit`, `before` and `since` parameter names remain unchanged. A full/older page with more history now answers, for example:

```json
{
  "pagination": {
    "hasMore": true,
    "nextBefore": "2026-10-01T10:00:01.123456+00:00|1000001",
    "limit": 3
  }
}
```

Pass **the entire opaque `nextBefore` string unchanged** in the next `before` query parameter, using the client's normal URL encoding. This represents `created_at < timestamp OR (created_at = timestamp AND id < id)`. The server preserves timestamp microseconds, validates both components before constructing the PostgREST OR expression, and does not need the named message to still exist. A final page answers `hasMore: false, nextBefore: null`. Messages within a page remain oldest-to-newest.

Bare timestamp cursors from an older response remain accepted with their prior strict timestamp-only meaning. They cannot recover ties that the old cursor omitted; a new full load obtains a composite cursor. Existing `since`, `nextSince`, read responses and own/peer read-position privacy are unchanged; `changed` remains absent and the safe client reread stays required. Main Look Into already uses the stable ascending `(created_at,id)` since/cursor contract and is unchanged. Legacy in-Verse history pagination is outside this Main repair.

Published common B `6397f654d895604caede416f54693beeedb30b41` was independently fetched through the existing GitHub connector. Its `MessagesSection.jsx` passes `pagination.nextBefore` verbatim; `lib/threadPaging.js` treats it opaquely and preserves older state across since loads. Therefore this Main fix needs **no shared-app code change**. Exact file/blob excerpts are in `android-b-cursor-compatibility.json`; this is source compatibility, not an installed phone test.

Rollback is the scoped code revert, with no SQL rollback. A browser/phone holding a composite cursor should reload the thread after rollback because an older server only understands bare timestamps. Preserve the preexisting server privacy/commit-order fixes when reverting this change.

## Verification

| Check | Result | Evidence |
|---|---|---|
| Main older cursor, actual current-schema PostgreSQL/PostgREST/Express route, before repair | **1/2 pass**, intended tie case fails: 4/7 rows | `older-baseline.txt`, `older-baseline.json` |
| Same path after repair | **2/2 pass**, 7/7 rows in pages 3+3+1; one-row pages also complete | `older-fixed.txt`, `older-fixed.json` |
| Existing since/commit-order/concurrency suite | **9/9 pass** | `since-regression.txt`, `since-regression.json` |
| Existing read privacy and published-client receive/edit/delete/SSE suite | **6/6 pass** | `privacy-regression.txt`, `privacy-regression.json` |
| MIME/count/size multipart contract | **31/31 pass** | `attachments-parser.txt` |
| Existing real image decoder/byte safety suite | **5/5 pass** | `attachments-bytes.txt` |
| Cursor scalar/tuple/filter validation | **7/7 pass** | `cursor-unit.txt` |
| Changed-module syntax, diff whitespace, legal artifact and serving guards | **PASS** | receipt |
| Deployment, installed phone history/attachment behavior | **NOT RUN by helper** | lead/device acceptance |

The older proof additionally checks numeric IDs across a digit boundary, exact page retries, continuation after editing/deleting the anchor and inserting a newer tail, legacy timestamps, nonmember 404, requester-only read marks, since delivery and absence of `changed`. The existing nine-case suite preserves Main/Look Into late-commit delivery, read/unread ordering, boundary ties, edit/delete behavior and the extracted shared client's polling fallback. The six-case privacy suite covers published Android/iOS extracted clients and content-free SSE; those are harness checks, not physical phones or human sensory evidence.

Proof sessions are synthetic, isolated cookie sessions; only `requireAuth` is doubled in the real router stack. Production sign-in, phone binding and user consent are not under test. The stack uses the lead's fresh configuration-only current-schema environment, refuses external HTTP egress and deletes each unique clone/PostgREST container at teardown. The parent proof environment remains owned by the lead. No production fixture, message, media, schema or setting was created/changed; the only production operation here was the read-only aggregate tie inventory. The existing since suite reapplied its already-live historical commit-order migration only to its own clone; no new migration was authored.

Reproduce from `backend-logic`:

```sh
sg docker -c 'RORA_PROOF_STATE=/absolute/proof-state.json node --experimental-test-module-mocks --test tests/messagesOlderCursor.pgproof.mjs'
sg docker -c 'RORA_PROOF_STATE=/absolute/proof-state.json node --experimental-test-module-mocks --test tests/messagesSinceCursor.pgproof.mjs'
sg docker -c 'RORA_PROOF_STATE=/absolute/proof-state.json node --experimental-test-module-mocks --test tests/messagesReadPrivacy.pgproof.mjs'
node --test tests/chatAttachmentLimits.test.mjs tests/messageCursor.test.mjs
npx vitest run tests/uploadBytes.test.mjs
```

## Integration and remaining ownership

The lead can cherry-pick the prerequisite, implementation and report/evidence commits, preserving the inbox helper's disjoint `countUnreadThreads` change in `messagingModel.js`. The lead owns deployment, current-source receipt, owner-folder copy and coordinated phone windows. No separate helper migration is pending. Android can immediately align attachment offerings and continue using the opaque older cursor; iMac verifies the same source on iPhone. Main acceptance remains open until both device tracks report their affected installed behavior through the owner/coordinator.
