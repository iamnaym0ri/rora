# MAIN-B5 round 2 release application for R `52412cee`: APPLIED

**Result.** Every step of [`release-proposal-round2.md`](../release-proposal-round2.md) §3 (on R, sha256 `c713178a…4662d90`, checked before the start) was applied in order on 2026-10-19 between 23:24 and 23:32 UTC. Each step was verified before the next one started. No step failed or was retried, no stop rule triggered, and nothing was rolled back.

| | |
| --- | --- |
| **R** | `52412cee98a93b871658fb7da05a26f795028267` on `server/main-batch5-r` (`combined-source` #450). It stays the deployed commit; this receipt is a later docs commit. |
| **API (Railway)** | `446995f5-4a07-4577-b7b9-82fd507d8d3f`, commit R, `SUCCESS` at 23:27:01Z. It is the only active API deployment. |
| **API replaced** | `8877da0d-2dd6-428f-b567-4c2347cc9d44` (R `28f1646a`), `REMOVED` by 23:27:15Z, `canRollback=true`. It is the API rollback target (§6). |
| **Website (Vercel `rora`)** | `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT`, Git source R on `server/main-batch5-r`, `READY` at 23:28:38Z, aliased to `rorasocial.com`, `app.rorasocial.com` and `www.rorasocial.com`. |
| **Website replaced** | `dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz` (source `28f1646a`), read on both hosts at P0. It is the website rollback target. |
| **`/health` at 23:31Z** | `deployedSha=52412cee…`, `status=ok`; supabase, sessionStore and redis healthy; 13 workers listed, all ok (note 1) |
| **SQL** | D8 23:25:05–07Z, D9 23:25:26–28Z, D10 23:25:33–35Z, all before B1. Each file's sha256 equalled the grant's list before it ran. |
| **Verify** | `MAIN_B5R2_verify_readonly.sql` after D10, after B1 and at the end: every P, D8, D9, D10 and INV row `t` (21/21), `transaction_read_only=on`. |

## Authority and scope

- **Authority:** the owner's written grant of 2026-10-19 ("OWNER GRANT, MAIN-B5 round 2", scoped and one-time), given in an interactive Claude Code session on rora-Server: the owner's direct server session, Claude Opus 5.5. The relay carried no production action; assembly had already run in the relay (#450).
- **Approved bundle (proposal §0, F8):** P0, D8, D9, D10, B1, W1, the §5 probes and V. D8 (low), D9 and D10 (high by kind) are the migrations the owner pre-approved on 19 Oct. All three were applied.
- **Not done, as the grant requires:**
  - no environment variable, secret, worker or service setting changed. The Railway API variables fingerprint was `a5fa9f6777d306e3` at P0, before and after B1, and at the end. Vercel project settings, environment variable count (10), domains and the landing and waitlist production deployments are identical before and after W1;
  - no SQL other than D8, D9, D10, the read-only verify script and read-only catalog reads;
  - no user data deleted or rewritten. D8 created an empty table; D9 and D10 changed function definitions and added one index;
  - `main` was not pushed or merged. B1 and W1 deployed the exact commit R from `server/main-batch5-r`;
  - no other Railway service changed: their active deployments are identical at P0 and at the end;
  - no session was minted; no phone action; no real send, like, comment, report, share, join, bug report or notification. The §4 and §5 checks used profile and Verse links only.

## Tooling

- **SQL:** real `psql` 17 from the cached `postgres:17` Docker image (this host has no `psql`), exactly `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <file>`. The six migration files and the verify script were extracted byte-exact from R (`git show R:<path>`) into a directory mounted read-only, and `sha256sum -c` passed on both those copies and the worktree copies at P0. `DATABASE_URL` comes from `~/projects/rora/backend-logic/.env` and passes through the environment, never on a command line.
- **Read-only runs:** every verify and catalog read ran inside `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY; SHOW transaction_read_only; … ROLLBACK;` on stdin (`psql -qAt`), as the proposal requires; the pooler ignores `PGOPTIONS`. Every run's first line reads `on`.
- **Each step:** `step.sh` checks the file's sha256 against the grant's list, applies the file once, runs the verify script and compares every row with the pre-release baseline (`assembly-r2/verify-readonly-pre-release-r2.txt`) using `cmpverify.mjs`: P and INV rows must read `t` (INV details unchanged); the applied steps' rows must read `t`; the rows of steps not yet applied must equal the baseline exactly.
- **API deploy:** round 1's `rel.mjs`, unchanged (sha256 `8ceef24b…`; it is MAIN-B4's helper with only its require path and user-agent changed). It calls Railway GraphQL `serviceInstanceDeployV2(serviceId, environmentId, commitSha)` on the API service only, with its guards: 0 automatic triggers; the prior deployment is active and can be rolled back; `/health` ok on the prior sha; `SUCCESS` with `meta.commitHash` = R; `/health.deployedSha` = R; the variables fingerprint unchanged (HMAC with a local random key, no values read out); other services unchanged.
- **Website deploy:** round 1's `w1-deploy.mjs` with only source, rollback ID and paths changed: one Vercel `POST /v13/deployments` with `target: production` and `gitSource {github, repoId 1120928789, ref server/main-batch5-r, sha R}`. Guard: production is still `dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz`, the account is the team, the root is `rora-frontend`. Git deploys stay disabled (`git.deploymentEnabled:false` in R's `vercel.json`); no project setting was touched.
- **Runtime-identity reads (D-066):** supabase-js with the backend `.env` `SUPABASE_URL` and service-role key (the client type the API uses), plus one role-switched read-only SQL session each for `service_role`, `authenticated` and `anon`.
- **§5 signed-in reads:** R's own read paths imported from the R checkout and run with the backend's service role (`node --env-file` of the backend `.env`), with designated test accounts as viewers. No session was created.

## Timeline (UTC, 2026-10-19)

| Time | Event |
| --- | --- |
| 23:22:33 | `git fetch`: `server/main-batch5-r` = R. Operator worktree (detached, outside the managed worktree) checked out at R. Relay board read: #450 is the latest message. |
| 23:24:00 | P0: proposal sha256 OK; the seven files OK against the grant's list. |
| 23:24:34 | P0: `/health` `28f1646a…` ok, 14/14 workers ok. Railway: API active `8877da0d` only, 0 triggers, `canRollback=true`; variables fingerprint `a5fa9f6777d306e3`. |
| 23:24:39–42 | P0: `vercel inspect` on `rorasocial.com` and `app.rorasocial.com` both read `dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz` (recorded as the website rollback). |
| 23:24:45 | P0: verify script equals the pre-release baseline row for row (P and INV `t`; D8, D9, D10 `f`). |
| 23:25:05–07 | **D8** applied (`COMMIT`). Verify: D8 rows `t`, P and INV `t`, D9 and D10 at baseline. |
| 23:25:15 | D8 runtime identity: service role 200 with 0 rows; `authenticated` and `anon` refused `42501`. |
| 23:25:26–28 | **D9** applied. Verify: D9 rows `t`, D9 P row `applied`, INV `t`. |
| 23:25:33–35 | **D10** applied. Verify: every row `t`. |
| 23:25:46–49 | **B1** preconditions pass; `serviceInstanceDeployV2` returns `446995f5-4a07-4577-b7b9-82fd507d8d3f`. |
| 23:25:52 | Post-apply definitions recorded (sha256 of `pg_get_functiondef`, read-only). |
| 23:26:27 | W1 before-checks (read-only; website still `dpl_JD58…`): identical to the assembly's `w1-before-r2.txt`. |
| 23:27:01–02 | B1 `SUCCESS` with commitHash R; `/health` R ok; variables and other services unchanged: **PASS**. |
| 23:27:14 | B1 verify: `8877da0d` `REMOVED`; verify script every row `t`. |
| 23:27:25–30 | **W1** guard passes (production still `dpl_JD58…`); deployment `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT` created. |
| 23:28:38 | W1 `READY`, source R, aliased to both hosts. |
| 23:28:46–47 | `vercel inspect` on both hosts reads `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT`. W1 §4 checks on both hosts: all pass. |
| 23:29:22 | Served-asset receipt; §5 HTTP probes. |
| 23:30:55–31:12 | §5 signed-in read paths. |
| 23:31:23 | Final state: `/health` R ok; API active `446995f5` only; verify 21/21 `t`; Vercel production `dpl_E4x9…` on R. |

## Results by step

| Step | Result |
| --- | --- |
| **P0** | Every reading matched: `/health` `28f1646a…`, `status=ok`, workers 14/14 ok; Railway active `8877da0d` with 0 automatic triggers; both hosts on `dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz`; verify baseline identical (21 rows, details included); proposal and all seven SQL hashes OK. |
| **D8** | Applied. Verify: the table exists; columns `verse_id:integer!, comments_members_only:boolean!, anonymous_name:text, anonymous_picture:text, updated_by:bigint, updated_at:timestamptz!`; constraints PK, two CHECKs, FK `verses` cascade, FK `rora` set null; RLS on with 0 policies; ACL `{postgres=arwdDxtm/postgres,service_role=arwd/postgres}`. All D8 rows `t`; P and INV `t`. **D-066:** service role (PostgREST) `select verse_id limit 1` → 200, 0 rows, no error; role-switched `service_role` → 0 rows; `authenticated` → `ERROR 42501 permission denied for table verse_engagement_settings`; `anon` → `42501` as well. |
| **D9** | Applied. Verify: index `main_messages_shared_content_idx` present (btree on `meta->'sharedContent'->>'contentId'` where `meta->>'type'='shared_content'`); helper `media_post_shared_with_v1` SECURITY DEFINER with ACL `{postgres=X/postgres}` (no EXECUTE for anon or authenticated); `authorize_owned_media_v4` calls it. All D9 rows `t`; the D9 P row reads `applied`; INV `t` with unchanged ACLs. |
| **D10** | Applied (it found D8, every anchor once, all three functions patched in one transaction). Verify: all three functions carry `verse_engagement_settings`; every row `t` (21/21). Function lengths: `authorize_owned_media_v4` 15514 → 15947 (D9) → 16548; `media_safety_install_slot_v1` 3964 → 4584; `media_safety_slot_target_check_v1` 3650 → 4106; no carriage return. |
| **B1** | `446995f5-4a07-4577-b7b9-82fd507d8d3f` `SUCCESS`, `meta.commitHash` = R, branch label `main` (Railway's label for the service source; nothing was pushed to `main`). `/health` `deployedSha=52412cee…`, `status=ok`, every listed worker ok. Variables fingerprint unchanged; other services unchanged; 0 automatic triggers. `8877da0d` `REMOVED`, `canRollback=true`. Verify after B1: 21/21 `t`. |
| **W1** | `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT` `READY`, source R, ref `server/main-batch5-r`, target production, on both hosts. All §4 checks pass (below). |
| **§5** | All pass (below). |
| **V** | Pending: the owner's `backend-live`, then the server's `deploy-verified`. |

### W1 §4 checks (both `rorasocial.com` and `app.rorasocial.com`, identical results; no redirects)

| Check | Before W1 (23:26Z) | After W1 (23:28Z) | Required | |
| --- | --- | --- | --- | --- |
| TikTok in-app iPhone UA (`… Mobile/22A3354 musical_ly_47.1.0 … BytedanceWebview/… TikTok/47.1.0`) on `/s/profile/rora` | card (#402 defect) | **SPA** `index.html` (entry `index-BTHx7dfa.js`) | SPA | PASS |
| `WhatsApp/2.23.20.0` on `/s/profile/rora` | card | card, `og:title` "@rora · Rora", `twitter:card` | card | PASS |
| Discordbot on `/s/profile/rora` | card | card, `og:title` "@rora · Rora", `twitter:card` | card | PASS |
| iPhone Safari on `/s/profile/rora` | SPA | SPA | SPA | PASS |
| Discordbot on `/s/profile/rora?rora_web=1` | SPA | SPA (no loop) | SPA | PASS |
| Discordbot on `/s/verse/303` | generic card "Rora", image `favi1.png` | Verse card `og:title` "MY LIBLARY on Rora" (note 3), `og:image` `https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285` | Verse card | PASS |
| That `og:image` | — | `200 image/jpeg`, 1080×1080, `Cache-Control: public, max-age=900`, 90,941 bytes | 200 image/jpeg | PASS |
| `/.well-known/apple-app-site-association` | 200 `application/json`, `rora_web` present, body sha256 `4dc11fc7…` | identical | unchanged | PASS |
| `/.well-known/assetlinks.json` | 200, both fingerprints (`4B:7C:F5:6F…`, `28:83:AC:87…`), body sha256 `564ab15d…` | identical | unchanged | PASS |
| Served HTML and asset graph | entry `index-DIMtlfby.js` (round 1) | HTML identical on both hosts (sha256 `fb848dcb…`, 1,447 bytes); entry `index-BTHx7dfa.js` (sha256 `9094fa09…`); 63 assets (61 JS, 2 CSS), none missing; receipt sha256 `bb0e2aa076a9ef82b463abdba2858c6b319f244a1ad337484489ae835a9b514d` | from R | PASS |

### §5 probes (read-only)

| Probe | Result | |
| --- | --- | --- |
| `/health` | `deployedSha=52412cee…`, `status=ok`, every listed worker ok | PASS |
| Verify script | 21/21 `t` | PASS |
| `GET api.rorasocial.com/s/verse/303`, iPhone Safari | `302` to `https://rorasocial.com/s/verse/303/rora` (the person path, unresolved; note 2) | PASS |
| `GET …/s/verse/303?card=1` | `200 text/html`, the Verse card: `og:title` "MY LIBLARY on Rora", `og:url` `…/s/verse/303/my-liblary`, `og:image` the preview URL, `twitter:card summary_large_image` | PASS |
| `GET …/api/share/preview/verse/303.jpg` | `200 image/jpeg`, `Cache-Control: public, max-age=900`, 90,941 bytes (same bytes as the `?v=` URL) | PASS |
| Verse 303 engagement card, viewer 78 (R's `loadVerseCards` → `verseCardCounts` → `projectCardEngagement`) | visible; `viewer.commentAccess=read_only` (never joined), `canReadComments`, not `canWriteComments`, `canLike`, `canShare`; `stats` likes 0, comments 5, shares 0, members 2; `commentsMembersOnly=false`, `anonymous=false` | PASS |
| `/verses/discover?section=predefined` (R's `fetchDiscoverUserVerses`, the handler's arguments) | 3 Verses: Anime (3), Car (4), Tech (2), all `section=predefined` | PASS |
| Library sections, round-2 order | `predefined, public, invite_only, first_generation`; shelves `predefined, public, invite_only, recipe:channel_hub, recipe:collection_atlas, recipe:discovery_loop, recipe:hearth, recipe:open_hours, recipe:reader, recipe:showcase_wall, first_generation` | PASS |
| Inbox v2 projection (R's `listInboxV2`) for test accounts 78, 64, 50 | 0, 2 and 4 items (events and conversations); **no `idempotency` field at any depth** in any of them | PASS |

## Notes and judgement calls

1. **Workers.** P0 listed 14 workers, all ok. Right after B1 the new instance listed 12 (all ok); `poller` registered by 23:29Z, and `drift` was not yet listed at 23:31Z. Round 1 showed the same pattern (13 under R vs 14 at P0): `drift` registers later in an instance's life. Every reading had `workersAllOk=true`, so I read "workers all ok" as met and did not treat a not-yet-registered worker as a failure. The `deploy-verified` pass can confirm `drift` is listed again.
2. **Person path.** The API's human redirect is `buildHumanRedirect(type, id, slug)`, which puts `buildSlug("")`'s default slug, `rora`, in place of a missing slug without resolving the Verse. So `/s/verse/303` → `https://rorasocial.com/s/verse/303/rora` is the proposal's "`https://rorasocial.com/s/verse/303…` (the person path, without resolving)".
3. **Card title.** "MY LIBLARY" is Verse 303's stored name; the card reproduces it.
4. **D-066 `authenticated` refusal.** Read through one role-switched read-only SQL session (`SET LOCAL ROLE authenticated`), which the proposal allows; no user JWT or session was created. `anon` was checked the same way. The `HINT: Grant the required privileges…` lines are PostgreSQL's standard error hint; nothing was granted.
5. **No sessions this round.** Unlike round 1 (five test-78 sessions), every signed-in read ran R's read path from the R checkout with the service role. The inbox of test account 78 is empty, so the inbox projection was also read for test accounts 64 and 50 to make the `idempotency_key` check meaningful. Only keys, counts and labels were printed.
6. **Before-W1 checks** ran at 23:26:27Z while B1 was still building, so they read the unchanged website and the cards of `28f1646a`. They match the assembly's `w1-before-r2.txt` exactly.
7. **Crawler fetches.** The W1 and §5 checks fetched only profile and Verse links (and the Verse preview image), never a post link, so no share-open counter moved.
8. **Post-apply definitions** (sha256 of `pg_get_functiondef`): `authorize_owned_media_v4` `9135f6e0…`, `media_safety_slot_target_check_v1` `511f2e86…`, `media_safety_install_slot_v1` `6b3545dc…`, `media_post_shared_with_v1` `71d3905a…` (full values in the log). The pre-apply definitions were byte-identical to the proof fixtures (`assembly-r2/live-vs-fixture-r2.txt`), and P0 read the same lengths.

## Rollback position from now (§6)

- **API:** redeploy `8877da0d-2dd6-428f-b567-4c2347cc9d44` (R `28f1646a`, `canRollback=true`) by the same guarded method. `28f1646a` runs correctly on D8, D9 and D10. Never redeploy `79b56524` or `4d2327da`.
- **Website:** `vercel rollback dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz --scope joshua-nyamoris-projects --yes`.
- **D8, D9, D10:** stay after an API rollback. Their rollback files run only if the owner asks, in order D10, D9, D8; D8's rollback deletes the stored settings.

## Next

1. The owner confirms `backend-live` for R `52412cee` on the relay, stating that D8, D9 and D10 were applied (the grant's PowerShell block).
2. The server verifies read-only and publishes `deploy-verified` bound to R.
3. Only then do both phones install R (standing availability, #443). Last come the owner's own checks: shared links tapped inside chat apps, cold and warm, and the admin-portal look.

## Commands and outputs (verbatim logs; trailing whitespace stripped)

### `grant-sha256`

````text
3f0a503c960d5dc5ff9fb1ce7fab91a9f93d46648e990356983596bd669f03ff  MAIN_B5R2_2026-10-19_verse_engagement_settings.sql
67c22fcec5d03cdd20cad4d880005b795daf12cdc4bf81ccc6a77f37ad7990ec  MAIN_B5R2_2026-10-19_verse_engagement_settings.rollback.sql
903772d8b1dba16531b07a7d4eb5c6e49bfdb71b78abf0a20e0c25e432e15ad4  MAIN_B5R2_2026-10-19_dm_shared_post_media.sql
e1e809be476e305f443566856c3bdaba01df2a7376fb156efe3ac01386ea7f85  MAIN_B5R2_2026-10-19_dm_shared_post_media.rollback.sql
b60a16066c019a3afdc4848ac7996e057cfdc34243a51ff8ccb59a1ea5a485ba  MAIN_B5R2_2026-10-19_anonymous_author_picture.sql
70268f60f4fd627f298ffb67a1cd4bbc467cdfd4e62165a423e507d48af6412c  MAIN_B5R2_2026-10-19_anonymous_author_picture.rollback.sql
99c140fe0b1a6d677357be56049a818550fba2d6fdcf91c0e4612a4160e80e88  MAIN_B5R2_verify_readonly.sql
````

### `p0-sha256`

````text
### P0 sha256 2026-10-19T23:24:00Z
$ sha256sum -c proposal-sha256.txt   (in the operator worktree at R)
docs/reports/main-batch5/server/release-proposal-round2.md: OK
$ cd release && sha256sum -c grant-sha256.txt   (files extracted byte-exact with git show R:<path>)
MAIN_B5R2_2026-10-19_verse_engagement_settings.sql: OK
MAIN_B5R2_2026-10-19_verse_engagement_settings.rollback.sql: OK
MAIN_B5R2_2026-10-19_dm_shared_post_media.sql: OK
MAIN_B5R2_2026-10-19_dm_shared_post_media.rollback.sql: OK
MAIN_B5R2_2026-10-19_anonymous_author_picture.sql: OK
MAIN_B5R2_2026-10-19_anonymous_author_picture.rollback.sql: OK
MAIN_B5R2_verify_readonly.sql: OK
--- the worktree copies at R
MAIN_B5R2_2026-10-19_verse_engagement_settings.sql: OK
MAIN_B5R2_2026-10-19_verse_engagement_settings.rollback.sql: OK
MAIN_B5R2_2026-10-19_dm_shared_post_media.sql: OK
MAIN_B5R2_2026-10-19_dm_shared_post_media.rollback.sql: OK
MAIN_B5R2_2026-10-19_anonymous_author_picture.sql: OK
MAIN_B5R2_2026-10-19_anonymous_author_picture.rollback.sql: OK
MAIN_B5R2_verify_readonly.sql: OK
````

### `p0-rail`

````text
### P0 health + Railway 2026-10-19T23:24:34Z
$ node rel.mjs health
{"at":"2026-10-19T23:24:34.603Z","health":{"httpStatus":200,"status":"ok","deployedSha":"28f1646a64f980bfbb9711d3cdc1727168102e94","version":"28f1646a64f9","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","drift":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-19T23:23:48.673Z","lastSucceededAt":"2026-10-19T23:23:48.748Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":852,"successRuns":852}}}
$ node rel.mjs rail
{"at":"2026-10-19T23:24:36.034Z","automaticApiTriggers":0,"api":{"latest":{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"SUCCESS","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z"},"active":[{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"SUCCESS","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
$ node rel.mjs dep 8877da0d-2dd6-428f-b567-4c2347cc9d44
{"at":"2026-10-19T23:24:36.399Z","deployment":{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"SUCCESS","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z","canRollback":true}}
````

### `p0-vercel`

````text
## vercel inspect https://rorasocial.com --scope joshua-nyamoris-projects   2026-10-19T23:24:39Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-1laooqztc-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [651ms]

  General

    id		dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz
    name	rora
    target	production
    status	● Ready
    url		https://rora-1laooqztc-joshua-nyamoris-projects.vercel.app
    created	Sun Oct 18 2026 12:13:48 GMT-0700 (Pacific Daylight Time) [1d ago]

## vercel inspect https://app.rorasocial.com --scope joshua-nyamoris-projects   2026-10-19T23:24:42Z
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "app.rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-1laooqztc-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [785ms]

  General

    id		dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz
    name	rora
    target	production
    status	● Ready
    url		https://rora-1laooqztc-joshua-nyamoris-projects.vercel.app
    created	Sun Oct 18 2026 12:13:48 GMT-0700 (Pacific Daylight Time) [1d ago]

## vercel-state.mjs (read-only API)
production = dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz: OK
{"rora_production":{"id":"dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz","readyState":"READY","source":"28f1646a64f980bfbb9711d3cdc1727168102e94","ref":"server/main-batch5-r","url":"rora-1laooqztc-joshua-nyamoris-projects.vercel.app","target":"production","createdAt":1792350828184},"projects":[{"name":"rora","production":{"id":"dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz","readyState":"READY","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94"},"envVarCount":10,"envKeysUpdatedAt":1788375097174},{"name":"rora-landing-page","production":{"id":"dpl_A8g1sENtyP8cy4mX4J8xj5dHaZX2","readyState":"READY","sha":"77ffc6d8a6a39a852089215617a65ba4b8cba01f"},"envVarCount":0,"envKeysUpdatedAt":0},{"name":"rora-waitlist","production":{"id":"dpl_8kfbzERU3aFdz3uZWK9HM4uy5HfF","readyState":"READY","sha":"77ffc6d8a6a39a852089215617a65ba4b8cba01f"},"envVarCount":0,"envKeysUpdatedAt":0}],"domains":[{"name":"app.rorasocial.com","verified":true,"gitBranch":null,"redirect":null},{"name":"rorasocial.com","verified":true,"gitBranch":null,"redirect":null},{"name":"www.rorasocial.com","verified":true,"gitBranch":null,"redirect":"rorasocial.com"},{"name":"rora-iota.vercel.app","verified":true,"gitBranch":null,"redirect":null}]}
````

### `p0-verify-cmp`

````text
### P0 verify 2026-10-19T23:24:45Z
$ psql.sh -ver MAIN_B5R2_verify_readonly.sql
exit=0
on
D10|authorize_owned_media_v4 carries verse_engagement_settings|f|
D10|media_safety_install_slot_v1 carries verse_engagement_settings|f|
D10|media_safety_slot_target_check_v1 carries verse_engagement_settings|f|
D8|RLS on, no policy|f|absent
D8|columns|f|absent
D8|constraints (pk, two checks, two fks)|f|absent
D8|grants: service_role S/I/U/D; anon and authenticated none|f|absent
D8|table verse_engagement_settings exists|f|absent
D9|authorize_owned_media_v4 calls the helper|f|
D9|helper media_post_shared_with_v1: SECURITY DEFINER; no EXECUTE for anon, authenticated|f|absent
D9|index main_messages_shared_content_idx|f|absent
INV|authorize_owned_media_v4: SECURITY DEFINER, owner postgres, ACL unchanged|t|{postgres=X/postgres,service_role=X/postgres}
INV|media_safety_install_slot_v1: SECURITY DEFINER, owner postgres, ACL unchanged|t|{postgres=X/postgres}
INV|media_safety_slot_target_check_v1: SECURITY DEFINER, owner postgres, ACL unchanged|t|{postgres=X/postgres}
P|D10 anchors in authorize_owned_media_v4|t|anchor hits={1}
P|D10 anchors in media_safety_install_slot_v1|t|anchor hits={1,1}
P|D10 anchors in media_safety_slot_target_check_v1|t|anchor hits={1,1,1,1}
P|D9 anchor in authorize_owned_media_v4|t|anchor hits=1
P|no carriage return in authorize_owned_media_v4|t|15514
P|no carriage return in media_safety_install_slot_v1|t|3964
P|no carriage return in media_safety_slot_target_check_v1|t|3650
$ node cmpverify.mjs verify-readonly-pre-release-r2.txt p0-verify.txt ""
transaction_read_only=on
MATCH D10  ok=f (want baseline f|)  authorize_owned_media_v4 carries verse_engagement_settings  []
MATCH D10  ok=f (want baseline f|)  media_safety_install_slot_v1 carries verse_engagement_settings  []
MATCH D10  ok=f (want baseline f|)  media_safety_slot_target_check_v1 carries verse_engagement_settings  []
MATCH D8   ok=f (want baseline f|absent)  RLS on, no policy  [absent]
MATCH D8   ok=f (want baseline f|absent)  columns  [absent]
MATCH D8   ok=f (want baseline f|absent)  constraints (pk, two checks, two fks)  [absent]
MATCH D8   ok=f (want baseline f|absent)  grants: service_role S/I/U/D; anon and authenticated none  [absent]
MATCH D8   ok=f (want baseline f|absent)  table verse_engagement_settings exists  [absent]
MATCH D9   ok=f (want baseline f|)  authorize_owned_media_v4 calls the helper  []
MATCH D9   ok=f (want baseline f|absent)  helper media_post_shared_with_v1: SECURITY DEFINER; no EXECUTE for anon, authenticated  [absent]
MATCH D9   ok=f (want baseline f|absent)  index main_messages_shared_content_idx  [absent]
MATCH INV  ok=t (want t, detail unchanged)  authorize_owned_media_v4: SECURITY DEFINER, owner postgres, ACL unchanged  [{postgres=X/postgres,service_role=X/postgres}]
MATCH INV  ok=t (want t, detail unchanged)  media_safety_install_slot_v1: SECURITY DEFINER, owner postgres, ACL unchanged  [{postgres=X/postgres}]
MATCH INV  ok=t (want t, detail unchanged)  media_safety_slot_target_check_v1: SECURITY DEFINER, owner postgres, ACL unchanged  [{postgres=X/postgres}]
MATCH P    ok=t (want t)  D10 anchors in authorize_owned_media_v4  [anchor hits={1}]
MATCH P    ok=t (want t)  D10 anchors in media_safety_install_slot_v1  [anchor hits={1,1}]
MATCH P    ok=t (want t)  D10 anchors in media_safety_slot_target_check_v1  [anchor hits={1,1,1,1}]
MATCH P    ok=t (want t)  D9 anchor in authorize_owned_media_v4  [anchor hits=1]
MATCH P    ok=t (want t)  no carriage return in authorize_owned_media_v4  [15514]
MATCH P    ok=t (want t)  no carriage return in media_safety_install_slot_v1  [3964]
MATCH P    ok=t (want t)  no carriage return in media_safety_slot_target_check_v1  [3650]
RESULT: all rows as required
cmp exit=0
````

### `D8`

````text
### D8 apply 2026-10-19T23:25:05Z
## sha256 MAIN_B5R2_2026-10-19_verse_engagement_settings.sql: 3f0a503c960d5dc5ff9fb1ce7fab91a9f93d46648e990356983596bd669f03ff (grant 3f0a503c960d5dc5ff9fb1ce7fab91a9f93d46648e990356983596bd669f03ff)
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f MAIN_B5R2_2026-10-19_verse_engagement_settings.sql   (psql 17 via docker postgres:17)
BEGIN
SET
CREATE TABLE
COMMENT
ALTER TABLE
REVOKE
GRANT
COMMIT
## apply exit=0 at 2026-10-19T23:25:07Z
### D8 verify 2026-10-19T23:25:07Z
## psql.sh -ver MAIN_B5R2_verify_readonly.sql   (REPEATABLE READ READ ONLY; SHOW transaction_read_only; ...; ROLLBACK)
verify exit=0
on
D10|authorize_owned_media_v4 carries verse_engagement_settings|f|
D10|media_safety_install_slot_v1 carries verse_engagement_settings|f|
D10|media_safety_slot_target_check_v1 carries verse_engagement_settings|f|
D8|RLS on, no policy|t|rls=true policies=0
D8|columns|t|verse_id:integer!,comments_members_only:boolean!,anonymous_name:text,anonymous_picture:text,updated_by:bigint,updated_at:timestamp with time zone!
D8|constraints (pk, two checks, two fks)|t|verse_engagement_settings_anonymous_name_check:c,verse_engagement_settings_anonymous_picture_check:c,verse_engagement_settings_pkey:p,verse_engagement_settings_updated_by_fkey:f:rora:n,verse_engagement_settings_verse_id_fkey:f:verses:c
D8|grants: service_role S/I/U/D; anon and authenticated none|t|{postgres=arwdDxtm/postgres,service_role=arwd/postgres}
D8|table verse_engagement_settings exists|t|verse_engagement_settings
D9|authorize_owned_media_v4 calls the helper|f|
D9|helper media_post_shared_with_v1: SECURITY DEFINER; no EXECUTE for anon, authenticated|f|absent
D9|index main_messages_shared_content_idx|f|absent
INV|authorize_owned_media_v4: SECURITY DEFINER, owner postgres, ACL unchanged|t|{postgres=X/postgres,service_role=X/postgres}
INV|media_safety_install_slot_v1: SECURITY DEFINER, owner postgres, ACL unchanged|t|{postgres=X/postgres}
INV|media_safety_slot_target_check_v1: SECURITY DEFINER, owner postgres, ACL unchanged|t|{postgres=X/postgres}
P|D10 anchors in authorize_owned_media_v4|t|anchor hits={1}
P|D10 anchors in media_safety_install_slot_v1|t|anchor hits={1,1}
P|D10 anchors in media_safety_slot_target_check_v1|t|anchor hits={1,1,1,1}
P|D9 anchor in authorize_owned_media_v4|t|anchor hits=1
P|no carriage return in authorize_owned_media_v4|t|15514
P|no carriage return in media_safety_install_slot_v1|t|3964
P|no carriage return in media_safety_slot_target_check_v1|t|3650
## compare with the pre-release baseline; applied: D8
transaction_read_only=on
MATCH D10  ok=f (want baseline f|)  authorize_owned_media_v4 carries verse_engagement_settings  []
MATCH D10  ok=f (want baseline f|)  media_safety_install_slot_v1 carries verse_engagement_settings  []
MATCH D10  ok=f (want baseline f|)  media_safety_slot_target_check_v1 carries verse_engagement_settings  []
MATCH D8   ok=t (want t)  RLS on, no policy  [rls=true policies=0]
MATCH D8   ok=t (want t)  columns  [verse_id:integer!,comments_members_only:boolean!,anonymous_name:text,anonymous_picture:text,updated_by:bigint,updated_at:timestamp with time zone!]
MATCH D8   ok=t (want t)  constraints (pk, two checks, two fks)  [verse_engagement_settings_anonymous_name_check:c,verse_engagement_settings_anonymous_picture_check:c,verse_engagement_settings_pkey:p,verse_engagement_settings_]
MATCH D8   ok=t (want t)  grants: service_role S/I/U/D; anon and authenticated none  [{postgres=arwdDxtm/postgres,service_role=arwd/postgres}]
MATCH D8   ok=t (want t)  table verse_engagement_settings exists  [verse_engagement_settings]
MATCH D9   ok=f (want baseline f|)  authorize_owned_media_v4 calls the helper  []
MATCH D9   ok=f (want baseline f|absent)  helper media_post_shared_with_v1: SECURITY DEFINER; no EXECUTE for anon, authenticated  [absent]
MATCH D9   ok=f (want baseline f|absent)  index main_messages_shared_content_idx  [absent]
MATCH INV  ok=t (want t, detail unchanged)  authorize_owned_media_v4: SECURITY DEFINER, owner postgres, ACL unchanged  [{postgres=X/postgres,service_role=X/postgres}]
MATCH INV  ok=t (want t, detail unchanged)  media_safety_install_slot_v1: SECURITY DEFINER, owner postgres, ACL unchanged  [{postgres=X/postgres}]
MATCH INV  ok=t (want t, detail unchanged)  media_safety_slot_target_check_v1: SECURITY DEFINER, owner postgres, ACL unchanged  [{postgres=X/postgres}]
MATCH P    ok=t (want t)  D10 anchors in authorize_owned_media_v4  [anchor hits={1}]
MATCH P    ok=t (want t)  D10 anchors in media_safety_install_slot_v1  [anchor hits={1,1}]
MATCH P    ok=t (want t)  D10 anchors in media_safety_slot_target_check_v1  [anchor hits={1,1,1,1}]
MATCH P    ok=t (want t)  D9 anchor in authorize_owned_media_v4  [anchor hits=1]
MATCH P    ok=t (want t)  no carriage return in authorize_owned_media_v4  [15514]
MATCH P    ok=t (want t)  no carriage return in media_safety_install_slot_v1  [3964]
MATCH P    ok=t (want t)  no carriage return in media_safety_slot_target_check_v1  [3650]
RESULT: all rows as required
````

### `D8-runtime`

````text
### D8 D-066 runtime identity 2026-10-19T23:25:15Z
## 1. backend service role through PostgREST (supabase-js, service key): select verse_id limit 1
{"at":"2026-10-19T23:25:16.275Z","read":"service_role: from('verse_engagement_settings').select('verse_id').limit(1)","status":200,"rows":0,"error":null}
exit=0
## 2. one role-switched read-only session as service_role
on
service_role|0
exit=0
## 3. one role-switched read-only session as authenticated (expected refused 42501)
on
ERROR:  42501: permission denied for table verse_engagement_settings
HINT:  Grant the required privileges to the current role with: GRANT SELECT ON public.verse_engagement_settings TO authenticated;
LOCATION:  aclcheck_error, aclchk.c:2843
exit=3 (3 = refused by ON_ERROR_STOP)
## 4. same, as anon (expected refused 42501)
on
ERROR:  42501: permission denied for table verse_engagement_settings
HINT:  Grant the required privileges to the current role with: GRANT SELECT ON public.verse_engagement_settings TO anon;
LOCATION:  aclcheck_error, aclchk.c:2843
exit=3 (3 = refused by ON_ERROR_STOP)
````

### `D9`

````text
### D9 apply 2026-10-19T23:25:26Z
## sha256 MAIN_B5R2_2026-10-19_dm_shared_post_media.sql: 903772d8b1dba16531b07a7d4eb5c6e49bfdb71b78abf0a20e0c25e432e15ad4 (grant 903772d8b1dba16531b07a7d4eb5c6e49bfdb71b78abf0a20e0c25e432e15ad4)
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f MAIN_B5R2_2026-10-19_dm_shared_post_media.sql   (psql 17 via docker postgres:17)
BEGIN
SET
CREATE INDEX
CREATE FUNCTION
REVOKE
DO
COMMIT
## apply exit=0 at 2026-10-19T23:25:28Z
### D9 verify 2026-10-19T23:25:28Z
## psql.sh -ver MAIN_B5R2_verify_readonly.sql   (REPEATABLE READ READ ONLY; SHOW transaction_read_only; ...; ROLLBACK)
verify exit=0
on
D10|authorize_owned_media_v4 carries verse_engagement_settings|f|
D10|media_safety_install_slot_v1 carries verse_engagement_settings|f|
D10|media_safety_slot_target_check_v1 carries verse_engagement_settings|f|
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
P|D10 anchors in authorize_owned_media_v4|t|anchor hits={1}
P|D10 anchors in media_safety_install_slot_v1|t|anchor hits={1,1}
P|D10 anchors in media_safety_slot_target_check_v1|t|anchor hits={1,1,1,1}
P|D9 anchor in authorize_owned_media_v4|t|applied
P|no carriage return in authorize_owned_media_v4|t|15947
P|no carriage return in media_safety_install_slot_v1|t|3964
P|no carriage return in media_safety_slot_target_check_v1|t|3650
## compare with the pre-release baseline; applied: D8,D9
transaction_read_only=on
MATCH D10  ok=f (want baseline f|)  authorize_owned_media_v4 carries verse_engagement_settings  []
MATCH D10  ok=f (want baseline f|)  media_safety_install_slot_v1 carries verse_engagement_settings  []
MATCH D10  ok=f (want baseline f|)  media_safety_slot_target_check_v1 carries verse_engagement_settings  []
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
MATCH P    ok=t (want t)  D10 anchors in authorize_owned_media_v4  [anchor hits={1}]
MATCH P    ok=t (want t)  D10 anchors in media_safety_install_slot_v1  [anchor hits={1,1}]
MATCH P    ok=t (want t)  D10 anchors in media_safety_slot_target_check_v1  [anchor hits={1,1,1,1}]
MATCH P    ok=t (want t)  D9 anchor in authorize_owned_media_v4  [applied]
MATCH P    ok=t (want t)  no carriage return in authorize_owned_media_v4  [15947]
MATCH P    ok=t (want t)  no carriage return in media_safety_install_slot_v1  [3964]
MATCH P    ok=t (want t)  no carriage return in media_safety_slot_target_check_v1  [3650]
RESULT: all rows as required
````

### `D10`

````text
### D10 apply 2026-10-19T23:25:33Z
## sha256 MAIN_B5R2_2026-10-19_anonymous_author_picture.sql: b60a16066c019a3afdc4848ac7996e057cfdc34243a51ff8ccb59a1ea5a485ba (grant b60a16066c019a3afdc4848ac7996e057cfdc34243a51ff8ccb59a1ea5a485ba)
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f MAIN_B5R2_2026-10-19_anonymous_author_picture.sql   (psql 17 via docker postgres:17)
BEGIN
SET
DO
COMMIT
## apply exit=0 at 2026-10-19T23:25:35Z
### D10 verify 2026-10-19T23:25:35Z
## psql.sh -ver MAIN_B5R2_verify_readonly.sql   (REPEATABLE READ READ ONLY; SHOW transaction_read_only; ...; ROLLBACK)
verify exit=0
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
## compare with the pre-release baseline; applied: D8,D9,D10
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

### `D10-defs`

````text
### function definitions after D10 (sha256 of pg_get_functiondef, read-only) 2026-10-19T23:25:52Z
on
authorize_owned_media_v4(uuid,bigint)|16548|89e83a5ba6aea0cbef51894c2e01d556|9135f6e04c3598529d66e19e5679a166d1b93742791be33989f474d141d0b2df
media_safety_slot_target_check_v1(text,text,jsonb,bigint)|4106|bcc3b53275dd4b2348bbb5e4c7f4836c|511f2e86053c5746bfe2a8463a3ef764e5a3e0399becdf73ec4eba7bd8fa6d6a
media_safety_install_slot_v1(media_admissions)|4584|1c3accc8f0f3e7e1c887bf2ad38d676b|6b3545dc89e1a06b6e3b20a5b07dde37af9a88c1ae6e5fb3d3338ce24c4333db
media_post_shared_with_v1(bigint,bigint)|994|de6b98ebacf956e2e9de3c908e336986|71d3905afaeb8098eaa27f04b692d18ae730a5adcd67de40e1d2fe8bc1a63e09
````

### `B1-deploy`

````text
### B1 2026-10-19T23:25:46Z
$ node rel.mjs deploy 52412cee98a93b871658fb7da05a26f795028267 8877da0d-2dd6-428f-b567-4c2347cc9d44 28f1646a64f980bfbb9711d3cdc1727168102e94
{"at":"2026-10-19T23:25:48.133Z","step":"preconditions","source":"52412cee98a93b871658fb7da05a26f795028267","prior":{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"SUCCESS","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z","canRollback":true},"varsBefore":"a5fa9f6777d306e3","health":{"status":"ok","deployedSha":"28f1646a64f980bfbb9711d3cdc1727168102e94"}}
{"at":"2026-10-19T23:25:49.417Z","step":"triggered","deploymentId":"446995f5-4a07-4577-b7b9-82fd507d8d3f","source":"52412cee98a93b871658fb7da05a26f795028267"}
{"at":"2026-10-19T23:25:49.564Z","step":"status","deployment":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"INITIALIZING","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z","canRollback":false}}
{"at":"2026-10-19T23:25:59.809Z","step":"status","deployment":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"BUILDING","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z","canRollback":false}}
{"at":"2026-10-19T23:27:01.254Z","step":"status","deployment":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z","canRollback":true}}
{"at":"2026-10-19T23:27:02.205Z","step":"PASS","deploymentId":"446995f5-4a07-4577-b7b9-82fd507d8d3f","deployment":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z","canRollback":true},"health":{"httpStatus":200,"status":"ok","deployedSha":"52412cee98a93b871658fb7da05a26f795028267","version":"52412cee98a9","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-19T23:26:55.568Z","lastSucceededAt":"2026-10-19T23:26:55.634Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1,"successRuns":1}},"varsUnchanged":true,"unrelatedUnchanged":true,"automaticApiTriggers":0}
exit=0
````

### `W1-before-checks`

````text
### W1 §4 checks (before-W1) 2026-10-19T23:26:27Z
# UAs: TikTok in-app iPhone = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0
#      WhatsApp = WhatsApp/2.23.20.0; Discordbot = Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)
#      iPhone Safari = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1
## rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json body_sha256=4dc11fc7d0b5b4b4… rora_web=1
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 body_sha256=564ab15d9bd79ea6… fp_4B7CF56F=1 fp_2883AC87=1
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DIMtlfby.js
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-DIMtlfby.js
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="Rora" twitter:card=1
  og:image=https://rorasocial.com/favi1.png
  image: HTTP 200 content-type=image/png cache-control=public, max-age=0, must-revalidate bytes=46738 size=no-SOF sha256=f55aebd4985d6996…
## app.rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json body_sha256=4dc11fc7d0b5b4b4… rora_web=1
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 body_sha256=564ab15d9bd79ea6… fp_4B7CF56F=1 fp_2883AC87=1
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-DIMtlfby.js
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-DIMtlfby.js
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="Rora" twitter:card=1
  og:image=https://rorasocial.com/favi1.png
  image: HTTP 200 content-type=image/png cache-control=public, max-age=0, must-revalidate bytes=46738 size=no-SOF sha256=f55aebd4985d6996…
````

### `B1-verify`

````text
### B1 verify 2026-10-19T23:27:14Z
$ node rel.mjs health
{"at":"2026-10-19T23:27:14.419Z","health":{"httpStatus":200,"status":"ok","deployedSha":"52412cee98a93b871658fb7da05a26f795028267","version":"52412cee98a9","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-19T23:26:55.568Z","lastSucceededAt":"2026-10-19T23:26:55.634Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1,"successRuns":1}}}
$ node rel.mjs rail
{"at":"2026-10-19T23:27:15.244Z","automaticApiTriggers":0,"api":{"latest":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z"},"active":[{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
$ node rel.mjs dep 8877da0d-2dd6-428f-b567-4c2347cc9d44
{"at":"2026-10-19T23:27:15.599Z","deployment":{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"REMOVED","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z","canRollback":true}}
$ psql.sh -ver MAIN_B5R2_verify_readonly.sql
exit=0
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
RESULT: all rows as required
````

### `W1-deploy`

````text
### W1 2026-10-19T23:27:25Z
$ node vercel-state.mjs W1-vercel-before.json dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz
production still dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz: OK
$ node w1-deploy.mjs
{"at_utc":"2026-10-19T23:27:30.017Z","created":"dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT","url":"rora-5s92vckpj-joshua-nyamoris-projects.vercel.app"}
{"at_utc":"2026-10-19T23:27:34.513Z","id":"dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"BUILDING","url":"rora-5s92vckpj-joshua-nyamoris-projects.vercel.app","aliases":["rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"52412cee98a93b871658fb7da05a26f795028267","ref":"server/main-batch5-r","target":"production"}
{"at_utc":"2026-10-19T23:28:38.601Z","id":"dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"READY","url":"rora-5s92vckpj-joshua-nyamoris-projects.vercel.app","aliases":["rorasocial.com","app.rorasocial.com","rora-iota.vercel.app","www.rorasocial.com","rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"52412cee98a93b871658fb7da05a26f795028267","ref":"server/main-batch5-r","target":"production"}
exit=0
````

### `W1-vercel-after`

````text
## vercel inspect https://rorasocial.com --scope joshua-nyamoris-projects   2026-10-19T23:28:46Z
> Fetched deployment "rora-5s92vckpj-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [762ms]
    id		dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT
    target	production
    status	● Ready
    url		https://rora-5s92vckpj-joshua-nyamoris-projects.vercel.app
## vercel inspect https://app.rorasocial.com --scope joshua-nyamoris-projects   2026-10-19T23:28:47Z
> Fetched deployment "rora-5s92vckpj-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [531ms]
    id		dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT
    target	production
    status	● Ready
    url		https://rora-5s92vckpj-joshua-nyamoris-projects.vercel.app
vercel-state: production = dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT OK
{"rora_production":{"id":"dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT","readyState":"READY","source":"52412cee98a93b871658fb7da05a26f795028267","ref":"server/main-batch5-r","url":"rora-5s92vckpj-joshua-nyamoris-projects.vercel.app","target":"production","createdAt":1792452449820},"others":[{"name":"rora-landing-page","production":"dpl_A8g1sENtyP8cy4mX4J8xj5dHaZX2"},{"name":"rora-waitlist","production":"dpl_8kfbzERU3aFdz3uZWK9HM4uy5HfF"}],"envVarCount":10,"envKeysUpdatedAt":1788375097174,"domains":[{"name":"app.rorasocial.com","verified":true,"gitBranch":null,"redirect":null},{"name":"rorasocial.com","verified":true,"gitBranch":null,"redirect":null},{"name":"www.rorasocial.com","verified":true,"gitBranch":null,"redirect":"rorasocial.com"},{"name":"rora-iota.vercel.app","verified":true,"gitBranch":null,"redirect":null}]}
````

### `W1-after-checks`

````text
### W1 §4 checks (after-W1) 2026-10-19T23:28:50Z
# UAs: TikTok in-app iPhone = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0
#      WhatsApp = WhatsApp/2.23.20.0; Discordbot = Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)
#      iPhone Safari = Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1
## rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json body_sha256=4dc11fc7d0b5b4b4… rora_web=1
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 body_sha256=564ab15d9bd79ea6… fp_4B7CF56F=1 fp_2883AC87=1
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
## app.rorasocial.com
/.well-known/apple-app-site-association: HTTP 200 content-type=application/json body_sha256=4dc11fc7d0b5b4b4… rora_web=1
/.well-known/assetlinks.json: HTTP 200 content-type=application/json; charset=utf-8 body_sha256=564ab15d9bd79ea6… fp_4B7CF56F=1 fp_2883AC87=1
TikTok in-app iPhone /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
WhatsApp /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
Discordbot /s/profile/rora: HTTP 200 redirect= | CARD og:title="@rora · Rora" twitter:card=1
iPhone Safari /s/profile/rora: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
Discordbot /s/profile/rora?rora_web=1: HTTP 200 redirect= | SPA entry=/assets/index-BTHx7dfa.js
Discordbot /s/verse/303: HTTP 200 redirect= | CARD og:title="MY LIBLARY on Rora" twitter:card=1
  og:image=https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285
  image: HTTP 200 content-type=image/jpeg cache-control=public, max-age=900 bytes=90941 size=1080x1080 sha256=cb36146fc5a4216d…
````

### `W1-assets-summary`

````text
{"at_utc":"2026-10-19T23:29:22.027Z","html":{"https://rorasocial.com":{"status":200,"sha256":"fb848dcbc62db594106179bfd7878ec5d2e5182d460c6958dcac9c10494eeb00","bytes":1447},"https://app.rorasocial.com":{"status":200,"sha256":"fb848dcbc62db594106179bfd7878ec5d2e5182d460c6958dcac9c10494eeb00","bytes":1447}},"htmlIdentical":true,"entry":"index-BTHx7dfa.js","entrySha256":"9094fa09193c535ceafd1b2f67a63bdfc25ebaf85e0539fbb2462486c0539db0","entryBytes":4424204,"assetCount":63,"js":61,"css":2,"notAssets":[],"receiptSha256":"bb0e2aa076a9ef82b463abdba2858c6b319f244a1ad337484489ae835a9b514d"}
````

### `S5-http`

````text
### §5 HTTP probes (read-only GETs; profile and Verse links only) 2026-10-19T23:29:22Z
$ node rel.mjs health
{"at":"2026-10-19T23:29:22.526Z","health":{"httpStatus":200,"status":"ok","deployedSha":"52412cee98a93b871658fb7da05a26f795028267","version":"52412cee98a9","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","poller":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-19T23:28:55.518Z","lastSucceededAt":"2026-10-19T23:28:55.590Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":2,"successRuns":2}}}
## GET https://api.rorasocial.com/s/verse/303 as iPhone Safari (no redirect following)
HTTP 302 location=https://rorasocial.com/s/verse/303/rora content-type=text/plain; charset=utf-8
## GET https://api.rorasocial.com/s/verse/303?card=1 as iPhone Safari
HTTP 200 text/html; charset=utf-8
<meta property="og:type" content="website"
<meta property="og:title" content="MY LIBLARY on Rora"
<meta property="og:url" content="https://rorasocial.com/s/verse/303/my-liblary"
<meta property="og:image" content="https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=59b9200eca818285"
<meta name="twitter:card" content="summary_large_image"
## GET https://api.rorasocial.com/api/share/preview/verse/303.jpg
HTTP/2 200
content-type: image/jpeg
content-length: 90941
cache-control: public, max-age=900
etag: W/"1633d-20VXs8UCu//1tSHsk6jzwmf+Mmc"
sha256=cb36146fc5a4216d… bytes=90941
````

### `S5-reads`

````text
{"at":"2026-10-19T23:30:55.681Z","read":"Verse 303 engagement card, viewer 78","visible":true,"keys":["anonymous","author","commentsMembersOnly","isRoraVerse","slug","stats","verseId","viewer"],"commentAccess":"read_only","viewer":{"isOwner":false,"everJoined":false,"activeMember":false,"commentAccess":"read_only","canReadComments":true,"canWriteComments":false,"canLike":true,"canShare":true},"stats":{"likeCount":0,"commentCount":5,"shareCount":0,"memberCount":2,"viewerLiked":false},"author":["displayName","kind","profilePath","profilePicture","tappable","userId","username"],"scalars":{"verseId":303,"slug":"my-liblary","isRoraVerse":false,"commentsMembersOnly":false,"anonymous":false}}
{"at":"2026-10-19T23:30:56.886Z","read":"GET /verses/discover?section=predefined","pageKeys":["catalogVersion","librarySections","libraryShelves","limit","nextOffset","offset","total","verses"],"count":3,"verses":[{"id":3,"name":"Anime Verse","recipe":null,"section":"predefined"},{"id":4,"name":"Car Verse","recipe":null,"section":"predefined"},{"id":2,"name":"Tech Verse","recipe":null,"section":"predefined"}],"librarySections":["predefined","public","invite_only","first_generation"],"libraryShelves":["predefined","public","invite_only","recipe:channel_hub","recipe:collection_atlas","recipe:discovery_loop","recipe:hearth","recipe:open_hours","recipe:reader","recipe:showcase_wall","first_generation"]}
{"at":"2026-10-19T23:30:56.887Z","read":"Library sections (roraArch/contracts/librarySections.js at R)","LIBRARY_SECTIONS":["predefined","public","invite_only","first_generation"],"LIBRARY_SHELVES":["predefined","public","invite_only","recipe:channel_hub","recipe:collection_atlas","recipe:discovery_loop","recipe:hearth","recipe:open_hours","recipe:reader","recipe:showcase_wall","first_generation"]}
{"at":"2026-10-19T23:30:57.109Z","read":"inbox v2 projection, viewer 78","version":2,"events":0,"kinds":[],"eventKeys":[],"counts":{"activity":0,"messages":0,"count":0},"hasMore":false,"idempotencyKeyFields":0,"idempotencyPaths":[]}
{"at":"2026-10-19T23:30:58.642Z","read":"inbox v2 projection, viewer 64","version":2,"events":2,"kinds":["conversation","event"],"eventKeys":["acknowledged","action_payload","activityId","actor_display_name","actor_id","actor_pfp","actor_username","body_preview","bucket","conversation","countLabel","created_at","eventId","event_type","focus_target","group_key","id","identityState","itemKind","message","nav_target","parent_id","parent_type","read_at","resolved_at","resolved_message","senderSummary","source_domain","status","target_id","target_type","unreadCount","user_id"],"counts":{"activity":0,"messages":4,"count":4},"hasMore":false,"idempotencyKeyFields":0,"idempotencyPaths":[]}
{"at":"2026-10-19T23:31:12.033Z","read":"inbox v2 projection, viewer 50","version":2,"events":4,"kinds":["event","conversation"],"eventKeys":["acknowledged","action_payload","activityId","actor_display_name","actor_id","actor_pfp","actor_username","body_preview","bucket","conversation","countLabel","created_at","eventId","event_type","focus_target","group_key","id","identityState","itemKind","message","nav_target","parent_id","parent_type","read_at","resolved_at","resolved_message","senderSummary","source_domain","status","target_id","target_type","unreadCount","user_id"],"counts":{"activity":3,"messages":0,"count":3},"hasMore":false,"idempotencyKeyFields":0,"idempotencyPaths":[]}
````

### `final-state`

````text
### final state 2026-10-19T23:31:23Z
$ node rel.mjs health
{"at":"2026-10-19T23:31:24.130Z","health":{"httpStatus":200,"status":"ok","deployedSha":"52412cee98a93b871658fb7da05a26f795028267","version":"52412cee98a9","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","poller":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-19T23:30:55.563Z","lastSucceededAt":"2026-10-19T23:30:55.644Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":3,"successRuns":3}}}
$ node rel.mjs rail
{"at":"2026-10-19T23:31:25.029Z","automaticApiTriggers":0,"api":{"latest":{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z"},"active":[{"id":"446995f5-4a07-4577-b7b9-82fd507d8d3f","status":"SUCCESS","sha":"52412cee98a93b871658fb7da05a26f795028267","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-19T23:25:49.069Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
$ psql.sh -ver MAIN_B5R2_verify_readonly.sql
exit=0
RESULT: all rows as required
$ node vercel-state.mjs final-vercel.json dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT
production = dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT (source 52412cee98a93b871658fb7da05a26f795028267)
````

### `W1-assets` (served JS/CSS graph, followed from the served bytes; receipt sha256 = sha256 of these lines)

````text
84551cbf2c36df55eef0ede2b7cdc95b15fd97a773326da71d4acd2a9977ed92  assets/artistPreview-KF1dQxoz.js
1a30de52cd234353e7cf9d9c08da3916e7ac3ff2f86d75b35cdfb3e3a9e46702  assets/boolean.toggle.v1-k1gF5fem.js
d8c3e444c3404bf193a1d464499b96fd8369862ea92ad5f425d919e38c91e512  assets/channelHubPreviewPrimitives-CktrhQzQ.js
ac703dcba7f6a7482796a15b7e912fbae9dc0658d9a9e4a46fcd10f209ec0f7c  assets/channelNodePreview-72GrKKqu.js
9acec84f63ae82acdc382cbbdbbb4d4d15d52979718015db71bae6b4863338e6  assets/color.palette.v1-Ba3qiru8.js
bc5407e14feca74cfe920757cff32e86101823c046a64e0a5341f8f48f761958  assets/color.solid.v1-Ddxg26zw.js
7c090aff6a65398cdafde796420484a53a2bd0a08dca7aab1ccd776f8fae4523  assets/colorControls-C0Rwb_op.js
fe5bd618d08e841a84deb9b9fd80a6130662ea91bc3f903b586eb81f47bff589  assets/composerPreview-Bedrn09s.js
33175a3d06b46e23e858d815e7e79076e9ba86831072cdaa7d79653d8c2e4896  assets/composerPreview-DdFCOFE1.js
8af6951790db44ac843dde3aea75a399e2d2272e212e84f44cd1e9d001b5b45c  assets/compositionPreview-B1hlBn8Z.js
08a03c76b620f66be68f5bf328d114760ffa19b462501fb2c027c2ad5f357bd7  assets/compositionPreview-TggsTEa8.js
e1fc5a26780796ca7d5e8b027559ff0b15213f23a02801795e2f3b76d060466e  assets/compositionSurfacePreview-Bj3dPDRJ.js
dd6918c4c3eb4263c10c9023dde06651df88093c4248175d289bf9629a37afde  assets/contextPanePreview-DMT_0XwJ.js
2a54373cdb5cc57d9febcb7ff3ce11a7e45da67ea8ab6077d525d46f4dc76fef  assets/controlPrimitives-DLwOxixW.js
24fbde4c5e396136a8c7ae5bab8d405c4e5b65b3733b983bd10e6769fd3530f2  assets/DesignStudioRuntime-BQ2ZjyC9.js
e90d8a949c9defa6ff5c0683b6ed457c8b573a93d1557df7f2d2411479774c5d  assets/DesignStudioRuntime-s-_s0vOR.css
5eeb5e3fccecda359137302c3f0b428528c6bab170fa46954778870a80203cfa  assets/domainMastPreview-fn7TwqqI.js
63f8a23fe317eefa7e96e75e2f65bd62ec87cf86347734d777b09080d96490d4  assets/DraftPreviewRoute-D_u6RP3Z.js
4853341576cd9d286af811288d601cf875f9b4ecd014b4dc4bb63bf0e626b6b8  assets/enum.segmented.v1-Bv_bBOr2.js
299b491bb0d2f01da8d4edc4578e29b12e49924727438e82a8fa3be29e7d62cf  assets/enum.select.v1-B_HPMrPQ.js
69866e2c1578a908df8e5683a90486d57525f93d5e0c3481a64d63eca17d42ab  assets/enumControls-LP3cYeRp.js
121e54ff84cedfc7d9f71836d1377abe3bb4bac0275634dfa6893635115666f7  assets/featuringHeadingPreview-DQpRhzyS.js
56a620de585665ce570881faf25b0715ebf1cb5acc03cc4edc17763bf7639f25  assets/floorPreview-8LMmJWnH.js
f0b28eeeed263625e3a5b51f749834ca4fec13acef1a94b7b6ca3c06b214d321  assets/homeRailPreview-Bqh_aJxP.js
9094fa09193c535ceafd1b2f67a63bdfc25ebaf85e0539fbb2462486c0539db0  assets/index-BTHx7dfa.js
8fefad35d001c51128ea548bf48b5657e5aeda559cd33fac3a59ffa800317084  assets/index-Di9_1lzr.css
5ab7f8b6b648d446946b333c5e53dc25a0e563d8eaaee97a6b2eaa65c20197f1  assets/inherit.reset.v1-DsxXADiu.js
fce71fba9a99163c0da6e821f85f40d8484bc6b4c5cafa12fa9b5ec78262b10a  assets/length.range.v1-j7urZ1MY.js
ada0837b91a69b7cb8666c4b3c5c03248614401c66051fec364b3d359a609e65  assets/number.range.v1-CH0Z1diZ.js
b84596a4cd96190ce3499acd87ddc9901fdf7bbd1bc1361e1cb787c8dad6e38c  assets/paint.surface.v1-G5qRzgmT.js
ce538ba7984c0b2d99ffb8ea4a23630c365972b0467e86543e91fefd7babf7be  assets/profileOverlayPreview-DI2yacbP.js
525a0931735f00ec30b211df822295c4d8d4ca9c1f5c4d2bae7e05cd32fc23bf  assets/radius.range.v1-Ci-CdcJX.js
619a53f2f0b68e92d9c6da8a83a34455c5db336a281d60bd61cf794d043d41ba  assets/railSectionsPreview-eu-YkwmZ.js
c87ae3b1d8faaf5da1c3ae68cfb5129cc64bf9a4e7be66adbc152332549a6b15  assets/rangeControls-Dz5AmTU2.js
0a2b0fe3e732bbbe8708cf0ee04e8a3d4a5deb7b7ea12195445e07259543f459  assets/readerCompositionPreview-godm1ymK.js
8b7bd6bb3238e962d9eb5e25be371bed6e6b5bfcca83c11cdd43cb7101b40ff2  assets/readerCuratorPreview-BMgNSfYt.js
61eb49e4378719b1581288cc006914fb539bf4a7a9e24b0cecd3228dcb030195  assets/readerDiscussionPreview-BuSnvmwM.js
d7d43cf3d6328f51a75b99d73717b6cda1895350dadb389de0f528e11662e3bd  assets/readerFeaturedPreview-DxnBIKVU.js
be2f00057bd420da250d7a40132cfbb24e9b01f3cc9408b0beb9e7c66047e83e  assets/readerIdentityPreview-BmMrvZi2.js
5c9dd1fff03bd93c18214daa6076c73befd2ff84c1d5581837cda09a3688901a  assets/readerMastPreview-Buwp5AW4.js
5c6d914c2474b4f344d7c760d2dbf68a5fc28b15bd005fe9de45f06c3b9bae88  assets/readerPreviewPrimitives-31Qa5ciD.js
6ee5057175dba8a9e96c23083ca048e1b37ec8164c800a7d7795972b0c022784  assets/readerShellPreview-Cyqr9nfr.js
172415f19194e5f952b4cdc38a7ee24efa1045f13864bd58ae7ce42efcf7146f  assets/readerTopicRailPreview-Dpx3gljj.js
cadab348a8faaa432d3539d8a3de33fe9786a40617a36c6083887d1ea34d3324  assets/readerWorksPreview-CTOa_bIQ.js
790b4bb12ad43871a5faa0093657776cd662c76bd619905d3ba505102ffbaab0  assets/resource.image.v1-DaH-e6eZ.js
5d6ef58381c8d0c4e2dd6d2ac719c36062ef5f7babdb65c3ae1f6eb9a0a0c649  assets/seriesPreview-ER9sTsFq.js
25855361efe2ce5d0c3ded30c159e54a68b1737f2786cfdf7f2d6866b4147f88  assets/shadow.preset.v1-v3gd9thf.js
3ddb49303401e6ca3ff81bdb876b00306be24f5982da665ee97a0836b4c9ce32  assets/showcasePreviewPrimitives-Cu3qh14P.js
30dfcc6fe1a432997f4f3a271f10164764c29df22bf965ba533086c3133f21bc  assets/showcaseShellPreview-DjGQr2iU.js
07873a85bd78194bbb5b20effb56703de213cc39ae1e972a696f1fe752a675e1  assets/spacing.range.v1-DFukmS2f.js
1365ec036e91bf7b2df4d4d7b32b2ead4a30f0566fcd3aab4bfe99ac0b8e218e  assets/stagePreview-BxrNmZtM.js
530a58b6c92ba34ad215aa96bf91c0d28aeec0df33ebd34f05dd0645ac43cecf  assets/studioMaterialsPreview-Cy2ls-rX.js
31decbf36a375545a75687c44552fc6867fd8c32ecd89ec9f26185761d91ebd5  assets/typography.family.v1-CwFr2P6v.js
7dcc71cbc4ccb927dfe28d62c8d16100b94eda16479e9bf9e984285448eff033  assets/typography.weight.v1-BPJxR5YI.js
f71fb4ed4fc775bd7b726884f075d3531914553e8baa8de90975b835a2dac99d  assets/typographyControls-CGvtMF5P.js
5ea68f0f34dada294fc613cf7dd7c467a844a4cc8b33d7bdd6d460ceeae9ae8f  assets/vendor-BQ-s44MH.js
7a440f9cb54cf1c65e78cb9a780a3c0024155ee74ea385b8f4c27246b5b10538  assets/verseIdentityPreview-7edKjbbq.js
5888d5568a9d46e88b8d9ce8475e17ae17f2930d1b078179d2f69f499442def4  assets/verseShellPreview-ChD_5rnl.js
8a274232fcdc8ceecfd8f604f68858b59d485258d517efcfb6f4fbcf91a63450  assets/wallCanvasPreview-BT7p71-g.js
bfe3e28ff8d8da6e586ed49d665bf4569786d3a3f2869beb9197b11f40a76c81  assets/workDetailStoryPreview-BmLp9zkk.js
7de63c4e5fabed835e2ee49e629ef025322a6e0e473cec46397703dfcfc47b23  assets/workDiscussionPreview-CCOygekq.js
d80b15e7c9a167818ec85dd0faa7bdc6502675ffaae91ab2c9495b081dc71c87  assets/workPlatePreview-0G2mUWtw.js
7653e1c7afe32d5b1aa10c2f3d19e20dfba827ffe9c3aec0ecc1c017e1260306  assets/worksHeadingPreview-DGa2j9FD.js
````

## Scripts

Round 1 tools used unchanged: `rel.mjs` (sha256 `8ceef24bc1df8b53b2e3dffa005fa32b2a15bceb7cc08240cea5a536ff445758`) and `vercel-state.mjs` (sha256 `3d0dfc86adc8dbde1107ea13ad00ceb01728101105b275f8c4273edc87c0cae7`); both are printed below. The round-2 tools follow them.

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

### `psql.sh` (sha256 `b0d73c93bd57c58cc3f2251224ed310cc9da28c3095b4857cd9e0e5fe4e2d0ac`)

````bash
#!/usr/bin/env bash
# MAIN-B5 round 2 release (owner grant 2026-10-19). Round 1's psql.sh with the round-2 paths and one verify mode.
# Real psql 17 (docker postgres:17) against the production DATABASE_URL from the backend .env; the URL never appears
# in a host process argument or in output.
#   psql.sh -f <file in the release dir>   -> psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /release/<file>
#   psql.sh -ver <file>   read-only verify: { BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
#                         SHOW transaction_read_only; <file>; ROLLBACK; } on stdin, psql -qAt (rows as step|check|ok|detail)
#   psql.sh -roc "<sql>"  read-only: same wrapper around one statement list, psql -qAt
#   The pooler ignores PGOPTIONS, so read-only is set inside the transaction.
set -u
DIR=/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r2/release
NODE=/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node
DATABASE_URL=$("$NODE" -e "const r=require('module').createRequire('/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/package.json');process.stdout.write(r('dotenv').parse(require('fs').readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env')).DATABASE_URL)")
export DATABASE_URL
mode=$1; arg=$2
RO='BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;'
if [ "$mode" = "-ver" ]; then
  { echo "$RO"; echo 'SHOW transaction_read_only;'; cat "$DIR/$arg"; echo; echo 'ROLLBACK;'; } |
    exec docker run --rm -i --network host -e DATABASE_URL postgres:17 sh -c 'exec psql "$DATABASE_URL" -X -q -A -t -v ON_ERROR_STOP=1'
elif [ "$mode" = "-roc" ]; then
  { echo "$RO"; echo 'SHOW transaction_read_only;'; printf '%s\n' "$arg"; echo 'ROLLBACK;'; } |
    exec docker run --rm -i --network host -e DATABASE_URL postgres:17 sh -c 'exec psql "$DATABASE_URL" -X -q -A -t -v ON_ERROR_STOP=1'
elif [ "$mode" = "-f" ]; then
  exec docker run --rm -i --network host -e DATABASE_URL -v "$DIR":/release:ro postgres:17 \
    sh -c 'exec psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "/release/$0"' "$arg"
else
  echo "usage: -f <file> | -ver <file> | -roc <sql>" >&2; exit 2
fi
````

### `step.sh` (sha256 `b043d2063e878669ec672e8addbb3ef744c1a0f0f93e7057ca800b5d0f493710`)

````bash
#!/usr/bin/env bash
# MAIN-B5 round 2: step.sh <label> <file> <applied-steps>   hash-check one release file against the grant's list, apply
# it once with psql -v ON_ERROR_STOP=1 -f, then run the read-only verify and compare it with the pre-release baseline.
set -u
S=/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad; T=$S/b5r2/tools; L=$S/b5r2/logs; REL=$S/b5r2/release
label=$1; file=$2; applied=$3; out=$L/$label.txt
{
echo "### $label apply $(date -u +%FT%TZ)"
want=$(grep "  $file\$" $L/grant-sha256.txt | cut -d' ' -f1); got=$(sha256sum "$REL/$file" | cut -d' ' -f1)
echo "## sha256 $file: $got (grant $want)"
if [ -z "$want" ] || [ "$want" != "$got" ]; then echo "STOP: sha256 mismatch"; exit 3; fi
echo "## psql \"\$DATABASE_URL\" -v ON_ERROR_STOP=1 -f $file   (psql 17 via docker postgres:17)"
$T/psql.sh -f "$file"; rc=$?
echo "## apply exit=$rc at $(date -u +%FT%TZ)"
[ $rc -eq 0 ] || { echo "STOP: apply failed"; exit 4; }
echo "### $label verify $(date -u +%FT%TZ)"
echo "## psql.sh -ver MAIN_B5R2_verify_readonly.sql   (REPEATABLE READ READ ONLY; SHOW transaction_read_only; ...; ROLLBACK)"
$T/psql.sh -ver MAIN_B5R2_verify_readonly.sql > $L/$label-verify.txt 2>&1; echo "verify exit=$?"
cat $L/$label-verify.txt
echo "## compare with the pre-release baseline; applied: $applied"
node $T/cmpverify.mjs $REL/verify-readonly-pre-release-r2.txt $L/$label-verify.txt "$applied"
} 2>&1 | tee $out
exit ${PIPESTATUS[0]}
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

### `runtime-d8.mjs` (sha256 `5195249578dec2cbc49255fa8a6ad2b5b713dd4413fcc7538d2104d8dd704271`)

````js
// MAIN-B5 round 2 D8, D-066 runtime-identity read through the backend's service role: supabase-js with the backend
// .env SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (the client type the API uses). One read; never prints keys or URLs.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/package.json');
const env = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const { createClient } = require('@supabase/supabase-js');
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const r = await db.from('verse_engagement_settings').select('verse_id').limit(1);
console.log(JSON.stringify({ at: new Date().toISOString(), read: "service_role: from('verse_engagement_settings').select('verse_id').limit(1)", status: r.status,
  rows: Array.isArray(r.data) ? r.data.length : null, error: r.error ? { code: r.error.code, message: r.error.message } : null }));
process.exitCode = r.error || !Array.isArray(r.data) || r.data.length !== 0 ? 1 : 0;
````

### `w1-deploy.mjs` (sha256 `4067eae76ecbe29bb0fedaa1d87a27609e6b8945d923db116dc0c201116ea820`)

````js
// MAIN-B5 round 2 W1 (owner grant 2026-10-19; round 1 w1-deploy.mjs with source, rollback and paths changed): one deliberate production deployment of R's exact rora-frontend source to
// Vercel project rora, Git-sourced and pinned to the commit; Git deploys stay disabled (vercel.json at R). Same method
// as docs/reports/codex-c7-website-r7-aesthetic-2026-10-13-evidence/deploy-website.mjs. Never prints the token.
import fs from 'node:fs';
const out = '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r2/logs/';
const source = '52412cee98a93b871658fb7da05a26f795028267', ref = 'server/main-batch5-r';
const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rollback = 'dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz';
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

### `w1-checks.sh` (sha256 `2efc41490a48d0e4a4f8d2c5c3931ff532139019fee3cd02339c38fdf5c1f635`)

````bash
#!/usr/bin/env bash
# MAIN-B5 round 2 W1 §4 checks: read-only curl on both hosts, profile and Verse links only (a crawler fetch of a post
# link bumps that post's share-open counter). Usage: w1-checks.sh <label>
set -u
SAFARI='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
TIKTOK='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US RevealType/Dialog isDarkMode/0 WKWebView/1 BytedanceWebview/d8a21c6 FalconTag/ TikTok/47.1.0'
WHATSAPP='WhatsApp/2.23.20.0'
DISCORD='Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)'
NODE=/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node
echo "### W1 §4 checks ($1) $(date -u +%FT%TZ)"
echo "# UAs: TikTok in-app iPhone = $TIKTOK"
echo "#      WhatsApp = $WHATSAPP; Discordbot = $DISCORD"
echo "#      iPhone Safari = $SAFARI"
classify() { # body -> SPA | CARD(og:title) | OTHER
  local b=$1; local t; t=$(printf '%s' "$b" | grep -oE '<meta property="og:title" content="[^"]*"' | head -1 | sed 's/.*content=//')
  if printf '%s' "$b" | grep -q 'id="root"'; then echo "SPA entry=$(printf '%s' "$b" | grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -1)"
  elif [ -n "$t" ]; then echo "CARD og:title=$t twitter:card=$(printf '%s' "$b" | grep -c 'twitter:card')"
  else echo "OTHER"; fi; }
for h in rorasocial.com app.rorasocial.com; do
  echo "## $h"
  for p in /.well-known/apple-app-site-association /.well-known/assetlinks.json; do
    hdr=$(curl -sI "https://$h$p" | tr -d '\r'); code=$(echo "$hdr" | head -1 | awk '{print $2}'); ct=$(echo "$hdr" | awk -F': ' 'tolower($1)=="content-type"{print $2}')
    body=$(curl -s "https://$h$p"); sha=$(printf '%s' "$body" | sha256sum | cut -c1-16)
    extra=""; case $p in *apple*) extra="rora_web=$(printf '%s' "$body" | grep -c 'rora_web')";; *assetlinks*) extra="fp_4B7CF56F=$(printf '%s' "$body" | grep -c '4B:7C:F5:6F') fp_2883AC87=$(printf '%s' "$body" | grep -c '28:83:AC:87:42:82:3C:A3:E6:4E:99:75:97:C4:C6:DE:5F:CA:8B:08:05:2B:01:18:07:84:17:44:A2:8B:15:56')";; esac
    echo "$p: HTTP $code content-type=$ct body_sha256=$sha… $extra"
  done
  for spec in "TikTok in-app iPhone|$TIKTOK|/s/profile/rora" "WhatsApp|$WHATSAPP|/s/profile/rora" "Discordbot|$DISCORD|/s/profile/rora" \
              "iPhone Safari|$SAFARI|/s/profile/rora" "Discordbot|$DISCORD|/s/profile/rora?rora_web=1" "Discordbot|$DISCORD|/s/verse/303"; do
    name=${spec%%|*}; rest=${spec#*|}; ua=${rest%%|*}; p=${rest#*|}
    out=$(curl -s -A "$ua" -w '\n%{http_code} %{redirect_url}' "https://$h$p"); last=$(echo "$out" | tail -1); b=$(echo "$out" | sed '$d')
    echo "$name $p: HTTP ${last% *} redirect=${last#* } | $(classify "$b")"
    if [ "$p" = /s/verse/303 ]; then
      img=$(printf '%s' "$b" | grep -oE '<meta property="og:image" content="[^"]*"' | head -1 | sed 's/.*content="//; s/"$//; s/&amp;/\&/g')
      echo "  og:image=$img"
      if [ -n "$img" ]; then
        f=$(mktemp); ih=$(curl -s -D - -o "$f" -A "$DISCORD" "$img" | tr -d '\r')
        echo "  image: HTTP $(echo "$ih" | head -1 | awk '{print $2}') content-type=$(echo "$ih" | awk -F': ' 'tolower($1)=="content-type"{print $2}') cache-control=$(echo "$ih" | awk -F': ' 'tolower($1)=="cache-control"{print $2}') bytes=$(stat -c %s "$f") size=$($NODE -e 'const b=require("fs").readFileSync(process.argv[1]);let i=2;while(i<b.length){if(b[i]!==0xFF){i++;continue}const m=b[i+1];if(m>=0xC0&&m<=0xCF&&m!==0xC4&&m!==0xC8&&m!==0xCC){console.log(b.readUInt16BE(i+7)+"x"+b.readUInt16BE(i+5));process.exit(0)}i+=2+b.readUInt16BE(i+2)}console.log("no-SOF")' "$f") sha256=$(sha256sum "$f" | cut -c1-16)…"
        rm -f "$f"
      fi
    fi
  done
done
````

### `w1-assets.mjs` (sha256 `0d861ba07b0eae6c841825b3c2cb1f37d437af562b0138ae773f0159317e9f01`)

````js
// MAIN-B5 (round 2) W1 served-asset receipt (read-only): the served HTML of both hosts, then its JS/CSS module graph followed
// from the actual served bytes (as in C7 R7's verify-live-assets). Prints per-file sha256 and a receipt sha256.
//   node w1-assets.mjs <out.json>
import fs from 'node:fs';
import crypto from 'node:crypto';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const get = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'Rora-MainB5R2-W1-receipt/1' }, redirect: 'manual', signal: AbortSignal.timeout(30000) }); return { status: r.status, type: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) }; };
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

### `probe-s5-reads.mjs` (sha256 `465ae11a16eb5aaf192d85e7b0a0cc247d83c806dbf488e42a3cbc48a730d7dc`)

````js
// MAIN-B5 round 2 §5 signed-in reads without a session: R's own read paths, run from R's checkout with the backend's
// service role, for designated test account 78 as viewer (inbox: test accounts 78, 64, 50). Reads only (selects and two STABLE RPCs); prints ids,
// counts, keys and labels, never message or comment content, cookies or keys.
// node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env probe-s5-reads.mjs
const W = '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic';
const VIEWER = 78;
const at = () => new Date().toISOString();
const { loadVerseCards, verseCardCounts, projectCardEngagement } = await import(`${W}/roraArch/services/verseEngagementService.js`);
const verseModel = await import(`${W}/verseArch/verseModel.js`);
const { LIBRARY_SECTIONS, LIBRARY_SHELVES } = await import(`${W}/roraArch/contracts/librarySections.js`);
const { listInboxV2 } = await import(`${W}/roraArch/services/inboxConversationService.js`);
// 1. Verse 303 engagement card (GET /rora/main/verses/engagement?ids=303 path: loadVerseCards -> verseCardCounts -> projectCardEngagement)
{ const cards = await loadVerseCards([303], VIEWER); const counts = await verseCardCounts(cards, VIEWER);
  const item = cards.has(303) ? projectCardEngagement(cards.get(303), counts.get(303)) : null;
  const scalars = item && Object.fromEntries(Object.entries(item).filter(([, v]) => v === null || typeof v !== 'object'));
  console.log(JSON.stringify({ at: at(), read: 'Verse 303 engagement card, viewer 78', visible: !!item, keys: item ? Object.keys(item).sort() : null,
    commentAccess: item?.viewer?.commentAccess ?? null, viewer: item?.viewer ?? null, stats: item?.stats ?? null, author: item?.author ? Object.keys(item.author).sort() : null, scalars })); }
// 2. GET /verses/discover?section=predefined (discoverVerses -> verseModel.fetchDiscoverUserVerses, same arguments)
{ const page = await verseModel.fetchDiscoverUserVerses({ query: '', templateKey: null, limit: 30, recipeKey: null, section: 'predefined', offset: 0, returnPage: true });
  const items = page.verses || page.items || [];
  console.log(JSON.stringify({ at: at(), read: 'GET /verses/discover?section=predefined', pageKeys: Object.keys(page).sort(), count: items.length,
    verses: items.map((v) => ({ id: v.verse_id ?? v.id, name: v.name ?? v.title ?? v.builder_config?.name ?? null, recipe: v.recipe_key ?? null, section: v.library_section ?? null })),
    librarySections: page.librarySections ?? null, libraryShelves: (page.libraryShelves || []).map((s) => s.key ?? s) })); }
// 3. Library sections, round-2 order (contract)
console.log(JSON.stringify({ at: at(), read: 'Library sections (roraArch/contracts/librarySections.js at R)', LIBRARY_SECTIONS, LIBRARY_SHELVES: LIBRARY_SHELVES.map((s) => s.key ?? s) }));
// 4. inbox v2 projection (GET /rora/main/inbox/v2 path: listInboxV2) for the designated test accounts 78, 64 and 50
for (const account of [78, 64, 50]) { const r = await listInboxV2(account, {});
  const hits = []; const walk = (o, p) => { if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) { if (/idempotency/i.test(k)) hits.push(`${p}.${k}`); walk(v, `${p}.${k}`); } };
  walk(r.events, 'events');
  console.log(JSON.stringify({ at: at(), read: `inbox v2 projection, viewer ${account}`, version: r.version, events: r.events.length, kinds: [...new Set(r.events.map((e) => e.itemKind))],
    eventKeys: [...new Set(r.events.flatMap((e) => Object.keys(e)))].sort(), counts: r.counts, hasMore: r.hasMore, idempotencyKeyFields: hits.length, idempotencyPaths: hits.slice(0, 5) })); }
process.exit(0);
````
