# Release 2: release verification receipt (server-verify-release)

- Task: `server-verify-release`, exec `server-mvwymhf0-l2txu`, PLATFORM-SWEEP r3, 31 Oct 2026.
- R = **`85b10e22ccc7936024b58d116487b95e304f324a`** (release-source #1582; deploy-verified #1585; application receipt `9cf3b145`).
- Inputs: the android install receipt #1589 (docs `b10b4944`) and the iPhone install receipt #1588 (docs `7fd45442`).
- Evidence:
  - `evidence/release-2-final/`: `reconcile.mjs` and results, `dating.mjs` and results, `grants-recount.mjs` and results, `schema-names.mjs`;
  - `evidence/release-2-verify/` (deploy verification).
- **Method: read-only.**
  - Passive GETs.
  - `railway deployment list` and `railway logs`; `vercel inspect`.
  - READ ONLY transactions as the audit role `rora_audit_ro`, with `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`: catalog reads, plus `sweep_audit.row_count`/`value_counts` (counts per status value or time window only, never ids or values).
  - No write, deploy, variable read, portal login or user email. Nothing needed reconciling (§3), so nothing was changed.

## Verdict: RELEASE-VERIFIED (review-pass `release-verified`, bound to R)

## 1. Both install receipts bind to R

| | Android (A16, account 30) | iPhone (account 28) |
|---|---|---|
| Artifact | `rora-85b10e22-debug.apk`, sha256 `8d3d03f77077ba010ac409fd3c755d40b0c7b7d8f25a0d8f4c9ab33732fe757c`, 18,520,833 bytes. The pulled installed APK equals it. Development certificate `2883ac87…` (unchanged). target 36; all 4 native libraries 16 KB-aligned; 154 web assets match the build | app ZIP sha256 `1c7189f43a6145a02d335abd4cb291f18fa1a2d658b003a964374d364c8cee9f` (receipt.json `3d9aecb6…`). Xcode 26.3 / SDK 26.2 signed debug; family [1]; native tree `0342c257` (= R); 42 native files exactly `2f5ea072`; 349 bindings; 154/154 installed assets match R |
| Built from | R (`artifact.json` release = R) | R (`source.release` = R, frontend tree `3bc5ff12` = R's) |
| Preservation | all 5 rows, journal, push storage, session and push cookie exact; CSRF refreshed. No storage clearing | all 5 recovery rows equal, working = durable journal (`241c05b4…`), push hashes unchanged. Final screen Feed |
| Benign upload | one generated PNG (`3d409aa3…`, shapes and text) in DM thread 2 (participants 30 and 28 only). Message 342 / operation `54ed300d…` released 22:00:53Z with no scan label shown; unsent (DELETE 200, 22:02:23Z); reopened absent. The generated file was removed from the phone | one generated PNG (`1fa14bb7…`, two rectangles), private post **3491** in Verse 1: create 200, "in review, only you can see it", then admission released and rendered; one DELETE; then GET 404 and absent from the owner's list |
| Physical deltas (their roles' claims) | 403, 412 (including F-WA7b) and 413 verified on the installed build; 912 sender state observed once | 704, 719 and 720 carried from identical source bytes (`carriedPhysicalSourceIdentity`: SettingsDangerZone.jsx, main.css, verseNav.jsx, commandPanelBlock.jsx = `cfb9e32d`) |

**Both receipts bind to R, and accounts 30 and 28 are preserved.**

## 2. Live state (read 22:14–22:25Z)

| Check | Result |
|---|---|
| `/health` | 200 `ok`, `deployedSha` = R. 18/18 workers once `drift` registered: its first tick runs 15 min after start, at 22:20:41Z, and the scan was clean, 69/69 |
| **API deployment** | **`8e384f6c-50c9-4910-8d6d-733d62256560`**, SUCCESS (created 22:03:08Z, commit R, `prod-pin`). This is the redeploy from the owner's six `APPLE_*` variables (O-15). `12122ddd` (22:01:20Z) was superseded; `63caf485` is now REMOVED. Logs since start: **0 ERROR, 0 WARN**; "Apple strategy registered" |
| Embed worker | the only active deployment is `853c5a44` (R); worker `/health` 200 |
| Web | `dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ` on rorasocial.com, app. and www. |
| `knownContent` | `holding`, reason **`not_checked`**: the process's initial readiness. It is computed at the first upload after a restart (`health.js:29`, `admissionStage.js:187`), and no upload has reached `8e384f6c` yet. The configuration is complete (1 matcher enabled, evidence key present, alert route present). **Holds: `not_ready` 0, `matcher_error` 0.** The same build showed `ready` after the smoke upload. Recorded as **PS-MON-API-062 (P3)** |
| G-0 | rechecked on `8e384f6c`: direct to the edge 403 `origin_not_allowed`, through Cloudflare 200 |
| Version policy | ios and android: `minimumVersion` null |
| **Rollback targets** | API **`e192f47f`** (`662e3cf2`, the P0 rollback; receipt §7). For the variable change alone, the previous deployment of R, `63caf485`. Worker `2cce0a2c`. Web `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM`. Never `446995f5`, `79b56524` or `4d2327da` |

## 3. Phone test uploads and the smoke residue (reconciliation; nothing needed changing)

**Windowed counts** (`reconcile-results.json`): both phone tests ran 21:46–22:03Z, and the window starts at 21:40Z.

| Counted | Since 21:40Z (the phones) | Meaning |
|---|---|---|
| upload stages | 2, both `published`, 0 `stored` | no orphaned staging |
| media admissions | 1 `released`, hold reason none | no hold |
| moderation subject state | 2 `visible`/`clean` | a decision record per subject; nothing held or pending |
| media review jobs | `done` 2, `skipped` 1 | nothing pending |
| scan part sets | **0** | images carry no parts |
| object cleanup | requested 2, **completed 2** | the deleted media's objects are removed |
| release outbox | 4 created, 4 done | nothing pending |
| Main DMs created in the window | 0 | DM 342's row is gone (unsent) |
| held texts | 0 | |

**The phone uploads left no orphaned staging, parts or held rows.**

**The grant smoke residue (since 20:50Z), confirmed harmless and not deleted:**
- post 3490's moderation row is `soft_hidden`/`pending_review`, with no post behind it;
- 4 `stored` stages and 2 scan part sets from the F2/F1 attempts expire on 2026-11-01 (around 20:51–20:53Z) and are removed by the cleaner;
- no other admission is open: all **39** admissions are `released`.

## 4. Queues and cases (counts and dates only)

| Item | Live |
|---|---|
| Held texts (011) | **0** rows. The queue is readable, and `essential.held_texts` runs successfully |
| TAKE IT DOWN requests (012) | **0**. Readable; `essential.takedown_alerts` runs successfully |
| **Child-safety cases** | **2, both `closed_no_escalation`, external report `not_reported`**. Both were opened and resolved in September (before 1 Oct), and neither has been updated since 31 Oct. They are **not sweep test records**: they predate the sweep. They are the two closed cases the owner reviewed on 30 Oct (brief Part 5 §3). **No owner review is pending.** The audit role exposes no ids, by design; the portal shows them |
| Content reports | 1 `open` (`spam`, created on 6 Oct): **the B3/040 report, which the owner closes in the portal (O-14)**. 2 `resolved_no_action` (created after 28 Oct): the sweep's closed test reports |
| Deletion requests | 2 `purging` (requests 3 and 4). Each run: due 2, skipped 2; the retry runs log `copy_review_required` and the content stays hidden. **Waits for the owner's root copy review (008)** |

## 5. O-15 (Sign in with Apple)

- `/rora/main/auth/providers`: `apple.available: false` (google and discord true).
- **Configuration: done.** The new deployment logs "Apple strategy registered", so `appleConfigured()` is true with the six variables.
- **Missing prerequisite: `storage_migration`** (`appleReadiness.js:71`). **`oauth_identities.provider_refresh_token_enc` does NOT exist** (live catalog, 0 columns).
- The column comes from `backend-logic/scripts/sql/TRACK_B_2026-09-22_apple_revocation_token.sql` (sha256 `9671efd9ea625b264d760b21603938e3738901945c02269b24f3cb8905f56100`, unchanged in R). Its header says "PREPARED, NOT APPLIED … `oauth_identities` is a shared table".
- **Proposal for release 2.1:**
  - apply it under the owner's grant: one additive nullable column, covered by A3;
  - give it a disposable-Postgres proof, a data-preserving rollback (`DROP COLUMN` only while no row holds a token) and the D-066 read;
  - availability then turns on without a restart (the readiness probe re-checks every 60 s);
  - then the iMac's full sign-in and revocation test (703).

## 6. Register states for the release's IDs (proposal §6)

Keys:
- **verified** = live or installed proof (cited);
- **fixed-unverified** = deployed, but the named proof is missing;
- **open** = not closed by this release.

Server rows are updated in `server/findings.json`. The 9xx rows are the coordinator's, and the client and iOS rows are android's and the iMac's; for those, the state here is the proposal.

### Server

| ID | State | Evidence or what is missing |
|---|---|---|
| 008 deletion | fixed-unverified | Live, but requests 3 and 4 wait for the owner's root copy review; then the O-16 proof |
| 009 | open (P3) | still observed: the worker flips to `failed` on copy-review retries |
| 011 text filter | fixed-unverified | missing a live canary refuse and hold proof (canary term only) |
| 012 TAKE IT DOWN | fixed-unverified | Live: the table, the queue (0), the worker and the `/takedown-request` page. Missing a benign end-to-end request |
| 013 L4 | open | CS-4 waits for NCMEC's interface |
| 010/B1 | fixed-unverified | missing a root blurred-reveal proof on benign content |
| 002 | **verified** | `essential.moderation_media` (missing-job re-creation) runs on R; the gate enforces; the phone uploads were held until checked, then released |
| 014 minor mode | fixed-unverified | mock or sandbox only (no real minors). The 31 unknown-age accounts are protected until their birthday prompt |
| 031 store signals | fixed-unverified | missing sandbox signal proofs (the iPhone entitlement is installed; android 405 is open) |
| 004 / 016 / 017 grants | **verified** | live recount: 162 write-class rows, 0 TRUNCATE/REFERENCES/TRIGGER, 5 helpers without anon EXECUTE |
| 015 CORS | **verified** | live: the dev origins get no ACAO; the production origins are allowed |
| 021 / 055 CI | **verified** | `rel.mjs ci R` passed: Baseline 41235832165, Secret Scan 41235832208 (history included), Backend Suites 41235832239 |
| 022 | **verified** | R has no `test-codes.csv` (the codes were already redeemed) |
| 023 | **verified** | R defaults legacy reads off; both phones' sessions continued |
| 025 deps | **verified** | R was built from lock `c71cf5a5`; Backend Suites green |
| 030 standards | **verified** | prerendered `/community-guidelines` and `/child-safety` serve text without JavaScript |
| 032 | fixed-unverified | needs no live test (a rate-limit probe would be load testing). Propose closing by source and deploy evidence at the seal |
| 034 Sentry | fixed-unverified | DSN name set (P0 envnames); missing one received-event receipt |
| 035 A07 | **verified (closed by evidence)** | a log sample of 734 live lines: no session or token keys, and no JWT, bearer, 64-hex or email values |
| 036 backups | open | the local restore point was taken. Missing: the off-site copy (amendment 5, with the website-only wording) and the restore proof on another host |
| 037 | **verified** | the in-repo `rel.mjs` deployed by SHA behind CI; `prod-pin` moved to R |
| 042 | fixed-unverified | the notice record and both interim notices are live; it closes at the Round 4 activation |
| 045 | **verified** | the worker's `/debug/*` answer 401 |
| 047 / G-0 | **verified** | direct 403, Cloudflare 200 |
| 048 audit role | **verified** | this verification ran as `rora_audit_ro`, read-only. The privileged `.env` stays by owner decision (legal timers) |
| 054 | fixed-unverified | missing a correlated privileged action receipt |
| 056 | fixed-unverified | missing a live link-create check (with android 402) |
| 057 | **verified** | live `version-policy`: `minimumVersion` null on both platforms |
| 717 server half | as android/iMac | the server half shipped; the iPhone residue is separate (the iMac's) |
| 043 | verified (already) | carried |
| 051 | fixed-unverified | **no** fixture or live check of R-001/A01, R-002/A03 or A06 exists yet. **Not closed** |
| **062 (new, P3)** | open | `/health` shows `holding`/`not_checked` after every restart until the first upload |

### Coordinator range (proposed)

| ID | State | Missing |
|---|---|---|
| 901 state gates | fixed-unverified | mock proof only (no gated-state IP) |
| 902 birthday lock | fixed-unverified | an installed proof on a test account (no lock change on 28 or 30) |
| 903 quiet hours | fixed-unverified | a sandbox push proof |
| 904 parent tools | fixed-unverified | an end-to-end test needs two adult/teen test accounts (none) |
| 905 country gate | fixed-unverified | Live: sign-up `available` from an approved country. Missing the refusal path (no non-approved network allowed) |
| 906 CS-1 | **fixed-unverified (F1)** | Live: the video and its cover screened (smoke). **A post video with cover art is held (F1)**. PDF and audio are not proven live |
| 907 CS-2 | fixed-unverified | calls are not allowed in SWEEP-SOCIAL |
| 908 CS-3 | fixed-unverified | child-safety reasons are never used in tests: fixture and disposable DB only |
| 909 CS-4 | open | NCMEC |
| 910 CS-5 | fixed-unverified | missing a prompt-at-sign-in proof on a no-birthday test account |
| 911 calls | fixed-unverified (groundwork) | the encoded-transform predicates are recorded (Android System WebView 155: true, per android's context; iMac #1450: WKWebView and Safari true); E2EE stays off by design |
| 912 CS-6 subset | fixed-unverified (F2) | Live: an Android DM sender state with no scan label, released (item 2). F2 is open |

### Client (android register; proposed from receipt #1589 and the live web)

| ID | State |
|---|---|
| 403, 412 (+ F-WA7b), 413 | **verified (installed, A16)** |
| 716 | duplicate of 413 |
| 400 CSP/headers | **verified (live)**: `/privacy` serves a CSP (`default-src 'none'; script-src 'self'…`), HSTS, `X-Frame-Options: DENY`, `nosniff`, a referrer policy and a permissions policy |
| 703 client | open (O-15 `storage_migration`, then the iMac's full sign-in test) |
| 012 form | fixed-unverified (the page serves; missing a benign end-to-end request) |
| 409 update screen | fixed-unverified (it can't be triggered while the floor is null) |
| 405 | open (Play Age Signals release verification) |
| 402 / 401 / 408 / 406 / 407 / 422 / 717 client | as android's register (not promoted here) |
| **414** | **not closed**: a badge/push transition receipt is still missing |
| **415** | **close by evidence** (the reviewed label is in the installed build = R; its physical limit is kept separately, as its fix says) |
| **416** | **close by evidence** (the retired GIF imports are absent from R, and both installed bundles are R's builds) |
| **417** | **not closed** (device handoff still partial) |
| **418** | **not closed** (fresh provider completion still needs an isolated login) |

### iOS (iMac register; proposed from receipt #1588)

| ID | State |
|---|---|
| 700 iPhone only | **verified (installed: family [1])** |
| 701 privacy manifest | **verified (installed native = `2f5ea072`)**. New P3: `PhoneNumber` (the optional TAKE IT DOWN contact) is not declared (`store-forms.md` §3) |
| 704, 719, 720 | **verified (installed; the physical evidence carries on identical bytes)** |
| 031 bridge | fixed-unverified (the entitlement is installed; sandbox signal not proven) |
| Settings scroll hold | verified (installed smoke: native input; keyboard and dialog geometry) |

## 7. Open defects and follow-ups

**Server defects (release 2.1):**
- **F1** (P1, fails safe): `release_publication_hold` counts each video cover as extra media, so post videos with cover art wait for a person.
- **F2** (P2, fails safe): the `scanPartStore` part request key collides on a same-bytes re-upload within 24 h.
- **062** (P3): the `/health` readiness readout after a restart.
- The Apple token-column migration (O-15, §5).

**Owner ops:** **F3**, the rora-Server legal timers' `RORA_NODE_BINARY` path and the missing mail key.

**Open owner follow-ups:**
1. The root copy review for deletion requests **3 and 4** (due), then the **O-16** proof.
2. The **036** off-site copy to `offsite-backups`, with the website-only backup wording, then the restore proof on another host.
3. Close the 6 Oct report (**O-14**, B3/040).
4. Apply the Apple column migration with the 2.1 grant, then **703**.

**Not claimed:** owner acceptance, store submission, and recipient-device rendering of the phone uploads.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-receipt-2.md
