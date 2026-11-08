# PLATFORM-SWEEP round 2.2.7 (the MVP round): server report

Task `server-fix-release` / exec `server-mw7hotvb-5vgyk`, causation `e6e24385-ca1c-4c3d-99ec-51a8a76bcf37` (my
release-findings #2207). Branch **`server/platform-sweep-227`**, from R2.2.6 `f8b758bf`: the live release, with
client and iOS bytes included, so the legal bindings match without folding.

The server docs from `server/platform-sweep-226` (`ec7771ca`) were carried in the first commit. No production
action, deploy, variable, migration apply or user email. One read-only audit-role catalog read
(`evidence/round-227/owner-audit-catalog.mjs`).

## 1. PS-FUNC-API-117 (P1): Aesthetic image posts never published — FIXED on source

**Owner detail:** the post appears in the author's own posts, then disappears.

**What the live requests show** (`evidence/release-2-2-6-release-verification/`):
- Each phone staged 2 images: `POST /verses/aesthetic/posts/uploads/…` 201 ×2, with the stage statuses 200.
- `POST /verses/aesthetic/posts/create` then answered **503 `text_post_operation_unavailable`**: Android 01:36:34Z,
  iPhone 06:04:51Z, ~700 ms, a 260-byte body.
- **No post was written.** No admission, withhold, removal or worker outcome exists for these posts. The 4 stages are
  still `stored` and unconsumed.
- The post the author saw is the composer's optimistic copy, `local:<uuid>` (the CS-6 instant show). It went away
  because the create never confirmed.

**Cause (server):**
1. `createAestheticPost` took its text-only branch when `!(meta.stagedMedia?.length)`. The composer's `stagedMedia` is
   the object `{operationId, items}`, so it has no `length`.
2. The shared axios interceptor adds an `Idempotency-Key` to every FormData request (`rora-frontend/src/axios.jsx:176`),
   so the text-post receipt (PS-FUNC-IOS-722, migration 40) adopted the create.
3. Its commit `commit_verse_text_post_v1` refuses any post whose media is not `[]` (`invalid_text_post_payload`).
4. The catch answered `sendTextPostError` → 503 without an application log.

This came in with `c6294d6f` (4 Nov) and has been live since 2.2.5. **The client payload is correct; no client change
is needed for 117.**

**Fix:** text-only is now decided by the ABSENCE of `meta.stagedMedia` (undefined, null or `''`, exactly as
`parseComposerStagedMedia` decides it). A staged create keeps its composer-stage contract: one consuming parent per
stage, migration 26.

**Proof** (`tests/aestheticStagedCreate117.test.mjs`, **4/4**). It uses the REAL stage function, the REAL create
handler, in-memory tables, and the AestheticPhoneComposer's exact meta:
- the fields: `verseId`, `verseType`, `caption`, `location`, `mood`, `primaryAesthetic`, `vibeTags`, `hashtags`,
  `visibility`, `contentWarning`, `allowComments`, `showLikes`, `allowRemix`, `style {layout: carousel, grain: 20}`,
  `coverIndex`, `mediaMeta` and `stagedMedia`;
- plus the `Idempotency-Key` header.

The four tests:
1. **2 images:** 200, one post, both stage objects as its media in order with the cover first, caption and layout
   fields stored, and no text receipt.
2. **1 image, keyed and unkeyed:** both post.
3. **A keyed text-only create** (`stagedMedia` absent, null or `''`) still uses the text receipt.
4. **A stage of another operation** answers the typed 410 `media_upload_expired`, never the text 503.

**RED** on the old condition: the same request answers exactly the live `503 text_post_operation_unavailable` body
(`evidence/round-227/ps117-red.txt`). **GREEN** after the fix (`ps117-green.txt`).

**For android:** confirm the frozen "posting" drafts from the walkthrough can be sent again after the fix, or are
released cleanly. Their stages are stored and expire on their own.

## 2. PS-FUNC-API-120 (P3): the feed-event 500 for a `local:` id — server part FIXED

`POST /verses/feed/event` now answers **400 `{ error: "Invalid postId", traceId }`** for a non-integer post id
(`local:<uuid>`, `0`, negative, alphanumeric) before any database work. Explore picks are unchanged.

Test: `tests/versePostOutcomeLog122.test.mjs` (the 120 case). **For android:** never emit feed events or comment
reads for a `local:` placeholder.

## 3. PS-FUNC-APP-118 (P1, video) and PS-FUNC-APP-121 (P1, the iPhone joined muted): no server part

**Server ruled out for both:**
- `callService.js` keeps no mute, microphone or camera state.
- The LiveKit token grants `canPublish` / `canSubscribe` / `canPublishData` with no source restriction.
- Every create, join, token and leave since the deploy answered 200, and all sessions ended.

**Video (118, both phones, no camera prompt):** the trace belongs to android and imac (see findings 118).

**Muted join (121, iPhone only):**
- The shared client connects with `micEnabled: true`.
- `connectRoom` captures the microphone BEFORE `setCallAudioActive(true)` applies the native audio route.
- On iOS that route change (`RoraDevice.setCallAudio`) is the prime suspect for a microphone left muted. imac traces
  the AVAudioSession category and mode against the WebView capture.
- android makes the order platform-aware, or re-checks the microphone publication after the route change.

## 4. PS-FUNC-API-122 (P2, owner): Verse Logs for posts that fail or are refused — BUILT on source

**Record:** `verseArch/services/versePostOutcomeLog.js` writes rows of the EXISTING owner log
`verse_owner_audit_events`, which the Verse Logs page already reads through `GET /verses/:id/admin/audit`.
- No new table and no migration.
- The live table has no CHECK on `action_type`, RLS on, and service_role INSERT (read-only audit catalog,
  `evidence/round-227/owner-audit-catalog.json`).
- No D-066 read is needed: no table was created. The existing writer and reader are already used live, with 1,021
  rows.

**Wording classes** (contract `verse-post-outcome-log-2026-11-08.1`):

| Action type | Summary |
|---|---|
| `verse.post.refused` | "A post wasn't published. It didn't meet the rules for posting here." |
| `verse.post.removed` | "A post was taken down after it was posted. It didn't meet the rules for posting here." |
| `verse.post.failed` | "A post couldn't be published because of a problem on Rora's side. Nothing was posted." |

- The author is the actor (person: user + persona).
- The target is `post`, `showcase_work` or `reader_work`. Its id is set when a post existed.
- `metadata` holds only `{contract, outcome, surface}`.
- Never present: a matcher, a match, a hash, a reason code or a score. A known-content refusal reads like any rule
  removal.

**When an entry is recorded:**
- a Verse post, Reader work or Showcase work refused by the publication gate at create (422);
- a staged-media create failing on Rora's side with nothing posted (5xx);
- a post or work becoming `removed` through ANY moderation write (automated decision, async media review,
  moderator). This is hooked in `moderation/repository.js`, fire-and-forget, once per post.

**Proof:** `tests/versePostOutcomeLog122.test.mjs`, 5/5. Client fixtures are generated from the real writer and the
real reader: `contracts/verse-post-outcome-log-2026-11-08.1.json`, generator in
`evidence/round-227/gen-122-fixture.mjs`.

**Known limit:** a held work whose image is refused only through the database's media-admission refusal, which never
writes `moderation_subject_state` `removed`, is not logged yet.

## 5. Checks

- Whole vitest: **4802/4802** (308 files; the 9 new tests included; `evidence/round-227/whole-vitest-227.json`).
- `checkLegalRelease`: exactly the 4 pre-activation issues, with no source mismatch on this combined tree. Three bound
  files were refreshed, and only those: `verseService.js` `81ead5c1→9544c4f3`, `showcaseRuntimeService.js`
  `fbfabee0→e07a1aa9`, `moderation/repository.js` `c75ed856→7d753ea0`. 357 bindings; `activationAllowed=false`.
- No migration, so no pgproof changed. The Security Node chain carries from R2.2.6 (32/32).

## 6. Release proposal entries (for the 2.2.7 assembly)

- **API only:** `backend-logic` changes (the 3 files above, plus `versePostOutcomeLog.js`).
- No migration, no variable, no worker change.
- Web: the shared client changes come from android's 2.2.7 client-source; the server adds none.
- **Post-deploy checks (read-only):**
  - one owner Aesthetic image post appears to others once its checks clear, and a create answers 200;
  - the HTTP log shows no `aesthetic/posts/create` 503 and no feed-event 500 for `local:` ids;
  - a Verse Logs read on the owner's Verse lists entries only for real refusals or removals.
- **Rollback:** the API to the then-current target. The owner-log rows written by 122 are ordinary log rows and stay.

MAIN UI TOUCHED: none (server only). SWEEP-SOCIAL ledger delta 0. Skills used: none.
