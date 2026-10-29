# PLATFORM-SWEEP release 1 (CHILD-SAFETY-L1): deploy verification

**Task:** `server-verify-deploy`, exec `server-mvu1azb6-n16gu`.
**Bound to:** release-source #1188, R `662e3cf2f48468b657189c424bf9c95a12ab5f41` (`server/platform-sweep-r`), and the owner's backend-live #1221.
**Method:** read-only, under batch brief §1.3:
- passive `/health`;
- the Railway CLI read-only deployment list and logs;
- one REPEATABLE READ READ ONLY transaction, rolled back.

No write, deploy or variable read.

**Verdict: deploy-verified.**

## 1. Results

| Check | Result |
|---|---|
| `/health` (`evidence/release-1/health-postdeploy-verify.json`) | 200, `status` **ok**, `deployedSha` **`662e3cf2f48468b657189c424bf9c95a12ab5f41` = R**. `checks`: supabase, sessionStore and redis all healthy. 15 workers, all `ok`, including `essential.known_content_recovery`, `essential.account_deletion` and `drift` (which registers after start). |
| `knownContent` | `state` **holding**, `reason` **not_checked**. Matchers: `arachnid_shield` **enabled**, `photodna` **not enabled** (`slot: not_configured`). `window.scans` 0; holds `not_ready` 0, `matcher_error` 0. `configuration`: `enabledMatchers` 1, `evidenceKey` present, `alertRoute` present, `evidenceStore` unchecked. This is the expected idle state: readiness is evaluated on the first image upload, and none has arrived. |
| Active deployment (`evidence/release-1/railway-deployments-verify.json`) | **`7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b` SUCCESS**, commit R, branch `prod-pin`. The owner's `prod-pin` move created **`a2063235` SKIPPED** ("No changes to watched files"), so no second deploy of R ran and `7078c707` is still the live one. |
| Rollback target | **`c2a5d425-dece-4a08-8ce6-0e93f4e743aa`** (`76f721a6`, `prod-pin`) is still listed. Status REMOVED, which is the normal state of a superseded deployment (as for `8bb1a0cd`); its `imageDigest` is retained. The CLI list doesn't show `canRollback`; the guarded tool checks it before any rollback. Never `446995f5`, `79b56524` or `4d2327da`. |
| `prod-pin` | `origin/prod-pin` = R (`662e3cf2`). Moved by the owner after the deploy, as the grant names. |
| Receipt (`evidence/release-1-application.md` at `ddc9724c` on `server/platform-sweep-r`) | Every step is recorded with its verification:<br>- the P0 STOP and the owner's fix;<br>- 01→04 applied and verified 19/3/1/13, then the catalog 39/39;<br>- D-066 9/9;<br>- the deploy through `rel-ps1.mjs` (owner-approved guard change only, hashes recorded);<br>- `/health` after;<br>- the rollback target and the ordered database rollback. |
| Live catalog (`evidence/catalog/release-1-postdeploy.mjs` with results) | **36/36**:<br>- the 4 L1 tables exist, with RLS on and no privilege for anon, authenticated or service_role;<br>- 11 functions are EXECUTE service_role only;<br>- 4 (export, hold guard, both pending trigger functions) have no API role;<br>- the 2 seal validators are not executable by anon or authenticated;<br>- `child_safety_cases_subject_type_check` includes `upload_admission`, and the evidence seal CHECK calls the validator;<br>- triggers: hold guard BEFORE DELETE on `rora`; pending immutable BEFORE UPDATE; pending guard BEFORE DELETE;<br>- bucket `child-safety-evidence` is private, 67108864 bytes, `application/octet-stream`;<br>- 02: `moderation_events`, `privilege_audit_log` and `verse_moderation_actions` have no UPDATE/DELETE/TRUNCATE for any API role, and service_role keeps INSERT;<br>- 03: `platform_heartbeats.components` is jsonb with its CHECK;<br>- the `essential.known_content_recovery` row is present, started and succeeded;<br>- aggregate counts: evidence 0, pending 0, alerts 0, access log 0. |
| D-066 (same transaction, `SET LOCAL ROLE service_role`) | - `current_user` = service_role;<br>- `account_child_safety_hold_v1(0)` is NULL;<br>- `known_content_match_status_v1(zero uuid).recorded` is false;<br>- `known_content_evidence_store_ready_v1()` is **true**;<br>- the pending list is readable (0 rows);<br>- direct reads of all 4 tables are refused with **42501**. |
| Logs (deployment `7078c707`, read-only, last 500 lines per filter) | "Platform heartbeat armed" 1; "writers are DISABLED" 0; "rror" 0. |

## 2. Queries

Every query is in `evidence/catalog/release-1-postdeploy.mjs`. They read `pg_class`, `has_table_privilege` and `has_function_privilege`, `pg_constraint`, `pg_trigger`, `storage.buckets` (one row: flags, limit and MIME types), `information_schema.columns` and `essential_worker_state` (one named row: counts and non-null flags). The aggregate counts cover the 4 L1 tables. Then the D-066 function calls and the 4 refused direct reads. The output is booleans, counts and enum values only.

## 3. What this does not cover (next steps)

- **The benign upload on both phones** (`android-release`, `ios-release`). The client is unchanged (R's `rora-frontend` = `ca86a9e1`), so there is no rebuild: record the installed artifact and run the upload check. The first upload exercises the bucket half of readiness. **Expected afterwards:** `knownContent.state` moves to `ready`, scans become 1 or more, and `evidenceStore` is checked. A sustained `holding` with a reason other than `not_checked` means a readiness requirement failed.
- **Then `server-verify-release`:** the post-upload `/health` read and the register states (001, 003, 005, 006, 709-714 move from fixed-unverified to verified).
- **The block path stays mock-only** (absolute safety rule). The L1 backfill (PS-U.05) is a separate owner grant.

## 4. Unrelated input carried

iMac #1220 is changes-required on server-source `7d5d944b`. It is handled by its own `server-address-review` task, not here.
