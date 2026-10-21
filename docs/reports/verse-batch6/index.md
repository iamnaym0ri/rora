# VERSE-B6 Stage 1 evidence index

## Android

**PAUSED CHECKPOINT: fixture remains installed; ordinary restoration denied by owner pause.** Read [Unit B slice report](android/unit-b-slice-2026-10-21.md), [artifact receipt](android/evidence/unit-b-slice/artifact.json), [paused phone status](android/evidence/unit-b-slice/paused-device-status.json), then [ledger](ledger.md).

- Worktree C:/rw/main-b4, branch android/verse-b6. Product/build source b5718418c9f232f2265647a4dfb1d47dc0ecf3d8. Server exact a52c6cbf merged; freeze9568/9568, operations18/18, isolation17 clean. Browser19/19 plus final theme3/3. Final ordinary mobile build succeeds.
- Q1/Q3 Ink home, compact work/Discuss/More, unknown setup/review truthfulness implemented. Android physical Main→Ink→work→discussion keyboard→Menu/editor→Back→Main and two-config D5 evidence captured. iPhone and independent paired review pending. No client-slice published yet because final preservation is blocked.
- Installed fixture APK88754699ccc474e5f9456a802f64f5913672ed4b6d46c03718feeea515a9e948 uses isolated b6-reader-fixture.local; not a release artifact. Phone on launcher, lock/forward clear. Ordinary APK a0a233ca14948c43ef894bb2b7b10d4017f2772cd293deea1ac544c39f4bd5fd at output/b6-unit-b-ordinary.apk is ready, clean of fixture code; NOT installed. Owner before: account30/12drafts/0actions; final owner read pending restoration.
- First resumed action: fresh lock/readiness + check_go, verify source/hash, upgrade in place with prepared ordinary APK, prove installed bytes and account/session/journal, then publish Ink-only client-slice for iMac. Do not redo implementation. Native1a00 remains withheld pending C6-NATIVE-01; iMac tests it with this slice.
- B6-OBS-01: fixture telemetry503 exposed global ancillary-failure notice; unitC audit required. Create remains same-key/exact-payload paused until backend live. Full Menu/Studio/other layouts/Q5/history remain later scope; no expansion before unitB review.
- MAIN UI TOUCHED: none. VERSE DIRECTION D1/D2/D3/D5/D6/D8/D9/D10 scoped evidence; D4/D7 pending. NEW SYSTEM:none. activationAllowed=false. Preserve unrelated output/ and .playwright-cli/; generated fixture module/JSON are disposable uncommitted inputs, README documents regeneration.
- History: [operations](android/unit-b-operations-2026-10-21.md), [frame](android/unit-b-frame-2026-10-20.md), [Unit A](android/unit-a-2026-10-20.md), [source map](android/source-map.md), [baseline](android/unit-a-phone-2026-10-20.md), [import](investigations/android/provenance.md).

## server

**Current state (2026-10-21, after set 7):**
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
- With the owner: Q4–Q6 (C6-AUTH.Q1 public Showcase wall; the Main-seam mute; NEW SYSTEM channel grants for CH-L1), untouched.
- Production read-only at B6 start: `/health` `deployedSha` `1805fe28`, 14/14 workers; Railway `9df352ba`; Vercel `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`.
- Combined branch `server/verse-b6-r`: not created yet.

**Release-proposal inputs so far (for `server-assemble`):**
1. Backend deploy: backend bytes differ from `1805fe28`.
2. The report-uniqueness migration: order, pre-check, verification and rollback in `server/sr6-address-2026-10-21.md` §3. Sensitivity low, listed for the owner's decision.
3. Gate C6-NATIVE-01: native `1a00eb44` only with every /verse input surface proven on iPhone.
4. Client contract: Reader create resends become safe only once the B6 backend is live.

**Read, in order:**
1. `docs/reports/verse-batch6/server/set7-2026-10-21.md` (freeze reconciliation, C6-CH-HIST), then `docs/reports/verse-batch6/server/sr6-address-2026-10-21.md` (set 6: finding → fix → test, the migration, android's contract changes, limits).
2. `docs/reports/verse-batch6/contracts.md`: C6-OP.1, C6-OPS, C6-SETUP, C6-LIM, C6-SCHEMA (revision 6), then C6-CMD.R/SC/CH/SH, C6-DS, C6-MAIN, C6-AUTH, C6-ID, C6-FRAME-01, C6-NATIVE-01.
3. `docs/reports/verse-batch6/server/set4-2026-10-21.md`, `set3-2026-10-21.md`, `set2-2026-10-21.md`, `unit-a-2026-10-20.md`, `ios-review-31456da5.md`.
4. Evidence in `docs/reports/verse-batch6/server/evidence/`: `sr6-tests.txt`, `sr6-pgproof.json`, `set4-tests.txt`, `set3-tests.txt`, `set2-tests.txt`, `unit-a-focused-contract-tests.txt`.
5. `docs/reports/verse-batch6/investigations/server/PROVENANCE.md`.

**Next server work (planned order):**
1. The owner's Q4–Q6 answers (directive #77): Q4 option B (public wall; anonymous artist rule; canonical /s/verse share); Q5 the Verse mute on Main's comment path (approved Main UI change, "owner Q5 21 Oct"); Q6 per-member channel grants (migration + D-066 read). Then the SC-4 and SC-OP candidates.
2. The iMac's delta re-review of set 6; fix only what it finds.
3. Android's contract requests; remaining 1.19/1.20/1.23 items from slices; the SC-OP and Showcase setup (SC-4) candidates if the coordinator wants them in Stage 1; the L5 finalization-failure fixture.
4. Assembly on `server/verse-b6-r` and the single release proposal (backend deploy + the one migration).

**Environment notes:**
- Disposable-Postgres proofs: `startDisposablePostgres(label, { image: "postgres:17" })` (the Supabase image isn't cached here). Embedded proofs need `LD_LIBRARY_PATH` pointed at a temp dir of soname symlinks to `backend-logic/node_modules/@embedded-postgres/linux-x64/native/lib/*.so.*`; never edit `node_modules`.
- For read-only production probes, extract only the `DATABASE_URL` line from the backend `.env` (never source the whole file).

**Board:** set 1 = `6837a695` (#572); set 2 = `9ef733b7` (#579); set 3 = `c0e456cd` (#583); set 4 = `a8c3ee5a`; ios-review = `48d078d8`; set 6 = `f74dc0b6` (#599); set 7 = the server-source after this commit. Carried, not B6: the iPhone timeout diagnosis is on origin `server/b5-timeout-diagnosis` `f418a945`.
