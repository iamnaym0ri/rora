# REFINEMENT List 01, server part (21 Nov 2026)

Branch `server/refine`, from `origin/main` `acb447eca`. Commits: S1 `0c4b7279f`, S2 `b5ab13ad0`, S3 `0d81d1c9a`.
Backend only. No migration, no environment variable, no deploy. All three items reach production only with the
next API release (`prod-pin`).

## S1. GIFs don't send in DMs: FIXED (backend cause)

**Evidence (prod API, deployment on `4689ed29`, Railway logs read with the CLI, read-only):**
- HTTP: `POST /rora/main/messages/send`, 21 Nov 19:31:54Z to 19:33:18Z, two bursts of six from an iPhone (the client
  retries every 5 s), all **503**. Text-only sends before and after answered 201.
- App log for each one:
  - `messaging.uploadAttachment` "Protected attachment upload failed", `outcome: media_upload_transient`, thrown at
    `recordProviderGifClearance (providerGifClearance.js:27:11)`;
  - `media.admission`, `surface: main_dm`, `reason: provider_clearance_unavailable`.
- Line 27 is the `catch` around the `record_provider_gif_clearance_v1` RPC, so the database refused the record.
- The Giphy proxy itself is fine: `GET /rora/main/gifs/trending` answered 200 in the same minute. The provider key is
  not the cause.

**Cause:**
- Live health shows two enabled matchers, `arachnid_shield` and `photodna` (ready).
- The known-content stage records the L1 clearance under `matcherSet()` = `v1:arachnid_shield,photodna@<generation>`
  (PS-SAFE-API-759, `admissionStage.js:95-99`; PhotoDNA always names a generation, `photoDna.js:499`).
- `providerGifMatchers` built the set from bare ids, `v1:arachnid_shield,photodna`.
- Migration 31's recorder looks the clearance up by that exact string, so it never found one and raised
  `provider_gif_l1_unavailable`.
- Every picker GIF sent in a Main DM or a Look Into DM (`stagedMediaUpload.js:190`) was refused this way. The Verse
  channel hub uses the same helper (`attachmentService.js:219`; migration 34 compares `k.matchers` the same way).

**Fix:**
- `admissionStage.js`: every verdict also returns `matchers`, the exact set its clearances are recorded under.
- `providerGifClearance.js`: `providerGifMatchers` uses that set when present and validates it against the RPC's
  own pattern. A malformed set still fails closed. Ids are the fallback only for a stage that reports no set.
- Screening, admission and release are unchanged. Delivery (migrations 32/33) reads back the stored `c.matchers`,
  so it stays consistent.

**Test:**
- `tests/list01ProviderGifDmSend.test.mjs` runs a full `messaging.sendMessage` with a picker GIF. It goes through the
  real `uploadToBucket` and `stageMediaUpload` and the real known-content stage, using production's matcher shape
  (Arachnid plus a matcher named with its generation).
- A fake database keeps migration 16's clearances and enforces migration 31's recorder lookup.
- Result: 201, the GIF is held for admission, and `p_matchers = v1:arachnid_shield,photodna@<gen>`.
- A regression case reproduces the production 503. The same file run against the unfixed code fails exactly as
  production did.

## S2. Typing indicator transport: DONE (the contract android builds against)

- **Route:** `POST /rora/main/messages/threads/:threadId/typing`, body `{ "typing": true|false }`, answers `204`
  (`messageTypingService.js`, `mainController.js`).
  - Auth required.
  - 400 for an id that is not a positive integer, or a body without a boolean `typing`.
  - 404 when the caller is not a participant.
  - No database write.
- **Limit:** the repo's keyed limiter (`rateLimitKeyed`) runs before any database read. It accepts one start ping
  and one stop ping per user per thread per 2 s. Extra pings get a 204 and are dropped.
  - Start and stop count separately, so a stop right after a start still arrives instead of leaving "typing" up for
    6 s.
  - A publish failure also answers 204 (logged), so the client never has an error to toast.
- **Topic:** `messages.typing:<threadId>` (new, `realtimeContract.js` TOPIC/EVENT `messages.typing`), authorised by
  the same `authorizeMessagesThread` as `messages.thread:<id>` (`realtimeTopics.js`).
- **Payload:** `{ threadId, userId, displayName, typing, expiresInMs: 6000 }`. Ids are strings.
  - `displayName` is `rora.name`, the name DMs show (`enrichThreadsWithUsers`), or null. Never the username or email.
- **Delivery:** one frame per other participant (`audienceUserId`). A participant in a block with the sender, in
  either direction, gets nothing, and so does the sender.
  - A DM publishes exactly once. A group publishes once per eligible member.
  - Nothing is emitted on `messages.thread:<id>`.
- **Tests:** `tests/list01TypingTransport.test.mjs` uses the real hub with fake connections, the real authoriser,
  emitter, bus and limiter. It covers:
  - one publish on `messages.typing:<id>`;
  - a second ping inside 2 s dropped, and a ping after 2 s accepted;
  - a non-participant gets 404;
  - a blocked pair, in both directions, gets no event;
  - nothing on `messages.thread:<id>`;
  - the cases for bad id, bad body, outage and 401.

  The realtime contract (`realtimeGateway.contract.mjs`) now checks the new topic's round trip and that the emitter
  is called fire-and-forget.

## S3. Join overlay hero image: FIXED

- `mainPostAccess.js` `shareVerseIdentity`: `verse.heroImageUrl` is now `resolveVerseHeroImages(verse)`. This is
  the chain every Verse card uses, and it is the picture the media authority admits (`verseListingVisuals.js`):
  - the owner's showcase;
  - the compiled hero UI, which is the only copy for a canonical Reader Verse;
  - an image hero, which is how the Aesthetic recipe keeps its picture;
  - Rora's registry art, for Rora's own Verses only.
- It applies to **public, self-joinable Verses only**. Invite-only (first generation included), unlisted and private
  Verses get null.
- **New field `verse.identity`:** `{ name, description, descriptionState, fontClass, nativeFontFamily }`, which is
  `cardIdentity`'s projection.
  - It is complete, so `NativeVerseTitle` (via `useVerseIdentity`) sets the name in the Verse's own font with no
    extra read: `fontClass` for Rora's Verses, `nativeFontFamily` for generated ones.
  - The description is withheld (`null`, `withheld`) unless the Verse is listed.
- `owner_user_id` is now selected for `isRoraVerse` and is never returned.
- **Tests:** `tests/list01JoinOverlayHero.test.mjs` goes through the real read rule over in-memory rows.
  - Public Reader, public generated Aesthetic and Rora's Aesthetic each answer a non-null hero and the right font
    field.
  - Invite-only and private answer null and a withheld description.
  - All 6 fail against the old code.

## Tests run (only what covers the change)

- `npx vitest run` on these files:
  - S1: `tests/list01ProviderGifDmSend` + the known-content, PhotoDNA and provider-GIF suites + `msgMediaSafetySend`:
    18 files, 262 + 33 tests, all pass. The 3 provider-GIF suites need a dummy `SUPABASE_URL`, as CI sets.
  - S2: `tests/list01TypingTransport`: 21/21.
  - S3: `tests/list01JoinOverlayHero` + `mainBatch5ShareAccess`, `mainBatch5R2SharePayloadPrivacy`, `feedBatch3Share`,
    `mainBatch5LinkPages`, `mainBatch5ShareSend`, `mainBatch5ShareSendBoundary`, `mainBatch5R2SharedPostSeat`,
    `release2219cPredefinedVerseShare`, `release2219kEngagement`: 10 files, 128/128.
- `node tests/realtimeGateway.contract.mjs`: 33/33.
- `node --check` on every changed source file. `mainController.js` imports and registers `POST` on the typing route.

## Unresolved / out of scope

- **Pre-existing, not touched here:** `realtimeMechanicalBackend.contract.mjs` fails on a stale marker
  ("/** Total unread DMs" is no longer in `messagingModel.js`), and `realtimeMechanicalFrontend.contract.mjs` fails
  on `useMainInbox.js` (`BADGE_POLL_MS`). `npm run test:realtime` therefore stops after the gateway contract.
- **Restrict:** typing is withheld for blocks only, as specified. A member who restricted the sender still sees the
  sender typing. Messages from a restricted sender are also delivered; restricting only stops them ringing. A
  product call if the owner wants otherwise.
- **Ops note for the next API release:** `infra/release/rel.mjs` with `RAIL_TOKEN=cli` now answers "Not Authorized"
  from Railway GraphQL, while `railway logs` with the same login works. The `rail`/`deploy` steps need a valid
  project token, or a fresh CLI login, at release time.
- **Migration:** none needed.

## Correction (coordinator #2424), commit `6e0d7acd0`

- **Restrict and typing: FIXED.** No typing frame between a restricted pair in either direction, the same as a
  block. `messageTypingService.js` reads `getRestrictedUserIds(sender)` (whom the sender restricted) and
  `filterRestrictorsOf(sender, others)` (who restricted the sender) beside the block lookup. In a group only that
  member is left out. This supersedes the "Restrict" item under Unresolved above.
- **Per-user cap: DONE.** `rateLimitKeyed` `msg-typing-user:<userId>`: 30 accepted pings per 10 s across all
  threads, after the per-thread limiter and before any seat read. Over the cap the ping is a quiet 204.
- **Tests:** `tests/list01TypingTransport.test.mjs` 25/25 (4 new cases):
  - restrict, sender restricted the recipient;
  - restrict, recipient restricted the sender;
  - a group with restrictions in both directions;
  - the per-user cap: 30 seat reads, the 31st ping dropped with no read, another account unaffected, accepted
    again after 10 s.

  All 4 fail against the previous service. `node tests/realtimeGateway.contract.mjs` 33/33.
- **Railway: WORKS.** `railway whoami` refreshed the CLI login. The read-only `RAIL_TOKEN=cli node
  infra/release/rel.mjs rail` then answered: API `131704aa` SUCCESS on `4689ed29` (prod-pin), one automatic
  trigger, push dispatcher `6fe4165d` on `4689ed29`. This supersedes the "Ops note" above.

## S4 (coordinator #2427, GIPHY-direct picker GIFs): STOPPED, owner decision needed (no code written)

**Main DMs: a shape works on 2.2.14 and main.**
- The client reads the response's top-level `attachments` (`messageNormalize.js` `toMainMessage`/`messageMedia`,
  identical at `release/2.2.14` and main).
- An item `{type:'gif', provider:'giphy', providerId, url:<media*.giphy.com>, previewUrl, width, height}` is
  `isGifAttachment` and renders through `ProtectedImage`. `useProtectedMedia` gates only API-origin URLs, so this is
  a plain `<img>` on web and app.
- `vercel.json` `img-src 'self' https: data: blob:` at both refs, and the app bundle has no CSP meta.

**But the database holds it.**
- `media_safety_message_items_v1` (MEDIA_SAFETY 04) reads `main_messages.attachments` and `meta.attachments`. For
  `dm_messages` and `verse_chat_messages` it reads `attachments` and `media_url`/`media_storage_object_key`.
- In `media_safety_build_admission_v1`, any item that is not a registered Rora object counts as unresolved, which
  sets `state awaiting_review`, `hold_reason external_media_unverified` and `visible_at` NULL. That is a human-review
  hold, not an instant send.

**Look Into: `dm_messages` has no free column.**
- Its columns are id, thread_id, sender_subaccount_id, content, content_enc, media_url, media_type,
  media_storage_provider/bucket/object_key, attachments, reply_to_message_id, created_at, edited_at, visible_at and
  media_admission. Every media column among them feeds the trigger.
- A GIPHY reference therefore needs a migration.

**Channel Hub: no shape works on installed builds.**
- 2.2.14 and main render hub attachments only through Rora's byte route by `attachmentId`
  (`SwitchboardMessageList.jsx` `attachmentContentUrl`; `useAttachmentAccess.js` `fetch(…, {credentials:'include'})`
  into a blob).
- A redirect to GIPHY cannot load: a credentialed cross-origin fetch needs GIPHY to echo Rora's origin with
  `Access-Control-Allow-Credentials`.
- So an old hub client shows a GIPHY-direct GIF only if Rora fetches and serves the bytes.

**Options put to the owner:**
- **Main, M1 (no migration):** keep the reference outside `attachments` in a server-only meta field. Client-supplied
  values are stripped. The API returns it in `attachments`, after the moderation projection so a removed message
  stays removed.
- **Main and Look Into, M2 (one function migration):** change `media_safety_message_items_v1` to skip a strict
  GIPHY-reference item. This changes the media-safety gate.
- **Look Into, L1:** additive nullable `dm_messages.provider_gif jsonb`, returned in `attachments`. Or use M2.
- **Hub, H1:** keep today's re-host and scan (works since S1). The privacy line is then scoped to DMs.
- **Hub, H2:** proxy without storing. Rora then fetches on every view.
- **Hub, H3:** new clients only. This breaks installed builds.

**Recommended:** M1 + L1 + H1, with the policy line scoped to direct messages. Legal text is held until the
decision.
