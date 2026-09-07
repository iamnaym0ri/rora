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
| R0 | **closed** | `cd61599c` | F-01, F-02, F-11, F-19, F-20, F-24, F-46, C-1, C-5, C-7. 156/157 vitest + 10/10 node:test + 181 contract assertions. One pre-existing failure attributed to uncommitted `requireAuth.js` work. |
| R1 | **closed** | `6d3af8dc` | F-09, F-10, F-12, F-13, F-14, F-22, F-23, F-25, F-26, F-33, F-34, F-43, F-44, F-45, F-47; C-2, C-3, C-4, C-6. Contrast measured as ratios; 189/190 vitest. |
| R2 | **closed** | `46c810d7` | F-03…F-08, F-28, F-35, F-36, F-42. Queue 11.24→1.06 screens, 332→90 controls, 9 rows visible. Five viewports + three zoom levels clean. |
| R3 | **closed** | `34ccb919` | F-15, F-16, F-17, F-18, F-21, F-27, F-29, F-30, F-31, F-32. Server-side query contracts + `privQueryContract.js`; readiness verdict; two charts corrected. `verify-r3.mjs` 37/37 in a real browser; 51 new backend contract tests. `PREPARED_2026-09-06_queue_top_confidence.sql` written and deliberately unapplied. |
| R4 | **closed** | `7e174503` | F-37, F-38, F-39, F-40, F-41. Five workspaces from one `destinations.js` index; Control Plane + Operations merged into Operations & Runs with three views and a shared `OperationMeta`; `/control-plane` and `/control-plane/health` redirect; per-page heading, breadcrumb and browser title. `verify-r4.mjs` 25/25, including a 35-URL legacy walk and route/nav parity as sets at all three tiers. |
| R5 | **closed** | `3dd32de8` | Search intent (`@1234` vs `user:1234`), run-history dimensions + exact/correlation lookup, `/search`, Ctrl/Cmd+K palette. Index plans MEASURED against an isolated PostgreSQL 17.6 container at 200k/300k/500k rows — the recon's `lower(username)` shortcut refuted directly, seven justified indexes prepared and unapplied. `verify-r5.mjs` 31/31; 55 new backend tests. Found and fixed a duplicate-React-key defect in the palette. |
| R6 | **closed** | `9c742580` | One privileged stream under `/p/:token`, separate from `/rora/realtime`: contract, hub, cross-instance bus, snapshot watcher, SSE route. Three producers, because a durable row emits nothing. `fetch`+`ReadableStream`, not `EventSource` — no credential in a query parameter. Measured **1 ms** to a second authorized session (target 5 s); 11/11 isolated node:test, 20/20 browser. Mechanism recorded in `live-state-mechanism.md`. No kill switch activated, no policy armed. |
| R7 | **closed** | (this commit) | 44 routes × 3 tiers reconciled (0 mismatches, 0 page errors); 25 screens × 7 viewports; real keyboard/focus/scroll probes; production-boundary test against the built artifact; 64-control mutation review; before/after measured. Two defects found by this phase's own verification and fixed. |

## Closure register

Maintained in `closure-register.md`; final dispositions land in the completion
report. Every F-01…F-47 and C-1…C-7 gets a row.
