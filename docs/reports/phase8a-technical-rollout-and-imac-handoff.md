# Phase 8A technical rollout, then back to the iMac

September 28, 2026 (America/Chicago). Executed on the original Linux/WSL development machine with its existing production access, under the owner's rollout brief (`docs/parking.md`) and the answers the owner gave during the run.

**Verdict: the reviewed code is live and every non-device connection that does not wait on an owner account is configured and verified. The 8A gate is still not closed.** Three owner/account items remain open: Apple Team ID and Android signing fingerprints, APNs/FCM credentials, and a named child-safety owner. **Vision billing was enabled on 2026-09-30 and automated image screening is proven live (section 3I).** **The owner confirmed that push acceptance and OS link opening are 8B device tests.** Section 4 lists each remaining item with its exact next step.

**Same-day follow-up (section 3H):** the owner asked for the remaining server-side journeys. The live moderation flows, the underage and private-access restrictions, the audit recording after the fixes, and the server half of DM notifications were all exercised in production. They exposed two more defects, both fixed and verified live (`1e62bb33`, `fd68b2c0`).

Four real production defects were found during the rollout, fixed, re-verified and deployed. Two were already live before this work began.

---

## 1. Source, branches and the original checkout

| Anchor | Value |
| --- | --- |
| Mac branch as published | `audit/phase-08a-prerequisite-20260927` @ `336e6f8c31101df243da2720ac0cf9e9702a5107` (verified on GitHub; untouched) |
| Repaired source inside it | `e3fa8c09421572f90b2a4c96c5779ec6dd5dfdfe` (ancestor of the tip, verified) |
| `main` when this run started | `3bec2537f79d8394c0e7aad7b07ae91e24b272b0`, unchanged since the Mac's base, so no reconciliation was needed |
| Integration | `a43d3652`: a `--no-ff` merge of the Mac tip onto `3bec2537`. Its tree is byte-identical to `336e6f8c`; Mac history was not rewritten |
| Rollout fixes on top | `1083349c` → `e20d96cb` → `7488b301` → `6a916c75` → `1e62bb33` → `fd68b2c0` (sections 3 and 3H) |
| **`main` now** | The documentation commit carrying this revision of the report, or later. **The last code commit is `fd68b2c0`**; every commit after it is documentation only |
| Rollout branch | `rollout/phase-08a-technical`, pushed and identical to `main` |
| Force pushes | None. Every `main` update was a fast-forward, with the remote SHA checked before each push |

**Why a merge commit and not a plain fast-forward:** the Mac's commits are authored `Josh <josh@Mortons-iMac.local>`. Vercel cannot map that address to a GitHub account, so it **blocks** any deployment whose head commit carries it. The Mac's own preview of `336e6f8c` shows `BLOCKED`. The merge commit is authored by the GitHub-linked identity, so production builds. **The iMac must fix its git identity before pushing again** (section 5).

**Original dirty checkout** (`/home/iamnaym0ri/projects/rora`): not pulled, switched, reset, stashed or cleaned. Its local `main` is still `3bec2537` with the same six modified and three untracked files. All work happened in the worktree `/home/iamnaym0ri/projects/rora-p8a-rollout`.

---

## 2. What is deployed, per service

Railway project `reasonable-integrity`, production environment. Every build below was triggered by the normal push to `main`; no manual deploy.

| Service | Before | Now | Evidence |
| --- | --- | --- | --- |
| Backend `rora` (api.rorasocial.com) | `ce3e4347`, deployment `29ba3c66` | **`fd68b2c0`**, deployment `b23e5e6a`, 2026-09-28 18:08Z | `/health` → `deployedSha fd68b2c0…`; supabase/sessionStore/redis all healthy |
| Embed/moderation worker `adorable-analysis` | `6ac4d5ce`, `61bf3a70` | **`fd68b2c0`**, `cdf6705d` | Railway deployment record. The worker exposes no SHA of its own. Commits that touch no `/embed-worker/**` file are correctly **SKIPPED** |
| **Push dispatcher** (new service) | did not exist | **`fd68b2c0`**, `17ffd01f`, 1 replica running, 0 crashed | Startup log: "provider delivery disabled; DM inbox recovery remains active", `enabled=false`, environment `development`, no providers |
| Cron jobs `scrapper`, `verse rec worker`, `growth daily` | `ce3e4347` | `fd68b2c0` | Rebuilt by the backend watch paths; they are nightly crons, not residents |
| `audience daily` | paused | unchanged | No repo source; paused since 2026-09-13 |
| Frontend (Vercel `rora`) | **stuck on `1eac0b79` (2026-09-24)**: every production build from `ce3e4347` to `3bec2537` had ERRORED | **`fd68b2c0`**, `dpl_8h7uqshMDypAaX4wbu2Xi7hRgLPn`, serving **rorasocial.com and app.rorasocial.com** | Vercel deployment + alias records. The old failure was the legal source-binding check; the Mac's recomputed bindings cleared it |
| Admin portal (served by the backend) | `index-DfXFhiLQ.js` | `index-CLH6bUj9.js` | Unmodified source rebuilds byte-for-byte into the previously served bundle; the fixed bundle is committed and the owner's browser loaded it |

Only the web frontend changed on Vercel; the landing and waitlist projects rebuilt with no content change.

**Configuration changed** (names and non-secret values only; secrets were wired as Railway references and never passed through a shell):

- Backend: `RORA_NATIVE_APP_ORIGINS=https://localhost,capacitor://localhost`. `FRONTEND_ALLOWED_ORIGINS` gained `https://app.rorasocial.com`; the existing `https://join.rorasocial.com` was kept. `RORA_SAFETY_SYSTEM_ACTOR_ID` set to the dedicated admin account (section 3F).
- Worker: `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as references to the backend's values. It had neither, so the new private-storage reader would have sent every media post to manual review. `RORA_SAFETY_SYSTEM_ACTOR_ID` as a reference to the backend's value, set only after the backend guard was verified.
- Push dispatcher: 20 references to the backend's database, Redis, protected-data keyring (data/index/verifier), media and origin settings, all verified equal. Also `RORA_PUSH_ENABLED=false`, interval 5000 ms, batch 25.
- Vercel: `app.rorasocial.com` added to the `rora` project. The owner added the Cloudflare CNAME (DNS only).

**Verified unchanged:** backend and worker use the same database (host/port/name/user equal); the backend's wake token equals the worker's `AUTH_TOKEN`; `EMBED_WORKER_URL` is the worker's own public domain. No production migration was written or applied, and none was needed: the three new scheduler names pass the live `essential_worker_v1` guard, and `service_role` already holds SELECT/DELETE on the retention tables.

**Rollback targets:** backend `29ba3c66`; worker `61bf3a70`; frontend `dpl_H9dLGcqM…` (`1eac0b79`); dispatcher scale to 0; CORS remove the native variable and restore the old allowlist; app host remove the domain and CNAME. Rolling back code reintroduces the fixed defects. Keep `RORA_SAFETY_SYSTEM_ACTOR_ID` on the backend for as long as the attribution account is active.

---

## 3. Results by area

### A. Review and verification before rollout

- Two independent reviews of the security-sensitive diff (Python worker; backend moderation, hosting and Android). No credential leak, SSRF or fail-open path was found in the worker. The Storage key is sent only to the configured origin, with redirects refused, a byte cap and a timeout, and only for owned, published, fenced objects.
- Re-run here on the candidate: publication-hold/enqueue/report-race 10/10; system-actor auth + failed-login audit 9/9; scheduler; publication-gate contract; association/SPA-exclusion 4/4; worker provider contracts 29/29, unanswered-verdict 4/4, pipeline shape 3/3; worker import smoke test; full frontend production build (legal check, Command Panel contracts, Vite build, private-data-plane scan with 0 forbidden findings).
- **Full disposable pipeline proof on PostgreSQL 17.6** (the `supabase/postgres:17.6.1.165` image, matching production's 17.6) with PostgREST 16.4 (official binary, digest verified): all 13 stages PASS. This closes the production-major parity question the Mac could not answer.
- Live-catalog checks: every table, column, function and status literal the new code uses exists live; the publication-hold trigger is live and its body is identical to the repo. Its SQL file's header still says "NOT APPLIED"; that header is stale.

### B. Native-origin CORS: DONE

Endpoint `https://api.rorasocial.com/rora/main/auth/providers`, backend `6a916c75`, 16:33Z:

| Origin | GET | OPTIONS (POST; content-type, x-rora-client, authorization) |
| --- | --- | --- |
| `https://rorasocial.com` | 200, allow-origin exact, credentials true | 204, methods GET…DELETE, headers echoed |
| `https://app.rorasocial.com` | 200, exact, credentials true | 204, same |
| `https://localhost` (Android) | 200, exact, credentials true | 204, same |
| `capacitor://localhost` (iOS) | 200, exact, credentials true | 204, same |
| `https://evil.example` | no CORS headers | no CORS headers |
| `null` | no CORS headers | no CORS headers |

`normalizeOrigin` only trims trailing slashes, so `capacitor://localhost` stays exact and a `null` origin cannot match. **Limit:** real WebView cookie/session behavior is an iMac/phone test.

### C. Scheduler, worker wake and private Storage: DONE, apart from Vision billing

- `essential.action_receipts`, `essential.push_retention` and `essential.moderation_media` are registered in the existing scheduler; no duplicate cron. At 16:32Z each had **320 runs, last success 16:32:14Z, no failures, lease cleared**. `completed: 0` is correct, since those stores are empty. No member data was deleted to manufacture a receipt.
- **Live media journey** (operator test account, one generated 192×192 gradient PNG, real Main handler):
  1. Post 3459 was created and held at write time: `soft_hidden`/`pending_review`, bound to its source revision.
  2. Media job 10 was queued; anonymous read of the held media returned 404.
  3. The scheduler woke the sleeping worker within about 10 s; job `done` on attempt 1; scheduler summary `completed: 1`.
  4. The worker resolved the owned object and **read the private bytes with authenticated Storage access**.
  5. **Vision SafeSearch returned 403 `BILLING_DISABLED`** (Google Cloud project #683861559332). The post therefore failed closed to `quarantined`/`pending_review` with reason `screening_unavailable`.
  6. The test post was deleted afterwards.
- The same billing gap explains the two old `failed` jobs (Verse profile images, 2026-09-12 and 09-22, `vision_returned_nothing`). Both images are visible and were never screened. They were **not** requeued, per the no-backfill rule; that is the owner's call once billing works.
- **What happens when billing is enabled:** nothing needs changing. The key, worker and scheduler are unchanged and each scan calls Vision directly, so new image posts pass automatically. Posts quarantined during the gap stay in the review queue for a moderator to approve; volume is tiny (6 posts in 14 days, none with images). Confirm with `node --env-file=.env scripts/phase8a/liveMediaJourney.mjs` from `backend-logic`. The expected result is job `done`, action `pass`, post `visible`/`clean`, and a `cleared` system event.

### D. Push and DM recovery: service ready; providers blocked on credentials

- The resident `push dispatcher` runs `node scripts/runPushDispatcher.mjs --watch` with delivery **off**, one replica, restart on failure and no errors. Before start: the DM notification queue, DM inbox events and both push tables were empty, and there was no DM traffic in 24 h, so starting it wrote nothing to existing members.
- `RORA_PUSH_ENVIRONMENT` is unset on the API and the dispatcher, so both use `development`. Set both to the same value when the signed client's APNs entitlement is known.
- Providers: no APNs key, no Firebase service account (owner: "not yet"). The provider config reads **credential files**, so enabling them on Railway also needs a small volume on the dispatcher. Direct TLS probes to APNs/FCM from inside the container would have required registering an SSH key on the Railway account, which was not done. Indirect evidence: the worker in the same project reaches `vision.googleapis.com` over TLS.
- DM notifications (server half) were proven live in the follow-up: section 3H.

### E. App host and associations: hosting DONE; files wait on identities

- `app.rorasocial.com` has the CNAME at Cloudflare (DNS only), is attached to Vercel project `rora`, and has TLS from Let's Encrypt valid to 2026-12-27.
- On **both hosts**, `/.well-known/apple-app-site-association`, `/apple-app-site-association` and `/.well-known/assetlinks.json` return **404 `text/plain`**, no longer SPA HTML 200. `/`, `/s/…`, `/p/…` and `/main/verses` still serve the app. This was proven on a Vercel preview before the merge, then again live.
- No association file is published: there is no Apple Team ID and no Android signing fingerprint yet (owner: "none yet"). Nothing was fabricated.
- One nuance for later: the JSON `Content-Type` header rule covers `/.well-known/apple-app-site-association`, not the legacy root alias. Recheck the alias once a real file exists.

### F. Safety-case delivery and human operations: DONE, except the named owner

- The owner created the dedicated admin attribution account **`testingA`** (`45d4a340-6a90-4494-b97d-4d7da27d9d96`) through the portal. It needed the portal fix below first.
- Order followed: backend guard live → ID set on the backend → **live login refused**. The attempt at 06:43:40Z returned 401 with audit reason **`noninteractive_actor`**; the guard fires before any password check. The account has 0 sessions and can no longer create one; old-session and step-up refusal rest on the 9/9 tests. The worker got the same ID only afterwards, as a reference to the backend's value.
- **Controlled case, owner-approved:** the worker's real function opened `RORA-432048b8-4c88-411b-bcfc-61f3f8d1ed0c` for a harmless text post, attributed to the system actor, `not_reported`. **A retry returned the same case, and exactly one exists.** The owner saw it on the Safety screen and closed it as `closed_no_escalation`. Nothing was reported externally, and the subject post was then deleted.
- Roles are preserved as built: moderator views; admin/root case actions; root-only referral recording at HTTP; the SQL floor is active admin/root. No role was widened.
- **Open:** the owner has not yet named the responsible person, their coverage, or the reporting channel (e.g. NCMEC CyberTipline for the US). Runbook fields are in section 4.

### G. Live journeys and frontend linkage

- Frontend source linkage is established via Vercel (above). Portal artifact linkage is established via the reproducible build.
- Proven live: Main write-time hold, queue, scheduler wake, private bytes, fail-closed on provider error, anonymous denial, text-post clean publish (post 3460 published `visible`/`clean`), and human case resolution in the portal.
- Exercised live in the follow-up (section 3H): moderator approve and remove, a late automated result after a human decision, and underage/private-access restrictions. Still blocked: an automated **pass**, which needs Vision billing.
- **Test-account changes, owner-authorized:** `mr.test` (50) and `test` (64) accepted the in-effect Terms/Privacy (`terms:2026-03-12…`, `privacy:2026-09-05…`) and declared an adult birthday through the app's own endpoints.

### H. Same-day follow-up: remaining server-side journeys (owner request)

All steps ran in production on operator test accounts, with owner approval for each account change.

**Live moderation flows.** Fixture posts by `mr.test`: A and B were images, C was text marked NSFW, D was plain text.
- A and B were held at write time. The worker then quarantined them (`screening_unavailable`, the billing gap) and **recorded `auto_quarantined` system events**. That is the live proof of the `7488b301` audit fix.
- The owner **approved A** and **removed B** in the portal queue. Each produced a `cleared`/`removed` moderation event by root and a `content_cleared`/`content_removed` privilege audit row.
- Access after the decisions:
  - Approved A: post and media readable by the owner, the adult friend, the minor and anonymous visitors.
  - Removed B: media is 404 for everyone. The friend gets a tombstone (`_removed`, no text or media). The owner sees their own caption plus the removal state and reason.
- While held, A and B returned 404 to the adult friend, and their media bytes were 404 for everyone, including the owner.

**Late automated result after a human decision: defect found and fixed (`fd68b2c0`).**
- Re-delivering the original media jobs, which is what the stale-claim reaper does, **re-quarantined A, which the owner had approved**. Removed B was correctly skipped (`already_decided`).
- Cause: the portal's clear writes `visible`/`clean` but, unlike remove and restore, leaves `actioned_by` empty. The disposable proof had modelled approval with `actioned_by` set, so it missed this.
- Fix: clear now records `humanClearedAt`/`humanClearedBy`, and the worker skips jobs queued before the approval. `actioned_by` is deliberately not set, because that would exempt an approved Verse post from screening even after an edit adds media. Jobs queued after the approval are still screened.
- Postgres 17 proof: fails without the worker change, passes with it.
- **Live re-test:** the owner re-approved A, and its old job was re-delivered. Result: `skipped` / `human_decision_preserved`; A stayed `visible`/`clean`.

**Underage and private access.**
- Account `testing` (78) was made a declared 17-year-old (age band `16_17`) through the app's own legal-acceptance and birthday endpoints, with owner approval. The app cannot change a birthday once set, so it stays a declared minor.
- On the NSFW-marked post C:
  - Adult friend: 200 with the warning flag.
  - Minor, single-post read: **404**.
  - Minor, profile list: a **restricted placeholder only** (`restricted`, `contentUnavailable`; no author, text or media).
- Control post D: 200 for both.

**Audit recording after the fixes.**
- The owner's resolve of the second controlled case (`RORA-26ceee1d-…`, subject C, closed `closed_no_escalation`, `not_reported`) wrote **`child_safety_case_resolved` with `target_type` NULL**, attributed to root. That is the live proof of the `6a916c75` fix.
- No assign request was sent. A new mocked-portal spec shows the Assign form works once an operator is chosen.
- The owner had no old session to revoke, so the session-revocation audit is covered by the contract test and the rolled-back catalog probe only.
- **Acknowledge and preserve wrote no audit event at all.** Fixed in `1e62bb33` with a contract test requiring an audit write on every case route. Both actions need a recorded external referral, which is never fabricated, so their live proof is the contract plus the catalog probe.
- `account_erased`: the constant exists but **nothing writes it**, so there is no live mismatch. Account erasure is audited through the fail-closed `recordAuditEventRequired` with an allowed target type.
- The non-interactive attribution account was being offered as a case assignee. It is now filtered from the operators list and refused by the assign route (`fd68b2c0`).

**DM notifications, server half.**
- `mr.test` and `test` were befriended through the normal workflow. `test` temporarily allowed friend requests from Everyone in Privacy settings; `mr.test` sent the request; `test` accepted it from the inbox; `test`'s original friends-of-friends policy was restored. **They remain friends, for the iMac's DM push test.**
- A DM (message 111, thread 208) created its notification job, which finished `done` on attempt 1, and the recipient got a `direct_message_received` inbox event.
- The job finished about 0.8 s after commit, which is the API's inline notify. The dispatcher's recovery sweep was active (14 claim calls per minute) and found nothing left.
- Its gap-recovery path cannot be triggered in production without fault injection; the Phase 6 isolated proof covers it. The phone notification itself is 8B.

All fixture posts (3459–3464) were deleted afterwards. Both controlled cases are closed with no escalation.

### I. Vision billing enabled (2026-09-30)

- **Probe:** the worker's key now gets HTTP 200 with a full SafeSearch result, where it previously got 403 `BILLING_DISABLED`.
- **Live pass journey** (committed `scripts/phase8a/liveMediaJourney.mjs`, post 3465):
  1. The post was held at write time.
  2. The scheduler woke the worker (cold start 3 s), which read the private bytes and screened them: job `done`, action **`pass`**.
  3. The hold was released automatically to `visible`/`clean`, with a `cleared` system event.
  4. The media went from 404 while held to 200 `image/png` after release. The test post was deleted.
  5. It took about 110 s: the scheduler's 60 s cadence can take up to about two minutes to pick up a new job.
- **Billing-gap backlog: none.** No member posted an image during the gap; the only `screening_unavailable` holds were deleted test posts.
- **Old failed jobs (owner-approved re-queue):** both Verse profile pictures went to `manual` review, not to Vision. They are legacy uploads: owned and fenced, but with no published upload-stage record, which the worker requires before fetching private bytes. That is by design. The owner reviewed both in the queue: one approved (the approval marker is recorded) and one removed. Events and audit rows were written for each.

### Defects found in this run, fixed and deployed

| Commit | Defect | Proof |
| --- | --- | --- |
| `1083349c` | A hard-policy or threshold report against content with **no moderation-state row** (50 of 3,306 live posts, plus some messages/comments) quarantined nothing. This predates the candidate: the old code threw after storing the report. | New test fails 0/2 without the fix, passes 2/2 with it; 10 existing race tests still pass |
| `e20d96cb` | **Creating an Admin in the portal silently did nothing.** The step-up panel is a `<form>` nested inside the create form, so "Verify and create" reloaded the page with no request. This is what the owner hit. | Mocked-portal spec fails without the fix and passes with it; the owner's retry then produced step-up → intent → `account_created` → run `success`. The reload carried no typed values in the URL (inputs have no names) |
| `7488b301` | **Automated moderation actions never reached the audit trail.** The worker wrote `content_*` event names, which the live `moderation_events` CHECK rejects. Live since `6ac4d5ce` (2026-09-26). | The fixture now carries production's exact CHECKs; the PG17 pipeline proof fails with the old names and passes with the fix |
| `6a916c75` | **Child-safety case actions (open/assign/report/resolve) and privileged-session revocation never reached the audit log.** Their target types are outside the live six-value CHECK; the owner's case resolve logged `privilege_audit_unavailable`. | Contract test over all 79 privilege-audit calls fails on exactly these five sites without the fix. Live catalog as `service_role`, in rolled-back transactions: old value rejected, new value accepted, nothing persisted. Live: the resolve of case `RORA-26ceee1d-…` wrote its audit row |
| `1e62bb33` | **Acknowledging a referral and preserving evidence wrote no audit event** at all. | Coverage contract fails on exactly these two routes without the fix |
| `fd68b2c0` | **A late automated result re-quarantined content a person had approved.** Clear left `actioned_by` empty. Also: the attribution account was offered as a case assignee. | Reproduced live on post 3461. The Postgres 17 proof fails without the fix. Live re-test after deploy: `human_decision_preserved` |

Legal source bindings were recomputed for the two bound files that changed (`embed-worker/rora_embed_worker.py`, `backend-logic/moderationArch/privilege/privilegeRouter.js`). All bindings verify; `activationAllowed` remains `false`; no approval field changed. The owner's resolve at 16:26:13Z happened before `6a916c75`, so it has no audit row; the case row itself records the resolution and time. No audit row was backfilled.

---

## 4. What remains, and who owns it

**Owner / account (not device-bound):**

1. ~~Enable billing for Vision~~ **Done 2026-09-30.** The automated pass path is proven live (section 3I).
2. **Name the child-safety owner.** Record: responsible person/role; coverage (e.g. daily review of the Safety screen); escalation path; external reporting channel and account (e.g. NCMEC CyberTipline); backup when unavailable. This is a store-readiness blocker. No one was appointed and no compliance was attested here.
3. **Apple Developer Program Team ID** (paid team; Associated Domains and Push need it) and **Android signing SHA-256 fingerprints**: local/debug keystore now, Play app-signing key once the app exists in Play Console. Then generate and host the association files (command in section 6).
4. **APNs auth key (.p8 + Key ID) and Firebase service-account JSON** for `com.rorasocial.app`. Then: add a volume to the push dispatcher, upload the files, set `RORA_PUSH_APNS_CONFIG_FILE` / `RORA_PUSH_FCM_SERVICE_ACCOUNT_FILE` / `RORA_PUSH_ANDROID_PACKAGE=com.rorasocial.app` / `RORA_PUSH_ENVIRONMENT` on the API and dispatcher together. Delivery stays off until the queue and recipients are reviewed.
5. **Apple sign-in token migration** (`TRACK_B_2026-09-22_apple_revocation_token.sql`): still unapplied and needs its own shared-owner review and sensitive-change authorization. Apple sign-in remains unavailable, deliberately.
6. Housekeeping: dismiss queue item **post 3459** (deleted test post, `quarantined`). Decide whether to requeue the two old Verse-profile image jobs after billing works. The attribution account is named `testingA`; rename it only through the supported process if desired.

**Genuinely device-bound (8B). The owner confirmed this scope exception on 2026-09-28:**

- Push provider acceptance with a **real device token**, permission prompt, visible notification and tap. There is no token until the signed app is installed, and the credentials in item 4 are also needed.
- OS **association opening** from both hosts. It needs the signed build with the real team and entitlement.
- The phone half of DM notifications. The server half is proven live, and the test accounts are now friends.

Everything else in 8A is closed or waiting only on items 1–5. 8B's first iPhone build proceeds now, with push and link acceptance as its own tests rather than a precondition.

**Deferred observations (not changed; recorded for follow-up):**

- **Legacy media without an upload-stage record** always goes to human review when re-screened. That's by design; worth knowing before any bulk re-screen of old content.
- `content_tier.resolve_tier(None)` in the candidate means post screening never reads Verse governance. It is inert and fail-safe while `RORA_MATURE_VERSES_ENABLED` is off, but **must be fixed before mature Verses are enabled**.
- Pre-existing, latent: `RORA_SCAN_MAX_INLINE_BYTES` is parsed at import (a malformed value would crash the worker); the unused "dedicated" CSAM provider sends a URL, not bytes.
- Backend `ACCOUNT_ERASED` (`account_erased`) is not in the live `moderation_events` CHECK, but nothing writes it (a dead constant). Add it to the CHECK only if a writer is ever introduced.
- `child_safety_cases` has no `resolved_by` or `acknowledged_by`. The audit log now records the actor for every case route (`6a916c75`, `1e62bb33`).
- The worker's late-result guard covers approval by the portal's clear. Other human actions already set `actioned_by`.
- Three `portal.spec.ts` tests fail identically before and after this work (a baseline, not caused here). The portal's `/platform/audience` returns 500 (Audience is paused).
- The publication-gate SQL file header claims "NOT APPLIED"; it is applied (audit mismatch, text only).

---

## 5. What the iMac should fetch

- Fetch **`main`**: the documentation commit carrying this revision of the report, or later. **The last code commit is `fd68b2c0`**; everything after it is documentation. Verify with `git log --oneline -8 origin/main`.
- **Preserve the current checkout.** `git fetch origin`, then create a fresh worktree or branch from `origin/main`. Do not reset, stash or clean existing work. The Mac's `audit/phase-08a-prerequisite-20260927` is fully contained in `main`.
- **Fix the git identity before the next push**, or Vercel will block every deploy whose head commit comes from the Mac: `git config user.name "iamnaym0ri"` and `git config user.email` set to an address verified on the `iamnaym0ri` GitHub account (this machine uses `rora.socials77@gmail.com`).
- No production secrets move to the Mac. The live media check, database reads and Railway/Vercel operations stay on this machine.

---

## 6. Non-secret build inputs for the iMac

| Input | Value |
| --- | --- |
| App ID / bundle ID / Android package | `com.rorasocial.app` |
| Display name | `Rora` |
| Version / build | `1.0.0` / `1` (use a higher build number for each distributed upload) |
| API origin (`VITE_BACKEND_URL`) | `https://api.rorasocial.com` |
| Website (`VITE_MOBILE_SITE_ORIGIN`) | `https://rorasocial.com` |
| App link host (`RORA_LINK_HOST`) | `app.rorasocial.com` (live, TLS; association files pending identities) |
| Native WebView origins (already allowed) | iOS `capacitor://localhost`, Android `https://localhost` |
| Release channel | `RORA_RELEASE_CHANNEL=release` (`trial` is development only) |
| Push environment | `development` today. Set `RORA_PUSH_ENVIRONMENT` and the generator's `RORA_APS_ENVIRONMENT` to match the signed build's APNs entitlement |
| Toolchain seen on the Mac | Intel, macOS 15.7.9, Xcode 26.3 (17C529); owner's iPhone 11 on iOS 27 |

**Tracked in Git:** the Xcode project `rora-frontend/ios/App/App.xcodeproj`, the Android project, `rora-frontend/scripts/mobile/*` (release profile, association generator, artifact verifier).

**Generated locally, never committed:**
- `App.entitlements` with the real team, from the association generator.
- The Android release keystore; the four `RORA_ANDROID_*` variables are set only in the builder's shell.
- The association JSON files. Generate them with:

```
RORA_RELEASE_CHANNEL=release RORA_APP_ID=com.rorasocial.app RORA_LINK_HOST=app.rorasocial.com \
VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com RORA_APPLE_TEAM_ID=<real team> \
RORA_ANDROID_CERT_SHA256=<real fingerprints> RORA_APS_ENVIRONMENT=<development|production> \
node rora-frontend/scripts/mobile/associations.mjs <output dir>
```

Put the two `.well-known` files in `rora-frontend/public/.well-known/`, commit them with a recognised git identity, and verify both hosts return exact JSON.

APNs/FCM keys go to the Railway dispatcher, never into the app. The Firebase client config (`google-services.json` / `GoogleService-Info.plist`) is client-safe but still comes from the owner's Firebase project.

---

## 7. First iMac action

1. Fetch `main` as in section 5 into a clean worktree, and fix the git identity.
2. Resolve the release profile: `npm --prefix rora-frontend ci`, then `npm --prefix rora-frontend run mobile:release:plan` with the section 6 inputs. It must resolve without placeholders.
3. Build the web bundle and `cap sync ios`; open `rora-frontend/ios/App/App.xcodeproj`, resolve Swift packages, select the App target, set the **actual development team**, bundle ID `com.rorasocial.app`, automatic signing.
4. Connect the trusted iPhone 11 (Developer Mode on) and install. A Personal Team install is fine for the first journeys; Push and Associated Domains need the paid team.
5. Run the real journey matrix from `docs/mobile/phase8b-handoff.md`:
   - Login/OAuth/2FA, session persistence across cold start and background.
   - Main and Verse create/edit/report.
   - Media (expect quarantine until Vision billing is on, then pass).
   - Private/underage denial, drafts and recovery, camera/picker, video seek, attachment export.
   - The test accounts `mr.test` and `test` are already friends; exercise DM + push once item 4 exists, and associations once item 3 exists. `testing` (78) is a declared 16–17 account for age-restriction checks.
   - Test–fix–retest each defect; fixes go to `main` with a recognised git identity.
6. Then Android parity: signed install with a recorded certificate fingerprint (it feeds item 3), then the same matrix.

---

## Evidence

Sanitized evidence is in `docs/reports/phase8a-technical-rollout-evidence/`:

- `rollout-receipts.json`: revisions, configuration, rollback, scheduler, safety actor, controlled case.
- `cors-controls.txt`, `hosting-routing.txt`.
- `pipeline-pg17-candidate.log`, `pipeline-pg17-final.log`, `pipeline-pg17-old-vocabulary-fails.log`.
- `live-media-journey.jsonl`, `controlled-case-subject.jsonl`, `test-account-*.jsonl`, `dm-journey-blocked.jsonl`.
- Billing on (3I): `live-media-journey-billing-on.jsonl`, `billing-on-recovery.json`.
- Follow-up (3H): `moderation-fixtures.jsonl`, `post-decision-matrix.jsonl`, `underage-matrix.jsonl`, `late-result-live.txt`, `audit-verification.json`, `dm-befriend-and-send.jsonl`, `dm-notification-record.json`, `pipeline-pg17-approval-fixed.log`, `pipeline-pg17-approval-unfixed.log`.
- `backend-focused-checks.txt`, `worker-contracts.txt`, `frontend-build-summary.txt`.

No `.env` content, token, key, private portal locator or member content is included. The register `docs/mobile/deferred-evidence.md` has been updated to these statuses.
