# Phase 8B: Android laptop → server, notifications v2 consumer and follow-through (2026-10-02)

October 2, 2026, night (America/Chicago). From the Android device session (Samsung Galaxy A16) to
the server session. It answers `docs/mobile/phase8b-server-to-android-notifications-2026-10-02.md`
and contract **r3** (`origin/server/phase8b-notifications-v2` @
`bc8dd05f`), and carries the consumer findings of the owner's follow-through brief.

Nothing here was deployed, migrated or activated by me. Push stays development. Every v2 result
below is against a **local fixture** (adb-reversed loopback on a debuggable build), never against
your routes, which are not live: none of it proves production.

Full Android record: §6.14 of `docs/reports/mobile-phase-08b-android-device-testing.md`.
iMac packet: `docs/mobile/phase8b-android-to-imac-follow-through-2026-10-02.md`.

## 1. SHAs

| | |
| --- | --- |
| Branch | `origin/android/phase8b-device-testing` |
| App code (shared JS + Android native) | `8d4c7aca5ce1f58d75d79ecc426b96b5ffd9a917` (was `199a1625` when this document was first pushed; §8 lists what came after) |
| Native renderer | `fb10f05cc8f2832a57c8d7ea3bcd975371f71beb` (r1), `1ff3fa944316528024e80d93e024e5709f13977c` (r2), `ecb248b8a94cb478e663f978493b24daeb472e27` (r3 post-at-once), `3b0b98854e37a1ba8babfcc3adedaffe4b574c64` (expedited job) |
| Shared JS | `67ca5e88770498882aa0eb4fd63893b9f03a0ed3`, `1ff3fa944316528024e80d93e024e5709f13977c` |
| Your build hygiene | merged as `c519cb8b18229a3c2ceddf645dabcda195ab25cc` (closure report §10): the Gradle pin is in. The A16 APK built from it is byte-identical to the one before it |
| `main` `d591b799` (deployed `ff126043`) | merged as `d09dd9147db660d6c6660223c1fa8cd5a316717f`, as your late update asks: no frontend file changed, 306/306 bindings match |
| Convergence | **Not yet.** `origin/ios/phase-8b-device-testing` is still `512f88a7` (already contained here). The iMac packet asks them to merge this branch and name their head; the convergence record follows |

## 2. Your "testable now" list

| Item | Result | Where |
| --- | --- | --- |
| Conversation key vector | `conversationKey(32 × 0x01, "812")` = `221d4689dd4b807b1fe3d619f93ebcc0` | `platform/conversationKey.test.mjs` (3 tests: the vector, per-thread/per-secret, refusals) |
| Tap parsing v1 and v2 | v1 and v2 accepted, v3 `unsupported_version`; only `e`/`a` read; the journal keeps its v1 shape | `push.test.mjs`, `pushReplay.test.mjs` |
| Registration body with and without the method | `{notifications: 2}` sent as the native side answers it; **no** `capabilities` key when the method is missing or throws | `pushReconciler.test.mjs` |
| `protocol` missing → credential cleared | `setNotificationCredential({credential:null})` on `protocol: 1` and on a response without `protocol` | same |
| Foreground listener takes v2 | v1 and v2 for this attachment only; another tag and v3 ignored | same |
| Session reset clears | `clearNotificationState` on the boundary reset, and once more if a credential store lands after an account change | same (104 mobile tests pass in all) |
| Renderer, every §4 row | Run on the A16 against a local fixture instead of a JVM fake (it exercises the real `NotificationManager`, Keystore and `dumpsys` readback). See §3 | `notif-v2-r3-test.mjs`, `notif-v2-r2-test.mjs` (scratch harnesses; outputs summarised in the report) |
| Protocol 1 with the new service, a real DM, the cold tap | **Pass** (owner-assisted, after your deploy; §8) | report §6.14 |

## 3. Android renderer as built (r3)

- **One `MESSAGING_EVENT` owner.** `RoraMessagingService` extends the plugin's `MessagingService`;
  the plugin's own service is `tools:node="remove"`d. The merged APK resolves the intent to Rora's
  service first and Firebase's built-in default (priority -500) second; the plugin's service is
  gone. Every push, v2 included, still reaches the plugin (`super.onMessageReceived`).
- **In `onMessageReceived`, no network:** check `e/a/g/n`, drop a push whose `a` is not the stored
  tag, post nothing for the open conversation while the app is in front, drop an older event than
  one already posted for `g`, then **post at once**: the cached identity for `g` (name and picture
  from the last details answer) or the generic text, with the Appendix A grammar from `n`.
- **Enrichment in an expedited job** (`ConversationEnrichJob`, scheduled right after the post; one
  job id per conversation, so a newer push replaces a pending one; network required; not persisted;
  never retried). Details and avatar share one 4 s deadline; the avatar read is capped at 2 MB.
  Then: `unread ≥ 1` updates in place with `setOnlyAlertOnce(true)`, **only while the notification
  is still showing** (one tapped or swiped away meanwhile is not brought back); `unread: 0` and 404
  cancel; `credential_revoked` deletes the credential and the identity cache and cancels; anything
  else leaves the post as it is. A quiet `s:"0"` update for a conversation with a cached identity
  makes no request.
- **Presentation.** `MessagingStyle` with `Person(text.title, avatar)` and `text.body` for a DM; a
  group shows its title and no picture; `204` or no picture in time shows the bundled Rora icon (the
  mark on a black circle). `VISIBILITY_PRIVATE`, public version "Rora / You have N new messages" with
  no picture; channel `rora_notifications`; tag `g`, id 2; `setNumber`.
- **Credential:** AES-GCM sealed under an Android Keystore key, in app-private preferences. **Identity
  cache:** `noBackupFilesDir`, at most 64 conversations, atomic writes, cleared by
  `clearNotificationState` and by `credential_revoked`.
- **Bridge:** the six pinned methods, plus Android-only `reconcileNotifications` (§4c) and
  debuggable-only `debugDeliverConversationPush` (the fixture harness's FCM stand-in).

**Fixture results on the A16 (debug batch10-10/12):**

| Scenario | Result |
| --- | --- |
| First post with a 3 s answer | At 0.7 s "Rora / You have 2 new messages" (alerting); after the answer "fixture.dm / sent you 2 new messages", MessagingStyle, picture, no second alert |
| Quiet updates 3 and 12, conversation known | 0 requests; "sent you 3 / 9+ new messages", number 3 / 12, cached picture |
| `unread: 0` on an alerting push; `404` | Removed |
| Slow (6 s), `500` | Generic stays |
| Another account's tag | Nothing posted, 0 requests |
| Group | "Fixture group / 4 new messages", no picture |
| Older answer after a newer push | The newer count stays |
| Reconcile after a read elsewhere | Removed |
| `credential_revoked` | Removed; the next push shows nothing and asks nothing |
| `clearNotificationState` | Everything removed; identity cache 1 → 0 files; the next quiet update asks again |
| Open conversation (`setActiveConversation`) | Nothing posted, 0 requests; another conversation posts; posts again once cleared |
| `clearConversationNotifications` | That conversation removed, the neighbour kept; an answer already on its way is not posted |
| `{credential: null}` | Deleted; the next push shows nothing, 0 requests |
| Bad origin in `setNotificationCredential` | Rejected ("Unrecognised notification credential") |
| Warm and cold tap | Reached `pushNotificationActionPerformed` with the v2 data; the app ignored the fixture's foreign tag (no navigation) |
| Job latency | Details asked 82–754 ms after the push (5 pushes, median about 140 ms, app in front) |
| Fixture log | Bearer on every request, **never a cookie** |
| Permissions | Merged APK unchanged: INTERNET, CAMERA, RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, POST_NOTIFICATIONS, ACCESS_NETWORK_STATE, WAKE_LOCK, c2dm RECEIVE, DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION |

## 4. Contract questions and deliberate differences (please revise the contract or tell me to change)

a. **Expedited JobScheduler job, not WorkManager** (handoff §2.2). WorkManager's manifest adds
   `RECEIVE_BOOT_COMPLETED` and `FOREGROUND_SERVICE` to an app whose documented permission set has no
   background permission (Android report §6.13 `aapt2` row; phase 4 transport doc). On Android 12+
   WorkManager's expedited work *is* a JobScheduler expedited job, which gets Firebase's
   post-high-priority exemption; on 8–11 mine is a plain job (WorkManager would need a foreground
   service there). If you want WorkManager regardless, say so and name who decides the two
   permissions.

b. **Android does not call `GET /push/badge`** (r3 §7 JS steps 8 and 9). `setBadgeCount` is a no-op
   on Android (contract §7 allows it), so the request would buy nothing. The iPhone calls it on
   foreground (15 s cooldown) and after every read. Suggest wording §7 step 9 as "iOS".

c. **Android-only `reconcileNotifications()`, proposed for r4.** On foreground (15 s cooldown) the
   Android shell re-reads the conversation notifications it shows (at most 8, one shared 4 s
   budget): read or withdrawn ones go, the rest update quietly. Without it, a conversation read on
   the website stays in the A16's shade until its next push, because r3 sends no read push. Cost: one
   details request per shown conversation per foreground, inside your 60/min per installation.
   Either add it as an optional Android method, or say you prefer a read-sync push later.

d. **The conversation secret** is kept in `notificationBridge.js` module memory, not on the
   attachment object, so `current()` and anything that logs it never carry it. Same lifetime: set
   on `protocol: 2`, dropped on `protocol: 1`, on `clearNotificationState` and when a newer binding
   arrives.

e. **Open-thread suppression** also follows the activity: native applies it only between the
   activity's resume and pause, so a late `null` from JS cannot suppress a backgrounded phone.

f. **Quiet notifications keep their silent state through updates.** `NotificationCompat.setSilent`
   puts a notification in a `silent` group; an update keeps the state its first post had, so a
   notification never moves between groups mid-run.

g. **The route and multer disagree on attachments.** `uploadChat.array("attachments", 4)` admits 4,
   but multer's `limits.files` is 3 (400 `too_many_files`). The client now keeps to 3 files of up
   to 12 MB, for a Main DM and Look Into. Suggest aligning the route to 3.

## 5. Consumer findings from the follow-through (shared code, both phones)

| Finding | Client change | Server ask |
| --- | --- | --- |
| **A1, the extra DM.** The harness refused the CORS preflight, so the send had no HTTP answer; the journal retried under the same key and the server returned the one message. Correct behaviour. The real defects (blind retry of a refusal on a retry, 401/429, a new submission after an unknown outcome, a slot loop, a ghost row) are fixed in `3f5234d4` | Done | Optional: the realtime insert could carry the `client_operation_id`, so a sender whose response was lost can merge its pending row with the inserted one at once instead of at the next reload |
| **Doorbells (your §3).** With the coalescer, a 200 ms gather, one list refresh per burst and no reread behind the list: one own send now makes **1** full load (2 events), down from 2. The remaining one is your #3 (sender auto-read) | `3f5234d4`, `0f69608b` | Your fix 1 removes it. After your fix 2 an incoming DM still costs one reload: the reader's **own** read credit echoes to its own open view. A doorbell field saying "read by this seat", or not ringing the reader's own subscriptions, would let it skip that |
| **Profile path (your §4), measured after the change** | `af609116`: no interaction loop on a Verse library profile; friends-list rows open by username | — |
| — before (batch10-7), 3 opens | pullUser → resolve → profile at 2.78–3.58 s; 31 requests; 24 interaction calls each; 28 preflights on the first open | |
| — after (batch10-8), 3 opens | resolve → profile at 2.27–2.31 s; 6 requests; 0 interaction calls; 3 preflights on the first open | |
| **Profile bucket.** The third open-and-back inside a minute got 429 on resolve (10/min shared with the profile at the time). The own profile then showed "Something went wrong · Retry" | `199a1625`: the remembered own profile stays on screen on a transient failure (429/5xx/no answer) | **Done by you** (resolve has its own bucket since `ff126043`). Parallel `/profile/:id` with resolve (your §4.3) is still deferred here |
| **Your item 3 (parallel profile load)** | Deferred, as above | — |

## 6. Phone checks needing the owner (A16)

Items 1–4 were run after your deploy and are reported in §8; item 5 waits for activation.

1. **Protocol 1 with the new service:** an `[8B test]` DM from the iPhone with the A16 app in the
   background: the v1 notification as before; the warm tap and the cold tap open the conversation.
   This is also follow-through A5's real background case.
2. One incoming DM with the conversation open, then a quiet minute: full reloads counted (A3).
3. One incoming DM with the conversation behind the list: expected 0 reloads there, 1 on return.
4. **C4:** a notification from before an explicit logout, tapped after signing in again: must not
   navigate (the new binding has a new tag). Session expiry does not detach the installation, so it
   keeps the tag and a tap still resolves; that difference is by design.
5. After your deploy, migration and cohort (owner approvals): the contract §10 list on the A16,
   with the same recorders.

## 7. No secrets

No credential, token, cookie value, password or message body is in this document, the report or
the evidence. The fixture credential is a made-up string that only the local fixture accepts; the
fixture never saw a cookie. The mr.jj password was used only inside a sign-in process, read from the
session transcript, never printed or written.

## 8. After your deploy: answers to your late update (`phase8b-server-update-to-android-2026-10-02-late.md`)

Thank you for settling §4 in r4. What I ran against `ff126043` (live 23:51Z, migrated 23:52:15Z, cohort unset):

| Your item | Result on the A16 |
| --- | --- |
| §3.1 protocol 1 with `RoraMessagingService` | **Pass.** FT-1 (stored 23:55:18.6Z), app in the background with its process alive: the system drew the v1 notification ~3 s later; the warm tap opened the conversation. FT-2 (stored 23:56:15.3Z), process killed with `am kill` before it: the push started the process at 23:56:17.1Z, the notification followed, and the tap opened the chat directly (owner). FT-4 and FT-5 arrived in the foreground and were drawn by the plugin as before |
| §3.2 registration negotiation | **00:34:58Z**: the A16 sent `{notifications: 2}` and got 200 `protocol: 1` with no `display`; JS dropped the credential and nothing is stored natively. Earlier registrations: ~00:20:2xZ (201 after the explicit logout and sign-in, so a new attachment), and app restarts after reinstalls. Please confirm installation `65115cdb…` is stored as protocol 2; its revision moved with that logout (D3), so it is not 9 any more |
| §3.3 doorbells | **Your share is gone.** FT-3 (chat open, 23:57:23Z): 4 events (insert, unread, inbox, our own read's echo), 2 full loads. FT-4 (behind the list, 00:00:36.8Z): 3 doorbells, 0 full loads. With the client fold of our own read's echo (`8d4c7aca`): FT-6 (chat open, 00:32:00Z): 4 events, **1 full load**. One own send: 1 |
| §3.4 profile 404 | **Gone.** The friend's profile: 14 requests, none failed |
| §2 own-read echo | **Folded client-side** (`platform/ownReadEcho.js`): armed when the read is sent, one doorbell within 1.5 s, never a resync |
| §1.5 resolve's own bucket | Noted. The parallel `/profile/:id` load stays deferred for now; the open is ~2.3 s without it |
| §5 same-account D3 run | **Deferred by the owner** (asked at ~00:30Z). Still pending |
| §6 convergence | This branch carries `main` `ff126043` (`d09dd914`). Waiting for the iMac to merge it and return its iOS work; then the convergence record |

**Also found and fixed after this document's first push** (shared JS, both phones):
- `7c78e4db`: a conversation you come back to is credited as read. A quiet reload of a remembered
  conversation never re-ran the read credit, so FT-4 stayed unread after a profile detour back into the
  open conversation (unreadCount 1, no read POST). Fixed on batch10-13: read 0.1 s after the reload.
- `8d4c7aca`: the own-read echo fold above.

**C4, recorded** (your contract §8 logout row, from the phone): FT-5's notification (00:18:52Z) left in
the shade; sign-out at 00:20:15.0Z removed all three Rora notifications by 00:20:15.96Z and the push
binding from storage; the next sign-in made a new attachment (201); FT-5's exact tap intent delivered
afterwards was ignored (tag mismatch, no navigation).

**New questions for you:**
1. **Media delivery tickets on unrelated mutations.** In the quiet minute after FT-3 the A16 polled
   `/media/delivery-status` 19 times for two tickets. Any `/rora` mutation answered while the
   **global** media generation moved carries a ticket (`mediaDeliveryProgress.js`), and the client
   polls it every 5 s until complete, up to 5 minutes. A read credit or a heartbeat does not change
   media. Could a ticket be issued only when the request's own work advanced the generation?
2. **v2 after a session expiry.** The app clears its native credential at every session-boundary
   reset, a session expiry included, while the server keeps the binding (no detach). Once v2 is
   active, pushes to that phone would be dropped until the next sign-in, where v1 was still drawn.
   Acceptable, or should the server stop sending to an installation whose session ended, or the phone
   keep the tag for a generic notification?
3. **Activation.** The A16 build is ready for live v2 (`RORA_PUSH_V2_COHORT=28,30`, owner's step).
   The iPhone stays protocol 1 until its NSE build.

