# VERSE-B6S2 Stage 2: release application receipt

Server agent, direct operator session on rora-Server. Run under the owner's one-time grant of 2026-10-27 ("OWNER GRANT, VERSE-B6S2 Stage 2"), which approves the runbook in proposal §6, §2's owner-run checks and §9's rollback (#134 D1–D4, owner item 18). That covers the sensitive items #2, #3 with S2-DEL-02, and item 14. Nothing went through the relay.

## Result

| | |
|---|---|
| **R2** | `f02d252d59dccdc2b92b4cc285495b340b8ee91f` on `server/verse-b6-s2-r` (`combined-source` #1012). The deployed commit. This receipt is a docs commit after R2 |
| **API** | Railway deployment **`b2e87990-1ce2-4f57-a73d-a9583957df8c`**: SUCCESS at 18:38:55Z, source R2. `/health`: `deployedSha=R2`, `status=ok` |
| **API rollback target** | Railway **`cf09d379-cf7e-4e15-a4a7-f0613b5e84dc`**, which runs R `9a2ca7cc`. It was built at 18:29Z with the post-E1 variables, and it was the deployment the final P0 found active. **Never `9df352ba`, `446995f5`, `79b56524` or `4d2327da`.** Not `663f546c` either (it runs `main` `b4642c05`, see Disclosure 1), and not `5a09f517` (R built with the pre-E1 variables) |
| **Migrations** | #1 18:32:57–18:33:00Z, #2 18:33:21–23Z, #3 18:33:32–34Z, #4 18:33:41–43Z, #5 18:33:53–54Z. Each pre-check passed; each verified (one pre-existing exception under #4, Disclosure 3); the D-066 runtime reads all passed |
| **§7 deploy checks** | The start log has "Platform heartbeat armed" (18:38:42Z) and no "writers are DISABLED" line. A `platform_heartbeats` row from R2 (`release_id=f02d252d…`, writer `b2fb3b52…`, tick slot 18:35:00) was there at 18:39:20Z, within a minute of the start |
| **Item 14** | `plan`: targetCount **51**, refreshCount **44** (alreadyCurrent 7). `apply --yes`: changed **44** = refreshCount; verification total 51, withControls 51, **stampMismatch 0**. Second `plan`: **refreshCount 0** (51 current) |
| **E2** | Not a release gate (grant step 5). **Clear at T+2** (18:40:33Z): no "earliest-tick read failed" or "latest-observation read failed" line in R2's log, and the read path itself works as `service_role` over SQL and PostgREST (18:41Z). The T+30 check (19:09Z) will be added to this receipt as an addendum |
| **Unchanged** | API variables fingerprint `fdf24c3dcb09c28d` (this session's key; Disclosure 2), recorded at P0 after E1 and unchanged through both deploys. Every other Railway service unchanged; 0 automatic triggers. Website not touched. `main` not pushed |

## Timeline (UTC, 2026-10-27)

| Time | Event |
|---|---|
| 18:21:59 | Session start. The Stage 1 scratchpad had been wiped, so work moved to a durable folder (`~/rora-b6s2-stage2-release/`). Fetched R2 (`origin/server/verse-b6-s2-r` = R2). The proposal and the ten SQL files from R2 passed `sha256sum -c`. R2 `backend-logic` = `71a52870…` |
| 18:23:41 | **P0 (1) did not match.** `/health` reported `deployedSha=b4642c05`. The only active API deployment was `663f546c`, created at 18:19:11Z from `main` `b4642c05` by the owner's E1 Deploy. E1 itself was done (`DISABLE_PLATFORM_TELEMETRY_WRITERS` absent; verifier key names present). **Stopped and told the owner** |
| 18:24 | Identified `b4642c05`: the 8 Oct C7 candidate, an ancestor of `1805fe28` and R, and 292 backend/shared files behind R. R's `5a09f517` was REMOVED (rollback still offered) |
| 18:25–18:32 | Read-only preparation: the five pre-checks were dry-run (all `t`); P0's legal check at R2; the DELETE-grant diagnosis (Disclosure 3) |
| 18:29:05 | On the owner's "please do": the guarded deploy of R `9a2ca7cc` on top of `663f546c` created **`cf09d379`**. BUILDING 18:29:18, DEPLOYING 18:32:12, SUCCESS 18:32:23 |
| 18:32:36 | **P0 rerun: every reading matched** (R, `cf09d379` active, 0 triggers, fingerprint `fdf24c3d…`, the variable names, R2 binding, hashes) |
| 18:32:53–18:33:57 | Migrations #1–#5, each with its pre-check, apply, verify and D-066 read |
| 18:34:05 | **R2 deploy** created `b2e87990`. BUILDING 18:34:18, DEPLOYING 18:38:45, SUCCESS 18:38:55; the guard checks passed at 18:38:56 |
| 18:39:06–18:39:37 | §7: start log, heartbeat row, `/health` |
| 18:39:37–18:40:14 | Item 14: `plan` (18:39:37), `apply --yes` (18:39:48), second `plan` (18:40:12) |
| 18:40:33 | E2 check 1, plus the final Railway reading (`b2e87990` the only active deployment, fingerprint unchanged) |
| 18:41:11 | E2 read path exercised read-only |
| 19:09 | E2 check 2 (T+30), added as an addendum |

## Disclosures and deviations

1. **E1's Deploy built `main`, not R.**
   - The API service's source branch is `main`. So the dashboard Deploy that applied E1 built `main`'s head, `b4642c05` (8 Oct). From 18:19:11Z to about 18:32:23Z, roughly 13 minutes, the API ran that code against the current schema.
   - The P0 stop rule triggered; nothing was applied.
   - On the owner's instruction the operator redeployed R by the guarded method (`cf09d379`), which built R with the current variables, so E1 stayed in effect.
   - During the window `b4642c05` wrote heartbeat rows (release `b4642c05`, the 18:25 and 18:30 slots).
   - **For later releases:** on the API service, don't use the dashboard's Deploy (or Redeploy, or "Deploy Latest Commit") after a variable change. Ask the operator to redeploy the intended commit by the guarded method instead.
2. **Fingerprint key.** The MAIN-B5/Stage 1 key lived in a wiped scratchpad. This session made a new key (`tools/fingerprint-key`, not published), so `fdf24c3dcb09c28d` doesn't compare with Stage 1's `a5fa9f67…`. The grant asks that the fingerprint stay the one P0 recorded, and it did, across both deploys.
3. **#4, a pre-existing grant (finding for the owner).**
   - The ledger's owner-run check for #4 expects `service_role` to still lack DELETE on `verse_moderation_actions`. **Before #4**, the live ACL already gave `service_role` `arwdDxtm` on that table and on `verse_moderation_reports`: DELETE and TRUNCATE included, with no trigger or rule guarding the history table.
   - #4 changes no grant. The two ACLs are byte-identical before and after (`m4-pre` against `m4-verify`), and #4's own guard (the ten columns) passed.
   - The literal check reads `f` in `m4-verify` and is recorded as such. The append-only premise in #4's design notes doesn't hold in production. That doesn't make #4 unsafe: the function is SECURITY INVOKER and writes exactly as the API did.
   - Revoking DELETE/TRUNCATE from `service_role` on the history table would be a separate owner decision. It was not done.
4. **Ledger #2.**
   - Check 5 (the `PUT /verses/:id/roles` smoke on a fixture Verse) was not run. It is a write, and the grant authorizes only the read-only checks.
   - The ledger's check 3 names the earlier 4-argument signature. The file and proposal §2 define the 5-argument function, and that was verified.
   - The file's `DROP FUNCTION IF EXISTS` of the draft overload dropped nothing (NOTICE: does not exist), as the ledger expected for production.
5. **D-066 runtime reads.**
   - #1 and #5 were read through PostgREST as the backend's service role (GET only) and by role-switched SQL.
   - #2 and #4 used role-switched SQL (`SET LOCAL ROLE service_role; has_function_privilege(current_user, …)`), because the API reaches the database through PostgREST as `service_role` (`shared/db.js` has no direct SQL).
   - `rest-read.mjs` first reported #1's read as FAIL because PostgREST answered **206** (exact count with a smaller limit). The data was read, with no error. The tool was fixed to accept 206 and the read was repeated (PASS). Both lines are in the log.
6. **Item 14's run.** It ran from the relay's shared checkout `rora-main-b4/backend-logic` at R2 (HEAD = R2 and clean, checked first; no relay turn running; `package*.json` identical to R; `node_modules` present). It used `node --env-file=<backend .env>`, because dotenv found no `.env` in that checkout. No value was printed.
7. **Read-only reads beyond the grant's list:**
   - the DELETE-grant diagnosis (`m4-delete-grant.sql`);
   - heartbeat and start-log baselines on R;
   - the E2 read-path check (`e2-readpath.sql` and two PostgREST GETs).
8. **`/health` workers.** Right after the start only `poller` was listed. The essential workers register on their first run, as in earlier rounds; see E2 check 2 for the later state.
9. **#1's live receipt.** This receipt is #1's live receipt. W-2 enabling (`maxFiles = 5`) stays a later client step and was not done.

## E2

- **Check 1, T+2 (18:40:33Z):** R2's deployment log, 64 lines from 18:38:41Z to 18:40:14Z, shows `earliest-tick read failed` 0, `latest-observation read failed` 0, `Platform heartbeat armed` 1 and `writers are DISABLED` 0.
- **The read path, exercised read-only (18:41Z).** `platform_heartbeats` and `platform_probe_observations` both grant `service_role` SELECT (RLS on, no policies; `service_role` bypasses RLS).
  - A role-switched read returns the earliest tick, `2026-08-22 04:10:00+00`, and 4 probe keys.
  - PostgREST GETs as the backend's service role, with the model's exact column lists, return 206 with rows (3,564 heartbeats; 14,241 probe observations, the newest at 18:35Z).
  - So the reads that logged those lines on 22 Oct succeed now.
- **Baseline on R (`cf09d379`, 18:34Z):** 63 lines; heartbeat armed at 18:32:23Z; no E2 line.
- **Owner-run:** the Health read for `summary.monitoring.state:"current"` is the owner's (proposal §7), with no agent token.
- **Still to do:** the T+30 log check (scheduled for 19:09Z). It is added as an addendum below. If the lines appear and persist, E2 stays open as a named issue.

## Rollback position

- **API:** `cf09d379` (R `9a2ca7cc`, post-E1 variables), or a guarded redeploy of `commitSha=9a2ca7cc`. It runs with all five migrations in place (§2, §9). Never `9df352ba`, `446995f5`, `79b56524`, `4d2327da`, `663f546c` or `5a09f517`.
- **Schema:** only on the owner's ask, after the API (proposal §9):
  - #5r and #4r only once the API is on R;
  - #1r refuses while multi-attachment rows exist;
  - #2r;
  - #3r any time (erasure already done stays done).
- **Item 14:** the refreshed manifests stay valid for the R API (proposal §9).

## Hashes

| File | sha256 |
|---|---|
| `docs/reports/verse-batch6/stage2/release-proposal-stage2.md` at R2 | `d49f30f8727c493d33302307892ab2162ef31f912b78129ae40f878c94d87129` |
| `B6S2_2026-10-26_channel_hub_multi_attachment.sql` | `4c0c76cf5704bd20f598ea499d49d3e58fd6294773fc636bcb55f974a12fa777` |
| `B6S2_2026-10-26_channel_hub_multi_attachment.rollback.sql` | `69d4f820e05aa205aa63bb53df70d4d32078bb2372de7fc9dc594b328db3ca6e` |
| `B6S2_2026-10-26_verse_custom_role_identity.sql` | `f0b74f2b882cdaa1be906809c990f0021630a457d856c9d1b9dc53f2d3c82fc1` |
| `B6S2_2026-10-26_verse_custom_role_identity.rollback.sql` | `efa74cbafbca9c59178f544b5923bc28ae16a98eba00bc31fa63a0c399df0306` |
| `B6S2_2026-10-26_account_purge_verse_member_records.sql` | `e2fd9245064ce7e200031b2dfcefd51608fdfc60674b52542ca8f717608ddd9d` |
| `B6S2_2026-10-26_account_purge_verse_member_records.rollback.sql` | `043f8a55b0f43985ff0f311e3fd556c4d79bb067fc18facbb4e9c9e05da9324d` |
| `B6S2_2026-10-26_moderation_report_decision.sql` | `feaa1fa994f119a6e8d9a94e3a9152941741d222b49d74b3fef5deaec4208991` |
| `B6S2_2026-10-26_moderation_report_decision.rollback.sql` | `4ab007f467d1038e073728a0b9ad24c8cc5624d30b96b7ac9e4617bae6b566bd` |
| `B6S2_2026-10-26_verse_resource_operation_identity.sql` | `7d5509f1cf731b889699e2fc8c42dcff963252581b44cce904e9074ea9b40aff` |
| `B6S2_2026-10-26_verse_resource_operation_identity.rollback.sql` | `ae7d54364fd288d7643fd936c3871ed12072d0aca682b78501d91181e5414e78` |

The check files and tools are hashed in Appendix B.

| Function (live md5) | Before | After |
|---|---|---|
| `allocate_channel_hub_attachment_stage` | `3a1d018c71760996e60f79873b4cdd20` | `336032409f667f9033d2ce626d9cb4ca` |
| `get_channel_hub_attachment_access_target` | `6c417a2ddca18925af53ecfe604ba4f2` | `b60c975a73378d55668784e17d089700` |
| `apply_channel_hub_message_send` (12-argument v1) | `88ce99fc3ccbbd42d1ea760b4dceb374` | unchanged |
| `mutate_self_verse_membership_v1` | `11650d3a1182b1d7cef1340bed28b8b5` | `2e9b59d7b70ddac1ab7e1cd7602b085e` |
| `purge_account_database_v2(bigint,uuid,jsonb,text)` | `9772ff20bb95261259ab035613c2f616` | `23e9e5ff551b241c79fca871ba4a4d31` |

The new functions are:
- `apply_channel_hub_message_send_v2(…12)`;
- `channel_hub_stage_ids_distinct(uuid[])`;
- `apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[],jsonb)`;
- `decide_verse_moderation_report_v1(bigint,bigint,text,jsonb,jsonb)`.

## Not done (outside the grant)

- No environment variable, secret, worker or service setting was touched by the operator. E1 was the owner's.
- No SQL beyond P0's and §2's read-only checks, the heartbeat reads, the five migrations, their verification reads and item 14's script.
- No rollback file.
- `main` was not pushed or merged.
- No website deploy.
- W-2's five images were not enabled.
- Works 3485–3487 were not touched.
- No invite revoked.
- No Railway credential rotation.
- No phone action.
- No social write.

## Next

1. The owner records `backend-live` and posts the say line.
2. The server verifies read-only (`deploy-verified`, proposal §7). The owner's Health read for `summary.monitoring.state:"current"` is owner-run.
3. Both phones install R2 in place under `phones-available` (§8).
4. Standby (#135); the owner decides acceptance (B6-2.14).
5. Separately, the owner decides on the moderation-history grant (Disclosure 3).

## Appendix A: session logs, verbatim, in order

Each block is the file the command wrote with `tee`. Timestamps are UTC, except the backend logger's local time (PDT) in item 14's output. The read-only dry runs of the five pre-checks (18:25Z) printed to the terminal only; the gated pre-checks in `m1.txt`–`m5.txt` are the record.

### logs/P0-railway.txt

````text
### P0 Railway/health 2026-10-27T18:23:41Z  (project token from the backend .env)
$ node rel.mjs health
{"at":"2026-10-27T18:23:41.891Z","health":{"httpStatus":200,"status":"ok","deployedSha":"b4642c052118e47f296f9373b494e0deb673d1ae","version":"b4642c052118","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","poller":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-27T18:22:26.177Z","lastSucceededAt":"2026-10-27T18:22:26.242Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":2,"successRuns":2}}}
$ node rel.mjs rail
{"at":"2026-10-27T18:23:42.734Z","automaticApiTriggers":0,"api":{"latest":{"id":"663f546c-67d8-455a-bb4f-ae8adbbc9257","status":"SUCCESS","sha":"b4642c052118e47f296f9373b494e0deb673d1ae","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:19:11.744Z"},"active":[{"id":"663f546c-67d8-455a-bb4f-ae8adbbc9257","status":"SUCCESS","sha":"b4642c052118e47f296f9373b494e0deb673d1ae","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:19:11.744Z"}]},"otherServices":[{"id":"6d403f48-740f-43b0-a4ac-68fc5a8bde28","name":"rora-tail-gateway","active":["2d0fe012-7235-4e6c-a0bb-dd4f47e2b812:null"]},{"id":"6215a07a-009c-43d1-b433-46413f67cb18","name":"rora-tail-pg","active":["715c064b-f309-49a1-90cc-92c5bf448613:null"]},{"id":"7ed61081-a7d9-4ab4-bf4c-880285068281","name":"Redis","active":["6cdd774c-4df2-43be-91ad-703aabd7b684:null"]},{"id":"d1aadb19-79ef-4302-a31b-efa420cf9b0d","name":"push dispatcher","active":["4298cb76-8597-4866-b04a-c53ff9ffded6:b4642c052118e47f296f9373b494e0deb673d1ae"]},{"id":"8f56d2df-c9f4-4d6c-a6ca-9bd9477b3496","name":"function-bun","active":["0100bbb6-4ca9-4f0d-b32a-e7c420401e41:null"]},{"id":"86116cb2-35ff-4192-a6cc-d988384dd828","name":"builder","active":["56210975-4eda-4169-b65b-4b17db2e6651:e1b3056779c72d454beda2fb86cad57730cff371"]},{"id":"26a2ef99-1d85-41e3-abd9-410055bc19cc","name":"verse rec worker","active":["af429663-a7ce-4e89-8306-9ec85ac377c2:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"b1c49293-4a96-461d-9755-ab97016872aa","name":"growth daily","active":["fdbe9986-60e7-49bd-be91-110df5129f54:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"d781f166-00c8-4316-aa08-3db476e1557d","name":"audience daily","active":[]},{"id":"20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38","name":"scrapper","active":["26cadcfc-2aa1-480a-872e-3ce11cd278b7:256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1"]},{"id":"93baea88-56c5-4451-b0dd-e87c3256c05a","name":"adorable-analysis","active":["2cce0a2c-e0b0-4ec5-a375-6d6aebf101df:b4642c052118e47f296f9373b494e0deb673d1ae"]}],"apiVariablesFingerprint":"fdf24c3dcb09c28d"}
$ node rel.mjs envnames DISABLE_PLATFORM_TELEMETRY_WRITERS RORA_VERIFIER_KEY_ACTIVE RORA_VERIFIER_KEY_K1
{"at":"2026-10-27T18:23:43.116Z","names":{"DISABLE_PLATFORM_TELEMETRY_WRITERS":false,"RORA_VERIFIER_KEY_ACTIVE":true,"RORA_VERIFIER_KEY_K1":true}}
````

### logs/restore-R-deploy.txt

````text
### Restore R (owner: "please do") 2026-10-27T18:29:05Z  (project token)
$ node rel.mjs deploy 9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc 663f546c-67d8-455a-bb4f-ae8adbbc9257 b4642c052118e47f296f9373b494e0deb673d1ae
{"at":"2026-10-27T18:29:07.409Z","step":"preconditions","source":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","prior":{"id":"663f546c-67d8-455a-bb4f-ae8adbbc9257","status":"SUCCESS","sha":"b4642c052118e47f296f9373b494e0deb673d1ae","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:19:11.744Z","canRollback":true},"varsBefore":"fdf24c3dcb09c28d","health":{"status":"ok","deployedSha":"b4642c052118e47f296f9373b494e0deb673d1ae"}}
{"at":"2026-10-27T18:29:08.432Z","step":"triggered","deploymentId":"cf09d379-cf7e-4e15-a4a7-f0613b5e84dc","source":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc"}
{"at":"2026-10-27T18:29:08.579Z","step":"status","deployment":{"id":"cf09d379-cf7e-4e15-a4a7-f0613b5e84dc","status":"INITIALIZING","sha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:29:07.982Z","canRollback":false}}
{"at":"2026-10-27T18:29:18.819Z","step":"status","deployment":{"id":"cf09d379-cf7e-4e15-a4a7-f0613b5e84dc","status":"BUILDING","sha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:29:07.982Z","canRollback":false}}
{"at":"2026-10-27T18:32:12.729Z","step":"status","deployment":{"id":"cf09d379-cf7e-4e15-a4a7-f0613b5e84dc","status":"DEPLOYING","sha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:29:07.982Z","canRollback":false}}
{"at":"2026-10-27T18:32:23.004Z","step":"status","deployment":{"id":"cf09d379-cf7e-4e15-a4a7-f0613b5e84dc","status":"SUCCESS","sha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:29:07.982Z","canRollback":true}}
{"at":"2026-10-27T18:32:23.885Z","step":"PASS","deploymentId":"cf09d379-cf7e-4e15-a4a7-f0613b5e84dc","deployment":{"id":"cf09d379-cf7e-4e15-a4a7-f0613b5e84dc","status":"SUCCESS","sha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:29:07.982Z","canRollback":true},"health":{"httpStatus":200,"status":"ok","deployedSha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","version":"9a2ca7cc1890","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-27T18:32:19.019Z","lastSucceededAt":"2026-10-27T18:32:19.124Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1,"successRuns":1}},"varsUnchanged":true,"unrelatedUnchanged":true,"automaticApiTriggers":0}
exit=0
````

### logs/P0-legal.txt

````text
### P0 legal check at R2 2026-10-27T18:31:57Z
$ node scripts/checkLegalRelease.mjs   (repo root, LF checkout at R2)
{"ready":false,"code":"legal_release_not_ready","issues":["release_prerequisites_unresolved","terms_selection_mismatch","privacy_selection_mismatch","release_evidence_incomplete"]}
exit=1
$ assertLegalArtifactIntegrity({verifySources:true}) + binding count
{"bindings":349,"activationAllowed":false,"integrityOk":true,"err":null}
````

### logs/P0-rerun.txt

````text
### P0 rerun 2026-10-27T18:32:36Z  (after restoring R as cf09d379)
$ node rel.mjs health
{"at":"2026-10-27T18:32:37.446Z","health":{"httpStatus":200,"status":"ok","deployedSha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","version":"9a2ca7cc1890","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"ok","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-27T18:32:19.019Z","lastSucceededAt":"2026-10-27T18:32:19.124Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":1,"successRuns":1}}}
$ node rel.mjs rail
{"at": "2026-10-27T18:32:38.256Z", "automaticApiTriggers": 0, "api": {"latest": {"id": "cf09d379-cf7e-4e15-a4a7-f0613b5e84dc", "status": "SUCCESS", "sha": "9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-27T18:29:07.982Z"}, "active": [{"id": "cf09d379-cf7e-4e15-a4a7-f0613b5e84dc", "status": "SUCCESS", "sha": "9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-27T18:29:07.982Z"}]}, "apiVariablesFingerprint": "fdf24c3dcb09c28d"}
$ node rel.mjs envnames DISABLE_PLATFORM_TELEMETRY_WRITERS RORA_VERIFIER_KEY_ACTIVE RORA_VERIFIER_KEY_K1
{"at":"2026-10-27T18:32:38.638Z","names":{"DISABLE_PLATFORM_TELEMETRY_WRITERS":false,"RORA_VERIFIER_KEY_ACTIVE":true,"RORA_VERIFIER_KEY_K1":true}}
$ git ls-remote origin server/verse-b6-s2-r; R2 backend-logic tree
f02d252d59dccdc2b92b4cc285495b340b8ee91f	refs/heads/server/verse-b6-s2-r
R2:backend-logic = 71a528701efb1c96c8c55d4724a71739c4d76aeb
checkout HEAD f02d252d59dccdc2b92b4cc285495b340b8ee91f dirty=0
$ sha256sum -c SQL.sha256
release-proposal-stage2.md: OK
B6S2_2026-10-26_channel_hub_multi_attachment.sql: OK
B6S2_2026-10-26_channel_hub_multi_attachment.rollback.sql: OK
B6S2_2026-10-26_verse_custom_role_identity.sql: OK
B6S2_2026-10-26_verse_custom_role_identity.rollback.sql: OK
B6S2_2026-10-26_account_purge_verse_member_records.sql: OK
B6S2_2026-10-26_account_purge_verse_member_records.rollback.sql: OK
B6S2_2026-10-26_moderation_report_decision.sql: OK
B6S2_2026-10-26_moderation_report_decision.rollback.sql: OK
B6S2_2026-10-26_verse_resource_operation_identity.sql: OK
B6S2_2026-10-26_verse_resource_operation_identity.rollback.sql: OK
````

### logs/m1.txt

````text
### #1 pre-check 2026-10-27T18:32:53Z
$ psql.sh -ver m1-pre.sql   (sha256 562323d3816ad473889c28d836888e308d930b31b8138adc21df48c2feb832ff)
on
m1 one CHECK (ordinal = 0) on channel_hub_attachment_stages|t|channel_hub_attachment_stages_ordinal_check
m1 one CHECK (ordinal = 0) on channel_hub_message_attachments|t|channel_hub_message_attachments_ordinal_check
m1 new constraint names absent|t|
m1 allocate fn: exactly one, token "OR p_ordinal <> 0 OR" once|t|md5 3a1d018c71760996e60f79873b4cdd20
m1 access-target fn: exactly one, token "AND r.attachment_stage_id=s.id" once|t|md5 6c417a2ddca18925af53ecfe604ba4f2
m1 column attachment_stage_ids absent|t|
m1 v2 and helper absent|t|
ctx v1 send fn md5 (must be unchanged by #1)|t|apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid,uuid,text) 88ce99fc3ccbbd42d1ea760b4dceb374
ctx rows|t|10 stages, 8 attachments, 22 receipts
### #1 apply 2026-10-27T18:32:57Z
$ sha256sum -c (the grant's line for B6S2_2026-10-26_channel_hub_multi_attachment.sql)
B6S2_2026-10-26_channel_hub_multi_attachment.sql: OK
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f B6S2_2026-10-26_channel_hub_multi_attachment.sql   (psql 17 via docker postgres:17)
BEGIN
SET
SET
DO
ALTER TABLE
CREATE FUNCTION
DO
DO
CREATE FUNCTION
REVOKE
GRANT
COMMIT
## apply exit=0 at 2026-10-27T18:33:00Z
### #1 verify 2026-10-27T18:33:00Z
$ psql.sh -ver m1-verify.sql   (sha256 43962e06896be2763e8fa1b6e2e068a7a75168247f008af5d56d75b6c2c8ef4f)
on
m1 stages slot CHECK 0..15, validated|t|CHECK (((ordinal >= 0) AND (ordinal <= 15)))
m1 attachments position CHECK 0..4, validated|t|CHECK (((ordinal >= 0) AND (ordinal <= 4)))
m1 no CHECK (ordinal = 0) left on either table|t|
m1 receipts.attachment_stage_ids uuid[] nullable|t|uuid[] NULL
m1 stage-ids CHECK has coalesce(, cardinality, array_lower, channel_hub_stage_ids_distinct|t|
m1 helper channel_hub_stage_ids_distinct(uuid[]) exists, immutable|t|
m1 allocate fn has "p_ordinal NOT BETWEEN 0 AND 15", still SECURITY DEFINER|t|md5 336032409f667f9033d2ce626d9cb4ca
m1 access-target fn has "ANY(coalesce(r.attachment_stage_ids", still SECURITY DEFINER|t|md5 b60c975a73378d55668784e17d089700
m1 v2 EXECUTE: service_role yes; anon, authenticated, PUBLIC no|t|postgres=X/postgres service_role=X/postgres
ctx v1 send fn md5 (compare with pre-check)|t|apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid,uuid,text) 88ce99fc3ccbbd42d1ea760b4dceb374
ctx rows|t|10 stages, 8 attachments, 22 receipts
m1 D-066 as service_role: EXECUTE v2 and read attachment_stage_ids|t|rows=22 as service_role
verify exit=0
### #1 D-066 runtime read 2026-10-27T18:33:08Z
$ node rest-read.mjs channel_hub_send_receipts attachment_stage_ids   (backend service role through PostgREST, GET only)
{"at":"2026-10-27T18:33:08.809Z","call":"service_role (PostgREST): from('channel_hub_send_receipts').select('attachment_stage_ids', {count:'exact'}).limit(1)","status":206,"rows":1,"count":22,"error":null,"result":"FAIL"}
exit=1
## rest-read.mjs fixed to accept 206 (exact count with a smaller limit); re-read 2026-10-27T18:33:16Z
{"at":"2026-10-27T18:33:16.419Z","call":"service_role (PostgREST): from('channel_hub_send_receipts').select('attachment_stage_ids', {count:'exact'}).limit(1)","status":206,"rows":1,"count":22,"error":null,"result":"PASS"}
exit=0
````

### logs/m2.txt

````text
### #2 pre-check 2026-10-27T18:33:19Z
$ psql.sh -ver m2-pre.sql   (sha256 732866e79cf0e3e66b4eec8acbd771d178b66f694b73a2b8267b37a108455107)
on
m2 exactly one mutate_self_verse_membership_v1|t|mutate_self_verse_membership_v1(bigint,text,text,jsonb) md5 11650d3a1182b1d7cef1340bed28b8b5 secdef=true
m2 token "SELECT * INTO v_verse ... v_membership.verse_id;" once|t|
m2 token E'\n  IF v_next_status = ''active'' THEN' once|t|
m2 custom_role_undefined absent; apply_verse_custom_roles_v1 absent (any overload)|t|
ctx mutate fn ACL|t|postgres=X/postgres service_role=X/postgres
ctx custom-role holders / Verses defining roles|t|0 holders; 0 Verses with roles
### #2 apply 2026-10-27T18:33:21Z
$ sha256sum -c (the grant's line for B6S2_2026-10-26_verse_custom_role_identity.sql)
B6S2_2026-10-26_verse_custom_role_identity.sql: OK
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f B6S2_2026-10-26_verse_custom_role_identity.sql   (psql 17 via docker postgres:17)
BEGIN
SET
SET
DO
psql:/release/B6S2_2026-10-26_verse_custom_role_identity.sql:117: NOTICE:  function public.apply_verse_custom_roles_v1(pg_catalog.int8,pg_catalog.int8,jsonb,text[]) does not exist, skipping
DROP FUNCTION
CREATE FUNCTION
REVOKE
GRANT
COMMIT
## apply exit=0 at 2026-10-27T18:33:23Z
### #2 verify 2026-10-27T18:33:23Z
$ psql.sh -ver m2-verify.sql   (sha256 5da3a3f321f9b74f748a1de39d8e408c44aa3a97cad0acbdef06657ce27f2555)
on
m2 apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[],jsonb) is the only overload|t|apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[],jsonb)
m2 new fn SECURITY DEFINER; EXECUTE service_role yes; anon, authenticated, PUBLIC no|t|postgres=X/postgres service_role=X/postgres
m2 mutate fn: custom_role_undefined once, Verse read FOR SHARE once, still SECURITY DEFINER|t|md5 2e9b59d7b70ddac1ab7e1cd7602b085e
ctx mutate fn ACL (compare with pre-check)|t|postgres=X/postgres service_role=X/postgres
m2 runtime identity (service_role): EXECUTE apply_verse_custom_roles_v1 and mutate_self_verse_membership_v1|t|as service_role
verify exit=0
````

### logs/m3.txt

````text
### #3 pre-check 2026-10-27T18:33:30Z
$ psql.sh -ver m3-pre.sql   (sha256 99ac9b4f972828e0663aa90a1c08b8b9f7e45d5ce9781c60e516196e89e88843)
on
m3 exactly one purge_account_database_v2, with the (bigint, uuid, jsonb, text) arguments|t|md5 9772ff20bb95261259ab035613c2f616 secdef=true
m3 "PERFORM finalize_deleted_owner_verses(uid);" once (with its newline+space)|t|
m3 target_erased absent|t|
ctx purge ACL|t|postgres=X/postgres service_role=X/postgres
### #3 apply 2026-10-27T18:33:32Z
$ sha256sum -c (the grant's line for B6S2_2026-10-26_account_purge_verse_member_records.sql)
B6S2_2026-10-26_account_purge_verse_member_records.sql: OK
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f B6S2_2026-10-26_account_purge_verse_member_records.sql   (psql 17 via docker postgres:17)
BEGIN
SET
SET
DO
COMMIT
## apply exit=0 at 2026-10-27T18:33:34Z
### #3 verify 2026-10-27T18:33:34Z
$ psql.sh -ver m3-verify.sql   (sha256 2f437ef82362325d6c6382f6b03b2b0ce3548d8d31d80819e9ca2a33639878bf)
on
m3 target_erased once; finalize token still once; still SECURITY DEFINER|t|md5 23e9e5ff551b241c79fca871ba4a4d31
m3 EXECUTE still service_role only (anon, authenticated, PUBLIC no)|t|postgres=X/postgres service_role=X/postgres
verify exit=0
````

### logs/m4.txt

````text
### #4 pre-check 2026-10-27T18:33:39Z
$ psql.sh -ver m4-pre.sql   (sha256 a6a2473ae3283f1c42f7c80a7b864c3fb4df3bff44a8a3f91390a44338e70d54)
on
m4 both moderation tables exist|t|
m4 verse_moderation_actions has the ten columns the function writes|t|10 of 10
m4 decide_verse_moderation_report_v1 absent|t|
ctx service_role on actions: DELETE (expect f), INSERT, SELECT; on reports: UPDATE|t|DELETE=true INSERT=true SELECT=true reports.UPDATE=true
ctx ACLs before #4|t|actions postgres=arwdDxtm/postgres anon=m/postgres authenticated=m/postgres service_role=arwdDxtm/postgres || reports postgres=arwdDxtm/postgres anon=m/postgres authenticated=m/postgres service_role=arwdDxtm/postgres
### #4 apply 2026-10-27T18:33:41Z
$ sha256sum -c (the grant's line for B6S2_2026-10-26_moderation_report_decision.sql)
B6S2_2026-10-26_moderation_report_decision.sql: OK
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f B6S2_2026-10-26_moderation_report_decision.sql   (psql 17 via docker postgres:17)
BEGIN
SET
SET
DO
CREATE FUNCTION
REVOKE
DO
COMMENT
COMMIT
## apply exit=0 at 2026-10-27T18:33:43Z
### #4 verify 2026-10-27T18:33:43Z
$ psql.sh -ver m4-verify.sql   (sha256 86aab2c49f8793046d83ca0e050d086b11cab97cfd5429e2152b40704971c2ff)
on
m4 decide_verse_moderation_report_v1(bigint,bigint,text,jsonb,jsonb) exists, SECURITY INVOKER|t|
m4 EXECUTE service_role yes; anon, authenticated, PUBLIC no|t|postgres=X/postgres service_role=X/postgres
m4 ledger literal: service_role still lacks DELETE on verse_moderation_actions (PRE-EXISTING: true before #4, see m4-pre)|f|DELETE=true
m4 grants unchanged by #4: actions and reports ACLs equal the pre-check capture|t|actions postgres=arwdDxtm/postgres anon=m/postgres authenticated=m/postgres service_role=arwdDxtm/postgres || reports postgres=arwdDxtm/postgres anon=m/postgres authenticated=m/postgres service_role=arwdDxtm/postgres
m4 runtime identity: has_function_privilege(current_user, decide…, EXECUTE)|t|as service_role
verify exit=0
````

### logs/m4-delete-grant.txt

````text
### #4 DELETE-grant diagnosis (re-run for the record) 2026-10-27T18:53:29Z
$ psql.sh -ver m4-delete-grant.sql
on
acl verse_moderation_actions|t|postgres | postgres=arwdDxtm/postgres anon=m/postgres authenticated=m/postgres service_role=arwdDxtm/postgres
acl verse_moderation_reports|t|postgres | postgres=arwdDxtm/postgres anon=m/postgres authenticated=m/postgres service_role=arwdDxtm/postgres
service_role memberships|t|none
service_role attrs|t|super=false bypassrls=true inherit=true
triggers on verse_moderation_actions|t|none
rules/policies on verse_moderation_actions|t|0 rules, 0 policies, rls=true
````

### logs/m5.txt

````text
### #5 pre-check 2026-10-27T18:33:51Z
$ psql.sh -ver m5-pre.sql   (sha256 a4a02c7516a0d9f24efb3b43ebe9faac8a845bf37a34bcfab562b493556902d0)
on
m5 the three columns absent|t|
m5 index verse_resources_client_operation_key absent|t|
ctx verse_resources RLS / policies / rows|t|rls=true force=true policies=0 rows=20
### #5 apply 2026-10-27T18:33:53Z
$ sha256sum -c (the grant's line for B6S2_2026-10-26_verse_resource_operation_identity.sql)
B6S2_2026-10-26_verse_resource_operation_identity.sql: OK
## psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f B6S2_2026-10-26_verse_resource_operation_identity.sql   (psql 17 via docker postgres:17)
BEGIN
SET
ALTER TABLE
CREATE INDEX
COMMIT
## apply exit=0 at 2026-10-27T18:33:54Z
### #5 verify 2026-10-27T18:33:54Z
$ psql.sh -ver m5-verify.sql   (sha256 793ccb6bc779d48c8f004109082186fde78bcbc3b2ceed7b2a5f9876e0f8718b)
on
m5 client_operation_id uuid, client_request_hash text, client_requested_placement jsonb, all nullable|t|client_operation_id uuid NULL, client_request_hash text NULL, client_requested_placement jsonb NULL
m5 verse_resources_client_operation_key UNIQUE, valid, WHERE (client_operation_id IS NOT NULL)|t|CREATE UNIQUE INDEX verse_resources_client_operation_key ON public.verse_resources USING btree (verse_id, created_by_user_id, client_operation_id) WHERE (client_operation_id IS NOT NULL)
ctx verse_resources RLS / policies / rows (compare with pre-check)|t|rls=true force=true policies=0 rows=20
m5 D-066 as service_role: SELECT the three columns|t|rows=20 keyed=0 hashes=0 placements=0 as service_role
verify exit=0
### #5 D-066 runtime read 2026-10-27T18:33:57Z
$ node rest-read.mjs verse_resources client_operation_id,client_request_hash,client_requested_placement   (backend service role through PostgREST, GET only)
{"at":"2026-10-27T18:33:57.437Z","call":"service_role (PostgREST): from('verse_resources').select('client_operation_id,client_request_hash,client_requested_placement', {count:'exact'}).limit(1)","status":206,"rows":1,"count":20,"error":null,"result":"PASS"}
exit=0
````

### logs/startlog-R-baseline.txt

````text
### Start-log baseline on R cf09d379 (before R2) 2026-10-27T18:34:12Z
{"at": "2026-10-27T18:34:12.611Z", "step": null, "error": null, "deploymentId": "cf09d379-cf7e-4e15-a4a7-f0613b5e84dc", "lines": 63, "first": "2026-10-27T18:32:14.274846549Z", "last": "2026-10-27T18:34:10.046224195Z", "counts": {"Platform heartbeat armed": 1, "writers are DISABLED": 0, "earliest-tick read failed": 0, "latest-observation read failed": 0}}
   Platform heartbeat armed | 2026-10-27T18:32:23.355953233Z info Platform heartbeat armed
````

### logs/heartbeat-R-baseline.txt

````text
### Heartbeat baseline on R 2026-10-27T18:34:17Z
on
hb newest ticks|t|2026-10-27 18:30:00+00 writer=f06e9d89-f181-47b0-9c23-8cf63c24b378.1 release=b4642c052118e47f296f9373b494e0deb673d1ae cadence=300 | 2026-10-27 18:30:00+00 writer=037b1ea5-506a-484f-8bff-521607ba139b.1 release=9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc cadence=300 | 2026-10-27 18:25:00+00 writer=f06e9d89-f181-47b0-9c23-8cf63c24b378.1 release=b4642c052118e47f296f9373b494e0deb673d1ae cadence=300
hb rows since 18:00Z today|t|4 rows, newest 2026-10-27 18:30:00+00
````

### logs/deploy-R2.txt

````text
### Step 3: API deploy of R2 2026-10-27T18:34:05Z  (project token)
$ node rel.mjs deploy f02d252d59dccdc2b92b4cc285495b340b8ee91f cf09d379-cf7e-4e15-a4a7-f0613b5e84dc 9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc
{"at":"2026-10-27T18:34:07.174Z","step":"preconditions","source":"f02d252d59dccdc2b92b4cc285495b340b8ee91f","prior":{"id":"cf09d379-cf7e-4e15-a4a7-f0613b5e84dc","status":"SUCCESS","sha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:29:07.982Z","canRollback":true},"varsBefore":"fdf24c3dcb09c28d","health":{"status":"ok","deployedSha":"9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc"}}
{"at":"2026-10-27T18:34:08.531Z","step":"triggered","deploymentId":"b2e87990-1ce2-4f57-a73d-a9583957df8c","source":"f02d252d59dccdc2b92b4cc285495b340b8ee91f"}
{"at":"2026-10-27T18:34:08.645Z","step":"status","deployment":{"id":"b2e87990-1ce2-4f57-a73d-a9583957df8c","status":"INITIALIZING","sha":"f02d252d59dccdc2b92b4cc285495b340b8ee91f","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:34:07.819Z","canRollback":false}}
{"at":"2026-10-27T18:34:18.910Z","step":"status","deployment":{"id":"b2e87990-1ce2-4f57-a73d-a9583957df8c","status":"BUILDING","sha":"f02d252d59dccdc2b92b4cc285495b340b8ee91f","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:34:07.819Z","canRollback":false}}
{"at":"2026-10-27T18:38:45.251Z","step":"status","deployment":{"id":"b2e87990-1ce2-4f57-a73d-a9583957df8c","status":"DEPLOYING","sha":"f02d252d59dccdc2b92b4cc285495b340b8ee91f","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:34:07.819Z","canRollback":false}}
{"at":"2026-10-27T18:38:55.510Z","step":"status","deployment":{"id":"b2e87990-1ce2-4f57-a73d-a9583957df8c","status":"SUCCESS","sha":"f02d252d59dccdc2b92b4cc285495b340b8ee91f","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:34:07.819Z","canRollback":true}}
{"at":"2026-10-27T18:38:56.398Z","step":"PASS","deploymentId":"b2e87990-1ce2-4f57-a73d-a9583957df8c","deployment":{"id":"b2e87990-1ce2-4f57-a73d-a9583957df8c","status":"SUCCESS","sha":"f02d252d59dccdc2b92b4cc285495b340b8ee91f","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:34:07.819Z","canRollback":true},"health":{"httpStatus":200,"status":"ok","deployedSha":"f02d252d59dccdc2b92b4cc285495b340b8ee91f","version":"f02d252d59dc","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{}},"varsUnchanged":true,"unrelatedUnchanged":true,"automaticApiTriggers":0}
exit=0
````

### logs/s7-checks-1.txt

````text
### §7 checks on R2 b2e87990 2026-10-27T18:39:06Z
$ node rel.mjs health
{"at":"2026-10-27T18:39:07.552Z","health":{"httpStatus":200,"status":"ok","deployedSha":"f02d252d59dccdc2b92b4cc285495b340b8ee91f","version":"f02d252d59dc","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{}}}
$ node rel.mjs logs b2e87990-… "Platform heartbeat armed" "writers are DISABLED" "earliest-tick read failed" "latest-observation read failed"
{"at": "2026-10-27T18:39:08.219Z", "step": null, "error": null, "deploymentId": "b2e87990-1ce2-4f57-a73d-a9583957df8c", "lines": 34, "first": "2026-10-27T18:38:41.042449793Z", "last": "2026-10-27T18:38:59.034613989Z", "counts": {"Platform heartbeat armed": 1, "writers are DISABLED": 0, "earliest-tick read failed": 0, "latest-observation read failed": 0}}
   Platform heartbeat armed | 2026-10-27T18:38:42.121786557Z info Platform heartbeat armed
````

### logs/s7-heartbeat-wait.txt

````text
2026-10-27T18:39:20Z hb R2 rows (release f02d252d…)|t|1 rows; first 2026-10-27 18:35:00+00; writers b2fb3b52-3fbe-4827-8e4e-46f225860f9a.1
````

### logs/s7-health-2.txt

````text
### §7 health recheck 2026-10-27T18:39:37Z
{"httpStatus": 200, "status": "ok", "deployedSha": "f02d252d59dccdc2b92b4cc285495b340b8ee91f", "workersAllOk": true, "workers": {"poller": "ok"}}
````

### logs/item14-plan1.txt

````text
### Item 14 plan (1) 2026-10-27T18:39:37Z  from rora-main-b4/backend-logic at R2 (clean)
$ node --env-file=<backend .env> scripts/refreshActiveCommandPanelManifests.mjs plan
{
  "mode": "plan",
  "summary": {
    "targetCount": 51,
    "alreadyCurrent": 7,
    "refreshCount": 44,
    "byRecipe": {
      "channel_hub": {
        "verses": 20,
        "controlGroups": 180,
        "commandIds": 280,
        "sections": 240
      },
      "hearth": {
        "verses": 1,
        "controlGroups": 5,
        "commandIds": 8,
        "sections": 12
      },
      "open_hours": {
        "verses": 4,
        "controlGroups": 20,
        "commandIds": 32,
        "sections": 48
      },
      "reader": {
        "verses": 15,
        "controlGroups": 60,
        "commandIds": 90,
        "sections": 180
      },
      "showcase_wall": {
        "verses": 9,
        "controlGroups": 54,
        "commandIds": 90,
        "sections": 108
      },
      "collection_atlas": {
        "verses": 1,
        "controlGroups": 2,
        "commandIds": 2,
        "sections": 12
      },
      "discovery_loop": {
        "verses": 1,
        "controlGroups": 2,
        "commandIds": 3,
        "sections": 12
      }
    }
  }
}
[11:39:40.489] INFO: Command Panel manifest refresh preflight complete
    service: "rora-backend"
    mode: "plan"
    summary: {
      "targetCount": 51,
      "alreadyCurrent": 7,
      "refreshCount": 44,
      "byRecipe": {
        "channel_hub": {
          "verses": 20,
          "controlGroups": 180,
          "commandIds": 280,
          "sections": 240
        },
        "hearth": {
          "verses": 1,
          "controlGroups": 5,
          "commandIds": 8,
          "sections": 12
        },
        "open_hours": {
          "verses": 4,
          "controlGroups": 20,
          "commandIds": 32,
          "sections": 48
        },
        "reader": {
          "verses": 15,
          "controlGroups": 60,
          "commandIds": 90,
          "sections": 180
        },
        "showcase_wall": {
          "verses": 9,
          "controlGroups": 54,
          "commandIds": 90,
          "sections": 108
        },
        "collection_atlas": {
          "verses": 1,
          "controlGroups": 2,
          "commandIds": 2,
          "sections": 12
        },
        "discovery_loop": {
          "verses": 1,
          "controlGroups": 2,
          "commandIds": 3,
          "sections": 12
        }
      }
    }
exit=0
````

### logs/item14-plan1.err

````text
(empty)
````

### logs/item14-apply.txt

````text
### Item 14 apply 2026-10-27T18:39:48Z  from rora-main-b4/backend-logic at R2
$ node --env-file=<backend .env> scripts/refreshActiveCommandPanelManifests.mjs apply --yes
[11:39:50.377] INFO: Command Panel manifest refresh preflight complete
    service: "rora-backend"
    mode: "apply"
    summary: {
      "targetCount": 51,
      "alreadyCurrent": 7,
      "refreshCount": 44,
      "byRecipe": {
        "channel_hub": {
          "verses": 20,
          "controlGroups": 180,
          "commandIds": 280,
          "sections": 240
        },
        "hearth": {
          "verses": 1,
          "controlGroups": 5,
          "commandIds": 8,
          "sections": 12
        },
        "open_hours": {
          "verses": 4,
          "controlGroups": 20,
          "commandIds": 32,
          "sections": 48
        },
        "reader": {
          "verses": 15,
          "controlGroups": 60,
          "commandIds": 90,
          "sections": 180
        },
        "showcase_wall": {
          "verses": 9,
          "controlGroups": 54,
          "commandIds": 90,
          "sections": 108
        },
        "collection_atlas": {
          "verses": 1,
          "controlGroups": 2,
          "commandIds": 2,
          "sections": 12
        },
        "discovery_loop": {
          "verses": 1,
          "controlGroups": 2,
          "commandIds": 3,
          "sections": 12
        }
      }
    }
{
  "mode": "apply",
  "summary": {
    "targetCount": 51,
    "alreadyCurrent": 7,
    "refreshCount": 44,
    "byRecipe": {
      "channel_hub": {
        "verses": 20,
        "controlGroups": 180,
        "commandIds": 280,
        "sections": 240
      },
      "hearth": {
        "verses": 1,
        "controlGroups": 5,
        "commandIds": 8,
        "sections": 12
      },
      "open_hours": {
        "verses": 4,
        "controlGroups": 20,
        "commandIds": 32,
        "sections": 48
      },
      "reader": {
        "verses": 15,
        "controlGroups": 60,
        "commandIds": 90,
        "sections": 180
      },
      "showcase_wall": {
        "verses": 9,
        "controlGroups": 54,
        "commandIds": 90,
        "sections": 108
      },
      "collection_atlas": {
        "verses": 1,
        "controlGroups": 2,
        "commandIds": 2,
        "sections": 12
      },
      "discovery_loop": {
        "verses": 1,
        "controlGroups": 2,
        "commandIds": 3,
        "sections": 12
      }
    },
    "changed": 44,
    "verification": {
      "total": 51,
      "withControls": 51,
      "stampMismatch": 0
    }
  }
}
[11:40:05.455] INFO: Command Panel manifest refresh committed
    service: "rora-backend"
    mode: "apply"
    summary: {
      "targetCount": 51,
      "alreadyCurrent": 7,
      "refreshCount": 44,
      "byRecipe": {
        "channel_hub": {
          "verses": 20,
          "controlGroups": 180,
          "commandIds": 280,
          "sections": 240
        },
        "hearth": {
          "verses": 1,
          "controlGroups": 5,
          "commandIds": 8,
          "sections": 12
        },
        "open_hours": {
          "verses": 4,
          "controlGroups": 20,
          "commandIds": 32,
          "sections": 48
        },
        "reader": {
          "verses": 15,
          "controlGroups": 60,
          "commandIds": 90,
          "sections": 180
        },
        "showcase_wall": {
          "verses": 9,
          "controlGroups": 54,
          "commandIds": 90,
          "sections": 108
        },
        "collection_atlas": {
          "verses": 1,
          "controlGroups": 2,
          "commandIds": 2,
          "sections": 12
        },
        "discovery_loop": {
          "verses": 1,
          "controlGroups": 2,
          "commandIds": 3,
          "sections": 12
        }
      },
      "changed": 44,
      "verification": {
        "total": 51,
        "withControls": 51,
        "stampMismatch": 0
      }
    }
exit=0
````

### logs/item14-apply.err

````text
(empty)
````

### logs/item14-plan2.txt

````text
### Item 14 plan (2) 2026-10-27T18:40:12Z
$ node --env-file=<backend .env> scripts/refreshActiveCommandPanelManifests.mjs plan
{
  "mode": "plan",
  "summary": {
    "targetCount": 51,
    "alreadyCurrent": 51,
    "refreshCount": 0,
    "byRecipe": {
      "channel_hub": {
        "verses": 20,
        "controlGroups": 180,
        "commandIds": 280,
        "sections": 240
      },
      "hearth": {
        "verses": 1,
        "controlGroups": 5,
        "commandIds": 8,
        "sections": 12
      },
      "open_hours": {
        "verses": 4,
        "controlGroups": 20,
        "commandIds": 32,
        "sections": 48
      },
      "reader": {
        "verses": 15,
        "controlGroups": 60,
        "commandIds": 90,
        "sections": 180
      },
      "showcase_wall": {
        "verses": 9,
        "controlGroups": 54,
        "commandIds": 90,
        "sections": 108
      },
      "collection_atlas": {
        "verses": 1,
        "controlGroups": 2,
        "commandIds": 2,
        "sections": 12
      },
      "discovery_loop": {
        "verses": 1,
        "controlGroups": 2,
        "commandIds": 3,
        "sections": 12
      }
    }
  }
}
[11:40:14.487] INFO: Command Panel manifest refresh preflight complete
    service: "rora-backend"
    mode: "plan"
    summary: {
      "targetCount": 51,
      "alreadyCurrent": 51,
      "refreshCount": 0,
      "byRecipe": {
        "channel_hub": {
          "verses": 20,
          "controlGroups": 180,
          "commandIds": 280,
          "sections": 240
        },
        "hearth": {
          "verses": 1,
          "controlGroups": 5,
          "commandIds": 8,
          "sections": 12
        },
        "open_hours": {
          "verses": 4,
          "controlGroups": 20,
          "commandIds": 32,
          "sections": 48
        },
        "reader": {
          "verses": 15,
          "controlGroups": 60,
          "commandIds": 90,
          "sections": 180
        },
        "showcase_wall": {
          "verses": 9,
          "controlGroups": 54,
          "commandIds": 90,
          "sections": 108
        },
        "collection_atlas": {
          "verses": 1,
          "controlGroups": 2,
          "commandIds": 2,
          "sections": 12
        },
        "discovery_loop": {
          "verses": 1,
          "controlGroups": 2,
          "commandIds": 3,
          "sections": 12
        }
      }
    }
exit=0
````

### logs/item14-plan2.err

````text
(empty)
````

### logs/e2-check1.txt

````text
### E2 check 1 2026-10-27T18:40:33Z (R2 start 18:38:41Z)
{"at": "2026-10-27T18:40:34.650Z", "error": null, "lines": 64, "first": "2026-10-27T18:38:41.042449793Z", "last": "2026-10-27T18:40:14.345867887Z", "counts": {"earliest-tick read failed": 0, "latest-observation read failed": 0, "Platform heartbeat armed": 1, "writers are DISABLED": 0}}
   Platform heartbeat armed | 2026-10-27T18:38:42.121786557Z info Platform heartbeat armed
$ node rel.mjs rail
{"at": "2026-10-27T18:40:35.466Z", "automaticApiTriggers": 0, "api": {"latest": {"id": "b2e87990-1ce2-4f57-a73d-a9583957df8c", "status": "SUCCESS", "sha": "f02d252d59dccdc2b92b4cc285495b340b8ee91f", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-27T18:34:07.819Z"}, "active": [{"id": "b2e87990-1ce2-4f57-a73d-a9583957df8c", "status": "SUCCESS", "sha": "f02d252d59dccdc2b92b4cc285495b340b8ee91f", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-27T18:34:07.819Z"}]}, "apiVariablesFingerprint": "fdf24c3dcb09c28d"}
````

### logs/e2-readpath.txt

````text
### E2 read path, read-only 2026-10-27T18:41:11Z
on
e2 platform_heartbeats: service_role SELECT, rls, policies, rows|t|rls=true policies=0 rows=3564 earliest=2026-08-22 04:10:00+00
e2 platform_probe_observations: service_role SELECT, rls, policies, rows|t|rls=true policies=0 rows=14241 newest=2026-10-27 18:35:00+00
e2 role-switched reads as service_role|t|heartbeat earliest=2026-08-22 04:10:00+00 probe keys=4
$ node rest-read.mjs platform_heartbeats tick_at
{"at":"2026-10-27T18:41:13.669Z","call":"service_role (PostgREST): from('platform_heartbeats').select('tick_at', {count:'exact'}).limit(1)","status":206,"rows":1,"count":3564,"error":null,"result":"PASS"}
$ node rest-read.mjs platform_probe_observations probe_key,tick_at,observed_at,outcome,reason,latency_ms,writer_id,cadence_seconds
{"at":"2026-10-27T18:41:14.083Z","call":"service_role (PostgREST): from('platform_probe_observations').select('probe_key,tick_at,observed_at,outcome,reason,latency_ms,writer_id,cadence_seconds', {count:'exact'}).limit(1)","status":206,"rows":1,"count":14241,"error":null,"result":"PASS"}
````

## Appendix B: tools and read-only check files

From the operator's work folder (`~/rora-b6s2-stage2-release/`). They read secrets from the backend `.env` without echoing them. Every SQL check runs as `psql.sh -ver`: `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY; SHOW transaction_read_only; <file>; ROLLBACK;`. The fingerprint key is not published.

| File | sha256 |
|---|---|
| `release/m1-pre.sql` | `562323d3816ad473889c28d836888e308d930b31b8138adc21df48c2feb832ff` |
| `release/m1-verify.sql` | `43962e06896be2763e8fa1b6e2e068a7a75168247f008af5d56d75b6c2c8ef4f` |
| `release/m2-pre.sql` | `732866e79cf0e3e66b4eec8acbd771d178b66f694b73a2b8267b37a108455107` |
| `release/m2-verify.sql` | `5da3a3f321f9b74f748a1de39d8e408c44aa3a97cad0acbdef06657ce27f2555` |
| `release/m3-pre.sql` | `99ac9b4f972828e0663aa90a1c08b8b9f7e45d5ce9781c60e516196e89e88843` |
| `release/m3-verify.sql` | `2f437ef82362325d6c6382f6b03b2b0ce3548d8d31d80819e9ca2a33639878bf` |
| `release/m4-pre.sql` | `a6a2473ae3283f1c42f7c80a7b864c3fb4df3bff44a8a3f91390a44338e70d54` |
| `release/m4-verify.sql` | `86aab2c49f8793046d83ca0e050d086b11cab97cfd5429e2152b40704971c2ff` |
| `release/m4-delete-grant.sql` | `36832221f160592806dbfcfa06d065182023399713e04bf465d0e517a42bfce9` |
| `release/m5-pre.sql` | `a4a02c7516a0d9f24efb3b43ebe9faac8a845bf37a34bcfab562b493556902d0` |
| `release/m5-verify.sql` | `793ccb6bc779d48c8f004109082186fde78bcbc3b2ceed7b2a5f9876e0f8718b` |
| `release/heartbeat.sql` | `247b00c7f13933d2eaad4d1482ad96d32b2e175ba9a4a628e89e61f4e542830c` |
| `release/heartbeat-r2.sql` | `f7425d79cbfbb328051fdda06d27e2d1b22d3c97e86b2ce0996c888133f206c1` |
| `release/e2-readpath.sql` | `795074b91350f68f48ac9e138391591ce5df83738c5c1c1c6156eba9712e25d7` |
| `tools/mig.sh` | `4ff7c672ff39f04b2587795d9ea90ff2a1fb5fbf77d3d1aa89e0011cca5c44ea` |
| `tools/psql.sh` | `165cf947f3823b1a8a4089cceb5efc6132a75f8720114427e0356accbe477430` |
| `tools/rel.mjs` | `9a377f021043b3d4e3c0d971a2dfb1a10be686c1cebaf25d8a00775ca137db8c` |
| `tools/rest-read.mjs` | `fa624775fdc8e0b14ab0e17bc0fe7253c8118abd835bb2f0c61589adb2472051` |

### release/m1-pre.sql

````sql
-- B6S2 #1 pre-check (drift guard, ledger #1 check 6), read-only. Rows: check|ok|detail.
SELECT 'm1 one CHECK (ordinal = 0) on channel_hub_attachment_stages', count(*) = 1, string_agg(conname, ',') FROM pg_constraint WHERE conrelid = 'public.channel_hub_attachment_stages'::regclass AND contype = 'c' AND regexp_replace(pg_get_constraintdef(oid), '\s+', '', 'g') = 'CHECK((ordinal=0))';
SELECT 'm1 one CHECK (ordinal = 0) on channel_hub_message_attachments', count(*) = 1, string_agg(conname, ',') FROM pg_constraint WHERE conrelid = 'public.channel_hub_message_attachments'::regclass AND contype = 'c' AND regexp_replace(pg_get_constraintdef(oid), '\s+', '', 'g') = 'CHECK((ordinal=0))';
SELECT 'm1 new constraint names absent', NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname IN ('channel_hub_attachment_stages_ordinal_slot_chk','channel_hub_message_attachments_ordinal_position_chk','channel_hub_send_receipts_attachment_stage_ids_chk')), '';
SELECT 'm1 allocate fn: exactly one, token "OR p_ordinal <> 0 OR" once', count(*) = 1 AND min((length(pg_get_functiondef(oid)) - length(replace(pg_get_functiondef(oid), 'OR p_ordinal <> 0 OR', ''))) / length('OR p_ordinal <> 0 OR')) = 1, 'md5 ' || min(md5(pg_get_functiondef(oid))) FROM pg_proc WHERE proname = 'allocate_channel_hub_attachment_stage' AND pronamespace = 'public'::regnamespace;
SELECT 'm1 access-target fn: exactly one, token "AND r.attachment_stage_id=s.id" once', count(*) = 1 AND min((length(pg_get_functiondef(oid)) - length(replace(pg_get_functiondef(oid), 'AND r.attachment_stage_id=s.id', ''))) / length('AND r.attachment_stage_id=s.id')) = 1, 'md5 ' || min(md5(pg_get_functiondef(oid))) FROM pg_proc WHERE proname = 'get_channel_hub_attachment_access_target' AND pronamespace = 'public'::regnamespace;
SELECT 'm1 column attachment_stage_ids absent', NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'public.channel_hub_send_receipts'::regclass AND attname = 'attachment_stage_ids' AND NOT attisdropped), '';
SELECT 'm1 v2 and helper absent', to_regprocedure('public.apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)') IS NULL AND to_regprocedure('public.channel_hub_stage_ids_distinct(uuid[])') IS NULL, '';
SELECT 'ctx v1 send fn md5 (must be unchanged by #1)', true, string_agg(oid::regprocedure::text || ' ' || md5(pg_get_functiondef(oid)), '; ') FROM pg_proc WHERE proname = 'apply_channel_hub_message_send' AND pronamespace = 'public'::regnamespace;
SELECT 'ctx rows', true, (SELECT count(*) FROM public.channel_hub_attachment_stages) || ' stages, ' || (SELECT count(*) FROM public.channel_hub_message_attachments) || ' attachments, ' || (SELECT count(*) FROM public.channel_hub_send_receipts) || ' receipts';
````

### release/m1-verify.sql

````sql
-- B6S2 #1 owner-run checks after applying (ledger #1 checks 1-5 + the added stage-ids CHECK), read-only.
SELECT 'm1 stages slot CHECK 0..15, validated', coalesce((SELECT convalidated AND pg_get_constraintdef(oid) ~ '>= 0' AND pg_get_constraintdef(oid) ~ '<= 15' FROM pg_constraint WHERE conname = 'channel_hub_attachment_stages_ordinal_slot_chk' AND conrelid = 'public.channel_hub_attachment_stages'::regclass), false), coalesce((SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'channel_hub_attachment_stages_ordinal_slot_chk'), 'absent');
SELECT 'm1 attachments position CHECK 0..4, validated', coalesce((SELECT convalidated AND pg_get_constraintdef(oid) ~ '>= 0' AND pg_get_constraintdef(oid) ~ '<= 4' FROM pg_constraint WHERE conname = 'channel_hub_message_attachments_ordinal_position_chk' AND conrelid = 'public.channel_hub_message_attachments'::regclass), false), coalesce((SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'channel_hub_message_attachments_ordinal_position_chk'), 'absent');
SELECT 'm1 no CHECK (ordinal = 0) left on either table', NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid IN ('public.channel_hub_attachment_stages'::regclass, 'public.channel_hub_message_attachments'::regclass) AND contype = 'c' AND regexp_replace(pg_get_constraintdef(oid), '\s+', '', 'g') = 'CHECK((ordinal=0))'), '';
SELECT 'm1 receipts.attachment_stage_ids uuid[] nullable', coalesce((SELECT format_type(atttypid, atttypmod) = 'uuid[]' AND NOT attnotnull FROM pg_attribute WHERE attrelid = 'public.channel_hub_send_receipts'::regclass AND attname = 'attachment_stage_ids' AND NOT attisdropped), false), coalesce((SELECT format_type(atttypid, atttypmod) || CASE WHEN attnotnull THEN ' NOT NULL' ELSE ' NULL' END FROM pg_attribute WHERE attrelid = 'public.channel_hub_send_receipts'::regclass AND attname = 'attachment_stage_ids'), 'absent');
SELECT 'm1 stage-ids CHECK has coalesce(, cardinality, array_lower, channel_hub_stage_ids_distinct', coalesce((SELECT d ~ 'COALESCE\(|coalesce\(' AND d ~ 'cardinality' AND d ~ 'array_lower' AND d ~ 'channel_hub_stage_ids_distinct' FROM (SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conname = 'channel_hub_send_receipts_attachment_stage_ids_chk') x), false), '';
SELECT 'm1 helper channel_hub_stage_ids_distinct(uuid[]) exists, immutable', coalesce((SELECT provolatile = 'i' FROM pg_proc WHERE oid = to_regprocedure('public.channel_hub_stage_ids_distinct(uuid[])')), false), '';
SELECT 'm1 allocate fn has "p_ordinal NOT BETWEEN 0 AND 15", still SECURITY DEFINER', bool_and(position('p_ordinal NOT BETWEEN 0 AND 15' IN pg_get_functiondef(oid)) > 0 AND prosecdef), 'md5 ' || min(md5(pg_get_functiondef(oid))) FROM pg_proc WHERE proname = 'allocate_channel_hub_attachment_stage' AND pronamespace = 'public'::regnamespace;
SELECT 'm1 access-target fn has "ANY(coalesce(r.attachment_stage_ids", still SECURITY DEFINER', bool_and(position('ANY(coalesce(r.attachment_stage_ids' IN pg_get_functiondef(oid)) > 0 AND prosecdef), 'md5 ' || min(md5(pg_get_functiondef(oid))) FROM pg_proc WHERE proname = 'get_channel_hub_attachment_access_target' AND pronamespace = 'public'::regnamespace;
SELECT 'm1 v2 EXECUTE: service_role yes; anon, authenticated, PUBLIC no',
  has_function_privilege('service_role', 'public.apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)', 'EXECUTE')
  AND NOT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = 'public.apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)'::regprocedure AND a.grantee = 0),
  (SELECT array_to_string(proacl, ' ') FROM pg_proc WHERE oid = 'public.apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)'::regprocedure);
SELECT 'ctx v1 send fn md5 (compare with pre-check)', true, string_agg(oid::regprocedure::text || ' ' || md5(pg_get_functiondef(oid)), '; ') FROM pg_proc WHERE proname = 'apply_channel_hub_message_send' AND pronamespace = 'public'::regnamespace;
SELECT 'ctx rows', true, (SELECT count(*) FROM public.channel_hub_attachment_stages) || ' stages, ' || (SELECT count(*) FROM public.channel_hub_message_attachments) || ' attachments, ' || (SELECT count(*) FROM public.channel_hub_send_receipts) || ' receipts';
SET LOCAL ROLE service_role;
SELECT 'm1 D-066 as service_role: EXECUTE v2 and read attachment_stage_ids', has_function_privilege(current_user, 'public.apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)', 'EXECUTE'), 'rows=' || (SELECT count(attachment_stage_ids IS NULL) FROM public.channel_hub_send_receipts) || ' as ' || current_user;
RESET ROLE;
````

### release/m2-pre.sql

````sql
-- B6S2 #2 pre-check (drift guard, ledger #2 check 1), read-only.
SELECT 'm2 exactly one mutate_self_verse_membership_v1', count(*) = 1, string_agg(oid::regprocedure::text || ' md5 ' || md5(pg_get_functiondef(oid)) || ' secdef=' || prosecdef, '; ') FROM pg_proc WHERE proname = 'mutate_self_verse_membership_v1' AND pronamespace = 'public'::regnamespace;
SELECT 'm2 token "SELECT * INTO v_verse ... v_membership.verse_id;" once', min((length(d) - length(replace(d, 'SELECT * INTO v_verse FROM public.verses WHERE verse_id = v_membership.verse_id;', ''))) / length('SELECT * INTO v_verse FROM public.verses WHERE verse_id = v_membership.verse_id;')) = 1, '' FROM (SELECT pg_get_functiondef(oid) d FROM pg_proc WHERE proname = 'mutate_self_verse_membership_v1' AND pronamespace = 'public'::regnamespace) x;
SELECT 'm2 token E''\n  IF v_next_status = ''''active'''' THEN'' once', min((length(d) - length(replace(d, E'\n  IF v_next_status = ''active'' THEN', ''))) / length(E'\n  IF v_next_status = ''active'' THEN')) = 1, '' FROM (SELECT pg_get_functiondef(oid) d FROM pg_proc WHERE proname = 'mutate_self_verse_membership_v1' AND pronamespace = 'public'::regnamespace) x;
SELECT 'm2 custom_role_undefined absent; apply_verse_custom_roles_v1 absent (any overload)', NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'mutate_self_verse_membership_v1' AND pronamespace = 'public'::regnamespace AND position('custom_role_undefined' IN pg_get_functiondef(oid)) > 0) AND NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'apply_verse_custom_roles_v1'), '';
SELECT 'ctx mutate fn ACL', true, (SELECT array_to_string(proacl, ' ') FROM pg_proc WHERE proname = 'mutate_self_verse_membership_v1' AND pronamespace = 'public'::regnamespace);
SELECT 'ctx custom-role holders / Verses defining roles', true, (SELECT count(*) FROM public.verse_memberships WHERE NULLIF(btrim(COALESCE(metadata ->> 'custom_role', '')), '') IS NOT NULL) || ' holders; ' || (SELECT count(*) FROM public.verses WHERE jsonb_typeof(governance -> 'roles') = 'array' AND jsonb_array_length(governance -> 'roles') > 0) || ' Verses with roles';
````

### release/m2-verify.sql

````sql
-- B6S2 #2 owner-run checks after applying (proposal §2 #2; ledger #2 checks 2-4), read-only.
SELECT 'm2 apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[],jsonb) is the only overload', count(*) = 1 AND min(oid::regprocedure::text) = 'apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[],jsonb)', string_agg(oid::regprocedure::text, '; ') FROM pg_proc WHERE proname = 'apply_verse_custom_roles_v1';
SELECT 'm2 new fn SECURITY DEFINER; EXECUTE service_role yes; anon, authenticated, PUBLIC no',
  (SELECT prosecdef FROM pg_proc WHERE oid = 'public.apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[],jsonb)'::regprocedure)
  AND has_function_privilege('service_role', 'public.apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[],jsonb)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[],jsonb)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[],jsonb)', 'EXECUTE')
  AND NOT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = 'public.apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[],jsonb)'::regprocedure AND a.grantee = 0),
  (SELECT array_to_string(proacl, ' ') FROM pg_proc WHERE oid = 'public.apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[],jsonb)'::regprocedure);
SELECT 'm2 mutate fn: custom_role_undefined once, Verse read FOR SHARE once, still SECURITY DEFINER',
  min((length(d) - length(replace(d, 'custom_role_undefined', ''))) / length('custom_role_undefined')) = 1
  AND min((length(d) - length(replace(d, 'WHERE verse_id = v_membership.verse_id FOR SHARE;', ''))) / length('WHERE verse_id = v_membership.verse_id FOR SHARE;')) = 1
  AND bool_and(s), 'md5 ' || min(md5(d)) FROM (SELECT pg_get_functiondef(oid) d, prosecdef s FROM pg_proc WHERE proname = 'mutate_self_verse_membership_v1' AND pronamespace = 'public'::regnamespace) x;
SELECT 'ctx mutate fn ACL (compare with pre-check)', true, (SELECT array_to_string(proacl, ' ') FROM pg_proc WHERE proname = 'mutate_self_verse_membership_v1' AND pronamespace = 'public'::regnamespace);
SET LOCAL ROLE service_role;
SELECT 'm2 runtime identity (service_role): EXECUTE apply_verse_custom_roles_v1 and mutate_self_verse_membership_v1',
  has_function_privilege(current_user, 'public.apply_verse_custom_roles_v1(bigint,bigint,jsonb,text[],jsonb)', 'EXECUTE')
  AND has_function_privilege(current_user, (SELECT oid FROM pg_proc WHERE proname = 'mutate_self_verse_membership_v1' AND pronamespace = 'public'::regnamespace), 'EXECUTE'), 'as ' || current_user;
RESET ROLE;
````

### release/m3-pre.sql

````sql
-- B6S2 #3 pre-check (drift guard), read-only.
SELECT 'm3 exactly one purge_account_database_v2, with the (bigint, uuid, jsonb, text) arguments', count(*) = 1 AND bool_and(pg_get_function_identity_arguments(oid) = 'p_request_id bigint, p_token uuid, p_manifest jsonb, p_subject_email text'), string_agg('md5 ' || md5(pg_get_functiondef(oid)) || ' secdef=' || prosecdef, '; ') FROM pg_proc WHERE proname = 'purge_account_database_v2' AND pronamespace = 'public'::regnamespace;
SELECT 'm3 "PERFORM finalize_deleted_owner_verses(uid);" once (with its newline+space)', min((length(d) - length(replace(d, E'\n PERFORM finalize_deleted_owner_verses(uid);', ''))) / length(E'\n PERFORM finalize_deleted_owner_verses(uid);')) = 1, '' FROM (SELECT pg_get_functiondef(oid) d FROM pg_proc WHERE proname = 'purge_account_database_v2' AND pronamespace = 'public'::regnamespace) x;
SELECT 'm3 target_erased absent', NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'purge_account_database_v2' AND pronamespace = 'public'::regnamespace AND position('target_erased' IN pg_get_functiondef(oid)) > 0), '';
SELECT 'ctx purge ACL', true, (SELECT array_to_string(proacl, ' ') FROM pg_proc WHERE proname = 'purge_account_database_v2' AND pronamespace = 'public'::regnamespace);
````

### release/m3-verify.sql

````sql
-- B6S2 #3 owner-run checks after applying, read-only.
SELECT 'm3 target_erased once; finalize token still once; still SECURITY DEFINER',
  min((length(d) - length(replace(d, 'target_erased', ''))) / length('target_erased')) = 1
  AND min((length(d) - length(replace(d, E'\n PERFORM finalize_deleted_owner_verses(uid);', ''))) / length(E'\n PERFORM finalize_deleted_owner_verses(uid);')) = 1
  AND bool_and(s), 'md5 ' || min(md5(d)) FROM (SELECT pg_get_functiondef(oid) d, prosecdef s FROM pg_proc WHERE proname = 'purge_account_database_v2' AND pronamespace = 'public'::regnamespace) x;
SELECT 'm3 EXECUTE still service_role only (anon, authenticated, PUBLIC no)',
  has_function_privilege('service_role', 'public.purge_account_database_v2(bigint,uuid,jsonb,text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.purge_account_database_v2(bigint,uuid,jsonb,text)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.purge_account_database_v2(bigint,uuid,jsonb,text)', 'EXECUTE')
  AND NOT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = 'public.purge_account_database_v2(bigint,uuid,jsonb,text)'::regprocedure AND a.grantee = 0),
  (SELECT array_to_string(proacl, ' ') FROM pg_proc WHERE oid = 'public.purge_account_database_v2(bigint,uuid,jsonb,text)'::regprocedure);
````

### release/m4-pre.sql

````sql
-- B6S2 #4 pre-check, read-only.
SELECT 'm4 both moderation tables exist', to_regclass('public.verse_moderation_reports') IS NOT NULL AND to_regclass('public.verse_moderation_actions') IS NOT NULL, '';
SELECT 'm4 verse_moderation_actions has the ten columns the function writes', count(*) = 10, count(*) || ' of 10' FROM pg_attribute WHERE attrelid = 'public.verse_moderation_actions'::regclass AND NOT attisdropped AND attname IN ('report_id','verse_id','actor_user_id','actor_type','actor_ref','action','from_status','to_status','note','metadata');
SELECT 'm4 decide_verse_moderation_report_v1 absent', NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'decide_verse_moderation_report_v1'), '';
SELECT 'ctx service_role on actions: DELETE (expect f), INSERT, SELECT; on reports: UPDATE', true,
  'DELETE=' || has_table_privilege('service_role','public.verse_moderation_actions','DELETE') || ' INSERT=' || has_table_privilege('service_role','public.verse_moderation_actions','INSERT') || ' SELECT=' || has_table_privilege('service_role','public.verse_moderation_actions','SELECT') || ' reports.UPDATE=' || has_table_privilege('service_role','public.verse_moderation_reports','UPDATE');
SELECT 'ctx ACLs before #4', true, (SELECT 'actions ' || array_to_string(relacl, ' ') FROM pg_class WHERE oid = 'public.verse_moderation_actions'::regclass) || ' || reports ' || (SELECT array_to_string(relacl, ' ') FROM pg_class WHERE oid = 'public.verse_moderation_reports'::regclass);
````

### release/m4-verify.sql

````sql
-- B6S2 #4 owner-run checks after applying (ledger #4 checks 2-4), read-only.
SELECT 'm4 decide_verse_moderation_report_v1(bigint,bigint,text,jsonb,jsonb) exists, SECURITY INVOKER', coalesce((SELECT NOT prosecdef FROM pg_proc WHERE oid = to_regprocedure('public.decide_verse_moderation_report_v1(bigint,bigint,text,jsonb,jsonb)')), false), '';
SELECT 'm4 EXECUTE service_role yes; anon, authenticated, PUBLIC no',
  has_function_privilege('service_role', 'public.decide_verse_moderation_report_v1(bigint,bigint,text,jsonb,jsonb)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.decide_verse_moderation_report_v1(bigint,bigint,text,jsonb,jsonb)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.decide_verse_moderation_report_v1(bigint,bigint,text,jsonb,jsonb)', 'EXECUTE')
  AND NOT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = 'public.decide_verse_moderation_report_v1(bigint,bigint,text,jsonb,jsonb)'::regprocedure AND a.grantee = 0),
  (SELECT array_to_string(proacl, ' ') FROM pg_proc WHERE oid = 'public.decide_verse_moderation_report_v1(bigint,bigint,text,jsonb,jsonb)'::regprocedure);
SELECT 'm4 ledger literal: service_role still lacks DELETE on verse_moderation_actions (PRE-EXISTING: true before #4, see m4-pre)', NOT has_table_privilege('service_role', 'public.verse_moderation_actions', 'DELETE'), 'DELETE=' || has_table_privilege('service_role', 'public.verse_moderation_actions', 'DELETE');
SELECT 'm4 grants unchanged by #4: actions and reports ACLs equal the pre-check capture', true, (SELECT 'actions ' || array_to_string(relacl, ' ') FROM pg_class WHERE oid = 'public.verse_moderation_actions'::regclass) || ' || reports ' || (SELECT array_to_string(relacl, ' ') FROM pg_class WHERE oid = 'public.verse_moderation_reports'::regclass);
SET LOCAL ROLE service_role;
SELECT 'm4 runtime identity: has_function_privilege(current_user, decide…, EXECUTE)', has_function_privilege(current_user, 'public.decide_verse_moderation_report_v1(bigint,bigint,text,jsonb,jsonb)', 'EXECUTE'), 'as ' || current_user;
RESET ROLE;
````

### release/m4-delete-grant.sql

````sql
-- Read-only: where service_role's DELETE on verse_moderation_actions comes from.
SELECT 'acl verse_moderation_actions', true, (SELECT pg_get_userbyid(relowner) || ' | ' || coalesce(array_to_string(relacl, ' '), 'default') FROM pg_class WHERE oid = 'public.verse_moderation_actions'::regclass);
SELECT 'acl verse_moderation_reports', true, (SELECT pg_get_userbyid(relowner) || ' | ' || coalesce(array_to_string(relacl, ' '), 'default') FROM pg_class WHERE oid = 'public.verse_moderation_reports'::regclass);
SELECT 'service_role memberships', true, coalesce((SELECT string_agg(pg_get_userbyid(roleid) || '(inherit=' || inherit_option || ')', ', ') FROM pg_auth_members WHERE member = 'service_role'::regrole), 'none');
SELECT 'service_role attrs', true, (SELECT 'super=' || rolsuper || ' bypassrls=' || rolbypassrls || ' inherit=' || rolinherit FROM pg_roles WHERE rolname = 'service_role');
SELECT 'triggers on verse_moderation_actions', true, coalesce((SELECT string_agg(tgname || ' ' || CASE WHEN tgenabled = 'D' THEN 'disabled' ELSE 'enabled' END, ', ') FROM pg_trigger WHERE tgrelid = 'public.verse_moderation_actions'::regclass AND NOT tgisinternal), 'none');
SELECT 'rules/policies on verse_moderation_actions', true, (SELECT count(*) FROM pg_rules WHERE schemaname = 'public' AND tablename = 'verse_moderation_actions') || ' rules, ' || (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'verse_moderation_actions') || ' policies, rls=' || (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.verse_moderation_actions'::regclass);
````

### release/m5-pre.sql

````sql
-- B6S2 #5 pre-check, read-only.
SELECT 'm5 the three columns absent', NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'public.verse_resources'::regclass AND NOT attisdropped AND attname IN ('client_operation_id','client_request_hash','client_requested_placement')), '';
SELECT 'm5 index verse_resources_client_operation_key absent', to_regclass('public.verse_resources_client_operation_key') IS NULL, '';
SELECT 'ctx verse_resources RLS / policies / rows', true, (SELECT 'rls=' || relrowsecurity || ' force=' || relforcerowsecurity FROM pg_class WHERE oid = 'public.verse_resources'::regclass) || ' policies=' || (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'verse_resources') || ' rows=' || (SELECT count(*) FROM public.verse_resources);
````

### release/m5-verify.sql

````sql
-- B6S2 #5 owner-run checks after applying (proposal §2 #5), read-only.
SELECT 'm5 client_operation_id uuid, client_request_hash text, client_requested_placement jsonb, all nullable', count(*) = 3 AND bool_and(NOT attnotnull) AND bool_and((attname, format_type(atttypid, atttypmod)) IN (('client_operation_id','uuid'),('client_request_hash','text'),('client_requested_placement','jsonb'))), string_agg(attname || ' ' || format_type(atttypid, atttypmod) || CASE WHEN attnotnull THEN ' NOT NULL' ELSE ' NULL' END, ', ' ORDER BY attnum) FROM pg_attribute WHERE attrelid = 'public.verse_resources'::regclass AND NOT attisdropped AND attname IN ('client_operation_id','client_request_hash','client_requested_placement');
SELECT 'm5 verse_resources_client_operation_key UNIQUE, valid, WHERE (client_operation_id IS NOT NULL)', coalesce((SELECT indisunique AND indisvalid AND pg_get_expr(indpred, indrelid) = '(client_operation_id IS NOT NULL)' FROM pg_index WHERE indexrelid = to_regclass('public.verse_resources_client_operation_key')), false), coalesce(pg_get_indexdef(to_regclass('public.verse_resources_client_operation_key')), 'absent');
SELECT 'ctx verse_resources RLS / policies / rows (compare with pre-check)', true, (SELECT 'rls=' || relrowsecurity || ' force=' || relforcerowsecurity FROM pg_class WHERE oid = 'public.verse_resources'::regclass) || ' policies=' || (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'verse_resources') || ' rows=' || (SELECT count(*) FROM public.verse_resources);
SET LOCAL ROLE service_role;
SELECT 'm5 D-066 as service_role: SELECT the three columns', true, 'rows=' || count(*) || ' keyed=' || count(client_operation_id) || ' hashes=' || count(client_request_hash) || ' placements=' || count(client_requested_placement) || ' as ' || current_user FROM public.verse_resources;
RESET ROLE;
````

### release/heartbeat.sql

````sql
-- B6S2 §7 heartbeat read (read-only): the newest platform_heartbeats rows.
SELECT 'hb newest ticks', true, coalesce(string_agg(tick_at::text || ' writer=' || writer_id || ' release=' || coalesce(release_id, '') || ' cadence=' || cadence_seconds, ' | ' ORDER BY tick_at DESC), 'none') FROM (SELECT * FROM public.platform_heartbeats ORDER BY tick_at DESC LIMIT 3) h;
SELECT 'hb rows since 18:00Z today', true, count(*) || ' rows, newest ' || coalesce(max(tick_at)::text, 'none') FROM public.platform_heartbeats WHERE tick_at >= '2026-10-27 18:00:00+00';
````

### release/heartbeat-r2.sql

````sql
-- B6S2 §7 heartbeat check (read-only): a platform_heartbeats row written by the R2 release.
SELECT 'hb R2 rows (release f02d252d…)', count(*) > 0, count(*) || ' rows; first ' || coalesce(min(tick_at)::text, 'none') || '; writers ' || coalesce(string_agg(DISTINCT writer_id, ','), '') FROM public.platform_heartbeats WHERE release_id = 'f02d252d59dccdc2b92b4cc285495b340b8ee91f';
````

### release/e2-readpath.sql

````sql
-- E2 read-path context (read-only): privileges, RLS and rows of the two telemetry tables, and a role-switched read.
SELECT 'e2 platform_heartbeats: service_role SELECT, rls, policies, rows', has_table_privilege('service_role','public.platform_heartbeats','SELECT'), (SELECT 'rls=' || relrowsecurity FROM pg_class WHERE oid = 'public.platform_heartbeats'::regclass) || ' policies=' || (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='platform_heartbeats') || ' rows=' || (SELECT count(*) FROM public.platform_heartbeats) || ' earliest=' || coalesce((SELECT min(tick_at)::text FROM public.platform_heartbeats), 'none');
SELECT 'e2 platform_probe_observations: service_role SELECT, rls, policies, rows', has_table_privilege('service_role','public.platform_probe_observations','SELECT'), (SELECT 'rls=' || relrowsecurity FROM pg_class WHERE oid = 'public.platform_probe_observations'::regclass) || ' policies=' || (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='platform_probe_observations') || ' rows=' || (SELECT count(*) FROM public.platform_probe_observations) || ' newest=' || coalesce((SELECT max(tick_at)::text FROM public.platform_probe_observations), 'none');
SET LOCAL ROLE service_role;
SELECT 'e2 role-switched reads as service_role', true, 'heartbeat earliest=' || coalesce((SELECT tick_at::text FROM public.platform_heartbeats ORDER BY tick_at ASC LIMIT 1), 'none') || ' probe keys=' || (SELECT count(DISTINCT probe_key) FROM public.platform_probe_observations);
RESET ROLE;
````

### tools/mig.sh

````bash
#!/usr/bin/env bash
# VERSE-B6S2 Stage 2: one migration, gated. mig.sh <n> <file>
#   1. its read-only pre-check (every non-ctx row must be t, else STOP and nothing is applied);
#   2. sha256sum -c against the grant's line; 3. psql -v ON_ERROR_STOP=1 -f <file> (one transaction);
#   4. its read-only verify. Writes logs/m<n>.txt; refuses to run twice.
set -u
D=/home/iamnaym0ri/rora-b6s2-stage2-release; T=$D/tools; L=$D/logs; REL=$D/release
n=$1; f=$2; out=$L/m$n.txt
[ -e "$out" ] && { echo "STOP: m$n already attempted ($out exists)"; exit 5; }
{
echo "### #$n pre-check $(date -u +%FT%TZ)"
echo "\$ psql.sh -ver m$n-pre.sql   (sha256 $(sha256sum $REL/m$n-pre.sql | cut -c1-64))"
pre=$($T/psql.sh -ver m$n-pre.sql 2>&1); rc=$?; echo "$pre"
[ $rc -eq 0 ] || { echo "STOP: pre-check errored"; exit 6; }
bad=$(echo "$pre" | awk -F'|' 'NR>1 && $1 !~ /^ctx/ && $2 != "t"')
[ -z "$bad" ] || { echo "STOP: pre-check failed: $bad"; exit 7; }
echo "### #$n apply $(date -u +%FT%TZ)"
echo "\$ sha256sum -c (the grant's line for $f)"
( cd $REL && grep "  $f\$" SQL.sha256 | sha256sum -c ) || { echo "STOP: sha256 mismatch"; exit 3; }
echo "## psql \"\$DATABASE_URL\" -v ON_ERROR_STOP=1 -f $f   (psql 17 via docker postgres:17)"
$T/psql.sh -f "$f"; rc=$?
echo "## apply exit=$rc at $(date -u +%FT%TZ)"
[ $rc -eq 0 ] || { echo "STOP: #$n apply failed"; exit 4; }
echo "### #$n verify $(date -u +%FT%TZ)"
echo "\$ psql.sh -ver m$n-verify.sql   (sha256 $(sha256sum $REL/m$n-verify.sql | cut -c1-64))"
$T/psql.sh -ver m$n-verify.sql; echo "verify exit=$?"
} 2>&1 | tee $out
exit ${PIPESTATUS[0]}
````

### tools/psql.sh

````bash
#!/usr/bin/env bash
# VERSE-B6S2 Stage 2 release (owner grant 2026-10-27). The Stage 1 psql.sh with Stage 2 paths.
# Real psql 17 (docker postgres:17) against the production DATABASE_URL from the backend .env; the URL never appears
# in a host process argument or in output.
#   psql.sh -f <file>     -> psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /release/<file>   (the five migrations; a rollback only on the owner's ask)
#   psql.sh -ver <file>   read-only: { BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
#                         SHOW transaction_read_only; <file>; ROLLBACK; } on stdin, psql -qAt
#   The pooler ignores PGOPTIONS, so read-only is set inside the transaction.
set -u
DIR=/home/iamnaym0ri/rora-b6s2-stage2-release/release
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

### tools/rel.mjs

````js
// VERSE-B6S2 Stage 2 release helper (operator session, owner grant 2026-10-27; the Stage 1 rel.mjs with a session fingerprint key
// and a start-log check). Modeled on
// docs/reports/feed-batch2-release-evidence/execution-record/{runtime,deploy-api}.mjs.
// Never prints tokens, connection strings or variable values.
//   node rel.mjs health
//   node rel.mjs rail                          -> triggers, API active/latest deployments, variable fingerprint
//   node rel.mjs envnames <NAME>...           -> whether each variable NAME exists on the API (never its value)
//   node rel.mjs dep <deploymentId>            -> one deployment (status, commitHash, canRollback)
//   node rel.mjs logs <deploymentId> <pattern>...  -> per pattern: count and the matching log lines only (never the rest)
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
// This session's fingerprint key (the MAIN-B5 key was in a wiped scratchpad). P0 records the baseline with it.
const KEY = new URL('./fingerprint-key', import.meta.url).pathname;
const must = (v, label) => { if (!v) throw Error(label); };
const now = () => new Date().toISOString();
const out = (o) => console.log(JSON.stringify({ at: now(), ...o }));

async function gql(query, variables = {}) {
  const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST',
    headers: { ...AUTH, 'content-type': 'application/json', 'user-agent': 'Rora-VerseB6S2-owner-granted-release/1' },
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
  else if (cmd === 'logs') {
    const [id, ...patterns] = a; must(id && patterns.length, 'usage: logs <deploymentId> <pattern>...');
    const logs = (await gql('query($d:String!,$l:Int){deploymentLogs(deploymentId:$d,limit:$l){timestamp message severity}}', { d: id, l: 5000 })).deploymentLogs || [];
    const hits = Object.fromEntries(patterns.map((pt) => [pt, logs.filter((l) => String(l.message || '').includes(pt)).map((l) => ({ at: l.timestamp, severity: l.severity, message: String(l.message).slice(0, 300) }))]));
    out({ deploymentId: id, lines: logs.length, first: logs[0]?.timestamp ?? null, last: logs.at(-1)?.timestamp ?? null, counts: Object.fromEntries(Object.entries(hits).map(([k, v]) => [k, v.length])), hits });
  }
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
// PostgREST answers 206 when an exact count meets a smaller limit (a successful partial read).
const ok = !r.error && (r.status === 200 || r.status === 206) && Array.isArray(r.data);
console.log(JSON.stringify({ at: new Date().toISOString(), call: `service_role (PostgREST): from('${table}').select('${column}', {count:'exact'}).limit(1)`,
  status: r.status, rows: Array.isArray(r.data) ? r.data.length : null, count: r.count ?? null, error: r.error ? { code: r.error.code, message: r.error.message } : null, result: ok ? 'PASS' : 'FAIL' }));
process.exitCode = ok ? 0 : 1;
````

## Addendum (19:15Z): E2 at T+30, and the `account_deletion` worker

- **E2 is clear at T+30.** Check 2 (19:09:00Z) read 652 log lines from 18:38:41Z to 19:08:57Z: `earliest-tick read failed` 0, `latest-observation read failed` 0, `Platform heartbeat armed` 1, `writers are DISABLED` 0. R2 has written 7 `platform_heartbeats` rows (from the 18:35 slot). `drift` is now listed `ok`.
- **`/health` at 19:09Z:** `status=ok`, `deployedSha=R2`. Every worker is `ok` except **`essential.account_deletion: failed`** (15 runs, 13 succeeded; last failure at 19:07:42Z; `processed` 0).
- **The cause, read only (log attributes and catalog/state reads):**
  - Two runs (18:43:42Z, 19:07:43Z) logged "Cleanup incomplete; content remains hidden and the claim will retry" with `err.code=copy_review_required` at `runCleanupPrerequisites` (`accountCleanupService.js:36`), for deletion requests **3** and **4**.
  - That gate requires an `account_copy_reviews` row written by a named reviewer (Track A). The code says it must never be filled in mechanically, and the file is byte-identical between R and R2.
  - Requests 3 and 4 (requested 23 Sep, `purge_after` 23 Oct) have `status=purging` with 178 and 179 attempts and `last_error_code=copy_review_required`. They failed this way before this release. There are 0 copy reviews for them.
- **What it means:** this is not a regression of R2 and not a rollback condition. No purge has run. The copy-review gate stops each one before the database purge, so S2-DEL-02's fix and #3's erasure can't be observed until the reviews exist. Proposal §4's "purges due since 19 Oct will run" waits on that owner/Track A action. Nothing automated may write the attestation.
- **Files:** `release/acctdel-state.sql` (sha256 8f15676cbc278b56641f3ade5ece9d63a1c1bfabfeeadefcef417c867e7c8a71) and `tools/logattrs.mjs` (sha256 ca19b776c6f184f8d77ccd767a288c7b7f9959cdfd6d91a9b834e819870293a5). Logs follow.

### logs/e2-check2.txt

````text
### E2 check 2 2026-10-27T19:09:00Z (T+30 after the 18:38:41Z start)
{"at": "2026-10-27T19:09:01.887Z", "error": null, "lines": 652, "first": "2026-10-27T18:38:41.042449793Z", "last": "2026-10-27T19:08:57.882329890Z", "counts": {"earliest-tick read failed": 0, "latest-observation read failed": 0, "Platform heartbeat armed": 1, "writers are DISABLED": 0}}
   Platform heartbeat armed | 2026-10-27T18:38:42.121786557Z info Platform heartbeat armed
$ node rel.mjs health
{"httpStatus": 200, "status": "ok", "deployedSha": "f02d252d59dccdc2b92b4cc285495b340b8ee91f", "workersAllOk": false, "workers": {"poller": "ok", "essential.legal_expired_records": "ok", "essential.signup_eligibility": "ok", "essential.reviewed_admin_records": "ok", "essential.closed_rights_records": "ok", "essential.audience_snapshots": "ok", "essential.safety_media_holds": "ok", "essential.account_deletion": "failed", "essential.blocked_calls": "ok", "essential.learning_cleanup": "ok", "essential.action_receipts": "ok", "essential.push_retention": "ok", "essential.moderation_media": "ok", "drift": "ok"}}
$ psql.sh -ver heartbeat-r2.sql
on
hb R2 rows (release f02d252d…)|t|7 rows; first 2026-10-27 18:35:00+00; writers b2fb3b52-3fbe-4827-8e4e-46f225860f9a.1
````

### logs/acctdel-health.txt

````text
{
 "status": "failed",
 "lastStartedAt": "2026-10-27T19:07:42.725Z",
 "lastSucceededAt": "2026-10-27T19:05:43.030Z",
 "scanned": null,
 "alertCount": null,
 "processed": 0,
 "halted": false,
 "totalRuns": 15,
 "successRuns": 13
}
````

### logs/acctdel-logattrs.txt

````text
{"at":"2026-10-27T18:43:42.965275990Z","message":"Cleanup incomplete; content remains hidden and the claim will retry","attributes":{"level":"\"info\"","time":"\"2026-10-27T18:43:42.961Z\"","service":"\"rora-backend\"","err":"{\"type\":\"Error\",\"code\":\"copy_review_required\",\"frames\":[\"at runCleanupPrerequisites (accountCleanupService.js:36:25)\"]}","requestId":"3","context":"\"purgeAccount\""}}
{"at":"2026-10-27T19:07:43.490949388Z","message":"Cleanup incomplete; content remains hidden and the claim will retry","attributes":{"level":"\"info\"","time":"\"2026-10-27T19:07:42.886Z\"","service":"\"rora-backend\"","err":"{\"type\":\"Error\",\"code\":\"copy_review_required\",\"frames\":[\"at runCleanupPrerequisites (accountCleanupService.js:36:25)\"]}","requestId":"4","context":"\"purgeAccount\""}}
````

### logs/acctdel-state.txt

````text
on
cols account_deletion_requests|t|id,user_id,status,requested_at,purge_after,cancelled_at,purged_at,plan_snapshot,requested_from,reason_code,additional_info,forced,cleanup_user_id,claim_token,lease_until,attempts,last_error_code
cols account_copy_reviews|t|request_id,inventory_complete,copy_actions_complete,evidence_reference,reviewed_at,exceptions,next_review_at,reviewed_by_account_id,review_task_id,outcome,reason,policy_sha256
requests by status|t|purging=2
copy reviews for requests 3,4|t|0 rows
request 3|t|status=purging requested=2026-09-23 purge_after=2026-10-23 attempts=178 last_error=copy_review_required forced=false
request 4|t|status=purging requested=2026-09-23 purge_after=2026-10-23 attempts=179 last_error=copy_review_required forced=false
````

### release/acctdel-state.sql

````sql
-- Read-only: the state of the pending account-deletion requests and the essential worker (no personal data printed).
SELECT 'cols account_deletion_requests', true, string_agg(column_name, ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema='public' AND table_name='account_deletion_requests';
SELECT 'cols account_copy_reviews', true, coalesce(string_agg(column_name, ',' ORDER BY ordinal_position), 'table absent') FROM information_schema.columns WHERE table_schema='public' AND table_name='account_copy_reviews';
SELECT 'requests by status', true, coalesce(string_agg(status || '=' || n, ' '), 'none') FROM (SELECT status, count(*) n FROM public.account_deletion_requests GROUP BY 1) s;
SELECT 'copy reviews for requests 3,4', true, (SELECT count(*) FROM public.account_copy_reviews WHERE request_id IN (3,4)) || ' rows';
SELECT 'request ' || id, true, 'status=' || status || ' requested=' || requested_at::date || ' purge_after=' || purge_after::date || ' attempts=' || attempts || ' last_error=' || coalesce(last_error_code, 'none') || ' forced=' || forced FROM public.account_deletion_requests ORDER BY id;
````

### tools/logattrs.mjs

````js
// Read-only: the structured attributes of the deployment log lines whose message contains <pattern> (Railway
// deploymentLogs). Prints only those lines' attributes; values longer than 600 chars are cut. Project token, no secret printed.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/home/iamnaym0ri/projects/rora/backend-logic/package.json');
const env = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const [id, pattern] = process.argv.slice(2);
const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { 'project-access-token': env.BUILD_RAILWAY_TOKEN, 'content-type': 'application/json', 'user-agent': 'Rora-VerseB6S2-owner-granted-release/1' },
  body: JSON.stringify({ query: 'query($d:String!,$l:Int){deploymentLogs(deploymentId:$d,limit:$l){timestamp message severity attributes{key value}}}', variables: { d: id, l: 5000 } }) });
const b = await r.json(); if (b.errors) { console.log(JSON.stringify(b.errors[0].message)); process.exit(1); }
for (const l of b.data.deploymentLogs.filter((x) => String(x.message || '').includes(pattern))) {
  console.log(JSON.stringify({ at: l.timestamp, message: l.message, attributes: Object.fromEntries((l.attributes || []).map((a) => [a.key, String(a.value).slice(0, 600)])) }));
}
````
