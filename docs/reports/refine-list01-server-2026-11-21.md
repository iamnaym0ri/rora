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

## S4 decision M1 + L1 + H1 (coordinator #2430): DONE (migration 67 written and proven, NOT applied)

Commits: `d0494f381` (migration 67), `f74fa7484` (server), `19a11874e` (legal page and bindings).

**The reference:** `contracts/providerGifReference.js`, `{provider:'giphy', providerId, url, previewUrl, width, height}`.
- It is minted only by `gifProxyService.resolvePickerGifReference`: GIPHY by id, so the client's URL is never
  stored.
- Only GIPHY's CDN is kept (`media*.giphy.com`, `i.giphy.com`, https, no credentials, port or fragment), at the
  rating `g`/`pg`/`y`.
- An unknown, unrated or over-rated id, or an off-CDN answer, gives the transient error (`media_upload_transient`,
  503) before any write.
- The by-id answer is cached.
- Every read re-validates the reference, so a malformed or planted value is dropped.

**Main (M1):**
- The reference is stored in `meta.providerGif`. A client-supplied value is stripped (`messagingService.sendMessage`).
- A picker GIF is no longer media, so a GIF-only send is delivered at once: no staging, no admission, no known-content
  call.
- `projectMainMessageForResponse` adds it to `attachments` after the moderation filter. It is not added on a
  `removed_notice` view, and the field itself is never returned.
- Forward copies the stored reference (source meta).
- Editing a GIF-only message answers the existing 409 `message_not_editable`, without touching the SQL function.

**Look Into (L1):**
- The reference is stored in `dm_messages.provider_gif` on the plain send (instant) and the held send (uploads are
  admitted, the GIF rides along).
- The staged route commits its uploads through `commit_staged_verse_dm_v1` unchanged, then attaches the reference
  with an UPDATE.
  - The UPDATE is guarded by `provider_gif IS NULL`. The admission triggers ignore it, and the uploads' hold keeps
    the row private meanwhile.
  - A replay of the same operation retries it.
- Reads that now return it in `attachments`, and never with the row's storage key:
  - the Look Into thread read and the released view;
  - the Verse's own DM read (`verseModel.getDmMessages`, `verseService.projectVerseMessageForResponse`).
- Editing a GIF-only Verse DM answers `MESSAGE_EDIT_TEXT_ONLY`.

**Account deletion:** erasing an account deletes its `dm_messages` rows whole (the account trigger cascades; no
column is redacted), so the column goes with them.

**Migration 67** (`backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-21_67_dm_provider_gif{,.rollback,.verify}.sql`):
- One nullable jsonb column, with no default.
- A CHECK keeps GIPHY's CDN and the provider id pattern.
- No grant, RLS, trigger or function change. Privileges are table-level only, and the new column has the same
  privileges as every other column.
- `tests/list01DmProviderGif.pgproof.mjs` on a disposable PostgreSQL 17, 7/7:
  - apply, and a second apply refused;
  - verify as service_role (the D-066 runtime read);
  - an authenticated member reads it under the same RLS policy;
  - the CHECK rejects non-GIPHY, http, `giphy.com` pages, look-alike hosts, a fragment, tenor and a bad id;
  - `media_safety_message_items_v1` (MEDIA_SAFETY 04's own text) returns `[]` for a GIF-only row;
  - rollback leaves the other rows intact, and a re-apply works.

**Channel Hub (H1):** unchanged. `hubProviderGifStage` and `hubProviderGifDelivery` pass, and the S1 test now covers
the shared staging and the hub proof (`list01ProviderGifClearance.test.mjs`).

**Installed builds render it:**
- At `release/2.2.14` and main, `messageNormalize.js` `toMainMessage`/`messageMedia` read the response's
  `attachments` (Look Into: `messageMedia(…,'lookInto')`).
- `isGifAttachment` leads to `<ProtectedImage referrerPolicy="no-referrer">`. `useProtectedMedia` gates only
  API-origin URLs, so this is a plain `<img>`.
- `vercel.json` has `img-src https:`.
- No client change is needed.

**Privacy line:**
- `UpcomingPolicy.jsx` carries the owner's DM sentence verbatim, and the "Verified GIFs" sentence is narrowed to
  Channel Hub.
- `release.json` `sourceBindings` was re-recorded for the 8 bound files this branch changed.
- `assertLegalArtifactIntegrity({verifySources:true})` PASS: 357 bound, `activationAllowed` false.

**Tests:**
- vitest: 12 files, 275/275. This covers `msgMediaSafetySend` (the S4 cases), `list01GiphyDirectReads`,
  `list01ProviderGifClearance`, `mainBatch4StagedLookIntoMessage`, the hub GIF suites, `providerGifClearance`, the
  `walkthrough225Gif*` suites and the two earlier `list01` suites.
- Earlier this turn, also green: the 11 DM messaging, reporting and protection vitest suites (249 tests), and
  `dmThreadCachePrivacy`, `modMediaSafetyChildSafetyReporting` and `stagedMediaUpload` under node:test.

**Release 2.2.19q steps for S4:**
1. Apply migration 67 (check_go production-migration): rehearse, apply, run verify, then `NOTICE
   migration_67_verify_ok`.
2. Read-only check before the API deploy: `SELECT count(*) FROM main_messages WHERE meta ? 'providerGif'` should be
   0. A planted pre-deploy value is shown only if it points at GIPHY's CDN.
3. Then the API deploy.
4. `UpcomingPolicy.jsx` is in the phone bundle (`main.jsx` imports it), so the release's freeze record covers it.

**Needs a decision (not changed; may be a notice question):**
- The interim notice `provider-gifs-privacy`, shown with the policy in force (2026-09-05) and r9-r16, says picker
  GIFs in Main DMs and Look Into are checked and stored by Rora.
- Upcoming r16 (effective 2 December) says "GIPHY doesn't receive your IP address".
- Both become inaccurate when 2.2.19q ships. The second is already inaccurate today: the picker shows GIPHY's
  previews straight from GIPHY's CDN (`GifPickerModal.jsx:231`).
- Proposed: revise the `provider-gifs-privacy` interim notice. That is a notice, not a new version: no document id,
  hash or acceptance change. Its paragraph would be: "GIFs you send in direct messages from the built-in GIPHY picker
  are shown directly from GIPHY's servers, and Rora doesn't store them; when one is shown, or while you browse the
  picker, GIPHY receives your device's IP address and standard request details, under GIPHY's own privacy policy.
  Channel Hub keeps the known-material check for messages whose attachments are all picker GIFs …".

## S5 (coordinator #2433): invite join says `alreadyMember`. DONE

**Change:** `POST /verses/join/:token` (`verseService.acceptVerseInvite`) now answers `alreadyMember: true` on the
already-member branch and `false` on the branch that creates the membership.
- It is additive: every other field is unchanged.
- The already-member branch still uses no invite and writes no audit row.

**Binding:** `release.json` re-recorded for `verseService.js`. `assertLegalArtifactIntegrity({verifySources:true})`
PASS, 357 bound.

**Tests:** `tests/list01InviteJoinAlreadyMember.test.mjs` 2/2, through the real handler over in-memory Verse, invite
and membership.
- A new member gets `false`.
- The same member's second call gets `true`.
- The invite is used once and the audit runs once.
- Both answers have the same keys apart from `alreadyMember`.

`tests/verseB6S2InviteLogPrivacy.test.mjs` still passes, 5/5.

## S6 (coordinator #2436): legal texts match GIPHY-direct. DONE (r17 built; step L17 generated and proven, NOT applied)

Commit `b57b2e196`. Files are in `docs/reports/release-2219q-2026-11-21/legal/`: `r17-wording.json`, `gif-notices-wording.json`, `build-r17.mjs`, `legal-r17-notice.gen.mjs`, `legal-r17-notice.sql` and `legal-r17-notice.rollback.sql`.

**How (the R-pattern, as r10-r16):**

- Privacy Policy r17 = `privacy:2026-11-21.r17:1f7635730ad0538c`. It is r16 with exactly the two GIPHY sentences corrected and one changelog line appended.
- It keeps the same 2 December 2026 effective date, with no new acceptance, no email and no in-app banner.
- The Terms stay r11. `catalog.upcoming` and `release.json` select r11 + r17.
- Every notice that covered r16, and the PhotoDNA notice, now also lists r17.
- The interim notices `provider-gifs-privacy` and `provider-gifs-terms` are revised as notices: no document id, hash, acceptance or date change, only their sha256 is recomputed.
- The old revisions r9-r16 stay byte-for-byte; they are history and are not served as in force or upcoming.

**Changed sentences (verbatim):**

- r17 `p4[4]`:
  - before: "GIF search runs through Rora's server: we send GIPHY your search words and fetch the GIFs ourselves, so GIPHY doesn't receive your IP address."
  - after: "GIF search runs through Rora's server, which sends GIPHY your search words. The GIFs you browse in the picker and GIFs sent in direct messages load straight from GIPHY's servers, so GIPHY receives your device's IP address and standard request details, under its own privacy policy."
- r17 `p8[11]`:
  - before: "• GIPHY provides GIF search, under its API terms. Rora's server sends GIPHY your search words and fetches the GIFs itself, so GIPHY doesn't receive your IP address."
  - after: "• GIPHY provides GIF search and the GIFs themselves, under its API terms; GIFs in the picker and in direct messages load from GIPHY's servers."
- r17 changelog: "21 November 2026: one change to the version of 19 November 2026, with the same 2 December 2026 effective date. GIFs from the built-in GIPHY picker in direct messages, and the GIFs you browse in the picker, now load straight from GIPHY's servers, so GIPHY receives your device's IP address and standard request details. This version corrects the two sentences that said otherwise (see "Information from other people and services" and "Service providers and other recipients"). Nothing else changed."
- Both notices' title: "GIFs from the built-in GIPHY picker" (it was "Safety checks for GIFs from the built-in picker").
- `provider-gifs-privacy` paragraphs:
  1. "GIFs you send in direct messages from the built-in GIPHY picker are shown directly from GIPHY's servers, and Rora doesn't store them; when one is shown, or while you browse the picker, GIPHY receives your device's IP address and standard request details, under GIPHY's own privacy policy."
  2. "In Channel Hub, GIFs selected from the built-in GIPHY picker still need clearance from the known child sexual abuse material check using Arachnid Shield before Rora stores them. When all of a Channel Hub message's attachments are verified picker GIFs, this is the only automated image-content check: they are not sent to Google Cloud Vision for nudity screening and do not wait for routine human media review. If a Channel Hub message also contains an ordinary uploaded attachment, all its media follow the ordinary screening process instead."
  3. "GIF files you upload yourself and other uploaded media follow the usual checks. Text sent with a GIF still goes through the text checks. How picker GIFs are shown and checked does not change Rora's rules against nudity and sexual content, or the reporting, restriction and removal processes."
  4. "This section qualifies the statements about nudity checks in the safety notices above and in the updated Privacy Policy taking effect on 2 December 2026. Where they say images and videos are checked, GIFs shown from GIPHY in direct messages are not checked by Rora, and in Channel Hub the picker-GIF exception described here applies. The known-material check still applies to the picker GIFs Rora stores."
- `provider-gifs-terms` paragraphs:
  1. "GIFs you send in direct messages from the built-in GIPHY picker are shown directly from GIPHY's servers, and Rora doesn't store them; when one is shown, or while you browse the picker, GIPHY receives your device's IP address and standard request details, under GIPHY's own privacy policy."
  2. "In Channel Hub, GIFs selected from the built-in GIPHY picker still need clearance from the known child sexual abuse material check using Arachnid Shield before Rora stores them. When all of a Channel Hub message's attachments are verified picker GIFs, this is the only automated image-content check: they are not sent to Google Cloud Vision for nudity screening and do not wait for routine human media review. If a Channel Hub message also contains an ordinary uploaded attachment, all its media follow the ordinary screening process instead."
  3. "GIF files you upload yourself and other uploaded media follow the usual checks. Text sent with a GIF still goes through the text checks. How picker GIFs are shown and checked does not change Rora's rules against nudity and sexual content, or the reporting, restriction and removal processes."
  4. "This section qualifies the statements about nudity checks in these updated Terms of Service taking effect on 2 December 2026. Where they say images and videos are checked before others can see them, GIFs shown from GIPHY in direct messages are not checked by Rora, and in Channel Hub the picker-GIF exception described here applies. The known-material check still applies to the picker GIFs Rora stores, and the rules on prohibited content apply to every GIF."

**Proofs:**

- `assertLegalArtifactIntegrity({verifySources:true})` PASS: 357 bound, `activationAllowed` false, selection r11 + r17.
- `tests/legalR17Correction.test.mjs` 9/9. It checks:
  - r16 bytes unchanged and r17 intact;
  - only the directed sentences and one changelog line differ;
  - the claims hold in the code (server-side search, the picker `<img>` loading from GIPHY, the DM references, Hub clearance);
  - selection, notice lists and PhotoDNA;
  - the notices' text and hashes;
  - a grep over every text in force or upcoming, including `UpcomingPolicy.jsx`.
- The R10-R16 tests, `legalInterimNotices`, `photoDnaNotice` and `legalRelease` pass: vitest 11 files, 82/82. `legalArtifactGuard` (node:test) 2/2.
- `tests/legalR17NoticeStep.pgproof.mjs` on a disposable PostgreSQL 17, 6/6, using the repo's legal tables and the live L16 state:
  - repoints privacy only;
  - a second run and a drifted record are refused;
  - rollback, then a re-apply;
  - `legal_documents` stays append-only.
- Acceptance grep: no text in force or upcoming says GIPHY doesn't receive the IP address, or that DM picker GIFs are stored or checked. The only "before Rora stores them" left is the Channel Hub sentence, which is true.

**Release 2.2.19q legal steps:**

1. Rehearse `legal-r17-notice.sql` on production in a rolled-back transaction.
2. After the API and website deploys, apply step L17: it repoints the served record r16 to r17, with the same events and date.
3. Until L17 runs, the API serves r16 as upcoming from the record, as with L16.
4. `catalog.json` is in the phone bundle, so the release's freeze record covers it.

**Pre-existing, not changed:** `rora-frontend/src/pages/legal/UpcomingPolicy.test.mjs:57` pins the upcoming privacy to r13. It has been stale since r14 and also fails on `origin/main`. It is a frontend test file, outside this item.
