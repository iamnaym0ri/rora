# Phase 8B, server continuation: D4, D3, signed build 3 and the server findings

October 2, 2026 (America/Chicago). Executed on the remote Rora server under the owner's brief (`docs/parking.md`, kept uncommitted in the original checkout). It covers the Android relay notes (brief Appendix A) and the later addendum (Appendix B). Evidence is in [`mobile-phase-08b-server-continuation-2026-10-02-evidence/`](mobile-phase-08b-server-continuation-2026-10-02-evidence/).

**Outcome**

| Item | Result |
| --- | --- |
| **D4** | Was live on the website and looping in production. Now hotfixed and verified live. |
| **D3** | Integrated, hardened against a lost-update race found in review, deployed, and live-proven with a designated test account. |
| **Three server fixes** | Deployed: profile Verse comment pictures and blocked commenters, Look Into latency, CORS preflight caching. |
| **Signed build 3** | Built from app code `8575ca8a`, verified and packaged. It is an **interim** build: the iMac has not yet matched this source. |
| **Client performance fixes** | On their own branch for the device sessions to integrate and phone-test. |
| **Evidence replies** | Answered from database rows and HTTP logs. |

Nothing below is a phone result unless it says so.

---

## 1. State reconciliation

**Access.** The fetch first failed. The server's GitHub key is passphrase-protected, and no ssh-agent survived the 2026-10-01 23:48 reboot. Everything that did not need the new commits was done meanwhile and recorded in an interim note. The owner loaded the key into `~/.ssh/rora-agent.sock` at 16:00Z, and every SHA in the brief resolved.

The Railway and Vercel CLI tokens expired mid-session. Both CLIs refreshed themselves on the next `whoami`, so no owner action was needed.

| Anchor | Full SHA / value |
| --- | --- |
| `main` before | `c74d4879d6c119cb78f83adf8e0da0761b4d7cc1` (unchanged since 2026-10-01) |
| **`main` after code** | **`4b5ace93e6ab29d39cb83e2132c1b021e7ea1cb1`**. Commits: D3 `7aecb3d2` `81ced107` `15d46422`; D4 `f3520821` `238b01aa`; server fixes `f9f8e49f` `09dcc704` `4b5ace93`. All fast-forwards with the remote SHA checked before each push; no force push. A docs commit carrying this report follows it |
| `origin/android/phase8b-device-testing` | `014644fd20750081e8fb32bb9e171ccce6254e81`. App code `8575ca8a6ce3c9b0332ade5c465225d9fb768356`; after it, docs only. Not modified by this session |
| `origin/ios/phase-8b-device-testing` | `512f88a738153a3bcea7e7cffb6e8423c276b057`. No new iMac commits; already merged into the Android branch (`8dfcc7f5`) |
| `origin/android/phase8b-d3-logout-scope` | `d193c920cadf8fb42cc78edaff6bb0b3ae7308ca`. Its parent `f645a325` sits on the mobile UX line, so it was **cherry-picked alone**, never merged |
| Brief anchors | `9311c73e` → `9311c73ec109ff61de787bd6cf4ea9ee2686a688`, `483d8959` → `483d895940d3fb9e390bee8ef7fc23f539e8c17c`, `9431a163` → `9431a163b3ee0303e1082898b751fe7080440c5f`, `8dfcc7f5` → `8dfcc7f5f506496079a23b83e89a2e37b3efa492`, `512f88a7`, `2d902fc6` → `2d902fc60d12373ae807c10829549a0d11fd192f` |
| Original checkout | `/home/iamnaym0ri/projects/rora` is untouched: still `3bec2537`, same dirty owner files. Only `git fetch` was run there. No reset, stash, clean or pull |
| Branches pushed | `server/phase8b-d3-integration`, `hotfix/phase8b-d4-read-loop`, `server/phase8b-findings`, `server/phase8b-client-perf` |

**Deployed state now**

| Service | Before | Now | Evidence |
| --- | --- | --- | --- |
| API `rora` | `8e5fcccb` = `637f7fe2` | **`9b13ce11` = `4b5ace93`** | `/health` reports `deployedSha 4b5ace93…`; supabase, sessionStore and redis healthy |
| Push dispatcher | `4330774f` = `72f6ba7a` | **`77c459f2` = `4b5ace93`** | D3 restart log: `enabled=true`, `environment=development`, providers ios + android |
| Website (Vercel) | `dpl_458vkwtj` = `c74d4879`, `index-Cv2zb52e.js` | **`dpl_6WS7dz3p` = `4b5ace93`, entry `index-icbSRWzc.js`** (from the D4 deploy `dpl_BAzEwQLo`; the later backend push rebuilt it unchanged) | rorasocial.com and app.rorasocial.com serve the new entry |
| Worker, crons | unchanged | unchanged | `SKIPPED` (no watched path) |

Receipts and rollback targets: [`deployment-receipts.json`](mobile-phase-08b-server-continuation-2026-10-02-evidence/deployment-receipts.json).

**Configuration, verified and unchanged**

- `RORA_PUSH_ENVIRONMENT` is unset on the API and the dispatcher, so the effective environment is `development` (startup log).
- `RORA_PUSH_ENABLED=true`. APNs and FCM are configured inline on the API; the dispatcher references them.
- CORS allowlist: `RORA_NATIVE_APP_ORIGINS=https://localhost,capacitor://localhost,capacitor://app.rorasocial.com`; `FRONTEND_*` unchanged.
- `assetlinks.json` and both apple-app-site-association paths return JSON on both hosts:
  - Android: upload certificate `4B:7C:…:A6` only.
  - Apple: `9W8CN9V8NR.com.rorasocial.app`.
- No environment variable was changed and no migration was written or applied.

## 2. D4: the Messages read loop

**Production exposure: yes, and it was active.**

The live bundle `index-Cv2zb52e.js` did three things together:
- posted `/read` on every full thread load;
- compiled realtime on (`["1","true"].includes("1")`);
- answered every thread doorbell with a silent full reload.

The API's HTTP logs from Oct 1 18:50Z to Oct 2 07:20Z ([`d4-production-read-loop-http-evidence.json`](mobile-phase-08b-server-continuation-2026-10-02-evidence/d4-production-read-loop-http-evidence.json)) show:

| Source | Read POSTs |
| --- | --- |
| Desktop browser (website) | 30,532. It looped on thread 2 at about 70/min **for about 7 hours** (20:35Z to 03:50Z) |
| iPhone app | 16,200. Peaks of about 1,600/min |
| A16 | 1,856 |
| **Total** | **48,588** |

The window also had **641 API 5xx responses** (342 × 500, 296 × 503), mostly 19:41–19:44Z.

**Fix.** `483d8959` was cherry-picked alone onto `main` as `f3520821`; its content is identical, and none of the phone UI batch came with it.
- `loadThread` no longer marks read.
- One effect credits the newest message once, and only while that conversation is on screen: main mode, thread loaded, page visible, and on phones the panel open.
- An identical reload credits nothing. A failed POST stays uncredited so the next change retries.
- Realtime recovery and later read updates are untouched.
- The server contract is unchanged, and `MessagesSection.jsx` is not a legal binding.

**Proof before deploy.** New spec `rora-frontend/tests/visual/messages-read-credit.spec.ts`. A mocked gateway stream rings the thread doorbell on every reconnect, which is the production loop's driver.

| Case | Previous code | Fix |
| --- | --- | --- |
| Open conversation, its own rereads | 7 read POSTs | 1 |
| Hidden page | 13 | 0 until visible, then 1 |
| Phone showing only the list | 19 | 0 |

Also: eslint clean, and `vite build` passes with the legal check and 0 private-plane findings.

**Deployment.** The owner approved it at the release step today. `15d46422..238b01aa` was pushed at 16:26:15Z. Vercel `dpl_BAzEwQLoa2rVV1aitZKJYY2GX159` was READY at 16:28:20Z; Railway correctly skipped the API and dispatcher. The live entry is `index-icbSRWzc.js` (sha256 `c559bb4b…cd12`). The old read-on-load call is gone, and the read POST exists only inside the on-screen credit effect.

**Live proof, bounded** ([`d4-live-journey.jsonl`](mobile-phase-08b-server-continuation-2026-10-02-evidence/d4-live-journey.jsonl)). Headless Chromium on rorasocial.com as `mr.test`, with the `mr.test`↔`test` thread (208) open. `test` sent one message through the real API.

| Phase | Read POSTs | Other traffic |
| --- | --- | --- |
| Open | 1 | — |
| 45 s idle | 0 | 10 normal 4.5 s cursor polls, 0 full reloads |
| One new message | **1** | 1 silent reread, then nothing |
| **Totals** | 2, both 200 | 0 × 5xx |

The script would have aborted above 5 read POSTs; it did not need to.

Side effects: two probe messages exist in thread 208 between the two test accounts, text `[8B server check HH:MM:SSZ] read-credit probe`. Minted sessions were dropped.

**For the device branches.** `f3520821` is content-identical to `483d8959`, which both device lines already carry. `git merge origin/main` into `origin/android/phase8b-device-testing` is conflict-free (merge-tree result `4fddbd1a`). All 306 legal bindings match on the merged tree.

## 3. D3: sign-out detaches only its own device

**Integration.** `d193c920` was cherry-picked alone (`7aecb3d2`; content identical). The push suite passed 89/89.

**A defect found in review: the binding was erased by concurrent requests.**

D3 stored the registered installation id in `req.session`. But every request rewrites the whole session:
- `sessionTimeout` stamps `lastActivity`, so express-session saves;
- the protected store upserts the entire sealed blob (`ON CONFLICT … SET sess = EXCLUDED.sess`).

So any request that loaded the session before the registration saved, and ended after it, wrote the id away. That includes the realtime stream and the 4.5 s polls. In the Oct 1–2 logs, **83% of the phones' registrations overlapped such a request, and 96% counting the stream.**

No client code calls `/push/installations/detach`, so `/logout` is the only detach path. With the id gone, a signed-out phone would have stayed attached to the account and kept receiving its notifications. That is a privacy regression against the old detach-everything behaviour.

**Hardening, `81ced107`.** The registration response also sets `rora_push_install`:
- it carries the installation id plus an HMAC binding it to the session id (key derived from `SESSION_SECRET`);
- it is `HttpOnly`, with the session cookie's `Secure` / `SameSite=None`, and `Path=/rora/main/logout`;
- only a registration writes it, so no concurrent request can erase it.

`/logout` then:
- detaches what either carrier names, through the existing ownership-checked `detachInstallationFor`, with reason `logout`;
- treats a cookie issued to another session, or altered, as naming nothing;
- with no carrier, detaches nothing, never the whole account;
- clears the cookie.

There is no client change, no migration and no new trust: a caller could already detach its own installation by id.

**Binding.** `15d46422` re-records only `backend-logic/roraArch/mainController.js`. No legal text, document, approval or activation field changed; all 306 bindings verify; the website build passes.

**Semantics kept, in code and tests**

| Case | Result |
| --- | --- |
| Website sign-out | Detaches nothing |
| A phone's own sign-out | Detaches only that installation |
| Account switch | A stale session cannot detach a device another account now holds (revision and owner check) |
| Token rotation | Keeps the installation id, so the binding still names it |
| Repeat logout | Idempotent: the session and cookie are already gone |
| Revoke-others, password change/reset, account deletion | Still call `detachAllForUser` (`accountSecurityService.js`, `accountDeletionService.js`); unchanged code |

**Tests**
- Push suite **93/93**. The four new tests include a real express-session + production `sessionTimeout` + cookie-parser harness. It shows a concurrent request erasing the session copy, sign-out still detaching its own phone, and the phone staying attached without the cookie.
- `legalAuthBoundary` 8/8, `legalRelease` 12/12, account lifecycle contracts pass, push eligibility 7/7.

**Deployment** (authorized by the brief). `c74d4879..15d46422` was pushed at 16:10:59Z. API `df3fd3f5`: `/health` reported `15d46422`. Dispatcher `a061034b`: started with `enabled=true`, `development`, ios + android. Vercel rebuilt the website unchanged.

**Live proof, bounded** ([`d3-live-logout-scope.jsonl`](mobile-phase-08b-server-continuation-2026-10-02-evidence/d3-live-logout-scope.jsonl)), as `mr.test`. No phone uses this account; there is one synthetic Android installation, `e564fc28…`, with a well-formed fake token, and nothing is ever delivered to it.

| Step | Result |
| --- | --- |
| "Phone" session registers | 201. `Set-Cookie: rora_push_install; Path=/rora/main/logout; HttpOnly; Secure; SameSite=None`, passed through Cloudflare |
| A separate "browser" session of the same account signs out | The installation stays attached (revision 1) |
| The phone session signs out | Detached: revision 2, `detached_reason = "logout"`; both cookies cleared |

Both sessions are gone. The detached synthetic row is left for the existing push retention purge (`deleteRetiredBefore`).

**Live-proven vs test-only**

| Path | Status |
| --- | --- |
| Web sign-out preserves the phone; the phone's own sign-out detaches only it; the cookie survives the CDN | **Live** (synthetic installation) |
| Concurrent-write race; account switch; stale session; revoke-all, password, deletion | **Test-only**. Exercising them live would disrupt the phones' accounts |
| A real phone keeping push while the website signs out | **Not yet proven.** That is the phone test in the laptop relay |

## 4. Signed build 3

**Candidate.** The brief named `9311c73e`. The laptop then pushed **`8575ca8a`**, an owner-requested profile CSS fix verified on the A16, and its report §7 re-requested build 3 from **`8575ca8a`**. That is what was built: `9311c73e` plus one CSS-only commit, with docs only after it.

It is labelled **interim**. The iMac has not yet matched this app code; its branch is still `512f88a7`.

| | |
| --- | --- |
| Worktree | Clean, detached `rora-p8b-build3` at `8575ca8a`. `npm ci` from the lockfiles; the tree stayed clean |
| Runner | `scripts/mobile/release.mjs --android-bundle --android-apk` with `RORA_REQUIRE_SIGNING=1` (calls `scripts/mobile/build.mjs`, which injects the start screen) |
| Profile | release · `com.rorasocial.app` · Rora · **1.0.0 (3)** · `app.rorasocial.com` · `https://api.rorasocial.com` · `https://rorasocial.com` · no provisional identity |
| Toolchain | Node 24.14.1, Temurin 21.0.12.1+1, SDK platform 36 / build-tools 36.0.0 |
| Build number | 1 and 2 were issued and upload-signed. 3 is new. The laptop's debug builds used versionCode 2 |
| Gates | Command-panel contracts 18/18 and freeze 9,526/9,526; mobile Vite build with the legal check; private-data-plane assertion 0 forbidden |
| Firebase client config | `~/.config/rora-android/google-services.json` placed (gitignored): `project-4a46ffd6-fff3-469e-8c0`, app `1:683861559332:android:22e6f7937762de976b70b1`, sha256 `7be0d743…efba`. The current, consolidated project; no other was used |

| Artifact | Bytes | SHA-256 | Checks |
| --- | --- | --- | --- |
| `rora-1.0.0-b3-release-uploadsigned.apk` | 22,730,526 | `7aa4e13d2f38b1c08db8392d5043a12771c1e81519d5748462c8a2ad401b2a06` | `apksigner`: v2, one signer `CN=Rora Social Upload Key`, `4b7cf56f…4ca6` (= `4B:7C:…:A6`). `aapt2`: `com.rorasocial.app` 3 / 1.0.0, min 24, target 36, not debuggable, 4 ABIs. `zipalign -P 16`: OK |
| `rora-1.0.0-b3-release-uploadsigned.aab` | 21,721,909 | `2bffeb89296cceca489e7bd298998521e7b5fba719fe4c1cd25d92d7bea094bb` | `jarsigner`: verified, same upload certificate. For Play later; nothing uploaded |
| **`phase8b-android-2026-10-02-b3.zip`** | **42,771,131** | **`99d11cd75849490a6ad059d287fb30c11dfa2a29dfca38c0b5c7920a54efa3a4`** | 7 entries: README, MANIFEST, SHA256SUMS, APK, AAB, `google-services.json`, provenance. Mode 600 |

**Packaged assets**
- 159 web assets matching `dist-mobile`, 4 native libraries all 16 KB aligned.
- The start screen is in `index.html`.
- The D4 credit effect is present and the old read-on-load call is absent.
- Realtime is on, and the API origin is `https://api.rorasocial.com`.
- No trial or placeholder host is used as an origin. The only `.invalid` strings are URL-parsing bases and property names.
- No keystore, key, `.env` or service-account file is in the APK.

**Package location.** `~/rora-transfer/phase8b-android-2026-10-02-b3/` and its `.zip`. The build-2 package is kept.

**Install caveat.** The A16 runs a **laptop debug-signed** build of `9311c73e` (report §6, line 41). An upload-signed APK cannot replace it in place: the install fails with `INSTALL_FAILED_UPDATE_INCOMPATIBLE`. Replacing it needs an uninstall, which deletes the app's local data. That is the owner's call.

**Not proven here:** installation, behaviour, push, links and Play-distributed signing.

## 5. Other server findings

Production numbers come from the API's HTTP logs, Oct 1 18:50Z → Oct 2 07:20Z (~255,000 requests, classified by User-Agent family only).

| Finding | Cause (server / client) | Outcome | Deploy / retest |
| --- | --- | --- | --- |
| **Look Into timeouts** | **Server:** each Verse seat was awaited serially; about 127 sequential round trips for the heaviest account. p50 4.1 s, p95 4.6 s, max 28.9 s over 1,638 calls; DB execution under 5%. **Client:** 15 s polls with a 12 s timeout and no in-flight guard | **Fixed** `09dcc704`: an order-preserving pool of 6, `dm_threads` and `dm_members` in one round trip, metadata read once, seats that never posted stop early. Same queries, auth and shape; binding re-recorded; 14 tests (6 fail on the old code). Model for the heaviest account: ~4.1 s → ~1.1 s. **Client guard** on `server/phase8b-client-perf` | **Deployed** (owner approval). Heavy-account latency after deploy is **not yet observed**: no device traffic since 16:40Z. Re-measure from the logs once the phones are active |
| **Profile Verse comment pictures** | **Server:** `loadCommentPreviews` / `hydrateComments` read `profile_picture` raw | **Fixed** `f9f8e49f`: `resolveProfilePicture()`. A commenter with no picture now gets the default avatar | **Deployed.** Live: both production comments (Verses 297, 303) now return gateway URLs where they returned raw Storage URLs, with the same 10 keys |
| **Blocked commenters** | **Server:** only owner ↔ viewer blocks were checked | **Fixed** `f9f8e49f`: both directions, kind `block`, excluded inside the query; a restriction hides nothing; replies under a withheld root go with it; a block that cannot be read fails closed; a reply across a block is refused (the rule `rora_comments` already enforces). The count stays the stored total. 11 tests (6 fail on the old code) | **Deployed.** Block cases are **test-only**: test-account relationships were not changed |
| **PERF-2 idle Messages** | Separated from D4. **Client:** fixed 4.5 s / 15 s polls run while realtime is connected. **Both:** every GET is preflighted, and with no `Access-Control-Max-Age` browsers re-ask every 5 s (36% of requests in the idle sample were OPTIONS). Enumerated sources come to ~0.84 req/s per idle client; the rest of the reported ~3.4 req/s was D4 | **Server fixed** `4b5ace93`: `Access-Control-Max-Age: 600` on allowed-origin preflights only. Live: six allowed origins get 600; `evil.example` and `null` get no CORS headers; normal GETs carry no max-age. **Client:** on `server/phase8b-client-perf` (`1fb742ab`), polls drop to a 60 s floor while the stream is open and the `messages.unread` doorbell refreshes the list. Spec: 0–1 thread polls in 20 s against 4 before; the D4 spec still 3/3 | Server deployed. Client: device sessions integrate and measure idle req/s |
| **PERF-1 duplicate avatars** | **Client (native only):** each `<ProtectedImage>` fetched its own copy (`cache:'no-store'`) and revoked it on unmount. A profile shows the owner's picture 25 times and remounts on every load: bursts of exactly 25 (47 times) and 5 (89 times). One 60 KB avatar was fetched 3,291 times in 12 h (A16 1,506, iPhone 1,783, web 2). **Server:** a logged-in request gets a rolling `Set-Cookie`, so Cloudflare answers BYPASS and never caches; app fetches pay the origin (p50 1.25–1.37 s) instead of ~40–60 ms once cached ([probe](mobile-phase-08b-server-continuation-2026-10-02-evidence/media-edge-cache-probe.json)) | **Client fixed** on `server/phase8b-client-perf` (`6d27f347`): a shared URL→blob loader with reference counting, 60 s grace and a purge on account change (25 consumers → 1 fetch); 5 new tests; `test:mobile` 80/80. Private media stays `no-store`. **Server proposal, not done:** serve the gateway's public branch without the rolling session cookie. It touches bound media files and request order, so it needs its own review | Client: device branches. Server proposal: owner decision |
| **Slow profile background (~6 s)** | Server first byte at origin p50 1.33–1.37 s for the 125 KB image, in quiet and storm hours alike; the edge cache is never filled for logged-in viewers; and it was requested in the same render as the 25-avatar burst, so it queued behind it. Storage answers in ~0.1–0.2 s when warm; size is not the issue | The PERF-1 client change removes the queueing; the edge-cache proposal would remove the remaining ~1.3 s | Phones: time the background after integrating |
| **@rora missing picture** | **Access refusal by design.** The object exists (Storage HEAD 200, 7,837 B PNG), its reference is active, fenced live, not erased, not copyright-restricted. @rora's **Main** privacy has `profileVisibility = "friends"`, which overrides the `"public"` in `user_profiles`, so `authorize_owned_media_v4` serves the picture only to the owner and mutual friends. The Aesthetics subaccount does not reference the object; the API falls back to the Main picture, which the gateway then refuses. 152 refusals in 12 h | **No repair.** Nothing fabricated or overwritten | **Owner decision:** sign in as @rora and set profile visibility to Public, or keep the default avatar (`08cf8a94`) |
| Default avatar caching (Android report §7) | `79d99117` (device branch) changes `/brand/default-avatar.png` under the same URL | Not on `main`. When the device branches reach `main`, rename the file or accept revalidation | Integration |

## 6. Evidence replies

Source: [`dm1-event1711-and-mrjj-detachment.json`](mobile-phase-08b-server-continuation-2026-10-02-evidence/dm1-event1711-and-mrjj-detachment.json). These are read-only queries: ids, states and timestamps only; no message bodies, tokens or provider ids.

**DM-1 = inbox event 1711** (2026-10-01).

| Record | Detail |
| --- | --- |
| Inbox event | Recipient mr.jj (30), actor iamnaym0ri (28), `direct_message_received`, message 112 in thread 2, written 19:03:01.588Z |
| Notification job | `done` on attempt 1 |
| Delivery 1 | To the A16's installation `65115cdb…` (FCM, environment `development`, revision 1); created 19:03:02.453Z; **accepted by FCM 19:03:04.059Z** (2.47 s after the message); attempts 1; provider message id present; not uncertain |
| Phone (laptop report §6.6) | Posted at 19:03:03Z, tag `e1711` |

The ~1 s inversion against `accepted_at` is within clock skew and response ordering: `accepted_at` is written after FCM's HTTP answer returns. Acceptance alone would not prove display; here the phone's own record does.

**mr.jj's Android installation, 19:03Z–19:32Z** (2026-10-01).

- **Detached once, at ≈19:26:29.653Z, by the desktop website's `POST /rora/main/logout` of mr.jj's web session.** It was an account switch to iamnaym0ri at 19:26:34Z.
- The phone re-attached itself at 19:31:43.861Z (registration answered 201).
- It recurred at ≈20:35:04Z; the phone re-attached at 20:38:46Z.
- The code path is `/logout → detachAllForUser(30, "logout")`, so the reason would have been `logout`. This is D3.
- The row no longer stores it: `attachAccount` clears `detached_at` / `detached_reason`, and there is no history table. The answer is therefore **derived, not read**.

Five signals agree:
1. The revision arithmetic: 1 → 2 (detach) → 3 → 4 (detach) → 5, matching the deliveries at revisions 1, 3 and 5.
2. No delivery rows for events 1716 (19:27:34Z), 1728 and 1729.
3. The four desktop logouts.
4. The phone's 201 re-attachments.
5. The iPhone's 200/201 answers. The other two desktop logouts (19:12:21Z and 19:30:18Z) were iamnaym0ri's and detached the iPhone instead; deliveries 2–5 carry its revision 3.

Also seen, all legitimate:
- Delivery 6 (event 1717) was suppressed with `message_read`: it was read on the desktop first.
- Message 117 created no inbox event while mr.jj had the thread open on the desktop, most likely read suppression. Not investigated.

## 7. Relays, owner gates, what was not done

**Relays** (owner copies in the server's `C:\Users\roras\Downloads\roraDev\`):
- `relay-to-imac-2026-10-02.md`
- `relay-to-laptop-2026-10-02.md`

**Owner and release gates still open** (checked against current records)

| Gate | Status |
| --- | --- |
| Named child-safety owner | Open |
| Apple token-storage migration | Still unapplied; `oauth_identities.provider_refresh_token_enc` is absent in production |
| Play App Signing fingerprint for `assetlinks.json` | Pending |
| Encrypted backup of the upload key and the APNs key | No receipt |
| iPad (D-10) | Open |
| @rora visibility | Owner decision (§5) |
| Server edge-cache proposal for logged-in media | Owner decision (§5) |

None blocked this work. Store readiness is **not** claimed.

**Not done, deliberately**
- No merge of the mobile branches into `main`.
- No store upload or publication.
- No force push or history rewrite.
- No migration and no environment-variable change.
- No push-environment change.
- No key rotation.
- No relationship or age changes on test accounts.
- No actions as `mr.jj` or `iamnaym0ri`; database reads only.

**Worktrees created** (all clean)

| Worktree | State |
| --- | --- |
| `rora-p8b-server-ro` | Detached `c74d4879`, investigation only |
| `rora-p8b-server` | `server/phase8b-findings`; holds a copy of the evidence |
| `rora-p8b-integration` | D3 / D4 / report branches |
| `rora-p8b-build3` | Detached `8575ca8a`; `google-services.json` placed, gitignored |
| `rora-p8b-client-perf` | `server/phase8b-client-perf` |

---

## 8. Owner follow-up (2026-10-02, 17:58–18:03Z)

The owner gave these instructions after reading §§1–7:
- make @rora public;
- enable image caching for logged-in viewers;
- name the owner as the child-safety contact;
- the A16's app data goes to the Android agent;
- the remaining gates wait.

The deploy was announced to the owner before it ran, because the Android agent was active.

**@rora public.** At 17:58:29Z, through the app's own `PATCH /rora/main/settings` as @rora (owner-instructed), only `privacy.profileVisibility` changed: `friends` → `public`.
- The service also wrote the privacy section's existing defaults into the stored row; behaviour is unchanged.
- The DM policy (`friends`) and friend-request policy (`friends_of_friends`) are unchanged.
- `authorize_owned_media_v4` now grants the picture anonymously. The gateway returns 200 `image/png`: MISS, then HIT.
- §5's @rora row is resolved this way. No object was repaired or replaced.

**Image caching for logged-in viewers.**

| Commit | Change |
| --- | --- |
| `c4ed0997` | `mountPublicMediaGateway` answers an anonymously readable, unrestricted `/media/v1/o` object **before** the session stack, so the response carries no rolling `Set-Cookie` and Cloudflare caches it. Anything else falls through untouched to the session-aware route: a private audience, a restriction, a malformed reference, a failed lookup, or a failure before headers. This restores the shape `infra/cloudflare/README.md` describes |
| `a983cc93` | Repairs the shared media test fixture. Its stub lacked `limit()`, so 9 of 12 media cases had been failing on `main` for an unrelated reason |
| `2b002d2d` | Re-records `server.js` and `mediaArch/mediaRouter.js` only |

- **Tests:** new `mediaPublicBeforeSession` 6/6 (the public case fails with the old mount order); media suites 36/36; gateway contract 57/57; push 93/93; website build.
- **Cache keying:** before enabling, Cloudflare was probed and confirmed to key these entries by `Origin`. Each app origin keeps its own CORS headers.
- **Deployed:** pushed at 17:58:58Z. API `1f9f4ebc` (`/health` `5f4a57a2`); dispatcher `41175445` (18:02:27Z: enabled, `development`, ios + android); Vercel `dpl_DK5zQoAC…`, website unchanged.
- **Live** ([`media-edge-cache-after-deploy.jsonl`](mobile-phase-08b-server-continuation-2026-10-02-evidence/media-edge-cache-after-deploy.jsonl)), logged in as `mr.test` on a never-cached key:

  | Request | Result |
  | --- | --- |
  | First | MISS, **no `Set-Cookie`**, 744 ms |
  | Then | HIT at 161 ms and 62 ms, still no `Set-Cookie`, right ACAO, `cross-origin` CORP |
  | Malformed reference | Still falls through: 404 `no-store` with `Set-Cookie`, as before |

  Private media is unchanged (`private, no-store`, `Vary: Cookie`).

**Child-safety contact.** `5f4a57a2` records the account holder as the named contact in `docs/runbooks/child-safety-escalation.md` and the deferred register. Still open: entering the contact in Play Console, the external reporting channel, a response time, and coverage with a backup.

**Deferred by the owner ("later"):** key backups, the Play app-signing fingerprint, the Apple token migration's review, iPad D-10.

**Corrections to §5 and §7:**
- The slow-background and duplicate-avatar server proposal is now **done**.
- @rora is now **public**.
- The child-safety contact is now **named**.

