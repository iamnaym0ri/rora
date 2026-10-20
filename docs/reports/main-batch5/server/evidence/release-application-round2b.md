# MAIN-B5 round 2b release application for R3 `c61133d3`: APPLIED (website only)

**Result.** The owner-approved bundle of [`release-proposal-round2b.md`](../release-proposal-round2b.md) (on R3, sha256 `33d4f74b…0df66f1`, checked before the start) was applied on 2026-10-20 between 01:44 and 01:51 UTC. That bundle is P0, then W1, with V pending. P0 matched in every reading, and W1 passed every §4 check on both hosts. No step failed or was retried, no stop rule triggered, and nothing was rolled back. No SQL ran apart from the read-only verify script, and the API was not touched.

| | |
| --- | --- |
| **R3** | `c61133d3176fd063ba97c455ebded0f5de874ad4` on `server/main-batch5-r` (`combined-source` #466). It stays the deployed commit; this receipt is a later docs commit. |
| **Website (Vercel `rora`)** | `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W`, `gitSource {github, repoId 1120928789, ref server/main-batch5-r, sha c61133d3…}` (Vercel API). It went `READY` at 01:49:11Z (Vercel's `ready` time) and the poll saw it at 01:49:16Z. It is aliased to `rorasocial.com`, `app.rorasocial.com`, `www.rorasocial.com` and `rora-iota.vercel.app`. |
| **Website replaced** | `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT` (source R `52412cee`), read on both hosts at P0. It is the website rollback target. |
| **API (Railway)** | **Unchanged.** `446995f5-4a07-4577-b7b9-82fd507d8d3f` is still the only active API deployment, on commit `52412cee…`, with 0 automatic triggers. The variables fingerprint `a5fa9f6777d306e3` and the other services' active deployments were identical at P0 and at the end. |
| **`/health`** at P0 (01:46:42Z) and at the end (01:50:42Z) | `deployedSha=52412cee…`, `status=ok`; supabase, sessionStore and redis healthy; 14 workers listed, all ok (`drift` included). |
| **Backend code** | `backend-logic` tree `c11fbb695395640a0fb68637c6e05638e60932c4` at both R3 and `52412cee`. `shared` (`64131196…`), `infra` (`05c948f4…`), `rora-frontend/vercel.json` (`7309c0ca…`) and `rora-frontend/public` (`8eb41a99…`) are equal as well. |
| **Database** | **No SQL applied.** `MAIN_B5R2_verify_readonly.sql` (sha256 `99c140fe…e80e88`) ran at P0 and at the end. Both runs read 21/21 `t` with `transaction_read_only=on`, and the two outputs are byte-identical. |

## Authority and scope

- **Authority:** the owner's written grant of 2026-10-20 ("OWNER GRANT, MAIN-B5 round 2 (R3)", scoped and one-time). The owner gave it in their direct, interactive Claude Code session on rora-Server, with Claude Opus 5.5. The relay carried no production action; assembly had already run in the relay (#466).
- **Approved bundle (proposal §0):** P0, W1 and V. Nothing else.
- **Not done, as the grant requires:**
  - no SQL beyond the read-only verify script. This round's `psql.sh` has no apply mode at all;
  - no API or Railway change: the active deployment, variables fingerprint, automatic triggers and other services are identical at P0 and at the end;
  - no environment, secret, worker, project or configuration change:
    - the Vercel project settings, the environment variable count (10) and its latest update time, the domains, and the landing and waitlist production deployments are identical before and after W1;
    - Git deploys stay disabled (`git.deploymentEnabled:false` in R3's `vercel.json`, unchanged from R);
  - `main` was not pushed or merged. W1 deployed the exact commit R3 from `server/main-batch5-r`;
  - no session was minted, and there was no phone action;
  - no real send, like, comment, report, share, join, bug report or notification. The §4 checks used profile and Verse links only.

## Tooling

- **Railway and `/health` reads:** round 1's `rel.mjs`, unchanged (sha256 `8ceef24b…`), in its read-only modes `health`, `rail` and `dep` only. Its `deploy` mode was not used.
- **Vercel reads:**
  - `vercel inspect <host> --scope joshua-nyamoris-projects` (CLI 62.1.0);
  - round 1's `vercel-state.mjs`, unchanged (sha256 `3d0dfc86…`);
  - a new read-only `vercel-gitsource.mjs`, which prints the deployment's `gitSource` and `meta` exactly as the Vercel API returns them.
- **Verify script:** `MAIN_B5R2_verify_readonly.sql` was extracted byte-exact from R3 (`git show R3:<path>`; the same bytes as at R and in round 2). It ran through a read-only `psql.sh`: round 2's wrapper with the `-f` apply mode removed. The run is `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY; SHOW transaction_read_only; <file>; ROLLBACK;` on stdin, using real `psql` 17 from the `postgres:17` image. `DATABASE_URL` comes from the backend `.env` and passes through the environment only. Round 2's `cmpverify.mjs` (unchanged) compared the runs:
  - the P0 run against round 2's final run, with D8, D9 and D10 applied;
  - the final run against the P0 run.
- **Website deploy:** round 2's `w1-deploy.mjs` with only the source, the rollback ID and the log path changed. It makes one Vercel `POST /v13/deployments` with `target: production` and `gitSource {github, repoId 1120928789, ref server/main-batch5-r, sha R3}`. Its guard requires that production is still `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT`, the account is the team, the root is `rora-frontend` and the repo ID is 1120928789. It refuses to run a second time once a request is recorded. No project setting was touched.
- **§4 checks:** `w1-checks.sh` is round 2's script plus three changes (note 1):
  - the TikTok in-app Android user agent;
  - association files hashed as raw bytes and compared with R3's committed files;
  - a PASS/FAIL verdict on every check.
- **Asset receipt:** round 2's `w1-assets.mjs` (only its user-agent label changed) follows the served JS/CSS graph of both hosts from the served bytes.
- **Build identity:** `w1-build-compare.mjs` compares the served asset names with a local build of R3, with the content hash stripped. It also looks for an R3-only string in the served bytes.
  - The local build was `npm run build` in the operator worktree at R3, a detached checkout outside the managed worktree. Its `dist/` is git-ignored, and nothing was committed or deployed from it.
  - No other Vite or browser process was running.

## Timeline (UTC, 2026-10-20)

| Time | Event |
| --- | --- |
| 01:44:13–24 | `git fetch`: `server/main-batch5-r` = R3. Operator worktree checked out (detached) at R3. Earlier commits are all ancestors of R3: R `52412cee` and the round-2 receipt `2d31d809`. |
| 01:44:24 | Proposal sha256 `33d4f74b…` OK, both from `git show R3:<path>` and from the worktree file. |
| 01:46:42–44 | P0: `/health` `52412cee…` ok, 14/14 workers ok. Railway: API active `446995f5` only, 0 triggers, `canRollback=true`; latest is also `446995f5`; variables fingerprint `a5fa9f6777d306e3`. `8877da0d` is `REMOVED` with `canRollback=true` (the round-2 API rollback position). |
| 01:46:54–57 | P0: `vercel inspect` on `rorasocial.com` and `app.rorasocial.com` both read `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT`, which is recorded as the website rollback. Vercel API: production `dpl_E4x9…`, source `52412cee…`. |
| 01:46:59–47:01 | P0: verify script sha256 OK; 21/21 `t`, `transaction_read_only=on`; every row as required against round 2's final run. |
| 01:47:04 | P0: `backend-logic` = `c11fbb69…` at both R3 and R. `shared`, `infra`, `vercel.json` and `public` are equal too. Only 6 `rora-frontend/src` files and 4 test fixtures differ. |
| 01:47:19 | First before-W1 check run: 16 pass. The 2 `assetlinks.json` rows were flagged only because of a checker defect (note 1). |
| 01:47:48 | Before-W1 checks with the corrected checker: 18/18 pass on R `52412cee` (entry `index-BTHx7dfa.js`). |
| 01:48:10 | Before-W1 asset receipt `bb0e2aa0…`, the same as round 2's after-W1 receipt, so the website had not changed since round 2. Local build of R3 started. |
| 01:48:18–20 | **W1** guard passes (production still `dpl_E4x9…`); request recorded. |
| 01:48:23 | Deployment `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` created, source R3. |
| 01:48:27 | Local build of R3 done (exit 0; private-data-plane assertion: 69 text assets, 0 forbidden findings). |
| 01:49:11 / 01:49:16 | W1 `READY` (Vercel `ready` / poll), source R3, aliased to both hosts. |
| 01:49:32–37 | Served-asset receipt (HTML identical on both hosts, 63 assets, entry `index-BHjUKczy.js`). `vercel inspect` reads `dpl_EMF5…` on both hosts. Vercel state: everything except `rora`'s production deployment is unchanged. |
| 01:49:46 | After-W1 §4 checks on both hosts: 18/18 pass. |
| 01:49:56 | Vercel API `gitSource` of `dpl_EMF5…`: sha R3, ref `server/main-batch5-r`, repoId 1120928789. |
| 01:50:25 | Build compare: hash-stripped chunk names equal to the local build (63/63); the R3-only string is in the served entry. |
| 01:50:42–45 | Final state: `/health` `52412cee` ok, 14/14 workers; API, variables and other services unchanged from P0; verify 21/21 `t`, byte-identical to P0. |

## Results by step

| Step | Result |
| --- | --- |
| **Proposal** | sha256 `33d4f74b6e51bc4e420cd8e625038068aa133a3cda744e2e42f70c65d0df66f1`, as given. |
| **P0** | Every reading matched: `/health` `deployedSha=52412cee98a93b871658fb7da05a26f795028267`, `status=ok`, workers 14/14 ok; Railway's only active API deployment `446995f5` with 0 automatic triggers; `vercel inspect` on both hosts `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT` (recorded as the website rollback); verify script (sha256 `99c140fe…`) 21/21 `t` in a READ ONLY transaction; `git rev-parse R3:backend-logic` = `git rev-parse 52412cee:backend-logic` = `c11fbb695395640a0fb68637c6e05638e60932c4`. |
| **W1** | `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` `READY`, target production, Vercel API `gitSource.sha` = R3, ref `server/main-batch5-r`. It is on both hosts. All §4 checks pass on both hosts (below). The Vercel project settings, environment variable count, domains and other projects are unchanged. |
| **V** | Pending: the owner's `backend-live` for R3, then the server's `deploy-verified` for R3, then the phone installs. |

### W1 §4 checks (both `rorasocial.com` and `app.rorasocial.com`, identical results; no redirects)

| Check | Before W1 (01:47:48Z, R `52412cee`) | After W1 (01:49:46Z) | Required | |
| --- | --- | --- | --- | --- |
| `vercel inspect` on both hosts | `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT` | `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W`; Vercel API `gitSource.sha` `c61133d3…`, ref `server/main-batch5-r` | the new ID, sha R3 | PASS |
| TikTok in-app iPhone UA (`… Mobile/22A3354 musical_ly_47.1.0 … BytedanceWebview/… TikTok/47.1.0`) on `/s/profile/rora` | SPA (`index-BTHx7dfa.js`) | **SPA**, entry `index-BHjUKczy.js` | SPA with R3's entry | PASS |
| TikTok in-app Android UA (`…; wv) … Mobile Safari/537.36 … BytedanceWebview/d8a21c6 TikTok/37.1.4`, note 4) on `/s/profile/rora` | SPA (`index-BTHx7dfa.js`) | **SPA**, entry `index-BHjUKczy.js` | SPA | PASS |
| `WhatsApp/2.23.20.0` on `/s/profile/rora` | card | card, `og:title` "@rora · Rora", `twitter:card` | card | PASS |
| Discordbot on `/s/profile/rora` | card | card, `og:title` "@rora · Rora", `twitter:card` | card | PASS |
| iPhone Safari on `/s/profile/rora` | SPA | SPA, entry `index-BHjUKczy.js` | SPA | PASS |
| Discordbot on `/s/profile/rora?rora_web=1` | SPA | SPA (no loop), entry `index-BHjUKczy.js` | SPA | PASS |
| Discordbot on `/s/verse/303` | Verse card "MY LIBLARY on Rora" | Verse card `og:title` "MY LIBLARY on Rora", `og:image` `https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285` | Verse card | PASS |
| That `og:image` | `200 image/jpeg`, 1080×1080 | `200 image/jpeg`, 1080×1080, `Cache-Control: public, max-age=900`, 90,941 bytes, sha256 `cb36146f…` | 200 image/jpeg 1080×1080 | PASS |
| `/.well-known/apple-app-site-association` | 200 `application/json`, 816 bytes, sha256 `ef68f6b2…` = R3's file, `rora_web` present | identical | byte-identical to R3's file (`ef68f6b2…`) | PASS |
| `/.well-known/assetlinks.json` | 200 `application/json; charset=utf-8`, 445 bytes, sha256 `25eec099…` = R3's file, both fingerprints | identical | byte-identical to R3's file (`25eec099…`) | PASS |
| Served HTML and asset graph | HTML sha256 `fb848dcb…`; entry `index-BTHx7dfa.js`; 63 assets; receipt `bb0e2aa0…` (= round 2 after W1) | HTML identical on both hosts (sha256 `5cabd0e5…`, 1,447 bytes); entry `index-BHjUKczy.js` (sha256 `9820892c…`, 4,426,846 bytes); 63 assets (61 JS, 2 CSS), none missing; receipt sha256 `64e0cdce27ce8377f040e1f3ed4045ae4ac159322c946ac46a301381259266ae` | identical on both hosts, a new entry, 63 assets | PASS |
| R3's build | — | hash-stripped chunk names equal to R3's local build (63 = 63, no name only on one side; 7 files identical in full). The R3-only string "Save state unavailable" (0 occurrences in R's `rora-frontend/src`, 1 in R3's `savedPostAction.js`) is in the served `index-BHjUKczy.js`. | both hosts serve R3's build | PASS |

## Notes and judgement calls

1. **Checker defect, fixed before W1.** The first before-W1 run compared `assetlinks.json`'s whole `Content-Type` header with `application/json`. The header reads `application/json; charset=utf-8`, so the check flagged both hosts. Round 2 read exactly the same header both before and after its W1, and the bytes equal R3's file. This was a defect in my new checker, not a production difference: the media type is `application/json`. I changed the checker to compare the media type and reran it at 01:47:48Z (18/18 pass). Both runs' logs are below, and the before-W1 run was not a stop condition.
2. **Association hashes.** Round 2's receipt recorded the bodies as `4dc11fc7…` (AASA) and `564ab15d…` (assetlinks). Those are the sha256 of the bodies after shell capture had stripped the final newline; they are the same files. This round hashes the raw bytes (`curl -o`): `ef68f6b2…` and `25eec099…`. These equal `git show R3:rora-frontend/public/.well-known/<file> | sha256sum` and the proposal's values. The `.well-known` tree `732447ca…` is the same at R and R3.
3. **Why 56 of the 63 asset names differ from the local build.** Vercel builds with the project's 10 environment variables; the local build had no `.env`, only the example file. Chunks whose bytes depend on those variables therefore carry different content hashes. With the hashes stripped, every name matches, and 7 chunks are identical in full. Build identity rests on four things together:
   - the Vercel API's `gitSource.sha` = R3;
   - the hash-stripped name set;
   - the entry change from round 2's `index-BTHx7dfa.js`;
   - the R3-only string in the served entry.

   Two other strings I tried also exist in R's source, so they prove nothing and are not counted.
4. **TikTok Android user agent.** The proposal gives only its shape (`…; wv) … BytedanceWebview … TikTok/…`). I used `Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 trill_370104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/37.1.4 ByteLocale/en Region/US BytedanceWebview/d8a21c6 TikTok/37.1.4`. It names TikTok and carries the `; wv)`, `Mobile Safari/` and `BytedanceWebview` markers, but none of the crawler names (`TikTokBot`, `TikTokSpider`, `Bytespider`).
5. **Workers.** 14/14 at P0 and at the end. `drift`, not yet listed at round 2's final read, is listed again.
6. **Crawler fetches.** The checks fetched only profile and Verse links (and the Verse preview image), never a post link, so no share-open counter moved.
7. **Local build log.** It keeps the last 40 lines of `npm run build`. The prebuild contracts are not in that tail, but they ran: the build exits non-zero if they fail, and it exited 0. The assembly's `client-build-check-r3.txt` has the full output.

## Rollback position from now (proposal §5)

- **Website:** `vercel rollback dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT --scope joshua-nyamoris-projects --yes`. It returns the website to R `52412cee`.
- **API:** unchanged by this round. The round-2 rollback position holds: Railway `8877da0d` (R `28f1646a`, `REMOVED`, `canRollback=true`) by the guarded method. Never `79b56524` or `4d2327da`.
- **Database:** unchanged by this round. D8, D9 and D10 stay; their rollback order is D10, D9, D8, and they run only if the owner asks.

## Next

1. The owner confirms `backend-live` for R3 on the relay, stating "API unchanged at `52412cee`; website deployed from R3" (the grant's PowerShell block).
2. The server verifies read-only and publishes `deploy-verified` bound to R3 (proposal §3).
3. Then both phones install R3 in place, and the server runs its final check.

## Commands and outputs (verbatim logs; trailing whitespace stripped)

### `proposal-sha256`

````text
### proposal sha256 2026-10-20T01:44:24Z
$ git show R3:docs/reports/main-batch5/server/release-proposal-round2b.md | sha256sum
33d4f74b6e51bc4e420cd8e625038068aa133a3cda744e2e42f70c65d0df66f1  -
$ sha256sum docs/reports/main-batch5/server/release-proposal-round2b.md (worktree at R3)
33d4f74b6e51bc4e420cd8e625038068aa133a3cda744e2e42f70c65d0df66f1  docs/reports/main-batch5/server/release-proposal-round2b.md
expected 33d4f74b6e51bc4e420cd8e625038068aa133a3cda744e2e42f70c65d0df66f1
````

### `p0-rail`

````text
### P0 health + Railway 2026-10-20T01:46:41Z
$ node rel.mjs health
{"at":"2026-10-20T01:46:42.002Z","health":{"httpStatus":200,"status":"ok","deployedSha":"52412cee98a93b871658fb7da05a26f795028267","version":"52412cee98a9","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","poller":"ok","drift":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-20T01:44:55.697Z","lastSucceededAt":"2026-10-20T01:44:55.766Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":70,"successRuns":70}}}
$ node rel.mjs rail
{"at":"2026-10-20T01:46:43.394Z","automaticApiTriggers":0,"api":{"latest":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z"},"active":[{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
$ node rel.mjs dep 446995f5-4a07-4577-b7b9-82fd507d8d3f
{"at":"2026-10-20T01:46:43.738Z","deployment":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z","canRollback":true}}
$ node rel.mjs dep 8877da0d-2dd6-428f-b567-4c2347cc9d44
{"at":"2026-10-20T01:46:44.671Z","deployment":{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"REMOVED","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z","canRollback":true}}
````

### `p0-vercel`

````text
## vercel inspect https://rorasocial.com --scope joshua-nyamoris-projects   2026-10-20T01:46:54Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-5s92vckpj-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [652ms]

  General

    id		dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT
    name	rora
    target	production
    status	● Ready
    url		https://rora-5s92vckpj-joshua-nyamoris-projects.vercel.app
    created	Mon Oct 19 2026 16:27:29 GMT-0700 (Pacific Daylight Time) [2h ago]


## vercel inspect https://app.rorasocial.com --scope joshua-nyamoris-projects   2026-10-20T01:46:55Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "app.rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-5s92vckpj-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [655ms]

  General

    id		dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT
    name	rora
    target	production
    status	● Ready
    url		https://rora-5s92vckpj-joshua-nyamoris-projects.vercel.app
    created	Mon Oct 19 2026 16:27:29 GMT-0700 (Pacific Daylight Time) [2h ago]


## vercel-state.mjs (read-only API) 2026-10-20T01:46:57Z
production = dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT: OK
````

### `p0-verify` (first line is SHOW transaction_read_only; then step|check|ok|detail)

````text
### P0 verify 2026-10-20T01:46:59Z
$ sha256sum MAIN_B5R2_verify_readonly.sql
99c140fe0b1a6d677357be56049a818550fba2d6fdcf91c0e4612a4160e80e88  MAIN_B5R2_verify_readonly.sql
expected 99c140fe0b1a6d677357be56049a818550fba2d6fdcf91c0e4612a4160e80e88
$ psql.sh -ver MAIN_B5R2_verify_readonly.sql
on
D10|authorize_owned_media_v4 carries verse_engagement_settings|t|
D10|media_safety_install_slot_v1 carries verse_engagement_settings|t|
D10|media_safety_slot_target_check_v1 carries verse_engagement_settings|t|
D8|RLS on, no policy|t|rls=true policies=0
D8|columns|t|verse_id:integer!,comments_members_only:boolean!,anonymous_name:text,anonymous_picture:text,updated_by:bigint,updated_at:timestamp with time zone!
D8|constraints (pk, two checks, two fks)|t|verse_engagement_settings_anonymous_name_check:c,verse_engagement_settings_anonymous_picture_check:c,verse_engagement_settings_pkey:p,verse_engagement_settings_updated_by_fkey:f:rora:n,verse_engagement_settings_verse_id_fkey:f:verses:c
D8|grants: service_role S/I/U/D; anon and authenticated none|t|{postgres=arwdDxtm/postgres,service_role=arwd/postgres}
D8|table verse_engagement_settings exists|t|verse_engagement_settings
D9|authorize_owned_media_v4 calls the helper|t|
D9|helper media_post_shared_with_v1: SECURITY DEFINER; no EXECUTE for anon, authenticated|t|secdef=true acl={postgres=X/postgres}
D9|index main_messages_shared_content_idx|t|CREATE INDEX main_messages_shared_content_idx ON public.main_messages USING btree ((((meta -> 'sharedContent'::text) ->> 'contentId'::text))) WHERE ((meta ->> 'type'::text) = 'shared_content'::text)
INV|authorize_owned_media_v4: SECURITY DEFINER, owner postgres, ACL unchanged|t|{postgres=X/postgres,service_role=X/postgres}
INV|media_safety_install_slot_v1: SECURITY DEFINER, owner postgres, ACL unchanged|t|{postgres=X/postgres}
INV|media_safety_slot_target_check_v1: SECURITY DEFINER, owner postgres, ACL unchanged|t|{postgres=X/postgres}
P|D10 anchors in authorize_owned_media_v4|t|applied
P|D10 anchors in media_safety_install_slot_v1|t|applied
P|D10 anchors in media_safety_slot_target_check_v1|t|applied
P|D9 anchor in authorize_owned_media_v4|t|applied
P|no carriage return in authorize_owned_media_v4|t|16548
P|no carriage return in media_safety_install_slot_v1|t|4584
P|no carriage return in media_safety_slot_target_check_v1|t|4106
````

### `p0-verify-cmp` (node cmpverify.mjs <round-2 final-verify.txt> p0-verify.txt D8,D9,D10)

````text
transaction_read_only=on
MATCH D10  ok=t (want t)  authorize_owned_media_v4 carries verse_engagement_settings  []
MATCH D10  ok=t (want t)  media_safety_install_slot_v1 carries verse_engagement_settings  []
MATCH D10  ok=t (want t)  media_safety_slot_target_check_v1 carries verse_engagement_settings  []
MATCH D8   ok=t (want t)  RLS on, no policy  [rls=true policies=0]
MATCH D8   ok=t (want t)  columns  [verse_id:integer!,comments_members_only:boolean!,anonymous_name:text,anonymous_picture:text,updated_by:bigint,updated_at:timestamp with time zone!]
MATCH D8   ok=t (want t)  constraints (pk, two checks, two fks)  [verse_engagement_settings_anonymous_name_check:c,verse_engagement_settings_anonymous_picture_check:c,verse_engagement_settings_pkey:p,verse_engagement_settings_]
MATCH D8   ok=t (want t)  grants: service_role S/I/U/D; anon and authenticated none  [{postgres=arwdDxtm/postgres,service_role=arwd/postgres}]
MATCH D8   ok=t (want t)  table verse_engagement_settings exists  [verse_engagement_settings]
MATCH D9   ok=t (want t)  authorize_owned_media_v4 calls the helper  []
MATCH D9   ok=t (want t)  helper media_post_shared_with_v1: SECURITY DEFINER; no EXECUTE for anon, authenticated  [secdef=true acl={postgres=X/postgres}]
MATCH D9   ok=t (want t)  index main_messages_shared_content_idx  [CREATE INDEX main_messages_shared_content_idx ON public.main_messages USING btree ((((meta -> 'sharedContent'::text) ->> 'contentId'::text))) WHERE ((meta ->> ']
MATCH INV  ok=t (want t, detail unchanged)  authorize_owned_media_v4: SECURITY DEFINER, owner postgres, ACL unchanged  [{postgres=X/postgres,service_role=X/postgres}]
MATCH INV  ok=t (want t, detail unchanged)  media_safety_install_slot_v1: SECURITY DEFINER, owner postgres, ACL unchanged  [{postgres=X/postgres}]
MATCH INV  ok=t (want t, detail unchanged)  media_safety_slot_target_check_v1: SECURITY DEFINER, owner postgres, ACL unchanged  [{postgres=X/postgres}]
MATCH P    ok=t (want t)  D10 anchors in authorize_owned_media_v4  [applied]
MATCH P    ok=t (want t)  D10 anchors in media_safety_install_slot_v1  [applied]
MATCH P    ok=t (want t)  D10 anchors in media_safety_slot_target_check_v1  [applied]
MATCH P    ok=t (want t)  D9 anchor in authorize_owned_media_v4  [applied]
MATCH P    ok=t (want t)  no carriage return in authorize_owned_media_v4  [16548]
MATCH P    ok=t (want t)  no carriage return in media_safety_install_slot_v1  [4584]
MATCH P    ok=t (want t)  no carriage return in media_safety_slot_target_check_v1  [4106]
RESULT: all rows as required
````

### `p0-trees`

````text
### P0 git trees 2026-10-20T01:47:04Z
$ git rev-parse R3:backend-logic / R:backend-logic
R3 c11fbb695395640a0fb68637c6e05638e60932c4
R  c11fbb695395640a0fb68637c6e05638e60932c4
equal
$ git rev-parse R3:shared / R:shared
R3 641311969d4eed8fbbfeb7bb7d7ecd056309d4fc
R  641311969d4eed8fbbfeb7bb7d7ecd056309d4fc
equal
$ git rev-parse R3:infra / R:infra
R3 05c948f48cb9ef0021620d19a472168e042663d6
R  05c948f48cb9ef0021620d19a472168e042663d6
equal
$ git rev-parse R3:rora-frontend/vercel.json / R:rora-frontend/vercel.json
R3 7309c0ca04ae68bfbf2c4ea827ef30b3398627f6
R  7309c0ca04ae68bfbf2c4ea827ef30b3398627f6
equal
$ git rev-parse R3:rora-frontend/public / R:rora-frontend/public
R3 8eb41a9903cc80272864ec1df2d1fcc73e8cad16
R  8eb41a9903cc80272864ec1df2d1fcc73e8cad16
equal
expected backend-logic c11fbb695395640a0fb68637c6e05638e60932c4
$ git diff --stat R R3 -- . ":(exclude)docs"
 .../src/main/components/ShareSheetModal.jsx        | 38 ++++++++++----
 .../src/main/components/SharedVersePostDialog.jsx  | 56 ++++++++++++++++----
 rora-frontend/src/main/feed/JoinedPostChrome.jsx   |  4 +-
 rora-frontend/src/main/main.css                    | 26 +++++++--
 .../main/profileLibrary/ProfileVerseLibrary.jsx    | 25 +++++----
 .../src/main/profileLibrary/savedPostAction.js     | 45 ++++++++++++++++
 .../tests/fixtures/batch5-owner-extras.html        |  1 +
 .../tests/fixtures/batch5-owner-extras.jsx         | 61 ++++++++++++++++++++++
 .../tests/fixtures/batch5-release-fix.html         |  9 ++++
 .../tests/fixtures/batch5-release-fix.vite.mjs     |  4 ++
 10 files changed, 234 insertions(+), 35 deletions(-)
````

### `W1-before-checks-strict-ct` (first run; the 2 assetlinks FAILs are the checker defect of note 1)

````text
### W1 §4 checks (before W1, production dpl_E4x9 = R 52412cee) 2026-10-20T01:47:19Z expected entry=index-BTHx7dfa.js
# UAs: TikTok in-app iPhone = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0
#      TikTok in-app Android = Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 trill_370104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/37.1.4 ByteLocale/en Region/US BytedanceWebview/d8a21c6 TikTok/37.1.4
#      WhatsApp = WhatsApp/2.23.20.0; Discordbot = Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)
#      iPhone Safari = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1
## rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R3-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R3-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
  => FAIL (want 200 application/json, bytes equal to R3's file)
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
TikTok in-app Android /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
  => PASS
## app.rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R3-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R3-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
  => FAIL (want 200 application/json, bytes equal to R3's file)
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
TikTok in-app Android /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
  => PASS
### checks failed: 2
````

### `W1-before-checks` (corrected checker)

````text
### W1 §4 checks (before W1, production dpl_E4x9 = R 52412cee) 2026-10-20T01:47:48Z expected entry=index-BTHx7dfa.js
# UAs: TikTok in-app iPhone = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0
#      TikTok in-app Android = Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 trill_370104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/37.1.4 ByteLocale/en Region/US BytedanceWebview/d8a21c6 TikTok/37.1.4
#      WhatsApp = WhatsApp/2.23.20.0; Discordbot = Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)
#      iPhone Safari = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1
## rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R3-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R3-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
  => PASS
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
TikTok in-app Android /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
  => PASS
## app.rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R3-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R3-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
  => PASS
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
TikTok in-app Android /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
  => PASS
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
  => PASS
### checks failed: 0
````

### `W1-assets-before-summary` (node w1-assets.mjs W1-assets-before.json)

````text
{"at_utc":"2026-10-20T01:48:10.735Z","html":{"https://rorasocial.com":{"status":200,"sha256":"fb848dcbc62db594106179bfd7878ec5d2e5182d460c6958dcac9c10494eeb00","bytes":1447},"https://app.rorasocial.com":{"status":200,"sha256":"fb848dcbc62db594106179bfd7878ec5d2e5182d460c6958dcac9c10494eeb00","bytes":1447}},"htmlIdentical":true,"entry":"index-BTHx7dfa.js","entrySha256":"9094fa09193c535ceafd1b2f67a63bdfc25ebaf85e0539fbb2462486c0539db0","entryBytes":4424204,"assetCount":63,"js":61,"css":2,"notAssets":[],"receiptSha256":"bb0e2aa076a9ef82b463abdba2858c6b319f244a1ad337484489ae835a9b514d"}
````

### `local-build-r3` (last 40 lines of npm run build)

````text
### local build of R3 (no deploy, no commit) 2026-10-20T01:48:10Z
$ git rev-parse HEAD
c61133d3176fd063ba97c455ebded0f5de874ad4
$ npm run build
dist/assets/channelNodePreview-DUT2Drgp.js               0.31 kB │ gzip:     0.23 kB
dist/assets/contextPanePreview-WOp4y1S6.js               0.31 kB │ gzip:     0.24 kB
dist/assets/profileOverlayPreview-D4Jblw-o.js            0.31 kB │ gzip:     0.24 kB
dist/assets/readerMastPreview-DFwpGCPI.js                0.39 kB │ gzip:     0.29 kB
dist/assets/readerTopicRailPreview-DAGF37Ly.js           0.39 kB │ gzip:     0.30 kB
dist/assets/readerDiscussionPreview-D6KIBkWX.js          0.39 kB │ gzip:     0.30 kB
dist/assets/readerCuratorPreview-Po0laztU.js             0.40 kB │ gzip:     0.30 kB
dist/assets/readerFeaturedPreview-eWomrXsP.js            0.40 kB │ gzip:     0.30 kB
dist/assets/readerWorksPreview-B5osFVxp.js               0.41 kB │ gzip:     0.31 kB
dist/assets/readerIdentityPreview-CF82TXA5.js            0.50 kB │ gzip:     0.35 kB
dist/assets/rangeControls-DSuAzMGp.js                    0.69 kB │ gzip:     0.36 kB
dist/assets/readerCompositionPreview-B4yGRmrG.js         0.78 kB │ gzip:     0.44 kB
dist/assets/enumControls-QxkakSxp.js                     0.98 kB │ gzip:     0.46 kB
dist/assets/colorControls-PMKLdXMI.js                    1.53 kB │ gzip:     0.83 kB
dist/assets/typographyControls-CGvtMF5P.js               1.68 kB │ gzip:     0.87 kB
dist/assets/controlPrimitives-BqGTarkB.js                3.15 kB │ gzip:     1.36 kB
dist/assets/showcasePreviewPrimitives-Dzh3KM2e.js        5.22 kB │ gzip:     1.77 kB
dist/assets/paint.surface.v1-DEda6_oE.js                 6.45 kB │ gzip:     2.64 kB
dist/assets/channelHubPreviewPrimitives-DHs9BYpu.js      8.32 kB │ gzip:     2.51 kB
dist/assets/readerPreviewPrimitives-uplTqFJ7.js         12.02 kB │ gzip:     3.55 kB
dist/assets/DraftPreviewRoute-Cwh1YwOz.js               15.30 kB │ gzip:     5.47 kB
dist/assets/DesignStudioRuntime-DduiW8DX.js            209.21 kB │ gzip:    59.58 kB
dist/assets/vendor-BQ-s44MH.js                         893.28 kB │ gzip:   250.68 kB
dist/assets/index-CDbSanx-.js                        4,426.10 kB │ gzip: 1,202.16 kB

(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 13.63s

> rora-frontend@0.0.0 postbuild
> node scripts/assertPrivateDataPlaneBundle.mjs

Private-data-plane bundle assertion passed: 69 text assets, 8037052 bytes, 0 forbidden findings.
npm notice
npm notice New minor version of npm available! 11.11.0 -> 11.21.1
npm notice Changelog: https://github.com/npm/cli/releases/tag/v11.21.1
npm notice To update run: npm install -g npm@11.21.1
npm notice
exit=0
end 2026-10-20T01:48:27Z
````

### `W1-deploy`

````text
### W1 2026-10-20T01:48:18Z
$ node vercel-state.mjs W1-vercel-before.json dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT
production still dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT: OK
$ node w1-deploy.mjs
{"at_utc":"2026-10-20T01:48:23.366Z","created":"dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W","url":"rora-12724xcl0-joshua-nyamoris-projects.vercel.app"}
{"at_utc":"2026-10-20T01:48:23.669Z","id":"dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"INITIALIZING","url":"rora-12724xcl0-joshua-nyamoris-projects.vercel.app","aliases":["rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"c61133d3176fd063ba97c455ebded0f5de874ad4","ref":"server/main-batch5-r","target":"production"}
{"at_utc":"2026-10-20T01:48:34.230Z","id":"dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"BUILDING","url":"rora-12724xcl0-joshua-nyamoris-projects.vercel.app","aliases":["rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"c61133d3176fd063ba97c455ebded0f5de874ad4","ref":"server/main-batch5-r","target":"production"}
{"at_utc":"2026-10-20T01:49:16.752Z","id":"dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"READY","url":"rora-12724xcl0-joshua-nyamoris-projects.vercel.app","aliases":["rorasocial.com","app.rorasocial.com","rora-iota.vercel.app","www.rorasocial.com","rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"c61133d3176fd063ba97c455ebded0f5de874ad4","ref":"server/main-batch5-r","target":"production"}
exit=0
````

### `W1-request.json`

````text
{
  "at_utc": "2026-10-20T01:48:20.769Z",
  "body": {
    "name": "rora",
    "project": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
    "target": "production",
    "gitSource": {
      "type": "github",
      "repoId": 1120928789,
      "ref": "server/main-batch5-r",
      "sha": "c61133d3176fd063ba97c455ebded0f5de874ad4"
    }
  },
  "rollback": "dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT"
}
````

### `W1-vercel-after`

````text
## vercel inspect https://rorasocial.com --scope joshua-nyamoris-projects   2026-10-20T01:49:32Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-12724xcl0-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [668ms]

  General

    id		dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W
    name	rora
    target	production
    status	● Ready
    url		https://rora-12724xcl0-joshua-nyamoris-projects.vercel.app
    created	Mon Oct 19 2026 18:48:23 GMT-0700 (Pacific Daylight Time) [1m ago]


## vercel inspect https://app.rorasocial.com --scope joshua-nyamoris-projects   2026-10-20T01:49:34Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "app.rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-12724xcl0-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [601ms]

  General

    id		dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W
    name	rora
    target	production
    status	● Ready
    url		https://rora-12724xcl0-joshua-nyamoris-projects.vercel.app
    created	Mon Oct 19 2026 18:48:23 GMT-0700 (Pacific Daylight Time) [1m ago]


## vercel-state.mjs (read-only API) 2026-10-20T01:49:36Z
production = dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W: OK
````

### `W1-deployment-gitsource.json` (node vercel-gitsource.mjs dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W)

````text
{
  "checked_at_utc": "2026-10-20T01:49:56.405Z",
  "id": "dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W",
  "projectId": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
  "readyState": "READY",
  "target": "production",
  "url": "rora-12724xcl0-joshua-nyamoris-projects.vercel.app",
  "createdAt": 1792460903079,
  "ready": 1792460951404,
  "alias": [
    "rorasocial.com",
    "app.rorasocial.com",
    "rora-iota.vercel.app",
    "www.rorasocial.com",
    "rora-joshua-nyamoris-projects.vercel.app",
    "rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"
  ],
  "gitSource": {
    "type": "github",
    "repoId": 1120928789,
    "ref": "server/main-batch5-r",
    "sha": "c61133d3176fd063ba97c455ebded0f5de874ad4"
  },
  "meta": {
    "githubCommitSha": "c61133d3176fd063ba97c455ebded0f5de874ad4",
    "githubCommitRef": "server/main-batch5-r",
    "githubRepo": "rora",
    "githubCommitMessage": "docs(b5-r2b): R3 website-only release proposal and assembly evidence\n\nR3 = R 52412cee + client 04d828ef (iMac pass #464: A1 keyboard, A2 stacking, owner\nextras). Only rora-frontend/src (6 files) and test fixtures differ from R; backend-logic\nc11fbb69, SQL, shared, infra, admin portal, vercel.json, .well-known, ios and android\nnative equal R. Client build check, whole backend suite (0 newly failing), node:test and\nlegal pass. Proposal: P0, W1 (Vercel from R3), V; no SQL, no API deploy (API 446995f5 =\n52412cee, backend tree equal to R3's); website rollback dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT.\nNothing deployed.\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
  }
}
````

### `W1-after-checks`

````text
### W1 §4 checks (after W1, production dpl_EMF5 = R3 c61133d3) 2026-10-20T01:49:46Z expected entry=index-BHjUKczy.js
# UAs: TikTok in-app iPhone = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0
#      TikTok in-app Android = Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 trill_370104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/37.1.4 ByteLocale/en Region/US BytedanceWebview/d8a21c6 TikTok/37.1.4
#      WhatsApp = WhatsApp/2.23.20.0; Discordbot = Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)
#      iPhone Safari = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1
## rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R3-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R3-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
  => PASS
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BHjUKczy.js
  => PASS
TikTok in-app Android /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BHjUKczy.js
  => PASS
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BHjUKczy.js
  => PASS
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-BHjUKczy.js
  => PASS
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
  => PASS
## app.rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R3-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R3-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
  => PASS
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BHjUKczy.js
  => PASS
TikTok in-app Android /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BHjUKczy.js
  => PASS
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BHjUKczy.js
  => PASS
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-BHjUKczy.js
  => PASS
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
  => PASS
### checks failed: 0
````

### `W1-assets-summary` (node w1-assets.mjs W1-assets.json)

````text
{"at_utc":"2026-10-20T01:49:32.922Z","html":{"https://rorasocial.com":{"status":200,"sha256":"5cabd0e562f6621bdc391658d8925ccae00f8cfd83d8c94bb0f5d4138ac3f0fa","bytes":1447},"https://app.rorasocial.com":{"status":200,"sha256":"5cabd0e562f6621bdc391658d8925ccae00f8cfd83d8c94bb0f5d4138ac3f0fa","bytes":1447}},"htmlIdentical":true,"entry":"index-BHjUKczy.js","entrySha256":"9820892cb36f0c973588830f468c8bffe30e62fce18ce63f70ba5f644a739409","entryBytes":4426846,"assetCount":63,"js":61,"css":2,"notAssets":[],"receiptSha256":"64e0cdce27ce8377f040e1f3ed4045ae4ac159322c946ac46a301381259266ae"}
````

### `W1-build-compare` (node w1-build-compare.mjs W1-assets.json rora-frontend/dist/assets <markers>)

````text
{"servedCount":63,"localCount":63,"servedNamesStripped":61,"sameNamesHashStripped":true,"onlyServed":[],"onlyLocal":[],"sameFullNames":7}
{"markersInServedAssets":{"Save acknowledgment missing":["index-BHjUKczy.js"],"Save state unavailable":["index-BHjUKczy.js"],".is-profile-picker input:focus":["index-BHjUKczy.js"]}}
````

### `final-state`

````text
### final state 2026-10-20T01:50:42Z
$ node rel.mjs health
{"at":"2026-10-20T01:50:42.654Z","health":{"httpStatus":200,"status":"ok","deployedSha":"52412cee98a93b871658fb7da05a26f795028267","version":"52412cee98a9","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","poller":"ok","drift":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-20T01:48:55.742Z","lastSucceededAt":"2026-10-20T01:48:55.815Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":72,"successRuns":72}}}
$ node rel.mjs rail
{"at":"2026-10-20T01:50:43.828Z","automaticApiTriggers":0,"api":{"latest":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z"},"active":[{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
````

### `final-verify`

````text
### final verify 2026-10-20T01:50:45Z ($ psql.sh -ver MAIN_B5R2_verify_readonly.sql)
on
D10|authorize_owned_media_v4 carries verse_engagement_settings|t|
D10|media_safety_install_slot_v1 carries verse_engagement_settings|t|
D10|media_safety_slot_target_check_v1 carries verse_engagement_settings|t|
D8|RLS on, no policy|t|rls=true policies=0
D8|columns|t|verse_id:integer!,comments_members_only:boolean!,anonymous_name:text,anonymous_picture:text,updated_by:bigint,updated_at:timestamp with time zone!
D8|constraints (pk, two checks, two fks)|t|verse_engagement_settings_anonymous_name_check:c,verse_engagement_settings_anonymous_picture_check:c,verse_engagement_settings_pkey:p,verse_engagement_settings_updated_by_fkey:f:rora:n,verse_engagement_settings_verse_id_fkey:f:verses:c
D8|grants: service_role S/I/U/D; anon and authenticated none|t|{postgres=arwdDxtm/postgres,service_role=arwd/postgres}
D8|table verse_engagement_settings exists|t|verse_engagement_settings
D9|authorize_owned_media_v4 calls the helper|t|
D9|helper media_post_shared_with_v1: SECURITY DEFINER; no EXECUTE for anon, authenticated|t|secdef=true acl={postgres=X/postgres}
D9|index main_messages_shared_content_idx|t|CREATE INDEX main_messages_shared_content_idx ON public.main_messages USING btree ((((meta -> 'sharedContent'::text) ->> 'contentId'::text))) WHERE ((meta ->> 'type'::text) = 'shared_content'::text)
INV|authorize_owned_media_v4: SECURITY DEFINER, owner postgres, ACL unchanged|t|{postgres=X/postgres,service_role=X/postgres}
INV|media_safety_install_slot_v1: SECURITY DEFINER, owner postgres, ACL unchanged|t|{postgres=X/postgres}
INV|media_safety_slot_target_check_v1: SECURITY DEFINER, owner postgres, ACL unchanged|t|{postgres=X/postgres}
P|D10 anchors in authorize_owned_media_v4|t|applied
P|D10 anchors in media_safety_install_slot_v1|t|applied
P|D10 anchors in media_safety_slot_target_check_v1|t|applied
P|D9 anchor in authorize_owned_media_v4|t|applied
P|no carriage return in authorize_owned_media_v4|t|16548
P|no carriage return in media_safety_install_slot_v1|t|4584
P|no carriage return in media_safety_slot_target_check_v1|t|4106
````

### `final-verify-cmp` (node cmpverify.mjs p0-verify.txt final-verify.txt D8,D9,D10; the outputs are also byte-identical (cmp))

````text
transaction_read_only=on
MATCH D10  ok=t (want t)  authorize_owned_media_v4 carries verse_engagement_settings  []
MATCH D10  ok=t (want t)  media_safety_install_slot_v1 carries verse_engagement_settings  []
MATCH D10  ok=t (want t)  media_safety_slot_target_check_v1 carries verse_engagement_settings  []
MATCH D8   ok=t (want t)  RLS on, no policy  [rls=true policies=0]
MATCH D8   ok=t (want t)  columns  [verse_id:integer!,comments_members_only:boolean!,anonymous_name:text,anonymous_picture:text,updated_by:bigint,updated_at:timestamp with time zone!]
MATCH D8   ok=t (want t)  constraints (pk, two checks, two fks)  [verse_engagement_settings_anonymous_name_check:c,verse_engagement_settings_anonymous_picture_check:c,verse_engagement_settings_pkey:p,verse_engagement_settings_]
MATCH D8   ok=t (want t)  grants: service_role S/I/U/D; anon and authenticated none  [{postgres=arwdDxtm/postgres,service_role=arwd/postgres}]
MATCH D8   ok=t (want t)  table verse_engagement_settings exists  [verse_engagement_settings]
MATCH D9   ok=t (want t)  authorize_owned_media_v4 calls the helper  []
MATCH D9   ok=t (want t)  helper media_post_shared_with_v1: SECURITY DEFINER; no EXECUTE for anon, authenticated  [secdef=true acl={postgres=X/postgres}]
MATCH D9   ok=t (want t)  index main_messages_shared_content_idx  [CREATE INDEX main_messages_shared_content_idx ON public.main_messages USING btree ((((meta -> 'sharedContent'::text) ->> 'contentId'::text))) WHERE ((meta ->> ']
MATCH INV  ok=t (want t, detail unchanged)  authorize_owned_media_v4: SECURITY DEFINER, owner postgres, ACL unchanged  [{postgres=X/postgres,service_role=X/postgres}]
MATCH INV  ok=t (want t, detail unchanged)  media_safety_install_slot_v1: SECURITY DEFINER, owner postgres, ACL unchanged  [{postgres=X/postgres}]
MATCH INV  ok=t (want t, detail unchanged)  media_safety_slot_target_check_v1: SECURITY DEFINER, owner postgres, ACL unchanged  [{postgres=X/postgres}]
MATCH P    ok=t (want t)  D10 anchors in authorize_owned_media_v4  [applied]
MATCH P    ok=t (want t)  D10 anchors in media_safety_install_slot_v1  [applied]
MATCH P    ok=t (want t)  D10 anchors in media_safety_slot_target_check_v1  [applied]
MATCH P    ok=t (want t)  D9 anchor in authorize_owned_media_v4  [applied]
MATCH P    ok=t (want t)  no carriage return in authorize_owned_media_v4  [16548]
MATCH P    ok=t (want t)  no carriage return in media_safety_install_slot_v1  [4584]
MATCH P    ok=t (want t)  no carriage return in media_safety_slot_target_check_v1  [4106]
RESULT: all rows as required
````

### `W1-assets` (served JS/CSS graph after W1, followed from the served bytes; receipt sha256 = sha256 of these lines)

````text
910e621dbf22d8f2028957d8744d1aac1cc2c99fe69803ec3f1809d403dcab7b  assets/artistPreview-CAI_ATpy.js
9cde112bb5f7fe61ab2b1539eeb434a6526b7561e39ce876e8b633b103ef6feb  assets/boolean.toggle.v1-Bj43pQ_c.js
ebf67fc431e47fc540ec8857c58b296bd905481d7c5a443f4c76d9ab6835baa4  assets/channelHubPreviewPrimitives-C0NWdtGs.js
f95651303e93bcd3ba03f3d0bc9ce5ed73a6a974506e7ddbfe7b9618f0671fed  assets/channelNodePreview-BViarAu7.js
3c4131da09b9392b1d63e50884169b237d061d4141c7640506651b092be559c8  assets/color.palette.v1-Bz-lq1EF.js
ca49ad1b4a988da07852a57bd90586620484cde4c1f70e538bc8712257a32a25  assets/color.solid.v1-DG3gi7lf.js
5f2c7c6b8c9053bdcfedc5d10f28ef38531127b0664c3cf3a30db29e64664d18  assets/colorControls-DeZBHSzR.js
77d8d6816622709db53e83467a62fdd44112993e8de1784d2607c5a5c43605a6  assets/composerPreview-D9iUnowt.js
d93f3b58da34e8e1aaac5f065c81e202403e5264c66f07a9debffbf23fbf5234  assets/composerPreview-fStTKL36.js
b717ebd81bdbe141dc218fb39a185900a1f272a1efdc96bb0e52b443b17f1072  assets/compositionPreview-CCF8EIYB.js
a38b097913c7c1b9cd258d5d0b22a15bc3ff04ec8e3eeded863394cafae4f9da  assets/compositionPreview-odcJhkws.js
18e8fadd37ad734a771b14e8422120c20b42f82740dd447fe335e231aab7dac8  assets/compositionSurfacePreview-Cg5qDM6e.js
d557a70ed8fbbf671a47a2027b7ac22b4fd4845aa1e1a08b7d8504d6e9caf870  assets/contextPanePreview-CKsnPqHR.js
c345d0f7eba561282da7a03326f948b19eb4af5968db65df90968e02be26fc62  assets/controlPrimitives-I3FC-OzF.js
b82770155753d47b6a8e9ffebec1076e08515a20f731877d66d58e2b9852566d  assets/DesignStudioRuntime-CCysgwl2.js
e90d8a949c9defa6ff5c0683b6ed457c8b573a93d1557df7f2d2411479774c5d  assets/DesignStudioRuntime-s-_s0vOR.css
3b2483050b9988a7ade32d08d2043d85548c16071e13ba96319964801af314c8  assets/domainMastPreview-BHMdwrpg.js
6d9f70e614b9f94ce261bb78964b5bdcbb72be350d17564fdd6bacf126328fa5  assets/DraftPreviewRoute-BL55X1nx.js
27e0592c5097eeea42d7c9c0514ab28855e93ddd27dde32215062ab01e9d9afd  assets/enum.segmented.v1-BIAw9hcV.js
0efb50ff4c0cbd8563d841ad71595ff693c7ce1db404cb921fa3bc3194dd200d  assets/enum.select.v1-Cnt50jtG.js
82dc79992cc66354449af26d6017d5e663295fceacaddf4ed29af590bd64a4b0  assets/enumControls-BFZjLrAz.js
863cd57384fb887c07b0b8d33595d05b18a92e61157d6073660832301fe68883  assets/featuringHeadingPreview-BVzTFh0S.js
260d51e8e847f2da28e1a6e729d3e5a072dbfc5b7b9a68e69691e1fd40b001fe  assets/floorPreview-RhUq4SBK.js
38e25368911df697a197107fa81a95ad2667e8855e94f26a8310c36303061107  assets/homeRailPreview-CDlx33Ah.js
9820892cb36f0c973588830f468c8bffe30e62fce18ce63f70ba5f644a739409  assets/index-BHjUKczy.js
6ee82144f5a7ee32266661922b24e14cfdf9d8c977c731ecb5cd330ec48d0edb  assets/index-Crj4__90.css
5ab7f8b6b648d446946b333c5e53dc25a0e563d8eaaee97a6b2eaa65c20197f1  assets/inherit.reset.v1-DsxXADiu.js
983275f90a468866b93e199a0c67de701cbf19ae303e9967fb78c54abfb23d73  assets/length.range.v1-xsCGUg_-.js
eca4ca97ea40e2654de2c5896c9a878de6245ef15be6943d20431f4004f2cb4c  assets/number.range.v1-DSaqNNr1.js
f2598ca87f2312b3d2335fc1aa14e817c752f2e567cdf2a9508977fea4252645  assets/paint.surface.v1-CS0KcyvY.js
ae84899cecc2ec19330e21c5eddfc920c948c29ea6322af5b80cc57bda112a1b  assets/profileOverlayPreview-DtJekpEj.js
ef19d72e7d211bc84f8191dd8ad4a32ba4cbb44cb038fabca43be99a3bc0dd1b  assets/radius.range.v1-CzBi-MDE.js
3d7fcd8c6414bc2338034d6828252300b22b5cab92a75f7b13d92213d9d87274  assets/railSectionsPreview-DaOxiULc.js
bb59c3b336d7f126a4ee4b8e2046d3176902860bbe6ec6739f867d10c1906393  assets/rangeControls-C1rcdINe.js
ad19a7cd8b330a8c9dc91693bbfbc8e55718de1a65259ed7fe95038a47d7e9c3  assets/readerCompositionPreview-YmUeluZT.js
ec8e98b55cbbd348030be8c1eee7b5f3cb5712bd4336b5ef7a0e3663bb77938d  assets/readerCuratorPreview-DUiU756B.js
5b56e87686d9fc1cc4a1c032b719058e2d479a5a12b06afdaa7d9e812801a856  assets/readerDiscussionPreview-ChE4Pr4p.js
852ffe9e3b32ae7c967b3511b91cceea735546d603e25f503ae22d12235851f2  assets/readerFeaturedPreview-pRD7atyV.js
e3d52f03f89a9a2956f5625ab91b45b9753b9a7b3d0e70f7a00e3e38d0ef8bd8  assets/readerIdentityPreview-1AGy9G1h.js
c88cefb32ba011e37687b1174c1bb31edd3d3d2442946393e3f8f6476ff896bc  assets/readerMastPreview-CNLwgQUP.js
d36a2d88c2ea572956baab8f3d009542c64a982bf3b797cb5b8399bfe5d6951f  assets/readerPreviewPrimitives-DSdFCPZ7.js
9b84be2f09a07baf8e7f30835956a3d636140979b3e97b92fad45d227c92716d  assets/readerShellPreview-B7rPpnU3.js
15d51154dc17c3d889cf03e30cdca7f680437d67be1180c6d53b27d10e02dcb6  assets/readerTopicRailPreview-Dzw481PD.js
547bb202dd50e23a9b8cc91803ee33dfd89a11b91861c1a7128a841560e0d38f  assets/readerWorksPreview-CND4AsA5.js
9db8ff4003f8eda77cdffeccf7b915255dd080d8e9b67162bf12ea95ed29f081  assets/resource.image.v1-arekvBnK.js
efb2a3261fc60b61f369a5f3448014d0e0f8becae8b8d26f5fd08fad5a2f136e  assets/seriesPreview-Dq8lKVG1.js
1d6bdb48521515d07b5d84afcfd52c111d3d0c807087c22c2585db1dcec75711  assets/shadow.preset.v1-C5N2X3DS.js
450aff1d2a27f0cc0feb41af27be25f3da582b7c26732f2d9fe46f25ff16c96b  assets/showcasePreviewPrimitives-DJShy3Zq.js
4e84a9055cec04da96fcc272ae1e7e110d903231234b946154846688b8faa98a  assets/showcaseShellPreview-XcWwwcbc.js
561df9e2960d5574f39b021aa4b871fe9169e5926303ca57c7fdbc3528d9fa45  assets/spacing.range.v1-Cvbp3NiL.js
29c3699016e43c8af8abe9fa0c92895ef9ba3d35c86c29d423307d099fb154a6  assets/stagePreview-Bq_JNrg8.js
a762cd31abc4e23a154c64e1bc859f14b0174d9e621606d4731ff3305bc6609c  assets/studioMaterialsPreview-CpczYfYM.js
31decbf36a375545a75687c44552fc6867fd8c32ecd89ec9f26185761d91ebd5  assets/typography.family.v1-CwFr2P6v.js
7dcc71cbc4ccb927dfe28d62c8d16100b94eda16479e9bf9e984285448eff033  assets/typography.weight.v1-BPJxR5YI.js
f71fb4ed4fc775bd7b726884f075d3531914553e8baa8de90975b835a2dac99d  assets/typographyControls-CGvtMF5P.js
5ea68f0f34dada294fc613cf7dd7c467a844a4cc8b33d7bdd6d460ceeae9ae8f  assets/vendor-BQ-s44MH.js
c9a4a80aefba0b8b54eb972ed37ac84d4cf9f68962fc9ad31c137c704e7ef815  assets/verseIdentityPreview-CnOss8Dx.js
537efbe73e15ce0fa0cd971940808c5f0f28a60fa013a1eaafa355b7317dd840  assets/verseShellPreview-0BeTzSH8.js
feb322a9b8d16189ed5205423326446d60b283113ed81b17b93f4876aa0dede4  assets/wallCanvasPreview-ClpWI4wS.js
e95af7ec7855419f69fde4532971de85bcdf529b7c8a1eaef777e7566eb2a506  assets/workDetailStoryPreview-BbEQohWx.js
ae09c4061e31a5dac20042718bcb0c3b65c1613b92f212d84880199b3ef1897a  assets/workDiscussionPreview-Cq05HhOD.js
674ca1ebd91b7494f6fb3cc0ce9efd368970d34d02ac6aadb86a9c67232ac347  assets/workPlatePreview-DMZIivfH.js
ab2fe1e79c496abef10a0d8ece2133eed27834ba31ba442ff838c35a3a0be172  assets/worksHeadingPreview-DA-TMI55.js
````

## Scripts

Round 1 tools used unchanged: `rel.mjs` (read-only modes only) and `vercel-state.mjs`. Round 2's `cmpverify.mjs` was used unchanged. All three are printed below, followed by this round's tools.

### `rel.mjs` (sha256 `8ceef24bc1df8b53b2e3dffa005fa32b2a15bceb7cc08240cea5a536ff445758`)

````js
// MAIN-B5 release helper (operator session, owner grant 2026-10-18; MAIN-B4 rel.mjs with paths and UA changed). Modeled on
// docs/reports/feed-batch2-release-evidence/execution-record/{runtime,deploy-api}.mjs.
// Never prints tokens, connection strings or variable values.
//   node rel.mjs health
//   node rel.mjs rail                          -> triggers, API active/latest deployments, variable fingerprint
//   node rel.mjs dep <deploymentId>            -> one deployment (status, commitHash, canRollback)
//   node rel.mjs deploy <sha> <priorDeploymentId> <priorSha>
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/package.json');
const local = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8', API = '6c69ae7e-7a42-40a1-9cf7-45936d7e298c';
const KEY = new URL('./fingerprint-key', import.meta.url).pathname;
const must = (v, label) => { if (!v) throw Error(label); };
const now = () => new Date().toISOString();
const out = (o) => console.log(JSON.stringify({ at: now(), ...o }));

async function gql(query, variables = {}) {
  const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST',
    headers: { authorization: `Bearer ${local.BUILD_RAILWAY_TOKEN}`, 'content-type': 'application/json', 'user-agent': 'Rora-MainB5-owner-granted-release/1' },
    body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30000) });
  const b = await r.json();
  must(r.ok && !b.errors, 'Railway request failed: ' + (b.errors?.[0]?.message || r.status));
  return b.data;
}
function fingerprint(v) {
  if (!fs.existsSync(KEY)) fs.writeFileSync(KEY, crypto.randomBytes(32), { mode: 0o600 });
  const sorted = JSON.stringify(v, (k, val) => val && typeof val === 'object' && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort()) : val);
  return crypto.createHmac('sha256', fs.readFileSync(KEY)).update(sorted).digest('hex').slice(0, 16);
}
const variables = async () => (await gql('query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}', { p: P, e: E, s: API })).variables;
const deployment = async (id) => (await gql('query($id:String!){deployment(id:$id){id status canRollback canRedeploy createdAt meta}}', { id })).deployment;
const safe = (d) => d && ({ id: d.id, status: d.status, sha: d.meta?.commitHash ?? null, repo: d.meta?.repo ?? null, branch: d.meta?.branch ?? null, createdAt: d.createdAt, canRollback: d.canRollback });
async function services() {
  const d = await gql('query($p:String!){project(id:$p){environments{edges{node{id serviceInstances{edges{node{serviceId serviceName latestDeployment{id status createdAt meta} activeDeployments{id status createdAt meta}}}}}}}}}', { p: P });
  return d.project.environments.edges.find((x) => x.node.id === E).node.serviceInstances.edges.map((x) => ({
    id: x.node.serviceId, name: x.node.serviceName, latest: safe(x.node.latestDeployment), active: (x.node.activeDeployments || []).map(safe) }));
}
async function triggers() {
  const d = await gql('query($p:String!,$e:String!,$s:String!){deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$s){edges{node{id}}}}', { p: P, e: E, s: API });
  return d.deploymentTriggers.edges.length;
}
async function health() {
  const r = await fetch('https://api.rorasocial.com/health', { signal: AbortSignal.timeout(30000) });
  const b = await r.json();
  const workers = Object.fromEntries(Object.entries(b.workers || {}).map(([k, w]) => [k, w.status]));
  return { httpStatus: r.status, status: b.status, deployedSha: b.deployedSha, version: b.version, checks: b.checks, workersAllOk: Object.values(workers).every((s) => s === 'ok'),
    workers, action_receipts: b.workers?.['essential.action_receipts'] };
}
const unrelated = (sv) => sv.filter((s) => s.id !== API).map((s) => ({ id: s.id, name: s.name, active: s.active.map((a) => a.id + ':' + a.sha) }));

const [cmd, ...a] = process.argv.slice(2);
try {
  if (cmd === 'health') out({ health: await health() });
  else if (cmd === 'rail') {
    const sv = await services(); const api = sv.find((s) => s.id === API);
    out({ automaticApiTriggers: await triggers(), api: { latest: api.latest, active: api.active }, otherServices: unrelated(sv), apiVariablesFingerprint: fingerprint(await variables()) });
  } else if (cmd === 'dep') out({ deployment: safe(await deployment(a[0])) });
  else if (cmd === 'deploy') {
    const [S, PRIOR, OLD] = a; must(/^[0-9a-f]{40}$/.test(S) && PRIOR && /^[0-9a-f]{40}$/.test(OLD), 'usage: deploy <sha40> <priorDeploymentId> <priorSha40>');
    must(await triggers() === 0, 'Automatic API deployment trigger present');
    const varsBefore = fingerprint(await variables());
    const before = await services(); const api = before.find((s) => s.id === API);
    must(api.active.some((d) => d.id === PRIOR && d.sha === OLD), 'Prior deployment is not the active one');
    const p = await deployment(PRIOR); must(p.canRollback, 'Prior deployment rollback no longer available');
    const h0 = await health(); must(h0.status === 'ok' && h0.deployedSha === OLD, 'Health is not ok on the prior sha before deploy');
    out({ step: 'preconditions', source: S, prior: safe(p), varsBefore, health: { status: h0.status, deployedSha: h0.deployedSha } });
    const res = await gql('mutation($s:String!,$e:String!,$c:String!){serviceInstanceDeployV2(serviceId:$s,environmentId:$e,commitSha:$c)}', { s: API, e: E, c: S });
    const id = res.serviceInstanceDeployV2; must(typeof id === 'string', 'Deployment response missing ID');
    out({ step: 'triggered', deploymentId: id, source: S });
    const deadline = Date.now() + 25 * 60 * 1000; let last, done;
    while (Date.now() < deadline) {
      const d = await deployment(id);
      if (d.status !== last) { last = d.status; out({ step: 'status', deployment: safe(d) }); }
      if (['FAILED', 'CRASHED', 'REMOVED', 'SKIPPED'].includes(d.status)) throw Error('Deployment ended ' + d.status);
      if (d.status === 'SUCCESS') { must(d.meta?.commitHash === S, 'Deployment source mismatch: ' + d.meta?.commitHash); done = safe(d); break; }
      await new Promise((r) => setTimeout(r, 10000));
    }
    must(done, 'Deployment completion timeout');
    let h;
    for (let i = 0; i < 36; i++) { h = await health(); if (h.httpStatus === 200 && h.status === 'ok' && h.deployedSha === S) break; await new Promise((r) => setTimeout(r, 5000)); }
    must(h.httpStatus === 200 && h.status === 'ok' && h.deployedSha === S, 'Health/source verification failed: ' + JSON.stringify({ s: h.status, sha: h.deployedSha }));
    const varsAfter = fingerprint(await variables()); must(varsAfter === varsBefore, 'API variables changed during deploy');
    const after = await services(); must(JSON.stringify(unrelated(after)) === JSON.stringify(unrelated(before)), 'Unrelated service deployments changed');
    out({ step: 'PASS', deploymentId: id, deployment: done, health: h, varsUnchanged: true, unrelatedUnchanged: true, automaticApiTriggers: await triggers() });
  } else { console.error('usage: health | rail | dep <id> | deploy <sha> <prior> <priorSha>'); process.exitCode = 2; }
} catch (e) { out({ step: 'FAIL', error: e.message }); process.exitCode = 1; }
````

### `vercel-state.mjs` (sha256 `3d0dfc86adc8dbde1107ea13ad00ceb01728101105b275f8c4273edc87c0cae7`)

````js
// MAIN-B5 W1: read-only Vercel state (projects rora, rora-landing-page, rora-waitlist; rora's domains and production).
// Modeled on codex-c7-website-r7-aesthetic evidence read-vercel.mjs. Never prints the token.
//   node vercel-state.mjs <out.json> [<expected production deployment id>]
import fs from 'node:fs';
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const token = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json')).token;
const get = async (path) => {
  const r = await fetch(`https://api.vercel.com${path}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Vercel read HTTP ${r.status} ${path.split('?')[0]}`);
  return r.json();
};
const ids = ['prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', 'prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5', 'prj_IGIU03GjYxdsStlsnzaRfM8A6x1N'];
const projects = [];
for (const id of ids) {
  const p = await get(`/v9/projects/${id}?teamId=${team}`);
  projects.push({ id: p.id, name: p.name, accountId: p.accountId, rootDirectory: p.rootDirectory, framework: p.framework, nodeVersion: p.nodeVersion,
    buildCommand: p.buildCommand, outputDirectory: p.outputDirectory, installCommand: p.installCommand,
    production: { id: p.targets?.production?.id, readyState: p.targets?.production?.readyState, sha: p.targets?.production?.meta?.githubCommitSha ?? null },
    gitProvider: p.link?.type, gitRepoId: p.link?.repoId ?? null, productionBranch: p.link?.productionBranch ?? null,
    envVarCount: Array.isArray(p.env) ? p.env.length : null, envKeysUpdatedAt: Array.isArray(p.env) ? Math.max(0, ...p.env.map((e) => e.updatedAt || 0)) : null });
}
const domains = await get(`/v9/projects/${ids[0]}/domains?teamId=${team}`);
const prod = projects[0].production;
const d = prod.id ? await get(`/v13/deployments/${prod.id}?teamId=${team}`) : null;
const result = { checked_at_utc: new Date().toISOString(), read_only: true, projects,
  rora_production: d && { id: d.id, readyState: d.readyState, source: d.meta?.githubCommitSha ?? d.gitSource?.sha ?? null, ref: d.meta?.githubCommitRef ?? d.gitSource?.ref ?? null, url: d.url, target: d.target, createdAt: d.createdAt },
  domains: domains.domains.map((x) => ({ name: x.name, verified: x.verified, gitBranch: x.gitBranch ?? null, redirect: x.redirect ?? null })) };
fs.writeFileSync(process.argv[2], JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result));
const want = process.argv[3];
if (want && prod.id !== want) { console.error(`production is ${prod.id}, expected ${want}`); process.exitCode = 1; }
````

### `cmpverify.mjs` (sha256 `2d4377db3f9b58e4cbae66b8d40a028246fee067eed984a7426b4dc5c0b3ef6c`)

````js
// MAIN-B5 round 2: compare a MAIN_B5R2_verify_readonly.sql run (psql -qAt: first line "on", then step|check|ok|detail)
// with the pre-release baseline (assembly-r2/verify-readonly-pre-release-r2.txt).
//   node cmpverify.mjs <baseline.txt> <actual.txt> [applied steps, comma-separated, e.g. D8,D9]
// Rules (proposal §2): transaction_read_only must read on; same rows in the same order; P and INV rows read t;
// INV details equal the baseline; rows of an applied step read t; rows of a step not yet applied equal the baseline exactly.
import fs from 'node:fs';
const read = (f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
const [base, act, appliedArg] = process.argv.slice(2); const applied = new Set((appliedArg || '').split(',').filter(Boolean));
const a = read(base), b = read(act); let bad = 0;
const ro = b[0]; console.log(`transaction_read_only=${ro}`); if (ro !== 'on') bad++;
const rows = (ls) => ls.slice(1).map((l) => { const [step, check, ok, ...d] = l.split('|'); return { step, check, ok, detail: d.join('|') }; });
const ra = rows(a), rb = rows(b);
if (ra.length !== rb.length) { console.log(`ROW COUNT baseline=${ra.length} actual=${rb.length}`); bad++; }
for (let i = 0; i < Math.max(ra.length, rb.length); i++) {
  const r = ra[i], x = rb[i]; if (!r || !x) { bad++; continue; }
  let want, okRow;
  if (r.step !== x.step || r.check !== x.check) { okRow = false; want = 'same row'; }
  else if (x.step === 'P') { want = 't'; okRow = x.ok === 't'; }
  else if (x.step === 'INV') { want = 't, detail unchanged'; okRow = x.ok === 't' && x.detail === r.detail; }
  else if (applied.has(x.step)) { want = 't'; okRow = x.ok === 't'; }
  else { want = `baseline ${r.ok}|${r.detail}`; okRow = x.ok === r.ok && x.detail === r.detail; }
  console.log(`${okRow ? 'MATCH' : 'DIFF '} ${x.step.padEnd(4)} ok=${x.ok} (want ${want})  ${x.check}  [${x.detail.slice(0, 160)}]`);
  if (!okRow) bad++;
}
console.log(bad ? `RESULT: ${bad} difference(s)` : 'RESULT: all rows as required'); process.exitCode = bad ? 1 : 0;
````

### `psql.sh` (sha256 `a865e34a48b708989a62e39eaa5a56d6e4d4919546081833da861b1ba67ca508`)

````bash
#!/usr/bin/env bash
# MAIN-B5 round 2b (R3) website release (owner grant 2026-10-20): READ-ONLY psql only. Round 2's psql.sh with the apply
# mode (-f) removed, because this grant authorizes no SQL beyond the read-only verify script.
# Real psql 17 (docker postgres:17) against the production DATABASE_URL from the backend .env; the URL never appears
# in a host process argument or in output.
#   psql.sh -ver <file>   read-only verify: { BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
#                         SHOW transaction_read_only; <file>; ROLLBACK; } on stdin, psql -qAt (rows as step|check|ok|detail)
#   The pooler ignores PGOPTIONS, so read-only is set inside the transaction.
set -u
DIR=/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r3/release
NODE=/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node
mode=$1; arg=$2
[ "$mode" = "-ver" ] || { echo "usage: -ver <file>" >&2; exit 2; }
DATABASE_URL=$("$NODE" -e "const r=require('module').createRequire('/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/package.json');process.stdout.write(r('dotenv').parse(require('fs').readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env')).DATABASE_URL)")
export DATABASE_URL
RO='BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;'
{ echo "$RO"; echo 'SHOW transaction_read_only;'; cat "$DIR/$arg"; echo; echo 'ROLLBACK;'; } |
  exec docker run --rm -i --network host -e DATABASE_URL postgres:17 sh -c 'exec psql "$DATABASE_URL" -X -q -A -t -v ON_ERROR_STOP=1'
````

### `w1-deploy.mjs` (sha256 `1ec5fbc936346cf6ff975a969506e2ee94d16aebb731c86f83f8a3f76f301323`)

````js
// MAIN-B5 round 2b (R3) W1 (owner grant 2026-10-20; round 2 w1-deploy.mjs with source, rollback and paths changed): one deliberate production deployment of R3's exact rora-frontend source to
// Vercel project rora, Git-sourced and pinned to the commit; Git deploys stay disabled (vercel.json at R3, unchanged from R). Same method
// as docs/reports/codex-c7-website-r7-aesthetic-2026-10-13-evidence/deploy-website.mjs. Never prints the token.
import fs from 'node:fs';
const out = '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r3/logs/';
const source = 'c61133d3176fd063ba97c455ebded0f5de874ad4', ref = 'server/main-batch5-r';
const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rollback = 'dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT';
if (fs.existsSync(out + 'W1-request.json')) throw new Error('Deployment attempt already recorded; inspect actual state before any further action');
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
const read = async (path) => { const r = await fetch(`https://api.vercel.com${path}`, { headers, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`Vercel read HTTP ${r.status}`); return r.json(); };
const p = await read(`/v9/projects/${project}?teamId=${team}`);
if (p.targets?.production?.id !== rollback || p.accountId !== team || p.rootDirectory !== 'rora-frontend' || p.link?.repoId !== 1120928789) throw new Error('Production currency/project changed');
const body = { name: 'rora', project, target: 'production', gitSource: { type: 'github', repoId: 1120928789, ref, sha: source } };
fs.writeFileSync(out + 'W1-request.json', JSON.stringify({ at_utc: new Date().toISOString(), body, rollback }, null, 2) + '\n');
const response = await fetch(`https://api.vercel.com/v13/deployments?teamId=${team}`, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
const created = await response.json();
if (!response.ok || !created.id) {
  fs.writeFileSync(out + 'W1-failure.json', JSON.stringify({ http: response.status, code: created.error?.code, message: created.error?.message }, null, 2) + '\n');
  throw new Error(`Website deployment creation failed: HTTP ${response.status}`);
}
console.log(JSON.stringify({ at_utc: new Date().toISOString(), created: created.id, url: created.url }));
let last = ''; const started = Date.now();
while (Date.now() - started < 15 * 60 * 1000) {
  const d = await read(`/v13/deployments/${created.id}?teamId=${team}`);
  const sel = { at_utc: new Date().toISOString(), id: d.id, projectId: d.projectId, state: d.readyState, url: d.url, aliases: d.alias, source: d.gitSource?.sha || d.meta?.githubCommitSha, ref: d.gitSource?.ref || d.meta?.githubCommitRef, target: d.target };
  fs.writeFileSync(out + 'W1-deployment.json', JSON.stringify(sel, null, 2) + '\n');
  if (sel.source && sel.source !== source) throw new Error('Provider source mismatch');
  if (d.readyState !== last) { console.log(JSON.stringify(sel)); last = d.readyState; }
  if (['READY', 'ERROR', 'CANCELED'].includes(d.readyState)) { if (d.readyState !== 'READY') throw new Error(`Website deployment ${d.readyState}`); process.exit(0); }
  await new Promise((r) => setTimeout(r, 10000));
}
throw new Error('Website deployment incomplete at bounded deadline; inspect this deployment without speculative redeployment');
````

### `w1-checks.sh` (sha256 `fabfd182932830a17f85122dcc13594fa503478d501fa647bdf5c00f5266fb7b`)

````bash
#!/usr/bin/env bash
# MAIN-B5 round 2b (R3) W1 §4 checks: read-only curl on both hosts, profile and Verse links only (a crawler fetch of a post
# link bumps that post's share-open counter). Round 2's w1-checks.sh plus the TikTok in-app Android UA, association files
# hashed as raw bytes (curl -o) and compared with R3's committed files, and a verdict per check.
#   w1-checks.sh <label> [expected SPA entry, e.g. index-XXXX.js; omit before W1]
set -u
WT=/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt
R3=c61133d3176fd063ba97c455ebded0f5de874ad4
SAFARI='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
TIKTOK='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0'
TIKTOK_A='Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 trill_370104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/37.1.4 ByteLocale/en Region/US BytedanceWebview/d8a21c6 TikTok/37.1.4'
WHATSAPP='WhatsApp/2.23.20.0'
DISCORD='Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)'
NODE=/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node
WANT_ENTRY=${2:-}
FAILS=0
verdict() { if [ "$1" = 1 ]; then echo "  => PASS"; else echo "  => FAIL ($2)"; FAILS=$((FAILS+1)); fi; }
echo "### W1 §4 checks ($1) $(date -u +%FT%TZ)${WANT_ENTRY:+ expected entry=$WANT_ENTRY}"
echo "# UAs: TikTok in-app iPhone = $TIKTOK"
echo "#      TikTok in-app Android = $TIKTOK_A"
echo "#      WhatsApp = $WHATSAPP; Discordbot = $DISCORD"
echo "#      iPhone Safari = $SAFARI"
classify() { # body -> SPA entry=… | CARD og:title=… | OTHER
  local b=$1; local t; t=$(printf '%s' "$b" | grep -oE '<meta property="og:title" content="[^"]*"' | head -1 | sed 's/.*content=//')
  if printf '%s' "$b" | grep -q 'id="root"'; then echo "SPA entry=$(printf '%s' "$b" | grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -1)"
  elif [ -n "$t" ]; then echo "CARD og:title=$t twitter:card=$(printf '%s' "$b" | grep -c 'twitter:card')"
  else echo "OTHER"; fi; }
for h in rorasocial.com app.rorasocial.com; do
  echo "## $h"
  for p in /.well-known/apple-app-site-association /.well-known/assetlinks.json; do
    f=$(mktemp); hdr=$(curl -s -D - -o "$f" "https://$h$p" | tr -d '\r'); code=$(echo "$hdr" | head -1 | awk '{print $2}'); ct=$(echo "$hdr" | awk -F': ' 'tolower($1)=="content-type"{print $2}')
    sha=$(sha256sum "$f" | cut -d' ' -f1); want=$(git -C "$WT" show "$R3:rora-frontend/public$p" | sha256sum | cut -d' ' -f1)
    extra=""; case $p in *apple*) extra="rora_web=$(grep -c 'rora_web' "$f")";; *assetlinks*) extra="fp_4B7CF56F=$(grep -c '4B:7C:F5:6F' "$f") fp_2883AC87=$(grep -c '28:83:AC:87:42:82:3C:A3:E6:4E:99:75:97:C4:C6:DE:5F:CA:8B:08:05:2B:01:18:07:84:17:44:A2:8B:15:56' "$f")";; esac
    echo "$p: HTTP $code content-type=$ct bytes=$(stat -c %s "$f") sha256=$sha R3-file=$want $extra"; rm -f "$f"
    ok=0; [ "$code" = 200 ] && [ "${ct%%;*}" = application/json ] && [ "$sha" = "$want" ] && ok=1; verdict $ok "want 200 application/json (media type; assetlinks carries ; charset=utf-8 as in round 2), bytes equal to R3's file"
  done
  for spec in "TikTok in-app iPhone|$TIKTOK|/s/profile/rora|SPA" "TikTok in-app Android|$TIKTOK_A|/s/profile/rora|SPA" \
              "WhatsApp|$WHATSAPP|/s/profile/rora|CARD" "Discordbot|$DISCORD|/s/profile/rora|CARD" \
              "iPhone Safari|$SAFARI|/s/profile/rora|SPA" "Discordbot|$DISCORD|/s/profile/rora?rora_web=1|SPA" "Discordbot|$DISCORD|/s/verse/303|VCARD"; do
    name=${spec%%|*}; rest=${spec#*|}; ua=${rest%%|*}; rest=${rest#*|}; p=${rest%%|*}; exp=${rest#*|}
    out=$(curl -s -A "$ua" -w '\n%{http_code} %{redirect_url}' "https://$h$p"); last=$(echo "$out" | tail -1); b=$(echo "$out" | sed '$d')
    code=${last% *}; c=$(classify "$b")
    echo "$name $p: HTTP $code redirect=${last#* } | $c"
    ok=0
    case $exp in
      SPA) if [ "$code" = 200 ]; then
             if [ -n "$WANT_ENTRY" ]; then [ "$c" = "SPA entry=/assets/$WANT_ENTRY" ] && ok=1
             else case $c in "SPA entry=/assets/index-"*) ok=1;; esac; fi
           fi
           verdict $ok "want 200 SPA${WANT_ENTRY:+ entry $WANT_ENTRY}";;
      CARD) [ "$code" = 200 ] && [ "$c" = 'CARD og:title="@rora · Rora" twitter:card=1' ] && ok=1; verdict $ok 'want 200 card og:title "@rora · Rora" with twitter:card';;
      VCARD)
        img=$(printf '%s' "$b" | grep -oE '<meta property="og:image" content="[^"]*"' | head -1 | sed 's/.*content="//; s/"$//; s/&amp;/\&/g')
        echo "  og:image=$img"
        ic=""; ict=""; isz=""
        if [ -n "$img" ]; then
          f=$(mktemp); ih=$(curl -s -D - -o "$f" -A "$DISCORD" "$img" | tr -d '\r'); ic=$(echo "$ih" | head -1 | awk '{print $2}'); ict=$(echo "$ih" | awk -F': ' 'tolower($1)=="content-type"{print $2}')
          isz=$($NODE -e 'const b=require("fs").readFileSync(process.argv[1]);let i=2;while(i<b.length){if(b[i]!==0xFF){i++;continue}const m=b[i+1];if(m>=0xC0&&m<=0xCF&&m!==0xC4&&m!==0xC8&&m!==0xCC){console.log(b.readUInt16BE(i+7)+"x"+b.readUInt16BE(i+5));process.exit(0)}i+=2+b.readUInt16BE(i+2)}console.log("no-SOF")' "$f")
          echo "  image: HTTP $ic content-type=$ict cache-control=$(echo "$ih" | awk -F': ' 'tolower($1)=="cache-control"{print $2}') bytes=$(stat -c %s "$f") size=$isz sha256=$(sha256sum "$f" | cut -c1-16)…"
          rm -f "$f"
        fi
        [ "$code" = 200 ] && case $c in "CARD og:title="*) true;; *) false;; esac && [ "$c" != 'CARD og:title="@rora · Rora" twitter:card=1' ] && \
          case $img in https://api.rorasocial.com/api/share/preview/verse/303.jpg*) true;; *) false;; esac && [ "$ic" = 200 ] && [ "$ict" = image/jpeg ] && [ "$isz" = 1080x1080 ] && ok=1
        verdict $ok "want 200 Verse card whose og:image (verse/303) answers 200 image/jpeg 1080x1080";;
    esac
  done
done
echo "### checks failed: $FAILS"
exit $FAILS
````

### `w1-assets.mjs` (sha256 `3305138a11f195977410e7cf2112c30fb13106ebab4c56611c2daac4cc6a2dae`)

````js
// MAIN-B5 round 2b (R3) W1 served-asset receipt (read-only): the served HTML of both hosts, then its JS/CSS module graph followed
// from the actual served bytes (as in C7 R7's verify-live-assets). Prints per-file sha256 and a receipt sha256.
//   node w1-assets.mjs <out.json>
import fs from 'node:fs';
import crypto from 'node:crypto';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const get = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'Rora-MainB5R3-W1-receipt/1' }, redirect: 'manual', signal: AbortSignal.timeout(30000) }); return { status: r.status, type: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) }; };
const hosts = ['https://rorasocial.com', 'https://app.rorasocial.com'];
const html = {};
for (const h of hosts) { const r = await get(h + '/'); html[h] = { status: r.status, sha256: sha(r.buf), bytes: r.buf.length, text: r.buf.toString('utf8') }; }
const refs = (text) => [...new Set([...text.matchAll(/["'(`]\.?\.?\/?(?:assets\/)?([A-Za-z0-9_.-]+\.(?:js|css))["')`]/g)].map((m) => m[1]))];
const seed = [...new Set([...html[hosts[0]].text.matchAll(/\/assets\/([A-Za-z0-9_.-]+\.(?:js|css))/g)].map((m) => m[1]))];
const seen = new Map(); const queue = [...seed];
while (queue.length) {
  const name = queue.shift(); if (seen.has(name)) continue;
  const r = await get(`${hosts[0]}/assets/${name}`);
  const isAsset = r.status === 200 && /javascript|css/.test(r.type || '');
  seen.set(name, { status: r.status, type: r.type, bytes: r.buf.length, sha256: sha(r.buf), asset: isAsset });
  if (isAsset && name.endsWith('.js')) for (const n of refs(r.buf.toString('utf8'))) if (!seen.has(n) && /\.(js|css)$/.test(n) && /-[A-Za-z0-9_-]{6,}\.(js|css)$/.test(n)) queue.push(n);
}
const assets = [...seen].filter(([, v]) => v.asset).sort(([a], [b]) => a.localeCompare(b));
const lines = assets.map(([n, v]) => `${v.sha256}  assets/${n}`);
const entry = seed.find((n) => /^index-.*\.js$/.test(n));
const result = { at_utc: new Date().toISOString(),
  html: Object.fromEntries(hosts.map((h) => [h, { status: html[h].status, sha256: html[h].sha256, bytes: html[h].bytes }])),
  htmlIdentical: html[hosts[0]].sha256 === html[hosts[1]].sha256, entry, entrySha256: seen.get(entry)?.sha256, entryBytes: seen.get(entry)?.bytes,
  assetCount: assets.length, js: assets.filter(([n]) => n.endsWith('.js')).length, css: assets.filter(([n]) => n.endsWith('.css')).length,
  notAssets: [...seen].filter(([, v]) => !v.asset).map(([n, v]) => ({ n, status: v.status, type: v.type })),
  receiptSha256: sha(lines.join('\n') + '\n'), files: lines };
fs.writeFileSync(process.argv[2], JSON.stringify(result, null, 2) + '\n');
const { files, ...summary } = result; console.log(JSON.stringify(summary));
````

### `vercel-gitsource.mjs` (sha256 `126c2be5127ab23213fbc7e105ca4ad478a530b92fa44e250b847490bccabfa4`)

````js
// MAIN-B5 round 2b (R3): read-only Vercel deployment read of gitSource and meta (never prints the token).
//   node vercel-gitsource.mjs <deploymentId> <out.json>
import fs from 'node:fs';
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const r = await fetch(`https://api.vercel.com/v13/deployments/${process.argv[2]}?teamId=${team}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
if (!r.ok) throw new Error(`Vercel read HTTP ${r.status}`);
const d = await r.json();
const sel = { checked_at_utc: new Date().toISOString(), id: d.id, projectId: d.projectId, readyState: d.readyState, target: d.target, url: d.url, createdAt: d.createdAt, ready: d.ready,
  alias: d.alias, gitSource: d.gitSource, meta: { githubCommitSha: d.meta?.githubCommitSha, githubCommitRef: d.meta?.githubCommitRef, githubRepo: d.meta?.githubRepo, githubCommitMessage: d.meta?.githubCommitMessage }, source: d.source };
fs.writeFileSync(process.argv[3], JSON.stringify(sel, null, 2) + '\n'); console.log(JSON.stringify(sel));
````

### `w1-build-compare.mjs` (sha256 `375b0dd428456983f003c95421184a5659a7704490694a6365bdf6c57ff00072`)

````js
// MAIN-B5 round 2b (R3) W1 (read-only): compare the served asset graph (W1-assets.json) with R3's local build
// (rora-frontend/dist/assets, built at R3, never deployed) by chunk name with the content hash stripped, and look for
// R3-only client strings in the served bytes.   node w1-build-compare.mjs <W1-assets.json> <dist/assets dir> <marker>...
import fs from 'node:fs';
const [assetsJson, dist, ...markers] = process.argv.slice(2);
const served = JSON.parse(fs.readFileSync(assetsJson, 'utf8')).files.map((l) => l.split('  assets/')[1]);
const local = fs.readdirSync(dist).filter((n) => /\.(js|css)$/.test(n));
const strip = (n) => n.replace(/-[A-Za-z0-9_-]{8}(\.(?:js|css))$/, '$1');
const s = served.map(strip).sort(), l = local.map(strip).sort();
const onlyServed = s.filter((n) => !l.includes(n)), onlyLocal = l.filter((n) => !s.includes(n));
console.log(JSON.stringify({ servedCount: served.length, localCount: local.length, servedNamesStripped: [...new Set(s)].length,
  sameNamesHashStripped: onlyServed.length === 0 && onlyLocal.length === 0 && s.length === l.length, onlyServed, onlyLocal,
  sameFullNames: served.filter((n) => local.includes(n)).length }));
const hits = Object.fromEntries(markers.map((m) => [m, []]));
for (const n of served) {
  const r = await fetch(`https://rorasocial.com/assets/${n}`, { headers: { 'user-agent': 'Rora-MainB5R3-W1-receipt/1' }, signal: AbortSignal.timeout(30000) });
  const t = await r.text(); for (const m of markers) if (t.includes(m)) hits[m].push(n);
}
console.log(JSON.stringify({ markersInServedAssets: hits }));
````
