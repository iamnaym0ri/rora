# MAIN-B5 server unit 4: background refresh, native title font, release proposal draft

**Branch:** `server/main-batch5`. This continues server-source #342 (`795734ee`).
**Status:** consumable **server-source**, not the complete backend candidate. Server-complete waits for the iMac's re-review of the bundle and the owner's C5-14.2 decision. Nothing is deployed, migrated or installed. This report claims no review or owner acceptance.

**Commits:**

| Commit | Contents |
|---|---|
| `4ac457d0` | The refresh revalidation, the Predefined shelf through the route, and the native title font in packets |
| The documentation commit after it | Contracts, the proposal-quality release steps, the read-only verification script, the native-discussion 304 regression test and evidence. Its exact ID is in the board handoff. |

Contracts: [C5-2.2 / C5-16.7 and C5-8.1](../contracts.md). Release proposal draft: [release-steps-draft.md](release-steps-draft.md).

## B5-02.2 / B5-16.7: background-refresh contracts (C5-2.2 / C5-16.7)

**Matched against what android shipped** (`origin/android/main-batch5` `5a4dbd26`):
- `useBackgroundRefresh` polls every 30 s while visible;
- focus, visibility and resume each refresh, coalesced to 5 s, with no overlap and nothing while hidden;
- its users are the Main comment window, the Library and the Profile/Connections activity deck.

No new route is needed. Each refresh re-reads the surface's existing read route, and the server makes an unchanged re-read cheap with `ETag` and `304`.

| Route | Before B5 | Now | Evidence |
|---|---|---|---|
| `GET /verses/discover` (Library) | **Never 304:** the body carries a per-request `traceId`, so every response's Express ETag differed | Content ETag `W/"c5-…"` over the body **without** `traceId`. An unchanged catalog → `304`; a changed one → `200` with a new ETag. | `mainBatch5Refresh.test.mjs`; it fails without the fix |
| `GET /rora/main/profile/verses/:verseId/comments` | 304 (Express weak ETag) | unchanged | `mainBatch5Refresh.test.mjs` |
| `GET /verses/:id/reader/works/:workId/discussion`, `GET /verses/:id/showcase/works/:workId/discussion` | 304 (no per-request field) | unchanged | `mainBatch4NativeReplies.test.mjs`, new test, through the real Reader and Showcase routers |
| `GET /rora/main/feed/posts/:postId/interactions`, `GET /rora/main/profile/:userId/activity` | 304 (plain `res.json`, no per-request field) | unchanged | Read from the handlers; same Express path as the tested routes |

**How the 304 reaches the client:**
- These reads carry no `Cache-Control`, and the client doesn't send `no-store` on them. The WebView's HTTP cache therefore revalidates with `If-None-Match` by itself, and axios sees `200` with the cached body, so no client change is needed.
- `ETag` is not in the CORS `exposedHeaders`, so the contract tells clients not to hand-roll conditional requests. I left `server.js` unchanged; exposing the header is available on request.

## B5-08.1: native title font (C5-8.1)

- Joined-feed packets (the feed and the single-packet route) now carry `verse.identity.nativeFontFamily`. It is the Verse's display font from its design or theme tokens, else `null`.
- The rule is one shared helper, `roraArch/contracts/verseNativeFont.js`, extracted unchanged from the Verse membership payload. Feed titles and the Verse's native screens therefore resolve the same font.
- Predefined Verses keep `verse.fontClass`. Client rule: `fontClass`, else `nativeFontFamily`, else the Main font, for titles only.
- Evidence: `mainBatch5Refresh.test.mjs` (C5-8.1).

## C5-12 correction: the route refused the Predefined shelf

`GET /verses/discover?section=predefined` answered `400 Invalid catalog section`: the route's allow-list predated the shelf, although the model and contract supported it. The route now accepts exactly `LIBRARY_SECTIONS`. Evidence: `mainBatch5Refresh.test.mjs`, which fails without the fix.

**Verse-lane file touched (minimal, declared):** `backend-logic/verseArch/verseService.js` `discoverVerses`. Two imports, the allow-list now `LIBRARY_SECTIONS`, and the ETag set before `res.json` (+10/−4 lines).

## Release proposal draft (B5-R.2 groundwork)

[release-steps-draft.md](release-steps-draft.md) is now at proposal quality. It has the decision split, R's identity and tree differences, the migrations with full sha256 and sensitivity, the order (P0 → D1 → D2 → D3 → B1 → D4 if approved → W1 → V), the website steps, App Links verification for signer 2883ac87, post-deploy probes, and rollback to Railway `19ff295a` plus the Vercel deployment noted at P0.

**New:** `backend-logic/scripts/sql/MAIN_B5_verify_readonly.sql`, a SELECT-only check script with one row per check.
- **Run against the live catalog** in a READ ONLY transaction, rolled back ([evidence](evidence/verify-readonly-pre-release.txt)):
  - D1–D4 all read `f` (not applied);
  - the D3 duplicate preflight reads `t`;
  - the invariants read `t`.
- The first draft's grant invariant was wrong. It assumed anon and authenticated have no SELECT on `content_reports`, but the live catalog shows they do (RLS guards the rows). The invariant now compares against the exact privilege signature read on 2026-10-17. B5 changes no grant.

**Admin-portal build (A1), unresolved:**
- The B5 portal screens (C5-6.3, C5-1.5) go live only once `backend-logic/priv-portal-dist` is rebuilt from `rora-admin-portal`.
- `check_go("admin-portal-build …")` answered **`go:false`**: this task allows no side effects. So I didn't build.
- The proposal makes A1 an assembly step (or an owner direct-session step) before B1.

**Live reads (read-only):**
- `/health` `deployedSha=4bc50183…`;
- both website hosts serve the association files `200 application/json` without the B5 changes;
- a Discordbot `/s/` request gets the SPA today.

## Verification

- **B5 Vitest set:** 38 files, **810 tests pass** ([log](evidence/vitest-unit4.txt)). `privPortalMount` (node:test) 10/10.
- **Whole backend Vitest run versus base `ce477fc6`** ([comparison](evidence/vitest-full-vs-base-unit4.txt)): **no file or test fails on B5 that passes on base.** The remaining failures are inherited; most of those files can't load without production environment.
- **Legal:** `checkLegalRelease.mjs` shows only the four inherited readiness issues; `activationAllowed=false`. `4ac457d0` refreshed the two changed bound files (`verseArch/verseService.js`, `roraArch/services/verseMembershipPayloadService.js`).
- No production write. The catalog read used a READ ONLY transaction, and the website and API reads were plain GETs.

## Open

- **C5-14.2:** the owner's decision (P1–P4). Not implemented, by instruction.
- **3-attachment limit:** the owner's decision. The current limit is kept.
- **A1 portal build:** at assembly, or in the owner's direct session.
- **Server-complete:** after the iMac's re-review of this bundle and the 14.2 decision.
