# MAIN-B5 round 2 deployment verification of R `52412cee` (read-only)

**Task:** `server-verify-deploy`, execution `server-mvfw7888-ndcv5`, 2026-10-19 from 23:37Z, by the server agent on rora-Server. It follows the owner's Backend live #452 for combined-source #450.

**Result: VERIFIED.** Production runs exactly R `52412cee98a93b871658fb7da05a26f795028267`: the API, the database steps D8, D9 and D10, and the website. Every check in [release-proposal-round2.md](../../release-proposal-round2.md) §3–§5 passes, checked independently of the direct session's [application receipt](../release-application-round2.md) (`2d31d809`). That receipt agrees on every point I checked.

Nothing was written. I created no session, content, like, comment, share, join, report or notification. I ran no SQL beyond read-only transactions, changed no environment and ran no deploy.

## API and database

| Check | Evidence | Result |
|---|---|---|
| Railway API deployment | `446995f5-4a07-4577-b7b9-82fd507d8d3f` `SUCCESS`, commit `52412cee…`, created 23:25:49Z. Previous `8877da0d` (R `28f1646a`) `REMOVED`, still listed as the rollback target. [railway-deployments.json](railway-deployments.json) | PASS: the only active API deployment is R |
| `/health` | `deployedSha=52412cee98a93b871658fb7da05a26f795028267`, `version 52412cee98a9`, `status=ok`. Supabase, sessionStore and redis healthy. At 23:37Z, 13 workers were listed, all `ok`. At 23:42:27Z, **14/14 workers were `ok`**, including `drift` (first scan 23:41:54–58Z: 68 scanned, 0 alerts). [health.json](health.json), [health-after-drift.json](health-after-drift.json) | PASS |
| `main` | `origin/main` is still `b4642c05…` and does not contain R. Railway's `branch: main` field is its label for the service source, as in round 1. | PASS: `main` not pushed |
| `MAIN_B5R2_verify_readonly.sql` | Taken byte-exact from R (sha256 `99c140fe…e80e88`). Run inside `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`, with `transaction_read_only=on`, then rolled back. **21/21 rows `t`:** every P, D8, D9, D10 and INV row. [verify-readonly-post-release.txt](verify-readonly-post-release.txt) | PASS |
| D8 in detail | Table present. Columns as proposed. PK, two CHECKs, FK `verses` cascade, FK `rora` set null. RLS on, 0 policies. ACL `{postgres=arwdDxtm/postgres,service_role=arwd/postgres}`: `anon` and `authenticated` have nothing. | PASS |
| D9 and D10 in detail | Index `main_messages_shared_content_idx` (partial on `shared_content`). Helper `media_post_shared_with_v1` is SECURITY DEFINER, `{postgres=X/postgres}`. The three patched functions keep owner `postgres`, SECURITY DEFINER and their ACLs. | PASS |
| **Patched functions are exactly the reviewed result** | I applied R's D8, D9 and D10 to the captured fixtures on disposable PostgreSQL 17, then compared `sha256(pg_get_functiondef)` with production. All four functions are **byte-identical**: `authorize_owned_media_v4` `9135f6e0…`, `media_safety_slot_target_check_v1` `511f2e86…`, `media_safety_install_slot_v1` `6b3545dc…`, `media_post_shared_with_v1` `71d3905a…`. They equal the receipt's post-apply values. [function-definitions.txt](function-definitions.txt) | PASS |

## Website (W1)

| Check | Evidence | Result |
|---|---|---|
| Vercel production | `vercel inspect` on `rorasocial.com` and `app.rorasocial.com` both read `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT`, `READY`, target production. Read-only API metadata: `gitSource` github repo `1120928789`, ref `server/main-batch5-r`, **sha `52412cee…` = R**; aliases include both hosts and `www`. [vercel-deployment.json](vercel-deployment.json), [vercel-inspect.txt](vercel-inspect.txt) | PASS: source identity = R |
| Served build | Both hosts serve the same `index.html` (sha256 `fb848dcb…`, 1,447 bytes). The entry is `/assets/index-BTHx7dfa.js` (4,424,204 bytes, sha256 `9094fa09…`). Following the graph from the served bytes gives **63 assets (61 JS, 2 CSS)**, none missing, identical on both hosts. My receipt over the sorted `sha256  path` lines is `bb3702e7…`; the release session's receipt used its own method, and its count, HTML and entry hashes match mine. Against R's local build (assembly client-build-check): the same 63 chunks by name, with content hashes stripped. Vercel builds with its own environment, so the hashes differ, as in round 1. [w1-after.txt](w1-after.txt), [served-assets.txt](served-assets.txt) | PASS: artifact identity |
| Association files | `apple-app-site-association`: 200 `application/json`, **byte-identical to R's file** (`ef68f6b2…`), contains `rora_web`. `assetlinks.json`: 200 `application/json; charset=utf-8`, **byte-identical to R's file** (`25eec099…`), both fingerprints. Both hosts, no redirects. | PASS (unchanged, as proposed) |

**§4 routing on both hosts** (`/s/profile/rora` unless stated; profile and Verse links only, never a post link, so no share-open counter moved):

| User agent | Result | Required | |
|---|---|---|---|
| TikTok in-app iPhone (`… Mobile/22A3354 musical_ly_47.1.0 … TikTok/47.1.0`) | **SPA** `index.html` (entry `index-BTHx7dfa.js`) | SPA (the #402 fix) | PASS |
| TikTok in-app Android (`…; wv) … Mobile Safari/… BytedanceWebview … TikTok/37.1.4`) | **SPA** | SPA | PASS |
| `WhatsApp/2.23.20.0` | card: `og:title` "@rora · Rora", `twitter:card summary_large_image`, `og:image` `…/api/share/preview/profile/rora.jpg?v=…` | card | PASS |
| Discordbot | the same card | card | PASS |
| iPhone Safari | SPA | SPA | PASS |
| Discordbot, `?rora_web=1` | SPA (no loop) | SPA | PASS |
| Discordbot, `/s/verse/303` | Verse card: `og:title` "MY LIBLARY on Rora", `og:image` `https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285`, which answers `200 image/jpeg`, **1080×1080**, `public, max-age=900`, 90,941 bytes | Verse card | PASS |

## §5 probes

**Without a session** ([api-probes.txt](api-probes.txt)):
- `GET api.rorasocial.com/s/verse/303` as iPhone Safari returns **302** to `https://rorasocial.com/s/verse/303/rora`: the person path, unresolved.
- The same path with `?card=1` returns 200 `text/html`, the Verse card: `og:url …/s/verse/303/my-liblary`, `twitter:card summary_large_image`.
- `GET /api/share/preview/verse/303.jpg` returns 200 `image/jpeg`, 90,941 bytes.
- R's new authenticated routes answer **401** while an unknown route answers **404**, so the deployed build has them. Those routes are `verses/engagement`, `verses/303/engagement-settings`, `verses/303/share-card`, `verses/303/comments`, the message-bound `shared-post` and its HEAD `cover`, and `inbox/v2`.

**Signed-in reads without a session** ([s5-reads.txt](s5-reads.txt), [probe-s5.mjs](probe-s5.mjs)). These ran R's own read paths from this worktree, whose `backend-logic` tree `c11fbb69` is R's, with the backend's service role. Every remote call they make is a select or a STABLE function (catalog `provolatile = s`); the read path itself issues none of the module's upserts.
- Verse 303, viewer test account 78:
  - visible;
  - `commentAccess=read_only` (never joined), can read but not write comments, can like and share;
  - stats: likes 0, comments 5, shares 0, members 2;
  - not members-only, not anonymous.
- Verse 1 (Aesthetic, Rora's own), viewer 78:
  - `read_write` (an active member);
  - members 28, likes 1;
  - not anonymous.
- `GET /verses/discover?section=predefined` (`fetchDiscoverUserVerses`, the handler's arguments):
  - Verses 3, 4 and 2, all `predefined`;
  - sections `predefined, public, invite_only, first_generation`;
  - shelves `predefined, public, invite_only, recipe:channel_hub, recipe:collection_atlas, recipe:discovery_loop, recipe:hearth, recipe:open_hours, recipe:reader, recipe:showcase_wall, first_generation`, the round-2 order.
- Inbox v2 projection (`listInboxV2`) for test accounts 78, 64 and 50:
  - 0, 2 and 4 items (events and conversations);
  - **no `idempotency` field at any depth.**

## Cross-check with the direct session's receipt (`2d31d809`)

| Receipt claim | My check |
|---|---|
| API `446995f5` from R; `8877da0d` `REMOVED`, `canRollback` | Matches Railway |
| `/health` R, ok | Matches; now 14/14 workers `ok` (`drift` has run, as the receipt anticipated) |
| D8, D9, D10 applied; verify 21/21 `t` | Matches my read-only run, and the function definitions match the reviewed result byte for byte |
| W1 `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT` from R | Matches the Vercel metadata (`gitSource.sha` = R) |
| Served HTML `fb848dcb…`, entry `9094fa09…`, 63 assets | Matches |
| §4 checks, both hosts | Match; I also checked a TikTok in-app **Android** user agent: SPA |
| §5 reads (Verse 303 card, predefined, sections, inbox without `idempotency`) | Match |
| Association body hashes `4dc11fc7…` (AASA), `564ab15d…` (assetlinks) | Mine are `ef68f6b2…` and `25eec099…`, each the sha256 of the served body, which is byte-identical to R's file (the same values as round 1). The receipt's figures come from its own hashing step. Both runs find the same content (`rora_web`; both fingerprints). Not a discrepancy in what is served. |

**Workers note.** At P0 (`28f1646a`) `/health` listed 14 workers. R's new instance lists 13, all `ok`, without `drift` at first. `drift` is a Variant Layer scan scheduled every 15 minutes (`setInterval`, `driftIntervalMs = 15 * 60_000` in `verseArch/configCore/backgroundWorkers.js`), so it registers only after its first tick, about 15 minutes after the instance started. Round 1 showed the same pattern. It registered at 23:41:54Z, and its first scan succeeded at 23:41:58Z (68 scanned, 0 alerts), so **14/14 workers read `ok`** at 23:42:27Z ([health-after-drift.json](health-after-drift.json)).

## Not verified here (by design)

- Authenticated HTTP responses, which would need a session. The read paths above stand in for them.
- The admin portal's rendering, which is unchanged in round 2.
- Live Universal Links and App Links, and taps inside chat apps. Those come from the phone installs (iMac, android) and the owner's own checks after this verification.
