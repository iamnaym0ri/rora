# VERSE-B6 index

One section per role, each kept current by its owner so a fresh session can resume from it. Contracts: `docs/reports/verse-batch6/contracts.md` (server, ids `C6-…`). Ledger: `docs/reports/verse-batch6/ledger.md` (android). Deep report: `docs/batch6/verse-deep-report.md`.

## server

**Current state (2026-10-20, after `server-start`):**
- Branch `server/verse-b6` from the base `dec33f21` (trees proven equal to `7e5e51fa`; deployed R `1805fe28` runs the same `backend-logic` tree `f294d256`). Combined branch `server/verse-b6-r` not created yet.
- Production read-only at the start of B6: `/health` `deployedSha` `1805fe28`, 14/14 workers; Railway `9df352ba` SUCCESS; Vercel `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN` on both hosts.
- No backend product change yet. One stale backend test repaired (`showcaseLayoutSelectionContract.mjs`, 9/9).
- No migration written or proposed.

**Read, in order:**
1. `docs/reports/verse-batch6/server/unit-a-2026-10-20.md`: baseline, production receipt, imports, tests, status by ID, limits.
2. `docs/reports/verse-batch6/contracts.md`: contract set 1 (C6-REG, C6-ID, C6-CMD with the L1–L13 re-trace, C6-SAVE, C6-OP, C6-MAIN, C6-AUTH, C6-SCHEMA).
3. `docs/reports/verse-batch6/investigations/server/PROVENANCE.md`: the imported (historical, `ce477fc6`) Reader investigation.

**Next server work (planned order):**
1. B6-1.17 backend wiring: Reader setup tasks get `commandId`s (L1), one server setup projection for Reader (and Showcase in the panel) with the Channel Hub derivation scoped to Channel Hub (L2, SC-1), `share-reader` persisted as an outcome (L3), empty archive description semantics (L8).
2. B6-1.11: Reader work-create replay safety, option (a) of C6-OP.1, with an isolated ambiguous-response fixture.
3. B6-1.19: one display-name rule for the Reader runtime and the invite event (C6-ID.F1, F3); check F2 with android.
4. C6-AUTH.Q1 (public Showcase wall vs B5 privacy modes and U9).
5. Contract revisions 2 and 3: Channel Hub (unit D) and Showcase (unit E) per-control maps; two-direction Main traces (B6-1.20–1.22).

**Board:** unit A handoff = `server-source` from `server-start` (this commit range). Carried, not B6: the iPhone timeout diagnosis is on origin `server/b5-timeout-diagnosis` `f418a945`.
