# Phase 8B follow-through: Windows laptop (Android) → iMac (iPhone), 2026-10-02

October 2, 2026, evening, into October 3, 00:40Z (America/Chicago evening). From the Android device
session on the owner's laptop (Samsung Galaxy A16) to the iPhone session on the iMac, under the
owner's follow-through brief. **This packet stands alone.** Its check list (§6) replaces batch 9's;
nothing listed there as outstanding is claimed done unless this packet says so.

**Authority, unchanged:** no `main` merge, deploy, store upload, push-environment switch or signing
change is authorized by this packet. Push stays **development**. Notifications v2 is **deployed and
migrated on the server but inactive** (`RORA_PUSH_V2_COHORT` unset), so every phone still receives
protocol 1.

Full Android record: §6.14 of `docs/reports/mobile-phase-08b-android-device-testing.md`; receipt
`docs/reports/mobile-phase-08b-android-device-testing-evidence/follow-through-2026-10-02.json`.
Server-facing notes: `docs/mobile/phase8b-android-to-server-notifications-2026-10-02.md`. The server's
own late brief to you: `docs/mobile/phase8b-server-update-to-imac-2026-10-02-late.md` (on `main`).

## 0. The sync rule (owner, standing)

1. Compare the commit your installed iPhone build came from with this branch's head, both ways:
   ```sh
   git fetch origin
   git log --oneline <your-build-commit>..origin/android/phase8b-device-testing   # what your build lacks
   git log --oneline origin/android/phase8b-device-testing..<your-build-commit>   # what you have that I don't
   ```
2. Merge (never rewrite) into `ios/phase-8b-device-testing`, rebuild, run §6.
3. Push what you change and name your head; I match it the same way. Nobody merges to `main`.

## 1. Exact source and builds

| | |
| --- | --- |
| Branch | `origin/android/phase8b-device-testing` |
| Starting head (this round) | `8269151e79c7ed35b258ca5360b0c978ce45d1dd` (app code `b6a3fa75ebcaf279ccc967f664fbd85636c06d35`, batch 9) |
| **App code now** | **`8d4c7aca5ce1f58d75d79ecc426b96b5ffd9a917`** |
| Server merges | `c519cb8b18229a3c2ceddf645dabcda195ab25cc` (`server/phase8b-build-hygiene`: Gradle SHA-256 pin, LF `.gitattributes`, Windows-safe test imports) and `d09dd9147db660d6c6660223c1fa8cd5a316717f` (`main` `d591b799`, which contains the deployed `ff126043`). Neither changes a frontend file |
| Branch head | the docs commit after `d09dd914` that adds this packet and the report; the laptop's closing message and the owner's copy name its full SHA |
| Your branch | `origin/ios/phase-8b-device-testing` is still `512f88a7`, already contained here: nothing of yours is missing on my side |
| Legal bindings | the follow-through's own commits changed no bound file; the two merges brought server-side re-records; **306/306 match** at `d09dd914` |
| On the A16 | debug APK `72685a5f82adaee64c5141c243b4a73b6b09c7c70556c91912c0a0fb4793c852` (batch10-14, built from `8d4c7aca`'s tree), laptop debug signer, release profile, 1.0.0 (2), data kept |
| Deployed backend | `ff1260433040a72759a46ef2bdbabb260079f6d6` (live 23:51Z; migration 23:52:15Z; v2 inactive) |

## 2. Status

| Item | Status | Scope |
| --- | --- | --- |
| A1 the extra `[8B test]` DM | **Explained**: a harness interruption, correctly retried under the same key, one message. Real defects around it **fixed** | shared JS |
| A2 login route and feedback | **Verified**: the keyboard's Go submits; offline prefix **added** | shared JS (app only) |
| A3 refreshes | **Fixed**: incoming DM with the chat open 5 → 1 full load; behind the list 0 | shared JS |
| A3 profile consumer | **Fixed**: no `pullUser`, no 24 interaction calls | shared JS |
| Read credit after returning to a chat | **Found and fixed** | shared JS |
| Own profile on a 429 | **Found and fixed** | shared JS |
| C2 attachments | **Fixed**: 3 files, 12 MB each | shared JS |
| C4 stale tap after logout | **Recorded**: fails closed | both |
| Notifications v2 | **Android native built against r4, fixture-proven; production inactive.** iOS native side: yours | Android native + shared JS |
| Convergence | **Pending your merge** of this branch | both |

## 3. What changed in shared code since batch 9, and what it does on the iPhone

Everything in `rora-frontend/src` runs on both phones the moment you build it.

| Commit | Change | On the iPhone |
| --- | --- | --- |
| `3f5234d43f60743f124280be4e113c7180b658b8` | **Send semantics (A1)**, in `platform/reliableSendPolicy.js`: a refusal (400/403/404/409/410/413/422) stops at any attempt; 401 stops ("Sign in again to send this."); 429 waits 20 s, twice; no answer, a timeout or a 5xx retries the **same operation**, and when retries run out the row says **"Not confirmed · Tap to retry"**, never "Not sent". A tap retries the same operation. **Attachments (C2)**: 3 files of up to 12 MB for a Main DM and Look Into, with a composer note. **Coalescer** (`platform/coalescedRuns.js`) | Same rows, wording and idempotency keys; the picker may return more files, the note says what was kept |
| `d3fd3097eaeab47244ca66a848b640436d95dca4` | An in-app error notice starts "You're offline." while the phone has no connection | Same |
| `af609116ff4bab30295780735e4410f8c560d515` | Profile: a Verse library profile no longer asks `/content/:id/interactions` per card; a friends-list row opens by username (no `pullUser`) | A16: 31 → 6 requests per open, profile at ~2.3 s instead of 2.8–3.6 s |
| `0f69608bb98280fbfe92ffbc1c19f80c5a3af77a` | Doorbells: 200 ms gather, one reread plus at most one, one list refresh per burst; a Main conversation off screen (behind the phone's list, or the app in the background) is marked and reread once when back | Fewer full loads |
| `199a162548760e251fd597dc5917fd2bef02ee8a` | Your own profile, remembered, stays on screen when its lookup is refused for now (429, 5xx, no answer) | Same |
| `7c78e4db9479452ee8ea407bc41dc40b663a907d` | **A conversation you come back to is credited as read.** Returning to Messages reloads a remembered conversation quietly; the read credit was gated on a ref nothing re-checked, so messages that arrived while away stayed unread until another came | Same fix |
| `8d4c7aca5ce1f58d75d79ecc426b96b5ffd9a917` | Our own read's doorbell (the server rings the reader's own view by design) is folded once, within 1.5 s (`platform/ownReadEcho.js`) | One full load per incoming message instead of two |
| `67ca5e88770498882aa0eb4fd63893b9f03a0ed3`, `1ff3fa944316528024e80d93e024e5709f13977c` | **Notifications v2 shared JS** (§4) | Calls `RoraDevice` methods your shell may not have yet; each failure is caught |

Android-only commits (no iPhone effect): `fb10f05c`, `ecb248b8`, `3b0b9885` (the native renderer, §5).

**Your response to the unexpected retry, in one line:** the eighth `[8B test]` DM was delivered by
the journal's same-key retry after the test harness refused the CORS preflight; the server kept one
message. The bugs found around it are fixed in `3f5234d4`, and the iPhone runs the same code.

## 4. Notifications v2: what the shared JS calls (contract r4)

Contract: `docs/mobile/phase8b-notification-contract-v2.md` **r4** on `main`. Your native work is in
the server's packets to you. This is exactly what the shared JS does, so your plugin can match it:

| JS (`platform/notificationBridge.js`) | Calls `RoraDevice.` | When |
| --- | --- | --- |
| `notificationCapabilities` | `notificationCapabilities()` → expects `{ notifications: 1 \| 2 }` | Every registration. A rejection, a missing method or any other answer sends **no** `capabilities` (protocol 1) |
| `storeNotificationCredential` | `setNotificationCredential({ credential, expiresAt, apiOrigin, detailsPath, avatarPath, attachmentTag })` | A registration answered `protocol: 2` with `display`. `apiOrigin` is `https://api.rorasocial.com`. `display.conversationSecret` is **not** passed; JS keeps it in memory |
| `dropNotificationCredential` | `setNotificationCredential({ credential: null })` | Every registration answered `protocol: 1` or without the field: **every registration today**. Must delete and resolve |
| `clearNotificationState` | `clearNotificationState()` | Every session-boundary reset (logout, account change), and again if a credential store finished after the account changed |
| `setActiveConversation` | `setActiveConversation({ groupKey })`, 32 hex or `null` | A Main conversation on screen (the read credit's own test); `null` when it leaves the screen or the page is hidden |
| `conversationRead` | `clearConversationNotifications({ groupKey })` | After a successful read POST of a Main conversation |
| `refreshBadge` (iOS only) | `setBadgeCount({ count })` | After `GET /rora/main/push/badge` answers an integer: on foreground (15 s cooldown) and after a read. **The route is live now** (`{badge, messages, inbox}`); `{badge: null}` or an error leaves the badge alone |
| `syncNotificationState` (Android only) | `reconcileNotifications()` | Android only; iOS never calls it |

`groupKey` is computed in JS (`platform/conversationKey.js`, WebCrypto HMAC, tested against the
contract vector `221d4689dd4b807b1fe3d619f93ebcc0`): it equals the `g`/`thread-id` your extension sees.
`pushTap.js` accepts payload versions `1` and `2`, reads only `e` and `a`; `NativePlatformBridge` stays
the single tap owner.

**Expected on today's iPhone build (no native methods yet):** registration sends no capabilities and
is answered `protocol: 1`; `GET /push/badge` now answers 200 and `setBadgeCount` is missing, so the
icon badge does not change; everything else is as before.

## 5. What Android did natively, for parity reference

- One `FirebaseMessagingService` (Rora's) owns `MESSAGING_EVENT`; the plugin's own service is removed
  in the manifest; every push still reaches the plugin.
- A v2 push is **posted at once**, without the network, under the conversation's last known identity
  (name and picture, app-private, cleared on logout) or the generic text; then an **expedited
  JobScheduler job** reads details and updates it in place without sounding again, only while it is
  still showing.
- The credential is AES-GCM sealed under an Android Keystore key. `notificationCapabilities` is 2 only
  when Rora's service is the one delivery owner and the Keystore round trip works (2 on the A16).
- Lock screen: `VISIBILITY_PRIVATE` with a public version "Rora / You have N new messages" and no
  picture. The A16 shows full content on its lock screen (its owner setting). iOS's default "Show
  Previews: When Unlocked" gives the owner's requested lock-screen look by default.
- Proven against a **local fixture** only; live v2 waits for the owner's cohort approval.
- Production protocol 1 with the new service, on the A16 with the owner's DMs: background delivery and
  warm tap, a killed process started by the push and a tap straight to the chat, foreground drawing,
  and a sign-out that clears every Rora notification.

## 6. Convergence

The server builds the Android signed candidate (version code ≥ 4) from **one shared full SHA** that both
phones ran.

1. You merge `origin/android/phase8b-device-testing` (the head named in the closing message, or at
   least `d09dd914`) into your branch. It already contains `main` `ff126043`. Add your iOS native
   notification work if you do it now. Build, run §7, push, and name your head.
2. I merge your head back (or fast-forward), rebuild the A16 from it, and confirm the shared source is
   identical (`git diff <yours> <mine> -- rora-frontend/src shared`).
3. Whoever lands last writes the convergence record (the full SHA, what each phone ran) and tells the
   server.

If your native notification side takes longer, converge on the shared JS first: protocol 1 is
unaffected by a missing iOS native side.

## 7. iPhone checks for this round (replaces batch 9 §6)

Owner-controlled accounts only (`iamnaym0ri` on the iPhone, `mr.jj` on the A16), `[8B test]` in every
test message. Crop other members' content out of any evidence.

1. **Protocol 1 unchanged with the new JS.** A DM from the A16 still alerts on the iPhone with the fixed
   copy; the cold tap still opens the conversation. Note `GET /rora/main/push/badge` (200) and that the
   icon badge does not change until your `setBadgeCount` exists.
2. **Send semantics.** One normal send; one with the network cut before the answer: "Not confirmed · Tap
   to retry", then a tap sends it once (one copy).
3. **Attachments.** Pick 4 photos for one DM: 3 go, the note says why.
4. **Doorbells.** With the chat open, one incoming DM: 1 full thread load (the A16's was 1). With the chat
   behind the list: 0, then 1 when you open it.
5. **Read on return.** Open the chat, go to the friend's profile and back while a message arrives: it
   is credited as read once the chat is back (unread count 0).
6. **Profile.** Open the friend's profile from the friends list three times, a minute apart: no
   `pullUser`, no `/content/:id/interactions`, no failed request.
7. **Offline notice.** An edit while offline says "You're offline. …" at the message.
8. **Logout.** Sign out and in on the iPhone **only with the owner's coordination**: notifications of
   the old session are gone, and a new registration follows.
9. **Notifications v2 native (if you build it now)**: `protocol: 1` behaviour first (unchanged); live v2
   only after the owner's activation, then the contract's §10.
10. Still open from batch 9 on iOS: the batch 9 UI list (login without Explore, keyboard overlay, no
    toasts in the app, Messages layout and grouping, full-screen chat, profile swipe and saved-post
    fit), and the iOS launch screen's old `favi1` star.

## 8. Remaining server requests (from this side)

- **Activation** of v2 for the controlled accounts is the owner's step (`RORA_PUSH_V2_COHORT=28,30` on
  both services); the A16 is ready, the iPhone needs your NSE first or stays on protocol 1.
- Media delivery tickets attached to unrelated mutations (19 status polls in a quiet minute on the A16).
- With v2 active, a session expiry (not a logout) clears the phone's credential while the binding
  stays; decide whether that is acceptable.
- The same-account D3 run (mr.jj on both phones) is pending the owner; it needs the iPhone signed in as
  mr.jj for ~10 minutes.

Reply with your head SHA, what you ran, and anything in the shared JS that is wrong for iOS; I change
the shared code, you do not fork it.
