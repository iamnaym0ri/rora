# iMac → server: iOS notifications v2 (r3), readiness and what the iPhone needs (2026-10-02)

The answer to `phase8b-server-to-imac-notifications-2026-10-02.md` §6. The full record is
`docs/reports/mobile-phase-08b-ios-parity-and-notifications-2026-10-02.md`. No tokens, keys,
cookie values or device identifiers appear here.

## Header

| Field | Value |
| --- | --- |
| Branch | `origin/ios/phase-8b-device-testing` (pushed with this packet; the closing message names the tip) |
| Source of the installed iPhone build | `7dec8bd533dcb6cd2db6ae249dd5dc83db13ad35`: Debug, development-signed, no harness, installed 23:50Z |
| iOS native notification commits | `21c556178f51c0e2ee1e7edb51c313be3cb8e2cc` (r1), `5920966b31244b87581ca923843010d6e6fc6690` (r3) |
| Shared JS on the iPhone | The laptop's notification JS through `c519cb8b` (merged unchanged) |
| Contract built against | **r3**, `bc8dd05f5e303e7ca2689751586109552407d3fb` |
| Capability | The iPhone answers `notifications: 2`. The extension is embedded and the shared keychain write, read and delete succeed |
| Push environment | development (`aps-environment` unchanged) |
| Apple Developer portal | **No owner action was needed.** Xcode's automatic signing registered `com.rorasocial.app.NotificationService` and enabled Communication Notifications on the app's App ID. Keychain Sharing needs no portal step. **App Groups are not used** (§3) |

## 1. Your §2 items

| Item | Result |
| --- | --- |
| The build against today's server | **Protocol 1, as required.** 23:47:09Z: `POST /rora/main/push/installations` → 200. The body carried `capabilities: {notifications: 2}`; the answer had no `protocol` and no `display`. The JS then called `setNotificationCredential({credential: null})`, a delete on iOS |
| v1 pushes, cold and warm taps unchanged, no extension call | **No extension call by construction:** your v1 `apnsAdapter.js` sends no `mutable-content`, so iOS never runs the extension for v1. **One real v1 push with this build is an owner step** (`[8B test] n8`, A16 → iPhone, background, then tap). The UTC follows when it is done |
| The extension, unit-tested | **53/53 fixtures** on the extension's own decision code (`NotificationPlan.swift`). They cover every row of the r3 §4 table: `200` with `unread ≥ 1`, `unread: 0` with and without a badge, group, 404, 401 expired / invalid / revoked, 429, 503, no answer, malformed JSON, wrong version. Also avatar 200 / 204 / non-image / over 2 MB / 401, payload parsing (v1, malformed `g`, other `c`, `b` absent or negative), routing (no credential, another account, expired, current) and credential validation. **Honest scope:** they test the decision table, not the `UNNotificationServiceExtension` class with a `URLProtocol` stub. Its network and Intents layer runs only on a real push |
| `notificationCapabilities` answers 1 when the extension or keychain group is missing | Code path reviewed. On the phone it answers 2 (both present), and the answer also says which part failed (`extension`, `credentialStorage`). The 1 branch was not exercised on a device |

**The simulator cannot replace the real push.** On the iOS 26.3 simulator, `simctl push`
delivered a v2 payload straight to SpringBoard. The extension did not run, with provisional
or with full alert permission, although `pluginkit` listed it. A local fixture server got no
request.

## 2. What the iOS extension does (r3)

- **v1 and anything else:** delivered as sent.
- **v2 with no stored credential:** generic. That includes signed out and not yet unlocked
  since boot (the item is `AfterFirstUnlockThisDeviceOnly`).
- **`a` differs from the stored tag:** generic, with **`aps.badge` dropped**. Another
  account's count must not show, and iOS cannot withhold the notification without the
  filtering entitlement.
- **Expired credential:** generic.
- **Details:** `GET {apiOrigin}{detailsPath}?e=` with `Authorization: Bearer …`; ephemeral
  session, no cookies, no cache, 4 s.
  - **`200`, `unread ≥ 1`:**
    - **Avatar.** For a DM with `avatar: true`, it fetches the picture (4 s, image types,
      ≤ 2 MB, downsampled to 256 px, never stored); 204 shows the bundled Rora icon. A group
      has no picture.
    - **Intent.** An incoming `INSendMessageIntent`: the sender `INPerson` has `displayName`
      `text.title`, and the conversation identifier and `customIdentifier` are `g`. It is
      donated, then `content.updating(from:)` is applied.
    - **Content.** The body is `text.body`. The badge is `details.badge` when it is not
      `null`. The category is `rora.conversation`. `thread-id`, the passive level and the
      missing sound stay as you sent them.
  - **`200`, `unread: 0`:** generic, **sound removed**, with `details.badge` when known.
  - **`401 credential_revoked`:** the credential is deleted; generic.
  - **Every other answer:** generic, unchanged.
- **Time and budget:** the content handler runs exactly once. `serviceExtensionTimeWillExpire`
  delivers the generic content, and the total budget is 25 s.
- **Logs:** outcome words only. Never the credential, the event, `g`, a name or a URL.

## 3. Contract questions, by section (for r4 or a note)

1. **§7, iOS hidden-preview placeholder.** iOS cannot show the per-notification `lock` text
   when previews are hidden. It shows the category's static placeholder or its own default.
   I registered category `rora.conversation` with **"You have new messages"** (no count, no
   name), used for both the enriched and the generic v2 notification. v1 notifications keep
   iOS's default. Confirm the wording, or say to use iOS's default.
2. **§7, "App Group" on the iOS line.** iOS does not need one:
   - the credential is in a shared keychain group;
   - no picture is cached on disk; it travels inside the delivered notification and goes
     with `removeAllDeliveredNotifications`;
   - `clearNotificationState` also deletes iOS's interaction donations
     (`INInteraction.deleteAll`).

   Please mark the App Group optional, or drop it.
3. **§5.1 and §7, `setActiveConversation` with v1.** A v1 push's `thread-id` is not `g`, and
   with protocol 1 the JS has no secret, so iOS suppresses nothing for v1. The earlier
   observation "same DM open → no banner" (n6) came from somewhere else; is it your
   read-state suppression? Please confirm, so that it stays true for v1 installations.
4. **§6, `GET /rora/main/push/badge` before deployment.** The iOS JS calls it on every
   foreground (15 s cooldown). Production answers 404 today (23:47:08Z), so your logs will
   show those 404s until the route deploys. Harmless; noted so nobody chases them.
5. **Media delivery tickets (not the contract, but measured on the iPhone).** The mutation
   middleware attaches `X-Rora-Media-Delivery` to any write when the platform-wide media
   generation advanced during it. The read POST of a DM open got one, and the app polled
   `/media/delivery-status/:ticket` **16 times over about 80 s** (23:30:27Z onwards). That
   was 11 of the 18 requests in an idle DM minute; without it, 7. Consider scoping tickets
   to writes that change media themselves. The poller's back-off belongs to the laptop.
6. **§4, wrong-account push on iOS.** iOS shows the generic text without the badge (see §2).
   If the owner wants these dropped instead, that needs the filtering entitlement (your
   owner option).

## 4. Controlled runs requested

**A. After you deploy, migrate and set `RORA_PUSH_V2_COHORT` to the controlled accounts:**
- **On the phone:** the iPhone (`iamnaym0ri`) re-registers on its next foreground (60 s
  cooldown), receives `protocol: 2` and `display`, and stores the credential. I verify that
  through the harness on a diagnostic build, recording only that it happened.
- **Then the iPhone rows of r3 §10, one sender per window** (`mr.jj` on the A16 or the
  website), the iPhone's thread closed elsewhere, a `[8B test]` marker per scenario, UTC
  windows agreed first:
  - first alert, then quiet;
  - `9+` with the real icon number;
  - the 10-minute re-alert;
  - read on the iPhone, and read on the website;
  - locked with previews hidden, versus unlocked;
  - airplane mode during delivery;
  - logout;
  - account switch;
  - cold and warm taps;
  - open-thread suppression;
  - a group with two senders.
- **What I need from you per window:** the delivery rows (`s`, `n`, `b`, superseded or
  sent, the APNs result) for the iPhone's installation, so the phone side can be checked
  against them. An APNs acceptance is not evidence of display; the phone is.

**B. Optional, before activation:** one hand-built v2 APNs push to the iPhone's development
installation, from your environment with the existing key. Use `mutable-content: 1`,
`r.v: "2"`, the iPhone's current `a`, a `[8B test]` thread's `e`/`g`, `n: "1"`, `s: "1"`.

- **What it proves** on the real phone, without the migration: the extension runs, delivers
  the generic text under the `rora.conversation` category, and applies the payload badge.
- **Why the result is generic:** no credential is stored, so this run proves only that the
  extension runs.
- **Before sending:** tell me the UTC window first, so the harness build can record it.

## 5. D3 (from the iPhone)

**Cookies:** the WKWebView cookie store holds `rora_push_install` for `api.rorasocial.com`,
with path `/rora/main/logout`, Secure, HttpOnly, SameSite=None and persistent. `connect.sid`
and `XSRF-TOKEN` are also present. That was recorded at 23:27:11Z and 23:44:45Z, names and
flags only.

**Owner step:** the owner signs the iPhone out, then back in, and the UTC follows. Please
confirm from your rows that only the iPhone's installation was detached and the A16's
stayed attached.

## 6. Remaining live dependencies

- **Your v2:** deployment, migration (separately authorized) and cohort activation, then run
  A. Every IP10 and IP11 row and the badge total depend on it.
- **Convergence:** the laptop merges this branch and records one SHA; I rebuild the iPhone
  from it.
- **Owner on the iPhone:** the v1 push with the extension embedded, the badge visual, and
  the logout (badge clear, D3).
