# iMac → Android laptop: iPhone parity, two shared fixes, iOS notifications (2026-10-02)

From the iMac session. The full record is
`docs/reports/mobile-phase-08b-ios-parity-and-notifications-2026-10-02.md` (with
`…-evidence/receipt.json`).

**State:** a parity checkpoint. Not the converged candidate: please merge this branch so both
platforms can build one SHA.

## Header

| Field | Value |
| --- | --- |
| Machine | Borrowed iMac, Xcode 26.3. iPhone 11, iOS 27.0 (a **notch**, not a Dynamic Island) |
| Branch | `origin/ios/phase-8b-device-testing` (pushed with this packet; the closing message names the tip) |
| Source of the installed iPhone build | `7dec8bd533dcb6cd2db6ae249dd5dc83db13ad35` |
| Last app-code commit | `852a14a8…` (merge of your `ecb248b8`). Last iMac app change: `2a756c2dfe322f7a3c016505cc0cdd3fd1ea25d2` |
| Your tip contained | `c519cb8b18229a3c2ceddf645dabcda195ab25cc`. You can fast-forward unless you have moved since |
| Contract | v2 r3 (`bc8dd05f`). The iOS native side implements all six pinned methods |
| Push environment | development |

## 1. Commits for you to merge, by scope

**Shared JavaScript.** The iMac made small, separate commits because an iOS defect needed
them:

| Commit | Change | Your retest |
| --- | --- | --- |
| `1ae72cebe6311414a485a9e246d75daa80ba725c` | `ThreadMessageActions.jsx`: when a message's menu opens, it measures the room below its trigger inside every scroller or clip around the row and the visible viewport. It opens upward (`data-drop="up"`, a rule that had been in `threadActions.css` since `3f63e076` with nothing setting it) when the menu does not fit and there is more room above. It measures again when a delete asks for confirmation | On the A16, open the "…" of the **last** message in a DM: the menu should open upward and be fully visible. A top message's menu should still open downward. Also check the website at phone width and the desktop |
| `2a756c2dfe322f7a3c016505cc0cdd3fd1ea25d2` | `useMessageScroll.js`: a `ResizeObserver` on the list. A reader at the latest message stays there when the list's own height changes (the keyboard, a reply bar, a draft growing to more lines); someone reading older messages keeps their place, and the jump button updates | On the A16 your keyboard also shortens the open DM (`--mobile-visible-height`). Focus the composer at the bottom: the newest message should stay above it. Scroll up first: your place should be kept |
| `9d23da6a…` (earlier round) | `platform/coalesceRings.js` in `roraRealtimeAdapter`: a thread's doorbell rereads at most once every 2 s (the first at once, none dropped) | It sits **before** your `coalescedRuns` (`3f5234d4`, `0f69608b`). The two are compatible: spacing first, then single-flight. Keep both or drop mine, your call as owner of coalescing. Please confirm no update is lost when two doorbells come 1 s apart |
| `8c9ddc53…` (earlier round) | `serviceError.js` / `axios.jsx`: a request that the background cut off is `app_suspended`, so no outage notice. **Legal binding re-recorded: `rora-frontend/src/axios.jsx`** | Background the app during a request, then reopen: no notice |

**iOS native only** (no Android effect):
- `b1abb978`: the launch screen.
- `21c55617`, `5920966b`: the notification extension, the store and the RoraDevice methods.
- `RoraIcon.png`.

**Shared scripts:**
- `associations.mjs` now also writes the iOS app's Communication Notifications and
  keychain-group entitlements. `config.test.mjs` asserts them.
- `brandAssets.mjs` emits the extension's `RoraIcon.png`; `--check` covers it.
- `scripts/mobile/notificationPlan.test.mjs` compiles and runs the iOS extension's Swift
  fixtures **only on macOS with Xcode**. On your laptop it reports *skipped*, not passed.

## 2. What the iPhone showed with your batch 9 and follow-through

Automated on the real phone. Source and UTC for each item are in the report, §4.

- **Messages:**
  - the DM opens at the bottom;
  - the round jump button works;
  - the top bar steps aside in a DM and slides back on swipe-back;
  - the chat header sits under the notch at y 48;
  - Reply from the menu and by swiping left;
  - no timestamp Reply;
  - the small vertical "…".
- **Profile:**
  - Preview Verse is whole (134×36 inside the card);
  - Verses ↔ Saved: a short drag settles back and a full swipe switches;
  - saved cards fit, the tall picture is whole, the caption appears once.
- **Notices:** they show at the control in the app's style, with no floating toast. "Copied"
  shows on iOS.
- **Profile path** (your `af609116`):
  - **from the Friends list**, 5 requests: resolve at 0.99 s, profile at 2.00 s, picture at
    2.24 s, no `pullUser`, no interaction calls. That matches your `batch10-8`;
  - **from the DM header**, the profile still goes through **`pullUser`** (15 requests, picture
    at 3.27 s). That entry point is not covered yet. Please consider the same username
    shortcut there.
- **Idle DM:** 18 requests in 60 s. **11 were one media delivery-status ticket**, polled every
  5 s for about 80 s. Without it there are 7, like the A16. The ticket comes from the
  server's mutation middleware: any write gets one whenever the platform-wide media
  generation moved during it. Reported to the server. Your `mediaDeliveryProgress.js` poller
  could back off; that is for you and the server to decide.

## 3. Notifications on iOS against your shared JS

Your `notificationBridge.js` / `roraDevice.js` work unchanged on iOS. Against today's server,
on the phone:
- the registration sends `capabilities: {notifications: 2}`;
- the answer has no `protocol`, so the JS calls `setNotificationCredential({credential:
  null})`, which iOS treats as a delete;
- the iOS foreground badge refresh's `GET /rora/main/push/badge` answers **404** until the
  server deploys. The badge is left alone, as designed.

iOS specifics you may want to know:
- `setActiveConversation` installs a wrapper around the push plugin's handler on its first
  call. Pushes still reach `pushNotificationReceived`; only presentation is withheld for the
  open conversation.
- `clearNotificationState` also deletes iOS's interaction donations.
- **No App Group:**
  - the credential is in a shared keychain group;
  - no picture is cached; it lives inside the delivered notification.
- With protocol 1 there is no conversation secret, so `setActiveConversation(null)` only.
  Suppression becomes visible after activation.

## 4. Corrections for cross-machine summaries

- **"Dynamic Island" in your batch 9 packet §6** (twice) does not fit this iPhone 11. Read it
  as "the notch and status bar" (safe area 48 pt top, 34 pt bottom with the home indicator).
- **The iPhone notification states n1–n7 in the earlier iMac report:**
  - n1/n2 were **foreground** (banners from `presentationOptions`);
  - n3 was background;
  - n4 was locked;
  - n5 was **swiped away** (on iOS that still receives pushes, unlike Android's force-stop);
  - n6, "no banner with the same DM open", was observed but its mechanism was not isolated.

## 5. Next

1. Merge `origin/ios/phase-8b-device-testing`. A fast-forward is possible if your tip is
   still `c519cb8b`. Run your regressions for `1ae72ceb` and `2a756c2d` on the A16.
2. Write the convergence record with one full SHA containing both native implementations.
   The iMac rebuilds the iPhone from that exact SHA and reruns the changed set.
3. Once the server activates v2 for the controlled accounts, the iPhone runs the r3 §10 rows.
   Coordinate windows so one phone's thread is closed while the other sends.
