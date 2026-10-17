# MAIN-B4 release application for R `2ccb0ec0`: APPLIED

**Result.** Every step of [`release-proposal.md`](../release-proposal.md) (on R) was applied in order on 2026-10-17 between 04:12 and 04:20 UTC. Each step was verified before the next one started.

| | |
| --- | --- |
| **B deployment** | `14d2f11b-728b-415e-85f6-82f38ec1d06f`, commit `69ff67d5e549fdcd4e78bbc34925eae7922d931d`. Now `REMOVED`, replaced by R. This is the rollback target (§6). |
| **R deployment** | `cf3a490d-cb83-4ae2-95a8-761a803ce75d`, commit `2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49`. `SUCCESS`, the only active API deployment. |
| **Replaced** | `4d2327da-13f7-48a8-9759-23fa5f62a704` (`79b56524…`), `REMOVED` at 04:15Z |
| **`/health` at 04:20:38Z** | `deployedSha=2ccb0ec0…`, `status=ok`; supabase, sessionStore and redis healthy; 13/13 workers ok |
| **SQL** | Step 1 prelude committed at 04:12:40Z, step 3 bundle at ~04:15:38Z, step 5 first-generation at ~04:19:25Z (6 rows) |

This receipt supersedes the read-only `BLOCKED` note in [`deploy-verification-r-2ccb0ec0.txt`](deploy-verification-r-2ccb0ec0.txt). That note was correct at 03:49Z, before anything had been applied. The server's own post-Backend-live verification (§5) still has to run.

## Authority and scope

- **Authority:** the owner's written grant of 2026-10-17, scoped and one-time. It was given in an interactive Claude Code session on rora-Server: the server setup/operator session, Claude Opus 5.5. That session ran every step; the relay carried no production action.
- **Authorized:** the production SQL steps 1, 3 and 5, using the backend `.env` credentials on this machine, and the Railway API deploys of B and then R by the GitHub-sourced method that produced `4d2327da`. B and R were deployed as separate exact commits: nothing was merged and `main` was not pushed.
- **Not done, as the grant requires:**
  - no environment variable change: the API variables fingerprint was `eba81d06fd01dbcc` before and after, and the 50 MB worker settings were not touched;
  - no website or Vercel deploy;
  - no other schema or data SQL and no data deletion;
  - no other Railway service changed: their active deployments are identical before and after.

## Tooling

- **SQL:** run with real `psql (PostgreSQL) 17.11` from the locally cached `postgres:17` Docker image, because this host has no `psql`. The command is exactly `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <file>`. The step files are mounted read-only from a byte-exact extraction of R. `DATABASE_URL` comes from `~/projects/rora/backend-logic/.env` and is passed through the environment, never on a command line. See `psql.sh` in the appendix.
- **Read-only runs:** preflight and verify runs set `PGOPTIONS=-c default_transaction_read_only=on` (`RO=1`).
- **Deploys:** Railway GraphQL `serviceInstanceDeployV2(serviceId, environmentId, commitSha)` on the API service `6c69ae7e-7a42-40a1-9cf7-45936d7e298c`, environment `85b92c97-449a-42ec-9919-0be2d81e43b8`. This is the same mutation and guard set as `feed-batch2-release-evidence/execution-record/deploy-api.mjs`. See `rel.mjs` in the appendix. The guards:
  - 0 automatic API triggers;
  - the prior deployment is active and can be rolled back;
  - `/health` is ok on the prior sha;
  - the deployment ends `SUCCESS` with `meta.commitHash` equal to the exact source;
  - `/health.deployedSha` equals the source;
  - the API variables fingerprint is unchanged (HMAC with a local random key, so no values are read out);
  - other services' active deployments are unchanged.

## Timeline (UTC, 2026-10-17)

| Time | Event |
| --- | --- |
| 04:12:19 | Step 0 preflight: hashes, `/health 79b56524`, Railway state, `verify-readonly.sql`, no in-flight DDL or long transactions |
| 04:12:38–40 | Step 1 applied, then `NOTIFY pgrst, 'reload schema'` |
| 04:12:56 | Step 1 verified. PostgREST service-role call of `expire_verse_dm_operations_v1` returned `0` |
| 04:13:09 | Step 2 B deploy triggered: `14d2f11b…` |
| 04:14:12 | B `SUCCESS`, `/health deployedSha=69ff67d5…` |
| 04:15:02–19 | Old `4d2327da` `REMOVED`. B's first `essential.action_receipts` tick at 04:15:04 returned `{"completed":0,"nativeExpired":0}`. 0 purge leases. 13/13 workers ok |
| 04:15:35 | Step 3 preflight returned 0 rows |
| 04:15:36–39 | Step 3 bundle applied, one transaction |
| 04:15:53 | Step 3 verified |
| 04:17:04 | D-066: B's next tick against the real table succeeded, `nativeExpired: 0` |
| 04:17:22 | Step 4 R deploy triggered: `cf3a490d…` |
| 04:18:26 | R `SUCCESS`, `/health deployedSha=2ccb0ec0…` |
| 04:19:09 | B `REMOVED`. R is the only active deployment, 13/13 workers ok |
| 04:19:22–25 | Step 5 applied: `B4 first-generation rows changed: 6` |
| 04:19:38–04:20:13 | Step 5 verified: SQL block, media fingerprint, `/verses/discover` probe |
| 04:20:38 | Final state recorded |

## Notes and judgement calls

- **PostgREST reload.**
  - After step 1, the reload used the repo's convention, `NOTIFY pgrst, 'reload schema'`. A service-role RPC returning `0` proved it took effect.
  - For step 3, the database's enabled `pgrst_ddl_watch` and `pgrst_drop_watch` event triggers reload PostgREST on DDL, so no extra statement was issued.
- **Step 2 drain.** The old deployment `4d2327da` was `REMOVED` before step 3, and only B was active. `essential_worker_state` held no lease. `account_deletion_requests` had 0 claimed rows and 0 active leases (2 `pending` requests, untouched). Account deletion stayed enabled: B's `essential.account_deletion` tick succeeded at 04:15:04.
- **D-066.** The runtime-identity read is `essential_worker_state.summary` for `essential.action_receipts`. B's scheduler writes it after B's service-role call of the real 30-day compactor. Its `nativeExpired` key exists only in B's code; the old code wrote `{"completed":0}`.
- **Step 5, media "fingerprint matches".**
  - The live `pg_get_functiondef` of `authorize_owned_media_v4(uuid,bigint)` is byte-identical to the reviewed definition embedded in `step5-first-generation.sql`: sha256 `e6e6475980178dd405cc3034b2d92bc2ab889207ecbe64e80810e813ae0a3ebb`, md5 `d51b4d308b293b533b4d54de2ebe6deb`, empty diff.
  - Owner `postgres`, `prosecdef=t`, `proconfig={search_path=public}` and `proacl={postgres=X/postgres,service_role=X/postgres}` are unchanged from step 0.
  - The wrapper `authorize_owned_media` still hashes to `5c599a3a…`, as in `catalog-owner-policy-media-before.json`.
  - The pre-apply v4 hash was the pinned `e03159ad…`; the step itself also checked md5 `0d7af67a…` before replacing it.
- **Step 5, Verse 139 in `/verses/discover`.**
  - **How it was read:** as designated test account 78 (`testing`). `requireAuth` needs a session, so one session row was minted with `scripts/intelligence/e2eSession.mjs` and a 5-minute TTL. It was deliberately **not** dropped, to avoid any deletion outside the grant; it expires by itself.
  - **Result:** in the catalog page and in both searches, 139 is `invite_only` with `tagline`, `description` and `founding_at` null, and showcase `browseAnimationUrl` and `heroImageUrl` only.
  - **Search caveat:** `?q=Music` and `?q=music-verse` still return 139. Its builder name is "Music Verse" and its slug is `music-verse`, so a name or slug match is expected. Its tagline is also "Music", so a tagline-only search cannot be separated here. The tagline itself is no longer served.
- **`drift` worker.** `/health` listed it under `79b56524` but not yet under B or R. It runs less often than the 60-second essential jobs. Every listed worker was `ok`.
- **No retries or blind re-runs.** Every step succeeded on its first run. Nothing was rolled back.

## Rollback position from now (§6)

1. If step 5 must be undone, run `step5-rollback.sql` first. It is guarded and restores exactly 4+1+1 rows.
2. Then deploy **B** `69ff67d5…` (deployment `14d2f11b-728b-415e-85f6-82f38ec1d06f`).
3. Never deploy `79b56524`/`4d2327da`.
4. Never drop the receipt table, its FK or its receipts, and never re-apply the prelude.

## Next

The owner confirms **Backend live for 2ccb0ec0**. The server then verifies read-only per §5, and the phones build exactly R.

## Commands and outputs (verbatim logs)

### `step0-preflight`

```text
### STEP 0 preflight (read-only) 2026-10-17T04:12:19Z
## sha256 of release files extracted from R 2ccb0ec0 (git show R:docs/reports/main-batch4/server/release/<file>) vs release-proposal.md §3
6768c912f28d22688e08e086523bc1bfd8f554ee2d45bc1c5891081b312d2a6d  step1-native-prelude.sql
0f88a0bbf44e7d00122ae911e1a867882da03d433eda635501181719d28823ec  step3-schema-bundle.sql
2a84dce02ba2ddc884f5b58de74c03057e7f694879e0e185acd00e84397e961a  step5-first-generation.sql
f79b9264224da8bf1f73594c7320021f2651cea3834c3503af434cfac7cce79c  step5-rollback.sql
05ab03f0447689f746558645928c2a1ea64d829993f44b22d73b9f3e7d78b876  verify-readonly.sql
MATCH step1-native-prelude.sql
MATCH step3-schema-bundle.sql
MATCH step5-first-generation.sql
MATCH step5-rollback.sql
MATCH verify-readonly.sql
## node rel.mjs health
{"at":"2026-10-17T04:12:19.831Z","health":{"httpStatus":200,"status":"ok","deployedSha":"79b56524cfd64e52d574a683a9f42fef4a7175e9","version":"79b56524cfd6","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","drift":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-17T04:12:01.017Z","lastSucceededAt":"2026-10-17T04:12:01.080Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1528,"successRuns":1528}}}
## node rel.mjs rail
{"at":"2026-10-17T04:12:20.990Z","automaticApiTriggers":0,"api":{"latest":{"id":"4d2327da-13f7-48a8-9759-23fa5f62a704","status":"SUCCESS","sha":"79b56524cfd64e52d574a683a9f42fef4a7175e9","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-15T01:20:47.688Z"},"active":[{"id":"4d2327da-13f7-48a8-9759-23fa5f62a704","status":"SUCCESS","sha":"79b56524cfd64e52d574a683a9f42fef4a7175e9","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-15T01:20:47.688Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["c5a9faa0-9c95-45aa-b745-e8fbeb3be624:ae7211531cbbd0205b60b13a9c6245eec07c8f5f"]}],"apiVariablesFingerprint":"eba81d06fd01dbcc"}
## node rel.mjs dep 4d2327da-13f7-48a8-9759-23fa5f62a704
{"at":"2026-10-17T04:12:21.360Z","deployment":{"id":"4d2327da-13f7-48a8-9759-23fa5f62a704","status":"SUCCESS","sha":"79b56524cfd64e52d574a683a9f42fef4a7175e9","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-15T01:20:47.688Z","canRollback":true}}
## RO=1 psql.sh -f verify-readonly.sql
 receipt_table 
---------------
 
(1 row)

 fn | security_definer | prelude_body | anon_exec | authenticated_exec | service_exec 
----+------------------+--------------+-----------+--------------------+--------------
(0 rows)

 reporter_user_id | subject_type | subject_id | reports 
------------------+--------------+------------+---------
(0 rows)

 relname | rls | anon_select | authenticated_select | service_select 
---------+-----+-------------+----------------------+----------------
(0 rows)

 conname | references | on_delete 
---------+------------+-----------
(0 rows)

               tbl               |                     conname                      |                           def                            
---------------------------------+--------------------------------------------------+----------------------------------------------------------
 channel_hub_attachment_stages   | channel_hub_attachment_stages_size_bytes_check   | CHECK (((size_bytes >= 1) AND (size_bytes <= 10485760)))
 channel_hub_message_attachments | channel_hub_message_attachments_size_bytes_check | CHECK (((size_bytes >= 1) AND (size_bytes <= 10485760)))
(2 rows)

 fn | prelude_body | anon_exec | authenticated_exec 
----+--------------+-----------+--------------------
(0 rows)

 favourite_fn 
--------------
 t
(1 row)

 idx | valid | uniq 
-----+-------+------
(0 rows)

 verse_id |             slug              | status | visibility  |   privacy   
----------+-------------------------------+--------+-------------+-------------
        1 | aesthetics                    | active | public      | 
        2 | tech                          | active | public      | 
        3 | anime                         | active | public      | 
        4 | car                           | active | public      | 
       11 | phase8-intimate-1775434347968 | active | invite_only | invite_only
       12 | phase8-electric-1775434347968 | active | invite_only | invite_only
       13 | phase8-public-1775434347968   | active | public      | public
       14 | phase8-multi-1775434347968    | active | invite_only | invite_only
      137 | joshua-verse                  | active | invite_only | invite_only
      138 | grunge-v                      | active | invite_only | invite_only
      139 | music-verse                   | active | unlisted    | unlisted
      140 | rora-verse                    | active | invite_only | invite_only
      145 | spiders                       | active | invite_only | invite_only
(13 rows)

 invite_only_rows | audited_rows 
------------------+--------------
                7 |           13
(1 row)

                  fn                   |  owner   | prosecdef |      proconfig       |                    proacl                     | seat_predicates 
---------------------------------------+----------+-----------+----------------------+-----------------------------------------------+-----------------
 authorize_owned_media_v4(uuid,bigint) | postgres | t         | {search_path=public} | {postgres=X/postgres,service_role=X/postgres} |               0
(1 row)

psql exit=0
## other activity / in-flight migration check
            db_now             | current_user 
-------------------------------+--------------
 2026-10-17 04:12:24.956653+00 | postgres
(1 row)

 pid | usename | application_name | state | xact_age | query 
-----+---------+------------------+-------+----------+-------
(0 rows)

psql exit=0
```

### `step1-apply`

```text
### STEP 1 apply 2026-10-17T04:12:38Z
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f step1-native-prelude.sql   (psql 17 via docker postgres:17; sha256 6768c912…)
BEGIN
SET
SET
DO
CREATE FUNCTION
REVOKE
GRANT
COMMIT
psql exit=0
## PostgREST schema cache reload 2026-10-17T04:12:40Z
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "NOTIFY pgrst, 'reload schema';"
NOTIFY
psql exit=0
```

### `step1-verify`

```text
### STEP 1 verify 2026-10-17T04:12:56Z
## RO=1 psql.sh -f verify-readonly.sql  (STEP 1 block = first two result sets)
 receipt_table 
---------------
 
(1 row)

                   fn                   | security_definer | prelude_body | anon_exec | authenticated_exec | service_exec 
----------------------------------------+------------------+--------------+-----------+--------------------+--------------
 expire_verse_dm_operations_v1(integer) | t                | t            | f         | f                  | t
(1 row)
psql exit=0
## PostgREST service-role call: POST /rest/v1/rpc/expire_verse_dm_operations_v1 {p_limit:1} 2026-10-17T04:12:58Z
{"host_is_internal":false,"http":200,"body":"0"}
```

### `step2-baseline-leases`

```text
### baseline worker/lease state during B deploy 2026-10-17T04:13:53Z
            db_now             
-------------------------------
 2026-10-17 04:13:54.866274+00
(1 row)

            name            | leased | lease_until |       last_succeeded_at       | runs  |                              summary                               
----------------------------+--------+-------------+-------------------------------+-------+--------------------------------------------------------------------
 essential.account_deletion | f      |             | 2026-10-17 04:12:00.776127+00 | 21686 | {"due": 0, "failed": 0, "purged": 0, "skipped": 0, "inspected": 0}
 essential.action_receipts  | f      |             | 2026-10-17 04:12:01.071196+00 | 13456 | {"completed": 0}
(2 rows)

 status  | n | claimed | lease_active 
---------+---+---------+--------------
 pending | 2 |       0 |            0
(1 row)

```

### `step2-deploy-B`

```text
### STEP 2 deploy B 2026-10-17T04:13:08Z
## node rel.mjs deploy 69ff67d5e549fdcd4e78bbc34925eae7922d931d 4d2327da-13f7-48a8-9759-23fa5f62a704 79b56524cfd64e52d574a683a9f42fef4a7175e9   (Railway serviceInstanceDeployV2, API service only)
{"at":"2026-10-17T04:13:09.692Z","step":"preconditions","source":"69ff67d5e549fdcd4e78bbc34925eae7922d931d","prior":{"id":"4d2327da-13f7-48a8-9759-23fa5f62a704","status":"SUCCESS","sha":"79b56524cfd64e52d574a683a9f42fef4a7175e9","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-15T01:20:47.688Z","canRollback":true},"varsBefore":"eba81d06fd01dbcc","health":{"status":"ok","deployedSha":"79b56524cfd64e52d574a683a9f42fef4a7175e9"}}
{"at":"2026-10-17T04:13:11.014Z","step":"triggered","deploymentId":"14d2f11b-728b-415e-85f6-82f38ec1d06f","source":"69ff67d5e549fdcd4e78bbc34925eae7922d931d"}
{"at":"2026-10-17T04:13:11.138Z","step":"status","deployment":{"id":"14d2f11b-728b-415e-85f6-82f38ec1d06f","status":"INITIALIZING","sha":"69ff67d5e549fdcd4e78bbc34925eae7922d931d","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T04:13:10.361Z","canRollback":false}}
{"at":"2026-10-17T04:13:21.363Z","step":"status","deployment":{"id":"14d2f11b-728b-415e-85f6-82f38ec1d06f","status":"BUILDING","sha":"69ff67d5e549fdcd4e78bbc34925eae7922d931d","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T04:13:10.361Z","canRollback":false}}
{"at":"2026-10-17T04:14:02.258Z","step":"status","deployment":{"id":"14d2f11b-728b-415e-85f6-82f38ec1d06f","status":"DEPLOYING","sha":"69ff67d5e549fdcd4e78bbc34925eae7922d931d","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T04:13:10.361Z","canRollback":false}}
{"at":"2026-10-17T04:14:12.519Z","step":"status","deployment":{"id":"14d2f11b-728b-415e-85f6-82f38ec1d06f","status":"SUCCESS","sha":"69ff67d5e549fdcd4e78bbc34925eae7922d931d","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T04:13:10.361Z","canRollback":true}}
{"at":"2026-10-17T04:14:13.508Z","step":"PASS","deploymentId":"14d2f11b-728b-415e-85f6-82f38ec1d06f","deployment":{"id":"14d2f11b-728b-415e-85f6-82f38ec1d06f","status":"SUCCESS","sha":"69ff67d5e549fdcd4e78bbc34925eae7922d931d","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T04:13:10.361Z","canRollback":true},"health":{"httpStatus":200,"status":"ok","deployedSha":"69ff67d5e549fdcd4e78bbc34925eae7922d931d","version":"69ff67d5e549","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{}},"varsUnchanged":true,"unrelatedUnchanged":true,"automaticApiTriggers":0}
deploy exit=0
```

### `step2-verify`

```text
2026-10-17T04:15:02Z
{"sha":"69ff67d5e549fdcd4e78bbc34925eae7922d931d","status":"ok","workersAllOk":true,"nWorkers":1}
{"apiActive":["14d2f11b:69ff67d5:SUCCESS"],"triggers":0}
old 4d2327da: REMOVED
            name            | leased |       last_succeeded_at       |                              summary                               
 essential.account_deletion | f      | 2026-10-17 04:15:04.055486+00 | {"due": 0, "failed": 0, "purged": 0, "skipped": 0, "inspected": 0}
 essential.action_receipts  | f      | 2026-10-17 04:15:04.419277+00 | {"completed": 0, "nativeExpired": 0}
 claimed | lease_active | pending 
       0 |            0 |       2
DRAIN-READY
### STEP 2 health after first essential tick 2026-10-17T04:15:19Z
{"sha":"69ff67d5e549fdcd4e78bbc34925eae7922d931d","status":"ok","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-17T04:15:04.318Z","lastSucceededAt":"2026-10-17T04:15:04.427Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1,"successRuns":1}}
```

### `step3-apply`

```text
### STEP 3 PREFLIGHT 2026-10-17T04:15:35Z
## RO=1 psql -c "SELECT reporter_user_id, subject_type, subject_id, count(*) AS reports FROM public.content_reports WHERE reporter_user_id IS NOT NULL GROUP BY 1, 2, 3 HAVING count(*) > 1;"
 reporter_user_id | subject_type | subject_id | reports 
------------------+--------------+------------+---------
(0 rows)
### STEP 3 apply 2026-10-17T04:15:36Z
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f step3-schema-bundle.sql   (sha256 0f88a0bb…)
BEGIN
SET
SET
DO
CREATE TABLE
CREATE INDEX
ALTER TABLE
REVOKE
GRANT
CREATE FUNCTION
CREATE FUNCTION
REVOKE
GRANT
ALTER TABLE
ALTER TABLE
ALTER TABLE
ALTER TABLE
CREATE FUNCTION
CREATE FUNCTION
REVOKE
GRANT
CREATE INDEX
COMMIT
psql exit=0
### STEP 3 committed-at check 2026-10-17T04:15:39Z
```

### `step3-verify`

```text
### STEP 3 verify 2026-10-17T04:15:53Z
## RO=1 psql.sh -f verify-readonly.sql  (STEP 3 blocks)
           relname           | rls | anon_select | authenticated_select | service_select 
-----------------------------+-----+-------------+----------------------+----------------
 verse_dm_operation_receipts | t   | f           | f                    | t
(1 row)

                 conname                  | references | on_delete 
------------------------------------------+------------+-----------
 verse_dm_operation_receipts_user_id_fkey | rora       | c
(1 row)

               tbl               |                     conname                      |                           def                            
---------------------------------+--------------------------------------------------+----------------------------------------------------------
 channel_hub_attachment_stages   | channel_hub_attachment_stages_size_bytes_check   | CHECK (((size_bytes >= 1) AND (size_bytes <= 50000000)))
 channel_hub_message_attachments | channel_hub_message_attachments_size_bytes_check | CHECK (((size_bytes >= 1) AND (size_bytes <= 50000000)))
(2 rows)

                              fn                               | prelude_body | anon_exec | authenticated_exec 
---------------------------------------------------------------+--------------+-----------+--------------------
 expire_verse_dm_operations_v1(integer)                        | f            | f         | f
 commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb) | f            | f         | f
(2 rows)

 favourite_fn 
--------------
 t
(1 row)

                  idx                  | valid | uniq 
---------------------------------------+-------+------
 content_reports_reporter_subject_uidx | t     | t
(1 row)

psql exit=0
## PostgREST DDL auto-reload event trigger present?
     evtname      |    evtevent     | evtenabled 
------------------+-----------------+------------
 pgrst_ddl_watch  | ddl_command_end | O
 pgrst_drop_watch | sql_drop        | O
(2 rows)

```

### `step3-d066`

```text
### STEP 3 D-066 runtime read: B's next essential.action_receipts tick after step 3 commit (~04:15:38Z) 2026-10-17T04:16:09Z
## RO=1 psql -c "SELECT now() db_now, name, last_started_at, last_succeeded_at, first_failed_at, error_code, runs, summary FROM essential_worker_state WHERE name='essential.action_receipts';"   (repeated until last_succeeded_at > 04:15:39Z)
            db_now             |           name            |        last_started_at        |       last_succeeded_at       | first_failed_at | error_code | runs  |               summary                
-------------------------------+---------------------------+-------------------------------+-------------------------------+-----------------+------------+-------+--------------------------------------
 2026-10-17 04:17:07.896289+00 | essential.action_receipts | 2026-10-17 04:17:04.347051+00 | 2026-10-17 04:17:04.452018+00 |                 |            | 13459 | {"completed": 0, "nativeExpired": 0}
(1 row)
## /health action_receipts 2026-10-17T04:17:08Z
{"sha":"69ff67d5e549fdcd4e78bbc34925eae7922d931d","status":"ok","workersAllOk":true,"action_receipts":{"status":"ok","lastStartedAt":"2026-10-17T04:17:04.357Z","lastSucceededAt":"2026-10-17T04:17:04.462Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":2,"successRuns":2}}
```

### `step4-deploy-R`

```text
### STEP 4 deploy R 2026-10-17T04:17:20Z
## node rel.mjs deploy 2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49 14d2f11b-728b-415e-85f6-82f38ec1d06f 69ff67d5e549fdcd4e78bbc34925eae7922d931d   (Railway serviceInstanceDeployV2, API service only)
{"at":"2026-10-17T04:17:22.327Z","step":"preconditions","source":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49","prior":{"id":"14d2f11b-728b-415e-85f6-82f38ec1d06f","status":"SUCCESS","sha":"69ff67d5e549fdcd4e78bbc34925eae7922d931d","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T04:13:10.361Z","canRollback":true},"varsBefore":"eba81d06fd01dbcc","health":{"status":"ok","deployedSha":"69ff67d5e549fdcd4e78bbc34925eae7922d931d"}}
{"at":"2026-10-17T04:17:23.411Z","step":"triggered","deploymentId":"cf3a490d-cb83-4ae2-95a8-761a803ce75d","source":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49"}
{"at":"2026-10-17T04:17:23.563Z","step":"status","deployment":{"id":"cf3a490d-cb83-4ae2-95a8-761a803ce75d","status":"INITIALIZING","sha":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T04:17:22.769Z","canRollback":false}}
{"at":"2026-10-17T04:17:33.768Z","step":"status","deployment":{"id":"cf3a490d-cb83-4ae2-95a8-761a803ce75d","status":"BUILDING","sha":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T04:17:22.769Z","canRollback":false}}
{"at":"2026-10-17T04:18:24.972Z","step":"status","deployment":{"id":"cf3a490d-cb83-4ae2-95a8-761a803ce75d","status":"SUCCESS","sha":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T04:17:22.769Z","canRollback":true}}
{"at":"2026-10-17T04:18:26.002Z","step":"PASS","deploymentId":"cf3a490d-cb83-4ae2-95a8-761a803ce75d","deployment":{"id":"cf3a490d-cb83-4ae2-95a8-761a803ce75d","status":"SUCCESS","sha":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-17T04:17:22.769Z","canRollback":true},"health":{"httpStatus":200,"status":"ok","deployedSha":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49","version":"2ccb0ec0f318","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-17T04:18:21.638Z","lastSucceededAt":"2026-10-17T04:18:21.736Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1,"successRuns":1}},"varsUnchanged":true,"unrelatedUnchanged":true,"automaticApiTriggers":0}
deploy exit=0
```

### `step4-verify`

```text
### STEP 4 verify 2026-10-17T04:19:11Z
2026-10-17T04:19:09Z
{"apiActive":["cf3a490d:2ccb0ec0:SUCCESS"],"triggers":0,"vars":"eba81d06fd01dbcc"}
B 14d2f11b: REMOVED
{"sha":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49","status":"ok","workersAllOk":true,"nWorkers":13,"notOk":[]}
```

### `step5-apply`

```text
### STEP 5 apply 2026-10-17T04:19:22Z  (R live: cf3a490d, B REMOVED)
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f step5-first-generation.sql   (sha256 2a84dce0…)
BEGIN
SET
SET
DO
CREATE FUNCTION
DO
psql:/release/step5-first-generation.sql:199: NOTICE:  B4 first-generation rows changed: 6 (expected initial 6; replay 0)
COMMIT
psql exit=0
### STEP 5 done 2026-10-17T04:19:25Z
```

### `step5-verify`

```text
### STEP 5 verify 2026-10-17T04:19:38Z
## RO=1 psql.sh -f verify-readonly.sql  (STEP 5 blocks)
 verse_id |             slug              | status | visibility  |   privacy   
----------+-------------------------------+--------+-------------+-------------
        1 | aesthetics                    | active | invite_only | 
        2 | tech                          | active | invite_only | 
        3 | anime                         | active | invite_only | 
        4 | car                           | active | invite_only | 
       11 | phase8-intimate-1775434347968 | active | invite_only | invite_only
       12 | phase8-electric-1775434347968 | active | invite_only | invite_only
       13 | phase8-public-1775434347968   | active | invite_only | invite_only
       14 | phase8-multi-1775434347968    | active | invite_only | invite_only
      137 | joshua-verse                  | active | invite_only | invite_only
      138 | grunge-v                      | active | invite_only | invite_only
      139 | music-verse                   | active | invite_only | invite_only
      140 | rora-verse                    | active | invite_only | invite_only
      145 | spiders                       | active | invite_only | invite_only
(13 rows)

 invite_only_rows | audited_rows 
------------------+--------------
               13 |           13
(1 row)

                  fn                   |  owner   | prosecdef |      proconfig       |                    proacl                     | seat_predicates 
---------------------------------------+----------+-----------+----------------------+-----------------------------------------------+-----------------
 authorize_owned_media_v4(uuid,bigint) | postgres | t         | {search_path=public} | {postgres=X/postgres,service_role=X/postgres} |               4
(1 row)

psql exit=0
## media function identity vs before (sha256 of pg_get_functiondef, owner, secdef, config, acl)
                         def_sha256_after                         |          def_md5_after           |                          wrapper_sha256                          
------------------------------------------------------------------+----------------------------------+------------------------------------------------------------------
 e6e6475980178dd405cc3034b2d92bc2ab889207ecbe64e80810e813ae0a3ebb | d51b4d308b293b533b4d54de2ebe6deb | 5c599a3a01f4a248543bd2671f705cb46fa41a25b515b28795bbb5de99614d69
(1 row)

## before-evidence keys (catalog-owner-policy-media-before.json at R)
{"atUtc":"2026-10-17T00:26:52.146Z","readOnly":true,"writes":0,"definition":"CREATE OR REPLACE FUNCTION public.authorize_owned_media(p_id uuid, p_viewer bigint DEFAULT…","sha256":"5c599a3a01f4a248543bd2671f705cb46fa41a25b515b28795bbb5de99614d69","missingMemberships":[{"verse_id":1,"persona_id":"242","user_id":"216","membership_status":null,"account_unavailable":false},{"verse_id":1,"persona_id":"243","user_id":"217","membership_status":null,"account_unavailable":false},{"verse_id":1,"persona_id":"396","user_id":"275","membership_status":null,"account_unavailable":false},{"verse_id":1,"persona_id":"402","user_id":"276","membership_status":null,"account_unavailable":true},{"verse_id":1,"persona_id":"403","user_id":"277","membership_status":null,"account_unavailable":true}],"predefinedResourceCounts":[]}
v4: {"definition":"CREATE OR REPLACE FUNCTION public.authorize_owned_media_v4(p_id uuid, p_viewer bigint DEFA…","sha256":"e03159ad06c0333e53fdae60697a14616345f3272ba1ff397c8d841e2d3f423e"}
```

### `step5-discover`

```text
### STEP 5 /verses/discover probe for Verse 139 2026-10-17T04:20:10Z
## node --env-file=<backend .env> probe139.mjs   (test account 78, one session, 5-min TTL, GET only)
{"at":"2026-10-17T04:20:10.871Z","session":{"userId":78,"username":"testing","ttl":"5 min, not dropped"}}
{"at":"2026-10-17T04:20:11.988Z","GET":"/verses/discover","http":200,"total":30,"topKeys":["verses","total","offset","limit","nextOffset","catalogVersion","query","recipe_key","section","template_key","inclusion_rule","traceId"],"verse139Present":true,"verse139":{"keys":["accent_color","activity_score","catalog_generation","catalog_section","content_count","description","founding_at","hero_type","hero_value","is_predefined","join_mode","member_count","name","recipe_key","showcase","slug","status","tagline","template_key","verse_id","view_count","visibility"],"tagline":null,"description":null,"founding_at":null,"visibility":"invite_only","showcase":["browseAnimationUrl","heroImageUrl"]}}
{"at":"2026-10-17T04:20:12.636Z","GET":"/verses/discover?q=Music","http":200,"total":1,"topKeys":["verses","total","offset","limit","nextOffset","catalogVersion","query","recipe_key","section","template_key","inclusion_rule","traceId"],"verse139Present":true,"verse139":{"keys":["accent_color","activity_score","catalog_generation","catalog_section","content_count","description","founding_at","hero_type","hero_value","is_predefined","join_mode","member_count","name","recipe_key","showcase","slug","status","tagline","template_key","verse_id","view_count","visibility"],"tagline":null,"description":null,"founding_at":null,"visibility":"invite_only","showcase":["browseAnimationUrl","heroImageUrl"]}}
{"at":"2026-10-17T04:20:13.266Z","GET":"/verses/discover?q=music-verse","http":200,"total":1,"topKeys":["verses","total","offset","limit","nextOffset","catalogVersion","query","recipe_key","section","template_key","inclusion_rule","traceId"],"verse139Present":true,"verse139":{"keys":["accent_color","activity_score","catalog_generation","catalog_section","content_count","description","founding_at","hero_type","hero_value","is_predefined","join_mode","member_count","name","recipe_key","showcase","slug","status","tagline","template_key","verse_id","view_count","visibility"],"tagline":null,"description":null,"founding_at":null,"visibility":"invite_only","showcase":["browseAnimationUrl","heroImageUrl"]}}
exit=0
```

### `final-state`

```text
### Final state 2026-10-17T04:20:38Z
{"sha":"2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49","status":"ok","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"nWorkers":13}
{"apiActive":["cf3a490d-cb83-4ae2-95a8-761a803ce75d:2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49:SUCCESS"],"automaticApiTriggers":0,"apiVariablesFingerprint":"eba81d06fd01dbcc","otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["c15b5dff-c1ee-4448-b52b-9b86fd371e6d:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["c5a9faa0-9c95-45aa-b745-e8fbeb3be624:ae7211531cbbd0205b60b13a9c6245eec07c8f5f"]}]}
```

## Appendix: helper scripts (scratch copies, run from the operator session)

### `psql.sh`  sha256 `f64f9472d775c0fdd4132758501e82c986679c2d74b0d8fce78cfc7af61793b6`

```bash
#!/usr/bin/env bash
# Run real psql 17 (docker postgres:17) against the production DATABASE_URL from the
# backend .env, without the URL appearing in any host process argument or output.
#   psql.sh -f <file in this dir>            -> psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /release/<file>
#   psql.sh -c "<sql>"                       -> psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "<sql>"
set -u
DIR=/tmp/claude-1000/-home-iamnaym0ri-projects/3146d976-cc5e-499c-82a8-5e076357e962/scratchpad/release-r
NODE=/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node
DATABASE_URL=$("$NODE" -e "const r=require('module').createRequire('/home/iamnaym0ri/projects/rora-main-b4/backend-logic/package.json');process.stdout.write(r('dotenv').parse(require('fs').readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env')).DATABASE_URL)")
export DATABASE_URL
# RO=1 forces every transaction read-only (preflight / verify runs).
export PGOPTIONS=""; [ "${RO:-0}" = 1 ] && PGOPTIONS="-c default_transaction_read_only=on"
mode=$1; arg=$2
if [ "$mode" = "-f" ]; then
  exec docker run --rm -i --network host -e DATABASE_URL -e PGOPTIONS -v "$DIR":/release:ro postgres:17 \
    sh -c 'exec psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "/release/$0"' "$arg"
else
  exec docker run --rm -i --network host -e DATABASE_URL -e PGOPTIONS postgres:17 \
    sh -c 'exec psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "$0"' "$arg"
fi
```

### `rel.mjs`  sha256 `56ce732c4471e71b5c3098a01c31610e7338e38927d8b78fd3b0bc40be5fdd2c`

```js
// MAIN-B4 release helper (operator session, owner grant 2026-10-17). Modeled on
// docs/reports/feed-batch2-release-evidence/execution-record/{runtime,deploy-api}.mjs.
// Never prints tokens, connection strings or variable values.
//   node rel.mjs health
//   node rel.mjs rail                          -> triggers, API active/latest deployments, variable fingerprint
//   node rel.mjs dep <deploymentId>            -> one deployment (status, commitHash, canRollback)
//   node rel.mjs deploy <sha> <priorDeploymentId> <priorSha>
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire('/home/iamnaym0ri/projects/rora-main-b4/backend-logic/package.json');
const local = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8', API = '6c69ae7e-7a42-40a1-9cf7-45936d7e298c';
const KEY = new URL('./fingerprint-key', import.meta.url).pathname;
const must = (v, label) => { if (!v) throw Error(label); };
const now = () => new Date().toISOString();
const out = (o) => console.log(JSON.stringify({ at: now(), ...o }));

async function gql(query, variables = {}) {
  const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST',
    headers: { authorization: `Bearer ${local.BUILD_RAILWAY_TOKEN}`, 'content-type': 'application/json', 'user-agent': 'Rora-MainB4-owner-granted-release/1' },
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

### `probe139.mjs`  sha256 `97bb8c5ae2a51ee54c856e7bb6eec21d779b23bd6e11cadc382e6edbca32da03`

```js
// STEP 5 read-only API probe: Verse 139 in /verses/discover, as designated test account 78.
// One minted session (5-minute TTL, left to expire; not dropped), GET requests only. Never prints the cookie.
// node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env probe139.mjs
import { mintSession } from '/home/iamnaym0ri/projects/rora-main-b4/backend-logic/scripts/intelligence/e2eSession.mjs';
const API = 'https://api.rorasocial.com';
const find = (node, hits = []) => {
  if (Array.isArray(node)) node.forEach((n) => find(n, hits));
  else if (node && typeof node === 'object') {
    if ([node.verse_id, node.verseId, node.id].some((v) => String(v) === '139') || node.slug === 'music-verse') hits.push(node);
    else Object.values(node).forEach((v) => find(v, hits));
  }
  return hits;
};
const describe = (v) => v && ({ keys: Object.keys(v).sort(), tagline: v.tagline ?? null, description: v.description ?? null,
  founding_at: v.founding_at ?? v.foundingAt ?? null, visibility: v.visibility ?? null,
  showcase: v.showcase !== undefined ? Object.keys(v.showcase || {}).sort() : undefined, hero: v.hero !== undefined ? Object.keys(v.hero || {}).sort() : undefined });
const count = (b) => { for (const k of ['verses', 'items', 'results', 'data']) if (Array.isArray(b?.[k])) return b[k].length; return Array.isArray(b) ? b.length : null; };
const s = await mintSession({ userId: 78, connectionString: process.env.DATABASE_URL, secret: process.env.SESSION_SECRET, ttlMs: 5 * 60 * 1000 });
console.log(JSON.stringify({ at: new Date().toISOString(), session: { userId: s.user.id, username: s.user.username, ttl: '5 min, not dropped' } }));
for (const path of ['/verses/discover', '/verses/discover?q=Music', '/verses/discover?q=music-verse']) {
  const r = await fetch(API + path, { headers: { cookie: s.cookie, accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
  const text = await r.text(); let body; try { body = JSON.parse(text); } catch { body = null; }
  const hits = body ? find(body) : [];
  console.log(JSON.stringify({ at: new Date().toISOString(), GET: path, http: r.status, total: count(body), topKeys: body && !Array.isArray(body) ? Object.keys(body) : null,
    verse139Present: hits.length > 0, verse139: describe(hits[0]), nonJson: body ? undefined : text.slice(0, 120) }));
}
```

