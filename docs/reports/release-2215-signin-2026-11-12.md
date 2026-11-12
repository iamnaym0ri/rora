# Release 2.2.15: app and website sign-in fixes — 12 November 2026

Owner brief: "Lets do a 2.2.15 fix that addresses all of these new problems." This is a phone-freeze exception for exactly the sign-in, Register and Settings → Connected accounts surfaces, on the apps, the website on phones and the desktop website.

## Status

| | |
|---|---|
| Release head (R) | `f4837f3654a9609fab865b2a9b4a72f44841caa7` = tag `release/2.2.15`: the fix `8c3be4c5` + one restated backend test `f4837f36`, on R″ `9e707361` (which already contains main `5ea3dced`) |
| Freeze record | `1c941673c00a06aee6eedeac39abbb887168be90` `[skip ci]`, the main head (fast-forward from `5ea3dced`) |
| Version | 2.2.15, build 2215 (apps: `RORA_APP_VERSION=2.2.15 RORA_APP_BUILD=2215` at build time; no repo change, as for 2.2.14) |
| CI on R | **10/10** on `f4837f36` (Rora Baseline Checks run 43148586379, Secret Scan 43148586360, Rora Backend Suites 43148586332: the whole backend vitest, the security node suites including the new migration-51 proof, embed worker, legal integrity). Also 10/10 on the fix commit `8c3be4c5` |
| Pushed | `main` = `1c941673` (fast-forward from `5ea3dced`; the pre-push hook re-ran freeze check and gate: PASS); tag `release/2.2.15` → `f4837f36`. `prod-pin` unchanged (R″). The push deployed nothing (API still `c4e06c87`, Vercel production still `dpl_CZgL82KV`) |
| Phone freeze | `phone:freeze-check` PASS and `phone:freeze-gate` PASS against `release/2.2.15` (app 152 files `0d15d40c3b7c2b82`; web-phone 192 files `f1a36178fcddf0ef`; native shells and locked dependencies unchanged) |
| Legal | integrity PASS (357 bindings; 6 re-recorded, listed below for legal review) |
| Migration | 51 (Apple disconnect): applied 03:42:34Z with the owner's approval; verify passed |
| Deployed | **Applied 12 Nov 03:42–04:08Z** (receipt below): migration 51, API `f48c86ec` on R, prod-pin = R, website `dpl_FnVwf951RHR5Aobe7vX6cESErm6X`. No variables changed. |

## 1. What the logs and the catalog show (classes and codes only)

Read-only: the API's deployment and HTTP logs for `c4e06c87` (R″, handoff on since 01:26:10Z), reduced to route templates, statuses, timings, platform class and fixed codes, plus the production catalog on rora-data-vps (inside the DB container, read-only, catalog only). No ids, usernames, emails, tokens or provider ids are in this report or its evidence. Evidence: `release-2215-signin-2026-11-12/evidence/diag-*`.

The owner's test, as the API saw it (all on the iPhone):

| Time (Z) | Flow | What the API did |
|---|---|---|
| 01:45–01:47 | Login → Apple ×3, Google ×1 | Callback reached account matching (verified email present), no identity, no email match → `oauth_not_linked` → the app got `mobile_browser_step_required` → no `/redeem`, `/cancel` 204 → the generic toast |
| 01:45:49 | Login → Discord | Callback → `/redeem` 200 (linked account) |
| 01:49 | Login → Google | As 01:45 (not linked) |
| 02:09:40 | Settings → Connect Apple | Callback 303 → `/redeem` 200 (linked) |
| 02:10:35 | Login → Apple | `/redeem` 200 (now linked) |
| 02:11–02:12 | Settings → Disconnect Apple ×3 (+1 wrong password) | 500 `disconnect_failed`, log "Disconnect failed" `P0001 invalid_provider` ×3; the wrong password 401 |
| 02:18:10 | Settings → Connect Google | Callback 302 (a code was issued) → `/redeem` **400** in 52 ms |

### D. Disconnect: root cause

`disconnect_oauth_identity_v1` in production (catalog, 12 Nov) still reads `IF p_provider NOT IN ('google','discord') THEN RAISE EXCEPTION 'invalid_provider'`. It predates Sign in with Apple (migration 21, release 2.1), and nothing updated its list when Apple was added. The backend's own allowlist accepts `apple`, so the password check passed and the database refused after it: P0001 → 500 `disconnect_failed`.
- The app then showed **"Rora is temporarily unavailable"**. That is the global outage notice, raised by the axios layer for any 5xx (`servicePresentation`: status ≥ 500 → "service"). The Settings dialog's own sentence ("Couldn't disconnect that account. Try again.") sat under it.
- Everything else in the function matches the tables:
  - signature `(bigint, text)`;
  - SECURITY DEFINER, owner `postgres`, `search_path=pg_catalog, public`;
  - EXECUTE for `postgres` and `service_role` only;
  - `oauth_identities` (`user_id`, `provider`, unique `(user_id, provider)`);
  - the connector row it also removes: `user_connectors`, social, `connector_key = provider`.
- Production holds Apple 2 and Discord 8 identities, **no Google identity at all**, and no social connector rows (aggregate counts).

### C. Settings → Connect Google: root cause

The 400 was `mobile_attempt_invalid` at `/redeem`'s first check: the session's `mobileTrialAttempt` marker was gone. The timings (pino, start → end):

```
02:18:09.186 → 02:18:09.436  POST /attempt          (writes mobileTrialAttempt + mobileTrialIntent into the session)
02:18:09.233 → 02:18:09.473  GET  /calls/incoming   (the app's 5-second poll, same signed-in session)
02:18:19.126 → 02:18:19.178  POST /redeem   400
```

- **The mechanism.** Every signed-in request MODIFIES the session: `sessionTimeout` sets `lastActivity` on every request. express-session therefore writes the whole session back at the end of each request. The poll read the session before `/attempt` saved the marker and wrote it back after, without the marker: a **lost update**.
- **Why Apple worked and Google didn't.** Apple's `/attempt` at 02:09:39 overlapped nothing. It is timing, not the provider: any link attempt that overlaps a poll fails, roughly one in ten with one poll every 5.5 s. Login and signup are anonymous, so they are not affected.
- **Google's provider leg works.** All three Google callbacks today reached account matching with a verified email. No passport failure was logged, and the `redirect_uri` is on `https://api.rorasocial.com` (verified for 2.2.13b).
- **The desktop website's Google sign-in** uses the same strategy and callback. The retained logs hold no web Google traffic to read (older deployments' logs have aged out; the 11 Nov 23:45 Google start is my own 2.2.13b probe). The owner's desktop test settles it.
- **The web Connect flow has the same exposure.** It keeps its state in the same session (`oauthIntent`, `oauthState:<provider>`), so an overlapping request on a signed-in session can erase it the same way. The web would then show "That sign-in link expired".
- `failure()` logged only "Mobile trial operation failed", and nothing at all for a refusal. It now logs a fixed class/code/check word.

### A and B confirmed in code (R″ / main `5ea3dced`)

- **A.** Login with a provider no account uses was a dead end on the web (`/login?error=oauth_not_linked`) and in the app (`mobile_browser_step_required` → trial wording → one toast).
  - **The reverse case is confirmed broken in the app.** For Register → an already-linked provider, the web signs the person in (step 1 of the callback). The app's signup branch accepted only a pending signup, so it ended in the step error.
- **B.** Settings reset `connectingProvider` only on `rora:provider-linked`. Every failure, a closed Android browser and iOS Cancel left "Redirecting...".
  - Login and Register reset on the call returning, but showed a generic toast. iOS Cancel showed "Could not open system sign-in".

## 2. What changed

### Server (API)

- **C, at the root (two parts).**
  1. **The handoff binding lives only in the attempt record** (Redis), never in the session blob.
     - The record already held the app-session digest and the intent. `/redeem` now reads the intent with a new non-consuming `peek` (session-bound), then redeems with the compare-and-swap as before. `/cancel` relies on the record's session, verifier and state binding.
     - Every guarantee is kept: the attempt answers only to the session that created it, PKCE, state, single use.
     - The fix is independent of timing (test C passes with a rewrite forced).
  2. **`sessionTimeout` records activity at most once a minute** (`ACTIVITY_WRITE_INTERVAL_MS`).
     - An ordinary signed-in request is no longer a modification, so it no longer rewrites the session. express-session still re-issues the cookie (`rolling`) and refreshes the stored expiry (`touch`, an UPDATE of `expire` only) on every response.
     - The thirty-day idle window is unchanged.
     - This removes the class for the web's Connect state and anything else set mid-session. The session guard's own cache refresh still rewrites periodically, so the risk is reduced, not zero.
  - The failure log now names the class: `{context, code, check, status}` "Mobile handoff refused" (`check` ∈ app_session, verifier, state, not_complete, code), or `{context, errorClass, errorCode}` "Mobile trial operation failed". Only words matching `^[A-Za-z][A-Za-z0-9_]{0,63}$` are logged.
- **D:** migration 51 (below).
- **3, web.** Login intent, no identity, no email match → `/register?via=<provider>&reason=oauth_not_linked` (+`next`).
  - Only the provider's name travels. No pending signup, no eligibility use, nothing from the profile kept: the age screen stays first. The signup round trip after it is the ordinary signup branch.
- **3, app.** The handoff returns `error=mobile_browser_step_required&reason=<word>`, the word coming from a fixed list (`mobileArch/handoffReasons.js`).
  - The list holds 18 codes the web already emits, each with its web sentence. The word is read from the redirect the ordinary callback was about to issue (`reason`, `error` or `oauth_error`); anything off the list is dropped.
  - The region step (`region_required`) is deliberately not on the list. It needs browser-session state the app does not have, so the app shows the generic sentence.
- **4: an email match continues in the app.**
  - The callback now records an `email_match_confirmation` marker when it stages a link proposal.
  - The capture completes a new outcome, `link_confirmation`, with a sealed reference to the browser session. `/redeem` moves the proposal (`pendingOAuthLink`) into a regenerated app session and destroys the browser's copy. This is exactly the two-factor continuation: attempt binding, PKCE, single-use code, **no session and no link**.
  - The person then confirms the account's password (and second factor, when on) through the ordinary login route, with the web's own confirm step (`/login?error=oauth_email_match_confirm_link&provider=…`). The predicate checks the proposal on its own terms: unexpired, unconfirmed, verified email, provider, the account the marker names.
  - Judged as safe as the 2FA continuation, so the needs-link fallback was not needed.
- **5.** A signup attempt may finish as the ordinary sign-in outcomes (session, 2FA challenge, link confirmation), exactly as the web does. A link attempt still has exactly one outcome, and a login can still never become a signup.
- **Compatibility with installed 2.2.14 apps.** The 2.2.15 app sends `version: 2` with `/attempt`. Only such attempts get the new return shapes (`reason`; `link_confirmation`).
  - A 2.2.14 app rejects unknown return fields, so it keeps exactly the returns it had: the step error and its toast.
  - It still gets the fixes it understands: C (the link survives the overlap), D, and Register → a linked provider signing in.
  - Tested.

### Migration 51 (`backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-12_51_disconnect_apple_identity{,.rollback,.verify}.sql`)

- The change: `'apple'` joins the function's provider list. The body is otherwise the live body verbatim, with the same grants. No table, column, row, RLS or grant change.
- **The verify file:**
  - fails closed;
  - checks the catalog (list, SECURITY DEFINER, owner, pinned search_path, EXECUTE only for `service_role`);
  - calls the function **as `service_role`** (D-066) on account id −1, deleting nothing, in a transaction it rolls back.
- **The rollback** restores the live definition.
- **Proof:** `tests/disconnectAppleIdentity.pgproof.mjs` on disposable PostgreSQL 17, with the production shape. Added to CI's proof list.
  - Before: the live definition refuses Apple with exactly `P0001 invalid_provider`.
  - After: Apple removed with its connector, nothing else; Google and Discord unchanged; other providers refused; anon and authenticated refused.
  - Then the rollback, and idempotent re-apply.
  - `--without-migration`: 6 steps fail (RED); with it, 10/10 (GREEN).

### Client (the apps, the website on phones, the desktop website: one implementation)

- **7, no generic toast and no trial wording.**
  - `finishMobileOAuth` returns an outcome for every ending: login, signup, two_factor, link, `link_confirmation`, `not_linked`, or `failed {code}`. It never throws "Use password login for this trial".
  - `platform/oauthOutcome.js` sends each outcome to the page the web itself lands on, with the web's own signal, so `oauthErrorCopy.js` says it in place:
    - `not_linked` → `/register?via=…&reason=oauth_not_linked`;
    - `link_confirmation` → `/login?error=oauth_email_match_confirm_link&provider=…`;
    - a stop → the screen the person started on (Login or Register) `?error=<code>`;
    - a link failure → Settings, through the event a finished link uses.
  - Login re-reads the link context when that signal arrives while it is already open (per navigation key).
  - The bridge's "Sign-in could not finish. Start again from the app." toast is gone.
- **8, every "Redirecting..." resets.** `mobileOAuth.js` announces `rora:oauth-settled` on every ending: success, every error, the Android browser closed (`browserFinished` → cancel), iOS Cancel and a refused start. Login, Register and Settings listen.
  - iOS Cancel is silent; the sheet's rejection text says "cancel".
  - A refused start (for example an unscreened signup) shows the web's sentence in place.
- **9, Disconnect.** The request carries `roraConnectedAccountOutcome`. `axios.jsx` (one added predicate, `connectedAccountsOutcome.js`: this exact POST route, explicit flag) keeps it out of the global outage notice, so the dialog's server sentence is what shows.
- **10, the Register landing.** The line "No Rora account uses this Google account yet. Create one." (`describeProviderSignupLanding`), the birthday fields, then **Continue with Google**, which screens the birthday first and only then starts the same provider with the signup intent. "Use email instead" returns to the full form.
  - Screenshots (built site, API stubbed): `evidence/register-landing-desktop.png`, `evidence/register-landing-phone.png`.
  - Same component on the desktop and phone website and in the app.

### Legal bindings re-recorded (for legal review)

| File | Before → after |
|---|---|
| `backend-logic/roraArch/services/authOnboardingService.js` | `6e5fa344…` → `1f103a92…` |
| `rora-frontend/src/axios.jsx` | `c2856d44…` → `615e662d…` |
| `rora-frontend/src/main/settings/SettingsPage.jsx` | `4d8262cf…` → `073daadf…` |
| `rora-frontend/src/main/utils/oauthErrorCopy.js` | `4c50eff6…` → `1e95ed0f…` |
| `rora-frontend/src/pages/Login.jsx` | `1106d845…` → `9d137971…` |
| `rora-frontend/src/pages/Register.jsx` | `2f1e197a…` → `6b1a13c5…` |

No legal text, catalog or notice changed.

## 3. Tests (RED on R″ `9e707361` / main `5ea3dced`, GREEN on R)

| Suite | GREEN on R | RED before |
|---|---|---|
| `backend-logic/tests/release2215SignIn.test.mjs` (new, in CI's whole-suite vitest; real router, real callback, real link service, real password login, real `sessionTimeout`, memory session store, emulated Redis CAS) | 16/16 | 13 fail on R″. The 3 that pass there are regression guards (cancel binding, a new person's signup unchanged, the 2.2.14 app's bare step error) |
| `backend-logic/tests/disconnectAppleIdentity.pgproof.mjs` (new, PostgreSQL 17) | 10/10 | 6 fail without the migration |
| `rora-frontend/src/platform/signInOutcomes.test.mjs` (new) | 6/6 | 6/6 fail on main |
| `rora-frontend/src/platform/mobileOAuthOutcomes.mocktest.mjs` (new; `npm run test:mobile-oauth`) | 8/8 | 8/8 fail on main |
| `backend-logic/tests/mobileHandoffProduction.test.mjs` (the 13 production-handoff tests) | 13/13 | — |
| `backend-logic/mobileArch/tests/*.test.mjs` (real Redis `redis:7.4.7-alpine`) | 37/37, 0 skipped | — |
| Whole backend vitest (CI's env) | 317 files, 4918 tests | — |
| `npm run test:mobile` (app platform) | 620 pass, 0 fail | — |

The new backend file covers:
- **C:**
  - an app request overlapping `/attempt` no longer erases the attempt (the 12 Nov failure: `400 mobile_attempt_invalid` on R″);
  - intercepted values and other sessions are still refused, single use;
  - the class: an ordinary request no longer rewrites the session;
  - the failure log carries only fixed words (an injected error message with an email, a user id and the attempt id does not reach it).
- **3:** web redirect, no data kept; app reason; other stops carry the web's code.
- **4:** the proposal moves, no session and no link before the password; a wrong password links nothing; the right one links and signs in; the browser's copy is gone.
- **5:** Discord and Apple sign in from signup; the 2FA challenge; the email proposal.
- **Compatibility:** 2.2.14 apps.
- **The reason list:** the frontend mirror is identical, and every reason has a sentence.

**Two mobileArch assertions were restated, not deleted** (`signupHandoff.test.mjs`, `twoFactorHandoff.test.mjs`).
- They asserted "a signup attempt cannot be completed as a login / has exactly one outcome", which is the rule brief item 5 changes.
- They now assert the new rule (a signup may end as a sign-in or a challenge), and that a signup still cannot settle as a link.

**One more test was restated for the activity throttle** (`f4837f36`, `tests/sessionlessRoutes.test.mjs`, not in CI).
- It asserted the old full-session save on every request. It now asserts both halves of the new rule: within a minute, a touch, not a rewrite; after a minute, the stamp is saved.
- 64/64 together with `pushRegistration` and `realtimeSessionRevocation`.
- The PostgreSQL 17 push proofs that use the real `sessionTimeout` pass unchanged: `pushLogoutRegistrationRace` 19/19, `pushAccountReplacement` 20/20 (`evidence/session-proofs.txt`).

Pre-existing and unrelated, identical on R″, and not in CI:
- `node tests/authOAuthContract.mjs` fails 1 of 88 ("Apple is OFF by default").
- `node tests/settingsContract.contract.mjs` fails 2 of 76 (a settings field with no declared consumer; the password-reset keep-list).

## 4. Phone freeze and the exact bytes

- **The comparison.** Hash-normalised, against the recorded `release/2.2.14` reference: in both the app (152 files) and the web-phone (192 files) builds, **only the entry chunk differs**. 56 and 57 files are renamed by hash only, and the reference side is proven to be the recorded reference.
- **The unminified diff of that chunk** (`evidence/entry-diff-{app,web-phone}.diff`) touches only:
  - web-phone (16 hunks): `urlPolicy` (reason), `connectedAccountsOutcome` + the axios check, `oauthErrorCopy` (landing line), Login (settle reset, confirm re-read), Register (landing, reason key) and Settings (settle, disconnect flag);
  - the app (70 hunks): additionally `mobileOAuth`, `oauthOutcome` and the native bridge.
- **The record.** It is `1c941673`; check and gate PASS against it. The native shells and every locked dependency are unchanged.

## 5. Decisions and disclosures

1. **The session-activity throttle** goes beyond the handoff. It is the same root (C) for the desktop website's Connect, which the owner tests. It is low risk: a minute's precision on a thirty-day window, and expiry is still refreshed on every response.
2. **Apple's name.** Apple sends a person's name only on the first authorization. On the new Login → Register path, the first (login) round trip receives it, and the age-first rule forbids keeping it. An Apple account created that way starts without the Apple-supplied name; complete-profile already asks for a display name. Register → Apple directly is unchanged.
3. **No Apple token revocation at disconnect.** Disconnect deletes the identity row, and the stored Apple refresh token goes with it. Apple's own account settings still list Rora until the person removes it there, as Discord's do (the API already says so for Discord). Revoking at disconnect is a possible follow-up; account deletion still revokes.
4. **The region step** is not continued in the app (generic sentence; password sign-in handles it).
5. **iOS Cancel** is recognised by the sheet's rejection text ("Sign-in cancelled or invalid callback"). No native change was made: no Swift or Kotlin byte changed.
6. **The web's toasts.** Login and Register still also toast non-neutral notices, as the web did before; the app's generic toast is gone. Unchanged web behaviour, not new.
7. **Visual check.** Only the new Register landing was screenshotted. The visual suite was not run, per the earlier owner instruction on text-level changes.
8. **Pushes.** `main` push and the tag (as for 2.2.14) deploy nothing.
   - **Railway:** only the API has a trigger, and it is `prod-pin` (`evidence/railway-triggers.jsonl`).
   - **Vercel:** `vercel.json` `git.deploymentEnabled: false`, and none of 2.2.14's main pushes created a deployment (`evidence/vercel-auto-deploy.txt`).

## 6. The grant (for the owner; applied 12 Nov, see the receipt below)

Orchestration from rora-Server as before, with the owner present. The only SQL is migration 51, on rora-data-vps inside the DB container. There is no production credential file on rora-Server, and the photodna-runtime objects are never touched.

**P0, read-only:**
- `node infra/release/rel.mjs ci f4837f3654a9609fab865b2a9b4a72f44841caa7`: 10/10.
- `RAIL_TOKEN=cli node infra/release/rel.mjs rail`: 1 trigger. **Active API = `c4e06c87`** on R″ `9e707361` (the prior and the code rollback target). Record the fingerprint.
- `rel.mjs envnames RORA_MOBILE_HANDOFF_ENABLED RORA_MOBILE_HANDOFF_API_ORIGIN`: both true. **No variable changes in this release.**
- `node docs/reports/release-2215-signin-2026-11-12/tools/handoff-probe.mjs`: cancel 400, push-proof 404.
- Website: `node tools/web2215/before.mjs` (production = `dpl_CZgL82KVnSjYMSnLJKHDEvDfKbmg`, env digest, hosts, association files).
- DB (read-only): `disconnect-catalog.sql` shows the live definition `('google','discord')`.

**1. Migration 51 (sensitive: auth; needs the owner's explicit approval).** It is independent of the code and backward compatible, so it can go first. It fixes Disconnect Apple even on R″.
- Apply: `ssh -o HostName=100.115.119.16 rora-vps "sudo docker exec -i supabase-db psql -U postgres -d postgres -X -v ON_ERROR_STOP=1" < backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-12_51_disconnect_apple_identity.sql`
- Verify: the same with `…_51_….verify.sql` → `migration_51_verify_catalog_passed` and `migration_51_verify_runtime_passed`.
- Rollback: `…_51_….rollback.sql`.

**2. Deploy R (API).**
- `RAIL_TOKEN=cli node infra/release/rel.mjs deploy f4837f3654a9609fab865b2a9b4a72f44841caa7 c4e06c87-5858-47af-9199-384c570f63bf 9e707361293310f0a82b701fc6a26deebe3d3fb3`
- Expect: SUCCESS, `/health` ok with `deployedSha` = R, variables fingerprint unchanged, probe 400/404, CORS log line identical.

**3. prod-pin.** After a printed `fast-forward ok` (R″ is an ancestor of R), make one non-forced push `9e707361..f4837f36 → prod-pin`. Let Railway's pin build settle (it was a duplicate build last time).

**4. Website (guarded).**
- `node tools/web2215/deploy-website.mjs f4837f3654a9609fab865b2a9b4a72f44841caa7` (gitSource sha R, ref `main`; requires CI ok on R and the checks-complete record).
- Then `node tools/web2215/verify2215.mjs f4837f3654a9609fab865b2a9b4a72f44841caa7`. It checks: all three hosts on the new deployment, CSP and the six association files unchanged, routes 200, and the 2.2.15 markers in the served entry bundle.

**5. Phone builds.** The laptop (A16) and the iMac (iPhone) build from `release/2.2.15` = `f4837f36` with `RORA_APP_VERSION=2.2.15 RORA_APP_BUILD=2215`.
- The API (step 2) must be live first for the new outcomes.
- 2.2.14 apps keep working against the new API, with the C and D fixes.

**Rollback:**
- **API:** guarded rollback to `c4e06c87` (R″; handoff on, variables untouched), then reconcile prod-pin under the owner. Never `446995f5`, `79b56524` or `4d2327da`.
- **Migration 51:** the rollback file, only if wanted (it re-breaks Disconnect Apple; it has no other effect).
- **Website:** promote `dpl_CZgL82KVnSjYMSnLJKHDEvDfKbmg` (2.2.14).
- **Apps:** reinstall 2.2.14.

## 7. The owner's test after release (A16 and iPhone on 2.2.15; then the desktop website)

1. **Login, new person:** Continue with Google using a Google account no Rora account uses. You land on Create account ("No Rora account uses this Google account yet. Create one."), pass the birthday, Google continues, and you reach complete-profile. You can stop there.
2. **Login, existing linked account:** Discord, Google and Apple each sign straight in.
3. **Login, a provider whose email matches your Rora account but isn't linked:** you get the password confirm step. After it you're signed in and the provider is connected.
4. **Register → a provider that's already linked:** you're signed in.
5. **Settings → Connect Google, then Apple:** each shows as connected. Close the browser halfway once: the button resets.
6. **Settings → Disconnect** with the correct password: it disconnects (Apple included, after migration 51). With a wrong password: "That password is incorrect…".

If anything fails, the API log now says which guard refused (`Mobile handoff refused` `check=…`), which is enough for me to find it without ids.

## Application receipt (owner: "i approve, procceed"; 12 Nov 03:42–04:08Z)

All four grant steps ran, in order. Evidence: `release-2215-signin-2026-11-12/evidence/application/`.

**P0 (03:42Z).**
- CI 10/10 on `f4837f36`.
- 1 trigger; active `c4e06c87` on R″; fingerprint `64a7b117e1b81e53`.
- Handoff variables true, trial flag false; probe cancel 400 / push-proof 404.
- Website production `dpl_CZgL82KVnSjYMSnLJKHDEvDfKbmg` on all three hosts.
- Live disconnect function still `('google','discord')`.

**1. Migration 51 (owner-approved).**
- Applied 03:42:34Z on rora-data-vps inside `supabase-db`: `CREATE FUNCTION`, `REVOKE`, `GRANT`, `COMMIT`.
- Verify: `migration_51_verify_catalog_passed` and `migration_51_verify_runtime_passed` (the call as `service_role`, rolled back).
- File hashes in `m51-hashes.txt`.

**2. API.**
- `rel.mjs deploy` passed its preconditions and triggered `f48c86ec` at 03:42:48Z.
- Its watch lost the Railway CLI login at 03:44:41Z (the known token expiry). The deployment was followed with `rel.mjs dep` after `railway whoami`, never re-triggered, and reached **SUCCESS at 04:02:04Z**.
- The checks the watch would have made, made by hand:
  - `/health` ok with `deployedSha` = `f4837f36`;
  - fingerprint unchanged (`64a7b117e1b81e53`);
  - other services unchanged;
  - prior `c4e06c87` REMOVED with `canRollback: true`;
  - probe 400 `mobile_attempt_invalid` / 404;
  - CORS: the ten preflight answers and the `Allowed origins` log line identical to before.

**3. prod-pin.** `9e707361..f4837f36` at 04:02:37Z after a printed fast-forward check. Railway's pin build `5d14dba2` ended **SKIPPED** (the commit was already live), so `f48c86ec` stays the only active deployment.

**4. Website.**
- `deploy-website.mjs` → `dpl_FnVwf951RHR5Aobe7vX6cESErm6X`, READY at 04:04:36Z (gitSource `f4837f36`, ref main).
- `verify2215.mjs`:
  - all three hosts on it, entry `index-hfpZ7_Jm.js`;
  - environment, CSP and the six association files unchanged;
  - `/main/feed`, `/main/verses`, `/privacy`, `/terms`, `/legal/upcoming` and `/login` 200;
  - markers all true: Register landing, reason list, settle signal, Disconnect outcome flag, slogan.

**After.**
- PhotoDNA still ready (0 holds); its notice still served with exact text.
- No variable changed; nothing was signed in.

**Rollback, as written above:**
- API `c4e06c87`, then reconcile prod-pin;
- migration 51's rollback file, only if wanted;
- website `dpl_CZgL82KVnSjYMSnLJKHDEvDfKbmg`.

**Next: the owner's phone builds.** Build 2.2.15 (2215) from `release/2.2.15` = `f4837f3654a9609fab865b2a9b4a72f44841caa7`, then the test in section 7.

## Not performed

- No variable set and no dashboard Deploy pressed (the deploys above are the guarded, owner-granted ones); no live sign-in.
- No `docs/parking*` opened.
- No SDK file, photodna-runtime object or production credential touched.
