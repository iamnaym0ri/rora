# Phase 8B notification contract v2: conversation notifications, display details, badge

**Revision r5, 2026-10-03.** Owner: the server session. Code is on `main`.

**Status:**
- **Deployed** (owner-approved): r4 code `ff126043` since 23:51Z, 2026-10-02. r5 server code: see the r5 deployment record at the end of §9.
- **Migrated:** `push_installations.protocol` (23:52:15Z, 2026-10-02) and, for r5, `push_installations.session_ref` (03:15:16Z, 2026-10-03). Neither rewrote the table; the backend's runtime identity reads and writes both.
- **Not active:** `RORA_PUSH_V2_COHORT` is unset on both services, so **every installation receives protocol 1**. A capable build's registration is stored as protocol 2 and answered `protocol: 1` until the cohort is set. The r5 activation decision and its client prerequisite are in §2.
- **Live now:**
  - `GET /push/badge` answers the real total (session), with `account` (r5);
  - the display routes, including the r5 binding route, refuse without a valid credential (`401 credential_invalid`).

Consumers build against r5. Revisions append at the end. r5 adds one route (`/push/display/binding`), one APNs key (`aps.category`, the hidden-preview count) and one badge field (`account`), and changes the **client rules at account boundaries** (§8, §7): a web-session 401 is no longer a reason to clear notifications. Every r5 addition is ignorable, so an r4 client keeps working against the r5 server; it over-clears, which is privacy-safe (§7, compatibility rule).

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

**r5 activation decision (cohort 28,30).** Authorized, **not executed**. The installed builds (A16 app code `8d4c7aca`, iPhone `9b7fec9c`) follow r4's client rules, and with v2 active three things would break the r5 boundary requirements:
- **Session end clears enrollment.** Both clear the native credential on every boundary reset, including a warm 401/440, so the A16 would post nothing for conversation pushes after an ordinary session end while the server keeps it attached. Both also clear at every cold start.
- **Unauthorized pushes keep the account's count.** The iPhone extension keeps the payload's badge, sound and "You have N new messages" for a push it cannot authorize (no credential, `credential_revoked`, `404`); only a foreign tag drops the badge. With v2 active the payload carries `aps.badge`, so a push queued before a logout could set the previous account's count after the clear (pinned default 5).
- **No re-check after enrichment.** The extension does not re-read its credential after the details fetch, so a logout during that window can still show enriched content.

Under protocol 1, which is what both phones receive today, none of these exposes identity, and the server weakens nothing to make old builds pass. **Eligible client minimum:** an installed build with §7 rule 0 in shared JS (boundary reasons including `session_start`, binding check, badge account check), `notificationBindingStatus()` and the tag-change clear in the native shell, and on iOS the minimal fallback plus the post-fetch re-check. The hidden-preview categories are recommended, not required. Once such builds are on both phones, set `RORA_PUSH_V2_COHORT=28,30` on `rora` and `push dispatcher`. Count no v2 result until each phone's next registration answers `protocol: 2` with a usable credential.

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
      "bindingPath": "/rora/main/push/display/binding",
      "conversationSecret": "<base64url, 32 bytes>"
    }
} }
```

- The app registers on every foreground, with a 60 s cooldown (`pushReconciler.js`). That is where the credential is refreshed.
- `display.credential`, `expiresAt`, `detailsPath`, `avatarPath` and (r5) `bindingPath` go straight to native (§7).
- `display.conversationSecret` stays **in JS memory only**, for computing conversation keys (§5.1). Neither field may go into `localStorage`, logs or analytics.
- When a registration answers `protocol: 1`, JS calls `setNotificationCredential({ credential: null })` so native drops any credential it holds.

## 4. Display credential and display details

**The credential:**
- is a read-only bearer bound to `(installation, attachment revision, account)`, HMAC-signed by the server, and valid for 30 days. Its expiry is never later than the attachment's own expiry;
- authorizes **only** the three GET routes below (details, avatar and, r5, binding). It is not a session, no other route accepts it, and the web app never sends it;
- is checked for authenticity and age **before any database read**, so a forged value costs one HMAC and learns nothing;
- is dead as soon as the installation's revision changes:
  - its own logout (D3 detaches only that installation);
  - **r5:** its session ended from another device (account security "end this session"): the installation that session registered is found by `session_ref` and detached;
  - an account switch on the phone;
  - revoke-all, a password change or reset, or account deletion, which detach every installation;
- is also dead once the installation is disabled, its attachment expires, or its stored protocol is no longer 2 (a downgrade).

There is no credential table: revocation **is** the revision. A token rotation does not change the revision, so the credential survives it (tested).

### `GET /rora/main/push/display?e=<eventId>`

The header is `Authorization: Bearer <credential>`. No cookie, no CSRF. `e` is the payload's `e`, the newest event of the conversation when the push was sent.

**r5: the three display routes never touch the web session.** Android's native HTTP stack shares the WebView's process-wide cookie handler, so its display requests can carry `connect.sid`. The server skips the session layer for these paths (`backend-logic/shared/sessionlessRoutes.js`): a cookie-bearing request is answered exactly like one without it, and it neither reads, extends nor re-saves the session. Before r5 every such request re-saved the session (a lost-update race with the app's own requests, and background fetches keeping an idle session alive).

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

### `GET /rora/main/push/display/binding` (same bearer; r5)

The one question a client needs answered after its **web session** ends: is this installation's notification enrollment still valid? It lets a client keep or clear notifications without guessing from a 401 (§8).

| Answer | Meaning | Client |
| --- | --- | --- |
| `200 {"v":2,"status":"active","expiresAt":"…"}` | The binding holds (an ordinary session expiry, or nothing happened) | Keep the credential, identity cache and badge |
| `401 {"code":"credential_revoked"}` | Logout, account switch, device revoke, revoke-all, password change or reset, deletion, downgrade, or an account currently restricted or pending deletion | `clearNotificationState()` |
| `401 {"code":"credential_expired"}` | Older than 30 days | Keep the enrollment; refresh at the next registration (needs a session) |
| `401 {"code":"credential_invalid"}`, `429`, `5xx`, timeout, offline | Unknown | **Change nothing** (transient offline is not a boundary) |

It returns nothing about the account. The cache, rate limit (60/min per installation) and authenticity-before-database rule are the same as the display routes.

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
{ "badge": 7, "messages": 4, "inbox": 3, "account": 28 }
```

or `{ "badge": null, "account": 28 }` when unknown. Leave the badge as it is on `null`.

`account` (r5) is the session's own account id. A client discards an answer whose `account` is not the account it currently shows, or that was requested before its last logout or account switch, so a slow response can never restore a previous account's count.

## 7. Native bridge (one interface, pinned)

These are methods on the existing `RoraDevice` Capacitor plugin. JS calls them and nothing else does. Android owns the shared JS; each platform owns its native side.

| Method | Contract |
| --- | --- |
| `notificationCapabilities()` → `{ notifications: 1 \| 2 }` | `2` only when the renderer (Android) or extension (iOS) is installed **and** credential storage works. JS sends it as `capabilities` |
| `setNotificationCredential({ credential, expiresAt, apiOrigin, detailsPath, avatarPath, bindingPath, attachmentTag })` | Store securely: on iOS the keychain in an access group shared with the extension; on Android EncryptedSharedPreferences/Keystore. `apiOrigin` = `axios.defaults.baseURL`. The tag lets native drop a push whose `a` does not match. `{ credential: null }` deletes everything stored. `bindingPath` is new in r5 (absent from an r4 JS call: derive nothing, the binding check then answers `unknown`). **r5:** when a credential with a **different** `attachmentTag` is already stored, run the `clearNotificationState()` cleanup first (delivered notifications, badge 0, identity cache): a new tag means a new binding, so the previous binding's notifications go even when JS could not know the previous account (a cold start) |
| `clearNotificationState()` | **r5:** on explicit logout, on account replacement, on a restriction, and when the binding is known to be revoked. **Not** on a web-session 401/440 by itself (§8). Deletes the credential and tag, sets the badge to 0, removes all delivered Rora notifications, clears any avatar/identity cache, and clears the active conversation |
| `notificationBindingStatus()` → `{ status: "active" \| "expired" \| "revoked" \| "none" \| "unknown" }` | **New in r5.** One `GET apiOrigin + bindingPath` with the stored credential (4 s): `200` → `active`; `401 credential_expired` → `expired`; `401 credential_revoked` → `revoked`, and native runs `clearNotificationState()` itself **before** resolving, so the cleanup never depends on JS staying alive; no stored credential → `none`; anything else (offline, timeout, `429`, `5xx`, `credential_invalid`, no `bindingPath`) → `unknown`, changing nothing |
| `setBadgeCount({ count })` | iOS: the app-icon badge (0 clears). Android: may no-op; launchers derive it from notifications and `setNumber` |
| `clearConversationNotifications({ groupKey })` | **New in r2.** Remove the delivered notification(s) whose tag (Android) or `threadIdentifier` (iOS) equals `groupKey` |
| `setActiveConversation({ groupKey })` | **New in r2.** The conversation currently open on screen, or `null`. Native suppresses presentation for that `g` while the app is in the foreground (Android: do not post; iOS: `willPresent` returns no options). Open-thread suppression stays a JS decision; native only applies it, and only between the activity's resume and pause, so a late `null` cannot suppress a backgrounded phone |
| `reconcileNotifications()` | **Android-only, optional, r4.** On foreground (15 s cooldown) re-read the conversation notifications on screen (at most 8, one shared 4 s budget) through the display route: read or withdrawn ones are cancelled, the rest update quietly. It stands in for the read-sync push r4 still does not send. Each call costs one details request per shown conversation, inside the 60/min-per-installation limit |

**JS (shared, Android-owned):**
0. **r5 account boundaries.** The installed JS (`8d4c7aca`, `9b7fec9c`) clears on every boundary: `Auth.jsx` `setAuthedUser(null)` (from `window.onSessionTimeout` on a 440, `shouldInvalidateAuthedSession` on a 401, and the start-up probe) calls `nativeSessionBoundary.reset(null)`, whose observer in `pushReconciler.js` `reset` calls `notifications.clear()` → `clearNotificationState()`. r5 keeps that for real boundaries and stops it for a plain session end:
   - `platform/sessionBoundary.js` `reset(nextAccount, { reason })` passes a reason to observers: `logout` (the `logout()` action in `Auth.jsx`), `account_change` (a non-null account replaced by a **different** non-null account), `restricted` (the confirmed-restriction branch of `refreshUser`), `session_ended` (`setAuthedUser(null)` without an explicit logout: 401, 440), `session_start` (null → an account: every cold start and every sign-in after a session end).
   - `platform/pushReconciler.js` `reset`: always abort in-flight registration work as today; then `session_ended` → `notifications.checkBinding()`; `session_start` → nothing (the registration that follows stores the credential, and native clears on a tag change); `logout`, `account_change`, `restricted` → `notifications.clear()`. Today the observer clears on all of them, including every cold start, which wipes the shade at each launch and leaves the iPhone badge at 0 until the next foreground.
   - `platform/notificationBridge.js` new `checkNotificationBinding()`: `RoraDevice.notificationBindingStatus()`; `revoked` → `clearNotificationState()` (native already cleared; this resets the JS secret); `active`, `expired`, `none`, `unknown` → keep, and ask again at the next foreground while signed out (no loop: the foreground cooldown applies). **Compatibility rule:** when the method is missing (a native shell older than r5), fall back to r4 and call `clearNotificationState()`. Enrollment survives a session end **only** on a shell that can check its binding.
   - `platform/pushController.js`: pass `checkBinding: checkNotificationBinding` with `clear` into `createPushReconciler`.
   - `platform/roraDevice.js`: declare `notificationBindingStatus()`.
   - `storeNotificationCredential` forwards `display.bindingPath`.
   - **No badge resurrection:** the installed `platform/accountRequests.js` already aborts every in-flight request on a boundary reset and rejects any late answer, which covers `GET /push/badge`; keep it. r5 adds a second, server-attested check: `refreshBadge` applies an answer only if `String(data.account)` equals `nativeSessionBoundary.account()` (§6).
1. Send `capabilities: await RoraDevice.notificationCapabilities()` on registration. When the plugin method is missing (old native shell), send nothing, which is protocol 1.
2. On `protocol: 2`:
   - call `setNotificationCredential({...display, apiOrigin, attachmentTag})` (without `conversationSecret`);
   - keep `conversationSecret` in memory.
3. On `protocol: 1`: call `setNotificationCredential({ credential: null })`.
4. Call `clearNotificationState()` from the session-boundary reset for `logout`, `account_change` and `restricted`; for `session_ended` check the binding first (rule 0).
5. `pushTap.js`:
   - `readTapPayload` accepts `v` `"1"` **and** `"2"`, and reads only `e` and `a`;
   - the tap journal keeps its v1 shape;
   - `NativePlatformBridge` stays the sole tap owner.
6. `pushReconciler.js` foreground listener: accept `v` `"1"` and `"2"` (it currently checks `"1"` only).
7. When a conversation is opened, call `setActiveConversation({ groupKey })`; when it is closed or the app is backgrounded, call it with `null`.
8. After a read succeeds:
   - call `clearConversationNotifications({ groupKey })`;
   - **iOS only:** call `GET /push/badge` → `setBadgeCount`.
9. On every foreground: call `GET /push/badge` → `setBadgeCount`. **iOS only.** Android does not call it (r5; `setBadgeCount` is a no-op there and launchers derive the badge from notifications).
10. Compute `g` with WebCrypto, `crypto.subtle.importKey('raw', secret, {name:'HMAC', hash:'SHA-256'}, false, ['sign'])` then `sign`. Check it against the §5.1 vector in a unit test.

**Android native (laptop):**
- **r5:** implement `notificationBindingStatus()` (table above) in the `RoraDevice` plugin, with the stored credential, `apiOrigin` and `bindingPath`; a `revoked` answer runs the same cleanup as `clearNotificationState()` before resolving. The plugin's exact path pinning must accept `/rora/main/push/display/binding`.
- **r5:** clear on a stored-tag change in `setNotificationCredential` (table above).
- The at-once post may keep the **same binding's** cached identity when enrichment answers `credential_invalid`, `credential_expired`, `429`, `5xx` or times out (§7.1): that is the account's own data under an unchanged tag, accepted. `credential_revoked`, `404` and `unread: 0` behave as §4 says.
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
- **r5:** implement `notificationBindingStatus()` in the app's `RoraDevice` plugin (not the extension), reading the shared-keychain credential; `revoked` clears as `clearNotificationState()` does, before resolving.
- **r5 minimal fallback** (foreign tag, no credential, `credential_revoked`, `404`): body `You have new messages` (no number), `content.badge = nil`, `content.sound = nil`, no attachment, category `rora.conversation` (§8). Today only the foreign-tag case drops the badge, and every case keeps the payload's count and sound.
- **r5:** after the details fetch, re-read the stored tag and credential; if they changed (a logout or switch while the extension ran), deliver the minimal fallback instead of the enriched content (Android already re-checks).
- **r5:** clear on a stored-tag change in `setNotificationCredential` (table above).
- **A Notification Service Extension** sharing a keychain access group with the app. An App Group is **not** required by this implementation (the credential and tag live in the shared keychain; r5 confirms the iMac's shared-keychain design):
  - read `request.content.userInfo["r"]`;
  - if `r.v == "2"` and `r.a` equals the stored tag, call details and avatar within about 25 s. Then build a communication notification: `INSendMessageIntent` with the sender `INPerson` and image, then `content.updating(from:)`;
  - group: title = group title, and no sender image in r2;
  - on any failure, deliver the original content;
  - on `unread: 0`, deliver generic content with `sound = nil`;
  - the Communication Notifications capability is required.
- **Hidden previews (r5): register eleven categories** and let the payload pick one. With previews hidden, iOS shows the category's `hiddenPreviewsBodyPlaceholder`; its `%u` would be the number of notification objects in the thread, which is always 1 here because a conversation's notification is replaced (`apns-collapse-id`), so `%u` must not be used for the unread count. Instead:

  | Category id | `hiddenPreviewsBodyPlaceholder` |
  | --- | --- |
  | `rora.conversation.n1` | `You have 1 new message` |
  | `rora.conversation.n2` … `rora.conversation.n9` | `You have N new messages` (N = 2…9) |
  | `rora.conversation.n9plus` | `You have 9+ new messages` |
  | `rora.conversation` | `You have new messages` (no number) |

  - The server sends `aps.category` = the category for `n` (Appendix A). The extension **re-sets** `content.categoryIdentifier` from the details answer's `unread` (≥ 1 → its category; `0` → `rora.conversation`), so the hidden count is the current one, not the send-time one.
  - Every fallback (`credential_revoked`, `404`, timeout, foreign tag, no credential) sets `rora.conversation`, because the payload's count may be stale or foreign (§8, minimal fallback).
  - Options stay at the defaults (no `hiddenPreviewsShowTitle`/`Subtitle`), so a hidden preview never shows a name.
  - A build that has not registered them gets the system's generic placeholder: privacy-safe, just without the count. That is the approved fallback, not an error.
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

## 8. Account boundaries, reads and retries (r5)

**The rule.** Notification enrollment is governed by the **installation binding** (attachment revision), not by the web session. Every event that must end a device's notification authority bumps that revision on the server (or makes the account ineligible), which revokes the display credential and stops new dispatch at once. So a client clears notification state only when it **knows** the binding ended: its own explicit logout, an account replacement, or a `credential_revoked` answer from the display or binding routes. **A web-session 401/440 is not a notification boundary** and never on its own clears enrollment.

| Boundary | Server (dispatch and display authority) | Shared JS (r5) | Native | Late display/avatar/binding request |
| --- | --- | --- | --- | --- |
| Transient offline, timeouts | Nothing changes | Change nothing | Keep; generic on timeout | — |
| Ordinary web-session expiry (idle 30 d, cookie gone → API 401/440) | Installation stays attached; dispatch continues; credential valid until its own expiry | **Do not clear.** Show login. Ask native for the binding status (§7 rule 0); clear only on `revoked`. A shell without that method clears (r4 fallback) | Keep credential and identity cache | `200` (still authorized) |
| Display-credential expiry (30 d after the last registration) | Dispatch continues | Refresh at the next registration (needs a session) | Generic (count, no names) until refreshed | `401 credential_expired` |
| Explicit logout | D3: this session's installation is detached (session field, session-bound cookie, and r5 `session_ref`) → revision bump → credential revoked; queued deliveries suppressed `binding_superseded` | `clearNotificationState()` | Delete credential and identity, badge 0, remove delivered Rora notifications | `401 credential_revoked` |
| Account replacement on the phone | Registration re-attaches → revision bump → the old credential is revoked; a new credential is issued | `clearNotificationState()` before registering the new account | Android drops pushes whose `a` ≠ the stored tag; iOS uses the minimal fallback below | Old credential `401 credential_revoked`; new credential with the old account's event `404 unavailable` (proved) |
| Device revoke (this session ended from another device) | **r5:** the installation that session registered (`session_ref`) is detached → revision bump → credential revoked; dispatch stops | This phone's API calls now 401: treat as session expiry (above). The binding status or next display answer says `credential_revoked` → clear | `credential_revoked` → clear | `401 credential_revoked` |
| Revoke all other sessions, password change, password reset | Every installation of the account is detached (the caller's own phone re-registers on its next foreground) | As device revoke | As device revoke | `401 credential_revoked` |
| Account restricted, or deletion pending | Dispatch suppressed (`account_restricted`); display/avatar `404`; binding `401 credential_revoked`. A deletion request also detaches every installation; completion purges the rows | As device revoke | As device revoke | `404` / `401 credential_revoked` |
| Token rotation | Same binding (revision unchanged); credential stays valid | — | Keep | `200` |
| Activation off (cohort unset) | Registrations answer `protocol: 1`; no v2 dispatch. An existing credential still reads the account's own details until expiry or a revision change | `setNotificationCredential({credential:null})` on `protocol: 1` | Delete the credential | `200` until then (own data only) |
| Protocol downgrade (build stops advertising v2) | Stored protocol 1 → the credential is revoked | As activation off | Delete the credential | `401 credential_revoked` |
| Read on this phone | The run ends; the next message alerts with `n:1` | Clear that conversation's notification; refresh the badge (iOS) | — | — |
| Read elsewhere | The run ends; no read push is sent | — | The next push or the details `unread: 0` updates it; Android may `reconcileNotifications()` on foreground | — |
| Duplicate or out-of-order delivery | Unique `(event, installation)`; an older message is superseded by a newer one already shown | — | Same `g` replaces; counts come from the server | — |
| Retry of an uncertain send | Sent quiet (`s:"0"`), same `g` and `e` | — | Replaces quietly | — |

**What the server cannot recall.** An alert handed to APNs or FCM before a boundary can still arrive afterwards; no flag recalls it. The server's guarantees are about new dispatch (stopped at once) and authority (every late read answers `credential_revoked`/`404`, never identity or content). On the phone:
- **Android** discards a push with a foreign tag, no credential, or a `credential_revoked`/`404` answer.
- **iOS**, without Apple's filtering entitlement, must still show something: the **minimal fallback** is generic text ("Rora" / "You have new messages"), **no badge** (`content.badge = nil`, so a stale count is never applied), **no sound**, **no attachment**. A tap still goes through `push/resolve`, which applies current authorization. Delivered items are removed when the app next runs (`clearNotificationState`). This bounded OS fallback is approved; showing a previous account's identity or count is not.

**No badge resurrection.** A `/push/badge` answer whose `account` differs from the account on screen, or that was requested before the last logout or account switch, is discarded (§6). Native code ignores an enrichment answer that started before a clear or a binding change.

**A logout whose POST never reached the server** (offline) clears the phone, but the binding stays attached until the next registration or a successful logout. Until then the phone gets pushes it cannot authorize, which it shows only as the minimal fallback (Android: nothing). Retrying the logout POST once online is recommended to the client owners.

**Capability is not delivery.** `notificationCapabilities()` returning 2 proves only that the native renderer and credential storage are installed. Real v2 delivery is proved only by a registration answering `protocol: 2` with a usable credential, followed by a displayed v2 notification on the phone.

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

**r5 migration:** `backend-logic/scripts/sql/TRACK_B_2026-10-03_push_session_ref.sql`.

```sql
alter table public.push_installations
  add column if not exists session_ref text
    constraint push_installations_session_ref_shape
      check (session_ref is null or char_length(session_ref) between 16 and 128);
```

- **What it holds:** the store key of the session that last registered the installation: `sessionRowKey(sid)`, a domain-separated SHA-256 digest (43 base64url characters), never the session id, so the column cannot be replayed as a cookie. "End this session" in account security looks the installation up by it and detaches it (§8, device revoke).
- **Rehearsed** on the current-schema restore (decrypted recovery point of 2026-10-02 04:16Z, PostgreSQL 17 + PostgREST v14) together with the media closure migration: no rewrite, existing rows read `null`, the check rejects a short value, applying twice is a no-op, the runtime identity reads and writes it after `notify pgrst`. Rollback: the column is inert to old code and need not be dropped.
- **Applied** to production at 03:15:16Z, 2026-10-03, after a catalog backup: no rewrite (`relfilenode` unchanged), runtime identity and PostgREST schema cache verified (`tests/r2MigrationRehearsal.restore.mjs`; evidence in the round 2 server report).
- **Deletion and retention:** unchanged. The value lives on the installation row, which is purged by `user_id`; it is a one-way digest, not a new identifier.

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

**r5 deployment record:** filled in by the round 2 server report (`docs/reports/phase8b-round2-server-closure-2026-10-03.md`), which names the deployed SHA per service and the deploy windows.

## 10. Fixtures and tests

**Server:**
- `npm run test:push`: 131 pass (r5), including `tests/pushNotificationsV2.test.mjs` (38: adds the hidden-preview categories and `bindingPath`).
- `npm run test:push:v2-stack`: `tests/pushNotificationsV2.pgproof.mjs`, real PostgreSQL 17 + PostgREST v14, needs Docker (r5 adds the `session_ref` device-revoke case; count in the round 2 server report).
- r5 additions: `tests/pushAccountBoundaries.test.mjs` (5: logout carriers, binding route answers, badge `account`), `tests/revokeSessionPushDetach.test.mjs` (4: "end this session" detaches only that device), `tests/r2MigrationRehearsal.restore.mjs` (the `session_ref` and media closure migrations on the current-schema restore).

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
{"aps":{"alert":{"title":"Rora","body":"You have 3 new messages"},"sound":"default","thread-id":"221d4689dd4b807b1fe3d619f93ebcc0","badge":7,"mutable-content":1,"interruption-level":"active","category":"rora.conversation.n3"},"r":{"v":"2","e":"9001","a":"a1b2c3d4e5f60718293a4b5c6d7e8f90","c":"directMessages","g":"221d4689dd4b807b1fe3d619f93ebcc0","n":"3","s":"1","b":"7"}}
```

APNs, quiet update, badge unknown:
```json
{"aps":{"alert":{"title":"Rora","body":"You have 9+ new messages"},"thread-id":"221d4689dd4b807b1fe3d619f93ebcc0","mutable-content":1,"interruption-level":"passive","category":"rora.conversation.n9plus"},"r":{"v":"2","e":"9002","a":"a1b2c3d4e5f60718293a4b5c6d7e8f90","c":"directMessages","g":"221d4689dd4b807b1fe3d619f93ebcc0","n":"12","s":"0"}}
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
- **r5, 2026-10-03:** additive on the wire; **client rules change at account boundaries**.
  - **Account boundaries (§8):** one state table for offline, web-session expiry, credential expiry, logout, account replacement, device revoke, revoke-all/password, restriction/deletion, token rotation, activation off, downgrade, reads, duplicates and retries. A web-session 401/440 is not a notification boundary; clients clear on explicit logout, account replacement or `credential_revoked`.
  - **New route** `GET /push/display/binding` (same bearer): `200 active` keep, `401 credential_revoked` clear, `401 credential_expired` keep, anything else change nothing.
  - **Device revoke now reaches the device:** "end this session" in account security detaches the installation that session registered (`push_installations.session_ref`, migrated 03:15:16Z), so its credential is revoked and dispatch stops. Logout uses the same key as a third carrier after the session field and the session-bound cookie.
  - **Badge `account`:** `/push/badge` names the session's account; clients discard an answer for another account or from before the last boundary (no badge resurrection).
  - **iOS hidden previews:** `aps.category` = `rora.conversation.n1`…`n9`/`n9plus` (the same count as `n`, enforced by the privacy grammar, never on v1). `%u` is not used because it counts notification objects, which is always 1 per conversation here. The extension re-sets the category from the details `unread`; fallbacks use `rora.conversation`.
  - **iOS minimal fallback** for a known-wrong, detached or revoked push: generic text, `content.badge = nil`, no sound, no attachment, category `rora.conversation`; a tap still goes through `push/resolve`.
  - **Reconciled notes:** shared keychain without an App Group is valid; Android's optional `reconcileNotifications()` stays; Android makes no `/push/badge` call; capability 2 is a readiness probe, not proof of v2 delivery.
  - **Display routes are sessionless:** a request carrying the WebView's `connect.sid` (Android's shared cookie handler) no longer reads, extends or re-saves the web session (§4).
  - **Native clears on a tag change** in `setNotificationCredential`, and JS no longer clears at `session_start` (every cold start), so launching the app stops wiping the shade.
  - **iOS:** the minimal fallback drops the number, badge and sound; the extension re-checks its credential after enrichment. **Android:** the path pinning accepts `bindingPath`; the same binding's cached identity on a transient failure is accepted.
  - **Correction during r5 drafting:** the installed JS already rejects late answers after a boundary reset (`platform/accountRequests.js`), so the badge `account` check is defence in depth, not a fix for an observed resurrection.
  - **r4's deferred item (g) is fixed:** `/messages/send` and `/messages/look-into/send` declare the same 3 attachments × 12 MB that multer enforces; a fourth file is refused with `too_many_files`.
