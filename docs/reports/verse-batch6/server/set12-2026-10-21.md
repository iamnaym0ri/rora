# Set 12: owner Q10 and Q11 (21 Oct)

Task `server-continue-after-source`, execution `server-mvhskcqw-7ektq`, 2026-10-21. Input: server-source `3ea20bb2` (#636), which the iMac passed in #640 (SR6-01..08 all closed). The owner's directive #80 answered the two items raised in #636: Q10 approves the one-line stage fix, and Q11 has the Track A gap fixed now. The iMac reviews the delta from `3ea20bb2`. Evidence codes: C = source; I = isolated evidence (tests and disposable-PostgreSQL proofs); C-live = read-only production catalog read. No P2 is claimed.

## 1. Item → change → tests

| Item | Change | Tests |
|---|---|---|
| **Q10** (approved Main change, "owner Q10 21 Oct") | `shared/stagedMediaUpload.js`: a failure of byte preparation leaves the stage as `typedUploadRefusal(error) \|\| error` (was `toTypedMediaError(error) \|\| error`). `typedUploadRefusal` is SR6-06's: `toTypedMediaError` first, then the byte inspector's own refusals (content mismatch/empty/bad name → `invalid_media_bytes`; unsupported type → `unsupported_media_type`; too large → `file_too_large`; each with `reason: "content_inspection"`). Anything else stays untyped, so it is never a definite refusal. The comments in `stagedMediaUpload.js` and `mediaErrors.js` now say so. `toTypedMediaError` itself is unchanged | **I, real upload path**, each on the real transport/handler → `stageMediaUpload`/`stageMessageAttachmentUpload` → `uploadBytes` → inspector (only storage, registry and account-lifecycle edges doubled): **Main DM attachment staging** (registered route): a mislabeled `bad.png` → `400 {code: invalid_media_bytes, reason: content_inspection}`, no `Retry-After`, no stage row, no upload; control: a genuine PNG stages (`tests/mainBatch4MainMessageAttachments.test.mjs`, 1 new test). **Look Into attachment staging** (registered route): the same 400, no writes (`tests/mainBatch4LookIntoMessageAttachments.test.mjs`, 1 new). **Profile media** (the real `updateProfile`): the same 400; the bytes are refused after the lifecycle check and before any bucket, stage, admission or profile write; controls: the decoder's own refusal still answers `invalid_media_bytes` without `reason`, and a genuine PNG reaches staging (`tests/verseB6Q10ProfileMediaRefusal.test.mjs`, 3 new). **Negative control:** with the stage line at `3ea20bb2`, the three refusal tests fail (503, 503, and an untyped error escaping the profile handler). Stage suites (node:test) `msgMediaSafetyUnits` 23/23 and `stagedMediaUpload` 4/4, the same as the base. Reader create (`verseB6ReaderUploadRefusals`) 12/12, unchanged |
| **Q11** (SENSITIVE: account deletion) | `roraArch/contracts/accountDeletion.js`: `{audience_token_verse_grants, granted_by_user_id, ANONYMISE}`. **No SQL.** The live purge walks the manifest the API passes it | **I** `tests/verseB6TrackADeletion.pgproof.mjs` **6/6** on PostgreSQL 17.11: T1 the Track A migration run verbatim gives the live shape; T2 classification, census and nullability; T3 negative control (the old manifest leaves the operator's id; one transaction, rolled back); T4 the **live purge loop verbatim** (md5 `9772ff20…`): a deleted operator's id leaves every grant, and rows, owner binding, times, revocation and the effective grants are identical; T5 an owner's deletion still cascades only that Verse's grants; T6 the runtime identity (service_role) reads every column the API selects. Receipt `evidence/set12-track-a-deletion-pgproof.json` |

## 2. Q10: what each surface answers now (C6-MAIN-UPLOAD)

The reachable inspector refusal through the stage is the **content mismatch**, an image whose bytes are not the type it claims. Empty and oversize files are refused earlier, the inspector's name is synthetic, and its image types equal the media-class table's.

| Surface | Before | Now | Code |
|---|---|---|---|
| Main DM attachment staging | 503 `media_upload_transient` + `Retry-After` | 400 `invalid_media_bytes` (`content_inspection`) | I |
| Look Into attachment staging | 503 | 400 | I |
| Profile picture, banner, background | 500 (untyped) | 400. For the refused slot nothing is staged or admitted, and the live profile isn't written; an earlier good slot in the same request may already hold a pending admission (SR6-09) | I (one slot); C (slot order) |
| Main DM send with inline files | 500 | 400 plus B5's `definite: true`, `operation: {state: "not_committed"}` (prepare phase); no message insert | C; I (iMac #652) |
| Look Into send with inline files | 500 | 400 `{code, message, reason, error}`, **without** `definite`/`operation` (SR6-09); no message insert | C; I (iMac #652) |
| Group update with an avatar | 500 | 400 for the avatar; the name and description in the same request were **already saved** (SR6-09) | C; I (iMac #652) |
| Group create with an avatar | `201` with `reasonCode: "avatar_unavailable"` | `201`, group created, avatar refused with `reasonCode: "invalid_media_bytes"` | C |
| Verse anonymous persona picture | 500 `anonymous_picture_failed` | 400 | C |
| Reader create | 400 (SR6-06) | unchanged | I |
| Main post create, legacy Feed post | 500 | **500, unchanged**: their catch maps no media error. Q10 doesn't cover them, so nothing changes | C |
| Channel Hub attachments | 400 `CHANNEL_HUB_ATTACHMENT_*` | unchanged (they call the inspector directly) | C |

**Client contract for android (Main's only Q10 change):** wherever Main shows these surfaces, map `400 invalid_media_bytes` (and `unsupported_media_type`/`file_too_large`) to "this file can't be used", never offering a retry of the same file. Message sends already map the code (`platform/reliableSendPolicy.js`); profile media and the group avatar need the same mapping. The refusal is about the file only (SR6-09): a Look Into send has no `definite`/`operation` fields; a group update's name/description may already be saved; a profile request may already hold an earlier slot's pending admission. Nothing else in Main changes. `reason` is diagnostic; key on `code`.

## 3. Q11: the release item (separate, SENSITIVE: account deletion)

| Item | Value |
|---|---|
| Change | Deletion manifest entry `audience_token_verse_grants.granted_by_user_id` → anonymise (backend bytes only) |
| SQL | **None.** The live `purge_account_database_v2(bigint,uuid,jsonb,text)` (md5 `9772ff20bb95261259ab035613c2f616`, re-read today, unchanged) takes the manifest as `p_manifest` |
| Live facts (C-live, read-only transaction) | column bigint, nullable, no FK, no trigger on either Track A table; 6 grants, all 6 carrying an operator id; RLS on; service_role `arw` |
| Effect on deletion | the deleted operator's id becomes NULL on every grant they made; the grant, its `granted_owner_user_id` binding (the actual authority), times and revocation stay. The audience API never reads the column (`audienceTokenModel.js` `GRANT_COLUMNS`) |
| Order | ships with the B6 API; no database step. Independent of the grants migration |
| Rollback | the API rollback (the older manifest stops anonymising). Ids already cleared stay cleared: that is the deletion itself |
| Proof | 6/6 above |
| Census | with this entry, every live column carrying a census name (96) is classified (computed over the live column list read today) |

## 4. Findings recorded, not changed

1. **Two sibling Track A columns are also unclassified.** The census names don't include them, so nothing flags them:
   - `audience_service_tokens.created_by_user_id` (nullable; 2 live rows set). Recommended: anonymise.
   - `audience_token_verse_grants.granted_owner_user_id` (NOT NULL). Recommended: purge. Such a row is void once its owner is gone, because the Verse either cascades away or has changed owner.

   Q11 named one column, so these wait for the owner. They are cheap to add (no SQL; same proof pattern).
2. **A wider net finds about 60 more actor-style columns outside the manifest.** These are names ending `_by` or `*_user_id` that the census doesn't use, across moderation, legal, child safety, workers and older Verse tables (e.g. `verse_chat_rooms.created_by`, `verse_invites.created_by`, `content_reports.resolved_by`). Some are worker ids, not accounts; some are audit actors with retention duties. This is a pre-existing, cross-track deletion audit, not B6 scope. Recorded for the owner; the list is `evidence/set12-wider-census.txt` (catalog metadata only). The coordinator can ask for it as a track.
3. Main post create and the legacy Feed post still answer an inspector refusal with 500 (§2). Changing that would be a further Main change, not covered by Q10.

## 5. Integrity

- **Freeze (#75):** this backend + android `33140e42` (client-slice #641, the latest; #643 asks only for a CSS colour fix): `test:command-panel-phase2` exit 0, operations 18/18, **freeze 9568/9568**. No deltas.
- **Whole backend vitest** vs `dec33f21` (placeholder env): no new failing file or test (head 58 failing files, base 59, all inherited load failures).
- **Legal:** `stagedMediaUpload.js` and `accountDeletion.js` re-bound (`mediaErrors.js` is unbound); `activationAllowed=false`; four inherited issues only.
- **Production:** one read-only catalog read (inside `BEGIN … READ ONLY … ROLLBACK`: Track A columns, constraints, triggers, ACLs, row counts only, and the purge md5). No build, install, deploy, environment change or production write.
- **Migrations:** unchanged and unapplied. Grants `6f383961…` (SENSITIVE, before the API); report index `d41a871b…` (after the API).

## 6. SR6-09 correction (iMac #652 on `c9963f51`; docs only)

The iMac passed the Q10 executable repair and Q11, and found that the first version of C6-MAIN-UPLOAD described two surfaces wrongly:
- it grouped the Main DM and Look Into inline sends, promising both B5's receipt fields; only Main DM returns them;
- its "nothing … written" read as covering the whole request, while a group update saves its name and description before the avatar refusal.

Corrected in `contracts.md` (revision 13) and §2 above, to describe the handlers exactly as they are. No handler, receipt field or response changed: the finding authorizes none. The other per-file boundaries are stated as well: an earlier file in a multi-file request may be staged, and an earlier profile slot may hold a pending admission. Group create's `201` partial result is kept.

Integrity of this correction: `backend-logic` and `shared` are byte-identical to `c9963f51` (`git diff --stat c9963f51 -- backend-logic shared` is empty), so the executable, Q11 and SR6-01..08 passes carry. Freeze (#75) with android `a4662cfa` (#646, the latest client-slice): `test:command-panel-phase2` exit 0, operations 18/18, freeze 9568/9568, no deltas.

MAIN UI TOUCHED: owner Q10 21 Oct (server answer only: typed 400 instead of 503/500 for a mislabeled image on Main's staged message attachments, profile media, inline sends and group avatar; android maps the copy). Q5 "owner Q5 21 Oct" carried.
VERSE DIRECTION: D8 (truthful, definite upload outcomes on every staged surface, Verse ones included); D10 (Main changed only as approved in Q10).
NEW SYSTEM: none.

Evidence: `docs/reports/verse-batch6/server/evidence/set12-tests.txt`, `docs/reports/verse-batch6/server/evidence/set12-track-a-deletion-pgproof.json`, `docs/reports/verse-batch6/server/evidence/set12-wider-census.txt`.
