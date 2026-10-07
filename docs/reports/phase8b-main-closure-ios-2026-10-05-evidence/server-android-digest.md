# Server + Android digest for the iMac/iPhone lead (Phase 8B, read-only)

Prepared 2026-10-05 about 06:30Z by a read-only helper. Nothing was edited, staged, fetched, checked out or pushed. No device was touched, no production API was called and nobody was logged in. Times are UTC. Unless a line names another day, times from 20:00Z onward are on Oct 3 and times before 05:00Z are on Oct 4.

## Sources and refs

- **Refs**, as of this worktree's last fetch (FETCH_HEAD 2026-10-05 01:13 CDT, which is 06:13Z):
  - `origin/main` = `3b28b1c017c3fe642e495f06e8a2be83e5157288`. This is docs only on top of the live code `235840be`.
  - `origin/android/phase8b-device-testing` = `0dc91c9789c1ae19ef2646efbc5fe5866cf86870` (checkpoint 5).
  - `origin/ios/phase-8b-device-testing` = `cd402172`. Used for cross-reference only.
- **Abbreviations used below:**
  - **SF**: `origin/main:docs/reports/phase8b-followup-server-2026-10-03.md`. Its evidence directory is **SFE** = `.../phase8b-followup-server-2026-10-03-evidence/`.
  - **MSG**, **EG**, **MOD**: the linked sub-reports `phase8b-followup-{messages,edit-gate,moderator-tools}-2026-10-03.md` on `origin/main`.
  - **R3S**: `origin/main:docs/reports/phase8b-round3-server-device-support-2026-10-03.md`. **R3SE** is its `-evidence/` directory.
  - **CON**: `origin/main:docs/mobile/phase8b-notification-contract-v2.md`. Its sha256 is `041eacaa…e761a`, which I checked is identical to the r5 commit `41dc583d`.
  - **AND**: `origin/android/phase8b-device-testing:docs/reports/phase8b-round3-android-convergence-and-device-tests-2026-10-03.md`. **ANDE** is its `-evidence/` directory.
  - **IOS**: the iMac's own docs at `cd402172`, namely `phase8b-round3-tri-track-status-imac-2026-10-04.md` and `phase8b-round3-ios-convergence-and-device-tests-2026-10-03.md`. Cross-reference only.
  - **code**: `origin/main:<path>:<line>`.
  - **COORD**: the coordinator's correction in this brief.
- **Local cache:** `/Users/josh/.cache/rora-ios-tooling/server-followup.md` and `android-r3.md` are byte-identical to the git versions (empty diff). Nothing newer is there.

---

## 0. The D3 correction, and every place the reports say otherwise

**COORD (authoritative):**
- D3 same-account scope **PASSED**.
- **D3-b (message 214, event 1812) reached the iPhone's notification service extension (NSE).** Display was fetched at 00:22:08.3Z and the avatar at 00:22:09.6Z on Oct 4, both 200. Apple's HTTP response timed out, so the server wrongly called the push undelivered.
- **Message 215 (event 1813)** had no NSE activity and was lost.
- **Events 1814, 1815 and 1816** (00:40:35Z, 00:41:16Z, 00:41:56Z) correlate with the iPhone recorder run.

| Where | What it says | Status under COORD |
|---|---|---|
| SF §0, row "§2 D3" | "iPhone delivery: failed on the server … the iPhone's D3-b and extra send never reached Apple. D3-b needs an iPhone redo after the deploy." | **Wrong for D3-b.** It is still right for 215. |
| SF §2.4, table row for 214 | "not delivered: APNs timeout 00:22:16Z, then suppressed `superseded` 00:22:47Z" | Delivered to the phone. Only the APNs response was lost. |
| SF §2.4, verdict | "D3-b's iPhone presentation is not proven, because the push never reached Apple"; "Retest after the deploy: the iPhone half of D3-b" | D3 passes. The redo now only serves as the live check of the APNs fix (see §1, item 9.1). |
| SF §6, "Measured threshold" | the connection was "dead after 8 min 24 s (D3-b, 00:22:01Z)" | The request did reach Apple. "Dead" is read off the lost response (inference). The code comment at `apnsAdapter.js:76-79` repeats the same claim. |
| SF §7, "Still owed", and SF §9.1 | the D3-b redo, "which also verifies the APNs fix live" | The D3 part is done. Live verification of the APNs fix is still owed. |
| SFE `d3/d3-correlate-0009-0024Z.json` | The automated check "D3-b: accepted for the iPhone only" is `false`; three other checks are also `false` | The script's own rows already mark deliveries 96 (event 1812) and 97 (event 1813) as **`outcome_uncertain: true`**. The record never said "not sent". |
| AND §0, §6.6, §8.9 | The iPhone's D3-b "raised its badge without a banner", read as a delivered quiet update, "pending the server's correlation" | **Consistent with COORD**: Android's reading was right. "The extra send not raising the badge" is explained by 215 being lost. |
| IOS tri-track §1, §3.2, §3.3, §4, §6.4, and ios-r3 §11 (`cd402172`, 23:25Z Oct 4) | "D3-b never reached the iPhone … the badge rise was not a push"; D3-b listed as NOT RUN; "server correlation of the 00:40–00:42Z recorder pushes requested" | **Superseded by COORD.** The iMac's own correction needs to be withdrawn. The recorder request is answered by events 1814–1816. |

**Supporting arithmetic (inference, from the evidence):**
- The APNs request timeout is 10 s (`code backend-logic/pushArch/providers/apnsAdapter.js:43`; the same at `1410cd82`). Delivery 96 timed out at 00:22:16.314Z (SFE `apns-stale-connection/dead-path-probe.jsonl`), so its request was sent at about 00:22:06.3Z.
- The display fetch came about 2.0 s later and the avatar about 3.3 s later. That matches SF §2.1's normal pattern: display 1.7–2.6 s and avatar 2.6–3.8 s after acceptance.

**Why no banner (inference):**
- The alert rule is in `code backend-logic/pushArch/pushConversation.js:154` (`alertDecision`), with `ALERT_RUN_GAP_MS = 10*60*1000` at `pushContract.js:285`.
- 214 was sent 8 min 29.6 s after 213 (00:13:30.778Z → 00:22:00.427Z, SFE d3 JSON). Event 1811 had already been accepted for the iPhone at 00:13:37.435Z.
- So 214 was a quiet update: `s:"0"`, `interruption-level: passive`, `apns-priority: 5`, no sound, and `aps.badge` set. That is exactly "badge +1, no banner".
- This holds unless mr.jj read thread 2 between 00:13:37Z and 00:22:00Z. The server can check that in Railway HTTP logs: any `POST /rora/main/messages/threads/2/read` from the iPhone app in that interval.

---

## 1. Items the server needs the iPhone (or both phones) for

### 1.1 SF §9, "Phone retests after the deploy"

**9.1 — D3-b, iPhone half**
- **What:**
  - "wait at least 10 minutes with no iPhone push; then send to mr.jj with the A16 signed out; expect the iPhone notified (accepted first time)" (SF §9.1);
  - the deploy plan's wording is "an iPhone push after more than 2 minutes idle accepted first time (the D3-b redo)" (SF §7.3).
- **Accounts:**
  - the iPhone as mr.jj (30);
  - the A16 signed out of 30;
  - the sender is the website as iamnaym0ri (28) (SF §2.4; R3SE `d3-same-account-window.md`).
- **Preconditions:**
  - at least 10 minutes with no iPhone push;
  - the conversation is closed on the iPhone, because an open thread suppresses the notification (window plan, "Roles");
  - no other DM to mr.jj during the window;
  - start and end recorded in UTC with a minute's margin (window plan, step 7).
- **The server correlates:**
  - the delivery row reaching `accepted` on attempt 1;
  - no `apns_timeout`, and no dispatcher log line "APNs request timed out; its connection is retired" (`apnsAdapter.js:234`);
  - then the NSE's display and avatar lookups about 2 s later. In Railway logs the client class is `iphone-extension`, and the timing is matched by hand because the logs carry no query strings (SF §2; SFE window JSON).
- **Scope:**
  - **as written, cross-phone and Android-controlled**: the A16 must be signed out, and the iPhone switches account;
  - after COORD, only the APNs-after-idle check remains. That needs the iPhone plus one message from another account, for example the A16 as 30 sending to the iPhone as 28, after ≥10 minutes idle (≥2 minutes exercises the idle-close path). Re-scoping it this way is my inference; it is the coordinator's call.
- **Status:** NOT RUN.

**9.2 — Account replacement after a mere session end** (the procedure is in SF §3.6)
- **Steps:**
  1. The server ends the A16's mr.jj session row only. This is not a logout.
  2. The A16 shows signed-out, and its binding check says `active`.
  3. The A16 signs in as iamnaym0ri. The registration answers **201** (it answered 409 before), with protocol 2.
  4. The website messages mr.jj. **Nothing appears on the A16**, and the iPhone is untouched.
  5. Restore.
- **Owner approval is needed:** the server performs a production write that ends one session row (SF §9.2).
- **The server correlates:**
  - installation `65115cdb` moving to account 28: revision bump, `session_ref` set to the new session;
  - the old credential answering `credential_revoked`;
  - any queued mr.jj delivery suppressed as `account_changed`;
  - no delivery to `65115cdb` for the website message;
  - the iPhone's row `b4a82301` unchanged (SF §3.2).
- **Scope:** **cross-phone, Android-controlled.** The iPhone only observes and must stay on 28. During this step the A16 is also on 28.
- **Status:** NOT RUN.

**9.3 — Edit gate** (a `[8B test]` post on account 54, both phones)
- **Expected results (SF §9.3; EG §7):**
  - a caption edit is saved, and the post is hidden from others until the scan (about 1–2 min);
  - a picture replacement behaves the same way;
  - a pin or visibility change causes no hide.
- **Accounts:**
  - the phone making the edit is signed in as author `rora` (54). EG §7 asks for both iOS and Android;
  - a second account (28 or 30) acts as the viewer;
  - for the moderator part, a moderator the owner designates (SF §7.3);
  - "Accounts 50 and 64 are barred, so … 'adult viewer' check uses the owner's own website session" (SF §7.3);
  - 78 appears only as the server-side minor viewer (MOD §6).
- **Preconditions:**
  - the server first creates a released `[8B test]` picture post on 54: caption `[8B test] edit gate <UTC time>`, one harmless image, through the existing flow (EG §6.2);
  - **do not test refused or review-required text live** (EG §6, last paragraph);
  - do not act on the held item in the moderation queue (EG §6.6);
  - the moderator checks run "outside the phones' reserved window" (MOD §6);
  - clean-up: delete the post(s) (EG §6.7; MOD §6).
- **What the iPhone will show:**
  - today's client says it saved: "Changes saved." for Reader, and no "in review" UI anywhere (EG §5, §7);
  - during the hold, the author's own image bytes are refused too, so the author sees the post as under review without its picture until release (EG §8, R8);
  - a second account does not see the post until release, and then does.
- **The server correlates** (EG §6.3–6.6):
  - the API answers 200 with `review:{status:"in_review",reason:"uncertain_result"}`;
  - `moderation_subject_state` is `soft_hidden/pending_review`;
  - `metadata.editHeldAt` is set, and `metadata.publicationGate.checks.sourceRevision` is new;
  - one `moderation_media_jobs` row is pending. A picture replacement adds a job row for the new URL;
  - anonymous read and bytes answer 404;
  - within 1–2 min the state is `visible/clean`, there is one new `cleared` scanner event, and the anonymous read answers 200;
  - a re-save without changes has no `review` field, stays `visible`, and adds no job;
  - no 5xx and no "Edit refused by the publication gate" log lines.
- **Scope:** **cross-phone** (both phones).
  - Signing the iPhone into 54 is an account replacement on that phone.
  - 54 is outside the v2 cohort (28,30) and has push off (R3S §3.4). So expect protocol 1 and a cleared credential while signed in as 54, and a new tag when returning to 28 (inference).
  - The Reader composer is retested only if a Reader test Verse exists. `/rora/upload` needs no retest (EG §7).
- **Status:** NOT RUN. The lead's own live checks (EG §6, MOD §6) are also still owed (SF §7).

**9.4 — Messages regression** (SF §9.4; MSG §10)
- **Checks:**
  - two quick incoming messages each appear once, and unread clears;
  - an edit and then a delete show without reopening;
  - a Look Into message appears;
  - with the stream down and back up (airplane mode on and off inside the conversation), the message appears.
- **Accounts:**
  - the 28↔30 DM (thread 2 in every window), with each phone acting as the other's peer;
  - a Look Into (Verse DM) conversation between them. Its existence is not established in the sources.
- **Known and unchanged** (MSG §10):
  - "Load older" disappears after the first since load;
  - a lost send's answer still shows a duplicate for about 1.5–2.2 s.
- **The server correlates:**
  - message ids and `created_at` in commit order;
  - read marks and suppressions.
  - Railway logs carry no query strings (SF §2), so since loads versus full loads must be recorded on the phone.
- **Scope:** **cross-phone.** The A16 is the iPhone's sender, unless the owner sends by hand.
- **Status:** NOT RUN.

**9.5 — Sign-out scope** (SF §9.5)
- **Checks:**
  - a logout on one phone detaches only that phone;
  - "end this session" from the website stops that phone only.
- **Accounts:** the iPhone as 28, plus the owner's website session as 28.
- **The server correlates:**
  - `detached_reason` = `logout` or `session_revoked` on `b4a82301` only, with a revision bump;
  - later deliveries suppressed as `binding_superseded`;
  - late display and binding requests answering 401 `credential_revoked`.
  - This is the pattern of SFE `production/live-followup-checks.jsonl` on account 78.
- **Caution:** never use "Sign out other devices" inside a window. It detaches every installation of that account (R3SE `operator-note-revoked-sessions.md`; R3S §5.4).
- **Scope:** **can be done iPhone-only**, with the website as 28. The A16's logout half already passed in D3 attempt 4 (AND §6.6).
- **Status:** NOT RUN on the iPhone. IOS tri-track §3.2 notes this doubles as the iPhone's real `revoked` binding test.

### 1.2 Other asks that involve the phones

- **The CON §10 v2 matrix on both phones.** See §3 below. It is also asked for in R3S §8.2 and AND §6.7.3.
- **Commit C** is proposed by Android and acknowledged by the iMac. The server then builds the signed version-4 APK and AAB (R3S §8.3, §6; AND §7).
- **Correlation requests still open:**
  - Android's G8 (event 1799) message id (AND §8.6). SF §2.1 gives delivery 80 / event 1799, accepted at 20:46:52.460Z, display 200 at 2.3 s and avatar 200 at 3.6 s, but **no message id**;
  - the iPhone recorder pushes are answered by COORD (events 1814–1816).

### 1.3 Still open (SF §7–§11)

**§7, "Still owed (owner and phones)":**
- the iPhone D3-b redo (§9.1);
- the §3.6 replacement retest, which needs owner approval to end one session row;
- the edit-gate and moderator checks on `[8B test]` content of 54, with a moderator the owner designates.

**§8, shared-client work before C** (Android owns the shared code):

| Item | Urgency |
|---|---|
| Show "Your edit is in review" on `review.status="in_review"`; handle 422 `content_refused` on edit | Recommended for C. Today the app says "Changes saved" and does not crash. |
| Lost-send duplicate: check the send's operation as soon as a load shows your own new message | Recommended for C |
| "Load older" after a since load: merge only `nextSince` | Recommended for C |
| Read-echo protocol (`ring`/`echo`) | Optional. Without it, the extra reread stays, and that is correct. |
| Account replacement | **None needed** |

**§10, remaining risks:**
- **Push:**
  - a 409 when a previous session is orphaned but live (bounded by its 30-day idle expiry);
  - a registration landing in the instant before a sign-out commits relies on the follow-up detach alone;
  - a token rotation together with a replacement relies on the provider retiring the old token.
- **Messages:**
  - the extra reread stays until the echo protocol;
  - the edge case of a deleted newest message plus a clock step.
- **Edit gate:**
  - the portal Clear/Restore race;
  - recipe-metadata text is unscreened;
  - edits made before the deploy are not re-screened.
- **Moderator tools:** the audit dedupe window is per process.

**§11, owner decisions:**
- **Read positions:** remove other participants' read positions from the thread payload? The server recommends it, and it changes a response before C.
- **Echo protocol:** adopt it for C, or keep the extra reread?
- **Portal approval race:** accept the follow-up now, or later?
- **Recipe-metadata text:** screen it (Reader, Atlas, Discovery Loop, Showcase)?
- **Caption-edit hold:** keep it? The default is yes.

**SF §0:** "C and the version-4 build: Not started. C needs the shared-client items of §8."

---

## 2. Server behaviour now live that affects the iPhone

- **Live since:** the API listened at 04:28:35Z and the dispatcher started at 04:29:24Z on Oct 4, on code `235840be`. The four migrations ran 04:14:24–04:14:26Z (SF §7).
- **No app files changed.** The follow-up changed no `rora-frontend` file: `git diff 1410cd82 235840be -- rora-frontend` lists 0 files. 151 files changed in total: backend, the `shared/legal` bindings, the admin portal, tests and docs.
- **Neither phone branch has merged it.** Both `origin/android/...` and `origin/ios/...` lack `235840be` (checked with `git merge-base --is-ancestor`). C must carry it, including the legal bindings.

### 2.1 Sign-out, session end and revocation: what the iPhone receives

| Event | Server action | App/API answer | Push registration | Binding and display routes (native, NSE) | Client rule (CON §7–§8) |
|---|---|---|---|---|---|
| **Explicit logout**: `POST /rora/main/logout` | Deletes the session row and revokes this session's binding **in the same database transaction** (SF §3.5.3), then runs a follow-up detach that it awaits (bounded). Reason `logout`. Closes that session's realtime streams; in round 3 the stream closed about 116 ms before the answer (R3S §5.1). Queued deliveries are suppressed as `binding_superseded` (CON §8). | **200** `{message:"Successfully logged out :)"}` (`mainController.js:945`). If the delete fails twice: **503** `{code:"logout_incomplete", retryable:true, message:"Signing out didn't finish. Please try again."}` with `Retry-After: 2`, and nothing is detached (`:917`) | The old cookie gets **401** (live check 04:31:35.375Z) | **401** `{"code":"credential_revoked"}` | `logout` → `clearNotificationState()` |
| **Website "End this session"**: `DELETE /rora/main/account/sessions/:sessionId` (`mainController.js:774`); the id is the stored row key | The same transactional revoke, plus a follow-up detach of the installation whose `session_ref` matches. Reason **`session_revoked`** (`accountSecurityService.js:107,117`). Live check 04:31:38.902Z: only that phone was detached. | The website gets **200** `{message:"Session ended.", revoked:1}` (`:121`), **400** `cannot_revoke_current` (`:99`), **404** `session_not_found` (`:110`), or 500. The iPhone's next API call gets **401** `{message:"Unauthorized", code:"unauthorized"}` (`requireAuth.js:72`). | 401 | 401 `credential_revoked` | `session_ended` → `checkBinding()` → `revoked` → clear |
| **Sign out other devices** (`POST /rora/main/account/sessions/revoke-others`); password change; password reset; deletion request | Every installation of the account is detached: `sessions_revoked`, `password_changed`, `password_reset`, `deletion_requested` (`accountSecurityService.js:134-139,203-208,339-341`; `accountDeletionService.js:169`) | 401 | 401 | 401 `credential_revoked` | As above. The caller's own phone re-registers at its next foreground. |
| **30 days idle** | The session is destroyed by `sessionTimeout`. The binding stays. | **440** `{message:"Session has expired, please log back in."}` (`middlewares/sessionTimeout.js:43`). No code field. | — | 200 `active` | Do not clear; ask for the binding status |
| **Ordinary lapse** (row expired), revocation, restriction, password change | "Only the 30-day idle timeout answers 440 … everything else arrives as 401", so the status code cannot tell them apart; the binding route is the signal (R3S §4.2) | 401 | — | `active`, or `credential_revoked` if revoked | As CON §8 |
| **Registration racing a sign-out** | The request undoes its own write | — | **401** `{code:"unauthenticated", reason:"session_ended"}`. If the session store cannot be read: **503** `{code:"push_registration_failed"}` (`pushRegistrationService.js:251-253`) | — | — |
| **Restricted or deletion pending** | Dispatch suppressed (`account_restricted`) | 403 with codes such as `account_pending_deletion` (`requireAuth.js`) | — | Display 404; binding 401 `credential_revoked` | `restricted` → clear |

- The display, avatar and binding routes are sessionless (`mainController.js:1325-1327`; CON §4).
- Revocation never runs for a sign-in's session regenerate or for an idle expiry (SF §3.5.3).

### 2.2 Account replacement on one APNs token (SF §3.1–3.3, §3.6; `pushRegistrationService.js:204-215` (comment), `:361-377` (`transferOnce`))

**Before the fix:**
- one live row per provider token;
- the new account's registration answered **409**, and the old account kept the phone: its binding stayed attached, its credential stayed `active`, and its queued pushes stayed sendable (SF §3.1).

**Now:**
- **201.** The same installation moves to the new account with a new revision, a new `attachmentTag` and a new display credential (protocol 2 inside the cohort).
- The **old credential answers `credential_revoked`**.
- The old account's queued pushes are **suppressed as `account_changed`** (`pushDispatchService.js:180`).
- "Both clients handle" this; on iOS, the r5 tag-change clear runs (SF §3.6; CON §7).

**The move happens only when all of these hold:**
- the provider token is this phone's (an installation id is never a credential);
- this request's session is live, checked before and after the write;
- the previous binding names its session (`session_ref`), and that session has ended.

**Other cases:**
- **The holder's session is still live:** **409** `{code:"registration_conflict", reason:"token_in_use", message:"This device is still registered to another signed-in account."}` (`:260`). The `reason` field is the additive change.
- **A binding that names no session** does not move. Production has no such attached row.
- **A stale request from the previous account** after the switch: 401, and the new account keeps the phone.
- **The new account signs out mid-move:** nobody keeps the phone.
- **The same account again after an expiry:** 200, with the same binding and revision. Queued work survives.
- **An ordinary expiry alone:** the binding stays and the credential stays active (r5).
- **Other installations** are untouched.

### 2.3 Unconfirmed bindings and a failed undo (SF §3.4–3.5; `pushDispatchService.js:190`)

- **The problem:** a binding whose undo failed twice used to stay sendable for **90 days**, its attachment expiry.
- **Now:** every write that creates, attaches, moves or re-labels a binding stores it **unconfirmed** (`binding_confirmed_at` NULL). The look after the write confirms it.
- **The dispatcher** answers `{retry, reason:"binding_unconfirmed"}` and never sends to an unconfirmed binding.
- **The sweep** `push_settle_unconfirmed_bindings_v1` runs about once a minute (live check: calls went 9 → 10 at 04:32:47Z). It confirms a binding unconfirmed for more than 120 s whose writing session is live and belongs to the account, and detaches the rest. Result: "zero pushes, detached within about 3 minutes".
- **Documented behaviour:** during that ≤3-minute window the binding route still answers `active` for an unconfirmed re-label, and nothing is pushed meanwhile (SF §3.5).
- **Production at 04:14:26Z:** 4 rows, 2 attached, 0 unconfirmed; the sweep settled nothing (SFE `production/followup-migrations-production-receipt.json`).
- **Keep the two expiries apart:** attachment 90 days, display credential 30 days (SF §3.4).

### 2.4 The APNs stale-connection fix (SF §6; commits `e47aa8c4`, `6731bdce`; live on dispatcher `0e3cbe0b`)

- **Fix:**
  - a request that times out retires its HTTP/2 session, so the retry connects afresh;
  - a session idle for **2 minutes** is closed (`SESSION_IDLE_MS = 2*60_000`, `apnsAdapter.js:80`);
  - TCP keepalive runs every **30 s** (`:81`);
  - the request timeout stays **10 s** (`:43`).
- **Proof:** a local probe. The old adapter timed out, then timed out again on one connection (20 s). The fix timed out, then the retry was accepted on a second connection (0.3 s) (SFE `apns-stale-connection/dead-path-probe.jsonl`). Unit tests: providers 18/18.
- **Production history:**
  - stuck from about 23:59:3xZ (deliveries 90, 91 and 93);
  - restarted with owner approval at 00:07:38Z; delivery 93 (event 1810) was accepted at 00:07:56.460Z;
  - **a second stale spell before the deploy:** iPhone events **1818 and 1819** (account 28, 03:30–03:31Z) timed out six times each and were **lost at 03:43Z**. The owner restarted the dispatcher at 04:12:57Z and then deployed (SF §7).
- **iPhone implication** (CON §5.2; `pushConversation.js:155`):
  - after an uncertain attempt, the retry is sent quiet (`s:"0"`, `own_attempt_uncertain`) with the same `g` and `e`;
  - so a **first-alert sound test is only valid when the server row shows the push accepted on attempt 1**.

### 2.5 The since-cursor fix (SF §4.2; MSG §3, §8, §10)

- **What changed:**
  - migration `TRACK_B_2026-10-03_message_commit_order.sql`, applied 04:14:25.358Z;
  - a BEFORE INSERT trigger stamps `created_at := greatest(stamp, newest in the conversation + 1 µs)` under a per-conversation lock;
  - the query now pages by `(created_at, id)`.
- **What did not change:** the cursor format (`?since=<createdAt>|<id>`), the bare-timestamp path and the response shape. Edits keep `created_at`.
- **Results:** old code 2/9, fixed 9/9.
- **Not changed** (MSG §5):
  - older pages (`before`) still compare `created_at` only;
  - subscription catch-up is since-only, so an edit or delete made between a conversation's opening load and its subscription shows only at the next full reread;
  - a Look Into thread's first load returns the oldest page;
  - "Load older" disappears after any since load. This is a client bug, and the fix is to merge only `nextSince`.

### 2.6 The edit publication gate and the caption-only hold (SF §5.1; EG §3, §5, §8)

**Routes and answers:**
- **`POST /verses/aesthetic/posts/update`** (Aesthetics, Atlas, Discovery Loop):
  - **422** `{ ok:false, error:<safe reason>, code:"content_refused" }`, with nothing written (`verseService.js:14055`);
  - **200** `{ ok:true, postId, post, review?: { status:"in_review", reason } }` (`:14124-14127`). `reason` is one of `awaiting_human_review | uncertain_result | provider_unavailable | unsupported_format` (EG §5; `publicationEditGate.js:176`);
  - other errors remain 400 `{ok:false, error}`.
- **`PATCH /verses/:id/reader/works/:workId`:**
  - **422** `{ ok:false, error, code:"content_refused" }` (`readerRoutes.js:43-50`; `readerRuntimeService.js:1336`);
  - an optional `review` in the 200 body.
- **Legacy `POST /rora/upload`:** 422 `{error, code:"content_refused"}`. No shipped client uses it.
- **Main create** was already gated and is unchanged (`mainContentService.js:212`).

**Hold behaviour:**
- held content is hidden in the same transaction as the write;
- an older approval is kept as `supersededApproval` and no longer covers the edit;
- an edit never releases hidden content;
- pin, cover, visibility re-saves and a Reader title-only edit are not re-screened. Attachments are compared by object identity, so reordering is not a change.
- **No retroactive sweep:** edits made before the deploy are not re-screened (R7).
- **No inbox notice** for a held edit (R8).

**Caption-only hold (owner policy, default keep):**
- a text-only edit of an approved picture post is hidden until the whole post is re-scanned, about 1–2 min (EG §4.4; SF §11);
- the alternative is to re-run only the text checks when the attachment set is unchanged. That would be a small change in `screenPostEdit`.

**Shared-JS callers that ignore `review` and `content_refused`** (Android head `0dc91c97`, grep):
- `verses/aestheticPhone/AestheticPhoneComposer.jsx`;
- `blocks/features/collection-atlas/AtlasComposer.jsx` and `collectionAtlasBlock.jsx`;
- `blocks/features/discovery-loop/DiscoveryLoopComposer.jsx` and `discoveryLoopBlock.jsx`;
- `verseNav.jsx:5123`;
- the Reader's `useReaderRuntime.js:573`, which shows "Changes saved.".
- No file references `in_review` or `content_refused`. This is Android's to fix (SF §8).

### 2.7 Read-echo decision: the extra reread stays (SF §4.1; MSG §2)

- `POST /rora/main/messages/threads/:id/read` still answers `200 {message:"Thread marked as read"}`, with **no `changed`** field (`messagingService.js:1136-1162`).
- **Why:** with `changed`, 3 of 23 interleavings swallowed a peer's edit (CE1–CE3).
- **What the client does:** the installed shared client settles `changed===true` as false, so it rereads after every own read. That is one extra full reread per own read, and it is correct.
- **Cost per incoming message on an open conversation:** today, 2 full rereads plus 1 since load; with the proposed protocol, 1 full reread and 0 since loads.
- **The proposed `ring`/`echo` protocol:**
  - every Main doorbell carries a random `ring`;
  - a read may send `{echo}`, and only that read's own doorbell carries it back. The format is `[A-Za-z0-9_-]{16,64}`;
  - frames stay content-free;
  - if adopted: server first (inert), then the client in a C build. This is an owner decision.

### 2.8 Planned removal of other participants' read positions (SF §4.4, §11; MSG §5.3)

- **Today's payload:** `shapeThreadSummary` (`messagingModel.js:108-140`) returns `participants: [{userId, lastReadAt, joinedAt, role}]` for **every** participant to every participant.
- **Who consumes it** (my grep of `rora-frontend/src` at Android `0dc91c97`, iOS `cd402172` and web `origin/main`):
  - **nobody reads `participants[].lastReadAt`**;
  - **no read-receipt UI** exists;
  - the only other `lastReadAt`/`last_read_at` hits are Verse channel reads (`channelListBlock.jsx`, `chatroomRailBlock.jsx`, `verseNav.jsx`), which are unrelated.
- **The only consumer of `participants`** is `main/components/ShareSheetModal.jsx:57` (line 56 on main): `participantCount: row.participants.length` for group share targets.
- Native iOS, Android code and the NSE do not read thread payloads.
- **Implication (inference):** dropping or nulling others' `lastReadAt` is safe for every client. Removing the participant **entries** would break the share-sheet group count.

### 2.9 Moderator Clear/Restore race (EG §2 F-1, §8 R1; SF §10–§11)

- **The race:** a moderator who opened an older revision and clicks Clear or Restore after an edit has landed approves the edited revision unseen. The edit is re-held, but the portal's action carries no revision.
- **Proposed follow-up:**
  - Clear and Restore accept `expectedUpdatedAt` and answer 409 when the state has moved;
  - this needs a `priv-portal-dist` rebuild and a change to the bound file `privilegeRouter.js`.
- **Status:** an owner decision ("accept the follow-up now, or later?").
- **Phone relevance:** none directly. During 9.3, nobody should act on the held item (EG §6.6).

### 2.10 Recipe metadata text policy (EG §2 F-3, §8 R3–R4; SF §10–§11)

- **Unscreened at create and at edit:** Reader title and excerpt; Atlas title; Discovery Loop caption and title; Showcase title and description.
- **Showcase works never pass the gate.** Their images are moderation-clean Resources that are revalidated per write.
- **Status:** an owner decision ("screen it?").

### 2.11 Other live changes with little iPhone impact

- **Enforced classification writer** (`POST /p/:token/actions/classify`, moderators):
  - readers get the stronger of the author's warning and the enforced value;
  - `mature` is refused to minors and anonymous viewers, and blurred for adults;
  - `prohibited` reaches nobody;
  - author edits cannot lower it (SF §5.2; MOD §2).
  - The client shows the server's age placeholders as "Sensitive content" or "Untitled work" (R3S §3.5.4).
- **Held-media review path** for the admin portal only (SF §5.3).
- **Audit payloads** keep client addresses only as /24 (/48) prefixes (SF §5.4).
- **Legal bindings were re-recorded.** Phones must merge before C.

---

## 3. The contract v2 §10 matrix: open rows and how the server can correlate them

**Timing (CON):**
- **The run gap, and so the re-alert interval, is 10 minutes:**
  - CON §1: "Reading the conversation, or 10 minutes with no new incoming message, ends the run";
  - CON §5.2: a message is "chained while each is less than 10 minutes after the previous one". Proven boundaries: 9 min 59 s stays in the same run (quiet), exactly 10 min starts a new run (alert), and a read means the next message alerts with `n:1`;
  - code: `ALERT_RUN_GAP_MS = 10*60*1000` (`pushContract.js:285`).
- **Other values:**
  - `s:"1"`: `apns-priority 10`, `interruption-level active`, sound `default`;
  - `s:"0"`: priority 5, passive, no sound;
  - `apns-expiration` = now + 4 h; `apns-collapse-id` = `g`;
  - the display credential lasts 30 days, and the rate limit is 60/min per installation;
  - the extension's details and avatar budget is about 25 s; the avatar is capped at 2 MB and 4 s; the binding check is 4 s;
  - registration has a 60 s foreground cooldown (CON §3–§7).

**How the server correlates:**
- `push_deliveries` rows: delivery id, event id, account, installation prefix, revision, state, `terminal_reason`, attempts, created/accepted/terminal times, `outcome_uncertain`;
- `push_installations`: revision, attached/detached, `detached_reason`, `session_ref` set, `binding_confirmed_at`;
- `main_messages`: id, thread, `created_at`;
- Railway HTTP logs: method, path, status and a client class (`iphone-app`, `iphone-extension`, `android`). There are **no query strings**, so `?e=` is not visible and lookups are matched to pushes **by time**: the NSE display call normally comes +1.7–2.6 s and the avatar +2.6–3.8 s after acceptance (SF §2.1; SFE window JSON).
- The `s`/`n`/`b` values are derived from durable rows (`alertDecision`). The server has offered them per window (`phase8b-round2-server-closure-2026-10-03.md` §9, l.360: "per-window delivery rows (`s`, `n`, `b`, superseded or sent, provider result)").
- CON §10: "An APNs/FCM acceptance proves nothing about display; only the phones prove display, privacy presentation, badge and tap."

| CON §10 row | A16 (AND) | iPhone (IOS, cross-reference) | Open? | Server correlation |
|---|---|---|---|---|
| First alert, then quiet updates | Partly: E4/E5 grouped into one notification "count 2"; the enrichment re-post was quiet (§6.1, 7a) | Recorder tier 00:40–00:42Z, events 1814–1816 (COORD): `s:1/n:1/b:3`, then `s:0/n:2/b:4`, then `s:0/n:3/b:5`. The first one did not wake the screen (Focus or Silent unknown), so the **sound needs a retest** | **Open on both** for the clean or C build | `s`, `n`, `b` per delivery; `superseded` rows in bursts; an `iphone-extension` lookup after each accepted push |
| `9+` with the real iOS badge | not run | not run | **Open** | Needs ≥10 unread incoming in one conversation: `n≥10` gives body "You have 9+ new messages" and category `n9plus`; `b` is the real total. Coalescing may collapse a burst into one push. |
| 10-minute re-alert | not run | not run | **Open** | Message `created_at` gaps (≥10:00 alerts, 9:59 stays quiet), `s` per delivery, and no read POST in the gap |
| Read here / read elsewhere | Read here passed (A2 step 3) | Read here passed at 03:07:10Z (IOS ios-r3 §11). Read elsewhere: not run | **Read elsewhere open** (both) | `POST /threads/:id/read` by client class (website vs app); the next delivery is suppressed `message_read`/`already_seen`, or alerts with `n:1`. A display answer of `unread:0` is server-computable. |
| Locked vs unlocked | Previews on and off passed (A2 L) | Lock screen seen on the recorder with the hidden-preview placeholder; the unlocked communication notification was not formally run | **iPhone partly open** | Phone-only. The server sees only display 200 and avatar 200/204. |
| Badge: iPhone icon / Android number | `setNumber` 1 and 2 observed | Icon 3→4→5 (recorder); read here 5→2 | Clean-build rerun | `b` per delivery, plus `GET /push/badge` (`iphone-app`) answers |
| Generic fallback (airplane mode during delivery) | not run | "cannot cut only the details request; fixture-covered" (IOS tri-track §3.2) | **Open: needs a coordinator disposition** | An accepted delivery with no `iphone-extension` lookup, or a failed lookup, means generic content |
| Logout: no pushes, credential cleared, badge 0 | **Passed** (D3 attempt 4) | not run (overlaps 9.5) | **iPhone open** | `detached_reason` `logout`, revision bump, then `binding_superseded`; late requests answer 401 `credential_revoked` |
| Account switch | Pending 9.2 | Switches 28→30→28 happened during D3, but not as a measured row | **Open** | Registration 201 move; old-account suppressions `account_changed`; old credential 401 |
| Cold tap and warm tap | **Passed** (steps 4 and 5; C2 frame by frame) | Not run on v2 (IOS tri-track §3.2) | **iPhone open** | `POST /push/resolve` (client class) after the accepted delivery, carrying event `e` |
| Open-thread suppression | **Passed** (step 1) | Not run on v2 | **iPhone open** | Accepted with nothing shown, or suppressed `message_read` when the read lands first. Window A example: "none: chat open (read 0.4 s before)". |
| A group with two senders | not run | not run: "no third adult test account" | **Blocked: needs a coordinator or owner decision** (see §4) | Group deliveries; the avatar always answers 204 for groups (CON §4); group wording uses the title and "N new messages" |
| (D3 same account) | Passed on the A16 | **Passed** (COORD) | Closed | Delivery and installation rows (SFE d3 JSON) |

AND §6.7.3 states the whole "live v2 matrix (contract §10) on both phones" as still to do before C. IOS tri-track §3.2 lists the iPhone rows above as NOT RUN.

---

## 4. Fixture tooling, how sends were done, credential rules and accounts

### 4.1 Server-side scripts

These run on the server (WSL) host as `node --env-file=<backend .env> …`.

- **`SFE/deploy-scripts/live-followup-checks.mjs`:**
  - runs on **account 78 only**;
  - mints sessions with `backend-logic/scripts/intelligence/e2eSession.mjs` (`mintSession({userId, connectionString: DATABASE_URL, secret: SESSION_SECRET, ttlMs: 15 min})`, then `dropSession`);
  - registers synthetic Android installations with random `p8fprobe:` tokens and leaves them DETACHED;
  - reads the database only in `begin transaction read only` followed by rollback;
  - prints statuses, booleans and counts only.
- **`SFE/deploy-scripts/applyFollowupMigrations.mjs`:** refuses unless the production catalog fingerprint equals the rehearsal's starting point.
- **`R3SE/d3-same-account-window.md`:** the window runbook.
- **`docs/reports/phase8b-round2-server-closure-2026-10-03-evidence/d3-same-account-correlate.mjs --from= --to=`:**
  - read-only, with 5 assertions;
  - prints 8-character prefixes;
  - never selects token columns or message bodies;
  - its installation query only covers user 30 or rows detached inside the window, which is probably why the iPhone row was missing from the D3 JSON (inference: the iPhone was back on 28 by the time of the query).
- **`R3SE/s2-live-cached-denial/live-cached-denial-proof-r3.mjs --user=54 --dry-run|--execute [--allow-fanout]`:**
  - creates **one `[8B test]` public Main image post** through a minted session;
  - refuses unless the user is 28, 30 or 54, adult and public, and never 78;
  - its clean-up deletes the post, the fence rows and the object;
  - side effect: namespace-wide `/media/` purges, which make the phones' cached images refill.
- **Also present:** `R3SE/live-r3-checks.mjs` and `live-ban-deploy-checks.mjs` (account 78), and `R3SE/s3-activation.py apply|rollback` (the cohort variable, owner-approved).
- **A precedent for API sends:**
  - `docs/reports/mobile-phase-08b-server-continuation-2026-10-02-evidence/scripts/liveD4Journey.mjs` minted sessions for 50 (reader, headless Chromium) and 64, and **64 sent ONE message through the real API**;
  - 50 and 64 are now barred (SF §7.3), and "the owner no longer has access to mr.test" (`docs/reports/mobile-phase-08b-server-notifications-and-closure-2026-10-02.md` §11, l.372).
  - **No server script exists for controlled DMs between 28 and 30.**
- **Manual runbooks:**
  - EG §6: the lead's edit-gate check on 54;
  - MOD §6: the classification and held-media checks on two `[8B test]` posts on 54, plus the 78 minor-view check. Clean-up: delete both posts and confirm no fence rows remain;
  - MSG §9: runtime checks on 50→64, which would need re-targeting.
- **Read-only monitoring during windows:** sanitized push rows, Railway HTTP logs and a once-a-minute monitor (SF §2).

### 4.2 Phone-side scripts (Android laptop)

All are under `ANDE/scripts/`:
- `owner-window-r3v2.mjs` and `owner-window-r3v2b.mjs` (window A);
- `owner-window-r3a2.mjs`, generated by `make-owner-window-a2.cjs`;
- `cold-tap-c2.mjs` (`make-cold-tap-c2.cjs`);
- `d3-window.mjs`;
- `flash-check.mjs`, `back-check.mjs`;
- `v2-adoption-probe.mjs`, `registration-probe.mjs`;
- `notification-fixture-server.mjs`, used for the native suites only and never for real-delivery windows;
- `notif-r5-test.mjs`, `auth-boundary-r5-test.mjs`.

### 4.3 How sends were done in past windows

- **Window A, A2 and C2 (Oct 3, 20:37–21:35Z):**
  - the **A16 drove**: adb plus the Chrome DevTools Protocol on the WebView, typing `[8B test] ok N · <instruction>` cues into the real composer of DM thread 2 (`typeAndSend`);
  - a lost response was simulated with `Fetch.failRequest`/`ConnectionReset`;
  - the **owner replied by hand on the iPhone** (iamnaym0ri): E1–E8, then H4–H7;
  - **the iMac sent nothing** (AND §6, §6.4).
- **D3 (window B):** the **owner sent from the website as iamnaym0ri (28)**: D3-a, D3-b and one extra. The A16 sent nothing in D3 (AND §6.6, §9).
- **Recorder run (00:40Z):** the owner sent three messages from the A16 (IOS ios-r3 §11).
- **The server never sends.** Its only window actions were reads plus the owner-approved restart (SF §2).
- **Ledger:**
  - there is **no formal fixture ledger file**. Each report records its footprint inline;
  - AND §9: "12 '[8B test]' cues (8 in window A, 3 in A2, 1 in C2), one copy each; none in D3";
  - thread-2 message ids: E1 184, E2 185, E3 187, E4 190, E5 191, G4 193, G5 195, G6 197, G7 199, H4 203, H5 205, H6 207, H7 209, then D3 213, 214 and 215 (AND §6.1, §6.4; SFE d3 JSON);
  - server fixtures: post 3469 on 54 (created 19:14:16Z and deleted; R3S §3.4); 3 minted sessions and 2 synthetic, detached installations for 78 (live-checks header).

### 4.4 Credential-handling rules

- **Server** (SF §12; R3S §10; MOD §9):
  - never printed or stored: tokens, credentials, cookies, JWTs, `.env` values, message or post text, installation ids (row ids or 8-character prefixes only) and session keys;
  - proof credentials stay in their 0600 state file;
  - evidence is scanned for token, JWT, cookie and key patterns before each commit;
  - `SESSION_SECRET` is compared by hash only (CON §2).
- **Contract** (CON §3, §7):
  - the display credential, expiry, paths and tag go **to native only**: on iOS the shared keychain, on Android EncryptedSharedPreferences;
  - `conversationSecret` stays **in JS memory only**;
  - none of these may go into `localStorage`, logs or analytics.
- **Android:**
  - the D3 sign-in password (given by the owner in round 2) is "read from that session's transcript inside this process only … never printed, written or put on a command line", and is omitted from the evidence copy (`d3-window.mjs` header; AND §6.6, §9);
  - notification names are redacted;
  - shade and keyguard frames are read privately and deleted (AND §6.4).
- **Owner accounts 28, 30 and 54:** use "sign out other devices" only between windows (R3SE operator note; R3S §5.4).

### 4.5 Account status

| Account | Status |
|---|---|
| **28** (iamnaym0ri) | The owner; the iPhone (`b4a82301`, iOS); the website sender |
| **30** (mr.jj) | The A16 (`65115cdb`) |
| **54** (`rora`) | "public, adult and owner-controlled, with no mutual friends, push off and no Main posts" (R3S §3.4, as of 19:14Z Oct 3). Designated for `[8B test]` edit-gate and moderator content. |
| **78** (`testing`) | A minor ("declared 16–17", round 2 server report l.79; "declared 17 in 8A", MOD §6). Profile `friends`; a switch to public was refused with 409. **Only** the minor-viewer and synthetic live checks. Never make it adult or public. |
| **50, 64** | Barred (SF §7.3) |

**A third participant for the two-sender group:**
- none is available today;
- group members must be the creator's friends: "Groups can only include available Rora friends" (`messagingService.js:366`); "Group threads require you and at least two friends" (`:656`);
- so 54 could only join after a new friendship, which changes 54's relationship footprint and needs the owner;
- an option is a server-minted 54 session sending through the API, as in the liveD4Journey precedent. That would be owner-approved. This is my inference;
- the A16 already has an empty group (ANDE `messages-open-group-probe.json`, 18:13Z Oct 3), with unknown members;
- IOS tri-track §3.2 and §6.7: "needs a coordinator decision".

---

## 5. Android checkpoint 5 (AND at `0dc91c97`, published 00:40Z Oct 4)

### 5.1 Installed artifact (AND header)

| Field | Value |
|---|---|
| App source | `69939a054353fa7de8c68d240be70d520b6c40bc` |
| APK sha256 | `205b2cbbbdcc1fcf6e9cbc1e5444b341656d87cab28583730be59af489c910e8` |
| Size | 25,024,670 bytes |
| Signer | laptop debug signer `2883ac87…1556` |
| Version | 1.0.0 (2) |
| Installed | 23:38:06Z on Oct 3, data kept |
| Web assets | 159 files, digest `4bd50435…f6b1` |
| Provenance | `build-provenance-r3-noflash.json` |

- **Builds per window:** window A ran on `b56eb442` (APK `00ef5950…`); A2 and C2 on `9cecb964` (APK `4e226695…`); D3 on `69939a05`.
- **Push state:**
  - protocol 2, adopted at 20:12:10.834Z on Oct 3;
  - installation `65115cdb`, account 30;
  - a new attachment tag at each sign-in: `916cd437` → `ef270165` → `0b3b0b28` → `3a97871b`;
  - binding `active` at 00:24:24Z after D3 (AND §6.6, §9).
- **The header is stale in two places:**
  - "Backend live: `1410cd82`" (now `235840be`);
  - "Status: LIVING REPORT, checkpoint 4", although checkpoint 5 is appended.
  - The §3 table still lists E1–E4 as "DEPENDENCY HOLD", but window A has since passed them.
- The branch does **not** contain `235840be`.

### 5.2 Open defects and items

1. **A temporary duplicate bubble after a lost send answer** (AND §6.3, §8.5): for about 2.2 s the cue showed twice (pending and sent). The server never had two copies.
   - Status: **DEFERRED**, the coordinator's call.
   - SF §4.3 and MSG §4 call it client-only. The recommended fix for C is to run the operation check as soon as a load shows an own message, which cuts the duplicate to 39 ms.
   - The server's additive `clientOperationId` was not implemented.
2. **"Load older" disappears after any since load:** a server finding against the shared client (SF §4.4). Recommended for C.
3. **No "edit in review" UI and no 422 handling** (SF §8).
4. **Proposal, not changed** (AND §6.5, §8.7): the stream's first connect does a full reread during the opening load. That means two full loads per cold open and up to about 0.75 s more delay.
5. **Accessibility:**
   - real TalkBack and VoiceOver operability: NOT RUN (AND §5);
   - "Touch long press moves focus into the menu: NOT a fix".
6. **Answered by the server since:**
   - §8.1 `changed` was declined (SF §4.1);
   - §8.2 the since cursor was fixed (SF §4.2);
   - §8.3 replacement was fixed (SF §3). The server also corrected Android's description: there were never two bindings; the old account kept the phone and the new registration got 409 (SF §3.1).
   - §8.6 (the G8 message id) is still unanswered.
7. **Fixed and verified on the A16:**
   - the Back regression `0fa65a78` → `9cecb964`;
   - the "No messages yet." flash (`d6703458`, `69939a05`): 3 of 3 runs before the fix, 0 of 3 after.

### 5.3 What Android says it will do next (AND §0, §6.7, §7)

1. **Server:** the D3 correlation. That is now done, with the correction above.
2. **iMac:** merge this checkpoint's head (`0bfdd776` or later) with `8d23fc8b`, install and re-verify. Then the real-NSE proof and the iPhone half of the v2 matrix, "including the D3-b badge and banner question".
3. The live v2 matrix (CON §10) on both phones, then the platform matrices, then C.
   - C will be "the first commit after them that both sides build, with the iMac's acknowledgement".
   - Android version code **4** is reserved and set through `RORA_APP_BUILD` at build time.

### 5.4 What Android expects from the iMac

- **Merge and install the checkpoint head.** IOS shows it is done: merge `51bbdae0` of `0dc91c97`; `36adbe98` (with `0bfdd776`) installed at 00:30:51Z.
- **The iPhone should show loading, then the messages, never "No messages yet." first.** The opening-conversation fixes change the iPhone because it shares `MessagesSection` (AND §7).
- **C must carry the Back fix.** The iPhone itself is unaffected by it (AND §6.2).
- **Examine "the extra send not raising the badge".** COORD answers it: 215 was lost.
- **Run the iPhone half of the v2 matrix.**
- **Acknowledge C** when Android proposes it.

---

## 6. Deployed SHAs and /health

**Live code:**
- **`235840be2c72b7d5284076934a9d1fc385adc360`** was pushed to `main` at 04:27:38Z on Oct 4, fast-forward from `1410cd82` (SF §7).
- `main` is now `3b28b1c0`, which adds docs only (the report and live-check evidence; 3 files).

**Services:**

| Service | Railway deployment | Result |
|---|---|---|
| API | **`d01ddc01-4aa5-485e-b0c6-53d8ab58c8f8`** | SUCCESS, listening at 04:28:35Z |
| Push dispatcher | **`0e3cbe0b-25d9-4b7d-b900-dc3cb40603f9`** | SUCCESS, started at 04:29:24Z |
| Website | Vercel production `rora-l8jk4881t` | Ready at about 04:28Z |

**Migrations** (production, 04:14:24–04:14:26Z on Oct 4; SFE `production/followup-migrations-production-receipt.json`):

| Migration | sha256 |
|---|---|
| `push_binding_confirmation` | `8adb1569…a141` |
| `enforced_classification_writer` | `bf7755f0…e1a6` |
| `publication_gate_edits` | `3a1da316…c0bb` |
| `message_commit_order` | `0ccd1088…7878` |

- The preflight equalled the rehearsal baseline, and the result equalled the rehearsed end state.

**Configuration:**
- `RORA_PUSH_V2_COHORT=28,30` on both `rora` and `push dispatcher`;
- APNs development;
- contract r5 `41dc583d…`, sha256 `041eacaa…` (SF §1; R3S §1).

**Previous live versions (rollback chain):**
- `1410cd82`: API `3516256f`, dispatcher `398d59ca` (19:34Z Oct 3);
- before that `5fe27cc3`: API `b86fc47c`, dispatcher `4bfbce91` (19:12Z, the cohort activation);
- before that `68b6bd6f`: API `5d55e7b0`, dispatcher `26ea5663` (18:24Z).
- Dispatcher container restarts on the same deployment: 00:07:38Z and 04:12:57Z on Oct 4.
- Rollback: revert `main` to `1410cd82` first, then run the four rollback files in reverse order (SF §7).

**Last /health observation in the reports:**
- **SF evidence:** 2026-10-04 **04:31:32.070Z**, `status: ok`, `deployedSha 235840be2c72`, with supabase, sessionStore and redis all healthy (SFE `production/live-followup-checks.jsonl`, line 1). SF §7 also records "/health ok on 235840be2c72" when the API came up (04:28:35Z).
- **R3S §1 and §7:** `/health` on `1410cd82` at about 19:34Z Oct 3.
- **AND:** no /health reading of its own.
- **The latest across all published docs** is IOS tri-track §2, "`235840be` live (`/health` 23:19Z)" on Oct 4.
- No /health call was made for this digest.
