# Release 2.2.2: release verification receipt (server-verify-release)

- **Task:** `server-verify-release`, exec `server-mvyven9v-rcq0o`, PLATFORM-SWEEP r3, 2 Nov 2026 (read 06:24–06:35Z).
- **R2.2.2 = `a69e98682a25c5ad6f5e21218ba994c8e9228e5b`** (product `67452fb5`: server `85990d77` + client `65c5bb7a`; iOS native `35b27392`). References: release-source #1757 (`release-proposal-2-2-2.md`); grant receipt `c0ec4b4a`; deploy-verified #1760 (`release-2-2-2-deploy-verification.md` @ `76859485`).
- **Inputs:** the Android install receipt #1764 (docs `eaa56652`) and the iPhone install receipt #1763 (docs `f8665b86`).
- **Evidence:** `evidence/release-2-2-2-final/`:
  - `reconcile.mjs` and `awaiting.mjs`, with their results;
  - `fn-read.mjs` with its results (live function names and md5 only);
  - `room-media-732.pgproof.mjs` with `room-media-732-run.txt`;
  - `log-correlation.txt`;
  - `health.json`.
- **Method (read-only):**
  - Passive GETs.
  - `railway logs` for the API `3cd52db2` (R2.2.2) and `e5fde932` (R2.2.1, for a baseline), and for the worker `8cba9d56`.
  - READ ONLY transactions as the audit role `rora_audit_ro`: `sweep_audit` counts per status value or time window, plus `pg_get_functiondef` (catalog). No ids, no row values.
  - A disposable PostgreSQL 17, running the exact live byte authority on synthetic rows.
  - No write, deploy, variable read, portal login or user email. No product code changed.

## Verdict: CHANGES-REQUIRED (`release-findings`, bound to R2.2.2) → release 2.2.3

- **Both install receipts bind to R2.2.2, and accounts 30 and 28 are preserved** (§1). The release is live as deployed (§2).
- **One P1 and three P2s are confirmed on the installed release** (§3):
  - **P1, PS-FUNC-IOS-732 (server):** room images in the predefined Verses are refused to everyone, the sender included. The cause is a pre-existing byte-authority defect, not 066 staging.
  - **P2, new PS-FUNC-API-070 (server):** every Reader resource deletion since the 2.2.2 grant leaves its byte-removal step open forever.
  - **P2, PS-UX-IOS-733 (android):** the iPhone native room composer sits under the keyboard.
  - **P2, R222-A1 and R222-A2 (android, with a server fixture cross-check):** the #286 author-at-once path on Android.
- **The P3s are batched for 2.2.3** (§4).

## 1. Both install receipts bind to R2.2.2

| | Android (A16, account 30), #1764 | iPhone (account 28), #1763 |
|---|---|---|
| Artifact | `rora-a69e9868-debug.apk` sha256 `128471d1…`; the pulled installed APK is identical. Development certificate `2883ac87` (unchanged); 154 assets, 0 maps or forbidden files | Guarded ordinary signed build of the exact R (frontend `65c5bb7a`, native `35b27392`); `receipt.json` `release` = `a69e9868`; strict deep codesign; 154/154 installed assets exact; Xcode 26.3 / SDK 26.2, iPhone only |
| Built from | exact-lock mobile build; 5148/5148 source blobs; freeze 9813/9813; legal guard; operations 18/18 | release tree and 42 native files exact; 352 legal bindings match, `activationAllowed=false` |
| Preservation | account 30 and its session; the 5 original rows and push state preserved; 8 drafts, 0 actions, 0 mutations; 4 Downloads files hash-checked and removed | account 28 (`/me` 200); the 5 original full recovery rows and push hashes unchanged; 3 new inert local rows listed (empty room draft, empty Look Into draft, the deleted room message's recovery metadata); final Feed with no dialog |
| Supplied artifact hashes | 3/3 match their commit (`eaa56652`) | 4/4 match their commit (`f8665b86`) |

**Both receipts bind to R2.2.2. Accounts 30 and 28 are preserved.**

## 2. Live state (read 06:24–06:35Z)

| Check | Result |
|---|---|
| `/health` | 200 `ok`, **`deployedSha` = `a69e9868`**, **19/19 workers ok**. `essential.media_recheck` 60/60, `held_texts` 60/60, `takedown_alerts` 60/60; `account_deletion` 56/60 (the known copy-review wait) |
| knownContent | **`ready`**: Arachnid enabled, PhotoDNA `not_configured`; holds `not_ready` 0, `matcher_error` 0; 22 scans, success rate 1, p95 324 ms; no error |
| Re-check (PS-U.05) | 511 items; **withholds 0, withhold events 0**; mode log 1. Cycle 1 is complete (#1760). The next cycle starts no earlier than `min_cycle_interval` (default 7 days, migration 24 `:87`) after cycle 1's start, so 0 checks since the phones is **by design** |
| Held texts (011) / TAKE IT DOWN (012) | **0 / 0** |
| Child-safety cases | 2, both `closed_no_escalation` / `not_reported` (pre-sweep); 0 opened since 31 Oct |
| Media admissions | **51 `released`, 1 `awaiting_review`** (`screening_unavailable`, admitted 04:29–05:30Z, i.e. the grant smoke window). It is consistent with S6's work 3499 (receipt `c0ec4b4a` S6: admission `awaiting_review`; work released by 27's rule; later deleted). Row identity was not read. Extension of 069 (§4) |
| Upload stages | 79 `published`, 7 `cleaned`; **none `reserved`/`stored`** (nothing stuck at stage) |
| Composer stage consumers (728, migration 26) | 7 in total, all since the grant: **each consumed composer stage has exactly one parent** (the table's primary key is the stage) |
| Release guard (729, migration 27) | live function bodies are as deploy-verified (#1760); 0 `RMS01` outside S6's probe; the phones' Reader work 3502 was released by the rule (worker 06:01:35Z) with no person |
| Media removal steps | **3 open, 0 completed since the grant** (all three are Reader resources; PS-FUNC-API-070, §3.2) |
| Deletion requests / content reports | 2 `purging` (requests 3 and 4: root copy review) / 1 `open` (O-14), 2 `resolved_no_action` |

## 3. Diagnoses (no code change)

### 3.1 PS-FUNC-IOS-732 (P1, server): room images in the predefined Verses are never served

**Live trace (`log-correlation.txt`):**
- iPhone room message `fb50206e`: `chat_routing` userId 28, room 2 (`1:main`) at 05:44:05.4Z; admitted held at 05:44:05.6Z; **released at 05:44:07.89Z** (release effects; worker job 127 `released`).
- Its media GETs answer **404 at 05:44:07.2Z** (before release), and **at 05:44:09.2Z and 05:45:02.28Z (after release)**. The last is the iPhone's 05:45:02.353Z observation.
- Android room message `236decfd` (userId 30, the same room 2): released at 05:56:18.30Z, then **404 at 05:56:18.5Z and 05:56:19.8Z**. Android's "image visible" is most likely the sender's local preview: no 200 can be attributed to the media route, which isn't logged (PS-MON-API-061).
- Look Into (Verse DM branch), same accounts: the iPhone's remote PNG returned 200.

**Trace stage → consume → row → object → URL (source @ R2.2.2):**
- **Stage:** `composerStagedMedia.js:39` (`verse/<type>/chat/staged-v1/<user>`). `uploadToBucket` registers an `owned_media_objects` row (`audience 'owner'`).
- **Consume:** `verseService.js` `sendChatMessage` resolves the stage. It writes `media_url`, `media_storage_bucket` and `media_storage_object_key` with `room_id`/`channel_id`, exactly as the multipart path does (`:11239`).
- **URL:** minted by `projectStorageObject`. The gateway (`mediaRouter.js` → `ownedMedia.js:23`) answers through `authorize_owned_media_v4`. Its live body was read today (md5 `1592aaed…` = fixture + migration 19).
- **Room branch (live lines 100–113):**
  - `LEFT JOIN verse_chat_channels c ON … AND c.verse_id = a.verse_id`, where `a` is the **sender persona**;
  - then `IF … r.channel_status IS DISTINCT FROM 'active' … THEN RETURN`;
  - the viewer passes only with an active `verse_memberships` row (role member/mod/moderator) or as the Verse owner.
- **Predefined Verses** (1–4) seat personas with **`verse_id` NULL**. Every other branch resolves them through `media_resolve_verse_v1(coalesce(a.verse_id::text, a.versetype), …)` or the predefined-seat path; this branch alone does neither. With a NULL `verse_id` the channel join finds nothing, so the branch returns before any viewer is considered.

**Proof (disposable PostgreSQL 17, the exact live `authorize_owned_media_v4`; `room-media-732.pgproof.mjs`): 13/13 cells as expected.**
- A released room image from a predefined-Verse seat persona is refused to the sender and to members. This holds for a staged key and **for a multipart key alike**, so the defect is not staging-specific.
- It stays refused when both users hold active `verse_memberships` rows. **The cause is the join, not membership.**
- The same image is served once the persona carries `verse_id = 1`.
- A seat-only viewer (no `verse_memberships` row) is refused.
- The custom-Verse control (Verse 140) is served to the sender and member and refused to anonymous viewers, as before.

**Live root cause:** both senders passed the API's room authority (`channelHubChatAuthority.js`: `fetchActiveMembership`), so both hold active memberships. The only refusing clause left is the channel join on the seat persona's NULL `verse_id`.

**Scope:**
- **Affected:** every room image in the predefined Verses (today: Aesthetic Verse 1, the reference experience) from seat personas. That covers every client (web, Android, iOS), staged or multipart, and every viewer including the sender.
- **The sender's held view is also lost:** the migration 19 owner view sits in the same branch, after the join.
- **Not affected:** custom Verses (personas carry `verse_id`) and Look Into / Verse DM / Main DM (other branches).
- **It fails closed:** no leak, and nothing is shown to a non-member. The defect is pre-existing (the branch dates from VERSE-B6; 2.2.2 did not change it); 066 only exposed it on the phones.

**Fix direction (server, 2.2.3; a sensitive byte-authority patch, pre-approved migration class):**
- A guarded live-md5 migration of the room branch:
  - bind the channel through the message's own `room_id`/`channel_id` and the room's Verse;
  - check that the sender persona belongs to that Verse with `media_resolve_verse_v1`, as the other branches do;
  - keep the viewer rule exactly the API's room read (active `verse_memberships` row, channel read policy, private-room membership, channel grants);
  - keep the migration 19 owner view.
- Lock-first rollback that restores the md5.
- Both-ways proof:
  - this file's cells flip to served for the sender and the members;
  - anonymous viewers, strangers, non-members, private-room outsiders, the mod-only policy, removed and held states for others, and restricted and fenced objects stay refused;
  - custom Verses are unchanged.
- D-066 read through `service_role`.
- Phone proof: one benign room image renders from the server URL on both phones.

### 3.2 PS-FUNC-API-070 (new, P2, server): Reader resource byte removal never completes

- **Live:** `media_removal_steps` holds **3 open steps and 0 completed since the grant** (all ever-open steps are 2.2.2's).
- `Media cleanup will retry kind="resource" code="media_cleanup_failed"` has run **161 times since 04:54:43Z**: about 16 per 10 minutes, rising to about 24 after Android's Reader deletion around 06:10Z.
  - On R2.2.1 (`e5fde932`, to 04:23Z) the same line appears **0 times**.
  - Every other object cleanup completes (9/9 since the grant).
- **Which deletions:** the grant smoke's Reader file deletions (S11) and Android's Reader resource `46b2756c` (deleted after work 3502).
- **What it does:** the resource rows are soft-deleted (`deleted`, hidden from everyone). The removal task retries without end.
- **Whether the bytes are still stored is not established.** No `Storage deletion remains pending` line appears, so the failure is after or outside the byte delete, but `runMediaRemovalTask` (`mediaInvalidation.js:84-90`) keeps only the code, not the failing step.
- **Cause: not established** (no row reads under the audit role).
- **Candidates:**
  - the state check: `status !== 'deleted'`, or a claim id that is not a resource id;
  - `deleteResourceLinks` against the work's file links;
  - the final row patch on a migration 27 stage-bound row.
- **Fix direction (server):**
  - log the failing step as a code (no values);
  - reproduce on the disposable DB with the real `completeResourceMediaRemoval`, for (a) a discarded Reader stage, (b) a published work's file deleted after the work, and (c) library removal;
  - make removal complete idempotently (bytes already gone → complete), or end in a truthful terminal state;
  - prove both ways;
  - then the 3 open steps drain on their own (no manual production write).
- The account purge relies on removal completing, so this also matters for deletion truthfulness.

### 3.3 Phone findings: owner and severity

| ID | What | Owner | Severity | Notes |
|---|---|---|---|---|
| **PS-FUNC-IOS-732** | released room image 404 | **server** | **P1** | §3.1. The iOS app is not at fault |
| **PS-UX-IOS-733** | iPhone native empty-room composer under the keyboard (controls y 808–852 vs visual viewport 508; outer scroll 0) | **android** (shared client: give the native room composer the keyboard-inset handling the other composers use); the iMac verifies on the iPhone | **P2** | iOS-specific symptom (WKWebView with the native outer-scroll hold), but the fix lives in the shared client. No iOS native work unless android shows the inset can't be read |
| **PS-FUNC-IOS-731** | R221-A2 direct-route case: after a 200 DELETE, `/verse/aesthetics/feed/item?postId=…` keeps the removed image and caption until Close | **android** (shared client) | **P3** (same class as R221-A2: the author's own view only; server state correct, DELETE 200 then 404) | The in-app path is fixed (Android R221-A2 PASS) |
| **R222-A1** | Android: a fresh Only-me post (3501) not in the author's Feed at once; its profile card appears | **android**, plus a server fixture cross-check | **P2** (#286) | Server contract `cs6-send .4/.5 authorRead`: the feed, the profile list and the G1 bytes serve the author's own held post. **No server refusal was logged** at 05:43–05:44Z. 2.2.3: android inserts the created post into the author's feed state; the server proves on fixtures that the feed read returns an author's own held Only-me post |
| **R222-A2** | Android: own profile viewer showed "Image unavailable" for 3501 (later the feed focus rendered it) | **android** (no server 404 at 05:44:14Z; the next 404s are the iPhone's room media and, at 05:45:40Z, a fetch after Android's own DELETE at 05:45:38Z) | **P2** (#286) | The viewer made no failed byte request: a client projection or render path |
| **R222-A3** | Reader: the created work covered by the Command Panel until Close | android | P3 | |
| **R222-A4** | room retry seed kept after a successful room delete (`useRoomFailureRemoval.jsx:104`) | android | P3 | local only, no pending action |

**Unattributed:** a `POST 409` at 05:54:15.48Z, 2 s after the iPhone's Look Into release. The route isn't logged. The iPhone reported one Send and no resend, and no outcome changed.

## 4. Batched P3s for 2.2.3

- **PS-FUNC-ADMIN-069 (server):** show a pure files hold as automated/checking in the owner and moderator views, and label `awaiting_attached_file`. **Extension (this read):** the hold's admission stays `awaiting_review` / `screening_unavailable` after 27's rule released the work (and after the work was deleted). That leaves a stale item in the pending queue. Close the admission when the rule releases or the work is removed.
- **#1754 client P3s** (android), 731, R222-A3 and R222-A4.
- **Receipt residue amendment (docs only):** to the receipt's residue list, add the 2 Reader stages, 2 Reader resource rows and 4 orphan state rows (#1760), plus the stale admission above and the open removal steps (070).
- Carried: PS-MON-API-061 (route-less request logs, which limited this correlation); PS-SEC-API-067.

## 5. Phone uploads reconciled (window from 05:30Z; nothing needed changing)

| Counted since 05:30Z | Value | Meaning |
|---|---|---|
| upload stages | **7, all `published`** | iPhone: post, room, Look Into. Android: post, Look Into, room, Reader. **No orphaned stage** |
| composer stage consumers | **4** | the 2 posts and 2 rooms: **one consumer per stage** (Look Into uses message stages; Reader uses its resource stage) |
| media admissions | **5 `released`**, hold reason none | 2 rooms, 2 Look Into, the Reader file |
| moderation subject states | **7 `visible`/`clean`** | posts 3500, 3501; work 3502; rooms `fb50206e`, `236decfd`; Look Into `d7847118`, `de144e99` |
| media jobs | `done` 7, `skipped` 4 | nothing pending |
| **screening results / prescreen jobs** | **7 / 6** | **one provider answer per image:** the 6 pick-time prescreens (posts, rooms, Look Into) plus the Reader file's admission check. **No second answer at Send/Create, so every prescreen answer was reused** |
| release outbox | 5 created, 5 done | |
| object cleanup | requested 6, **completed 6** | the deleted posts' and messages' objects are removed |
| media removal steps | requested 1, **completed 0** | Android's Reader resource (070) |
| privilege audit log / Verse moderation actions | **0 / 0** | **no person acted on any phone upload** |
| new posts / room / Verse DM / Main DM rows now | 0 / 0 / 0 / 0 | every test post and message is gone (deleted) |

**Look Into presend live (#290), correlated:**
- **Android:** stage `54aa67a1…/0` stored at 05:49:16.6Z (device); Send at 05:49:39.7Z; queued at 05:49:42.09Z; **released at 05:49:42Z** (worker job 129, apply 174 ms; outbox 05:49:43.1Z).
- **iPhone:** stage `fd41b502…/0` stored at 05:53:43.6Z; queued at 05:54:12.28Z; **released at 05:54:13Z** (job 131; outbox 05:54:14.6Z).
- Each released in about 1 s with no provider call at Send (the counts above).

**Release times:**
- Rooms: iPhone `fb50206e` at 05:44:07.9Z; Android `236decfd` at 05:56:18.3Z (about 1 s after Send).
- Reader work file `46b2756c`: 06:01:36.5Z (marker released); work 3502 released by the rule.
- Posts 3500 and 3501: `visible`/`clean` with their jobs done and no person involved. Their exact release instant isn't logged: the posts' gate release has no log line and the route isn't logged.

## 6. Register states (live or installed proof only)

| ID | State | Evidence or what is missing |
|---|---|---|
| **PS-FUNC-API-065** | **verified (installed + live)** | both phones: the composer closed with no review notice, scan label or Done on an automated post hold (iPhone 3500, Android 3501); both released with no person |
| **#286** (owner rule) | fixed-unverified (open facets) | verified on both phones: no scan state anywhere; Look Into and room released with no notice. **Open:** R222-A1 and R222-A2 (Android author-at-once) and R222-A3 (Reader). The iPhone didn't capture the earliest held render |
| **PS-FUNC-API-066** | **verified (live) for staging**; display blocked by 732 | both phones staged at pick, stored before Create/Send, and consumed with no re-upload. Composer consumers 4 for 4 parents; prescreen reused (§5). Room image display is 732 (authority), not staging |
| **Look Into presend (PS-SAFE-API-912 item 1, #290)** | **verified (installed + live, both phones)** | §5 |
| **R221-A2** | **verified (installed, Android in-app path)** | Android: deleting the focused post closes it. The direct-route case is 731 (P3) |
| **PS-FUNC-API-728** | **verified (live)** | grant S3: the race was refused (409 `media_upload_already_used`), 1 consumption row; live: 7 consumers for 7 consumed composer stages, each with one parent |
| **PS-FUNC-API-729** | **verified (live)** | grant S6: `RMS01` refused an early Clear; the rule released with no person; the phones' work 3502 was released by the rule (worker 06:01:35Z) |
| **PS-FUNC-DB-730** | closed by evidence | rollback-only. `readerWorkFileStages.pgproof` 28/28 on disposable postgres (in CI on the exact SHA, P0 10/10); 27's rollback sha was checked at P0 and never run |
| **PS-FUNC-WEB-068** | fixed-unverified | installed on both phones (`65c5bb7a`); fixture-proven; a live frozen-stage recovery needs a lost request (no production fault injection). Proposed: close by evidence, coordinator's call |
| **PS-FUNC-ADMIN-069** | open (P3) | §4, with the extension |
| **PS-FUNC-IOS-732** | open (P1), **root cause server** | §3.1 |
| **PS-FUNC-API-070 (new)** | open (P2) | §3.2 |
| **PS-FUNC-IOS-722** (iMac) | fixed-unverified (iMac's proposal) | successful staged creates on both phones; no forced timeout or replay |
| **PS-U.05** (first full re-check) | **verified (live)** | cycle 1 complete: 511 checked, 0 matches, 0 withholds (#1760; still 0 today) |
| **Store-build gate** | **not met** | 732 (P1) is open. Store builds wait for 2.2.3 |

## 7. Open owner items (unchanged by this read)

1. **Deletion requests 3 and 4:** the root copy review in the portal, then the **O-16** deletion proof on the owner's disposable account (never accounts 28 or 30).
2. **036 restore proof** on another host with the owner's key.
3. **703 Sign in with Apple end to end** (needs the O-16 account).
4. **O-17:** 12 closed testers. **O-18:** the reviewer/demo account (the 12-country gate in the reviewer notes).
5. **Store forms** at registration (Data safety, App Privacy, age ratings, availability set to the 12 countries).
6. **O-14:** close the 6 Oct report (still 1 `open`).
7. Confirm the disabled managed-database key from the 2.2 grant session is revoked (PS-SEC-REPO-019).
8. **CS-4 / NCMEC** reporting interface (909), when NCMEC confirms it.
9. **For 2.2.3 (none new):** the 732 and 070 migrations are in the pre-approved class and are applied only by the owner's 2.2.3 grant session. No user email.

**Not claimed:** owner acceptance, store submission, and recipient-device rendering.


## Correction (2 Nov, `server-fix-release` exec `server-mvyw2q0i-htwhd`)

- **§2 and §4 (069 extension):** the one `awaiting_review` / `screening_unavailable` admission was admitted 04:51:56–04:52:03Z (`evidence/release-2-2-3/stale-admission.mjs` on the 2.2.3 line). That is **grant smoke S5's Reader stage** (discarded at 04:52:02Z), not S6's work 3499. The discard removed the file before it could be screened, and nothing settled the admission. Migration 29 settles it (2.2.3 server-source `73bce26d`).
- **§3.2 (070):** the cause is now established. `verse_resources_content_chk` refuses the deleted-row scrub (23514) on every attempt, and the bytes step before it succeeds. Fixed on source by migration 29.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-receipt-2-2-2.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-2-final/
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/findings.json
