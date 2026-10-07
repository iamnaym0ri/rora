# Phase 8B: iPhone parity with batch 9, and conversation notifications on iOS (2026-10-02)

The iMac session's report for the unified catch-up brief
(`Rora-Phase-8B-iMac-Unified-Catch-Up-and-Testing-Brief-2026-10-02`). It continues
`mobile-phase-08b-iphone-device-testing.md`, which stays the record of the earlier rounds.

**What this is:**
- a parity checkpoint, with the iOS native half of notification contract v2 (r4, the same
  iOS requirements as r3);
- Android's whole branch through `f3087c92`;
- the deployed server (`ff126043`; v2 deployed and migrated, **not active**).

It is the iPhone's proposed source for convergence. The laptop still has to merge it back and
record the shared SHA. Machine-readable evidence:
`mobile-phase-08b-ios-parity-and-notifications-2026-10-02-evidence/receipt.json`.

## Packet header

| Field | Value |
| --- | --- |
| Machine | Borrowed iMac: Xcode 26.3, `xcrun devicectl` 506.7. Owner's iPhone 11 (iOS 27.0, **notch**) over USB, Developer Mode |
| Branch | `ios/phase-8b-device-testing` |
| Source of the installed candidate | `9b7fec9ca929180ec128eab5ee3b78b612acc829`. Docs commits follow it; the closing message names the final branch SHA |
| Last app-code commit (`rora-frontend/src`) | `9b7fec9ca929180ec128eab5ee3b78b612acc829`, the merge of Android `f3087c92`. Last iMac-authored app change: `5d36d89a1152efd609e49d365aba0501b6cd3a2e` |
| Last native iOS commit | `5920966b31244b87581ca923843010d6e6fc6690` |
| Backend code | Equal to the deployed `main` content (`ff1260433040a72759a46ef2bdbabb260079f6d6` via `d591b799`), carried by Android's merge. The iMac changed no backend file |
| Android tip contained | `f3087c92cec86618667b2a5e07d9c229e74db8f2`: 0 commits behind; 20 ahead (iMac commits and merges) |
| Remote iOS branch before this pass | `512f88a738153a3bcea7e7cffb6e8423c276b057` |
| Contract | v2 **r4** (`docs/mobile/phase8b-notification-contract-v2.md` on `main`); the iOS lines are unchanged from r3 |
| Capability | The iOS native side answers `notifications: 2`. The shared JS sends it. The deployed server stores it and answers `protocol: 1` (not active) |
| Backend observed | On the phone at 00:48Z: registration answered `protocol: 1` without `display`, and `GET /rora/main/push/badge` answered 200 with an integer total. The D3 cookie `rora_push_install` is present |
| Push environment | `aps-environment` development (unchanged) |

## 1. Summary

**Works now, on the iPhone, from this branch:**
- **Android's shared UX and follow-through:** batch 9, `3f5234d4`, `d3fd3097`, `af609116`,
  `0f69608b`, `199a1625`, `7c78e4db`, `8d4c7aca`, and the notification JS.
- **Five shared fixes from the iMac**, found on this iPhone:
  - **M1:** a message's menu now opens upward near the bottom;
  - **K1:** the newest message stays in view when the keyboard opens;
  - **B1** (owner): no "Rora can't be reached" banner over the app;
  - **N1:** a notice stays on screen while the keyboard is up;
  - **removal of the iMac's own 2 s doorbell spacing**, which split Android's burst
    coalescing.
- **The iOS native half of notification contract v2:**
  - the Notification Service Extension (communication notifications);
  - the shared keychain credential store;
  - the six pinned RoraDevice methods;
  - foreground suppression of the open conversation;
  - the badge adapter.

  The owner's checks passed except the offline banner, which is now fixed.

**Not proven yet:**
- **A real v2 push through the extension.** The cohort is not set (owner decision), and
  `simctl push` cannot run an extension (§5.6).
- **The owner-present items in §9:** the offline send re-check, a cold tap, the D3
  same-account run, and the activation decision.

## 2. Source and integration

Starting point: the local branch at `02169086`, ahead of the remote `512f88a7` by the
earlier rounds. All of it is preserved; nothing was rebased or reset.

| Commit | Purpose | Scope |
| --- | --- | --- |
| `b1abb978` | The iOS launch screen is the start screen (earlier round) | iOS native, generator scripts |
| `9d23da6a` | A thread's doorbell rereads at most once every 2 s (earlier round). **Withdrawn in `3e380ca2`** | shared JS |
| `5188fbbe` | Merge of Android `9928270e` | merge |
| `8c9ddc53` | No "server timed out" notice for a request the background cut off; `axios.jsx` binding re-recorded | shared JS, legal binding |
| `2dafbeb2` | Merge of Android `014644fd` | merge |
| `02169086` | Earlier round's report, receipt and packet | docs |
| `5fca0c93` | Merge of Android `8269151e` (batch 9). Conflict only in `release.json` (the `axios.jsx` binding), recomputed | merge |
| `1ae72ceb` | **M1:** a message's menu opens upward when it would not fit below | shared JS |
| `2a756c2d` | **K1:** the latest message stays in view when the keyboard opens | shared JS |
| `96a8c190` | Merge of Android `d3fd3097`. Clean | merge |
| `21c55617` | **iOS conversation notifications, contract r1** (§5) | iOS native, generator scripts, tests |
| `852a14a8` | Merge of Android `ecb248b8` (renderer, shared notification JS r2/r3, profile and doorbell performance). Clean | merge |
| `5920966b` | **iOS side brought to contract r3** (§5) | iOS native, tests |
| `7dec8bd5` | Merge of Android `c519cb8b`. Clean | merge |
| `df328689` | This report's first version and the packets | docs |
| `97680afd` | **B1 (owner):** no "Rora can't be reached" banner over the app; the session recovers by itself, including when the phone comes back online | shared JS |
| `7f9226c0` | Merge of Android `eb3a2c55` (`199a1625`, own profile kept on a refused lookup). Clean | merge |
| `3e380ca2` | **Withdraws `9d23da6a`**: the adapter is now Android's, byte for byte | shared JS |
| `5d36d89a` | **N1:** a notice stays on screen while the iPhone keyboard is up | shared JS |
| `9b7fec9c` | Merge of Android `f3087c92`: deployed `main` `ff126043` and contract r4, plus `7c78e4db` and `8d4c7aca`. Clean | merge |

**Legal:** the only binding the iMac re-recorded is `rora-frontend/src/axios.jsx`. No legal or
disclosure text changed. The guard passes with 306 bindings at `9b7fec9c`.

**Checks at `9b7fec9c`:**
- `test:mobile` 108/108, including the Swift fixtures (53/53) on this Mac;
- `test:account-state` 41/41;
- legal guard OK;
- `brandAssets.mjs --check` pass;
- ESLint: no new problems (the pre-existing `ProfileSection.jsx` warning);
- `build:mobile`: Command Panel contract 18/18.

## 3. Builds on the phone

All builds are Debug with Apple Development signing (team `9W8CN9V8NR`), bundle
`com.rorasocial.app` 1.0.0 (1), `RoraWebViewHost` `app.rorasocial.com`, installed in place
with app data kept.

The test builds carried the iMac's debug-only harness, which is never committed. It adds a
file log, a command mailbox reached through `devicectl` file copy, and a cookie probe that
logs names and flags only. The harness copy lives outside the repository, and every build
script restores the clean `SceneDelegate.swift` afterwards.

**Final candidate, now on the phone:**

| Field | Value |
| --- | --- |
| Source | `9b7fec9ca929180ec128eab5ee3b78b612acc829`, tree clean, **no harness** |
| Installed | 2026-10-02 19:51 CDT (00:51Z on 10-03) |
| App binary sha256 | `880785e832ec2e606bbb868570078b86ccbfc3c1c564b8655532beb0a8e0f4d3` |
| `App.debug.dylib` sha256 | `053edfb4c19c28aee941455358e361dc0593b75c3949b59717ddbcc05e105790` |
| Extension binary sha256 | `a584e136212f7157c684a4b8e2096f05198219b46a624f66fa2a8e71d35734ac` |
| Extension `.debug.dylib` sha256 | `c447fedd1b65bad1a2516789c949bae3a3c9c8f8285315c5dc82f90615cba7d5` |
| `public/index.html` sha256 | `3ec7998c3729a2335c043a342594dda50ea9368863f7fcc1ca1d2dfbc40af921` |
| Web bundle manifest | `80301414837e6474d1e25c8bebe6f126b32fc0baa2545dbef9a5d7ad3b7f3229` (159 files) |
| App entitlements | `aps-environment` development; associated domains `app.rorasocial.com`, `rorasocial.com`; `com.apple.developer.usernotifications.communication`; keychain groups `<team>.com.rorasocial.app`, `<team>.com.rorasocial.app.notifications` |
| Extension entitlements | Keychain group `<team>.com.rorasocial.app.notifications` |
| Extension | `com.rorasocial.app.NotificationService` 1.0.0 (1), embedded in `PlugIns/` |
| Harness strings in the native binaries | 0 |

**Release archive of `9b7fec9c` (IP17 inspection only; never exported or uploaded):**
- development-signed;
- the same entitlements on both targets;
- the extension embedded; no debug dylibs;
- the same web bundle manifest (`80301414…`);
- `PrivacyInfo.xcprivacy` and `RoraIcon.png` present;
- 0 harness strings.

The `7dec8bd5` candidate and its archive (an earlier version of this report) were checked the
same way and are superseded. Distribution signing, the archive's privacy report and
TestFlight are out of scope.

## 4. Batch 9 parity and follow-through on the iPhone (IP02–IP05)

Driven on the phone through the harness and read back from measured geometry, checked against
screenshots. Each is an **automated observation on the real phone** unless marked owner. Times
are UTC, 2026-10-02 into 10-03.

| Area | Result | Source / UTC |
| --- | --- | --- |
| Feed top bar | "Rora.JoinedFeed" whole (212 px), clear of the actions; no web toaster | `5fca0c93` / 22:2x |
| DM layout | Opens at the latest message (0 px from the bottom). The top bar steps aside (`translateY` −105). The chat header sits at y 48, under the notch. Composer 801–896. The jump button works | `5fca0c93` / 22:2x |
| Message menu | Tap selects; the small vertical "…" (24×24) opens Reply / Forward / Copy text / Edit / Unsend (own) or Report (theirs) | `5fca0c93` / 22:3x |
| **M1, menu near the bottom** | **Defect**: the last message's menu opened downward at 710–919, under the composer (list ends at 801). The `data-drop="up"` rule had existed since `3f63e076` with nothing setting it. **Fixed in `1ae72ceb`**: menu 589–759, inside the list; a top message still opens downward. **Owner confirmed** | `1ae72ceb` / 22:42 |
| Swipes | Left on a message arms "Replying to …", Cancel clears it, nothing is sent. Right from the edge goes back to the list, and the top bar returns | 22:42:51 / 22:43:04 |
| **K1, keyboard** | **Defect**: the keyboard shrank the list from 689 to 300 px and left it 389 px short of the bottom, with no jump button. **Fixed in `2a756c2d`**: 0 px from the bottom, chat header at 48, composer right above the keyboard. A reader scrolled up keeps their place. **Owner confirmed** | `2a756c2d` / 22:50 |
| Copy and inline notices | "Copied" at the message (automated with a gesture at 22:44:24). **Owner: "✓ Copied" on a real tap** | `1ae72ceb`; owner on `7dec8bd5` |
| **B1, offline banner (owner)** | Owner, airplane mode in a DM: the "Rora can't be reached right now … Retry" banner floated over the message, which already explained itself. **Fixed in `97680afd`**: off in the app under the server-notice switch. Simulated on the phone with `/me` failing: the account state was `backend_unavailable` and no banner was drawn (00:29:05). The `online` event then refreshed the session to `active` (00:29:42). Website unchanged. **Owner re-check pending** | `97680afd` |
| **N1, notice under the keyboard** | **Defect**: with the keyboard up, "You're offline. Could not edit this message." was placed at y −13, off the top. WebKit reports rects relative to the visible area, but fixed boxes stay with the layout viewport, 415 px above. **Fixed in `5d36d89a`**: the notice sits under "Save edit" at y 402, with the keyboard up (00:43). With the keyboard down it still sits under its message (00:43) | `5d36d89a` |
| Offline edit notice | "You're offline. Could not edit this message." at the message. Simulated: `navigator.onLine` false and the edit request failing; the edit was cancelled, nothing changed on the server | `3e380ca2` / 00:40; `5d36d89a` / 00:43 |
| Attachments (C2) | Four images picked → three kept, with "Up to 3 attachments per message." Synthetic files went through the input's own handlers, without opening the picker; removed, never sent. The note stays after the files are removed (minor; reported to Android) | `7f9226c0` / 00:32 |
| Preview Verse | 134×36 inside its card; the whole label shows (132 of 132 px) | `21c55617` / 23:28 |
| Verses ↔ Saved | A −40 px drag settles back; a −240 px swipe switches | `21c55617` / 23:28:59 |
| Saved post card | Long text fits, actions on screen, the caption appears once. The tall 731×1300 picture shows whole, clear of the notch and the home indicator | `21c55617` / 23:29 |
| Login (owner) | The login screen fits with the keyboard open and closed. Sign-out and sign-in OK | owner on `7dec8bd5` |

**Not re-run:** Overview, sheets, dock, and Feed comments and images were passed by the owner
earlier and are untouched since.

## 5. iOS conversation notifications (contract v2 r4)

### 5.1 What was built

**Notification Service Extension** `RoraNotificationService` (`<app id>.NotificationService`,
iOS 15+, embedded):
- **v1 pushes:** delivered as sent.
- **v2 (`r.v == "2"`):**
  - **No stored credential:** generic (signed out, or not yet unlocked since boot).
  - **`a` differs from the stored tag:** generic, with the badge dropped.
  - **Expired credential:** generic.
  - **Otherwise:** `GET {apiOrigin}{detailsPath}?e=` with the bearer: no cookie, no cache,
    4 s.
    - **`200`, `unread ≥ 1`:** an incoming `INSendMessageIntent` is donated, then
      `content.updating(from:)` is applied:
      - **sender:** the server's `text.title`;
      - **picture (DM):** 4 s, image types only, ≤ 2 MB, downsampled to 256 px, never stored.
        A DM without one (204) shows the Rora icon; a group shows none;
      - **body:** `text.body`;
      - **badge:** the server's, when known;
      - **category:** `rora.conversation`;
      - **`thread-id` and the passive or quiet level:** kept as sent.
    - **`200`, `unread: 0`:** generic **without sound**, with the newer badge.
    - **`401 credential_revoked`:** the credential is deleted; generic.
    - **Every other answer:** generic.
- **Completion:** the content handler runs exactly once. On
  `serviceExtensionTimeWillExpire`, the extension delivers the generic content.

**Credential store** (`RoraShared/RoraNotificationStore.swift`, in both targets):
- one keychain item in `<team>.<app id>.notifications`;
- `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`;
- validated before storing.

**RoraDevice methods** (`App/RoraNotifications.swift`; each checks the trusted bundled
document):

| Method | iOS behaviour |
| --- | --- |
| `notificationCapabilities` | 2 only when the extension is embedded and the shared keychain round trip works |
| `setNotificationCredential` | Validated, then stored. `{credential: null}` deletes |
| `clearNotificationState` | Credential, delivered notifications, badge (0), donated interactions and the active conversation |
| `setBadgeCount` | iOS 16 `setBadgeCount`; reports the badge setting |
| `clearConversationNotifications` | Removes the delivered notifications whose `threadIdentifier` equals the key |
| `setActiveConversation` | `RoraForegroundPresentation` wraps the push plugin's handler; Capacitor's router stays the delegate. Every push still reaches the plugin and the page; only presentation is withheld for the open conversation. Taps pass through |

**Hidden previews:** the category placeholder is "You have new messages", because iOS cannot
show the per-notification `lock` text.

**Signing:** Communication Notifications and Keychain Sharing were enabled through automatic
signing. **No portal step was needed.**

**App Group:** not used.
- The credential is in the shared keychain.
- No picture is cached on disk.

### 5.2 Data surfaces (privacy inventory)

- **No new collected data type.** Names and pictures are fetched for display on the phone
  only.
- **On-device surfaces:**
  - the keychain credential;
  - delivered notifications, which hold the name and picture;
  - iOS's interaction donations.
- **Clearing:** `clearNotificationState` clears all three at logout and account change.
- **Before first unlock**, the extension delivers the generic text.
- **Privacy manifest:** no required-reason API, so `PrivacyInfo.xcprivacy` is unchanged.

### 5.3 Local fixture tests

`ios/App/Tests/NotificationPlanFixtures` holds 53 fixtures on the extension's decision code:
every r3/r4 §4 answer, avatar answers, payload parsing, routing and credential validation.
They run in `test:mobile` on a Mac and are skipped elsewhere: **53/53**.

They test the decision table, not the extension class with a URL stub. Its network and Intents
layer runs only on a real push.

### 5.4 On the phone

| Check | Result | Build / UTC |
| --- | --- | --- |
| Capability | `{notifications: 2, extension: true, credentialStorage: true}` | `21c55617` + harness / 23:09:32 |
| Validation | Invalid credentials refused (http origin, bad tag, route with a query, non-`rpd1`); a negative badge refused | 23:09:32 |
| Store and clear | A fixture credential stored, then cleared | 23:09:53 |
| Badge | `setBadgeCount(3)` applied, badge setting enabled. **Owner saw the red 3**, and it was **gone after sign-out** (`clearNotificationState` on logout) | 23:09:53; owner on `7dec8bd5` |
| r3 methods | `{credential: null}` deletes. Conversation keys are validated. `clearConversationNotifications` → `{removed: 0}` | 23:45:00 |
| Registration, before the deploy | Sent `capabilities {notifications: 2}`; the answer had no `protocol` (old server) | 23:47:09 |
| **Registration, deployed server** | Sent `capabilities {notifications: 2}`; answer `protocol: 1`, no `display` (deployed, not active) | `9b7fec9c` + harness / 00:48:16 |
| **Badge route, deployed server** | `GET /rora/main/push/badge` → 200 `{badge, messages, inbox}` with an integer badge. The app now sets the real total | 00:48:15 |
| v1 push with the extension embedded (owner) | A DM from the A16 in the background: banner shown, and the tap opened the DM | owner on `7dec8bd5` |
| Phone notification settings | Authorized; banners; sound; badge; lock screen; Notification Center; **Show Previews: When Unlocked**; Direct Messages on; scheduled summary off | 23:27:17 |

### 5.5 Not yet proven, and why

- **Every real v2 row** (contract §10) needs the owner to set `RORA_PUSH_V2_COHORT`, on both
  services, for the controlled accounts. That is an operator action. On the next foreground
  after it, the iPhone receives `protocol: 2` and stores the credential.
- **Foreground suppression** becomes visible only after activation. With protocol 1 the page
  has no conversation key.

### 5.6 Simulator finding (tooling limit)

On the iOS 26.3 simulator (Xcode 26.3), the extension was registered (`pluginkit`).

**What happened:** `simctl push` delivered v2 payloads straight to SpringBoard, unchanged,
with provisional and with full permission. SpringBoard's log shows no extension step, and the
local fixture server got no request.

**Cleanup:** the simulator was erased afterwards (23:20–23:25Z).

## 6. Measurements (IP06, IP16)

Debug builds with the harness, Wi-Fi, the production backend.

**Idle DM, 60 s** (23:30:29–23:31:29Z): **18 requests**, including 11 polls of one media
delivery-status ticket.
- The ticket came from the DM's read POST. The server attaches one to any write while the
  global media generation moves.
- It was polled 16 times over about 80 s, then stopped.
- Without it there are 7, like the A16.

**Friend's profile:**

| Opened from | Runs | Time (UTC) | Result |
| --- | --- | --- | --- |
| Friends list | 3, a minute apart (`7f9226c0` build) | 00:36:42, 00:37:48, 00:38:55 | No `pullUser`, no interaction calls, one resolve and one profile each, 4–6 requests, picture at 2.0–2.2 s, no error |
| DM header | 1 | ~23:48:20 | Still one `pullUser` (15 requests, picture at 3.27 s). `af609116` covers friends-list rows only. Reported |

**Own send in an open DM** (one `[8B test]` message per run):

| UTC | Build / server | Result |
| --- | --- | --- |
| 00:33:44 | With the iMac's 2 s spacing | 2 full thread loads, 2.08 s apart |
| 00:36:07 | Without the spacing (`3e380ca2`) | 2 loads, 1.3 s apart |
| 00:49:48 | Deployed server, with Android's `8d4c7aca` | 2 loads, 1.9 s apart, from two rings |

- Every run: one POST, one copy, pending → confirmed within about 1 s.
- **What the second ring is:** the deployed server no longer rings the sender's auto-read, and
  the app folds its own read echo, so the second ring is most likely `mr.jj` reading it on
  the A16, a legitimate read-receipt ring. That was not isolated, because the A16's thread
  state was unknown.

**Launch** (`21c55617` + harness):

| Case | Samples | Time (UTC) | Result |
| --- | --- | --- | --- |
| Cold | 5 | 23:33–23:35 | Start screen at 279–310 ms from the native launch stamp; first content at 3.42–3.79 s, median 3.49 s |
| Warm | 10 | 23:35:40–23:36:58 | Foreground to active 343–387 ms (median 368 ms); same document every time, no start screen |

## 7. D3 (IP08), from the iPhone's side

**Cookies:** for `api.rorasocial.com`, names and flags only:

| Cookie | Path | Secure | HttpOnly | SameSite | Lifetime |
| --- | --- | --- | --- | --- | --- |
| `rora_push_install` | `/rora/main/logout` | yes | yes | None | persistent |
| `connect.sid` | `/` | yes | yes | None | persistent |
| `XSRF-TOKEN` | `/` | yes | no | None | session |

Recorded at 23:27:11Z and 23:44:45Z.

**The owner signed the iPhone out and back in** on `7dec8bd5`, between about 23:55Z and 00:25Z.
The exact time is in the server's logout row. The badge was cleared, the login screen fit, and
the A16 kept working (owner).

**Still to run:** the server's same-account scenario (both phones as `mr.jj`), §9.

## 8. Matrix IP01–IP17 (living)

| ID | State | Evidence and what remains |
| --- | --- | --- |
| IP01 Login, session, links | **Pass**: login fits (owner), sign-out and sign-in; links from earlier rounds | — |
| IP02 Changed screens | **Pass** (automated + owner) | M1, B1, N1 fixed |
| IP03 Keyboard and gestures | **Pass** (automated + owner); K1 fixed | — |
| IP04 Feedback, no toasts | **Pass**: copy (owner), inline notices; B1 and N1 fixed. **Owner re-check of the offline send pending** | §9 |
| IP05 Durable sends | Own sends: one POST, one copy, confirmed in about 1 s. **Owner offline send: explained in place, banner fixed; re-check pending** | §9 |
| IP06 Cache and performance | Measured (§6). The `pullUser` path from the DM header and delivery-ticket polling are reported | — |
| IP07 Links and taps | Background tap (owner, `7dec8bd5`). **Cold tap with the new JS pending** | §9 |
| IP08 D3 | Cookie verified; iPhone logout done (owner). **Same-account run pending** | §9, server |
| IP09 Notification states | **v1 with the extension embedded: pass** (owner) | — |
| IP10 Grouped notifications | **Pending activation** | Owner: cohort |
| IP11 Enrichment and privacy | Implemented; fixtures 53; registration verified on the deployed server; settings recorded. **Pending activation** | Owner: cohort |
| IP12 Badge | **Pass**: red 3 seen, cleared by logout (owner); the server total is live (200) and applied. Per-notification badge pending activation | — |
| IP13 Media | 3-file cap verified (synthetic). Pickers from earlier rounds | — |
| IP14 Lifecycle | Warm ×10 clean; offline recovery after B1 verified (simulated) | §9 owner re-check |
| IP15 Calls | Not run this pass | Later |
| IP16 Accessibility and performance | Launch samples. **VoiceOver, Dynamic Type not run** | Later |
| IP17 Final artifact | **Clean candidate `9b7fec9c` installed; its archive inspected** | — |

## 9. Owner-present items

**Results from the first sitting**, all on `7dec8bd5`:

| Item | Result |
| --- | --- |
| Badge | Pass |
| Copy | Pass |
| Menu and keyboard | Pass |
| Offline send | **The banner covered the message.** Fixed in `97680afd` |
| v1 push with the extension embedded | Pass |
| Sign-out and sign-in, login fit, badge cleared | Pass |

**Still needed, on `9b7fec9c`:**

1. **Offline send, again.** In the hack3r DM, turn on Airplane Mode and send
   `[8B iPhone] offline 2`. No banner should appear, and the row explains itself. Turn
   Airplane Mode off; if it says "Not confirmed", tap it. It should arrive once on the A16.
2. **Cold tap.** Swipe Rora away in the app switcher. Send one DM from the A16:
   `[8B test] cold`. Tap the banner: the start screen should show, then that DM.
3. **D3 same-account run** (the server asks; about 10 minutes; note the UTC of each step):
   1. On the iPhone, sign out and sign in as `mr.jj`. Keep the app open for 30 s.
   2. From the website as `iamnaym0ri`, send `[8B test] D3-a`. **Both phones** should notify.
   3. Log out on the A16 only.
   4. Send `[8B test] D3-b`. **Only the iPhone** should notify.
   5. Restore: the iPhone goes back to `iamnaym0ri`, and the A16 to `mr.jj`.
4. **Activation (owner decision).** Approving `RORA_PUSH_V2_COHORT=28,30` on both services
   (operator) lets the iPhone run the contract §10 rows.

## 10. Corrections to earlier cross-machine wording

- **Notch, not Dynamic Island.** The iPhone 11 has a **notch**. The batch 9 packet §6's
  "Dynamic Island" means "the notch and status bar" here (safe area 48 pt top, 34 pt bottom).
- **The earlier notification states,** `mobile-phase-08b-iphone-device-testing.md` §C:
  - **n1 and n2** were foreground, with banners from `presentationOptions`;
  - **n3** was background;
  - **n4** was the locked phone;
  - **n5** was swiped away (iOS still receives pushes then, unlike Android's force-stop);
  - **n6, "same DM open, no banner",** was observed, but its mechanism was not isolated.

## 11. Privacy

None of the following appears in this report, its evidence, the commits or any chat:
- passwords, or cookie values;
- push tokens, the device UDID, APNs or FCM keys;
- signed media URLs or delivery tickets;
- message bodies or other members' content.

**What the evidence does contain:**
- Cookie checks record names and flags only.
- Request summaries collapse ids, keys and tickets.
- The test messages are `[8B test]` lines between the two controlled accounts.
- Screenshots stayed on this Mac.
- The `.p8` key was neither read nor needed.
- The fixture credential was a made-up `rpd1.` string, cleared.
- The synthetic attachments were never sent.
- The simulated offline edit changed nothing on the server.
