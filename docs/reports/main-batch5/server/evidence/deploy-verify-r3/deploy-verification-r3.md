# MAIN-B5 round 2b deployment verification of R3 `c61133d3` (read-only)

**Task:** `server-verify-deploy`, execution `server-mvg18o8h-yhfvc`, 2026-10-20. It follows the owner's `backend-live` #467 for combined-source #466 (website-only proposal [release-proposal-round2b.md](../../release-proposal-round2b.md)).

**Result: VERIFIED.** The website runs R3 `c61133d3176fd063ba97c455ebded0f5de874ad4`. The API runs `52412cee`, whose backend code is identical to R3's. The database is unchanged and verified. I checked this independently of the direct session's [application receipt](../release-application-round2b.md) (`21d17b96`), and the receipt agrees on every point.

Nothing was written. I created no session, content, like, comment, share, join, report or notification. I ran no SQL beyond a read-only transaction, changed no environment and deployed nothing.

## Did W1 run?

Yes. `vercel inspect` on `rorasocial.com` and `app.rorasocial.com` both read `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W`, created 01:48:23Z. The read-only Vercel API shows `readyState=READY`, target production, and `gitSource {github, repoId 1120928789, ref server/main-batch5-r, sha c61133d3…}` = **R3**. Its aliases include both hosts and `www`. [vercel-deployment.json](vercel-deployment.json)

The previous deployment, `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT` (R `52412cee`), is the website rollback.

## API and database (backend live for R3)

| Check | Evidence | Result |
|---|---|---|
| Railway | `446995f5-4a07-4577-b7b9-82fd507d8d3f` `SUCCESS`, commit `52412cee…`, is the only active API deployment. `8877da0d` `REMOVED` (the round-2 API rollback). [railway-deployments.json](railway-deployments.json) | PASS: unchanged, as proposed |
| `/health` | `deployedSha=52412cee98a93b871658fb7da05a26f795028267`, `status=ok`, 14/14 workers `ok` (`drift` included). [health.json](health.json) | PASS |
| **Backend tree equality** | `git rev-parse`, comparing `52412cee` with R3: `backend-logic` `c11fbb69…`, `shared` `64131196…`, `infra` `05c948f4…`, `embed-worker` `4c0ffe3e…`, `rora-admin-portal` `32ac791c…`, `vercel.json` `7309c0ca…`, `public` `8eb41a99…`. All **EQUAL**. [tree-equality.txt](tree-equality.txt) | PASS: the deployed API code is R3's backend |
| Verify script | Taken from R3 (sha256 `99c140fe…e80e88`). Run inside a READ ONLY transaction with `transaction_read_only=on`: **21/21 `t`**. The output is byte-identical to the #454 post-release run. The `sha256(pg_get_functiondef)` of the four D9/D10 functions is unchanged since #454. [verify-readonly.txt](verify-readonly.txt) | PASS |
| `main` | `origin/main` is still `b4642c05…` | PASS: not pushed |

## Website (W1) on both hosts

Profile and Verse links only; no post link was fetched, so no share-open counter moved. [w1-after.txt](w1-after.txt)

| Check | Result |
|---|---|
| TikTok in-app iPhone user agent (`… Mobile/22A3354 musical_ly_47.1.0 … TikTok/47.1.0`), `/s/profile/rora` | **SPA**, entry `/assets/index-BHjUKczy.js` (R3) |
| TikTok in-app Android user agent (`…; wv) … BytedanceWebview … TikTok/37.1.4`) | **SPA**, the same entry |
| `WhatsApp/2.23.20.0`, Discordbot | card: `og:title` "@rora · Rora", `twitter:card summary_large_image` |
| iPhone Safari; Discordbot with `?rora_web=1` | SPA (no loop) |
| Discordbot, `/s/verse/303` | Verse card "MY LIBLARY on Rora"; its `og:image` answers `200 image/jpeg` **1080×1080**, `public, max-age=900`, 90,941 bytes |
| `apple-app-site-association`, `assetlinks.json` | 200 `application/json`, **byte-identical to R3's files** (`ef68f6b2…`, `25eec099…`); `rora_web` present; both fingerprints |
| Served build | Both hosts serve the same `index.html` (sha256 `5cabd0e5…`, 1,447 bytes). Entry `index-BHjUKczy.js`: 4,426,846 bytes, sha256 `9820892c…`. The graph has 63 assets (61 JS, 2 CSS), none missing, identical on both hosts ([served-assets.txt](served-assets.txt)). It has the same 63 chunk names as R3's local build once content hashes are stripped. R3-only code is served: `main-shared-verse-exit`, absent from R `52412cee`'s source, appears in the served assets ([r3-strings.txt](r3-strings.txt)). |

## Cross-check with the receipt (`21d17b96`)

| Receipt claim | My check |
|---|---|
| W1 `dpl_EMF5…` from R3 on both hosts | Matches (Vercel API `gitSource.sha` = R3) |
| API unchanged: `446995f5` = `52412cee`, `/health` ok, 14/14 | Matches |
| Backend tree `c11fbb69` at R3 and at `52412cee`; `shared`, `infra`, `vercel.json` and `public` equal | Matches |
| Verify 21/21 `t`, no SQL applied | Matches, and the output is byte-identical to #454 |
| Entry `index-BHjUKczy.js`, 63 assets, §4 checks 18/18 | Matches |

## Not verified here (by design)

- Phone behaviour on R3: the next step is both phones installing R3 in place.
- The Android link destinations (L1 from #460), which need an allowed tap path or the owner's observation.
- Taps inside chat apps and unfurl rendering: owner checks.
