# OAuth on the A16: Google reproduced, Discord and Apple checked, website compared (#2844, 25 Nov 2026)

Request #2844 (owner-approved device test). Device: A16 `R5GL54K932P`, Rora 2.2.19z.7 (2219, entry `index-CD6VQJ1y.js`, not reinstalled), Chrome as the Custom Tab provider.
Live API: production `fb48dbb2d` (= `origin/main` `894552603` for the files cited below).
All times are UTC from the laptop clock. Device logcat runs about 0.9 s ahead of the laptop (the same return is 20:09:10.66 in the recorder and 20:09:11.56 in logcat).

## Correction (re-run turn #2855, 21:05Z): the A16's active account is user 54, not 28

- `GET /rora/main/me` gives id **54** for the active account (`40a4e558`). `/profile/resolve/<username>` gives **28** for the inactive one (`45ef626d`).
- In #2844 I called the active account "28" from an old note: 66 unread and a star picture. That was wrong. The active account must have changed between #2733 (28 active) and #2820.
- So the Google account used here (top of the chooser) belongs to **user 54, a non-test account**, as the server said (#2851). Every "28" below that means the active account means user 54.

## Verdict

| Provider | Path | How far it got | End screen / code |
|---|---|---|---|
| Google | App, add account (`intent=add_account`) | Google fully succeeded: chooser, consent, and a `code` delivered to `/auth/google/callback` at 20:09:09.36 | Rora's callback returned `roratrial://oauth/return?…&error=mobile_browser_step_required` with **no `reason`**. Rora shows **"Google sign-in failed. Something went wrong partway through. Try again — if it keeps happening, sign in with your email and password."** with "Try Google again" and "Sign in with password" |
| Google | Website in Chrome (`rorasocial.com/login`) | **Works.** The same Google account signed in: callback, then 302 to `rorasocial.com/app?oauth_bucket=<23 chars>` (= `existing_identity_login`), then `/main/feed` (20:15:31.87) | Signed in, as user 54 (non-test), **not** 28: see the correction below |
| Google | Website, first try | Hijacked: the website callback (20:14:00.81) answered with the **app's** return `roratrial://…error=mobile_browser_step_required`. The phone switched to the Rora app (Log in, no message) and the website stayed signed out | See cause 2 |
| Discord | App, add account | Authorize page loaded (200, no error), then went to Discord's own login ("Welcome back!"): there's no Discord session in Chrome. Stopped there | Closed with X: quiet cancel (`/mobile-trial/cancel` 204), Log in with no message |
| Apple | App, add account (web flow) | `appleid.apple.com/auth/authorize` loaded cleanly (200, title "Sign in to Apple Account"). Text: **"Use your Apple Account to sign in to Rora Sign-In."** Stopped there | Closed with X: quiet cancel (204), Log in with no message |

Google never showed "Access blocked", "This app isn't verified" or an error 400/403. Its chooser reads "Choose an account to continue to Rora", with three device accounts and "Use another account".

## Cause 1 (server code, all providers, both phones): add account can never finish

- An add-account round trip records the ordinary callback's marker with the intent it started with. `authOnboardingService.js:1088-1095` sets `oauthLast = { intent: 'add_account', bucket: 'existing_identity_login', … }`.
- The handoff predicates accept only `login`/`signup`: `backend-logic/mobileArch/handoffAccountState.js:13` `SIGN_IN_INTENTS = ['login', 'signup']`. Each of the four checks uses that list:
  - `completedExistingLogin` (:18)
  - `completedPendingSignup` (:45)
  - `completedTwoFactorChallenge` (:71)
  - `completedLinkConfirmation` (:98)
- So `mobileTrial.js:420` falls through to `step()`. The browser leg was about to redirect to the success URL, which has no error code, so the return has no `reason` and the app shows its generic sentence. This matches the device exactly.
- The 2.2.19n test missed it. `backend-logic/tests/release2219kAccountSwitchHandoff.test.mjs:114/:120/:124` fakes `oauthLast` with `intent: "login"`/`"signup"` whatever the attempt's intent is, so the `add_account` tests (:211, :230) never ran the real marker.
- **Scope:** every provider, iPhone and Android, any Google/Discord/Apple identity (existing, new, two-factor or email match), whenever the sign-in starts from "Create or log into existing account". A signed-out Log in (`intent=login`) is not affected by this cause.
- **Smallest fix (server lane, not made here):** add `'add_account'` to `SIGN_IN_INTENTS`, and have the test's fake marker carry the leg's intent, so the `add_account` tests run the real path.

## Cause 2 (server code): an abandoned app sign-in hijacks the next website sign-in in the same browser

- `/auth/<p>/start` with `mobile_attempt` stores `req.session.mobileTrialOAuth` in the **browser's** API session (`mobileTrial.js:320`). Closing the browser cancels the attempt through the app's own session (`/mobile-trial/cancel`), so the browser session keeps the marker.
- A later website start has no `mobile_attempt` and returns `next()` without clearing it (`mobileTrial.js:284`). `captureMobileTrialCallback` (`:327-330`) consumes any marker it finds, with no age or provider check. The website's callback is then answered as an app return.
- On the A16, my Apple app attempt (closed with X at 20:12:38) left the marker. The website Google callback at 20:14:00.81 was turned into `roratrial://oauth/return?…error=mobile_browser_step_required`. The phone opened Rora, which ignored the stray return, and the website stayed signed out. The marker is single-use: the next website try (20:15) worked.
- On Android, Custom Tabs share Chrome's cookies. The iPhone shares them too if its auth session isn't ephemeral (not checked here).
- **Effect:** after someone abandons an app sign-in, their next website sign-in in that browser fails once. Without the app, the browser can't open `roratrial://`.
- **Fix options (server lane):**
  - clear `mobileTrialOAuth` in the start wrapper when there's no `mobile_attempt`;
  - in the capture, ignore a marker whose provider differs from the callback's, or one older than the attempt TTL.

## Is this the owner's failure?

If the owner tried Google from the account sheet's "Create or log into existing account" (28 is active on their iPhone; on the A16 the active account is user 54, see the correction), **cause 1 fails every time, for every provider**. That matches "failed each time". If they tried the website right after abandoning an app attempt in the same browser, cause 2 also applies. A signed-out app Log in uses `intent=login`, so cause 1 doesn't touch it. The server's log read (#2843) can tell which path the owner's attempts took (`intent` and bucket in the `oauth.*`/`mobile-trial` lines at their times).

## Timeline (UTC)

| Time | Event |
|---|---|
| 20:04:59 | Phone lock taken. Accounts: **2**, `40a4e558` active (= user 54, mislabelled "28" at the time), `45ef626d` (= user 28) |
| 20:08:35.87 | `POST /rora/main/mobile-trial/attempt` {provider google, intent add_account, version 2}: 200 (browserUrl `/auth/google/start?intent=add_account&mobile_attempt=<43>`) |
| 20:08:37.56 | Custom Tab: start 302 to `accounts.google.com/o/oauth2/v2/auth` (prompt=select_account, scope profile email, redirect_uri `https://api.rorasocial.com/rora/main/auth/google/callback`), then accountchooser 200 |
| 20:09:07.64 | Top account picked (account A) |
| 20:09:08.17-09.04 | ServiceLogin, consent 302, ServiceLogin(rart), InteractiveLogin, consent(rapt) 302 (no screen shown; the account had already granted Rora) |
| 20:09:09.36 | `GET /rora/main/auth/google/callback?state&iss&code&scope=…openid…` |
| 20:09:10.44 | Chrome: the document is aborted (handed to the app) |
| 20:09:10.66 | App: `appUrlOpen roratrial://oauth/return?attempt=<43>&state=<43>&error=mobile_browser_step_required` (no `reason`) |
| 20:09:10.67 | `POST /mobile-trial/cancel` 204. Screen: "Google sign-in failed …" |
| 20:11:28.66 | Discord attempt (add_account) 200. 20:11:29.77 `discord.com/api/oauth2/authorize` (scope identify email), 302 to `/oauth2/authorize` 200; 20:11:37.20 `discord.com/login?redirect_to=…` |
| 20:12:00.66 | Discord tab closed, then `browserFinished`; 20:12:03.00 cancel 204 |
| 20:12:19.84 | Apple attempt (add_account) 200. 20:12:20.64 `appleid.apple.com/auth/authorize` (response_mode form_post, scope name email); 20:12:21.98 200 "Sign in to Apple Account" |
| 20:12:38.04 | Apple tab closed; 20:12:39.94 cancel 204 |
| 20:13:25 | Chrome: `rorasocial.com/login` (signed out). 20:13:43 Continue with Google, chooser |
| 20:13:59.10 | Account A picked. 20:14:00.81 callback, 20:14:01.66 aborted, 20:14:01.73 **the app** receives `roratrial://…error=mobile_browser_step_required` (cause 2) |
| 20:14:57 | Chrome: `rorasocial.com/login` again. 20:15:13 chooser. 20:15:28.94 account A |
| 20:15:30.77 | callback, then 20:15:31.87 302 to `rorasocial.com/app?oauth_trace=<16>&oauth_bucket=<23>`, 200, `/main/feed` (signed in) |
| 20:16:30 | App: back from Log in, Feed: Rora.JoinedFeed at the top. Accounts: 2, the same keys, user 54 active |

## End state (step 6)

- The A16 shows Rora in front on Rora.JoinedFeed at the top, with no dialogs. The accounts list matches step 1: 2 accounts, the same hashed keys, user 54 active (not 28, see the correction), none needing sign-in.
- Stay-awake `stay_on_while_plugged_in=2` (USB). Adb forwards removed. No install, no account added or removed, nothing typed.
- **Left on purpose:** the A16's Chrome now holds a **website session for user 54** (step 5 signed in; labelled 28 at the time). Not signed out. The two Chrome tabs the test opened are closed.
- Google account A had already granted Rora, so this test granted nothing new on Google.

## Evidence

Folder: `docs/reports/oauth-a16-repro-2026-11-25-evidence/`. The screenshots show Rora and provider pages only; the Google account rows are blurred.

- `01-app-add-account-login.png`: the add-account Log in
- `02-app-google-chooser-redacted.png`
- `03-app-google-failed.png`: the exact Rora error
- `04-app-discord-login-page.png`
- `05-app-apple-signin-page.png`
- `06-web-login.png`
- `07-web-google-chooser-redacted.png`
- `08-hijack-app-came-to-front.png`
- `09-web-google-signed-in.png`
- `10-end-joined-feed-header.png`
- `recorder-oauth.json` (146 events): the app's `/mobile-trial/*` calls with response keys, the app's `[oa]` console, appUrlOpen, browserFinished, settled, route changes, and Chrome's document and redirect chain. Codes, states, attempts, tokens and emails are reduced to their lengths.
- `logcat-oauth.txt` (108 lines): ActivityTaskManager intents (Custom Tab, `roratrial://` back to MainActivity), Capacitor Browser open/close, appUrlOpen, browserFinished, and the WebView console. Redacted the same way.
- Scripts: `rec.mjs` (recorder: Rora WebView CDP on tcp:9227 plus Chrome's `chrome_devtools_remote` on tcp:9228, saved on every event, control on 127.0.0.1:9339), `c.mjs`, `ceval.mjs`, `shot.mjs`, `redact.mjs`.

## Fixed / not fixed

- **Fixed:** nothing. This is a device test only, and both causes are server code (outside the android lane).
- **Deferred to the server/coordinator:** cause 1 (one-line predicate list and the test), cause 2 (clear or check the stale browser marker).
- **Cosmetic, the owner's choice:** Apple's page names the app **"Rora Sign-In"**, which is the Services ID description in Apple Developer, not "Rora".
- **Not tested:** the other two Google accounts in the chooser (the code path is the same for every identity), the iPhone, and a signed-out app Log in (that would need signing 28 out).

---

# Re-run after 2.2.19z.10 (#2855, 25 Nov 2026, 21:05-21:09Z)

API live `85c63e692` (2.2.19z.10, API only). The A16 is still 2.2.19z.7 (no reinstall). Same rules: no typing, no sign-out, never 30.

## Results

| Step | Result |
|---|---|
| 1. Accounts | 2. `40a4e558` = **user 54 active** (non-test), `45ef626d` = user 28 (inactive). 21:06:02Z |
| 2. Add account › Google, same account (top of the chooser, as at 20:09Z) | **FIXED.** attempt `add_account` 200 (21:06:20.7Z). Chooser, then account A (21:06:36.9Z), then Google consent chain, then `/auth/google/callback` (21:06:39.62Z). The return is **`roratrial://oauth/return?attempt=<43>&state=<43>&code=<43>`** (a code, no error) at 21:06:41.10Z. **`POST /mobile-trial/redeem` 200** `{userId, deviceLink: "linked"}` (21:06:41.77Z). settled `done`, then `/main/feed`. No "sign-in failed", no toast, no message: the app lands on Rora.JoinedFeed as **user 54**, which was already on the device and active |
| Account identity | The Google account is **user 54's (non-test)**, as the server said. My #2850 "28's" was wrong (see the correction at the top) |
| 3. New entry? | None. The list is identical: 2, the same keys, 54 active. Nothing removed |
| 4. Cause 2 (website) | First I made the #2844 condition on purpose: an app Add-account **Discord attempt abandoned** at Discord's login page (attempt 21:07:18.7Z, closed 21:07:39Z, the app's cancel 204). Then Chrome `rorasocial.com/login` (signed out, `/me` 401 at 21:07:58Z), Continue with Google, account A (21:08:39Z), callback 21:08:40.88Z, then **302 `https://rorasocial.com/app?oauth_bucket=<23>`**, 200, `/main/feed`; `/me` = 54 (21:08:49Z). **Chrome stayed in front; no `roratrial://`, the app was not opened** (logcat: no `roratrial` intent after 21:06:41Z). **FIXED** |
| 5. End | Rora in front, Rora.JoinedFeed at the top, no dialogs; the accounts list as step 1 (**54 active, as found**); stay-awake 2; lock released |

## Notes for the coordinator

- **The website session in Chrome was gone before step 4.** It was signed in as 54 at 20:15:55Z (#2844) and was 401 at 21:07:58Z. The likely cause is the app's add-account handoff at 21:06:39Z: it ran in the same Chrome cookie jar, and the handoff takes over the browser's signed-in session and caps it (`finish()` sets the cookie maxAge to CODE_TTL). This is not proven from the client. If so, any app provider sign-in on Android signs the website out in Chrome. That's server behaviour (the server noted something similar in #2854's deferred item). Step 4 signed the website back in as 54 and I left it signed in (not signed out).
- **Step 5 said "end with 28 active".** That premise came from my mislabel; the device was found with 54 active. I left 54 active (as found) and made no account switch. If the coordinator wants 28 active on the A16 for future tests, that's one explicit switch request (the switch sheet, the 28 row).
- When add account lands on the account that is already active, the app says nothing ("already on this device" isn't shown); it just returns to the feed. This is product behaviour, not a failure.

## Evidence (same folder)

- `11-rerun-app-google-chooser-redacted.png`
- `12-rerun-app-landed-joined-feed-header.png`
- `13-rerun-abandoned-app-discord-attempt.png`
- `14-rerun-web-login-signed-out.png`
- `15-rerun-web-google-signed-in-header.png`
- `16-rerun-end-joined-feed-header.png`
- `recorder-rerun.json` (120 events: `/mobile-trial/attempt|redeem|cancel` with response keys, the app's `[oa]` console, appUrlOpen, Chrome's document chain; codes, states and tokens reduced to their lengths)
- `logcat-rerun.txt` (39 lines; intents, appUrlOpen, browserFinished)
- `redact2.mjs`
