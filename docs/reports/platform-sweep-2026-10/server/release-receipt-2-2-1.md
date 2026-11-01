# Release 2.2.1: release verification receipt (server-verify-release)

- **Task:** `server-verify-release`, exec `server-mvydj8wk-b8x4m`, PLATFORM-SWEEP r3, 1 Nov 2026 (read 22:00–22:10Z).
- **R2.2.1 = `e298456f4e6fdee3d46066e6f6bc922e0e666d42`.** References: release-source #1686 (proposal `release-proposal-2-2-1.md` @ `93ff98f6`); deploy-verified #1689 (`release-2-2-1-deploy-verification.md` @ `0925e290`); grant receipt `d2132d35`.
- **Inputs:** the iPhone install receipt #1692 (docs `e6cd9e2d`) and the Android install receipt #1693 (docs `da7e5d6d`). All 8 supplied artifact hashes match their commits.
- **Evidence:** `evidence/release-2-2-1-final/`:
  - `reconcile.mjs` with its results;
  - `actors.mjs` and `actors2.mjs` with their results;
  - `stages.mjs` with its results;
  - `log-correlation.txt`;
  - `health.json`.
- **Method (read-only):**
  - Passive GETs.
  - `railway logs` for the API `e5fde932` and the worker `8cba9d56`.
  - READ ONLY transactions as the audit role `rora_audit_ro` (`RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`): `sweep_audit.row_count`/`value_counts`, counts per status value or time window only, never ids or values.
  - One unprivileged, read-only `systemctl show` on the data host over the tailnet (the backup service and timer states; no root, no file read).
  - No write, deploy, variable read, portal login or user email.
  - **Phone upload reconciliation:** every upload is accounted for (§3). There was no orphan, so nothing was changed.

## Verdict: RELEASE-VERIFIED (review-pass `release-verified`, bound to R2.2.1)

One new P2 server finding (**PS-FUNC-API-065**, the in-review notice on automatic post checks, §5) and one recorded improvement item (**PS-FUNC-API-066**). Neither blocks the store builds (P2 may ship). Both are for the coordinator's scheduling.

## 1. Both install receipts bind to R2.2.1

| | Android (A16, account 30), #1693 | iPhone (account 28), #1692 |
|---|---|---|
| Artifact | `rora-e298456f-debug.apk` sha256 `9a646683…`, 18,534,953 bytes. The pulled installed APK equals it. Development certificate `2883ac87` (unchanged), one `adb install -r`, 154 assets match, 0 maps | parity ZIP sha256 `13c01515…` reused, with no rebuild (client tree = `9b6e919c` = R2.2.1's `rora-frontend`; native = `35b27392`). 188 App entries exact; strict codesign verifies; one in-place Debug install (Xcode 26.3 / SDK 26.2, iPhone only); 154/154 installed assets match |
| Built from | `verification.json` `release` = `e298456f` (exact-lock `npm ci`; freeze 9813/9813; 2987 modules; 349 bindings, `activationAllowed=false`) | `receipt.json` `release` = `e298456f` |
| Preservation | account 30 and its session preserved; all 5 rows exact after install; the 4 substantive drafts exact (only empty thread 2 bookkeeping changed); push state preserved; both generated files removed | account 28 (`/me` 200); all 6 rows exact after install; only the authorized 722 test draft consumed; the other 5 full rows and push hashes exact; final Feed with no dialog |
| Benign uploads (reversed) | **Main DM 30→28 (thread 2):** pick-time upload `92b0d7e5…` stored before Send; send-staged 201 → message **345**; automated release at 21:46:31Z (server); unsent (DELETE 200), reopened absent. **Private Aesthetic post 3495** (media `0986e0e4…`): create 200 in 1.935 s; DELETE 200; fresh absence | **Private Aesthetic post 3494** (generated 148×148 PNG): create 200 in 1.697 s; in-review notice; released read at 21:40:49Z (device); image rendered; after the owner's "retry cleanup", one native Remove (DELETE 200), canonical 404 and absent from the list |

**Both receipts bind to R2.2.1, and accounts 30 and 28 are preserved.**

## 2. Live state (read 22:01–22:10Z)

| Check | Result |
|---|---|
| `/health` | 200 `ok`, **`deployedSha` = `e298456f`**, **19/19 workers ok**: `essential.media_recheck` 65/65, `essential.held_texts` 65/65, `essential.takedown_alerts` 65/65; `essential.account_deletion` 61/65 (the known copy-review wait) |
| knownContent | **`ready`**; holds `not_ready` 0, `matcher_error` 0; 200 scans, success rate 1, p95 544 ms; no error since start |
| Re-check first pass (PS-U.05) | ON. Cycle 1 started and not completed. **233 of 513** items checked since the 20:05:47Z switch (49 since 21:38Z). **Withholds 0, withhold events 0.** The mode log has 1 entry (the owner's `on`) |
| Held texts (011) | **0** rows (the queue is readable; the worker runs) |
| TAKE IT DOWN (012) | **0** requests |
| Child-safety cases | 2, both `closed_no_escalation` / `not_reported` (pre-sweep, as on release 2); 0 opened since 31 Oct |
| Media admissions | all **44** `released`; none open |
| Deletion requests | 2 `purging` (requests 3 and 4): they wait for the owner's root copy review (008) |
| Content reports | 1 `open` (the 6 Oct report, O-14), 2 `resolved_no_action` (the sweep's) |
| Apple | `/auth/providers`: Google, Discord and **Apple `available: true`** |
| Off-site copy (036) | Live, unprivileged: `rora-recovery.service` `Result=success`, exit 0, 18:49:27–18:50:35Z (the grant's off-site run); `rora-recovery.timer` enabled, next run 2026-11-02 04:17:41Z. Its `offhost.state = copied` (verified by download) and the R2 object are in root-only files, carried from receipt §6 |
| G-0, version floor, web, legal | as deploy-verified #1689 (no change since): direct 403 and Cloudflare 200; `minimumVersion` null; `dpl_3NQNSjGc` with `backups-interim` `4d97ea25`; v2 effective 2026-12-02; `activationAllowed=false` |

## 3. Phone uploads: reconciliation (window from 21:38Z; nothing needed changing)

| Counted since 21:38Z | Value | Meaning |
|---|---|---|
| upload stages | **3, all `published`** | the 3 phone uploads (the DM attachment and the 2 post images); **no orphaned staging** |
| media admissions | 1 `released`, hold reason none | DM 345 (presend reuse) |
| moderation subject states | **3 `visible`/`clean`** (created and updated) | a decision per subject; nothing held or pending |
| media review jobs | `done` 3, `skipped` 1 | nothing pending |
| screening results | **3** | one provider answer per image: **the DM's prescreen answer was reused at Send (no second answer)** |
| prescreen jobs | 1 | the DM's pick-time prescreen (CS6-PRESEND-1) |
| object cleanup | requested 3, **completed 3** | the deleted media's objects are removed (the log shows `media_purge_pending` retries 21:47–21:52Z, then completed) |
| release outbox | 1 created, 1 done | DM 345's release |
| Main DMs | 0 rows | DM 345 is gone (unsent) |
| held texts / Hub receipts / room receipts | 0 / 0 / 0 | |
| **privilege audit log / Verse moderation actions** | **0 / 0** | **no person acted on any of these uploads** |
| moderation events | 3, none overturned | one per subject |

**The phone uploads left no orphan.** The 2 `stored` stages on the platform were created between 00:00 and 00:30Z on 1 Nov (`stages-results.json`). They are post 3493's F2 part stages from the R2.1 grant smoke (2.1 receipt S3, "both `stored`"); the cleaner removes them after 24 h. Not a phone residue.

### R221-A1 (Android) and the iPhone's in-review notice: classified

- **Both posts were automatic publication-gate holds**, released by the machine check with no person involved. 3494: queued for safety review at 21:40:04.9Z; the iPhone read it released at 21:40:49Z. 3495: queued at 21:49:28.5Z, then the worker. Their decision rows are `visible`/`clean`, the jobs are done, and the window has 0 privileged or Verse moderation actions. **Android's `postAutomaticReleaseProved: false` is answered from the server: released automatically.**
- **Why the notice showed:** `createAestheticPost` answers `review: {status: "in_review", reason}` **without `stage` or `admission`** (`verseService.js:14392`; Showcase `showcaseRuntimeService.js:1335` and `profileMainPostsService.js:79` likewise). The edit gate and the post review reader do carry them (`publicationEditGate.js:188`, `publicationReview.js`). The client therefore can't tell an automated check from a person's queue, and shows the human-review notice. This goes against CS-6 item 2 ("no visible scan state", cs6-send .3). It is pre-existing: the iPhone showed it for post 3491 on release 2. It fails safe: the notice is truthful and nothing leaks.
- **Recorded as PS-FUNC-API-065 (P2, server + client).** Server: add `stage: holdStageOf(gateBlock)` and the owner admission view on those three paths (additive). Android: keep `stage`/`admission` through the sanitizer and render an automated hold as a normal post; keep the notice for `human` or absent.

### R221-A2 (Android): stale focus after delete

The deleted post's caption and preview stayed in the focus view until Close. This is client UI (android's territory, P3); the server side is clean (DELETE 200, then 404, object cleaned).

### The iPhone's Post Focus read timeout (722 class)

- From 21:40 to 21:52Z the API answered **no 5xx and completed no request over 5 s**.
- **One GET was aborted by the client after 10,029 ms at 21:44:57.9Z** (req 865). It is the only request in that window that ran over 5 s.
- Its route is not logged (PS-MON-API-061), so it cannot be proven to be the Post Focus read, although the timing fits (the route was set at device 21:44:32.9Z).
- It did not recur on the retry. Recorded under 722 as an observation, with no cause established.

## 4. Register states for the 2.2 IDs

Keys:
- **verified** = live or installed proof (cited);
- **fixed-unverified** = deployed, with the missing proof named;
- **closed by evidence** = no live surface exists, and the disposable-DB or installed evidence settles it.

Server rows are updated in `server/findings.json`. The 7xx/9xx rows and the client rows are proposals for their owners.

| ID | State | Evidence or what is missing |
|---|---|---|
| **PS-SAFE-API-912** (CS-6; coordinator) | **fixed-unverified (most items verified)** | **Item 1, presend:** Main DM **verified installed and live** (A16: pick-time stage, status-first reuse, 1 prescreen and 1 provider answer, release at 21:46:31Z); Hub verified live (grant re-smoke S2 on R2.2.1); Look Into not exercised live. **Item 2:** Main DM **verified** (no scan label; reopened full); **posts: not met** (065). **Item 3** (verdict cache) carried. **Item 4** (forward reuse) carried. **Item 5:** first pass running (PS-U.05) |
| Room retry (cs6-room-retry .4; PS-SEC-API-725) | **verified (live)** | grant smoke S3 on R2.2 (unchanged in 2.2.1): replayed with no new row; committed with the owner projection; 410 with no content after deletion. 22's objects 476/476 (#1689) |
| **PS-FUNC-API-726** / CS6-HUB-RELEASE-RECEIPT | **verified (live)** | grant re-smoke S4 on R2.2.1: committed, then committed_unavailable / message_deleted; never-sent → unknown / unproven_absence; replay 410, nothing written; 25's objects (#1689); iMac pass #1684 |
| **PS-SAFE-API-723** (withhold envelope) | **verified (live)** | complete, empty envelope (re-smoke S5); 0 withholds and 0 events live; 0 `media_withhold_unknown` in the logs; both phones' images served normally through the fence |
| **PS-SAFE-API-724** (blur and forward fence) | fixed-unverified | the served path is live. **Missing:** the withheld negative path. It needs a withheld object, and none exists (creating one needs a match, which is never manufactured). Proposed: close by evidence (fixtures `cs6ObjectFence`, 24's catalog), coordinator's call |
| **PS-SEC-DB-727** (append-only events) | **verified (live catalog)** | the trigger BEFORE UPDATE OR DELETE is enabled; no API role has a privilege (476/476, #1689) |
| **PS-SEC-DB-721** (migration 21 rollback guard) | **closed by evidence** | disposable-DB proof with a negative control (`m21-721-pgproof`); the file sha was checked at the 2.1 P0; rollback-only, never run |
| **PS-SEC-DB-063** | **verified (closed by evidence)** | `rollbackLockFirst` 33/33 on the exact SHA in CI; the six files sha-checked at the 2.2 P0, never run |
| **PS-FUNC-WEB-064** | fixed-unverified | installed on both phones (reviewed bytes `9b6e919c`); the live server returns every state the exits need (S4). **Missing:** a physical unknown or terminal exit, which needs a lost request (no production fault injection). Proposed: close by evidence, coordinator's call |
| **PS-FUNC-IOS-722** (iMac) | fixed-unverified / open facet | **Observed:** successful create, restored draft and reversal (iPhone, 1.697 s); Android successful upload (1.935 s). **Open:** the durable uncertain-outcome and Retry facet (iMac source concern); the 10 s aborted read above |
| **PS-OPS-INFRA-036** | fixed-unverified | the off-site copy is live (§2). **Missing:** the restore proof on another host with the owner's key (`keyRecoveryTested` false) |
| **PS-U.05** (first full pass) | in progress | 233/513 checked; withholds 0; cycle 1 not completed. It closes when the cycle completes, with the result recorded (counts only) |
| LEGAL-SLIP-1 / PS-LEGAL-API-042 (interim) | verified (live) | `backups-interim` on both hosts = catalog (#1689); also seen in the app on both phones (R3C-4 / upcoming notice) |
| **PS-FUNC-API-065 (new, P2)** | open | §3 |
| **PS-FUNC-API-066 (new, P2, improvement)** | deferred | presend / pre-staging for posts and native rooms is not built (owner D.1: ship, recorded) |

## 5. Open items

**For the coordinator to schedule (none blocks the store builds):**
- **065** (server + android): the review stage on post create.
- **R221-A2** (android, P3): stale focus after delete.
- **722**'s uncertain-outcome facet (iMac).
- **064 and 724:** close by evidence, or keep open.
- **066:** post-launch.

**Open owner items:**
1. **Deletion requests 3 and 4:** the root copy review in the portal, then the **O-16** deletion proof on the owner's disposable account (emulator or isolated browser; never accounts 28 or 30).
2. **036 restore proof** on another host with the owner's key (runbook §4).
3. **703 Sign in with Apple end to end:** the storage is live (`apple: true`). The iMac's sign-in and token-revocation test needs the O-16 account.
4. **12 closed testers** (O-17) for the Play closed test.
5. **Reviewer/demo account** (O-18), with the 12-country gate in the reviewer notes.
6. **Store forms** at registration: Data safety, App Privacy labels, age ratings (16-13), availability set to the 12 approved countries (G-2). Mapping in `store-forms.md`.
7. **O-14:** close the 6 Oct report (still 1 `open`).
8. Confirm that the disabled managed-database key printed in the 2.2 grant session is revoked (receipt "Not done"; PS-SEC-REPO-019).
9. **CS-4 / NCMEC:** the reporting interface (909), when NCMEC confirms it.

**Not claimed:** owner acceptance, store submission, recipient-device rendering, and Look Into presend live.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-receipt-2-2-1.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-1-final/
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/findings.json
