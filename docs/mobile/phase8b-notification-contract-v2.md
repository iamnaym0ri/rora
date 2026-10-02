# Phase 8B notification contract v2: conversation notifications, display details, badge

**Revision r1 (checkpoint), 2026-10-02.** Owner: the server session. Branch `server/phase8b-notifications-v2`.
**Status: implementation in progress on that branch; NOT deployed and NOT active.** Revisions append below; consumers pin the revision they built against.

**Who reads it**
- The Android laptop session: shared JS and the Android native renderer.
- The iMac session: the iOS Notification Service Extension and the badge adapter.

**What it replaces.** It supersedes the "wait for owner decisions" in `phase8b-notifications-grouping-and-badge-brief-2026-10-02.md`. The owner settled those decisions on 2026-10-02; §1.

**Naming.** "v2" is the real payload version. Today's pushes carry `v: "1"` (`PUSH_PAYLOAD_VERSION`, `backend-logic/pushArch/pushContract.js`; `rora-frontend/src/platform/pushTap.js`). Conversation notifications carry `v: "2"`.

## 1. Approved behaviour (owner, 2026-10-02)

| Item | Rule |
| --- | --- |
| Names and pictures | Fetched by the receiving phone from Rora. **Never** in an APNs/FCM payload: no sender name, picture, URL or message body. If enrichment cannot finish, show the generic Rora notification; never lose the notification over an avatar |
| Grouping | One current notification per recipient and conversation, showing that conversation's authoritative unread incoming-message count |
| Alert run | The first eligible message of a run alerts; later updates in the run are quiet. A run ends when the conversation is read, or after 10 minutes with no new incoming message (the next message alerts again). Opening the app, dismissing a notification or receiving a push never marks anything read |
| Sound | Only the first message of a run. OS permission, Focus/DND and channel settings always win. No critical or time-sensitive levels |
| Badge | Unread messages + other unread activity, one authoritative total (§6). A DM is never counted twice. Zero clears. Logout and account replacement drop the old count |
| Text cap | Wording shows 1–9, then `9+`. The iPhone icon badge gets the real number |
| Wording | Proper singular/plural. A group uses the conversation's identity and count, never the latest sender's |

The operating system keeps final control over lock-screen previews, grouping, sound and badge appearance. Rora supplies a generic version (`lock`, §4) and a detailed version; the OS chooses. No message-body preview is authorized.

## 2. Compatibility, activation and the installed population

| Installation | Receives |
| --- | --- |
| Protocol 1: every build today, and any build that does not advertise v2 | **Unchanged.** One push per message, payload `v: "1"`, the fixed copy, no badge, FCM *notification* messages |
| Protocol 2, server activation off | Exactly protocol 1 (the registration answers `protocol: 1`) |
| Protocol 2, server activation on for that account | DMs as **v2 conversation notifications** (§5). Every other category keeps payload `v: "1"` and its fixed copy; on iOS it gains `aps.badge` when the total is known |

**Server activation** is the API and dispatcher environment variable `RORA_PUSH_V2_COHORT`:
- unset or empty → off (dormant; the default);
- `all` → everyone;
- `28,30,50,64` → only those account ids.

v2 also needs the additive column `push_installations.protocol`, a separately authorized migration (§9). Without the column the server always answers `protocol: 1`.

**A device advertises v2 only when its native renderer AND its credential storage are installed and working.** A downgraded build simply re-registers without the capability and drops back to 1. Android is never switched to data-only delivery before its renderer exists, because protocol 1 keeps notification messages.

## 3. Registration and capability negotiation (existing route, additive)

`POST /rora/main/push/installations`: session cookie + CSRF, as today.

```json
{ "platform": "android", "token": "<provider token>", "installationId": "<uuid, optional>",
  "capabilities": { "notifications": 2 } }
```

- `capabilities.notifications`:
  - **`2`** = this build renders v2 conversation notifications and holds the display credential (§4);
  - **absent or `1`** = protocol 1.
- The server stores what the **latest** registration said:
  - Re-registering without the field downgrades to 1.
  - A token rotation sends the field again.
  - Neither changes the attachment revision.

Response (existing fields unchanged, two additive ones):

```json
{ "registration": {
    "installationId": "…", "platform": "android", "attachmentTag": "<32 hex>",
    "notificationsEnabled": true, "expiresAt": "…",
    "protocol": 2,
    "display": {
      "credential": "rpd1.<opaque>",
      "expiresAt": "2026-11-01T00:00:00.000Z",
      "detailsPath": "/rora/main/push/display",
      "avatarPath": "/rora/main/push/display/avatar"
    }
} }
```

- `display` is present **only** when `protocol` is `2`.
- The app registers on every foreground (60 s cooldown), so the credential is refreshed there.
- JS must hand `display` straight to native (§7) and never store it in `localStorage` or logs.

## 4. Display credential and display details

**The credential:**
- is a read-only bearer bound to `(installation, attachment revision, account)`, HMAC-signed by the server, and valid for 30 days;
- authorizes **only** the two GET routes below. It is not a session, cannot call any other API and is never sent by the web app;
- is invalid as soon as the installation's revision changes:
  - its own logout (D3 detaches only that installation);
  - an account switch on the phone;
  - "sign out everywhere", password change or reset, account deletion (all detach every installation);
- is also invalid once the installation is disabled or its attachment expires.

There is no server-side credential table: revocation **is** the revision.

### `GET /rora/main/push/display?e=<eventId>`

The header is `Authorization: Bearer <credential>`; no cookie and no CSRF. `e` is the payload's `e`, the newest event of the conversation.

| Answer | Meaning | Native action |
| --- | --- | --- |
| `200` with `unread ≥ 1` | Render it (body below) | Detailed version; `lock` for hidden previews |
| `200` with `unread: 0` | Already read on another device | Android: remove the conversation's notification. iOS: deliver the generic content (no suppression without Apple's filtering entitlement) |
| `404 {"code":"unavailable"}` | Not this account's event, not a DM, blocked, conversation closed, membership ended, moderated, or expired. Never says which | Android: show nothing. iOS: generic content |
| `401 {"code":"credential_expired"}` | Older than 30 days | Generic notification (count from the payload); refreshed at the next foreground |
| `401 {"code":"credential_revoked"}` | Binding replaced (logout, switch, revoke-all, deletion) | Delete the stored credential. Android: show nothing. iOS: generic |
| `429`, `5xx`, timeout (> 4 s), offline | Enrichment unavailable | Generic notification from the payload |

```json
{ "v": 2, "kind": "dm", "unread": 3,
  "text": { "title": "leahspikes", "body": "sent you 3 new messages" },
  "lock": { "title": "Rora", "body": "You have 3 new messages" },
  "avatar": true, "badge": 7 }
```

Field notes:
- **`kind`:** `dm` or `group`.
- **`text.title`** for a DM is the counterpart's username (their name when no username). For a group it is the group title, or "Group conversation".
- **`text.body`:**
  - DM: `sent you 1 new message` / `sent you N new messages` / `sent you 9+ new messages`.
  - Group: `1 new message` / `N new messages` / `9+ new messages`.
- **`badge`:** the §6 total, or `null` when unknown.

Wording is the server's, so both phones say the same thing.

### `GET /rora/main/push/display/avatar?e=<eventId>` (same bearer)

| Answer | Meaning |
| --- | --- |
| `200` + image bytes | `Cache-Control: private, no-store`, max 2 MB |
| `204` | No picture: default avatar, or an external/non-Rora picture, which is never proxied. Use the bundled Rora icon |
| `404` / `401` | As above |

- For a DM it is the counterpart's current profile picture, authorized for the recipient through the existing media authority (private stays private).
- For a group: `204`.
- Not a proxy: no URL parameter exists.

## 5. v2 conversation push payload (DMs, protocol-2 installations)

```
data (APNs: under "r"; FCM: flat), all strings:
  v  "2"
  e  "<event id>"             newest DM event of this conversation for this recipient (tap + details)
  a  "<attachment tag>"       unchanged meaning: must equal the stored tag, else not for this account
  c  "directMessages"
  g  "<32 hex>"               opaque conversation group key, stable per (recipient, conversation)
  n  "<count>"                authoritative unread incoming messages in the conversation at send time
  s  "1" | "0"                1 = first of a run (may alert), 0 = quiet update
  b  "<badge>"                optional; omitted when unknown (never a fake 0)
```

**APNs:**
- `aps`:
  - `alert`: `{title:"Rora", body:"You have N new messages"}`, the generic fallback the extension replaces;
  - `thread-id` = `g`;
  - `mutable-content` = `1`;
  - `badge` = `b` when present;
  - `sound: "default"` **only** when `s` is `1`;
  - `interruption-level`: `active` when `s` is `1`, `passive` when `0`.
- Headers: `apns-collapse-id` = `g` (replaces the conversation's current notification), `apns-push-type: alert`, `apns-priority: 10`.

**FCM:**
- A **data-only** message: no `notification` block, so Android always hands it to the app.
- `android.priority: high`, TTL 4 h.
- No `collapse_key`, because FCM keeps at most four collapse keys per device. Replacement is the app's own: notification tag = `g`.

**Delivery rules (server):**
- One push per new message per installation, after burst coalescing:
  - A queued delivery is **superseded** when a newer message's delivery to the same installation and conversation exists (queued, sending, retry or accepted).
  - The newer one carries the current count.
- The first message is never delayed.
- `s`, the alert decision, is derived from durable data, so retries, restarts and a second worker reach the same answer:
  - the run is the chain of incoming messages after the seat's `last_read_at`, each within 10 minutes of the next;
  - `s = "1"` only when no other delivery to this installation for a message in the run was accepted, uncertain or in flight, **and** this delivery's earlier attempt was not uncertain.
- Every existing eligibility check still runs before the send: account, blocks, closed seat, membership, moderation, read state, preferences, binding revision. A stale binding is suppressed, never sent generic.
- `e` resolves taps exactly as today (`POST /rora/main/push/resolve` → `/main/messages?threadId=…`).

**Visible text grammar** (enforced on every send, like v1's fixed table):
- title: `Rora`;
- body: `You have 1 new message` / `You have N new messages` (N = 2–9) / `You have 9+ new messages`.

## 6. Badge total (authoritative)

`badge = messages.direct + messages.lookInto + inbox`:
- **`messages.direct`:** unread incoming Main DM/group messages on open seats (`messagingModel.countUnreadThreads`, the Messages dock).
- **`messages.lookInto`:** unread Verse DMs (`lookIntoService.countUnreadLookInto`).
- **`inbox`:** `inbox_events` that are `unread` or `actionable`, excluding blocked actors (`inboxModel.getUnreadCount`, the inbox dock).

The DM carrier events are written `read`, so a DM is counted once, through its conversation.

If any part fails, the total is **unknown**: no `b`, no `aps.badge`, `badge: null`. It is never 0.

Session route for the apps' own reconciliation: **`GET /rora/main/push/badge`** (cookie session) → `{ "badge": 7, "messages": 4, "inbox": 3 }`, or `{ "badge": null }` when unknown.

## 7. Native bridge (one interface; Android owns the shared JS, each platform its native side)

Methods on the existing `RoraDevice` Capacitor plugin. JS calls them; nothing else does.

| Method | Contract |
| --- | --- |
| `notificationCapabilities()` → `{ notifications: 1 \| 2 }` | `2` only when the native renderer (Android) or extension (iOS) is installed **and** credential storage works. JS sends it in `capabilities` |
| `setNotificationCredential({ credential, expiresAt, apiOrigin, detailsPath, avatarPath, attachmentTag })` | Store securely: iOS keychain in an access group shared with the extension; Android encrypted preferences / Keystore. The tag lets native code drop a push whose `a` does not match |
| `clearNotificationState()` | On logout and on every account change: delete the credential and tag, set the badge to 0, remove delivered Rora notifications, clear the avatar cache |
| `setBadgeCount({ count })` | iOS: the app-icon badge (0 clears). Android: may no-op (launchers count notifications) |

**JS (shared, Android-owned):**
- send `capabilities` from `notificationCapabilities()`;
- pass `registration.display` to `setNotificationCredential`;
- call `clearNotificationState()` from the existing session-boundary reset;
- on foreground and after a conversation is read, call `GET /rora/main/push/badge` → `setBadgeCount`;
- accept tap payload versions `1` **and** `2` in `pushTap.js`;
- keep `NativePlatformBridge` the sole tap owner.

**Android native (laptop):**
- A `FirebaseMessagingService` that also forwards to the Capacitor push plugin's handler. Only one service may own `MESSAGING_EVENT`.
- For `v:"2"`:
  - drop the push when `a` ≠ the stored tag;
  - render via details (§4) with `NotificationCompat.MessagingStyle` or `BigText`;
  - tag = `g`;
  - `setOnlyAlertOnce` for `s:"0"`, a fresh alert for `s:"1"`;
  - `setNumber(n)`;
  - a public version (`lock`) for the lock screen;
  - avatar from `avatarPath`;
  - a 4 s budget, then generic.
- The tap must reach the existing `pushNotificationActionPerformed` path with the same `data`, so the tap journal, the cold tap and the account check stay intact.

**iOS (iMac):**
- A Notification Service Extension (App Group + keychain sharing) that reads `r`.
- When `r.v == "2"`, call details and avatar within ~25 s, then build a communication notification (`INSendMessageIntent`, sender image). The Communication Notifications capability is required.
- On failure, deliver the original generic content.
- The hidden-preview placeholder is the generic text.
- Update the badge from `aps.badge` (automatic) and from `setBadgeCount`.
- The app keeps `presentationOptions` as configured.

## 8. Effects of read, logout, account switch, retries

| Event | What happens | Where it shows |
| --- | --- | --- |
| Read a conversation | Server: the run ends; the next message alerts | The reading device clears that conversation's notification and recomputes the badge at once. Other devices update on their next push (quiet update or suppression) or next foreground (`GET /push/badge`); no background push is sent for reads in r1 |
| Logout of the app | D3 detaches this installation (revision bump) → its credential dies; queued deliveries are suppressed (`binding_superseded`) | App: `clearNotificationState()` |
| Account switch on the phone | New attachment → new tag and credential; old-tag pushes are dropped natively | App: `clearNotificationState()`, then re-register |
| Revoke-all, password change or reset, deletion | Every installation detached → every credential revoked | Next app open re-registers or signs in |
| Duplicate or out-of-order delivery | Same `g` replaces; counts come from authority, never incremented locally | — |
| Retry of an uncertain send | Sent quiet (`s:"0"`) | — |

## 9. Schema, migration and deployment sequence

**Migration** (additive; rehearsed on a disposable Postgres before any production application, which needs the owner's separate authorization):

```sql
alter table public.push_installations
  add column if not exists protocol smallint not null default 1
  check (protocol in (1, 2));
```

- The code detects the column. Without it, everything stays protocol 1.
- Deletion and retention are unchanged: the column lives on rows that are already purged with the account.

**Deployment sequence:**
1. Deploy the backend code. It is dormant: no cohort, and no column.
2. Apply the migration (separately authorized).
3. Install phone builds that advertise `notifications: 2`. They work with protocol 1 too.
4. Set `RORA_PUSH_V2_COHORT` to the controlled accounts.
5. Run the phone tests in §10.
6. Widen the cohort.

**Rollback:** unset `RORA_PUSH_V2_COHORT`. The next push is v1 again, and credentials stop being issued; existing ones stay valid until the next revision change or 30 days, but read only display details. The column is harmless.

## 10. Fixtures and the tests each side runs

**Server (branch tests):**
- payload builder and privacy grammar (0/1/9/10+);
- alert run (first, quiet, the 10-minute boundary, read reset, concurrent burst, retry after an uncertain send, superseded older delivery);
- badge composition and unknown-is-not-zero;
- credential (issue, expiry, revision change, other account, disabled installation);
- display details (DM, group, read, denied without disclosure, avatar private/public/external);
- registration upgrade/downgrade/rotation;
- old clients unchanged.

**Phones** (after activation, controlled accounts only, a unique marker per scenario, the recipient thread closed elsewhere):
- first alert, then quiet updates;
- 9+;
- 10-minute re-alert;
- read on the other device;
- locked versus unlocked presentation;
- badge (iPhone icon; Android number);
- generic fallback (airplane mode during delivery);
- logout (no pushes, credential cleared);
- account switch;
- cold tap and warm tap into the right conversation.

An APNs/FCM acceptance proves nothing about display.

## Revisions

- **r1, 2026-10-02:** first checkpoint. Routes, fields, rules and sequence as above; server implementation following on this branch.
