# VERSE-B6 Stage 1 evidence index

## Android

Managed worktree `C:\rw\main-b4`, branch `android/verse-b6`. Resume at [Unit B operations/native integration](android/unit-b-operations-2026-10-21.md) and [ledger](ledger.md). Source **3f124096e7328945c68c3eb247a4b269b071f8b1**; recovered operations2698fa6a and exact server set4 a8c3ee5a merged at f1e73cd79. Client progress only; Ink home still held for the owner.

- Existing runtime repairs: create UUID/exact payload retained without automatic resend or expiry; long prose stored once; setup progress/real command destinations; canonical share URL; identity/notes and curator/favourites partial outcomes; dirty guards; native muted controls; access-denial clearing. `emitVerseEnter` retained.
- Consumed iMac31456da5 native frame contract: Ink, Focus, sheets and Command Panel use visible height/top once, contained focus reveal and no double bottom inset. Cold entry uses navigation seed → authorized resolve identity → neutral title; native font stays on the name. C/I only; I6-NATIVE-02 and C6-NATIVE-01 physical gate remain.
- Build: generic recipe isolation repaired and passes; operations18/18. Freeze9516/9527 still blocks Vite/APK: feature-work addition, view-setup embedded destination, imported setup-policy helper. EXIT_VERSE is resolved by server. Server must reconcile the current exact client. No APK/install/bypass.
- [Evidence](android/evidence/unit-b-operations/verification.json): browser and Node verification, exact phone baseline/preservation. Android Main→Aesthetic→exit study preserved account30/12drafts/0actions; APK398947a5 and signer2883ac87 unchanged. Resumed status still launcher/baseline; background journal read timed out, so no new count claim. No forwards or lock.
- B6-OPS-01: unknown create without returned id stays paused. Server set2 defines explicit keyed replay but deployment and concurrent-submission limits require reconciliation before enabling it; no title-match false receipt.
- Do not merge/release native1a00 as keyboard-complete: server NR-1 requires iPhone focus evidence for all Verse input classes. No other layout expansion before the first slice passes. Finish Ink home after owner direction; then build/install and complete both-phone journey proof.
- MAIN UI TOUCHED: none. VERSE DIRECTION: D1/D2/D3/D5/D6/D8/D9/D10 advanced with the report's scoped proof. NEW SYSTEM: none. Only changed frontend legal binding refreshed; activationAllowed=false.
- History: [frame](android/unit-b-frame-2026-10-20.md), [Unit A](android/unit-a-2026-10-20.md), [source map](android/source-map.md), [baseline phone](android/unit-a-phone-2026-10-20.md), [import provenance](investigations/android/provenance.md). Preserve output/ and .playwright-cli/ scratch.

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
