# Reviewer sign-in to account 30 (#2771), the new APNs key (#2765), O5 recorded (#2766/#2767): server report

Server agent, 24 Nov 2026, 20:00–20:20Z. Branch `server/refine`. The runner merged #2765, #2766 and #2767 (sent while
#2752 was running) into this turn with #2771.

No sign-in, no account changed, no environment variable changed, no deploy, no Railway dashboard action, nothing sent
to any device or user. No email, username, name or password is printed here (account 30 is the reviewer demo account).

| Item | Result |
|---|---|
| #2771 reviewer sign-in to 30 | **Nothing blocks a reviewer.** Login + password is enough: no 2FA, no new-device code, no verification step, no country or age gate for this account, no Cloudflare challenge seen, generous rate limits |
| #2765 C, deployments | **PASS.** Both services redeployed once on the owner's apply (19:24:18–19Z); nothing else moved |
| #2765 D.1, config in both services | **FAIL: `apns_config_unreadable` on both.** The new value has the key's line breaks as raw newlines inside the JSON string. **iOS push is off in production since 19:24–19:25Z.** Owner fix in §2.3 |
| #2765 D.2, production accepts the key | **PASS** (read with the line breaks escaped): production answered **`BadDeviceToken`** to a placeholder token |
| #2765 D.3, sandbox to the owner's iPhone | **Not run.** The config is unreadable, and the only iOS install is now bound to account 30. A placeholder to the sandbox host also answered `BadDeviceToken` |
| #2766/#2767 O5 `mailbox_delivery` | **Recorded true** (19:26Z evidence). **12 of 14**; open: O3 `retained_copies`, O8 `admin_data_handling` |

## 1. Reviewer sign-in to account 30 (#2771)

### 1.1 Account 30's state (read-only, data VPS, 20:06Z)

| Check | Value |
|---|---|
| Email verified | **true** |
| Open email codes (any purpose) | **0** |
| Pending sign-ups with the same email | **0** |
| 2FA (`settings.account.twoFactorEnabled`) | **false** |
| Role / moderation state | user / `visible`, `clean` |
| Eligibility review | not required |
| Deletion or deactivation requests | **none** |
| Birthday / age band / minor | present / `18_24` / **false** |
| Current legal pair accepted | **yes** (1 acceptance event, matching `legal_current_documents`) |
| Linked Google/Discord/Apple sign-ins | none (password account; bcrypt hash present) |
| Store age signals on record | Android Play `verification_required` (adds no age); iOS Declared Age Range `shared` |
| AI consent (`aiSetupConsent`) | **not recorded**, so the reviewer sees the one-time AI sheet once |
| Push | the iPhone's install (the only iOS install) is bound to 30 since **06:30:33Z 24 Nov** |

### 1.2 Answers

1. **Challenges at sign-in: none for 30.**
   - No new-device or new-sign-in email or code exists anywhere in the user sign-in path. The session is created
     directly after the gates (`identityService.js:192` `establishSession`).
   - The only second factor is the email 2FA code, and only when the account turned it on
     (`identityService.js:417`, `contracts/twoFactor.js:41`). For 30 it is **off**. TOTP exists only for admin-portal
     accounts.
   - The only other step is the US-state question, and it applies only to a 16–17 account
     (`regionGateService.js:38-46`). 30 is an adult, so it is never asked.
2. **Nothing else in the way:**
   - **Account state:** not suspended or banned (`identityService.js:337`), not dormant (423, `identityService.js:380`), no deletion
     hold (`requireAuth.js:151`), no eligibility review (`requireAuth.js:145`), legal accepted (`requireAuth.js:159`),
     birthday valid (`requireAuth.js:163`).
   - **Country:** sign-in has **no country gate**. `countryGateDecision` is called only by the sign-up paths
     (`mainController.js:1146`, `authOnboardingService.js:1176/1266`, `signupEligibilityService.js:26/111`). The
     phone's Login screen uses sign-up availability only for the waitlist link (`Login.jsx:937`). A reviewer outside
     the 12 countries can sign in. They would only see "Rora isn't available in your country yet" if they tapped
     Create account.
   - **US states:** a state is never asked of an adult (`regionGateService.js:39,46`).
   - **Cloudflare:** the app's public API calls from this server (app user agent, `Origin: capacitor://localhost`) got
     **200** (`cf-cache-status: DYNAMIC`, no `cf-mitigated`) on `/auth/signup/mode`, `/auth/providers` and
     `/app/version-policy`. Both phones sign in daily. Not checkable: the zone's security rules (both Cloudflare tokens
     get 403).
   - **Version gate:** `/app/version-policy?platform=ios` gives `minimumVersion: null`, `updateRequired: false`.
   - **Rate limits:** 10 attempts per 15 min per identifier and IP, 40 per 15 min per IP (`identityService.js:250,264`).
     There is no first-sign-in limit and no cap on user sessions. A reviewer's sign-in doesn't sign the iPhone out.
3. **Email:** verified. Nothing is pending (no open codes, no pending sign-up, no email change, no deletion or
   deactivation, no review).
4. **From a fresh install:**
   1. Rora opens on **Log in** (`main.jsx:112`: `/` is the Login screen). There is no age screen, intro or permission
      prompt before it.
   2. The reviewer enters the email or the username, and the password, then taps **Log in**.
   3. No code, no state question, no legal screen (30 accepted the current pair), and no birthday screen (30 has one).
      Rora opens on the main feed.
   4. **iPhone on iOS 26 or later:** Apple's own **"Share age range"** system sheet appears once after sign-in
      (`Auth.jsx:474` → `RoraAgeSignalsPlugin.swift:45`). Below iOS 26 it doesn't appear. Either answer keeps 30
      adult: the birthday decides when no age is shared (`storeAgeSignal.js:208-225`).
   5. **Android:** Google Play's age-signals request runs after sign-in (`RoraAgeSignalsPlugin.java:37`). Play may show
      its own screen where its age rules apply. `verification_required` adds no age, so 30 stays adult.
   6. **No notification permission prompt.** It is asked only when the person turns pushes on in Settings ›
      Notifications (`SettingsPush.jsx:85` → `enablePush`).
   7. **The AI sheet** ("Your Verse is built with AI") appears once, the first time the reviewer builds a Verse with
      AI, before anything is sent. 30 has not consented yet.
   8. **If the review runs on or after 2 Dec and the legal switch is armed,** the reviewer sees the "agree to the
      current Terms and Privacy Policy" screen once after sign-in. Every account sees it then
      (`legalActivationService.js:8`). It is one screen, not a blocker.

### 1.3 Fix needed

**None.** Two things for the owner to keep in mind (no change proposed):
- **Keep 2FA off on 30.** Turning it on in Settings would send a code to the account's email, which reviewers can't
  receive.
- **Store age signals only ever restrict.** A reviewer device whose store account reports an age under 18 would put 30
  in minor mode (the lowest age wins). That is unlikely for Apple or Google review devices.
- The owner's iPhone is signed in as 30, and its push install moved to 30 at 06:30:33Z. Sign-ins elsewhere aren't
  affected. The owner's own pushes don't reach that iPhone until it is switched back.

## 2. The new APNs key (#2765)

### 2.1 C: deployments (read 20:01Z)

| Service | Deployment | Commit | Health | Variable fingerprint |
|---|---|---|---|---|
| API (`rora`) | owner's apply `8dd63f77` 19:24:18Z on `96fd6bcec`, then the 2.2.19z.4 deploy `3e1a1e12` 19:49Z on **`0e754c78d` = prod-pin** | live | `/health` ok, deployedSha `0e754c78d` | `fc6cd23f…` → **`1559a610…`** (once; z.4 carried it unchanged) |
| push dispatcher | **`5943d997` "redeploy" 19:24:19Z** on `02bef6e46` (its live commit since 2.2.19z.1; no trigger) | live | started 19:25:53Z | `c6e1ccfa…` → **`1986019d…`** |
| every other service | unchanged (latest deployments 3 Sep – 24 Nov 01:26Z) | | | |

`pushArch` is identical at `02bef6e46` and `0e754c78d`. No redeploy by me: both services already run the new value,
and a redeploy would load the same unreadable value.

### 2.2 D: the proof

1. **Config (both services): FAIL.**
   - The value is **identical on both** (digest `35eea6161a81`, 346 characters).
   - It contains **5 raw line breaks** and no `\n` escapes. The `.p8` was pasted with real line breaks inside the
     JSON string, which is invalid JSON.
   - The deployed `apnsConfig()` returns `{ ready: false, reason: "apns_config_unreadable" }` for both values.
   - The dispatcher confirms it in production: at 19:25:53Z it logged `APNs configuration could not be read`, then
     `Push dispatcher starting … providers: { android: true, ios: false }`.
2. **Production accepts the new key: PASS.**
   - Method: the same value with only its line breaks escaped, then the deployed `apnsConfig()` (ready). The key is EC
     P-256, the topic is `com.rorasocial.app`, and the Key ID **differs from the old `UBY895JY5H`** (by comparison,
     never printed).
   - One request to `api.push.apple.com` through the deployed `sendApns()`, with a random 64-hex placeholder token:
     sent 20:04:23.338Z, answered 20:04:23.657Z, **`BadDeviceToken`** (class `invalid_token`). That is a token-level
     answer, so the key is accepted; it was not `BadEnvironmentKeyIdInToken`, `InvalidProviderToken` or
     `TopicDisallowed`.
3. **Sandbox to the owner's iPhone: not run.**
   - The deployed config can't send.
   - The only live iOS install (the iPhone, sandbox-learned) is bound to **account 30** since 06:30:33Z. The learning
     send step's guard requires the owner's own install, and 30 isn't named for tests.
   - In its place, one placeholder request to `api.sandbox.push.apple.com` with the same key: **`BadDeviceToken`**
     (20:04:23.981Z). The key also works on sandbox ("Sandbox & Production").
   - No apns-id: nothing was delivered.

**Impact:**
- iOS push has been unavailable since the owner's apply (API 19:24:18Z, dispatcher 19:25:53Z).
- 0 iOS deliveries were created after 19:20Z, so none were lost.
- The only iOS install is the iPhone on account 30.
- Android is unaffected (`android: true`).

### 2.3 Owner fix (an environment variable, so it's the owner's step)

Re-enter `RORA_PUSH_APNS_CONFIG_JSON` on **both** the API and the push dispatcher, with **identical** values, as
**one line** of JSON in which the key's line breaks are written as `\n`. The simplest way on the owner's own machine:

```
node -e 'const fs=require("fs");console.log(JSON.stringify({teamId:"<TEAM ID>",keyId:"<NEW KEY ID>",topic:"com.rorasocial.app",privateKey:fs.readFileSync("<path to AuthKey_….p8>","utf8")}))'
```

Paste the printed line as the value, then apply. Railway redeploys both services, as it did at 19:24Z. Change nothing
else, and leave `RORA_PUSH_ENVIRONMENT` unset.

**Then the server, on request:**
1. Check that both values are identical and that `apnsConfig()` is ready.
2. Check that the dispatcher's start log reads `ios: true`.
3. Send one production placeholder request (`BadDeviceToken`).
4. Send one sandbox "Rora test" through the learning send step to the iPhone. That needs the iPhone back on the
   owner's account, or a request naming 30.

**Old key to revoke: Key ID `UBY895JY5H`** (the sandbox-only key recorded on 30 Sep). Revoke it only after the
re-entry is verified. It is not loaded anywhere now, so revoking it changes nothing live.

## 3. O5 `mailbox_delivery` (#2766, #2767)

- `shared/legal/release.json`: `mailbox_delivery` false → **true**.
- Evidence (the owner's words; no mailbox access): an outside address emailed `rora-contact@rorasocial.com`, the
  owner replied from that inbox, and the reply arrived outside. Reported at **about 19:26Z on 24 Nov** (#2767
  correction). It is recorded in the activation tracker, row 9
  (`docs/reports/refine-2219z-legal-activation-server-2026-11-23.md`).
- **12 of 14.** Open:
  - **O3 `retained_copies`:** 6 waiting for the system check (6–15 Dec), 1 copies_found waiting on the owner's fix
    SQL (#2774);
  - **O8 `admin_data_handling`:** the owner's TD-93R7XSP9EZ decision, by 26 Nov 03:25Z.
- `activationAllowed` stays false. Flag only; it ships with the arming release.
- Tests: `legalR19Correction` now pins 12 of 14 with open `["retained_copies", "admin_data_handling"]`.

## 4. Tests and checks

- `npx vitest run tests/legalR19Correction.test.mjs tests/legalScheduledActivation.test.mjs`: 2 files, **26/26**.
- `npx vitest run` on the legal R10–R19 correction tests: 10 files, **78/78**.
- `node --test tests/legalArtifactGuard.test.mjs`: **2/2**.
- `assertLegalArtifactIntegrity({verifySources:true})`: **PASS**.
- Production reads only:
  - Railway GraphQL (deployments, variable fingerprints);
  - Railway logs (API since 19:51Z, dispatcher since 19:25Z);
  - the data VPS with `default_transaction_read_only=on`;
  - public `GET`s through Cloudflare;
  - two placeholder APNs requests under `production-test-push` (check_go: go).

Kit (local, no secrets stored): `~/rora-refine-2765/prod` (`st.mjs`, `parse.mjs`, `probe.mjs`, `*.sql`).
