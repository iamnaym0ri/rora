# MAIN-B5 round 4 assembly receipt (R4)

Server agent, task `server-assemble` (execution `server-mvgvfvnf-5wmo2`), 2026-10-20. **Nothing was deployed or applied.** No production write.

## Inputs

| Input | Commit | Gate |
|---|---|---|
| Base | `648d22c10ccc2b8fc73959def4f2a0720d1ddb83` (`server/main-batch5-r` at round-4 start: round 3's final report after R `1805fe28`) | — |
| Client candidate | `a422d17433a2a1125c9aa6bf6b311393395c81fc` (`android/main-batch5`, #550) | iMac client-review **pass #552** on that exact commit |

No server-source, no ios-source and no Verse-lane commit this round (round3-outcome §2). The iMac's review documents (`ios/main-batch5` `948f0e5a`) are not merged: the coordinator's note says to merge only the candidate. They are cited from that commit.

## What was done

1. `git merge --no-ff a422d174` onto `648d22c1` gives merge `d555c82958f4651456a06bbc06e82ac11abde943`. There was no conflict: `648d22c1` is an ancestor of the candidate, so the merge's root tree equals the candidate's (`3a2f2e4e…`).
2. **Tree proof (B5-4.R.2)** ([tree-verify-r4.txt](tree-verify-r4.txt)): `backend-logic`, `backend-logic/priv-portal-dist`, `rora-frontend/ios`, `rora-frontend/android`, `rora-admin-portal`, `rora-frontend/vercel.json`, `rora-frontend/public/.well-known`, `shared`, `infra`, `embed-worker`, `rora-frontend/public` and the package files are **equal to R `1805fe28`**. Outside `docs/`, R4 differs from R in 11 `rora-frontend` files only: `ServiceNoticeHost.jsx`, `serviceNotice.css`, the store test and 8 opt-in fixture and test files. No Verse-lane path changed; `servicePresentation.js` (`SERVICE_COPY`) and `serviceNoticeStore.js` are unchanged.
3. **Client build check** (`check_go client-build-check`: go): `npm ci` and `npm run build` pass, including the prebuild contracts and the private-data-plane assertion. The fixture-absence verifier passes on `dist`. The built CSS carries the round-4 modal and no resume box. [client-build-check-r4.txt](client-build-check-r4.txt), [fixture-absence-r4.json](fixture-absence-r4.json)
4. **Affected tests:** `node:test` 32/32 across the store, terminal response, dismiss layer and motion preference; the service-error contract passes; Playwright Chromium 8/8. WebKit cannot launch on this host (missing system libraries); the iMac's WebKit and iPhone evidence (#552) covers it. [frontend-tests-r4.txt](frontend-tests-r4.txt)
5. **Legal:** `shared` equals R; the checker reports only the 4 inherited readiness issues; `activationAllowed=false`. [legal-r4.txt](legal-r4.txt)
6. **Production read** (read-only): `/health` `1805fe28` ok 14/14; Railway `9df352ba` the only active deployment; both hosts on `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs` with `gitSource.sha` `1805fe28`; the served CSS is still R's modal. [production-read-r4.txt](production-read-r4.txt), [vercel-production-p0-r4.json](vercel-production-p0-r4.json) (from [vercel-read-r4.mjs](vercel-read-r4.mjs), GET only)
7. [Release proposal round 4](../release-proposal-round4.md): website only (P0, W1, V); rollback `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`.

The build output (`dist`) and `node_modules` are untracked build products; nothing from them was committed.

## Review notes (non-blocking, recorded for the final report)

- The access-denied page (`.rora-service-access`, a separate full-page surface, not the modal) keeps R's colours. It is outside B5-4.01, which names the modal.
- The store's `open()` method remains, but nothing calls it now that the resume button is gone. That is harmless and needs no change this round.
- The iMac's macOS Option-Tab test-portability note is android's to carry (#552); it doesn't change the candidate.
