# VERSE-B6 index

One section per role, each kept current by its owner so a fresh session can resume from it. Contracts: `docs/reports/verse-batch6/contracts.md` (server, ids `C6-…`). Ledger: `docs/reports/verse-batch6/ledger.md` (android). Deep report: `docs/batch6/verse-deep-report.md`.

## server

**Current state (2026-10-21, after `server-continue-after-source`):**
- Branch `server/verse-b6` from the base `dec33f21`. Backend product change at `3f048715` (Reader/Showcase setup wiring, Reader create replay, one Verse display name, archive identity screening). **The backend now differs from the deployed R `1805fe28`**: the Stage 1 release will need a backend deploy. No migration has been written.
- Contracts: set 2 in `contracts.md` (set 1 was `6837a695`).
- Open owner question: C6-AUTH.Q1 (public Showcase wall). Nothing changes until it is decided.
- Production read-only at B6 start: `/health` `deployedSha` `1805fe28`, 14/14 workers; Railway `9df352ba`; Vercel `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`.
- Combined branch `server/verse-b6-r`: not created yet.

**Read, in order:**
1. `docs/reports/verse-batch6/server/set2-2026-10-21.md`: this turn's backend changes, android's client list, the owner question, status by ID, limits.
2. `docs/reports/verse-batch6/contracts.md`: set 2 (C6-REG, C6-ID with F1–F4, C6-CMD with L1–L13, SC-1, SC-2, C6-SETUP, C6-SAVE, C6-OP, C6-MAIN traced both ways, C6-AUTH with Q1, C6-SCHEMA).
3. `docs/reports/verse-batch6/server/unit-a-2026-10-20.md`: baseline, production receipt, imports.
4. Evidence: `docs/reports/verse-batch6/server/evidence/` (`unit-a-focused-contract-tests.txt`, `set2-tests.txt`).
5. `docs/reports/verse-batch6/investigations/server/PROVENANCE.md`: the historical Reader investigation.

**Next server work (planned order):**
1. Act on the owner's C6-AUTH.Q1 answer (B or C are source-only).
2. Channel Hub per-control map and contracts (unit D, with the iMac's 1.12 inventory); the Showcase per-control completion states (unit E).
3. Answer android's contract requests from unit B (F2: the earliest payload carrying the display name, if the loading title needs it).
4. Any further 1.17/1.19/1.23 backend repairs found by android's slices or the iMac's reviews; L5 finalization-failure fixture.
5. Assembly on `server/verse-b6-r` and the release proposal (backend deploy, no migration so far).

**Board:** set 1 = server-source `6837a695` (#572); set 2 = the server-source after `3f048715`. Carried, not B6: the iPhone timeout diagnosis is on origin `server/b5-timeout-diagnosis` `f418a945`.
