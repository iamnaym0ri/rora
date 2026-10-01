# Push configuration and activation

Track B, Phase 5. Companion to [the push contract](phase5-push-contract.md).

**Nothing here is configured, and nothing here needs to be configured now.**
Push is off by default and stays off until `RORA_PUSH_ENABLED=1` AND a real
credential file exists. With the flag unset — the state this branch ships in —
the worker claims nothing, the settings surface says notifications are not
available on this build, and no code path reaches Apple or Google.

No credential, key, team id, project id or token is committed anywhere in this
branch, and the operator is not being asked to supply one today. This document
exists so that when Phase 8 does have provider accounts, the sequence is
already written down.

---

## 1. Server environment

| Variable | Default | What it does |
| --- | --- | --- |
| `RORA_PUSH_ENABLED` | *unset* → **off** | The master switch. Off means the worker claims nothing and registration answers `push_disabled` |
| `RORA_PUSH_ENVIRONMENT` | `development` | `development` or `production`. Recorded on every installation row and checked before every send — an APNs sandbox token is refused by the production host, so these are separate universes and not a naming convention |
| `RORA_PUSH_APNS_CONFIG_FILE` | *unset* | Path to a restricted JSON file, §2 |
| `RORA_PUSH_APNS_CONFIG_JSON` | *unset* | The same JSON inline (Railway, 2026-09-30); `privateKey` may carry the `.p8` contents instead of `privateKeyFile`. Wins over the file; never logged |
| `RORA_PUSH_FCM_SERVICE_ACCOUNT_FILE` | *unset* | Path to the Google service-account JSON, §3 |
| `RORA_PUSH_FCM_SERVICE_ACCOUNT_JSON` | *unset* | The same JSON inline (how Railway holds it, 2026-09-30). Wins over the file when both are set; never logged |
| `RORA_PUSH_ANDROID_PACKAGE` | *unset* | The Android application id. Separate from the service account because one Firebase project can host several apps |
| `RORA_PUSH_DISPATCH_INTERVAL_MS` | `5000` | Resident worker loop interval |
| `RORA_PUSH_DISPATCH_BATCH` | `25` | Deliveries claimed per pass |
| `RORA_PUSH_DELIVERY_RETENTION_DAYS` | `30` | Terminal delivery records |
| `RORA_PUSH_INSTALLATION_RETENTION_DAYS` | `90` | Disabled / detached installations |

Also required, and already present wherever Rora runs: `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY`, and the `RORA_DATA_KEY_*` keyring that seals
device tokens.

A missing credential is an **honest unavailable state**, never a crash and
never a retry storm: `pushProviderStatus()` returns `{ ready: false, reason }`,
the worker declines to claim, and the client shows "not available on this build
yet".

---

## 2. iOS / APNs

### What the account holder does (Phase 8)

1. Enable **Push Notifications** on the real App ID in the Apple Developer
   portal, and on the app target.
2. Create an **APNs Auth Key** (`.p8`, token-based). Token auth rather than a
   certificate: it does not expire annually. **Correction, 2026-09-30:** since
   Apple's 2025 key options, a new key is created with an environment
   configuration and a scope (Team Scoped or Topic Specific); do not assume a
   new key covers both sandbox and production. Rora's choice and the environment
   cutover are in [the Phase 8B APNs handoff](phase8b-apns-server-handoff.md).
3. Regenerate the provisioning profile so it carries the capability.

### Entitlements

Generated, not hand-written, so the associated-domains claim and the APNs claim
cannot drift into two competing files:

```sh
cd rora-frontend
RORA_TRIAL_APPLE_TEAM_ID=ACTUAL_TEAM_ID \
RORA_TRIAL_ANDROID_CERT_SHA256=ACTUAL_COLON_SEPARATED_SHA256 \
RORA_TRIAL_LINK_HOST=ACTUAL_HOST \
RORA_TRIAL_APS_ENVIRONMENT=development \
node scripts/mobile/associations.mjs ../docs/mobile/staging/.local/associations
```

Produces an `App.entitlements` carrying both:

```xml
<key>com.apple.developer.associated-domains</key><array><string>applinks:HOST</string></array>
<key>aps-environment</key><string>development</string>
```

Copy it into the iOS App target and set `CODE_SIGN_ENTITLEMENTS`. Use
`production` only for a build signed with a distribution profile; a production
claim on an unsigned trial build is a lie about a capability nobody has
enrolled for.

`AppDelegate.swift` already forwards `didRegisterForRemoteNotificationsWithDeviceToken`
and `didFailToRegisterForRemoteNotificationsWithError` to Capacitor. Nothing
further is needed for alert push. There is deliberately no `UIBackgroundModes`
entry: silent/background push is **out of scope** for this phase.

### Server credential file

Outside Git, mode `0600`, owned by the service account:

```json
{
  "teamId": "ACTUAL_TEAM_ID",
  "keyId": "ACTUAL_KEY_ID",
  "topic": "com.rorasocial.trial",
  "privateKeyFile": "/restricted/path/AuthKey_ACTUAL_KEY_ID.p8"
}
```

`topic` is the iOS bundle identifier and doubles as the app namespace an iOS
installation must match. A row whose namespace differs is suppressed rather
than sent.

---

## 3. Android / FCM

### What the account holder does (Phase 8)

1. Create or select the approved Firebase project.
2. Register the Android application id.
3. Download `google-services.json` and place it at
   `rora-frontend/android/app/google-services.json` (git-ignored). The Gradle
   build applies the `com.google.gms.google-services` plugin **only when that
   file names the build's applicationId**. A trial-identity build skips it with
   a warning (no push); a release-channel build without it fails.
4. Create a service account with the **Firebase Cloud Messaging API** role and
   download its JSON key. **Server only.** It never enters the app bundle.

```sh
RORA_PUSH_FCM_SERVICE_ACCOUNT_FILE=/restricted/path/fcm-service-account.json
RORA_PUSH_ANDROID_PACKAGE=com.rorasocial.trial
```

**Current production setup (2026-09-30).** Firebase lives in Rora's existing
Google Cloud project `project-4a46ffd6-fff3-469e-8c0` (number `683861559332`),
the same project as Vision. The earlier stand-alone project `rora-4d56e` is
retired and nothing references it. Android app ID
`1:683861559332:android:22e6f7937762de976b70b1`, package `com.rorasocial.app`.
The sender is the dedicated service account
`rora-push-sender@project-4a46ffd6-fff3-469e-8c0.iam.gserviceaccount.com`
with only **Firebase Cloud Messaging API Admin**. Its key is held inline as
`RORA_PUSH_FCM_SERVICE_ACCOUNT_JSON` on the `rora` API service; the
`push dispatcher` service references that variable. The embed worker does not
send push and has no FCM credential. On the builder, the client config is kept
at `~/.config/rora-android/google-services.json` and copied into
`android/app/` before a build.

### Already configured in this branch, credential-free

- `POST_NOTIFICATIONS` in the manifest. Without it, API 33+ displays nothing
  and `requestPermissions()` is a no-op.
- `ic_stat_rora` at five densities — a white silhouette, because Android draws
  a notification icon from its **alpha only**. Regenerate with
  `node scripts/mobile/notificationIcon.mjs` if the launcher artwork changes;
  it prints an ASCII preview so a blob is obvious.
- `rora_notification_accent` (`#FF4F73`) as the tint.
- `rora_notification_channel_id` = `rora_notifications`, matching
  `ANDROID_CHANNEL_ID` in `pushContract.js` and the channel `pushController.js`
  creates before registering.

---

## 4. The migration

`backend-logic/scripts/sql/TRACK_B_2026-09-23_push_delivery.sql` — two tables,
their indexes, their grants and seven `SECURITY DEFINER` functions. Additive
only; nothing existing is altered.

Applied in Phase 5 to the **isolated `rora-b2-trial` fixture** and verified
against its live catalog. **Not applied to production**, which belongs to the
integration gate.

> ### ⚠ Ordering requirement — this is not optional
>
> `push_deliveries` and `push_installations` are now entries in
> `roraArch/contracts/accountDeletion.js`, and the purge RPC executes
> `DELETE FROM public.%I` for every manifest entry **without checking the
> table exists**. `tests/accountDeletionManifest.pgproof.mjs` also asserts the
> manifest has no stale entries.
>
> **Apply this migration before this branch merges**, or account deletion —
> a legal obligation — raises `undefined_table`, and the manifest proof fails.
>
> The migration itself is additive and safe. It is the manifest entry that
> makes it a prerequisite, and that entry is right: a device token is a
> credential Rora holds about a person, and leaving it out of the deletion
> manifest to avoid an ordering constraint would be the worse choice.

```sh
psql "$DATABASE_URL" -f backend-logic/scripts/sql/TRACK_B_2026-09-23_push_delivery.sql
```

Then verify against the live catalog, not against the file:

```sql
select tablename, rowsecurity from pg_tables
 where schemaname='public' and tablename like 'push_%';
select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname like 'push_%';   -- expect 7
select grantee, privilege_type from information_schema.role_table_grants
 where table_schema='public' and table_name like 'push_%';  -- service_role only
```

---

## 5. Running the worker

Rora has no in-repo scheduler: every recurring job is a standalone script run
by an external cron, as `sendNotificationDigests.mjs` and
`runAccountDeletionSweep.mjs` already are.

```sh
npm run push:dispatch          # one pass, then exit   (cron)
npm run push:dispatch:watch    # resident, until SIGTERM (service)
npm run cleanup:pushRetention  # daily
```

Multiple instances are safe: the claim is `FOR UPDATE SKIP LOCKED` inside a SQL
function, and a worker that dies mid-batch has its rows reclaimed by whichever
worker runs next. `lease_owner` records host and pid, so a stuck queue can be
traced to a process.

A notification that waits for the next cron tick is not a notification, so
`--watch` is the intended production shape; the one-shot mode exists for cron
environments and for a manual drain.

---

## 6. The activation sequence, in order

Each step is safe to stop after. Nothing before step 6 can send anything.

1. **Apply the migration** to the target database and verify against its
   catalog (§4). *Required before merge, per the ordering warning.*
2. **Deploy the branch** with `RORA_PUSH_ENABLED` unset. Push is inert:
   registration answers `push_disabled`, the settings surface says the build
   cannot do notifications, and no queue moves.
3. **Place the credential files** on the server, mode `0600`, outside Git, and
   set `RORA_PUSH_APNS_CONFIG_FILE`, `RORA_PUSH_FCM_SERVICE_ACCOUNT_FILE`,
   `RORA_PUSH_ANDROID_PACKAGE` and `RORA_PUSH_ENVIRONMENT`. Still inert.
4. **Build the app** with the entitlements from §2 and `google-services.json`
   from §3, signed with a profile carrying the Push Notifications capability.
5. **Start the worker** (§5). It still claims nothing while the flag is unset.
6. **Set `RORA_PUSH_ENABLED=1`.** From here the system is live: a registration
   attaches, the queue moves, and real notifications reach real phones.
7. **Verify on real devices**, against the scenarios in
   [the deferred register](deferred-evidence.md). This is Phase 8 and it is
   where the first genuine delivery evidence exists.

### Turning it off

Unset `RORA_PUSH_ENABLED`. Queued deliveries stop being claimed and expire on
their TTL; registrations are kept, so re-enabling does not require every person
to grant OS permission again. Nothing already handed to a provider can be
recalled.

### Egress

The internal Docker network deliberately has no provider egress. Reaching
`api.push.apple.com` / `api.sandbox.push.apple.com` (HTTP/2, 443) and
`fcm.googleapis.com` + `oauth2.googleapis.com` (443) is an explicit network
change for the environment that runs the worker — and only that environment.
