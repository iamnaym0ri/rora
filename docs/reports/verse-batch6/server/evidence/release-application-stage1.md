# VERSE-B6 Stage 1: release application receipt

Server agent, direct operator session on rora-Server. Run under the owner's one-time grant of 2026-10-22 ("OWNER GRANT, VERSE-B6 Stage 1"), which approves the bundle in proposal §3: P0, step 1, step 2 and step 3. The database items were pre-approved on 22 Oct (#96). Nothing went through the relay.

## Result

| | |
|---|---|
| **R** | `9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc` on `server/verse-b6-r` (`combined-source` #744). The deployed commit. This receipt is a docs commit after R |
| **API** | Railway deployment **`5a09f517-bfa8-4f2f-ad5c-edc20cd727ae`**: SUCCESS at 17:10:59Z, source R. `/health`: `deployedSha=R`, `status=ok`, every listed worker `ok` |
| **API rollback target** | Railway **`9df352ba-4d71-475d-8643-c57ab0c10e2e`** (`1805fe28`), the deployment P0 found active. **Never `446995f5`, `79b56524` or `4d2327da`** |
| **Step 1** | `VERSE_B6_2026-10-21_channel_access_grants.sql`: applied 08:09:54–08:09:57Z, verified 08:10Z (17/17 `t`, and service_role reads PASS over SQL and PostgREST) |
| **Step 2** | API deploy of R: attempt 1 (08:10:33Z) refused by Railway before any deployment was created; attempt 2 (17:06:08Z) PASS. Probes PASS at 17:11Z |
| **Step 3** | `VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql`: pre-check 0 groups; applied 17:11:33–17:11:35Z; verified 17:11:41Z (7/7 `t`, and service_role reads PASS over SQL and PostgREST) |
| **Unchanged** | API variables fingerprint `a5fa9f6777d306e3` before and after; every other Railway service unchanged; 0 automatic triggers. Website Vercel `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN` not touched. No environment variable, secret, worker or service setting changed. `main` not pushed |

## Timeline (UTC, 2026-10-22)

| Time | Event |
|---|---|
| 08:00 | Fetched R (`origin/server/verse-b6-r` = R). Extracted the proposal and the four SQL files from R; `sha256sum -c` all OK |
| 08:02 | P0: `/health` ok on `1805fe28`, 14/14 workers. **Railway readings failed**: the backend `.env` `BUILD_RAILWAY_TOKEN` answered "Not Authorized", and the Railway CLI login was invalid. **Stopped at P0** and told the owner |
| 08:03 | P0 catalog checks 2a–2d all `t` (read-only) |
| 08:08 | The owner logged in with `railway login --browserless`. **P0 rerun from the top: every reading matched** |
| 08:09:54–08:09:57 | **Step 1 applied** (`ON_ERROR_STOP=1`, one transaction) |
| 08:10:02 | Step 1 verified |
| 08:10:33 | **Step 2 attempt 1 refused by Railway**: "Deploys have been paused due to an upstream issue". No deployment was created |
| 08:11:33 | Rechecked: the API was unchanged (`9df352ba` the only active deployment, fingerprint unchanged, health ok on `1805fe28`) |
| 08:12 | Identified the cause: Railway's platform security incident (see Disclosures 1). Stopped and told the owner. The owner said "deploy when open" and will rotate credentials **after** the release |
| 08:18 | The owner replaced `BUILD_RAILWAY_TOKEN` with a new **project token**. Read-only test: every reading matched P0, fingerprint `a5fa9f6777d306e3` |
| 08:19–08:20 | Probe baselines on `1805fe28`: the public wall had no `share` (expected); the runtime probe through R's handler PASS |
| 08:16–17:03 | Watched status.railway.com. Hobby builds were not announced by 17:03 |
| 17:05:53 | The owner said "try once more". Pre-attempt readings matched P0; step 1 still verified 17/17 `t`; the checkout was at R |
| 17:06:08 | **Step 2 attempt 2** triggered `5a09f517` at 17:06:12. QUEUED, INITIALIZING 17:06:23, BUILDING 17:06:43, DEPLOYING 17:10:08, SUCCESS 17:10:59. The guard checks passed at 17:11:01 |
| 17:11:14 | Step 2 verified: `/health` `deployedSha=R`; both probes PASS |
| 17:11:26 | Step 3 pre-check: 0 duplicate groups; the index was absent |
| 17:11:33–17:11:35 | **Step 3 applied** |
| 17:11:41 | Step 3 verified |

## Disclosures and deviations

1. **Railway security incident.** On 21 Oct (status page entries from 07:24Z; security notice at 21:59Z) Railway reported that an unauthorized third party may have accessed customer environment variables, some of them decrypted. In response Railway:
   - invalidated every API token and OAuth session;
   - recommended rolling every environment variable stored in Railway;
   - re-enabled builds by plan: Enterprise, then Pro, then Hobby.

   This workspace is on the **HOBBY** plan. The incident is why:
   - the `.env` token failed at P0;
   - deploy attempt 1 was refused;
   - this release took about 9 hours.

   Attempt 2 at 17:06Z was accepted, before Railway had announced that Hobby builds were back. The owner will rotate credentials after this release. A separate, read-only exposure check during the session found that the database pooler (6543) and the Supabase gateway (8000) on rora-data-vps listen only on the Tailscale address, behind a firewall that admits Tailscale traffic only.
2. **Railway credentials used.**
   - The P0 rerun (08:08Z) used the owner's fresh CLI login (`Authorization: Bearer`).
   - From 08:18Z, including both readings around the deploy and the deploy itself, the tool used the owner's new **project token** (`Project-Access-Token` header).
   - The queries and the variables fingerprint key are the same as MAIN-B5's (`b5r/tools/fingerprint-key`), so `a5fa9f6777d306e3` compares like for like.
   - No token is printed anywhere.
3. **Step 2 took two attempts.**
   - Attempt 1 was refused by Railway's API before a deployment existed, so the API never changed. The stop-rule rollback covers a deploy that fails health or a probe, so none was run.
   - Attempt 2 ran on the owner's explicit instruction, with the same guarded method and inputs.
4. **Step 1 stayed applied for about 9 hours under the `1805fe28` API.** Proposal §3 and the migration header call this safe: "with no grants, every rule answers as today", and the deployed API never writes grants. `verse_chat_channel_grants` had 0 rows throughout.
5. **"Both function md5s changed exactly as proven."**
   - At P0, inside the read-only transaction, the migration's own `regexp_replace` (same anchor, same replacement) was applied to the live definitions. That predicted the md5s: attachment `82fb9f53540accf24519162e4c4c35dd`, media `d341e136f25e4cf7fc12a52b1e22e73d`.
   - After step 1 the live md5s equal both predictions.
   - Each grant clause occurs exactly once, the attachment function keeps its CRLF body, and both functions are still SECURITY DEFINER.
   - The purge md5 is unchanged (`9772ff20bb95261259ab035613c2f616`).
6. **Probe method.**
   - The **Showcase wall** probe is the deployed API itself: an anonymous `GET /verses/showcase/public/artwork/wall` (Verse 306, public). Before the deploy it carried no `share`. After, it carries `share.wallUrl = https://rorasocial.com/s/verse/306/artwork`.
   - The **Reader runtime** probe is R's own route handler for `GET /:id/reader/runtime`, imported from a checkout at R (`HEAD` and a clean `backend-logic` checked before each run). The owner is test account 50, of Verse 228, and the probe runs against production data.
     - This is the MAIN-B5 §5 method: no session is minted, and the session and rate-limit middleware are not run.
     - A write guard refuses every non-GET request. It allows only two RPCs, both `STABLE` in the live catalog: `allowed_contact_content_v1` (md5 `3d344a1f…`) and `lifecycle_hidden_subjects` (md5 `842723a8…`).
     - The probe binds to the deployment through `/health` `deployedSha=R`.
7. **Read-only reads beyond the grant's list**, all `BEGIN … READ ONLY … ROLLBACK` or API GETs, with no values printed:
   - the probe-target query (`probe-targets.sql`);
   - the RPC volatility check;
   - the Railway workspace plan;
   - the variable **names** per Railway service;
   - the data host's listening ports and firewall (for the owner's question about exposure).
8. **`/health` workers.** At 17:11:44Z the 12 essential workers and `poller` were listed, all `ok`. `drift` was not yet listed; earlier rounds recorded that it appears later.

## Rollback position

- **API:** Railway `9df352ba-4d71-475d-8643-c57ab0c10e2e` (`1805fe28`), by the same guarded `serviceInstanceDeployV2` method. **Never `446995f5`, `79b56524` or `4d2327da`.**
- **After an API rollback**, run these at once and in this order:
  1. `VERSE_B6_2026-10-21_verse_report_open_uniqueness.rollback.sql` (`0d275188…`);
  2. `VERSE_B6_2026-10-21_channel_access_grants.rollback.sql` (`370c1675…`).

  Ids already cleared by Q11 stay cleared.
- **After the owner's credential rotation and redeploy**, re-read the rollback target. `9df352ba` carries the pre-rotation variables.

## Hashes

| File | sha256 |
|---|---|
| `docs/reports/verse-batch6/server/release-proposal-stage1.md` at R | `ee677efb7cdceaf9c32342bac912859ca62090e207948d46ad65912b65bae439` |
| `VERSE_B6_2026-10-21_channel_access_grants.sql` | `6f383961acd21599ab87c3acd24cfa3180947683f19d925aed9cb0682f2b2d92` |
| `VERSE_B6_2026-10-21_channel_access_grants.rollback.sql` | `370c1675ef471b7de270f680290762cf31265e92764651dcea6e3682f53856c1` |
| `VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql` | `d41a871bd14dca75dec8939f125010c1566ae011784d13a2e3e9b23cf44adb59` |
| `VERSE_B6_2026-10-21_verse_report_open_uniqueness.rollback.sql` | `0d275188b8752bc42ba3f1998836a3169b0018287506055f115613be04b90d8f` |

The read-only check files and tools are hashed in Appendix B.

| Function (live md5) | Before step 1 (= fixture) | After step 1 |
|---|---|---|
| `assert_channel_hub_attachment_write_authority(bigint×5)` | `7775f70432aaef01beeffcce35a0f663` | `82fb9f53540accf24519162e4c4c35dd` (= predicted) |
| `authorize_owned_media_v4(uuid,bigint)` | `89e83a5ba6aea0cbef51894c2e01d556` | `d341e136f25e4cf7fc12a52b1e22e73d` (= predicted) |
| `purge_account_database_v2(bigint,uuid,jsonb,text)` | `9772ff20bb95261259ab035613c2f616` | unchanged |

## Not done (outside the grant)

- `main` was not pushed or merged.
- No website deploy.
- No phone action.
- No social write: no sends, likes, comments, reports, shares, joins or join requests.
- No environment variable, secret, worker or service setting changed.
- No SQL beyond P0, steps 1 and 3 and their read-only checks.
- No rollback (no stop rule triggered after a deploy).
- The named follow-ups were not started: the wider deletion census, the Main post 500 and L13.

## Next

1. The owner records `backend-live` and posts the say line to the board.
2. The server verifies read-only (`deploy-verified`).
3. Both phones install exactly R in place (#565).
4. The owner looks at the Verses on the phones for final acceptance (B6-1.26).
5. Separately, the owner rotates the credentials (Disclosures 1).

## Appendix A: session logs, verbatim, in order

Each block is the file the command wrote with `tee`. Timestamps are UTC, except the backend logger's local time (PDT) on stderr lines.

### logs/P0-railway.txt

````text
### P0 Railway/health 2026-10-22T08:02:45Z
$ node rel.mjs health
{"at":"2026-10-22T08:02:45.701Z","health":{"httpStatus":200,"status":"ok","deployedSha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","version":"1805fe285885","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","drift":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-22T08:01:03.495Z","lastSucceededAt":"2026-10-22T08:01:03.576Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1265,"successRuns":1265}}}
$ node rel.mjs rail
{"at":"2026-10-22T08:02:46.158Z","step":"FAIL","error":"Railway request failed: Not Authorized"}
$ node rel.mjs envnames RORA_VERIFIER_KEY_ACTIVE RORA_VERIFIER_KEY_K1
{"at":"2026-10-22T08:02:46.538Z","step":"FAIL","error":"Railway request failed: Not Authorized"}
$ node rel.mjs dep 9df352ba-4d71-475d-8643-c57ab0c10e2e
{"at":"2026-10-22T08:02:47.026Z","step":"FAIL","error":"Railway request failed: Not Authorized"}
````

### logs/P0-catalog.txt

````text
### P0 catalog 2026-10-22T08:03:43Z
$ psql.sh -ver p0-readonly.sql   (REPEATABLE READ READ ONLY; SHOW transaction_read_only; ...; ROLLBACK)
p0-readonly.sql sha256 9a460da50c513386eac68c4f1001721ad33e5f751ab64d8b132355ae1693e063
on
2a attach md5 = fixture|t|7775f70432aaef01beeffcce35a0f663
2a media md5 = fixture|t|89e83a5ba6aea0cbef51894c2e01d556
2b no member with two pending requests for one channel|t|0 duplicate groups
2c purge md5 = 9772ff20bb95261259ab035613c2f616|t|9772ff20bb95261259ab035613c2f616
2d no duplicate open member reports (sr6-address §3 query)|t|0 duplicate groups
ctx grants table absent|t|absent
ctx approve fn absent|t|
ctx old request key present|t|
ctx one-pending index absent|t|
ctx report uniq index absent|t|
ctx rows|t|0 access requests; 0 moderation reports
ctx attach anchor occurs once|t|
ctx media anchor occurs once|t|
ctx predicted attach md5 after step 1|t|82fb9f53540accf24519162e4c4c35dd
ctx predicted media md5 after step 1|t|d341e136f25e4cf7fc12a52b1e22e73d
ctx server|t|17.6 as postgres
exit=0
$ sha256sum -c SQL.sha256
release-proposal-stage1.md: OK
VERSE_B6_2026-10-21_channel_access_grants.sql: OK
VERSE_B6_2026-10-21_channel_access_grants.rollback.sql: OK
VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql: OK
VERSE_B6_2026-10-21_verse_report_open_uniqueness.rollback.sql: OK
````

### logs/P0-railway-rerun.txt

````text
### P0 rerun, Railway/health 2026-10-22T08:08:54Z  (RAIL_TOKEN=cli: the owner's fresh Railway CLI login)
$ node rel.mjs health
{"at":"2026-10-22T08:08:55.334Z","health":{"httpStatus":200,"status":"ok","deployedSha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","version":"1805fe285885","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","drift":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-22T08:07:03.484Z","lastSucceededAt":"2026-10-22T08:07:03.560Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1268,"successRuns":1268}}}
$ node rel.mjs rail
{"at":"2026-10-22T08:08:56.532Z","automaticApiTriggers":0,"api":{"latest":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z"},"active":[{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"a5fa9f6777d306e3"}
$ node rel.mjs envnames RORA_VERIFIER_KEY_ACTIVE RORA_VERIFIER_KEY_K1
{"at":"2026-10-22T08:08:57.045Z","names":{"RORA_VERIFIER_KEY_ACTIVE":true,"RORA_VERIFIER_KEY_K1":true}}
$ node rel.mjs dep 9df352ba-4d71-475d-8643-c57ab0c10e2e
{"at":"2026-10-22T08:08:57.638Z","deployment":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z","canRollback":true}}
````

### logs/P0-catalog-rerun.txt

````text
### P0 rerun, catalog 2026-10-22T08:09:11Z
$ psql.sh -ver p0-readonly.sql
p0-readonly.sql sha256 9a460da50c513386eac68c4f1001721ad33e5f751ab64d8b132355ae1693e063
on
2a attach md5 = fixture|t|7775f70432aaef01beeffcce35a0f663
2a media md5 = fixture|t|89e83a5ba6aea0cbef51894c2e01d556
2b no member with two pending requests for one channel|t|0 duplicate groups
2c purge md5 = 9772ff20bb95261259ab035613c2f616|t|9772ff20bb95261259ab035613c2f616
2d no duplicate open member reports (sr6-address §3 query)|t|0 duplicate groups
ctx grants table absent|t|absent
ctx approve fn absent|t|
ctx old request key present|t|
ctx one-pending index absent|t|
ctx report uniq index absent|t|
ctx rows|t|0 access requests; 0 moderation reports
ctx attach anchor occurs once|t|
ctx media anchor occurs once|t|
ctx predicted attach md5 after step 1|t|82fb9f53540accf24519162e4c4c35dd
ctx predicted media md5 after step 1|t|d341e136f25e4cf7fc12a52b1e22e73d
ctx server|t|17.6 as postgres
exit=0
$ sha256sum -c SQL.sha256
release-proposal-stage1.md: OK
VERSE_B6_2026-10-21_channel_access_grants.sql: OK
VERSE_B6_2026-10-21_channel_access_grants.rollback.sql: OK
VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql: OK
VERSE_B6_2026-10-21_verse_report_open_uniqueness.rollback.sql: OK
````

### logs/step1.txt

````text
### Step 1 apply 2026-10-22T08:09:54Z
$ sha256sum -c (the grant's line for VERSE_B6_2026-10-21_channel_access_grants.sql)
VERSE_B6_2026-10-21_channel_access_grants.sql: OK
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f VERSE_B6_2026-10-21_channel_access_grants.sql   (psql 17 via docker postgres:17)
BEGIN
SET
CREATE TABLE
CREATE INDEX
ALTER TABLE
REVOKE
REVOKE
GRANT
ALTER TABLE
CREATE INDEX
CREATE FUNCTION
REVOKE
GRANT
DO
DO
COMMIT
## apply exit=0 at 2026-10-22T08:09:57Z
````

### logs/step1-verify.txt

````text
### Step 1 verify 2026-10-22T08:10:02Z
$ psql.sh -ver step1-verify.sql   (REPEATABLE READ READ ONLY; SHOW transaction_read_only; ...; ROLLBACK)
step1-verify.sql sha256 52986a61f61fcedee6cdb1ba89103f29067e8ce0a6a9e33f6010c865fb34f3e3
on
s1 grants table exists, RLS on|t|verse_chat_channel_grants
s1 table privileges: service_role SELECT,UPDATE only|t|service_role:SELECT service_role:UPDATE
s1 table privileges: none for anon, authenticated, PUBLIC|t|owner postgres
s1 sequence: no privileges for anon, authenticated, service_role|t|
s1 RLS policies on grants table (none expected; service_role bypasses RLS)|t|0 policies
s1 attach md5 = predicted 82fb9f53540accf24519162e4c4c35dd|t|82fb9f53540accf24519162e4c4c35dd
s1 media md5 = predicted d341e136f25e4cf7fc12a52b1e22e73d|t|d341e136f25e4cf7fc12a52b1e22e73d
s1 attach: grant clause once, CRLF body kept|t|
s1 media: grant clause once|t|
s1 both authorities still SECURITY DEFINER|t|assert_channel_hub_attachment_write_authority=true authorize_owned_media_v4=true
s1 purge md5 unchanged 9772ff20bb95261259ab035613c2f616|t|
s1 new partial index verse_chat_channel_grants_member_idx|t|CREATE INDEX verse_chat_channel_grants_member_idx ON public.verse_chat_channel_grants USING btree (verse_id, user_id) WHERE (status = 'active'::text)
s1 one-pending unique partial index on requests|t|CREATE UNIQUE INDEX verse_channel_access_requests_one_pending ON public.verse_channel_access_requests USING btree (channel_id, user_id) WHERE (status = 'pending'::text)
s1 old UNIQUE (channel_id,user_id,status) constraint dropped|t|
s1 approve fn: SECURITY DEFINER, EXECUTE service_role only|t|postgres=X/postgres service_role=X/postgres
s1 grants rows (none written by the migration)|t|0 rows
s1 D-066 SQL read as service_role|t|count=0 as service_role
exit=0
$ node rest-read.mjs verse_chat_channel_grants id   (D-066: the backend service role through PostgREST, GET only)
{"at":"2026-10-22T08:10:06.820Z","call":"service_role (PostgREST): from('verse_chat_channel_grants').select('id', {count:'exact'}).limit(1)","status":200,"rows":0,"count":0,"error":null,"result":"PASS"}
exit=0
````

### logs/step2-deploy.txt

````text
### Step 2 deploy 2026-10-22T08:10:23Z  (RAIL_TOKEN=cli)
$ node rel.mjs deploy 9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc 9df352ba-4d71-475d-8643-c57ab0c10e2e 1805fe28588588fc8b744c73ba0c0ca0f8d701da
{"at":"2026-10-22T08:10:31.099Z","step":"preconditions","source":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","prior":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z","canRollback":true},"varsBefore":"a5fa9f6777d306e3","health":{"status":"ok","deployedSha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da"}}
{"at":"2026-10-22T08:10:33.340Z","step":"FAIL","error":"Railway request failed: Deploys have been paused due to an upstream issue"}
exit=1
````

### logs/step2-refused-state.txt

````text
### Post step-2 refusal state 2026-10-22T08:11:33Z
$ node rel.mjs health
{"at":"2026-10-22T08:11:34.048Z","health":{"httpStatus":200,"status":"ok","deployedSha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","version":"1805fe285885","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","drift":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-22T08:11:03.566Z","lastSucceededAt":"2026-10-22T08:11:03.646Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1270,"successRuns":1270}}}
$ node rel.mjs rail
{"at": "2026-10-22T08:11:36.100Z", "automaticApiTriggers": 0, "api": {"latest": {"id": "9df352ba-4d71-475d-8643-c57ab0c10e2e", "status": "SUCCESS", "sha": "1805fe28588588fc8b744c73ba0c0ca0f8d701da", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-20T13:55:25.366Z"}, "active": [{"id": "9df352ba-4d71-475d-8643-c57ab0c10e2e", "status": "SUCCESS", "sha": "1805fe28588588fc8b744c73ba0c0ca0f8d701da", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-20T13:55:25.366Z"}]}, "apiVariablesFingerprint": "a5fa9f6777d306e3"}
````

### logs/new-token-test.txt

````text
### New BUILD_RAILWAY_TOKEN (owner replaced it in the backend .env) read-only test 2026-10-22T08:18:31Z
$ node rel.mjs rail
{"at": "2026-10-22T08:18:32.292Z", "step": "FAIL", "error": "Railway request failed: Not Authorized"}
$ node rel.mjs envnames RORA_VERIFIER_KEY_ACTIVE RORA_VERIFIER_KEY_K1
{"at":"2026-10-22T08:18:32.672Z","step":"FAIL","error":"Railway request failed: Not Authorized"}
$ node rel.mjs dep 9df352ba-4d71-475d-8643-c57ab0c10e2e
{"at":"2026-10-22T08:18:33.070Z","step":"FAIL","error":"Railway request failed: Not Authorized"}
### Project token (Project-Access-Token header) read-only test 2026-10-22T08:18:55Z
$ node rel.mjs rail
{"at": "2026-10-22T08:18:56.712Z", "automaticApiTriggers": 0, "api": {"latest": {"id": "9df352ba-4d71-475d-8643-c57ab0c10e2e", "status": "SUCCESS", "sha": "1805fe28588588fc8b744c73ba0c0ca0f8d701da", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-20T13:55:25.366Z"}, "active": [{"id": "9df352ba-4d71-475d-8643-c57ab0c10e2e", "status": "SUCCESS", "sha": "1805fe28588588fc8b744c73ba0c0ca0f8d701da", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-20T13:55:25.366Z"}]}, "apiVariablesFingerprint": "a5fa9f6777d306e3"}
$ node rel.mjs envnames RORA_VERIFIER_KEY_ACTIVE RORA_VERIFIER_KEY_K1
{"at":"2026-10-22T08:18:57.158Z","names":{"RORA_VERIFIER_KEY_ACTIVE":true,"RORA_VERIFIER_KEY_K1":true}}
$ node rel.mjs dep 9df352ba-4d71-475d-8643-c57ab0c10e2e
{"at":"2026-10-22T08:18:57.697Z","deployment":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z","canRollback":true}}
````

### logs/probe-targets.txt

````text
on
showcase|306|artwork|public|active|28|active
showcase|299|my-beautiful-verse|public|active|28|active
showcase|311|d-ppqkncbf|invite_only|discarded|276|active
showcase|308|d-vvbxbngn|invite_only|discarded|28|active
showcase|292|e2e-mtnj9zke-gallery|invite_only|active|50|active
showcase|242|vramsz3egzn4|invite_only|discarded|50|active
showcase|241|vramsz3egzn3|invite_only|discarded|50|active
showcase|240|vramsz3egzn2|invite_only|discarded|50|active
reader|291|e2e-mtnj9zke-reader|invite_only|active|50|active
reader|229|the-long-field-g6tmc|invite_only|active|50|active
reader|228|quiet-machines-g6tmc|unlisted|active|50|active
reader|227|the-salt-line-g6tmc|invite_only|active|50|active
reader|220|the-long-field-6n89b|invite_only|active|50|active
reader|219|quiet-machines-6n89b|unlisted|active|50|active
reader|218|the-salt-line-6n89b|invite_only|active|50|active
reader|303|my-liblary|public|active|28|active
reader|237|publisher|invite_only|active|28|active
reader|213|anotherr-r|invite_only|active|28|active
reader|212|reader-alt-layout|invite_only|active|28|active
reader|190|arch|invite_only|active|28|active
````

### logs/rpc-volatility.txt

````text
on
lifecycle_hidden_subjects(text,text[])|s|t|842723a8812283b1ebc2010f02767f33
allowed_contact_content_v1(bigint,text,text[])|s|t|3d344a1f19a07a9b8fcaad36b7bda5a1
````

### logs/probe-baseline.txt

````text
### Probe baseline BEFORE step 2 (API on 1805fe28) 2026-10-22T08:19:08Z
$ node --env-file=<backend .env> probe-b6.mjs <rora-main-b4 at R>/backend-logic artwork 228 50
{"at":"2026-10-22T08:19:09.105Z","probe":"GET /verses/showcase/public/artwork/wall (deployed API, anonymous)","status":200,"cacheControl":"public, max-age=30","cfCache":"DYNAMIC","keys":["capabilities","identity","layoutKey","meta","nextCursor","ok","presentation","summary","verseSlug","viewer","works"],"share":null,"works":0,"result":"FAIL"}
[01:19:09.161] INFO: Supabase client initialized
    service: "rora-backend"
    keyType: "service_role"
    host: "rora-data-vps.tail3e8e6b.ts.net:8000"
    requestTimeoutMs: 10000
{"at":"2026-10-22T08:19:10.150Z","probe":"GET /verses/228/reader/runtime, owner 50 (R's handler, no session)","handler":"verseArch/recipes/readerRoutes.js GET /:id/reader/runtime","status":200,"verseId":228,"operations":{"keyedCreateReplay":true},"canManageWorks":true,"keys":["capabilities","identity","operations","recipeInstanceId","setup","share","verseId","viewer"],"error":null,"code":null,"result":"PASS"}
{"at":"2026-10-22T08:19:10.150Z","guardOnClient":false,"http":{"GET supabase/rest/v1/verse_memberships":2,"GET supabase/rest/v1/verse_recipe_instances":1,"GET supabase/rest/v1/verses":1,"GET supabase/rest/v1/verse_sub_accounts":2,"GET supabase/rest/v1/rora_posts":3,"GET supabase/rest/v1/verse_resources":1,"GET supabase/rest/v1/verse_setup_tasks":1,"POST supabase/rest/v1/rpc/allowed_contact_content_v1":1},"blocked":["POST supabase/rest/v1/rpc/allowed_contact_content_v1"],"summary":["FAIL","PASS"]}
[01:19:10.148] WARN: Reader setup could not be read
    service: "rora-backend"
    verseId: 228
    where: "reader.runtime.setup"
    err: {
      "type": "Error",
      "code": "contact_authority_unavailable",
      "frames": [
        "at filterContactContent (contactBoundary.js:9:32)",
        "at async (readerRoutes.js:64:21)"
      ]
    }
exit=1
````

### logs/probe-baseline.err

````text
(node:1003490) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///home/iamnaym0ri/projects/rora-main-b4/shared/auth/birthdayPolicy.js is not specified and it doesn't parse as CommonJS.
Reparsing as ES module because module syntax was detected. This incurs a performance overhead.
To eliminate this warning, add "type": "module" to /home/iamnaym0ri/projects/rora-main-b4/package.json.
(Use `node --trace-warnings ...` to show where the warning was created)
````

### logs/probe-baseline2.txt

````text
### Probe baseline 2 BEFORE step 2, allow-list allowed_contact_content_v1 (STABLE) 2026-10-22T08:19:42Z
{"at":"2026-10-22T08:19:42.916Z","probe":"GET /verses/showcase/public/artwork/wall (deployed API, anonymous)","status":200,"cacheControl":"public, max-age=30","cfCache":"DYNAMIC","keys":["capabilities","identity","layoutKey","meta","nextCursor","ok","presentation","summary","verseSlug","viewer","works"],"share":null,"works":0,"result":"FAIL"}
[01:19:42.971] INFO: Supabase client initialized
    service: "rora-backend"
    keyType: "service_role"
    host: "rora-data-vps.tail3e8e6b.ts.net:8000"
    requestTimeoutMs: 10000
{"at":"2026-10-22T08:19:47.028Z","probe":"GET /verses/228/reader/runtime, owner 50 (R's handler, no session)","handler":"verseArch/recipes/readerRoutes.js GET /:id/reader/runtime","status":200,"verseId":228,"operations":{"keyedCreateReplay":true},"canManageWorks":true,"keys":["capabilities","identity","operations","recipeInstanceId","setup","share","verseId","viewer"],"error":null,"code":null,"result":"PASS"}
{"at":"2026-10-22T08:19:47.029Z","allowedRpc":["allowed_contact_content_v1"],"guardOnClient":false,"http":{"GET supabase/rest/v1/verse_memberships":2,"GET supabase/rest/v1/verse_recipe_instances":1,"GET supabase/rest/v1/verses":1,"GET supabase/rest/v1/verse_sub_accounts":2,"GET supabase/rest/v1/rora_posts":3,"GET supabase/rest/v1/verse_resources":1,"GET supabase/rest/v1/verse_setup_tasks":1,"POST supabase/rest/v1/rpc/allowed_contact_content_v1":1,"POST supabase/rest/v1/rpc/lifecycle_hidden_subjects":1},"blocked":["POST supabase/rest/v1/rpc/lifecycle_hidden_subjects"],"summary":["FAIL","PASS"]}
[01:19:47.026] WARN: Reader setup could not be read
    service: "rora-backend"
    verseId: 228
    where: "reader.runtime.setup"
    err: {
      "type": "Error",
      "code": "lifecycle_state_unavailable",
      "frames": [
        "at hiddenSubjectIds (lifecycleVisibility.js:13:36)"
      ]
    }
exit=1
````

### logs/probe-baseline2.err

````text
(node:1003783) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///home/iamnaym0ri/projects/rora-main-b4/shared/auth/birthdayPolicy.js is not specified and it doesn't parse as CommonJS.
Reparsing as ES module because module syntax was detected. This incurs a performance overhead.
To eliminate this warning, add "type": "module" to /home/iamnaym0ri/projects/rora-main-b4/package.json.
(Use `node --trace-warnings ...` to show where the warning was created)
````

### logs/probe-baseline3.txt

````text
### Probe baseline 3 BEFORE step 2, allow-list allowed_contact_content_v1,lifecycle_hidden_subjects (both STABLE) 2026-10-22T08:20:03Z
{"at":"2026-10-22T08:20:04.643Z","probe":"GET /verses/showcase/public/artwork/wall (deployed API, anonymous)","status":200,"cacheControl":"public, max-age=30","cfCache":"DYNAMIC","keys":["capabilities","identity","layoutKey","meta","nextCursor","ok","presentation","summary","verseSlug","viewer","works"],"share":null,"works":0,"result":"FAIL"}
[01:20:04.702] INFO: Supabase client initialized
    service: "rora-backend"
    keyType: "service_role"
    host: "rora-data-vps.tail3e8e6b.ts.net:8000"
    requestTimeoutMs: 10000
{"at":"2026-10-22T08:20:08.804Z","probe":"GET /verses/228/reader/runtime, owner 50 (R's handler, no session)","handler":"verseArch/recipes/readerRoutes.js GET /:id/reader/runtime","status":200,"verseId":228,"operations":{"keyedCreateReplay":true},"canManageWorks":true,"keys":["capabilities","identity","operations","recipeInstanceId","setup","share","verseId","viewer"],"error":null,"code":null,"result":"PASS"}
{"at":"2026-10-22T08:20:08.805Z","allowedRpc":["allowed_contact_content_v1","lifecycle_hidden_subjects"],"guardOnClient":false,"http":{"GET supabase/rest/v1/verse_memberships":2,"GET supabase/rest/v1/verse_recipe_instances":1,"GET supabase/rest/v1/verses":1,"GET supabase/rest/v1/verse_sub_accounts":2,"GET supabase/rest/v1/rora_posts":3,"GET supabase/rest/v1/verse_resources":1,"GET supabase/rest/v1/verse_setup_tasks":1,"POST supabase/rest/v1/rpc/allowed_contact_content_v1":2,"POST supabase/rest/v1/rpc/lifecycle_hidden_subjects":2,"GET supabase/rest/v1/moderation_subject_state":2,"GET supabase/rest/v1/content_reports":2},"blocked":[],"summary":["FAIL","PASS"]}
exit=1
````

### logs/probe-baseline3.err

````text
(node:1004037) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///home/iamnaym0ri/projects/rora-main-b4/shared/auth/birthdayPolicy.js is not specified and it doesn't parse as CommonJS.
Reparsing as ES module because module syntax was detected. This incurs a performance overhead.
To eliminate this warning, add "type": "module" to /home/iamnaym0ri/projects/rora-main-b4/package.json.
(Use `node --trace-warnings ...` to show where the warning was created)
````

### logs/pre-attempt2.txt

````text
### Pre-attempt-2 readings 2026-10-22T17:05:53Z  (project token)
$ node rel.mjs health
{"at":"2026-10-22T17:05:54.103Z","health":{"httpStatus":200,"status":"ok","deployedSha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","version":"1805fe285885","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_reco
$ node rel.mjs rail
{"at": "2026-10-22T17:05:55.285Z", "automaticApiTriggers": 0, "api": {"latest": {"id": "9df352ba-4d71-475d-8643-c57ab0c10e2e", "status": "SUCCESS", "sha": "1805fe28588588fc8b744c73ba0c0ca0f8d701da", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-20T13:55:25.366Z"}, "active": [{"id": "9df352ba-4d71-475d-8643-c57ab0c10e2e", "status": "SUCCESS", "sha": "1805fe28588588fc8b744c73ba0c0ca0f8d701da", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-20T13:55:25.366Z"}]}, "apiVariablesFingerprint": "a5fa9f6777d306e3"}
$ node rel.mjs envnames RORA_VERIFIER_KEY_ACTIVE RORA_VERIFIER_KEY_K1
{"at":"2026-10-22T17:05:55.971Z","names":{"RORA_VERIFIER_KEY_ACTIVE":true,"RORA_VERIFIER_KEY_K1":true}}
````

### logs/step2-deploy-attempt2.txt

````text
### Step 2 deploy, attempt 2 (owner: "try once more") 2026-10-22T17:06:08Z  (project token)
$ node rel.mjs deploy 9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc 9df352ba-4d71-475d-8643-c57ab0c10e2e 1805fe28588588fc8b744c73ba0c0ca0f8d701da
{"at":"2026-10-22T17:06:10.447Z","step":"preconditions","source":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","prior":{"id":"9df352ba-4d71-475d-8643-c57ab0c10e2e","status":"SUCCESS","sha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-20T13:55:25.366Z","canRollback":true},"varsBefore":"a5fa9f6777d306e3","health":{"status":"ok","deployedSha":"1805fe28588588fc8b744c73ba0c0ca0f8d701da"}}
{"at":"2026-10-22T17:06:12.689Z","step":"triggered","deploymentId":"5a09f517-bfa8-4f2f-ad5c-edc20cd727ae","source":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc"}
{"at":"2026-10-22T17:06:12.879Z","step":"status","deployment":{"id":"5a09f517-bfa8-4f2f-ad5c-edc20cd727ae","status":"QUEUED","sha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-22T17:06:11.780Z","canRollback":false}}
{"at":"2026-10-22T17:06:23.099Z","step":"status","deployment":{"id":"5a09f517-bfa8-4f2f-ad5c-edc20cd727ae","status":"INITIALIZING","sha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-22T17:06:11.780Z","canRollback":false}}
{"at":"2026-10-22T17:06:43.601Z","step":"status","deployment":{"id":"5a09f517-bfa8-4f2f-ad5c-edc20cd727ae","status":"BUILDING","sha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-22T17:06:11.780Z","canRollback":false}}
{"at":"2026-10-22T17:10:08.490Z","step":"status","deployment":{"id":"5a09f517-bfa8-4f2f-ad5c-edc20cd727ae","status":"DEPLOYING","sha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-22T17:06:11.780Z","canRollback":false}}
{"at":"2026-10-22T17:10:59.850Z","step":"status","deployment":{"id":"5a09f517-bfa8-4f2f-ad5c-edc20cd727ae","status":"SUCCESS","sha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-22T17:06:11.780Z","canRollback":true}}
{"at":"2026-10-22T17:11:01.253Z","step":"PASS","deploymentId":"5a09f517-bfa8-4f2f-ad5c-edc20cd727ae","deployment":{"id":"5a09f517-bfa8-4f2f-ad5c-edc20cd727ae","status":"SUCCESS","sha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-22T17:06:11.780Z","canRollback":true},"health":{"httpStatus":200,"status":"ok","deployedSha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","version":"9a2ca7cc1890","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-22T17:10:43.855Z","lastSucceededAt":"2026-10-22T17:10:43.943Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1,"successRuns":1}},"varsUnchanged":true,"unrelatedUnchanged":true,"automaticApiTriggers":0}
exit=0
````

### logs/step2-verify.txt

````text
### Step 2 verify 2026-10-22T17:11:14Z
$ node rel.mjs health
{"at":"2026-10-22T17:11:15.022Z","health":{"httpStatus":200,"status":"ok","deployedSha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","version":"9a2ca7cc1890","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","poller":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-22T17:10:43.855Z","lastSucceededAt":"2026-10-22T17:10:43.943Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1,"successRuns":1}}}
$ node --env-file=<backend .env> probe-b6.mjs <rora-main-b4 at R>/backend-logic artwork 228 50 allowed_contact_content_v1,lifecycle_hidden_subjects
{"at":"2026-10-22T17:11:15.996Z","probe":"GET /verses/showcase/public/artwork/wall (deployed API, anonymous)","status":200,"cacheControl":"public, max-age=30","cfCache":"DYNAMIC","keys":["capabilities","identity","layoutKey","meta","nextCursor","ok","presentation","share","summary","verseSlug","viewer","works"],"share":{"wallUrl":"https://rorasocial.com/s/verse/306/artwork"},"works":0,"result":"PASS"}
[10:11:16.048] INFO: Supabase client initialized
    service: "rora-backend"
    keyType: "service_role"
    host: "rora-data-vps.tail3e8e6b.ts.net:8000"
    requestTimeoutMs: 10000
{"at":"2026-10-22T17:11:20.623Z","probe":"GET /verses/228/reader/runtime, owner 50 (R's handler, no session)","handler":"verseArch/recipes/readerRoutes.js GET /:id/reader/runtime","status":200,"verseId":228,"operations":{"keyedCreateReplay":true},"canManageWorks":true,"keys":["capabilities","identity","operations","recipeInstanceId","setup","share","verseId","viewer"],"error":null,"code":null,"result":"PASS"}
{"at":"2026-10-22T17:11:20.624Z","allowedRpc":["allowed_contact_content_v1","lifecycle_hidden_subjects"],"guardOnClient":false,"http":{"GET supabase/rest/v1/verse_memberships":2,"GET supabase/rest/v1/verse_recipe_instances":1,"GET supabase/rest/v1/verses":1,"GET supabase/rest/v1/verse_sub_accounts":2,"GET supabase/rest/v1/rora_posts":3,"GET supabase/rest/v1/verse_resources":1,"GET supabase/rest/v1/verse_setup_tasks":1,"POST supabase/rest/v1/rpc/allowed_contact_content_v1":2,"POST supabase/rest/v1/rpc/lifecycle_hidden_subjects":2,"GET supabase/rest/v1/moderation_subject_state":2,"GET supabase/rest/v1/content_reports":2},"blocked":[],"summary":["PASS","PASS"]}
exit=0
````

### logs/step2-probes.err

````text
(node:1036029) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///home/iamnaym0ri/projects/rora-main-b4/shared/auth/birthdayPolicy.js is not specified and it doesn't parse as CommonJS.
Reparsing as ES module because module syntax was detected. This incurs a performance overhead.
To eliminate this warning, add "type": "module" to /home/iamnaym0ri/projects/rora-main-b4/package.json.
(Use `node --trace-warnings ...` to show where the warning was created)
````

### logs/step3-precheck.txt

````text
### Step 3 pre-check 2026-10-22T17:11:26Z
$ psql.sh -ver step3-precheck.sql
step3-precheck.sql sha256 79de8180d2727ac58d6e13d0d164a4d73c7e34610bd37a94db24fcecc7c69d03
on
s3 pre-check: no duplicate open member reports|t|0 duplicate groups
s3 pre-check: index not yet present|t|
exit=0
````

### logs/step3.txt

````text
### Step 3 apply 2026-10-22T17:11:33Z
$ sha256sum -c (the grant's line for VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql)
VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql: OK
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql   (psql 17 via docker postgres:17)
BEGIN
SET
CREATE INDEX
COMMIT
## apply exit=0 at 2026-10-22T17:11:35Z
````

### logs/step3-verify.txt

````text
### Step 3 verify 2026-10-22T17:11:41Z
$ psql.sh -ver step3-verify.sql   (REPEATABLE READ READ ONLY; SHOW transaction_read_only; ...; ROLLBACK)
step3-verify.sql sha256 2ff8fc7512d94a7ffdec7556819b145c9cc2d10493623b402e1d3ed13663d982
on
s3 index unique|t|
s3 index NULLS NOT DISTINCT|t|
s3 index valid and partial|t|
s3 index definition as proposed|t|CREATE UNIQUE INDEX verse_moderation_reports_open_member_target_uniq ON public.verse_moderation_reports USING btree (verse_id, reporter_user_id, target_type, channel_id, room_id, message_id, reported_user_id) NULLS NOT DISTINCT WHERE ((reporter_type = 'user'::text) AND (status = ANY (ARRAY['open'::text, 'reviewing'::text, 'escalated'::text])))
s3 rows unchanged|t|0 moderation reports
s3 step 1 still in place (both md5s, grants table)|t|
s3 SQL read as service_role|t|count=0 as service_role
exit=0
$ node rest-read.mjs verse_moderation_reports id   (the backend service role through PostgREST, GET only)
{"at":"2026-10-22T17:11:43.763Z","call":"service_role (PostgREST): from('verse_moderation_reports').select('id', {count:'exact'}).limit(1)","status":200,"rows":0,"count":0,"error":null,"result":"PASS"}
exit=0
$ node rel.mjs health
{"at":"2026-10-22T17:11:44.184Z","health":{"httpStatus":200,"status":"ok","deployedSha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","version":"9a2ca7cc1890","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","poller":"ok"}
````

### logs/status-watch.txt

````text
watch start 2026-10-22T08:16:18Z
October 22, 08:01 UTC
CHANGED 2026-10-22T08:46:31Z
Railway Platform Outage
There is no change since our last update. Many deployments are still queued, and wait times may be longer than earlier. To avoid adding to the wait, please do not trigger the same deployment more than once. We are continuing to work on bringing deployment times back to normal.
Builds remain available for Pro and Enterprise workspaces. We are continuing to work on enabling builds for Hobby, then Free and Trial.
We will provide another update by 09:30 UTC at the latest.
October 22, 08:44 UTC
watch start 2026-10-22T08:46:42Z
October 22, 08:44 UTC
CHANGED 2026-10-22T09:29:00Z
Railway Platform Outage
Some builds are failing more often than usual, and we are working to bring error rates back down. Many deployments are also still queued, and wait times remain longer than usual. To avoid adding to the wait, please do not trigger the same deployment more than once.
Builds remain available for Pro and Enterprise workspaces. We are continuing to work on enabling builds for Hobby, then Free and Trial.
We will provide another update by 10:15 UTC at the latest.
October 22, 09:28 UTC
watch start 2026-10-22T09:29:19Z
October 22, 09:28 UTC
CHANGED 2026-10-22T10:17:45Z
Railway Platform Outage
There is no change since our last update. Some builds are still failing more often than usual, and many deployments remain queued with longer than usual wait times. We are continuing to work on both.
Builds remain available for Pro and Enterprise workspaces. We are continuing to work on enabling builds for Hobby, then Free and Trial.
We will provide another update by 11:00 UTC at the latest.
October 22, 10:15 UTC
watch start 2026-10-22T10:18:02Z
October 22, 10:15 UTC
CHANGED 2026-10-22T11:03:28Z
Railway Platform Outage
The number of queued deployments has stopped growing, and queued deployments are now starting, though more slowly than usual. To avoid adding to the wait, please do not trigger the same deployment more than once. We are also continuing to work on build error rates.
Builds remain available for Pro and Enterprise workspaces. We are continuing to work on enabling builds for Hobby, then Free and Trial.
We will provide another update by 11:45 UTC at the latest.
October 22, 11:01 UTC
watch start 2026-10-22T11:03:44Z
October 22, 11:01 UTC
CHANGED 2026-10-22T11:49:02Z
Railway Platform Outage
Deployment wait times are coming down as we work through the queue, though some deployments may still take longer than usual to start.
Builds remain available for Pro and Enterprise workspaces. We are continuing to work on enabling builds for Hobby, then Free and Trial.
We will provide another update by 12:30 UTC at the latest.
October 22, 11:47 UTC
watch start 2026-10-22T11:49:16Z
October 22, 11:47 UTC
CHANGED 2026-10-22T12:31:51Z
Railway Platform Outage
Deployment wait times are improving significantly as we work through the queue, and most deployments are now starting much sooner. Some may still take longer than usual to start. We are continuing to work on bringing deployment times fully back to normal.
Builds remain available for Pro and Enterprise workspaces. We are continuing to work on enabling builds for Hobby, then Free and Trial.
We will provide another update by 13:15 UTC at the latest.
October 22, 12:30 UTC
watch start 2026-10-22T12:32:06Z
October 22, 12:30 UTC
CHANGED 2026-10-22T13:17:30Z
Railway Platform Outage
We have almost worked through the queue of delayed deployments, and wait times are close to normal. A small number of deployments may still take longer than usual to start.
Builds remain available for Pro and Enterprise workspaces. We are continuing to work on enabling builds for Hobby, then Free and Trial.
We will provide another update by 14:00 UTC at the latest.
October 22, 13:16 UTC
watch start 2026-10-22T13:17:38Z
October 22, 13:16 UTC
CHANGED 2026-10-22T13:54:08Z
Railway Platform Outage
We have worked through the queue of delayed deployments, and deployments for Pro and Enterprise workspaces are now starting at normal speed. No action is needed for deployments that were queued.
We are continuing to work on enabling builds for Hobby, then Free and Trial, and will post here as each is enabled.
We will provide another update by 14:45 UTC at the latest.
October 22, 13:53 UTC
watch start 2026-10-22T13:54:22Z
October 22, 13:53 UTC
CHANGED 2026-10-22T14:52:21Z
Railway Platform Outage
Deployments for Pro and Enterprise workspaces are running a little slower than usual, and some may take longer than expected to complete. We are working to bring them back to normal speed.
We are continuing to work on enabling builds for Hobby, then Free and Trial, and will post here as each is enabled.
We will provide another update by 15:30 UTC at the latest.
October 22, 14:50 UTC
watch start 2026-10-22T14:52:29Z
October 22, 14:50 UTC
2026-10-22T15:26:13Z railway whoami FAILED (login lost?)
CHANGED 2026-10-22T15:32:16Z
Railway Platform Outage
Deployments for Pro and Enterprise workspaces continue to run a little slower than usual, and some may take longer than expected to complete. We are working to bring them back to normal speed.
We will post here when builds for Hobby, Free and Trial are re-enabled.
We will provide another update by 16:15 UTC at the latest.
October 22, 15:29 UTC
watch start 2026-10-22T15:32:41Z
October 22, 15:29 UTC
CHANGED 2026-10-22T16:14:50Z
Railway Platform Outage
Deployments for Pro and Enterprise workspaces are now running at normal speed. We are working to get builds enabled for Hobby next, and will post here when they are enabled.
We are aware that some builds are failing shortly after they start, and we are working on a fix. If your build fails this way, please retry it once.
We will provide another update by 17:00 UTC at the latest.
October 22, 16:14 UTC
watch start 2026-10-22T16:15:00Z
October 22, 16:14 UTC
CHANGED 2026-10-22T17:03:10Z
Railway Platform Outage
The API is now fully restored, including features that were temporarily unavailable. API tokens and Project Tokens created before the security incident remain invalidated, so if you use the Public API or the cli with a token, please create a new token.
Deployments for both Pro and Enterprise workspaces have been available since 06:30 UTC and continue to run at normal speed. The build failure errors we were seeing before should now be resolved. If your build does still fail shortly after start, please retry it once.
We are working to enable builds for Hobby, then Free and Trial, later today. We will post here as each is enabled, and will update this page if that changes. Once this incident is resolved, we will publish a full incident report on our blog and link to it from this page.
We will provide another update by 17:45 UTC at the latest.
October 22, 17:00 UTC
watch start 2026-10-22T17:03:18Z
October 22, 17:00 UTC
````

Note: `logs/rpc-volatility.txt` is from the second run (both functions). The first run checked `allowed_contact_content_v1` only, with the same result for it (`s`, md5 `3d344a1f19a07a9b8fcaad36b7bda5a1`).

## Appendix B: tools and read-only check files

From the operator session's scratchpad (`b6rel/`). They read secrets from the backend `.env` without echoing them. Every SQL check runs as `psql.sh -ver`: `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY; SHOW transaction_read_only; <file>; ROLLBACK;`.

| File | sha256 |
|---|---|
| `release/p0-readonly.sql` | `9a460da50c513386eac68c4f1001721ad33e5f751ab64d8b132355ae1693e063` |
| `release/step1-verify.sql` | `52986a61f61fcedee6cdb1ba89103f29067e8ce0a6a9e33f6010c865fb34f3e3` |
| `release/step3-precheck.sql` | `79de8180d2727ac58d6e13d0d164a4d73c7e34610bd37a94db24fcecc7c69d03` |
| `release/step3-verify.sql` | `2ff8fc7512d94a7ffdec7556819b145c9cc2d10493623b402e1d3ed13663d982` |
| `release/probe-targets.sql` | `7d1c3fa4b3fdf348104b813f84dede55bee44ee03a58f9b49315d95dc7b34214` |
| `release/rpc-volatility.sql` | `65e71832885df69b738302d34b279aecf47ea0d2a0cbd7428d882cc36eb5a0da` |
| `tools/rel.mjs` | `89b6528b4ad8eac4f2e1ce74e5fc9dfc3dd559bb6c9eae2bb51a1c40b4bd4fa8` |
| `tools/psql.sh` | `c9e8196a2800bcc8c7f0d31064b84cc567b3e67d0f442f7d8edbc304d362ff2e` |
| `tools/rest-read.mjs` | `e09683cd263fefc19ec27a59adaf155073c6e642546d067037fad87a50fe2789` |
| `tools/probe-b6.mjs` | `759ecd538b78cea21f553b40ada20a2f69828ac61d958a3b318ff8054c8bfd70` |
| `tools/tokprobe.mjs` | `e5958efd831462f191f868a19914b607fbb200f1e95d27d888bfbf1a16347b3c` |
| `tools/plan.mjs` | `ba967b18b79d3c1cc28f5236e885f41d691eeb4bbca18804219b56eeb4ba34b9` |
| `tools/varnames.mjs` | `82db9d144a8eb458170cc6c604a2b9c620464669179e549dad2e62ad956cade0` |
| `tools/latest.py` | `9519970c8764c0ecbd6c8f583f5c6bd41933ae89826cea35e19cb8684cce47e7` |
| `tools/watch-status.sh` | `8151bd518b033023dca7b913a6ded31df6f1335ae89d01ed9b191ecba8e9389e` |

### release/p0-readonly.sql

````sql
-- VERSE-B6 Stage 1 P0 (proposal §3 P0.2 a-d), read-only. Rows: check|ok|detail. Run inside psql.sh -ver
-- (REPEATABLE READ READ ONLY ... ROLLBACK). Also records the step 1 anchors (each must occur once) and the md5 each
-- authority will have after step 1's regexp_replace, so the post-apply md5 can be compared exactly.
SELECT '2a attach md5 = fixture' AS c, md5(pg_get_functiondef('public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)'::regprocedure)) = '7775f70432aaef01beeffcce35a0f663',
       md5(pg_get_functiondef('public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)'::regprocedure));
SELECT '2a media md5 = fixture', md5(pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure)) = '89e83a5ba6aea0cbef51894c2e01d556',
       md5(pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure));
SELECT '2b no member with two pending requests for one channel', count(*) = 0, count(*) || ' duplicate groups'
  FROM (SELECT channel_id, user_id FROM public.verse_channel_access_requests WHERE status = 'pending' GROUP BY 1, 2 HAVING count(*) > 1) d;
SELECT '2c purge md5 = 9772ff20bb95261259ab035613c2f616', md5(pg_get_functiondef('public.purge_account_database_v2(bigint,uuid,jsonb,text)'::regprocedure)) = '9772ff20bb95261259ab035613c2f616',
       md5(pg_get_functiondef('public.purge_account_database_v2(bigint,uuid,jsonb,text)'::regprocedure));
SELECT '2d no duplicate open member reports (sr6-address §3 query)', count(*) = 0, count(*) || ' duplicate groups'
  FROM (SELECT verse_id, reporter_user_id, target_type, channel_id, room_id, message_id, reported_user_id, count(*)
          FROM public.verse_moderation_reports WHERE reporter_type = 'user' AND status IN ('open','reviewing','escalated')
         GROUP BY 1,2,3,4,5,6,7 HAVING count(*) > 1) d;
-- context for steps 1 and 3 (not P0 gates)
SELECT 'ctx grants table absent', to_regclass('public.verse_chat_channel_grants') IS NULL, coalesce(to_regclass('public.verse_chat_channel_grants')::text, 'absent');
SELECT 'ctx approve fn absent', to_regprocedure('public.approve_channel_access_request_v1(integer,bigint,bigint)') IS NULL, '';
SELECT 'ctx old request key present', EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'verse_channel_access_requests_unique_open'), '';
SELECT 'ctx one-pending index absent', to_regclass('public.verse_channel_access_requests_one_pending') IS NULL, '';
SELECT 'ctx report uniq index absent', to_regclass('public.verse_moderation_reports_open_member_target_uniq') IS NULL, '';
SELECT 'ctx rows', true, (SELECT count(*) FROM public.verse_channel_access_requests) || ' access requests; ' || (SELECT count(*) FROM public.verse_moderation_reports) || ' moderation reports';
SELECT 'ctx attach anchor occurs once', (SELECT count(*) FROM regexp_matches(pg_get_functiondef('public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)'::regprocedure), 'IF v_role <> ''owner'' AND \(', 'g')) = 1, '';
SELECT 'ctx media anchor occurs once', (SELECT count(*) FROM regexp_matches(pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure), 'AND \(p_viewer=r\.owner_user_id OR r\.read_policy=''members'' OR \(r\.read_policy=''mod'' AND m\.role IN \(''mod'',''moderator''\)\)\)\);', 'g')) = 1, '';
SELECT 'ctx predicted attach md5 after step 1', true, md5(regexp_replace(pg_get_functiondef('public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)'::regprocedure),
       'IF v_role <> ''owner'' AND \(', 'IF v_role <> ''owner'' AND NOT EXISTS (SELECT 1 FROM public.verse_chat_channel_grants g WHERE g.channel_id = p_channel_id AND g.user_id = p_actor_user_id AND g.status = ''active'') /* VERSE-B6 C6-CH-GRANT */ AND ('));
SELECT 'ctx predicted media md5 after step 1', true, md5(regexp_replace(pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure),
       'AND \(p_viewer=r\.owner_user_id OR r\.read_policy=''members'' OR \(r\.read_policy=''mod'' AND m\.role IN \(''mod'',''moderator''\)\)\)\);',
       'AND (p_viewer=r.owner_user_id OR r.read_policy=''members'' OR (r.read_policy=''mod'' AND m.role IN (''mod'',''moderator'')) OR EXISTS(SELECT 1 FROM verse_chat_channel_grants g WHERE g.channel_id=r.channel_id AND g.user_id=p_viewer AND g.status=''active'') /* VERSE-B6 C6-CH-GRANT */));'));
SELECT 'ctx server', true, current_setting('server_version') || ' as ' || current_user;
````

### release/step1-verify.sql

````sql
-- VERSE-B6 Stage 1, step 1 verify (proposal §3 step 1 "Verify after"), read-only. Rows: check|ok|detail.
SELECT 's1 grants table exists, RLS on', coalesce((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.verse_chat_channel_grants')), false), coalesce(to_regclass('public.verse_chat_channel_grants')::text, 'absent');
SELECT 's1 table privileges: service_role SELECT,UPDATE only',
       coalesce((SELECT string_agg(privilege_type, ',' ORDER BY privilege_type) FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'verse_chat_channel_grants' AND grantee = 'service_role'), '') = 'SELECT,UPDATE',
       coalesce((SELECT string_agg(grantee || ':' || privilege_type, ' ' ORDER BY grantee, privilege_type) FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'verse_chat_channel_grants' AND grantee <> (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'public.verse_chat_channel_grants'::regclass)), '(none)');
SELECT 's1 table privileges: none for anon, authenticated, PUBLIC',
       NOT EXISTS (SELECT 1 FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'verse_chat_channel_grants' AND grantee IN ('anon', 'authenticated', 'PUBLIC'))
       AND NOT has_table_privilege('anon', 'public.verse_chat_channel_grants', 'SELECT,INSERT,UPDATE,DELETE')
       AND NOT has_table_privilege('authenticated', 'public.verse_chat_channel_grants', 'SELECT,INSERT,UPDATE,DELETE')
       AND NOT has_table_privilege('service_role', 'public.verse_chat_channel_grants', 'INSERT,DELETE'), 'owner ' || (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'public.verse_chat_channel_grants'::regclass);
SELECT 's1 sequence: no privileges for anon, authenticated, service_role',
       NOT has_sequence_privilege('anon', 'public.verse_chat_channel_grants_id_seq', 'USAGE,SELECT,UPDATE')
       AND NOT has_sequence_privilege('authenticated', 'public.verse_chat_channel_grants_id_seq', 'USAGE,SELECT,UPDATE')
       AND NOT has_sequence_privilege('service_role', 'public.verse_chat_channel_grants_id_seq', 'USAGE,SELECT,UPDATE'), '';
SELECT 's1 RLS policies on grants table (none expected; service_role bypasses RLS)', (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'verse_chat_channel_grants') = 0, (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'verse_chat_channel_grants') || ' policies';
SELECT 's1 attach md5 = predicted 82fb9f53540accf24519162e4c4c35dd', md5(pg_get_functiondef('public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)'::regprocedure)) = '82fb9f53540accf24519162e4c4c35dd', md5(pg_get_functiondef('public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)'::regprocedure));
SELECT 's1 media md5 = predicted d341e136f25e4cf7fc12a52b1e22e73d', md5(pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure)) = 'd341e136f25e4cf7fc12a52b1e22e73d', md5(pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure));
SELECT 's1 attach: grant clause once, CRLF body kept', (SELECT count(*) FROM regexp_matches(pg_get_functiondef('public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)'::regprocedure), 'verse_chat_channel_grants', 'g')) = 1
       AND position(E'\r\n' IN pg_get_functiondef('public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)'::regprocedure)) > 0, '';
SELECT 's1 media: grant clause once', (SELECT count(*) FROM regexp_matches(pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure), 'verse_chat_channel_grants', 'g')) = 1, '';
SELECT 's1 both authorities still SECURITY DEFINER', bool_and(prosecdef), string_agg(proname || '=' || prosecdef, ' ') FROM pg_proc WHERE oid IN ('public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)'::regprocedure, 'public.authorize_owned_media_v4(uuid,bigint)'::regprocedure);
SELECT 's1 purge md5 unchanged 9772ff20bb95261259ab035613c2f616', md5(pg_get_functiondef('public.purge_account_database_v2(bigint,uuid,jsonb,text)'::regprocedure)) = '9772ff20bb95261259ab035613c2f616', '';
SELECT 's1 new partial index verse_chat_channel_grants_member_idx', coalesce((SELECT indpred IS NOT NULL FROM pg_index WHERE indexrelid = to_regclass('public.verse_chat_channel_grants_member_idx')), false), coalesce(pg_get_indexdef(to_regclass('public.verse_chat_channel_grants_member_idx')), 'absent');
SELECT 's1 one-pending unique partial index on requests', coalesce((SELECT indisunique AND indpred IS NOT NULL FROM pg_index WHERE indexrelid = to_regclass('public.verse_channel_access_requests_one_pending')), false), coalesce(pg_get_indexdef(to_regclass('public.verse_channel_access_requests_one_pending')), 'absent');
SELECT 's1 old UNIQUE (channel_id,user_id,status) constraint dropped', NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'verse_channel_access_requests_unique_open'), '';
SELECT 's1 approve fn: SECURITY DEFINER, EXECUTE service_role only',
       coalesce((SELECT prosecdef FROM pg_proc WHERE oid = to_regprocedure('public.approve_channel_access_request_v1(integer,bigint,bigint)')), false)
       AND has_function_privilege('service_role', 'public.approve_channel_access_request_v1(integer,bigint,bigint)', 'EXECUTE')
       AND NOT has_function_privilege('anon', 'public.approve_channel_access_request_v1(integer,bigint,bigint)', 'EXECUTE')
       AND NOT has_function_privilege('authenticated', 'public.approve_channel_access_request_v1(integer,bigint,bigint)', 'EXECUTE'),
       (SELECT array_to_string(proacl, ' ') FROM pg_proc WHERE oid = to_regprocedure('public.approve_channel_access_request_v1(integer,bigint,bigint)'));
SELECT 's1 grants rows (none written by the migration)', (SELECT count(*) FROM public.verse_chat_channel_grants) = 0, (SELECT count(*) FROM public.verse_chat_channel_grants) || ' rows';
-- D-066 at the database role: a role-switched read as service_role, and anon/authenticated refused
SET LOCAL ROLE service_role;
SELECT 's1 D-066 SQL read as service_role', true, 'count=' || count(*) || ' as ' || current_user FROM public.verse_chat_channel_grants;
RESET ROLE;
````

### release/step3-precheck.sql

````sql
-- VERSE-B6 Stage 1, step 3 pre-check (sr6-address §3), read-only: must return 0 duplicate groups.
SELECT 's3 pre-check: no duplicate open member reports', count(*) = 0, count(*) || ' duplicate groups'
  FROM (SELECT verse_id, reporter_user_id, target_type, channel_id, room_id, message_id, reported_user_id, count(*)
          FROM public.verse_moderation_reports WHERE reporter_type = 'user' AND status IN ('open','reviewing','escalated')
         GROUP BY 1,2,3,4,5,6,7 HAVING count(*) > 1) d;
SELECT 's3 pre-check: index not yet present', to_regclass('public.verse_moderation_reports_open_member_target_uniq') IS NULL, '';
````

### release/step3-verify.sql

````sql
-- VERSE-B6 Stage 1, step 3 verify (proposal §3 step 3 "Verify after"), read-only. Rows: check|ok|detail.
SELECT 's3 index unique', coalesce((SELECT indisunique FROM pg_index WHERE indexrelid = to_regclass('public.verse_moderation_reports_open_member_target_uniq')), false), '';
SELECT 's3 index NULLS NOT DISTINCT', coalesce((SELECT indnullsnotdistinct FROM pg_index WHERE indexrelid = to_regclass('public.verse_moderation_reports_open_member_target_uniq')), false), '';
SELECT 's3 index valid and partial', coalesce((SELECT indisvalid AND indpred IS NOT NULL FROM pg_index WHERE indexrelid = to_regclass('public.verse_moderation_reports_open_member_target_uniq')), false), '';
SELECT 's3 index definition as proposed',
       coalesce(pg_get_indexdef(to_regclass('public.verse_moderation_reports_open_member_target_uniq')), '') =
       'CREATE UNIQUE INDEX verse_moderation_reports_open_member_target_uniq ON public.verse_moderation_reports USING btree (verse_id, reporter_user_id, target_type, channel_id, room_id, message_id, reported_user_id) NULLS NOT DISTINCT WHERE ((reporter_type = ''user''::text) AND (status = ANY (ARRAY[''open''::text, ''reviewing''::text, ''escalated''::text])))',
       coalesce(pg_get_indexdef(to_regclass('public.verse_moderation_reports_open_member_target_uniq')), 'absent');
SELECT 's3 rows unchanged', true, (SELECT count(*) FROM public.verse_moderation_reports) || ' moderation reports';
SELECT 's3 step 1 still in place (both md5s, grants table)',
       md5(pg_get_functiondef('public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)'::regprocedure)) = '82fb9f53540accf24519162e4c4c35dd'
       AND md5(pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure)) = 'd341e136f25e4cf7fc12a52b1e22e73d'
       AND to_regclass('public.verse_chat_channel_grants') IS NOT NULL, '';
SET LOCAL ROLE service_role;
SELECT 's3 SQL read as service_role', true, 'count=' || count(*) || ' as ' || current_user FROM public.verse_moderation_reports;
RESET ROLE;
````

### release/probe-targets.sql

````sql
-- VERSE-B6 Stage 1, step 2 probe targets, read-only: public Showcase Verses (slug) and Reader Verses with their owner.
SELECT 'showcase', v.verse_id, v.slug, v.visibility, v.status, v.owner_user_id, ri.status
  FROM public.verses v JOIN public.verse_recipe_instances ri ON ri.verse_id = v.verse_id AND ri.status = 'active'
 WHERE ri.recipe_key = 'showcase_wall' AND ri.archetype_key = 'gallery_showcase' AND coalesce(v.is_predefined, false) = false
   AND v.compiled_payload->'manifest'->'recipe'->>'key' = 'showcase_wall'
 ORDER BY (lower(v.visibility) = 'public') DESC, v.verse_id DESC LIMIT 8;
SELECT 'reader', v.verse_id, v.slug, v.visibility, v.status, v.owner_user_id, ri.status
  FROM public.verses v JOIN public.verse_recipe_instances ri ON ri.verse_id = v.verse_id AND ri.status = 'active'
 WHERE ri.recipe_key = 'reader' AND coalesce(v.is_predefined, false) = false AND v.status = 'active'
 ORDER BY (v.owner_user_id IN (50, 64, 78)) DESC, v.verse_id DESC LIMIT 12;
````

### release/rpc-volatility.sql

````sql
-- Read-only: volatility of the RPCs the Reader runtime path calls (allow one in the probe only if STABLE/IMMUTABLE).
SELECT p.oid::regprocedure, p.provolatile, p.prosecdef, md5(pg_get_functiondef(p.oid)) FROM pg_proc p WHERE p.proname IN ('allowed_contact_content_v1', 'lifecycle_hidden_subjects') ORDER BY 1::text;
````

### tools/rel.mjs

````js
// VERSE-B6 Stage 1 release helper (operator session, owner grant 2026-10-22; MAIN-B5 rel.mjs with paths, UA and an env-names check). Modeled on
// docs/reports/feed-batch2-release-evidence/execution-record/{runtime,deploy-api}.mjs.
// Never prints tokens, connection strings or variable values.
//   node rel.mjs health
//   node rel.mjs rail                          -> triggers, API active/latest deployments, variable fingerprint
//   node rel.mjs envnames <NAME>...           -> whether each variable NAME exists on the API (never its value)
//   node rel.mjs dep <deploymentId>            -> one deployment (status, commitHash, canRollback)
//   node rel.mjs deploy <sha> <priorDeploymentId> <priorSha>
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire('/home/iamnaym0ri/projects/rora/backend-logic/package.json');
const local = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
// 2026-10-22: the .env BUILD_RAILWAY_TOKEN answers Not Authorized; RAIL_TOKEN=cli uses the Railway CLI login instead
// (~/.railway/config.json user.accessToken, else user.token), refreshed by `railway login` / `railway whoami`.
const cliUser = () => JSON.parse(fs.readFileSync('/home/iamnaym0ri/.railway/config.json', 'utf8')).user || {};
const TOKEN = process.env.RAIL_TOKEN === 'cli' ? (cliUser().accessToken || cliUser().token) : local.BUILD_RAILWAY_TOKEN;
// The owner's replacement BUILD_RAILWAY_TOKEN (2026-10-22) is a PROJECT token (project 694d97d3, env 85b92c97): Railway
// takes it in the Project-Access-Token header, not as a Bearer. RAIL_TOKEN=cli keeps the Bearer CLI login.
const AUTH = process.env.RAIL_TOKEN === 'cli' ? { authorization: `Bearer ${TOKEN}` } : { 'project-access-token': TOKEN };
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8', API = '6c69ae7e-7a42-40a1-9cf7-45936d7e298c';
// The MAIN-B5 fingerprint key, so the fingerprint compares with a5fa9f6777d306e3 (read only; it exists).
const KEY = '/tmp/claude-1000/-home-iamnaym0ri-projects/97df10e6-ac15-4276-9e60-deea7fa20f5a/scratchpad/b5r/tools/fingerprint-key';
const must = (v, label) => { if (!v) throw Error(label); };
const now = () => new Date().toISOString();
const out = (o) => console.log(JSON.stringify({ at: now(), ...o }));

async function gql(query, variables = {}) {
  const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST',
    headers: { ...AUTH, 'content-type': 'application/json', 'user-agent': 'Rora-VerseB6-owner-granted-release/1' },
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
  } else if (cmd === 'envnames') { const v = await variables(); out({ names: Object.fromEntries(a.map((n) => [n, Object.prototype.hasOwnProperty.call(v, n)])) }); }
  else if (cmd === 'dep') out({ deployment: safe(await deployment(a[0])) });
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

### tools/psql.sh

````bash
#!/usr/bin/env bash
# VERSE-B6 Stage 1 release (owner grant 2026-10-22). MAIN-B5 round 3's psql.sh with B6 paths.
# Real psql 17 (docker postgres:17) against the production DATABASE_URL from the backend .env; the URL never appears
# in a host process argument or in output.
#   psql.sh -f <file>     -> psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /release/<file>   (steps 1 and 3, or a rollback on a stop rule)
#   psql.sh -ver <file>   read-only: { BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
#                         SHOW transaction_read_only; <file>; ROLLBACK; } on stdin, psql -qAt
#   The pooler ignores PGOPTIONS, so read-only is set inside the transaction.
set -u
DIR=/tmp/claude-1000/-home-iamnaym0ri-projects/2631e839-c278-49cd-8cb2-12491f620dcb/scratchpad/b6rel/release
NODE=/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node
mode=$1; arg=$2
DATABASE_URL=$("$NODE" -e "const r=require('module').createRequire('/home/iamnaym0ri/projects/rora/backend-logic/package.json');process.stdout.write(r('dotenv').parse(require('fs').readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env')).DATABASE_URL)")
export DATABASE_URL
RO='BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;'
case $mode in
  -ver) { echo "$RO"; echo 'SHOW transaction_read_only;'; cat "$DIR/$arg"; echo; echo 'ROLLBACK;'; } |
          exec docker run --rm -i --network host -e DATABASE_URL postgres:17 sh -c 'exec psql "$DATABASE_URL" -X -q -A -t -v ON_ERROR_STOP=1' ;;
  -f)   exec docker run --rm -i --network host -e DATABASE_URL -v "$DIR":/release:ro postgres:17 \
          sh -c 'exec psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "/release/$0"' "$arg" ;;
  *)    echo "usage: -f <file> | -ver <file>" >&2; exit 2 ;;
esac
````

### tools/rest-read.mjs

````js
// VERSE-B6 Stage 1: D-066 runtime read through the backend's own service role: supabase-js with the backend .env
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (the client R uses). GET only (select ... limit 1 with an exact count);
// a write guard on globalThis.fetch refuses any other method before supabase-js is loaded. Never prints keys or URLs.
//   node rest-read.mjs <table> <column>
import fs from 'node:fs';
import { createRequire } from 'node:module';
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init = {}) => {
  const method = String(init.method || (input && input.method) || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') throw new Error('write guard: refused ' + method);
  return realFetch(input, init);
};
const require = createRequire('/home/iamnaym0ri/projects/rora/backend-logic/package.json');
const env = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const { createClient } = require('@supabase/supabase-js');
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const [table, column] = process.argv.slice(2);
const r = await db.from(table).select(column, { count: 'exact' }).limit(1);
const ok = !r.error && r.status === 200 && Array.isArray(r.data);
console.log(JSON.stringify({ at: new Date().toISOString(), call: `service_role (PostgREST): from('${table}').select('${column}', {count:'exact'}).limit(1)`,
  status: r.status, rows: Array.isArray(r.data) ? r.data.length : null, count: r.count ?? null, error: r.error ? { code: r.error.code, message: r.error.message } : null, result: ok ? 'PASS' : 'FAIL' }));
process.exitCode = ok ? 0 : 1;
````

### tools/probe-b6.mjs

````js
// VERSE-B6 Stage 1, step 2 read-only probes (proposal §3 step 2 "Verify after"). No session, no writes, no social action.
//   1. Deployed API, public: GET https://api.rorasocial.com/verses/showcase/public/<slug>/wall carries share.wallUrl
//      (absolute URL). Anonymous request through the edge.
//   2. Owner Reader runtime: R's OWN route handler for GET /:id/reader/runtime, imported from R's checkout and called
//      with a request shaped as requireAuth leaves it (req.user = req.session.user = { id }); no session is minted and
//      middleware (session, rate limit) is not run (the MAIN-B5 §5 method). Must carry runtime.operations.keyedCreateReplay
//      === true and owner capabilities. With /health deployedSha = R this binds the deployed code to the answer.
// Write guard installed BEFORE any R module is imported: anything other than GET/HEAD is refused before it leaves the
// process, except POST /rest/v1/rpc/<fn> for functions on the allow-list (argv 6; each checked STABLE/IMMUTABLE in the
// live catalog first), and postgrest-js insert/upsert/update/delete throw. Prints ids, keys and booleans only.
//   node --env-file=<backend .env> probe-b6.mjs <checkout>/backend-logic <slug> <verseId> <ownerUserId> [rpc,names]
import { createRequire } from 'node:module';
const [B, SLUG, VERSE, OWNER, RPCS] = process.argv.slice(2);
const ALLOW = new Set(String(RPCS || '').split(',').filter(Boolean));
const require = createRequire(`${B}/package.json`);
const at = () => new Date().toISOString();
const http = new Map(), blocked = [];
const supaHost = new URL(process.env.SUPABASE_URL).host;
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
  const method = String(init.method || (typeof input === 'object' && !(input instanceof URL) && input.method) || 'GET').toUpperCase();
  const key = `${method} ${url.host === supaHost ? 'supabase' : url.host}${url.pathname}`;
  const rpc = url.host === supaHost && url.pathname.startsWith('/rest/v1/rpc/') ? url.pathname.slice('/rest/v1/rpc/'.length) : null;
  http.set(key, (http.get(key) || 0) + 1);
  if (!['GET', 'HEAD'].includes(method) && !(method === 'POST' && rpc && ALLOW.has(rpc))) { blocked.push(key); throw new Error(`PROBE GUARD: refused ${key}`); }
  return realFetch(input, init);
};
const pgjs = require('@supabase/postgrest-js');
for (const m of ['insert', 'upsert', 'update', 'delete']) {
  pgjs.PostgrestQueryBuilder.prototype[m] = function () { blocked.push(`${m} ${this.url?.pathname}`); throw new Error(`PROBE GUARD: refused ${m}`); };
}
const results = [];
const report = (o) => { results.push(o); console.log(JSON.stringify({ at: at(), ...o })); };

// 1. public wall on the deployed API
{
  const url = `https://api.rorasocial.com/verses/showcase/public/${encodeURIComponent(SLUG)}/wall`;
  const r = await realFetch(url, { headers: { 'user-agent': 'Rora-VerseB6-release-probe/1', accept: 'application/json' } });
  const b = await r.json().catch(() => ({}));
  const wallUrl = b?.share?.wallUrl ?? null;
  const pass = r.status === 200 && b.ok === true && typeof wallUrl === 'string' && /^https?:\/\//i.test(wallUrl);
  report({ probe: `GET /verses/showcase/public/${SLUG}/wall (deployed API, anonymous)`, status: r.status, cacheControl: r.headers.get('cache-control'),
    cfCache: r.headers.get('cf-cache-status'), keys: Object.keys(b).sort(), share: b.share ?? null, works: Array.isArray(b.works) ? b.works.length : null, result: pass ? 'PASS' : 'FAIL' });
}

// 2. owner Reader runtime through R's handler
const { supabase } = await import(`${B}/shared/db.js`);
const guardOnClient = supabase.from('rora') instanceof pgjs.PostgrestQueryBuilder;
const readerRoutes = (await import(`${B}/verseArch/recipes/readerRoutes.js`)).default;
const layer = readerRoutes.stack.find((l) => l.route?.path === '/:id/reader/runtime' && l.route.methods.get);
const handler = layer.route.stack[layer.route.stack.length - 1].handle;
{
  const user = { id: Number(OWNER) };
  const path = `/verses/${VERSE}/reader/runtime`;
  const req = { method: 'GET', path, url: path, originalUrl: path, params: { id: String(VERSE) }, query: {}, headers: {}, get: () => undefined, header: () => undefined, ip: '127.0.0.1', user, session: { user } };
  const res = { statusCode: 200, headers: {}, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; }, set(k, v) { this.headers[String(k).toLowerCase()] = v; return this; } };
  await handler(req, res, (e) => { if (e) throw e; });
  const rt = res.body?.runtime || {};
  const pass = res.statusCode === 200 && res.body?.ok === true && rt.operations?.keyedCreateReplay === true && rt.capabilities?.canManageWorks === true && String(rt.verseId) === String(VERSE);
  report({ probe: `GET ${path}, owner ${OWNER} (R's handler, no session)`, handler: 'verseArch/recipes/readerRoutes.js GET /:id/reader/runtime', status: res.statusCode,
    verseId: rt.verseId ?? null, operations: rt.operations ?? null, canManageWorks: rt.capabilities?.canManageWorks ?? null, keys: Object.keys(rt).sort(), error: res.body?.error ?? null, code: res.body?.code ?? null, result: pass ? 'PASS' : 'FAIL' });
}
console.log(JSON.stringify({ at: at(), allowedRpc: [...ALLOW], guardOnClient, http: Object.fromEntries(http), blocked, summary: results.map((r) => r.result) }));
process.exit(results.every((r) => r.result === 'PASS') && blocked.length === 0 ? 0 : 1);
````

### tools/tokprobe.mjs

````js
// Read-only: which auth header style the backend .env's BUILD_RAILWAY_TOKEN still answers to. Prints no token.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/home/iamnaym0ri/projects/rora/backend-logic/package.json');
const env = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const names = Object.keys(env).filter((k) => /RAILWAY/i.test(k));
console.log('railway-ish names in .env:', names, 'BUILD_RAILWAY_TOKEN length:', (env.BUILD_RAILWAY_TOKEN || '').length);
const t = env.BUILD_RAILWAY_TOKEN;
const q = async (label, headers, query) => {
  const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'Rora-VerseB6-owner-granted-release/1', ...headers }, body: JSON.stringify({ query }) });
  const b = await r.json().catch(() => ({}));
  console.log(label, r.status, b.errors ? 'ERR ' + b.errors[0].message : 'OK ' + JSON.stringify(b.data).slice(0, 160));
};
await q('bearer me', { authorization: `Bearer ${t}` }, '{ me { id } }');
await q('bearer deployment', { authorization: `Bearer ${t}` }, '{ deployment(id:"9df352ba-4d71-475d-8643-c57ab0c10e2e"){ id status } }');
await q('project-access-token', { 'project-access-token': t }, '{ projectToken { projectId environmentId } }');
await q('team-access?', { 'team-access-token': t }, '{ deployment(id:"9df352ba-4d71-475d-8643-c57ab0c10e2e"){ id status } }');
````

### tools/plan.mjs

````js
// Read-only: the plan of the workspace that owns the Rora project (decides when Railway reopens builds for it).
import fs from 'node:fs';
const u = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.railway/config.json', 'utf8')).user || {};
const t = u.accessToken || u.token;
const q = async (label, query) => {
  const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { authorization: `Bearer ${t}`, 'content-type': 'application/json', 'user-agent': 'Rora-VerseB6-owner-granted-release/1' }, body: JSON.stringify({ query }) });
  const b = await r.json().catch(() => ({}));
  console.log(label, b.errors ? 'ERR ' + b.errors[0].message : JSON.stringify(b.data));
};
await q('project.workspace', '{ project(id:"694d97d3-76cc-4fac-a1e0-1c376221b722"){ name workspace { id name plan } } }');
await q('project.team', '{ project(id:"694d97d3-76cc-4fac-a1e0-1c376221b722"){ name team { id name } } }');
````

### tools/varnames.mjs

````js
// Read-only: the NAMES of the variables stored on each Railway service (never values). Project token from the backend .env.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/home/iamnaym0ri/projects/rora/backend-logic/package.json');
const env = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8';
const gql = async (query, variables) => {
  const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { 'project-access-token': env.BUILD_RAILWAY_TOKEN, 'content-type': 'application/json', 'user-agent': 'Rora-VerseB6-owner-granted-release/1' }, body: JSON.stringify({ query, variables }) });
  const b = await r.json(); if (b.errors) throw Error(b.errors[0].message); return b.data;
};
const d = await gql('query($p:String!){project(id:$p){environments{edges{node{id serviceInstances{edges{node{serviceId serviceName}}}}}}}}', { p: P });
const svcs = d.project.environments.edges.find((x) => x.node.id === E).node.serviceInstances.edges.map((x) => x.node);
const shared = Object.keys((await gql('query($p:String!,$e:String!){variables(projectId:$p,environmentId:$e)}', { p: P, e: E })).variables).filter((n) => !n.startsWith('RAILWAY_'));
console.log('shared (environment-level):', shared.join(' ') || '(none)');
for (const s of svcs) {
  const v = (await gql('query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}', { p: P, e: E, s: s.serviceId })).variables;
  console.log(`${s.serviceName}:`, Object.keys(v).filter((n) => !n.startsWith('RAILWAY_')).sort().join(' '));
}
````

### tools/latest.py

````python
# Print the LATEST update block of status.railway.com (text between "LATEST" and "Earlier updates"), or "NO-INCIDENT".
import sys, re, html, urllib.request
req = urllib.request.Request('https://status.railway.com/', headers={'User-Agent': 'Mozilla/5.0'})
s = urllib.request.urlopen(req, timeout=20).read().decode('utf-8', 'replace')
t = re.sub(r'<script.*?</script>|<style.*?</style>|<svg.*?</svg>', '', s, flags=re.S)
lines = [l.strip() for l in html.unescape(re.sub(r'<[^>]+>', '\n', t)).split('\n') if l.strip()]
if 'LATEST' not in lines:
    print('NO-INCIDENT'); sys.exit(0)
i = lines.index('LATEST'); j = lines.index('Earlier updates') if 'Earlier updates' in lines else i + 8
title = next((l for l in lines[:i] if 'Outage' in l or 'Incident' in l or 'Degraded' in l), '')
print(title); print('\n'.join(lines[i + 1:j]))
````

### tools/watch-status.sh

````bash
#!/usr/bin/env bash
# Wake the operator when Railway's status page posts a new update (or the incident is gone). Polls every 180 s for up
# to 4 h. (The deploy uses the project token, so the CLI login no longer needs refreshing.)
set -u
T=/tmp/claude-1000/-home-iamnaym0ri-projects/2631e839-c278-49cd-8cb2-12491f620dcb/scratchpad/b6rel/tools
base=$(python3 -I $T/latest.py 2>/dev/null)
echo "watch start $(date -u +%FT%TZ)"; echo "$base" | tail -n +2 | tail -1
end=$(( $(date +%s) + 4*3600 ))
while [ "$(date +%s)" -lt "$end" ]; do
  sleep 180
  cur=$(python3 -I $T/latest.py 2>/dev/null) || continue
  [ -z "$cur" ] && continue
  if [ "$cur" != "$base" ]; then echo "CHANGED $(date -u +%FT%TZ)"; echo "$cur"; exit 0; fi
done
echo "TIMEOUT $(date -u +%FT%TZ) no change in 4 h"; exit 3
````
