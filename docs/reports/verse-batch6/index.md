# VERSE-B6 Stage 1 evidence index

## Android

Resume: [agent context](../../batch6/agent-context/android.md). **Corrected client-candidate** product `d2a386cc1e86b3756e73cd0c338a97115ddad068`; final docs/evidence commit is in the relay handoff. [Aesthetic correction report](android/unit-f-aesthetic-2026-10-22.md), [78-check receipt](android/evidence/unit-f-aesthetic/verification.json), [source equality](android/evidence/unit-f-aesthetic/source-verification.json), [installed artifact](android/evidence/unit-f-aesthetic/installed-artifact.json), [ledger](ledger.md).

I6-F-AESTHETIC-01: removed CSS-state mirror; Aesthetic consumes the existing publisher state through VerseNav. Two client files only; Main/platform/native/backend/recipe/Studio trees equal prior candidate1a41e696. Existing legal binding only; activationfalse. All #718 corrections CLOSED by iMac#728, legacy geometry retired. Carry all unchanged proof. Six browser delta cases and shell compatibility case pass; three unchanged lint warnings, mandatory17/18/9603 passes. Old Phase2 scaffold fails its unchanged history-count assertion before reaching keyboard; no product repair taken from it.

A16 ordinary APKdc6337f8 installed/pulled equal;152assets/nohooks/same signer. Empty Search focus -> hardware Back -> Close -> next Feed -> Compose works without re-entry. Compose isolates the bar during focus/dismiss; Close restores it; Exit returns exact Main Hub. Account30 six drafts/zero actions, all rows/journal/local/sign-in/push hashes unchanged. CSRF changed/media cookies added, explicitly recorded. Launcher/keyboardoff/lockreleased/noforwards. Share sheet was accidentally opened and closed without action; source trace and native log in report.

Next: iMac only corrected Aesthetic dismissal/next-tab/isolation re-review with native1a00. NR-1/C6-NATIVE-01 remains uncleared until that pass. Assembly sources newest server0381fde8 and ios79221d415 remain separate; this candidate posts after both. CombinedR/owner production/Backend-live/deploy verification/release phone installs remain. No owner acceptance. L13 carried. MAIN UI TOUCHED:none this delta; Q5/Q10/Q12 approvals carried. NEW SYSTEM:none. D3/D8 advanced; D10 unchanged.

History: [previous candidate](android/unit-f-candidate-2026-10-22.md), [integration map](android/unit-f-integration-2026-10-22.md), [D/E](android/unit-de-final-2026-10-21.md), [C](android/unit-c-finish-2026-10-21.md), [B](android/unit-b-ready-2026-10-21.md), [source map](android/source-map.md).

## server

**Current state (2026-10-22, after set 21, the FINAL backend before assembly):**
- **Set 21** (report `server/set21-2026-10-22.md`): the Q11 siblings are fixed in the deletion manifest (owner pre-approval #96).
  - `audience_service_tokens.created_by_user_id` → anonymise;
  - `audience_token_verse_grants.granted_owner_user_id` → purge (void or cascading rows only).
  - Proof 7/7 on PostgreSQL 17.11. Release-proposal inputs finalized below.
- **Set 20** (report `server/set20-2026-10-21.md`):
  - E-CREATE-RECOVERY-01: `runtime.operations.keyedCreateReplay: true` on the Reader and Showcase runtimes is the trusted signal that create keys are honoured. C6-OP.1 rule: fresh read, exactly `true`, else read-only recovery.
  - Freeze reconciliation 9 against android `dea5618a` (product `dbd2bca8`): `showcase:edit-statement` added (SC-3), count 202, and `useId` in four room/channel sheets. 9603/9603. Done on the owner's retry, after the SSH agent was reloaded.
- **Set 19** (report `server/set19-2026-10-21.md`): two items.
  - Freeze reconciliation 8 against android `583d8b02` (publication `2f401275`): Showcase Setup → embedded section; `EXIT_VERSE` gains the ShowcaseFrame sender. 9561/9561.
  - **E-PUBLIC-SHARE-01:** the public Showcase wall carries `share: { wallUrl }`, the canonical `/s/verse` link, or `null` with no public origin. Tests 23/23.
- **Set 18** (report `server/set18-2026-10-21.md`): two items.
  - Freeze reconciliation 7 against android `57418695` (publication `ecac83fc`): `owner:access-requests` → embedded access page, plus the legacy intent. 9561/9561.
  - **D-RECOVERY-01:** new `GET /verses/:id/moderation/reports/:reportId` (by-id status read, same gate and projection), and the queue's failed read is now `503 REPORTS_READ_FAILED` (it was `200 []`). Recovery contract in C6-OPS. Tests 9/9.
- **Set 17** (report `server/set17-2026-10-21.md`): freeze reconciliation 6 against android `8e0cb7f4` (publication `c4cd7579`). One entry: the Command Panel imports `authorizeRequiredRole` to omit actions a role can't use (presentation only). Freeze 9561/9561. Directive #86: no production reads through the relay; live-catalog facts go to owner-run checks in the release proposal.
- **Set 16** (report `server/set16-2026-10-21.md`): S-GRANT-NAME closed. The owner's `recipeState.channel_grants` and `access_requests` rows gain `member: {subaccountId, displayName} | null`, taken from the member's active Verse persona and never the Main profile. Tests 7/7 (6 fail on `9cbeab7f`). Freeze 9561/9561 vs android `af417060`.
- **Context file:** `docs/batch6/agent-context/server.md` (read it first in a fresh session).
- **Set 15** (report `server/set15-2026-10-21.md`): android's B6-D-FREEZE-01 (#676). The freeze is reconciled to android product `c820d5ac` (publication `af417060`), 11 comparisons: CH-4 accent-only design, moderation page selectors, selected-channel analytics, the ChannelHubPhone direct exit, the merged owner-checked approve/deny arm, and `ChannelAccessPage`, reviewed against C6-CH-GRANT. Freeze 9561/9561. S-GRANT-NAME closed in set 16.
- **Set 14** (report `server/set14-2026-10-21.md`): android's B6-C-FREEZE-02 (#665). The freeze is reconciled to android product `ac59d5dc` (publication `c82b5c19`): the `reader:design` payload shape (`designControls: ["accent"]`, implementing L10) and `designCustomize` gaining `useEffect`. Reviewed: owner gate, server owner check, stored values and locks unchanged. Freeze 9568/9568. **This backend-logic now needs android ≥ `ac59d5dc`** (intended). The iMac passed `ad661a16` (#662; SR6-09 closed).
- **Set 13** (report `server/set13-2026-10-21.md`): android's B6-C-FREEZE-01 (#656). The command freeze is reconciled to android product `106f865e` (publication `d7e98c0f`): the nine Reader entries for `READER_RUNTIME_ACTION` and its eight commands, `e77ceb17…` → `4ab9f5d8…`. The Add Reference repair was reviewed: same destination and gates; the server still enforces resource creation. Freeze 9568/9568. **This backend-logic now needs android ≥ `106f865e` for the freeze** (intended).
- **SR6-09** (iMac #652 on `c9963f51`; docs only, set12 §6): C6-MAIN-UPLOAD (contracts revision 13) now scopes the refusal to the refused file. It splits Main DM (B5 `definite`/`operation` fields) from Look Into (no receipt fields) inline sends, and records that a group update saves its name/description before the avatar 400, that an earlier profile slot may hold a pending admission, and group create's `201`. The Q10 executable and Q11 passed in #652; no code changed.
- **Set 12** (report `server/set12-2026-10-21.md`): the owner's Q10 and Q11 (directive #80).
  - Q10 (approved Main change "owner Q10 21 Oct"): `shared/stagedMediaUpload.js` types the byte inspector's refusal. A mislabeled image on any staged upload (Main DM and Look Into attachments, profile media, inline sends, group avatar, Verse uploads) answers `400 invalid_media_bytes` (`reason: content_inspection`) instead of 503/500. Client contract C6-MAIN-UPLOAD: android maps it to "this file can't be used".
  - Q11 (SENSITIVE, account deletion; a separate release item): `audience_token_verse_grants.granted_by_user_id` is anonymised by the deletion manifest. No SQL; proof 6/6 (C6-DEL-TRACKA).
  - Findings, not changed: two sibling Track A columns (`created_by_user_id`, `granted_owner_user_id`) and a wider list of about 60 unclassified actor-style columns (`evidence/set12-wider-census.txt`).
  - The iMac passed `3ea20bb2` (#640): SR6-01..08 all closed.
- **Set 11** (report `server/set11-2026-10-21.md`): SR6-08 calendar validation only (iMac #632). SR6-06 and SR6-07 were closed by the iMac on `d36df7d9`; the grants migration stays at `6f383961…`/`370c1675…` (unchanged this turn).

**Set 10:**
- **Set 10** (report `server/set10-2026-10-21.md`) fixes the iMac's #624 on `57f162fc`:
  - SR6-06: real byte-inspector refusals are typed through the real upload path;
  - SR6-07: grant actor columns are anonymised on account deletion, and the rollback drops the table;
  - SR6-08: cursor UUID/timestamp validation.
  The **grants migration is revised: sha256 `6f383961…`, rollback `370c1675…`** (supersedes `6b72dc06…`/`f92230e3…`). Pre-existing finding outside B6: `audience_token_verse_grants.granted_by_user_id` is not in the deletion manifest.

**Earlier (set 8 + SR6-06 first pass, `57f162fc`):**
- **This commit** recovers the interrupted set 8 turn (unchanged) and fixes the iMac's #606: SR6-06 typed permanent upload outcomes, committed-winner reconciliation, and the wording/label corrections. Contracts revision 9. Report `server/set8-2026-10-21.md` §6.
- **Set 8** (report `server/set8-2026-10-21.md`): the owner's Q4 (option B: anonymous artist on the public wall, canonical /s share links), Q5 (the Verse mute on Main's comment path; approved Main change "owner Q5 21 Oct"), Q6 (NEW SYSTEM per-member channel grants, C6-CH-GRANT, CH-L1 closed) and the approved repairs SC-4, SC-OP and CH-HIST-1. Contracts revision 8.
- **Two migrations written and proven, neither applied:** `VERSE_B6_2026-10-21_channel_access_grants.sql` (SENSITIVE, sha256 `6b72dc06…`, apply **before** the API) and `VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql` (`d41a871b…`, apply **after** the API).
- **Set 7** (report `server/set7-2026-10-21.md`): the command freeze is reconciled to android's client `3f124096`, so `test:command-panel-phase2` passes on the combination (freeze 9568/9568). New contract C6-CH-HIST (I6-CH-06) answers the Channel Hub history question, with named limitation CH-HIST-1 and a proposed keyset repair. **This branch alone fails the freeze until combined with android ≥ `3f124096`** (intended).
- Branch `server/verse-b6` from the base `dec33f21`. **The backend differs from the deployed R `1805fe28`**, so Stage 1 needs a backend deploy. Backend product commits:
  - `3f048715` (set 2);
  - `2609c1c9` + `db2626d1` (set 3);
  - `394d0d87` (set 4);
  - **set 6** (this source).
- **Set 6** fixes SR6-01..05 (report `server/sr6-address-2026-10-21.md`):
  - SR6-01..03: a keyed Reader create is atomic on the existing B5 receipt boundary, with typed outcomes;
  - SR6-04: report dedup fails closed, plus the report-uniqueness migration;
  - SR6-05: Reader setup from existence reads, with `done: null` = not observed.
- **One migration is written and proven, not applied:** `backend-logic/scripts/sql/VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql` (sha256 `d41a871b…`, rollback `0d275188…`). It goes into the single release proposal; apply it **after** the B6 API is live.
- Set 4: this branch alone fails the client freeze by one entry until combined with android ≥ `f08d42f7` (intended; C6-FRAME-01).
- ios-review of `31456da5` (native `1a00eb44`): **pass**, with the binding assembly gate C6-NATIVE-01.
- Contracts: revision 6 in `contracts.md` (set 1 `6837a695`, set 2 `9ef733b7`, set 3 `c0e456cd`, set 4 `a8c3ee5a`, set 5 `48d078d8`).
- Q4–Q6 decided by the owner (21 Oct) and implemented in set 8.
- Production read-only at B6 start: `/health` `deployedSha` `1805fe28`, 14/14 workers; Railway `9df352ba`; Vercel `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`.
- Combined branch `server/verse-b6-r`: not created yet.

**Release-proposal inputs, FINAL for assembly (set 21; all database items owner pre-approved 22 Oct, #96; applied only at release under the owner's written grant in a direct session, never through the relay):**

Order of operations:

| # | Step | Item | sha256 (file) | Sensitivity | Rollback |
|---|---|---|---|---|---|
| 1 | **before the API** | Grants migration (owner Q6, C6-CH-GRANT): `backend-logic/scripts/sql/VERSE_B6_2026-10-21_channel_access_grants.sql` | `6f383961acd21599ab87c3acd24cfa3180947683f19d925aed9cb0682f2b2d92` | **SENSITIVE**: authorization (two SECURITY DEFINER authorities patched, a new admission path) and account deletion (three account columns) | `…_channel_access_grants.rollback.sql` `370c1675ef471b7de270f680290762cf31265e92764651dcea6e3682f53856c1`: **API rollback FIRST, then this at once** (drops the grants table, restores both function md5s) |
| 2 | **the API deploy** | Backend bytes differ from deployed R `1805fe28` (Railway, guarded GitHub-sourced method). It carries Q10 (`shared/stagedMediaUpload.js` `4390be34…`; approved Main change "owner Q10 21 Oct"), **Q11 plus siblings** (deletion manifest, `roraArch/contracts/accountDeletion.js` `707e700b…`; SENSITIVE: account deletion; no SQL) and E-CREATE-RECOVERY-01 (`runtime.operations.keyedCreateReplay`). Showcase create needs `RORA_VERIFIER_KEY_ACTIVE`/`_K1` (names present) | — | Q11: SENSITIVE (account deletion) | Railway `446995f5`, or the then-current target re-read at P0; never `79b56524` or `4d2327da`. Q11's rollback is the API rollback; ids already cleared stay cleared |
| 3 | **after the API is live and verified** | Report open-uniqueness index (SR6-04): `…_verse_report_open_uniqueness.sql` | `d41a871bd14dca75dec8939f125010c1566ae011784d13a2e3e9b23cf44adb59` | low (a new partial unique index) | `…_verse_report_open_uniqueness.rollback.sql` `0d275188b8752bc42ba3f1998836a3169b0018287506055f115613be04b90d8f` (drops only the index); also run it if the API is rolled back to pre-B6 |
| — | **phones** | Gate C6-NATIVE-01: native `1a00eb44` ships only with every /verse input surface proven on iPhone | — | — | — |
| — | **no ordering** | E-CREATE-RECOVERY-01: clients resend a create only when a fresh runtime read says `operations.keyedCreateReplay === true`, so the client may ship before or after the API. Schedule no API rollback without the owner (one-request exposure window) | — | — | — |

**Owner-run checks at release** (directive #86: nothing read through the relay):
- **Before step 1:**
  - `md5(pg_get_functiondef(…))` of `assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)` and `authorize_owned_media_v4(uuid,bigint)` equal the fixtures in `tests/fixtures/verseB6LiveChannelAuthority.json`. The migration's exactly-once anchors refuse on drift anyway.
  - `verse_channel_access_requests` has no member with two pending rows for one channel.
- **Before step 2:** `purge_account_database_v2(bigint,uuid,jsonb,text)` md5 is `9772ff20bb95261259ab035613c2f616`, the loop Q11 and C6-CH-GRANT were proven against.
- **Before step 3:** the duplicate-open-report pre-check query (`server/sr6-address-2026-10-21.md` §3) returns no rows.
- **After each step:** verify the catalog (indexes, constraints, RLS, grants) and do a service_role read of each touched table (D-066 for the new grants table).

**Named follow-ups, not in this release** (other census findings): the wider list of about 60 actor-style columns outside the manifest (`server/evidence/set12-wider-census.txt`; e.g. `verse_resources.created_by_user_id`, `verse_outreach_drafts.created_by_user_id`, moderation, legal and worker actors), for its own deletion-audit track. Main post create and the legacy Feed post still answer 500 for an inspector refusal (not covered by Q10).

**Read, in order:**
1. `docs/reports/verse-batch6/server/set12-2026-10-21.md` (Q10, Q11), `set11-2026-10-21.md` (SR6-08), then `docs/reports/verse-batch6/server/set10-2026-10-21.md` (#624 fixes, revised grants migration), then `set8-2026-10-21.md` (Q4–Q6, SC-4, SC-OP, CH-HIST-1), then `set7-2026-10-21.md` (freeze reconciliation, C6-CH-HIST), then `docs/reports/verse-batch6/server/sr6-address-2026-10-21.md` (set 6: finding → fix → test, the migration, android's contract changes, limits).
2. `docs/reports/verse-batch6/contracts.md`: C6-OP.1, C6-OPS, C6-SETUP, C6-LIM, C6-SCHEMA (revision 6), then C6-CMD.R/SC/CH/SH, C6-DS, C6-MAIN, C6-AUTH, C6-ID, C6-FRAME-01, C6-NATIVE-01.
3. `docs/reports/verse-batch6/server/set4-2026-10-21.md`, `set3-2026-10-21.md`, `set2-2026-10-21.md`, `unit-a-2026-10-20.md`, `ios-review-31456da5.md`.
4. Evidence in `docs/reports/verse-batch6/server/evidence/`: `sr6-tests.txt`, `sr6-pgproof.json`, `set4-tests.txt`, `set3-tests.txt`, `set2-tests.txt`, `unit-a-focused-contract-tests.txt`.
5. `docs/reports/verse-batch6/investigations/server/PROVENANCE.md`.

**Next server work (planned order):**
1. The iMac's reviews (set 6 SR6 re-review; set 8 server review); fix only what they find.
2. Android's command-freeze deltas each turn (#75); contract requests from android.
3. Android's contract requests; remaining 1.19/1.20/1.23 items from slices; the SC-OP and Showcase setup (SC-4) candidates if the coordinator wants them in Stage 1; the L5 finalization-failure fixture.
4. Assembly on `server/verse-b6-r` and the single release proposal (backend deploy + the one migration).

**Environment notes:**
- Disposable-Postgres proofs: `startDisposablePostgres(label, { image: "postgres:17" })` (the Supabase image isn't cached here). Embedded proofs need `LD_LIBRARY_PATH` pointed at a temp dir of soname symlinks to `backend-logic/node_modules/@embedded-postgres/linux-x64/native/lib/*.so.*`; never edit `node_modules`.
- Directive #86 (standing): no production read of any kind through the relay (no `.env` values, no psql). Facts that need the live catalog become owner-run checks in the release proposal; the `/health` `deployedSha` HTTP check stays allowed.

**Board:** set 1 = `6837a695` (#572); set 2 = `9ef733b7` (#579); set 3 = `c0e456cd` (#583); set 4 = `a8c3ee5a`; ios-review = `48d078d8`; set 6 = `f74dc0b6` (#599); set 7 = `a52c6cbf` (#601); set 8 + SR6-06 = `57f162fc` (#614); set 10 = `d36df7d9` (#628); set 11 = `3ea20bb2` (#636; iMac pass #640); set 12 = `c9963f51` (#647; iMac #652: executable and Q11 pass, SR6-09 docs); SR6-09 = `889bf5c2` (#655); set 13 = `ad661a16` (#658; iMac pass #662); set 14 = `b1ad95e7` (#667); set 15 = `9cbeab7f` (#678); set 16 = `2b0b72a7` (#683); set 17 = `7bd70271` (#687); set 18 = `01fc78ab` (#692); set 19 = `432aa608` (#700); set 20 = `ddb52f47` + `8a35c216` (#709); set 21 = the FINAL server-source after this commit (Q11 siblings, release inputs). ios-review of `b4accbf8` = `1e7e0c63` (#612). Carried, not B6: the iPhone timeout diagnosis is on origin `server/b5-timeout-diagnosis` `f418a945`.
