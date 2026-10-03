# Phase 8B round 3 — server: remaining proof and device convergence support (2026-10-03)

**Executor:** the server session, on the WSL host.
**Brief:** "Rora Phase 8B, round 3 — Server". The owner's copy is `docs/parking.md` in the original checkout; it stays unmodified and uncommitted.
**Worktree:** `/home/iamnaym0ri/projects/rora-p8b-r3`, branch `server/phase8b-r3-device-support`. The original checkout `/home/iamnaym0ri/projects/rora` was not touched.
**Evidence:** [`phase8b-round3-server-device-support-2026-10-03-evidence/`](phase8b-round3-server-device-support-2026-10-03-evidence/).

This is **not** Phase 8B completion or store readiness.

Statuses used: PASS / FAIL / NOT RUN / DEPENDENCY HOLD / PLATFORM LIMIT.

## 0. First page

**Outcome.**
- S1 was real: production's logout/registration race could re-attach a signed-out phone with a working v2 credential. It is reproduced, fixed, independently reviewed, and deployed.
- S2's byte-authority gaps are closed by a rehearsed migration plus code. Both are live, and no production object changed who can fetch it.
- Both phones' r5 builds are verified against their published source. v2 activation is ready and waits only for the owner to pick the moment, relative to Android's E1–E7 session.
- The live cached-bytes probe, same-account D3 and the signed builds wait on owner windows or on commit C.

| Item | Status | Proof |
|---|---|---|
| S1 logout/registration race | **PASS**: fixed and deployed (`86c7f502` + `0e5a516e`) | Real-stack race proof **19/19** on the fix vs **5/19** on `origin/main`. Independent review: no blocker; its two should-fix findings are folded in. Live on account 78 after the deploy (§2) |
| S2a Byte-authority rows D1–D9 | **PASS**: dispositioned; 4 gap rows and 2 fence-writer gaps closed | Migration `TRACK_B_2026-10-03_media_byte_authority_closure.sql`. Verse read-rule proof **10/10** (all 13 leak cells fail on the old schema). Restore rehearsal 11/11. Production: 0 of 2,235 authorization cells changed (§3) |
| S2b Live denial of already-cached bytes | **NOT RUN**: needs an owner window and approval for the fixture on `rora` (54) | Probe prepared and dry-run; fixture analysis in §3.4 |
| S3 r5 readiness records | **PASS**: both installed builds meet the eligible-client minimum on code review | `r5-readiness/manual-review.md` (§4) |
| S3 v2 activation for 28,30 | **DEPENDENCY HOLD** (timing only) | Cohort holds exactly the two phones. The iMac asks to activate after Android's E1–E7 owner session (§4.4) |
| S4 Live realtime logout | **PASS** | `live-checks-after-deploy.jsonl` (§5.1) |
| S4 Same-account D3 | **DEPENDENCY HOLD**: phone window | Plan and correlation script ready (§5.2) |
| S4 No unrelated progress polls on the new code | **PASS** | 116 phone mutations after the deploy, 0 delivery-status polls (§5.3) |
| S4 Revoked sessions before 07:58Z | **PASS** (note prepared) · member message **NOT SENT** | 0 revocation events in retained logs (§5.4) |
| S5 Signed Android candidate | **DEPENDENCY HOLD**: commit C | Version code **4** reserved; toolchain and signing present (§6) |
| Deploy | **PASS** | API `5d55e7b0`, dispatcher `26ea5663`, 0 5xx (§7) |

**New defects found and fixed this round:**
- logout answered before its detach;
- a raced registration re-attached a signed-out phone and received a working v2 credential;
- a slow logout detached the same phone's new sign-in;
- first registrations after a re-login were never checked against their session;
- a failed session delete still answered "logged out";
- bytes ignored Reader archive, quarantine, persona privacy and predefined audiences;
- two age-fence writer paths could leave an image unfenced.

**Owner decisions needed (§8):**
1. When to activate v2: now, or after E1–E7.
2. A window and approval for the cached-bytes probe on `rora` (54).
3. The broken Verse containment writer (quarantine cannot be applied).
4. Whether a ban should hide existing content.

## 1. Revisions, SHAs and configuration

| | Value |
|---|---|
| `main` at the brief | `2fa5ec78a889b91eea4511b1bc52f5f8caef7742` (docs after the deployed `f41efaf8`) |
| Live before this round | `f41efaf85ab7c414cd220d4b5b36b60b63cdaf1c`: API `451afee7`, dispatcher `f64262ca` |
| `main` now | **`68b6bd6f3a7f88630ce67aac082d7522a98e6cbd`**, pushed 18:23:51Z (fast-forward, no force) |
| Live now | API `rora` deployment `5d55e7b0` (live 18:24:45Z), `push dispatcher` `26ea5663` (running since 18:25:29Z); `/health` `deployedSha` `68b6bd6f…` |
| Migration | `TRACK_B_2026-10-03_media_byte_authority_closure.sql`, sha256 `bd444299…f2136c`, committed 18:23:02Z; rollback file sha256 `240a1061…ce98ec` |
| Environment | **No variable changed.** `RORA_PUSH_V2_COHORT` unset on both services; APNs development |
| Contract | r5 unchanged: `41dc583d89027331ebcd1c4d12a6bac27ebd1791`, sha256 `041eacaa…e761a`. No r6 was needed |
| Legal source bindings | 306, all matching. Re-recorded `roraArch/mainController.js` (twice, same commits as the code) and `verseArch/verseService.js` (`68b6bd6f`). No data collection change |

**Commits** (base `2fa5ec78`):

| Commit | What |
|---|---|
| `86c7f502ac773e5b571518cb19b6e261354b3a5e` | S1: binding writes name their session; a creating write looks at its session afterwards; logout deletes first, then awaits a session-scoped detach |
| `0e5a516e10b4b0c16180bbc98e034eae8085ce95` | S1 review follow-up: re-labels look before and after; a stale request cannot take a newer sign-in's binding; a failed session delete answers 503 |
| `87bd0097b2d9fad4e444b15ba286938187ea4ca4` | S2: the migration and its verbatim rollback |
| `f19e21c150a84dca10ebb55b7c60264cf8e62c82` | S2: the fence follows the stored classification and every bound object |
| `1c06a22398802d2f19300b5155fe37ff4032b1cd` | S2: the Verse read-rule proof asserts the closed cells |
| `b6d904c13a225f634e9d9d32e0fd5eb9a6a5fc3a` | S2: restore rehearsal of apply, rollback and re-apply |
| `40e2e83dcc864f060078695caffe4c9b2938a3da` | Merge of S2 into the round branch |
| `68b6bd6f3a7f88630ce67aac082d7522a98e6cbd` | Legal re-record for `verseService.js` |

## 2. S1 — the logout/registration race

### 2.1 What was wrong (reproduced on `origin/main`)

- Logout fired the push detach without awaiting it and destroyed the session concurrently.
- A registration that had already loaded the session could then:
  - read the row after the detach and take the "unattached → `attachAccount`" branch; or
  - renew a binding nothing yet named.
- The server's protected session store (round 2) stops a session being written back, but it never governed installation writes.

`tests/pushLogoutRegistrationRace.pgproof.mjs` drives the real stack with deterministic barriers:
- **Stack:** PostgreSQL 17, PostgREST v14.12, the protected session store on the same database, express-session, `sessionTimeout`, and the real Main router.
- **Barriers:**
  - a request parked in `requireAuth` after it loaded its session;
  - a PostgREST request or response held in the gateway;
  - a session-store DELETE held, or made to fail;
  - the session store's nth read held.

The same file ran on both sources, and every case asserts final bindings and answers. Results on `origin/main`, **5/19**:

| Case | `origin/main` |
|---|---|
| Registration in flight across a whole logout | **re-attached (201)** with a v2 credential the binding route answered `active` |
| Attach in flight, installation unattached at start | **re-attached (201)**, credential `active` |
| Attach whose write and session look both land before the logout's delete | **attached after logout** |
| "End this session" from another device, registration in flight | **re-attached (201)**, credential `active` |
| First registration of a new session racing that session's logout (E, E′) | **left attached (200)** |
| "End this session" racing a first registration (R) | **left attached (200)** |
| Logout answers only after its detach | **answered 200 while attached** |
| Stale logout vs the same phone's new sign-in | **detached the new sign-in** |
| Read before detach, write after | detached, but answered 200 with a dead tag |
| Account switch | binding correct; stale request answered 500 |
| Failed session delete | answered 200 "logged out"; session survived |
| Label on the row before the look-after | cannot complete (no look after the write) |

All 19 cases pass on the fix; the full records are in `s1-race-proof.json`.

### 2.2 The fix (write-time ordering, not a read-before-write check)

- **Every binding write names its session.** Create, attach, rotate and renew all write `session_ref` (the session store's row key, a one-way digest) in the same statement.
- **A creating or re-labelling write looks at the session store before and after.** This applies to a create, an attach of an unattached row, or a re-label of a binding another session wrote.
  - **Before:** an ended session writes nothing. If the binding is this account's under another label, the phone it came from has signed out, so it is released. The exception is when its label names a session that is still live: then a newer sign-in holds it. The store answers that by row key (`ProtectedSessionStore.hasLiveKey`).
  - **After:** a session gone by then undoes exactly its own write (revision and label scoped) and answers 401 `{code: unauthenticated, reason: session_ended}`. An unreadable store answers 503.
  - The hot path is unchanged: renewing a binding this session already names needs no session read.
- **Logout deletes its session row first**, then runs the session-scoped detach (session field, session-bound cookie, `session_ref`).
  - It awaits the detach, bounded at 4 s, and never fails the sign-out because the detach is slow.
  - A failed delete is retried once. If it still fails, the answer is 503 `logout_incomplete` (retryable) and nothing is detached.
- **Every logout detach is scoped** to the signing-out session's label, or to an unlabelled row. A slow logout cannot take a newer sign-in's binding.
- **A conditional write that matched nothing is decided again** once, from a fresh read. It no longer answers 200 with a stale tag.
- **A token still live on another account's binding answers 409.** It used to be a 500, which may also explain the unexplained 2026-10-02 23:56:25Z registration 500.

**Why it holds.** The registration writes, then reads the session; the logout deletes the session, then reads the bindings. Both stores are the same PostgreSQL primary, so at least one of them sees the other.
- The revocation routes (end session, revoke others, password change and reset) already deleted before detaching.
- Ordinary session expiry still detaches nothing (r5 retained enrollment).
- v1 and v2 answers are unchanged except in the race outcomes above.

### 2.3 Independent review

A separate reviewer took `86c7f502` adversarially. It found no blocker, and five extra cases that the follow-up now covers:
1. **(regression, case F):** a stale renewal could re-label the next sign-in's binding to its dead session, so that session's logout missed it. Fixed by the look-before.
2. **(pre-existing, cases E/E′/R):** first registrations after a re-login were never checked. Fixed by the before/after looks on re-labels.
3. **Nits fixed:** a failed session delete answered 200; the missing-column fallback tripped on any 42703.
4. **Noted, not fixed:** if both attempts to undo a write fail, the binding lasts until attachment expiry (90 days), logged at error level.

### 2.4 Tests

| Suite | Result |
|---|---|
| `pushLogoutRegistrationRace.pgproof.mjs` | 19/19 (base 5/19) |
| `npm run test:push` | 144/144 (13 new registration cases) |
| `test:push:v2-stack` | 16/16 |
| `protectedSessionStore.pgproof` | 16/16 |
| `realtimeSessionRevocation` | 12/12 |
| `pushAccountBoundaries` + `sessionlessRoutes` | 8/8 |
| `revokeSessionPushDetach` | 4/4 |

## 3. S2 — media authority

### 3.1 Disposition of D1–D9 (round 2 spec `verse-read-rule-spec.md`)

Classes:
- **(1)** the bytes are deliberately stricter and the consumer handles it;
- **(2)** a legitimate recipe-specific difference;
- **(3)** a leak, or a missing fence or invalidation path.

| Row | Bytes vs metadata | Class | Now |
|---|---|---|---|
| D1 private author | Mutual followers get metadata but no bytes (stricter). Bytes read privacy only for `public` posts and from the wrong place for a self-Verse persona (wider) | 1 + **3** | Privacy is read where the product stores it, for every tier |
| D2 `private` post: owner reads metadata, bytes author-only | Stricter | 1 | Unchanged (matches "Only me") |
| D3 Reader archive | Bytes stayed public | **3** | Archived work's bytes go to its author only |
| D4 quarantine | Bytes ignored it, and nothing purged the edge | **3** | Availability refuses quarantined Verses; the containment table purges on change |
| D5 availability | Stricter than the Verse runtime | 1 | Unchanged |
| D6 one moderated parent denies the object | Stricter | 1 | Unchanged (only the owner's own posts count) |
| D7 age via fence rows | Agree, except two writer gaps | 1 + **3** | Atlas/Discovery Loop updates fence from the stored mark; `/media/owned/<id>`, key fields and `metadata.media`/`attachments` are fenced |
| D8 `visible` + `pending_review` | Unreachable (every writer pairs it with a hidden state) | 2 | A defensive deny was added |
| D9 predefined `followers`/`verse_only` | Bytes went to every predefined member | **3** | Author only, as Main and the Verse product serve it |

**Consumer on denial.** The web replaces a refused image with an "Image unavailable" placeholder. A refused video has no designed state on the web; it shows an empty box. The native app has a "Video could not play" panel. This is noted for the device owners and was not changed.

### 3.2 The closure

- **Migration** (functions and one trigger; no table, column or grant changes on existing tables):
  - `media_verse_is_available_v1` (called only by the five media authority functions) refuses `quarantined`;
  - `authorize_owned_media_v4`'s `rora_posts` branch handles archive, author privacy, predefined tiers and `pending_review`, and every other branch is unchanged;
  - `verse_platform_containment` gets the authority trigger (INSERT counts);
  - readiness covers 33 tables;
  - the new helper `media_jsonb_truthy_v1` is EXECUTE for `service_role` only.
- **Code:** `mediaRestrictions.js` (`objectsForPost` plus `/media/owned/<id>` resolution) and the `verseService.js` update path.
- **Proof:**
  - `verseReadRule.pgproof.mjs` passes 10/10 on the post-migration schema (270 read cells, the route matrix and the bytes cells). Pre-migration it is 7/10, and all 13 leak cells fail.
  - `r3MediaAuthorityClosure.restore.mjs` passes 11/11 on a fresh current-schema clone: production md5s before; apply twice; catalog; PostgREST as `service_role`; behaviour (archive, quarantine incl. resources and lift, private author, predefined, D8, four controls); containment INSERT/UPDATE/DELETE purge; rollback restores production's md5s and 32 tables; re-apply.
  - vitest `mediaFenceCoverage`, `mediaRestrictionStrongest`, `versePostReadRule`: 21/21.
  - `test:containment` 13/14 (the known baseline gate-order check, unchanged).

### 3.3 Production apply (S2 migration)

- **Recovery point:** `media-closure-production-backup.json` holds the four live definitions, md5-equal to the rollback file. There was no containment trigger and no helper.
- **Preflight:** primary, no long transactions, queue idle at generation 2575, readiness true.
- **Applied** 18:23:02Z in one transaction, 187 ms. The file refuses to commit unless media readiness holds.
- **After:**
  - md5s as rehearsed; trigger enabled; helper grants `service_role` only;
  - readiness true, missing `[]`;
  - PostgREST as `service_role`: ready, and a public control object is still served.
- **Behaviour:** `authorize_owned_media_v4` over all **447** live objects × {anonymous, 28, 30, 54, 78}: **0 of 2,235 cells changed** (anonymous 132 allowed before and after). Production counts for every changed state were 0 (`s2-authority-review/production-counts.json`).

### 3.4 Live denial of already-cached bytes: NOT RUN (owner)

The round 2 probe needed account 78 public, which the minor-profile protection correctly refuses. The prepared round 3 probe runs three classes:
1. a fence row;
2. the fixture post's own visibility flip (there is no post-edit route; account privacy does not gate post images);
3. removal.

For each class it checks:
- that the edge was actually serving the fixture bytes (HIT) beforehand;
- URL variants (Origin and no Origin: Cloudflare keys by Origin; `?v=`; HEAD; Range);
- that the old ETag gets no 304;
- that denials are 404 `no-store`;
- first and second purge timing, with the second at least 60 s later.

**Fixture choice: `rora` (54).**
- It is public, adult and owner-controlled, with no mutual friends, push off and no Main posts, so the post reaches nobody.
- `mr.jj` (30) and `iamnaym0ri` (28) are mutual friends, so a post on either sends a friend-activity doorbell to the other test phone.

**Side effects:**
- an `[8B test]` image post for about 15–20 minutes, held for Vision screening first (use a varied image, not a flat grey square);
- media-wide edge purges, so phones refill images from the origin;
- a possible "queue pending" operator email.

It needs the owner's approval and a window.

### 3.5 Found and not changed (owner/product)

1. **Containment writer.** `verseSupportArch/verseContainmentService.js:49` selects `verses.verse_name`, which does not exist in production, so `apply()` and `preview()` answer 503: Verse quarantine cannot be applied today. The one-line fix selects `slug` as the preview name. It is now safe in either order, because the bytes honour quarantine.
2. **Bans.** A ban or suspension writes `moderation_subject_state(user_profile, removed)` and revokes sessions. No Main reader or byte authority checks `user_profile`: the byte authority's `subject_type='user'` / `'verse'` / `'resource'` checks can never match, given the column's CHECK. So a banned author's existing content stays visible. No account is banned in production (count 0). Whether a ban should hide content is a policy decision.
3. **Moderators and quarantine.** Moderators now get 404 on a quarantined Verse's media through the gateway, as they already do for moderated posts. No privileged media route exists.
4. **Other gaps.** Post edits never run the publication gate (create does). Moderator-enforced `contentClassification` has no writer. The client shows the server's age placeholders as "Sensitive content" / "Untitled work".

## 4. S3 — r5 readiness and activation

### 4.1 Records verified

| | Android | iOS |
|---|---|---|
| Record | `8B-R3-ANDROID-R5-READY`, `docs/reports/phase8b-round3-android-convergence-and-device-tests-2026-10-03-evidence/r5-ready.json` (`36597619`) | `8B-R3-IOS-R5-READY`, `…/phase8b-round3-ios-convergence-and-device-tests-2026-10-03-evidence/r5-ready.json` (`080eba18`) |
| Installed build | `2e8545e50f8a38d5760f6be5c3d4591e3bbe90e4`, debug APK sha256 `15b863cb…559bfd`, 17:32:52Z | `9e133280c465f044d506bde97414992471d9c2d6`, development Debug, 18:18:29Z |
| Rule 0 shared JS | PASS (code) | PASS (code; same `src/platform`) |
| `notificationBindingStatus()`, path pinned, revoked clears first, stale guard | PASS (`ConversationNotifications.java` `bindingStatus`) | PASS (`RoraNotifications.swift:84`) |
| Tag-change clear | PASS | PASS (`RoraNotifications.swift:54`) |
| Badge account check | PASS (Android makes no badge call) | PASS (device-tested drop of an answer for account 30) |
| Minimal fallback, post-fetch re-checks | n/a (Android discards) | PASS (`NotificationService.swift:111`, 7 call sites) |
| Categories | n/a | `rora.conversation.n1…n9`, `n9plus` (read back on the phone) |
| Real `active`/`expired`/`revoked`, real v2 delivery | DEPENDENCY HOLD (activation) | DEPENDENCY HOLD (activation) |

The static verifier (`r5-readiness/verify-r5-readiness.mjs`) reported 11 FAIL and 4 REVIEW items at the heads. All of them are false negatives or confirmations: the phones implemented the rules under other names (`createBindingCheck`, `ConversationNotifications.bindingStatus`, `clearEverything`, `RoraNotificationStore.forget`). Each one was reviewed by hand, with file and line (`r5-readiness/manual-review.md`).

### 4.2 Android's 401/440 question

- Only the 30-day idle timeout answers 440.
- An ordinary lapse usually arrives as 401, because the row has already expired. Revocation, deletion, restriction and password changes also arrive as 401.
- So the status code cannot separate them. r5's signal is the binding route, which `2e8545e5` uses.
- No new server signal was added.

### 4.3 Cohort inventory (read-only, about 18:45Z)

| Installation | Account | Platform | Protocol | Revision | Labelled | Last seen |
|---|---|---|---|---|---|---|
| `b4a82301` | 28 | ios | 2 | 13 | yes | 18:42:25Z |
| `65115cdb` | 30 | android | 2 | 13 | yes | 18:41:25Z |
| `8100b7df` | none (detached) | android | 2 | 2 | yes | the server's synthetic live-check row (78) |

No other installation would be enrolled by `28,30`. Re-check immediately before activating.

### 4.4 Activation: ready; timing is the owner's

- All prerequisites are met:
  - installed r5 builds on both phones;
  - the race is closed and live;
  - the cohort is exactly the two phones.
- The iOS record asks to activate **after** Android's E1–E7 owner session, which matches protocol-1 notification texts.
- **Activation steps:**
  1. Set `RORA_PUSH_V2_COHORT=28,30` on `rora` and `push dispatcher` (`s3-activation.py apply`, in the evidence folder); Railway restarts each for about a minute.
  2. Verify revisions and health.
  3. Each phone brings Rora to the foreground once.
  4. Record `protocol: 2` and credential adoption (never the credential).
  5. Correlate the first enrichment's display and avatar requests.
- **Rollback:** unset on both services. A cohort rollback is not an account revocation.

## 5. S4

### 5.1 Live realtime logout (account 78, minted sessions): PASS

- The signed-out session's stream closed about 116 ms before the logout answer.
- Three requests in flight across the sign-out answered 200, but the session row stayed deleted (0 at +2 s and at the end).
- The old cookie gets 401 on `/me`, on a new stream and on a registration.
- The other session's stream stayed open past a heartbeat (1 → 2 frames), and its `/me` answered 200.
- Production runs **one** API replica (`us-west2`), so the cross-instance bus matters only during deploy overlaps. The local proofs cover it; this is not multi-container evidence.

### 5.2 Same-account D3: DEPENDENCY HOLD

The window plan is `d3-same-account-window.md`:
1. Both phones sign in as mr.jj.
2. The website (28) sends D3-a.
3. The A16 alone logs out.
4. The website sends D3-b.
5. Restore both phones.

`d3-same-account-correlate.mjs` (round 2 evidence) reads it afterwards. It should run on the deployed code, which changes logout to delete-then-detach.

### 5.3 Phone support

- **Delivery-status polling:** from 18:24:49Z to 18:38:03Z the phones made 116 mutations (52 realtime subscription updates, 40 heartbeats, 15 registrations, 8 read marks, 1 logout) and **0 delivery-status polls**.
- **Attachments:** 3 × 12 MB has been live since round 2.
- **Reconnect re-registration:** kept, as before.

### 5.4 Sign-outs undone before 07:58Z

- `operator-note-revoked-sessions.md` holds the operator note and a member message for owner review. **Nothing was sent.**
- The retained API logs (2026-10-02 16:11Z onward) hold no revocation events. The query method was validated against a known log line.
- For the owner's accounts, repeat "sign out other devices" only between device test windows.

## 6. S5 — release preparation

- **Android version code `4`** is reserved. Builds b2 and b3 used 2 and 3, set through `RORA_APP_BUILD`.
- **Present on the server:**
  - JDK 21.0.12.1, Android SDK 36 and build-tools 35/36;
  - the upload keystore and signing env (0600);
  - the Firebase client config (0600).
- **Waiting** for commit C, then for the phones to acknowledge C.
- **Unchanged in the release register:**
  - the Play App Signing fingerprint and distribution test;
  - key-backup confirmation;
  - Apple token storage (`TRACK_B_2026-09-22_apple_revocation_token.sql`, unapplied), which still needs its technical and privacy review;
  - the TestFlight/production APNs transition.

## 7. Deploy

Full record: `deployment-receipt.json`.

- **Announced to the owner** about 18:21Z, before both steps.
- **Migration** 18:23:02Z, then the fast-forward push 18:23:51Z.
- **API `5d55e7b0`:** SUCCESS; startup 18:24:44.961Z (protected session store, narrow role, sealed, no legacy reads).
- **Dispatcher `26ea5663`:** SUCCESS; container 18:25:28.8Z, with the old instance stopping at 18:25:37Z.
  - Railway ingested **none** of the new dispatcher's application log lines.
  - The same code logs normally in a local run, with and without `REDIS_URL`.
  - Liveness is proven by `pg_stat_statements`: all four dispatcher RPCs ran +8 in 41 s (18:41:27–18:42:08Z).
  - The first real delivery will also confirm the providers.
- **Workers:** scrapper, verse rec worker and growth daily SUCCESS; `adorable-analysis` and `builder` SKIPPED.
- **Vercel:** Ready; both origins still serve `/assets/index-icbSRWzc.js`.
- **After the deploy:** 18:24:49Z–18:38:03Z, 1,082 requests, **0 5xx**; 0 error log lines on both services.
- **Rollback:**
  - code: redeploy API `451afee7` and dispatcher `f64262ca` (`f41efaf8`), or revert;
  - migration: the rollback file;
  - the two are independent.

## 8. Owner and coordinator actions

1. **v2 activation:** "now" or "after E1–E7". I execute, announce it, and verify.
2. **Cached-bytes probe:** a window, and approval for one `[8B test]` image post on `rora` (54).
3. **Containment writer fix** (§3.5.1): yes or no.
4. **Ban content policy** (§3.5.2).
5. **D3 window:** the phones drive; the server reads afterwards.
6. **Commit C** from Android, acknowledged by the iMac, then I build the signed version-4 APK and AAB.

## 9. Fixed, partial, deferred, mismatches

- **Fixed and deployed:** S1 (all 19 orderings), S2 (bytes plus fence writers).
- **Partial:** S2 live cached-bytes denial (prepared, owner); S3 activation (ready, timing).
- **Deferred:** D3 (phones), S5 builds (commit C), the containment writer and ban policy (owner).
- **Mismatches corrected:**
  - Android asked whether 440 marks revocation. It doesn't, and 401 is ambiguous, so the answer is the binding route.
  - The round 2 bytes proof counted the leak cells as passes ("28/28"); it now asserts them closed.
  - The first version of checkpoint 2 gave a full SHA for `68b6bd6f` that I had not resolved from Git. About a minute later, I replaced it with the real one from `git rev-parse` (`68b6bd6f3a7f88630ce67aac082d7522a98e6cbd`) in the same file in the owner folder. Anyone who read it in that minute should use this value.

## 10. No-secret audit

Searched this report and every evidence file for:
- JWTs, private keys, `connect.sid` values and passwords in connection strings: none.

Other identifiers that appear:
- **Installation ids:** 8-character prefixes only.
- **Account ids:** the owner's and test accounts, plus synthetic ids in disposable databases.
- **Function definitions:** `media-closure-production-backup.json` holds schema SQL only.

The live probes print statuses, timings and booleans only.

## 11. Coordinator block

```
8B-R3-SERVER
date: 2026-10-03 ~18:50Z
main/live: 68b6bd6f3a7f88630ce67aac082d7522a98e6cbd; rora 5d55e7b0 (live 18:24:45Z), push dispatcher 26ea5663 (18:25:29Z; RPC loop proven); 0 5xx
migration: TRACK_B_2026-10-03_media_byte_authority_closure.sql 18:23:02Z; 0/2235 authorization cells changed; rollback rehearsed
S1 race: CLOSED, deployed (86c7f502 + 0e5a516e); real-stack 19/19 (origin/main 5/19); live 78 PASS
S2: bytes D1-D9 dispositioned, gaps closed; live cached-bytes probe NOT RUN (owner: approve rora 54 fixture + window)
S3: ANDROID-R5-READY (2e8545e5) and IOS-R5-READY (9e133280) verified on source; cohort = the two phones; activation READY, timing per owner (iMac: after E1-E7)
S4: realtime logout live PASS; D3 DEPENDENCY HOLD (phone window); 0 unrelated polls on new code
S5: versionCode 4 reserved; waiting for C
env: unchanged; cohort unset; APNs development
owner decisions: activation timing; cached-bytes fixture; containment writer fix; ban content policy
not Phase 8B closure, not store readiness
```
