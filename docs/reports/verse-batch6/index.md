# VERSE-B6 Stage 1 evidence index

## Android

**Current: Ink-only client-slice ready for independent paired physical review.** Read [ready report](android/unit-b-ready-2026-10-21.md), [artifact/preservation receipt](android/evidence/unit-b-ready/artifact.json), then [ledger](ledger.md). Historical [slice](android/unit-b-slice-2026-10-21.md) supplies earlier unchanged evidence.

- Product/build e383b293ed7b53cfbf778f4e2d86687e7c3c2b8f; core26908a7f. Server a52c6cbf merged. Mandatory freeze9568/9568, operations18/18, isolation17; final fixture/ordinary builds pass. Browser21 cases with passing evidence (20/21 initial, corrected-label delta3/3, final contrast2/2).
- Q1/Q3 Ink composition, V18 utilities, last-index Exit Verse, continuous/Focus, keyboard/Back/list/Main return and two-config D5 observed on A16 fixture. No paired P2 or independent review yet. Do not expand before slice-review.
- Final ordinary APK893e90ad installed, pulled equal; fixture absent. Owner30/12drafts/0actions/exact journal unchanged. Phone launcher, lock/forward clear. B6-PAUSE-01 closed.
- B6-OBS-01 ancillary log failure repaired with before/after isolated test; foreground failure still visible. B6-OPS-01 create replay paused until backend live. SR6-06 server upload classification remains open. iMac native1a00/C6-NATIVE-01 still required; no native merge here.
- MAIN UI TOUCHED:none. VERSE DIRECTION:D1/D2/D3/D5/D6/D8/D9/D10 scoped; D4/D7/full Studio/other layouts/Q5/history later. NEW SYSTEM:none. Full Menu task/copy/V18 audit remains unitC; this is its initial Ink foundation. activationAllowed=false.
- Preserve unrelated untracked files. Generated fixture module/JSON stay uncommitted. README documents reproduction; no product entrypoint imports fixture.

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
