# Push: why the owner's iPhone showed no notification (server, #2684, 23 Nov 2026)

Branch `server/refine`.

**Read-only on production.** Every query ran on the data VPS with `default_transaction_read_only=on`. No production
write was made: the one test push (step 4) was **not sent**, because the relay refused it (`check_go`,
production-test-push: "use the separate production approval path"). This report names no user and no id. Accounts 28
and 30 are test accounts; "the owner's account" is the account signed in on the owner's iPhone 11.

## Verdict

There are **two independent causes**. Either one alone would have stopped the notification.

1. **The owner's account has Rora's push switch off.**
   - The setting `notifications.push.enabled` is `false`.
   - Fan-out stops there (`pushDispatchService.js:125-126`). It never creates a delivery for the iPhone.
   - The iPhone's install (APNs, registered 15 Nov, enabled, never failed) has **never had a single delivery**. Since
     16 Nov, the owner's account received 27 notifiable events, 19 of them direct messages; none was queued.
   - The switch is off by default and is opt-in by design (`mainSettingsSchema.js:139-148`). In the whole database,
     only test accounts 28 and 30 have it on (2 of 42 accounts).
   - iOS permission and Rora's switch are separate. The installation can register while the account switch stays Off;
     Settings → Notifications shows it as Off.
2. **Account 28's profile is quarantined, so every DM to or from 28 is dropped before any notification.**
   - This started 22 Nov at 21:14:56Z, and it is why the owner's test today failed.
   - The owner's test messages came from 28 (the A16).
   - Push eligibility treats any profile state other than `visible` as an unavailable account
     (`pushEligibility.js:32-37`, `:102-104`).
   - A DM from 28 is denied as `actor_unavailable`, and a DM to 28 as `account_restricted`. No inbox event is written,
     no push is queued, and nothing is logged. The producer just finishes the job.
   - Since 21:14Z on 22 Nov, every DM in production (14, all involving 28) has produced **no** notification. The last
     DM notification in the whole system was at 22 Nov 21:08Z.

**Presence is not involved.** No push rule reads presence (details in step 2).

## 1. What happened to the owner's message(s)

Today (23 Nov) the owner's account had:
- **6 DMs from 28**, at 17:19:49, 17:20:23, 17:22:23 (a shared post), 19:51:30, 19:52:59 and 19:53:48Z;
- **6 DMs sent to 28**, between 17:19:28 and 17:24:02Z.

For each of the 12 messages:

| Stage | What happened |
|---|---|
| Message stored | Yes, delivered at once (`visible_at` = creation time). Its moderation state is `visible` |
| DM notification job (`main_message_notification_jobs`) | Claimed and finished `done` after 1 attempt, with no error |
| Emission check (`checkCurrentEvent`, mode `emission`) | **Denied.** From 28: `actor_unavailable`. To 28: `account_restricted` (28's profile is `quarantined`) |
| Inbox event (`direct_message_received`) | **None written** |
| Push delivery | **None queued** (and none could be for the owner: the account switch is off) |
| Tokens targeted / APNs answer | None: nothing reached a provider |

The A16 (account 28) shows the same thing:
- It received pushes while locked on 22 Nov (accepted at 20:06Z and 20:25–20:26Z).
- It has received **none since 21:14Z on 22 Nov**, including the 6 DMs the owner sent to 28 today.

### Why 28's profile is quarantined (a server bug)

On 22 Nov at 21:14:53Z, account 28 updated its profile with a new profile picture. Two things then ran:

- **The new picture took the modern slot path.** Job 573 (subject `28:profile_picture`) cleared it at 21:14:56.660Z;
  job 577 did the same at 21:19:55Z. That path is fine.
- **The same update also fired the old write-time hook.** It queued the account's then-live pictures as review jobs
  against the account-level subject `user_profile:28` (`identityService.js:625-634` → `moderationHooks.js:52-56` →
  `asyncMediaReview.js:36`). Those live pictures were **old legacy-host URLs** from before media admission existed.
  - The worker's legacy per-URL path (`embed-worker/rora_embed_worker.py:1780-1851`) can't link a legacy-host URL to a
    stored, screened file (`resolve_screening_target`, line 2843).
  - It therefore records `manual` / `screening_unavailable` and upserts `user_profile:28` to `quarantined` /
    `pending_review`. This was job 574, at 21:14:56.610Z.
  - Nobody has released it since. It waits for a person.

The design itself says the account-level subject must never be held, because "that would silence every push for the
account" (`profileMediaAdmission.js:6-10`). The old hook breaks that rule.

**Exposure:** 6 accounts still have legacy-host pictures, 4 of them real users. Any profile update by one of them (even
a bio change) would quarantine their profile and silently stop every DM notification to and from them. So far only 28
has hit it (1 `auto_quarantined` profile event in 30 days).

## 2. Presence (the 2.2.19x Redis move): not involved

- `pushArch/` reads no presence at all: no `user_presence`, Redis beat or "online" check.
- The push skip rules are:
  - **emission** (`pushEligibility.js`): account and actor eligibility, blocks, category off, thread closed, message
    already read;
  - **dispatch** (`pushDispatchService.js:176-265`): installation gone, disabled or off; binding superseded or changed;
    event gone; already seen; account push off; category off; age; minor quiet hours; superseded; no unread messages.
- A locked phone that still counts as "online" (the 24 h beat, max(row, beat)) **can't suppress a push**. There is no
  window. Presence only drives the online dot and last-seen.
- The rule nearest to it is `message_read` (`pushEligibility.js:91`): another open client that has already read the
  thread (for example the website) suppresses the push. That is by design, and it wasn't the cause today.

## 3. Provider health, 7 days

| Provider | Sends | Answers |
|---|---|---|
| FCM (Android, account 28 only) | 12 accepted (10 DM, 1 friend request, 1 Verse post) | 0 errors. 15 suppressed by design: 12 `message_read`, 2 `superseded`, 1 `already_seen` |
| APNs (iOS) | **0, ever.** The only iOS install has never had a delivery | No APNs answer exists |

- **APNs key and topic.** Production has no APNs send that could prove them, and the configuration (an environment
  variable on Railway) wasn't read: no container access in this turn. The install's namespace is
  `com.rorasocial.app`. At send, the server requires it to equal the APNs topic (`providerConfig.js:169-180`). A
  mismatch would show up as `namespace_mismatch` on the first delivery.
- **Environment.**
  - Each install is stamped with the server's own push environment (`pushRegistrationService.js:472,487`). Every
    install in production, Android and iOS, reads `development`.
  - So the server uses the APNs **sandbox** host (`apnsAdapter.js:38-39,160`). That is right for the owner's
    dev-signed devicectl build (its entitlement is `aps-environment development`).
- **Store builds (follow-up).** App Store and TestFlight builds get **production** APNs tokens. With one server-wide
  environment, store iPhones would be sent to the sandbox host and fail. Separately, switching `RORA_PUSH_ENVIRONMENT`
  to production (an operator change) would cut off the dev-signed test phones (`environment_mismatch`). This needs a
  decision before store launch; see Unresolved.

## 4. Test push: not sent

The relay refused the action (`check_go` production-test-push: go=false, "use the separate production approval path").
I didn't relabel it, and nothing was sent.

**The test that would prove the fix** (owner, after the owner steps below):
1. Turn the switch on on the iPhone.
2. Have 28's profile hold released.
3. Lock the iPhone and send one DM from 28 (the A16) to the owner's account.

The delivery row then records the APNs answer (`accepted`, or `BadDeviceToken`, `TopicDisallowed`, …), and the server
can read it back read-only.

If a direct provider test is still wanted, it needs a production approval for this action: a one-off send in the
container to the owner's one iOS install, with "Rora test" / "Checking notifications".

## 5. The fix

| Who | What |
|---|---|
| **Owner** | (1) On the iPhone, signed in as the owner's account: **Settings → Notifications → Push notifications → On**. This is the whole reason the iPhone has never had a push. (2) **Admin portal → moderation:** review account 28's profile hold (22 Nov 21:14Z, "screening_unavailable", pending review) and restore it. This is a moderation decision, so it isn't made by an agent. Until then, every DM to and from 28 stays silent, on both phones. (3) iOS: Notifications allowed for Rora, no Focus filtering it (the iMac checks this) |
| **Server** (needs a request) | (a) Stop the old write-time hook from queueing the account-level `user_profile` media. Profile media is already screened per slot; the change is in `identityService.js:625-634`, or the worker could skip unresolvable legacy profile URLs instead of quarantining. (b) Record why an emission was denied (it is silent today). (c) Before store launch: send each iOS install to its own APNs environment, rather than one server-wide setting. 4 real accounts are exposed to (a) |
| **App** (phone release) | None needed for this. Optional: after the OS permission is granted, say plainly in Settings that Rora's own switch is still Off |

## Unresolved

- **Step 4 (test push):** not sent, because the relay refused it (production approval path).
- **APNs key and topic:** not proven. Production has never sent through APNs; the first real delivery will prove or
  disprove them.
- **28's profile hold:** the release is the owner's decision in the admin portal.
- **Store launch:** the per-install APNs environment is a server change. The alternative is an operator change to an
  environment variable at launch.
