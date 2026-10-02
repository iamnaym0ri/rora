# Phase 8B — server: notification integration and server closure (2026-10-02)

Executor: the server session. Brief: `docs/parking.md` successor "Rora Phase 8B — server Claude: notification integration and server closure", the owner's copy is `docs/parking2.md`, which stays unmodified and uncommitted.

Evidence: [`mobile-phase-08b-server-notifications-and-closure-2026-10-02-evidence/`](mobile-phase-08b-server-notifications-and-closure-2026-10-02-evidence/).

**Update, 23:49–23:55Z:** with the owner's approval, the rollout candidate was **deployed** (`main` `ff126043`) and the migration **applied**. Notifications v2 is live but **not active**: no cohort, so every installation still receives protocol 1. Receipts and live checks are in §13. Sections 1–12 describe the state before the deploy and are kept as written.

This is **not** Phase 8B completion: the iMac still needs parity and device evidence, and both stores need their final signed-path checks.

## 0. Status at a glance

| | Notifications v2 | Closure fixes | Build hygiene | Evidence |
| --- | --- | --- | --- | --- |
| **Implemented** | Yes: server code, contract r3, handoffs | Yes: read doorbells, Verse-post access, hero URLs, resolve bucket | Yes: Gradle pin, `.gitattributes`, Windows-safe test imports | D3 correlation, doorbell trace, profile/media perf |
| **Live** | **Deployed and migrated, not active** (`ff126043`, column applied 23:52Z, cohort unset) | **Yes**, since 23:51Z; checked live (§13) | **Yes** on `main`; the laptop merged it too | n/a |
| **Phone-proven** | No: needs the cohort, then capable builds. The A16's capable debug build passed every display-answer row against the laptop's local fixture only | Partly: the phones kept working through the deploy. Reload counts are for the laptop to re-measure | n/a | D3 was phone-observed by the laptop session before this task |
| **Waiting on owner** | **Activation:** `RORA_PUSH_V2_COHORT=28,30` on both services | — | — | D3 same-account run (mr.jj on both phones) |

## 1. SHAs

**Starting state:**

| | SHA |
| --- | --- |
| `main` | `b0013b3e7febd28fc483246d1003ba64272825e0` |
| Live API and dispatcher code | `5f4a57a2e5e33bdd44b8fafc72bb288c4e8111a9` |
| Android branch at the brief | `8269151e79c7ed35b258ca5360b0c978ce45d1dd`, app code `b6a3fa75ebcaf279ccc967f664fbd85636c06d35` |
| iOS branch | `512f88a738153a3bcea7e7cffb6e8423c276b057` |

**Final branches** (all mine, all pushed, none force-pushed):

| Branch | Head | Contents |
| --- | --- | --- |
| `server/phase8b-notifications-v2` | `bc8dd05f5e303e7ca2689751586109552407d3fb` | Contract r1 `70577f8e`, code `27a6d271`, r2 + handoffs `82ae06ff`, priority lanes + r3 `bc8dd05f` |
| `server/phase8b-closure-fixes` | `bcbf767af6dce0d5516c580e7fcc6a4489e9cf02` | `b455e347` read doorbells, `cbd31688` Verse-post access, `bcbf767a` hero URLs + resolve bucket + proof |
| `server/phase8b-build-hygiene` | `2ca3d1148da148e5bd18ec3a53da80ef5b3bb4ed` | `53e15c98` (cherry-pick of the laptop's `d758e819`), `abcc8e83` Gradle pin, `2ca3d114` `.gitattributes` |
| `server/phase8b-closure-report` | This report (docs only) | Report, evidence, register |
| `server/phase8b-rollout-candidate` | Code at `d7cf72002a22036ad705163c26a3daa442b6fed7`; the report branch is merged on top (the final SHA is in the owner reply) | `main` + closure (fast-forward) + notifications (merge, binding re-recorded) + hygiene + report |

The Android branch moved during the task, to `d3fd3097eaeab47244ca66a848b640436d95dca4`. It now has its own reread coalescer (`3f5234d4`, `coalescedRuns.js`), the client half of §5.1. The iOS branch is unchanged.

## 2. Deployed versus branch-only

Live, read-only at about 23:20Z (`evidence/live-state.json`):
- **API** `1f9f4ebc` and **push dispatcher** `41175445`: both SUCCESS at `5f4a57a2`. `/health` answers `deployedSha 5f4a57a2…` with supabase, session store and redis healthy.
- `b0013b3e` (docs) was skipped by every service.
- `RORA_PUSH_V2_COHORT` is absent on both services.
- `push_installations.protocol` does not exist in production.

So, at the time of writing, **every change in this report was branch-only.** The morning's live work was unchanged: D3, D4, the server fixes, public media before the session, @rora public, the child-safety contact. **Superseded at 23:51Z**: everything here except activation is now live (§13).

A merge of the candidate to `main` would redeploy, through their watch paths (`/backend-logic/**`, `/shared/**`):
- `rora` (API), `push dispatcher`, `scrapper`, `verse rec worker` and `growth daily`;
- Vercel would rebuild the website. The frontend is unchanged and the build gate passes.

`adorable-analysis` and `builder` skip such changes.

## 3. Notifications v2 (S2)

### 3.1 What was built

The owner's five decisions (§8) implemented as written. The contract is `docs/mobile/phase8b-notification-contract-v2.md` (r3); its §1 is the approved behaviour.

| File | Behaviour |
| --- | --- |
| `pushArch/pushContract.js` | v2 payload builder (`v,e,a,c,g,n,s,b`) and privacy grammar. Visible text is fixed to "Rora" / "You have N new messages", with `9+`. Quiet updates use APNs priority 5 / FCM normal; first-of-run uses 10 / high. v1 may not set any presentation key |
| `pushArch/pushProtocol.js` | Capability negotiation (latest registration wins, never moves the revision). Cohort `RORA_PUSH_V2_COHORT` (unset = off). Tolerant of the column being absent: a missing column is remembered for 60 s, then looked for again |
| `pushArch/pushDisplayCredential.js` | `rpd1` bearer: HMAC over installation, revision, account and issue time; 30 days; never outlives the attachment. Authenticity and age are checked before any database read. Also the per-installation conversation key `g` and the secret the app uses to compute it |
| `pushArch/pushConversation.js` | Per-conversation unread (the Messages list's rule); supersede (by newer `sending`/`accepted` only); the alert run (10-min chain after the read mark; quiet if this delivery's earlier attempt or any other run delivery was accepted or uncertain); badge (Main + Look Into + inbox; unknown is never 0); display details; avatar through `authorizeOwnedMedia` + content restrictions |
| `pushArch/pushDispatchService.js` | `payloadFor`: the protocol-2 DM branch; protocol 1 byte for byte unchanged; a failed conversation read retries and never guesses |
| `pushArch/providers/*` | Pure `apnsBody` / `fcmMessage` builders. v2 FCM is data-only with no `collapse_key`; APNs priority follows the lane |
| `pushArch/pushRegistrationService.js`, `roraArch/schemas/pushSchemas.js` | `capabilities.notifications`; a malformed value is protocol 1, never a failed registration. The response adds `protocol`, plus `display` only for protocol 2 |
| `pushArch/pushDisplayService.js`, `roraArch/mainController.js` | `GET /push/display` and `/push/display/avatar` (bearer only, 60/min per installation, `private, no-store`); `GET /push/badge` (session, 60/min) |
| `scripts/sql/TRACK_B_2026-10-02_push_protocol_v2.sql` | `push_installations.protocol smallint not null default 1 check (1,2)`. **Not applied** |

### 3.2 Auth and privacy changes

- **A new bearer credential.** It is read-only, accepted by exactly two routes, and minted only by a session-authenticated registration. It is revoked by every attachment-revision change (logout, switch, revoke-all, password, deletion) and by a downgrade. Proven end to end: token rotation keeps it; logout, account switch and deletion kill it.
- **Pushes still carry no name, picture, URL or body.** `g` is keyed (thread ids are small integers, so an unkeyed hash would be reversible) and differs per installation binding. Display reads go to Rora, never through Apple or Google.
- **Refusals cannot be told apart.** Every refusal about an event is one `404 unavailable`. The avatar route answers one `204` for "none / default / external / not yours to see". It never fetches or proxies an external URL.
- **Shared secret.** `SESSION_SECRET` is the root of both labels, and is identical on the API and the dispatcher. I compared the values by SHA-256 only; neither value was printed or stored (`evidence/live-state.json`).

### 3.3 Consumer readiness

| Consumer | State |
| --- | --- |
| Android (shared JS + native) | Handoff `docs/mobile/phase8b-server-to-android-notifications-2026-10-02.md`: exact JS edits with file and line, the native renderer shape demanded by the FCM documentation, and what is testable before activation. Not started on their branch at report time (their latest commits are the reread coalescer) |
| iMac (iOS native) | Handoff `docs/mobile/phase8b-server-to-imac-notifications-2026-10-02.md`: NSE, capabilities, keychain group, `willPresent` suppression. It may need the owner in the Apple portal for App Groups and Communication Notifications |
| Old builds | Unchanged, byte for byte, by test |

### 3.4 Platform constraints checked against official documentation

`evidence/platform-docs-check.json` and contract §7.1. They changed two things:
- **Priority lanes.** First-of-run stays at APNs 10 / FCM high; quiet updates go at 5 / normal. Apple: "otherwise use 5"; FCM deprioritizes high-priority messages that end in no visible notification.
- **Android renderer shape.** No network inside `onMessageReceived`; enrichment runs in an expedited WorkManager job; quiet updates use a cached identity.

Apple's filtering entitlement, which would let iOS drop instead of showing generic content, is an owner option.

## 4. D3: historical correlation (closing the laptop's request)

From database rows and HTTP logs only; no content (`evidence/d3-correlation-and-doorbells.json`, `task1_D3`). Accounts: user 30 = mr.jj (A16; the website in part of the window), user 28 = iamnaym0ri (iPhone).

**Facts:**
- **Website sign-out:** `POST /logout` from the Windows browser answered 200 at **19:22:36.054Z**, after a sign-in at 19:22:28.106Z. These are the only desktop sign-in/out requests between 03:51Z and 21:05Z.
- **The A16 across that sign-out:**
  - it registered (200) at 19:19:29Z;
  - **delivery 41** (event 1759, message 161) was created 19.5 s *after* the website sign-out, for installation `65115cdb` at **revision 7**, and accepted at 19:22:59.350Z;
  - the A16's registrations at 19:24:15Z and 19:24:50Z answered **200** (not 201);
  - delivery 42 is also at revision 7 (suppressed `message_read`).
- **The A16's own sign-out:** `POST /logout` 200 at **19:28:54.959Z**. Event 1761 (19:39:42Z) is the only event to user 30 in 19:29:54–19:40:00Z, and it has **no delivery row**. `GET /me` answered 401 at 19:40:39Z.
- **Re-attach:** login 19:41:10.814Z, registration **201** at 19:41:12.944Z, revision 9. Delivery 43 (20:50:46Z) is at revision 9.
- **Ledger:** A16 revision 5 → 9 across the day = two detaches + two attaches = exactly two A16 sign-outs and two 201s.
- **The iPhone** stayed at revision 11 from 18:03:05Z through at least 22:36Z, with registrations at 200.

**Inferences, labelled:**
- The website sign-out (mr.jj) did not touch mr.jj's phone. **This is the discriminating D3 case**: the pre-fix code would have detached it.
- The A16's own sign-out detached it (7 → 8), which is why the 19:39Z message reached nothing.
- The iPhone result is a control, not a D3 test, because both sign-outs were user 30's.

**What the history cannot prove:**
- the detach reason and instant (re-attach clears them; the detach is not awaited);
- which carrier (session key or `rora_push_install` cookie) named the installation;
- account identity in HTTP logs (there is none);
- display (acceptance is not display);
- log completeness;
- **two installations of the same account.**

**Remaining gap and the bounded scenario to close it:**
1. Sign the **same account** in on the A16 and the iPhone.
2. I read both rows (revision, `user_id`).
3. Sign out on one phone.
4. I read both rows again: the signed-out row should be detached and the other unchanged.
5. Send one `[8B test]` DM to that account: exactly one delivery, to the still-signed-in phone.

It takes about 10 minutes of owner time and two phones; the server side is a read-only row check. It is listed in §11.

## 5. Findings (S3)

### 5.1 The six-doorbell burst: traced, server half fixed (branch), client half with Android

The trace of DM 162 (19:27:04.270Z) and DM 164 (20:50:45.500Z) is in the evidence file under `task2_doorbells`:

| Emission | Topic | Class |
| --- | --- | --- |
| iPhone own-send read credit (pending copy) | `messages.thread` | Other client (no-op read) |
| Insert | `messages.thread` | **Legitimate**: the only one the open thread needs |
| Sender auto-read in the send path | `messages.thread` | **Redundant server emission** |
| Unread signal | `messages.unread` | Legitimate |
| DM carrier (`read`) | `inbox` | Legitimate topic; the count cannot change |
| iPhone own-send read credit (settled copy) | `messages.thread` | Other client (no-op) |
| The A16's own read echo | `messages.thread` | Self-echo |

Full reloads matched the thread emissions one to one: 5 (DM 162) and 4 for a hidden conversation (DM 164).

**Server fix** (`b455e347`):
- the send and forward paths no longer ring the auto-read;
- a read rings only when the caller **holds a seat and its mark moved**;
- a caller with **no seat** now gets 404 and rings nobody. Before, `mark_main_thread_read` returned a timestamp for anyone, so any signed-in account could ring any thread's open views;
- the read routes get 120/min.

No schema change. Proven against the production function definition through the real hub: a positive control, then mutation-checked.

**Client half:** single-flight plus trailing reload, since-fetch, list once per burst, no reload of hidden conversations. Handed to Android, which landed a reread coalescer (`3f5234d4`) in parallel. The iOS app still double-credits its own sends; the iMac takes the laptop's JS. Server fix 2 silences those credits for every client meanwhile.

**Side observation, deferred:** `/logout` does not close the session's realtime streams. One stayed registered 18.9 s after a website sign-out. The frames are content-free (topic and event), so the exposure is activity timing only.

### 5.2 Serial profile path

Measured on the A16, 18:00–22:00Z, n = 11 friend opens (`evidence/profile-media-perf.json`, `item1`):

`pullUser` 0–0.59 s → `resolve` 1.08–1.74 s → `/profile/28` 2.08–3.12 s (1,048 ms, 42 KB) → images 3.56–4.21 s

The cause is client-side serialization:
- `pullUser` exists only to turn an id into a username;
- the reset effect waits for resolve before calling `/profile/:id`;
- resolve's 4.6 KB partial profile is discarded.

**Server change:** resolve gets its own rate bucket (`bcbf767a`). One open spent two tokens of one 10/min bucket, so five opens a minute hit 429.

**Client changes (assigned to Android):** open by username from friend rows (skip `pullUser`); start `/profile/:id` in parallel with resolve when the id is known.

**Decision: no merged "aggregate" API now.** The brief says to measure before adding a broad API. The client changes alone are estimated at 3.1 s → about 1.2–1.5 s; that is an estimate, not a measurement. Measure after them.

### 5.3 The 24 per-post interaction requests

Root cause, client: `normalizeContentTimelineItems` turns Verse-library items into "posts" whose id is a **Verse id**, and an effect fetches interactions for each one:
- 264 requests in 11 opens, all `{"interactions":[]}`;
- some ids hit unrelated posts;
- the results are never rendered.

**Fix:** skip the loop for `profile_verse_library_v1` (Android). **No batch endpoint** is needed for this, and none was built.

### 5.4 Security: Verse posts on Main routes (found in 5.3's investigation; fixed on the branch, not exploited)

`visiblePostReferences` passed every Verse post through to "the caller's own Verse authority". The Main routes that use it never had any:
- comments and their list, likes and their list;
- saves, DM shares, reliable actions.

So any signed-in account could read the comments and likers of a post in an **invite-only** Verse, and comment on it, given its id. Production scope: 39 invite-only and 7 unlisted Verse posts; at least one has comments.

**Fix** (`cbd31688`): such a post reaches a viewer only when its Verse is active and either public or the viewer is its owner or an active member. That is the rule `authorize_owned_media_v4` already applies to the same posts' bytes, read from production.
- It only removes rows: public and predefined (name-keyed) Verses are unchanged.
- Proven for stranger, member, former member, owner, anonymous, archived and missing Verses; mutation-checked.

**Residual for the owner and Track A:** Verse posts still skip the Main moderation filter in that helper. Verse moderation is assumed to live on the Verse side; I did not change it.

### 5.5 The repeated 404 image

`verse/215/design/hero/8b45321e-….jpeg` failed 11 times (once per friend open) at 542–745 ms; the same path returned 200 to the owner's session.

It is a **correct denial**:
- the object exists, is owner-audience and is live;
- `authorize_owned_media_v4` gives anonymous 0, viewer 30 0, owner 1;
- Verse 215 is invite-only, published to friends on the owner's profile, and viewer 30 is a friend but not a member.

**Fix** (`bcbf767a`): profile cards no longer hand such a viewer the Verse's own design URLs. They fall back to the template's stock art and keep the colour. No access was widened, and no negative result is cached server-side.

### 5.6 Cache lifetime: retained, with reasons

Public media stays `public, max-age=0, s-maxage=300, must-revalidate`, and `s-maxage=3600` for versioned URLs. Evidence: `item4`.

**Why the TTL does not decide revocation:**
- every authority change queues a purge of the whole `/media/` prefix in the same transaction (30 tables trigger it);
- a 15 s scheduler runs it, with a second pass 60 s later to catch late fills;
- 28 accepted purges in 4 h, with no failures;
- so in normal operation, stale edge copies clear within about 15–165 s whatever the TTL.

**Why not lengthen it:**
- A browser `max-age` would create a per-device window that no purge can recall after a block, privacy change or moderation removal. It would also gain nothing in the app, which fetches with `cache:'no-store'`.
- A longer `s-maxage` widens exposure during a purge outage by exactly its length, and purges currently flush the namespace every ~13 min anyway.

**Gaps found, deferred** (all touch legally bound files or a shared trigger, so they need their own change and review):
- `media_content_restrictions` (the mature/prohibited byte fence) has **no purge trigger**;
- `media_cache_runtime_ready_v1()` is `SELECT true`;
- `purge-runbook.md` still describes user content as private/no-store.

### 5.7 Re-registration writes: measured, retained

The A16 made 125 registrations in 18 h, about 7 per hour. Each is one `touchAttachment` update. That is negligible, and the bounded renewal it provides is needed.

v2 adds no write on unchanged registrations: the protocol write is conditional (`neq`).

### 5.8 Build hygiene

Evidence: `build-hygiene.json`.

- **Windows-safe test imports:** the laptop's `d758e819` was not on `main`. Cherry-picked (`53e15c98`); it touches 3 test files, none bound; tests pass on Linux.
- **Gradle `distributionSha256Sum`:** `ed1a8d68…911d7c` from Gradle's `.sha256` and its release-checksums page.
  - A fresh download verifies and runs; a wrong value fails ("Verification of Gradle distribution failed!").
  - The committed wrapper JAR matches Gradle's published hash.
- **`.gitattributes`:** `* text=auto eol=lf`, `.bat`/`.cmd` CRLF, and the seven CRLF-committed files `-text`.
  - `git add --renormalize .` stages **nothing**.
  - Reproduced on Linux with `core.autocrlf=true`: a clone of `main` fails the legal gate; a clone of this branch passes.
  - No repo-wide renormalization.

## 6. Benchmark population and limits

- **Source:** Railway HTTP logs for API deployment `1f9f4ebc`, 18:00–22:00Z: 11,272 requests, 5,284 from the A16.
- **Device:** A16 (Android, WebView, Wi-Fi), as the laptop recorded it. iPhone traffic appears as the other client.
- **Samples:** 11 friend opens and 24 own opens; two traced DMs.
- **Limits:**
  - log timestamps are response *finish* times, so start = timestamp − duration;
  - logs have no query strings or account ids;
  - device-side timing is not observable here;
  - cache state is mixed (edge-cached public images after the 18:00Z deploy).

No latency claim is made from the old four-sample model. The §5.2 effect is an estimate until measured.

## 7. Tests (`evidence/test-results.json`)

| Suite | Result |
| --- | --- |
| `npm run test:push` | 130/130 (37 new) |
| `tests/pushNotificationsV2.pgproof.mjs` (Postgres 17 + PostgREST v14, real push DDL + the migration) | 15/15 |
| `tests/phase8bClosureFixes.pgproof.mjs` | 7/7, with a positive control and a mutation check |
| vitest (post audience, outreach exclusion, comment visibility, outreach generate) | 50/50 |
| Messaging sharing / realtime mechanical / inbox vocabulary contracts | 19/19, 9/9, 31/31 |
| Command-panel phase 2 (hygiene) | 18/18, freeze 9526/9526 |
| Legal integrity (the vite build gate), every head and every commit touching a bound file | OK |

All of these were run again on the merged candidate.

**Initial failures that mattered:**
- **v2 unit 36/37:** the published vector was a placeholder. It was then computed independently with Python `hmac`.
- **v2 stack 14/15:** test design; the concurrent test left work queued. It now drains the queue and asserts one audible push.
- **Closure stack 5/6:** the doorbell capture read only the frame name, so every "rings nobody" assertion was **vacuous**. Fixed with a positive control, then mutation-checked.

**Pre-existing, unrelated:** `profileVerseLibrary.contract.mjs` fails identically on `main`'s frontend (a copy assertion).

**Covered by the required test list:**
- first alert, quiet updates, the 10-min boundary (9:59 quiet, 10:00 alert), read reset;
- 0/1/9/10+ text, badge composition without a double count, unknown badge omitted;
- concurrent workers, retry/uncertain, duplicate enqueue, out-of-order;
- different conversations, group senders, restrictions (eligibility, unit);
- credential revoked/expired/forged/other account/wrong revision;
- account deletion (cascade), old clients unchanged, token rotation, superseded deliveries;
- no extra audible alert on retries.

Not testable server-side: display, privacy presentation, badge appearance and taps on real phones (§11).

## 8. Decisions

**Owner decisions taken 2026-10-02** (the five open decisions in the laptop's notification brief):

| # | Question | Decision | Where implemented |
| --- | --- | --- | --- |
| 1 | Names and pictures: in the push, or fetched by the phone? | **Fetched by the phone**; generic fallback | Display routes, credential; payload grammar refuses names |
| 2 | Run length, and does a read end the run? | **10 minutes; reading ends it** | `alertDecision` |
| 3 | Alerts inside a run | **First message only**; quiet updates; no critical or time-sensitive | `s` flag, priority lanes |
| 4 | Badge number | **Messages + other unread activity, no DM double count**; zero clears; logout drops it | `badgeTotal`, `/push/badge`, `clearNotificationState` |
| 5 | "9+" | **Text only; the iOS badge shows the real number** | Grammar, `b` |

Plus grouping: one notification per recipient and conversation.

**Earlier decisions, completed:**
- @rora made public by the owner (17:58Z);
- edge caching for logged-in public images, deployed about 17:59–18:03Z;
- the owner named as child-safety contact.

## 9. Rollout packages (approval requested at the end; nothing applied)

| Package | Diff | Migration | Effect | Rollback |
| --- | --- | --- | --- | --- |
| **P0** Report and evidence | Docs only | — | None | — |
| **P1** Closure fixes (`b455e347`, `cbd31688`, `bcbf767a`) | `messagingModel.js`, `messagingService.js`, `mainPostAccess.js`, `profileVerseLibraryService.js`, `mainController.js` (rate limits) | None | Fewer thread reloads; non-member reads 404; invite-only/unlisted Verse posts closed to non-members on Main routes; no unreadable hero URLs | Redeploy the previous SHA |
| **P2** Notifications v2, dormant | `pushArch/*`, schemas, routes | None needed to deploy | **None** until P3 + P4: no cohort and no column, so everyone stays protocol 1 (tested). New routes exist but refuse without a credential | Redeploy the previous SHA |
| **P3** Migration `TRACK_B_2026-10-02_push_protocol_v2.sql` | One additive column | Rehearsed: no rewrite, idempotent, runtime-reachable, anon refused | Still none until P4 | Not needed; `drop column` if wanted after P4 is off |
| **P4** Activation | Env `RORA_PUSH_V2_COHORT=28,30` (the controlled accounts) on **both** `rora` and `push dispatcher` | — | Those accounts' capable builds get v2. Incapable builds and other accounts are unchanged | Unset on both; the next push is v1, and registrations answer protocol 1 |
| **P5** Build hygiene | `.gitattributes`, Gradle pin, 3 test files | — | None at runtime | Revert the commits |

- **Combined candidate:** `server/phase8b-rollout-candidate` = P0 + P1 + P2 + P5. It is tested as a whole, and its exact diff against `main` is in the branch.
- **Release path:** a fast-forward of `main` to the candidate, after checking the remote SHA. No force.
- **Signals to watch after deploy:**
  - `/health` `deployedSha` on the API, and the dispatcher's startup log;
  - error rate on `/messages/*/read` (404s are expected only from non-members);
  - 429s on `/profile/resolve`;
  - dispatcher pass summaries: `suppressed` reasons, especially `superseded` / `already_seen` after P4;
  - FCM/APNs failure codes.
- **Rollback limitation:** a deploy rollback does not recall pushes already sent. After P4, v2 notifications already on phones stay until replaced or dismissed.

**Package status after the 23:49Z deploy:**
- P0, P1, P2 and P5 are **live** (`ff126043`);
- P3 is **applied** (23:52:15Z);
- P4 (activation) **waits for the owner**.

## 10. Android signed candidate (S5): waiting on convergence

**Not built.** The brief requires the Android+iMac convergence record naming the shared full SHA first, and there is none yet. When it exists, I build from that SHA:
- a clean upload-signed APK and AAB;
- version code 4 or higher (not build 3), with a new archive name;
- full hashes and sizes, 16 KB alignment, packaged privacy-guard checks;
- the upload signer `4B:7C:…:A6`.

Installing it over the A16's debug signer still needs the owner's separate uninstall decision.

P5's Gradle pin should be in that converged SHA: Android merges `server/phase8b-build-hygiene`, or `main` after the deploy.

## 11. Phone tests still needed (after the owner's approvals)

1. **v2, contract §10:**
   - first alert, then quiet updates;
   - `9+` wording with the real iOS badge;
   - the 10-min re-alert;
   - read on this phone versus on the other device;
   - locked versus unlocked;
   - the generic fallback;
   - logout and account switch;
   - cold and warm taps;
   - open-thread suppression;
   - a group with two senders.
2. **D3 same-account scenario** (§4). The owner no longer has access to mr.test, so it runs **with mr.jj on both phones**: the iPhone temporarily signs in as mr.jj. Steps are in the update briefs (§13).
3. **Closure fixes:**
   - one incoming DM with the conversation open: count the full reloads; expect 1 thread reload plus the coalesced follow-up on the new client builds;
   - a friend's invite-only Verse card shows template art (no 404).
4. **Profile path:** measure after the Android consumer changes, with the same recorder.

## 12. No secrets

- No credential, token, cookie value, password, private key or message body appears in this report, the evidence or the handoffs.
- Installation ids are 8-character prefixes; one object key is truncated.
- `SESSION_SECRET` was compared by hash only.
- The display credentials minted in tests came from throwaway keys in disposable containers.

## 13. Deployment, migration and live verification (2026-10-02, 23:45–23:55Z)

**Approval.** The owner: "approved, deploy it and run the migration". The cohort was not part of that approval and is **not set**.

**Release.** A fast-forward push of `main`, `b0013b3e` → `ff1260433040a72759a46ef2bdbabb260079f6d6`, at 23:49:31Z. I checked the remote SHA first and did not force. I told the owner before pushing, as asked.

**Services** (`evidence/deploy-receipt-ff126043.json`, `deploy-watch-ff126043.txt`):

| Service | Deployment | Result |
| --- | --- | --- |
| API `rora` | `585e1523` | SUCCESS, live by 23:51:36Z; `/health` ok, `deployedSha ff126043…` |
| `push dispatcher` | `c1c629af` | SUCCESS; started 23:50:39Z |
| `scrapper`, `verse rec worker`, `growth daily` | `c34bd9a9`, `23d3ad68`, `edc838f9` | SUCCESS |
| `adorable-analysis`, `builder` | — | SKIPPED, by design |
| Vercel | `dpl_AR83kNKhsGw9y5XfcWysi2q9aL6M` | READY; website 200 |

The rollback target is the previous code `5f4a57a2` (API `1f9f4ebc`, dispatcher `41175445`).

**Live checks** (`evidence/live-deploy-checks-ff126043.jsonl`; controlled account `testing` (78), session minted and dropped):

| Check | Result |
| --- | --- |
| `/push/display`, no credential / forged credential; `/push/display/avatar`, none | `401 credential_invalid`, `private, no-store` |
| `/push/badge` (session) | 200 `{badge, messages, inbox}`, all numbers, badge = messages + inbox |
| `/push/state` | 200 (unchanged route) |
| `POST /messages/threads/2/read` as a non-member | **404** (before the fix: 200, and it rang every open view of the owner's conversation) |
| Invite-only Verse post 874: interactions and likes as a non-member | **404 / 404** (before: 200, the comments readable) |
| Public Verse post 1417: interactions (control) | 200 |

**Migration** (`evidence/migration-receipt-push-protocol-v2.jsonl`):
- The file's sha256 `f73647ff…ba1a7` is identical to `origin/main`.
- Preflight: role `postgres` owns the table, the column is absent, 3 rows, no long transactions, the primary.
- Applied 2026-10-02T23:52:14.986Z in 121 ms.
- After:
  - relfilenode `112347` unchanged (no rewrite), fast default;
  - `smallint not null default 1`, `CHECK (protocol = ANY (ARRAY[1, 2]))`, comment present;
  - 3 rows = protocol 1;
  - RLS still on; grantees `postgres` and `service_role` only.
- The **runtime identity** (service role through PostgREST) reads the column.

**Traffic after the deploy.** 23:51:32–23:54:43Z on the new API: 62 requests (A16 29, iPhone 22, my checks 11), only 200/204 from the phones, no 5xx. Installation rows are unchanged: A16 `65115cdb` user 30 rev 9, iPhone `b4a82301` user 28 rev 11, both protocol 1, plus an older detached Android row. No deliveries yet; no DM had been sent.

**The Android laptop's packet** (`phase8b-android-to-server-notifications-2026-10-02.md`, branch head `eb3a2c55`, app code `199a1625`), received during the rollout.

What it had already done:
- implemented the shared JS and the Android renderer per contract r2/r3;
- the conversation key vector passes;
- every §4 answer row passes on the A16 against a **local fixture**, not production;
- merged the hygiene branch (Gradle pin in, APK byte-identical);
- shipped the profile-path fix (pullUser and the 24 calls gone: 31 → 6 requests per first open, profile at about 2.3 s instead of 2.8–3.6 s, n = 3 each);
- shipped the doorbell coalescer.

How its questions were settled (contract **r4**):
- accepted: the JobScheduler expedited job, the iOS-only badge call, the optional `reconcileNotifications()`, module-memory secret, activity-bound suppression, and silent updates;
- deferred: the attachments route/multer mismatch (4 vs 3) and an operation id on the insert doorbell;
- declined, with reasons: putting reader identity in thread frames.

The profile resolve bucket it asked for is now live.

**Update briefs for the running sessions** (the owner pastes them; neither session is reachable from this server):
- `docs/mobile/phase8b-server-update-to-android-2026-10-02-late.md`
- `docs/mobile/phase8b-server-update-to-imac-2026-10-02-late.md`

**Still open after the rollout:**
- the owner's activation decision;
- the iMac's iOS native work and the merge onto the laptop's shared source;
- the convergence record, then the signed Android candidate (version code 4 or higher);
- the D3 same-account run with mr.jj on both phones;
- the phone tests in §11;
- the deferred items in the register.

