# MAIN-B5 release application for R `28f1646a`: APPLIED

**Result.** Every step of [`release-proposal.md`](../release-proposal.md) §3 (on R) was applied in order on 2026-10-18 between 19:00 and 19:15 UTC. Each step was verified before the next one started. No step failed or was retried, and nothing was rolled back.

| | |
| --- | --- |
| **R** | `28f1646a64f980bfbb9711d3cdc1727168102e94` on `server/main-batch5-r` (combined-source #388). It stays the deployed commit; this receipt is a later docs commit. |
| **API (Railway)** | `8877da0d-2dd6-428f-b567-4c2347cc9d44`, commit R, `SUCCESS`. It is the only active API deployment. |
| **API replaced** | `19ff295a-51cc-42d3-bd3e-dcb0db29c360` (R2 `4bc50183`), `REMOVED` by 19:05:17Z. It is the API rollback target (§6). |
| **Website (Vercel `rora`)** | `dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz`, Git source R on `server/main-batch5-r`, `READY` at 19:14:31Z, aliased to `rorasocial.com`, `app.rorasocial.com` and `www.rorasocial.com`. |
| **Website replaced** | `dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t` (source `deddcfb9`), recorded at P0. It is the website rollback target. |
| **`/health` at 19:15Z** | `deployedSha=28f1646a…`, `status=ok`; supabase, sessionStore and redis healthy; 13/13 workers ok |
| **SQL** | D1 19:01:39–41Z, D2 19:01:52–55Z, D3 19:02:38–40Z, D5 19:02:50–52Z, D6 19:03:02–05Z, D7 19:03:23–25Z, then D4 19:06:17–21Z after B1. Each file's sha256 equalled the reviewed list (#374) before it ran. |
| **Verify** | `MAIN_B5_verify_readonly.sql` after the last step: every D1–D7 row `t`, invariants `t` (16/16 rows as expected). |

## Authority and scope

- **Authority:** the owner's written grant of 2026-10-18 (MAIN-B5, scoped and one-time), given in an interactive Claude Code session on rora-Server: the owner's direct server session, Claude Opus 5.5. That session ran Phase 1 (finishing R) and Phase 2 (this release). The relay carried no production action.
- **Approved bundle:** routine P0, D1, D2, D3, D7, B1, W1 and the §5 probes; sensitive, approved earlier on 2026-10-18: **D4** (Aesthetic public, plus auto-join), **D5** (dormant Deactivate, no purge timer) and **D6** (CSAM option A preservation). All three were applied.
- **Not done, as the grant requires:**
  - no environment variable, secret, worker or service setting changed. The Railway API variables fingerprint was `a5fa9f6777d306e3` at P0, before and after B1, and at the end. Vercel project settings, environment variable count and domains are identical before and after W1;
  - no SQL other than D1–D7 and the read-only verify script and reads;
  - no user data deleted or rewritten beyond D4's one guarded row (`verses.verse_id = 1`, `invite_only` → `public`);
  - `main` was not pushed or merged. B1 and W1 deployed the exact commit R from `server/main-batch5-r`;
  - no other Railway service changed: their active deployments are identical at P0 and at the end. The Vercel landing and waitlist production deployments are unchanged;
  - no phone action; no real send, like, report, share, join, comment or bug report.

## Tooling

- **SQL:** real `psql` 17 from the cached `postgres:17` Docker image (this host has no `psql`), exactly `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <file>`. The 15 files were extracted byte-exact from R (`git show R:backend-logic/scripts/sql/<file>`) into a directory mounted read-only. `DATABASE_URL` comes from `~/projects/rora/backend-logic/.env` and passes through the environment, never on a command line. See `psql.sh` in the appendix.
- **Read-only runs:** every preflight, verify and data read was wrapped as `BEGIN TRANSACTION READ ONLY; … ROLLBACK;` on stdin, because the pooler ignores `PGOPTIONS` (the verify script's own header says so). This differs from MAIN-B4's `RO=1`.
- **Each step:** `step.sh` checks the file's sha256 against the reviewed list, applies the file once, runs the verify script, and compares every row with the pre-release baseline (`evidence/verify-readonly-pre-release.txt`). The steps already applied must read `t`; every other row, including the invariants and the D3 duplicate preflight, must equal the baseline.
- **API deploy:** MAIN-B4's `rel.mjs`, byte-identical (sha256 `56ce732c…` as recorded in `release-application-2ccb0ec0.md`) apart from its require path and user-agent. It calls Railway GraphQL `serviceInstanceDeployV2(serviceId, environmentId, commitSha)` on the API service only, with B4's guards: 0 automatic triggers; the prior deployment is active and can be rolled back; `/health` ok on the prior sha; `SUCCESS` with `meta.commitHash` = R; `/health.deployedSha` = R; the variables fingerprint unchanged (HMAC with a local random key, no values read out); other services unchanged.
- **Website deploy:** one Vercel `POST /v13/deployments` with `target: production` and `gitSource {github, repoId 1120928789, ref server/main-batch5-r, sha R}`. This is the method of the C7 R7 website release (`codex-c7-website-r7-aesthetic-2026-10-13-evidence/deploy-website.mjs`). Guard: production is still the P0 deployment, the account is the team, and the root is `rora-frontend`. Git deploys stay disabled (`git.deploymentEnabled:false` in R's `vercel.json`); no project setting was touched.
- **Runtime-identity reads (D-066):** supabase-js with the backend `.env` `SUPABASE_URL` and service-role key, the client type the API itself uses.
- **API probes:** designated test account 78 (`testing`), as in MAIN-B4's probe139: a session minted with `scripts/intelligence/e2eSession.mjs` (5-minute TTL, left to expire and not dropped, to avoid any deletion outside the grant), then GET requests only.

## Timeline (UTC, 2026-10-18)

| Time | Event |
| --- | --- |
| 18:48–18:53 | Phase 1: A1 portal build (`3123dbcf`), client build check, tree re-verification, B5 Vitest 44 files / 944 tests, node:test, legal check |
| 18:56:52 | R `28f1646a` committed (proposal and assembly evidence); pushed to `server/main-batch5-r` (fast-forward from `8dacbb31`) |
| 18:58:07 | combined-source #388 posted (android, imac); it states nothing was deployed or applied yet |
| 19:00:00–02 | P0: `/health` `4bc50183` ok, 14/14 workers; Railway active `19ff295a`, 0 triggers, fingerprint `a5fa9f67…` |
| 19:00:11 | P0: verify script = baseline, 16/16 rows |
| 19:00:45 | P0: no open transaction older than 30 s, no lock on the five touched tables |
| ~19:00:50 | P0: Vercel production `dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t` on both hosts (recorded for rollback) |
| 19:01:39–41 | D1 applied (two transactions); verified 19:01:41 |
| 19:01:52–55 | D2 applied; verified; D-066 service-role read of `client_operation_id` at 19:02:32: 200 |
| 19:02:38–40 | D3 applied; verified |
| 19:02:50–52 | D5 applied; verified |
| 19:03:02–05 | D6 applied (drift guard passed); verified; D-066 reads at 19:03:14: status function 200 with 0 rows, table read refused `42501` |
| 19:03:23–25 | D7 applied; verified |
| 19:03:41 | `/health` still ok on R2 after the six migrations |
| 19:03:55 | B1 triggered: `8877da0d…` |
| 19:04:57–58 | B1 `SUCCESS`, `/health deployedSha=28f1646a…`, guards PASS |
| 19:05:17 | `19ff295a` `REMOVED`; `8877da0d` the only active API deployment |
| 19:05:54 | 13/13 workers ok on R (first `essential.action_receipts` run at 19:05:47 succeeded) |
| 19:06:17–21 | D4 applied (`Aesthetic set public (1 row)`); verified |
| 19:06:46–49 | D4 API check: `section=public` lists `aesthetics` public/public; `section=predefined` lists anime, car, tech |
| 19:07–19:12 | §5 probes (all read-only), including the ETag diagnosis below |
| 19:13:12 | W1 before-checks (live state matched the proposal's "Live before W1") |
| 19:13:48 | W1 created: `dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz` |
| 19:14:31 | W1 `READY`, aliased to both hosts |
| 19:14:51–19:15:05 | W1 §4 checks on both hosts PASS; served-asset receipt |
| ~19:15:30 | Final state: verify all `t`, `/health` R ok, Railway and Vercel unchanged apart from R |

## Results by step

| Step | Result |
| --- | --- |
| **P0** | PASS. Every read matched (above). |
| **D1** `1faafbf9…` | applied; D1 row `t`; invariants `t` |
| **D2** `d5adcf98…` | applied; four D2 rows `t`; invariants `t`. D-066: `from('profile_verse_comments').select('client_operation_id').limit(1)` as service role → 200, 1 row, no error |
| **D3** `c88b2011…` | applied; D3 index row `t`, duplicate preflight still `t`; invariants `t` |
| **D5** `b0484d6c…` (sensitive, owner-approved) | applied; D5 row `t`; invariants `t` |
| **D6** `b014c411…9738` (sensitive, owner-approved) | applied; three D6 rows `t`; invariants `t`. D-066: `rpc('child_safety_preservation_status_v1', {p_cases: []})` → 200, 0 rows; `from('child_safety_preservations').select('*')` → refused `42501` (permission denied), as intended |
| **D7** `f011144a…` | applied; D7 row `t`; invariants `t` |
| **B1** | PASS: `8877da0d…` `SUCCESS` from R; `/health deployedSha=R`, `status=ok`, workers all ok; previous deployment `REMOVED`; fingerprint and other services unchanged; 0 triggers |
| **D4** `c41e0244…` (sensitive, owner-approved) | applied after B1, 1 row; D4 row `t`; invariants `t` (Tech, Anime, Car still invite-only). `GET /verses/discover?section=public` lists `aesthetics` (verse 1) with `join_mode: "public"`, `library_section: "public"`; `?section=predefined` lists `anime`, `car`, `tech` |
| **W1** | PASS on both hosts (§4 below) |
| **§5** | PASS (below) |

### W1 §4 checks (both `rorasocial.com` and `app.rorasocial.com`; no redirects)

| Check | Before W1 | After W1 |
| --- | --- | --- |
| `apple-app-site-association` | 200 `application/json`, no `rora_web` | **200 `application/json`, contains `rora_web`** |
| `assetlinks.json` | 200 `application/json; charset=utf-8`, `4B:7C:F5:6F…` only | **200 `application/json; charset=utf-8`, both `4B:7C:F5:6F…` and `28:83:AC:87:…:15:56`** |
| Discordbot `/s/profile/rora` | SPA, no `og:title` | **`og:title` and `twitter:card`** (crawler rewrite to the API card) |
| iPhone Safari `/s/profile/rora` | SPA | **SPA `index.html`** |
| Discordbot `/s/profile/rora?rora_web=1` | SPA | **SPA**, so no loop |
| Served HTML and graph | entry `index-UO564uYs.js` | HTML sha256 `b55b3bc04865864e7c38b208d5a61cd193576279be01ea3b0500bb36de5009c6`, identical on both hosts; entry `assets/index-DIMtlfby.js` (4,391,801 bytes, sha256 `9496269ee454cd6bd88c6176ac2a207bd1fca55c0df441e73432413564fab1c6`); 63 assets (61 JS, 2 CSS) followed from the served bytes; **asset receipt sha256 `ec5783daf621e92345b5130cfd6f0bc13df08eb30e83407c04a56837645bbf6b`** |

Source identity is Vercel's deployment metadata (`gitSource.sha` = R, `ref` = `server/main-batch5-r`). Artifact identity is the served receipt above. Vercel built R with its own production build context, so its hashes differ from the local Phase 1 check build (`index-BmBAx-OY.js`). Neither is relabelled as the other, as in C7 R7. Vercel's build ran the same `npm run build`, whose postbuild private-data-plane assertion fails the build on any forbidden finding.

### §5 probes (read-only)

| Probe | Result |
| --- | --- |
| `/health` | `deployedSha=28f1646a…`, `status=ok`, 13/13 workers ok |
| `GET /rora/main/moderation/report-reasons` | 200; **10 reasons** in this order: spam, targeted_harassment, hate_speech, violent_content, adult_policy_violation, csam, self_harm, copyright, misinformation, other; only Other has `detailsRequired: true` |
| Admin portal `GET /reports?groupBy=reason` | Run as **R's own read path** (the handler's `listReports` ×2, `countReportsByReason`, `describeReportContexts`, `describeChildSafetyReports`) from R's checkout with the service role, because this session holds no privileged portal session and did not create one. `reasonCounts` covers the 14 ordinary codes, including `hate_speech` and `violent_content`, and excludes the 5 child-safety codes; every row carries `context` (`author`, `comment`, `post`, `reporter`, `verse`); **`childSafetyCount` 0**, `childSafetyReports` 0. The owner still sees the portal's reason chips under the private `/p/<token>` base. |
| `GET /rora/main/feed/posts/1417/packet` (public Aesthetic post, author 28, viewer 78) | 200, `Cache-Control: private, no-store`, `access: member`, `packet.verse.identity` present |
| `GET /verses/discover?section=predefined` | 200 (400 before B5) |
| …repeated read with its `ETag` in `If-None-Match` | **304, no body**, through Cloudflare and at the Railway origin; also for `section=public` and `/rora/main/profile/78/activity` (see note 1) |
| `GET https://api.rorasocial.com/s/profile/rora?card=1` | 200 `text/html`, `og:title` "@rora · Rora", `twitter:card` `summary_large_image` |
| `MAIN_B5_verify_readonly.sql` | every D1–D7 row `t`, invariants `t` |

No probe created content, a report, a bug report, a share or a join.

## Notes and judgement calls

1. **ETag probe: a client artefact, then PASS.** The first conditional re-reads returned 200, both through Cloudflare and at the Railway origin. The cause was the probe client. Node's `fetch` follows the Fetch spec: a request that sets `If-None-Match` itself switches to cache mode `no-store` and gains `Cache-Control: no-cache`, and Express's freshness check then always answers 200. With a raw `node:https` client, which adds no headers, every conditional re-read returned **304 with no body** on both hosts. A curl test against `/s/profile/rora?card=1` through Cloudflare had also been inconclusive, because that host returned no ETag to send back. The WebView's own cache revalidation does not add `no-cache`, so the C5-2.2 contract holds. All diagnosis logs are kept below; no change was made.
2. **Sessions for test account 78.** Five 5-minute sessions were minted, one per probe script: D4 discover, the ETag diagnosis, the §5 set, the ETag origin check and the raw ETag check. None was dropped, as in MAIN-B4, so they expire by themselves. Only GET requests were sent with them.
3. **Packet fixture.** Post 1417 is an existing public post by account 28 in Aesthetic, which D4 made public. It was only read.
4. **Portal read path.** The §5 portal checks name an owner or operator session. Creating a privileged session is outside this grant's spirit, so the handler's read path was run directly from R's code. It is select-only plus the read-only status function. What the portal renders remains the owner's check.
5. **`drift` worker.** `/health` listed it under R2 at P0 (14 workers) but not yet under R (13). It runs less often than the 60-second essential jobs; the same was seen in MAIN-B4. Every listed worker is `ok`.
6. **`assetlinks.json` content type** is `application/json; charset=utf-8`, the same as before W1; the media type is `application/json`.
7. **Branch label.** Railway's deployment `meta.branch` reads `main` for R; this is the service's configured branch label, also seen for B4's exact-commit deploys. The commit is R (`meta.commitHash`), and `main` was not pushed.
8. **AASA caching.** Apple's CDN caches the association file, so the iPhone may take up to about a day to see the `rora_web` exclusion (§4).
9. **Phase 1.** It ran in a detached worktree of the `rora-main-b4` clone, leaving the managed worktree and its branch untouched. The relay's `server-assemble` execution `server-mve5sfrf-3x4gm` stays `blocked` on the board; #388 is the combined-source it could not post.

## Rollback position from now (§6)

1. **API:** redeploy Railway `19ff295a-51cc-42d3-bd3e-dcb0db29c360` (R2 `4bc50183`) by the same guarded method (`node rel.mjs deploy 4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35 8877da0d-2dd6-428f-b567-4c2347cc9d44 28f1646a64f980bfbb9711d3cdc1727168102e94`). **Never** redeploy `79b56524`/`4d2327da`.
2. **Website:** `vercel rollback dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t --scope joshua-nyamoris-projects --yes`.
3. **Database:** D1–D3 and D5–D7 stay after an API rollback, as the proposal says; D6's rollback refuses while any preservation exists. D4's guarded rollback runs only if the owner asks.

## Next

- The owner confirms **Backend live for R `28f1646a`** on the relay, stating that **D4, D5 and D6 were applied**.
- The server then verifies read-only (§5) and publishes `deploy-verified` bound to R; only after that do the phones install R.
- Android App Links re-verification and the iPhone link tap follow the R install (§4).

## Commands and outputs (verbatim logs; trailing whitespace stripped)

### `p0-railway-health`

```text
### P0 preflight (read-only) 2026-10-18T18:59:59Z
## node rel.mjs health
{"at":"2026-10-18T19:00:00.498Z","health":{"httpStatus":200,"status":"ok","deployedSha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","version":"4bc50183b7cd","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","drift":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-18T18:59:47.434Z","lastSucceededAt":"2026-10-18T18:59:47.533Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1084,"successRuns":1084}}}
## node rel.mjs rail
{"at":"2026-10-18T19:00:02.037Z","automaticApiTriggers":0,"api":{"latest":{"id":"19ff295a-51cc-42d3-bd3e-dcb0db29c360","status":"SUCCESS","sha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T06:52:01.411Z"},"active":[{"id":"19ff295a-51cc-42d3-bd3e-dcb0db29c360","status":"SUCCESS","sha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T06:52:01.411Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
## node rel.mjs dep 19ff295a-51cc-42d3-bd3e-dcb0db29c360
{"at":"2026-10-18T19:00:02.480Z","deployment":{"id":"19ff295a-51cc-42d3-bd3e-dcb0db29c360","status":"SUCCESS","sha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T06:52:01.411Z","canRollback":true}}
```

### `p0-verify`

`psql.sh -rof MAIN_B5_verify_readonly.sql` = `{ BEGIN TRANSACTION READ ONLY; <file>; ROLLBACK; } | psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1`

```text
## psql.sh -rof MAIN_B5_verify_readonly.sql  (BEGIN TRANSACTION READ ONLY; ...; ROLLBACK) 2026-10-18T19:00:11Z
BEGIN
   step    |                                                   check                                                   | ok |                                                                                                                                                             detail
-----------+-----------------------------------------------------------------------------------------------------------+----+--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
 D1        | reason CHECK lists hate_speech and violent_content, validated                                             | f  | CHECK ((reason_code = ANY (ARRAY['illegal_content'::text, 'csam'::text, 'credible_threat'::text, 'doxxing'::text, 'targeted_harassment'::text, 'spam'::text, 'coordinated_abuse'::text, 'self_harm'::text, 'misinformation'::text, 'adult_policy_violation'::text, 'impersonation'::text, 'copyright'::text, 'other'::text])))
 D2        | both v2 functions exist; service_role may execute; anon and authenticated may not                         | f  | functions=0
 D2        | profile_verse_comments has nullable client_operation_id (uuid) and client_request_hash (text)             | f  | client_operation_id=0 client_request_hash=0
 D2        | receipt kinds CHECK has the three B5 kinds, validated                                                     | f  | CHECK ((kind = ANY (ARRAY['main_message'::text, 'main_post'::text, 'main_comment'::text])))
 D2        | record_client_operation trigger on profile_verse_comments                                                 | f  | triggers=0
 D3        | bug_reports_failure_operation_uidx exists, unique and valid                                               | f  | indexes=0
 D3        | no duplicate failure reports per account and operation (preflight)                                        | t  | duplicate_groups=0
 D4        | verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for the release grant)                 | f  | slug=aesthetics visibility=invite_only
 D5        | set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_role only (owner-approved sensitive) | f  | functions=0
 D6        | begin_media_storage_removal_v1 honours child_safety_preserved_media (2 checks, beside the 2 hold checks)  | f  | gate definition
 D6        | preservation tables exist with RLS on and no SELECT for service_role, anon or authenticated (SENSITIVE)   | f  | tables missing
 D6        | preserve and status functions exist, SECURITY DEFINER, service_role only                                  | f  | functions=0
 D7        | commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file 50,000,000 unchanged               | f  | commit definition
 invariant | anon/authenticated table privileges unchanged from the 2026-10-17 read (B5 changes no grant)              | t  | anon:bug_reports=--- anon:client_operation_receipts=--- anon:content_reports=SIU anon:profile_verse_comments=--- anon:verses=SIU authenticated:bug_reports=--- authenticated:client_operation_receipts=--- authenticated:content_reports=SIU authenticated:profile_verse_comments=SIU authenticated:verses=SIU
 invariant | RLS still enabled on the five touched tables                                                              | t  | bug_reports=t client_operation_receipts=t content_reports=t profile_verse_comments=t verses=t
 invariant | verses 2-4 (tech, anime, car) stay predefined and invite_only                                             | t  | tech=invite_only anime=invite_only car=invite_only
(16 rows)

ROLLBACK
exit=0
```

### `p0-verify-compare`

`node cmpverify.mjs evidence/verify-readonly-pre-release.txt <p0 output>`

```text
MATCH D1        ok=f (want f)  reason CHECK lists hate_speech and violent_content, validated
MATCH D2        ok=f (want f)  both v2 functions exist; service_role may execute; anon and authentica
MATCH D2        ok=f (want f)  profile_verse_comments has nullable client_operation_id (uuid) and cli
MATCH D2        ok=f (want f)  receipt kinds CHECK has the three B5 kinds, validated
MATCH D2        ok=f (want f)  record_client_operation trigger on profile_verse_comments
MATCH D3        ok=f (want f)  bug_reports_failure_operation_uidx exists, unique and valid
MATCH D3        ok=t (want t)  no duplicate failure reports per account and operation (preflight)
MATCH D4        ok=f (want f)  verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for
MATCH D5        ok=f (want f)  set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_r
MATCH D6        ok=f (want f)  begin_media_storage_removal_v1 honours child_safety_preserved_media (2
MATCH D6        ok=f (want f)  preservation tables exist with RLS on and no SELECT for service_role,
MATCH D6        ok=f (want f)  preserve and status functions exist, SECURITY DEFINER, service_role on
MATCH D7        ok=f (want f)  commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file
MATCH invariant ok=t (want t)  anon/authenticated table privileges unchanged from the 2026-10-17 read
MATCH invariant ok=t (want t)  RLS still enabled on the five touched tables
MATCH invariant ok=t (want t)  verses 2-4 (tech, anime, car) stay predefined and invite_only
RESULT: all rows match
```

### `p0-activity`

```text
## in-flight activity (read-only) 2026-10-18T19:00:45Z
BEGIN
 state | n  | oldest_xact | longest_active
-------+----+-------------+----------------
 idle  | 24 |             |
       |  1 |             |
(2 rows)

 rel | mode | granted | count
-----+------+---------+-------
(0 rows)

 pid | xact_age | state | query
-----+----------+-------+-------
(0 rows)

ROLLBACK
```

### `p0-vercel`

`vercel inspect https://<host> --scope joshua-nyamoris-projects` (Vercel CLI 62.1.0)

```text
## vercel inspect rorasocial.com
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-ouou5tta4-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [621ms]
  General
    id		dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t
    name	rora
    target	production
    status	● Ready
    url		https://rora-ouou5tta4-joshua-nyamoris-projects.vercel.app
    created	Mon Oct 12 2026 20:10:34 GMT-0700 (Pacific Daylight Time) [6d ago]
  Build Machine
    requested build machine basic
    actual assigned cores   2 vCPU (actual assignment)
    memory                  8192 MiB
    selection type          fixed
    selection source        plan-default
  Duration
    build duration	50s
    post-build duration	18s
    billable duration	2m
    CPU Minutes Usage	4 minutes (2m x 2vCPU)
  Aliases
    ╶ https://rorasocial.com
    ╶ https://app.rorasocial.com
    ╶ https://rora-iota.vercel.app
    ╶ https://www.rorasocial.com
    ╶ https://rora-joshua-nyamoris-projects.vercel.app
    ╶ https://rora-git-server-c7-website-r7-a-d8301a-joshua-nyamoris-projects.vercel.app
  Builds
## vercel inspect app.rorasocial.com
<claude-code-hint v="1" type="plugin" value="vercel@claude-plugins-official" />
Vercel CLI 62.1.0 (Node.js 24.14.1)
Fetching deployment "app.rorasocial.com" in joshua-nyamoris-projects
> Fetched deployment "rora-ouou5tta4-joshua-nyamoris-projects.vercel.app" in joshua-nyamoris-projects [793ms]
  General
    id		dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t
    name	rora
    target	production
    status	● Ready
    url		https://rora-ouou5tta4-joshua-nyamoris-projects.vercel.app
    created	Mon Oct 12 2026 20:10:34 GMT-0700 (Pacific Daylight Time) [6d ago]
  Build Machine
    requested build machine basic
    actual assigned cores   2 vCPU (actual assignment)
    memory                  8192 MiB
    selection type          fixed
    selection source        plan-default
  Duration
    build duration	50s
    post-build duration	18s
    billable duration	2m
    CPU Minutes Usage	4 minutes (2m x 2vCPU)
  Aliases
    ╶ https://rorasocial.com
    ╶ https://app.rorasocial.com
    ╶ https://rora-iota.vercel.app
    ╶ https://www.rorasocial.com
    ╶ https://rora-joshua-nyamoris-projects.vercel.app
    ╶ https://rora-git-server-c7-website-r7-a-d8301a-joshua-nyamoris-projects.vercel.app
  Builds
```

### `D1`

`step.sh D1 <file> '<applied steps>'`: sha256 check, apply, verify, compare

```text
### D1 apply 2026-10-18T19:01:39Z
## sha256 MAIN_B5_2026-10-17_report_reason_categories.sql: 1faafbf9b2f08a6503303a7642544789b1bf8f37fe210cd06de2a9037b2300e6 (proposal 1faafbf9b2f08a6503303a7642544789b1bf8f37fe210cd06de2a9037b2300e6)
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f MAIN_B5_2026-10-17_report_reason_categories.sql   (psql 17 via docker postgres:17)
BEGIN
SET
SET
ALTER TABLE
ALTER TABLE
COMMENT
COMMIT
BEGIN
SET
SET
ALTER TABLE
COMMIT
## apply exit=0 at 2026-10-18T19:01:41Z
### D1 verify 2026-10-18T19:01:41Z
## psql.sh -rof MAIN_B5_verify_readonly.sql
verify exit=0
BEGIN
   step    |                                                   check                                                   | ok |                                                                                                                                                                                    detail
-----------+-----------------------------------------------------------------------------------------------------------+----+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
 D1        | reason CHECK lists hate_speech and violent_content, validated                                             | t  | CHECK ((reason_code = ANY (ARRAY['illegal_content'::text, 'csam'::text, 'credible_threat'::text, 'doxxing'::text, 'targeted_harassment'::text, 'spam'::text, 'coordinated_abuse'::text, 'self_harm'::text, 'misinformation'::text, 'adult_policy_violation'::text, 'impersonation'::text, 'copyright'::text, 'hate_speech'::text, 'violent_content'::text, 'other'::text])))
 D2        | both v2 functions exist; service_role may execute; anon and authenticated may not                         | f  | functions=0
 D2        | profile_verse_comments has nullable client_operation_id (uuid) and client_request_hash (text)             | f  | client_operation_id=0 client_request_hash=0
 D2        | receipt kinds CHECK has the three B5 kinds, validated                                                     | f  | CHECK ((kind = ANY (ARRAY['main_message'::text, 'main_post'::text, 'main_comment'::text])))
 D2        | record_client_operation trigger on profile_verse_comments                                                 | f  | triggers=0
 D3        | bug_reports_failure_operation_uidx exists, unique and valid                                               | f  | indexes=0
 D3        | no duplicate failure reports per account and operation (preflight)                                        | t  | duplicate_groups=0
 D4        | verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for the release grant)                 | f  | slug=aesthetics visibility=invite_only
 D5        | set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_role only (owner-approved sensitive) | f  | functions=0
 D6        | begin_media_storage_removal_v1 honours child_safety_preserved_media (2 checks, beside the 2 hold checks)  | f  | gate definition
 D6        | preservation tables exist with RLS on and no SELECT for service_role, anon or authenticated (SENSITIVE)   | f  | tables missing
 D6        | preserve and status functions exist, SECURITY DEFINER, service_role only                                  | f  | functions=0
 D7        | commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file 50,000,000 unchanged               | f  | commit definition
 invariant | anon/authenticated table privileges unchanged from the 2026-10-17 read (B5 changes no grant)              | t  | anon:bug_reports=--- anon:client_operation_receipts=--- anon:content_reports=SIU anon:profile_verse_comments=--- anon:verses=SIU authenticated:bug_reports=--- authenticated:client_operation_receipts=--- authenticated:content_reports=SIU authenticated:profile_verse_comments=SIU authenticated:verses=SIU
 invariant | RLS still enabled on the five touched tables                                                              | t  | bug_reports=t client_operation_receipts=t content_reports=t profile_verse_comments=t verses=t
 invariant | verses 2-4 (tech, anime, car) stay predefined and invite_only                                             | t  | tech=invite_only anime=invite_only car=invite_only
(16 rows)

ROLLBACK
## compare with the pre-release baseline; applied steps must read t: {"D1":"t"}
MATCH D1        ok=t (want t)  reason CHECK lists hate_speech and violent_content, validated
MATCH D2        ok=f (want f)  both v2 functions exist; service_role may execute; anon and authentica
MATCH D2        ok=f (want f)  profile_verse_comments has nullable client_operation_id (uuid) and cli
MATCH D2        ok=f (want f)  receipt kinds CHECK has the three B5 kinds, validated
MATCH D2        ok=f (want f)  record_client_operation trigger on profile_verse_comments
MATCH D3        ok=f (want f)  bug_reports_failure_operation_uidx exists, unique and valid
MATCH D3        ok=t (want t)  no duplicate failure reports per account and operation (preflight)
MATCH D4        ok=f (want f)  verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for
MATCH D5        ok=f (want f)  set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_r
MATCH D6        ok=f (want f)  begin_media_storage_removal_v1 honours child_safety_preserved_media (2
MATCH D6        ok=f (want f)  preservation tables exist with RLS on and no SELECT for service_role,
MATCH D6        ok=f (want f)  preserve and status functions exist, SECURITY DEFINER, service_role on
MATCH D7        ok=f (want f)  commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file
MATCH invariant ok=t (want t)  anon/authenticated table privileges unchanged from the 2026-10-17 read
MATCH invariant ok=t (want t)  RLS still enabled on the five touched tables
MATCH invariant ok=t (want t)  verses 2-4 (tech, anime, car) stay predefined and invite_only
RESULT: all rows match
```

### `D2`

`step.sh D2 <file> '<applied steps>'`: sha256 check, apply, verify, compare

```text
### D2 apply 2026-10-18T19:01:52Z
## sha256 MAIN_B5_2026-10-18_comment_operation_receipts.sql: d5adcf98f92f8dc0a4b200c70c1b837bf6beff79fba5c401637e9021d2758e86 (proposal d5adcf98f92f8dc0a4b200c70c1b837bf6beff79fba5c401637e9021d2758e86)
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f MAIN_B5_2026-10-18_comment_operation_receipts.sql   (psql 17 via docker postgres:17)
BEGIN
SET
SET
ALTER TABLE
ALTER TABLE
ALTER TABLE
ALTER TABLE
DROP TRIGGER
psql:/release/MAIN_B5_2026-10-18_comment_operation_receipts.sql:61: NOTICE:  trigger "record_client_operation" for relation "public.profile_verse_comments" does not exist, skipping
CREATE TRIGGER
CREATE FUNCTION
CREATE FUNCTION
REVOKE
REVOKE
GRANT
GRANT
COMMIT
## apply exit=0 at 2026-10-18T19:01:55Z
### D2 verify 2026-10-18T19:01:55Z
## psql.sh -rof MAIN_B5_verify_readonly.sql
verify exit=0
BEGIN
   step    |                                                   check                                                   | ok |                                                                                                                                                                                    detail
-----------+-----------------------------------------------------------------------------------------------------------+----+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
 D1        | reason CHECK lists hate_speech and violent_content, validated                                             | t  | CHECK ((reason_code = ANY (ARRAY['illegal_content'::text, 'csam'::text, 'credible_threat'::text, 'doxxing'::text, 'targeted_harassment'::text, 'spam'::text, 'coordinated_abuse'::text, 'self_harm'::text, 'misinformation'::text, 'adult_policy_violation'::text, 'impersonation'::text, 'copyright'::text, 'hate_speech'::text, 'violent_content'::text, 'other'::text])))
 D2        | both v2 functions exist; service_role may execute; anon and authenticated may not                         | t  | functions=2
 D2        | profile_verse_comments has nullable client_operation_id (uuid) and client_request_hash (text)             | t  | client_operation_id=1 client_request_hash=1
 D2        | receipt kinds CHECK has the three B5 kinds, validated                                                     | t  | CHECK ((kind = ANY (ARRAY['main_message'::text, 'main_post'::text, 'main_comment'::text, 'main_comment_edit'::text, 'profile_verse_comment'::text, 'profile_verse_comment_edit'::text])))
 D2        | record_client_operation trigger on profile_verse_comments                                                 | t  | triggers=1
 D3        | bug_reports_failure_operation_uidx exists, unique and valid                                               | f  | indexes=0
 D3        | no duplicate failure reports per account and operation (preflight)                                        | t  | duplicate_groups=0
 D4        | verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for the release grant)                 | f  | slug=aesthetics visibility=invite_only
 D5        | set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_role only (owner-approved sensitive) | f  | functions=0
 D6        | begin_media_storage_removal_v1 honours child_safety_preserved_media (2 checks, beside the 2 hold checks)  | f  | gate definition
 D6        | preservation tables exist with RLS on and no SELECT for service_role, anon or authenticated (SENSITIVE)   | f  | tables missing
 D6        | preserve and status functions exist, SECURITY DEFINER, service_role only                                  | f  | functions=0
 D7        | commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file 50,000,000 unchanged               | f  | commit definition
 invariant | anon/authenticated table privileges unchanged from the 2026-10-17 read (B5 changes no grant)              | t  | anon:bug_reports=--- anon:client_operation_receipts=--- anon:content_reports=SIU anon:profile_verse_comments=--- anon:verses=SIU authenticated:bug_reports=--- authenticated:client_operation_receipts=--- authenticated:content_reports=SIU authenticated:profile_verse_comments=SIU authenticated:verses=SIU
 invariant | RLS still enabled on the five touched tables                                                              | t  | bug_reports=t client_operation_receipts=t content_reports=t profile_verse_comments=t verses=t
 invariant | verses 2-4 (tech, anime, car) stay predefined and invite_only                                             | t  | tech=invite_only anime=invite_only car=invite_only
(16 rows)

ROLLBACK
## compare with the pre-release baseline; applied steps must read t: {"D1":"t","D2":"t"}
MATCH D1        ok=t (want t)  reason CHECK lists hate_speech and violent_content, validated
MATCH D2        ok=t (want t)  both v2 functions exist; service_role may execute; anon and authentica
MATCH D2        ok=t (want t)  profile_verse_comments has nullable client_operation_id (uuid) and cli
MATCH D2        ok=t (want t)  receipt kinds CHECK has the three B5 kinds, validated
MATCH D2        ok=t (want t)  record_client_operation trigger on profile_verse_comments
MATCH D3        ok=f (want f)  bug_reports_failure_operation_uidx exists, unique and valid
MATCH D3        ok=t (want t)  no duplicate failure reports per account and operation (preflight)
MATCH D4        ok=f (want f)  verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for
MATCH D5        ok=f (want f)  set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_r
MATCH D6        ok=f (want f)  begin_media_storage_removal_v1 honours child_safety_preserved_media (2
MATCH D6        ok=f (want f)  preservation tables exist with RLS on and no SELECT for service_role,
MATCH D6        ok=f (want f)  preserve and status functions exist, SECURITY DEFINER, service_role on
MATCH D7        ok=f (want f)  commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file
MATCH invariant ok=t (want t)  anon/authenticated table privileges unchanged from the 2026-10-17 read
MATCH invariant ok=t (want t)  RLS still enabled on the five touched tables
MATCH invariant ok=t (want t)  verses 2-4 (tech, anime, car) stay predefined and invite_only
RESULT: all rows match
```

### `D2-runtime-identity`

`node runtime.mjs d2` (supabase-js, backend service role)

```text
{"at":"2026-10-18T19:02:32.730Z","read":"from('profile_verse_comments').select('client_operation_id').limit(1)","status":200,"rows":1,"error":null}
```

### `D3`

`step.sh D3 <file> '<applied steps>'`: sha256 check, apply, verify, compare

```text
### D3 apply 2026-10-18T19:02:38Z
## sha256 MAIN_B5_2026-10-18_bug_report_failure_dedup.sql: c88b201189fef646fee577099439146096b89372f8e4f8683c0248d7a57caf39 (proposal c88b201189fef646fee577099439146096b89372f8e4f8683c0248d7a57caf39)
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f MAIN_B5_2026-10-18_bug_report_failure_dedup.sql   (psql 17 via docker postgres:17)
BEGIN
SET
SET
DO
CREATE INDEX
COMMENT
COMMIT
## apply exit=0 at 2026-10-18T19:02:40Z
### D3 verify 2026-10-18T19:02:40Z
## psql.sh -rof MAIN_B5_verify_readonly.sql
verify exit=0
BEGIN
   step    |                                                   check                                                   | ok |                                                                                                                                                                                    detail
-----------+-----------------------------------------------------------------------------------------------------------+----+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
 D1        | reason CHECK lists hate_speech and violent_content, validated                                             | t  | CHECK ((reason_code = ANY (ARRAY['illegal_content'::text, 'csam'::text, 'credible_threat'::text, 'doxxing'::text, 'targeted_harassment'::text, 'spam'::text, 'coordinated_abuse'::text, 'self_harm'::text, 'misinformation'::text, 'adult_policy_violation'::text, 'impersonation'::text, 'copyright'::text, 'hate_speech'::text, 'violent_content'::text, 'other'::text])))
 D2        | both v2 functions exist; service_role may execute; anon and authenticated may not                         | t  | functions=2
 D2        | profile_verse_comments has nullable client_operation_id (uuid) and client_request_hash (text)             | t  | client_operation_id=1 client_request_hash=1
 D2        | receipt kinds CHECK has the three B5 kinds, validated                                                     | t  | CHECK ((kind = ANY (ARRAY['main_message'::text, 'main_post'::text, 'main_comment'::text, 'main_comment_edit'::text, 'profile_verse_comment'::text, 'profile_verse_comment_edit'::text])))
 D2        | record_client_operation trigger on profile_verse_comments                                                 | t  | triggers=1
 D3        | bug_reports_failure_operation_uidx exists, unique and valid                                               | t  | indexes=1
 D3        | no duplicate failure reports per account and operation (preflight)                                        | t  | duplicate_groups=0
 D4        | verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for the release grant)                 | f  | slug=aesthetics visibility=invite_only
 D5        | set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_role only (owner-approved sensitive) | f  | functions=0
 D6        | begin_media_storage_removal_v1 honours child_safety_preserved_media (2 checks, beside the 2 hold checks)  | f  | gate definition
 D6        | preservation tables exist with RLS on and no SELECT for service_role, anon or authenticated (SENSITIVE)   | f  | tables missing
 D6        | preserve and status functions exist, SECURITY DEFINER, service_role only                                  | f  | functions=0
 D7        | commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file 50,000,000 unchanged               | f  | commit definition
 invariant | anon/authenticated table privileges unchanged from the 2026-10-17 read (B5 changes no grant)              | t  | anon:bug_reports=--- anon:client_operation_receipts=--- anon:content_reports=SIU anon:profile_verse_comments=--- anon:verses=SIU authenticated:bug_reports=--- authenticated:client_operation_receipts=--- authenticated:content_reports=SIU authenticated:profile_verse_comments=SIU authenticated:verses=SIU
 invariant | RLS still enabled on the five touched tables                                                              | t  | bug_reports=t client_operation_receipts=t content_reports=t profile_verse_comments=t verses=t
 invariant | verses 2-4 (tech, anime, car) stay predefined and invite_only                                             | t  | tech=invite_only anime=invite_only car=invite_only
(16 rows)

ROLLBACK
## compare with the pre-release baseline; applied steps must read t: {"D1":"t","D2":"t","D3":"t"}
MATCH D1        ok=t (want t)  reason CHECK lists hate_speech and violent_content, validated
MATCH D2        ok=t (want t)  both v2 functions exist; service_role may execute; anon and authentica
MATCH D2        ok=t (want t)  profile_verse_comments has nullable client_operation_id (uuid) and cli
MATCH D2        ok=t (want t)  receipt kinds CHECK has the three B5 kinds, validated
MATCH D2        ok=t (want t)  record_client_operation trigger on profile_verse_comments
MATCH D3        ok=t (want t)  bug_reports_failure_operation_uidx exists, unique and valid
MATCH D3        ok=t (want t)  no duplicate failure reports per account and operation (preflight)
MATCH D4        ok=f (want f)  verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for
MATCH D5        ok=f (want f)  set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_r
MATCH D6        ok=f (want f)  begin_media_storage_removal_v1 honours child_safety_preserved_media (2
MATCH D6        ok=f (want f)  preservation tables exist with RLS on and no SELECT for service_role,
MATCH D6        ok=f (want f)  preserve and status functions exist, SECURITY DEFINER, service_role on
MATCH D7        ok=f (want f)  commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file
MATCH invariant ok=t (want t)  anon/authenticated table privileges unchanged from the 2026-10-17 read
MATCH invariant ok=t (want t)  RLS still enabled on the five touched tables
MATCH invariant ok=t (want t)  verses 2-4 (tech, anime, car) stay predefined and invite_only
RESULT: all rows match
```

### `D5`

`step.sh D5 <file> '<applied steps>'`: sha256 check, apply, verify, compare

```text
### D5 apply 2026-10-18T19:02:50Z
## sha256 MAIN_B5_2026-10-18_dormant_subaccounts.sql: b0484d6cf64665dd9108174888b4dcecbdb68020b6ce6be7d342bd81f4745491 (proposal b0484d6cf64665dd9108174888b4dcecbdb68020b6ce6be7d342bd81f4745491)
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f MAIN_B5_2026-10-18_dormant_subaccounts.sql   (psql 17 via docker postgres:17)
BEGIN
SET
CREATE FUNCTION
COMMENT
REVOKE
GRANT
COMMIT
## apply exit=0 at 2026-10-18T19:02:52Z
### D5 verify 2026-10-18T19:02:52Z
## psql.sh -rof MAIN_B5_verify_readonly.sql
verify exit=0
BEGIN
   step    |                                                   check                                                   | ok |                                                                                                                                                                                    detail
-----------+-----------------------------------------------------------------------------------------------------------+----+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
 D1        | reason CHECK lists hate_speech and violent_content, validated                                             | t  | CHECK ((reason_code = ANY (ARRAY['illegal_content'::text, 'csam'::text, 'credible_threat'::text, 'doxxing'::text, 'targeted_harassment'::text, 'spam'::text, 'coordinated_abuse'::text, 'self_harm'::text, 'misinformation'::text, 'adult_policy_violation'::text, 'impersonation'::text, 'copyright'::text, 'hate_speech'::text, 'violent_content'::text, 'other'::text])))
 D2        | both v2 functions exist; service_role may execute; anon and authenticated may not                         | t  | functions=2
 D2        | profile_verse_comments has nullable client_operation_id (uuid) and client_request_hash (text)             | t  | client_operation_id=1 client_request_hash=1
 D2        | receipt kinds CHECK has the three B5 kinds, validated                                                     | t  | CHECK ((kind = ANY (ARRAY['main_message'::text, 'main_post'::text, 'main_comment'::text, 'main_comment_edit'::text, 'profile_verse_comment'::text, 'profile_verse_comment_edit'::text])))
 D2        | record_client_operation trigger on profile_verse_comments                                                 | t  | triggers=1
 D3        | bug_reports_failure_operation_uidx exists, unique and valid                                               | t  | indexes=1
 D3        | no duplicate failure reports per account and operation (preflight)                                        | t  | duplicate_groups=0
 D4        | verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for the release grant)                 | f  | slug=aesthetics visibility=invite_only
 D5        | set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_role only (owner-approved sensitive) | t  | functions=1
 D6        | begin_media_storage_removal_v1 honours child_safety_preserved_media (2 checks, beside the 2 hold checks)  | f  | gate definition
 D6        | preservation tables exist with RLS on and no SELECT for service_role, anon or authenticated (SENSITIVE)   | f  | tables missing
 D6        | preserve and status functions exist, SECURITY DEFINER, service_role only                                  | f  | functions=0
 D7        | commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file 50,000,000 unchanged               | f  | commit definition
 invariant | anon/authenticated table privileges unchanged from the 2026-10-17 read (B5 changes no grant)              | t  | anon:bug_reports=--- anon:client_operation_receipts=--- anon:content_reports=SIU anon:profile_verse_comments=--- anon:verses=SIU authenticated:bug_reports=--- authenticated:client_operation_receipts=--- authenticated:content_reports=SIU authenticated:profile_verse_comments=SIU authenticated:verses=SIU
 invariant | RLS still enabled on the five touched tables                                                              | t  | bug_reports=t client_operation_receipts=t content_reports=t profile_verse_comments=t verses=t
 invariant | verses 2-4 (tech, anime, car) stay predefined and invite_only                                             | t  | tech=invite_only anime=invite_only car=invite_only
(16 rows)

ROLLBACK
## compare with the pre-release baseline; applied steps must read t: {"D1":"t","D2":"t","D3":"t","D5":"t"}
MATCH D1        ok=t (want t)  reason CHECK lists hate_speech and violent_content, validated
MATCH D2        ok=t (want t)  both v2 functions exist; service_role may execute; anon and authentica
MATCH D2        ok=t (want t)  profile_verse_comments has nullable client_operation_id (uuid) and cli
MATCH D2        ok=t (want t)  receipt kinds CHECK has the three B5 kinds, validated
MATCH D2        ok=t (want t)  record_client_operation trigger on profile_verse_comments
MATCH D3        ok=t (want t)  bug_reports_failure_operation_uidx exists, unique and valid
MATCH D3        ok=t (want t)  no duplicate failure reports per account and operation (preflight)
MATCH D4        ok=f (want f)  verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for
MATCH D5        ok=t (want t)  set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_r
MATCH D6        ok=f (want f)  begin_media_storage_removal_v1 honours child_safety_preserved_media (2
MATCH D6        ok=f (want f)  preservation tables exist with RLS on and no SELECT for service_role,
MATCH D6        ok=f (want f)  preserve and status functions exist, SECURITY DEFINER, service_role on
MATCH D7        ok=f (want f)  commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file
MATCH invariant ok=t (want t)  anon/authenticated table privileges unchanged from the 2026-10-17 read
MATCH invariant ok=t (want t)  RLS still enabled on the five touched tables
MATCH invariant ok=t (want t)  verses 2-4 (tech, anime, car) stay predefined and invite_only
RESULT: all rows match
```

### `D6`

`step.sh D6 <file> '<applied steps>'`: sha256 check, apply, verify, compare

```text
### D6 apply 2026-10-18T19:03:02Z
## sha256 MAIN_B5_2026-10-18_child_safety_preservation.sql: b014c411b36ee55a2d80c70a1cd3e1f3504dff3101b1ebd355092a2993849738 (proposal b014c411b36ee55a2d80c70a1cd3e1f3504dff3101b1ebd355092a2993849738)
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f MAIN_B5_2026-10-18_child_safety_preservation.sql   (psql 17 via docker postgres:17)
BEGIN
SET
CREATE TABLE
COMMENT
CREATE TABLE
CREATE INDEX
ALTER TABLE
ALTER TABLE
REVOKE
CREATE FUNCTION
CREATE FUNCTION
REVOKE
REVOKE
GRANT
GRANT
DO
COMMIT
## apply exit=0 at 2026-10-18T19:03:05Z
### D6 verify 2026-10-18T19:03:05Z
## psql.sh -rof MAIN_B5_verify_readonly.sql
verify exit=0
BEGIN
   step    |                                                   check                                                   | ok |                                                                                                                                                                                    detail
-----------+-----------------------------------------------------------------------------------------------------------+----+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
 D1        | reason CHECK lists hate_speech and violent_content, validated                                             | t  | CHECK ((reason_code = ANY (ARRAY['illegal_content'::text, 'csam'::text, 'credible_threat'::text, 'doxxing'::text, 'targeted_harassment'::text, 'spam'::text, 'coordinated_abuse'::text, 'self_harm'::text, 'misinformation'::text, 'adult_policy_violation'::text, 'impersonation'::text, 'copyright'::text, 'hate_speech'::text, 'violent_content'::text, 'other'::text])))
 D2        | both v2 functions exist; service_role may execute; anon and authenticated may not                         | t  | functions=2
 D2        | profile_verse_comments has nullable client_operation_id (uuid) and client_request_hash (text)             | t  | client_operation_id=1 client_request_hash=1
 D2        | receipt kinds CHECK has the three B5 kinds, validated                                                     | t  | CHECK ((kind = ANY (ARRAY['main_message'::text, 'main_post'::text, 'main_comment'::text, 'main_comment_edit'::text, 'profile_verse_comment'::text, 'profile_verse_comment_edit'::text])))
 D2        | record_client_operation trigger on profile_verse_comments                                                 | t  | triggers=1
 D3        | bug_reports_failure_operation_uidx exists, unique and valid                                               | t  | indexes=1
 D3        | no duplicate failure reports per account and operation (preflight)                                        | t  | duplicate_groups=0
 D4        | verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for the release grant)                 | f  | slug=aesthetics visibility=invite_only
 D5        | set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_role only (owner-approved sensitive) | t  | functions=1
 D6        | begin_media_storage_removal_v1 honours child_safety_preserved_media (2 checks, beside the 2 hold checks)  | t  | gate definition
 D6        | preservation tables exist with RLS on and no SELECT for service_role, anon or authenticated (SENSITIVE)   | t  | child_safety_preservations rls=t readable=f child_safety_preserved_media rls=t readable=f
 D6        | preserve and status functions exist, SECURITY DEFINER, service_role only                                  | t  | functions=2
 D7        | commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file 50,000,000 unchanged               | f  | commit definition
 invariant | anon/authenticated table privileges unchanged from the 2026-10-17 read (B5 changes no grant)              | t  | anon:bug_reports=--- anon:client_operation_receipts=--- anon:content_reports=SIU anon:profile_verse_comments=--- anon:verses=SIU authenticated:bug_reports=--- authenticated:client_operation_receipts=--- authenticated:content_reports=SIU authenticated:profile_verse_comments=SIU authenticated:verses=SIU
 invariant | RLS still enabled on the five touched tables                                                              | t  | bug_reports=t client_operation_receipts=t content_reports=t profile_verse_comments=t verses=t
 invariant | verses 2-4 (tech, anime, car) stay predefined and invite_only                                             | t  | tech=invite_only anime=invite_only car=invite_only
(16 rows)

ROLLBACK
## compare with the pre-release baseline; applied steps must read t: {"D1":"t","D2":"t","D3":"t","D5":"t","D6":"t"}
MATCH D1        ok=t (want t)  reason CHECK lists hate_speech and violent_content, validated
MATCH D2        ok=t (want t)  both v2 functions exist; service_role may execute; anon and authentica
MATCH D2        ok=t (want t)  profile_verse_comments has nullable client_operation_id (uuid) and cli
MATCH D2        ok=t (want t)  receipt kinds CHECK has the three B5 kinds, validated
MATCH D2        ok=t (want t)  record_client_operation trigger on profile_verse_comments
MATCH D3        ok=t (want t)  bug_reports_failure_operation_uidx exists, unique and valid
MATCH D3        ok=t (want t)  no duplicate failure reports per account and operation (preflight)
MATCH D4        ok=f (want f)  verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for
MATCH D5        ok=t (want t)  set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_r
MATCH D6        ok=t (want t)  begin_media_storage_removal_v1 honours child_safety_preserved_media (2
MATCH D6        ok=t (want t)  preservation tables exist with RLS on and no SELECT for service_role,
MATCH D6        ok=t (want t)  preserve and status functions exist, SECURITY DEFINER, service_role on
MATCH D7        ok=f (want f)  commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file
MATCH invariant ok=t (want t)  anon/authenticated table privileges unchanged from the 2026-10-17 read
MATCH invariant ok=t (want t)  RLS still enabled on the five touched tables
MATCH invariant ok=t (want t)  verses 2-4 (tech, anime, car) stay predefined and invite_only
RESULT: all rows match
```

### `D6-runtime-identity`

`node runtime.mjs d6` (supabase-js, backend service role)

```text
{"at":"2026-10-18T19:03:14.631Z","read":"rpc('child_safety_preservation_status_v1', { p_cases: [] })","status":200,"rows":0,"error":null}
{"at":"2026-10-18T19:03:14.861Z","read":"from('child_safety_preservations').select('*').limit(1)  [expected refused 42501]","status":403,"rows":null,"error":{"code":"42501","message":"permission denied for table child_safety_preservations"}}
```

### `D7`

`step.sh D7 <file> '<applied steps>'`: sha256 check, apply, verify, compare

```text
### D7 apply 2026-10-18T19:03:23Z
## sha256 MAIN_B5_2026-10-18_lookinto_five_attachments.sql: f011144ae9b35f07936b53aff7ab9df3422241ffaf8a8ca35778be9f076ed4e0 (proposal f011144ae9b35f07936b53aff7ab9df3422241ffaf8a8ca35778be9f076ed4e0)
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f MAIN_B5_2026-10-18_lookinto_five_attachments.sql   (psql 17 via docker postgres:17)
BEGIN
SET
DO
COMMIT
## apply exit=0 at 2026-10-18T19:03:25Z
### D7 verify 2026-10-18T19:03:25Z
## psql.sh -rof MAIN_B5_verify_readonly.sql
verify exit=0
BEGIN
   step    |                                                   check                                                   | ok |                                                                                                                                                                                    detail
-----------+-----------------------------------------------------------------------------------------------------------+----+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
 D1        | reason CHECK lists hate_speech and violent_content, validated                                             | t  | CHECK ((reason_code = ANY (ARRAY['illegal_content'::text, 'csam'::text, 'credible_threat'::text, 'doxxing'::text, 'targeted_harassment'::text, 'spam'::text, 'coordinated_abuse'::text, 'self_harm'::text, 'misinformation'::text, 'adult_policy_violation'::text, 'impersonation'::text, 'copyright'::text, 'hate_speech'::text, 'violent_content'::text, 'other'::text])))
 D2        | both v2 functions exist; service_role may execute; anon and authenticated may not                         | t  | functions=2
 D2        | profile_verse_comments has nullable client_operation_id (uuid) and client_request_hash (text)             | t  | client_operation_id=1 client_request_hash=1
 D2        | receipt kinds CHECK has the three B5 kinds, validated                                                     | t  | CHECK ((kind = ANY (ARRAY['main_message'::text, 'main_post'::text, 'main_comment'::text, 'main_comment_edit'::text, 'profile_verse_comment'::text, 'profile_verse_comment_edit'::text])))
 D2        | record_client_operation trigger on profile_verse_comments                                                 | t  | triggers=1
 D3        | bug_reports_failure_operation_uidx exists, unique and valid                                               | t  | indexes=1
 D3        | no duplicate failure reports per account and operation (preflight)                                        | t  | duplicate_groups=0
 D4        | verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for the release grant)                 | f  | slug=aesthetics visibility=invite_only
 D5        | set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_role only (owner-approved sensitive) | t  | functions=1
 D6        | begin_media_storage_removal_v1 honours child_safety_preserved_media (2 checks, beside the 2 hold checks)  | t  | gate definition
 D6        | preservation tables exist with RLS on and no SELECT for service_role, anon or authenticated (SENSITIVE)   | t  | child_safety_preservations rls=t readable=f child_safety_preserved_media rls=t readable=f
 D6        | preserve and status functions exist, SECURITY DEFINER, service_role only                                  | t  | functions=2
 D7        | commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file 50,000,000 unchanged               | t  | commit definition
 invariant | anon/authenticated table privileges unchanged from the 2026-10-17 read (B5 changes no grant)              | t  | anon:bug_reports=--- anon:client_operation_receipts=--- anon:content_reports=SIU anon:profile_verse_comments=--- anon:verses=SIU authenticated:bug_reports=--- authenticated:client_operation_receipts=--- authenticated:content_reports=SIU authenticated:profile_verse_comments=SIU authenticated:verses=SIU
 invariant | RLS still enabled on the five touched tables                                                              | t  | bug_reports=t client_operation_receipts=t content_reports=t profile_verse_comments=t verses=t
 invariant | verses 2-4 (tech, anime, car) stay predefined and invite_only                                             | t  | tech=invite_only anime=invite_only car=invite_only
(16 rows)

ROLLBACK
## compare with the pre-release baseline; applied steps must read t: {"D1":"t","D2":"t","D3":"t","D5":"t","D6":"t","D7":"t"}
MATCH D1        ok=t (want t)  reason CHECK lists hate_speech and violent_content, validated
MATCH D2        ok=t (want t)  both v2 functions exist; service_role may execute; anon and authentica
MATCH D2        ok=t (want t)  profile_verse_comments has nullable client_operation_id (uuid) and cli
MATCH D2        ok=t (want t)  receipt kinds CHECK has the three B5 kinds, validated
MATCH D2        ok=t (want t)  record_client_operation trigger on profile_verse_comments
MATCH D3        ok=t (want t)  bug_reports_failure_operation_uidx exists, unique and valid
MATCH D3        ok=t (want t)  no duplicate failure reports per account and operation (preflight)
MATCH D4        ok=f (want f)  verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for
MATCH D5        ok=t (want t)  set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_r
MATCH D6        ok=t (want t)  begin_media_storage_removal_v1 honours child_safety_preserved_media (2
MATCH D6        ok=t (want t)  preservation tables exist with RLS on and no SELECT for service_role,
MATCH D6        ok=t (want t)  preserve and status functions exist, SECURITY DEFINER, service_role on
MATCH D7        ok=t (want t)  commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file
MATCH invariant ok=t (want t)  anon/authenticated table privileges unchanged from the 2026-10-17 read
MATCH invariant ok=t (want t)  RLS still enabled on the five touched tables
MATCH invariant ok=t (want t)  verses 2-4 (tech, anime, car) stay predefined and invite_only
RESULT: all rows match
```

### `B1-deploy`

```text
### B1 deploy R 2026-10-18T19:03:52Z
## node rel.mjs deploy 28f1646a64f980bfbb9711d3cdc1727168102e94 19ff295a-51cc-42d3-bd3e-dcb0db29c360 4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35   (Railway serviceInstanceDeployV2, API service only)
{"at":"2026-10-18T19:03:54.300Z","step":"preconditions","source":"28f1646a64f980bfbb9711d3cdc1727168102e94","prior":{"id":"19ff295a-51cc-42d3-bd3e-dcb0db29c360","status":"SUCCESS","sha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T06:52:01.411Z","canRollback":true},"varsBefore":"a5fa9f6777d306e3","health":{"status":"ok","deployedSha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35"}}
{"at":"2026-10-18T19:03:55.559Z","step":"triggered","deploymentId":"8877da0d-2dd6-428f-b567-4c2347cc9d44","source":"28f1646a64f980bfbb9711d3cdc1727168102e94"}
{"at":"2026-10-18T19:03:55.716Z","step":"status","deployment":{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"INITIALIZING","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z","canRollback":false}}
{"at":"2026-10-18T19:04:05.982Z","step":"status","deployment":{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"BUILDING","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z","canRollback":false}}
{"at":"2026-10-18T19:04:47.037Z","step":"status","deployment":{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"DEPLOYING","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z","canRollback":false}}
{"at":"2026-10-18T19:04:57.243Z","step":"status","deployment":{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"SUCCESS","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z","canRollback":true}}
{"at":"2026-10-18T19:04:58.182Z","step":"PASS","deploymentId":"8877da0d-2dd6-428f-b567-4c2347cc9d44","deployment":{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"SUCCESS","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z","canRollback":true},"health":{"httpStatus":200,"status":"ok","deployedSha":"28f1646a64f980bfbb9711d3cdc1727168102e94","version":"28f1646a64f9","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{}},"varsUnchanged":true,"unrelatedUnchanged":true,"automaticApiTriggers":0}
deploy exit=0
```

### `B1-verify`

```text
### B1 verify 2026-10-18T19:05:15Z
{"at":"2026-10-18T19:05:16.070Z","health":{"httpStatus":200,"status":"ok","deployedSha":"28f1646a64f980bfbb9711d3cdc1727168102e94","version":"28f1646a64f9","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{}}}
{"at":"2026-10-18T19:05:16.965Z","automaticApiTriggers":0,"apiLatest":{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"SUCCESS","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z"},"apiActive":[{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"SUCCESS","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z"}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
{"at":"2026-10-18T19:05:17.327Z","deployment":{"id":"19ff295a-51cc-42d3-bd3e-dcb0db29c360","status":"REMOVED","sha":"4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T06:52:01.411Z","canRollback":true}}
```

### `B1-workers`

`node rel.mjs health` every 10 s until the workers are listed

```text
19:05:33Z workers=1 true 28f1646a64f980bfbb9711d3cdc1727168102e94 ok
19:05:43Z workers=1 true 28f1646a64f980bfbb9711d3cdc1727168102e94 ok
19:05:54Z workers=13 true 28f1646a64f980bfbb9711d3cdc1727168102e94 ok
### B1 health with workers 2026-10-18T19:05:54Z
{"at":"2026-10-18T19:05:54.114Z","health":{"httpStatus":200,"status":"ok","deployedSha":"28f1646a64f980bfbb9711d3cdc1727168102e94","version":"28f1646a64f9","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-18T19:05:46.983Z","lastSucceededAt":"2026-10-18T19:05:47.074Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1,"successRuns":1}}}
```

### `D4`

`step.sh D4 MAIN_B5_2026-10-18_aesthetic_public.sql '<all D1-D7>'` (after B1)

```text
### D4 apply 2026-10-18T19:06:17Z
## sha256 MAIN_B5_2026-10-18_aesthetic_public.sql: c41e0244a11e73d7ef78ae52de742c86841fe7cfa6ccd23203d1f557052b85d6 (proposal c41e0244a11e73d7ef78ae52de742c86841fe7cfa6ccd23203d1f557052b85d6)
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f MAIN_B5_2026-10-18_aesthetic_public.sql   (psql 17 via docker postgres:17)
BEGIN
SET
SET
DO
psql:/release/MAIN_B5_2026-10-18_aesthetic_public.sql:57: NOTICE:  MAIN-B5 Aesthetic set public (1 row)
COMMIT
## apply exit=0 at 2026-10-18T19:06:21Z
### D4 verify 2026-10-18T19:06:21Z
## psql.sh -rof MAIN_B5_verify_readonly.sql
verify exit=0
BEGIN
   step    |                                                   check                                                   | ok |                                                                                                                                                                                    detail
-----------+-----------------------------------------------------------------------------------------------------------+----+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
 D1        | reason CHECK lists hate_speech and violent_content, validated                                             | t  | CHECK ((reason_code = ANY (ARRAY['illegal_content'::text, 'csam'::text, 'credible_threat'::text, 'doxxing'::text, 'targeted_harassment'::text, 'spam'::text, 'coordinated_abuse'::text, 'self_harm'::text, 'misinformation'::text, 'adult_policy_violation'::text, 'impersonation'::text, 'copyright'::text, 'hate_speech'::text, 'violent_content'::text, 'other'::text])))
 D2        | both v2 functions exist; service_role may execute; anon and authenticated may not                         | t  | functions=2
 D2        | profile_verse_comments has nullable client_operation_id (uuid) and client_request_hash (text)             | t  | client_operation_id=1 client_request_hash=1
 D2        | receipt kinds CHECK has the three B5 kinds, validated                                                     | t  | CHECK ((kind = ANY (ARRAY['main_message'::text, 'main_post'::text, 'main_comment'::text, 'main_comment_edit'::text, 'profile_verse_comment'::text, 'profile_verse_comment_edit'::text])))
 D2        | record_client_operation trigger on profile_verse_comments                                                 | t  | triggers=1
 D3        | bug_reports_failure_operation_uidx exists, unique and valid                                               | t  | indexes=1
 D3        | no duplicate failure reports per account and operation (preflight)                                        | t  | duplicate_groups=0
 D4        | verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for the release grant)                 | t  | slug=aesthetics visibility=public
 D5        | set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_role only (owner-approved sensitive) | t  | functions=1
 D6        | begin_media_storage_removal_v1 honours child_safety_preserved_media (2 checks, beside the 2 hold checks)  | t  | gate definition
 D6        | preservation tables exist with RLS on and no SELECT for service_role, anon or authenticated (SENSITIVE)   | t  | child_safety_preservations rls=t readable=f child_safety_preserved_media rls=t readable=f
 D6        | preserve and status functions exist, SECURITY DEFINER, service_role only                                  | t  | functions=2
 D7        | commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file 50,000,000 unchanged               | t  | commit definition
 invariant | anon/authenticated table privileges unchanged from the 2026-10-17 read (B5 changes no grant)              | t  | anon:bug_reports=--- anon:client_operation_receipts=--- anon:content_reports=SIU anon:profile_verse_comments=--- anon:verses=SIU authenticated:bug_reports=--- authenticated:client_operation_receipts=--- authenticated:content_reports=SIU authenticated:profile_verse_comments=SIU authenticated:verses=SIU
 invariant | RLS still enabled on the five touched tables                                                              | t  | bug_reports=t client_operation_receipts=t content_reports=t profile_verse_comments=t verses=t
 invariant | verses 2-4 (tech, anime, car) stay predefined and invite_only                                             | t  | tech=invite_only anime=invite_only car=invite_only
(16 rows)

ROLLBACK
## compare with the pre-release baseline; applied steps must read t: {"D1":"t","D2":"t","D3":"t","D4":"t","D5":"t","D6":"t","D7":"t"}
MATCH D1        ok=t (want t)  reason CHECK lists hate_speech and violent_content, validated
MATCH D2        ok=t (want t)  both v2 functions exist; service_role may execute; anon and authentica
MATCH D2        ok=t (want t)  profile_verse_comments has nullable client_operation_id (uuid) and cli
MATCH D2        ok=t (want t)  receipt kinds CHECK has the three B5 kinds, validated
MATCH D2        ok=t (want t)  record_client_operation trigger on profile_verse_comments
MATCH D3        ok=t (want t)  bug_reports_failure_operation_uidx exists, unique and valid
MATCH D3        ok=t (want t)  no duplicate failure reports per account and operation (preflight)
MATCH D4        ok=t (want t)  verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for
MATCH D5        ok=t (want t)  set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_r
MATCH D6        ok=t (want t)  begin_media_storage_removal_v1 honours child_safety_preserved_media (2
MATCH D6        ok=t (want t)  preservation tables exist with RLS on and no SELECT for service_role,
MATCH D6        ok=t (want t)  preserve and status functions exist, SECURITY DEFINER, service_role on
MATCH D7        ok=t (want t)  commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file
MATCH invariant ok=t (want t)  anon/authenticated table privileges unchanged from the 2026-10-17 read
MATCH invariant ok=t (want t)  RLS still enabled on the five touched tables
MATCH invariant ok=t (want t)  verses 2-4 (tech, anime, car) stay predefined and invite_only
RESULT: all rows match
```

### `D4-discover`

`node --env-file=<backend .env> probe-d4.mjs` (test account 78, GET only; the ETag lines are the fetch() artefact of note 1)

```text
{"at":"2026-10-18T19:06:46.034Z","session":{"userId":78,"username":"testing","ttl":"5 min, not dropped"}}
{"at":"2026-10-18T19:06:47.034Z","GET":"/verses/discover?section=public","http":200,"etag":"W/\"c5-VwoHYyq8dCurFtTwXODmxux53qM\"","topKeys":["verses","total","offset","limit","nextOffset","catalogVersion","librarySections","query","recipe_key","section","template_key","inclusion_rule","traceId"],"verses":[{"verse_id":1,"slug":"aesthetics","visibility":"public","join_mode":"public","library_section":"public","is_predefined":true},{"verse_id":306,"slug":"artwork","visibility":"public","join_mode":"public","library_section":"public","is_predefined":false},{"verse_id":231,"slug":"cast-and-weld-g6tmc","visibility":"unlisted","join_mode":"link","library_section":"public","is_predefined":false},{"verse_id":216,"slug":"food-medicine","visibility":"public","join_mode":"public","library_section":"public","is_predefined":false},{"verse_id":301,"slug":"hangout","visibility":"public","join_mode":"public","library_section":"public","is_predefined":false},{"verse_id":300,"slug":"just-chilling","visibility":"public","join_mode":"public","library_section":"public","is_predefined":false},{"verse_id":299,"slug":"my-beautiful-verse","visibility":"public","join_mode":"public","library_section":"public","is_predefined":false},{"verse_id":302,"slug":"my-hangout-spot","visibility":"public","join_mode":"public","library_section":"public","is_predefined":false},{"verse_id":303,"slug":"my-liblary","visibility":"public","join_mode":"public","library_section":"public","is_predefined":false},{"verse_id":297,"slug":"nurse-life","visibility":"public","join_mode":"public","library_section":"public","is_predefined":false},{"verse_id":234,"slug":"paper-two-g6tmc","visibility":"unlisted","join_mode":"link","library_section":"public","is_predefined":false},{"verse_id":219,"slug":"quiet-machines-6n89b","visibility":"unlisted","join_mode":"link","library_section":"public","is_predefined":false},{"verse_id":228,"slug":"quiet-machines-g6tmc","visibility":"unlisted","join_mode":"link","library_section":"public","is_predefined":false},{"verse_id":153,"slug":"secv","visibility":"unlisted","join_mode":"link","library_section":"public","is_predefined":false},{"verse_id":298,"slug":"testing","visibility":"public","join_mode":"public","library_section":"public","is_predefined":false}]}
{"at":"2026-10-18T19:06:47.678Z","GET":"/verses/discover?section=public","ifNoneMatch":"W/\"c5-VwoHYyq8dCurFtTwXODmxux53qM\"","http":200}
{"at":"2026-10-18T19:06:48.434Z","GET":"/verses/discover?section=predefined","http":200,"etag":"W/\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","topKeys":["verses","total","offset","limit","nextOffset","catalogVersion","librarySections","query","recipe_key","section","template_key","inclusion_rule","traceId"],"verses":[{"verse_id":3,"slug":"anime","visibility":"invite_only","join_mode":"invite_only","library_section":"predefined","is_predefined":true},{"verse_id":4,"slug":"car","visibility":"invite_only","join_mode":"invite_only","library_section":"predefined","is_predefined":true},{"verse_id":2,"slug":"tech","visibility":"invite_only","join_mode":"invite_only","library_section":"predefined","is_predefined":true}]}
{"at":"2026-10-18T19:06:48.999Z","GET":"/verses/discover?section=predefined","ifNoneMatch":"W/\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","http":200}
```

### `s5-probes`

`node --env-file=<backend .env> probe-s5.mjs` (the two `revalidate` lines are the fetch() artefact of note 1)

```text
{"at":"2026-10-18T19:09:18.970Z","session":{"userId":78,"username":"testing","ttl":"5 min, not dropped"}}
{"at":"2026-10-18T19:09:19.673Z","GET":"/rora/main/moderation/report-reasons","http":200,"topKeys":["reasons","detailsMinLength","detailsMaxLength"],"count":10,"reasons":[{"code":"spam","label":"Spam","detailsRequired":false},{"code":"targeted_harassment","label":"Harassment or bullying","detailsRequired":false},{"code":"hate_speech","label":"Hate speech","detailsRequired":false},{"code":"violent_content","label":"Violence or gore","detailsRequired":false},{"code":"adult_policy_violation","label":"Nudity or sexual content","detailsRequired":false},{"code":"csam","label":"Child sexual abuse material (CSAM)","detailsRequired":false},{"code":"self_harm","label":"Self-harm or suicide","detailsRequired":false},{"code":"copyright","label":"Copyright or intellectual property","detailsRequired":false},{"code":"misinformation","label":"Misinformation","detailsRequired":false},{"code":"other","label":"Other","detailsRequired":true}]}
{"at":"2026-10-18T19:09:20.755Z","GET":"/rora/main/feed/posts/1417/packet","http":200,"cacheControl":"private, no-store","access":"member","readable":null,"packetKeys":["content","enterVerseUrl","meta","moderation","nav","packetId","packetType","payload","renderHints","renderVariant","verse"],"verseIdentity":{"nativeFontFamily":null},"code":null}
{"at":"2026-10-18T19:09:21.994Z","GET":"/verses/discover?section=predefined","http":200,"etag":"W/\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","cacheControl":null,"revalidate":{"http":200,"etag":"W/\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","bytes":1816}}
{"at":"2026-10-18T19:09:23.086Z","GET":"/rora/main/profile/78/activity","http":200,"etag":"W/\"164-CzuIGVCuXL7wnmgDaE4qpcP7nzg\"","cacheControl":"private, no-store, max-age=0, must-revalidate","revalidate":{"http":200,"etag":"W/\"164-CzuIGVCuXL7wnmgDaE4qpcP7nzg\"","bytes":356}}
{"at":"2026-10-18T19:09:23.474Z","GET":"/s/profile/rora?card=1 (no cookie)","http":200,"contentType":"text/html; charset=utf-8","ogTitle":"@rora · Rora","twitterCard":"summary_large_image","bytes":3422}
```

### `s5-portal-reports`

`node --env-file=<backend .env> probe-portal-reports.mjs` (from R's backend-logic; logger lines removed)

```text
{"at":"2026-10-18T19:12:35.853Z","read":"GET /reports?groupBy=reason (R read path, service role)","childSafetyCodes":["csam","csam_match","csam_uncertain","csam_suspected_derived","child_safety_review_priority"],"reports":1,"total":1,"everyRowHasContext":true,"contextKeys":["author","comment","post","reporter","verse"],"reasonCounts":[{"reasonCode":"illegal_content","count":0},{"reasonCode":"credible_threat","count":0},{"reasonCode":"doxxing","count":0},{"reasonCode":"targeted_harassment","count":0},{"reasonCode":"spam","count":1},{"reasonCode":"coordinated_abuse","count":0},{"reasonCode":"self_harm","count":0},{"reasonCode":"misinformation","count":0},{"reasonCode":"adult_policy_violation","count":0},{"reasonCode":"impersonation","count":0},{"reasonCode":"copyright","count":0},{"reasonCode":"hate_speech","count":0},{"reasonCode":"violent_content","count":0},{"reasonCode":"other","count":0}],"childSafetyCount":0,"childSafetyReports":0}
```

### `s5-etag-diagnosis-fetch`

`probe-etag.mjs` (fetch(): adds Cache-Control: no-cache to conditional requests)

```text
{"at":"2026-10-18T19:07:33.267Z","first":{"status":200,"etag":"W/\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","cache-control":null,"vary":"Origin, accept-encoding","cf-cache-status":"DYNAMIC","content-encoding":"gzip","content-length":null,"server":"cloudflare","x-powered-by":null,"age":null,"bytes":1816},"second":{"status":200,"etag":"W/\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","cache-control":null,"vary":"Origin, accept-encoding","cf-cache-status":"DYNAMIC","content-encoding":"gzip","content-length":null,"server":"cloudflare","x-powered-by":null,"age":null,"bytes":1816},"sameEtag":true,"sameBodyWithoutTraceId":true}
{"at":"2026-10-18T19:07:33.885Z","ifNoneMatch":"W/\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","status":200,"etag":"W/\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","cache-control":null,"vary":"Origin, accept-encoding","cf-cache-status":"DYNAMIC","content-encoding":"gzip","content-length":null,"server":"cloudflare","x-powered-by":null,"age":null,"bytes":1816}
{"at":"2026-10-18T19:07:34.479Z","ifNoneMatch":"\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","status":200,"etag":"W/\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","cache-control":null,"vary":"Origin, accept-encoding","cf-cache-status":"DYNAMIC","content-encoding":"gzip","content-length":null,"server":"cloudflare","x-powered-by":null,"age":null,"bytes":1816}
```

### `s5-etag-path-curl`

curl, no session. The Cloudflare line is inconclusive: that host returned no ETag to send back

```text
## ETag path diagnosis, read-only, no session 2026-10-18T19:10:26Z
api.rorasocial.com: GET=200 etag= conditional=200 bytes=3427 health=200
rora-production-94a0.up.railway.app: GET=200 etag=W/"84a-LWxxIh95pW4UVHbBcdKj9LzcZso" conditional=304 bytes=0 health=200
```

### `s5-etag-origin-fetch`

`probe-etag-origin.mjs` (fetch(), so 200 at both hosts)

```text
{"at":"2026-10-18T19:10:46.198Z","host":"https://api.rorasocial.com","first":200,"etag":"W/\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","conditional":200,"conditionalBytes":1816}
{"at":"2026-10-18T19:10:47.548Z","host":"https://rora-production-94a0.up.railway.app","first":200,"etag":"W/\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","conditional":200,"conditionalBytes":1816}
```

### `s5-etag-raw`

`probe-etag-raw.mjs` (node:https, no added headers): the valid result

```text
{"at":"2026-10-18T19:11:17.193Z","host":"api.rorasocial.com","path":"/verses/discover?section=predefined","first":200,"etag":"W/\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","conditional":304,"conditionalBytes":0,"cf":"DYNAMIC"}
{"at":"2026-10-18T19:11:18.551Z","host":"api.rorasocial.com","path":"/verses/discover?section=public","first":200,"etag":"W/\"c5-VwoHYyq8dCurFtTwXODmxux53qM\"","conditional":304,"conditionalBytes":0,"cf":"DYNAMIC"}
{"at":"2026-10-18T19:11:19.952Z","host":"api.rorasocial.com","path":"/rora/main/profile/78/activity","first":200,"etag":"W/\"164-CzuIGVCuXL7wnmgDaE4qpcP7nzg\"","conditional":304,"conditionalBytes":0,"cf":"DYNAMIC"}
{"at":"2026-10-18T19:11:21.333Z","host":"rora-production-94a0.up.railway.app","path":"/verses/discover?section=predefined","first":200,"etag":"W/\"c5-zahRQKlWHMK8YdKc3aA0NGmCIVg\"","conditional":304,"conditionalBytes":0,"cf":null}
{"at":"2026-10-18T19:11:22.393Z","host":"rora-production-94a0.up.railway.app","path":"/verses/discover?section=public","first":200,"etag":"W/\"c5-VwoHYyq8dCurFtTwXODmxux53qM\"","conditional":304,"conditionalBytes":0,"cf":null}
{"at":"2026-10-18T19:11:23.397Z","host":"rora-production-94a0.up.railway.app","path":"/rora/main/profile/78/activity","first":200,"etag":"W/\"164-CzuIGVCuXL7wnmgDaE4qpcP7nzg\"","conditional":304,"conditionalBytes":0,"cf":null}
```

### `W1-vercel-before`

`node vercel-state.mjs W1-vercel-before.json dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t` (read-only)

```text
{
  "checked_at_utc": "2026-10-18T19:05:01.467Z",
  "read_only": true,
  "projects": [
    {
      "id": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
      "name": "rora",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-frontend",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": null,
      "outputDirectory": null,
      "installCommand": null,
      "production": {
        "id": "dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t",
        "readyState": "READY",
        "sha": "deddcfb937bbd2327cf7d319259a76a187b6f057"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 10,
      "envKeysUpdatedAt": 1788375097174
    },
    {
      "id": "prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5",
      "name": "rora-landing-page",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-landing",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": null,
      "outputDirectory": null,
      "installCommand": null,
      "production": {
        "id": "dpl_A8g1sENtyP8cy4mX4J8xj5dHaZX2",
        "readyState": "READY",
        "sha": "77ffc6d8a6a39a852089215617a65ba4b8cba01f"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 0,
      "envKeysUpdatedAt": 0
    },
    {
      "id": "prj_IGIU03GjYxdsStlsnzaRfM8A6x1N",
      "name": "rora-waitlist",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-waitlist",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": "vite build",
      "outputDirectory": "dist",
      "installCommand": null,
      "production": {
        "id": "dpl_8kfbzERU3aFdz3uZWK9HM4uy5HfF",
        "readyState": "READY",
        "sha": "77ffc6d8a6a39a852089215617a65ba4b8cba01f"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 0,
      "envKeysUpdatedAt": 0
    }
  ],
  "rora_production": {
    "id": "dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t",
    "readyState": "READY",
    "source": "deddcfb937bbd2327cf7d319259a76a187b6f057",
    "ref": "server/c7-website-r7-aesthetic",
    "url": "rora-ouou5tta4-joshua-nyamoris-projects.vercel.app",
    "target": "production",
    "createdAt": 1791861034891
  },
  "domains": [
    {
      "name": "app.rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    },
    {
      "name": "rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    },
    {
      "name": "www.rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": "rorasocial.com"
    },
    {
      "name": "rora-iota.vercel.app",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    }
  ]
}
```

### `W1-before-checks`

`w1-checks.sh before-W1`

```text
### W1 §4 checks (before-W1) 2026-10-18T19:13:12Z
rorasocial.com/.well-known/apple-app-site-association: HEAD=200 content-type=application/json location=none body_sha256=b30fb6f324cf5e8d… rora_web=0
rorasocial.com/.well-known/assetlinks.json: HEAD=200 content-type=application/json; charset=utf-8 location=none body_sha256=366f5abe2b15ba24… fp_4B7CF56F=1 fp_2883AC87=0
rorasocial.com/s/profile/rora UA=Discordbot/2.0: http=200 og:title=0 twitter:card=0 spa_root=1 entry=/assets/index-UO564uYs.js
rorasocial.com/s/profile/rora UA=Mozilla/5.0: http=200 og:title=0 twitter:card=0 spa_root=1 entry=/assets/index-UO564uYs.js
rorasocial.com/s/profile/rora?rora_web=1 UA=Discordbot/2.0: http=200 og:title=0 twitter:card=0 spa_root=1 entry=/assets/index-UO564uYs.js
app.rorasocial.com/.well-known/apple-app-site-association: HEAD=200 content-type=application/json location=none body_sha256=b30fb6f324cf5e8d… rora_web=0
app.rorasocial.com/.well-known/assetlinks.json: HEAD=200 content-type=application/json; charset=utf-8 location=none body_sha256=366f5abe2b15ba24… fp_4B7CF56F=1 fp_2883AC87=0
app.rorasocial.com/s/profile/rora UA=Discordbot/2.0: http=200 og:title=0 twitter:card=0 spa_root=1 entry=/assets/index-UO564uYs.js
app.rorasocial.com/s/profile/rora UA=Mozilla/5.0: http=200 og:title=0 twitter:card=0 spa_root=1 entry=/assets/index-UO564uYs.js
app.rorasocial.com/s/profile/rora?rora_web=1 UA=Discordbot/2.0: http=200 og:title=0 twitter:card=0 spa_root=1 entry=/assets/index-UO564uYs.js
```

### `W1-request`

```text
{
  "at_utc": "2026-10-18T19:13:46.576Z",
  "body": {
    "name": "rora",
    "project": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
    "target": "production",
    "gitSource": {
      "type": "github",
      "repoId": 1120928789,
      "ref": "server/main-batch5-r",
      "sha": "28f1646a64f980bfbb9711d3cdc1727168102e94"
    }
  },
  "rollback": "dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t"
}
```

### `W1-deploy`

```text
### W1 deploy 2026-10-18T19:13:46Z
## node w1-deploy.mjs   (Vercel POST /v13/deployments, gitSource github 1120928789 server/main-batch5-r @ 28f1646a, target production)
{"at_utc":"2026-10-18T19:13:48.440Z","created":"dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz","url":"rora-1laooqztc-joshua-nyamoris-projects.vercel.app"}
{"at_utc":"2026-10-18T19:13:48.880Z","id":"dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"INITIALIZING","url":"rora-1laooqztc-joshua-nyamoris-projects.vercel.app","aliases":["rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"28f1646a64f980bfbb9711d3cdc1727168102e94","ref":"server/main-batch5-r","target":"production"}
{"at_utc":"2026-10-18T19:13:59.432Z","id":"dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"BUILDING","url":"rora-1laooqztc-joshua-nyamoris-projects.vercel.app","aliases":["rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"28f1646a64f980bfbb9711d3cdc1727168102e94","ref":"server/main-batch5-r","target":"production"}
{"at_utc":"2026-10-18T19:14:31.137Z","id":"dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz","projectId":"prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0","state":"READY","url":"rora-1laooqztc-joshua-nyamoris-projects.vercel.app","aliases":["rorasocial.com","app.rorasocial.com","rora-iota.vercel.app","www.rorasocial.com","rora-joshua-nyamoris-projects.vercel.app","rora-git-server-main-batch5-r-joshua-nyamoris-projects.vercel.app"],"source":"28f1646a64f980bfbb9711d3cdc1727168102e94","ref":"server/main-batch5-r","target":"production"}
w1 exit=0
```

### `W1-after-checks`

`w1-checks.sh after-W1`

```text
### W1 §4 checks (after-W1) 2026-10-18T19:14:51Z
rorasocial.com/.well-known/apple-app-site-association: HEAD=200 content-type=application/json location=none body_sha256=4dc11fc7d0b5b4b4… rora_web=1
rorasocial.com/.well-known/assetlinks.json: HEAD=200 content-type=application/json; charset=utf-8 location=none body_sha256=564ab15d9bd79ea6… fp_4B7CF56F=1 fp_2883AC87=1
rorasocial.com/s/profile/rora UA=Discordbot/2.0: http=200 og:title=1 twitter:card=1 spa_root=0 entry=
rorasocial.com/s/profile/rora UA=Mozilla/5.0: http=200 og:title=0 twitter:card=0 spa_root=1 entry=/assets/index-DIMtlfby.js
rorasocial.com/s/profile/rora?rora_web=1 UA=Discordbot/2.0: http=200 og:title=0 twitter:card=0 spa_root=1 entry=/assets/index-DIMtlfby.js
app.rorasocial.com/.well-known/apple-app-site-association: HEAD=200 content-type=application/json location=none body_sha256=4dc11fc7d0b5b4b4… rora_web=1
app.rorasocial.com/.well-known/assetlinks.json: HEAD=200 content-type=application/json; charset=utf-8 location=none body_sha256=564ab15d9bd79ea6… fp_4B7CF56F=1 fp_2883AC87=1
app.rorasocial.com/s/profile/rora UA=Discordbot/2.0: http=200 og:title=1 twitter:card=1 spa_root=0 entry=
app.rorasocial.com/s/profile/rora UA=Mozilla/5.0: http=200 og:title=0 twitter:card=0 spa_root=1 entry=/assets/index-DIMtlfby.js
app.rorasocial.com/s/profile/rora?rora_web=1 UA=Discordbot/2.0: http=200 og:title=0 twitter:card=0 spa_root=1 entry=/assets/index-DIMtlfby.js
```

### `W1-assets`

`node w1-assets.mjs W1-assets.json`

```text
{
  "at_utc": "2026-10-18T19:15:05.533Z",
  "html": {
    "https://rorasocial.com": {
      "status": 200,
      "sha256": "b55b3bc04865864e7c38b208d5a61cd193576279be01ea3b0500bb36de5009c6",
      "bytes": 1447
    },
    "https://app.rorasocial.com": {
      "status": 200,
      "sha256": "b55b3bc04865864e7c38b208d5a61cd193576279be01ea3b0500bb36de5009c6",
      "bytes": 1447
    }
  },
  "htmlIdentical": true,
  "entry": "index-DIMtlfby.js",
  "entrySha256": "9496269ee454cd6bd88c6176ac2a207bd1fca55c0df441e73432413564fab1c6",
  "entryBytes": 4391801,
  "assetCount": 63,
  "js": 61,
  "css": 2,
  "notAssets": [],
  "receiptSha256": "ec5783daf621e92345b5130cfd6f0bc13df08eb30e83407c04a56837645bbf6b",
  "files": [
    "f40f63f8e655e1814cd5ebc21a57deb358502873d36ea26b9f5eb72c4a5f0240  assets/artistPreview-zCrTJHRI.js",
    "904e265236d3f268a8fd1054f83bfcc34f84808461a61f8ccc3f30a07f4ac372  assets/boolean.toggle.v1-BiLBE7lN.js",
    "606eab0a42fc468cf96fc67b8cd3cc28dc4bacf52b2f10bdba926ad769f24ded  assets/channelHubPreviewPrimitives-B4Kfxi8K.js",
    "e5a7a807d490c187255c02dc793b09bd905bb4887354d82f52308b8b44fa4edf  assets/channelNodePreview-DxqK7y9a.js",
    "f4e3f73a31b7a6f65e0dddfcabb3eb175394bcc72886cf858276350a5988fece  assets/color.palette.v1-CtBaGtiu.js",
    "d9c28f93b4cf38ad4ca46289cb15182db4521ca9771f1c173ef893eaab459fff  assets/color.solid.v1-C3gSvrqy.js",
    "60ea9542d1a6bc3bc3a5236ce38f2d5d11457b6172f7b2c6020a5d76281df06f  assets/colorControls-CkOQ_SnP.js",
    "0d4facd8cdd06e3f41132a216bbfb1982a56128b67cff11fd68d7d891db9d3da  assets/composerPreview-CsmwVa3Y.js",
    "acdf04009a423c427417bc8c8762c5108f80eae6472eb8278d7209d7e995f042  assets/composerPreview-D_KzpHaZ.js",
    "96ba7ca0a3b7b68f9e6ddf716a91b38e1812d3676e970c6fd977783e59dd86cc  assets/compositionPreview-B1N7J8bE.js",
    "f81941deaef4059d091456ed6a4dcf0013bbc0e20ed29b180b58d946a49138e4  assets/compositionPreview-Bd0llPC5.js",
    "7d5271dbb68f29a34717ae4b1cdf49af885d9a4fe7a40995273b38eac64e214c  assets/compositionSurfacePreview-ByaIfTG2.js",
    "3403ce45532c92012cb3ca63fea61fa246230111b6ae62c750e3a38cba982c7f  assets/contextPanePreview-Bf_I70Jr.js",
    "914eab0ed1b7d56fbcc3e129d03238fcd5df78b6a08670c7ba4d2f7f7ac04a12  assets/controlPrimitives-BqXnD3yc.js",
    "2e37a44dffea38ee10f3d71df7aece729666e3206815ae92dbcf5bf951211b0d  assets/DesignStudioRuntime-bOz_NRAW.js",
    "e90d8a949c9defa6ff5c0683b6ed457c8b573a93d1557df7f2d2411479774c5d  assets/DesignStudioRuntime-s-_s0vOR.css",
    "41197add072e0de9560acee9632d0bf44b74d8dfd51b139a16e5c875143bb8e7  assets/domainMastPreview-gGAQPhRX.js",
    "dd6ee7e87f4bd57353daf08967db4af92d1107426c60ac9ce8ad5b795adf07a6  assets/DraftPreviewRoute-CrFTx-Zg.js",
    "dcc8c4523c0f05b37e4da823ccf281f1218ea3ec0aac8f30f882bb327acc0c47  assets/enum.segmented.v1-8i2PUm1E.js",
    "012748dbe3c2d8348a994e238c4cc141ad9d3e4fd870206768295b89373e6ed4  assets/enum.select.v1-lS8WXU4Q.js",
    "ed5bd6d6262aa87932c4c8526581b7de2db1f17cb51ed2726d649f6023608c59  assets/enumControls-ejogUY8e.js",
    "c7f9ad48f1b8cff69cd28e4ba7fffb522b5864a4913c985bdf9d63e5fb73c9c1  assets/featuringHeadingPreview-DFoac0o0.js",
    "0ac9ec6e581783ecb3b700b83113d64d2aac1c2a9a2812b5697058ad0ec4e139  assets/floorPreview-DrnAuswC.js",
    "8a846894b5cf5da04deb44e3888279d190da993d99ece16e9803207a76357632  assets/homeRailPreview-CBXfe8eM.js",
    "4280dc7ce3e9f36160cbeaad23839e065b392a979d04c779eac96e59c06c9910  assets/index-BpdbOEq_.css",
    "9496269ee454cd6bd88c6176ac2a207bd1fca55c0df441e73432413564fab1c6  assets/index-DIMtlfby.js",
    "5ab7f8b6b648d446946b333c5e53dc25a0e563d8eaaee97a6b2eaa65c20197f1  assets/inherit.reset.v1-DsxXADiu.js",
    "d15d931e1de60c188bb815b66f26f538f0bc1897358518be502e3569000b093c  assets/length.range.v1-CR5Ln6VH.js",
    "d8ecac4fcbaf02077b1e6c1a552a69d05718ce8ed4782a478b47b2c191be52a1  assets/number.range.v1-Mcxl54gG.js",
    "3b7fb3259bc6502ab29b9d576c25cb86cbb081d4b1d625bc6b72e80eda8405b9  assets/paint.surface.v1-BezS3rvK.js",
    "06d4daf6862ffb942ea83f11602ecf89751b89ee6244885a4ddd7e6b53dfbaba  assets/profileOverlayPreview-3eKwfhD_.js",
    "0af0d28a924dc2faee80f3db75384133aa1b8d168013eefaf062cc59e46c9e0c  assets/radius.range.v1-tiPSey0_.js",
    "65ef180d0ab40331ede4e3436d4dee835dbaed2e3014123c8e6ff48275a87491  assets/railSectionsPreview-CdXlJLyX.js",
    "027f37219ece95496db9ce6a5a39245fd4f739372746af3f0b5ef61d25bda646  assets/rangeControls-BTHm7Hor.js",
    "991cc81b16035bce6194f45dcd8f904105c45505b2119180a4b38e3f6084014e  assets/readerCompositionPreview-RqjnjVTp.js",
    "16d738b32fdc078abaed4cbd37ce2787097adbd6e3f0530d3a20a1bb79572c12  assets/readerCuratorPreview-DAkrQjv_.js",
    "1221f614c30bf52831ec085057bdcaa9cf1ff3547e08c21e02e41ecc8ccad8c3  assets/readerDiscussionPreview-Di9-q60o.js",
    "3e4e6a6733486a1f46052d2283a3a0a070ef5c0ec059efb684771003bba41ad8  assets/readerFeaturedPreview-C2P-psqD.js",
    "6428609efe9d338ac67f4e30981a2c1f53cd210e20afca5d8bdbe1916133b9c3  assets/readerIdentityPreview-DbCpB_Yu.js",
    "9f999b6dc9247486fe3e6831d48ba80c924d8cd7f3833f14b6f991527e673ee0  assets/readerMastPreview-BzUTPOTp.js",
    "6759434e2fd76354a0bbdd180b1580890efe820ad5f9274422c3023427244886  assets/readerPreviewPrimitives-DC6DYQ3C.js",
    "19a728c8c014d99ca9629900f1c98597300024a18a4864cc3c9e58ec4c482271  assets/readerShellPreview-IwuPw3ev.js",
    "d50df8f0309d5b20d7aadcb8c7ec0575b790c3e30c655d534b718bd0022fe9c9  assets/readerTopicRailPreview-DFfengX9.js",
    "ae7c6be0f83157538b6e9e92bbdaa3159a8c12ee408b7b0a48d16159e955c932  assets/readerWorksPreview-CvSErE45.js",
    "ee6a21f4d2b32c1c2ab2559f467084ee9dff99427e301e293eb2170ce5e0d9da  assets/resource.image.v1-DCoVArit.js",
    "f8c0d7a301243b1876def47b5e552f2edadf92e918e782b9448a3ad03cc92966  assets/seriesPreview-BGZPRXr4.js",
    "8ef92f6d52814d6989e2225a348008c6253d7b8a4efd758b2934424f975a6b87  assets/shadow.preset.v1-Bzizt1kd.js",
    "55a907a7fda1271db7a54cce70aef875dd77cc7e9298924b0379d11df812c001  assets/showcasePreviewPrimitives-BSz3sAPG.js",
    "2ea0bd6fecd23ac75fd4573cc258299089bb4d42e1838f631305afa35bdbee2f  assets/showcaseShellPreview-Cqdtx4QI.js",
    "ba29b4dd91747bd36286bb575638b5e420fe0cc8252f0cca642b7ec3c43c2b2b  assets/spacing.range.v1-CaymaWUI.js",
    "d02b1a1ff0139524e4a596605fd10090ed67d43cc06a3c1d2468958c5ecca8b4  assets/stagePreview-DbiKgY9O.js",
    "a039cb24e706aacddeefe7fb674fb036aafbfdd9bcfbd207f860416f4addabce  assets/studioMaterialsPreview-BFgHQDEN.js",
    "6b385b28f6bf467b198c3f33234706933b78b3e26afda1ee5cf391371a394fb6  assets/typography.family.v1-DMHz3iKi.js",
    "1080f67e210fb1afc0cac5005a9129ed2415fda4539589e198f61a3947ed410b  assets/typography.weight.v1-DlMpHPEn.js",
    "235fb245db12f896a6dc52c2d6a8bcfa6b707fa0d681a5ff0a712f4721488b48  assets/typographyControls-DsA_STGQ.js",
    "bda871f8113e2d9fc7669da6954a61cf0abedd1455679a82f2b4f723c00f65c2  assets/vendor-BPl5WI6J.js",
    "1aa92d469a1cf05dad6ebccd7a5437cf551ec68f0240826ac0b512d453aa950e  assets/verseIdentityPreview-qeHg4w6Y.js",
    "ef59ec9596104340a81726ba60acd59d687927bce0c973ee2cab92672710cc94  assets/verseShellPreview-Dr3imUlE.js",
    "041e203c56fce474509400a61e60fd575186a7a47f206caa4c368ff04e056e12  assets/wallCanvasPreview-czupnkjB.js",
    "a0193ecdfb52f1689ff5f375c6e84a599344886bb6491749f9b092952a694d65  assets/workDetailStoryPreview-dCqZfPr1.js",
    "ad79edff884eaa6a97f2bb710843f9234a4213c2e71fdcffaffd051adcf2698c  assets/workDiscussionPreview-K8b2CIlt.js",
    "132ef36ad515ad9f2468cbfe5a2bc30ce62c1dbf41b123a986317ed1df371073  assets/workPlatePreview-BT7HKVLG.js",
    "675f6d083648785fa8e13a19ec3f9ac8ef0fdf1dc962103f05a793e395f6d851  assets/worksHeadingPreview-Bmbxo3p5.js"
  ]
}
```

### `W1-vercel-after`

`node vercel-state.mjs W1-vercel-after.json dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz`

```text
{
  "checked_at_utc": "2026-10-18T19:15:06.879Z",
  "read_only": true,
  "projects": [
    {
      "id": "prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0",
      "name": "rora",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-frontend",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": null,
      "outputDirectory": null,
      "installCommand": null,
      "production": {
        "id": "dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz",
        "readyState": "READY",
        "sha": "28f1646a64f980bfbb9711d3cdc1727168102e94"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 10,
      "envKeysUpdatedAt": 1788375097174
    },
    {
      "id": "prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5",
      "name": "rora-landing-page",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-landing",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": null,
      "outputDirectory": null,
      "installCommand": null,
      "production": {
        "id": "dpl_A8g1sENtyP8cy4mX4J8xj5dHaZX2",
        "readyState": "READY",
        "sha": "77ffc6d8a6a39a852089215617a65ba4b8cba01f"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 0,
      "envKeysUpdatedAt": 0
    },
    {
      "id": "prj_IGIU03GjYxdsStlsnzaRfM8A6x1N",
      "name": "rora-waitlist",
      "accountId": "team_oBTjV6MZEopkqZ9Bl3BlwVtJ",
      "rootDirectory": "rora-waitlist",
      "framework": "vite",
      "nodeVersion": "24.x",
      "buildCommand": "vite build",
      "outputDirectory": "dist",
      "installCommand": null,
      "production": {
        "id": "dpl_8kfbzERU3aFdz3uZWK9HM4uy5HfF",
        "readyState": "READY",
        "sha": "77ffc6d8a6a39a852089215617a65ba4b8cba01f"
      },
      "gitProvider": "github",
      "gitRepoId": 1120928789,
      "productionBranch": "main",
      "envVarCount": 0,
      "envKeysUpdatedAt": 0
    }
  ],
  "rora_production": {
    "id": "dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz",
    "readyState": "READY",
    "source": "28f1646a64f980bfbb9711d3cdc1727168102e94",
    "ref": "server/main-batch5-r",
    "url": "rora-1laooqztc-joshua-nyamoris-projects.vercel.app",
    "target": "production",
    "createdAt": 1792350828184
  },
  "domains": [
    {
      "name": "app.rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    },
    {
      "name": "rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    },
    {
      "name": "www.rorasocial.com",
      "verified": true,
      "gitBranch": null,
      "redirect": "rorasocial.com"
    },
    {
      "name": "rora-iota.vercel.app",
      "verified": true,
      "gitBranch": null,
      "redirect": null
    }
  ]
}
```

### `final-state`

```text
### Final state 2026-10-18T19:15:31Z
## psql.sh -rof MAIN_B5_verify_readonly.sql
verify exit=0
BEGIN
   step    |                                                   check                                                   | ok |                                                                                                                                                                                    detail
-----------+-----------------------------------------------------------------------------------------------------------+----+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
 D1        | reason CHECK lists hate_speech and violent_content, validated                                             | t  | CHECK ((reason_code = ANY (ARRAY['illegal_content'::text, 'csam'::text, 'credible_threat'::text, 'doxxing'::text, 'targeted_harassment'::text, 'spam'::text, 'coordinated_abuse'::text, 'self_harm'::text, 'misinformation'::text, 'adult_policy_violation'::text, 'impersonation'::text, 'copyright'::text, 'hate_speech'::text, 'violent_content'::text, 'other'::text])))
 D2        | both v2 functions exist; service_role may execute; anon and authenticated may not                         | t  | functions=2
 D2        | profile_verse_comments has nullable client_operation_id (uuid) and client_request_hash (text)             | t  | client_operation_id=1 client_request_hash=1
 D2        | receipt kinds CHECK has the three B5 kinds, validated                                                     | t  | CHECK ((kind = ANY (ARRAY['main_message'::text, 'main_post'::text, 'main_comment'::text, 'main_comment_edit'::text, 'profile_verse_comment'::text, 'profile_verse_comment_edit'::text])))
 D2        | record_client_operation trigger on profile_verse_comments                                                 | t  | triggers=1
 D3        | bug_reports_failure_operation_uidx exists, unique and valid                                               | t  | indexes=1
 D3        | no duplicate failure reports per account and operation (preflight)                                        | t  | duplicate_groups=0
 D4        | verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for the release grant)                 | t  | slug=aesthetics visibility=public
 D5        | set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_role only (owner-approved sensitive) | t  | functions=1
 D6        | begin_media_storage_removal_v1 honours child_safety_preserved_media (2 checks, beside the 2 hold checks)  | t  | gate definition
 D6        | preservation tables exist with RLS on and no SELECT for service_role, anon or authenticated (SENSITIVE)   | t  | child_safety_preservations rls=t readable=f child_safety_preserved_media rls=t readable=f
 D6        | preserve and status functions exist, SECURITY DEFINER, service_role only                                  | t  | functions=2
 D7        | commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file 50,000,000 unchanged               | t  | commit definition
 invariant | anon/authenticated table privileges unchanged from the 2026-10-17 read (B5 changes no grant)              | t  | anon:bug_reports=--- anon:client_operation_receipts=--- anon:content_reports=SIU anon:profile_verse_comments=--- anon:verses=SIU authenticated:bug_reports=--- authenticated:client_operation_receipts=--- authenticated:content_reports=SIU authenticated:profile_verse_comments=SIU authenticated:verses=SIU
 invariant | RLS still enabled on the five touched tables                                                              | t  | bug_reports=t client_operation_receipts=t content_reports=t profile_verse_comments=t verses=t
 invariant | verses 2-4 (tech, anime, car) stay predefined and invite_only                                             | t  | tech=invite_only anime=invite_only car=invite_only
(16 rows)

ROLLBACK
RESULT: all rows match
## node rel.mjs health
{"at":"2026-10-18T19:15:33.433Z","health":{"httpStatus":200,"status":"ok","deployedSha":"28f1646a64f980bfbb9711d3cdc1727168102e94","version":"28f1646a64f9","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-18T19:13:46.982Z","lastSucceededAt":"2026-10-18T19:13:47.074Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":5,"successRuns":5}}}
## node rel.mjs rail
{"at":"2026-10-18T19:15:34.589Z","automaticApiTriggers":0,"api":{"latest":{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"SUCCESS","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z"},"active":[{"id":"8877da0d-2dd6-428f-b567-4c2347cc9d44","status":"SUCCESS","sha":"28f1646a64f980bfbb9711d3cdc1727168102e94","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-18T19:03:55.056Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
```

## Appendix: helper scripts (scratch copies, run from the operator session)

The 15 SQL files were run from a byte-exact extraction of R. Paths under `/tmp/claude-1000/…/scratchpad/b5r/` are this session's scratch directory.

### `psql.sh`  sha256 `d4aeee558cb9abeb32201dfd5218de3b1b38f5e3b44da9bc9fc86bcea1d2edb0`

```bash
#!/usr/bin/env bash
# MAIN-B5 release (owner grant 2026-10-18). Run real psql 17 (docker postgres:17) against the
# production DATABASE_URL from the backend .env, without the URL appearing in any host process
# argument or output. Same as MAIN-B4's psql.sh; only the paths differ.
#   psql.sh -f <file in the release dir>   -> psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /release/<file>
#   psql.sh -c "<sql>"                      -> psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "<sql>"
#   psql.sh -rof <file>   read-only: { BEGIN TRANSACTION READ ONLY; <file>; ROLLBACK; } on stdin (verify runs)
#   psql.sh -roc "<sql>"  read-only: { BEGIN TRANSACTION READ ONLY; <sql>; ROLLBACK; } on stdin
#   The pooler ignores PGOPTIONS, so read-only is set inside the transaction (MAIN_B5_verify_readonly.sql header).
set -u
DIR=/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/release
NODE=/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node
DATABASE_URL=$("$NODE" -e "const r=require('module').createRequire('/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/package.json');process.stdout.write(r('dotenv').parse(require('fs').readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env')).DATABASE_URL)")
export DATABASE_URL
mode=$1; arg=$2
if [ "$mode" = "-rof" ]; then
  { echo 'BEGIN TRANSACTION READ ONLY;'; cat "$DIR/$arg"; echo; echo 'ROLLBACK;'; } |
    exec docker run --rm -i --network host -e DATABASE_URL postgres:17 sh -c 'exec psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1'
elif [ "$mode" = "-roc" ]; then
  { echo 'BEGIN TRANSACTION READ ONLY;'; printf '%s\n' "$arg"; echo 'ROLLBACK;'; } |
    exec docker run --rm -i --network host -e DATABASE_URL postgres:17 sh -c 'exec psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1'
elif [ "$mode" = "-f" ]; then
  exec docker run --rm -i --network host -e DATABASE_URL -v "$DIR":/release:ro postgres:17 \
    sh -c 'exec psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "/release/$0"' "$arg"
else
  exec docker run --rm -i --network host -e DATABASE_URL postgres:17 \
    sh -c 'exec psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "$0"' "$arg"
fi
```

### `step.sh`  sha256 `08508b2f21fd6f3643903a20fda9f6487ce9ea3271f273149396486faed48822`

```bash
#!/usr/bin/env bash
# step.sh <label> <file> '<overrides-json>'   hash-check one release file against the proposal list, apply it once with
# psql -v ON_ERROR_STOP=1 -f, then run the read-only verify and compare (applied steps must read t; the rest must equal baseline).
set -u
S=/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad; T=$S/b5r/tools; L=$S/b5r/logs; REL=$S/b5r/release
label=$1; file=$2; ov=$3; out=$L/$label.txt
{
echo "### $label apply $(date -u +%FT%TZ)"
want=$(grep "  $file\$" $L/reviewed-sha256.txt | cut -d' ' -f1); got=$(sha256sum "$REL/$file" | cut -d' ' -f1)
echo "## sha256 $file: $got (proposal $want)"
if [ -z "$want" ] || [ "$want" != "$got" ]; then echo "STOP: sha256 mismatch"; exit 3; fi
echo "## psql \"\$DATABASE_URL\" -v ON_ERROR_STOP=1 -f $file   (psql 17 via docker postgres:17)"
$T/psql.sh -f "$file"; rc=$?
echo "## apply exit=$rc at $(date -u +%FT%TZ)"
[ $rc -eq 0 ] || { echo "STOP: apply failed"; exit 4; }
echo "### $label verify $(date -u +%FT%TZ)"
echo "## psql.sh -rof MAIN_B5_verify_readonly.sql"
$T/psql.sh -rof MAIN_B5_verify_readonly.sql > $L/$label-verify.txt 2>&1; echo "verify exit=$?"
cat $L/$label-verify.txt
echo "## compare with the pre-release baseline; applied steps must read t: $ov"
node $T/cmpverify.mjs $S/b5r/wt/docs/reports/main-batch5/server/evidence/verify-readonly-pre-release.txt $L/$label-verify.txt "$ov"
} 2>&1 | tee $out
exit ${PIPESTATUS[0]}
```

### `cmpverify.mjs`  sha256 `55d46e8edff70fd9b5663d67e15b72b914be10bc29a191e4c36b61ac2af8a9d6`

```js
// Compare a MAIN_B5_verify_readonly.sql psql table output with a reference table (step, check, ok exact; detail prefix).
// node cmpverify.mjs <reference.txt> <actual.txt> [expect-overrides-json]   overrides: {"D1": "t", ...} per step for ok
import fs from 'node:fs';
const rows = (f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => /^ (D\d|invariant)\s*\|/.test(l)).map((l) => {
  const [step, check, ok, ...rest] = l.split('|'); return { step: step.trim(), check: check.trim(), ok: ok.trim(), detail: rest.join('|').trim() }; });
const [ref, act, ov] = process.argv.slice(2); const overrides = ov ? JSON.parse(ov) : {};
const a = rows(ref), b = rows(act); let bad = 0;
if (a.length !== b.length) { console.log(`ROW COUNT ref=${a.length} actual=${b.length}`); bad++; }
for (let i = 0; i < Math.max(a.length, b.length); i++) {
  const r = a[i], x = b[i]; if (!r || !x) { bad++; continue; }
  const wantOk = overrides[r.step] && !(r.step === 'D3' && r.check.includes('preflight')) ? overrides[r.step] : r.ok;
  const same = r.step === x.step && r.check === x.check && x.ok === wantOk;
  const detailSame = overrides[r.step] ? true : x.detail.startsWith(r.detail.replace(/…$/, ''));
  console.log(`${same && detailSame ? 'MATCH' : 'DIFF '} ${x.step.padEnd(9)} ok=${x.ok} (want ${wantOk})${detailSame ? '' : ' DETAIL'}  ${x.check.slice(0, 70)}`);
  if (!(same && detailSame)) bad++;
}
console.log(bad ? `RESULT: ${bad} difference(s)` : 'RESULT: all rows match'); process.exitCode = bad ? 1 : 0;
```

### `rel.mjs`  sha256 `8ceef24bc1df8b53b2e3dffa005fa32b2a15bceb7cc08240cea5a536ff445758`

```js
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
```

### `runtime.mjs`  sha256 `344ff2f981d7bbcc88b16605020662b59c043a670651016cbbf370e181b02737`

```js
// MAIN-B5 D-066 runtime-identity reads through the backend's service role: supabase-js with the backend
// .env SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (the same client type the API uses). Reads only.
// Never prints keys or URLs.   node runtime.mjs d2 | d6
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/package.json');
const env = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const { createClient } = require('@supabase/supabase-js');
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const at = () => new Date().toISOString();
const show = (label, r) => console.log(JSON.stringify({ at: at(), read: label, status: r.status, rows: Array.isArray(r.data) ? r.data.length : r.data == null ? null : 1,
  error: r.error ? { code: r.error.code, message: r.error.message } : null }));
const which = process.argv[2];
if (which === 'd2') {
  show("from('profile_verse_comments').select('client_operation_id').limit(1)", await db.from('profile_verse_comments').select('client_operation_id').limit(1));
} else if (which === 'd6') {
  show("rpc('child_safety_preservation_status_v1', { p_cases: [] })", await db.rpc('child_safety_preservation_status_v1', { p_cases: [] }));
  show("from('child_safety_preservations').select('*').limit(1)  [expected refused 42501]", await db.from('child_safety_preservations').select('*').limit(1));
} else { console.error('usage: d2 | d6'); process.exitCode = 2; }
```

### `probe-d4.mjs`  sha256 `85981d50ca4b5eae1b9bed8da6154ea720a83106d76b2a7d339ed73e8539e948`

```js
// MAIN-B5 D4 read-only API probe (owner grant 2026-10-18): /verses/discover?section=public and ?section=predefined,
// plus one ETag revalidation (§5), as designated test account 78. One minted session (5-minute TTL, left to expire,
// not dropped, as in MAIN-B4's probe139), GET requests only. Never prints the cookie.
// node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env probe-d4.mjs
import { mintSession } from '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/scripts/intelligence/e2eSession.mjs';
const API = 'https://api.rorasocial.com';
const at = () => new Date().toISOString();
const list = (b) => { for (const k of ['verses', 'items', 'results', 'data']) if (Array.isArray(b?.[k])) return b[k]; return Array.isArray(b) ? b : []; };
const pick = (v) => ({ verse_id: v.verse_id ?? v.verseId ?? v.id, slug: v.slug, visibility: v.visibility ?? null, join_mode: v.join_mode ?? v.joinMode ?? null, library_section: v.library_section ?? v.librarySection ?? null, is_predefined: v.is_predefined ?? v.isPredefined ?? null });
const s = await mintSession({ userId: 78, connectionString: process.env.DATABASE_URL, secret: process.env.SESSION_SECRET, ttlMs: 5 * 60 * 1000 });
console.log(JSON.stringify({ at: at(), session: { userId: s.user.id, username: s.user.username, ttl: '5 min, not dropped' } }));
for (const section of ['public', 'predefined']) {
  const path = '/verses/discover?section=' + section;
  const r = await fetch(API + path, { headers: { cookie: s.cookie, accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
  const text = await r.text(); let body; try { body = JSON.parse(text); } catch { body = null; }
  const etag = r.headers.get('etag');
  console.log(JSON.stringify({ at: at(), GET: path, http: r.status, etag, topKeys: body && !Array.isArray(body) ? Object.keys(body) : null, verses: list(body).map(pick), nonJson: body ? undefined : text.slice(0, 160) }));
  if (etag) {
    const r2 = await fetch(API + path, { headers: { cookie: s.cookie, accept: 'application/json', 'if-none-match': etag }, signal: AbortSignal.timeout(30000) });
    console.log(JSON.stringify({ at: at(), GET: path, ifNoneMatch: etag, http: r2.status }));
  }
}
```

### `probe-etag.mjs`  sha256 `5c9a45626a87a6b3248a27991d980efde19476b66aa49140b697296b4f55b2b4`

```js
// MAIN-B5 §5 ETag diagnosis, read-only: two plain GETs of /verses/discover?section=predefined, then a conditional GET.
// Designated test account 78, one minted 5-minute session (not dropped). Prints headers only, never the cookie.
import { mintSession } from '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/scripts/intelligence/e2eSession.mjs';
const API = 'https://api.rorasocial.com', path = '/verses/discover?section=predefined';
const s = await mintSession({ userId: 78, connectionString: process.env.DATABASE_URL, secret: process.env.SESSION_SECRET, ttlMs: 5 * 60 * 1000 });
const H = (r) => Object.fromEntries(['etag', 'cache-control', 'vary', 'cf-cache-status', 'content-encoding', 'content-length', 'server', 'x-powered-by', 'age'].map((k) => [k, r.headers.get(k)]));
const get = async (extra = {}) => { const r = await fetch(API + path, { headers: { cookie: s.cookie, accept: 'application/json', ...extra }, signal: AbortSignal.timeout(30000) }); const t = await r.text(); return { status: r.status, h: H(r), bytes: t.length, body: t }; };
const a = await get(), b = await get();
const strip = (t) => { try { const j = JSON.parse(t); delete j.traceId; return JSON.stringify(j); } catch { return t; } };
console.log(JSON.stringify({ at: new Date().toISOString(), first: { status: a.status, ...a.h, bytes: a.bytes }, second: { status: b.status, ...b.h, bytes: b.bytes }, sameEtag: a.h.etag === b.h.etag, sameBodyWithoutTraceId: strip(a.body) === strip(b.body) }));
for (const inm of [b.h.etag, b.h.etag?.replace(/^W\//, '')]) {
  const c = await get({ 'if-none-match': inm });
  console.log(JSON.stringify({ at: new Date().toISOString(), ifNoneMatch: inm, status: c.status, ...c.h, bytes: c.bytes }));
}
```

### `probe-s5.mjs`  sha256 `16f2d67e12b4bf855657e57a90c536c6a2d88f98d2c21afe2deb09c32f0ace1e`

```js
// MAIN-B5 §5 read-only probes after B1 (owner grant 2026-10-18), as designated test account 78. One minted session
// (5-minute TTL, left to expire, not dropped), GET requests only; nothing is created. Never prints the cookie.
// node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env probe-s5.mjs
import { mintSession } from '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/scripts/intelligence/e2eSession.mjs';
const API = 'https://api.rorasocial.com';
const at = () => new Date().toISOString();
const s = await mintSession({ userId: 78, connectionString: process.env.DATABASE_URL, secret: process.env.SESSION_SECRET, ttlMs: 5 * 60 * 1000 });
console.log(JSON.stringify({ at: at(), session: { userId: s.user.id, username: s.user.username, ttl: '5 min, not dropped' } }));
const get = async (path, extra = {}, auth = true) => {
  const r = await fetch(API + path, { headers: { ...(auth ? { cookie: s.cookie } : {}), accept: extra.accept || 'application/json', ...extra }, redirect: 'manual', signal: AbortSignal.timeout(30000) });
  const text = await r.text(); let body = null; try { body = JSON.parse(text); } catch {}
  return { status: r.status, etag: r.headers.get('etag'), cacheControl: r.headers.get('cache-control'), contentType: r.headers.get('content-type'), body, text };
};
// 1. report reasons
{ const r = await get('/rora/main/moderation/report-reasons'); const list = r.body?.reasons || r.body?.items || (Array.isArray(r.body) ? r.body : []);
  console.log(JSON.stringify({ at: at(), GET: '/rora/main/moderation/report-reasons', http: r.status, topKeys: r.body && !Array.isArray(r.body) ? Object.keys(r.body) : null, count: list.length,
    reasons: list.map((x) => ({ code: x.code ?? x.reason_code ?? x.id, label: x.label ?? x.title ?? null, detailsRequired: x.detailsRequired ?? x.details_required ?? null })) })); }
// 2. packet of a public Aesthetic post (1417, author 28) for viewer 78
{ const r = await get('/rora/main/feed/posts/1417/packet'); const p = r.body?.packet;
  console.log(JSON.stringify({ at: at(), GET: '/rora/main/feed/posts/1417/packet', http: r.status, cacheControl: r.cacheControl, access: r.body?.access ?? null, readable: r.body?.readable ?? null,
    packetKeys: p ? Object.keys(p).sort() : null, verseIdentity: p?.verse?.identity ?? null, code: r.body?.code ?? null })); }
// 3. discover predefined (was 400 before B5) + revalidation, and a contract route with Express's own weak ETag for comparison
for (const path of ['/verses/discover?section=predefined', '/rora/main/profile/78/activity']) {
  const a = await get(path); const b = a.etag ? await get(path, { 'if-none-match': a.etag }) : null;
  console.log(JSON.stringify({ at: at(), GET: path, http: a.status, etag: a.etag, cacheControl: a.cacheControl, revalidate: b && { http: b.status, etag: b.etag, bytes: b.text.length } }));
}
// 4. API share card for a public profile (no session needed; sent without the cookie)
{ const r = await get('/s/profile/rora?card=1', { accept: 'text/html' }, false);
  const m = (re) => (r.text.match(re) || [])[1] || null;
  console.log(JSON.stringify({ at: at(), GET: '/s/profile/rora?card=1 (no cookie)', http: r.status, contentType: r.contentType, ogTitle: m(/<meta[^>]+property="og:title"[^>]+content="([^"]*)"/i), twitterCard: m(/<meta[^>]+name="twitter:card"[^>]+content="([^"]*)"/i), bytes: r.text.length })); }
```

### `probe-etag-origin.mjs`  sha256 `accea346867688b420b6572f3d8893c725a011770cee04a674b407c27af1ae9b`

```js
// MAIN-B5 §5 ETag check at the Railway origin vs the Cloudflare host, read-only, test account 78, one minted 5-minute
// session (not dropped), GET only. Never prints the cookie.
import { mintSession } from '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/scripts/intelligence/e2eSession.mjs';
const s = await mintSession({ userId: 78, connectionString: process.env.DATABASE_URL, secret: process.env.SESSION_SECRET, ttlMs: 5 * 60 * 1000 });
for (const host of ['https://api.rorasocial.com', 'https://rora-production-94a0.up.railway.app']) {
  const url = host + '/verses/discover?section=predefined';
  const a = await fetch(url, { headers: { cookie: s.cookie, accept: 'application/json' }, signal: AbortSignal.timeout(30000) }); await a.text();
  const etag = a.headers.get('etag');
  const b = await fetch(url, { headers: { cookie: s.cookie, accept: 'application/json', 'if-none-match': etag || '' }, signal: AbortSignal.timeout(30000) }); const t = await b.text();
  console.log(JSON.stringify({ at: new Date().toISOString(), host, first: a.status, etag, conditional: b.status, conditionalBytes: t.length }));
}
```

### `probe-etag-raw.mjs`  sha256 `c49d6d2188e04b42e170f2d9206af333a87f46b3cafb1bd4a0ba48a4058a562d`

```js
// MAIN-B5 §5 ETag revalidation with a raw HTTPS client (node:https adds no Cache-Control; fetch() adds
// 'Cache-Control: no-cache' to any request carrying If-None-Match, per the Fetch spec, which disables Express's
// freshness check). Read-only, test account 78, one minted 5-minute session (not dropped). Never prints the cookie.
import https from 'node:https';
import { mintSession } from '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/scripts/intelligence/e2eSession.mjs';
const s = await mintSession({ userId: 78, connectionString: process.env.DATABASE_URL, secret: process.env.SESSION_SECRET, ttlMs: 5 * 60 * 1000 });
const get = (host, path, headers) => new Promise((resolve, reject) => {
  const req = https.request({ host, path, method: 'GET', headers: { 'user-agent': 'Rora-MainB5-release-probe/1', accept: 'application/json', ...headers }, timeout: 30000 }, (res) => {
    let n = 0; res.on('data', (c) => { n += c.length; }); res.on('end', () => resolve({ status: res.statusCode, etag: res.headers.etag || null, bytes: n, cf: res.headers['cf-cache-status'] || null }));
  }); req.on('error', reject); req.on('timeout', () => req.destroy(new Error('timeout'))); req.end();
});
for (const host of ['api.rorasocial.com', 'rora-production-94a0.up.railway.app']) {
  for (const path of ['/verses/discover?section=predefined', '/verses/discover?section=public', '/rora/main/profile/78/activity']) {
    const a = await get(host, path, { cookie: s.cookie });
    const b = a.etag ? await get(host, path, { cookie: s.cookie, 'if-none-match': a.etag }) : null;
    console.log(JSON.stringify({ at: new Date().toISOString(), host, path, first: a.status, etag: a.etag, conditional: b && b.status, conditionalBytes: b && b.bytes, cf: a.cf }));
  }
}
```

### `probe-portal-reports.mjs`  sha256 `25caf3754c10ef4fd890d3ab40b24678e96ce0256c4d724a1aae99976e280bb0`

```js
// MAIN-B5 §5 admin-portal Reports read, without a privileged session: R's own read path of
// GET /reports?groupBy=reason (privilegeRouter.js), unfiltered first page, run from R's checkout with the
// backend's service role. Read-only (selects plus the read-only child_safety_preservation_status_v1).
// Prints counts and keys only, never report content.
import * as repository from '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/moderationArch/moderation/repository.js';
import { childSafetyReasonCodes, countReportsByReason, describeChildSafetyReports, describeReportContexts } from '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/wt/backend-logic/moderationArch/moderation/reportContext.js';
const codes = childSafetyReasonCodes();
const [listing, pinned, counts] = await Promise.all([
  repository.listReports({ status: null, subjectType: null, reasonCode: null, limit: 50, offset: 0, excludeReasonCodes: codes }),
  repository.listReports({ status: null, subjectType: null, reasonCode: null, onlyReasonCodes: codes, limit: 50, offset: 0 }),
  countReportsByReason({ status: null, subjectType: null }),
]);
const reports = await describeReportContexts(listing.reports);
const childSafetyReports = await describeChildSafetyReports(await describeReportContexts(pinned.reports));
const reasonCounts = counts.filter((e) => !codes.includes(e.reasonCode));
console.log(JSON.stringify({ at: new Date().toISOString(), read: 'GET /reports?groupBy=reason (R read path, service role)', childSafetyCodes: codes,
  reports: reports.length, total: listing.total, everyRowHasContext: reports.every((r) => r && r.context && typeof r.context === 'object'),
  contextKeys: [...new Set(reports.flatMap((r) => Object.keys(r.context || {})))].sort(),
  reasonCounts, childSafetyCount: pinned.total ?? pinned.reports.length, childSafetyReports: childSafetyReports.length }));
process.exit(0);
```

### `vercel-state.mjs`  sha256 `3d0dfc86adc8dbde1107ea13ad00ceb01728101105b275f8c4273edc87c0cae7`

```js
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
```

### `w1-deploy.mjs`  sha256 `7c7941e07e810041cef2d2cf97893f68de23dedfdab41c375f70fa35390bd07c`

```js
// MAIN-B5 W1 (owner grant 2026-10-18): one deliberate production deployment of R's exact rora-frontend source to
// Vercel project rora, Git-sourced and pinned to the commit; Git deploys stay disabled (vercel.json at R). Same method
// as docs/reports/codex-c7-website-r7-aesthetic-2026-10-13-evidence/deploy-website.mjs. Never prints the token.
import fs from 'node:fs';
const out = '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/logs/';
const source = '28f1646a64f980bfbb9711d3cdc1727168102e94', ref = 'server/main-batch5-r';
const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rollback = 'dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t';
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
```

### `w1-checks.sh`  sha256 `62849e48ace928d2e8ea44d3610e406f1115eb28a7b92f8b6bb29a76791f923e`

```bash
#!/usr/bin/env bash
# MAIN-B5 W1 §4 checks, read-only curl, on both hosts. Usage: w1-checks.sh <label>
set -u
IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1'
echo "### W1 §4 checks ($1) $(date -u +%FT%TZ)"
for h in rorasocial.com app.rorasocial.com; do
  for p in /.well-known/apple-app-site-association /.well-known/assetlinks.json; do
    hdr=$(curl -sI "https://$h$p" | tr -d '\r'); code=$(echo "$hdr" | head -1 | awk '{print $2}'); ct=$(echo "$hdr" | awk -F': ' 'tolower($1)=="content-type"{print $2}'); loc=$(echo "$hdr" | awk -F': ' 'tolower($1)=="location"{print $2}')
    body=$(curl -s "https://$h$p"); sha=$(printf '%s' "$body" | sha256sum | cut -c1-16)
    extra=""; case $p in *apple*) extra="rora_web=$(printf '%s' "$body" | grep -c 'rora_web')";; *assetlinks*) extra="fp_4B7CF56F=$(printf '%s' "$body" | grep -c '4B:7C:F5:6F') fp_2883AC87=$(printf '%s' "$body" | grep -c '28:83:AC:87:42:82:3C:A3:E6:4E:99:75:97:C4:C6:DE:5F:CA:8B:08:05:2B:01:18:07:84:17:44:A2:8B:15:56')";; esac
    echo "$h$p: HEAD=$code content-type=$ct location=${loc:-none} body_sha256=$sha… $extra"
  done
  for spec in "Discordbot/2.0|/s/profile/rora" "$IOS|/s/profile/rora" "Discordbot/2.0|/s/profile/rora?rora_web=1"; do
    ua=${spec%%|*}; p=${spec#*|}; out=$(curl -s -A "$ua" -w '\n%{http_code}' "https://$h$p"); code=$(echo "$out" | tail -1); b=$(echo "$out" | sed '$d')
    echo "$h$p UA=${ua%% *}: http=$code og:title=$(printf '%s' "$b" | grep -c 'og:title') twitter:card=$(printf '%s' "$b" | grep -c 'twitter:card') spa_root=$(printf '%s' "$b" | grep -c 'id="root"') entry=$(printf '%s' "$b" | grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -1)"
  done
done
```

### `w1-assets.mjs`  sha256 `34b5d47f4271e9dbb254e8620887f070880020e5edfd80efaf566ce615a08d49`

```js
// MAIN-B5 W1 served-asset receipt (read-only): the served HTML of both hosts, then its JS/CSS module graph followed
// from the actual served bytes (as in C7 R7's verify-live-assets). Prints per-file sha256 and a receipt sha256.
//   node w1-assets.mjs <out.json>
import fs from 'node:fs';
import crypto from 'node:crypto';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const get = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'Rora-MainB5-W1-receipt/1' }, redirect: 'manual', signal: AbortSignal.timeout(30000) }); return { status: r.status, type: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) }; };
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
```
