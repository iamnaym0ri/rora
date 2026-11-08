# PLATFORM-SWEEP release 2.2.6 application receipt

Release commit R2.2.6: **`f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9`** on `server/platform-sweep-226-r` (release-source #2198,
revision 2; product `a5dec546` = merge of reviewed server-source `1d81fa09`). Owner-granted direct operator session,
rora-Server, 7–8 November 2026 UTC. Operator checkout: `/home/iamnaym0ri/rora-ps-release22/wt` (fast-forwarded from
`72e9a814` to R, no force). Exact Git archive: `/home/iamnaym0ri/rora-ps-release226/src` (rebuilt from R, 44,451 files,
`docs/parking*` excluded and never opened). Revision 1's R `72e9a814` is superseded and was never applied.

## Final status — COMPLETE, 8 November 2026, 00:02 UTC

**R2.2.6 is live.** Migrations 43, 44 and 45 are applied and verified, and 43's corrected verify printed
`migration_43_verify_passed`. The API and web serve R. L10 points the 2 December notice at r10. Smoke passed and every
smoke action was reversed. `prod-pin` = R, and Railway SKIPPED its pin-triggered build. Nothing was rolled back.

| Component | Active deployment / source | Rollback target |
| --- | --- | --- |
| API | `bb003461-1c4b-4507-8c35-89141bb5d0a9` / `f8b758bf…` (SUCCESS 23:25:30Z) | `e0edeccd-8900-422e-9cb6-0977bb8891ad` / `868614a3…`, canRollback=true re-read after replacement (00:01:47Z) |
| Embed worker, unchanged | `577d7bc1-b4c8-4cbf-b1f7-10e4aa77bcfb` / `9f9cb210…` (`embed-worker` tree = live; not deployed) | `8cba9d56-433e-4431-b69b-ceab29cd781c`, carried |
| Web, all three hosts | `dpl_Bsm1i7YR6HSZgJjpsj6QE7oktNJy` / `f8b758bf…` (READY 23:28:28Z) | `dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU` / `9f9cb210…` |
| Database | migrations 05–45; L10 notice record r10 | SQL rollbacks pinned below (45 → 44 → 43); L10 rollback `bfd6e6bc…` |
| `prod-pin` | `f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9` (from `868614a3`, fast-forward) | — |

Throughout, there was one prod-pin trigger and the API variable HMAC stayed **`9606481ce9f8bc4e`**, unchanged from
P0 through the final read. The unrelated Railway services were unchanged. **No variable was set, changed or printed.
No PhotoDNA or NCMEC variable exists** (by name): both matchers stay OFF.

## P0 (read-only), 7 Nov 23:14–23:19Z

| Check | Result | Evidence |
| --- | --- | --- |
| SSH / fetch | ED25519 listed; `origin/server/platform-sweep-226-r` = R; `origin/prod-pin` = `868614a3`; local branch fast-forwarded `72e9a814` → R | — |
| **CI on exact R** | **10/10 required jobs success**, Legal Artifact Integrity included. Baseline **42423907255**, Secret Scan **42423907233**, Backend Suites **42423907274**. (At 23:14Z Backend Suites was still in progress; re-read green before any write.) | `release-2-2-6-application/p0/ci.json` |
| Railway | API active = `e0edeccd` only, SUCCESS on `868614a3`, branch prod-pin, **canRollback=true**; 1 trigger; HMAC `9606481ce9f8bc4e`; worker `577d7bc1` on `9f9cb210` | `p0/rail-before.json`, `p0/prior.json` |
| Variable names | `PHOTODNA_SUBSCRIPTION_KEY`, `PHOTODNA_ENDPOINT`, `PHOTODNA_RUNTIME_PINS`, `NCMEC_CYBERTIP_USERNAME`, `_PASSWORD`, `_ENVIRONMENT` **all absent** (the full set the backend reads); `RORA_MEDIA_ALERT_EMAIL` present | `p0/envnames.json` |
| Health / G-0 | 200/ok on `868614a3`, 19/19 workers ok; 3 protected paths direct 403 `origin_not_allowed` / Cloudflare 200; version floors null | `p0/health-before.json`, `p0/transport-before.json` |
| Web | `dpl_9bKbUgsG…` READY production on `9f9cb210`, all three hosts | `p0/web-before.json` |
| **Source integrity** | **60/60**. R → `a5dec546` (parents `72e9a814`, `1d81fa09`) → `18b689d1` → `16d75ba3` → `afe55ad9` → `6e479c01`. R is docs-only over `a5dec546`. The product delta over revision 1 is exactly the 43 verify, rollback, pgproof and 3 fixtures. Trees equal server-source `1d81fa09`, client-source and iOS `2578550d` as the proposal states. 3 locks equal live. Portal dist hashes match. 3 Vercel guards false. **357 legal bindings, `activationAllowed=false`**, effective 2026-12-02, the 4 expected pre-activation issues | `p0/source-integrity.json` |
| **Migration / L10 hashes** | 43 `6dbad947…` (verify **`fbeb0777…`**, rollback **`fe5c5d52…`**); 44 `dcd7c7a6…` / `effb65f3…`; 45 `ea0750fe…` / `8c35c5d0…`; L10 `1315ee24…` / `bfd6e6bc…`. Superseded `babab905`/`cba3dd0e` are not the `sql/` files | `p0/source-integrity.json` |
| **Prerequisite catalog** | **39/39** (below) | `p0/catalog.json` |
| Restore point | **`rora-recovery-20261107T042019Z.cms`**, completed 04:20:46Z, **278,125,106 bytes / 524 objects**, local file present, off-site copy verified by download (7 off-site points), no review required. Read 23:18:43Z, before 43; backup untouched | `p0/restore-point.json` |

Prerequisite catalog: REPEATABLE READ READ ONLY, rolled back. Public catalog and 43's `pg_*` reads ran as
`rora_audit_ro`; storage and count reads ran on the operator connection, READ ONLY.
- **43:** no `photodna-runtime` bucket; 0 storage policies (the guard passes).
  - Both `protect_buckets_delete` / `protect_objects_delete` are present, enabled, statement-level BEFORE DELETE → `storage.protect_delete()`. Definitions and source md5 equal the 22:48Z capture; 4 storage triggers unchanged.
  - **SET-role closure of `authenticator` and `supabase_storage_admin` = exactly `anon`, `authenticated`, `authenticator`**. None is BYPASSRLS, and postgres can SET each.
  - PG 17.6; no `allow_delete_query` default; the identity holds SELECT/INSERT/DELETE; `s3_multipart_uploads` present.
- **44:** no `ncmec_*` column; 2 cases, both `not_reported`; no trigger, RLS on, no policy.
- **45:** the withhold tables and `enqueue_media_invalidation_v1()` exist; `cloudflare_notice_intakes` is absent; none of the 7 new functions exists yet.
- **L10:** the record is exactly r9 step L.
- **Deletion:** 2 completed verifications pending (expected 2). No foreign locks.

## Migrations — applied in order, before the API

Each file came unedited from the exact archive: sha256-checked (and its rollback's), framing-checked, run once with
`psql -X -v ON_ERROR_STOP=1 -f` in `postgres:17`, as one transaction with lock timeout 5 s. The connection string
stayed in memory and the logs are redacted.

| Step | COMMIT (UTC) | Result | Verification |
| --- | --- | --- | --- |
| 43 `6dbad947` | 23:21:10 | APPLIED | **10/10**. One bucket `photodna-runtime`: private, 50 MiB limit, no MIME list, no owner, 0 objects. Buckets 4 → 5. Storage policies (0/0), the 4 triggers, API-role grants and RLS unchanged. **D-066 PASS:** `service_role` (READ ONLY) reads the private bucket and lists 0 objects, and the **Storage API list with the backend service key returns 200 / 0 items**. The anon Storage API list sees nothing |
| **43 verify `fbeb0777`** | 23:21:12 (ROLLBACK) | **PASSED** | exit 0, printed exactly **`migration_43_verify_roles: anon,authenticated,authenticator; delete protection: present`** then **`migration_43_verify_passed`**, and rolled itself back |
| 44 `dcd7c7a6` | 23:21:40 | APPLIED | **10/10**. 7 `ncmec_*` columns with exact types and defaults; 5 validated CHECKs. Existing columns, constraints, indexes, RLS (on, 0 policies, 0 triggers) and grants unchanged. The 3 functions are SECURITY DEFINER with `search_path=pg_catalog, public`, EXECUTE for `service_role` only (not PUBLIC/anon/authenticated). Rows unchanged: 2 cases, no state, external status `not_reported`. **D-066 PASS:** `service_role` `SELECT ncmec_* … LIMIT 0` and `list_stale_ncmec_reports_v1` = 0 |
| 45 `ea0750fe` | 23:21:54 | APPLIED | **10/10**. `cloudflare_notice_intakes` has exactly the SQL's 17 columns (names, types, NOT NULL), a PK, 5 named and the column CHECKs, all validated. Unique `one_per_episode (bucket, object_key, withheld_at)`. RLS on, no policy, no trigger. anon/authenticated have no grant; **service_role has SELECT only**. The 4 functions are SECURITY DEFINER and service_role-only, and all 7 new functions are present. Withholds and events, and the existing withhold and known-content constraints, are unchanged. **D-066 PASS (new table):** `service_role` `SELECT count(*)` = 0, no error |

No DROP, row deletion, rewrite or backfill.

**Local verifier corrections.** None of these changed SQL or product code, and none weakened a check. The first
failure of each is kept as evidence.
1. `verify226.mjs 43`'s first run hit 42725 in my own catalog query: it concatenated `"char"` `tgenabled` without a `::text` cast. The READ ONLY transaction rolled back and wrote no receipt. Evidence: `apply/verify-43-initial-local-error.json`.
2. `verify226.mjs 45`'s first run asserted 18 columns, a miscount by me: the SQL defines 17, and live had exactly those 17, in order. The check now derives the full column list (names, types, NOT NULL) from the sha-checked SQL. Evidence: `apply/verify-45-initial-verifier-miscount.json`.
3. `apply226.mjs L10`'s framing regex expected the migrations' spelling of the lock timeout and refused before anything ran. L10 writes `lock_timeout='5s'; statement_timeout='15s'` on one line. Evidence: `apply/apply-L10-initial-framing-refusal.json`.
4. `web-verify226.mjs l10` first looked for "Changes in this version" and a long-form date on the `/legal/upcoming` landing page. The landing page states "take effect on 2026-12-02"; the version and its changes are on the r10 document page. The checks were moved to the right pages. Evidence: `web/l10-verification-initial-check-placement.json`.

## API, web and L10

- **API**, by the guarded `rel.mjs deploy R e0edeccd… 868614a3…`. The guard re-read 10/10 CI and confirmed the single prod-pin trigger, the prior as the active deployment with canRollback=true, and health ok on the prior. It then triggered **`bb003461`** (23:22:35Z), which ran BUILDING → DEPLOYING → **SUCCESS 23:25:30Z** on exactly R. Health was 200/ok with deployedSha = R; variables and unrelated services were unchanged. Evidence: `deploy/api-deploy.jsonl`.
  - G-0 after the deploy: direct 403, Cloudflare 200; direct and Cloudflare health on R; version floors null. Evidence: `deploy/transport-after-api.json`.
  - Known content is `ready`: `arachnid_shield` enabled, **`photodna` enabled=false, state `off`**, evidence store ready, alert route present.
  - Workers at the final read (00:01:48Z): **19 reported, 18 ok**. `essential.account_deletion` is failed with `error_code` **`deletion_review_pending`**: 2 completed deletions await your verification in the portal. This is the expected S-05 state, not a regression. The `drift` scan has a 15-minute interval and first reported after boot. It was ok before the pin.
- **Web:** one production POST from exact R, ref `server/platform-sweep-226-r`, with the existing configuration and guards. **`dpl_Bsm1i7YR6HSZgJjpsj6QE7oktNJy`** READY at 23:28:28Z; Vercel identity shows it is the production target with `gitSource.sha` = R, and `rorasocial.com`, `app.` and `www.` all point to it. Evidence: `web/logs/W1-*.json`, `web/identity-after.json`, `deploy/web-verified.json`.
  - All 6 `/.well-known` files return 200 `application/json` with no redirect and exact source hashes.
  - `/privacy` on all three hosts renders all 6 notices for the current policy, each with its exact catalog sha256: `safety-checks-interim`, `release-2-interim`, `backups-interim`, `provider-gifs-privacy`, **`deletion-interim`** ("Deleting your account", the correction replacing manual processing) and **`cloudflare-edge-check`** ("Cloudflare's check of public images"). Evidence: `web/verification.json`, screenshots in `web/`.
- **L10 (SENSITIVE legal)**, sha256-checked (`1315ee24…`, rollback `bfd6e6bc…`) and applied unedited after the web: **COMMIT 23:29:34Z**. It inserted the two r10 documents and repointed the record. The record now reads **`terms:2026-11-07.r10:061447ce159b0e4f` / `privacy:2026-11-07.r10:d9d31006a4682a3d`**, `/legal/upcoming`, 31 days, with the same `published_at` 2026-10-31 15:47:40Z and `notified_at` 15:49:18Z (the notice was not restarted), effective 2026-12-02. Both r9 documents are kept. Evidence: `apply/apply-L10.*`, `apply/verify-L10-db.json`.
  - `GET /rora/main/legal/catalog` `upcoming` = the r10 pair, with the same dates.
  - `/legal/upcoming` says "take effect on 2026-12-02".
  - The r10 privacy page shows "Version 2026-11-07.r10. Not in effect." and "Changes in this version", and its 3 notices (`backups-interim`, `provider-gifs-privacy`, `cloudflare-edge-check`) match. The r10 terms page shows its version, and `provider-gifs-terms` matches.
  - Nothing was activated (`activationAllowed=false`), and no user was emailed. Evidence: `web/l10-verification.json`.

## Smoke — passed, reversed, ledgered

Owner-controlled fixtures only: 50, plus 28 for the read-only call history on its owner thread 2 as the proposal
names, and 28 and 30 for refusal reads. Unauthenticated requests. Generated media only. All sessions came fresh from
R2.2.6's `e2eSession.mjs` (sha256 = R's blob): **7 minted / 7 dropped / 0 drop failures, 0 errors**. Every line is in
`social-ledger.md` (section "Release 2.2.6 operator smoke") and `smoke/ledger.jsonl`.

| Smoke | Result |
| --- | --- |
| Incoming call state and history (no real call) | First a count-only read: 0 live ringing v2 calls, so the reads could not transition a call. `GET /calls/incoming` returned 200 `{available:true, calls:[]}` for 50 and for 28; unauthenticated got 401. Thread 2's history: 200, available, 8 rows. Call tables unchanged (13 sessions, 39 events). **PASS** |
| Image upload: Arachnid, delivery | Account 50 posted one generated 96×96 PNG to its own Verse 293 / room 164 / channel 225. Stage 201 `stored`; message `be71ac5f-7e48-47af-823b-a42e287d8485`. Admission went `checking` → **`released`** in about 6 s, visible. The known-content clearance for its sha256 is **`v1:arachnid_shield`**, with no PhotoDNA. Delivery: 50 got 200, a 96×96 image; 28, 30 and anonymous got 404, matching the runtime matrix. **Reversed:** the delete returned 200; the media now answers 404, and 0 message rows and 0 stored objects remain. **PASS** |
| PhotoDNA / NCMEC | `/health` known content shows photodna `off`. No `PHOTODNA_*` / `NCMEC_*` variable exists. **PASS** |
| Cloudflare CSAM notice (root) | **You opened it as root** (23:58Z). The screen loaded and asked for the URL path from Cloudflare's match email, its first field. The password/TOTP step-up comes at confirmation, which was correctly never reached. **Not submitted**; the intake count stayed 0. Evidence: `smoke/owner-portal.json` |
| Deletion | `account_deletion` = `deletion_review_pending`, with 2 completed items pending verification (expected). Verifying them is your decision. Hiding a held account is carried as fixture proof, since the proposal names no live fixture; no account was put on hold. You didn't report on the portal's Deletion requests screen |
| G-0, version, web, legal | Final transport (23:32Z): direct 403 / Cloudflare 200 on all 3 paths; health on R; version floors null. Web and L10 as above; 357 bindings. **PASS** |
| Polling cadence | **Not measured.** Neither source this session can read carries call-poll request lines. The deployment logs had 0 matches in 6.3 minutes, and even this smoke's own call requests at 23:30:41–43Z are absent. Railway's HTTP log for the deployment held a single `/health` row. Counts only were read; no IP or user agent. This is left to the post-install check with the phones. Evidence: `smoke/poll-cadence-after-deploy.json`, `smoke/http-cadence-after-deploy.json` |

The served portal bundle hash was not read directly. The portal's path is the `PRIV_PORTAL_TOKEN` Railway variable,
whose value is not read. The API was built from exact R, whose `priv-portal-dist` sha256 values matched in source
integrity, and you saw the new screen live.

## Switch-on runbooks (step 6)

Confirmed: `release-proposal-2-2-6.md` section 7 holds both the **PhotoDNA** runbook (upload the bundle → pins →
three variables → `ready` self-check → publish the staged notice) and the **NCMEC CyberTipline** runbook (test
credentials and XSD first → PS-LEGAL-WEB-114 notice → production). **Neither was run.** Nothing was uploaded to
`photodna-runtime`.

## prod-pin (step 7)

The gates in `tools/pin226.sh` all passed: P0, every migration and its verification, the API, web and L10 proofs,
smoke, your portal confirmation, and SSH. Then the fetch: prod-pin `868614a3`, branch = R. The grant's check printed
**`fast-forward ok`** before the one non-forced push, `868614a3c..f8b758bfb → prod-pin` (between 23:58:38Z and the triggered job's creation at 23:58:51Z). **`git ls-remote`:
`refs/heads/prod-pin` = `f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9`.** Evidence: `deploy/prod-pin-push.txt`.

Railway's pin-triggered job **`5f773c46-ab15-41ab-970d-785f432f0d93`** entered BUILDING at 23:58:51Z and was left
untouched; it was **SKIPPED** by **00:01:33Z**. The final read at 00:01:46Z confirms **`bb003461` is still the only active
API**, on R, with 1 trigger, HMAC unchanged and unrelated services unchanged since P0. Evidence:
`deploy/pin-trigger-observations.jsonl`, `deploy/rail-final.json`, `deploy/deployments-final.json`,
`deploy/health-final.json`.

## Rollback guidance (none run)

This follows proposal section 8, with this release's IDs:
1. Stop further release actions.
2. **L10** first: `legal-r10-notice.rollback.sql` (`bfd6e6bc…`), which points the record back at r9 with the same events.
3. **Web:** promote `dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU`.
4. **API:** guarded rollback to `e0edeccd-8900-422e-9cb6-0977bb8891ad` (`868614a3`, canRollback=true). The old API doesn't use 43–45, so the migrations can stay.
5. SQL, only if the schema must be reverted, in the order 45 → 44 → 43:
   - 45 (`8c35c5d0…`) drops its 4 functions, and drops the table only if it is empty (it is now);
   - 44 (`effb65f3…`) drops its 3 functions and keeps the columns and states;
   - 43 (`fe5c5d52…`) removes the bucket only while it holds no object and no unfinished upload, through the trigger's own opt-in.
6. Reconcile prod-pin under you.

Never use `446995f5`, `79b56524` or `4d2327da`.

## History

**Session 1: revision 1, R `72e9a814`, 7 Nov 21:51–22:03Z. STOPPED IN P0; nothing applied.**
- Railway answered Not Authorized: the CLI token had expired at 12:48:04Z.
- Migration 43's verify `babab905` and rollback `cba3dd0e` were refused by live storage's delete-protection triggers. A disposable postgres:17 replica proved it, so 43 was not applied.
- Fix: PS-SAFE-DB-116 and PS-SEC-DB-763 (`1526317c`, `1d81fa09`), then revision 2.
- Its stop receipt, tools and P0 evidence are kept unchanged in `release-2-2-6-application/history-session1/`. Nothing from its P0 was carried over.

**Session 2, 23:14Z: Railway Not Authorized at the first `rail` read.** Your 22:10:28Z login had given a one-hour CLI
access token, which expired at 23:10:28Z. The stored refresh token was not used. No write occurred. Read-only P0 work
went on: export rebuild, source integrity and the catalog. You refreshed the login at 23:16:58Z (new token valid to
00:16:58Z), and everything from `rail` onward ran on that login. Evidence: `p0/preflight-auth-stop.json`,
`p0/railway-login-session2.json`.

## Tools

The redacted psql logs (`apply/*.log`) and the web deployment records (`web/logs/`) are gitignored. As in 2.2.5, they stay in the operator checkout, and their results are in the published `apply/apply-*.json` (including 43 verify's two notices) and `web/identity-after.json`. The publication secret scan (`publication-secret-scan.json`) covered all of them: 0 findings.

All 36 + 11 published 2.2.5 tool hashes were re-verified before reuse. `rel.mjs` `83ab9619…` and `ciGate.mjs`
`91201d7b…` are unchanged. Retargets and new tools, with their sha256, are in `release-2-2-6-application/tool-hashes.json`.

## Not performed / not touched

- No variable, secret or Railway/Vercel setting was set, changed or printed. Railway values were read in memory only for the guard's HMAC.
- No PhotoDNA/NCMEC setting; no upload to the PhotoDNA bucket.
- No product code edit. No push to `main`.
- No dashboard Deploy. The embed worker was not deployed.
- No legal activation.
- No Cloudflare notice or report submitted.
- No real call; no user email.
- Backup and the re-check untouched.
- No store build or phone action.
- No social action beyond the ledgered, reversed smoke.
- No relay checkout or service touched, and no relay board tool used. `~/projects/rora` was only read, for `backend-logic/.env`.
- The two pre-existing untracked helpers under `release-2-2-5-deletion/` were preserved and not published.

Next, per the grant's part B: confirm the backend-live gate, have both phones install R2.2.6, then run your phone
checklist. Verifying the 2 review-pending deletions in the portal clears `essential.account_deletion`.
