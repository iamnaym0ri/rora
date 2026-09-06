# Admin portal repair — execution progress

Brief: `docs/parkingLot.md` · Recon: `docs/reports/admin-portal-recon-2026-09-06/`
Started 6 September 2026.

## Baseline (verified at start)

* HEAD `c319b540` — the recon commit. Only commit since the recon's recorded
  baseline `4fc7df43`.
* `rora-admin-portal/` and `backend-logic/priv-portal-dist/` are **clean and
  unchanged** since the recon; every recon measurement still applies.
* Working tree carries 252 dirty files of unrelated work. Three are
  admin-adjacent and **must not be touched**: `realtimeArch/realtimeRoutes.js`,
  `realtimeArch/realtimeEmit.js`, `moderationArch/moderation/readFilter.js` —
  all carry in-flight account-lifecycle/legal changes. R6 therefore builds the
  privileged stream as a **separate** module rather than editing those.
* Dev/preview port: 4174 occupied by a stale `rora-frontend` preview; 4173,
  4177, 4178, 5173 also held. Using **4185**, made configurable.

## Checkpoints

| Phase | State | Commit | Notes |
|---|---|---|---|
| R0 | **closed** | (this commit) | F-01, F-02, F-11, F-19, F-20, F-24, F-46, C-1, C-5, C-7. 156/157 vitest + 10/10 node:test + 181 contract assertions. One pre-existing failure attributed to uncommitted `requireAuth.js` work. |
| R1 | in progress | — | shared visual and interaction system |
| R2 | not started | — | |
| R3 | not started | — | |
| R4 | not started | — | |
| R5 | not started | — | |
| R6 | not started | — | |
| R7 | not started | — | |

## Closure register

Maintained in `closure-register.md`; final dispositions land in the completion
report. Every F-01…F-47 and C-1…C-7 gets a row.
