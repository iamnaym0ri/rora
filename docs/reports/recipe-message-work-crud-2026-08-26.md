# Recipe message and work CRUD — implementation report

Date: 2026-08-26  
Status: implemented and production schema applied

## Scope

This change adds sender-owned message editing/deletion to the shared Verse communication substrate and permanent owner deletion to Reader and Showcase works. It preserves the existing send/read contracts and keeps each recipe's presentation language.

## Fixed

### Shared message data contract

- Added authenticated, rate-limited `PATCH` and `DELETE` routes for both Verse DMs and Verse chat messages:
  - `/verses/dm/messages/:messageId`
  - `/verses/chat/messages/:messageId`
- Added strict Zod request schemas. Actor user/subaccount identity is not accepted from the request body.
- DM mutations re-prove thread membership and exact sender-subaccount ownership.
- Chat mutations re-run the authoritative room/channel or legacy-lane resolver and then require exact sender-subaccount ownership.
- Only media-free text messages can be edited. Attachments and GIF/media messages are delete-only.
- Successful text edits set `edited_at`; all message projections now return that coordinate.
- Deletes clear replies to the removed message before hard deletion.
- DM deletion recalculates the thread's canonical latest-message summary.
- Modern Channel Hub attachment deletes detach committed stages, remove message descriptors/receipts, and hand the detached storage object to the existing cleanup worker.
- Edit/delete actions emit the existing content lifecycle telemetry and Verse audit events when a Verse coordinate exists. Edited content also re-enters the existing moderation hook.

### Production database

Per the repository rule for small/medium Supabase changes, SQL was applied directly to the live production database using backend environment credentials; no migration file was added.

Applied:

- nullable `edited_at timestamptz` on `dm_messages`
- nullable `edited_at timestamptz` on `verse_chat_messages`
- `mutate_owned_dm_message_v1(uuid,bigint,text,text)`
- `mutate_owned_verse_chat_message_v1(uuid,bigint,text,text)`

Both functions are atomic, `SECURITY DEFINER`, use a pinned `pg_catalog, public` search path, and can only be executed by `service_role` (not `public`, `anon`, or `authenticated`). The mutation predicate includes both message id and sender subaccount id.

### Message presentation across recipes

- The shared `ChatBlock` now provides sender-only Edit/Delete controls, inline confirmation, inline text editing, errors, and an appended `(edited)` mark. This covers the general recipe renderer plus the tablet and tech wrappers that reuse it.
- The Aesthetic phone's separate native renderer now has the same data actions expressed in its phone UI language.
- Channel Hub's three presentation layouts receive the shared ChatBlock actions through the stage adapter. The adapter carries exact actor ownership and edit state without inventing client authority.
- Attachment/GIF rows expose Delete but never Edit.

### Reader works

- Existing owner-only work editing remains the canonical edit path.
- Added owner-only permanent delete with an `expectedUpdatedAt` compare-and-swap coordinate.
- Added confirmation UI in active and archived work surfaces across Ink Archive, Reading Room, and Broadsheet layouts.
- Deletion removes the work row and its cascading discussion/activity rows, plus non-FK Reader saves and presence rows.
- Attached library Resources are intentionally retained because they are independently owned/shared Verse resources.
- A `reader.work_deleted` audit event is recorded best-effort.

### Showcase works

- Existing owner-only work editing remains the canonical edit path.
- Added owner-only permanent delete with an `expectedUpdatedAt` compare-and-swap coordinate.
- Added a recipe-native confirmation dialog and Delete action to the Work inspection surface, shared by all Showcase layouts.
- The removed Work's bound cover is released through the existing Resource lifecycle rather than deleting raw storage directly.
- A `showcase.work_deleted` audit event is recorded best-effort.

## Partially fixed

None of the requested visible/data CRUD behavior is partial.

## Deferred

- Historical legacy chat/DM media rows store only a public URL and may point at either Rora-hosted or externally supplied media. Their message rows are permanently deleted, so the attachment/GIF disappears from product data and every UI. Raw storage deletion is intentionally not guessed from the URL because a client-supplied first-party URL could reference an object owned by another feature. Modern Channel Hub attachments do carry an owned storage coordinate and are cleaned by the existing worker.
- This change does not add edit/delete for Reader/Showcase discussion comments; the request named messages/attachments/GIFs and Reader/Showcase works.

## Audit mismatch

- `tests/readerParticipationContract.mjs` currently has two stale source-location assertions. It searches `readerArchiveBlock.jsx` for `ReaderAvatarEditor` and the old profile button even though the current Reader layout architecture moved those implementations to `ReaderParts.jsx`, `ReaderOverlays.jsx`, and the layout roots. The implementation is present and the production frontend build succeeds. This mismatch predates and is unrelated to work deletion; it was not rewritten as part of this CRUD change.
- Focused ESLint reports seven existing `react-refresh/only-export-components` warnings in mixed component/helper files and zero errors.
- Vite retains its existing large-chunk advisory; the production build completes.

## Verification

Passed:

- `node tests/recipeContentCrud.contract.mjs` — 7/7
- `node tests/recipeMessageCrud.pgproof.mjs` — 4/4 live production schema/function/privilege proof
- `node rora-frontend/src/blocks/features/channel-hub/runtime/__tests__/stageAdapterAttachment.contract.mjs` — 7/7
- focused ESLint across all changed frontend CRUD surfaces — 0 errors, 7 existing warnings
- `npm run build` in `rora-frontend` — production Vite build passed; prebuild Command Panel suites passed 18/18 and 9400/9400
- `node tests/readerCanonicalRuntimeContract.mjs` — 16/16
- `node tests/showcaseCanonicalRuntimeContract.mjs` — 36/36
- `node tests/showcaseBackendWiringContract.mjs` — 11/11
- `npm run check:syntax` in `backend-logic`
- `git diff --check` on the changed backend/frontend surfaces

Known audit mismatch:

- `node tests/readerParticipationContract.mjs` — 12/14; the two failures are the stale source-location checks described above. All other Reader participation checks passed.
