# MAIN-B5 round 4 release proposal for combined R4 (website only)

**This is a proposal. Nothing in it has been deployed or applied.** The server agent wrote it at round-4 assembly (2026-10-20). The owner decides it **as one bundle**: one approval covers every step below.

Round 4 changes one thing, the connection modal (B5-4.01, B5-4.02). Only the shared web client changed. **There is no Railway deploy, no SQL, no environment or configuration change, and no admin-portal build.** The API stays on Railway `9df352ba` (R `1805fe28`), whose backend tree equals R4's.

Production is applied only under the owner's grant, usually a direct server session. The relay never deploys, changes environment variables or runs production SQL. Steps marked **[operator]** are for that session.

**Rollback target:** website Vercel `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs` (R `1805fe28`), read again at P0. The API is not touched. **Never redeploy** `79b56524` or `4d2327da`.

## 0. The decision

| Decision | Steps | What the owner approves |
|---|---|---|
| **One approval, round 4** | P0, W1, V | One deliberate Vercel production deployment of R4's exact `rora-frontend` source. Nothing else. |
| **Not in this bundle** | — | No Railway deploy (B1), no SQL, no environment, secret, worker, domain or project-setting change. Git deploys stay disabled. |

## 1. What R4 is

| Item | Value |
|---|---|
| **R4** | The commit at the head of `server/main-batch5-r` that carries this file. The `combined-source` handoff gives it exactly, because a file cannot contain its own hash. History on top of `648d22c1` (round 3's final-report commit after R `1805fe28`): `d555c829` merges client `a422d174` (`--no-ff`), then one docs commit (this proposal and the assembly evidence). No server, iOS or Verse-lane commit. |
| **Input** | Client candidate `a422d17433a2a1125c9aa6bf6b311393395c81fc` (`android/main-batch5`): iMac client-review **pass #552** (exact commit, delta from R, with an iPhone dev-build check). Its implementation commit is `c64ac0cb`; `a422d174` adds Android evidence docs only. |
| **Code tree** | The merge's root tree **equals the candidate's** (`3a2f2e4e…`): the candidate already contained `648d22c1`. [tree-verify-r4.txt](assembly-r4/tree-verify-r4.txt) |
| **Delta from R `1805fe28`, outside `docs/`** | 11 files, all in `rora-frontend`: the production change is **`src/platform/ServiceNoticeHost.jsx` and `src/platform/serviceNotice.css`**; the store test `src/api/__tests__/serviceNoticeStore.test.mjs`; and 8 opt-in test and fixture files under `rora-frontend/tests/` that no normal build references. |
| **Unchanged since R** (B5-4.R.2, tree ids equal) | `backend-logic` `f294d256…`, `backend-logic/priv-portal-dist` `6d8a91be…`, `rora-frontend/ios` `0ca57431…`, `rora-frontend/android` `406850ec…`, `rora-admin-portal` `32ac791c…`, `rora-frontend/vercel.json` `7309c0ca…` (`git.deploymentEnabled:false`), `rora-frontend/public/.well-known` `732447ca…` (and all of `public`), `shared` `7a758096…`, `infra`, `embed-worker`, `package.json`, `package-lock.json`. `SERVICE_COPY` (`src/api/servicePresentation.js`) and the notice store (`src/api/serviceNoticeStore.js`) are unchanged. |
| **Verse-lane files** | **None** between R and R4. The channel-hub `SERVICE_COPY` users are untouched. |
| **Production now** (read-only, 2026-10-20T16:05Z, [production-read-r4.txt](assembly-r4/production-read-r4.txt)) | API: Railway `9df352ba` `SUCCESS` on `1805fe28`, the only active deployment. `/health`: `deployedSha=1805fe28…`, `status=ok`, workers 14/14. Website: `vercel inspect` reads `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs` on both `rorasocial.com` and `app.rorasocial.com`; the Vercel API gives `gitSource {github, repoId 1120928789, ref server/main-batch5-r, sha 1805fe28…}`. The served CSS still carries R's modal (`#19191f`, the `.rora-service-resume` rule). |
| **`backend-logic`, `shared`, `infra` vs the deployed API** | **Identical** to R `1805fe28`, which Railway `9df352ba` serves. So the API needs no deploy. |
| **Environment and configuration** | **None.** |

### Checks at R4 (assembly; no production write)

- **Client build check** (`check_go client-build-check`: go). In `rora-frontend`, `npm ci` and `npm run build` pass: the prebuild Command Panel contracts, the vite build, and the private-data-plane bundle assertion (69 text assets, 0 forbidden findings). Nothing was committed. [client-build-check-r4.txt](assembly-r4/client-build-check-r4.txt)
- **Fixture absence** (B5-4.P.1): `node tests/fixtures/verify-service-notice-release.mjs dist` passes. None of the five fixture markers occurs in any built HTML, JS, CSS or JSON file. [fixture-absence-r4.json](assembly-r4/fixture-absence-r4.json)
- **The round-4 modal is in the built bundle:**
  - `.rora-service-dialog`: `border:1px solid #FFFFFF`, `background:#000`, `color:#fff`;
  - `.rora-service-icon`: `color:#d83a7b`;
  - the buttons: black, a 1px white border, white text; focus ring `#D83A7B`;
  - `.rora-service-resume`: 0 rules in the CSS, 0 JS files; the triangle wrapper `rora-service-warning`: 0 JS files;
  - none of `#19191f`, `#393943`, `#302b39`, `#46414f`, `#bcb8c9`, `#d0cbd8`, `#cab4ff` in the modal's rules.
- **Frontend tests** ([frontend-tests-r4.txt](assembly-r4/frontend-tests-r4.txt)):
  - `node:test`: notice store 19/19, terminal response 4/4, dismiss layer 6/6, motion preference 3/3; the service-error contract passes;
  - Playwright service-notice suite: **Chromium 8/8**. WebKit could not launch on this WSL host (missing system libraries) before any test step. That is environmental. The WebKit evidence is the iMac's (#552: macOS WebKit 13/16, the 3 failures plain-Tab platform behaviour reproduced in plain HTML; 16/16 with Option-Tab) and its physical iPhone check.
- **Legal:** `shared` equals R; `checkLegalRelease.mjs` reports only the 4 inherited readiness issues, with no binding mismatch; `activationAllowed=false`, 349 bindings. [legal-r4.txt](assembly-r4/legal-r4.txt)
- **Backend tests:** not rerun. `backend-logic` is byte-identical to R's (same tree id), whose results at round-3 assembly carry unchanged.

## 2. Database migrations

**None.** No SQL is written or proposed in round 4.

## 3. Order of operations

| # | Step | Who | Verify (read-only) and stop rule |
|---|---|---|---|
| **P0** | Preflight. Every reading must match:<br>• `/health` returns `deployedSha=1805fe28…`, `status=ok`, workers all ok;<br>• the Railway API's only active deployment is `9df352ba` (commit `1805fe28`);<br>• `vercel inspect https://rorasocial.com` and `https://app.rorasocial.com` (scope `joshua-nyamoris-projects`) both read `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`. Record the ID as the website rollback;<br>• the Vercel project's production target is `dpl_BKe7…`, root `rora-frontend`, repo `1120928789`;<br>• R4 is the head of `origin/server/main-batch5-r`, and its trees match §1 ([tree-verify-r4.txt](assembly-r4/tree-verify-r4.txt)). | operator | **Stop** on any difference, and report it. |
| **W1** | One deliberate Vercel production deployment of R4 to project `rora` (`prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0`, root `rora-frontend`): `POST /v13/deployments` with `target: production` and `gitSource {github, repoId 1120928789, ref server/main-batch5-r, sha R4}`. Use round 3's guarded `w1-deploy.mjs` ([release-application-round3.md](evidence/release-application-round3.md)) with only the source, the rollback ID and the log path changed. It refuses unless the production target is `dpl_BKe7…`, it writes the request before sending, and it never retries blindly. Git deploys stay disabled; no project setting is touched. Don't push `main`; don't merge. | operator | `READY`, Vercel API `gitSource.sha` = R4, aliased to both hosts. §4 checks. **If a check fails:** website rollback (§6). |
| **V** | The owner confirms `backend-live` for R4 on the relay, stating that only the website was deployed. The server then publishes `deploy-verified` (read-only). Only after that do the phones install R4 (standing availability #548). | owner, then server | `deploy-verified` bound to R4 |

**Why no API step:** R4's web client calls the same API as R. Its only network use in the modal is the existing `Try again` read `GET /health`. The deployed API's backend tree equals R4's.

## 4. W1 checks (on both `rorasocial.com` and `app.rorasocial.com`, no redirects)

**Use profile and Verse links only:** a crawler fetch of a post link increments that post's share-open counter (U3).
- **The card path:** `WhatsApp/2.23.20.0` and `Discordbot/2.0` on `/s/profile/rora` return the card (`og:title` "@rora · Rora", `twitter:card`). Discordbot on `/s/verse/303` returns the Verse's card; its `og:image` (`https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=…`) answers `200 image/jpeg`.
- **The SPA path:** iPhone Safari and the TikTok in-app iPhone user agent on `/s/profile/rora` return the SPA `index.html`; Discordbot on `/s/profile/rora?rora_web=1` returns the SPA (no loop).
- **The association files:** `apple-app-site-association` is `200 application/json`, contains `rora_web`, and its bytes equal R4's file; `assetlinks.json` bytes equal R4's file (both unchanged since R).
- **The served build carries the round-4 modal:**
  - `index.html` is identical on both hosts, and its JS/CSS graph matches R4's local build by chunk name (as in round 3);
  - the served entry CSS has `.rora-service-dialog` with `background:#000` and `border:1px solid #FFFFFF`, and `.rora-service-icon` with `color:#d83a7b`;
  - it has **no** `.rora-service-resume` rule, and no served JS contains `rora-service-resume` or `rora-service-warning`;
  - none of the five fixture markers is in any served asset.

Live chat-app unfurls and taps in other apps remain the owner's own checks; this proposal does not certify them.

## 5. Verification for `deploy-verified` (read-only; the server repeats it)

- Vercel: `vercel inspect` on both hosts reads the W1 deployment ID; the API gives `gitSource.sha` = R4, ref `server/main-batch5-r`, target production.
- API unchanged (B5-4.R.3): `/health` `deployedSha=1805fe28…`, `status=ok`, workers all ok; Railway's only active deployment is `9df352ba`; R4's `backend-logic` tree equals `1805fe28`'s.
- The §4 checks.
- No probe creates content, a request, a join, a comment, a like, a share, a report, a bug report or a notification (U3).

## 6. Rollback

| Layer | Rollback | Notes |
|---|---|---|
| **Website** | `vercel rollback dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs --scope joshua-nyamoris-projects --yes` (the ID read again at P0) | The web client returns to R's modal. Nothing else changes. |
| **API** | None needed | Not deployed this round. Railway `9df352ba` stays. **Never** redeploy `79b56524` or `4d2327da`. |
| **Database** | None | No SQL this round. |
| **Phones** | Not rolled back by this proposal | They install R4 only after `deploy-verified`. |

## 7. Phones (after `deploy-verified`; not part of the grant)

| Phone | Baseline at install (fresh counts are taken before and after) |
|---|---|
| **Android** | Account 30 with **12** drafts, 0 pending actions. |
| **iPhone** | Account 28 with **30 drafts + 3 failed actions**. |

The 7-day draft lifetime can lower a count; if it does, show it with evidence (B5-4.R.4). Directive 50 (phone safety) applies throughout. No network-setting change and no unreachable API (B5-4.P.1).

## 8. Owner command on the relay

Apply the bundle, or grant the server's direct session to apply it once. Then send **`backend-live` for R4**, stating that only the website was deployed. The server verifies read-only and publishes `deploy-verified`, or `blocked` with the exact discrepancy.
