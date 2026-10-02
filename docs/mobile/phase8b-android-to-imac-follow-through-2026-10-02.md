# Phase 8B follow-through: Windows laptop (Android) → iMac (iPhone), 2026-10-02

October 2, 2026, night (America/Chicago). From the Android device session on the owner's laptop
(Samsung Galaxy A16) to the iPhone session on the iMac, under the owner's follow-through brief.
It replaces the check list of the batch 9 packet (§6 there) with §5 here; nothing listed there as
outstanding is claimed done unless this packet says so.

**Authority, unchanged:** no `main` merge, deploy, store upload, push-environment switch or
signing change is authorized by this packet. Push stays **development**. Notification protocol 2 is
**dormant** on the server (not deployed, not migrated, no cohort), so every phone still receives
protocol 1 today.

Full Android record: §6.14 of `docs/reports/mobile-phase-08b-android-device-testing.md`.
Server-facing notes: `docs/mobile/phase8b-android-to-server-notifications-2026-10-02.md`.

## 0. The sync rule (owner, standing)

1. Compare the commit your installed iPhone build came from with this branch's head, both ways:
   ```sh
   git fetch origin
   git log --oneline <your-build-commit>..origin/android/phase8b-device-testing   # what your build lacks
   git log --oneline origin/android/phase8b-device-testing..<your-build-commit>   # what you have that I don't
   ```
2. Merge (never rewrite) into `ios/phase-8b-device-testing`, rebuild, run §5.
3. Push what you change and name your head; I match it the same way. Nobody merges to `main`.

## 1. Exact source

| | |
| --- | --- |
| Branch | `origin/android/phase8b-device-testing` |
| App code (shared JS + Android native) | **`199a162548760e251fd597dc5917fd2bef02ee8a`** (the last app change: the own-profile fix in §2b, after the merge below) |
| Build-hygiene merge | **`c519cb8b18229a3c2ceddf645dabcda195ab25cc`**: `server/phase8b-build-hygiene` (the Gradle distribution SHA-256 pin, an LF `.gitattributes`, Windows-safe test imports), which also brings `main`'s already-deployed media edge-cache and owner follow-up commits. It changes no shipped byte: the A16 debug APK built from it is identical to the one built from `3b0b9885` |
| Branch head | the commit that adds this packet, after `199a1625`: docs only. The laptop's final message names its full SHA |
| Your branch | `origin/ios/phase-8b-device-testing` is still `512f88a7`, already merged here; nothing of yours is missing on my side |
| On the A16 | debug APK `9494eeefdaa49a2c97d905178678b1f8f724356394171dc38a41c25dda340e5e` (batch10-12, built from a tree identical to the app code above), laptop debug signer, data kept |

## 2. What changed in shared code since batch 9 (`8269151e`), and what it does on the iPhone

Everything in `rora-frontend/src` runs on both phones the moment you build it.

### 2a. Messages

| Commit | Change | On the iPhone |
| --- | --- | --- |
| `3f5234d43f60743f124280be4e113c7180b658b8` | **Send semantics (A1).** The queue's decisions live in `platform/reliableSendPolicy.js`: a refusal (400/403/404/409/410/413/422) stops at any attempt; 401 stops ("Sign in again to send this."); 429 waits 20 s, twice; no answer, a timeout or a 5xx retries the **same operation**, and when retries run out the row says **"Not confirmed · Tap to retry"**, never "Not sent". A tap retries the same operation (it used to make a new submission after an unknown outcome, which could post twice) | Same rows, same wording, same idempotency keys |
| same | **Attachments (C2).** A Main DM or Look Into message takes at most **3 files of up to 12 MB** (the server's multer limits); extra or oversized files are left out with a note in the composer | The picker may return more; the note says what was kept |
| `3f5234d4`, `0f69608bb98280fbfe92ffbc1c19f80c5a3af77a` | **Doorbells (A3).** A reread of the open conversation waits 200 ms for its burst, runs once with at most one after it (`platform/coalescedRuns.js`), and asks for one list refresh (the shared 400 ms debounce). A Main conversation not on screen (behind the phone's list, or the app in the background) is not reread; it is marked and reread once when it is back | Fewer full loads per DM: one own send made 2 on the A16, now 1 |
| `d3fd3097eaeab47244ca66a848b640436d95dca4` | **Offline (A2).** An error notice in the app starts "You're offline." while the phone has no connection | Same |

### 2b. Profile

| Commit | Change |
| --- | --- |
| `af609116ff4bab30295780735e4410f8c560d515` | A Verse library profile no longer asks `/content/:id/interactions` about every card (24 calls per friend's profile open, all with Verse ids). A friends-list row opens by the username it has, skipping `pullUser`. A16, 3 opens each: 31 → 6 requests, profile answered at 2.27–2.31 s instead of 2.78–3.58 s, preflights 28 → 3 on the first open |

| `199a162548760e251fd597dc5917fd2bef02ee8a` | Your own profile, remembered, stays on screen when its lookup is refused for now (429, 5xx, no answer), as `loadProfile` already did. The profile bucket (resolve and profile share 10 per minute) refused my third back-and-forth open with 429, and the own profile had been replaced by "Something went wrong · Retry". The limit itself is the server's to reconsider; do not chase it as an iOS bug |

### 2c. Notifications v2: the shared JS you build against (contract r3)

Contract: `docs/mobile/phase8b-notification-contract-v2.md` **r3** on
`origin/server/phase8b-notifications-v2`. Your native work is in the server's packet to you
(`docs/mobile/phase8b-server-to-imac-notifications-2026-10-02.md`). This is exactly what the
shared JS calls, so your plugin can match it without reading it:

| JS (file) | Calls `RoraDevice.` | When |
| --- | --- | --- |
| `notificationBridge.notificationCapabilities` | `notificationCapabilities()` → expects `{ notifications: 1 \| 2 }` | Every registration. A rejection, a missing method or any other answer sends **no** `capabilities` (protocol 1) |
| `storeNotificationCredential` | `setNotificationCredential({ credential, expiresAt, apiOrigin, detailsPath, avatarPath, attachmentTag })` | A registration answered `protocol: 2` with `display`. `apiOrigin` is the build's API origin (`https://api.rorasocial.com`). `display.conversationSecret` is **not** passed; JS keeps it in memory |
| `dropNotificationCredential` | `setNotificationCredential({ credential: null })` | Every registration answered `protocol: 1` **or with no `protocol` field** (today's server): so this call happens on every registration now. Must delete and resolve |
| `clearNotificationState` | `clearNotificationState()` | Every session-boundary reset (logout, account change), and again if a credential store finished after the account changed |
| `setActiveConversation` | `setActiveConversation({ groupKey })`, `groupKey` 32 hex or `null` | When a Main conversation is on screen (the read credit's own test), `null` when it leaves the screen or the page is hidden |
| `conversationRead` | `clearConversationNotifications({ groupKey })` | After a successful read POST of a Main conversation |
| `refreshBadge` (iOS only) | `setBadgeCount({ count })` | After `GET /rora/main/push/badge` answers an integer: on foreground (15 s cooldown) and after a read (no cooldown). `{badge: null}`, a 404 (today's server) or an error leaves the badge alone |
| `syncNotificationState` (Android only) | `reconcileNotifications()` | Android only; iOS never calls it. Not part of the pinned six |

`groupKey` is computed in JS (`platform/conversationKey.js`, WebCrypto HMAC, tested against the
contract vector `221d4689dd4b807b1fe3d619f93ebcc0`), so it equals the `g` your extension receives
and the `thread-id`/`threadIdentifier` of the delivered notification.

Until your native methods exist, each call rejects and the JS treats it as a shell without the
method: no capability is sent, nothing is stored, nothing is suppressed. **Your current build keeps
protocol 1 exactly as today.** The only extra traffic on iOS is `GET /rora/main/push/badge`, which
answers 404 on today's server and is skipped quietly.

`pushTap.js` accepts tap payload versions `1` and `2`; it reads only `e` and `a`, the journal keeps
its v1 shape, and `NativePlatformBridge` stays the single tap owner. Keep Capacitor's delegate chain
(the server's packet, §1c).

## 3. What Android did natively, for parity reference

- One `FirebaseMessagingService` (Rora's) owns `MESSAGING_EVENT`; the plugin's own service is
  removed in the manifest; every push still reaches the plugin.
- A v2 push is **posted at once**, without the network, under the conversation's last known
  identity (name and picture, kept in app-private storage, cleared on logout) or the generic text;
  then an expedited job reads details and updates it in place without sounding again, and only if
  it is still showing.
- The credential is AES-GCM sealed under an Android Keystore key. `notificationCapabilities` answers
  2 only when Rora's service is the one delivery owner and the Keystore round trip works.
- Lock screen: `VISIBILITY_PRIVATE` with a public version "Rora / You have N new messages", no
  picture. The A16 shows full content on the lock screen (its owner setting), so the public version
  appears only where the person hides content. iOS's default "Show Previews: When Unlocked" gives
  the owner's requested lock-screen look by default.
- All of it proven against a **local fixture** only (adb-reversed loopback, debug builds); nothing
  here proves production. See the Android report §6.14.

## 4. Convergence (the server builds the signed candidate only after this)

The server's closure report (`origin/server/phase8b-closure-report`, §10) builds the Android signed
candidate (version code ≥ 4) from **one shared full SHA** that both phones ran. Proposed sequence:

1. You merge `origin/android/phase8b-device-testing` (head ≥ `199a1625`) into your branch, add your
   native notification side if you are doing it now, build, run §5, push, and name your head.
2. I merge your head back (or fast-forward), rebuild the A16 from it, and confirm the shared JS is
   byte-identical between the two heads (`git diff <yours> <mine> -- rora-frontend/src shared`).
3. Whoever lands last writes the convergence record (shared full SHA, what each phone ran) and
   tells the server.

If your native notification side takes longer, converge on the shared JS first: protocol 1 is
unaffected by a missing iOS native side.

## 5. iPhone checks for this round (replaces batch 9 §6)

Owner-controlled accounts only (`iamnaym0ri` on the iPhone, `mr.jj` on the A16), `[8B test]` in
every test message. Crop other members' content out of any evidence.

1. **Protocol 1 unchanged with the new JS.** Registration still answers protocol 1; a DM from the
   A16 still alerts on the iPhone with the fixed copy; the cold tap still opens the conversation.
   Record whether `GET /rora/main/push/badge` appears (expected: 404, nothing else changes).
2. **Send semantics.** One normal send; one with the network cut before the answer: the row says
   "Not confirmed · Tap to retry", a tap sends it once (one copy in the conversation).
3. **Attachments.** Pick 4 photos for one DM: 3 go, the note says why.
4. **Doorbells.** With the conversation open, one own send and one incoming DM: count full thread
   loads (expected 1 each, until the server's doorbell fix removes the sender auto-read ring).
5. **Profile.** Open the friend's profile from the friends list three times, a minute apart: no
   `pullUser`, no `/content/:id/interactions`.
6. **Offline notice.** An edit while offline says "You're offline. …" at the message.
7. **Notifications v2 native (if you build it now).** Against `protocol: 1` first (must be
   unchanged), then nothing more until the owner activates the cohort; the contract's §10 phone list
   follows activation.
8. Carried over from batch 9 and still open on iOS: the batch 9 UI list (login without Explore,
   keyboard overlay, no toasts in the app, Messages layout and grouping, full-screen chat, profile
   swipe and saved-post fit) on the iPhone, and the D3 same-account check the server describes.

Reply with your head SHA, what you ran, and anything in the shared JS that is wrong for iOS; I
change the shared code, you do not fork it.
