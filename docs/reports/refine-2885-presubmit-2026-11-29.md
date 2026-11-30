# Pre-submit proof (#2885): Sign in with Apple (U8) and the first production push, TestFlight 1.0.0 (2220)

Owner, 29 Nov 2026. **Read-only.** Read 29 Nov 2026, 02:24Z–02:32Z (UTC). No deploy, environment change, migration,
release, email or data change. **No push was sent**: there is no 2220 install to send it to (§2). I didn't call
`check_go production-test-push`. No user id, email, username or token appears here. "The owner's account" is the
account that signed in with Apple; it is neither 28 nor 30.

## Verdicts
- **U8 (Sign in with Apple on production): PASS.**
- **PUSH: FAIL (not run).**
  - The TestFlight app has not registered for push: no install exists for the owner's account, and there are 0
    production iOS installs.
  - The next step is on the phone (§2.3).
- **Unchanged:** `/health` `deployedSha` `1beb253be073c1456421e0e6654d9942dfdba4be` (2.2.19z.13); the 2 Dec arming is
  14/14, r13 + r20, issues [] (byte-identical to the 2.2.19z.13 after-inspection).

## 1. U8: Sign in with Apple
**The trail** (`iphone-trail.txt`; API deployment `ceeadf55`; times UTC):

| Time | What |
|---|---|
| 02:10:48 | First attempt: `mobile-trial/attempt` 200, then `auth/apple/start` 302 (system browser) |
| 02:11:01 | `mobile-trial/cancel` 204. The person closed the Apple sheet; no callback |
| 02:22:01 | Second attempt: `mobile-trial/attempt` 200 |
| 02:22:03 | `auth/apple/start` 302; log "OAuth start" provider apple, intent login |
| 02:22:12 | Log "OAuth callback entry" (apple, login) |
| 02:22:13 | Log "Processing OAuth callback" (passport OK). `POST auth/apple/callback` **303** (the app handoff) |
| 02:22:13.324 | The account's `last_login_at` is written |
| 02:22:14 | `mobile-trial/redeem` **200**, then `GET /me` **200** (a session exists in the app) |
| 02:22:15 on | Authenticated app traffic: settings, feed, messages, `push/badge` 200 until at least 02:24:45 |

**Outcome:**
- **An existing Apple identity signed in** (bucket `existing_identity_login`, matched by `oauth_identity`), and a
  session was created.
- The identity dates from 15 Nov, so this was a sign-in, not a sign-up. Exactly 1 Apple identity and 1 account signed
  in since 02:00Z (`apple-identity.txt`).
- **No 2FA challenge:** the `existing_identity_two_factor` branch redirects with
  `?error=oauth_two_factor_required` and gives no session, yet the redeem returned 200 and `/me` 200 followed.
- No error.

**The Apple refresh token was kept at that time: YES, at 02:22:13Z.**
- `oauth_identities` has no update time and `track_commit_timestamp` is off. So the proof is transaction order, read only:
  - the Apple identity row's transaction is **2 before** the login write (02:22:13.324Z);
  - it is **14 before** the iOS age-signal write (02:22:17Z);
  - it is 286,310 after the previous login by any other account (25 Nov).
- That is the code's order in one request: `keepAppleRevocationToken` → `storeAppleRefreshToken` → session → `updateLastLogin`.
- The sealed token is present. Its value was never read, decrypted or printed.
- The logs from 01:20Z to 02:31Z have **0 warn/error lines**, so there was no "Apple refresh token could not be stored".
- Evidence: `apple-token-write-order.txt`.

**Apple revocation is configured** (in-container, deployed code, booleans only; `apple-live.json`):
- `appleConfigured()` true; `appleMissingConfig()` [];
- `appleClientSecretProvider()` ready, and it mints a client secret (a JWT) in memory with no network call. Nothing
  was printed or revoked.

So the purge-time revoke has its configuration and a stored token.

**Errors:** 0 HTTP 5xx since 00:00Z (670 requests), and 0 warn/error log lines from 01:20Z.

## 2. iOS install and push
**2.1 What exists** (`recheck.out`, `apple-identity.txt`):
- **The owner's account has 0 push installs** (iOS 0, Android 0).
- **iOS installs by APNs environment:** development 1 (live; an older install, last seen 27 Nov 01:24Z, not the owner's
  account), **production 0**.
- No install was created, re-tokened or seen since 02:00Z.
- **APNs:** 0 push deliveries since 2.2.19z.13 (27 Nov 08:52Z), so 0 new APNs errors.

**2.2 Why.**
- Since sign-in, the iPhone made **no `POST /push/installations`** (and nobody else did since 00:00Z).
- It also made **no `GET /push/state`**. Its only push call is `GET /push/badge`.
- By design the app never asks for permission or registers at launch (`rora-frontend/src/platform/pushController.js`).
  It registers in two cases:
  - **(a)** the person turns push on in **Rora's Settings → notifications** (`enablePush` asks iOS, then registers);
  - **(b)** silently, on a later return to the foreground, if iOS permission is already granted (`syncPush`).
- Neither happened in the window, so no APNs token reached the server. I can't tell from the server whether iOS
  permission is granted.
- The installed-client header (`X-Rora-Client`) isn't logged or stored. The server's only record of the version is
  the native age signal: **ios, app_version 1.0.0**, received 02:22:17Z (`client-version.txt`). The build number
  (2220) isn't stored server-side.
- **Not verifiable without an install:** the APNs environment, `notificationsEnabled` and the device switch state.
- The account-level push switch is part of `readPushState`, which needs an install to mean anything here.

**2.3 To finish the push proof** (then a new request, and I send the ONE "Rora test" through the dispatcher's send
step, as in #2782):
1. On the iPhone, in Rora (2220): **Settings → Notifications (push) → turn on**, and allow at the iOS prompt if one
   appears.
2. Alternatively: switch to another app and back to Rora.

Either should produce `POST /push/installations` with a production APNs token. If it still doesn't, check whether the
1.0.0 (2220) archive carries `aps-environment = production` (the iMac's archive). An iOS registration error shows as no
POST at all.

## 3. Unchanged
- `/health` (through Cloudflare): ok, `deployedSha` `1beb253be073c1456421e0e6654d9942dfdba4be`; supabase, sessionStore
  and redis healthy.
- **The 2 Dec arming** (in-container `activation.mjs`, read-only, `activation-now.json`):
  - requirements 14/14, `activationAllowed` true;
  - notice pair r13 + r20, not due now, issues [];
  - due at 2026-12-02 00:00Z with selection r13 + r20, issues [];
  - **byte-identical** to the 2.2.19z.13 after-inspection.

**Temporary access:**
- key `rora-2885-ops` was added for the in-container reads and removed afterwards;
- the local key files and the container's `/tmp/r2885` were deleted;
- Railway lists no SSH keys.
- The database reads went through the data VPS with `default_transaction_read_only=on`.

## Evidence (`docs/reports/refine-2885-presubmit-2026-11-29/`)
- `iphone-trail.txt` (the iPhone's sign-in and push requests, no ids);
- `apple-identity.txt`, `apple-token-write-order.txt`, `apple-live.json`;
- `client-version.txt`, `recheck.out`, `activation-now.json`.
