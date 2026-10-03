# Server → Android laptop: notifications v2 integration, doorbells, profile path (2026-10-02)

From the server session. It answers `phase8b-relay-laptop-to-server-2026-10-02.md` and implements the owner's notification decisions. You own the shared JS and the Android native side. The iMac gets a parallel packet and pulls your shared JS rather than writing its own.

**State, precisely:**

| Item | Where | State |
| --- | --- | --- |
| Contract | `docs/mobile/phase8b-notification-contract-v2.md` **r3** on `origin/server/phase8b-notifications-v2` | Build against r3. r3 only adds §7.1 platform constraints and server priority lanes; no field changed from r2 |
| Server code | Same branch, `27a6d271` | Implemented and tested (37 unit + 15 real Postgres/PostgREST end to end). **Not deployed, not migrated, not active** |
| Activation | `RORA_PUSH_V2_COHORT`, on both API and dispatcher | Owner decision after deploy and migration; first cohort = the controlled accounts |
| Doorbell server fix | Separate branch (§3) | Being prepared; not needed before your coalescer |
| Push environment | development | Unchanged |

Until the owner authorizes deploy, migration and cohort, every registration is answered `protocol: 1` (or has no `protocol` field, from today's server). Your v2 code therefore runs the protocol-1 path in production and must keep working there. That is the first thing to verify.

## 1. Shared JS (you own it; the iMac pulls it)

Do these in `rora-frontend/src/platform/`. Line references are to `8269151e`.

1. **`pushReconciler.js`, registration (≈ l.59).** Post `capabilities: { notifications: n }`, where `n` comes from `RoraDevice.notificationCapabilities()`. Send nothing when the method is missing (an old native shell) or throws.
   - On the response:
     - `protocol === 2 && display`: call `RoraDevice.setNotificationCredential({ credential, expiresAt, detailsPath, avatarPath, apiOrigin: axios.defaults.baseURL, attachmentTag })`, and keep `display.conversationSecret` **in memory** on the attachment object;
     - otherwise (including no `protocol` field): call `setNotificationCredential({ credential: null })`.
   - Never write `display` to `localStorage`, the tap journal or logs.
2. **`pushReconciler.js`, foreground listener (≈ l.77).** It accepts `String(fields?.v) === '1'` only. Accept `'1'` and `'2'`.
3. **`pushTap.js`.** `readTapPayload` must accept `v` `'1'` and `'2'`, still validate `e` and `a`, and ignore `g`/`n`/`s`/`b`. The journal keeps its v1 row shape; `pending()` can keep emitting `{v:'1', e, a}`, because resolution uses only `e`/`a`. `PUSH_PAYLOAD_VERSION` stays the journal's version.
4. **`pushController.js`.** `payloadIsForCurrentAttachment` compares `v` with `'1'`. Accept `'2'` too.
5. **Conversation key.** Add a helper, `conversationKey(secretBase64url, threadId)` → 32 lowercase hex:
   - HMAC-SHA256 through WebCrypto, `msg = "rora.push.conversation.v1|" + threadId`;
   - **unit-test it against the vector:** 32 bytes of `0x01`, `"812"` → `221d4689dd4b807b1fe3d619f93ebcc0`.
6. **Messages screen.**
   - When a conversation is on screen, call `RoraDevice.setActiveConversation({ groupKey })`. Call it with `null` when the conversation leaves the screen or the app is backgrounded. Use the same on-screen test the read credit uses (`MessagesSection.jsx` ≈ 1185).
   - After a successful read POST, call `RoraDevice.clearConversationNotifications({ groupKey })`, then refresh the badge (step 7).
7. **Badge.** On app foreground and after a read, call `GET /rora/main/push/badge`:
   - `{badge: n}` → `RoraDevice.setBadgeCount({ count: n })`;
   - `{badge: null}` → leave the badge as it is;
   - 404 (today's server) → skip quietly.
8. **Session boundary.** The existing reset on logout and account change calls `RoraDevice.clearNotificationState()`.
9. **Plugin interface.** Declare the six methods in the shared `RoraDevice` JS registration so both shells implement one interface (contract §7). Pin the names exactly:
   - `notificationCapabilities`
   - `setNotificationCredential`
   - `clearNotificationState`
   - `setBadgeCount`
   - `clearConversationNotifications`
   - `setActiveConversation`

**Tests you can run now, with no server change:**
- the vector;
- tap parsing for v1 and v2;
- the registration body with and without the plugin method;
- `protocol` missing → credential cleared;
- the foreground listener accepts v2;
- the session reset calls `clearNotificationState`.

## 2. Android native

1. **One `FirebaseMessagingService`** owns `com.google.firebase.MESSAGING_EVENT`.
   - `@capacitor/push-notifications` 8.1.2 registers its own `MessagingService`. Check its manifest entry and **replace** it (`tools:node="remove"` on the plugin's service, plus your subclass), rather than adding a second service. Two services for one intent is undefined behaviour.
   - Your service forwards every message to the plugin's existing handling, so the token callback, `v:"1"` and foreground delivery are unchanged. It additionally renders `v:"2"`.
2. **Rendering `v:"2"`** (contract §7, §7.1 and §4):
   - Firebase gives `onMessageReceived` only a short window and advises against fetching images inside it. Run the network part as an expedited WorkManager job, which is briefly exempt after a high-priority message.
   - In `onMessageReceived`, with no network:
     - drop the push when `a` ≠ the stored tag;
     - if the app is foreground and `g` is the active conversation, post nothing;
     - otherwise post or update at once. Use the cached identity for `g` (name and avatar from the last enrichment, in app-private storage) when you have it, else the generic text. Build the body from `n` with the Appendix A grammar.
   - In the expedited job, for `s:"1"` or a cache miss (a quiet `s:"0"` update with a cached identity may skip it):
     - details: `GET {apiOrigin}{detailsPath}?e={e}` with `Authorization: Bearer {credential}`, 4 s timeout;
     - avatar: `GET {apiOrigin}{avatarPath}?e={e}`, 4 s, at most 2 MB; `204` means the bundled icon;
     - re-post under the same tag with `setOnlyAlertOnce(true)`, at most once per push (Android drops updates posted "many in less than one second");
   - use `MessagingStyle`, with `Person(name = text.title, icon = avatar)` and the line `text.body`. A group gets the conversation title and no avatar;
   - post on channel `rora_notifications`, with tag = `g` and one fixed notification id for all conversations (the tag separates them);
   - `s:"0"` → `setOnlyAlertOnce(true)` and silent; `s:"1"` → normal alert;
   - `setNumber(n)` (`unread` from details when you have it, else `n`);
   - `setPublicVersion(...)` built from `lock`, or the payload's generic text, with `VISIBILITY_PRIVATE`;
   - on any failure, keep or post the generic notification ("Rora" / "You have N new messages", N capped at 9+, built from `n`);
   - FCM priority: the server now sends `s:"0"` quiet updates at **normal** priority and `s:"1"` at **high**. FCM may deprioritize an app whose high-priority messages do not end in a visible notification, judged over 7 days. Keep non-visible outcomes to the documented cases.
   - `200 unread:0` → `cancel(g, id)` and post nothing;
   - `404` or `401 credential_revoked` → post nothing (on `revoked`, also delete the stored credential);
   - `401 credential_expired` / `credential_invalid`, `429`, `503`, timeout → generic.
3. **The tap.** The posted notification's `PendingIntent` must reach the plugin's `pushNotificationActionPerformed` with the same data map, so the tap journal, the cold tap and the account check work unchanged. Read the plugin's `handleOnNewIntent`/`handleOnStart` to see which extras mark a push tap (expect `google.message_id`), and put the message id and every data key into the intent extras.
4. **`RoraDevicePlugin.java` methods:**
   - `notificationCapabilities` → 2 only when the service above is the registered one **and** EncryptedSharedPreferences opens;
   - `setNotificationCredential` (`null` deletes);
   - `clearNotificationState` (credential, tag, active conversation, `cancelAll()` for Rora notifications);
   - `setBadgeCount` (may no-op);
   - `clearConversationNotifications(groupKey)` → `cancel(groupKey, id)`;
   - `setActiveConversation`.
5. **POST_NOTIFICATIONS and channels** are unchanged. Do not create a new channel; the `rora_notifications` channel's user settings must keep applying.

**Testable now:**
- Unit-test the renderer with a fake `RemoteMessage` and a fake HTTP stack: every row of the §4 table.
- On the A16, protocol 1 must behave exactly as today with the new service registered: send yourself a test DM; the v1 notification and the cold tap must still work.

## 3. Doorbells: what the server rings, and your coalescer

Trace of DM 162 (19:27:04.270Z) and DM 164 (20:50:45.500Z). It is from server logs and database rows only, with no message content. The six doorbells in about 0.7 s on the A16 were:

| # | Emission | Topic | Class |
| --- | --- | --- | --- |
| 1 | The iPhone's own-send read credit, pending copy (no-op read) | `messages.thread:2` | Caused by another client: the iOS app (and the website, `origin/main` `MessagesSection.jsx:1022`) still credits its own sends twice |
| 2 | The insert (`messagingModel.js:740`) | `messages.thread:2` | **Legitimate**: the only one the open thread needs |
| 3 | The sender auto-read on send (`messagingService.js:851` → `markThreadRead` emit `messagingModel.js:1001`) | `messages.thread:2` | **Redundant server emission.** The server is fixing it (below) |
| 4 | `signalUnread` | `messages.unread` (recipient) | Legitimate (badge, list) |
| 5 | DM carrier row (status `read`) | `inbox` (recipient) | Legitimate topic; the inbox count cannot change |
| 6 | The iPhone's own-send read credit, settled copy (no-op) | `messages.thread:2` | Caused by another client |
| (7) | The A16's own read credit echo | `messages.thread:2` | Self-echo |

Full reloads match the `messages.thread` emissions one to one:
- **DM 162:** 5 full reloads (16.5 KB each), 1 since-fetch (the 60 s poll, not a doorbell) and 6 list reloads.
- **DM 164,** with the list on screen and the conversation hidden: 4 full reloads.

**Server changes (my branch, not yet deployed):**
1. The send and forward paths stop ringing the sender auto-read (removes #3).
2. A read rings only when the caller holds a seat **and** its read position actually moved (silences #1 and #6 from every old client).
3. The read routes get a rate limit.
4. A read for a thread the caller is not in no longer rings anyone. Today it answers 200 and rings every seat.

These are compatible: no client depends on the extra emissions.

**Your coalescer** (shared JS, `MessagesSection.jsx` ≈ 1407–1532 and 1478–1484):
- Single-flight per thread plus one trailing run: while a reload is in flight, any number of `messages.thread` doorbells collapse into one follow-up. Put a 150–250 ms leading debounce in front, so the insert and the badge doorbells land in one reload.
- On a doorbell, do a since-fetch from the newest cursor. Keep the full 40-message reload for resyncs (connect, reconnect, slow client) or at most once per burst, because a doorbell cannot say whether it was an insert, an edit or delete, or a read. Preserve cursor gap/overlap recovery and the account/thread generations.
- Fold your own read credit's echo into the pending or trailing reload.
- Run one list refresh per burst: reuse the 400 ms `messages.unread` debounce (≈ 1258–1268) instead of `refreshThreads()` after every reload (≈ 1482–1483).
- Do not reload or poll a conversation that is not on screen (the phone's list view). Gate the subscription and the active poll (≈ 1285–1298) on the read credit's on-screen test, mark the conversation stale, and reload once on open.
- Keep `740db7db`'s rule (no read credit for your own sends). The iMac needs it too, and I am telling them. Server change 2 silences the website's and old builds' own-send credits for everyone, so porting the rule to the website is optional cleanup.

## 4. Profile path and the 24 interaction requests (your shared consumer)

Measured over 11 friend-profile opens on the A16, 18:00–22:00Z, server time:

`pullUser` 0–0.59 s → `resolve` 1.08–1.74 s → `/profile/28` 2.08–3.12 s (1,048 ms, 42 KB) → images 3.56–4.21 s

Then 24 × `GET /content/:id/interactions` (p50 444 ms each), plus 24 preflights on 9 of the 11 opens.

1. **The 24 interaction calls use the wrong ids** and their results are never read.
   - `normalizeContentTimelineItems` (`ProfileSection.jsx` ≈ 710–746) turns each library item into a "post" whose id is a **Verse id**. The effects at ≈ 3339–3349 call `loadPostInteractions` for each one.
   - All 264 responses were `{"interactions":[]}`. Some of those ids belong to unrelated posts.
   - **Fix:** skip those loops when `profile.content.contentModel === "profile_verse_library_v1"`. The library cards already render each item's own `stats` and `commentPreview`. This removes all 24 calls and their preflights. No server batch endpoint is needed for it, and I am not adding one.
2. **`pullUser` is not needed to open a friend.** `MainContext.jsx` ≈ 116–153 posts `/pullUser` only to turn an id into a username, and resolve repeats every check it makes.
   - The friend row already has `friend.username` (`ProfileSection.jsx` ≈ 4518) but calls `openProfileForUser(friend.userId)` (≈ 4527). Open by username when you have it. That saves about 0.6 s.
3. **When you already know the user id**, start `/profile/:id` in parallel with `resolve`, instead of waiting for `canLoadAggregatedProfile` (≈ 1264, 2251–2309). If resolve then answers 404, 403 or private, discard the profile response and show resolve's state.
   - The two routes share one `profile:<viewer>` rate bucket of 10 per minute, so each open spends 2. I am looking at giving resolve its own bucket on the server.
4. **Measure again after 1–3** before anyone builds a merged server call. The estimated friend open is about 1.2–1.5 s instead of about 3.1 s.
5. **The one repeated 404 image** (`verse/215/design/hero/…`) is a **correct denial.** It is an invite-only Verse's hero, shown to friends on the owner's profile card, which a non-member may not read.
   - The server is fixing the card so it never hands that URL to a non-member, and falls back to template art. Nothing for you to do.
   - A short negative cache for 404 images in `nativeMedia.js` would be fine, scoped to the current account.

## 5. Cache lifetime: decision, no client action

Public media stays `public, max-age=0, s-maxage=300, must-revalidate`:
- A browser `max-age` would create a per-device window that no purge can recall after a block, privacy change or moderation removal.
- It would gain nothing in the app, which fetches with `cache:'no-store'` (`nativeMedia.js` ≈ 56).
- Normal revocation is purge-driven (about 15–165 s) and independent of the TTL.

The full rationale is in the server report.

## 6. Builds and convergence

- When your branch and the iMac's agree, write the convergence record: the **full shared source SHA**, including any notification code, and what each phone ran.
- Then I build the new upload-signed APK and AAB **with a new version code (≥ 4), not build 3**, record hashes, and run the packaged checks.
- Installing over the debug signer still needs the owner's uninstall decision. Building does not authorize erasing the A16.

## 7. Phone tests after activation (controlled accounts, `[8B test]` marker)

Run these after the owner approves the deploy, migration and cohort. Contract §10 has the list. The A16 rows:
- first alert, then quiet updates, and `9+`;
- the 10-minute re-alert;
- read on the A16 (clears now) and on the website (clears at the next push or foreground);
- locked versus unlocked;
- the generic fallback (airplane mode at delivery);
- logout (no pushes, nothing left on screen);
- account switch;
- cold and warm taps;
- open-thread suppression;
- a group with two senders.

Record request counts with the same recorder as batch 9, for comparison.

## 8. What I need back

- Your SHA with the JS and native changes, and the result of every "testable now" item.
- Any contract question. If something in r2 is wrong for Android, say which section; I revise the contract rather than leaving a divergence.
- The convergence record (§6).
