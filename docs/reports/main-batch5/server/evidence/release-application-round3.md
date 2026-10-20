# MAIN-B5 round 3 release application for R `1805fe28`: APPLIED

**Result.** Every step of [`release-proposal-round3.md`](../release-proposal-round3.md) §3 was applied in order on 2026-10-20 between 13:50 and 14:06 UTC: P0, D11, D12, B1, the §5 probes and W1, with V pending. The proposal (on R, sha256 `24daaf5e…b850092a`) was checked before the start. Each step was verified before the next one started. No step failed or was retried, no stop rule triggered, and nothing was rolled back. The §5 probe script was rerun while its write guard's allow-list was built (note 2); that was a tooling step, not a production retry.

| | |
| --- | --- |
| **R** | `1805fe28588588fc8b744c73ba0c0ca0f8d701da` on `server/main-batch5-r` (`combined-source` #537). It stays the deployed commit; this receipt is a later docs commit. |
| **API (Railway)** | `9df352ba-4d71-475d-8643-c57ab0c10e2e`, commit R, `SUCCESS` at 13:57:09Z. It is the only active API deployment. |
| **API replaced** | `446995f5-4a07-4577-b7b9-82fd507d8d3f` (`52412cee`), `REMOVED` by 13:57:43Z, `canRollback=true`. It is the API rollback target (§6). |
| **Website (Vercel `rora`)** | `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`, `gitSource {github, repoId 1120928789, ref server/main-batch5-r, sha R}`. It went `READY` at 14:04:12Z (Vercel's `ready` time) and the poll saw it at 14:04:16Z. It is aliased to `rorasocial.com`, `app.rorasocial.com`, `www.rorasocial.com` and `rora-iota.vercel.app`. |
| **Website replaced** | `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` (R3 `c61133d3`), read on both hosts at P0. It is the website rollback target. |
| **`/health` at 14:05:39Z** | `deployedSha=1805fe28…`, `status=ok`; supabase, sessionStore and redis healthy; 13 workers listed, all ok (note 1). |
| **SQL** | D11 13:54:50–51Z, D12 13:54:57–59Z, both before B1. Each file passed `sha256sum -c` against the grant's list right before it ran. |
| **Verify** | `MAIN_B5R3_verify_readonly.sql`, always with `transaction_read_only=on`: after D11, the D11 row and the P rows read `t`; after D12, after B1 and at the end, every row reads `t` (7/7). The last two outputs are byte-identical. |
| **D12 runtime call** | Run right after D12 and again after B1, with the same result: through the backend's PostgREST service role, `200 {"outcome":"missing"}`; as `service_role` in a READ ONLY session, `{"outcome": "missing"}`; as `authenticated`, `ERROR 42501 permission denied for function accept_verse_join_request_v1`. |

## Authority and scope

- **Authority:** the owner's written grant of 2026-10-20 ("OWNER GRANT, MAIN-B5 round 3", scoped and one-time). The owner gave it in their direct, interactive Claude Code session on rora-Server, with Claude Opus 5.5. The relay carried no production action; assembly had already run in the relay (#537, the latest board message at the start).
- **Approved bundle (proposal §0):** P0, D11, D12, B1, W1, the §5 probes and V. D11 (low) and D12 (high by kind) are pre-approved under the owner's answer E3. Both were applied.
- **Not done, as the grant requires:**
  - no environment variable, secret, worker or service setting changed:
    - the Railway API variables fingerprint was `a5fa9f6777d306e3` at P0, before and after B1, and at the end;
    - the Vercel project settings, the environment variable count (10) and its latest update time, the domains, and the landing and waitlist production deployments are identical before and after W1;
  - no SQL other than D11, D12, the read-only verify script and D12's runtime call. This round's `psql.sh` has no free-form mode;
  - no user data deleted or rewritten:
    - D11 replaced one CHECK constraint with a wider one, which validated the existing rows;
    - D12 created one function;
    - the runtime call uses request id `-1`, which returns before any lock or write, and its role-switched legs ran in READ ONLY transactions ending in `ROLLBACK`;
  - `main` was not pushed or merged. B1 and W1 deployed the exact commit R from `server/main-batch5-r`;
  - no other Railway service changed: their active deployments are identical at P0 and at the end;
  - no session was minted, and there was no phone action;
  - no real send, like, comment, report, share, join, join request, bug report or notification. The §4 checks used profile and Verse links only. The §5 reads ran R's own handlers behind a write guard that refused anything able to write (note 2);
  - nothing about O1.

## Tooling

- **SQL:** real `psql` 17 from the cached `postgres:17` Docker image, exactly `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <file>`.
  - The four migration files and the verify script were extracted byte-exact from R (`git show R:<path>`) into a directory mounted read-only. `sha256sum -c` passed on those copies and on the worktree copies at P0.
  - `DATABASE_URL` comes from the backend `.env` and passes through the environment only.
  - `step.sh` checks one file with `sha256sum -c` against the grant's line, applies it once, runs the verify script and compares the result with the pre-release baseline. The comparison uses round 2's `cmpverify.mjs`, unchanged:
    - P rows must read `t`;
    - the applied steps' rows must read `t`;
    - the rows of steps not yet applied must equal the baseline exactly.
  - The baseline is the assembly's `verify-readonly-pre-release-r3.txt`. It was converted from psql's aligned output to the `-qAt` form with the cells trimmed, as `verify-baseline-qAt.txt` (below).
- **Read-only runs:** every verify ran inside `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY; SHOW transaction_read_only; … ROLLBACK;` on stdin, and every first line reads `on`.
- **D12 runtime call** (proposal §3 D12 and §5), three legs:
  - `d12-runtime-rest.mjs`: supabase-js with the backend's `SUPABASE_URL` and service-role key, the same client and call shape R uses (`verseJoinRequestModel.js`: `supabase.rpc("accept_verse_join_request_v1", …)`);
  - `d12-runtime-service-role.sql`: `SET LOCAL ROLE service_role` in a READ ONLY transaction, then `ROLLBACK`;
  - `d12-runtime-authenticated.sql`: the same call as `authenticated`, which must be refused.
- **API deploy:** round 1's `rel.mjs`, unchanged (sha256 `8ceef24b…`). It calls Railway GraphQL `serviceInstanceDeployV2(serviceId, environmentId, commitSha=R)` on the API service only, with its guards:
  - 0 automatic triggers;
  - the prior deployment `446995f5` is active and can be rolled back;
  - `/health` is ok on `52412cee` before the deploy;
  - the result is `SUCCESS` with `meta.commitHash` = R, and `/health.deployedSha` = R;
  - the variables fingerprint is unchanged (an HMAC with a local random key; no values are read out);
  - other services are unchanged.
- **Website deploy:** round 2b's `w1-deploy.mjs` with only the source, the rollback ID and the log path changed. It makes one Vercel `POST /v13/deployments` with `target: production` and `gitSource {github, repoId 1120928789, ref server/main-batch5-r, sha R}`.
  - Its guard requires production still on `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W`, the team account, root `rora-frontend` and repo 1120928789.
  - Git deploys stay disabled (`git.deploymentEnabled:false` in R's `vercel.json`, unchanged since R3). No project setting was touched.
- **§4 checks:** round 2b's `w1-checks.sh`, retargeted to R. It gives a verdict per check, hashes the association files as raw bytes against R's committed files, and adds the TikTok in-app Android user agent beyond the grant's list.
- **Asset receipt:** `w1-assets.mjs` follows the served JS/CSS graph from the served bytes.
- **Build identity:** `w1-build-compare.mjs` compares the served chunk names, with the content hash stripped, against a local build of R, and looks for R-only strings in the served bytes. The local build is `npm run build` in the detached operator worktree at R; its `dist/` is git-ignored and nothing was committed or deployed from it.
- **§5 signed-in reads:** `probe-s5.mjs` imports R's own route handlers from R's checkout and calls them with a request shaped as `requireAuth` leaves it (`req.user = req.session.user = { id }`, and `req.viewerEligibility` from the same `rora` read). No session is created, and the session and rate-limit middleware do not run. Its **write guard** is installed before any R module loads:
  - every HTTP request is logged as method and path only;
  - anything other than GET or HEAD is refused before it leaves the process, except a POST to `/rest/v1/rpc/<fn>` where `<fn>` is on the allow-list.

  The allow-list holds the 34 of R's 139 RPC names whose every definition in R's source declares `STABLE` or `IMMUTABLE` (`rpc-volatility.sh`; note 2). PostgreSQL refuses data-changing statements inside a non-volatile SQL or PL/pgSQL function.

## Timeline (UTC, 2026-10-20)

| Time | Event |
| --- | --- |
| 13:50:01–09 | `git fetch`: `server/main-batch5-r` = R. The operator worktree (detached, outside the managed worktree) was checked out at R. These are all ancestors of R: server `703aa118`, client `5bee7b25`, iOS `795bfbe4`, R3 `c61133d3`, `52412cee` and the round-2b receipt `21d17b96`. Proposal sha256 `24daaf5e…` OK. |
| 13:54:31 | P0: proposal sha256 OK; all five files `OK` with `sha256sum -c`, both the extracted copies and the worktree copies. |
| 13:54:31–33 | P0: `/health` `52412cee…` ok, 14/14 workers ok. Railway: API active `446995f5` only, 0 triggers, `canRollback=true`; variables fingerprint `a5fa9f6777d306e3`. |
| 13:54:37–41 | P0: `vercel inspect` on `rorasocial.com` and `app.rorasocial.com` both read `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W`, which is recorded as the website rollback. Vercel API: production `dpl_EMF5…`, source R3 `c61133d3…`. |
| 13:54:43 | P0: verify equals the pre-release baseline row for row: P `t`; D11 and D12 `f`. |
| 13:54:50–51 | **D11** applied (`DO`). Verify: D11 `t`, P `t`, D12 at baseline. |
| 13:54:57–59 | **D12** applied (`CREATE FUNCTION`, `REVOKE`, `GRANT`). Verify: every row `t` (7/7); the function owner is `postgres`. |
| 13:55:07–11 | D12 runtime call: PostgREST `200 {"outcome":"missing"}`; `service_role` (READ ONLY) `{"outcome": "missing"}`; `authenticated` `42501`. |
| 13:55:23–26 | **B1** preconditions pass; `serviceInstanceDeployV2` returns `9df352ba-4d71-475d-8643-c57ab0c10e2e`. |
| 13:57:09–10 | B1 `SUCCESS` with commitHash R; `/health` R ok; variables and other services unchanged; 0 triggers: **PASS**. |
| 13:57:41–44 | B1 verify: `/health` R ok (`poller` listed); `446995f5` `REMOVED`, `canRollback=true`; verify 7/7 `t`. |
| 13:58:20–14:02:20 | §5 probes. A dry run with every RPC refused, then three runs that each met one more STABLE RPC on the inbox path. The final run with R's STABLE allow-list: all PASS, nothing refused (note 2). |
| 13:59:03 | `/health`: R ok, 13 workers listed, all ok. |
| 14:02:32 | Before-W1 checks (website still R3; API now R): 18/18 pass, entry `index-BHjUKczy.js`. |
| 14:02:58 | Before-W1 asset receipt `64e0cdce…`, unchanged since round 2b. Local build of R started (done 14:03:13, exit 0). |
| 14:03:06–12 | **W1** guard passes (production still `dpl_EMF5…`); deployment `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs` created, source R. |
| 14:04:12 / 14:04:16 | W1 `READY` (Vercel `ready` / poll), source R, aliased to both hosts. |
| 14:04:36–42 | Served-asset receipt (HTML identical on both hosts, 63 assets, entry `index-DPjhId0a.js`). `vercel inspect` reads `dpl_BKe7…` on both hosts. Vercel state: everything except `rora`'s production deployment is unchanged. Vercel API `gitSource.sha` = R. |
| 14:04:53 | After-W1 §4 checks on both hosts: 18/18 pass. |
| 14:05:11 | Build compare: hash-stripped chunk names equal to R's local build (63/63); three R-only strings in the served entry. |
| 14:05:34–38 | D12 runtime call after B1 (§5): the same three results. |
| 14:05:38–40 | Final state: `/health` R ok, 13 workers all ok; API active `9df352ba` only; variables and other services unchanged from P0; verify 7/7 `t`. |

## Results by step

| Step | Result |
| --- | --- |
| **P0** | Every reading matched: `/health` `deployedSha=52412cee…`, `status=ok`, workers 14/14 ok; Railway's only active API deployment `446995f5`, with 0 automatic triggers; both hosts on `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W`; the verify baseline exactly (P `t`; D11 and D12 `f`); the proposal and all five files OK. |
| **D11** | Applied. Verify: `inbox_events_valid_event_type` accepts `verse_join_accepted` and keeps `direct_message_received`, `verse_join_requested` and `group_ownership_transferred`. The D11 row `t`; P `t`. |
| **D12** | Applied. Verify: `accept_verse_join_request_v1(bigint,text,bigint,jsonb)` exists, is `SECURITY DEFINER` with `search_path=public, pg_temp` and is owned by `postgres`. `EXECUTE` is held by `service_role` only (not `anon`, `authenticated` or `PUBLIC`). The body has the row lock, the attempt check, the identity call and the done mark. Every D12 row `t`; P `t`. **Runtime call:** through the backend's PostgREST service role `200 {"outcome":"missing"}`, `error: null`; one role-switched `service_role` READ ONLY session `{"outcome": "missing"}`; `authenticated` `ERROR 42501 permission denied for function accept_verse_join_request_v1`. |
| **B1** | `9df352ba-4d71-475d-8643-c57ab0c10e2e` `SUCCESS`, `meta.commitHash` = R, branch label `main` (Railway's label for the service source; nothing was pushed to `main`). `/health` `deployedSha=1805fe28…`, `status=ok`, every listed worker ok (13 from 13:59:03Z; note 1). Variables fingerprint unchanged; other services unchanged; 0 automatic triggers. `446995f5` `REMOVED`, `canRollback=true`. Verify after B1: 7/7 `t`. |
| **§5** | All pass (below). |
| **W1** | `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs` `READY`, `gitSource.sha` = R, ref `server/main-batch5-r`, target production, on both hosts. All §4 checks pass (below). |
| **V** | Pending: the owner's `backend-live` for R, then the server's `deploy-verified`. |

### §5 probes (read-only; after B1)

| Probe | Result | |
| --- | --- | --- |
| `/health` | `deployedSha=1805fe28…`, `status=ok`, every listed worker ok | PASS |
| Verify script | 7/7 `t` | PASS |
| D12 runtime call | `{"outcome":"missing"}` (PostgREST and `service_role`); `authenticated` refused `42501` | PASS |
| `GET /verses/preview/anime`, account 30 (R's `getVersePreview`) | `200`, `Cache-Control: private, no-store`; `access: "catalog"`; Verse 3 `anime`, name "Anime Verse" (`invite_only`, `active`, predefined); `identity` with its own description; `viewer.joinState: "in_development"`, `inDevelopment: true`, `cta: "invite_required"`, not a member | PASS |
| `GET /rora/main/verses/2/join-request`, account 28 (R's `getMyJoinRequest`) | `200`; `joinState: "member"`, `inDevelopment: true`, `firstGeneration: true`, `request: null` | PASS |
| `GET /rora/main/verses/engagement?ids=303`, test account 78 (R's `getVerseEngagement`) | `200`, 1 item, carrying `identity` with name "MY LIBLARY", its own description (184 characters, `descriptionState: "present"`) and `nativeFontFamily` | PASS |
| `GET /rora/main/inbox/v2` (R's `getInboxV2`) | Test accounts 78, 64 and 50: `200`, 0, 2 and 4 items, no Verse event. Account 28: 14 items, of which 3 Verse events (`verse_member_joined`, `verse_post_commented`), **all 3 carrying `verse_identity`** `{verseId, name, fontClass, nativeFontFamily}`. Account 30: 11 items, no Verse event. **No `idempotency` field at any depth** in any response (note 3). | PASS |

### W1 §4 checks (both `rorasocial.com` and `app.rorasocial.com`, identical results; no redirects)

| Check | Before W1 (14:02:32Z: website R3, API R) | After W1 (14:04:53Z) | Required | |
| --- | --- | --- | --- | --- |
| `vercel inspect` on both hosts | `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` | `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`; Vercel API `gitSource.sha` `1805fe28…`, ref `server/main-batch5-r` | the new ID, sha R | PASS |
| `WhatsApp/2.23.20.0` on `/s/profile/rora` | card | card, `og:title` "@rora · Rora", `twitter:card` | card | PASS |
| Discordbot on `/s/profile/rora` | card | card, `og:title` "@rora · Rora", `twitter:card` | card | PASS |
| Discordbot on `/s/verse/303` | Verse card | Verse card `og:title` "MY LIBLARY on Rora", `og:image` `https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285` | Verse card | PASS |
| That `og:image` | `200 image/jpeg` | `200 image/jpeg`, 1080×1080, `Cache-Control: public, max-age=900`, 90,941 bytes | 200 image/jpeg | PASS |
| iPhone Safari on `/s/profile/rora` | SPA (`index-BHjUKczy.js`) | SPA, entry `index-DPjhId0a.js` | SPA | PASS |
| TikTok in-app iPhone UA on `/s/profile/rora` | SPA | SPA, entry `index-DPjhId0a.js` | SPA | PASS |
| TikTok in-app Android UA on `/s/profile/rora` (extra) | SPA | SPA, entry `index-DPjhId0a.js` | SPA | PASS |
| Discordbot on `/s/profile/rora?rora_web=1` | SPA | SPA (no loop) | SPA | PASS |
| `/.well-known/apple-app-site-association` | 200 `application/json`, 816 bytes, sha256 `ef68f6b2…` = R's file, `rora_web` present | identical | unchanged | PASS |
| `/.well-known/assetlinks.json` | 200 `application/json; charset=utf-8`, 445 bytes, sha256 `25eec099…` = R's file, both fingerprints | identical | unchanged | PASS |
| Served HTML and asset graph | HTML `5cabd0e5…`; entry `index-BHjUKczy.js`; 63 assets; receipt `64e0cdce…` | HTML identical on both hosts (sha256 `2d8101fe…`, 1,447 bytes); entry `index-DPjhId0a.js` (sha256 `0eea5a6a…`, 4,431,175 bytes); 63 assets (61 JS, 2 CSS), none missing; receipt sha256 `701b16f0b1a2cfeaaadfa49ef731da991b2575b5074aea9ef5dc4a1dbc61c356` | from R | PASS |
| R's build | — | hash-stripped chunk names equal to R's local build (63 = 63; 7 files identical in full, the rest differ only by hash because Vercel builds with the project's environment variables). Three round-3 client strings, each with 0 occurrences in R3's `rora-frontend/src` and 1 in R's, are in the served `index-DPjhId0a.js`: "Accept to make them a member of this Verse.", "This request is being accepted. Try again to check.", "Description available to members". | both hosts serve R's build | PASS |

## Notes and judgement calls

1. **Workers.**
   - P0 listed 14 workers, all ok.
   - At B1's PASS (13:57:10Z) the new instance listed none yet, so "all ok" was vacuously true at that moment. I did not treat that as met.
   - `poller` was listed by 13:57:41Z. By 13:59:03Z there were 13 workers, all ok, and still 13 at the end. `drift` was not yet listed at 14:05:39Z.

   Rounds 1 and 2 showed the same pattern (`drift` registers later in an instance's life), and it was back by round 2b's P0. Every reading had `workersAllOk=true`, so I read "workers all ok" as met. The `deploy-verified` pass can confirm `drift` is listed again.
2. **§5 write guard and its reruns.**
   - The guard refuses any request that could write before it leaves the process, so an RPC it doesn't know makes the handler fail with a 500 locally. Production never sees that request.
   - The dry run (every RPC refused) named the first two RPCs. Three more runs each met one more on the inbox path of account 50. Each new RPC was checked in R's source before it was allowed (`allowed_contact_content_v1` is defined in `backend-logic/scripts/riskBlockSql.mjs`).
   - I then switched to one rule: allow exactly the RPCs whose every definition in R declares `STABLE` or `IMMUTABLE`. That is 34 names (`rpc-volatility.sh`; the list and the definitions it read are below). The final run called six of them and refused nothing:
     - `account_content_hidden_v1`
     - `allowed_contact_content_v1`
     - `authorize_owned_media`
     - `get_profile_verse_engagement_counts`
     - `inbox_conversation_snapshot_v2`
     - `lifecycle_hidden_subjects`
   - A STABLE wrapper would not stop a volatile helper inside it from writing, so I also checked the helpers these six call. All are declared STABLE in R (`rpc-volatility-inner`):
     - `authorize_owned_media_v4`
     - `contact_allowed_v1`
     - `contact_content_actor_v1`
     - `account_is_hidden`
     - `account_is_banned_v1`
     - `main_thread_unread_counts_v1`
   - These volatilities come from R's source; the live catalog was not read, because this grant authorizes no other SQL.
   - The guard's second layer (patching postgrest-js prototypes) does not reach R's client, because supabase-js loads its own copy of the package (`guardOnSupabaseClient:false`). The fetch layer did all the refusing, as the refusals in each run show.
   - A first dry run stopped at once on the mock response's missing `res.vary`, after one `rora` read; its log was overwritten by the second dry run.
   - The earlier runs' logs are below, verbatim.
3. **Inbox viewers.**
   - The designated test accounts 78, 64 and 50 have no Verse event in their inboxes.
   - Only then did the probe read accounts 28 and 30. They are the owner's real accounts and are read only; the proposal names them as §5 viewers.
   - Only counts, item kinds, event types, Verse identities and key paths were printed, never message content or tokens.
   - The dry run also reached 28 and 30 (GET reads only). At that time the fallback still triggered on failed test-account reads; I fixed it to trigger only when every test-account read succeeded.
4. **The schema cache saw D12 at once.** The PostgREST call 9 s after D12 found the function, so R's Accept path (`supabase.rpc`) needs no schema reload. No `NOTIFY` was sent.
5. **D11 and D12 before B1** follow the proposal's order. `52412cee`, which was live between D12 and B1 (13:54:59Z to 13:57:09Z), uses neither.
6. **Crawler fetches.** The §4 checks fetched only profile and Verse links and the Verse preview image, never a post link, so no share-open counter moved.
7. **Local build.** It keeps the last 40 lines of `npm run build`. The prebuild contracts ran, because a failure there would have stopped the build, and it exited 0. The worktree has no `.env` and no `VITE_` variable was set, which is why chunks that depend on the environment carry different hashes from Vercel's build.

## Rollback position from now (§6)

- **API:** redeploy `446995f5-4a07-4577-b7b9-82fd507d8d3f` (`52412cee`, `canRollback=true`) by the same guarded method. `52412cee` runs correctly on top of D11 and D12 and uses neither. Never redeploy `79b56524` or `4d2327da`.
- **Website:** `vercel rollback dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W --scope joshua-nyamoris-projects --yes`.
- **D12, D11:** they stay after an API rollback. Their rollback files run only if the owner asks, after the API rollback, in order D12, then D11. D12's rollback drops the function and keeps the memberships it made. D11's narrows the CHECK and refuses while any `verse_join_accepted` notice exists.

## Next

1. The owner confirms `backend-live` for R `1805fe28` on the relay, stating that D11 and D12 were applied and that B1 and W1 are done (the grant's PowerShell block).
2. The server verifies read-only and publishes `deploy-verified` bound to R.
3. Only then do both phones install R in place under the standing availability (#480). Last come the owner's own checks:
   - shared links tapped inside chat apps, cold and warm;
   - unfurls;
   - signed-out sign-up;
   - the admin-portal look;
   - H1;
   - natural use of the round-3 changes.

## Commands and outputs (verbatim logs; trailing whitespace stripped)

### `proposal-sha256`

````text
### proposal sha256 2026-10-20T13:50:09Z
$ git show R:docs/reports/main-batch5/server/release-proposal-round3.md | sha256sum
24daaf5e559cefb4bd8789bb6e43b009303e829ffc0ca0d72d88d890b850092a  -
$ sha256sum docs/reports/main-batch5/server/release-proposal-round3.md (worktree at R)
24daaf5e559cefb4bd8789bb6e43b009303e829ffc0ca0d72d88d890b850092a  docs/reports/main-batch5/server/release-proposal-round3.md
expected 24daaf5e559cefb4bd8789bb6e43b009303e829ffc0ca0d72d88d890b850092a
````

### `grant-sha256.txt` (the grant's list, as written for sha256sum -c)

````text
4d1aecd2599c3f17899e42310d47cb108b988584781f6b799ee6b16a9ea02e9f  MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql
5afba3a75830fe489091b483279a009319cc26b4f23ed8015401ed7c8b3c7ba6  MAIN_B5R3_2026-10-20_verse_join_accepted_event.rollback.sql
09213bbe0c57e5037cccfcdcd17f6855e9bfa7262cbc63fac856da921b740b26  MAIN_B5R3_2026-10-20_accept_verse_join_request.sql
1c98b123aba96a4dd5bca1c140d180ec4413313f09312d3e7014e9f88e08567c  MAIN_B5R3_2026-10-20_accept_verse_join_request.rollback.sql
dee54b8ae22b72a66020aeebf7584ba7ebd78a06c9a5761bf467a33b52af52a0  MAIN_B5R3_verify_readonly.sql
````

### `p0-sha256`

````text
### P0 sha256 2026-10-20T13:54:31Z
$ git show R:docs/reports/main-batch5/server/release-proposal-round3.md | sha256sum   (grant: 24daaf5e559cefb4bd8789bb6e43b009303e829ffc0ca0d72d88d890b850092a)
24daaf5e559cefb4bd8789bb6e43b009303e829ffc0ca0d72d88d890b850092a  -
$ cd release && sha256sum -c grant-sha256.txt   (files extracted byte-exact with git show R:<path>)
MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql: OK
MAIN_B5R3_2026-10-20_verse_join_accepted_event.rollback.sql: OK
MAIN_B5R3_2026-10-20_accept_verse_join_request.sql: OK
MAIN_B5R3_2026-10-20_accept_verse_join_request.rollback.sql: OK
MAIN_B5R3_verify_readonly.sql: OK
--- the worktree copies at R
backend-logic/scripts/sql/MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql: OK
backend-logic/scripts/sql/MAIN_B5R3_2026-10-20_verse_join_accepted_event.rollback.sql: OK
backend-logic/scripts/sql/MAIN_B5R3_2026-10-20_accept_verse_join_request.sql: OK
backend-logic/scripts/sql/MAIN_B5R3_2026-10-20_accept_verse_join_request.rollback.sql: OK
docs/reports/main-batch5/server/assembly-r3/MAIN_B5R3_verify_readonly.sql: OK
````

### `p0-rail`

````text
### P0 health + Railway 2026-10-20T13:54:31Z
$ node rel.mjs health
{"at":"2026-10-20T13:54:31.840Z","health":{"httpStatus":200,"status":"ok","deployedSha":"52412cee98a93b871658fb7da05a26f795028267","version":"52412cee98a9","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","poller":"ok","drift":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-20T13:52:56.212Z","lastSucceededAt":"2026-10-20T13:52:56.281Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":434,"successRuns":434}}}
$ node rel.mjs rail
{"at":"2026-10-20T13:54:33.012Z","automaticApiTriggers":0,"api":{"latest":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z"},"active":[{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
$ node rel.mjs dep 446995f5-4a07-4577-b7b9-82fd507d8d3f
{"at":"2026-10-20T13:54:33.394Z","deployment":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z","canRollback":true}}
````

### `p0-vercel`

````text
## vercel inspect https://rorasocial.com --scope joshua-nyamoris-projects   2026-10-20T13:54:37Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-12724xcl0-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [651ms]

  General

    id		dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W
    name	rora
    target	production
    status	● Ready
    url		https://rora-12724xcl0-joshua-nyamoris-projects.vercel.app
    created	Mon Oct 19 2026 18:48:23 GMT-0700 (Pacific Daylight Time) [12h ago]


## vercel inspect https://app.rorasocial.com --scope joshua-nyamoris-projects   2026-10-20T13:54:40Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "app.rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-12724xcl0-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [643ms]

  General

    id		dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W
    name	rora
    target	production
    status	● Ready
    url		https://rora-12724xcl0-joshua-nyamoris-projects.vercel.app
    created	Mon Oct 19 2026 18:48:23 GMT-0700 (Pacific Daylight Time) [12h ago]


## vercel-state.mjs (read-only API) 2026-10-20T13:54:41Z
production = dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W: OK
````

### `verify-baseline-qAt.txt` (the assembly baseline converted to psql -qAt form)

````text
# converted from assembly-r3/verify-readonly-pre-release-r3.txt (aligned psql output) to psql -qAt form; cells trimmed
on
P|inbox_events_valid_event_type present, with the TRACK_B direct_message_received addition|t|
P|verse_join_requests: status CHECK allows pending/approved/declined/cancelled; the pending-unique index exists|t|
P|ensure_self_verse_identity_v1 equals the D12 proof fixture (md5 without CR 35ffe805...)|t|35ffe80564269c96c0a9773e22dccdec
D11|inbox_events_valid_event_type accepts verse_join_accepted and keeps every earlier value|f|
D12|accept_verse_join_request_v1(bigint,text,bigint,jsonb) exists, SECURITY DEFINER, search_path public, pg_temp|f|
D12|EXECUTE: service_role yes; anon, authenticated and PUBLIC no|f|
D12|the body is D12: row lock, the attempt check, the identity call and the done mark|f|
````

### `p0-verify` (first line is SHOW transaction_read_only; then step|check|ok|detail)

````text
### P0 verify 2026-10-20T13:54:43Z ($ psql.sh -ver MAIN_B5R3_verify_readonly.sql)
on
P|inbox_events_valid_event_type present, with the TRACK_B direct_message_received addition|t|
P|verse_join_requests: status CHECK allows pending/approved/declined/cancelled; the pending-unique index exists|t|
P|ensure_self_verse_identity_v1 equals the D12 proof fixture (md5 without CR 35ffe805...)|t|35ffe80564269c96c0a9773e22dccdec
D11|inbox_events_valid_event_type accepts verse_join_accepted and keeps every earlier value|f|
D12|accept_verse_join_request_v1(bigint,text,bigint,jsonb) exists, SECURITY DEFINER, search_path public, pg_temp|f|
D12|EXECUTE: service_role yes; anon, authenticated and PUBLIC no|f|
D12|the body is D12: row lock, the attempt check, the identity call and the done mark|f|
````

### `p0-verify-cmp` (node cmpverify.mjs verify-baseline-qAt.txt p0-verify.txt (no step applied))

````text
transaction_read_only=on
MATCH P    ok=t (want t)  inbox_events_valid_event_type present, with the TRACK_B direct_message_received addition  []
MATCH P    ok=t (want t)  verse_join_requests: status CHECK allows pending/approved/declined/cancelled; the pending-unique index exists  []
MATCH P    ok=t (want t)  ensure_self_verse_identity_v1 equals the D12 proof fixture (md5 without CR 35ffe805...)  [35ffe80564269c96c0a9773e22dccdec]
MATCH D11  ok=f (want baseline f|)  inbox_events_valid_event_type accepts verse_join_accepted and keeps every earlier value  []
MATCH D12  ok=f (want baseline f|)  accept_verse_join_request_v1(bigint,text,bigint,jsonb) exists, SECURITY DEFINER, search_path public, pg_temp  []
MATCH D12  ok=f (want baseline f|)  EXECUTE: service_role yes; anon, authenticated and PUBLIC no  []
MATCH D12  ok=f (want baseline f|)  the body is D12: row lock, the attempt check, the identity call and the done mark  []
RESULT: all rows as required
````

### `D11` (step.sh D11 MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql D11)

````text
### D11 apply 2026-10-20T13:54:50Z
$ sha256sum -c (the grant's line for MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql)
MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql: OK
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql   (psql 17 via docker postgres:17)
DO
## apply exit=0 at 2026-10-20T13:54:51Z
### D11 verify 2026-10-20T13:54:51Z
## psql.sh -ver MAIN_B5R3_verify_readonly.sql   (REPEATABLE READ READ ONLY; SHOW transaction_read_only; ...; ROLLBACK)
verify exit=0
on
P|inbox_events_valid_event_type present, with the TRACK_B direct_message_received addition|t|
P|verse_join_requests: status CHECK allows pending/approved/declined/cancelled; the pending-unique index exists|t|
P|ensure_self_verse_identity_v1 equals the D12 proof fixture (md5 without CR 35ffe805...)|t|35ffe80564269c96c0a9773e22dccdec
D11|inbox_events_valid_event_type accepts verse_join_accepted and keeps every earlier value|t|
D12|accept_verse_join_request_v1(bigint,text,bigint,jsonb) exists, SECURITY DEFINER, search_path public, pg_temp|f|
D12|EXECUTE: service_role yes; anon, authenticated and PUBLIC no|f|
D12|the body is D12: row lock, the attempt check, the identity call and the done mark|f|
## compare with the pre-release baseline; applied: D11
transaction_read_only=on
MATCH P    ok=t (want t)  inbox_events_valid_event_type present, with the TRACK_B direct_message_received addition  []
MATCH P    ok=t (want t)  verse_join_requests: status CHECK allows pending/approved/declined/cancelled; the pending-unique index exists  []
MATCH P    ok=t (want t)  ensure_self_verse_identity_v1 equals the D12 proof fixture (md5 without CR 35ffe805...)  [35ffe80564269c96c0a9773e22dccdec]
MATCH D11  ok=t (want t)  inbox_events_valid_event_type accepts verse_join_accepted and keeps every earlier value  []
MATCH D12  ok=f (want baseline f|)  accept_verse_join_request_v1(bigint,text,bigint,jsonb) exists, SECURITY DEFINER, search_path public, pg_temp  []
MATCH D12  ok=f (want baseline f|)  EXECUTE: service_role yes; anon, authenticated and PUBLIC no  []
MATCH D12  ok=f (want baseline f|)  the body is D12: row lock, the attempt check, the identity call and the done mark  []
RESULT: all rows as required
````

### `D12` (step.sh D12 MAIN_B5R3_2026-10-20_accept_verse_join_request.sql D11,D12)

````text
### D12 apply 2026-10-20T13:54:57Z
$ sha256sum -c (the grant's line for MAIN_B5R3_2026-10-20_accept_verse_join_request.sql)
MAIN_B5R3_2026-10-20_accept_verse_join_request.sql: OK
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f MAIN_B5R3_2026-10-20_accept_verse_join_request.sql   (psql 17 via docker postgres:17)
CREATE FUNCTION
REVOKE
GRANT
## apply exit=0 at 2026-10-20T13:54:59Z
### D12 verify 2026-10-20T13:54:59Z
## psql.sh -ver MAIN_B5R3_verify_readonly.sql   (REPEATABLE READ READ ONLY; SHOW transaction_read_only; ...; ROLLBACK)
verify exit=0
on
P|inbox_events_valid_event_type present, with the TRACK_B direct_message_received addition|t|
P|verse_join_requests: status CHECK allows pending/approved/declined/cancelled; the pending-unique index exists|t|
P|ensure_self_verse_identity_v1 equals the D12 proof fixture (md5 without CR 35ffe805...)|t|35ffe80564269c96c0a9773e22dccdec
D11|inbox_events_valid_event_type accepts verse_join_accepted and keeps every earlier value|t|
D12|accept_verse_join_request_v1(bigint,text,bigint,jsonb) exists, SECURITY DEFINER, search_path public, pg_temp|t|postgres
D12|EXECUTE: service_role yes; anon, authenticated and PUBLIC no|t|
D12|the body is D12: row lock, the attempt check, the identity call and the done mark|t|
## compare with the pre-release baseline; applied: D11,D12
transaction_read_only=on
MATCH P    ok=t (want t)  inbox_events_valid_event_type present, with the TRACK_B direct_message_received addition  []
MATCH P    ok=t (want t)  verse_join_requests: status CHECK allows pending/approved/declined/cancelled; the pending-unique index exists  []
MATCH P    ok=t (want t)  ensure_self_verse_identity_v1 equals the D12 proof fixture (md5 without CR 35ffe805...)  [35ffe80564269c96c0a9773e22dccdec]
MATCH D11  ok=t (want t)  inbox_events_valid_event_type accepts verse_join_accepted and keeps every earlier value  []
MATCH D12  ok=t (want t)  accept_verse_join_request_v1(bigint,text,bigint,jsonb) exists, SECURITY DEFINER, search_path public, pg_temp  [postgres]
MATCH D12  ok=t (want t)  EXECUTE: service_role yes; anon, authenticated and PUBLIC no  []
MATCH D12  ok=t (want t)  the body is D12: row lock, the attempt check, the identity call and the done mark  []
RESULT: all rows as required
````

### `D12-runtime`

````text
### D12 runtime-identity call 2026-10-20T13:55:07Z
## 1. service role through PostgREST (the backend client and call shape): node d12-runtime-rest.mjs
{"at":"2026-10-20T13:55:08.383Z","call":"service_role (PostgREST): rpc('accept_verse_join_request_v1', {\"p_request_id\":-1,\"p_attempt\":\"probe\",\"p_owner_user_id\":-1,\"p_profiledata\":{}})","status":200,"data":{"outcome":"missing"},"error":null,"result":"PASS"}
exit=0
## 2. one role-switched service_role session, READ ONLY (psql.sh -run d12-runtime-service-role.sql stop)
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
BEGIN
SHOW transaction_read_only;
 transaction_read_only
-----------------------
 on
(1 row)

SET LOCAL ROLE service_role;
SET
SELECT current_user AS role, public.accept_verse_join_request_v1(-1, 'probe', -1, '{}'::jsonb) AS result;
     role     |         result
--------------+------------------------
 service_role | {"outcome": "missing"}
(1 row)

ROLLBACK;
ROLLBACK
exit=0
## 3. the same call as authenticated, READ ONLY (psql.sh -run d12-runtime-authenticated.sql): must be refused 42501
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
BEGIN
SHOW transaction_read_only;
 transaction_read_only
-----------------------
 on
(1 row)

SET LOCAL ROLE authenticated;
SET
SELECT current_user AS role;
     role
---------------
 authenticated
(1 row)

SELECT public.accept_verse_join_request_v1(-1, 'probe', -1, '{}'::jsonb) AS result;
ROLLBACK;
psql:/release/d12-runtime-authenticated.sql:7: ERROR:  42501: permission denied for function accept_verse_join_request_v1
LOCATION:  aclcheck_error, aclchk.c:2843
ROLLBACK
exit=0
### end 2026-10-20T13:55:11Z
````

### `B1-deploy`

````text
### B1 2026-10-20T13:55:23Z
$ node rel.mjs deploy 1805fe28588588fc8b744c73ba0c0ca0f8d701da 446995f5-4a07-4577-b7b9-82fd507d8d3f 52412cee98a93b871658fb7da05a26f795028267
{"at":"2026-10-20T13:55:24.458Z","step":"preconditions","source":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","prior":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z","canRollback":true},"varsBefore":"a5fa9f6777d306e3","health":{"status":"ok","deployedSha":"52412cee98a93b871658fb7da05a26f795028267"}}
{"at":"2026-10-20T13:55:26.038Z","step":"triggered","deploymentId":"9df352ba-4d71-475d-8643-c57ab0c10e2e","source":"1805fe28588588fc8b744c73ba0c0ca0f8d701da"}
{"at":"2026-10-20T13:55:26.182Z","step":"status","deployment":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"INITIALIZING","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z","canRollback":false}}
{"at":"2026-10-20T13:55:36.488Z","step":"status","deployment":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"BUILDING","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z","canRollback":false}}
{"at":"2026-10-20T13:56:58.490Z","step":"status","deployment":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"DEPLOYING","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z","canRollback":false}}
{"at":"2026-10-20T13:57:09.197Z","step":"status","deployment":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z","canRollback":true}}
{"at":"2026-10-20T13:57:10.098Z","step":"PASS","deploymentId":"9df352ba-4d71-475d-8643-c57ab0c10e2e","deployment":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z","canRollback":true},"health":{"httpStatus":200,"status":"ok","deployedSha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","version":"1805fe285885","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{}},"varsUnchanged":true,"unrelatedUnchanged":true,"automaticApiTriggers":0}
exit=0
````

### `B1-verify`

````text
### B1 verify 2026-10-20T13:57:41Z
$ node rel.mjs health
{"at":"2026-10-20T13:57:41.724Z","health":{"httpStatus":200,"status":"ok","deployedSha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","version":"1805fe285885","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok"}}}
$ node rel.mjs rail
{"at":"2026-10-20T13:57:43.164Z","automaticApiTriggers":0,"api":{"latest":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z"},"active":[{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
$ node rel.mjs dep 446995f5-4a07-4577-b7b9-82fd507d8d3f
{"at":"2026-10-20T13:57:43.585Z","deployment":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"REMOVED","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z","canRollback":true}}
$ node rel.mjs dep 9df352ba-4d71-475d-8643-c57ab0c10e2e
{"at":"2026-10-20T13:57:43.954Z","deployment":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z","canRollback":true}}
## psql.sh -ver MAIN_B5R3_verify_readonly.sql 2026-10-20T13:57:44Z
verify exit=0
on
P|inbox_events_valid_event_type present, with the TRACK_B direct_message_received addition|t|
P|verse_join_requests: status CHECK allows pending/approved/declined/cancelled; the pending-unique index exists|t|
P|ensure_self_verse_identity_v1 equals the D12 proof fixture (md5 without CR 35ffe805...)|t|35ffe80564269c96c0a9773e22dccdec
D11|inbox_events_valid_event_type accepts verse_join_accepted and keeps every earlier value|t|
D12|accept_verse_join_request_v1(bigint,text,bigint,jsonb) exists, SECURITY DEFINER, search_path public, pg_temp|t|postgres
D12|EXECUTE: service_role yes; anon, authenticated and PUBLIC no|t|
D12|the body is D12: row lock, the attempt check, the identity call and the done mark|t|
RESULT: all rows as required
````

### `B1-workers`

````text
### worker registration after B1, 2026-10-20T13:59:03Z
# Transcribed from the console: this read (node rel.mjs health, summarized) was printed but not written to a log file.
2026-10-20T13:59:03.625Z ok 1805fe28 workersAllOk=true 13 {"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok"}
````

### `S5-dry` (dry run: every RPC refused; stdout (R's logger at warn level plus the probe's JSON lines))

````text
{"at":"2026-10-20T13:58:20.037Z","probe":"GET /verses/preview/anime, viewer 30","handler":"verseArch/verseService.js getVersePreview","status":500,"cacheControl":"private, no-store","access":null,"verse":null,"identity":null,"viewer":null,"keys":["error","traceId"],"error":"Failed to load verse preview","result":"FAIL"}
[06:58:20.034] ERROR: verseService error
    service: "rora-backend"
    traceId: "tr_1792504695904_6d66d8bac31b28"
    where: "getVersePreview"
    route: "/verses/preview/anime"
    method: "GET"
    userId: 30
    extra: {}
    ts: "2026-10-20T13:58:20.031Z"
    err: {
      "type": "Error",
      "frames": []
    }
{"at":"2026-10-20T13:58:20.539Z","probe":"GET /rora/main/verses/2/join-request, viewer 28","handler":"roraArch/services/verseJoinRequestService.js getMyJoinRequest","status":200,"joinState":"member","inDevelopment":true,"firstGeneration":true,"request":null,"error":null,"result":"PASS"}
{"at":"2026-10-20T13:58:21.129Z","probe":"GET /rora/main/verses/engagement?ids=303, viewer 78","handler":"roraArch/services/verseEngagementService.js getVerseEngagement","status":503,"items":0,"itemKeys":null,"identity":null,"code":"verse_engagement_unavailable","result":"FAIL"}
[06:58:21.129] ERROR: Verse card engagement unavailable
    service: "rora-backend"
    context: "verseEngagement.get"
    err: {
      "type": "Error",
      "frames": []
    }
{"at":"2026-10-20T13:58:21.232Z","probe":"GET /rora/main/inbox/v2, viewer 78","handler":"roraArch/services/inboxService.js getInboxV2","status":500,"version":null,"events":0,"itemKinds":[],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"FAIL"}
[06:58:21.231] ERROR: Inbox v2 request failed
    service: "rora-backend"
    userId: 78
    err: {
      "type": "Error",
      "frames": []
    }
{"at":"2026-10-20T13:58:21.330Z","probe":"GET /rora/main/inbox/v2, viewer 64","handler":"roraArch/services/inboxService.js getInboxV2","status":500,"version":null,"events":0,"itemKinds":[],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"FAIL"}
[06:58:21.329] ERROR: Inbox v2 request failed
    service: "rora-backend"
    userId: 64
    err: {
      "type": "Error",
      "frames": []
    }
{"at":"2026-10-20T13:58:21.427Z","probe":"GET /rora/main/inbox/v2, viewer 50","handler":"roraArch/services/inboxService.js getInboxV2","status":500,"version":null,"events":0,"itemKinds":[],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"FAIL"}
[06:58:21.426] ERROR: Inbox v2 request failed
    service: "rora-backend"
    userId: 50
    err: {
      "type": "Error",
      "frames": []
    }
{"at":"2026-10-20T13:58:21.530Z","probe":"GET /rora/main/inbox/v2, viewer 28","handler":"roraArch/services/inboxService.js getInboxV2","status":500,"version":null,"events":0,"itemKinds":[],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"FAIL"}
[06:58:21.530] ERROR: Inbox v2 request failed
    service: "rora-backend"
    userId: 28
    err: {
      "type": "Error",
      "frames": []
    }
{"at":"2026-10-20T13:58:21.629Z","probe":"GET /rora/main/inbox/v2, viewer 30","handler":"roraArch/services/inboxService.js getInboxV2","status":500,"version":null,"events":0,"itemKinds":[],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"FAIL"}
{"at":"2026-10-20T13:58:21.629Z","probe":"inbox v2 summary","verseEventsSeen":0,"result":"FAIL (no Verse event in any probed inbox)"}
{"at":"2026-10-20T13:58:21.629Z","mode":"dry","allowedRpc":[],"guardOnSupabaseClient":false,"http":{"GET supabase/rest/v1/friends":1,"GET supabase/rest/v1/profile_verse_publications":1,"GET supabase/rest/v1/rora":9,"GET supabase/rest/v1/rora_main_settings":1,"GET supabase/rest/v1/user_blocks":4,"GET supabase/rest/v1/user_profiles":1,"GET supabase/rest/v1/verse_engagement_settings":2,"GET supabase/rest/v1/verse_memberships":4,"GET supabase/rest/v1/verse_metadata":1,"GET supabase/rest/v1/verse_platform_containment":3,"GET supabase/rest/v1/verse_recipe_instances":4,"GET supabase/rest/v1/verse_sub_accounts":3,"GET supabase/rest/v1/verses":5,"POST supabase/rest/v1/rpc/get_profile_verse_engagement_counts":2,"POST supabase/rest/v1/rpc/inbox_conversation_snapshot_v2":5},"blocked":["POST supabase/rest/v1/rpc/get_profile_verse_engagement_counts","POST supabase/rest/v1/rpc/get_profile_verse_engagement_counts","POST supabase/rest/v1/rpc/inbox_conversation_snapshot_v2","POST supabase/rest/v1/rpc/inbox_conversation_snapshot_v2","POST supabase/rest/v1/rpc/inbox_conversation_snapshot_v2","POST supabase/rest/v1/rpc/inbox_conversation_snapshot_v2","POST supabase/rest/v1/rpc/inbox_conversation_snapshot_v2"],"result":"NOT CLEAN: 7 refused, 8 probe(s) not PASS"}
[06:58:21.628] ERROR: Inbox v2 request failed
    service: "rora-backend"
    userId: 30
    err: {
      "type": "Error",
      "frames": []
    }
````

### `S5-reads-run1` (allowed: get_profile_verse_engagement_counts, inbox_conversation_snapshot_v2)

````text
{"at":"2026-10-20T13:59:15.758Z","probe":"GET /verses/preview/anime, viewer 30","handler":"verseArch/verseService.js getVersePreview","status":200,"cacheControl":"private, no-store","access":"catalog","verse":{"verse_id":3,"slug":"anime","name":"Anime Verse","template_key":"anime","visibility":"invite_only","status":"active","is_predefined":true},"identity":{"name":"Anime Verse","description":"Anime community, watchlists, and fan content","descriptionState":"present","fontClass":"verse-font-anime","nativeFontFamily":null},"viewer":{"authenticated":true,"isMember":false,"isOwner":false,"cta":"invite_required","joinState":"in_development","inDevelopment":true},"keys":["access","author","identity","showcase","traceId","verse","viewer"],"error":null,"result":"PASS"}
{"at":"2026-10-20T13:59:16.252Z","probe":"GET /rora/main/verses/2/join-request, viewer 28","handler":"roraArch/services/verseJoinRequestService.js getMyJoinRequest","status":200,"joinState":"member","inDevelopment":true,"firstGeneration":true,"request":null,"error":null,"result":"PASS"}
{"at":"2026-10-20T13:59:17.003Z","probe":"GET /rora/main/verses/engagement?ids=303, viewer 78","handler":"roraArch/services/verseEngagementService.js getVerseEngagement","status":200,"items":1,"itemKeys":["anonymous","author","commentsMembersOnly","identity","isRoraVerse","slug","stats","verseId","viewer"],"identity":{"name":"MY LIBLARY","description":"184 chars: An empty archive for gathering papers and the notes that help them take shape. I","descriptionState":"present","fontClass":null,"nativeFontFamily":"\"Source Serif Pro\", Georgia, serif"},"code":null,"result":"PASS"}
{"at":"2026-10-20T13:59:17.226Z","probe":"GET /rora/main/inbox/v2, viewer 78","handler":"roraArch/services/inboxService.js getInboxV2","status":200,"version":2,"events":0,"itemKinds":[],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"PASS"}
{"at":"2026-10-20T13:59:18.031Z","probe":"GET /rora/main/inbox/v2, viewer 64","handler":"roraArch/services/inboxService.js getInboxV2","status":200,"version":2,"events":2,"itemKinds":["conversation","event"],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"PASS"}
{"at":"2026-10-20T13:59:18.547Z","probe":"GET /rora/main/inbox/v2, viewer 50","handler":"roraArch/services/inboxService.js getInboxV2","status":500,"version":null,"events":0,"itemKinds":[],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"FAIL"}
{"at":"2026-10-20T13:59:18.548Z","probe":"inbox v2 summary","verseEventsSeen":0,"result":"FAIL (no Verse event in any probed inbox)"}
{"at":"2026-10-20T13:59:18.548Z","mode":"run","allowedRpc":["get_profile_verse_engagement_counts","inbox_conversation_snapshot_v2"],"guardOnSupabaseClient":false,"http":{"GET supabase/rest/v1/account_deletion_requests":1,"GET supabase/rest/v1/friends":3,"GET supabase/rest/v1/moderation_subject_state":2,"GET supabase/rest/v1/profile_verse_publications":1,"GET supabase/rest/v1/rora":9,"GET supabase/rest/v1/rora_main_settings":1,"GET supabase/rest/v1/rora_posts":1,"GET supabase/rest/v1/user_blocks":5,"GET supabase/rest/v1/user_profiles":2,"GET supabase/rest/v1/verse_engagement_settings":2,"GET supabase/rest/v1/verse_likes":1,"GET supabase/rest/v1/verse_memberships":6,"GET supabase/rest/v1/verse_metadata":1,"GET supabase/rest/v1/verse_platform_containment":4,"GET supabase/rest/v1/verse_recipe_instances":5,"GET supabase/rest/v1/verse_sub_accounts":5,"GET supabase/rest/v1/verses":6,"HEAD supabase/rest/v1/verse_likes":1,"POST supabase/rest/v1/rpc/account_content_hidden_v1":1,"POST supabase/rest/v1/rpc/get_profile_verse_engagement_counts":2,"POST supabase/rest/v1/rpc/inbox_conversation_snapshot_v2":3},"blocked":["POST supabase/rest/v1/rpc/account_content_hidden_v1"],"result":"NOT CLEAN: 1 refused, 2 probe(s) not PASS"}
[06:59:18.546] ERROR: Inbox v2 request failed
    service: "rora-backend"
    userId: 50
    err: {
      "type": "Error",
      "frames": []
    }
````

### `S5-reads-run2` (allowed: + account_content_hidden_v1)

````text
{"at":"2026-10-20T13:59:39.104Z","probe":"GET /verses/preview/anime, viewer 30","handler":"verseArch/verseService.js getVersePreview","status":200,"cacheControl":"private, no-store","access":"catalog","verse":{"verse_id":3,"slug":"anime","name":"Anime Verse","template_key":"anime","visibility":"invite_only","status":"active","is_predefined":true},"identity":{"name":"Anime Verse","description":"Anime community, watchlists, and fan content","descriptionState":"present","fontClass":"verse-font-anime","nativeFontFamily":null},"viewer":{"authenticated":true,"isMember":false,"isOwner":false,"cta":"invite_required","joinState":"in_development","inDevelopment":true},"keys":["access","author","identity","showcase","traceId","verse","viewer"],"error":null,"result":"PASS"}
{"at":"2026-10-20T13:59:39.619Z","probe":"GET /rora/main/verses/2/join-request, viewer 28","handler":"roraArch/services/verseJoinRequestService.js getMyJoinRequest","status":200,"joinState":"member","inDevelopment":true,"firstGeneration":true,"request":null,"error":null,"result":"PASS"}
{"at":"2026-10-20T13:59:43.335Z","probe":"GET /rora/main/verses/engagement?ids=303, viewer 78","handler":"roraArch/services/verseEngagementService.js getVerseEngagement","status":200,"items":1,"itemKeys":["anonymous","author","commentsMembersOnly","identity","isRoraVerse","slug","stats","verseId","viewer"],"identity":{"name":"MY LIBLARY","description":"184 chars: An empty archive for gathering papers and the notes that help them take shape. I","descriptionState":"present","fontClass":null,"nativeFontFamily":"\"Source Serif Pro\", Georgia, serif"},"code":null,"result":"PASS"}
{"at":"2026-10-20T13:59:43.561Z","probe":"GET /rora/main/inbox/v2, viewer 78","handler":"roraArch/services/inboxService.js getInboxV2","status":200,"version":2,"events":0,"itemKinds":[],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"PASS"}
{"at":"2026-10-20T13:59:44.430Z","probe":"GET /rora/main/inbox/v2, viewer 64","handler":"roraArch/services/inboxService.js getInboxV2","status":200,"version":2,"events":2,"itemKinds":["conversation","event"],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"PASS"}
{"at":"2026-10-20T13:59:45.211Z","probe":"GET /rora/main/inbox/v2, viewer 50","handler":"roraArch/services/inboxService.js getInboxV2","status":500,"version":null,"events":0,"itemKinds":[],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"FAIL"}
{"at":"2026-10-20T13:59:45.211Z","probe":"inbox v2 summary","verseEventsSeen":0,"result":"FAIL (no Verse event in any probed inbox)"}
{"at":"2026-10-20T13:59:45.211Z","mode":"run","allowedRpc":["get_profile_verse_engagement_counts","inbox_conversation_snapshot_v2","account_content_hidden_v1"],"guardOnSupabaseClient":false,"http":{"GET supabase/rest/v1/account_deletion_requests":1,"GET supabase/rest/v1/friends":3,"GET supabase/rest/v1/moderation_subject_state":2,"GET supabase/rest/v1/profile_verse_publications":1,"GET supabase/rest/v1/rora":9,"GET supabase/rest/v1/rora_main_settings":1,"GET supabase/rest/v1/rora_posts":1,"GET supabase/rest/v1/user_blocks":5,"GET supabase/rest/v1/user_profiles":2,"GET supabase/rest/v1/verse_engagement_settings":2,"GET supabase/rest/v1/verse_likes":1,"GET supabase/rest/v1/verse_memberships":6,"GET supabase/rest/v1/verse_metadata":1,"GET supabase/rest/v1/verse_platform_containment":4,"GET supabase/rest/v1/verse_recipe_instances":5,"GET supabase/rest/v1/verse_sub_accounts":5,"GET supabase/rest/v1/verses":6,"HEAD supabase/rest/v1/verse_likes":1,"POST supabase/rest/v1/rpc/account_content_hidden_v1":1,"POST supabase/rest/v1/rpc/allowed_contact_content_v1":1,"POST supabase/rest/v1/rpc/get_profile_verse_engagement_counts":2,"POST supabase/rest/v1/rpc/inbox_conversation_snapshot_v2":3},"blocked":["POST supabase/rest/v1/rpc/allowed_contact_content_v1"],"result":"NOT CLEAN: 1 refused, 2 probe(s) not PASS"}
[06:59:45.209] ERROR: Inbox v2 request failed
    service: "rora-backend"
    userId: 50
    err: {
      "type": "Error",
      "code": "contact_authority_unavailable",
      "frames": [
        "at filterContactContent (contactBoundary.js:9:32)",
        "at async (inboxService.js:1358:18)"
      ]
    }
````

### `S5-reads-run3` (allowed: + allowed_contact_content_v1)

````text
{"at":"2026-10-20T14:01:14.983Z","probe":"GET /verses/preview/anime, viewer 30","handler":"verseArch/verseService.js getVersePreview","status":200,"cacheControl":"private, no-store","access":"catalog","verse":{"verse_id":3,"slug":"anime","name":"Anime Verse","template_key":"anime","visibility":"invite_only","status":"active","is_predefined":true},"identity":{"name":"Anime Verse","description":"Anime community, watchlists, and fan content","descriptionState":"present","fontClass":"verse-font-anime","nativeFontFamily":null},"viewer":{"authenticated":true,"isMember":false,"isOwner":false,"cta":"invite_required","joinState":"in_development","inDevelopment":true},"keys":["access","author","identity","showcase","traceId","verse","viewer"],"error":null,"result":"PASS"}
{"at":"2026-10-20T14:01:16.088Z","probe":"GET /rora/main/verses/2/join-request, viewer 28","handler":"roraArch/services/verseJoinRequestService.js getMyJoinRequest","status":200,"joinState":"member","inDevelopment":true,"firstGeneration":true,"request":null,"error":null,"result":"PASS"}
{"at":"2026-10-20T14:01:22.231Z","probe":"GET /rora/main/verses/engagement?ids=303, viewer 78","handler":"roraArch/services/verseEngagementService.js getVerseEngagement","status":200,"items":1,"itemKeys":["anonymous","author","commentsMembersOnly","identity","isRoraVerse","slug","stats","verseId","viewer"],"identity":{"name":"MY LIBLARY","description":"184 chars: An empty archive for gathering papers and the notes that help them take shape. I","descriptionState":"present","fontClass":null,"nativeFontFamily":"\"Source Serif Pro\", Georgia, serif"},"code":null,"result":"PASS"}
{"at":"2026-10-20T14:01:22.684Z","probe":"GET /rora/main/inbox/v2, viewer 78","handler":"roraArch/services/inboxService.js getInboxV2","status":200,"version":2,"events":0,"itemKinds":[],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"PASS"}
{"at":"2026-10-20T14:01:24.476Z","probe":"GET /rora/main/inbox/v2, viewer 64","handler":"roraArch/services/inboxService.js getInboxV2","status":200,"version":2,"events":2,"itemKinds":["conversation","event"],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"PASS"}
{"at":"2026-10-20T14:01:37.039Z","probe":"GET /rora/main/inbox/v2, viewer 50","handler":"roraArch/services/inboxService.js getInboxV2","status":500,"version":null,"events":0,"itemKinds":[],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"FAIL"}
{"at":"2026-10-20T14:01:37.039Z","probe":"inbox v2 summary","verseEventsSeen":0,"result":"FAIL (no Verse event in any probed inbox)"}
{"at":"2026-10-20T14:01:37.040Z","mode":"run","allowedRpc":["get_profile_verse_engagement_counts","inbox_conversation_snapshot_v2","account_content_hidden_v1","allowed_contact_content_v1"],"guardOnSupabaseClient":false,"http":{"GET supabase/rest/v1/account_deletion_requests":1,"GET supabase/rest/v1/friends":3,"GET supabase/rest/v1/moderation_subject_state":2,"GET supabase/rest/v1/profile_verse_publications":1,"GET supabase/rest/v1/rora":9,"GET supabase/rest/v1/rora_main_settings":1,"GET supabase/rest/v1/rora_posts":1,"GET supabase/rest/v1/user_blocks":5,"GET supabase/rest/v1/user_profiles":2,"GET supabase/rest/v1/verse_engagement_settings":2,"GET supabase/rest/v1/verse_likes":1,"GET supabase/rest/v1/verse_memberships":6,"GET supabase/rest/v1/verse_metadata":1,"GET supabase/rest/v1/verse_platform_containment":4,"GET supabase/rest/v1/verse_recipe_instances":5,"GET supabase/rest/v1/verse_sub_accounts":5,"GET supabase/rest/v1/verses":6,"HEAD supabase/rest/v1/verse_likes":1,"POST supabase/rest/v1/rpc/account_content_hidden_v1":1,"POST supabase/rest/v1/rpc/allowed_contact_content_v1":1,"POST supabase/rest/v1/rpc/get_profile_verse_engagement_counts":2,"POST supabase/rest/v1/rpc/inbox_conversation_snapshot_v2":3,"POST supabase/rest/v1/rpc/lifecycle_hidden_subjects":1},"blocked":["POST supabase/rest/v1/rpc/lifecycle_hidden_subjects"],"result":"NOT CLEAN: 1 refused, 2 probe(s) not PASS"}
[07:01:37.038] ERROR: Inbox v2 request failed
    service: "rora-backend"
    userId: 50
    err: {
      "type": "Error",
      "code": "lifecycle_state_unavailable",
      "frames": [
        "at hiddenSubjectIds (lifecycleVisibility.js:13:36)"
      ]
    }
````

### `rpc-allow.txt` (the final run's allow-list)

````text
account_content_hidden_v1,account_is_hidden,account_learning_allowed,allowed_contact_content_v1,authorize_owned_media,authorize_public_resource_media,blocked_call_participants_v1,child_safety_preservation_status_v1,control_plane_postgres_stats,dm_thread_unread_counts_v1,get_post_moderation_review_v1,get_profile_verse_engagement_counts,inbox_conversation_snapshot_v2,lifecycle_hidden_subjects,main_thread_unread_counts_v1,main_unread_message_count_v1,media_public_cache_window_v2,mobile_release_prerequisites_v1,platform_growth_activity_v1,platform_growth_baseline_v1,platform_growth_series_v2,platform_growth_summary_v1,platform_growth_verses_v1,push_delivery_health_v1,push_find_recoverable_events_v1,read_audience_snapshots_v1,reader_discussion_previews_v1,self_verse_job_health,self_verse_related_targets,self_verse_similar_targets,showcase_wall_summary_v1,verse_feed_candidates_v1,verse_post_detail_v1,verse_tracker_stale_snapshots
````

### `rpc-volatility-allowed`

````text
# the 34 allowed RPCs: every definition in R (outside docs/ and tests/) as rpc-volatility.sh read it
account_content_hidden_v1:
    backend-logic/scripts/sql/TRACK_B_2026-10-03_ban_hides_content.sql: STABLE
account_is_hidden:
    backend-logic/scripts/sql/2026-09-06_legal_account_lifecycle.sql: STABLE
    backend-logic/scripts/sql/2026-09-07_legal_admin_transition.sql: STABLE
    backend-logic/scripts/sql/2026-09-07_legal_eligibility.sql: STABLE
    backend-logic/scripts/sql/2026-09-07_legal_release_prepare.sql: STABLE
account_learning_allowed:
    backend-logic/scripts/sql/2026-09-06_legal_learning_controls.sql: STABLE
    backend-logic/scripts/sql/2026-09-07_legal_release_prepare.sql: STABLE
allowed_contact_content_v1:
    backend-logic/scripts/riskBlockSql.mjs: STABLE
authorize_owned_media:
    backend-logic/scripts/sql/2026-09-06_legal_media_authority.sql: STABLE
    backend-logic/scripts/sql/2026-09-07_legal_release_prepare.sql: STABLE
    backend-logic/scripts/sql/2026-09-08_legal_media_integration.sql: STABLE
    backend-logic/scripts/sql/2026-09-08_legal_media_transition_postlude.sql: STABLE
    backend-logic/scripts/sql/2026-09-08_media_cache_cutover.sql: STABLE
    backend-logic/scripts/sql/2026-09-08_media_cache_preparation.sql: STABLE
    backend-logic/scripts/sql/2026-09-10_copyright_use_restrictions.sql: STABLE
authorize_public_resource_media:
    backend-logic/scripts/sql/2026-09-06_legal_media_authority.sql: STABLE
    backend-logic/scripts/sql/2026-09-07_legal_release_prepare.sql: STABLE
    backend-logic/scripts/sql/2026-09-08_legal_media_integration.sql: STABLE
    backend-logic/scripts/sql/2026-09-08_legal_media_transition_postlude.sql: STABLE
    backend-logic/scripts/sql/2026-09-08_media_cache_cutover.sql: STABLE
    backend-logic/scripts/sql/2026-09-10_copyright_use_restrictions.sql: STABLE
blocked_call_participants_v1:
    backend-logic/scripts/riskBlockOperationsSql.mjs: STABLE
child_safety_preservation_status_v1:
    backend-logic/scripts/sql/MAIN_B5_2026-10-18_child_safety_preservation.sql: STABLE
control_plane_postgres_stats:
    backend-logic/scripts/sql/2026-08-29_phase3_observer_plane.sql: STABLE
dm_thread_unread_counts_v1:
    backend-logic/scripts/sql/MEDIA_SAFETY_2026-10-06_05_unread_visibility.sql: STABLE
get_post_moderation_review_v1:
    backend-logic/scripts/sql/TRACK_B_2026-10-05_reviewed_post_decisions.sql: STABLE
get_profile_verse_engagement_counts:
    backend-logic/scripts/sql/2026-08-24_profile_verse_engagement.sql: STABLE
inbox_conversation_snapshot_v2:
    backend-logic/scripts/sql/MEDIA_SAFETY_2026-10-06_05_unread_visibility.sql: STABLE
    backend-logic/scripts/sql/TRACK_B_2026-10-05_inbox_conversations.sql: STABLE
lifecycle_hidden_subjects:
    backend-logic/scripts/sql/2026-09-06_legal_content_boundaries.sql: STABLE
    backend-logic/scripts/sql/2026-09-07_legal_release_prepare.sql: STABLE
    backend-logic/scripts/sql/2026-09-10_copyright_use_restrictions.sql: STABLE
main_thread_unread_counts_v1:
    backend-logic/scripts/sql/MEDIA_SAFETY_2026-10-06_05_unread_visibility.sql: STABLE
    backend-logic/scripts/sql/TRACK_B_2026-10-05_inbox_conversations.sql: STABLE
main_unread_message_count_v1:
    backend-logic/scripts/sql/TRACK_B_2026-10-05_inbox_conversations.sql: STABLE
media_public_cache_window_v2:
    backend-logic/scripts/sql/2026-09-08_media_cache_preparation.sql: STABLE
mobile_release_prerequisites_v1:
    backend-logic/scripts/sql/TRACK_B_2026-09-23_dm_notification_recovery.sql: STABLE
    backend-logic/scripts/sql/TRACK_B_2026-09-23_push_fair_recovery.sql: STABLE
platform_growth_activity_v1:
    backend-logic/scripts/sql/2026-09-20_platform_growth_activity.sql: STABLE
platform_growth_baseline_v1:
    backend-logic/scripts/sql/2026-09-13_platform_growth_ledger.sql: STABLE
platform_growth_series_v2:
    backend-logic/scripts/sql/2026-09-13_platform_growth_ledger.sql: STABLE
platform_growth_summary_v1:
    backend-logic/scripts/sql/2026-09-12_platform_growth.sql: STABLE
platform_growth_verses_v1:
    backend-logic/scripts/sql/2026-09-20_platform_growth_activity.sql: STABLE
push_delivery_health_v1:
    backend-logic/scripts/sql/TRACK_B_2026-09-23_push_delivery.sql: STABLE
push_find_recoverable_events_v1:
    backend-logic/scripts/sql/TRACK_B_2026-09-23_push_fair_recovery.sql: STABLE
read_audience_snapshots_v1:
    backend-logic/scripts/sql/2026-09-07_legal_audience_controls.sql: STABLE
reader_discussion_previews_v1:
    backend-logic/scripts/sql/2026-08-06_reader_discussion_authority.sql: STABLE
self_verse_job_health:
    backend-logic/scripts/sql/2026-09-02_self_verse_job_lease.sql: STABLE
self_verse_related_targets:
    backend-logic/scripts/sql/2026-07-08_self_verse_media_features.sql: STABLE
self_verse_similar_targets:
    backend-logic/scripts/sql/2026-07-08_self_verse_media_features.sql: STABLE
showcase_wall_summary_v1:
    backend-logic/scripts/sql/2026-08-08_showcase_work_mutation_authority.sql: STABLE
verse_feed_candidates_v1:
    backend-logic/scripts/sql/2026-09-02_verse_feed_candidates.sql: STABLE
verse_post_detail_v1:
    backend-logic/scripts/sql/2026-09-02_verse_feed_candidates.sql: STABLE
verse_tracker_stale_snapshots:
    backend-logic/scripts/sql/2026-09-02_verse_tracker_snapshots.sql: STABLE
````

### `rpc-volatility-inner` (helpers called inside the six RPCs the final run used)

````text
authorize_owned_media_v4:
    backend-logic/scripts/sql/2026-09-10_copyright_use_restrictions.sql: STABLE
    backend-logic/scripts/sql/TRACK_B_2026-10-03_media_byte_authority_closure.sql: STABLE
contact_allowed_v1:
    backend-logic/scripts/riskBlockSql.mjs: STABLE
contact_content_actor_v1:
    backend-logic/scripts/riskBlockSql.mjs: STABLE
account_is_banned_v1:
    backend-logic/scripts/sql/TRACK_B_2026-10-03_ban_hides_content.sql: STABLE
main_thread_unread_counts_v1:
    backend-logic/scripts/sql/MEDIA_SAFETY_2026-10-06_05_unread_visibility.sql: STABLE
    backend-logic/scripts/sql/TRACK_B_2026-10-05_inbox_conversations.sql: STABLE
account_is_hidden:
    backend-logic/scripts/sql/2026-09-06_legal_account_lifecycle.sql: STABLE
    backend-logic/scripts/sql/2026-09-07_legal_admin_transition.sql: STABLE
    backend-logic/scripts/sql/2026-09-07_legal_eligibility.sql: STABLE
    backend-logic/scripts/sql/2026-09-07_legal_release_prepare.sql: STABLE
````

### `S5-reads` (final run, allowed: rpc-allow.txt; stderr of every run held only Node's MODULE_TYPELESS_PACKAGE_JSON warning)

````text
{"at":"2026-10-20T14:02:06.871Z","probe":"GET /verses/preview/anime, viewer 30","handler":"verseArch/verseService.js getVersePreview","status":200,"cacheControl":"private, no-store","access":"catalog","verse":{"verse_id":3,"slug":"anime","name":"Anime Verse","template_key":"anime","visibility":"invite_only","status":"active","is_predefined":true},"identity":{"name":"Anime Verse","description":"Anime community, watchlists, and fan content","descriptionState":"present","fontClass":"verse-font-anime","nativeFontFamily":null},"viewer":{"authenticated":true,"isMember":false,"isOwner":false,"cta":"invite_required","joinState":"in_development","inDevelopment":true},"keys":["access","author","identity","showcase","traceId","verse","viewer"],"error":null,"result":"PASS"}
{"at":"2026-10-20T14:02:07.374Z","probe":"GET /rora/main/verses/2/join-request, viewer 28","handler":"roraArch/services/verseJoinRequestService.js getMyJoinRequest","status":200,"joinState":"member","inDevelopment":true,"firstGeneration":true,"request":null,"error":null,"result":"PASS"}
{"at":"2026-10-20T14:02:11.033Z","probe":"GET /rora/main/verses/engagement?ids=303, viewer 78","handler":"roraArch/services/verseEngagementService.js getVerseEngagement","status":200,"items":1,"itemKeys":["anonymous","author","commentsMembersOnly","identity","isRoraVerse","slug","stats","verseId","viewer"],"identity":{"name":"MY LIBLARY","description":"184 chars: An empty archive for gathering papers and the notes that help them take shape. I","descriptionState":"present","fontClass":null,"nativeFontFamily":"\"Source Serif Pro\", Georgia, serif"},"code":null,"result":"PASS"}
{"at":"2026-10-20T14:02:11.247Z","probe":"GET /rora/main/inbox/v2, viewer 78","handler":"roraArch/services/inboxService.js getInboxV2","status":200,"version":2,"events":0,"itemKinds":[],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"PASS"}
{"at":"2026-10-20T14:02:12.062Z","probe":"GET /rora/main/inbox/v2, viewer 64","handler":"roraArch/services/inboxService.js getInboxV2","status":200,"version":2,"events":2,"itemKinds":["conversation","event"],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"PASS"}
{"at":"2026-10-20T14:02:14.624Z","probe":"GET /rora/main/inbox/v2, viewer 50","handler":"roraArch/services/inboxService.js getInboxV2","status":200,"version":2,"events":4,"itemKinds":["event","conversation"],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"PASS"}
{"at":"2026-10-20T14:02:17.670Z","probe":"GET /rora/main/inbox/v2, viewer 28","handler":"roraArch/services/inboxService.js getInboxV2","status":200,"version":2,"events":14,"itemKinds":["event","conversation"],"verseEvents":3,"verseEventTypes":["verse_member_joined","verse_post_commented"],"verseEventsWithIdentity":3,"identityKeys":["fontClass","name","nativeFontFamily","verseId"],"identities":[{"verseId":303,"name":"MY LIBLARY","fontClass":null,"nativeFontFamily":"\"Source Serif Pro\", Georgia, serif"},{"verseId":303,"name":"MY LIBLARY","fontClass":null,"nativeFontFamily":"\"Source Serif Pro\", Georgia, serif"},{"verseId":306,"name":"Artwork","fontClass":null,"nativeFontFamily":"\"Source Serif Pro\", Georgia, serif"}],"idempotencyFields":0,"idempotencyPaths":[],"result":"PASS"}
{"at":"2026-10-20T14:02:20.267Z","probe":"GET /rora/main/inbox/v2, viewer 30","handler":"roraArch/services/inboxService.js getInboxV2","status":200,"version":2,"events":11,"itemKinds":["conversation","event"],"verseEvents":0,"verseEventTypes":[],"verseEventsWithIdentity":0,"identityKeys":[],"identities":[],"idempotencyFields":0,"idempotencyPaths":[],"result":"PASS"}
{"at":"2026-10-20T14:02:20.267Z","probe":"inbox v2 summary","verseEventsSeen":3,"result":"PASS"}
{"at":"2026-10-20T14:02:20.268Z","mode":"run","allowedRpc":["account_content_hidden_v1","account_is_hidden","account_learning_allowed","allowed_contact_content_v1","authorize_owned_media","authorize_public_resource_media","blocked_call_participants_v1","child_safety_preservation_status_v1","control_plane_postgres_stats","dm_thread_unread_counts_v1","get_post_moderation_review_v1","get_profile_verse_engagement_counts","inbox_conversation_snapshot_v2","lifecycle_hidden_subjects","main_thread_unread_counts_v1","main_unread_message_count_v1","media_public_cache_window_v2","mobile_release_prerequisites_v1","platform_growth_activity_v1","platform_growth_baseline_v1","platform_growth_series_v2","platform_growth_summary_v1","platform_growth_verses_v1","push_delivery_health_v1","push_find_recoverable_events_v1","read_audience_snapshots_v1","reader_discussion_previews_v1","self_verse_job_health","self_verse_related_targets","self_verse_similar_targets","showcase_wall_summary_v1","verse_feed_candidates_v1","verse_post_detail_v1","verse_tracker_stale_snapshots"],"guardOnSupabaseClient":false,"http":{"GET supabase/rest/v1/account_deletion_requests":7,"GET supabase/rest/v1/content_reports":3,"GET supabase/rest/v1/friends":7,"GET supabase/rest/v1/media_content_restrictions":5,"GET supabase/rest/v1/media_legacy_context_aliases":2,"GET supabase/rest/v1/moderation_subject_state":13,"GET supabase/rest/v1/owned_media_objects":5,"GET supabase/rest/v1/profile_verse_publications":2,"GET supabase/rest/v1/rora":28,"GET supabase/rest/v1/rora_main_settings":2,"GET supabase/rest/v1/rora_posts":3,"GET supabase/rest/v1/user_blocks":20,"GET supabase/rest/v1/user_profiles":6,"GET supabase/rest/v1/verse_engagement_settings":3,"GET supabase/rest/v1/verse_likes":1,"GET supabase/rest/v1/verse_memberships":9,"GET supabase/rest/v1/verse_metadata":1,"GET supabase/rest/v1/verse_platform_containment":7,"GET supabase/rest/v1/verse_recipe_instances":6,"GET supabase/rest/v1/verse_sub_accounts":8,"GET supabase/rest/v1/verse_user_settings":1,"GET supabase/rest/v1/verses":9,"HEAD supabase/rest/v1/verse_likes":1,"POST supabase/rest/v1/rpc/account_content_hidden_v1":1,"POST supabase/rest/v1/rpc/allowed_contact_content_v1":3,"POST supabase/rest/v1/rpc/authorize_owned_media":5,"POST supabase/rest/v1/rpc/get_profile_verse_engagement_counts":2,"POST supabase/rest/v1/rpc/inbox_conversation_snapshot_v2":5,"POST supabase/rest/v1/rpc/lifecycle_hidden_subjects":3},"blocked":[],"result":"ALL PASS, NOTHING REFUSED"}
````

### `W1-before-checks`

````text
### W1 §4 checks (before W1, production dpl_EMF5 = R3 c61133d3) 2026-10-20T14:02:32Z expected entry=index-BHjUKczy.js
# UAs: TikTok in-app iPhone = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0
#      TikTok in-app Android = Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 trill_370104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/37.1.4 ByteLocale/en Region/US BytedanceWebview/d8a21c6 TikTok/37.1.4
#      WhatsApp = WhatsApp/2.23.20.0; Discordbot = Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)
#      iPhone Safari = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1
## rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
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
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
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

### `W1-assets-before-summary` (node w1-assets.mjs W1-assets-before.json)

````text
{"at_utc":"2026-10-20T14:02:58.840Z","html":{"https://rorasocial.com":{"status":200,"sha256":"5cabd0e562f6621bdc391658d8925ccae00f8cfd83d8c94bb0f5d4138ac3f0fa","bytes":1447},"https://app.rorasocial.com":{"status":200,"sha256":"5cabd0e562f6621bdc391658d8925ccae00f8cfd83d8c94bb0f5d4138ac3f0fa","bytes":1447}},"htmlIdentical":true,"entry":"index-BHjUKczy.js","entrySha256":"9820892cb36f0c973588830f468c8bffe30e62fce18ce63f70ba5f644a739409","entryBytes":4426846,"assetCount":63,"js":61,"css":2,"notAssets":[],"receiptSha256":"64e0cdce27ce8377f040e1f3ed4045ae4ac159322c946ac46a301381259266ae"}
````

### `local-build-r` (last 40 lines of npm run build)

````text
### local build of R (no deploy, no commit) 2026-10-20T14:02:58Z
$ git rev-parse HEAD
1805fe28588588fc8b744c73ba0c0ca0f8d701da
$ npm run build
dist/assets/stagePreview-CVSZShtu.js                     0.30 kB │ gzip:     0.23 kB
dist/assets/composerPreview-CeNCQZV-.js                  0.30 kB │ gzip:     0.23 kB
dist/assets/compositionPreview-DU1tnDwx.js               0.30 kB │ gzip:     0.23 kB
dist/assets/verseShellPreview-DrSez19b.js                0.31 kB │ gzip:     0.24 kB
dist/assets/domainMastPreview-28Mj_ZdR.js                0.31 kB │ gzip:     0.24 kB
dist/assets/channelNodePreview-CqiKZQ9j.js               0.31 kB │ gzip:     0.24 kB
dist/assets/contextPanePreview-BVEqdGZR.js               0.31 kB │ gzip:     0.24 kB
dist/assets/profileOverlayPreview-Vr2Xf19R.js            0.31 kB │ gzip:     0.24 kB
dist/assets/readerMastPreview-CjGDF3Hv.js                0.39 kB │ gzip:     0.29 kB
dist/assets/readerTopicRailPreview-okSYJrdR.js           0.39 kB │ gzip:     0.30 kB
dist/assets/readerDiscussionPreview-C_9JzfGN.js          0.39 kB │ gzip:     0.29 kB
dist/assets/readerCuratorPreview-BCLhXi5q.js             0.40 kB │ gzip:     0.30 kB
dist/assets/readerFeaturedPreview-DR8hODYr.js            0.40 kB │ gzip:     0.30 kB
dist/assets/readerWorksPreview-bqjFMAYE.js               0.41 kB │ gzip:     0.30 kB
dist/assets/readerIdentityPreview-CgtLqJRB.js            0.50 kB │ gzip:     0.34 kB
dist/assets/rangeControls-D67UEqxU.js                    0.69 kB │ gzip:     0.36 kB
dist/assets/readerCompositionPreview-CMf7fETv.js         0.78 kB │ gzip:     0.44 kB
dist/assets/enumControls-LOpCH7IC.js                     0.98 kB │ gzip:     0.46 kB
dist/assets/colorControls-JueUFFDZ.js                    1.53 kB │ gzip:     0.83 kB
dist/assets/typographyControls-CIZKTuhX.js               1.68 kB │ gzip:     0.87 kB
dist/assets/controlPrimitives-BoOpY3Rw.js                3.15 kB │ gzip:     1.36 kB
dist/assets/showcasePreviewPrimitives-HH5gsQ17.js        5.22 kB │ gzip:     1.77 kB
dist/assets/paint.surface.v1-DDLJ3WQR.js                 6.45 kB │ gzip:     2.64 kB
dist/assets/channelHubPreviewPrimitives-CD7aHV-g.js      8.32 kB │ gzip:     2.51 kB
dist/assets/readerPreviewPrimitives-Bh-8jkDw.js         12.02 kB │ gzip:     3.55 kB
dist/assets/DraftPreviewRoute-CchiCXpq.js               15.30 kB │ gzip:     5.47 kB
dist/assets/DesignStudioRuntime-gTgvvbNn.js            209.21 kB │ gzip:    59.60 kB
dist/assets/vendor-DkatZIjH.js                         893.28 kB │ gzip:   250.68 kB
dist/assets/index-Chu1YyPj.js                        4,430.43 kB │ gzip: 1,204.84 kB

(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 12.00s

> rora-frontend@0.0.0 postbuild
> node scripts/assertPrivateDataPlaneBundle.mjs

Private-data-plane bundle assertion passed: 69 text assets, 8045328 bytes, 0 forbidden findings.
exit=0
end 2026-10-20T14:03:13Z
````

### `W1-deploy`

````text
### W1 2026-10-20T14:03:06Z
$ node vercel-state.mjs W1-vercel-before.json dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W
production still dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W: OK
$ node w1-deploy.mjs
{"at_utc":"2026-10-20T14:03:12.440Z","created":"dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs","url":"rora-opy26iv1b-joshua-nyamoris-projects.vercel.app"}
{"at_utc":"2026-10-20T14:03:12.949Z","id":"dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"INITIALIZING","url":"rora-opy26iv1b-joshua-nyamoris-projects.vercel.app","aliases":["rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","ref":"server/main-batch5-r","target":"production"}
{"at_utc":"2026-10-20T14:03:23.563Z","id":"dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"BUILDING","url":"rora-opy26iv1b-joshua-nyamoris-projects.vercel.app","aliases":["rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","ref":"server/main-batch5-r","target":"production"}
{"at_utc":"2026-10-20T14:04:16.506Z","id":"dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"READY","url":"rora-opy26iv1b-joshua-nyamoris-projects.vercel.app","aliases":["rorasocial.com","app.rorasocial.com","rora-iota.vercel.app","www.rorasocial.com","rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","ref":"server/main-batch5-r","target":"production"}
exit=0
````

### `W1-request.json`

````text
{
  "at_utc": "2026-10-20T14:03:09.191Z",
  "body": {
    "name": "rora",
    "project": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
    "target": "production",
    "gitSource": {
      "type": "github",
      "repoId": 1120928789,
      "ref": "server/main-batch5-r",
      "sha": "1805fe28588588fc8b744c73ba0c0ca0f8d701da"
    }
  },
  "rollback": "dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W"
}
````

### `W1-assets-summary` (node w1-assets.mjs W1-assets.json)

````text
{"at_utc":"2026-10-20T14:04:36.201Z","html":{"https://rorasocial.com":{"status":200,"sha256":"2d8101fe292206ba06744d87db0dc56ba14b3b7b24750164b62d06878fc05add","bytes":1447},"https://app.rorasocial.com":{"status":200,"sha256":"2d8101fe292206ba06744d87db0dc56ba14b3b7b24750164b62d06878fc05add","bytes":1447}},"htmlIdentical":true,"entry":"index-DPjhId0a.js","entrySha256":"0eea5a6a8cc743008c397b41c9032b38162e665432592c0f601094a86c258994","entryBytes":4431175,"assetCount":63,"js":61,"css":2,"notAssets":[],"receiptSha256":"701b16f0b1a2cfeaaadfa49ef731da991b2575b5074aea9ef5dc4a1dbc61c356"}
````

### `W1-vercel-after`

````text
## vercel inspect https://rorasocial.com --scope joshua-nyamoris-projects   2026-10-20T14:04:36Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-opy26iv1b-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [692ms]

  General

    id		dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs
    name	rora
    target	production
    status	● Ready
    url		https://rora-opy26iv1b-joshua-nyamoris-projects.vercel.app
    created	Tue Oct 20 2026 07:03:12 GMT-0700 (Pacific Daylight Time) [1m ago]


## vercel inspect https://app.rorasocial.com --scope joshua-nyamoris-projects   2026-10-20T14:04:38Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "app.rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-opy26iv1b-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [4s]

  General

    id		dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs
    name	rora
    target	production
    status	● Ready
    url		https://rora-opy26iv1b-joshua-nyamoris-projects.vercel.app
    created	Tue Oct 20 2026 07:03:12 GMT-0700 (Pacific Daylight Time) [2m ago]


## vercel-state.mjs (read-only API) 2026-10-20T14:04:42Z
production = dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs: OK
````

### `W1-deployment-gitsource.json` (node vercel-gitsource.mjs dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs)

````text
{
  "checked_at_utc": "2026-10-20T14:04:44.654Z",
  "id": "dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs",
  "projectId": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
  "readyState": "READY",
  "target": "production",
  "url": "rora-opy26iv1b-joshua-nyamoris-projects.vercel.app",
  "createdAt": 1792504992140,
  "ready": 1792505052607,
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
    "sha": "1805fe28588588fc8b744c73ba0c0ca0f8d701da"
  },
  "meta": {
    "githubCommitSha": "1805fe28588588fc8b744c73ba0c0ca0f8d701da",
    "githubCommitRef": "server/main-batch5-r",
    "githubRepo": "rora",
    "githubCommitMessage": "docs(b5-r3): round-3 release proposal for combined R, assembly receipt and read-only verification script\n\nCombined R on 353dd5bf: merges server 703aa118 (iMac #528, complete #527),\niOS 795bfbe4 (#489, #483) and client 5bee7b25 (iMac #535); code tree equals\nthe client's root tree 326878a2. Proposal: P0, D11 (low), D12 (high by\nkind, pre-approved E3), B1 API, W1 website, V; rollback Railway 446995f5,\nVercel dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W. Nothing deployed or applied.\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
  }
}
````

### `W1-after-checks`

````text
### W1 §4 checks (after W1, production dpl_BKe7 = R 1805fe28) 2026-10-20T14:04:53Z expected entry=index-DPjhId0a.js
# UAs: TikTok in-app iPhone = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0
#      TikTok in-app Android = Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 trill_370104 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/37.1.4 ByteLocale/en Region/US BytedanceWebview/d8a21c6 TikTok/37.1.4
#      WhatsApp = WhatsApp/2.23.20.0; Discordbot = Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)
#      iPhone Safari = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1
## rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
  => PASS
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
TikTok in-app Android /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
  => PASS
## app.rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json bytes=816 sha256=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 R-file=ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2 rora_web=1
  => PASS
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 bytes=445 sha256=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 R-file=25eec099270020e50d5de5195ed2accf36aeb5582ff79bbfdad8cd05708f63b2 fp_4B7CF56F=1 fp_2883AC87=1
  => PASS
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
TikTok in-app Android /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
  => PASS
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-DPjhId0a.js
  => PASS
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
  => PASS
### checks failed: 0
````

### `W1-build-compare`

````text
### W1 build compare 2026-10-20T14:05:11Z
marker presence in rora-frontend/src: R3 (round 2b) vs R
  'Accept to make them a member of this Verse.': R3=0 R=1
  'This request is being accepted. Try again to check.': R3=0 R=1
  'Description available to members': R3=0 R=1
$ node w1-build-compare.mjs W1-assets.json rora-frontend/dist/assets <markers>
{"servedCount":63,"localCount":63,"servedNamesStripped":61,"sameNamesHashStripped":true,"onlyServed":[],"onlyLocal":[],"sameFullNames":7}
{"markersInServedAssets":{"Accept to make them a member of this Verse.":["index-DPjhId0a.js"],"This request is being accepted. Try again to check.":["index-DPjhId0a.js"],"Description available to members":["index-DPjhId0a.js"]}}
````

### `S5-d12-runtime`

````text
### D12 runtime-identity call after B1 (proposal §5) 2026-10-20T14:05:34Z
## 1. node d12-runtime-rest.mjs
{"at":"2026-10-20T14:05:35.011Z","call":"service_role (PostgREST): rpc('accept_verse_join_request_v1', {\"p_request_id\":-1,\"p_attempt\":\"probe\",\"p_owner_user_id\":-1,\"p_profiledata\":{}})","status":200,"data":{"outcome":"missing"},"error":null,"result":"PASS"}
exit=0
## 2. psql.sh -run d12-runtime-service-role.sql stop
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
BEGIN
SHOW transaction_read_only;
 transaction_read_only
-----------------------
 on
(1 row)

SET LOCAL ROLE service_role;
SET
SELECT current_user AS role, public.accept_verse_join_request_v1(-1, 'probe', -1, '{}'::jsonb) AS result;
     role     |         result
--------------+------------------------
 service_role | {"outcome": "missing"}
(1 row)

ROLLBACK;
ROLLBACK
exit=0
## 3. psql.sh -run d12-runtime-authenticated.sql
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
BEGIN
SHOW transaction_read_only;
 transaction_read_only
-----------------------
 on
(1 row)

SET LOCAL ROLE authenticated;
SET
SELECT current_user AS role;
     role
---------------
 authenticated
(1 row)

SELECT public.accept_verse_join_request_v1(-1, 'probe', -1, '{}'::jsonb) AS result;
ROLLBACK;
psql:/release/d12-runtime-authenticated.sql:7: ERROR:  42501: permission denied for function accept_verse_join_request_v1
LOCATION:  aclcheck_error, aclchk.c:2843
ROLLBACK
exit=0
````

### `final-state`

````text
### final state 2026-10-20T14:05:38Z
$ node rel.mjs health
{"at":"2026-10-20T14:05:39.307Z","health":{"httpStatus":200,"status":"ok","deployedSha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","version":"1805fe285885","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-20T14:04:00.964Z","lastSucceededAt":"2026-10-20T14:04:01.036Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":4,"successRuns":4}}}
$ node rel.mjs rail
{"at":"2026-10-20T14:05:40.363Z","automaticApiTriggers":0,"api":{"latest":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z"},"active":[{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
$ node rel.mjs dep 446995f5-4a07-4577-b7b9-82fd507d8d3f
{"at":"2026-10-20T14:05:40.718Z","deployment":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"REMOVED","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z","canRollback":true}}
````

### `final-verify`

````text
### final verify 2026-10-20T14:05:40Z ($ psql.sh -ver MAIN_B5R3_verify_readonly.sql)
on
P|inbox_events_valid_event_type present, with the TRACK_B direct_message_received addition|t|
P|verse_join_requests: status CHECK allows pending/approved/declined/cancelled; the pending-unique index exists|t|
P|ensure_self_verse_identity_v1 equals the D12 proof fixture (md5 without CR 35ffe805...)|t|35ffe80564269c96c0a9773e22dccdec
D11|inbox_events_valid_event_type accepts verse_join_accepted and keeps every earlier value|t|
D12|accept_verse_join_request_v1(bigint,text,bigint,jsonb) exists, SECURITY DEFINER, search_path public, pg_temp|t|postgres
D12|EXECUTE: service_role yes; anon, authenticated and PUBLIC no|t|
D12|the body is D12: row lock, the attempt check, the identity call and the done mark|t|
````

### `final-verify-cmp` (node cmpverify.mjs verify-baseline-qAt.txt final-verify D11,D12; also byte-identical to the after-B1 run (cmp))

````text
transaction_read_only=on
MATCH P    ok=t (want t)  inbox_events_valid_event_type present, with the TRACK_B direct_message_received addition  []
MATCH P    ok=t (want t)  verse_join_requests: status CHECK allows pending/approved/declined/cancelled; the pending-unique index exists  []
MATCH P    ok=t (want t)  ensure_self_verse_identity_v1 equals the D12 proof fixture (md5 without CR 35ffe805...)  [35ffe80564269c96c0a9773e22dccdec]
MATCH D11  ok=t (want t)  inbox_events_valid_event_type accepts verse_join_accepted and keeps every earlier value  []
MATCH D12  ok=t (want t)  accept_verse_join_request_v1(bigint,text,bigint,jsonb) exists, SECURITY DEFINER, search_path public, pg_temp  [postgres]
MATCH D12  ok=t (want t)  EXECUTE: service_role yes; anon, authenticated and PUBLIC no  []
MATCH D12  ok=t (want t)  the body is D12: row lock, the attempt check, the identity call and the done mark  []
RESULT: all rows as required
````

### `W1-assets` (served JS/CSS graph after W1, followed from the served bytes; receipt sha256 = sha256 of these lines)

````text
04f62f1f9e223904f6deeba5184b69c1750c2b851f3a64024deb309d8e16c8bf  assets/artistPreview-N3KAitra.js
6bd4a114c4e0e868d412d920b7a72e3a1a5f50f80539a0786a0b8fa88eb088d7  assets/boolean.toggle.v1-CSY0-hui.js
c836a04e8c87aeb2a624214d5998942992848824fdbe86735cac2b5fe0174e87  assets/channelHubPreviewPrimitives-B-NbEk2I.js
d7116e25bc4c14d66b4027a281578f767999d18352100d3959c8bfe53bea003b  assets/channelNodePreview-D70rgsRj.js
73ef2635dc5740d589c3497f1ac79f84683f706d4ac9c98639f7199174c0fe96  assets/color.palette.v1-BfJQMEPI.js
798d6934744a60c8501cf54be35727f5ecb44d86412492ff3ca90b62e1a47db1  assets/color.solid.v1-C4qtMGV0.js
79a0750845012f2d70c3f1bbf09267cfabdee2564689fb466c192e479c7bc095  assets/colorControls-4EgdJIg-.js
cf7f88ca90747ef063c11bd60bf30683ddff1ab3854d22eb96ceff42af8c7e9c  assets/composerPreview-D8bdaSp2.js
c84b3957a9399e0de11dc8c8d587dbb189b6cc7d132616e7756a2d3f7601737e  assets/composerPreview-m8AaHpCj.js
95641bbd994575ee9f650b043d44c4a31b43d1d30080778125bf2680c7924fc1  assets/compositionPreview-CzeIfp2C.js
e22da38a1b75928ab321b3c8b417e4236e290354a46788450dce38d8881b638b  assets/compositionPreview-FheV0B3c.js
3a9d7d959eb02076e94226cffc521844416371ebd7aad4f15f9b34b6d9d783bf  assets/compositionSurfacePreview-DbQwxh4q.js
e3efea25ddda767895b4d8a0023f3387584ac9c51f95e7da288f69a351b7decf  assets/contextPanePreview-Aphl3T65.js
b804b83c98736dbd3ad544286763d525ca66e3dd88696335eb4e48fe80bae81c  assets/controlPrimitives-BqtRnQzk.js
623ade612dce8be71b7a2b8307fd34acec06ec6e90775b3772b83a28cd9c2f21  assets/DesignStudioRuntime-ByLprDx4.js
e90d8a949c9defa6ff5c0683b6ed457c8b573a93d1557df7f2d2411479774c5d  assets/DesignStudioRuntime-s-_s0vOR.css
7ac1b03bee17a8b52e33b5f0b745439dec4e6206cdad513370a543927eb74c0d  assets/domainMastPreview-eArZEcUR.js
03b37b475ea2e834a600051fa65895b9d8e6086e808a818c47fc1023e51ce938  assets/DraftPreviewRoute-Bj0HOV-W.js
f3322a82d57ef5c6b04732b446f0dd28388e1b4002aa06978cfd115aee68d495  assets/enum.segmented.v1-Bf43qLf3.js
afb0af6775944faf61a13e022dc5a01ed46fa0e0df9ef3583fc66002c306ef32  assets/enum.select.v1-BxcPZCbl.js
11eb9d1bc035600aa77587aff9512c0420663117c977dc21a930323ddb335e55  assets/enumControls-CYIsA6JI.js
c9623f83859ab68a36d7e15a80ea01a567cddb2e120317196721c2e9dcd7565c  assets/featuringHeadingPreview-BAR7CrY5.js
5beed8b27a5b196b184e9b96d6ee8476d3be44098103349eda251437ea98363d  assets/floorPreview-BzCPyaF1.js
95612ee15236f5dead8efdd2c0f8391fc1bedf6daa49fa77eda8075cbf12b950  assets/homeRailPreview-Yq1jTnER.js
de5b442dd532d858e62954e6e5160f0067a5ef7fc453536383d4aa6a1f0fccee  assets/index-akyGYR0a.css
0eea5a6a8cc743008c397b41c9032b38162e665432592c0f601094a86c258994  assets/index-DPjhId0a.js
5ab7f8b6b648d446946b333c5e53dc25a0e563d8eaaee97a6b2eaa65c20197f1  assets/inherit.reset.v1-DsxXADiu.js
86eb7cc49084c780b030f2a9553dea585da180ebdb5f8c51d8c0dde881863a9e  assets/length.range.v1-xqOst7Rs.js
22bebd1e5a08a75ecf36a61eaa034b7e94346209e1b1f47888ea07ebae41bed8  assets/number.range.v1-BYfqBZP1.js
c89355da8d4796ee176add38de4e2ed5c296ba52155647a6c60aa43725c1abaf  assets/paint.surface.v1-BztZfsxH.js
c59e480f3209b5f58bee16e966472760f854c4037e6bbdc163fde494c7dff626  assets/profileOverlayPreview-w6y0sx9H.js
4dffe1d8b300d4c5a56803d88213016ffe292ce2112ddcabb9b35927f9c660f2  assets/radius.range.v1-3TSLRfDB.js
7d0c51c9db18f3a4e83f963bba66af661cacaf09cff1671550383e19fc342f53  assets/railSectionsPreview-DTS-1Uf2.js
92b53806c0cca1a0548e425b78a89c1611880b961716ac80607c6e3e58ad2753  assets/rangeControls-Co9VtD11.js
2a06d025b6589eeffef02f6e0a737ae5404d1b46ad9669568cea035b18e05c63  assets/readerCompositionPreview-D6GzsXOu.js
90a7ef59b7876b8cb2aa50fdc5ee3a5a7a4a7c82ce516ea85c64c2632b712270  assets/readerCuratorPreview-CksSTp5S.js
329beef2f1fd8eca4f2fb627994cb51e98ed07957a653b55f38918c61eeaef4d  assets/readerDiscussionPreview-1yE6npu2.js
cbb804bba9cf411e6a44655107bdd6a0528edd9b6d6fde0942f21b7d8a1d63fb  assets/readerFeaturedPreview-BhsN2P44.js
dc8d6a60c0b1ab137172b3e285390a2b760d678817d603bd401bcfc7c1aa93e1  assets/readerIdentityPreview-BEITZMYC.js
b4a9d72b02264fd40498f4e21cd1d3797d5a160ec1a4ebbfd99a8e6984e0ef3e  assets/readerMastPreview-BLUik-HX.js
7e93312d6a434e008d8d52d744dd1175ee1dfafe31d9786bca65634d6ce13055  assets/readerPreviewPrimitives-CKnHC_ND.js
8290cee3f280677077650395432f5a2ba79d95562dfd4ce83e03f160d0833d78  assets/readerShellPreview-9byetMVG.js
1d621f41086f3760a7829bc27f500fa39996d14bc81d9236a873b273c58af1de  assets/readerTopicRailPreview-CFDRwrZP.js
0fc3d264948e8fbd6f0b96ad6c230c79ce2f64d9329f8c1f7dfaf8e099b695d8  assets/readerWorksPreview-C_1WNfpM.js
ab9ecee2fc19fc5456772dcda4757fe593c7f02b1d8bd163d34dbbe7f0bbe6e0  assets/resource.image.v1-b__b_jed.js
dd434f56b15d60f72c52481b7908eec091e97789f8dc6c513f07335ee07b37a9  assets/seriesPreview-B6ga8heK.js
41ade645389ce8c882dc3cf36958d1b9e43e62ac1d14598cd3b7b6d88d778020  assets/shadow.preset.v1-SFfc654x.js
0bbef20d70ea63b477f5c3057258db995a6ff943ce26ebcab8184d5cb87c5464  assets/showcasePreviewPrimitives-DVmBKdJ0.js
e45ee1a5f60503ac0f39b0f602697521a6372c2fec7a3c6eb2d93b2aeea70647  assets/showcaseShellPreview-DWo6XIbU.js
b1c79e51230e2777ca272a11c62ae043177f30e5ec45851d5614634257ff78f6  assets/spacing.range.v1-gBPaFzXF.js
0d93cd6787018720961ba6195de9de5d1a798b9e3941db35ed2246301f95c77e  assets/stagePreview-giFF1k1l.js
14d194169c2fc3c7b9bb481dc6fa3356e9c52e9a40900926c6240297d7adda26  assets/studioMaterialsPreview-BdunEfLk.js
09a8e62af0445dff944c5b0412455799f621590995d4a714144a6674f0d79409  assets/typography.family.v1-8oesK_Tc.js
6e8f500c278cc79a5c44e05f471476c8140041f403172d30d79b3043ce3eaf01  assets/typography.weight.v1-DURISO7I.js
fdc9ef57060568007b77f392044b7bc0ed887fbc5271691ab728d001bb97f262  assets/typographyControls-CIZKTuhX.js
287227b99ef63dbdab1b48955e86b8dd14eae96019a680cc2e601cf81081f7e0  assets/vendor-DkatZIjH.js
d44bb708d9ee37a15ef94ff5a09c29e6483578a5a023cc8c02cb61f77b11c0e3  assets/verseIdentityPreview-BEwifLtT.js
2447bfbf2dc3d2c43e46321ff2c5fa0912d171189423df63dd333ae016ac4c2c  assets/verseShellPreview-BCqwlS6j.js
dfdc16737c849eb2a4752df6d3dc0be00d51872e2b94632e1a94fcde42c90a7b  assets/wallCanvasPreview-CJvMxFKn.js
8c1a1f03ddf885e5c5623a4725493dfe53cd4c874515b8fe601a7514cb6cc389  assets/workDetailStoryPreview-DCxyB0Ct.js
a73b415ccaf4213b4c9ec32c4db73e437ce02e5e0c00278cfb22dfe38575e959  assets/workDiscussionPreview-BWmStA3Z.js
ee603155800543b728dff5c97ef9ff0d35d07ca683a028c8ce5c9e880fa1a533  assets/workPlatePreview-JXQVAYwo.js
afb6e07a7493bcf801ed5df7c61bc4cc530b6e0003b5e5715028ffdb1d89ff89  assets/worksHeadingPreview-Jmut3Hek.js
````

## Scripts

Round 1 tools used unchanged: `rel.mjs` and `vercel-state.mjs`. Round 2's `cmpverify.mjs` was used unchanged. All three are printed below, followed by this round's tools and the two D12 runtime-call SQL files.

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

### `psql.sh` (sha256 `aebe33b1017e13b1fc3cafe3fbda88f55d740136581d55724a46da4edf90c1ee`)

````bash
#!/usr/bin/env bash
# MAIN-B5 round 3 release (owner grant 2026-10-20). Round 2's psql.sh with the round-3 paths; the free-form -roc mode is
# removed (this grant authorizes no SQL beyond D11, D12, the read-only verify script and D12's runtime call).
# Real psql 17 (docker postgres:17) against the production DATABASE_URL from the backend .env; the URL never appears
# in a host process argument or in output.
#   psql.sh -f <file>     -> psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /release/<file>   (D11, D12 only; via step.sh)
#   psql.sh -ver <file>   read-only verify: { BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
#                         SHOW transaction_read_only; <file>; ROLLBACK; } on stdin, psql -qAt (rows as step|check|ok|detail)
#   psql.sh -run <file> [stop]  a self-contained file (D12's runtime-call files, which carry their own READ ONLY
#                         transaction), psql -X -e; ON_ERROR_STOP=1 only with "stop" (the authenticated leg must error)
#   The pooler ignores PGOPTIONS, so read-only is set inside the transaction.
set -u
DIR=/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5-round3/release
NODE=/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node
mode=$1; arg=$2
DATABASE_URL=$("$NODE" -e "const r=require('module').createRequire('/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/package.json');process.stdout.write(r('dotenv').parse(require('fs').readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env')).DATABASE_URL)")
export DATABASE_URL
RO='BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;'
case $mode in
  -ver) { echo "$RO"; echo 'SHOW transaction_read_only;'; cat "$DIR/$arg"; echo; echo 'ROLLBACK;'; } |
          exec docker run --rm -i --network host -e DATABASE_URL postgres:17 sh -c 'exec psql "$DATABASE_URL" -X -q -A -t -v ON_ERROR_STOP=1' ;;
  -f)   exec docker run --rm -i --network host -e DATABASE_URL -v "$DIR":/release:ro postgres:17 \
          sh -c 'exec psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "/release/$0"' "$arg" ;;
  -run) stop=0; [ "${3:-}" = stop ] && stop=1
        exec docker run --rm -i --network host -e DATABASE_URL -e STOP=$stop -v "$DIR":/release:ro postgres:17 \
          sh -c 'exec psql "$DATABASE_URL" -X -e -v ON_ERROR_STOP=$STOP -f "/release/$0"' "$arg" ;;
  *)    echo "usage: -f <file> | -ver <file> | -run <file> [stop]" >&2; exit 2 ;;
esac
````

### `step.sh` (sha256 `ce7d841169ec20b5af108911035579636fe2215817d7d8c8a60236612da775ee`)

````bash
#!/usr/bin/env bash
# MAIN-B5 round 3 (round 2's step.sh with round-3 paths): step.sh <label> <file> <applied-steps>
# sha256-check one release file against the grant's list, apply it once with psql -v ON_ERROR_STOP=1 -f, then run the
# read-only verify and compare it with the pre-release baseline (P rows t; applied steps' rows t; the rest = baseline).
set -u
S=/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad; T=$S/b5-round3/tools; L=$S/b5-round3/logs; REL=$S/b5-round3/release
NODE=/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node
label=$1; file=$2; applied=$3; out=$L/$label.txt
[ -e "$out" ] && { echo "STOP: $label already attempted ($out exists); inspect state first"; exit 5; }
{
echo "### $label apply $(date -u +%FT%TZ)"
echo "\$ sha256sum -c (the grant's line for $file)"
( cd $REL && grep "  $file\$" $L/grant-sha256.txt | sha256sum -c ) || { echo "STOP: sha256 mismatch"; exit 3; }
echo "## psql \"\$DATABASE_URL\" -v ON_ERROR_STOP=1 -f $file   (psql 17 via docker postgres:17)"
$T/psql.sh -f "$file"; rc=$?
echo "## apply exit=$rc at $(date -u +%FT%TZ)"
[ $rc -eq 0 ] || { echo "STOP: apply failed"; exit 4; }
echo "### $label verify $(date -u +%FT%TZ)"
echo "## psql.sh -ver MAIN_B5R3_verify_readonly.sql   (REPEATABLE READ READ ONLY; SHOW transaction_read_only; ...; ROLLBACK)"
$T/psql.sh -ver MAIN_B5R3_verify_readonly.sql > $L/$label-verify.txt 2>&1; echo "verify exit=$?"
cat $L/$label-verify.txt
echo "## compare with the pre-release baseline; applied: $applied"
$NODE $S/b5r2/tools/cmpverify.mjs $REL/verify-baseline-qAt.txt $L/$label-verify.txt "$applied"
} 2>&1 | tee $out
exit ${PIPESTATUS[0]}
````

### `d12-runtime-service-role.sql` (sha256 `5e8fee92a67d34dd414069893fb358fe7aafce82096f510db051fd0caa4cc4bb`)

````sql
-- MAIN-B5 round 3, D12 runtime-identity call (proposal §3 D12), service_role leg: one role-switched service_role session,
-- read only. With p_request_id = -1 the function returns at its first guard, before any lock or write; READ ONLY plus
-- ROLLBACK makes "writes nothing" hold even if it did not.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SHOW transaction_read_only;
SET LOCAL ROLE service_role;
SELECT current_user AS role, public.accept_verse_join_request_v1(-1, 'probe', -1, '{}'::jsonb) AS result;
ROLLBACK;
````

### `d12-runtime-authenticated.sql` (sha256 `0cff74451f9ce2b115ebb0aabdbebd72656c35eb1ec8d7856ccb1a5d798c4439`)

````sql
-- MAIN-B5 round 3, D12 runtime-identity call, authenticated leg: the same call as authenticated must be refused (42501).
\set VERBOSITY verbose
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SHOW transaction_read_only;
SET LOCAL ROLE authenticated;
SELECT current_user AS role;
SELECT public.accept_verse_join_request_v1(-1, 'probe', -1, '{}'::jsonb) AS result;
ROLLBACK;
````

### `d12-runtime-rest.mjs` (sha256 `46eda2750016abcb0cb76010257f558aac5ca2d23fbd1faf3e7a58fb019119dc`)

````js
// MAIN-B5 round 3, D12 runtime-identity call through the backend's own service role: supabase-js with the backend .env
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, i.e. the same client and call shape R uses
// (roraArch/models/verseJoinRequestModel.js: supabase.rpc("accept_verse_join_request_v1", ...)). With p_request_id -1
// the function returns {"outcome":"missing"} at its first guard, before any lock or write. Never prints keys or URLs.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/package.json');
const env = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const { createClient } = require('@supabase/supabase-js');
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const args = { p_request_id: -1, p_attempt: 'probe', p_owner_user_id: -1, p_profiledata: {} };
const r = await db.rpc('accept_verse_join_request_v1', args);
const ok = !r.error && r.data && r.data.outcome === 'missing' && Object.keys(r.data).length === 1;
console.log(JSON.stringify({ at: new Date().toISOString(), call: "service_role (PostgREST): rpc('accept_verse_join_request_v1', " + JSON.stringify(args) + ")",
  status: r.status, data: r.data ?? null, error: r.error ? { code: r.error.code, message: r.error.message } : null, result: ok ? 'PASS' : 'FAIL' }));
process.exitCode = ok ? 0 : 1;
````

### `probe-s5.mjs` (sha256 `95e2cc2d0b93c4f1d48b96362efb714815c0b1c531ccf9de7b248c4ae9a010a1`)

````js
// MAIN-B5 round 3 §5 signed-in reads without a session (proposal §5): R's OWN route handlers, imported from R's checkout
// and called with a request shaped as requireAuth leaves it (req.user = req.session.user = { id }, req.viewerEligibility
// derived from the same `rora` read requireAuth makes). No session is created; middleware (session, rate limit) is not run.
//
// Write guard, installed BEFORE any R module is imported (R's shared/db.js captures globalThis.fetch at import):
//   - every HTTP request is logged (method + path, no query, no headers); anything other than GET/HEAD is refused before
//     it leaves the process, except POST /rest/v1/rpc/<fn> for functions on the allow-list (argv[3]);
//   - postgrest-js insert/upsert/update/delete throw (belt and braces).
// Run `dry` first: no RPC is allowed, so the log names every RPC the paths call; each is checked in R's SQL before it is
// allowed. Prints ids, states, keys and counts; never message content, tokens, cookies or keys.
//   node --env-file=<backend .env> probe-s5.mjs <dry|run> [allowed,rpc,names]
import { createRequire } from 'node:module';
const W = '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic';
const require = createRequire(`${W}/package.json`);
const MODE = process.argv[2] === 'run' ? 'run' : 'dry';
const ALLOW = new Set(MODE === 'run' ? String(process.argv[3] || '').split(',').filter(Boolean) : []);
const at = () => new Date().toISOString();
const http = new Map(), blocked = [];
const supaHost = new URL(process.env.SUPABASE_URL).host;
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
  const method = String(init.method || (typeof input === 'object' && !(input instanceof URL) && input.method) || 'GET').toUpperCase();
  const rpc = url.pathname.startsWith('/rest/v1/rpc/') ? url.pathname.slice('/rest/v1/rpc/'.length) : null;
  const key = `${method} ${url.host === supaHost ? 'supabase' : url.host}${url.pathname}`;
  http.set(key, (http.get(key) || 0) + 1);
  if (!['GET', 'HEAD'].includes(method) && !(method === 'POST' && rpc && ALLOW.has(rpc))) {
    blocked.push(key);
    throw new Error(`PROBE GUARD: refused ${key}`);
  }
  return realFetch(input, init);
};
const pgjs = require('@supabase/postgrest-js');
for (const m of ['insert', 'upsert', 'update', 'delete']) {
  pgjs.PostgrestQueryBuilder.prototype[m] = function () { blocked.push(`${m} ${this.url?.pathname}`); throw new Error(`PROBE GUARD: refused ${m}`); };
}

const { supabase } = await import(`${W}/shared/db.js`);
const guardOnClient = supabase.from('rora') instanceof pgjs.PostgrestQueryBuilder;
const verseService = await import(`${W}/verseArch/verseService.js`);
const verseJoinRequest = await import(`${W}/roraArch/services/verseJoinRequestService.js`);
const verseEngagement = await import(`${W}/roraArch/services/verseEngagementService.js`);
const inbox = await import(`${W}/roraArch/services/inboxService.js`);
const { AGE_STATUS_COLUMNS } = await import(`${W}/roraArch/contracts/ageRepresentation.js`);
const { viewerEligibility } = await import(`${W}/roraArch/contracts/contentEligibility.js`);

async function request(viewer, path, { params = {}, query = {} } = {}) {
  const { data, error } = await supabase.from('rora').select(AGE_STATUS_COLUMNS).eq('id', viewer).maybeSingle();
  if (error || !data) throw new Error(`viewer ${viewer} row unavailable`);
  const user = { id: viewer };
  return { method: 'GET', path, url: path, originalUrl: path, params, query, headers: {}, get: () => undefined, header: () => undefined,
    ip: '127.0.0.1', user, session: { user }, viewerEligibility: viewerEligibility(data) };
}
function response() {
  return { statusCode: 200, headers: {}, locals: {}, headersSent: false, body: undefined,
    status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; this.headersSent = true; return this; },
    send(b) { this.body = b; this.headersSent = true; return this; }, end() { this.headersSent = true; return this; },
    set(k, v) { if (k && typeof k === 'object') for (const [a, b] of Object.entries(k)) this.headers[a.toLowerCase()] = b; else this.headers[String(k).toLowerCase()] = v; return this; },
    setHeader(k, v) { this.headers[String(k).toLowerCase()] = v; }, header(k, v) { return this.set(k, v); },
    get(k) { return this.headers[String(k).toLowerCase()]; }, getHeader(k) { return this.headers[String(k).toLowerCase()]; },
    vary(f) { const v = this.headers.vary ? `${this.headers.vary}, ${f}` : f; this.headers.vary = v; return this; },
    append(k, v) { const c = this.headers[String(k).toLowerCase()]; this.headers[String(k).toLowerCase()] = c ? `${c}, ${v}` : v; return this; },
    type(t) { this.headers['content-type'] = t; return this; },
    on() { return this; }, once() { return this; } };
}
async function call(handler, viewer, path, opts) {
  const req = await request(viewer, path, opts); const res = response();
  await handler(req, res, (e) => { if (e) throw e; });
  return res;
}
const idempotencyPaths = (o) => { const hits = []; const walk = (x, p) => { if (!x || typeof x !== 'object') return; for (const [k, v] of Object.entries(x)) { if (/idempotency/i.test(k)) hits.push(`${p}.${k}`); walk(v, `${p}.${k}`); } }; walk(o, '$'); return hits; };
const results = [];
const report = (o) => { results.push(o); console.log(JSON.stringify({ at: at(), ...o })); };

// 1. GET /verses/preview/anime, account 30 (not a member): the card-only catalog preview
{ const res = await call(verseService.getVersePreview, 30, '/verses/preview/anime', { params: { slug: 'anime' } }); const b = res.body || {};
  const pass = res.statusCode === 200 && b.access === 'catalog' && b.viewer?.joinState === 'in_development' && Number(b.verse?.verse_id) === 3;
  report({ probe: 'GET /verses/preview/anime, viewer 30', handler: 'verseArch/verseService.js getVersePreview', status: res.statusCode, cacheControl: res.headers['cache-control'] ?? null,
    access: b.access ?? null, verse: b.verse ?? null, identity: b.identity ?? null, viewer: b.viewer ?? null, keys: Object.keys(b).sort(), error: b.error ?? null, result: pass ? 'PASS' : 'FAIL' }); }
// 2. GET /rora/main/verses/2/join-request, account 28 (a Tech member)
{ const res = await call(verseJoinRequest.getMyJoinRequest, 28, '/rora/main/verses/2/join-request', { params: { verseId: '2' } }); const b = res.body || {};
  const pass = res.statusCode === 200 && b.joinState === 'member' && b.inDevelopment === true;
  report({ probe: 'GET /rora/main/verses/2/join-request, viewer 28', handler: 'roraArch/services/verseJoinRequestService.js getMyJoinRequest', status: res.statusCode,
    joinState: b.joinState ?? null, inDevelopment: b.inDevelopment ?? null, firstGeneration: b.firstGeneration ?? null, request: b.request === null ? null : (b.request ? Object.keys(b.request).sort() : undefined),
    error: b.error ?? null, result: pass ? 'PASS' : 'FAIL' }); }
// 3. GET /rora/main/verses/engagement?ids=303, designated test account 78: the item carries card identity
{ const res = await call(verseEngagement.getVerseEngagement, 78, '/rora/main/verses/engagement', { query: { ids: '303' } }); const b = res.body || {};
  const item = (b.items || []).find((i) => Number(i.verseId ?? i.verse_id ?? i.id) === 303) || (b.items || [])[0];
  const id = item?.identity;
  const pass = res.statusCode === 200 && !!id && id.name === 'MY LIBLARY';
  report({ probe: 'GET /rora/main/verses/engagement?ids=303, viewer 78', handler: 'roraArch/services/verseEngagementService.js getVerseEngagement', status: res.statusCode,
    items: (b.items || []).length, itemKeys: item ? Object.keys(item).sort() : null, identity: id ? { ...id, description: typeof id.description === 'string' ? `${id.description.length} chars: ${id.description.slice(0, 80)}` : id.description } : null,
    code: b.code ?? null, result: pass ? 'PASS' : 'FAIL' }); }
// 4. GET /rora/main/inbox/v2: Verse events carry verse_identity; no idempotency_key anywhere. Designated test accounts first;
//    the owner's accounts 28 and 30 are read (read only) only if no test account has a Verse event.
{ let verseEventsSeen = 0, allOk = true;
  const viewers = [78, 64, 50];
  for (let i = 0; i < viewers.length; i++) {
    const v = viewers[i];
    const res = await call(inbox.getInboxV2, v, '/rora/main/inbox/v2'); const b = res.body || {};
    const events = Array.isArray(b.events) ? b.events : [];
    const verseEvents = events.filter((e) => 'verse_identity' in e || 'verseIdentity' in e || /^verse_/.test(String(e.event_type ?? e.eventType ?? e.type ?? '')) || e.target_type === 'verse');
    const withIdentity = verseEvents.filter((e) => e.verse_identity || e.verseIdentity);
    verseEventsSeen += verseEvents.length;
    const idem = idempotencyPaths(b);
    report({ probe: `GET /rora/main/inbox/v2, viewer ${v}`, handler: 'roraArch/services/inboxService.js getInboxV2', status: res.statusCode, version: b.version ?? null, events: events.length,
      itemKinds: [...new Set(events.map((e) => e.itemKind))], verseEvents: verseEvents.length,
      verseEventTypes: [...new Set(verseEvents.map((e) => e.event_type ?? e.eventType ?? e.type))], verseEventsWithIdentity: withIdentity.length,
      identityKeys: [...new Set(withIdentity.flatMap((e) => Object.keys(e.verse_identity || e.verseIdentity)))].sort(),
      identities: withIdentity.slice(0, 3).map((e) => e.verse_identity || e.verseIdentity), idempotencyFields: idem.length, idempotencyPaths: idem.slice(0, 5),
      result: res.statusCode === 200 && idem.length === 0 && withIdentity.length === verseEvents.length ? 'PASS' : 'FAIL' });
    if (res.statusCode !== 200) allOk = false;
    // Fall back to the owner's accounts only when every test-account read succeeded and none had a Verse event.
    if (i === viewers.length - 1 && verseEventsSeen === 0 && viewers.length === 3 && allOk) viewers.push(28, 30);
  }
  report({ probe: 'inbox v2 summary', verseEventsSeen, result: verseEventsSeen > 0 ? 'PASS' : 'FAIL (no Verse event in any probed inbox)' });
}
console.log(JSON.stringify({ at: at(), mode: MODE, allowedRpc: [...ALLOW], guardOnSupabaseClient: guardOnClient, http: Object.fromEntries([...http].sort()), blocked,
  result: blocked.length === 0 && results.every((r) => r.result === 'PASS') ? 'ALL PASS, NOTHING REFUSED' : `NOT CLEAN: ${blocked.length} refused, ${results.filter((r) => r.result !== 'PASS').length} probe(s) not PASS` }));
process.exit(0);
````

### `rpc-volatility.sh` (sha256 `3152d5a2784bdf7aaba976d60ad46fc0a0372f7fa6f3ac383634123f6957710f`)

````bash
#!/usr/bin/env bash
# MAIN-B5 round 3 (read-only, no database access): for each RPC name given, print every definition of it in R's
# SQL (and the backend-logic/scripts/*.mjs migration sources) outside docs/ and tests/ (CREATE [OR REPLACE] FUNCTION only; non-rollback files, sorted by path) with its declared volatility.
# A function is allowed in the §5 probe only if every such definition declares STABLE or IMMUTABLE.
cd /tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt
for fn in "$@"; do
  defs=""
  for f in $(git grep -l -i -E "create (or replace )?function (public\.)?\"?$fn\"?\s*\(" -- "*.sql" "backend-logic/scripts/*.mjs" | grep -v rollback | grep -v -E "^docs/|/tests/" | sort); do
    v=$(awk -v fn="$fn" 'BEGIN{IGNORECASE=1} $0 ~ "create (or replace )?function (public\\.)?\"?"fn"\"? *\\(" {p=1; buf=""} p {buf=buf" "$0; if ($0 ~ /\$\$|\$function\$|\$[a-z_]+\$/) {p=0; if (match(toupper(buf), /(STABLE|IMMUTABLE|VOLATILE)/)) print substr(toupper(buf), RSTART, RLENGTH); else print "VOLATILE(default)"}}' "$f" | sort -u | tr '\n' ' ')
    defs="$defs\n    $f: $v"
  done
  printf '%s:%b\n' "$fn" "${defs:-\n    (no definition found)}"
done
````

### `w1-deploy.mjs` (sha256 `953375b001dda3d96534531c26b0b941e6600b5f8c4138a3d5bcad78c529f985`)

````js
// MAIN-B5 round 3 W1 (owner grant 2026-10-20; round 2b w1-deploy.mjs with source, rollback and paths changed): one deliberate production deployment of R's exact rora-frontend source to
// Vercel project rora, Git-sourced and pinned to the commit; Git deploys stay disabled (vercel.json at R, unchanged since R3). Same method
// as docs/reports/codex-c7-website-r7-aesthetic-2026-10-13-evidence/deploy-website.mjs. Never prints the token.
import fs from 'node:fs';
const out = '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5-round3/logs/';
const source = '1805fe28588588fc8b744c73ba0c0ca0f8d701da', ref = 'server/main-batch5-r';
const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rollback = 'dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W';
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

### `w1-checks.sh` (sha256 `ad25e9c093f45ca9b78b8ab23e00c12bd60dfb26ad8803e7456485de34792716`)

````bash
#!/usr/bin/env bash
# MAIN-B5 round 3 W1 §4 checks: read-only curl on both hosts, profile and Verse links only (a crawler fetch of a post
# link bumps that post's share-open counter). Round 2's w1-checks.sh plus the TikTok in-app Android UA, association files
# hashed as raw bytes (curl -o) and compared with R's committed files, and a verdict per check.
#   w1-checks.sh <label> [expected SPA entry, e.g. index-XXXX.js; omit before W1]
set -u
WT=/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt
R3=1805fe28588588fc8b744c73ba0c0ca0f8d701da   # round 3: R (variable name kept from round 2b)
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
    echo "$p: HTTP $code content-type=$ct bytes=$(stat -c %s "$f") sha256=$sha R-file=$want $extra"; rm -f "$f"
    ok=0; [ "$code" = 200 ] && [ "${ct%%;*}" = application/json ] && [ "$sha" = "$want" ] && ok=1; verdict $ok "want 200 application/json (media type; assetlinks carries ; charset=utf-8 as in round 2), bytes equal to R's file"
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

### `w1-assets.mjs` (sha256 `f011f52ae8d0f2eecbe4d7b73adb6b996807a57e841bcaf513fabf9ab5c9db94`)

````js
// MAIN-B5 round 3 W1 served-asset receipt (read-only): the served HTML of both hosts, then its JS/CSS module graph followed
// from the actual served bytes (as in C7 R7's verify-live-assets). Prints per-file sha256 and a receipt sha256.
//   node w1-assets.mjs <out.json>
import fs from 'node:fs';
import crypto from 'node:crypto';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const get = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'Rora-MainB5-Round3-W1-receipt/1' }, redirect: 'manual', signal: AbortSignal.timeout(30000) }); return { status: r.status, type: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) }; };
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

### `vercel-gitsource.mjs` (sha256 `80f999eb9a8b07a264e5903f80a53e120d56d9e911e95fa3435e3637715ce59f`)

````js
// MAIN-B5 round 3: read-only Vercel deployment read of gitSource and meta (never prints the token).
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

### `w1-build-compare.mjs` (sha256 `216fd8ba6a56c3faca8111ecbb8771589551c49e5207b4b4eb2b7dc67ccdea8e`)

````js
// MAIN-B5 round 3 W1 (read-only): compare the served asset graph (W1-assets.json) with R's local build
// (rora-frontend/dist/assets, built at R, never deployed) by chunk name with the content hash stripped, and look for
// R-only client strings in the served bytes.   node w1-build-compare.mjs <W1-assets.json> <dist/assets dir> <marker>...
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
  const r = await fetch(`https://rorasocial.com/assets/${n}`, { headers: { 'user-agent': 'Rora-MainB5-Round3-W1-receipt/1' }, signal: AbortSignal.timeout(30000) });
  const t = await r.text(); for (const m of markers) if (t.includes(m)) hits[m].push(n);
}
console.log(JSON.stringify({ markersInServedAssets: hits }));
````
