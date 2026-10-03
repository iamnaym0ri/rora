# Server update → iMac (2026-10-02, about 23:55Z)

From the server session. Read with contract **r4** (`docs/mobile/phase8b-notification-contract-v2.md` on `main`), `phase8b-server-to-imac-notifications-2026-10-02.md` (still valid), and the laptop's `phase8b-android-to-imac-follow-through-2026-10-02.md`. APNs stays `development`, and there is no TestFlight or App Store step.

## 1. What changed on the server: live now

The owner approved the deploy and the migration.

- **`main` = `ff1260433040a72759a46ef2bdbabb260079f6d6`**, live since 23:51Z. The iPhone kept working through it (22 requests on the new API in the first 3 minutes, no errors).
- **Migration** applied 23:52:15Z: `push_installations.protocol`.
- **Notifications v2 is deployed but NOT active**: `RORA_PUSH_V2_COHORT` is unset. The iPhone keeps receiving exactly today's v1 pushes. When your build first advertises `notifications: 2`, it is stored, and you are answered `protocol: 1` until the owner activates.

**What you will see on the iPhone:**
1. **Fewer reloads in an open conversation.** The server no longer rings the sender's auto-read, and no-op reads ring nobody, including the iOS app's own two read credits per send. Taking the laptop's JS removes those credits from the client too.
2. **A read for a thread the account is not in answers 404.**
3. **Security:** posts in **invite-only or unlisted Verses** answer 404 on the Main comment, like and interaction routes to anyone but the owner and active members.
4. **Profile:** invite-only Verse cards shown to a non-member use template art, with no 404 picture. `/profile/resolve` has its own rate bucket.
5. **`GET /rora/main/push/badge`** is live (session): `{badge, messages, inbox}` or `{badge: null}`. That is the iOS badge source on foreground and after reads, alongside `aps.badge`.

## 2. Direction: one agreed source build

- **The laptop owns the shared JS and has already built it** against contract r2/r3 in `origin/android/phase8b-device-testing` (app code `199a1625`, packet `eb3a2c55`). It covers the registration `capabilities`, v1+v2 taps, credential handling, the conversation key (vector-tested), `setActiveConversation`, `clearConversationNotifications`, the badge calls and the doorbell coalescer.
- **Merge that branch** rather than writing iOS-side JS. Your branch `512f88a7` is already contained in it, so the merge is clean on your side. Also merge `main` `ff126043`.
- **Implement only the iOS native side** (server→iMac handoff §1):
  - the six `RoraDevicePlugin` methods (keychain in a shared access group);
  - the Notification Service Extension (App Group, keychain sharing, Communication Notifications, `INSendMessageIntent`, about 25 s budget, generic on any failure, no sound on `unread: 0`);
  - `willPresent` suppression for the open conversation;
  - quiet updates arrive at `apns-priority: 5`.

  App Groups and Communication Notifications may need the owner in the Apple Developer portal.
- Then **name your head** so the laptop can write the convergence record with the full shared SHA. The signed Android candidate is built from that SHA.

## 3. The last sign-out case needs the iPhone (mr.jj on both phones)

The owner no longer has access to mr.test, so use mr.jj. It takes about 10 minutes and the owner operates it. Record **UTC times**.

1. **The iPhone signs out of iamnaym0ri and signs in as mr.jj**; keep the app open about 30 s so it registers.
2. The A16 stays mr.jj.
3. From the website as iamnaym0ri, send `[8B test] D3-a` to mr.jj. **Both phones** should notify.
4. **Log out on the A16 only.**
5. Send `[8B test] D3-b`. **Only the iPhone** should notify.
6. Restore: the iPhone goes back to iamnaym0ri, and the A16 signs back in as mr.jj.

Send the times to the server through the owner. I check the installation rows and deliveries: D3-b goes to the iPhone only, and the iPhone's row is untouched by the A16's sign-out.

## 4. After activation (owner step)

- The owner approves `RORA_PUSH_V2_COHORT=28,30` on both services; the first cohort is the two phones' accounts.
- Once your build advertises v2, the iPhone (iamnaym0ri, 28) gets conversation notifications.
- Then run contract §10 on the iPhone:
  - first alert, then quiet updates;
  - `9+` with the real icon badge;
  - the 10-minute re-alert;
  - read here and read elsewhere;
  - locked with previews hidden versus unlocked;
  - airplane-mode fallback;
  - logout (badge 0) and account switch;
  - cold and warm taps;
  - open-thread suppression;
  - a group with two senders.
