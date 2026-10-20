# MAIN-B5 round 2b release proposal for R3: WEBSITE ONLY

**This is a proposal. Nothing in it has been deployed or applied.** The server agent wrote it at re-assembly on 2026-10-20 (relay execution `server-mvg0l2we-suwg0`). It follows the release findings on R `52412cee` (#460) and the fix cycle that closed them in the client (iMac pass #464).

**What changes in production.**
- **The website changes**, through one Vercel production deploy of R3's `rora-frontend`.
- **The API does not change.** No SQL, no API deploy, and no environment, secret, worker or configuration change. The API stays on Railway `446995f5`, which runs R `52412cee`. Its backend code is **identical** to R3's backend (§1).

The owner decides this as one bundle, under the same release process as round 1 and round 2 (F8): a one-time grant for the server's direct session, or the owner's own application.

## 0. The decision

| Decision | Steps | What the owner approves |
|---|---|---|
| **One approval** | P0, W1, V | One website production deploy of R3 (Vercel project `rora`, both hosts). Nothing else. |
| **Not in this bundle** | — | No database step (D8, D9 and D10 stay applied and verified). No API deploy. No admin-portal change. |

## 1. What R3 is

| Item | Value |
|---|---|
| **R3** | The commit at the head of `server/main-batch5-r` that carries this file. The `combined-source` handoff gives it exactly. History: R `52412cee` (round 2), then the docs commits `2d31d809` (release receipt), `a5afd174` (deploy verification) and `ba2d33db` (interim final report). Then `ada43641`, the merge of client `04d828ef` (iMac pass #464). Then one docs commit carrying this proposal and the assembly evidence. |
| **Inputs** | Client `04d828ef2e0606d8c1128870f0678163665768bb` (iMac client-review pass #464). It is built on the owner's extras `13be50d3`, which sit directly on R `52412cee`, so R is its ancestor. Server `58fd97c7` (#434, #436) and iOS `6a5282e0` (#427, #448) are unchanged, carried inside R. No Verse-lane commit; `origin` has no `verse/*` branch. |
| **What differs from R `52412cee`** | Only `rora-frontend/src`, 6 Main-owned files: `ShareSheetModal.jsx` (A1), `SharedVersePostDialog.jsx` (A2 and the round X with motion), `JoinedPostChrome.jsx`, `main.css`, `ProfileVerseLibrary.jsx` and `savedPostAction.js` (the Saved ellipsis). Plus 4 test fixtures in `rora-frontend/tests`, and docs. [tree-verify-r3.txt](assembly-r2b/tree-verify-r3.txt) lists every non-docs path that differs. |
| **Equal to R `52412cee`, byte for byte (tree ids)** | `backend-logic` `c11fbb69…` (SQL `e49f1fc1…`, `priv-portal-dist` `6d8a91be…`); `shared` `64131196…`; `infra` `05c948f4…`; `embed-worker` `4c0ffe3e…`; `rora-admin-portal` `32ac791c…`; `rora-frontend/vercel.json` `7309c0ca…` (`git.deploymentEnabled:false`); `rora-frontend/public` and `.well-known` `732447ca…`; `rora-frontend/ios` `0ca57431…` (= iOS `6a5282e0`); `rora-frontend/android` `406850ec…`; `package.json` and `package-lock.json`. |
| **Equal to client `04d828ef`** | The whole non-docs tree (`rora-frontend/src` `1db2efc0…`, `tests` `3ed4d9c7…`). |
| **API calls of the new client code** | `GET` the shared-post read path (existing), `PUT /verses/:id/reader/works/:id/save` (existing Reader route) and `POST /rora/main/saved/toggle` (existing). It needs no new API. |
| **Production now** (read-only, 2026-10-20T01:40Z, [production-read-r3.txt](assembly-r2b/production-read-r3.txt)) | API: Railway `446995f5-4a07-4577-b7b9-82fd507d8d3f` SUCCESS, commit `52412cee…`; `/health` returns `deployedSha=52412cee…`, `status=ok`, workers 14/14 ok. Database: `MAIN_B5R2_verify_readonly.sql` reads 21/21 `t` ([verify-readonly-r3.txt](assembly-r2b/verify-readonly-r3.txt)). Website: Vercel `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT` on both hosts, from R `52412cee`. |

### Checks at R3 (assembly; no production write)

- **A1 (admin-portal build):** not needed. Neither the portal nor its inputs changed.
- **Client build check** (`check_go client-build-check`: go). In `rora-frontend`, `npm ci` and `npm run build` both pass: the prebuild Command Panel contracts pass 18/18 and 9,526/9,526, the vite build passes, and the private-data-plane assertion finds 69 text assets, 8,037,052 bytes, 0 forbidden findings. Nothing was committed. [client-build-check-r3.txt](assembly-r2b/client-build-check-r3.txt)
- **Backend:** the whole Vitest suite has **0 newly failing** files or tests against R `28f1646a`. 2,246 tests pass, and the same 6 tests fail as at R. [vitest-full-vs-base-r3.txt](assembly-r2b/vitest-full-vs-base-r3.txt)
- **`node:test`:** all six files pass (10, 31, 23, 7, 38 and 15 tests). [node-test-r3.txt](assembly-r2b/node-test-r3.txt)
- **Legal:** `checkLegalRelease.mjs` reports only the 4 inherited readiness issues; `activationAllowed=false`; `shared/legal/release.json` is unchanged from R. [legal-r3.txt](assembly-r2b/legal-r3.txt)
- **The client change itself:** the iMac's pass #464 includes 56 isolated browser assertions and a physical iPhone install of `04d828ef`. That covers the Reader Saved menu, the 40 pt round X, centre open/resize/close, nested share focus, and the keyboard (Send at 498.109, inside a 508 viewport).

## 2. Database

**No step.** D8, D9 and D10 were applied on 2026-10-19 and verified (#454); they read 21/21 `t` today. R3 carries the same six SQL files byte for byte.

## 3. Order of operations

| # | Step | Who | Verify (read-only) and stop rule |
|---|---|---|---|
| **P0** | Preflight. Every reading must match:<br>• `/health` returns `deployedSha=52412cee98a93b871658fb7da05a26f795028267`, `status=ok`, workers all ok;<br>• the Railway API's only active deployment is `446995f5`, with 0 automatic triggers;<br>• `vercel inspect https://rorasocial.com` and `https://app.rorasocial.com` (scope `joshua-nyamoris-projects`) both read `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT`. **Record it as the website rollback;**<br>• `MAIN_B5R2_verify_readonly.sql` (sha256 `99c140fe…e80e88`) in a READ ONLY transaction reads 21/21 `t`;<br>• `git rev-parse R3:backend-logic` = `git rev-parse 52412cee:backend-logic` = `c11fbb695395640a0fb68637c6e05638e60932c4`. | operator | **Stop** on any difference, and report it. |
| **W1** | Website deploy of R3 to Vercel project `rora`: a deliberate production deployment from R3's exact source (`gitSource {github, repoId 1120928789, ref server/main-batch5-r, sha R3}`; root `rora-frontend`), the same method as round 1 and round 2. Git deploys stay disabled. No project setting is touched. | operator | §4 checks. **If any check fails:** `vercel rollback dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT --scope joshua-nyamoris-projects --yes`. |
| **V** | The owner confirms `backend-live` for R3 on the relay (below). The server then publishes `deploy-verified` for R3 (read-only), and after that both phones install R3 in place. | owner, then server | `deploy-verified` bound to R3 |

### How `backend-live` is confirmed for R3 while the API keeps `52412cee`

The API is not redeployed, so `/health` keeps reporting `deployedSha=52412cee…`. "Backend live for R3" means:
- the deployed API commit `52412cee` has **the same backend code as R3**: tree `c11fbb69…` for `backend-logic`, plus identical `shared` and `infra`;
- the database reads 21/21 `t`;
- the website runs R3.

The owner confirms with `backend-live` for R3, stating "API unchanged at `52412cee` (backend tree equal to R3's); website deployed from R3". The server's `deploy-verified` for R3 then checks, read-only:
- Railway `446995f5` is still the only active API deployment, commit `52412cee`, and `/health` reports `52412cee`, ok;
- the `backend-logic`, `shared` and `infra` trees of `52412cee` and R3 are equal (a git tree comparison);
- the verify script reads 21/21 `t`;
- Vercel's `gitSource.sha` is R3 on both hosts;
- the served build and the §4 checks pass.

Phones then build R3, so the installed apps match the website. They talk to an API whose code equals R3's.

## 4. W1 checks (both `rorasocial.com` and `app.rorasocial.com`; no redirects)

`vercel.json` and the association files are unchanged from R, so the routing checks must read exactly as at #454. **Use profile and Verse links only:** a crawler fetch of a post link increments its share-open counter (U3).

| Check | Required |
|---|---|
| `vercel inspect` on both hosts | the new deployment ID; Vercel API `gitSource.sha` = R3, ref `server/main-batch5-r` |
| TikTok in-app iPhone user agent (`… Mobile/22A3354 musical_ly_47.1.0 … TikTok/47.1.0`) on `/s/profile/rora` | SPA `index.html` with R3's entry |
| TikTok in-app Android user agent (`…; wv) … BytedanceWebview … TikTok/…`) | SPA |
| `WhatsApp/2.23.20.0` and Discordbot on `/s/profile/rora` | card (`og:title` "@rora · Rora", `twitter:card`) |
| iPhone Safari on `/s/profile/rora`; Discordbot with `?rora_web=1` | SPA (no loop) |
| Discordbot on `/s/verse/303` | Verse card; its `og:image` answers `200 image/jpeg` 1080×1080 |
| `apple-app-site-association`, `assetlinks.json` | 200 `application/json`, byte-identical to R3's files (unchanged: AASA `ef68f6b2…`, assetlinks `25eec099…`) |
| Served HTML and asset graph | identical on both hosts. The entry differs from round 2's `index-BTHx7dfa.js`, because the client changed. The asset count and chunk names match R3's local build with hashes stripped (63 assets) |

**Before W1** the website serves R `52412cee` (#454); those readings are the baseline.

## 5. Rollback

| Layer | Rollback | Notes |
|---|---|---|
| **Website** | `vercel rollback dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT --scope joshua-nyamoris-projects --yes` (the ID read again at P0) | It returns the website to R `52412cee`. |
| **API** | Unchanged by this proposal. The round-2 rollback position holds: Railway `8877da0d` (R `28f1646a`) by the guarded method. Never `79b56524` or `4d2327da`. | — |
| **Database** | Unchanged by this proposal. D8, D9 and D10 stay; their rollback order is D10, D9, D8, only if the owner asks. | — |
| **Phones** | Not rolled back by this proposal. They install R3 only after `deploy-verified`. | — |

## 6. Owner command on the relay

Apply W1 (or grant the server's direct session once to apply P0 and W1). Then send **`backend-live` for R3**, stating "API unchanged at `52412cee`; website deployed from R3". The server verifies read-only and publishes `deploy-verified` for R3, or `blocked` with the exact discrepancy.
