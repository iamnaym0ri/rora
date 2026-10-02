# Server → iMac: notifications v2 on iOS, and what else changes for the iPhone (2026-10-02)

From the server session, in parallel with the Android packet. **One rule above everything else: the shared JS is the Android laptop's.** You implement the iOS native side of one pinned interface and pull the laptop's JS when it lands. Do not write a second iOS-only JS path. The same goes for the profile and doorbell consumer changes (§4): you test them, you do not re-implement them.

**State, precisely:**

| Item | Where | State |
| --- | --- | --- |
| Contract | `docs/mobile/phase8b-notification-contract-v2.md` **r3** on `origin/server/phase8b-notifications-v2` | Build against r3. r3 only adds §7.1 platform constraints and server priority lanes; no field changed from r2 |
| Server code | Same branch, `27a6d271` | Implemented and tested (37 unit + 15 real Postgres/PostgREST end to end). **Not deployed, not migrated, not active** |
| Activation | `RORA_PUSH_V2_COHORT` on the API and the dispatcher | Owner decision; first cohort = controlled accounts |
| APNs environment | development | Unchanged. No TestFlight or production switch in this task |

Until activation, your build gets `protocol: 1` (or no `protocol` field). It must behave exactly as today. Verify that first.

## 1. What iOS must implement

### 1a. `RoraDevicePlugin` methods (`ios/App/App/SceneDelegate.swift`, beside the existing plugin)

The names are pinned and identical on Android. The laptop declares them in the shared JS.

| Method | iOS behaviour |
| --- | --- |
| `notificationCapabilities()` → `{notifications}` | `2` only when the extension target (§1b) is embedded **and** a keychain write and read in the shared access group succeeds; otherwise `1` |
| `setNotificationCredential({credential, expiresAt, apiOrigin, detailsPath, avatarPath, attachmentTag})` | Store in the keychain under the shared access group, readable after first unlock (the extension runs on a locked phone): `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`. `{credential: null}` deletes the entries |
| `clearNotificationState()` | Delete the credential and tag, set the badge to 0, `removeAllDeliveredNotifications()`, clear the active conversation and any avatar cache in the App Group container |
| `setBadgeCount({count})` | `UNUserNotificationCenter.current().setBadgeCount(count)` (iOS 16+), or `applicationIconBadgeNumber`. 0 clears |
| `clearConversationNotifications({groupKey})` | `getDeliveredNotifications`, then remove those whose `request.content.threadIdentifier == groupKey` |
| `setActiveConversation({groupKey})` | Remember it (`nil` clears). `willPresent` uses it (§1c) |

### 1b. Notification Service Extension (new target)

- **Target and capabilities.**
  - A new target, e.g. `NotificationService`, bundle id `<app id>.NotificationService`, the same team.
  - Capabilities:
    - **App Groups** (shared container), on the app and the extension;
    - **Keychain Sharing** (one access group), on the app and the extension;
    - **Communication Notifications** (`com.apple.developer.usernotifications.communication`), on the app;
    - `NSUserActivityTypes` containing `INSendMessageIntent` in the app's `Info.plist`.
  - If automatic signing cannot add these to the App IDs from your Xcode account, that is an **owner action** in the Apple Developer portal. Ask; do not rotate or replace signing.
  - `aps-environment` stays `development`.
- **`didReceive(_:withContentHandler:)`:**
  1. `let r = request.content.userInfo["r"] as? [String: Any]`. If `r?["v"] as? String != "2"`, deliver unchanged: v1 has fixed copy and nothing to enrich.
  2. Read the credential and tag from the keychain. If they are missing, or `r["a"] != tag`, deliver unchanged (the generic text).
  3. Call `GET {apiOrigin}{detailsPath}?e={r["e"]}` with `Authorization: Bearer {credential}` and a few seconds' timeout. The extension has about 30 s in total; aim to finish within 25.
  4. Act on the answer (contract §4):
     - `200`, `unread ≥ 1`: fetch the avatar (`{avatarPath}?e=`; `204` means no image; cap at 2 MB). Build an `INSendMessageIntent`: the sender `INPerson` with `displayName = text.title` and the avatar `INImage`, and the conversation identifier = `r["g"]`. Donate the interaction, then `content.updating(from: intent)`. Body = `text.body`; keep `threadIdentifier = g`. For a group, use the group title and no sender image.
     - `200`, `unread: 0`: deliver the generic content with `sound = nil`. You cannot drop it without the filtering entitlement.
     - `401 credential_revoked`: delete the stored credential, then generic.
     - Any other failure (`401` expired or invalid, `404`, `429`, `503`, timeout, offline): generic, unchanged.
  5. `serviceExtensionTimeWillExpire`: deliver the original content. Apple gives the extension "only about 30 seconds"; if the handler is never called, the original (generic) content shows.
- **Priority:** quiet updates (`s:"0"`) now arrive at `apns-priority: 5`, Apple's lane for notifications that do not need immediate action, so they may land slightly later on a phone saving power. First-of-run stays at 10.
- **Filtering entitlement (not in scope):** dropping a notification instead of showing generic content (the `unread: 0`, `revoked` and `404` cases) needs `com.apple.developer.usernotifications.filtering`, which Apple grants on request. That is an owner decision. Until then, deliver generic content, without sound for `unread: 0`.
- **Never log** the credential, the counterpart's name, or the URL with its query.
- **Lock screen with previews hidden:** iOS shows its own placeholder, so nothing changes there. The `aps.alert` generic text ("Rora" / "You have N new messages") is what shows when enrichment fails.

### 1c. Foreground presentation

- **Suppress the open conversation.** Today `presentationOptions` (`badge, sound, banner, list`) shows a banner even for the conversation that is open on screen. In `userNotificationCenter(_:willPresent:)`, return `[]` when `notification.request.content.threadIdentifier` equals the active conversation key, and keep the configured options otherwise.
- **Keep one delegate chain.** Capacitor's `NotificationRouter` owns the `UNUserNotificationCenter` delegate. Wrap or extend the push handler it routes to rather than replacing the delegate, so taps still reach `pushNotificationActionPerformed` and `NativePlatformBridge` stays the single tap owner.

### 1d. Badge

`aps.badge` is set by the system when present (v2 pushes and, for protocol-2 iPhones, v1 pushes too). The app also sets it from `GET /rora/main/push/badge`, on foreground and after a read; that is the laptop's JS. `null` from the server means leave the badge alone. Logout and account switch zero it through `clearNotificationState`.

## 2. Tests you can run before activation

- Your build against today's server: registration still `protocol: 1`, v1 pushes and cold and warm taps unchanged, no extension call.
- **The extension, unit-tested** with a fake `UNNotificationRequest` and a URL protocol stub: every row of the contract §4 table, including the 25 s budget and `unread: 0` → no sound.
- `notificationCapabilities` returns 1 when the keychain group or the extension is missing.

## 3. Phone tests after the owner activates (controlled accounts, `[8B test]` marker)

The iPhone rows of contract §10:
- first alert, then quiet updates (no sound, passive);
- `9+` text with the **real** number on the icon badge;
- the 10-minute re-alert;
- read on the iPhone (cleared now) and on the website (cleared at the next push or foreground);
- locked with previews hidden (generic) and unlocked (communication notification with picture);
- airplane mode during delivery (generic);
- logout (badge 0, nothing delivered after);
- account switch;
- cold and warm taps;
- open-thread suppression;
- a group with two senders.

An APNs acceptance proves nothing about display. Only the phone does.

## 4. Other changes that reach the iPhone

- **Own-send read credits.** The iOS app still credits its own sends twice: a no-op read about 0 s and about 1 s after each send, seen at 19:22, 19:27, 19:39 and 20:50Z. The laptop removed this in `740db7db` (shared JS). Taking the laptop's JS removes it. The server is also making no-op reads silent.
- **Doorbell coalescing and the profile path.** The laptop owns the consumer changes:
  - a single-flight thread reload;
  - no `pullUser` hop;
  - parallel `resolve` and `profile`;
  - no 24 interaction requests on a Verse-library profile.

  Pull them when they land, and measure on the iPhone with the same recorder as the laptop (request counts, open-to-image time).
- **The repeated 404 image** on a friend's profile card is a correct denial: an invite-only Verse's hero, which you may not read as a non-member. The server stops handing out that URL (server fix pending deploy).

## 5. Convergence and the build

- Match the laptop's app SHA, including the notification JS, and return any iOS-side change through the laptop. The laptop writes the convergence record naming the shared full SHA.
- I build the Android candidate only after that record exists.
- No App Store submission or TestFlight in this task.

## 6. What I need back

- Your SHA and the result of every §2 item.
- Whether the Apple portal needed the owner for App Groups or Communication Notifications.
- Any contract question, by section, so I revise r2 rather than letting iOS diverge.
