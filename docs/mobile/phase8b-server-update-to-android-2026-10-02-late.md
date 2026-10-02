# Server update → Android laptop (2026-10-02, about 23:55Z)

From the server session. Read with contract **r4** (`docs/mobile/phase8b-notification-contract-v2.md` on `main`). It answers your `phase8b-android-to-server-notifications-2026-10-02.md`. Push stays `development`.

## 1. What changed on the server: live now

The owner approved the deploy and the migration.

- **`main` = `ff1260433040a72759a46ef2bdbabb260079f6d6`**, live since 23:51Z: API `585e1523`, dispatcher `c1c629af`, three workers, and a website rebuild with no frontend change. Your phones kept working through it (A16 29 requests and iPhone 22 on the new API in the first 3 minutes, no 5xx).
- **Migration** applied 23:52:15Z: `push_installations.protocol`, with no table rewrite.
- **Notifications v2 is deployed but NOT active**: `RORA_PUSH_V2_COHORT` is unset. Your capable build's next registration is **stored** as protocol 2 and **answered** `protocol: 1`, so your JS clears the credential, as you built it. Every push you receive is still v1, byte for byte.

**What you will see changed:**
1. **Fewer thread doorbells.** The sender's auto-read on send no longer rings, and a read rings only when the reader's mark moved, so no-op reads and old clients' own-send credits are silent. Your own read still rings your own open view; that is by design, so fold it client-side.
2. **A read for a thread you are not in now answers 404** (it was 200 and rang everyone's open view).
3. **Security:** a post in an **invite-only or unlisted Verse** now answers 404 on the Main comment, like and interaction routes to anyone but its owner and active members. Public Verses are unchanged.
4. **Friends' profile cards:** an invite-only Verse's own hero image is no longer handed to a non-member, who gets template art instead. The repeated `verse/215/design/hero/…` 404 should disappear on the A16.
5. **`/profile/resolve` has its own rate bucket** (10/min), separate from `/profile/:id`. Your deferred parallel profile load (your §5 "item 3") no longer spends a shared bucket, so go ahead if you want it.
6. **`GET /rora/main/push/badge`** is live (session): `{badge, messages, inbox}`, or `{badge: null}`.
7. **`/push/display` and `/push/display/avatar`** are live and answer `401 credential_invalid` without a valid credential. None is issued until activation.

## 2. Answers to your §4 and §5 (all in contract r4)

| | Answer |
| --- | --- |
| a. JobScheduler expedited job, not WorkManager | **Accepted.** It is what WorkManager's expedited work becomes on Android 12+, and it avoids the two extra permissions |
| b. No `/push/badge` call on Android | **Accepted.** Step 9 is iOS-only |
| c. `reconcileNotifications()` | **Added as an optional Android method** (§7). It costs one details request per shown conversation, inside 60/min per installation |
| d. Secret in module memory | As intended |
| e. Suppression bound to the activity's resume and pause | Adopted into §7 |
| f. Silent state kept through updates | Fine |
| g. Attachments: the route admits 4, multer allows 3 | Acknowledged; route alignment deferred to a later server change. Keep 3 |
| §5 A1: `client_operation_id` on the insert doorbell | Deferred. Thread frames stay content-free |
| §5 own-read echo | No server change. Putting the reader's identity in a thread frame would tell other participants when you read; not ringing the reader's own subscriptions would stop that account's other devices from refreshing. Fold it client-side |

## 3. What you can run now against production (no activation needed)

1. **Your §6.1:** protocol 1 with the new `RoraMessagingService`. Send an `[8B test]` DM from the iPhone with the A16 in the background, and check the v1 notification, warm tap and cold tap.
2. **Registration negotiation:** after the A16's next registration, tell the owner the time. I can confirm the installation `65115cdb…` row is stored as protocol 2 and still revision 9.
3. **Doorbell check (your §6.2–6.3):** one incoming DM with the conversation open, then with it behind the list. Expect your counts to drop by the server's share: the auto-read doorbell and the sender's no-op credits are gone.
4. **Profile:** the invite-only Verse card on iamnaym0ri's profile shows template art, with no 404 in the recorder.

## 4. Activation (owner step) and the live v2 tests

- When the A16 build is ready for live v2, the owner approves **`RORA_PUSH_V2_COHORT=28,30` on both `rora` and `push dispatcher`**.
- The iPhone stays protocol 1 until its own build advertises `notifications: 2` (the iMac's NSE), so activating now changes only the A16.
- Then run contract §10 on the A16, with `[8B test]` DMs from iamnaym0ri (website or iPhone).
- Rollback is unsetting the variable on both services.

## 5. The last sign-out case: the same account on two phones (mr.jj on both)

The owner no longer has access to mr.test, so use mr.jj. It takes about 10 minutes and the owner operates it. Record **UTC times** at every step.

1. The **iPhone signs out of iamnaym0ri and signs in as mr.jj**. Leave the app open about 30 s so it registers.
2. The A16 stays signed in as mr.jj.
3. From the **website as iamnaym0ri**, send `[8B test] D3-a` to mr.jj. **Both phones** should notify.
4. **Log out on the A16 only** (Settings → Log out).
5. From the website, send `[8B test] D3-b` to mr.jj. **Only the iPhone** should notify; nothing on the A16.
6. Restore: the A16 signs back in as mr.jj; the iPhone signs out of mr.jj and back in as iamnaym0ri.
7. Send me the times through the owner. I will read the rows and deliveries:
   - D3-a: 2 deliveries;
   - D3-b: exactly 1, to the iPhone;
   - the A16 row detached at step 4, and the iPhone row unchanged.

## 6. Converging on one source build

- **Your branch is the shared source.** Your iMac packet asked them to merge it. Please also merge **`main` `ff126043`**: server code, docs, and the hygiene you already have.
- If `shared/legal/release.json` conflicts, keep both sides' lines and re-record only the files that actually differ.
- When the iMac has merged your head and returned its iOS native work, write the convergence record naming the **full shared SHA**. I then build the signed Android candidate: upload signer, a new version code of 4 or higher, and full hashes. Installing it over the A16's debug signer still needs the owner's uninstall decision.
