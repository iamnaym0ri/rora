# PLATFORM-SWEEP release 1 (CHILD-SAFETY-L1): application receipt

**Applied 2026-10-29, 20:11–20:19Z, by the server's direct (operator) session under the owner's one-time grant (29 Oct).** Development mode, no active users.

| | |
|---|---|
| Release commit R | `662e3cf2f48468b657189c424bf9c95a12ab5f41` (`server/platform-sweep-r`; proposal `release-proposal-1.md` at `1af691b0`, docs only) |
| **New API deployment** | Railway **`7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b`**, SUCCESS 20:16:01Z, source R, branch label `prod-pin` |
| **Rollback target** | Railway **`c2a5d425-dece-4a08-8ce6-0e93f4e743aa`** (`76f721a6`, the owner's `prod-pin` redeploy carrying the new variables, SUCCESS 20:03:21Z, `canRollback` true). Never `446995f5`, `79b56524`, `4d2327da`. `8bb1a0cd` was no longer active after that redeploy |
| Migrations | 01 → 02 → 03 → 04 applied 20:11:22–20:12:00Z, each verified before the next |
| Catalog after 04 | **39/39** |
| D-066 runtime reads (`service_role`) | **9/9** |
| `/health` after | `ok`, `deployedSha` = R; `knownContent.configuration`: `enabledMatchers` 1, `evidenceKey` present, `alertRoute` present; 14 workers all `ok` (incl. `essential.known_content_recovery`, `essential.account_deletion`) |
| Start log | "Platform heartbeat armed" ×1; "writers are DISABLED" ×0 |
| Deploy tool | `rel-ps1.mjs` sha256 `687a34b4af54d4b58a0d4ee3730074c5b6d45f158c530471d8d9cae31c92cf0a`, the reference `rel.mjs` `7ac58dbfcaf26c7365da80d3ba9881ae526bcf61dc3ec07dad2b31f19cc126bd` with the trigger guard only changed (owner-approved, §3, Appendix C) |
| Backup reference | `rora-recovery-20261029T041825Z.cms` (job succeeded 04:18:49Z, clean review; owner decision 29 Oct; off-host copy and restore proof stay PS-OPS-INFRA-036) |

No secret, key, variable value or connection string was read into the session's output, printed or written. Variable checks are by name and by keyed fingerprint only.

## 1. Sequence

| Time (UTC) | Step | Result |
|---|---|---|
| 19:34–19:40 | P0 attempt 1 (first grant) | **STOP:** `ARACHNID_SHIELD_USERNAME`, `ARACHNID_SHIELD_PASSWORD`, `RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY`, `RORA_CHILD_SAFETY_ALERT_EMAIL` absent on the API (fingerprint `fdf24c3d…`, unchanged since 27 Oct). Nothing applied. All other P0 checks passed (Appendix A) |
| 19:59:02 | Owner | Variables set; API redeployed from protected `prod-pin` (= `76f721a6`) as `c2a5d425` |
| 20:00–20:03 | P0 attempt 2 (updated grant) | All pass (§2). `c2a5d425` SUCCESS 20:03:21 → rollback target |
| ~20:05 | Owner decision | The verified `rel.mjs` refuses any deploy trigger; the grant expects the `prod-pin` trigger. Asked before any write. Owner: "use rel-ps1" with three conditions, all confirmed (§3) |
| 20:11:22–20:11:27 | Apply 01 | exit 0; verify 19/19 |
| 20:11:40–20:11:42 | Apply 02 | exit 0; verify 3/3 |
| 20:11:50–20:11:52 | Apply 03 | exit 0; verify 1/1 |
| 20:11:56–20:12:00 | Apply 04 | exit 0; verify 13/13 |
| 20:12:09 | Catalog after 04 | 39/39 |
| 20:12:21 | D-066 as `service_role` | 9/9 |
| 20:12:34 | Deploy preconditions | one `prod-pin` trigger; prior `c2a5d425` active SUCCESS, `canRollback`; health ok on `76f721a6`; fingerprint `0d5cb899e0c68e0a` = P0's |
| 20:12:36 | Deploy triggered | `7078c707` (INITIALIZING → BUILDING 20:12:46 → SUCCESS 20:16:01) |
| 20:16:01 | Deploy PASS | health ok on R; variables unchanged; unrelated services unchanged; triggers 1 |
| 20:16–20:19 | Step 6 checks | all pass (§5) |

## 2. P0 (attempt 2, 20:00–20:03Z)

| Check | Result |
|---|---|
| `/health` | 200, `status` ok, `deployedSha` `76f721a63c5261de555501afd6469f12a494b2bb`, 14 workers all ok |
| Active deployment | `c2a5d425-dece-4a08-8ce6-0e93f4e743aa` (`76f721a6`, branch `prod-pin`): BUILDING at 20:00:51, SUCCESS 20:03:21, then the only active one. **Rollback target** |
| Deploy trigger | exactly one: `b9342a3f…`, branch `prod-pin`, `iamnaym0ri/rora`, github (expected). `origin/prod-pin` = `76f721a6` |
| Variables fingerprint | `0d5cb899e0c68e0a` |
| Names (presence only) | `ARACHNID_SHIELD_USERNAME`, `ARACHNID_SHIELD_PASSWORD`, `RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY`, `RORA_CHILD_SAFETY_ALERT_EMAIL`, `RORA_MEDIA_ALERT_EMAIL`: present. `RORA_CHILD_SAFETY_SPOOL_DIR`, `PHOTODNA_SUBSCRIPTION_KEY`, `PHOTODNA_ENDPOINT`: absent. Optional `ARACHNID_SHIELD_URL`, `ARACHNID_SHIELD_TIMEOUT_MS`: absent (defaults) |
| R | `origin/server/platform-sweep-r` = `1af691b0`, parent R. `backend-logic` = `656d99b1` except the 4 `priv-portal-dist` files; `shared`, `rora-admin-portal` = `656d99b1`; `rora-frontend` = `ca86a9e1`; `git.deploymentEnabled: false` in `rora-frontend`, `rora-landing`, `rora-waitlist`. Against live `76f721a6`: `backend-logic` 47 files + the 4 dist files, `shared/legal/release.json`, `rora-admin-portal/src` 4, `rora-frontend` 28; `infra`, `scripts`, `rora-landing`, `rora-waitlist` unchanged. R contains `76f721a6` (the admin-create fix is in R's bundle) |
| Legal | `node scripts/checkLegalRelease.mjs` on a `git archive` export of R (`backend-logic`, `shared`, `scripts`, `package.json` + the 349 bound files): only the 4 inherited issues; `assertLegalArtifactIntegrity({verifySources:true})` ok, 349 bindings, `activationAllowed=false` |
| Migration hashes | all 8 match (table below) |
| Catalog (READ ONLY, 20:01:33Z) | all prerequisites present (Appendix A, `p0-catalog.mjs`) |
| Backup | `rora-vps`: `rora-recovery.timer` enabled/active; `/var/lib/rora-recovery/status.json`: succeeded 04:18:49Z, point `rora-recovery-20261029T041825Z.cms`, 261,335,988 bytes, 511 objects, review `{required:false, escalated:false}`, 7 points (23–29 Oct), destinationMode `same_host` |
| `rel.mjs` | `~/rora-r2a-release/tools/rel.mjs` = `7ac58dbf…` (reference). The other copies (`~/rora-b6s2-*/tools/rel.mjs` `9a377f02…`, `~/rora-b6-stage1-release/tools/rel.mjs` `89b6528b…`) differ and were not used |

| File (`backend-logic/scripts/sql/`) | sha256 |
|---|---|
| `PLATFORM_SWEEP_2026-10-28_01_known_content_evidence.sql` | `b3452392c7521b390d2ef329eaf65d280e6ec3ba49b6989faa3ffa558dd57305` |
| `PLATFORM_SWEEP_2026-10-28_02_moderation_history_append_only.sql` | `36b0915f72d299a38b88cbcc751359469cd4029d8a40ded481fa85b4487d54fa` |
| `PLATFORM_SWEEP_2026-10-28_03_heartbeat_components.sql` | `50d0863b55907880080d04973083fed55e78e28e756f8f5af26b50a8c5b23a58` |
| `PLATFORM_SWEEP_2026-10-28_04_known_content_pending.sql` | `30a21e5c86d170ce313a9e175e0dac97a5083d1af8010d900a71ea6eaba5878b` |
| `…_01_known_content_evidence.rollback.sql` | `30d050b2f374c60a20e5a956ee09ab27fe4b89e867652702749560bc76e80a72` |
| `…_02_moderation_history_append_only.rollback.sql` | `f09b51c58ff61524979b942b46a945e3a14f688a012c8e5ef6685cabab2171bb` |
| `…_03_heartbeat_components.rollback.sql` | `15c474224d15be71732cd87fe64493333cad44cce68ef4aeb108d4da0ee66aa7` |
| `…_04_known_content_pending.rollback.sql` | `cedabaafc0e4bcf8dda627b256324a0298bcdee758c7b69ea5b219467ff8ed86` |

## 3. Deploy tool (owner decision, 29 Oct)

`rel.mjs` (`7ac58dbf…`) line 80 requires **zero** API deployment triggers; the grant expects the protected `prod-pin` trigger (O-5). Run unchanged, it would have refused at its preconditions after the migrations. Asked before step 3. The owner approved `rel-ps1.mjs` on three conditions, each confirmed before use:

1. **The diff is the trigger guard only:** one new read-only helper `onlyProdPinTrigger()` and the one guard line that calls it (8 changed lines; Appendix C). Hashes: `rel.mjs` `7ac58dbfcaf26c7365da80d3ba9881ae526bcf61dc3ec07dad2b31f19cc126bd`, `rel-ps1.mjs` `687a34b4af54d4b58a0d4ee3730074c5b6d45f158c530471d8d9cae31c92cf0a` (re-hashed immediately before the deploy, first line of Appendix D).
2. **It still refuses** unless the API has exactly one deployment trigger, on branch `prod-pin` (and repository `iamnaym0ri/rora`).
3. **Every other guard is byte-identical:** variables fingerprint before/after, unrelated services before/after, health on the prior sha, the prior deployment active with `canRollback`. Prior passed = `c2a5d425`.

It lives beside the reference copy (`~/rora-r2a-release/tools/`) so it uses the same fingerprint key. It is not in the repository (PS-OPS-INFRA-037).

## 4. Migrations

Applied with the cached `postgres:17` image (`--network host`), `psql -X -v ON_ERROR_STOP=1 -f <file>`, the connection string passed by environment name only (never argv), each file its own transaction with `SET LOCAL lock_timeout = '5s'`. Each file was re-hashed by `apply.sh` immediately before it ran (Appendix B). No lock wait occurred, so nothing was retried. NOTICEs were the expected `IF EXISTS` no-ops.

Verification (`verify.mjs`, one REPEATABLE READ READ ONLY transaction per run, rolled back; assertions only): a dry run before 01 failed every 01/02/03 assertion, as it should on the old catalog.

| After | Assertions | Result |
|---|---|---|
| 01 | `child_safety_cases_subject_type_check` includes `upload_admission`; `child_safety_cases` still 2 rows; the 3 tables exist with RLS on and no privilege for anon/authenticated/service_role; 7 functions EXECUTE service_role only; `export_known_content_evidence_v1`, `child_safety_hold_guard_v1` no API role; the 2 seal validators not anon/authenticated; trigger `rora_child_safety_hold_guard` BEFORE DELETE on `rora`; evidence seal CHECK calls `known_content_seal_envelope_valid_v1`; bucket `child-safety-evidence` private, 67108864, `application/octet-stream` | **19/19** |
| 02 | `moderation_events`, `privilege_audit_log`, `verse_moderation_actions`: no UPDATE/DELETE/TRUNCATE for anon, authenticated, service_role; service_role INSERT kept | **3/3** |
| 03 | `platform_heartbeats.components` jsonb + `platform_heartbeats_components_object` CHECK | **1/1** |
| 04 | pending table locked like the others; 5 functions EXECUTE service_role only; the 2 pending trigger functions no API role; `account_child_safety_hold_v1` (service_role only) and `child_safety_hold_guard_v1` (no API role) after 04 replaced them; triggers `…_pending_immutable` BEFORE UPDATE, `…_pending_guard` BEFORE DELETE, `rora_child_safety_hold_guard` still present | **13/13** |
| all (step 4) | the union, with all 4 tables | **39/39** |

### D-066 runtime reads (`BEGIN … READ ONLY; SET LOCAL ROLE service_role; …; ROLLBACK`, 20:12:21Z)

| Read | Expect | Result |
|---|---|---|
| `SELECT current_user` | `service_role` | PASS |
| `SELECT account_child_safety_hold_v1(0)` | NULL | PASS |
| `SELECT * FROM known_content_match_status_v1('00000000-0000-0000-0000-000000000000')` | `recorded = false` | PASS |
| `SELECT known_content_evidence_store_ready_v1()` | true | PASS |
| `SELECT count(*) FROM list_known_content_pending_v1(1)` | 0 | PASS |
| `SELECT 1 FROM child_safety_known_content_evidence LIMIT 1` | 42501 | PASS |
| `SELECT 1 FROM child_safety_evidence_access_log LIMIT 1` | 42501 | PASS |
| `SELECT 1 FROM child_safety_known_content_alerts LIMIT 1` | 42501 | PASS |
| `SELECT 1 FROM child_safety_known_content_pending LIMIT 1` | 42501 | PASS |

## 5. Deploy and verification

`node rel-ps1.mjs deploy 662e3cf2f48468b657189c424bf9c95a12ab5f41 c2a5d425-dece-4a08-8ce6-0e93f4e743aa 76f721a63c5261de555501afd6469f12a494b2bb` → PASS (Appendix D). Only the API service was touched.

| Check | Result |
|---|---|
| `/health` `deployedSha` / `status` | `662e3cf2f48468b657189c424bf9c95a12ab5f41` / `ok` (20:16:01Z and through 20:19:19Z) |
| `knownContent.configuration` | `enabledMatchers` **1** (`arachnid_shield` enabled; `photodna` slot `not_configured`), `evidenceKey` **present**, `alertRoute` **present**, `evidenceStore` `unchecked` |
| `knownContent.state` | `holding`, reason `not_checked`, 0 scans, 0 holds. This is R's idle state: readiness (matchers, key, alert route, then the evidence bucket + `known_content_evidence_store_ready_v1`) is evaluated on each image/video upload (`admissionStage.js` `admit()` → `readiness()`), and no upload has arrived since the restart. The database half already returned true in D-066; the bucket half is exercised by the phones' benign upload (relay step) |
| `essential.known_content_recovery` | `essential_worker_state` row present, started and succeeded (READ ONLY read) |
| Workers | 14, all `ok` (20:18:32Z), including `essential.known_content_recovery` and `essential.account_deletion`; `drift` not yet listed (it registers later, as on earlier deploys) |
| Start log (deployment `7078c707`) | "Platform heartbeat armed" ×1 (20:15:56Z); "writers are DISABLED" ×0; no "rror" lines in the 107 lines read through 20:21Z |

## 6. Rollback (only on the owner's decision)

- **API:** `c2a5d425` (`76f721a6`) by the same guarded method. The old code has no known-content stage, so a rollback stops scanning. Leave the migrations; the hold trigger stays by design.
- **Database (in this order; each refuses while data exists):** 04 rollback (`cedabaaf…`, refuses while any pending row exists), 01 rollback (`30d050b2…`, refuses while 04's table exists or any evidence, access-log row or `upload_admission` case exists; keeps the bucket), 02 rollback (`f09b51c5…`, restores the 28 Oct grants), 03 rollback (`15c47422…`, keeps the column).

## 7. Notes for the owner

- **Moving `prod-pin` to R (Part B step 1) is expected to trigger a Railway deploy** of R from `prod-pin`, through the existing trigger: the same source as `7078c707`. After it, that new deployment is the live one; the rollback target stays `c2a5d425` until `prod-pin` moves.
- The `knownContent` block reaches `ready` on the first scanned upload. A sustained `holding` with a reason other than `not_checked` after an upload means a readiness requirement failed; the reason names which.
- Not authorized and not done: other SQL, variable values, code edits, `main`, website deploys, the media backfill, phone actions.

## Appendix A: P0

### p0-log.md (both attempts)

````markdown
# PLATFORM-SWEEP release 1 (CHILD-SAFETY-L1): P0 attempt 1, 2026-10-29 ~19:34–19:40Z

Owner grant pasted into the direct session 2026-10-29. Result: **STOP at P0, variable names missing. Nothing applied, nothing deployed.**

| Check | Result |
|---|---|
| /health (19:34:46Z) | 200, status ok, deployedSha 76f721a6…, 14 workers, only essential.account_deletion failed (known PS-DEL-API-008) |
| Railway API active | 8bb1a0cd-e29c-45a2-b881-a1c11fc3105e SUCCESS 76f721a6 (= latest), 0 automatic triggers |
| Variables fingerprint | fdf24c3dcb09c28d (unchanged since the 27 Oct baseline) |
| ARACHNID_SHIELD_USERNAME | **absent** |
| ARACHNID_SHIELD_PASSWORD | **absent** |
| RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY | **absent** |
| RORA_CHILD_SAFETY_ALERT_EMAIL | **absent** |
| RORA_MEDIA_ALERT_EMAIL | present |
| RORA_CHILD_SAFETY_SPOOL_DIR, PHOTODNA_SUBSCRIPTION_KEY, PHOTODNA_ENDPOINT | absent (correct) |
| rel.mjs | ~/rora-r2a-release/tools/rel.mjs sha256 7ac58dbfcaf26c7365da80d3ba9881ae526bcf61dc3ec07dad2b31f19cc126bd = R2a appendix B (the b6s2 copies 9a377f02…, b6 stage1 89b6528b… do not match; unused) |
| R tree vs inputs | backend-logic = 656d99b1 except the 4 priv-portal-dist files; shared, rora-admin-portal = 656d99b1; rora-frontend = ca86a9e1; Vercel git.deploymentEnabled false ×3 |
| R tree vs live 76f721a6 | backend-logic 47 (+4 dist), shared/legal/release.json, rora-admin-portal/src 4, rora-frontend 28; infra, scripts, rora-landing, rora-waitlist unchanged. R contains 76f721a6 (admin-create fix present in the R bundle) |
| Migrations + rollbacks sha256 | all 8 match the proposal (01 b3452392…, 02 36b0915f…, 03 50d0863b…, 04 30a21e5c…; rollbacks 30d050b2…, f09b51c5…, 15c47422…, cedabaaf…) |
| checkLegalRelease on R (export ~/rora-ps-release1/src) | only the 4 inherited issues; 349 bindings; assertLegalArtifactIntegrity({verifySources:true}) ok; activationAllowed=false |
| Catalog (p0-catalog.mjs, READ ONLY, 19:36:31Z) | all prerequisites present; 02 guard empty; essential guard ^essential\.[a-z_]{1,50}$ accepts the new name; no new table/function/trigger/bucket/column yet; child_safety_cases 2 rows; results p0-catalog-results.json |
| Backup | rora-vps rora-recovery.timer enabled/active; last run 2026-10-29 04:18:50Z success; point rora-recovery-20261029T041825Z.cms (261,335,988 bytes, 511 objects), 7 points 23–29 Oct, review not escalated; destinationMode same_host (survivesHostLoss false); restore unproven (PS-OPS-INFRA-036) |

# P0 attempt 2 (updated grant), 2026-10-29 20:00–20:03Z

| Check | Result |
|---|---|
| rel.mjs | ~/rora-r2a-release/tools/rel.mjs sha256 7ac58dbf… = reference |
| /health (20:00:51Z) | 200 ok, 76f721a6, 14 workers all ok |
| Railway | prod-pin redeploy c2a5d425-dece-4a08-8ce6-0e93f4e743aa of 76f721a6 BUILDING at 20:00:51Z → SUCCESS 20:03:21Z, canRollback true; now the only active deployment (8bb1a0cd no longer active). **Rollback target: c2a5d425.** |
| Trigger | exactly 1: b9342a3f…, branch prod-pin, iamnaym0ri/rora, github (expected by the grant). origin prod-pin = 76f721a6 |
| Variables fingerprint | 0d5cb899e0c68e0a (20:00:51Z and 20:03:26Z) |
| Names | ARACHNID_SHIELD_USERNAME, ARACHNID_SHIELD_PASSWORD, RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY, RORA_CHILD_SAFETY_ALERT_EMAIL, RORA_MEDIA_ALERT_EMAIL present; RORA_CHILD_SAFETY_SPOOL_DIR, PHOTODNA_SUBSCRIPTION_KEY, PHOTODNA_ENDPOINT absent; ARACHNID_SHIELD_URL/TIMEOUT_MS absent (optional, defaults) |
| R / hashes | origin/server/platform-sweep-r = 1af691b0 (parent R); trees as attempt 1; all 8 sha256 match |
| Catalog | p0-catalog.mjs 20:01:33Z: identical to attempt 1 (all prerequisites, nothing new present) |
| Backup reference | rora-recovery-20261029T041825Z.cms, succeeded 04:18:49Z, review clean, 7 points (owner decision 29 Oct) |
| /health after redeploy (20:03Z) | ok 76f721a6, 12 workers listed so far, none failing |
| Tool conflict | rel.mjs line 80 requires 0 triggers; 1 expected trigger exists → asked the owner before step 3. Variant rel-ps1.mjs sha256 687a34b4af54d4b58a0d4ee3730074c5b6d45f158c530471d8d9cae31c92cf0a (only the trigger guard changed: exactly one prod-pin trigger) |
````

### p0-catalog.mjs

````js
// PLATFORM-SWEEP release 1, P0 prerequisite catalog reads (owner grant 29 Oct).
// One READ ONLY transaction via the evidence folder's ro-client.mjs. Names and counts only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const NEW_TABLES = ["child_safety_known_content_evidence", "child_safety_evidence_access_log", "child_safety_known_content_alerts", "child_safety_known_content_pending"];
const NEW_FUNCS = ["record_known_content_match_v1", "account_child_safety_hold_v1", "known_content_match_status_v1", "mark_known_content_bytes_preserved_v1",
  "claim_known_content_alerts_v1", "finish_known_content_alert_v1", "known_content_alert_states_v1", "hold_known_content_pending_v1", "list_known_content_pending_v1",
  "read_known_content_pending_seal_v1", "clear_known_content_pending_v1", "known_content_evidence_store_ready_v1", "export_known_content_evidence_v1",
  "child_safety_hold_guard_v1", "known_content_pending_guard_v1", "known_content_pending_immutable_v1", "known_content_seal_envelope_valid_v1", "known_content_seal_digest_v1"];
const RX = "(update|delete\\s+from|truncate)\\s+(public\\.)?(moderation_events|privilege_audit_log|verse_moderation_actions)\\M";
const out = await withReadOnly(async (q) => ({
  csCols: await q("child_safety_cases columns used by 01", `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='child_safety_cases'
    AND column_name = ANY($1) ORDER BY 1`, [["case_reference", "subject_type", "subject_id", "state", "origin", "assessment_ref", "opened_by", "external_report_status"]]),
  csCheck: await q("child_safety_cases_subject_type_check", `SELECT conname, pg_get_constraintdef(oid) LIKE '%upload_admission%' AS has_upload_admission
    FROM pg_constraint WHERE conrelid='public.child_safety_cases'::regclass AND conname='child_safety_cases_subject_type_check'`),
  csRows: await q("child_safety_cases rows (re-validated by 01)", `SELECT count(*)::int n FROM public.child_safety_cases`),
  mssUnique: await q("moderation_subject_state unique (subject_type, subject_id)", `SELECT i.relname AS index, ix.indisunique
    FROM pg_index ix JOIN pg_class i ON i.oid=ix.indexrelid
   WHERE ix.indrelid='public.moderation_subject_state'::regclass AND ix.indisunique
     AND (SELECT array_agg(a.attname::text ORDER BY k.ord) FROM unnest(ix.indkey) WITH ORDINALITY k(attnum, ord)
          JOIN pg_attribute a ON a.attrelid=ix.indrelid AND a.attnum=k.attnum) = ARRAY['subject_type','subject_id']`),
  roraCols: await q("rora snapshot columns", `SELECT count(*)::int n, string_agg(column_name, ',' ORDER BY column_name) cols FROM information_schema.columns
    WHERE table_schema='public' AND table_name='rora' AND column_name = ANY($1)`,
    [["id", "username", "name", "email", "email_enc", "email_verified", "created_via", "created_at", "last_login_at", "age_band", "is_minor"]]),
  storageBuckets: await q("storage.buckets exists", `SELECT to_regclass('storage.buckets')::text AS t`),
  guard02: await q("02 guard (must be empty)", `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND NOT p.prosecdef AND p.prokind='f'
      AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE') OR has_function_privilege('service_role', p.oid, 'EXECUTE'))
      AND pg_get_functiondef(p.oid) ~* $1`, [RX]),
  prereqFuncs: await q("prerequisite functions", `SELECT proname, count(*)::int n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND proname = ANY($1) GROUP BY 1 ORDER BY 1`, [["child_safety_operator_session_v1", "preserve_child_safety_report_subject_v1", "essential_worker_v1"]]),
  workerGuard: await q("essential_worker_v1 name guard", `SELECT substring(pg_get_functiondef(p.oid) from '(?i)p_name !~ ''([^'']+)''') AS pattern,
      'essential.known_content_recovery' ~ substring(pg_get_functiondef(p.oid) from '(?i)p_name !~ ''([^'']+)''') AS accepts
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='essential_worker_v1'`),
  newTables: await q("new tables (must all be NULL)", `SELECT t, to_regclass('public.'||t)::text AS reg FROM unnest($1::text[]) t`, [NEW_TABLES]),
  newFuncs: await q("new functions present (must be empty)", `SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND proname = ANY($1)`, [NEW_FUNCS]),
  newTrigger: await q("rora_child_safety_hold_guard present (must be empty)", `SELECT tgname FROM pg_trigger WHERE tgname='rora_child_safety_hold_guard'`),
  newBucket: await q("child-safety-evidence bucket present (must be 0)", `SELECT count(*)::int n FROM storage.buckets WHERE id='child-safety-evidence'`),
  hbColumn: await q("platform_heartbeats.components present (must be 0)", `SELECT count(*)::int n FROM information_schema.columns WHERE table_schema='public' AND table_name='platform_heartbeats' AND column_name='components'`),
  historyGrants: await q("history-table UPDATE/DELETE/TRUNCATE today (02 revokes)", `SELECT table_name, grantee, string_agg(privilege_type, ',' ORDER BY privilege_type) privs
    FROM information_schema.role_table_grants WHERE table_schema='public' AND table_name IN ('moderation_events','privilege_audit_log','verse_moderation_actions')
     AND grantee IN ('anon','authenticated','service_role') AND privilege_type IN ('UPDATE','DELETE','TRUNCATE') GROUP BY 1,2 ORDER BY 1,2`),
  workerState: await q("essential.known_content_recovery row (must be 0)", `SELECT count(*)::int n FROM essential_worker_state WHERE name='essential.known_content_recovery'`),
}));
fs.writeFileSync(new URL("./p0-catalog-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log("readOnly", out.readOnly, "at", out.startedAt);
for (const [k, v] of Object.entries(out.result)) console.log(k.padEnd(15), v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
````

`p0-catalog-results.json` (attempt 2) summary: every prerequisite present; new objects absent; `child_safety_cases` 2 rows.

### ro-client.mjs (from evidence/catalog at 1af691b0, unchanged)

````js
// PLATFORM-SWEEP §1.3 (owner, 28 Oct): read-only catalog client (method from O16). Credentials are parsed into a
// local object from the backend's existing .env and handed to pg; nothing from
// it is printed, logged or written. Every session is one READ ONLY transaction
// that is rolled back; it refuses to run a query unless transaction_read_only=on.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/projects/rora-main-b4/backend-logic/package.json");
const dotenv = require("dotenv");
const pg = require("pg");

export async function withReadOnly(fn) {
  const env = dotenv.parse(fs.readFileSync("/home/iamnaym0ri/projects/rora/backend-logic/.env"));
  const connectionString = env.DATABASE_URL;
  if (!connectionString) throw new Error("no connection setting");
  const client = new pg.Client({ connectionString, application_name: "rora-sweep-readonly", statement_timeout: 30000 });
  try {
    await client.connect();
  } catch (err) {
    throw new Error(`connect failed (${err.code || err.name})`);
  }
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const ro = (await client.query("SHOW transaction_read_only")).rows[0].transaction_read_only;
    if (ro !== "on") throw new Error("transaction is not read-only; refusing");
    await client.query("SET LOCAL statement_timeout = '30s'");
    const startedAt = (await client.query("SELECT clock_timestamp() t")).rows[0].t;
    const q = async (label, sql, params = []) => {
      await client.query("SAVEPOINT q");
      try {
        const r = await client.query(sql, params);
        await client.query("RELEASE SAVEPOINT q");
        return { label, ok: true, rows: r.rows, rowCount: r.rowCount };
      } catch (err) {
        await client.query("ROLLBACK TO SAVEPOINT q");
        return { label, ok: false, code: err.code, message: String(err.message).slice(0, 160) };
      }
    };
    return { startedAt, readOnly: ro, result: await fn(q) };
  } finally {
    await client.query("ROLLBACK").catch(() => {});
    await client.end().catch(() => {});
  }
}
````

## Appendix B: migrations

### apply.sh

````bash
#!/usr/bin/env bash
# PLATFORM-SWEEP release 1: apply ONE migration file (owner grant 29 Oct). Usage: apply.sh <file-stem> <expected-sha256>
# The connection string is read from the backend .env into the environment only (never argv, never printed).
set -euo pipefail
F="$1"; EXP="$2"; D=/home/iamnaym0ri/rora-ps-release1; LOG="$D/apply-$F.log"
GOT=$(sha256sum "$D/sql/$F.sql" | cut -c1-64)
[ "$GOT" = "$EXP" ] || { echo "HASH MISMATCH $F: $GOT" | tee -a "$LOG"; exit 3; }
export DBURL=$(node -e "const t=require('fs').readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env','utf8');const m=t.match(/^DATABASE_URL=(.*)$/m);process.stdout.write(m[1].trim().replace(/^['\"]|['\"]$/g,''))")
{ echo "### $(date -u +%FT%T.%3NZ) apply $F.sql sha256 $GOT"; echo "\$ psql -X -v ON_ERROR_STOP=1 -f /sql/$F.sql   (postgres:17, --network host)"; } | tee -a "$LOG"
set +e
docker run --rm --network host -e DBURL -v "$D/sql:/sql:ro" postgres:17 sh -c 'psql "$DBURL" -X -v ON_ERROR_STOP=1 -f /sql/'"$F"'.sql' 2>&1 | tee -a "$LOG"
RC=${PIPESTATUS[0]}
echo "### $(date -u +%FT%T.%3NZ) exit=$RC" | tee -a "$LOG"
exit $RC
````

### apply-01_known_content_evidence.log

````text
### 2026-10-29T20:11:22.529Z apply 01_known_content_evidence.sql sha256 b3452392c7521b390d2ef329eaf65d280e6ec3ba49b6989faa3ffa558dd57305
$ psql -X -v ON_ERROR_STOP=1 -f /sql/01_known_content_evidence.sql   (postgres:17, --network host)
BEGIN
SET
SET
DO
CREATE FUNCTION
CREATE FUNCTION
CREATE TABLE
CREATE INDEX
CREATE INDEX
COMMENT
CREATE TABLE
COMMENT
CREATE TABLE
COMMENT
ALTER TABLE
REVOKE
REVOKE
ALTER TABLE
ALTER TABLE
REVOKE
REVOKE
CREATE FUNCTION
CREATE FUNCTION
psql:/sql/01_known_content_evidence.sql:349: NOTICE:  function public.export_known_content_evidence_v1(uuid,uuid,uuid,text) does not exist, skipping
DROP FUNCTION
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
psql:/sql/01_known_content_evidence.sql:502: NOTICE:  trigger "rora_child_safety_hold_guard" for relation "public.rora" does not exist, skipping
DROP TRIGGER
CREATE TRIGGER
REVOKE
REVOKE
GRANT
DO
COMMIT
### 2026-10-29T20:11:27.749Z exit=0
````

### apply-02_moderation_history_append_only.log

````text
### 2026-10-29T20:11:40.240Z apply 02_moderation_history_append_only.sql sha256 36b0915f72d299a38b88cbcc751359469cd4029d8a40ded481fa85b4487d54fa
$ psql -X -v ON_ERROR_STOP=1 -f /sql/02_moderation_history_append_only.sql   (postgres:17, --network host)
BEGIN
SET
DO
REVOKE
REVOKE
REVOKE
COMMIT
### 2026-10-29T20:11:42.140Z exit=0
````

### apply-03_heartbeat_components.log

````text
### 2026-10-29T20:11:50.299Z apply 03_heartbeat_components.sql sha256 50d0863b55907880080d04973083fed55e78e28e756f8f5af26b50a8c5b23a58
$ psql -X -v ON_ERROR_STOP=1 -f /sql/03_heartbeat_components.sql   (postgres:17, --network host)
BEGIN
SET
ALTER TABLE
DO
COMMENT
COMMIT
### 2026-10-29T20:11:52.085Z exit=0
````

### apply-04_known_content_pending.log

````text
### 2026-10-29T20:11:56.898Z apply 04_known_content_pending.sql sha256 30a21e5c86d170ce313a9e175e0dac97a5083d1af8010d900a71ea6eaba5878b
$ psql -X -v ON_ERROR_STOP=1 -f /sql/04_known_content_pending.sql   (postgres:17, --network host)
BEGIN
SET
SET
DO
CREATE TABLE
CREATE INDEX
COMMENT
ALTER TABLE
REVOKE
CREATE FUNCTION
DROP TRIGGER
psql:/sql/04_known_content_pending.sql:101: NOTICE:  trigger "child_safety_known_content_pending_immutable" for relation "public.child_safety_known_content_pending" does not exist, skipping
CREATE TRIGGER
CREATE FUNCTION
DROP TRIGGER
psql:/sql/04_known_content_pending.sql:124: NOTICE:  trigger "child_safety_known_content_pending_guard" for relation "public.child_safety_known_content_pending" does not exist, skipping
CREATE TRIGGER
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
CREATE FUNCTION
REVOKE
REVOKE
GRANT
COMMIT
### 2026-10-29T20:12:00.692Z exit=0
````

### verify.mjs

````js
// PLATFORM-SWEEP release 1: per-migration verification (READ ONLY, via ro-client.mjs). Assertions only; names, no row values.
//   node verify.mjs 01|02|03|04|all|d066
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const step = process.argv[2];
const API = ["anon", "authenticated", "service_role"];
const T01 = ["child_safety_known_content_evidence", "child_safety_evidence_access_log", "child_safety_known_content_alerts"];
const T04 = ["child_safety_known_content_pending"];
const SVC_ONLY_01 = ["record_known_content_match_v1", "account_child_safety_hold_v1", "known_content_match_status_v1", "mark_known_content_bytes_preserved_v1",
  "claim_known_content_alerts_v1", "finish_known_content_alert_v1", "known_content_alert_states_v1"];
const SVC_ONLY_04 = ["hold_known_content_pending_v1", "list_known_content_pending_v1", "read_known_content_pending_seal_v1", "clear_known_content_pending_v1", "known_content_evidence_store_ready_v1"];
const NO_API_01 = ["export_known_content_evidence_v1", "child_safety_hold_guard_v1"];
const NO_API_04 = ["known_content_pending_guard_v1", "known_content_pending_immutable_v1"];
const VALIDATORS = ["known_content_seal_envelope_valid_v1", "known_content_seal_digest_v1"];
const checks = [];
const ok = (name, pass, detail) => checks.push({ name, pass: !!pass, detail });
const one = (r) => (r.ok ? r.rows : (() => { throw new Error(`${r.label}: ${r.code} ${r.message}`); })());

async function tablesLocked(q, tables) {
  for (const t of tables) {
    const rows = one(await q(`table ${t}`, `SELECT to_regclass('public.'||$1) IS NOT NULL AS ex,
        (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.'||$1)) AS rls,
        has_table_privilege('anon', 'public.'||$1, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS anon_any,
        has_table_privilege('authenticated', 'public.'||$1, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS auth_any,
        has_table_privilege('service_role', 'public.'||$1, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS svc_any`, [t]));
    const r = rows[0];
    ok(`${t}: exists, RLS on, no privilege for anon/authenticated/service_role`, r.ex && r.rls && !r.anon_any && !r.auth_any && !r.svc_any, r);
  }
}
async function execOf(q, fn) {
  const rows = one(await q(`exec ${fn}`, `SELECT p.oid::regprocedure::text sig, has_function_privilege('anon', p.oid, 'EXECUTE') anon,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') auth, has_function_privilege('service_role', p.oid, 'EXECUTE') svc,
      has_function_privilege('public', p.oid, 'EXECUTE') pub
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=$1`, [fn]));
  return rows;
}
async function execRule(q, fns, rule, label) {
  for (const fn of fns) {
    const rows = await execOf(q, fn);
    ok(`${fn}: ${label}`, rows.length === 1 && rule(rows[0]), rows);
  }
}
async function trigger(q, name, table, timing) {
  const rows = one(await q(`trigger ${name}`, `SELECT tgrelid::regclass::text tbl, (tgtype & 2) <> 0 AS before, (tgtype & 8) <> 0 AS on_delete, (tgtype & 16) <> 0 AS on_update, tgenabled
    FROM pg_trigger WHERE tgname=$1 AND NOT tgisinternal`, [name]));
  const r = rows[0];
  ok(`trigger ${name}: BEFORE ${timing} on ${table}, enabled`, rows.length === 1 && r.tbl === table && r.before && (timing === "DELETE" ? r.on_delete : r.on_update) && r.tgenabled === "O", rows);
}

const out = await withReadOnly(async (q) => {
  if (step === "01" || step === "all") {
    const c = one(await q("cs check", `SELECT pg_get_constraintdef(oid) LIKE '%upload_admission%' AS ok FROM pg_constraint WHERE conrelid='public.child_safety_cases'::regclass AND conname='child_safety_cases_subject_type_check'`));
    ok("child_safety_cases_subject_type_check includes upload_admission", c.length === 1 && c[0].ok, c);
    const n = one(await q("cs rows", "SELECT count(*)::int n FROM public.child_safety_cases"));
    ok("child_safety_cases still 2 rows (none rewritten)", n[0].n === 2, n[0]);
    await tablesLocked(q, T01);
    await execRule(q, SVC_ONLY_01, (r) => r.svc && !r.anon && !r.auth && !r.pub, "EXECUTE service_role only");
    await execRule(q, NO_API_01, (r) => !r.svc && !r.anon && !r.auth && !r.pub, "no API role EXECUTE");
    await execRule(q, VALIDATORS, (r) => !r.anon && !r.auth && !r.pub, "not anon/authenticated");
    await trigger(q, "rora_child_safety_hold_guard", "rora", "DELETE");
    const s = one(await q("seal check", `SELECT count(*)::int n FROM pg_constraint WHERE conrelid='public.child_safety_known_content_evidence'::regclass AND contype='c'
      AND pg_get_constraintdef(oid) LIKE '%known_content_seal_envelope_valid_v1%'`));
    ok("evidence seal CHECK calls known_content_seal_envelope_valid_v1", s[0].n >= 1, s[0]);
    const b = one(await q("bucket", `SELECT public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id='child-safety-evidence'`));
    ok("bucket child-safety-evidence private, 67108864, application/octet-stream", b.length === 1 && b[0].public === false && Number(b[0].file_size_limit) === 67108864
      && JSON.stringify(b[0].allowed_mime_types) === JSON.stringify(["application/octet-stream"]), b);
  }
  if (step === "02" || step === "all") {
    for (const t of ["moderation_events", "privilege_audit_log", "verse_moderation_actions"]) {
      const r = one(await q(`hist ${t}`, `SELECT has_table_privilege('anon', 'public.'||$1, 'UPDATE,DELETE,TRUNCATE') a, has_table_privilege('authenticated', 'public.'||$1, 'UPDATE,DELETE,TRUNCATE') u,
        has_table_privilege('service_role', 'public.'||$1, 'UPDATE,DELETE,TRUNCATE') s, has_table_privilege('service_role', 'public.'||$1, 'INSERT') s_ins`, [t]))[0];
      ok(`${t}: append-only for anon/authenticated/service_role (service_role INSERT kept)`, !r.a && !r.u && !r.s && r.s_ins, r);
    }
  }
  if (step === "03" || step === "all") {
    const r = one(await q("hb col", `SELECT (SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='platform_heartbeats' AND column_name='components') dt,
      (SELECT count(*)::int FROM pg_constraint WHERE conrelid='public.platform_heartbeats'::regclass AND conname='platform_heartbeats_components_object') con`))[0];
    ok("platform_heartbeats.components jsonb + object-only CHECK", r.dt === "jsonb" && r.con === 1, r);
  }
  if (step === "04" || step === "all") {
    await tablesLocked(q, step === "all" ? [...T01, ...T04] : T04);
    await execRule(q, SVC_ONLY_04, (r) => r.svc && !r.anon && !r.auth && !r.pub, "EXECUTE service_role only");
    await execRule(q, NO_API_04, (r) => !r.svc && !r.anon && !r.auth && !r.pub, "no API role EXECUTE");
    await execRule(q, ["account_child_safety_hold_v1"], (r) => r.svc && !r.anon && !r.auth && !r.pub, "EXECUTE service_role only (after 04 replaced it)");
    await execRule(q, ["child_safety_hold_guard_v1"], (r) => !r.svc && !r.anon && !r.auth && !r.pub, "no API role EXECUTE (after 04 replaced it)");
    await trigger(q, "child_safety_known_content_pending_immutable", "child_safety_known_content_pending", "UPDATE");
    await trigger(q, "child_safety_known_content_pending_guard", "child_safety_known_content_pending", "DELETE");
    await trigger(q, "rora_child_safety_hold_guard", "rora", "DELETE");
  }
  if (step === "d066") {
    one(await q("role", "SET LOCAL ROLE service_role"));
    const who = one(await q("whoami", "SELECT current_user"));
    ok("running as service_role", who[0].current_user === "service_role", who[0]);
    const h = await q("hold", "SELECT account_child_safety_hold_v1(0) AS v");
    ok("account_child_safety_hold_v1(0) = NULL", h.ok && h.rows[0].v === null, h.ok ? h.rows[0] : h);
    const m = await q("status", "SELECT * FROM known_content_match_status_v1('00000000-0000-0000-0000-000000000000')");
    ok("known_content_match_status_v1(zero uuid).recorded = false", m.ok && m.rows.length === 1 && m.rows[0].recorded === false, m.ok ? m.rows : m);
    const r = await q("ready", "SELECT known_content_evidence_store_ready_v1() AS v");
    ok("known_content_evidence_store_ready_v1() = true", r.ok && r.rows[0].v === true, r.ok ? r.rows[0] : r);
    const l = await q("pending", "SELECT count(*)::int n FROM list_known_content_pending_v1(1)");
    ok("list_known_content_pending_v1(1) count = 0", l.ok && l.rows[0].n === 0, l.ok ? l.rows[0] : l);
    for (const t of [...T01, ...T04]) {
      const x = await q(`deny ${t}`, `SELECT 1 FROM public.${t} LIMIT 1`);
      ok(`SELECT on ${t} as service_role -> 42501`, !x.ok && x.code === "42501", x.ok ? { rows: x.rowCount } : { code: x.code });
    }
  }
  return null;
});
const res = { step, readOnly: out.readOnly, at: out.startedAt, passed: checks.filter((c) => c.pass).length, failed: checks.filter((c) => !c.pass).length, checks };
fs.writeFileSync(new URL(`./verify-${step}-results.json`, import.meta.url), JSON.stringify(res, null, 2) + "\n");
for (const c of checks) console.log(c.pass ? "PASS" : "FAIL", c.name, c.pass ? "" : JSON.stringify(c.detail));
console.log(`== ${step}: ${res.passed} passed, ${res.failed} failed (readOnly ${res.readOnly}, ${res.at})`);
process.exitCode = res.failed ? 1 : 0;
````

### node verify.mjs 01

````text
PASS child_safety_cases_subject_type_check includes upload_admission 
PASS child_safety_cases still 2 rows (none rewritten) 
PASS child_safety_known_content_evidence: exists, RLS on, no privilege for anon/authenticated/service_role 
PASS child_safety_evidence_access_log: exists, RLS on, no privilege for anon/authenticated/service_role 
PASS child_safety_known_content_alerts: exists, RLS on, no privilege for anon/authenticated/service_role 
PASS record_known_content_match_v1: EXECUTE service_role only 
PASS account_child_safety_hold_v1: EXECUTE service_role only 
PASS known_content_match_status_v1: EXECUTE service_role only 
PASS mark_known_content_bytes_preserved_v1: EXECUTE service_role only 
PASS claim_known_content_alerts_v1: EXECUTE service_role only 
PASS finish_known_content_alert_v1: EXECUTE service_role only 
PASS known_content_alert_states_v1: EXECUTE service_role only 
PASS export_known_content_evidence_v1: no API role EXECUTE 
PASS child_safety_hold_guard_v1: no API role EXECUTE 
PASS known_content_seal_envelope_valid_v1: not anon/authenticated 
PASS known_content_seal_digest_v1: not anon/authenticated 
PASS trigger rora_child_safety_hold_guard: BEFORE DELETE on rora, enabled 
PASS evidence seal CHECK calls known_content_seal_envelope_valid_v1 
PASS bucket child-safety-evidence private, 67108864, application/octet-stream 
== 01: 19 passed, 0 failed (readOnly on, Thu Oct 29 2026 13:11:30 GMT-0700 (Pacific Daylight Time))
````

### node verify.mjs 02

````text
PASS moderation_events: append-only for anon/authenticated/service_role (service_role INSERT kept) 
PASS privilege_audit_log: append-only for anon/authenticated/service_role (service_role INSERT kept) 
PASS verse_moderation_actions: append-only for anon/authenticated/service_role (service_role INSERT kept) 
== 02: 3 passed, 0 failed (readOnly on, Thu Oct 29 2026 13:11:43 GMT-0700 (Pacific Daylight Time))
````

### node verify.mjs 03

````text
PASS platform_heartbeats.components jsonb + object-only CHECK 
== 03: 1 passed, 0 failed (readOnly on, Thu Oct 29 2026 13:11:52 GMT-0700 (Pacific Daylight Time))
````

### node verify.mjs 04

````text
PASS child_safety_known_content_pending: exists, RLS on, no privilege for anon/authenticated/service_role 
PASS hold_known_content_pending_v1: EXECUTE service_role only 
PASS list_known_content_pending_v1: EXECUTE service_role only 
PASS read_known_content_pending_seal_v1: EXECUTE service_role only 
PASS clear_known_content_pending_v1: EXECUTE service_role only 
PASS known_content_evidence_store_ready_v1: EXECUTE service_role only 
PASS known_content_pending_guard_v1: no API role EXECUTE 
PASS known_content_pending_immutable_v1: no API role EXECUTE 
PASS account_child_safety_hold_v1: EXECUTE service_role only (after 04 replaced it) 
PASS child_safety_hold_guard_v1: no API role EXECUTE (after 04 replaced it) 
PASS trigger child_safety_known_content_pending_immutable: BEFORE UPDATE on child_safety_known_content_pending, enabled 
PASS trigger child_safety_known_content_pending_guard: BEFORE DELETE on child_safety_known_content_pending, enabled 
PASS trigger rora_child_safety_hold_guard: BEFORE DELETE on rora, enabled 
== 04: 13 passed, 0 failed (readOnly on, Thu Oct 29 2026 13:12:01 GMT-0700 (Pacific Daylight Time))
````

### node verify.mjs all

````text
PASS child_safety_cases_subject_type_check includes upload_admission 
PASS child_safety_cases still 2 rows (none rewritten) 
PASS child_safety_known_content_evidence: exists, RLS on, no privilege for anon/authenticated/service_role 
PASS child_safety_evidence_access_log: exists, RLS on, no privilege for anon/authenticated/service_role 
PASS child_safety_known_content_alerts: exists, RLS on, no privilege for anon/authenticated/service_role 
PASS record_known_content_match_v1: EXECUTE service_role only 
PASS account_child_safety_hold_v1: EXECUTE service_role only 
PASS known_content_match_status_v1: EXECUTE service_role only 
PASS mark_known_content_bytes_preserved_v1: EXECUTE service_role only 
PASS claim_known_content_alerts_v1: EXECUTE service_role only 
PASS finish_known_content_alert_v1: EXECUTE service_role only 
PASS known_content_alert_states_v1: EXECUTE service_role only 
PASS export_known_content_evidence_v1: no API role EXECUTE 
PASS child_safety_hold_guard_v1: no API role EXECUTE 
PASS known_content_seal_envelope_valid_v1: not anon/authenticated 
PASS known_content_seal_digest_v1: not anon/authenticated 
PASS trigger rora_child_safety_hold_guard: BEFORE DELETE on rora, enabled 
PASS evidence seal CHECK calls known_content_seal_envelope_valid_v1 
PASS bucket child-safety-evidence private, 67108864, application/octet-stream 
PASS moderation_events: append-only for anon/authenticated/service_role (service_role INSERT kept) 
PASS privilege_audit_log: append-only for anon/authenticated/service_role (service_role INSERT kept) 
PASS verse_moderation_actions: append-only for anon/authenticated/service_role (service_role INSERT kept) 
PASS platform_heartbeats.components jsonb + object-only CHECK 
PASS child_safety_known_content_evidence: exists, RLS on, no privilege for anon/authenticated/service_role 
PASS child_safety_evidence_access_log: exists, RLS on, no privilege for anon/authenticated/service_role 
PASS child_safety_known_content_alerts: exists, RLS on, no privilege for anon/authenticated/service_role 
PASS child_safety_known_content_pending: exists, RLS on, no privilege for anon/authenticated/service_role 
PASS hold_known_content_pending_v1: EXECUTE service_role only 
PASS list_known_content_pending_v1: EXECUTE service_role only 
PASS read_known_content_pending_seal_v1: EXECUTE service_role only 
PASS clear_known_content_pending_v1: EXECUTE service_role only 
PASS known_content_evidence_store_ready_v1: EXECUTE service_role only 
PASS known_content_pending_guard_v1: no API role EXECUTE 
PASS known_content_pending_immutable_v1: no API role EXECUTE 
PASS account_child_safety_hold_v1: EXECUTE service_role only (after 04 replaced it) 
PASS child_safety_hold_guard_v1: no API role EXECUTE (after 04 replaced it) 
PASS trigger child_safety_known_content_pending_immutable: BEFORE UPDATE on child_safety_known_content_pending, enabled 
PASS trigger child_safety_known_content_pending_guard: BEFORE DELETE on child_safety_known_content_pending, enabled 
PASS trigger rora_child_safety_hold_guard: BEFORE DELETE on rora, enabled 
== all: 39 passed, 0 failed (readOnly on, Thu Oct 29 2026 13:12:09 GMT-0700 (Pacific Daylight Time))
````

### node verify.mjs d066

````text
PASS running as service_role 
PASS account_child_safety_hold_v1(0) = NULL 
PASS known_content_match_status_v1(zero uuid).recorded = false 
PASS known_content_evidence_store_ready_v1() = true 
PASS list_known_content_pending_v1(1) count = 0 
PASS SELECT on child_safety_known_content_evidence as service_role -> 42501 
PASS SELECT on child_safety_evidence_access_log as service_role -> 42501 
PASS SELECT on child_safety_known_content_alerts as service_role -> 42501 
PASS SELECT on child_safety_known_content_pending as service_role -> 42501 
== d066: 9 passed, 0 failed (readOnly on, Thu Oct 29 2026 13:12:21 GMT-0700 (Pacific Daylight Time))
````

## Appendix C: deploy tool diff (rel.mjs 7ac58dbf… → rel-ps1.mjs 687a34b4…)

No secret is in either file: both read the token from the backend `.env` at run time.

### diff -u rel.mjs rel-ps1.mjs

````diff
--- rel.mjs	2026-10-27 23:36:29.328485160 -0700
+++ rel-ps1.mjs	2026-10-29 13:01:56.202545798 -0700
@@ -52,6 +52,12 @@
   const d = await gql('query($p:String!,$e:String!,$s:String!){deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$s){edges{node{id}}}}', { p: P, e: E, s: API });
   return d.deploymentTriggers.edges.length;
 }
+// PLATFORM-SWEEP release 1 (owner O-5, 29 Oct): the API now carries exactly one expected trigger, on the protected prod-pin branch.
+async function onlyProdPinTrigger() {
+  const d = await gql('query($p:String!,$e:String!,$s:String!){deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$s){edges{node{id branch repository}}}}', { p: P, e: E, s: API });
+  const t = d.deploymentTriggers.edges.map((x) => x.node);
+  return t.length === 1 && t[0].branch === 'prod-pin' && t[0].repository === 'iamnaym0ri/rora';
+}
 async function health() {
   const r = await fetch('https://api.rorasocial.com/health', { signal: AbortSignal.timeout(30000) });
   const b = await r.json();
@@ -77,7 +83,7 @@
   }
   else if (cmd === 'deploy') {
     const [S, PRIOR, OLD] = a; must(/^[0-9a-f]{40}$/.test(S) && PRIOR && /^[0-9a-f]{40}$/.test(OLD), 'usage: deploy <sha40> <priorDeploymentId> <priorSha40>');
-    must(await triggers() === 0, 'Automatic API deployment trigger present');
+    must(await onlyProdPinTrigger(), 'API deployment triggers are not exactly the one prod-pin trigger');
     const varsBefore = fingerprint(await variables());
     const before = await services(); const api = before.find((s) => s.id === API);
     must(api.active.some((d) => d.id === PRIOR && d.sha === OLD), 'Prior deployment is not the active one');
````

## Appendix D: deploy

### rel-ps1.mjs sha256, then node rel-ps1.mjs deploy 662e3cf2… c2a5d425-dece-4a08-8ce6-0e93f4e743aa 76f721a6…

````text
687a34b4af54d4b58a0d4ee3730074c5b6d45f158c530471d8d9cae31c92cf0a
{"at":"2026-10-29T20:12:34.558Z","step":"preconditions","source":"662e3cf2f48468b657189c424bf9c95a12ab5f41","prior":{"id":"c2a5d425-dece-4a08-8ce6-0e93f4e743aa","status":"SUCCESS","sha":"76f721a63c5261de555501afd6469f12a494b2bb","repo":"iamnaym0ri/rora","branch":"prod-pin","createdAt":"2026-10-29T19:59:02.329Z","canRollback":true},"varsBefore":"0d5cb899e0c68e0a","health":{"status":"ok","deployedSha":"76f721a63c5261de555501afd6469f12a494b2bb"}}
{"at":"2026-10-29T20:12:36.550Z","step":"triggered","deploymentId":"7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b","source":"662e3cf2f48468b657189c424bf9c95a12ab5f41"}
{"at":"2026-10-29T20:12:36.669Z","step":"status","deployment":{"id":"7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b","status":"INITIALIZING","sha":"662e3cf2f48468b657189c424bf9c95a12ab5f41","repo":"iamnaym0ri/rora","branch":"prod-pin","createdAt":"2026-10-29T20:12:35.599Z","canRollback":false}}
{"at":"2026-10-29T20:12:46.882Z","step":"status","deployment":{"id":"7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b","status":"BUILDING","sha":"662e3cf2f48468b657189c424bf9c95a12ab5f41","repo":"iamnaym0ri/rora","branch":"prod-pin","createdAt":"2026-10-29T20:12:35.599Z","canRollback":false}}
{"at":"2026-10-29T20:16:01.086Z","step":"status","deployment":{"id":"7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b","status":"SUCCESS","sha":"662e3cf2f48468b657189c424bf9c95a12ab5f41","repo":"iamnaym0ri/rora","branch":"prod-pin","createdAt":"2026-10-29T20:12:35.599Z","canRollback":true}}
{"at":"2026-10-29T20:16:01.907Z","step":"PASS","deploymentId":"7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b","deployment":{"id":"7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b","status":"SUCCESS","sha":"662e3cf2f48468b657189c424bf9c95a12ab5f41","repo":"iamnaym0ri/rora","branch":"prod-pin","createdAt":"2026-10-29T20:12:35.599Z","canRollback":true},"health":{"httpStatus":200,"status":"ok","deployedSha":"662e3cf2f48468b657189c424bf9c95a12ab5f41","version":"662e3cf2f484","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{"essential.known_content_recovery":"ok"}},"varsUnchanged":true,"unrelatedUnchanged":true,"automaticApiTriggers":1}
````

## Appendix E: step 6

### step 6 reads

````text
### step 6 reads 2026-10-29T20:21:25Z
$ node p6-db.mjs   (READ ONLY)
row [{"name":"essential.known_content_recovery","started":true,"succeeded":true}]

$ node rel-ps1.mjs logs 7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b "Platform heartbeat armed" "writers are DISABLED" "rror"   (counts + matching lines only)
lines 107 first 2026-10-29T20:15:56.308210608Z last 2026-10-29T20:21:11.752015484Z counts {"Platform heartbeat armed":1,"writers are DISABLED":0,"rror":0}
Platform heartbeat armed | 2026-10-29T20:15:56.484374299Z info Platform heartbeat armed

$ GET https://api.rorasocial.com/health (20:16Z, knownContent + workers)
{
 "status": "ok",
 "deployedSha": "662e3cf2f48468b657189c424bf9c95a12ab5f41",
 "knownContent": {
  "state": "holding",
  "reason": "not_checked",
  "matchers": [
   {
    "provider": "arachnid_shield",
    "enabled": true
   },
   {
    "provider": "photodna",
    "enabled": false,
    "slot": "not_configured"
   }
  ],
  "window": {
   "scans": 0,
   "successRate": null,
   "p50Ms": null,
   "p95Ms": null
  },
  "holds": {
   "not_ready": 0,
   "matcher_error": 0
  },
  "lastSuccessAt": null,
  "lastErrorAt": null,
  "lastErrorReason": null,
  "configuration": {
   "enabledMatchers": 1,
   "evidenceKey": "present",
   "evidenceStore": "unchecked",
   "alertRoute": "present"
  }
 }
}
$ GET /health (20:19Z) workers
ok 662e3cf2f48468b657189c424bf9c95a12ab5f41 essential.known_content_recovery:ok poller:ok essential.legal_expired_records:ok essential.signup_eligibility:ok essential.reviewed_admin_records:ok essential.closed_rights_records:ok essential.audience_snapshots:ok essential.safety_media_holds:ok essential.account_deletion:ok essential.blocked_calls:ok essential.learning_cleanup:ok essential.action_receipts:ok essential.push_retention:ok essential.moderation_media:ok
knownContent.state holding not_checked unchecked
````
