# VERSE-B6 Stage 1 evidence index

## Android

**Current: Unit C turn3 stopped by B6-C-FREEZE-02.** Product `ac59d5dc9749d25a0f6bdb27c0630ce565bb4f72`. [Checkpoint](android/unit-c-studio-blocked-2026-10-21.md). V1 real Apply/reload passes all3 layouts; legacy editing and scoped Studio/legacy viewport/palette work are checkpointed. Mandatory isolation17, operations18 pass; freeze9566/9568 differs only in Reader design payloadShape (`designControls:[string]`) and designCustomize helper inventory (`useEffect`). Server reconciliation is required before build/install; no bypass, fresh phone or Unit C slice claim. Complete secondary/role matrix and native Studio/Creator remain after the gate.


**Previous: Unit C second progress, product `68492bf30bf8ae9794ee279d001b6ce4027d776d`.** [Report](android/unit-c-device-2026-10-21.md), [receipt](android/evidence/unit-c-device/verification.json), [ledger](ledger.md). Exact server `ad661a16398d68ed4161e6e840d2ce7a45274da5` merged at `3ed2df9e2`; B6-C-FREEZE-01 closed: mandatory isolation17, operations18/18, freeze9568/9568 and Android build pass without bypass.

Reading Room and Broadsheet use compact phone work rows, readable configured text, contained enlarged composer controls and explicit native root Back. Resources has quiet refresh with access-loss clearing and labelled utility icons; Add Reference opens its existing form. Q10 group edit rereads the persisted metadata after an avatar refusal, never resends the write. 27 Reader/Q10 browser cases and 15 Studio/projection/current-Creator cases carry passing focused evidence. The old layout-picker suite is a documented mismatch with the current describe-first Creator; no Main picker was introduced.

A16: 8 layout/palette/scale journeys (84 captures), 12 home/Resource supplements, 4 final filter captures; 549 receipt checks. Reading Room shelf positions restore exactly; new-root Menu/hardware exits return Main; discussion/composer/Menu-search/Add Reference fields stay within474px with outer0. Final ordinary `8716476c…` restored/pulled equal, all152 assets match, fixture absent. Account30/12drafts/0actions and retained rows/local storage unchanged; sign-in/push cookie hashes retained, secure CSRF session token renewed and explicitly recorded. Launcher; keyboard/lock/forwards clear. This is the Android component of P2; Unit C iPhone review remains open.

**Unit B passed** at exact `a4662cfa` in iMac #660, review docs `d04facd092557ac0294d73f64e8a9ce9c87196a9`; SLICE-01..05 closed. This does not clear Unit C. Next: V1/unbound Studio editing round-trips, native Studio/Creator inputs, complete secondary/Resource task and role checks, then Unit C physical slice review. Unit C iPhone evidence/owner acceptance remain pending; no Stage 1 delivery claim.

VERSE DIRECTION: D1/D2/D3/D4/D5/D6/D7/D8/D10, scoped evidence in report. MAIN UI TOUCHED: “owner Q10 21 Oct” only this turn; Q5 carried unchanged. NEW SYSTEM: none. No deployment, migration, native or signing change.

Prior: [first Unit C checkpoint](android/unit-c-reader-2026-10-21.md), [colour class](android/command-state-colors-2026-10-21.md), [containment](android/command-containment-2026-10-21.md), [large text](android/a16-large-text-2026-10-21.md), [long visits](android/long-visit-slice-2026-10-21.md), [Set8/Q5](android/set8-slice-fix-2026-10-21.md), [Ink ready](android/unit-b-ready-2026-10-21.md), [source map](android/source-map.md).

## server

**Current state (2026-10-21, after set 14):**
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

**Board:** set 1 = `6837a695` (#572); set 2 = `9ef733b7` (#579); set 3 = `c0e456cd` (#583); set 4 = `a8c3ee5a`; ios-review = `48d078d8`; set 6 = `f74dc0b6` (#599); set 7 = `a52c6cbf` (#601); set 8 + SR6-06 = `57f162fc` (#614); set 10 = `d36df7d9` (#628); set 11 = `3ea20bb2` (#636; iMac pass #640); set 12 = `c9963f51` (#647; iMac #652: executable and Q11 pass, SR6-09 docs); SR6-09 = `889bf5c2` (#655); set 13 = `ad661a16` (#658; iMac pass #662); set 14 = the server-source after this commit (freeze reconciliation 4). ios-review of `b4accbf8` = `1e7e0c63` (#612). Carried, not B6: the iPhone timeout diagnosis is on origin `server/b5-timeout-diagnosis` `f418a945`.
