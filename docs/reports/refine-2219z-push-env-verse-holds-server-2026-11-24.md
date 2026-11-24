# 2.2.19z server: APNs environment per install, push fixes, phone grant, Verse-persona holds (#2704, #2693, #2695, #2708)

Server agent, rora-Server, 23–24 Nov 2026. Branch `server/refine`, pushed [skip ci]:

| Commit | What |
|---|---|
| `9cbeae918` | #2704 APNs host learned per install + migration 70 (applied); #2693 denial logging; no account-profile media queue |
| `5164f20bd` | #2693/#2708 a whole profile (account or Verse persona) is never held on `screening_unavailable` (API queue + embed worker) |
| `96c7be0de` | #2708 migration 71: the 3 test Verse-persona holds released (applied, audited) |
| `907cc3e8d` | #2695 the phone's notification grant turns Rora's push switch on once, unless the person set it |

None of this code is deployed. It ships with 2.2.19z: the API through `prod-pin`, plus the **embed worker** service (`embed-worker/rora_embed_worker.py` changed; its source is legally bound and was re-recorded). Migrations 70 and 71 are live.

---

## 1. #2704 — APNs environment per installation (FIXED in code, migration 70 APPLIED)

**Problem.** The app sends no environment with its registration. The server stamps every row `environment = development` (its own partition, `RORA_PUSH_ENVIRONMENT`), and the sender used that value as the APNs host. A devicectl build's token is a sandbox token; an App Store / TestFlight build's token is a production token, and each answers `BadDeviceToken` on the other host.

**Logic** (`pushDispatchService.js` `sendApnsLearningEnvironment`, called from `sendOne`):
1. Host = `push_installations.apns_environment` (the host that last accepted this token), or **production** when it is NULL.
2. On `BadDeviceToken`, **one** retry on the other host. One `info` line: `rule: apns_environment_fallback`, `learned`, `refused`, `retried`, `accepted`, `code`. No token, no installation id.
3. The host that accepted is remembered (`installationModel.rememberApnsEnvironment`, conditional on the token hash that was sent). The next send goes straight there. A remembered host that later refuses is re-learned the same way.
4. Both hosts refusing: the second answer is used, and the registration is retired exactly as any invalid token was before.
5. A new install starts NULL. Any token change (rotation, reinstall, attach with a new token) resets it to NULL.
6. Only `BadDeviceToken` switches hosts. A transient or configuration failure retries later on the same host.
7. `environment` (the deployment partition, part of the live-token unique index, checked by `assertSendableBinding`) is unchanged.

**Migration 70** (`backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-23_70_push_apns_environment.sql`, sha256 `729333b544d62e53…`):
- adds a nullable `apns_environment text`, no default (no row rewrite), with `CHECK (apns_environment IS NULL OR apns_environment IN ('development','production'))`, and a comment;
- rehearsed on production and rolled back at 23 Nov 22:01:23Z, applied at **22:01:30Z**;
- live-catalog verify (read-only `.verify.sql`):
  - the column is nullable with no default;
  - the CHECK is validated;
  - the comment is present;
  - grants are unchanged (postgres all; service_role DELETE, INSERT, SELECT, UPDATE; service_role holds the new column through its table grant: INSERT, SELECT, UPDATE);
  - RLS is on and not forced;
  - 6 rows, 0 set; 6 indexes.
- **Runtime-identity read:** PostgREST on the data VPS as service_role (the API's path) `GET /rest/v1/push_installations?select=apns_environment,...` answered 200 with 6 rows, all NULL (5 Android, 1 iOS). The schema cache sees the column.
- Rollback file: `…_70_push_apns_environment.rollback.sql`. The code reads and writes the column as optional, so an older schema keeps working.

**Tests.**
- `node --test tests/pushApnsEnvironment.test.mjs`: **8/8**. A production token is accepted on production with no retry. A sandbox token gets production BadDeviceToken, then sandbox accepted and remembered, with the log line checked to contain no token or id. A remembered host is used directly. A remembered host that fails is re-learned. Both hosts refusing makes exactly 2 sends and retires the registration. A transient failure gets no second send. A failed remember never fails the send. A row from another partition is still refused.
- `node tests/migration70PushApnsEnvironment.pgproof.mjs`: **6/6** on PG17 with the live schema dump. Forward is non-rewriting. The CHECK takes NULL, production and development, and refuses anything else (23514). service_role does the conditional write and read with no new grant. It is idempotent. The verify script runs read-only. The rollback is exact.

**After 2.2.19z is live:** the owner's iPhone (a devicectl build, sandbox token) costs one production attempt on its first send, then sandbox is remembered. A store build needs nothing.

### 1b. #2704 item 2 — the push proof DM (NOT DONE: check_go refused)
- Prepared and verified read-only:
  - 28's profile hold is released (migration 69);
  - the existing 28↔owner DM thread has 2 seats, none closed or muted;
  - the owner's switch is `true`;
  - the owner's account has 1 live iOS install (`environment development`, notifications on, confirmed).
- Script: one `POST /rora/main/messages/send` "Notification test" as 28, in-container. It then reads the producer job, the inbox event and the delivery (`state`, `provider_message_id` = apns-id, `accepted_at`, `last_error_code`, environment).
- `check_go production-test-dm` → **go:false** ("production deployment is never authorized through rora-relay unless the batch manifest carries a standing release approval … use the separate production approval path"). Not relabelled; nothing sent; the owner's account was not messaged.
- **Needed:** either the owner's grant for that action, or android sends the DM from 28 on the A16 as an allowed test write. The server then reads the pipeline's decision and APNs' answer read-only from `push_deliveries`. On today's live code the host is sandbox (row `environment development`).

### 1c. #2704 item 3 — "Failed to load settings." (21:44–21:46Z): no server failure
- API HTTP log 21:40–21:50Z (206 requests): the iPhone's `GET /rora/main/settings` calls were:
  - 21:43:34 (after a preflight) → **304**, 104 ms;
  - 21:44:29 → **304**, 160 ms (together with verses/metadata, joined-list and push/state, a full Settings load);
  - 21:46:12 → **200** after the PATCH at 21:46:01 (200).
- The window has no 4xx/5xx for the iPhone at all. The app log for 21:42–21:47Z has no error or settings warning; the only warns are unrelated (deletion review, media cleanup).
- The settings loader (`useMainSettings.js:311-369`) shows that text only when `GET /settings` rejects with no server message: a network-level failure.
- Finding: the failed attempt **never reached the API** (or its answer never reached the app). The likeliest cause is the first request after resume on a dropped connection. It is not a server error, and there is nothing to fix server-side. If it recurs, a client-side silent retry of the read is the remedy (client lane, owner's call).

## 2. #2693 — the profile-quarantine bug and silent denials (FIXED in code)

**Hook.** `asyncMediaReview.js` `queueForMediaReview` now queues nothing for a **whole profile**: `user_profile:<id>` or `verse_profile:<subaccountId>` (`isAccountProfileSubject`). That covers both old hooks (`identityService.js:625` and `verseModel.js:668`) and the recovery sweep (`mediaReviewRecovery.js`). Picture slots (`<id>:<column>`) go through admission and are unchanged, so the screening the design intends stays as it is. The profile's text decision is unchanged.

**Worker.** In `rora_embed_worker.py` `screen_message_media`, a whole profile whose result is `manual`/`review` with exactly `["screening_unavailable"]` is finished as `skipped / profile_hold_not_applied`. There is no subject-state write and no event, and one log line. A finding (remove, or any other code) still holds as before.

**Denials logged.** `pushEligibility.checkCurrentEvent` logs every denial in every mode as one `info` line: `context push.eligibility, rule, eventKind, mode`, with no ids or content. `enqueueForInboxEvent` logs its opt-outs `push_off` (the #2684 cause), `no_device` and `event_expired`. Dispatch suppressions are also persisted on the delivery row, as before.

**Counts (read-only, 24 Nov):**
- Account profiles held now: **0**.
- `auto_quarantined` events on any account profile ever: **1**, on test account 28 (released by migration 69). For the 4 real accounts with legacy pictures: **never held**.
- Owner's release list: nothing left on account profiles. On Verse personas, see §4.

**Tests.**
- `python3 -I embed-worker/proofs/profile_hold_contract.py`: **5/5**. It fails on the old worker source.
- `node --experimental-test-module-mocks --test tests/mediaReviewEnqueue.test.mjs`: **4/4**.
- `node --test tests/pushDenialLogging.test.mjs`: **4/4**.
- Push suites (`pushDispatch`, `pushRegistration`, `pushNotificationsV2`, `pushProviders`, plus the new ones): **161/161** before #2695.
- Binding re-recorded: `embed-worker/rora_embed_worker.py` → `51febd96…`.

## 3. #2695 — the phone's grant switches Rora's push on (FIXED in code)

**Rule as built** (`pushRegistrationService.followPhoneGrant`, rule `push_follows_phone_grant`):
- It runs after every successful registration that creates, attaches, transfers or renews a binding.
- Condition: the row has notifications on for the device (`notifications_enabled`), and the account's switch is neither already on nor set by the person (`notifications.push.setByUser` not true).
- Effect: it turns `notifications.push.enabled` on (compare-and-set through `updateSettingsDocument`) and logs one line.
- A failure is logged and never fails the registration.
- A second account is switched on the moment it registers.
- An account whose person turned the switch off stays off.

**Marker choice: `notifications.push.setByUser`.**
- A settings save writes the whole document with defaults (`settingsService.updateSettings`: `deepMerge(defaults, stored)` + patch), so `enabled: false` alone cannot tell "never set" from "turned off".
- The server writes `setByUser: true` whenever the person's own save carries `enabled`:
  - `PATCH /settings`, via `markPushSetByUser`;
  - `POST /push/preferences`.
- A client's value is never taken. A save that doesn't touch the switch keeps whatever was stored.
- The schema shape accepts the key, so a client that echoes it back is not refused. Defaults are unchanged (`{enabled:false}`). The schema comment now says the phone's permission prompt is the explicit opt-in and Rora's switch follows it once.
- Bindings re-recorded: `mainSettingsSchema.js` → `dcd9d610…`, `settingsService.js` → `b139b9e7…`. `assertLegalArtifactIntegrity` PASS.

**Counts (read-only):**
- Accounts with a live, notifications-on device: **2** (the owner's iPhone and one test account). Both already have push on, so the rule would turn on **0 accounts** at their next registration today.
- The owner's account: its switch was saved ON by the iMac's Settings write (21:46:03Z, with the owner's permission) before the marker existed, so the data reads as "never set by the person". That changes nothing because it is on. If the owner turns it off in Settings after 2.2.19z, the marker makes it stay off.
- Limit: a person who turned the switch off **before** 2.2.19z can't be told apart (the marker didn't exist). Today no account with a live device is in that state.

**Tests.**
- `node --test tests/pushRegistration.test.mjs`: **55/55** (6 new). They cover: a first registration turns it on (not marked); stored `enabled:false` with no marker counts as never set; an account that turned it off stays off at every registration; a second account is switched on at its registration; already on or device off writes nothing; a failed write keeps the registration at 201; `/push/preferences` marks it.
- `node --test tests/pushSetByUserMarker.test.mjs`: **4/4**.
- Settings regressions: `node tests/settingsContract.contract.mjs` 76/76, `settingsDocumentUpdate.contract.mjs` 7/7, `onboarding.contract.mjs` 37/37, `verseSettingsDeclaration.contract.mjs` 15/15. Vitest (parentLockSettings, aiSetupConsent2219z, release2218DefaultVerse, mainBatch4CatalogMedia) 50/50; release2219kAccountSwitch{Push,OneAccount} 17/17. `node --test tests/legalArtifactGuard.test.mjs` 2/2.

## 4. #2708 — the Verse-persona holds

**Inventory** (read-only, 7 non-visible `verse_profile` rows):

| # | Owner | State | Cause | Outcome |
|---|---|---|---|---|
| 1 | real | removed/actioned `spam` | a person (root), Apr | untouched (a person decided) |
| 2 | test 28 | removed/actioned `other` | a person (root), Sep | untouched (a person decided) |
| 3 | test 30 (persona deleted) | quarantined, screening_unavailable | legacy-host job at the hold instant | **released (m71)** |
| 4 | test 30 (persona deleted) | quarantined, screening_unavailable | legacy-host job at the hold instant | **released (m71)** |
| 5 | real (**account deleted**) | quarantined, screening_unavailable, 14 Nov 06:05:57Z | no job left | left: coordinator |
| 6 | test 28 | quarantined, screening_unavailable | legacy-host job at the hold instant | **released (m71)** |
| 7 | real | quarantined, screening_unavailable, 23 Nov 19:18:09.970Z | job on the canonical internal storage origin | left: coordinator (proposal below) |

**Released: migration 71.**
- File: `PLATFORM_SWEEP_2026-11-24_71_release_test_verse_profile_holds.sql`, sha256 `cc4a346645bbb49a…`.
- It uses migration 69's exact signature on `verse_profile` (the hold carries only that one code, nobody acted, the latest event is the system's `auto_quarantined` at the hold instant, a done legacy-host `manual/screening_unavailable` job, no open case or admission), **plus** owner ∈ {28, 30}.
- It writes the portal clear's shape as the system, with the same note ("System error: profile check unavailable (legacy picture path); released with the owner's approval, 23 Nov"):
  - visible/clean + `humanClearedAt`;
  - one `cleared` moderation event;
  - one `content_cleared` `privilege_audit_log` row (operation_id `platform-sweep-migration-71`).
- Production:
  - rehearsal rolled back at 24 Nov 00:36:10Z (released 3; left 2 `not_a_pending_quarantine`, 2 `not_the_legacy_picture_path`);
  - applied at **00:36:20Z** with the same outcome.
- Verify (read-only): 3 rows visible/clean and marked, 3 audit rows, 3 system `cleared` events with the note. Test-persona holds left: **0**. Still held: the 2 real ones (one has no owner account any more).
- Proof: `node tests/migration71VerseProfileHoldRelease.pgproof.mjs` **6/6** (PG17, live schema). Test holds for 28 and 30 are released. These are left, each with its reason: a real account with the exact bug, the internal origin, no job, a person acted, another cause, an open child-safety case, a person's decision in history, removed by a person. A second run writes nothing.

**How 2.2.19z stops Verse personas being held this way.** These are the same two changes as for account profiles (§2):
- the persona hook (`verseModel.js:668` → `moderateVerseProfile` → `queueForMediaReview`) no longer queues `verse_profile:<subaccountId>`;
- the worker never holds a whole persona on `screening_unavailable` alone.

The persona's pictures keep their slot admission (`verseProfileMediaAdmission.js`: "The persona itself is not held").

**#7, the real account (23 Nov): what happened. It is a bug.**
1. 19:17:47Z and 19:17:57Z: the persona's picture and banner were admitted on their slot subjects (`<id>:pfp`, `<id>:banner`). Both were **released**: decision `release`, no reason codes, so the known-content check and SafeSearch had passed.
2. 19:18:08Z: the persona save fired the old hook, which queued the live picture URLs under the whole persona. Since the VPS cutover the canonical stored form of a picture is `${SUPABASE_URL}/storage/v1/object/public/…`, which is the private-network gateway (`mediaReference.storageOrigin()`). Reads project it to the public media gateway, so the stored URL itself is correct.
3. 19:18:09.970Z: the worker's per-URL legacy path cannot resolve that origin. It recorded `manual/screening_unavailable` and held the **whole persona**. The design never holds the persona.

The same mechanism caused 28's account hold (on the legacy host instead). The same class has hit **9** persona holds ever, 4 of them on real or deleted accounts; 7 of the 9 are released or decided now.

**#5, no job.** The persona and its **account are deleted**. The jobs went with the deletion; the subject-state row and its one system event remain. Its signature (a 06:05Z system `auto_quarantined` on `screening_unavailable`, like #6's job at 06:05Z on 18 Nov) fits the same legacy path. Nothing is hidden from anyone: the subject doesn't exist any more.

**Against the owner's 8 Nov rule** ("moderation acts only when certain; an upload that can't be checked publishes once the known-CSAM check has passed; child-safety matching unchanged"): **yes, both contradict it.** A hold on `screening_unavailable` alone is an action taken without certainty. For #7 the pictures had actually been checked and passed 20 s earlier on the admission path. Child-safety matching was not involved (no case, no restricted code), and the fix doesn't change it.

**Proposal (coordinator / owner decides):**
- **#7: release it**, the same way (migration 71's signature, widened to that one hold's origin: the internal storage origin, with its slot admissions released). The code fix above stops it recurring.
- **#5: release it as an orphan** (or leave it for the portal review queue). It holds nothing visible; releasing only tidies the queue.
- Neither was released this turn.

## 5. Unresolved
- **Proof DM (#2704 item 2):** check_go refused `production-test-dm`. Needed: the owner's grant, or an android A16 test write from 28 (the server then reads the delivery and APNs' answer read-only).
- **#7 and #5 Verse-persona holds:** proposal above. They need the coordinator's word.
- **Deploy:** 2.2.19z must ship the API (prod-pin) **and the embed worker service**. Until then, any profile or persona save on 28 or 30 (or on a real account with legacy or canonical pictures) can re-hold it. Migrations 69 and 71 release only exact matches if re-run.
- `moderation_media_jobs` still holds 3 `post` jobs (5 Oct–13 Nov) on the internal origin. Posts are outside this request; noted only.
- A secondary (linked) account on a multi-account device follows the grant only when it registers through `POST /push/installations` itself.

## 6. Files
- Code:
  - `backend-logic/pushArch/pushDispatchService.js`, `pushInstallationModel.js`, `pushEligibility.js`, `pushRegistrationService.js`;
  - `backend-logic/moderationArch/moderation/asyncMediaReview.js`;
  - `backend-logic/roraArch/contracts/mainSettingsSchema.js`, `roraArch/services/settingsService.js`;
  - `embed-worker/rora_embed_worker.py`;
  - `shared/legal/release.json` (3 bindings).
- Migrations: `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-23_70_push_apns_environment{,.verify,.rollback}.sql`, `PLATFORM_SWEEP_2026-11-24_71_release_test_verse_profile_holds{,.verify}.sql`.
- Tests:
  - `backend-logic/tests/pushApnsEnvironment.test.mjs`, `pushDenialLogging.test.mjs`, `pushSetByUserMarker.test.mjs`;
  - `backend-logic/tests/pushRegistration.test.mjs` (+6), `mediaReviewEnqueue.test.mjs` (+1);
  - `backend-logic/tests/migration70PushApnsEnvironment.pgproof.mjs` + `fixtures/migration70Schema.sql`, `migration71VerseProfileHoldRelease.pgproof.mjs`;
  - `embed-worker/proofs/profile_hold_contract.py`.
