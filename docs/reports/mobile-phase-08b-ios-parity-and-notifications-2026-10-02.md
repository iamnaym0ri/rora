# Phase 8B: iPhone parity with batch 9, and conversation notifications on iOS (2026-10-02)

The iMac session's report for the unified catch-up brief
(`Rora-Phase-8B-iMac-Unified-Catch-Up-and-Testing-Brief-2026-10-02`). It continues
`mobile-phase-08b-iphone-device-testing.md`, which stays the record of the earlier rounds.

**What this is:** a parity checkpoint, plus the iOS native half of notification contract v2
(r3). It is **not** the converged candidate: Android has not merged this branch yet, and the
server side of v2 is not deployed. Machine-readable evidence:
`mobile-phase-08b-ios-parity-and-notifications-2026-10-02-evidence/receipt.json`.

## Packet header

| Field | Value |
| --- | --- |
| Machine | Borrowed iMac: Xcode 26.3, `xcrun devicectl` 506.7. Owner's iPhone 11 (iOS 27.0) over USB, Developer Mode |
| Branch | `ios/phase-8b-device-testing` |
| Source of the installed candidate | `7dec8bd533dcb6cd2db6ae249dd5dc83db13ad35`. The docs commit that adds this report comes after it; the closing message names the final branch SHA |
| Last app-code commit (`rora-frontend/src`) | `852a14a8d15685f36dac0605f730ec677b2138e6`, the merge bringing Android `ecb248b8`. The last iMac-authored app change is `2a756c2dfe322f7a3c016505cc0cdd3fd1ea25d2` |
| Last native iOS commit | `5920966b31244b87581ca923843010d6e6fc6690` |
| Backend code | Only what Android's merges carry (main through `b0013b3e`, `server/phase8b-build-hygiene`). The iMac changed no backend file |
| Android tip contained | `c519cb8b18229a3c2ceddf645dabcda195ab25cc`: 0 commits behind; 14 ahead at `7dec8bd5` (iMac commits and merges), plus this report's docs commit |
| Remote iOS branch before this pass | `512f88a738153a3bcea7e7cffb6e8423c276b057` |
| Contract | v2 **r3**, `origin/server/phase8b-notifications-v2` at `bc8dd05f5e303e7ca2689751586109552407d3fb` |
| Capability | The iOS native side answers `notifications: 2`. The shared JS sends it. Today's server answers without `protocol`, which means protocol 1, so nothing v2 is active |
| Backend observed | Not read directly. Registration answers have no `protocol` or `display` (v2 not deployed). `GET /rora/main/push/badge` answers 404 (not deployed). The D3 `rora_push_install` cookie is present (hardening deployed) |
| Push environment | `aps-environment` development (unchanged) |

## 1. Summary

**Works now, on the iPhone, from this branch:**
- **Android's shared UX through batch 9 and its follow-through.** That covers app code `b6a3fa75`, `3f5234d4`, `d3fd3097`, `af609116` and `0f69608b`, plus the notification JS in `1ff3fa94`.
- **Two shared defects found on the iPhone and fixed:**
  - a message's menu now opens upward near the bottom of a chat;
  - the latest message now stays in view when the keyboard opens.
- **The iOS native half of notification contract v2 (r3):**
  - a Notification Service Extension that renders a communication notification from the display details;
  - the shared keychain store for the display credential;
  - the six pinned RoraDevice methods;
  - foreground suppression of the open conversation;
  - the badge adapter.

  Signed, installed and checked on the phone, except a real v2 delivery, which needs the server.

**Not proven yet:**
- **A real v2 push through the extension.** The server code is not deployed, migrated or activated, and `simctl push` cannot run an extension (§5.6).
- **The owner-present items in §9.**

## 2. Source and integration

Starting point: the local branch at `02169086` (ahead of the remote `512f88a7` by the
earlier rounds' commits). All of that work is preserved and nothing was rebased or reset.

| Commit | Purpose | Scope |
| --- | --- | --- |
| `b1abb978` | The iOS launch screen is the start screen (earlier round) | iOS native, generator scripts |
| `9d23da6a` | A thread's doorbell is reread at most once every 2 s (earlier round) | shared JS |
| `5188fbbe` | Merge of Android `9928270e` | merge |
| `8c9ddc53` | No "server timed out" notice for a request the background cut off; `axios.jsx` binding re-recorded | shared JS, legal binding |
| `2dafbeb2` | Merge of Android `014644fd` | merge |
| `02169086` | Earlier round's report, receipt and packet | docs |
| `5fca0c93` | Merge of Android `8269151e` (app code `b6a3fa75`, batch 9). Conflict only in `release.json` (the `axios.jsx` binding), recomputed; 306 bindings pass | merge |
| `1ae72ceb` | **A message's menu opens upward when it would not fit below** (§4, M1) | shared JS (`ThreadMessageActions.jsx`) |
| `2a756c2d` | **The latest message stays in view when the keyboard opens** (§4, K1) | shared JS (`useMessageScroll.js`) |
| `96a8c190` | Merge of Android `d3fd3097` (DM retries cannot duplicate; refusals stop; rereads coalesce; 3-file cap; offline failures say so). Clean | merge |
| `21c55617` | **iOS conversation notifications, contract r1** (§5) | iOS native, generator scripts, tests |
| `852a14a8` | Merge of Android `ecb248b8` (Android renderer; shared notification JS for r2/r3; profile and doorbell performance). Clean | merge |
| `5920966b` | **iOS side brought to contract r3** (§5) | iOS native, tests |
| `7dec8bd5` | Merge of Android `c519cb8b` (Android expedited enrichment; main media edge-cache work; build hygiene). Clean; `release.json` took both sides | merge |

**Legal:** the only re-recorded binding from the iMac is `rora-frontend/src/axios.jsx`
(`8c9ddc53`, then recomputed in `5fca0c93`). No legal or disclosure text changed. The guard
passes with 306 bindings at `7dec8bd5`.

**Checks at `7dec8bd5`:**
- `test:mobile` 110/110, including the Swift fixtures on this Mac;
- `test:account-state` 41/41;
- legal guard OK;
- `brandAssets.mjs --check` pass;
- ESLint: no new problems (the pre-existing `ProfileSection.jsx` warning);
- `build:mobile`: Command Panel contract 18/18 and freeze 9526/9526.

## 3. Builds on the phone

All builds below are Debug with Apple Development signing (team `9W8CN9V8NR`), bundle
`com.rorasocial.app` 1.0.0 (1), `RoraWebViewHost` `app.rorasocial.com`, installed in place
with app data kept.

The test builds carried the iMac's debug-only harness, which is never committed. It adds a
file log, a command mailbox reached through `devicectl` file copy, and a cookie probe that
logs names and flags only. The harness copy lives outside the repository, and every build
script restores the clean `SceneDelegate.swift` afterwards.

**Final candidate, now on the phone:**

| Field | Value |
| --- | --- |
| Source | `7dec8bd533dcb6cd2db6ae249dd5dc83db13ad35`, tree clean, **no harness** |
| Installed | 2026-10-02 18:50 CDT (23:50Z) |
| App binary sha256 | `507dae9d0072a1421f72feb6febfc7302de2d3f6dc119dc8ae55d7987ebd17df` |
| `App.debug.dylib` sha256 | `92f4a5db4bbdea9b3e781565c6ac2e35dd5d036467a401664404afc8c9921608` |
| Extension binary sha256 | `8fc35ac3d048f066fa984d4ac08d8308e3549e4c551dd4e7941cf2928b351790` |
| Extension `.debug.dylib` sha256 | `c447fedd1b65bad1a2516789c949bae3a3c9c8f8285315c5dc82f90615cba7d5` |
| `public/index.html` sha256 | `b67da6bf5a1a7b94f1a1851c08fdcc7591450d4e54420bd83abc81ded0832464` |
| Web bundle manifest | `415c38c57303e1017ef96bfe1e39e6a0ce24ae96e390dd5e4b154a33867bd169` (159 files) |
| App entitlements | `aps-environment` development; associated domains `app.rorasocial.com`, `rorasocial.com`; `com.apple.developer.usernotifications.communication`; keychain groups `<team>.com.rorasocial.app`, `<team>.com.rorasocial.app.notifications` |
| Extension entitlements | Keychain group `<team>.com.rorasocial.app.notifications` |
| Extension | `com.rorasocial.app.NotificationService` 1.0.0 (1), embedded in `PlugIns/` |
| Harness strings in the binaries | 0. One `rora-cmd` match in the web bundle is the product's `rora-cmd-launcher` CSS class |

**Release archive (IP17 inspection only; never exported or uploaded):**
- `xcodebuild archive`, Release, from the same source, development-signed;
- the same entitlements on both targets;
- the extension embedded; no debug dylibs;
- the same web bundle manifest;
- `PrivacyInfo.xcprivacy` and the extension's `RoraIcon.png` present;
- 0 harness strings.

Signing a distribution build, the archive's privacy report, and TestFlight are out of scope
for this task.

## 4. Batch 9 parity on the iPhone (IP02, IP03, IP04)

All of these were driven on the phone through the harness, read back from measured geometry,
and checked against screenshots. Each is an **automated observation on the real phone**, not
an owner's physical or subjective pass. Times are UTC on 2026-10-02.

| Area | Result | Source / UTC |
| --- | --- | --- |
| Feed top bar | "Rora.JoinedFeed" whole (212 px), clear of Search, Friends, inbox and menu; no web toaster | `5fca0c93` / 22:2x |
| DM layout | Opens at the latest message (0 px from the bottom). The top bar steps aside (`translateY` −105). The chat header sits at y 48, just under the notch. Composer 801–896 | `5fca0c93` / 22:2x |
| Jump button | Scrolled up, "Jump to the latest message" brings the list back to 0 | `5fca0c93` / 22:2x |
| Message menu | Tap selects; the small vertical "…" (24×24) opens Reply / Forward / Copy text / Edit / Unsend (own) or Report (theirs) | `5fca0c93` / 22:3x |
| **M1, menu near the bottom** | **Defect**: the last message's menu opened downward at y 710–919, under the composer (list ends at 801); only "Reply" showed. The `data-drop="up"` rule had existed since `3f63e076`, but nothing set it. **Fixed in `1ae72ceb`**: last message → menu 589–759, inside the list (112–801); a top message still opens downward (171–341) | `1ae72ceb` / 22:42 |
| Swipe left to reply | Arms "Replying to …"; Cancel clears it and nothing is sent | `1ae72ceb` / 22:42:51 |
| Swipe right to go back | From the edge: list view, and the top bar's transform returns to none | `1ae72ceb` / 22:43:04 |
| Copy and inline notices | Without a gesture, WebKit refused the clipboard. "Could not copy that." showed at the message in red, with no floating toast (22:43:38). With a gesture: "Copied" with a check at the message (22:44:24). **A physical tap is still an owner item** | `1ae72ceb` |
| **K1, keyboard** | **Defect**: with the keyboard up, the list shrank from 689 to 300 px. Its scroll position stayed, 389 px short of the bottom, so the newest messages were hidden, with no jump button. **Fixed in `2a756c2d`**: keyboard up at the bottom → 0 px from the bottom; chat header at 48; composer 412–481, right above the keyboard (visible area 415 + 481) | `2a756c2d` / 22:50:13 |
| Keyboard, other cases | Keyboard closed → 0, list 689. Scrolled 600 px up, then keyboard up → same position, jump button shown; jump → 0 | `2a756c2d` / 22:50:35–40 |
| Preview Verse | 134×36 button inside its card. The label is whole (132 of 132 px). The height is under Apple's 44 pt guideline but tappable | `21c55617` / 23:28:12 |
| Verses ↔ Saved | A −40 px drag settles back; a −240 px swipe switches to Saved | `21c55617` / 23:28:59 |
| Saved post card | Long-text post: the card fits, actions on screen, the caption appears once. Tall picture (731×1300): shown whole (`contain`) in the card at y 76–667, actions at 758–835, clear of the notch and the home indicator | `21c55617` / 23:29:29–52 |

**Not re-run, unchanged since the owner passed them earlier:**
- Overview rail and panel;
- sheets;
- the dock;
- Feed comments and images.

No commit since then touches them.

**Owner items:** login at the iPhone's height (needs a sign-out), the offline notice and send
states (airplane mode), and the physical copy tap. All are in §9.

## 5. iOS conversation notifications (contract v2 r3)

### 5.1 What was built

**Notification Service Extension** `RoraNotificationService` (`<app id>.NotificationService`,
iOS 15+, embedded in the app):
- **v1 pushes** (and anything else that is not a v2 conversation push) pass through untouched.
- **Missing credential or another account's push.** For `r.v == "2"`, the extension reads the
  credential from the shared keychain. With no credential, it delivers the generic text. When
  `a` differs from the stored tag (another account's push), it delivers the generic text and
  drops the badge.
- **Expired credential:** generic.
- **Details.** Otherwise it calls `GET {apiOrigin}{detailsPath}?e=` with the bearer: no
  cookie, no cache, an ephemeral session, 4 s. Then:
  - **`200`, `unread ≥ 1`.** It fetches the avatar: 4 s, image types only, ≤ 2 MB,
    downsampled to 256 px with ImageIO, never written to disk. Then it builds an incoming
    `INSendMessageIntent`, donates it, and calls `content.updating(from:)`. The title and
    body are the server's (`text.title`, `text.body`); the badge is the server's when known;
    the category is `rora.conversation`; `thread-id`, passive level and missing sound stay
    as sent. A group shows as the conversation itself, with no sender picture. A DM without
    a picture (204) shows the Rora icon.
  - **`200`, `unread: 0`:** generic **without sound**, with the newer badge when known.
  - **`401 credential_revoked`:** the stored credential is deleted; generic.
  - **Every other failure:** generic. That covers `401` expired or invalid, `404`, `429`,
    `503`, timeouts and offline.
- **Completion:** the content handler runs exactly once. On
  `serviceExtensionTimeWillExpire`, the extension delivers the generic content. Logs carry
  outcomes only.

**Credential store** (`RoraShared/RoraNotificationStore.swift`, compiled into both targets):
- one keychain item in `<team>.<app id>.notifications`;
- `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`;
- validated before storing: an `rpd1.` bearer, an https origin with nothing after the host,
  the fixed route shapes, and a 32-hex tag.

**RoraDevice methods** (`App/RoraNotifications.swift`; all check the trusted bundled
document):

| Method | iOS behaviour |
| --- | --- |
| `notificationCapabilities()` | Answers 2 only when the extension is embedded **and** a keychain write, read and delete in the shared group succeeds. Also reports which of the two failed |
| `setNotificationCredential(...)` | Validated, then stored. `{credential: null}` deletes |
| `clearNotificationState()` | Removes the credential, delivered notifications, badge (0), donated interactions (`INInteraction.deleteAll`) and the active conversation |
| `setBadgeCount({count})` | iOS 16 `setBadgeCount`, else `applicationIconBadgeNumber`. Reports the badge setting |
| `clearConversationNotifications({groupKey})` | Removes the delivered notifications whose `threadIdentifier` equals `groupKey` |
| `setActiveConversation({groupKey})` | `RoraForegroundPresentation` wraps the push plugin's handler; Capacitor's `NotificationRouter` stays the delegate. Every push still reaches the plugin and the page; only presentation is withheld (`[]`) for the open conversation. Taps pass through, and `NativePlatformBridge` remains the single tap owner |

**Hidden previews:**
- The category `rora.conversation` has the placeholder "You have new messages". iOS cannot
  show the per-notification `lock` text.
- iOS itself hides the name and picture when previews are hidden.
- This is the one wording choice made here; see the server packet question.

**Capabilities and signing:**
- Communication Notifications and Keychain Sharing are on the app; Keychain Sharing is on the
  extension.
- `NSUserActivityTypes` includes `INSendMessageIntent`.
- Xcode's automatic signing (`-allowProvisioningUpdates`) registered the extension's App ID
  and enabled Communication Notifications. **No Apple Developer portal step was needed.**
- `associations.mjs` now generates the two new app entitlements, with the app's own group
  first so its default keychain group does not change.

**App Group: not used.**
- The credential is in the shared keychain.
- No picture is cached. It travels inside the delivered notification and goes with
  `removeAllDeliveredNotifications`.
- Nothing else needs a shared container, so no App Group was added.

### 5.2 Data surfaces (privacy inventory)

- **No new collected data type.** Names and pictures are fetched for display on the phone
  and never leave it.
- **On-device surfaces:**
  - the keychain credential;
  - delivered notifications, which hold the name and picture;
  - iOS's interaction donations (opaque conversation key, display name, picture).
- **Clearing:** `clearNotificationState` clears all three on logout and account change.
- **Before first unlock** after a reboot, the keychain item cannot be read, and the extension
  delivers the generic text.
- **Privacy manifest:** the extension uses no required-reason API, so
  `PrivacyInfo.xcprivacy` is unchanged.

### 5.3 Local fixture tests

`ios/App/Tests/NotificationPlanFixtures` compiles the extension's own `NotificationPlan.swift`
and the store with 53 fixtures. They cover:
- payload parsing, including v1, malformed keys, other categories, and badge unknown versus
  negative;
- routing: no credential, another account, expired, current account;
- every details answer in the r3 table: 200, read (with and without a badge), group, wrong
  version, blank title, not JSON, 404, 401 expired / invalid / revoked, 429, 503, no answer;
- avatar answers: picture, 204, not an image, over 2 MB, 401, none;
- credential validation, including strict query encoding, and the stored form.

`scripts/mobile/notificationPlan.test.mjs` runs them in `test:mobile` on a Mac and skips
elsewhere. Result: **53/53**.

### 5.4 On the phone

| Check | Result | Build / UTC |
| --- | --- | --- |
| Capability | `{notifications: 2, extension: true, credentialStorage: true}` | `21c55617` + harness / 23:09:32 |
| Validation | An http origin, a bad tag, a route with a query and a non-`rpd1` value are each refused; a negative badge is refused | 23:09:32 |
| Store and clear | A fixture credential was stored and then cleared, twice. `credentialCleared: true` | 23:09:53 |
| Badge | `setBadgeCount(3)` applied, `badgeSetting: enabled`. **The red 3 on the icon is still for the owner to see** (§9) | 23:09:53 |
| r3 methods | `{credential: null}` resolves (delete). `setActiveConversation` refuses a bad key, accepts a 32-hex key and `null`. `clearConversationNotifications` → `{removed: 0}`, and refuses a missing key | `5920966b` content + harness / 23:45:00 |
| Registration against today's server | Body keys `capabilities`, `installationId`, `platform`, `token`; `capabilities {notifications: 2}`; HTTP 200. Answer keys `attachmentTag`, `expiresAt`, `installationId`, `notificationsEnabled`, `platform`: **no `protocol`, no `display`**. So: protocol 1, and the page drops any credential | 23:47:09 |
| Badge refresh against today's server | `GET /rora/main/push/badge` → 404 (route not deployed). The badge is left as it is | 23:47:08 |
| Notification settings on the phone | Authorized; banners; sound on; badge on; lock screen on; Notification Center on; **Show Previews: When Unlocked**; Direct Messages (communication) on; time-sensitive not supported; scheduled summary off | 23:27:17 |

### 5.5 Not yet proven, and why

- **A real v2 delivery** (first alert, then quiet updates; 9+; the 10-minute re-alert; read
  elsewhere; locked versus unlocked; group; airplane mode; logout; account switch; taps)
  **needs the server's v2 deployed, migrated and activated** for a controlled account. Only
  then does the extension run end to end. The server packet asks for it.
- **Foreground suppression** is wired. With protocol 1 the page has no conversation secret,
  so there is no key to set, and it cannot be seen on the phone until v2 is active.
- **v1 regression with the extension embedded:** v1 payloads carry no `mutable-content`
  (server `apnsAdapter.js`), so iOS never calls the extension for them. The owner's push in
  §9 confirms that delivery and taps are unchanged.

### 5.6 Simulator finding (tooling limit, not an app fault)

On the iOS 26.3 simulator (Xcode 26.3), the extension was registered (`pluginkit` lists
`com.rorasocial.app.NotificationService`).

**What `simctl push` did:** it delivered a v2 payload straight to SpringBoard, unchanged. This
happened both with provisional and with full alert authorization. SpringBoard's log shows no
extension step, and a local fixture server on `https://localhost:8443`, trusted only inside
that simulator, received no request.

**Cleanup:** the simulator was erased to factory state afterwards and the fixture server
stopped (23:20–23:25Z).

**What it means:** in this toolchain, a local simulated push cannot exercise a Notification
Service Extension. The simulator's `apsd` does connect to APNs, so a real sandbox push to a
simulator token would.

## 6. Measurements (IP06, IP16)

Debug builds with the harness, Wi-Fi, current production backend. All are automated
measurements. They are not cross-platform quotas.

**Idle DM, 60 s** (`21c55617` + harness, 23:30:29–23:31:29Z): **18 requests.**

| Requests | What |
| --- | --- |
| 11 | `GET /media/delivery-status/:ticket` |
| 4 | `calls/active` |
| 1 each | unread count, presence heartbeat, thread poll |

- **The ticket:** one ticket was polled 16 times over about 80 s, then stopped.
- **Where it came from:** the server's mutation middleware attaches a ticket to any write
  whenever the platform-wide media generation advanced during that write. Here the write was
  opening the DM (its read POST), and someone else's media change most likely moved the
  generation.
- **Without the ticket:** the steady state is 7 per minute, the same as the A16.
- Reported to the server; not changed here.

**Friend's profile** (`5920966b` content + harness):

| Opened from | Time (UTC) | Result |
| --- | --- | --- |
| Friends list | ~23:48:55 | resolve answered at 0.99 s, profile at 2.00 s, first picture visible at 2.24 s. **5 requests**: no `pullUser`, no per-post interaction calls, one picture fetched once. Matches the A16's `batch10-8` |
| DM header | ~23:48:20 | 15 requests in 12 s, picture visible at 3.27 s. Still **one `pullUser`**: `af609116` covers friends-list rows only. Reported to Android |

**Launch** (`21c55617` + harness, Debug):

| Case | Samples | Time (UTC) | Result |
| --- | --- | --- | --- |
| Cold | 5 | 23:33–23:35 | From the native launch stamp, the page starts in 138–152 ms. The start screen is drawn at 279–310 ms. The first content (Profile) appears at **3.42–3.79 s, median 3.49 s**, mostly the network path |
| Warm resume | 10 | 23:35:40–23:36:58 | Through Settings and back. iOS took 343–387 ms from foreground to active (median 368 ms). Same document every time (`timeOrigin` unchanged), the same route, no start screen |

A sixth cold launch failed to start because of a tooling hiccup and is excluded. These are
not Instruments traces, and no battery or thermal claims are made.

## 7. D3 (IP08), from the iPhone's side

The WKWebView cookie store holds three cookies for `api.rorasocial.com` (names and flags
only; no value was read):

| Cookie | Path | Secure | HttpOnly | SameSite | Lifetime |
| --- | --- | --- | --- | --- | --- |
| `XSRF-TOKEN` | `/` | yes | no | None | session |
| `connect.sid` | `/` | yes | yes | None | persistent |
| `rora_push_install` | `/rora/main/logout` | yes | yes | None | persistent |

Recorded at 23:27:11Z and again at 23:44:45Z.

**Pending:** the iPhone's own logout, which should detach only this installation (§9, server
correlation by UTC), and the same-account two-installation scenario.

## 8. Matrix IP01–IP17 (living)

| ID | State | Evidence and what remains |
| --- | --- | --- |
| IP01 Login, session, links | Earlier rounds passed (links, session). **Login at iPhone height pending** | Owner sign-out and sign-in (§9) |
| IP02 Changed screens | **Pass (automated)** for batch 9 screens; M1 fixed | §4. Owner subjective feel optional |
| IP03 Keyboard and gestures | **Pass (automated)**; K1 fixed | §4 |
| IP04 Feedback, no toasts | Inline notices at the control verified (automated). **Offline line, physical copy pending** | §9 |
| IP05 Durable sends | Android's policy merged (`3f5234d4`). **Offline/refused/retry on the iPhone pending** | §9 airplane-mode send |
| IP06 Cache and performance | Measured (§6). Profile path matches the A16. One `pullUser` path and the delivery-ticket polling reported | — |
| IP07 Links and taps | Earlier rounds: both hosts, cold and warm. **Unchanged code paths**; v2 taps need activation | Server |
| IP08 D3 | Cookie flags and path verified. **iPhone logout pending** | §9 and server correlation |
| IP09 Notification states | v1 states passed earlier (n1–n7, definitions in §10). **Re-check with the extension embedded pending** | §9 |
| IP10 Grouped notifications | **Pending activation** | Server: migration plus cohort |
| IP11 Enrichment and privacy | Implemented, fixture-tested (53), registration verified. Settings recorded (Show Previews: When Unlocked). **Real enrichment pending activation** | Server |
| IP12 Badge | Native adapter verified, badge setting enabled. **Visual and logout clear pending; server total pending activation** | §9 and server |
| IP13 Media | Earlier rounds (pickers, cancel). 3-file cap merged. **Not re-run** | — |
| IP14 Lifecycle and drafts | Warm resume ×10 clean (§6). **Offline/reconnect pending** | §9 |
| IP15 Calls | **Not run** this pass (no controlled call scheduled) | Later |
| IP16 Accessibility and performance | Launch samples (§6). **VoiceOver, Dynamic Type not run** | Later |
| IP17 Final artifact | **Clean candidate installed; archive inspected** (§3). Distribution signing out of scope | — |

## 9. Owner-present checklist (one sitting, about 10 minutes)

All on the installed candidate `7dec8bd5`, in this order:

1. **Badge.** On the Home Screen, does the Rora icon show a red **3**? It is the test badge
   from the bridge check.
2. **Copy.** In the hack3r DM, tap a message, then the small "…", then **Copy text**. Does
   "✓ Copied" show at the message?
3. **Menu and keyboard.**
   - Tap the last message's "…": the menu should open upward, fully visible.
   - Tap the message box: the newest messages should stay above the keyboard.
4. **Offline send.** With the DM open:
   - turn on Airplane Mode and send `[8B iPhone] offline`. It should show greyed, then explain
     itself in place;
   - turn Airplane Mode off. It should turn normal and arrive **once** on the A16.
5. **v1 notification with the extension embedded.** With Rora in the background (or the phone
   locked), send one DM from the A16 (`mr.jj`) to `iamnaym0ri`: `[8B test] n8`. The banner
   should show, and its tap should open the DM. Keep the thread closed on the website.
6. **Sign out and in.** In Rora Settings, sign out:
   - Does the login screen fit, with the keyboard open and closed?
   - The red 3 should be **gone** (logout clears the badge).
   - Sign back in with your password.

   Note the time. The server correlates that only this installation was detached, and the A16
   keeps working.

## 10. Corrections to earlier cross-machine wording

- **Notch, not Dynamic Island.** The iPhone 11 has a **notch**, not a Dynamic Island. The
  batch 9 packet's §6 says "Dynamic Island" twice. For this phone, read it as "the notch and
  status bar" (safe area 48 pt top, 34 pt bottom, home indicator).
- **The earlier notification states**, `mobile-phase-08b-iphone-device-testing.md` §C:
  - **n1 and n2** were **foreground** (Rora open on Feed, or on the Messages list). The
    banner showed because `presentationOptions` includes `banner`.
  - **n3** was background (Rora suspended).
  - **n4** was the locked phone.
  - **n5, "app closed"**, was Rora swiped away in the app switcher, so no process was
    running. On iOS that does not stop remote notifications, unlike Android's force-stop.
  - **n6, "same DM open, no banner"**, was observed, but the mechanism was not isolated then.
    v2 makes it explicit (`setActiveConversation`).

## 11. Privacy

None of the following appears in this report, its evidence, the commits or any chat:
- passwords, session cookies or their values;
- push tokens, the device UDID, APNs or FCM keys;
- signed media URLs or delivery tickets;
- message bodies or other members' content.

**What the evidence does contain:**
- Cookie checks record names and flags only.
- Request summaries collapse ids, object keys and tickets.
- Screenshots used during testing stayed on this Mac and are not committed; they show
  controlled accounts and other members' public posts.
- The `.p8` key was neither read nor needed.

The fixture credential was a made-up `rpd1.` string, cleared on the phone.
