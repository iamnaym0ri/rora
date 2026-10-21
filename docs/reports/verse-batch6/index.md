# VERSE-B6 Stage 1 evidence index

## Android

**Current: first Unit C client-progress.** [Reader homes/task/Q10 report](android/unit-c-reader-2026-10-21.md). Exact server c9963f51 merged; Reading Room and Broadsheet phone compositions added on the proven frame. Final A16 receipts follow below. Prior Ink slice evidence is carried except the documented common task copy/navigation fixes.

**Current corrective Ink-only client-slice: I6-SLICE-05 colour class.** Read the [report](android/command-state-colors-2026-10-21.md), [receipt and hashes](android/evidence/command-state-colors/verification.json), then [ledger](ledger.md). Executable/build `f5e58bc76cb78325fad2ad48547226fac0f3d7e6`; the publication adds docs/evidence only. Product delta from reviewed33140e42 is two CSS files; no server merge or Unit C expansion.

- B6-1.16/.24: 348 literal Command colour declarations and 14 text-opacity declarations mapped to Reader-only scheme tokens. Non-Reader fallbacks reconstruct exactly; fonts/geometry/handlers unchanged. Preview alpha and chart visibility preserved. Dark placeholder fixed as part of the class sweep.
- I:4/4 browser configurations, 56 surfaces, 1,168 composited text-role checks. Native A16: same 56 surfaces and 1,168 roles, 76 captures. Cream/dark at100/200%, no contrast or inset failures. Cream failed body12.37:1 (was1.21); minimum all roles6.34 cream/7.59 dark.
- Ordinary APK786497d3 installed/pulled equal; fixture absent, 152 assets scanned, scale cleared. Account30/12drafts/0actions, exact journal rows and durable values preserved. Launcher; keyboard/lock/forwards clear. Mandatory isolation17/operations18/freeze9568 pass. Receipt 394 checks.
- iMac #643 (`b10e9159`) closed SLICE-01–04. Only current colour-delta review gates Unit B. I6-C-CMD-01 engineering copy/legacy worded controls stays Unit C. No owner acceptance. Latest iPhone peer baseline26drafts+3failed; no fresh iPhone claim here.
- VERSE DIRECTION:D2/D5/D8; D10 preserved. MAIN UI TOUCHED:none this turn; carried owner Q5 21 Oct only. NEW SYSTEM:none.

Previous evidence: [containment/SLICE-04](android/command-containment-2026-10-21.md), [A16 large text/SLICE-03](android/a16-large-text-2026-10-21.md), [long visits/SLICE-02](android/long-visit-slice-2026-10-21.md), [Set8/SLICE-01/Q5](android/set8-slice-fix-2026-10-21.md), [Ink ready slice](android/unit-b-ready-2026-10-21.md), [Unit A source map](android/source-map.md). Unchanged evidence carries by source equality; historical pending-review statements in those checkpoints are superseded by the current paragraph above.

## server

**Current state (2026-10-21, after set 12):**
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

**Release-proposal inputs so far (for `server-assemble`):**
1. The grants migration (Q6), applied **before** the API deploy: `server/set10-2026-10-21.md` §2 (revised; SENSITIVE: authorization + account deletion; rollback = API first, then drop).
2. Backend deploy: backend bytes differ from `1805fe28`. Production has `RORA_VERIFIER_KEY_ACTIVE`/`_K1` (names checked), which Showcase create now needs.
3. The report-uniqueness migration, applied **after** the API: `server/sr6-address-2026-10-21.md` §3. Sensitivity low.
4. Gate C6-NATIVE-01: native `1a00eb44` only with every /verse input surface proven on iPhone.
5. Client contract: Reader and Showcase create resends become safe only once the B6 backend is live.
6. **Separate SENSITIVE item (account deletion), owner Q11:** the manifest anonymises `audience_token_verse_grants.granted_by_user_id`; it ships with the API bytes, needs no SQL, and its rollback is the API rollback (`server/set12-2026-10-21.md` §3).
7. Approved Main change "owner Q10 21 Oct" ships with the API bytes (C6-MAIN-UPLOAD). Android's copy mapping must be in the same release so Main shows "this file can't be used".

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
- For read-only production probes, extract only the `DATABASE_URL` line from the backend `.env` (never source the whole file).

**Board:** set 1 = `6837a695` (#572); set 2 = `9ef733b7` (#579); set 3 = `c0e456cd` (#583); set 4 = `a8c3ee5a`; ios-review = `48d078d8`; set 6 = `f74dc0b6` (#599); set 7 = `a52c6cbf` (#601); set 8 + SR6-06 = `57f162fc` (#614); set 10 = `d36df7d9` (#628); set 11 = `3ea20bb2` (#636; iMac pass #640); set 12 = the server-source after this commit (Q10, Q11). ios-review of `b4accbf8` = `1e7e0c63` (#612). Carried, not B6: the iPhone timeout diagnosis is on origin `server/b5-timeout-diagnosis` `f418a945`.
