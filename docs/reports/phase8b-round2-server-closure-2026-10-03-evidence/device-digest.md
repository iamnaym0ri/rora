# R2 device digest: Android f3087c92 and iPhone 9987fb33 (candidate 9b7fec9c) against contract r4 (2026-10-03)

This is a read-only review. Nothing was built, run, pushed or changed in any repo.

**Refs.** A = `origin/android/phase8b-device-testing` f3087c92 (every app file cited is identical to app code 8d4c7aca). C = iOS installed candidate 9b7fec9c (native iOS unchanged at the tip). I = `origin/ios/phase-8b-device-testing` tip 9987fb33 (docs). M = `origin/main` d591b799 (contract r4 and server code).

**Paths.** `pf/` = rora-frontend/src/platform/; `fe/` = rora-frontend/src/; `and/` = rora-frontend/android/app/src/main/java/com/rorasocial/trial/; `ios/` = rora-frontend/ios/App/; `be/` = backend-logic/.

**Docs.** AP = docs/mobile/phase8b-android-to-server-notifications-2026-10-02.md (A). AR = docs/reports/mobile-phase-08b-android-device-testing.md (A). IP = docs/mobile/phase8b-imac-to-server-notifications-2026-10-02.md (I). IR = docs/reports/mobile-phase-08b-ios-parity-and-notifications-2026-10-02.md (I). RC = IR's `-evidence/receipt.json` (I). K = docs/mobile/phase8b-notification-contract-v2.md (M).

The shared JS cited is byte-identical at A and C, except `fe/axios.jsx` (the 440 hook A:228-232 is C:244-247) and `fe/pages/Components/protect.jsx` (C:58-59 adds an `online` listener that retries `/me`).

"Inferred" means read from code or library source, not seen on a device.

## A. What triggers clearNotificationState() and setNotificationCredential({credential:null})

**The mechanism is one observer.**
- `pf/pushReconciler.js` A:23-30: `reset()` calls `notifications.clear()` on EVERY `nativeSessionBoundary.reset()`. That is `pf/notificationBridge.js` A:64-72, which calls `RoraDevice.clearNotificationState`.
- `reset()` ignores the `{previousAccount, nextAccount}` that `pf/sessionBoundary.js` A:12-19 passes.
- Only `fe/Auth.jsx` resets the boundary: A:111-112 (`setAuthedUser` when the account id changes, including to null), A:288 (logout), A:313 (restriction).

| Event | Clears state? | Sets credential null? | Where |
| --- | --- | --- | --- |
| Explicit logout (menu or settings) | Yes, before `POST /logout`. Also when that POST fails (offline) | no | Auth A:286-297; callers `fe/main/MainShell.jsx` A:722, `fe/main/settings/SettingsPage.jsx` A:617 |
| Account switch | Yes. The boundary resets to the new id, then the native document is replaced | no | Auth A:110-124 |
| HTTP 440 from ANY axios call | Yes: `window.onSessionTimeout` → `setAuthedUser(null)` | no | axios A:228-232; Auth A:151-156 |
| On a warm `/me` (foreground, online, tap, settings): 401, 440, or code `unauthorized` / `not_authenticated` / `session_user_missing` | Yes | no | Auth A:58-68, A:300-304; `pf/NativePlatformBridge.jsx` A:174, A:212 |
| 401 on `/legal/consent-status` or `/legal/accept` | Yes | no | Auth A:336-339, A:360-363 |
| 403 restriction on `/me` (suspended, banned, eligibility, pending deletion, legal or birthday codes, unknown 403) | Yes, and the account stays the same | no | Auth A:310-316; `fe/main/contracts/accountState.js` A:141-146 |
| Settings → notifications off (detach) | Yes | no | `fe/main/settings/components/SettingsPush.jsx` A:103 → pushReconciler A:119-125 |
| **Cold start or any fresh sign-in (account null → id)** | **Yes (inferred)** | no | See the note below the table |
| Cold start with an already expired session (`/me` 401 in a fresh document) | **No**: the boundary's account is already null | no | Auth A:226 with A:111 |
| Account changes while a credential store is in flight | Yes, a second time | no | pushReconciler A:81-82 |
| Registration answers `protocol: 1`, has no `protocol`, or has `protocol: 2` without `display` | no | **Yes** | pushReconciler A:75-80; notificationBridge A:54-62 |
| Any other 401 (an API call other than `/me`) | No: there is no global 401 hook (axios handles 440 only) | no | axios A:228 |
| Network error, timeout, 5xx or 429 on `/me` | No: it counts as BACKEND_UNAVAILABLE and the account is kept | no | Auth A:216-224, A:305-309; accountState A:127-140 |
| Registration POST error, 401 included | No. The state becomes `failed` and any stored credential stays | no | pushReconciler A:86-87 |
| App goes to the background | No. Only `setActiveConversation(null)`, via document hidden | no | `pf/lifecycleRecovery.js` A:6-10, A:37; `fe/main/messages/MessagesSection.jsx` A:558, 1212-1213, 1249-1252 |

**Why the cold-start row is inferred.** The reconciler subscribes when its module loads (`fe/main.jsx` A:40 → NativePlatformBridge A:29 → `pf/pushController.js` A:51), before Auth A:209-210 signs in. The tests miss it because the harness resets the boundary to 'A' before it creates the reconciler (`pf/pushReconciler.test.mjs` A:42, A:49).

**The JS does not tell expiry from logout.**
- Expiry, logout, restriction and sign-in all take the same path. The only difference is on the server: the logout POST triggers a D3 detach, and an expiry does not.
- The tap journal's observer does tell them apart: it clears only when `previousAccount` is set or `nextAccount` is null (NativePlatformBridge A:198-200).
- The JS never sees server revocation. Only native code does, through `credential_revoked` (§C).
- Android calls expiry different "by design" (AP §6 item 4 l.149-151; AR l.887-889) and asks the server what should happen (AP §8 Q2 l.194-198).

**Consequences (inferred).**
- **Android cold start:** `clearAll` → `NotificationManagerCompat.cancelAll()` (`and/ConversationNotifications.java` A:178-184) removes every Rora notification, v1 included, on each launch. Registration then stores the credential again.
- **iOS cold start:** `removeAllDeliveredNotifications`, badge 0 and `INInteraction.deleteAll` (`ios/App/RoraNotifications.swift` C:58-70).
  - The badge is fetched again only on `appStateChange(active)` or after a read (notificationBridge A:121-123, A:98-108).
  - `@capacitor/app` 8.1.1 does not retain `appStateChange` (`ios/Sources/AppPlugin/AppPlugin.swift` 22-30), so the launch event is missed. Under protocol 1 the icon badge stays 0 until the next foreground or read.
- **Expiry detected while the app is warm, with v2 active:** the binding stays on the server but native holds no credential. Android posts nothing (ConversationNotifications A:97-99). iOS shows the generic text with the payload's badge and sound (NotificationPlan.swift C:87).
- **A failed logout (offline):** native state is cleared but the server never detaches. The next successful `/me` plus registration restores it.

## B. Registration

- **Request body.** `capabilities` is the native answer `{notifications: 1|2}`. It is left out when there is no native method, the method throws, or it returns anything else (notificationBridge A:23-31; pushReconciler A:66-71). This matches K §7 JS step 1.
- **How each platform decides `notificationCapabilities`.**
  - Android answers 2 when `RoraMessagingService` is the resolved MESSAGING_EVENT owner (Firebase's default is the only other) AND a Keystore AES-GCM round trip works (`and/RoraDevicePlugin.java` A:75-98; `and/NotificationCredentialStore.java` A:69-81).
  - iOS answers 2 when `PlugIns/RoraNotificationService.appex` exists AND a write, read and delete probe on the shared keychain group works. It also returns `extension` and `credentialStorage` (`ios/App/RoraNotifications.swift` C:13-26; `ios/RoraShared/RoraNotificationStore.swift` C:121-131).
  - On the devices both answer 2: A16 (AR l.917), iPhone (IR l.247).
- **`protocol` and `display`.** `display` is stripped from the attachment the module keeps, so `current()` never holds it. If `protocol == 2` and `display` is present, the credential is stored; otherwise it is dropped (pushReconciler A:75-80).
  - The store passes `credential`, `expiresAt || ''`, `apiOrigin()` (the origin of VITE_BACKEND_URL, `pf/nativeMedia.js` A:14-17), `detailsPath`, `avatarPath` and `attachmentTag` (notificationBridge A:34-45).
- **`conversationSecret`.** It lives in module memory only and is set only after native has accepted the store. It is set to null at the start of every store, on drop and on clear (notificationBridge A:35, 46, 55, 65). The key `g` is a WebCrypto HMAC, and the test asserts the contract's vector (`pf/conversationKey.js` A:24-31; `conversationKey.test.mjs` A:9).
- **Native validation (matters to the server).**
  - Android pins `apiOrigin` to exactly `https://api.rorasocial.com` (debug builds: loopback) and pins both paths exactly. It also requires the `rpd1.` pattern and a 16-64 hex tag (RoraDevicePlugin A:63-69, 115-120).
  - iOS accepts any https origin and any route-shaped path. It requires a 32-hex tag and an ISO-8601 `expiresAt` (RoraNotificationStore C:26-42), so a missing `expiresAt` is rejected.
  - A rejected store is swallowed silently (notificationBridge A:48-50). The server keeps the phone on protocol 2, Android then drops every v2 push, and iOS shows only generic notifications.
- **Cooldown and retry.**
  - Registration runs only when OS permission is already granted (A:45-49). A 60 s cooldown applies unless the request comes from settings (pushReconciler A:9, A:50-54, A:113-116). After 15 s the call returns `pending` (A:101).
  - Failures are not retried automatically. The next try comes from the next foreground or online resume, which runs only after `/me` returns a user (lifecycleRecovery A:11-29), or from a settings action.
  - A boundary reset sets the cooldown back to zero (A:24).
- **A 401 during registration** sets `failed` and clears or drops nothing (A:86-87). A 440 goes through the global hook: state is cleared and the app reloads to `/login`. A 403 `csrf_invalid` gets one retry with a fresh token (axios A:213-226).
- **Live answers from the deployed server.** A16 at 00:34:58Z sent `{notifications: 2}` and got 200 `protocol: 1` with no `display`; nothing was stored (AP l.169; AR l.931). iPhone at 00:48:16Z got the same (IP l.24; IR l.253; RC `deviceResults.registrationDeployedServer`).

## C. How each phone handles the display route's answers

### Android (`and/ConversationNotifications.java`, A)

It posts at once with no network: the cached identity for `g`, or the generic text (A:94-115). Then `ConversationEnrichJob` runs: an expedited JobScheduler job, one per `g`, not persisted and never retried (`and/ConversationEnrichJob.java` A:29-46, A:62-66). `Details.fetch` (A:550-595) feeds `settle` (A:215-241):

| Answer | What Android does |
| --- | --- |
| 200, `unread` ≥ 1 | Updates in place, quietly (onlyAlertOnce, silent state kept). Only if the notification is still showing and was not cleared or opened meanwhile. Caches the identity (A:233-240, 275-276) |
| 200, `unread: 0` | Cancels tag `g` (A:564, 232) |
| 404 | Cancels (A:556, 232) |
| 401 `credential_revoked` | Deletes the credential and the identity cache, and cancels that `g` (A:557-558, 218-222). Other conversations go at the next reconcile (A:152) |
| 401 `credential_invalid` / `credential_expired` | Leaves the at-once post as it is: generic, or the cached name and picture (A:558, 225) |
| 429, 503, other, timeout, offline, malformed | Leaves it as it is (A:561, 567, 591-593, 225) |
| No stored credential, or another account's tag | Posts nothing and sends no request (A:97-99) |

The avatar read is capped at 2 MB while it streams, inside the shared 4 s (A:576-589, A:622-633).

**Android sends WebView cookies on the display route (inferred; matters to the server).**
- **The client side.** The requests are plain `HttpURLConnection` calls with the bearer and no cookie control (A:603-620).
  - Capacitor 8.5.2's `CapacitorCookies.load()` always calls `CookieHandler.setDefault(...)`, even with `CapacitorCookies: {enabled: false}`. Our config: `rora-frontend/capacitor.config.ts` A:24. Capacitor source: `CapacitorCookies.java` 22-27 and `CapacitorCookieManager.get()` / `put()`; `Bridge.java` 661 always registers the plugin.
  - Android's `HttpURLConnection` honours that VM-wide CookieHandler, and the services run in the app's own process (no `android:process`; AndroidManifest.xml A:17-32).
- **The effect.** Whenever the bridge has been created in the process, display and avatar GETs carry the WebView's `api.rorasocial.com` cookies. That is always true for `reconcileNotifications`, which runs in the foreground.
  - The cookies sent are `connect.sid` and `XSRF-TOKEN`, not `rora_push_install` (its path is `/rora/main/logout`). Any `Set-Cookie` in the response is written back into the WebView's jar.
  - The fixture's "never a cookie" (AP l.88; AR l.932) came from a loopback origin that holds no cookies, so it says nothing about production.
- **The server side (M).** The display routes (`be/roraArch/mainController.js` 1278-1279, mounted through `be/routes.js` 29 at `be/server.js` 515) sit behind the global session middleware (`be/server.js` 229-236 with `rolling: true`; 464-476) and `sessionTimeout`. `sessionTimeout` writes `lastActivity` on every request with a session (`be/middlewares/sessionTimeout.js` 33-50).
  - Each cookie-bearing display GET therefore saves the whole session blob again. That risks lost updates, for example alongside the foreground's `/me`, the registration and up to 8 parallel reconcile GETs.
  - Background enrichment also keeps the web session alive.
- **Options:** the server skips the session middleware for `/rora/main/push/display*`, and/or Android bypasses the default CookieHandler.

### iOS Notification Service Extension (`ios/RoraNotificationService/NotificationService.swift` C and `NotificationPlan.swift` C)

| Case | What the NSE does |
| --- | --- |
| No credential (signed out, or before first unlock) | Generic. The payload's badge is applied and the sound is kept as sent (Plan 85-87) |
| `a` differs from the stored tag | Generic with `content.badge = nil`: the badge is left as it is, not set to 0. The sound is kept as sent (Plan 88-91; Service 80-85) |
| Credential expired locally | Generic (Plan 92-93) |
| 200, `unread` ≥ 1 | Communication notification (see below) (Service 117-161) |
| 200, `unread: 0` | Generic with `sound = nil`. Badge = `details.badge` when known, otherwise the payload's `b` stays (Service 102-108) |
| 401 `credential_revoked` | Deletes the keychain item. Generic with the payload's badge and sound (Service 109-111; Plan 121) |
| 401 invalid or expired, 404, 429, 503, other, no answer | Generic with the payload's badge and sound (Plan 110-125) |
| Out of time (25 s budget) | Generic (Service 59-66; Plan 67) |

- **The communication notification (`unread` ≥ 1).** An `INSendMessageIntent` is donated, then `content.updating(from:)` is applied. Title and body come from `text.*`; badge = `details.badge` when not null; category `rora.conversation`. The `thread-id`, interruption level and a missing sound are kept as sent.
  - Picture (Plan 143-149): for a DM, fetched within 4 s, image types only, at most 2 MB (checked after the download), downsampled to 256 px, never stored. A 204 or a failure shows the bundled RoraIcon; a group has no picture.
- **Badge removed?** Only for the wrong tag, and only by not applying it (nil, not 0). **Sound removed?** Only for `unread: 0`.
- **Attachments?** Never: there is no `UNNotificationAttachment`, and the picture travels in the `INPerson`.
- **Text?** Always the payload's own "Rora / You have N new messages", never rewritten. A wrong-tag notification still shows the other account's N and plays the `s:1` sound.
- **Category and placeholder.** Every v2 outcome sets `categoryIdentifier = rora.conversation` (Service 82, 134). The category is registered at launch (`ios/App/AppDelegate.swift` C:17). Its `hiddenPreviewsBodyPlaceholder` is "You have new messages", a plain string with no `%u`, with `options: []` (RoraNotifications.swift C:196-206). v1 keeps iOS's default.
- **App Group?** None (`git grep` for application-groups at C finds nothing).
  - The credential sits in the shared keychain group `$(AppIdentifierPrefix)$(RORA_APP_ID).notifications` with `AfterFirstUnlockThisDeviceOnly` (RoraNotificationStore C:63-77, 133-144). The extension's entitlements hold that keychain group only.
  - The communication entitlement is on the app target only, which stays unproven until a real v2 push. If `updating(from:)` fails, the code falls back to plain content (Service 154-161).
- **Requests:** an ephemeral URLSession with cookies off, no cache, the bearer, and Accept json/image (Service 171-197).
- **No second credential check after the fetch** (Android re-checks the stored tag, A:228-229). A logout during the NSE's run can still deliver the old account's enriched content and badge after the app has cleared (inferred, narrow window).
- **How far it is proven:** 53 fixtures on the decision table only. No real v2 push yet, and the simulator cannot run the NSE (IP l.26-32; IR l.234-241, 266-274).

## D. Android: reconcile, badge, open-thread suppression, stale-answer guards

- **`reconcileNotifications`.** JS calls it on each `appStateChange(active)`, Android only, with a 15 s cooldown (NativePlatformBridge A:254-259; notificationBridge A:110-131).
  - Native (ConversationNotifications A:140-175) takes each shown notification with id 2 and a 32-hex tag. It cancels it if there is no stored binding or the tag differs.
  - It asks for at most 8 in parallel threads within one 4 s budget (plus 1 s for the join), then settles each as in §C: read or 404 cancels, revoked clears, show updates quietly if still shown, generic leaves it.
  - r4 accepted this (K l.282). It costs one details GET per shown conversation per foreground, inside 60/min per installation.
- **`GET /push/badge`.** Android never calls it (notificationBridge A:123, A:136-137), and its `setBadgeCount` does nothing (RoraDevicePlugin A:175-178).
  - iOS calls it on foreground (15 s cooldown) and, forced, after each read. It applies only an integer ≥ 0; null or an error leaves the badge as it is (A:136-146).
- **Open-thread suppression.** JS decides what is on screen: Main mode, a thread selected, the document visible, the phone's thread open, and the thread loaded (MessagesSection A:1212-1214). It calls `setActiveConversation(g)`, and null on cleanup (A:1243-1253).
  - Android applies it only between resume and pause (RoraDevicePlugin A:167-173; ConversationNotifications A:200-202): when posting (A:101) and when settling (A:236).
  - On iOS, `willPresent` returns `[]` for the active `thread-id` (RoraNotifications C:182-189).
  - **Edge (inferred):** the effect does not run again when the secret arrives later. A conversation opened before the v2 registration finishes (for example from a cold tap) is neither suppressed nor cleared on read until it is opened again.
- **Stale-answer guards in the JS:**
  - the boundary generation;
  - every in-flight axios request is aborted on reset, and late responses are rejected (`pf/accountRequests.js` A:8-13, A:28-37). This also covers the badge GET;
  - the reconciler's `valid()` check before and after each await, plus a clear after a late store (pushReconciler A:36, A:63-83);
  - a re-check that the secret is still the same (notificationBridge A:80-81).
- **Stale-answer guards in Android native.** There is no numeric generation counter. Instead:
  - it re-reads the stored attachment tag after the network call (A:126-127, A:228-229);
  - `newestPosted` per `g` (A:78, 103, 129-130, 230-231) and `clearedAt` (A:81, 186-190, 235-236);
  - a notification that is gone is not brought back (A:238-239);
  - `clearAll` resets these maps (A:178-184).
  - **Caveat:** an expiry keeps the same tag (no detach), so the tag cannot tell before and after an expiry apart. The `shown()` check still prevents a re-post, but `Identity.save` (A:233) can re-create one cache entry for the same account.

## E. Explicit requests, questions and reported defects for the server

**Android packet (AP, A)**
1. **Attachments (§4g l.124-126).** The route `uploadChat.array("attachments", 4)` admits 4, but multer's `limits.files` is 3, giving 400 `too_many_files`. The ask: "Suggest aligning the route to 3". Clients keep to 3 × 12 MB. r4 deferred it; still Open in AR §7 l.1004.
2. **Optional (§5 l.132):** the realtime insert could carry `client_operation_id`, so a sender whose response was lost merges at once.
3. **Doorbells (§5 l.133).** The ask was a doorbell field "read by this seat", or not ringing the reader's own subscriptions. r4 declined; the echo is folded client-side (`pf/ownReadEcho.js`, 8d4c7aca). §8 l.170: "Your share is gone".
4. **Profile (§5 l.137; §8 l.173).** Resolve's own bucket is done; the parallel `/profile/:id` load is deferred on the client.
   - **Hero 404, resolved.** §8 l.171: "§3.4 profile 404 | Gone. The friend's profile: 14 requests, none failed". AR l.869-870: "the invite-only Verse hero 404 is gone".
5. **Installation state (§8 l.169).** "Please confirm installation [the A16's; prefix at l.169] is stored as protocol 2; its revision moved with that logout (D3)."
6. **D3 (§8 l.174).** The owner deferred the same-account D3 run; it is still pending.
7. **Media tickets (§8 Q1 l.189-193).** Tickets are issued on unrelated mutations: 19 polls for 2 tickets in the quiet minute after FT-3. The ask: "Could a ticket be issued only when the request's own work advanced the generation?" (also AR l.837, 958-960).
   - The client polls every 5 s, at most 5 min per ticket, with at most 20 queued and duplicates suppressed for 15 min (`fe/api/mediaDeliveryProgress.js` A:22, 38, 47-53).
8. **v2 after a session expiry (§8 Q2 l.194-198).** The native credential is cleared while the binding is kept. The ask: "Acceptable, or should the server stop sending…, or the phone keep the tag for a generic notification?" (AR l.961-962).
9. **Activation (§8 Q3 l.199-200).** The A16 is ready (`RORA_PUSH_V2_COHORT=28,30`; the owner's step).

**Android report open items (AR §7, A)**
- **l.998:** `/brand/default-avatar.png` keeps its URL with new bytes on the device branch, an integration concern once it reaches main.
- **l.1004, Open:** media tickets; v2 after an expiry; 4 versus 3 attachments; "push re-registration on every reconnect" (from `docs/mobile/phase8b-relay-laptop-to-server-2026-10-02.md` A l.82-83: "harmless (idempotent) but it is a write each time").
- **l.1000:** the D3 gap for two installations of one account.

**iMac packet (IP, I)**
10. **§3.1 (l.64-68):** confirm the hidden-preview wording "You have new messages", or say to use iOS's default.
11. **§3.2 (l.69-76):** mark the App Group optional, or drop it.
12. **§3.3 (l.77-80):** for v1, "same DM open → no banner" (n6): is it the server's read-state suppression? Please confirm, so it stays true for v1.
13. **§3.4 (l.81-83):** the badge route answered 404 before the deploy; it answers 200 since ff126043 (IP l.24).
14. **§3.5 (l.84-89):** media tickets. The read POST of a DM open got one; it was polled 16 times over about 80 s, 11 of the 18 requests in an idle DM minute. The ask: "Consider scoping tickets to writes that change media themselves" (IR l.280-285; RC `measurements.idleDm60s`).
15. **§3.6 (l.90-94):** one own send made 2 full loads from two rings 1.94 s apart at 00:49:48Z. The ask: "If your logs show which read mark moved at about 00:49:50Z, that settles it."
16. **§3.7 (l.95-97):** a wrong-account push is shown generic without the badge. Dropping it instead needs the filtering entitlement (an owner option).
17. **§4A (l.101-121):** after activation, per-window delivery rows for the iPhone's installation: `s`, `n`, `b`, superseded or sent, and the APNs result.
18. **§4B (l.123-131):** optional, before activation: one hand-built v2 APNs push (`mutable-content: 1`, `r.v "2"`, the current `a`, an [8B test] thread's `e` and `g`, `n "1"`, `s "1"`). Tell the iMac the UTC window first.
19. **§5a (l.133-141):** confirm that only the iPhone's installation was detached when it signed out (about 23:55Z–00:25Z).
20. **§5 (l.143-151); IR §9 (l.375-380):** the same-account D3 run is on the owner's checklist; the owner sends the UTC times.

**Reported to Android, client-side only.** IR l.292: a profile opened from the DM header still calls `pullUser`. IR l.158: the attachment note stays after the files are removed.

Neither team raised profile rate limits beyond the resolve bucket, or registration volume beyond the reconnect note.

## F. Where the clients differ from contract r4 (K at M)

| # | Contract | Client | Explained? |
| --- | --- | --- | --- |
| 1 | `clearNotificationState` runs "on logout and on every account change" (K l.278, l.290) | Runs on every boundary reset. That adds warm expiry, a 403 restriction, the settings detach, a failed logout and (inferred) every cold start or sign-in (§A) | Only expiry is discussed (AP l.194-198) |
| 2 | Android: 401 invalid or expired, 429, 503, timeout → "Generic" (K l.120-123) | Keeps the at-once post, which may be the cached name and picture | Through r3 §7.1's cached identity (AP §3 l.46-57). Not compared with the §4 table |
| 3 | Display route: "No cookie" (K l.111) | Android requests inherit WebView cookies while the bridge is alive (inferred, §C) | No. The fixture could not show it |
| 4 | `apiOrigin` = `axios.defaults.baseURL`, and the paths come from `display` (K l.277, l.91) | Android pins the origin and the paths. iOS requires an ISO `expiresAt` and a 32-hex tag. A rejected store fails silently (§B) | Android notes that a bad origin is rejected (AP l.85). The consequences are not discussed |
| 5 | iOS NSE uses "App Group + keychain access group" (K l.321) | Keychain group only | Yes; asks to relax it (IP §3.2) |
| 6 | iOS hidden-preview placeholder = the generic `lock` text (K l.328) | Static category placeholder "You have new messages" | Yes; asks to confirm (IP §3.1) |
| 7 | Old-tag pushes are "dropped natively" (K l.362) | iOS shows them generic without the badge; sound and N are kept | Yes (IP §3.7) |
| 8 | iOS on revoked: "Delete it; generic" (K l.122). Logout drops the old count (K l.29) | Generic keeps the payload's badge and sound, and there is no re-check after the fetch | Partly. A badge appearing after logout is not discussed |
| 9 | Clients cap the avatar read at 2 MB (K l.160) | iOS checks the size after the full download (Android caps while streaming) | No |
| 10 | r4 accepted Android's JobScheduler job, the iOS-only badge call, `reconcileNotifications`, activity-bound suppression, the secret in memory and the `setSilent` group (K l.486-493) | Built as accepted | Accepted in r4 |
| 11 | The JS foreground listener takes v1 and v2 (K l.295) | Built that way (pushReconciler A:94-97). The comment in `and/RoraMessagingService.java` A:15 still says "the JS listeners ignore v2" | A stale comment only |
| 12 | Badge after a read or on foreground (K l.300, l.359) | The iOS badge is set to 0 at cold start and not fetched again until the next foreground or read (inferred, §A) | No |

**Versions and proof level.** iOS was built against r3; r4's iOS lines are unchanged (IP l.15; IR l.29). Android was built against r4 (AR l.789, 919-921). On both phones, v2 is proven only against local fixtures, and live negotiation answers protocol 1 while the cohort is unset.
