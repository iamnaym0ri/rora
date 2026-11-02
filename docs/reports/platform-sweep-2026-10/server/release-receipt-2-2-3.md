# Release 2.2.3 release verification (read-only): CHANGES-REQUIRED (release-findings = 2.2.4)

- **Task:** `server-verify-release`, exec `server-mvzjspy5-wmllh`, PLATFORM-SWEEP r3, 2 Nov 2026 (17:35–18:0xZ).
- **Release:** **R2.2.3 `758c6998ea84b949c58b2170a53b20fbe8b2620d`**, deploy-verified #1809.
- **Inputs:**
  - android-installed #1815: receipt `release223-installed.md` @ `34dc9dd8`, sha256 `57775e76…` (matches);
  - ios-installed #1814: receipt `release223-iphone-receipt.md` @ `f15bd776`, sha256 `0d2cc99c…` (matches).
- **Method (read-only only):**
  - passive `/health`;
  - `railway logs 51080854` (5,000 lines, 16:16Z–17:46Z);
  - source reads at R;
  - **four READ ONLY transactions as the audit role `rora_audit_ro`**: catalog source (`pg_get_functiondef`) plus counts through `sweep_audit.row_count` / `value_counts`. No row read and no value printed.
  - No write, deploy, variable read, portal login, phone action or email.
- **What I reconciled:** the phones' stages, consumers, prescreens, admissions, parents and removal steps since 17:00Z (§3), by counts only. Nothing needed a server write.
- **Evidence:** `evidence/release-2-2-3-release-verify/`:
  - `v4-source.mjs` (the live v4 body is kept locally; its md5 `24efe4de…` is the reviewed one);
  - `reconcile.mjs` / `.txt`, `queue-dates.mjs` / `.txt`, `countable.mjs` / `.txt`;
  - `logs-extract.txt` (request and trace ids omitted), `health.json`;
  - `SHA256SUMS`.

## Verdict: CHANGES-REQUIRED (`release-findings`, bound to R2.2.3)

Two P1s are open on the installed release: **732** (server) and **740** (client transport, iPhone path). The P2 **070** is carried. All three belong in 2.2.4. The store-build gate is **not met**.

## 1. Install receipts bind to R; preservation holds

| | Android (A16, account 30) | iPhone (account 28) |
|---|---|---|
| Source | exact R `758c6998` (5,170 blobs), frontend = `f147a603` | exact R `758c6998`, client `f147a603`, native `35b27392` |
| Artifact | debug APK `1e951293…` (cert `2883ac87…`, the same as the predecessor), installed with `adb install -r`; the pulled APK is identical | ZIP `549a800d…`, one signed Debug build, one in-place install; 154/154 assets |
| Build checks | operations 18/18, freeze 9813/9813, legal 356, `activationAllowed=false` | operations 18/18, freeze 9813/9813, 356 bindings, 0 private-plane findings |
| Preservation | 8 draft rows identical across the install; the 7 originals remain (the empty room-2 envelope was retired by a normal send); session and push hashes unchanged | the 5 original owner rows are byte-identical; 7 of 8 baseline rows unchanged (the 8th was the empty room envelope, consumed by the send); critical push binding unchanged |
| Live `/health` at install | 200, `758c6998` | 200, `758c6998` |

Both receipts bind to R. Neither phone logged out, switched account, cleared data or changed its network.

## 2. Findings (2.2.4)

### 2.1 PS-FUNC-IOS-732 (P1, **server**): still open. Room-only messages are refused by the v4 room branch

- **Reproduced on both phones, on live R2.2.3:**
  - android room message `3d853a86` (stage `5df9b1a3`/0): released 17:16:57Z; its media URL answered 404 at 17:18:29.355Z;
  - iPhone room message `44ddcf1d` (stage `09cfb132`/0): released 17:20:31Z; its media URL answered 404 at 17:20:52.998Z.
  - Both 404s are in the API log (~350 ms each, JSON).
- **The minted URL and the route:**
  - `projectVerseMessageForResponse` → `projectMediaItem` → `mediaUrlForObject` mints `https://<media origin>/media/v1/o/<sealed reference>` (`mediaReference.js:259`).
  - The reference wraps bucket `rora-media` and the staged key `verse/aesthetics/chat/staged-v1/<owner>/<file>` (`composerStagedMedia.js:39`).
- **The authorization path:**
  1. `GET /media/v1/o/:reference` (`mediaRouter.js`) first tries `servePublicObjectFirst` (anonymous). It then falls through to `serveObject` → `resolveMediaDelivery` → `authorizeOwnedMedia` (`ownedMedia.js:23`).
  2. That reads `owned_media_objects` by (bucket, key). The rows exist: 3 objects were created since 17:00Z (2 rooms and 1 post).
  3. It then calls `authorize_owned_media(id, viewer)`, which calls `authorize_owned_media_v4`.
  4. v4's room loop matches the message by its storage key. It then does `LEFT JOIN verse_chat_channels c ON c.id = m.channel_id AND …` and reaches the room and the Verse **only through `c`**.
- **Why migration 28 did not cover it:**
  - Both live sends logged `event="chat_routing" … resolvedRoomId=2 source="room_id" reason="authoritative_target"` (android 17:16:56.1Z, iPhone 17:20:29.9Z). So `target.channel` was null and each message was **stored room-only**: `room_id=2`, `channel_id` NULL (`verseService.js` `sendChatMessage`: `channel_id: resolvedChannelId`). The send path refuses room-only only for custom Channel Hub Verses (`if (!sendIsPredefined && !target.channel)`).
  - For a room-only message, `c` is NULL, so the room, the Verse and `channel_status` are NULL too. `r.channel_status IS DISTINCT FROM 'active'` then RETURNs before any viewer is considered: **everyone is refused, the sender included.**
  - 28 fixed the channel's Verse binding (the persona `verse_id` NULL). That was half of the class.
  - My 2.2.2 diagnosis read the same `chat_routing` line but treated the channel join as the only refusing clause. 28's proof (`roomMediaSeatBinding.pgproof.mjs`) put every predefined room image in "members channel 5", so **no fixture had `channel_id` NULL**. The proof passed against a shape the send path doesn't write for Verse 1 rooms.
- **Who is hit:** every client (web, Android, iOS) and every viewer. It is byte authority on the server. It covers every room-only message image: today Aesthetic Verse 1's rooms, and in source any custom non-Hub room-only send. Messages with a channel, and legacy channel-key messages, are served as 28 proved.
- **Fix direction (server, 2.2.4: migration 30, a guarded live-md5 patch of v4 `24efe4de…`, pre-approved class):**
  - in the room loop, bind the room through `coalesce(c.room_id, m.room_id)` and that room's Verse (`room.verse_id` = the persona's resolved Verse);
  - when `m.channel_id` is set, the channel must exist and be active, exactly as today;
  - when it is NULL, apply the API's **room-only read** rule exactly (`resolveChannelHubChatAuthority`, action `read`, no channel): active Verse membership, plus private-room membership. There is no channel policy or grant;
  - removed, held (sender only), fenced, erased, copyright-restricted and contained content stay refused.
- **Proof:**
  - add room-only fixtures (predefined and custom), proven both ways;
  - add a **class probe of every (room_id, channel_id) shape the send path writes**: legacy key, room-only, channel. Take the shape from the real send code, not a hand-built row;
  - keep the S7 equivalence for channel messages;
  - rollback restores `24efe4de`.
- **Sibling audit:** check every function that joins `verse_chat_channels` on `m.channel_id` for room messages for the same room-only gap.
- **Live proof:** one benign room image renders from the server URL on both phones, then is reversed.

### 2.2 PS-FUNC-IOS-740 (P1, new): the iPhone post stage `2ee830cb`/0 never reached the API

- **Server side (names and counts only):**
  - **No stage row:** `media_upload_stages` created in [17:23:00Z, 17:24:00Z) = 0. Every stage since 17:00Z is accounted for: 4, all `published` — android's room, the iPhone's room, android's post and android's Reader file.
  - **No object** (`owned_media_objects` since 17:23Z: 0), **no prescreen job** (since 17:23Z: 0), **no admission and no post.**
  - **No log line:** from 17:23:00Z to 17:29:30Z the API logged 45 completed POSTs. None is a stage upload: the only 201 is android's Reader file at 17:27:24.9Z (`surface="verse_resource"`). No POST was aborted.
  - A stored stage logs a POST 201 of 1.4–1.7 s, and this phone's room stage did so at 17:20:25.2Z. An upload that reached the API and then hung would have been cut and logged as aborted.
  - **So the request never reached the API.** It stopped on the device or before the origin. That is an inference from logs plus counts, labelled as such.
- **Not server-wide:** android's post stage on the same route (`/verses/aesthetic/posts/uploads/:operationId/:slot`) stored at 17:22:23.9Z, and the iPhone's room stage stored 3 minutes earlier. The failing case is the iPhone's post composer stage. The file was set through an Inspector `File/change` on `NativeFileInput`, not the native picker, so this run does not show whether the native-picker path is affected.
- **Owner role: android** (shared client transport and recovery). The post-stage upload must reach a terminal outcome within a bounded time and leave the user an exit (retry or discard). Its status-first recovery must treat the server's `absent` as proven absent.
  - **imac:** reproduce once with the native picker on the iPhone and capture whether the upload leaves WKWebView. iOS-native work only if that shows a native cause.
  - **server:** none. The stage-status read answers `absent` for `2ee830cb`/0, which is truthful.
- **Cleanup:** no server write is needed. Nothing exists server-side for `2ee830cb`. The iPhone's retained draft can be discarded locally, or resumed when the coordinator schedules the remaining #286/731 proof.

### 2.3 PS-FUNC-API-070 (P2, server): carried open (owner: 2.2.4)

- `media_removal_steps` = **4** (was 3), 0 completed, all 4 retrying; 52 scrub retries since 17:30Z, all `23502`.
- The 4th step is **android's library removal of resource `86be813c`** (17:29:10Z): exactly 1 step was requested since 17:00Z, and `verse_resources` shows 1 created and 1 deleted since 17:00Z. As the receipt predicted, every Reader resource deletion adds one hidden retrying row. Nothing is user-visible.
- The bytes step precedes the scrub. 9 storage fences were updated since 17:00Z, consistent with that step running. The audit role can't count the objects, so the 2.2.4 grant should read `86be813c`'s object count with the other 3.
- **Fix as recorded:** the scrub keeps `storage_access_mode` (or sets it to `'private'`); the pgproof table carries the live NOT NULL.

### 2.4 Android's other observations (limits, not defects)

- **735:** not certified. It cannot be observed through an owner deletion.
- **733 on Android:** partial. No empty-history room was available.
- **Signed-in cross-account denial:** not observed. The unauthenticated refusals were live-verified at deploy.
- **072:** the endpoint answers 200, but the video watch journey was not exercised.

### 2.5 Batched P3s (no release on their own)

- the flaky `protectedTokens.test.mjs:134` damage (test only);
- PS-FUNC-ADMIN-069 (the portal label for a files hold);
- PS-SEC-API-067 (the create response echoes `metadata.moderationGate`);
- the §9.2 notes (`listProfileBoards` counts, the Verse aggregate counts);
- the unmounted `feedService.getPostInteractions`;
- R222-A4 (android: the old room retry seed remains);
- PS-MON-API-061 (request logs carry no route, which made this trace slower);
- docs: my 2.2.2 worker-log `[ERRO]` correction (#1809 §3).

## 3. Live state and reconciliation (counts; `reconcile.txt`)

| Item | Count | Reading |
|---|---|---|
| `/health` (17:52Z) | `758c6998`, **18/19**. `essential.account_deletion` `failed` on its latest run (43/49 ok) | the known **008** wait: 2 requests are `purging` (requests 3 and 4) and are skipped every run (`due 2, skipped 2`). About every 30 minutes the worker logs `essential_cleanup_pending`. Not new in 2.2.3 |
| knownContent | `ready`; 11 scans, success 1, p95 382 ms; holds 0/0; evidence key, store and alert route present | — |
| Re-check | 511 checked since the switch; cycle 1 complete; `essential.media_recheck` 49/49 | ON |
| Withholds / events | 0 / 0 | — |
| Stages since 17:00Z | 4, all `published`; whole table: 83 `published`, 7 `cleaned`, **0 `reserved`/`stored`** | no orphan stage; `2ee830cb` absent |
| Composer stage consumers since 17:00Z | 3 (2 rooms, 1 post) | **one consumer per stage.** The Reader file uses its resource stage |
| Prescreen jobs / screening results since 17:00Z | 3 / 4, all prescreens finished | one provider answer per image (3 pick-time prescreens + the Reader file's admission check), with no second answer at Send/Create. **The prescreen answer was reused** |
| Media admissions since 17:00Z | 3 `released` (2 rooms, the Reader file); whole table 54 released, 1 cancelled | — |
| Subject states since 17:00Z | 4 `visible` / `clean` (post 3506, work 3507, 2 rooms; their subjects are deleted) | inert bookkeeping, as in 2.2.2 |
| `moderation_media_jobs` since 17:00Z | `done` 4, `skipped` 2 | — |
| Objects since 17:00Z | 3 created, 3 deleted | every test object is gone |
| Parents since 17:00Z | `rora_posts` 0, `verse_chat_messages` 0 remaining; `verse_resources` 1 created, 1 deleted | every test post, message and resource is reversed |
| Queues | `content_reports`: 1 `open` (the 6 Oct report, O-14) and 2 resolved; child-safety cases 2 `closed_no_escalation`; takedown 0; held texts 0; parent links 0; `moderation_subject_state` `pending_review` **120** in the whole table, but 115 of them predate 1 Sep, 0 are from the phones and 1 since 1 Nov | historic queue, no new hold from this release |

## 4. Register (proposed states; verified only with installed or live proof)

| ID | State |
|---|---|
| **PS-FUNC-IOS-732** | **open (P1)**, server; §2.1, for 2.2.4 |
| **PS-FUNC-IOS-740** | **open (P1, new)**, android (+ imac reproduction); §2.2 |
| **PS-FUNC-API-070** | **open (P2)**, server, for 2.2.4; 4 steps |
| 069 settle (migration 29) | **verified (live)**, #1809 |
| PS-UX-IOS-733 | **verified on the iPhone** (installed, native keyboard, empty room); Android partial (no empty-history room) |
| 731 / R221-A2 (delete closes focus) | **verified on Android** (installed); iPhone unverified (740 stopped Create) |
| #286 / R222-A1 (the author's post shown at once) | **verified on Android**, with a limit: the immediate image was the local preview; iPhone unverified (740) |
| R222-A2 (Android own-profile viewer) | **verified on Android** (installed) |
| R222-A3 (Reader held work for the author) | **verified on Android** (3507 opens directly, no review notice and no Done step) |
| PS-FUNC-API-072 | **verified (live)** for the endpoint (200 for allowed reads); video journey not exercised |
| PS-SEC-API-071, PS-FUNC-API-734, PS-SEC-API-737 | live unauthenticated refusals verified (#1809); signed-in cross-account not observed: **fixed-unverified** |
| 735, 736 | **fixed-unverified** (source/fixture; not observable live) |
| PS-TEST-API-738, PS-TEST-API-739 | fixed (test-only; CI green on R) |
| CS-6 prescreen reuse (PS-3.26) | live: 3/3 composer images reused their pick-time answer |
| Store-build gate | **not met** (732 and 740 are P1) |

## 5. Open owner items (as last recorded; the coordinator holds the current list)

- **008:** requests 3 and 4 complete through the root review at a grant; the O-16 deletion proof on the owner's disposable account.
- **O-14:** close the 6 Oct report (1 `open` `content_report`).
- **070 bytes:** the 2.2.4 grant reads `86be813c`'s object count with the other 3.
- **036:** the restore proof on another host, under a grant.
- **CS-4 / 909:** NCMEC's interface; PhotoDNA approval.
- **O-6, O-9, O-10, O-17, O-18,** and the legal-timer decision, if still open.
- **Seal:** legal activation (2 Dec), store registration (Round 3) and `prod-pin` → `main`.
- **No user email** was sent or is needed.

## Not done

No code change, no write, no deploy, no variable read, no portal login and no phone action. I did not reproduce the phones' fetches, because that would need their sessions.
