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

**Current state (2026-10-21, after set 4):**
- Branch `server/verse-b6` from the base `dec33f21`. Backend product changes: `3f048715` (set 2) and `2609c1c9` + `db2626d1` (set 3: mute in Reader/Showcase discussions, report-queue privacy projection and dedupe, pin 409). **The backend differs from the deployed R `1805fe28`**; Stage 1 needs a backend deploy. No migration has been written.
- Set 4 (`394d0d87`): android's Reader frame exit reviewed as correct and the frozen `EXIT_VERSE` reconciled (C6-FRAME-01); cold-entry `identity` on `/verses/resolve/:slug` (C6-ID.F2). **This branch alone fails the freeze by that one entry until combined with android ≥ `f08d42f7`** (intended).
- Contracts: set 4 in `contracts.md` (set 1 `6837a695`, set 2 `9ef733b7`, set 3 `c0e456cd`).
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
