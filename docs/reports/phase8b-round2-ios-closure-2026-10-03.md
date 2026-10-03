# Phase 8B round 2: iPhone closure report (iMac), 2026-10-03

**Recipient:** the central coordinator, through the owner. **Brief:** `syncBuild.md`, round 2,
issued 2026-10-02 20:55 CDT. **Receipt:**
`phase8b-round2-ios-closure-2026-10-03-evidence/receipt.json`.

## Outcome (first page)

**Status: `READY_LOCAL_SERVER_HOLD`.** All local iOS work this round is committed. Nothing new
is pushed: the server's `8B-R2-SERVER-READY` report has not reached this session.

**Phone:** the clean candidate **`cf0a90fbae22a3acad25cfe9b2ac59bf03d3af33`** replaced
`9b7fec9c` on the iPhone at 03:07Z (22:07 CDT). It is Debug with Apple Development signing,
has no harness, and keeps the app data. Its Release-configuration archive was inspected.

**What changed this round:**

| | Commit | Status |
| --- | --- | --- |
| iOS native: boundary fence, minimal stale alert, stale sweep, hidden-preview count categories (I2a/I2b) | `09a12ea2` | Local |
| Shared JS: the badge never takes a late or older total. iOS-only in effect; overlaps Android-owned `notificationBridge.js` | `cf0a90fb` | Local |
| This report | docs commit | Local |

**Real notification v2 delivery through the extension: `DEPENDENCY HOLD`.** The cohort is not
set. Effective protocol is 1; the deployed server answers `protocol: 1` with no display
credential. The 74 Swift fixtures are decision-table tests only. **No real APNs push has yet
invoked the installed extension.**

**Two shared-JS dependencies found on the iPhone.** They are for Android and the coordinator;
not patched here, per the brief.
- **D1:** the shared JS calls `clearNotificationState` on every signed-out→signed-in
  transition, **including each cold launch with a live session**, and on a session-expiry 401.
  Every iPhone cold launch therefore wipes delivered notifications and the badge, and would
  drop a v2 credential.
- **D2:** after that cold-launch clear, nothing refreshes the badge until the next foreground.
  Measured: the icon showed 0 while the server total was 2; after one foreground it showed 2.

**Owner actions needed** (one sitting, §9): the offline-send recheck, a v1 cold tap, the
isolated own-send window, the hidden-preview count check, the D3 same-account window, the real
4-photo pick, and a VoiceOver pass. The v2 rows follow activation.

## 1. Source and artifact state (I1)

| Item | Value |
| --- | --- |
| Worktree | `/Users/josh/Projects/rora-ios-p8b`, branch `ios/phase-8b-device-testing`, clean. Other worktrees untouched: `/Users/josh/Projects/rora` (audit branch) and `/Users/josh/Projects/rora-msgfix` (`57df135a`, superseded) |
| Published iOS head (round 1) | `9987fb333772c477ff0ab84364a81bc1270c62b7` |
| Local head | `cf0a90fb…` plus this report's docs commit. The closing message names the full SHA |
| Unpushed commits | `09a12ea2` (iOS native), `cf0a90fb` (shared badge), docs |
| Android `f3087c92` | Contained (0 behind) |
| `main` `d591b799` (deployed `ff126043`) | Contained (0 behind) |
| Last fetch (03:00Z) | No newer Android, server or `main` commits |
| Contract | v2 r4; the iOS lines are unchanged |
| Effective protocol | 1. Registration sends `{notifications: 2}` and is answered `protocol: 1` with no `display` |
| Backend | `ff126043` (deployed per the server's receipts); `GET /push/badge` live |
| Push environment | APNs development (`aps-environment` development in both the build and its profile) |
| Toolchain | Xcode 26.3, iOS 27.0 iPhone 11, `devicectl` 506.7 |
| Signing | Apple Development, team `9W8CN9V8NR`. The app uses the team profile for `com.rorasocial.app` (Communication Notifications, keychain groups, associated domains, aps development); the extension uses the wildcard team profile |
| Filtering entitlement | **Not granted** in either profile (checked in the embedded profiles) |

**Installed candidate `cf0a90fb`** (Debug, `com.rorasocial.app` 1.0.0 (1), extension
`com.rorasocial.app.NotificationService` 1.0.0 (1)):

| File | sha256 |
| --- | --- |
| App binary | `b996e81642ec9a70010df09238fdd105e0035df534954a097cf5f0a67abd9fa2` |
| `App.debug.dylib` | `1af227cefaf37395fd6672c77cd81c19046915efee85f857a59239264b699292` |
| Extension binary | `3a827d431ebd8a5afff675f0c74fc1c86ce34d94d598a73f1298ea88e6ce98de` |
| Extension `.debug.dylib` | `26489a29ebf9d37170e3ad76dca2f339d90fd3d302124309819a09d9424a10c7` |
| `public/index.html` | `278e3b48e0fadd7d7ba2b904f41125285842492dc545524e95869b64c71143bf` |
| Web bundle manifest (159 files) | `2396060d4181f8cb27e09838a738e3947b776a33f2948921d4e7674a7e7856c6` |

- **Diagnostic strings** in the native binaries: 0.
- **Fixture credential** string in the bundle: none.

**Builds used for this round's device results.** Each harness build's harness lived outside
Git and is absent from the candidate.

| Build | Installed (UTC) | Native | Web bundle | Used for |
| --- | --- | --- | --- | --- |
| `r2a` | 02:48 | `09a12ea2` content, uncommitted then | `9b7fec9c` | First store reads. Its harness crashed at 02:49:18 (harness defect, §6) |
| `r2b` | 02:53 | `09a12ea2` content | `9b7fec9c` | Store, sweep, clear and link-route tests |
| `r2c` | 02:58 | `cf0a90fb` + harness | `cf0a90fb` | Badge, draft and launch samples |
| **`r2final`** | **03:07** | **`cf0a90fb`, clean** | **`cf0a90fb`** | **Installed candidate** |

**Release archive of `cf0a90fb`** (inspection only; development-signed, not distribution):
- the same entitlement sets;
- the extension embedded; no debug dylibs;
- the same web manifest (`2396060d…`);
- `PrivacyInfo.xcprivacy` and `RoraIcon.png` present;
- 0 diagnostic strings.

**Checks at `cf0a90fb`:**
- `test:mobile` **117/117**. That includes the Swift fixtures, which now number 74 decisions,
  counted inside one test, and the 9 new `badgeSync` tests.
- `test:account-state` 41/41.
- Legal guard OK, 306 bindings. No binding changed this round.
- `brandAssets --check` pass.
- ESLint clean on the changed files.
- `build:mobile` passes the Command Panel and private-data-plane gates.

## 2. I2a: boundary, late callbacks, badge (iOS native, `09a12ea2`)

**What was built:**
- **Boundary state.** The shared keychain holds the credential and the binding state the app
  last set (`active`/`cleared`, with a generation). There are three app calls:
  - `adopt`: the credential, then `active`;
  - `dropCredential`: protocol 1, the credential only;
  - `clear`: `cleared` first, then the credential.
- **What the extension reads:** `unavailable` (before the first unlock), `absent`, or `stored`.

**Routing in the extension:**

| Reading | Push | Result |
| --- | --- | --- |
| `unavailable` (before the first unlock) | any v2 | Generic as sent. Nothing can be checked, and the server sends only to the binding it holds |
| `absent`, `active` or never stored (protocol 1 or new install) | any v2 | Generic as sent |
| `absent`, `cleared` (explicit logout or account change since) | any v2 | **Minimal**: "Rora / You have new messages", built fresh, with no count, badge, sound, picture or identity. Passive, relevance 0. The data stays, so a tap is checked against the current account |
| `stored` | another binding's tag | **Minimal** |
| `stored`, `cleared` | any | **Minimal** |
| `stored` | expired | Generic as sent |
| `stored`, current | — | Fetch the details |

**After a fetch starts,** the binding is rechecked after the answers, **before donating the
`INSendMessageIntent`, and before completing**; `serviceExtensionTimeWillExpire` rechecks too.
A logout or account change in the meantime yields the minimal alert, so no name, picture or
count comes back.

**A revoked credential** (`credential_revoked`) is forgotten only while the keychain item still
carries that binding's tag (keychain label). A late answer cannot delete the next account's.

**Stale delivered items:**
- each time the app becomes active, the app removes delivered v2 notifications of another
  binding, or all of them after a clear;
- protocol 1 notifications and the current account's are left alone;
- **recall of an alert already handed to the OS is not promised.**

**Badge:** the native side sets exactly what it is given. A cleared boundary never re-sets a
badge: the minimal alert has no badge, which is different from setting 0. The shared fix
`cf0a90fb` drops an answer from before a logout or account change, and one older than the last
applied.

| Row | Status | Evidence |
| --- | --- | --- |
| Routing per reading, including missing-after-clear vs before-first-unlock vs protocol-1 drop vs expiry | **PASS** (fixture) | 74 Swift decision fixtures, every reading × route, and the rechecks |
| Recheck before donation and completion | **PASS** (fixture) / **DEPENDENCY HOLD** (real) | `stillCurrent` fixtures; real interleaving needs a real v2 push during a logout |
| Stale sweep on the phone | **PASS** (device, harness, local notifications) | 02:53–02:54Z, credential tag T1 adopted. Delivered: a current-binding v2, another binding's v2, a v1. After background → foreground: the other binding's was removed; the current one and the v1 kept |
| Per-conversation clear keeps its neighbour | **PASS** (device) | 02:54:33Z: `clearConversationNotifications(K1)` → `{removed: 1}`; the v1 neighbour kept |
| Explicit clear | **PASS** (device) | 02:54:38Z: all delivered removed, store `absent, cleared`, `credentialCleared: true`. 03:06:31–39Z: badge 5 → 0 |
| v2 delivered after a clear | **PASS** (device) | 02:54:44–55:04Z: removed by the sweep on return |
| Badge from the authoritative total | **PASS** (device) | 02:58:59Z: server `{badge: 2}`; after a foreground the icon read 2 (03:00:15Z) |
| Badge fence: late or older answers | **PASS** (unit) | `badgeSync.test.mjs`, 9 cases, each failing with its safeguard removed. **Device interleaving not reproduced** |
| Wrong tag / revoked / signed-out real pushes | **DEPENDENCY HOLD** | Needs v2 active |
| Suppression (no alert at all) | **PLATFORM LIMIT** | Requires `com.apple.developer.usernotifications.filtering`, not granted (checked in both profiles). The approved minimal fallback is in place |

## 3. I2b: hidden-preview count

- **Apple** documents `%u` in `hiddenPreviewsBodyPlaceholder` as "the number of messages with
  the same thread identifier". Rora keeps one notification per conversation (collapse id `g`),
  so `%u` would read 1, not the unread count. `summaryArgumentCount` feeds the group summary,
  not Rora's `n`.
- **Implemented instead:** eleven bounded categories, `rora.conversation.1`…`.9`, `.9plus`, and
  a count-free `rora.conversation`. Their placeholders use the server's generic wording ("You
  have 1 new message", "You have N new messages", "You have 9+ new messages", "You have new
  messages"), with no identity.
- **Which category the extension picks:** from `details.unread` when enriched, the payload's
  `n` when generic, and the count-free one for minimal or read-elsewhere alerts. Grouping (the
  thread id `g`) and the communication presentation are unchanged.

| Row | Status | Evidence |
| --- | --- | --- |
| Category choice and wording | **PASS** (fixture) | 11 categories, singular/plural/9+, no format specifiers |
| The OS shows the chosen placeholder when previews are hidden; `%u` with summaryArgumentCount | **NOT RUN** (owner) | Needs the owner's eyes on the lock screen. The harness can deliver local notifications under each category plus a `%u` test category (§9) |
| Unlocked or authenticated presentation | **DEPENDENCY HOLD** | Real v2 |

**Phone settings recorded in round 1:** Show Previews **When Unlocked**, Direct Messages on.
Face ID reveals previews when the owner looks at the phone; the test uses "Never" temporarily
and restores it.

## 4. I2c: real extension execution

**`DEPENDENCY HOLD`.** At 00:48:16Z and since, registration answers `protocol: 1`, and no
display credential is stored (store `absent`).

**Why there is no proof yet:**
- In round 1, the simulator's `simctl push` did not run the extension (SpringBoard log).
- Device logs need root, which is not used here.

**Proof plan once activation reaches account 28:**
1. A foreground re-registration stores the credential; the harness reports
   `stored, active, tag hash` without the value.
2. One `[8B test]` DM from `mr.jj`, with the iPhone thread closed elsewhere.
3. The harness reads the delivered content: the title is the server's `text.title`, the
   category is `rora.conversation.N`, and the badge is the server total. That proves the
   extension ran and fetched details, since nothing else rewrites remote content.
4. The server confirms the display/avatar GETs from that installation, bearer only, no cookie,
   with UTC.

Then the live matrix (§8).

**v1 suppression ("same DM open, no banner"),** explained from evidence:
- the app's `willPresent` uses `presentationOptions`, so v1 would show a banner;
- iOS `setActiveConversation` needs a v2 key, which is absent under protocol 1;
- the server's read state suppresses a push for a conversation already read.

The exact mechanism for v1 is the server's to confirm from its rows. It is not attributed to
`setActiveConversation`.

## 5. I3: quality pass (maximum automation)

| Area | Status | Evidence / remaining |
| --- | --- | --- |
| Cold launch, clean build | **PASS** | `cf0a90fb` launched 03:07Z. Launch traces on the harness build (below) |
| Login | **PASS** (round 1, owner) / re-run in the D3 window | — |
| v1 warm tap | **PASS** (round 1 owner, `7dec8bd5`) | **Cold tap with the new JS: NOT RUN (owner)** |
| Real offline send after the banner fix | **NOT RUN (owner)** | Airplane mode is physical |
| Keyboard, menu, notices | **PASS** (round 1, automated + owner); N1 fixed | — |
| UI parity: DM, profile, saved, swipe, launch | **PASS** (round 1, automated + owner) | Unchanged since |
| Feed comments above the dock through animation; full-width pictures | **PASS** (round 1 owner) | Not re-run: the count-only comment button opened the Verse, not a sheet (see accessibility) |
| Durable draft across process death | **PASS** (device, harness) | 03:04:20Z: draft typed, app killed and relaunched, draft restored in the same DM; cleared afterwards |
| Lost answer, 401/429 refusal | **PASS** (Android shared policy and tests); not repeated on iOS | Same shared code (`reliableSendPolicy.js`) |
| Session and network: offline browse, reconnect, expiry vs logout, other account | **NOT RUN / DEPENDENCY** | Offline needs the owner. Expiry vs logout is blocked on D1. The other account is covered by the D3 window |
| Links, route behaviour | **PASS** (device) | 02:56–02:57Z through `devicectl --payload-url`. Warm: app host → `/main/messages`, web host → `/main/feed`. Cold: app host `/profile/mr.jj`, web host `/main/messages`. A foreign origin and `..` traversal were ignored |
| Links, AASA association | **PASS** (network) | Origin and Apple CDN files on both hosts are identical, with app ID `9W8CN9V8NR.com.rorasocial.app` and the exact 8 path rules. `/p/*` is claimed, so `/p/:token` opens the app. `www` redirects and stays in Safari |
| Signed-out → login continuation | **NOT RUN** | D3 window |
| Media: real picker 3 × 12 MB, upload, retry, video seek, export | **NOT RUN (owner)** | The round-1 synthetic proof is not counted as picker proof |
| Moderation: sensitive post | **NOT RUN** | Needs a controlled post with an image (owner); underage denial needs an accessible underage account (none) |
| Calls | **NOT RUN** | Needs a second participant and the owner |
| Accessibility | **NOT RUN on device**; static review done | 25 findings (6 high). List in the receipt; the shared UI owner decides |
| Performance, launch | **PASS** (harness, `cf0a90fb` source) | 03:01–03:04Z. Cold ×6: start screen 272–310 ms, first content 3.30–3.86 s, median 3.41 s. Warm ×10: foreground → active, median 394 ms (378–406) |
| Performance, idle and profile | Round 1 numbers stand (backend `ff126043` unchanged since) | The media-ticket polling repair is pending on the server |

**Not re-run, so no change claimed:**
- the own-send double reload (needs the A16 thread closed: owner window);
- the DM-header `pullUser` path (Android's shared fix).

## 6. Defects this round

| Defect | Fix | Status |
| --- | --- | --- |
| A late or out-of-order `/push/badge` answer could restore an earlier count | `cf0a90fb` (shared, iOS-only in effect) | Fixed, unit-proven |
| Stale v2 pushes after a logout kept their count, badge and sound (round 1 delivered "generic as sent") | `09a12ea2`: minimal alert | Fixed (fixture), real proof held |
| A late enrichment could donate identity after a logout | `09a12ea2`: rechecks | Fixed (fixture) |
| A revoked answer could delete a newer binding's credential | `09a12ea2`: label-scoped forget | Fixed (fixture) |
| Debug harness: a `clearDelivered` reply crashed the debug build (`NSJSONSerialization` on a bare string, 02:49:18Z) | Harness only, never committed | Fixed in the harness; product code not involved |

## 7. Coordinator section

**Shared-code changes not yet in Android's tree, all small:**
- **Round 1, pushed in `9987fb33`:** `1ae72ceb`, `2a756c2d`, `97680afd`, `3e380ca2`,
  `5d36d89a`.
- **This round, local:**
  - `cf0a90fb`: `platform/badgeSync.js` (new), `platform/badgeSync.test.mjs` (new),
    `platform/notificationBridge.js` (`refreshBadge` now delegates to it; the exported API is
    unchanged).
  - It overlaps Android's notification JS, so Android should take it or replace it with an
    equivalent.

**D1 (shared JS; owner: Android).** The native credential and notifications are cleared on
non-logout transitions. Exact chain (file:line in the receipt):
- **`/me` 401:** `refreshUser` → `shouldInvalidateAuthedSession` → `setAuthedUser(null)` →
  `nativeSessionBoundary.reset(null)` → `pushReconciler.reset()` → `notifications.clear()` →
  `RoraDevice.clearNotificationState`.
- **Every signed-out→signed-in `reset(account)`,** including cold-start session restore.

Device evidence: the boundary generation rose on every cold launch (1, 4, 9, 16 across this
round's launches).

**Proposed** (by the read-only review, not implemented):
- pass a reason through `sessionBoundary.reset(next, {reason})`;
- in `pushReconciler`, clear only on logout, account change or account missing;
- keep the binding on session expiry and same-account sign-in.

Both server and client semantics need confirming, since revoke and expiry are both 401
`not_authenticated` today.

**D2 (shared JS; owner: Android):** after the D1 clear at cold launch, `syncNotificationState`
does not run until an `appStateChange` to active. The icon stays 0 until the next foreground.

**Contract/API expectations (no new wire fields guessed):**
- A display-credential `401 credential_revoked` must mean the binding is gone. iOS forgets
  the credential and shows minimal.
- `credential_expired` and `credential_invalid` keep the credential and show generic.
- iOS needs `display` on protocol 2 exactly as r4 specifies.

**Rollback:**
- Reinstall `9b7fec9c` or revert `09a12ea2` and `cf0a90fb`.
- The new keychain boundary item and the 11 categories are harmless to an older build: an
  older extension ignores the boundary, and an older app re-registers its single category.

**Push hold:** in force. After the server report is relayed:
1. merge the pinned source;
2. rebuild;
3. rerun the affected checks;
4. push only `ios/phase-8b-device-testing`.

## 8. Live v2 matrix (all `DEPENDENCY HOLD` until accounts 28 and 30 are activated)

The rows:
- first alert;
- quiet updates;
- 9+ text and the real badge;
- the ten-minute re-alert;
- multiple conversations;
- read here, and read elsewhere;
- hidden previews versus unlocked;
- the airplane or timeout fallback;
- a revoked or wrong attachment;
- logout and account switch;
- warm and cold tap;
- open-conversation suppression;
- a group with two senders.

**Each needs:**
- one `[8B test]` sender;
- the iPhone thread closed elsewhere;
- a UTC window;
- the server's delivery rows for correlation.

## 9. Owner-present actions (one sitting, about 25 minutes)

1. **Offline send:**
   - in the DM, turn on Airplane Mode and send `[8B iPhone] offline 3`;
   - no banner should appear, and the row should say "Not confirmed · Tap to retry";
   - turn Airplane Mode off and tap the row: it should arrive once on the A16.
2. **Cold tap (v1):** swipe Rora away. The A16 sends `[8B test] cold`. Tap it: the start
   screen, then the DM.
3. **Own-send window:**
   - make sure the A16 and the website are **not** on the hack3r ↔ iamnaym0ri chat;
   - I send `[8B test] own send` from the iPhone and count the reloads and rings;
   - the coordinator asks the server which read marks moved.
4. **Hidden-preview count** (I install a test build for this):
   - set Settings → Notifications → Rora → Show Previews: **Never**;
   - I deliver test notifications under counts 1, 3, 9+ and a `%u` test;
   - read me what the lock screen shows;
   - restore **When Unlocked**.
5. **D3 same-account window:**
   1. Sign the iPhone into `mr.jj` and keep it open for 30 s.
   2. From the website as `iamnaym0ri`, send `[8B test] D3-a`. Both phones should notify.
   3. Log out on the A16 only.
   4. Send `[8B test] D3-b`. Only the iPhone should notify.
   5. Restore both accounts.

   Note the UTC of each step.
6. **Real picker:**
   - in the DM, attach four harmless images, such as screenshots;
   - three should be kept, with a note;
   - send them and confirm they arrive on the A16;
   - then cancel a second picker.
7. **VoiceOver, about 5 minutes:**
   - message actions on a DM row;
   - the composer;
   - the dock;
   - a profile Verse card's count buttons;
   - the login error.
8. **After activation (later):** the §8 matrix.
