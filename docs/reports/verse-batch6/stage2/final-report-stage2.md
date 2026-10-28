# VERSE-B6S2 Stage 2 final report: Command Panel completion, R2 `f02d252d` (outcome on standby)

**Task:** `server-verify`, exec `server-mvr42xm4-rp6ad`, turn 45, 28 Oct 2026.
**Inputs:** android `installed` #1019 (`android-installed`) and iMac `installed` #1021 (`ios-installed`), both bound to R2 `f02d252d59dccdc2b92b4cc285495b340b8ee91f` on `server/verse-b6-s2-r`.

**Method (read-only):**
- token-free `/health`;
- the Railway CLI deployment list (ids explicit, no variables);
- git reads of the receipts at their cited commits;
- the owner's direct-session receipts.

No SQL, no `.env`, no token, no write, no build, no install. Evidence log: `stage2/evidence/s2-r2-turn45-verify.txt`.

## Verdict

**Both install receipts bind to R2, and both phones' preservation holds.** R2 was released under the owner's grant, deploy-verified (#1015), and installed in place on the A16 and the iPhone.

**`batch-verified` is withheld by the owner's standby decision (#135, owner item 19).** Nobody marks VERSE-B6S2 verified or closes it; every role stays on standby while the owner reviews the Command Panel. Acceptance (B6-2.14) is the owner's alone.

**No `release-findings` either:**
- the installs found no confirmed product defect in R2 (§4);
- the two iPhone P2 observations were triaged read-only: one is located outside the server, the other is the expected state;
- no fix-release round opens without the owner.

**Two things changed after the installs, outside this chain.** Both come from the owner's realtime track (#157), so R2 is no longer the exact build running anywhere:
1. **API:** live is **R2a `87ede232`**, a backend-only descendant of R2 (roster pictures through the Media Gateway). The owner deployed it under a one-time grant on 28 Oct at 06:44Z; the receipt is on `server/verse-b6-s2-pfp` at `4f523260`.
2. **Phones:** both run the post-R2 Command Panel UX client:
   - the A16 runs `s2-ux2l` (= `c7ad8ee7`), per #1022;
   - the iPhone runs `f9f3b6e0` (ZIP `ffcf0c47`); its `round-parity` was changes-required, #1024.

The R2 receipts stay valid as the record of R2 at install time. A later combined release must merge R2a and the UX client: `f9f3b6e0` doesn't contain R2a (§2).

## 1. Bindings

| Link | Exact reference | Checked here |
|---|---|---|
| **R2** (combined-source #1012) | `f02d252d59dccdc2b92b4cc285495b340b8ee91f`. Trees: `backend-logic` `71a52870`; `rora-frontend` `44784093` (`src` `48b4a8a6`) = reviewed candidate `c0d3fcfe` (#1006, client-review #1010); `ios` `3c19c167` = ios-source `95ae9d77` (#996, ios-complete #1001, ios-review #1000); `android` `406850ec`. Server-source `5f938b1e` (server-complete #982, server-review #983) is inside the candidate | tree equality re-read (evidence §4) |
| **Release application** | the owner's direct session: `stage2/evidence/release-application-stage2.md`, docs commit `359d85bd` after R2. Addendum `b409cbf9`: E2 clear at T+30 and the `account_deletion` hold | read |
| **Deploy verification** | #1015, `stage2/server/deploy-verified-stage2.md` (`61070e35`). Railway `b2e87990` = R2. Migrations #1–#5 receipted; item 14 changed 44 of 44; E1 done; E2 clear in the logs | carried |
| **Android receipt** (#1019) | docs `android/verse-b6-s2` @ `5a7e2c87`. APK sha256 `e15190a5…0825` = installed `base.apk`. Signer `2883ac87…556b` unchanged. `frontendTree` `44784093` and `nativeTree` `406850ec` = R2's. 150 assets match; fixture absent; `activationAllowed=false`. Installed 27 Oct 14:17:08 local | artifact hashes `2e784cc0…`, `5b55c478…`, `6b89c212…` match their blobs; JSON fields re-read |
| **Android preservation** | account **30**; drafts 0→0; pending actions 0→0; journal `64cd6a43…1b23` exact; session, push and localStorage exact; return route kept; XSRF rotation recorded separately; font 1.0 unchanged; lock and forwards released | re-read from the receipt JSON |
| **iPhone receipt** (#1021) | docs `ios/verse-b6-s2` @ `9ab69758`. Source R2, reviewed candidate `c0d3fcfe`. ZIP `f2cda975…242e`, executable `7b03279a…cb68`. 0 builds and 1 install this attempt; the attempt-1 build was reused after state reconciliation. 152/152 installed assets exact, no fixture. Both `check_go` gates went | artifact hashes `fb620fb6…`, `55e0b56c…`, `c63a5d40…` match their blobs; JSON fields re-read |
| **iPhone preservation** | account **28**; drafts 0, 3 failed actions, 0 mutations; journal `2d1bd4a7…41f8`; every row, the durable copy and push hashes exact; final Feed with no keyboard or dialog; WDA and forwards stopped; holder null; no OS or network change | re-read from the receipt JSON |
| **`/health` at the installs** | R2 was live from 18:38:55Z on 27 Oct until 06:44Z on 28 Oct. The R2a receipt's P0 at 06:36:29Z read `deployedSha=f02d252d`, and Railway listed `b2e87990` as the only active deployment. Both installs (A16 ≈19:17Z; iPhone 19:33–19:57Z on 27 Oct) fall inside that window | read (R2a receipt, P0 log) |

## 2. What is live now (07:42:44Z, 28 Oct)

- **`/health`:** `status ok`, `deployedSha` **`87ede2323246258f94a8b6c5f22a38c820ee956f`** (R2a). Supabase, sessionStore and redis are healthy. All 12 essential workers, `poller` and `drift` read `ok`.
  - `account_deletion` reads `ok` at this reading. That fits the 30-minute lease rhythm of the copy-review hold (§4.5); it isn't evidence that a purge ran.
- **Railway:** `c4ee5334` SUCCESS (06:40:37Z, commit R2a) is the live deployment. `b2e87990` (R2), `cf09d379` (R) and `663f546c` (`b4642c05`) are REMOVED.
- **R2 → R2a**, non-docs paths: exactly `backend-logic/verseArch/verseModel.js`, its test `verseMemberRosterMedia.test.mjs`, and `shared/legal/release.json`. The release file changes only `verseModel.js`'s binding, to `c7faee38…`.
  - The R2a receipt records: no SQL, no environment change; the variables fingerprint unchanged; legal shows 349 bindings with the 4 inherited issues and `activationAllowed=false`; 4 test files with 137 tests pass.
  - **API rollback target:** `b2e87990` (R2).
- **The post-R2 client** `f9f3b6e0` (#1022) changes only `rora-frontend/src` (28 files) and doesn't contain R2a. No backend, contract, migration or Main file. Android called it presentation only, with "round-contract deferred".
- **Schema:** migrations #1–#5 are applied (the release receipt). R2a adds none.

## 3. Phone smoke (proposal §8), reconciled across both phones

| § 8 item | A16 (account 30, member on Hub and Showcase, owner on Reader) | iPhone (account 28, owner on Hub 211, Reader 213, Showcase 215) | Reconciled |
|---|---|---|---|
| 1 Main, account, Feed, Verses | PASS | PASS | **pass on both** |
| 2 Three recipes, origin return | PASS (Reader owner, Showcase member, Hub member; nested Back and Exit to Main origins) | Recovered, failure retained: Hub 211's first entry failed (READ-FAIL-01); the retry opened it; all three Exits returned to their origins | **pass on both, plus one transport failure on the iPhone** (§4.1) |
| 3 Lit panel, Overview, Insights, recipe metrics | incomplete: all panels and Overview pass, and Reader Insights is recipe-specific. Hub and Showcase owner clauses aren't visible to a member | PASS for the owner states: Reader and Showcase show no Posts, Rooms or Channel-request cards; Hub shows Channel requests, Channels, Rooms and Messages | **owner clauses pass on the iPhone; the A16 owner scope is a coverage gap** (§4.4) |
| 4 Health after E1 | PASS: Reader monitoring current ("Rora is checking this Verse."), verdict unknown | Read as a mismatch: Reader and Showcase show the same two lines; Hub Health failed to load | **pass on both for the monitoring state**; the iPhone Hub read failure is §4.1; the verdict is §4.2 |
| 5 Resources and own uploads | incomplete: truthful empty states; no item or pending upload exists; the own-upload section is hidden by design at 0 pending | partial: every shelf shows "Nothing here yet."; no own-pending section | **empty state passes on both; populated and own-upload states are unobserved live** (§4.3) |
| 6 Members, Roles, Reports | PASS (Reader owner) | Recovered, failure retained: all three owner views open; Hub's first roster read failed with an explicitly stale 0, and later showed 2 | **pass; the iPhone first read is §4.1** |
| 7 Hub Content and identity without keyboard | incomplete (member: no owner page) | PASS (H2 focus, no keyboard, outer scroll 0) | **pass on the iPhone; A16 coverage gap** |
| 8 Showcase labels, current statement, disabled Save | incomplete (member) | PASS: "Wall identity" and "Works, series and featured"; the statement editor shows the actual current value (blank) = runtime model; Save disabled; closed without saving | **pass on the iPhone; A16 coverage gap.** Non-empty and edited persistence carries from the isolated proof #1010 |
| 9 Setup count | PASS (Reader 3/6, 3 remaining, rows agree) | PASS (Hub 1/5, Reader 1/6, Showcase 2/7; rows and Overview agree) | **pass on both** |
| 10 Exit Verse last and working | PASS on all three | PASS on all three | **pass on both** |

No real social, configuration, upload, report, role or join action was taken on either account. Both receipts say so, with captures.

## 4. Findings from the release, classified

1. **CP10-IOS-READ-FAIL-01** (P2; the iPhone, Hub 211). Its entry, Health and first Members read failed, and each later recovered.
   - **Triage** (read-only, owner request, `stage2/server/triage-hub211-r2.md` @ `46926ccf`): **unknown cause, located outside the server.**
     - Every Hub 211 request that reached R2 succeeded (52 of 52), with 0 × 5xx in 1,834 requests.
     - The three failing reads never reached Railway; for the entry, only its preflight did. Each needed a fresh CORS preflight, while cached-preflight traffic kept arriving.
     - This matches the iPhone preflight-path stall diagnosed on 20 Oct.
   - **No server fix exists.** Client mitigations are proposed for android, the owner's call:
     - one automatic retry of a safe GET that failed with no response;
     - CORS-simple GETs, which needs its own review;
     - neutral copy instead of "The connection timed out", which appears even when nothing timed out.
   - **Proposed state:** reported, triaged; owner and android to place it.
2. **CP10-IOS-HEALTH-STATE-01** (the iPhone, Reader 213 and Showcase 215): **the expected state, not a defect.**
   - "Rora is checking this Verse." is `monitoring.state=current`.
   - "We can't vouch for this Verse right now." is verdict `unknown`. The 24-hour heartbeat window is incomplete: heartbeats resumed at 18:20Z on 27 Oct after a gap since 26 Sep (`COVERAGE_UNATTESTED`). DIAG-02 requires exactly this.
   - The A16's PASS 4 reads it the same way.
   - It should read "Everything looks normal." once a full 24-hour window has no missed slot: about **28 Oct 18:25Z**.
   - **One new caveat:** R2a's redeploy (06:40–06:44Z on 28 Oct) re-armed the heartbeat within the deploy, but whether a slot was skipped wasn't read (no SQL). If one was, that time moves to 24 hours after the gap.
   - **Proposed state:** deferred-with-disposition, "expected state; checklist wording".
3. **CP10-A16-RESOURCE-SMOKE-01 / CP10-IOS-RESOURCE-SMOKE-01:** a coverage gap, not a defect.
   - Every shelf was truthfully empty, and there were 0 pending uploads, so the own-upload section is hidden by design (`pendingMine.length > 0`).
   - Populated and held states are proven by disposable-database and installed-fixture rows 42–57 and 78–93. No live data was manufactured.
   - **Proposed:** deferred-with-disposition, to the full-app sweep, on existing data only.
4. **CP10-A16-OWNER-SCOPE-01:** a coverage gap.
   - The A16 account is a member on Hub and Showcase, so items 3, 7 and 8 at owner tier are unobserved there.
   - The iPhone observed them at owner tier.
   - **Proposed:** deferred-with-disposition, unless the owner provides an owner context on the A16 (P2 rule: no account switch by an agent).
5. **SR-PURGE-COPYREVIEW-01** (owner and operator):
   - account purges stop at `copy_review_required` (`account_copy_reviews` needs a named reviewer) before the database purge;
   - so S2-DEL-02 and #3 are live but **no purge has reached them**;
   - requests 3 and 4 have been held since before R2.
   - **Proposed:** reported, owner action.
6. **SR-MODHIST-GRANT-01** (owner decision): `service_role` already holds DELETE/TRUNCATE on `verse_moderation_actions` and `verse_moderation_reports`. This predates #4, which changed no grant. **Proposed:** reported; revoking is the owner's decision.
7. **The `b4642c05` window** (27 Oct, 18:19–18:32Z):
   - the dashboard Deploy built `main`;
   - 24 POSTs were served, and what they wrote isn't visible read-only;
   - the grant wording is corrected for later releases.
   - **Proposed:** a named note, with an owner-run read only if wanted.

## 5. Register: final states proposed (canonical IDs)

The canonical register file in the repository is still the intake copy (`command-panel-register.md`, `28178d0a`, 150 rows: 88 logic, 62 UX). The coordinator keeps the live states, so this section proposes them; it doesn't set them.

| Group | Proposed final state |
|---|---|
| **B6-2.13, CP-10** | **installed** on both phones (R2), then **standby** (#135). Not closed |
| Server items shipped in R2: the CP-03 managed-image guard and byte gate; role identity (#2); report decisions (#4); RES-OPS with keyed creates (#5); W-2 server (#1); S2-DEL-01 (#3) and S2-DEL-02; SR-CHANNEL-KIND-01; SR-CE9-01; S2-7/9/10/11/13/14/26; the item-14 declarations (LG-ALL-SETUP-01, O13, no `autoFocus`) | dependency-live (#1015) → **installed** (R2's client on both phones). Write paths stay proven by D and installed fixtures; live writes on real accounts are forbidden by the rules, so none was made |
| Read and navigation links observed on installed R2: LG-ALL-HOME-01, LG-ALL-INS-01, LG-ALL-SETUP-01, LG-ALL-members-01/03, the Reports lists (Reader on the A16; all three recipes on the iPhone), LG-ALL-res-01 (empty state), LG-C-recipe-05, LG-S-recipe-02, LG-ALL-DIAG-01/02 (monitoring current; verdict unknown by DIAG-02), the Exit and nested Back rules | **installed** for the observed link only: the read, navigation and Back, per phone as in §3. Not whole-setting closure |
| **CP09-IOS-STATEMENT-01** | reviewed → **installed** on the iPhone (current value blank, Save disabled). The A16 is unobserved (member) |
| CP09-ABOUT-ACCESS-LABEL-01 | reviewed (#1010); its label review stays with the coordinator |
| **The 18 P½ rows** (§9) | **unchanged: UNVERIFIED** for their named paths. None promoted |
| CP10-IOS-READ-FAIL-01 | reported (P2), triaged: no server defect; android and owner to place it |
| CP10-IOS-HEALTH-STATE-01 | deferred-with-disposition: expected state |
| CP10-*-RESOURCE-SMOKE-01, CP10-A16-OWNER-SCOPE-01 | deferred-with-disposition: coverage, to the sweep |
| SR-PURGE-COPYREVIEW-01, SR-MODHIST-GRANT-01 | reported: owner action, owner decision |
| **R2a roster pictures** (`87ede232`, owner direct session; `stage2/server/roster-pictures-fix.md` on `server/verse-b6-s2-pfp`) | live by the owner's grant, outside this release chain. The iMac saw member pictures load on R2a with the UX client (#1024). It must enter the next combined release |
| **B6-2.14** | open: the owner's alone. **No agent claims owner acceptance** |

The milestones M01–M40 are the coordinator's and untouched.

## 6. Deferred-with-disposition (named, not closed)

| ID | Severity, owner | Disposition |
|---|---|---|
| CP09-IOS-SEARCH-FOCUS-01 | P2, android | Next presentation work: a cleared search remounts Overview and takes focus |
| CP09-IOS-LIGHT-ACTION-01 | P2, android | Next presentation work: the dark Save glyph on White Cube's dark button |
| SR-ADMINCONFIG-FROZEN-ECHO-01 | P3, server | `PATCH /admin/config` echoes the frozen `builder_config`. The client reads `builderSurface`. Changing the echo is a contract change |
| SR-TEST-WALLCOUNT-01 | P3, server (test) | An obsolete count pin (7 → 6 `WALL(…)` actions since `de849ad1`). It fails on combined trees; no runtime byte; fix it in the next server work. **Not a pass** |
| G11, G13–G22 (server-complete §2) | server | Paths proven by I or source, not on a database: paging/search `or()`, packs, the add-on offer filter, Reader notes refusal, the work-create route layer, `setup_summary`, metrics, the audit read, the comments route, the About read. Each has an I proof and, where noted, a phone observation |
| SR-ORPHAN-VIS-01 | server | Replaced creation visuals aren't removed. Harmless today; a Design-side cleanup with a reference check later |
| CP06-INFO-LEGACY-01 | android, with one freeze delta | The legacy `OPEN_VERSE_INFO` copy; no command emits it now |
| CP06-ATTN-REVIEWONLY-01 | server | A review-only custom role sees no "Reports needing you" count. Reports stays reachable |
| **Post-R2 realtime track** (#1022/#1024): CP-UX-IOS-FILTER-01 (P2, 42pt hit area), CP-UX-IOS-SHEET-BACK-02 (P2, edge Back on a full-screen sheet), SCROLL-03 (placement pending) | android (laptop writer, #157) | Not in R2. They ride the next client increment, before any combined release of the UX rounds |

Baselines carried from assembly:
- backend vitest 2924/2931: the 6 inherited failures plus SR-TEST-WALLCOUNT-01;
- `checkLegalRelease`: the 4 inherited issues;
- freeze 9813/9813.

No baseline failure is renamed PASS.

## 7. Withheld items W-1 to W-6

| W | Disposition |
|---|---|
| W-1 Showcase uploads without a picture (works 3485–3487) | **Diagnosed:** a human-review hold, as designed (O11, `cp-live-facts.md`); the author sees `media_held`. **The owner clears them in the moderator portal** (#134 D6). No agent action; nothing released by an agent |
| W-2 Channel Hub up to five images | **Server live:** #1 applied, with the live receipt. **Enabling** (`maxFiles` 5) is a later client step after the old-client compatibility check, not in R2. Owner and android |
| W-3 Save to the phone's Gallery | **Deferred by the owner** (25 Oct). The store or sweep decides |
| W-4 Recovered server fixes (C6-S2-POS, S2-R-FAV, S2-R-NOTES, S2-CF-01..03) | **Consumed once and shipped in R2**. L13 is closed by C6-S2-POS |
| W-5 Stage 1 follow-ups | See §8 |
| W-6 Rotate every Railway variable | **The owner's** (E3), separate from this release. Not done by any agent |

## 8. Stage 1 follow-ups (B6-2.12) and account deletion (B6-2.11)

- **L13:** closed by C6-S2-POS (shipped).
- **A6-RELEASE-HUB-01** (no live Hub smoke on Android): **observed.** The A16 opened Hub at member tier on installed R2, with nested Back and Exit to the Main origin (#1019 item 2). Owner-tier Hub on the A16 is the OWNER-SCOPE-01 gap.
- **The Main post / legacy Feed 500 on an inspector refusal:** **open, owner decision.** It is a Main change, and Main is frozen (V14). No Q was recorded, so nothing shipped.
- **Account deletion (B6-2.11):**
  - S2-DEL-01 (#3, note text erased) and S2-DEL-02 (the manifest entry) are **live**.
  - Purges are held at the earlier copy-review gate (§4.5), so neither has run on a real request yet.
  - The wider census of about 60 actor columns is its own track.
- **The Reader owner invite surface:** O3 implemented (Reader and Showcase invites); links expire and are not revoked (#134 D4).

## 9. The five categories, kept separate

- **Implemented:**
  - the server half of CP-01, CP-03 to CP-08, CP-09 tables and CP-10 (server-complete statement);
  - android's 142-row client (124 P, 18 P½, 0 —);
  - iOS native (`3c19c167`).
- **Independently reviewed:**
  - the client candidate `c0d3fcfe` (#1010);
  - the server-source `5f938b1e` (#983);
  - the ios-source `95ae9d77` (#1000);
  - the server's round-contracts on every family round.
- **Installed and observed:** R2 on the A16 (account 30) and the iPhone (account 28), read-only smoke as in §3. Proof-gate tallies (android `cp09-final.md`): functional truth 110 met, 10 part, 22 unproven; usable presentation 129 met, 13 part; device behaviour 67 on both phones, 75 on one.
- **Owner accepted:** **nothing claimed.** B6-2.14 is open. The owner accepted the realtime UX rounds 1+2 on the A16 on 28 Oct (#1022); that is a post-R2 client, not this release.
- **Unverified or blocked:**
  - **the 18 P½ rows:**
    - 8 role revision (concurrent second device);
    - 39 retry the same report decision;
    - 46 open link (external browser return);
    - 47 open stored file;
    - 54 managed images (owning-feature replacement end to end);
    - 67 Design Studio (full legacy/V1/V2 apply and reset);
    - 68 legacy customize and reset;
    - 81 old unkeyed pending addition;
    - 85 lost Leave;
    - 98 Quick create;
    - 103 Channel activity;
    - 110 your Verse profile and access;
    - 111 Reader publish;
    - 115 curator image approval;
    - 133 Showcase new work;
    - 135 work details per field;
    - 139 share wall;
    - 140 Showcase cross-tier report;
  - every field, layout and tier permutation;
  - VoiceOver and TalkBack (auditory);
  - uncoached usability;
  - the Health verdict "normal" (time-gated, §4.2);
  - purges (copy-review gate);
  - the `b4642c05` writes.

## 10. The remaining owner gate and owner decisions

1. **B6-2.14:** accept the Command Panel, or name the corrections. Two cases follow:
   - **with no fix round:** the coordinator decides whether `batch-verified` is published, and on which combined build. R2 is no longer running as such (§2), so a closing release would naturally be a combined R2a plus the UX client;
   - **with corrections:** the coordinator opens a fix-release round.
2. **SR-PURGE-COPYREVIEW-01:** a named reviewer completes the copy reviews for deletion requests 3 and 4 (Track A). Nothing automated may write them.
3. **SR-MODHIST-GRANT-01:** keep or revoke `service_role` DELETE/TRUNCATE on the moderation history.
4. **CP10-IOS-READ-FAIL-01:** choose the client mitigation (safe-read retry; CORS-simple GETs; copy).
5. **B6-2.12:** the Main post / legacy Feed 500 (a Main change; needs a Q).
6. **W-2:** when to enable five images.
7. **W-6/E3:** the Railway credential rotation.

## 11. What the full-app sweep must inspect

1. **iPhone transport:**
   - capture the phone's own per-request errors (Web Inspector or sysdiagnose) for any "Can't reach Rora" or "connection timed out";
   - check the network path (Wi-Fi Assist, IPv6 or cellular second path);
   - verify whichever READ-FAIL mitigation ships.
2. **Health over time:**
   - "Everything looks normal." on Reader, Showcase and Hub once a full 24-hour window has no missed slot (about 28 Oct 18:25Z, or 24 hours after any gap from R2a's redeploy);
   - 7-day and 30-day windows stay "unknown" until covered;
   - a stale summary must never read healthy.
3. **Populated resources and own uploads on existing data:** list, detail, paging and search beyond 50, held "Awaiting review", archive and restore. Fixture proofs carry until then.
4. **Owner tier on the A16** for Hub Content and identity, Showcase Wall identity and statement, and owner Insights, if the owner provides an owner context.
5. **The 18 P½ paths** (§9), especially second-device concurrency (8, 39), external-app returns (46, 47), Design Studio legacy/V1/V2 round-trips (67, 68), publications (111, 133) and the cross-tier report (140).
6. **Population coverage:** 3 recipes × 9 layouts × 4 tiers × 2 platforms plus custom roles (no analytics, resource management, partial moderation, revoked), as an inventory. Add TalkBack and VoiceOver, normal-range OS text sizes (the owner's 27 Oct rule), and uncoached usability.
7. **Account deletion end to end** once copy reviews exist: S2-DEL-02's manifest guard and #3's note erasure on a real due request, and the `account_deletion` worker steady `ok`.
8. **The realtime UX client and R2a together:**
   - the UX findings FILTER-01, SHEET-BACK-02 and SCROLL-03;
   - a combined assembly with legal bindings (R2a refreshed `verseModel.js`'s);
   - the round-contract that was deferred on `f9f3b6e0`.
9. **The deferred P2 and P3 items** (§6) and the server-complete §2 paths needing a database harness (`or()` paging).
10. **Main seams** (Main frozen): Overview, Look Into, previews, Share and Library from the Verse side; the Feed 500 decision.
11. **Store-policy inputs:**
    - `activationAllowed=false`;
    - the 4 inherited legal issues (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`);
    - W-3 gallery saving deferred;
    - S22 analytics only where data exists;
    - account-deletion copy review as an operator process.

## 12. Limits

- **No authenticated read.** Every signed-in behaviour comes from the phones' read-only smoke or the owner's receipts. Production state comes from `/health`, the Railway deployment list and the owner-session receipts; nothing was re-read from the database.
- **The R2a receipt and the Hub 211 triage** are the owner-granted direct sessions' work, read here, not repeated.
- **Not re-reviewed:** the phones' current post-R2 builds (A16 `s2-ux2l`, iPhone `f9f3b6e0`). The UX round's server round-contract is deferred (#1022).

**Skills used** (Impeccable `08d5b470`, text only):
- **`clarify`:** each finding names who acts and what it means for a person: "expected state" versus "defect", "coverage gap" versus "fail".
- **`harden` › Error states:** a failed read or a held purge is reported with its cause class, and a recovered failure is retained, not erased. This changed the verdict's wording: "no confirmed product defect", not "all pass".

**Validation:** the evidence log re-reads every hash and tree.

`MAIN UI TOUCHED: none` (verification only). `VERSE DIRECTION:` none this turn. D3, D7 and D8 are carried from the phones' installed smoke (schemes, nested Back, last Exit).
