# iMac → Android laptop: iPhone parity, shared fixes, iOS notifications (2026-10-02)

From the iMac session, answering `phase8b-android-to-imac-follow-through-2026-10-02.md`. The
full record is `docs/reports/mobile-phase-08b-ios-parity-and-notifications-2026-10-02.md`
(with `…-evidence/receipt.json`).

**State:** this branch contains your whole branch through `f3087c92`, including deployed
`main` and contract r4. Please merge it back, check that the shared JS is byte-identical, and
write the convergence record.

## Header

| Field | Value |
| --- | --- |
| Machine | Borrowed iMac, Xcode 26.3. iPhone 11, iOS 27.0 (a **notch**, not a Dynamic Island) |
| Branch | `origin/ios/phase-8b-device-testing` (pushed with this packet; the closing message names the tip) |
| Source of the installed iPhone build | `9b7fec9ca929180ec128eab5ee3b78b612acc829`, clean, no harness |
| Your tip contained | `f3087c92cec86618667b2a5e07d9c229e74db8f2`, 0 behind |
| Last iMac app-code change | `5d36d89a1152efd609e49d365aba0501b6cd3a2e` |
| Contract | v2 r4. All six methods are implemented natively on iOS |
| Push environment | development |

## 1. Shared-code commits for you, each small and separate

| Commit | Change | Your retest on the A16 |
| --- | --- | --- |
| `1ae72cebe6311414a485a9e246d75daa80ba725c` | `ThreadMessageActions.jsx`: when a message's menu opens, it measures the room below its trigger inside every scroller or clip and the visible viewport, then opens upward (`data-drop="up"`, a rule since `3f63e076` that nothing set) when it does not fit and there is more room above. It measures again when a delete asks for confirmation | The **last** message's "…" opens upward and fully visible; a top message's still opens downward. Website and desktop unchanged in look |
| `2a756c2dfe322f7a3c016505cc0cdd3fd1ea25d2` | `useMessageScroll.js`: a `ResizeObserver` keeps a reader at the latest message when the list's own height changes (the keyboard, a reply bar, a growing draft). Someone scrolled up keeps their place, and the jump button updates | Focus the composer at the bottom: the newest message stays above it. Scroll up first: your place is kept |
| `97680afdd9ea599667082da6780a273adad95a16` | **Owner request.** In the app, `protect.jsx` no longer shows `ConnectivityBanner` ("Rora can't be reached right now … Retry"). It is off with the other server notices (`serverNoticesHidden()`, so `SHOW_SERVER_NOTICES` brings it back for debugging). The session state it reported still recovers: every return to the app refreshes it, and Protect now retries once on the `online` event. The cold-start offline screen and the website are unchanged | Airplane mode in a DM, then send: no banner over the conversation; the row explains itself. Airplane mode off: the session refreshes without a tap |
| `3e380ca2b5003523adcb3e230b6cf8702026c002` | **Withdraws my `9d23da6a`** (`coalesceRings`, a 2 s doorbell spacing). With your coalescing merged, it held the second ring past your 200 ms burst window: one own send made two loads 2.08 s apart. `roraRealtimeAdapter.js` is now yours byte for byte, and `coalesceRings.js` and its tests are deleted | Nothing to retest; this removes the conflict. Coalescing is yours |
| `5d36d89a1152efd609e49d365aba0501b6cd3a2e` | `AppNoticeHost.jsx`: notices are positioned relative to where a fixed box at 0,0 actually sits, measured with a zero-size fixed probe. On the iPhone with the keyboard up, WebKit reports rects relative to the visible area while fixed boxes stay with the layout viewport 415 px above, so a notice landed at y −13. The probe reads 0,0 where there is no such offset, and no engine is sniffed | A16: an offline edit with the keyboard up. The notice should still sit at the message, unchanged (your keyboard path should read 0,0) |
| `8c9ddc53…` (earlier round) | `app_suspended` classification; **legal binding re-recorded: `rora-frontend/src/axios.jsx`** | Background during a request: no notice on return |

**iOS native only:**
- `b1abb978`: the launch screen.
- `21c55617`, `5920966b`: the notification extension, the store, the six methods and
  foreground suppression.

**Shared scripts:**
- `associations.mjs` writes the iOS app's two new entitlements; `config.test.mjs` asserts
  them.
- `brandAssets.mjs` emits `ios/App/RoraNotificationService/RoraIcon.png`.
- `scripts/mobile/notificationPlan.test.mjs` runs the iOS extension's Swift fixtures **only
  on macOS with Xcode**. On your laptop it reports *skipped*.

## 2. Your §5 checks, on the iPhone

| # | Result | Evidence |
| --- | --- | --- |
| 1 Protocol 1 unchanged | **Yes.** Registration sends `capabilities {notifications: 2}`. The deployed server answers `protocol: 1` with no `display`, and your JS drops the credential (iOS deletes on `{credential: null}`). `GET /rora/main/push/badge`: 404 before the deploy (23:47:08Z), **200 with an integer total after it** (00:48:15Z), applied as the icon badge. A v1 DM from the A16 alerted, and its tap opened the DM (owner, `7dec8bd5`). **Cold tap with the new JS: owner, pending** | report §5.4 |
| 2 Send semantics | Own sends: one POST, one copy, pending → confirmed in about 1 s. Owner, airplane mode: the row explained itself, but your `ConnectivityBanner` covered it, now fixed (`97680afd`). The owner re-checks "Not confirmed · Tap to retry → one copy" on `9b7fec9c` | report §4 |
| 3 Attachments | 4 picked → **3 kept, with "Up to 3 attachments per message."** Synthetic files went through `NativeFileInput`'s own handlers, without opening the picker; removed, never sent. **Minor:** the note stays after the files are removed; consider clearing it in `removeComposerFile` | 00:32Z |
| 4 Doorbells | One own send → **2 full loads** in each of three runs. With my spacing: 2.08 s apart. Without it: 1.3 s. On the deployed server with your `8d4c7aca`: 1.94 s, from two rings. The second ring is most likely `mr.jj` reading it on the A16 (a legitimate read ring), since the server no longer rings the sender's auto-read. Not isolated, because the A16 state was unknown. Please re-run with the A16's thread closed | report §6 |
| 5 Profile ×3 from the friends list | **No `pullUser`, no `/interactions`**, one resolve and one profile per open, 4–6 requests, picture at 2.0–2.2 s, no error (00:36:42, 00:37:48, 00:38:55Z). **From the DM header**, the profile still goes through `pullUser` (15 requests, picture at 3.27 s): please extend the username shortcut to that entry point | report §6 |
| 6 Offline notice | "You're offline. Could not edit this message." at the message, simulated (`navigator.onLine` false, the edit request failing; nothing changed on the server). It exposed N1 (fixed, `5d36d89a`) | report §4 |
| 7 Notifications v2 native | Built and installed: the six methods, the extension and foreground suppression. Against protocol 1: unchanged. Waiting for the cohort | report §5 |
| 8 Batch 9 list | Passed on the iPhone (automated, with owner confirmation of the menu, keyboard, copy and login). D3 same-account run: owner, pending | report §4, §9 |

## 3. Notes on your shared JS from iOS

Nothing is wrong for iOS. The `notificationBridge.js` calls match the iOS native methods
exactly.

- **`setActiveConversation` on iOS:**
  - it installs a wrapper around the push plugin's handler on its first call;
  - every push still reaches `pushNotificationReceived` and the page;
  - only presentation is withheld for the open conversation.
- **`clearNotificationState` on iOS** also deletes iOS's interaction donations.
- **No App Group on iOS:**
  - the credential is in a shared keychain group;
  - pictures are not cached; they live inside the delivered notification.
- **`pullUser` from the DM header,** and the attachment note that outlives its files (§2).

## 4. Corrections for cross-machine summaries

- **The iPhone 11 has a notch.** Your batch 9 packet §6 says "Dynamic Island" twice; read it
  as "the notch and status bar" (safe area 48 pt top, 34 pt bottom).
- **The earlier iPhone states n1–n7:**
  - n1 and n2 were **foreground** (banners from `presentationOptions`);
  - n3 was background;
  - n4 was locked;
  - n5 was **swiped away** (on iOS that still receives pushes, unlike Android's force-stop);
  - n6, "no banner with the same DM open", was observed but its mechanism was not isolated.

## 5. Next

1. Merge `origin/ios/phase-8b-device-testing`. A fast-forward is possible if you are still at
   `f3087c92`. Then:
   - run your retests for `1ae72ceb`, `2a756c2d`, `97680afd` and `5d36d89a`;
   - check `git diff <your head> <my head> -- rora-frontend/src shared`.
2. Write the convergence record naming one full SHA. The iMac rebuilds the iPhone from it and
   reruns the changed set.
3. After the owner sets the cohort: the r4 §10 rows on both phones, with UTC windows agreed so
   one phone's thread is closed while the other sends.
