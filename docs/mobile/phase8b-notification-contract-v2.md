# Phase 8B notification contract v2: conversation notifications, display details, badge

**Revision r4, 2026-10-02.** Owner: the server session. Code is on `main`.

**Status:**
- **Deployed** (owner-approved): `main` `ff126043` since 23:51Z, 2026-10-02 (API `585e1523`, dispatcher `c1c629af`). 37 unit tests pass, plus 15 end-to-end tests against real PostgreSQL 17 + PostgREST v14.
- **Migrated:** `push_installations.protocol` was applied at 23:52:15Z. There was no table rewrite, and the backend's runtime identity reads the column.
- **Not active:** `RORA_PUSH_V2_COHORT` is unset on both services, so **every installation receives protocol 1**. A capable build's registration is stored as protocol 2 and answered `protocol: 1` until the owner sets the cohort.
- **Live now:**
  - `GET /push/badge` answers the real total (session);
  - the display routes refuse without a valid credential (`401 credential_invalid`).

Consumers build against r4. Revisions append at the end. r4 changes no field: it records the live state and settles the Android laptop's questions (r4 entry at the end).

**Who reads it**
- The Android laptop session: shared JS (Android owns it) and the Android native renderer.
- The iMac session: the iOS Notification Service Extension, foreground presentation and the badge.

**Naming.** "v2" is the real payload version. Today's pushes carry `v: "1"` (`PUSH_PAYLOAD_VERSION`, `backend-logic/pushArch/pushContract.js`; `rora-frontend/src/platform/pushTap.js`). Conversation notifications carry `v: "2"`. Every other category keeps `v: "1"`.

## 1. Approved behaviour (owner, 2026-10-02; not to be re-asked)

| Item | Rule |
| --- | --- |
| Names and pictures | Fetched by the receiving phone from Rora. **Never** in an APNs/FCM payload: no sender name, picture, URL or message body. If enrichment cannot finish, show the generic Rora notification; never lose the notification over an avatar |
| Grouping | One current notification per recipient and conversation, showing that conversation's authoritative unread incoming-message count |
| Alert run | The first message of a run alerts; later updates in the run are quiet. Reading the conversation, or 10 minutes with no new incoming message, ends the run. Opening the app, dismissing a notification or receiving a push never marks anything read |
| Sound | Only the first message of a run. OS permission, Focus/DND and channel settings always win. No critical or time-sensitive levels |
| Badge | Unread messages + other unread activity, one authoritative total (§6). A DM is never counted twice. Zero clears. Logout and account replacement drop the old count |
| Text cap | Wording shows 1–9, then `9+`. The iPhone icon badge gets the real number |
| Wording | Proper singular/plural. A group uses the conversation's identity and count, never the latest sender's |

The OS keeps final control over lock-screen previews, grouping, sound and badge appearance. Rora supplies a generic version (`lock`, §4) and a detailed version, and the OS chooses between them. No message-body preview is authorized.

## 2. Compatibility, activation and the installed population

| Installation | Receives |
| --- | --- |
| Protocol 1: every build today, and any build that does not advertise v2 | **Unchanged, byte for byte.** One push per message, payload `v: "1"`, fixed copy, no badge, FCM *notification* messages. A unit test compares the APNs body and FCM message with the pre-v2 literal |
| Protocol 2, activation off for the account | Exactly protocol 1. The registration answers `protocol: 1` with no `display` |
| Protocol 2, activation on for the account | DMs and group messages as **v2 conversation notifications** (§5). Every other category keeps `v: "1"` and its fixed copy; on iOS it also gets `aps.badge` when the total is known |

**Activation** is the environment variable `RORA_PUSH_V2_COHORT`:
- unset or empty → off (dormant; the default);
- `all` → everyone;
- `28,30,50,64` → exactly those account ids. Anything unparseable in the list is ignored and never widens the cohort.

It must be set to the **same value on both Railway services**:
- **`rora` (API):** registrations answer protocol 2 and issue display credentials.
- **`push dispatcher`:** sends the v2 payload.

Both services already share `SESSION_SECRET`; I compared the two by hash only, never by value. The display credential and the conversation keys are derived from it under their own labels.

v2 also needs the additive column `push_installations.protocol` (§9). **Without the column, every registration answers `protocol: 1`, even inside the cohort.** Activation cannot get ahead of the migration. This is proved against real PostgREST: before the migration it answers `42703` on read and `PGRST204` on write, and both are read as "protocol 1".

**A device advertises v2 only when its native renderer (Android) or extension (iOS) AND its credential storage are installed and working.** A downgraded build re-registers without the capability and drops back to 1 at that registration. Android is never sent data-only messages unless it advertised 2.

## 3. Registration and capability negotiation (existing route, additive)

`POST /rora/main/push/installations` takes the session cookie and CSRF token, as today.

```json
{ "platform": "android", "token": "<provider token>", "installationId": "<uuid, optional>",
  "capabilities": { "notifications": 2 } }
```

- `capabilities.notifications`:
  - `2` (or higher): this build renders v2. A higher value is answered with 2.
  - Absent, `1` or malformed: protocol 1. A malformed `capabilities` is ignored rather than failing the registration (the schema uses `.catch(undefined)`), because a phone that cannot register gets no notifications at all.
- The server stores what the **latest** registration said, even when the account is outside the cohort, so widening the cohort later needs no re-registration. Downgrade, upgrade and token rotation **never change the attachment revision**; the end-to-end test asserts this.
- An old server strips the unknown field and answers without `protocol`. Treat a missing `protocol` as `1`.

Response. Existing fields are unchanged; `protocol` is always present on the new server, and `display` only when it is 2:

```json
{ "registration": {
    "installationId": "…", "platform": "ios", "attachmentTag": "<32 hex>",
    "notificationsEnabled": true, "expiresAt": "…",
    "protocol": 2,
    "display": {
      "credential": "rpd1.<opaque>.<opaque>",
      "expiresAt": "2026-11-01T21:00:00.000Z",
      "detailsPath": "/rora/main/push/display",
      "avatarPath": "/rora/main/push/display/avatar",
      "conversationSecret": "<base64url, 32 bytes>"
    }
} }
```

- The app registers on every foreground, with a 60 s cooldown (`pushReconciler.js`). That is where the credential is refreshed.
- `display.credential`, `expiresAt`, `detailsPath` and `avatarPath` go straight to native (§7).
- `display.conversationSecret` stays **in JS memory only**, for computing conversation keys (§5.1). Neither field may go into `localStorage`, logs or analytics.
- When a registration answers `protocol: 1`, JS calls `setNotificationCredential({ credential: null })` so native drops any credential it holds.

## 4. Display credential and display details

**The credential:**
- is a read-only bearer bound to `(installation, attachment revision, account)`, HMAC-signed by the server, and valid for 30 days. Its expiry is never later than the attachment's own expiry;
- authorizes **only** the two GET routes below. It is not a session, no other route accepts it, and the web app never sends it;
- is checked for authenticity and age **before any database read**, so a forged value costs one HMAC and learns nothing;
- is dead as soon as the installation's revision changes:
  - its own logout (D3 detaches only that installation);
  - an account switch on the phone;
  - revoke-all, a password change or reset, or account deletion, which detach every installation;
- is also dead once the installation is disabled, its attachment expires, or its stored protocol is no longer 2 (a downgrade).

There is no credential table: revocation **is** the revision. A token rotation does not change the revision, so the credential survives it (tested).

### `GET /rora/main/push/display?e=<eventId>`

The header is `Authorization: Bearer <credential>`. No cookie, no CSRF. `e` is the payload's `e`, the newest event of the conversation when the push was sent.

The response always carries `Cache-Control: private, no-store, max-age=0, must-revalidate`. The rate limit is 60 per minute per installation.

| Answer | Meaning | Android | iOS |
| --- | --- | --- | --- |
| `200`, `unread ≥ 1` | Render it (body below) | Detailed version, plus `lock` as the public version | Communication notification |
| `200`, `unread: 0` | Read on another device; `text`/`lock` are `null` | Cancel the conversation's notification (tag `g`); show nothing | Deliver the generic content **without sound** (`content.sound = nil`); an extension cannot drop a notification without Apple's filtering entitlement |
| `404 {"code":"unavailable"}` | Any of: not this account's event, not a DM, blocked or restricted, conversation closed after the message, membership ended, moderated or expired. It never says which | Show nothing | Generic content |
| `401 {"code":"credential_invalid"}` | Malformed, forged, or from a rotated server secret | Generic (count from the payload) | Generic |
| `401 {"code":"credential_expired"}` | Older than 30 days | Generic; refreshed at the next foreground | Generic |
| `401 {"code":"credential_revoked"}` | Binding replaced (logout, switch, revoke-all, deletion, downgrade) | Delete the stored credential; show nothing | Delete it; generic |
| `429 {"code":"rate_limited"}`, `503 {"code":"temporarily_unavailable"}`, timeout (> 4 s), offline | Enrichment unavailable | Generic | Generic |

```json
{ "v": 2, "kind": "dm", "unread": 3,
  "text": { "title": "Leah", "body": "sent you 3 new messages" },
  "lock": { "title": "Rora", "body": "You have 3 new messages" },
  "avatar": true, "badge": 7 }
```

```json
{ "v": 2, "kind": "group", "unread": 12,
  "text": { "title": "Weekend plans", "body": "9+ new messages" },
  "lock": { "title": "Rora", "body": "You have 9+ new messages" },
  "avatar": false, "badge": 15 }
```

```json
{ "v": 2, "kind": "dm", "unread": 0, "text": null, "lock": null, "avatar": false, "badge": 4 }
```

**Field notes:**
- **`text.title` for a DM** follows the Messages list's own rule, so the two agree: the thread title, else the counterpart's display name, else their username, else `Direct message`. A group uses its title, or `Group conversation`.
- **`text.body` for a DM:** `sent you 1 new message` / `sent you N new messages` / `sent you 9+ new messages`.
- **`text.body` for a group:** `1 new message` / `N new messages` / `9+ new messages`.
- **`unread`** is computed when the phone asks, not when the push was sent. It can be higher than the payload's `n` (newer messages) or `0` (read since).
- **`badge`** is the §6 total, or `null` when unknown. When it is not `null`, it is newer than the payload's `b`.
- **The wording is the server's**, so both phones say the same thing.

### `GET /rora/main/push/display/avatar?e=<eventId>` (same bearer)

| Answer | Meaning |
| --- | --- |
| `200` + image bytes | The DM counterpart's current picture, authorized **for the recipient** by the existing media authority (`authorizeOwnedMedia` + content restrictions). `Cache-Control: private, no-store, …`; `Cross-Origin-Resource-Policy` private |
| `204` | No picture to show. One answer covers four cases: no picture, the default picture, an external or provider picture (never fetched or proxied), and a picture this recipient may not see. Use the bundled Rora icon |
| `404` / `401` / `429` / `503` | As for details |

- There is no URL parameter. The route is not a proxy.
- The server does not resize. **Clients cap the read at 2 MB and 4 s**, then fall back to the bundled icon.
- A group always gets `204` in r2.

## 5. v2 conversation push payload

```
data (APNs: under "r"; FCM: flat), all strings:
  v  "2"
  e  "<event id>"             this conversation's newest DM event for this recipient (tap + details)
  a  "<attachment tag>"       unchanged meaning: must equal the stored tag, else not for this account
  c  "directMessages"
  g  "<32 hex>"               the conversation key (§5.1)
  n  "<count>"                unread incoming messages in the conversation at send time, 1..9999
  s  "1" | "0"                1 = first of a run (may alert), 0 = quiet update
  b  "<badge>"                optional; omitted when unknown (never a fake 0). A KNOWN 0 is sent
```

**APNs:**
- `aps`:
  - `alert`: `{title:"Rora", body:"You have N new messages"}`, the generic fallback the extension replaces;
  - `sound: "default"` **only** when `s` is `1`;
  - `thread-id` = `g`;
  - `badge` = `b` when present;
  - `mutable-content: 1`;
  - `interruption-level`: `active` for `s:"1"`, `passive` for `s:"0"`.
- Headers:
  - `apns-collapse-id: g` replaces the conversation's current notification;
  - `apns-push-type: alert`;
  - `apns-priority: 10` for `s:"1"` and **`5` for `s:"0"`**. Apple: use 10 when the notification "requires immediate action from the user; otherwise use 5." A quiet update only refreshes a count already on screen;
  - `apns-expiration` = now + 4 h.

**FCM:**
- A **data-only** message: no `notification` block, so Android always hands it to the app.
- `android.priority`: **`high` for `s:"1"`, `normal` for `s:"0"`**, and `android.ttl: "14400s"`. FCM may deprioritize an app instance whose high-priority messages do not end in a visible notification; it judges this over 7 days. Normal priority can wait for a Doze maintenance window, which is acceptable for a count update.
- No `collapse_key`, because FCM keeps at most four per device and conversations would evict each other while the phone is offline. Replacement is the renderer's job: notification tag = `g`.

Exact examples, generated by the real builders, are in Appendix A.

**Visible text grammar** (enforced on every send by `assertPayloadIsPrivacySafe`, like v1's fixed table):
- title: `Rora`;
- body: `You have 1 new message` / `You have N new messages` (N = 2–9) / `You have 9+ new messages`.

Any other key, format or text throws before the send.

### 5.1 The conversation key `g`

```
g = lowercase_hex( HMAC-SHA256( key = conversationSecret_bytes,
                                msg = "rora.push.conversation.v1|" + threadId ) )[0..32)
```

- `conversationSecret_bytes` is the base64url-decoded `display.conversationSecret` (32 bytes).
- `threadId` is the decimal string from the tap destination or the Messages API (e.g. `"812"`).

**Test vector:** secret = 32 bytes of `0x01`, threadId `"812"` → `221d4689dd4b807b1fe3d619f93ebcc0`. Computed independently with Python's `hmac` and asserted in the server suite.

Properties:
- It is opaque to Apple and Google: thread ids are small integers, so an unkeyed hash would be reversible.
- It differs per installation, so the providers cannot link two devices' notifications to one conversation.
- It differs per attachment binding: a new revision starts new keys, and the account switch clears all notifications anyway.

JS uses it to:
- clear one conversation's notification when that conversation is read on this device;
- tell native which conversation is open (§7).

### 5.2 Delivery rules (server)

- **One push per new message per installation, after coalescing.** A delivery is **superseded** (dropped with reason `superseded`) when a newer message's delivery to the same installation and conversation is already **`sending` or `accepted`**:
  - `sending` covers a burst claimed in one batch;
  - `accepted` covers a late or out-of-order older message.

  A newer delivery still queued or waiting to retry does **not** supersede, so the first message of a burst is never held back. Proven end to end:
  - a burst of 5 → one push with `n:"5"`, `s:"1"`;
  - two concurrent workers on a burst of 6 → exactly one audible push.
- **The alert decision `s`** is derived from durable rows, so retries, restarts and a second worker all reach the same answer:
  - the run is this conversation's incoming messages after the recipient's read mark, chained while each is less than 10 minutes after the previous one;
  - `s:"0"` if this delivery's own earlier attempt had an uncertain outcome (it may already have sounded);
  - `s:"0"` if any other delivery to this installation for a run message was `accepted` or had an uncertain outcome. That includes v1 deliveries, so a cohort change mid-run does not double-alert;
  - otherwise `s:"1"`.
- **Proven boundaries:**
  - 9 min 59 s after the previous message → same run (quiet);
  - exactly 10 min → new run (alert);
  - a read → the next message alerts with `n:"1"`;
  - an uncertain send is retried as `s:"0"` with the same `g` and `e`.
- **When it fails safe:**
  - If the conversation state cannot be read, the delivery **retries**. It never sends a guess, because a guess would split one conversation into two notifications.
  - An unread count of 0 at send time suppresses the delivery (`already_seen`).
- **Every existing check still runs first:** account, blocks and restrictions, closed seat, membership, moderation, read state, preferences, binding revision. A stale binding is suppressed, never sent as generic.
- **Known edge:** if a newer message's delivery supersedes an older one and is then itself dropped for a message-specific reason (for example, that newer message was removed by moderation in the same second), the older notification is lost. The conversation still reconciles at the next push or foreground.
- **Taps:** `e` resolves exactly as today (`POST /rora/main/push/resolve` → `/main/messages?threadId=…`).

## 6. Badge total (authoritative)

`badge = messages.direct + messages.lookInto + inbox`:
- **`messages.direct`:** unread incoming Main DM/group messages on open seats (`messagingModel.countUnreadThreads`, the Messages dock).
- **`messages.lookInto`:** unread Verse DMs (`lookIntoService.countUnreadLookInto`).
- **`inbox`:** `inbox_events` that are `unread` or `actionable`, excluding blocked actors (`inboxModel.getUnreadCount`, the inbox dock).

The DM carrier events are written `read`, so a DM is counted once, through its conversation.

If any part fails or returns something that is not a count, the total is **unknown**: no `b`, no `aps.badge`, `badge: null`. Unknown is never reported as 0. A known 0 is sent and clears the badge.

**`GET /rora/main/push/badge`** (session cookie, rate limit 60/min) answers:

```json
{ "badge": 7, "messages": 4, "inbox": 3 }
```

or `{ "badge": null }` when unknown. Leave the badge as it is on `null`.

## 7. Native bridge (one interface, pinned)

These are methods on the existing `RoraDevice` Capacitor plugin. JS calls them and nothing else does. Android owns the shared JS; each platform owns its native side.

| Method | Contract |
| --- | --- |
| `notificationCapabilities()` → `{ notifications: 1 \| 2 }` | `2` only when the renderer (Android) or extension (iOS) is installed **and** credential storage works. JS sends it as `capabilities` |
| `setNotificationCredential({ credential, expiresAt, apiOrigin, detailsPath, avatarPath, attachmentTag })` | Store securely: on iOS the keychain in an access group shared with the extension; on Android EncryptedSharedPreferences/Keystore. `apiOrigin` = `axios.defaults.baseURL`. The tag lets native drop a push whose `a` does not match. `{ credential: null }` deletes everything stored |
| `clearNotificationState()` | On logout and on every account change: delete the credential and tag, set the badge to 0, remove all delivered Rora notifications, clear any avatar cache, and clear the active conversation |
| `setBadgeCount({ count })` | iOS: the app-icon badge (0 clears). Android: may no-op; launchers derive it from notifications and `setNumber` |
| `clearConversationNotifications({ groupKey })` | **New in r2.** Remove the delivered notification(s) whose tag (Android) or `threadIdentifier` (iOS) equals `groupKey` |
| `setActiveConversation({ groupKey })` | **New in r2.** The conversation currently open on screen, or `null`. Native suppresses presentation for that `g` while the app is in the foreground (Android: do not post; iOS: `willPresent` returns no options). Open-thread suppression stays a JS decision; native only applies it, and only between the activity's resume and pause, so a late `null` cannot suppress a backgrounded phone |
| `reconcileNotifications()` | **Android-only, optional, r4.** On foreground (15 s cooldown) re-read the conversation notifications on screen (at most 8, one shared 4 s budget) through the display route: read or withdrawn ones are cancelled, the rest update quietly. It stands in for the read-sync push r4 still does not send. Each call costs one details request per shown conversation, inside the 60/min-per-installation limit |

**JS (shared, Android-owned):**
1. Send `capabilities: await RoraDevice.notificationCapabilities()` on registration. When the plugin method is missing (old native shell), send nothing, which is protocol 1.
2. On `protocol: 2`:
   - call `setNotificationCredential({...display, apiOrigin, attachmentTag})` (without `conversationSecret`);
   - keep `conversationSecret` in memory.
3. On `protocol: 1`: call `setNotificationCredential({ credential: null })`.
4. Call `clearNotificationState()` from the existing session-boundary reset (logout and account change).
5. `pushTap.js`:
   - `readTapPayload` accepts `v` `"1"` **and** `"2"`, and reads only `e` and `a`;
   - the tap journal keeps its v1 shape;
   - `NativePlatformBridge` stays the sole tap owner.
6. `pushReconciler.js` foreground listener: accept `v` `"1"` and `"2"` (it currently checks `"1"` only).
7. When a conversation is opened, call `setActiveConversation({ groupKey })`; when it is closed or the app is backgrounded, call it with `null`.
8. After a read succeeds:
   - call `clearConversationNotifications({ groupKey })`;
   - call `GET /push/badge` → `setBadgeCount`.
9. On every foreground: call `GET /push/badge` → `setBadgeCount`. **iOS.** Android may skip it, because `setBadgeCount` is a no-op there (r4).
10. Compute `g` with WebCrypto, `crypto.subtle.importKey('raw', secret, {name:'HMAC', hash:'SHA-256'}, false, ['sign'])` then `sign`. Check it against the §5.1 vector in a unit test.

**Android native (laptop):**
- **One `FirebaseMessagingService`** owns `com.google.firebase.MESSAGING_EVENT`.
  - It keeps today's behaviour for `v:"1"` and everything non-Rora by forwarding to the Capacitor plugin's handler.
  - Only one service may own the intent. Verify in `@capacitor/push-notifications` 8.1.2 how its `MessagingService` registers, and replace it rather than add a second.
- **For `v:"2"`:**
  - drop the push when `a` ≠ the stored tag;
  - if the app is in the foreground and `g` is the active conversation, post nothing;
  - fetch details (4 s budget) and the avatar (4 s, 2 MB);
  - build `NotificationCompat.MessagingStyle` with `BigText` as a fallback. Put the counterpart name and avatar in the `Person`, and the server's `text.body` as the line;
  - post on channel `rora_notifications` with tag = `g` and a fixed id;
  - for `s:"0"`, `setOnlyAlertOnce(true)` and no sound; for `s:"1"`, alert;
  - `setNumber(n)`;
  - `setPublicVersion(...)` built from `lock`, with `VISIBILITY_PRIVATE`;
  - on any failure, post the generic notification from the payload count;
  - follow the §4 table for `unread: 0`, 401 and 404.
- **The tap must reach the existing `pushNotificationActionPerformed` path with the same data.** The plugin recognises a push tap from the launch intent extras; check the extras it requires in the plugin source, which may include `google.message_id`. Mirror the push data map into the `PendingIntent`'s extras so the tap journal, the cold tap and the account check stay intact.

**iOS (iMac):**
- **A Notification Service Extension** (App Group + keychain access group shared with the app):
  - read `request.content.userInfo["r"]`;
  - if `r.v == "2"` and `r.a` equals the stored tag, call details and avatar within about 25 s. Then build a communication notification: `INSendMessageIntent` with the sender `INPerson` and image, then `content.updating(from:)`;
  - group: title = group title, and no sender image in r2;
  - on any failure, deliver the original content;
  - on `unread: 0`, deliver generic content with `sound = nil`;
  - the Communication Notifications capability is required.
- **The hidden-preview placeholder is the generic text** (`lock`).
- **Badge:** `aps.badge` is applied automatically, plus `setBadgeCount`.
- **Foreground:** in `willPresent`, if `thread-id` equals the active conversation, return `[]`. Otherwise keep the configured `presentationOptions`.

### 7.1 Platform constraints (official documentation, checked 2026-10-02)

**FCM / Android:**
- **Visible notifications.** "High priority messages on Android are meant for time sensitive, user visible content, and should result in user-facing notifications." A pattern of high-priority messages without one, evaluated over 7 days per app instance, can be deprioritized. So:
  - the server sends high priority only for `s:"1"`;
  - the server drops already-read conversations before sending (`already_seen`, `message_read`);
  - open-thread suppression is the main remaining non-visible case. Keep it to the conversation actually on screen.
- **Short `onMessageReceived` window.** Firebase says it has "a short execution window" and advises against "fetching images from a server to display in a notification" inside it. Recommended renderer shape:
  1. Inside `onMessageReceived`, with no network: post or update the notification at once. Use the cached identity for `g` (name and avatar from the last enrichment, kept in app-private storage and cleared by `clearNotificationState`) when present, otherwise the generic text. The body can be built locally from `n` with the exact grammar in Appendix A.
  2. Enrich with an **expedited job**: fetch details and avatar, then re-post under the same tag with `setOnlyAlertOnce(true)`. Firebase documents "a brief exemption for expedited jobs scheduled immediately after a high priority FCM `onMessageReceived` is dispatched." A JobScheduler expedited job, which is what WorkManager's expedited work becomes on Android 12+, is accepted (r4). It avoids the `RECEIVE_BOOT_COMPLETED` and `FOREGROUND_SERVICE` permissions WorkManager would add.

  For a normal-priority quiet update, the cached identity alone is enough; enrichment may run later or be skipped.
- **Update rate limit.** "If you post updates to a notification too frequently—many in less than one second—the system might drop updates." Post at most once from the payload and once from enrichment per push. Server coalescing already merges bursts.
- **Lock screen.** `VISIBILITY_PRIVATE` with `setPublicVersion(...)` is Android's documented pattern: "You have 3 new text messages", with the senders hidden. That is exactly `lock`.
- **Badge.** Dots are automatic. `setNumber(n)` sets the number in the touch & hold menu, which Android documents for "one notification to represent multiple new messages."

**Apple:**
- **Extension.** It has "only about 30 seconds". It runs only when the payload has `mutable-content: 1` **and** an `alert` with title or body; v2 always carries both. If the completion handler is never called, "the system displays the original contents", which is the generic text.
- **Suppression** needs `com.apple.developer.usernotifications.filtering`, granted by Apple on request. That would let iOS drop the `unread: 0` / `revoked` / `404` cases instead of showing generic content. It is **an owner option, not part of r3**.
- **Communication notifications:** the Communication Notifications capability, `INSendMessageIntent` in `NSUserActivityTypes`, `INPerson(image:)` as the avatar, `interaction.donate()`, then `content.updating(from: intent)`.
- **`apns-collapse-id`** must not exceed 64 bytes; `g` is 32.
- **`badge: 0`** "remove[s] the current badge".

## 8. Effects of read, logout, account switch and retries

| Event | Server | Phone |
| --- | --- | --- |
| Read a conversation on this phone | The run ends; the next message alerts with `n:1` | JS clears that conversation's notification and fetches the badge **immediately** |
| Read on another device | The run ends | **No push is sent for reads in r2.** This phone updates on the next push for that conversation (a quiet update, or the details answer `unread: 0`), or at the next foreground (badge). A read-sync background push is a possible r3 item; iOS throttles silent pushes, so it would never be guaranteed |
| Logout of the app | D3 detaches this installation (revision bump), so its credential dies and queued deliveries are suppressed (`binding_superseded`) | `clearNotificationState()` |
| Account switch on the phone | New attachment: new tag, credential and conversation keys. Old-tag pushes are dropped natively | `clearNotificationState()`, then re-register |
| Revoke-all, password change or reset, deletion | Every installation detached, so every credential is revoked. Deletion removes queued work (cascade; tested) | Next app open signs in |
| Duplicate or out-of-order delivery | Unique `(event, installation)`. An older message superseded by a newer one already shown | The same `g` replaces. Counts come from the server, never incremented locally |
| Retry of an uncertain send | Sent quiet (`s:"0"`), same `g` and `e` | Replaces quietly |

## 9. Schema, migration and deployment sequence

**Migration:** `backend-logic/scripts/sql/TRACK_B_2026-10-02_push_protocol_v2.sql`.

```sql
alter table public.push_installations
  add column if not exists protocol smallint not null default 1
    constraint push_installations_protocol_known check (protocol in (1, 2));
```

Rehearsed on a disposable PostgreSQL 17 (the data plane's image), on top of the real push DDL, with PostgREST v14:
- no table rewrite (`relfilenode` unchanged; the default is a catalog fast default);
- existing rows read 1;
- the constraint rejects 3;
- applying it twice is a no-op;
- after `notify pgrst`, the runtime identity (`service_role` through PostgREST) reads and writes the column;
- `anon` gets 401 on the table.

Inventories:
- **deletion:** unchanged; the row is purged by `user_id`;
- **retention:** unchanged; rows are deleted;
- **release preflight:** deliberately not extended, because nothing needs the column at boot.

**Deployment sequence** (each step needs the owner where marked):
1. **Deploy the backend code** to `rora` and `push dispatcher` *(owner approval)*. **Done**: `ff126043`, live 23:51Z on 2026-10-02.
2. **Apply the migration** *(owner approval)*. **Done**: 23:52:15Z. Still dormant without the cohort.
3. **Install phone builds** that advertise `notifications: 2`. They work against protocol 1 too.
4. **Set `RORA_PUSH_V2_COHORT`** to the controlled accounts on both services *(owner approval: an environment variable)*.
5. **Run the phone tests** in §10.
6. **Widen the cohort** *(owner)*.

**Rollback:**
- Unset `RORA_PUSH_V2_COHORT` on both services. The next push is v1 again, and registrations answer `protocol: 1`, which makes JS drop the credential.
- Existing credentials keep reading display details until the next revision change or 30 days. Those reads are of the account's own data only.
- The column is inert and need not be dropped.
- A code rollback is a redeploy of the previous SHA. The column is harmless to old code.

## 10. Fixtures and tests

**Server (done on the branch):**
- `npm run test:push`: 130 pass, including `tests/pushNotificationsV2.test.mjs` (37).
- `npm run test:push:v2-stack`: `tests/pushNotificationsV2.pgproof.mjs`, 15 pass, needs Docker.

What they cover:
- payload grammar and privacy refusals;
- byte-identical v1;
- APNs headers on a real HTTP/2 connection;
- FCM data-only on the wire;
- cohort, negotiation, downgrade and the missing column;
- the credential: forged, edited, expired, future-dated, revision, account, disabled, expired attachment, downgrade;
- conversation keys and the vector;
- the dispatcher: supersede, quiet, unknown badge, retry, stale binding, v1 harness, other categories;
- registration: rotation keeps the credential, an account switch revokes it;
- display details: DM, group, read elsewhere, refusals, 503;
- avatar authority: Rora-hosted only, private, restricted;
- the badge: known 0 vs unknown;
- routes: 401 codes, 429, account from the credential only, 204, private streaming, 503;
- the real-stack proofs listed in §9 and §5.2.

**Phones** (after activation, controlled accounts only, a unique marker per scenario):
- first alert, then quiet updates;
- `9+` wording with the real iOS badge;
- 10-minute re-alert;
- read on this phone (clears immediately) and on the other device (clears at the next push or foreground);
- locked versus unlocked presentation (lock text, communication notification);
- badge: iPhone icon, Android number;
- generic fallback (airplane mode during delivery);
- logout: no pushes, credential cleared, badge 0;
- account switch;
- cold tap and warm tap into the right conversation;
- open-thread suppression;
- a group with two senders.

An APNs/FCM acceptance proves nothing about display; only the phones prove display, privacy presentation, badge and tap.

## Appendix A: payloads produced by the real builders

APNs, first of a run, badge known:
```json
{"aps":{"alert":{"title":"Rora","body":"You have 3 new messages"},"sound":"default","thread-id":"221d4689dd4b807b1fe3d619f93ebcc0","badge":7,"mutable-content":1,"interruption-level":"active"},"r":{"v":"2","e":"9001","a":"a1b2c3d4e5f60718293a4b5c6d7e8f90","c":"directMessages","g":"221d4689dd4b807b1fe3d619f93ebcc0","n":"3","s":"1","b":"7"}}
```

APNs, quiet update, badge unknown:
```json
{"aps":{"alert":{"title":"Rora","body":"You have 9+ new messages"},"thread-id":"221d4689dd4b807b1fe3d619f93ebcc0","mutable-content":1,"interruption-level":"passive"},"r":{"v":"2","e":"9002","a":"a1b2c3d4e5f60718293a4b5c6d7e8f90","c":"directMessages","g":"221d4689dd4b807b1fe3d619f93ebcc0","n":"12","s":"0"}}
```

FCM (the HTTP v1 `message`):
```json
{"token":"<fcm token>","data":{"v":"2","e":"9001","a":"a1b2c3d4e5f60718293a4b5c6d7e8f90","c":"directMessages","g":"221d4689dd4b807b1fe3d619f93ebcc0","n":"3","s":"1","b":"7"},"android":{"priority":"high","ttl":"14400s"}}
{"token":"<fcm token>","data":{"v":"2","e":"9002","a":"a1b2c3d4e5f60718293a4b5c6d7e8f90","c":"directMessages","g":"221d4689dd4b807b1fe3d619f93ebcc0","n":"12","s":"0"},"android":{"priority":"normal","ttl":"14400s"}}
```

**Count wording:**

| n | Payload body | DM details body | Group details body |
| --- | --- | --- | --- |
| 1 | You have 1 new message | sent you 1 new message | 1 new message |
| 2 | You have 2 new messages | sent you 2 new messages | 2 new messages |
| 9 | You have 9 new messages | sent you 9 new messages | 9 new messages |
| 10+ | You have 9+ new messages | sent you 9+ new messages | 9+ new messages |

## Revisions

- **r1, 2026-10-02:** first checkpoint (routes, fields, rules, sequence).
- **r2, 2026-10-02:** matches the implementation at `27a6d271`.
  - `g` is now per installation binding rather than per recipient. `display.conversationSecret` and the §5.1 derivation, with its test vector, let JS compute it.
  - Two new bridge methods: `clearConversationNotifications` and `setActiveConversation`. `setNotificationCredential({credential:null})` deletes.
  - A new 401 code, `credential_invalid`. The credential is checked before any database read. A downgrade revokes.
  - The supersede rule is narrowed to newer `sending`/`accepted` deliveries; queued or retrying ones never hold the first message back.
  - The `s` rule no longer counts in-flight deliveries; accepted or uncertain ones do, including v1.
  - The DM title follows the Messages list (name, then username).
  - The `unread: 0` answer has `text`/`lock` `null`, and iOS removes the sound.
  - Activation must be set on both services. The real PostgREST dormant errors (`42703`/`PGRST204`) are recorded.
  - Rehearsal results and test evidence added.
- **r3, 2026-10-02:** no field or parsing change.
  - Quiet updates (`s:"0"`) are sent at APNs priority 5 and FCM normal priority; first-of-run stays at 10 and high. Unit-tested on the wire.
  - §7.1 records the official platform constraints and the renderer shape they imply: no network inside `onMessageReceived`, an expedited job for enrichment, cached identity for quiet updates, and the update rate limit.
  - The iOS filtering entitlement is listed as an owner option.
- **r4, 2026-10-02 (late):** no field change. Deployed, migrated, not active (status block).
  - **Settled from the Android laptop's packet** (`phase8b-android-to-server-notifications-2026-10-02.md` §4):
    - (a) a JobScheduler expedited job instead of WorkManager: accepted;
    - (b) the foreground badge call is iOS-only, and Android may skip it: accepted;
    - (c) `reconcileNotifications()`: added as an optional Android method;
    - (d) the conversation secret in module memory: as intended;
    - (e) open-thread suppression bound to the activity's resume and pause: adopted into §7;
    - (f) a quiet notification stays silent through updates (`setSilent` group): fine.
  - **Deferred server items:** (g) the `/messages/send` route admits 4 attachments while multer allows 3; clients keep to 3.
  - **Doorbells:** the reader's own read still rings its own open view. No reader identity is added to a thread frame, because frames stay content-free and other participants must not learn read timing. Not ringing the reader's own subscriptions would break their other devices; fold the echo client-side.
