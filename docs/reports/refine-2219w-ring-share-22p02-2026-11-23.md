# 2.2.19w ring check (30 → 28) and the `/s/verse-post` 22P02 fix: server, 23 Nov 2026

Request #2604 from the coordinator. Branch `server/refine` (from `main` `5d2bbcd16`, release 2.2.19w). No deploy and no
migration: the fix ships in the next release.

## 1. Ring check: three calls from account 30 to account 28

**How:** inside the live API container, against the live process on localhost: the app's own HTTP path (a test
session for 30 minted as production writes them, the CSRF double-submit, `POST /rora/main/calls/create` with
`{scope: "main", threadId: "2"}`, then `POST /rora/main/calls/end` as 30 after 25 s). The process that holds 28's
realtime connection is the one that rang. The script ran detached in the container, so a dropped SSH link could not
leave a call ringing, and it had a safety net (any call it created still open at the end is ended by 30). Only 30
and 28; nothing answered as 28. Script: `~/rora-refine/ring/ring.mjs` (dry mode first, twice: CSRF 200, no call).

| Scheduled (UTC) | Call | Create (200, a new call) | State at 25 s | Cancel by 30 (200) | Final |
|---|---|---|---|---|---|
| 03:35:00 | 88 | 03:35:00.414Z (`1795404900414`) | `waiting` (ringing) | 03:35:25.682Z (`1795404925682`); ended at 03:35:25.206Z | `ended` / `hangup` |
| 03:38:00 | 89 | 03:38:00.405Z (`1795405080405`) | `waiting` (ringing) | 03:38:25.572Z (`1795405105572`); ended at 03:38:25.289Z | `ended` / `hangup` |
| 03:41:00 | 90 | 03:41:00.430Z (`1795405260430`) | `waiting` (ringing) | 03:41:25.671Z (`1795405285671`); ended at 03:41:25.323Z | `ended` / `hangup` |

- Create times are when the API answered (about 0.4 s after the scheduled second). Cancel times are when the end
  call answered; "ended at" is the row's `ended_at`.
- All three calls were still ringing at 25 s, so 28 did not decline call 2 (or any other).
- Afterwards no call is left open for 28 or 30, as creator or participant (read-only check at 03:42Z); the safety
  net had nothing to do.
- Clean-up: the one test session minted for 30 was deleted (0 left) and its Redis entry invalidated. No phone's
  session was touched. The temporary SSH key `rora-ring-ops` was removed from Railway; its local files and the
  container's temporary folder were deleted.

## 2. `GET /s/verse-post/:n` logs `getUserReportedSubjectIds` 22P02

**Cause (proved live, read-only).** The share page reads the post as an anonymous viewer:
`shareArch/shareService.js` `resolveShareTarget` → `accessiblePostReference(rawId, null)` →
`visiblePostReferences` → `screenRows` → `filterPosts(rows, null)` → `readFilter.filterContentList` →
`repository.getUserReportedSubjectIds(null, "post", ids)`, i.e. `content_reports?reporter_user_id=eq.null`.
`reporter_user_id` is `bigint` (`subject_id` is `text`), so PostgREST answers 22P02, not "no rows". Reproduced in the
container: viewer `null` → 22P02, viewer `undefined` → 22P02, viewer 28 → no error (0 rows). The value that is not a
bigint is the **missing viewer id**, not a post id (post ids are filtered to positive integers before this point).

**Was filtering affected? No.** The reported-ids answer only drives `_moderation.reportable` (whether the Report
action is offered, `readFilter.js` `addModerationFields`). Visibility comes from the moderation state map
(`getSubjectModerationMap`, which reads fine), ownership and the privilege tier. And an anonymous viewer has filed
no reports, so the fail-soft empty set was the correct answer anyway. Nothing reported was shown that should not
have been.

**Fix (`bd7fa57e4`), at the source:** `backend-logic/moderationArch/moderation/readFilter.js`. The read filter no
longer asks `content_reports` for a viewer without a positive integer id (`reporterIdOf`, `viewerReportedIds`):
- the list filter (`filterContentList`) and the feed packets (`annotateContentPackets`) use an empty set;
- the single-item filter (`filterSingleItem`) treats the viewer as not having reported. It called
  `hasUserReported`, which throws, so a null-viewer single read used to reject with 22P02.

A signed-in viewer is asked exactly as before. `shared/legal/release.json`: `readFilter.js`'s source hash
re-recorded.

**Tests:**
- `tests/readFilterAnonymousViewer.test.mjs` (new) 5/5, with a fake PostgREST that answers 22P02 for a null bigint
  as production does:
  - list filter with viewer `null` / `undefined`: no report query; the item is visible and reportable;
  - feed packets with no viewer: no report query;
  - single item with no viewer: resolves (it rejected before);
  - a signed-in viewer is still asked; a post they reported stays visible, not reportable.
- On the old `readFilter.js`, 4 of the 5 fail (the signed-in case passes).
- `npx vitest related moderationArch/moderation/readFilter.js --run`: 277 files, 4384/4384.
- `assertLegalArtifactIntegrity({verifySources:true})` PASS.

**Status:** fixed on `server/refine`, not deployed (next release). After the release, the 22P02 line should stop on
`/s/verse-post` reads.
