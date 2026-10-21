# VERSE-B6 index

One section per role, each kept current by its owner so a fresh session can resume from it. Contracts: `docs/reports/verse-batch6/contracts.md` (server, ids `C6-…`). Ledger: `docs/reports/verse-batch6/ledger.md` (android). Deep report: `docs/batch6/verse-deep-report.md`.

## server

**Current state (2026-10-21, after set 4 and the first ios-review):**
- Branch `server/verse-b6` from the base `dec33f21`. Backend product changes: `3f048715` (set 2) and `2609c1c9` + `db2626d1` (set 3: mute in Reader/Showcase discussions, report-queue privacy projection and dedupe, pin 409). **The backend differs from the deployed R `1805fe28`**; Stage 1 needs a backend deploy. No migration has been written.
- Set 4 (`394d0d87`): android's Reader frame exit reviewed as correct and the frozen `EXIT_VERSE` reconciled (C6-FRAME-01); cold-entry `identity` on `/verses/resolve/:slug` (C6-ID.F2). **This branch alone fails the freeze by that one entry until combined with android ≥ `f08d42f7`** (intended).
- ios-review of `31456da5` (native `1a00eb44`): **pass** with the binding assembly gate C6-NATIVE-01 (every /verse input surface proven on iPhone before the native hold ships). Report `server/ios-review-31456da5.md`.
- Contracts: set 5 in `contracts.md` (set 1 `6837a695`, set 2 `9ef733b7`, set 3 `c0e456cd`, set 4 `a8c3ee5a`).
- With the owner: C6-AUTH.Q1 (public Showcase wall); the proposals in set3 report section 5 (Main-seam mute; NEW SYSTEM channel grants for CH-L1).
- Production read-only at B6 start: `/health` `deployedSha` `1805fe28`, 14/14 workers; Railway `9df352ba`; Vercel `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`.
- Combined branch `server/verse-b6-r`: not created yet.

**Read, in order:**
1. `docs/reports/verse-batch6/server/set4-2026-10-21.md` (frame exit review, cold-entry identity), then `set3-2026-10-21.md` (backend changes, android's list, decisions, proposals, status, limits).
2. `docs/reports/verse-batch6/contracts.md` set 3: C6-CMD.R/SC/CH/SH (every panel control in all three recipes), C6-SETUP, C6-DS, C6-OPS, C6-LIM, C6-MAIN, C6-AUTH (Q1), C6-ID (F1–F4), C6-SCHEMA.
3. `docs/reports/verse-batch6/server/set2-2026-10-21.md`, `unit-a-2026-10-20.md`.
4. Evidence: `docs/reports/verse-batch6/server/evidence/` (`unit-a-focused-contract-tests.txt`, `set2-tests.txt`, `set3-tests.txt`, `set4-tests.txt`).
5. `docs/reports/verse-batch6/investigations/server/PROVENANCE.md`.

**Next server work (planned order):**
1. Act on the owner's answers: C6-AUTH.Q1 (B or C, source-only); the Main-seam mute; CH-L1 grants (a migration only if approved).
2. Answer android's contract requests and the iMac's server review of `6837a695..` (this delta included); fix what they find.
3. Remaining 1.19/1.20/1.23 backend items surfaced by slices; L5 finalization-failure fixture.
4. Assembly on `server/verse-b6-r` and the single release proposal (backend deploy; no migration so far).

**Environment note:** disposable-Postgres proofs here need `LD_LIBRARY_PATH` pointed at a temp dir of symlinks to `backend-logic/node_modules/@embedded-postgres/linux-x64/native/lib/*.so.*` (sonames missing); never edit `node_modules`.

**Board:** set 1 = `6837a695` (#572); set 2 = `9ef733b7` (#579); set 3 = `c0e456cd` (#583); set 4 = the server-source after `394d0d87`. Carried, not B6: the iPhone timeout diagnosis is on origin `server/b5-timeout-diagnosis` `f418a945`.
