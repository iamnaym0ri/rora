# PLATFORM-SWEEP release 2.2 (and 2.2.1): application receipt (owner grant, 1 Nov 2026)

- **Release commit R2.2:** `1a3d4bd4c4ca8a4c861b725ea3de61cbe27c542a` on `server/platform-sweep-22-r` (release-source #1681; product `768e7c85`), following `release-proposal-2-2.md` at R2.2, in its order.
- **Release commit R2.2.1 (live now):** `e298456f4e6fdee3d46066e6f6bc922e0e666d42` = R2.2 + two fix commits (`302903ad`, `e298456f`), made in this session **on the owner's explicit authorization** after the R2.2 smoke found two defects (§9). The owner's words: no rollback; "do the code change and try to include it into the whole work of this grant then after record what u did, the coordinator can check if it alright". **R2.2.1 has not been reviewed by the coordinator or the iMac agent yet; that review is the next step (§12).**
- **Where:** the owner-granted direct session on rora-Server, in its own clone (`~/rora-ps-release22/wt`) and a git archive of R2.2 (`~/rora-ps-release22/src`, 40,058 files = the tree). The shared checkout `~/projects/rora-main-b4` was not switched, edited or committed in. In `~/projects/rora` only `backend-logic/.env` was touched (§7, the grant's removal); it was read for credentials as in 2.1.
- **Times:** all UTC, 17:57Z–20:25Z on 1 Nov.
- **Evidence:** `evidence/release-2-2-application/` (tools with their diffs against the reused originals and `tools-sha256.txt`, logs, catalog results, web screenshots, the smoke ledger).

## Result

| Unit | Result | Rollback target |
|---|---|---|
| **API** | **`e5fde932-bf87-413e-b88e-4d4589892014`**, SUCCESS on **R2.2.1**; `/health` ok on R2.2.1; G-0 holds. (R2.2 ran as `f2b5aab7-3161-429f-ba55-8fb2b23b29e3` from 18:19Z to 19:59Z.) | Railway rollback to **`f2b5aab7`** (R2.2) with `tools/rollback-api221.mjs`; then **`98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0`** (R2.1, the P0 deployment) with `tools/rollback-api22.mjs`. Never `446995f5`, `79b56524` or `4d2327da` |
| **Embed worker** | **`8cba9d56-433e-4431-b69b-ceab29cd781c`**, SUCCESS on **R2.2.1**; worker `/health` ok. (R2.2 ran as `00334ee5-02fc-451b-9fb6-76ec2b641ab6` from 18:27Z to 20:03Z.) | Railway rollback to **`00334ee5`** (R2.2), then **`99362cd7-9281-40fe-a4cf-8f6bd88d55db`** (R2.1) |
| **Web** | **`dpl_3NQNSjGc6T4wBfoS8GbD7g2G4h3g`** (R2.2) on rorasocial.com, app. and www.; `backups-interim` live with hash `4d97ea25…` on both hosts. `rora-frontend` is unchanged in R2.2.1, so the web was not redeployed | promote **`dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ`**, only after stopping the off-site copy (§6) |
| **Migrations 22, 23, 24, 25** | **all applied and verified** (97/97, 72/72, 271/271, 62/62), each with its D-066 runtime read; 24 returned the complete, empty withhold list with mode off; deletion manifest 6/6 (128 entries / 136 columns) | the sha-checked rollbacks, in reverse order, after the API is rolled back; **24 now refuses** because the switch has been used (the off path is the switch) |
| **Off-site backup (036)** | **`offhost.state = copied`, verified by download**; off-site restore point **`offhost:offsite-backups/rora-recovery-20261101T184951Z.cms`**; owner: 7-day lifecycle set, 7-day bucket lock set; the R2 names removed from rora-Server's `.env` | remove `offhost` from `config.json` (the pre-change copy is beside it) and rerun `install-recovery.sh`; objects expire by the lifecycle |
| **Re-check switch** | **ON** (20:05:47Z, decision (a)): the first full pass started 20:06:23Z (cycle 1, 517 objects inventoried); 0 withholds, 0 events at 20:09Z | `SELECT public.set_media_recheck_mode_v1('off', '<reason>');` |
| **Smoke** | R2.2: S1, S3, S5–S10 pass; **S2 (job status) and S4 (receipt lookup) failed** → fixed in R2.2.1 → **re-smoke S2, S4, S5, S6, S10 all pass** | — |
| **`prod-pin`** | **`e298456f` (R2.2.1)** at 20:09:32Z, on the owner's word in this session; its trigger build `f8361b53` ended **SKIPPED** (the commit was already live); `e5fde932` stays the only active API deployment | move back to `1a3d4bd4` (R2.2) or `78a8a608` (R2.1) with whichever rollback is used |
| Restore points | P0: `rora-recovery-20261101T041548Z.cms` (local). New: `rora-recovery-20261101T184951Z.cms` (local **and** off-site) | — |

## 1. P0 (17:57–18:05Z, read-only): MATCH

| Check | Result |
|---|---|
| **CI** (`rel.mjs ci R2.2`, R2.2's `ciGate.mjs` `91201d7b…`, ok=true) | Rora Baseline Checks **41279893656**, Secret Scan **41279893659**, Rora Backend Suites **41279893643**: every required job success, **including the new Embed Worker Proofs**. The grant asks for **every** job: the 3 runs on R2.2 (push, attempt 1) hold 11 jobs; the 10 that ran are success; `Public Schema Exposure Gate` is **skipped by its own `if:`** (`github.event_name == 'pull_request' \|\| github.ref_name == 'main'`, because it reads the live catalog through a repository secret). R2.1's gated run 41253680890 skipped it the same way. No job failed |
| `/health` | 200 ok, `deployedSha` R2.1 `78a8a608…`, 18/18 workers ok; knownContent `ready`, holds 0/0 |
| API active deployment | **`98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0`**: SUCCESS, R2.1, prod-pin, canRollback; the only active one and the latest. **The deploy's prior and the API rollback target** |
| Triggers | exactly 1 (`prod-pin`, `iamnaym0ri/rora`); `origin/prod-pin` = `78a8a608` |
| Variables fingerprint | `9606481ce9f8bc4e` (= R2.1's) |
| `envnames` | all 13 present: the L1 five, `RORA_ERROR_TRACKER_DSN`, `RORA_ORIGIN_LOCK_SECRET`, the six `APPLE_*` (names only) |
| Embed worker | active **`99362cd7-9281-40fe-a4cf-8f6bd88d55db`** on R2.1 (SLEEPING, canRollback), **0 triggers**, worker variables `0e38658832554144`, worker `/health` ok |
| R2.2 | branch head = R2.2; R2.2^ = `768e7c85`; `git diff --name-only 768e7c85 R2.2` = the 3 docs files under `server/` |
| §1.3 trees | all equal: backend-logic `99902e07`, shared `21fe633b`, embed-worker `0fad2e61`, .github `20330c7f`, infra `f4f81a22` = `4f170af9`; rora-frontend `f3b7ce06` = `9b6e919c`; ios `50736967` = `35b27392` = R2.1; scripts, portal, priv-portal-dist, landing, waitlist, android = R2.1. Files vs R2.1: 60 / 2 / 3 / 1 / 2 / 46. Locks `c71cf5a5…` and `2105a67b…` unchanged. `git.deploymentEnabled: false` on all three sites |
| Legal | `checkLegalRelease` = the 4 inherited issues; `assertLegalArtifactIntegrity({verifySources: true})` PASS with **349** source bindings; `activationAllowed=false`; effectiveDate 2026-12-02 |
| Hashes | `rel.mjs` `83ab9619…`. Forward / rollback: 22 `1cba01a1…` / `82564c22…`, 23 `50ac3c42…` / `5237e52d…`, 24 `a9611a72…` / `cba9a671…`, 25 `a36b728d…` / `4d1adc26…`: all MATCH. **PS-SEC-DB-063** rollbacks 01 `9a59dfe7…`, 04 `e03f68c8…`, 06 `23109a1d…`, 11 `0d40852b…`, 12 `0b519d5c…`, 13 `99432442…`: all MATCH, none run. Since R2.1 the SQL directory changed in exactly these 14 files. `rel-worker.mjs` `10ce2566…` |
| Web | production **`dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ`** READY on rorasocial.com, app. and www. (source `85b10e22`): **the web rollback target**. The Vercel CLI session had expired at 07:54Z; `vercel whoami` from the cached CLI 62.1.0 renewed it through its own refresh token before this read (no project or variable touched) |
| Prerequisite reads | `rora_audit_ro`, READ ONLY, PG 17.6 (`p0/prereq.json`, `p0/prereq-b.json`, every query recorded): **every §3.1 item PASS for 22, 23, 24 and 25**. Two extra reads of the files' own guards were re-asked through `pg_catalog` because the audit role cannot see them otherwise (42501 on schema `storage`; `information_schema` hides columns it holds no privilege on): all present. Default privileges in `public` for objects `postgres` creates grant only to `postgres` (tables, sequences, functions; no PUBLIC EXECUTE), so the files' own GRANTs are the whole grant set |
| Apply identity | `DATABASE_URL` connects as `postgres` (not superuser), owner of `verse_chat_messages` and `channel_hub_send_receipts` |
| Restore point | data host **`rora-recovery-20261101T041548Z.cms`**: succeeded 04:16:16Z, 262,228,241 bytes, 517 objects, `same_host`, review clean; 7 points; timer enabled. (The data host is reached over the tailnet, `100.115.119.16`; its public SSH does not answer) |

## 2. Migrations 22–25 (owner-approved), in order, each verified before the next

`tools/apply22.sh <n> <sha>` (release 2 `tools/apply.sh` pattern): sha-check against R2.2's export, then `psql -X -v ON_ERROR_STOP=1 -f <file>` (postgres:17 client) **exactly as written**, inside each file's own `BEGIN ISOLATION LEVEL READ COMMITTED; SET LOCAL lock_timeout = '5s'; … COMMIT`. No lock wait occurred.

Verification: `tools/verify-mig22.mjs` (release 2 `verify-mig.mjs` retargeted to R2.2, with the proposal's §3.3 checks for 22–25; diff in the evidence). It derives the expected catalog from the file itself (tables, RLS, indexes, triggers, functions, columns and every GRANT/REVOKE as `has_*_privilege`), then the extra checks and the D-066 reads, all in one REPEATABLE READ READ ONLY transaction that is rolled back. Every file parsed with 0 unparsed statements, and an `--expect-absent` run before the applies found every new object absent (12/12, 8/8, 16/16, 6/6).

| # | Applied (UTC) | psql | Verify | D-066 runtime read |
|---|---|---|---|---|
| **22** `verse_chat_operations` | 18:08:58.9–18:09:02.8 | exit 0 | **97/97** (62 grant checks): both tables, RLS on; `service_role` holds exactly SELECT, DELETE; anon/authenticated nothing; the 3 columns `uuid`/`text`/`uuid`, nullable, no default; `a_verse_chat_operation_guard` BEFORE INSERT ROW and `record_verse_chat_operation` AFTER INSERT ROW, enabled; the 3 functions SECURITY DEFINER with pinned `search_path`; `cancel_verse_chat_operation_v1` EXECUTE = {postgres, service_role}; 0 message rows with an operation value | as `service_role`: both tables count 0; `SET LOCAL ROLE anon` / `authenticated` → **42501** |
| **23** `media_prescreen` | 18:10:39.4–18:10:42.6 | exit 0 | **72/72** (49 grant checks): RLS on; PUBLIC/anon/authenticated revoked; `service_role` exactly SELECT, DELETE; `rora_media_worker` no table privilege; surface CHECK = `message_stage`, `channel_hub` only (refuses `showcase_work`); `enqueue_…` EXECUTE {postgres, service_role}; `claim_…`/`finish_…` {postgres, rora_media_worker, service_role}; all SECURITY DEFINER, `search_path` pinned | as `service_role`: `media_prescreen_jobs` count 0; anon/authenticated 42501. **The worker role:** this session's `postgres` cannot `SET ROLE rora_media_worker` (membership without SET; release 2 met the same for migration 20), so as in release 2 its EXECUTE is proven in the catalog and the call ran as `service_role` in a rolled-back read-write transaction (`claim_media_prescreen_v1` refuses READ ONLY): asked 1 row, **got 0**, jobs 0 → 0. **The worker's own identity was then proven live:** it claimed and finished prescreen jobs 1 and 2 (§8, §10) |
| **24** `media_recheck` | 18:11:41.0–18:11:46.7 | exit 0 | **271/271** (213 grant checks): the 5 tables, RLS on, **no privilege for anon, authenticated, service_role or rora_media_worker on any**; control = one row, mode **off**, cycle 0, batch 4, 7 days; log, items, withholds, events 0 rows; the 5 API functions EXECUTE {postgres, service_role}; `set_media_recheck_mode_v1` and `release_media_withhold_v1` EXECUTE {postgres} only (no API role); `media_object_withhold_events_append_only` BEFORE UPDATE OR DELETE ROW, enabled | as `service_role`: **`media_object_withholds_v1()` = `{contract: "media-withholds-v1", complete: true, count: 0, items: []}`** (exactly 4 keys); `media_recheck_status_v1()` mode off, cycle 0, inventory 0; anon/authenticated → 42501. `media_recheck_tick_v1()` (row lock, refused READ ONLY) as `service_role` in a rolled-back read-write transaction: **`{mode: "off"}`**, and the control row, items, log, withholds and events were identical before and after the call |
| **25** `hub_receipt_tombstones` | 18:13:15.7–18:13:18.9 | exit 0 | **62/62** (44 grant checks): RLS on; `service_role` exactly SELECT; anon/authenticated nothing; `channel_hub_send_receipt_tombstone` BEFORE DELETE ROW and `…_guard` BEFORE INSERT ROW, enabled; the 3 functions EXECUTE {postgres} only | as `service_role`: tombstones count 0; anon/authenticated → 42501 |

- **After 25, the live deletion-manifest proof** (`tests/accountDeletionManifest.pgproof.mjs` from R2.2's export, `RORA_PROOF_DATABASE_URL` = the backend `DATABASE_URL`, catalog only): **6/6**, manifest **128 entries / 136 columns** (2.1: 124 / 132; the four new PURGE tables).
- **API logs** (R2.1 `98264d5f`, 18:08:58Z → 18:14:10Z, running on the new schema): 91 lines, all info, **0 ERROR, 0 WARN**, 0 hits for `verse_chat`, `RMS1`, `R4A04`, `operation`, `prescreen`, `recheck`, `withhold`, `tombstone`, `42501`, `42703`, `42883`, `PGRST`, `trigger`. `/health` stayed ok, 18/18.
- **Tool defect, fixed before it counted:** the first post-22 run reported 96/97; the one FAIL was the verifier (an `array_agg` over a `name` column reached node-pg as a string), not the catalog, whose value was exactly `{postgres,service_role}`. The cast was fixed and 22 re-verified 97/97; 23–25 ran with the fixed tool.
- **Observation (22, no action):** the file's comment says `a_verse_chat_operation_guard` "sorts before every existing BEFORE INSERT trigger". Live, the BEFORE INSERT row triggers fire in the order `a_media_admission`, `a_thread_commit_order`, **`a_verse_chat_operation_guard`**, `guard_account_content_write`, `media_reference_fence`, `risk_block_contact`: the guard is third. A guard refusal still aborts the whole insert in the same statement, so nothing partial is written; recorded for the source owner.

## 3. API deploy (R2.2)

`tools/rel.sh deploy 1a3d4bd4… 98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0 78a8a608…` (hash-checks `rel.mjs` `83ab9619…` and R2.2's `ciGate.mjs` `91201d7b…`).

| Time (UTC) | Step |
|---|---|
| 18:14:36 | CI gate ok (the three runs above) |
| 18:14:37 | Preconditions: one prod-pin trigger; prior `98264d5f` = active, canRollback; `/health` ok on `78a8a608`; `varsBefore` `9606481c` |
| 18:14:38 | `serviceInstanceDeployV2` started **`f2b5aab7-3161-429f-ba55-8fb2b23b29e3`** |
| 18:19:25 | SUCCESS on R2.2 |
| 18:19:26 | **PASS**: `/health` 200 ok with `deployedSha` R2.2; variables unchanged; unrelated services unchanged; 1 trigger |

After: `f2b5aab7` the only active API deployment; knownContent `ready`, holds 0/0; workers 18/18 at 18:20Z with **`essential.media_recheck` present and ok (OFF)**, then **19/19 at 18:52Z** once `drift` registered on its first 15-minute tick. **G-0 (18:22:22Z):** direct to the Railway edge (69.46.46.98, the CNAME target `necap9ra.up.railway.app`) `/rora/main/legal/catalog`, `/auth/signup/mode`, `/auth/providers` all **403 `origin_not_allowed`**; through Cloudflare all **200** (`cf-ray` present); `/health` direct 200 on R2.2. API logs on `f2b5aab7` (18:19:15–18:22:26Z): 103 lines, all info, **0 ERROR, 0 WARN**. No stop rule fired.

## 4. Embed worker deploy (R2.2)

`~/rora-ps-release2/tools/rel-worker.mjs deploy 1a3d4bd4… 99362cd7-9281-40fe-a4cf-8f6bd88d55db 78a8a608…` (release 2's tool, unchanged, sha256 `10ce2566…`). It imports release 2's `ciGate.mjs` (`547d0ad2…`), whose required list is a subset of R2.2's (no Embed Worker Proofs); R2.2's full gate, with that job, was green at P0 and again inside the API deploy at 18:14:36Z, so the worker went out behind the full gate.

| Time (UTC) | Step |
|---|---|
| 18:22:43 | CI ok |
| 18:22:46 | Preconditions: the worker has no trigger; prior `99362cd7` (SLEEPING, canRollback); worker `/health` ok; worker variables `0e386588` |
| 18:22:47 | Started **`00334ee5-02fc-451b-9fb6-76ec2b641ab6`** |
| 18:27:13 | SUCCESS on R2.2 |
| 18:27:14 | **PASS**: worker `/health` ok; worker variables unchanged; unrelated services (the API included) unchanged; 0 worker triggers |

## 5. Web deploy (before any off-site copy)

`web/w1-deploy.mjs` = round 3's `w1-deploy.mjs` (`953375b0…`) with only the header, log path, source/ref (R2.2, `server/platform-sweep-22-r`) and rollback (`dpl_BbpJ62…`) changed (diff in the evidence; sha256 `e333373b…`). Guard: production = `dpl_BbpJ62…`, team, root `rora-frontend`, repo 1120928789. One `POST /v13/deployments` (production, `gitSource` R2.2) at 18:44:12Z → **`dpl_3NQNSjGc6T4wBfoS8GbD7g2G4h3g`** READY 18:46:09Z, aliased to rorasocial.com, app. and www.; `gitSource.sha` = R2.2.

**Check (`web/v-check22.mjs`, headless Chromium, an ordinary visitor on both hosts):**

| | rorasocial.com | app.rorasocial.com |
|---|---|---|
| `/privacy` `backups-interim` ("Recovery copies kept away from our database server", 3 paragraphs) | **sha256 `4d97ea259db0726831fdd96ddece48db0707c50a2e4d60a6996dd02d4d4d80f7` = catalog** | **same** |
| `/privacy` `safety-checks-interim` | `254dba5b…` = catalog | same |
| served HTML (static copy) | carries both ids | carries both |
| `/legal/upcoming` v2 privacy reader | carries `backups-interim`, hash = catalog | same |

Before the deploy the same check showed `backups-interim` absent and `safety-checks-interim` matching, on both hosts.

- **Audit mismatch (proposal wording vs code):** §3.6 says the v2 reader carries `backups-interim` "after its Overview". The v2 privacy document (`privacy:2026-10-31.r9:9540fa379d3d13ba`) has 20 sections `p1…p20` and **no `overview` section**, so `UpcomingPolicy.jsx` (`overview < 0 ? 0 : overview + 1`) places the notice **first**, before `p1`. The notice is present with the right hash at the top of the v2 reader, so the check passed on substance. R2.2's unit test (`sections[overview + 1]`) cannot tell the two cases apart (`-1 + 1 = 0`). On `/privacy` (v1, which has `overview`) the notice follows Overview, after `safety-checks-interim` and `release-2-interim`.
- **Tool note:** the first draft of the check hashed each section's "Section NN / NN" eyebrow with its paragraphs; it was fixed to read `.legal-prose p` and validated against the live `safety-checks-interim` (254dba5b) before the deploy.

## 6. PS-OPS-INFRA-036: the off-site copy (owner-gated, after §5)

| Step | Result |
|---|---|
| Owner inputs | The owner replaced the old pair in rora-Server's backend-logic `.env` with a new bucket-scoped R2 token at 17:47:52Z (`ACCESS_KEY_ID` 32 hex, `SECRET_ACCESS_KEY` 64 hex) and added `S3_ENDPOINT` (exactly `https://<32 hex>.r2.cloudflarestorage.com`). Checked by name, length and shape only. The hidden-input script prepared for it was not needed and was deleted unused |
| Owner decisions (answered between 18:25Z and 18:27Z) | **lifecycle: 7-day delete is set** on `offsite-backups`; **bucket lock: 7-day lock set**; remove all three names from the `.env` |
| rclone | data host (`vps-b16b28cb`, Ubuntu 26.04.1, over the tailnet): `apt-get install rclone` → **1.60.1+dfsg-4ubuntu3.2** (`rclone v1.60.1-DEV`), from the distribution |
| `rclone.conf` | `/etc/rora-recovery/rclone.conf`, root:root, **mode 600**, 7 lines: `[offhost]` with `type = s3`, `provider = Cloudflare`, `access_key_id`, `secret_access_key`, `endpoint`, `no_check_bucket = true`. Written by `tools/offhost-conf.sh`: values went from the `.env` into node and over SSH stdin only (never argv, terminal or log) |
| Credential scope (read-only) | `lsf offhost:offsite-backups` exit 0, 0 objects; listing all buckets → AccessDenied; another bucket name → refused: consistent with a token scoped to the one bucket |
| `config.json` | rollback copy `config.json.pre-offhost-20261101` (root, 600); added `"offhost": {"rcloneRemote": "offhost:offsite-backups", "rcloneConfig": "/etc/rora-recovery/rclone.conf", "verify": "download"}`; 12 → 13 keys, every other key byte-identical. (A first attempt failed on shell quoting before any write; the file was unchanged by it) |
| `install-recovery.sh` | from an exact copy of R2.2's `infra/vps` (hashes equal the export): installed `recovery-backup.py` **`e09982b4…`** (was **`6c393807…`**, the 14 Sep version with **no off-host support**; the diff is purely the additive off-host code and its review hooks); unit and timer unchanged (`cb98735e…`, `1565f908…`); timer still enabled |
| **The run** | `systemctl start rora-recovery.service` 18:49:27Z → exit 18:50:35Z, `Result=success`. New point **`rora-recovery-20261101T184951Z.cms`** (succeeded 18:50:15Z, 47.3 s, 262,188,557 bytes, 517 objects). **`offhost.state = "copied"`, `verified = "download"`** (copied back and hash-compared), `copiedAt` 18:50:35.5Z; **review: not required, no reasons**; 7 local points |
| R2 side (read-only) | `offsite-backups` holds exactly 1 object, `rora-recovery-20261101T184951Z.cms`, 262,188,557 bytes = the local point |
| **Off-site restore point** | **`offhost:offsite-backups/rora-recovery-20261101T184951Z.cms`** (18:49:51Z) |
| Note | `survivesHostLoss: false` in `status.json` describes the **local** destination (`same_host`); the off-site copy is reported under `offhost`. The restore proof (runbook §4, the owner's key) is a separate step, not in this grant; `keyRecoveryTested` was not changed |

## 7. rora-Server `.env` (the 048 direction)

`~/projects/rora/backend-logic/.env`, 18:51:14Z (names only; values never printed; no copy of the removed values kept):

```
-ACCESS_KEY_ID=<removed>      (line 95)
-SECRET_ACCESS_KEY=<removed>  (line 96)
-S3_ENDPOINT=<removed>        (line 97)
```

105 → 102 lines, mode 600, every other line unchanged. `GITHUB_TOKEN` and `SENTRY_DSN` (proposal §3.7 step 5) were already absent. The R2 values now live only in the data host's `rclone.conf`; the evidence folder was checked on the data host against them (0 files contain either value).

## 8. Smoke on R2.2 (19:00–19:02Z), account 50, Verse 293 (room 164 / channel 225)

`smoke/smoke22.mjs`: real HTTP through Cloudflare; a new session from R2.2's `e2eSession.mjs`, dropped after; every step in `smoke/ledger.jsonl` and `social-ledger.md`. Counts scoped to (owner, sha256) ran on the privileged connection in READ ONLY transactions (the audit role can only count whole tables), as in releases 2 and 2.1; table totals as `rora_audit_ro`.

| # | Check | Result |
|---|---|---|
| S1 | `/health` | ok on R2.2, 19/19 workers (`essential.media_recheck` ok, OFF), knownContent `ready`, holds 0/0 (18:52Z). **PASS** |
| S2 | Presend reuse | Stage **`verified`** (stage `8c947ea7…`; the server re-encodes images, so the stored digest is `c5be84a7…`, read server-side). Prescreen job 1 (`channel_hub`, image) claimed by the worker within ~6 s and finished **`failed / incomplete`** (**not** `done / completed`: defect 2, §9). Its provider answer was stored: `media_screening_results` for (50, `c5be84a7…`) = 1 (`suitability.image / google.vision / completed`) **before Send and 1 after** (reused, no second provider answer); the message was **released** ~6 s after Send. **FAIL on the job-status condition; reuse PASS** |
| S3 | Room retry status | keyed send 200 (`operation.replayed: false`); the same key again 200, **same message, `replayed: true`**, `routing.source: operation_receipt`; 1 receipt, 1 message row; `GET /verses/chat/operations/:id` **`committed`** with the owner projection (`cs6-room-retry-2026-11-01.4`); after deletion **410 `operation_committed_unavailable`**, no content. **PASS** |
| S4 | Hub receipt | send X 200 `created`; **lookup X → 409** (before and after deletion; a read-only probe at 19:02Z recorded the code: **`CHANNEL_HUB_RECEIPT_SCOPE_MISMATCH`**: defect 1, §9); never-sent Y → **`unknown` / `unproven_absence`, `exactReplayAllowed: false`**; replay of X → **410 `CHANNEL_HUB_SEND_COMMITTED_UNAVAILABLE`**, messages 0 → 0, receipts 0, **1 tombstone**. **FAIL on the lookup states; replay refusal PASS** |
| S5 | Object fence | as `service_role`: `media_object_withholds_v1()` = `{complete: true, count: 0, items: []}`; audit counts withholds 0, events 0; S2's attachment served (200, `image/png`, sha256 = the prescreen digest). No withhold written. **PASS** |
| S6 | Re-check OFF | mode `off`, cycle 0, `media_recheck_items` 0. **PASS** |
| S7 | G-0 | 18:22Z and 19:02Z: direct 403 `origin_not_allowed` ×3, Cloudflare 200 ×3, `/health` direct 200. **PASS** |
| S8 | Version policy | `minimumVersion` null on ios and android, `updateRequired` false. **PASS** |
| S9 | Web | §5, both hosts. **PASS** |
| S10 | Reverse | S3's, S4's and S2's messages deleted (200); session dropped |

Logs across the smoke: API `f2b5aab7` 103 lines, all info, 0 ERROR/WARN; worker 0 warnings or errors.

## 9. R2.2.1: the two fixes (owner-authorized code change)

Both defects were found by the live smoke, verified in code and reproduced in tests before any edit. Neither touched safety: the replay of a deleted Hub send was refused (410), no duplicate was possible, `unknown` never allowed a resend, and the prescreen answer was stored and reused.

**Defect 1 (S4), `302903ad`: the Hub receipt lookup could never answer `committed` or `committed_unavailable`.** `sendReceiptLookup.js` resolves the chat authority with `action: "read"`, and `channelHubChatAuthority.js` (lines 497–507) resolves `senderSubaccount` only for `write`, `presence` and `access_request`; the persona was therefore always null and every existing receipt and every tombstone answered 409 `CHANNEL_HUB_RECEIPT_SCOPE_MISMATCH`. The 2.2 client treats a 409 from the lookup as ambiguous (`reliableSendTransport.js`), so its recovery stayed at "unknown" (PS-FUNC-WEB-064's terminal exits were unreachable from the server's answer).
- **Fix:** `callerPersona(authority)` = `senderSubaccount.id`, else the validated active membership's `subaccount_id` (the id the write path binds as the sender; the read authority already requires an active membership whose verse and user match, lines 414–417). No persona → 409, as before (fails closed). Used at both persona checks (receipt and tombstone). The shared authority is unchanged.
- **Tests:** `cs6HubReceiptLookup.test.mjs`'s stub returned `senderSubaccount` for every action, which is why 8/8 passed while live failed. It now returns the real read shape. **Against the R2.2 source the corrected harness fails 8 tests; with the fix 13/13**, including a new case (committed and committed_unavailable through the read shape; the write shape still works; no persona or another persona is refused for a receipt and a tombstone). The contract-examples test is unchanged and passes, so `cs6-hub-receipt-contract.json` still equals the code.

**Defect 2 (S2), `e298456f`: every live image prescreen was recorded `failed / incomplete`.** `assess_object` also records each specialist the policy does not require (`unavailable_not_required`, `specialist_providers.py:57`), never a provider answer, and `_run_prescreen_job` required every recorded capability to be `completed`.
- **Fix:** only `record["required"]` decides; a required capability with no result counts as not completed (fails closed). Bookkeeping only: nothing reads the job's status (only the enqueue and the deletion manifest touch the table).
- **Proof:** `prescreen_contract.py`'s stub `assess_object` now returns `required` like the real one (default: the capabilities given, so existing cases are unchanged) and a new case covers the live shape. **Against the R2.2 worker the new case fails with `('failed', 'incomplete') != ('done', 'completed')`; with the fix 10/10**; `run_worker_proofs.py --ci` **6/6**.
- **Legal re-bind:** `embed-worker/rora_embed_worker.py` is a bound source. Its `sourceBindings` hash in `shared/legal/release.json` moves from `b92851d8…` (confirmed = R2.2's file) to **`bbe3ca5a…`**. Exactly that one entry changes; 349 bindings; every other key byte-identical; `activationAllowed=false`; `checkLegalRelease` = the 4 inherited issues. `rora-frontend` reads `release.json` only in its build-time guard (`vite.config.js`); no app source imports it, so the web bytes do not change. (A first attempt left this file out of R2.2.1 because of the binding; the owner then asked for it, with the re-bind.)

**Checks before the push:** whole backend vitest **3786/3786** (265 files; R2.2's assembly: 3785, +1 new test), worker proofs 6/6, legal integrity 349/349 (the CI Legal job's own command), `node --check` / `py_compile`, and the repository secret scan on the five changed files: 0 findings.

**R2.2.1 = `e298456f4e6fdee3d46066e6f6bc922e0e666d42`**, pushed to `server/platform-sweep-22-r` at 19:48:50Z as a fast-forward from R2.2 (no force). Diff vs R2.2: 5 files, +65 / −7: `backend-logic/verseArch/channelHub/send/sendReceiptLookup.js`, `backend-logic/tests/cs6HubReceiptLookup.test.mjs`, `embed-worker/rora_embed_worker.py`, `embed-worker/proofs/prescreen_contract.py`, `shared/legal/release.json`.

**CI on R2.2.1 (`rel.mjs ci`, ok=true, 19:55:28Z):** Rora Baseline Checks **41343625400**, Secret Scan **41343625571**, Rora Backend Suites **41343625383**: every job that ran is success (Legal Artifact Integrity, Embed Worker Proofs, Backend Vitest, Security Node Suites, Frontend Lint And Build with its Vite legal guard, …); `Public Schema Exposure Gate` skipped by its `if:` as before.

**API deploy** (`tools/rel.sh deploy e298456f… f2b5aab7-3161-429f-ba55-8fb2b23b29e3 1a3d4bd4…`): CI ok 19:55:58Z; preconditions (prior `f2b5aab7` active, canRollback, `/health` ok on R2.2, variables `9606481c`); started **`e5fde932-bf87-413e-b88e-4d4589892014`** 19:56:00Z; SUCCESS 19:59:25Z; **PASS** 19:59:26Z (`/health` R2.2.1, variables unchanged, unrelated unchanged, 1 trigger). After: the only active API deployment; G-0 direct 403 / Cloudflare 200; workers 18/18 at 20:04Z (`drift` registers on its 15-minute tick); knownContent `ready`; logs 0 ERROR/WARN and 0 `source_mismatch` (the API accepts the re-bound `release.json`).

**Worker deploy** (`rel-worker.mjs deploy e298456f… 00334ee5-02fc-451b-9fb6-76ec2b641ab6 1a3d4bd4…`): CI ok 19:59:48Z; preconditions (no trigger, prior `00334ee5` SLEEPING canRollback, variables `0e386588`); started **`8cba9d56-433e-4431-b69b-ceab29cd781c`** 19:59:53Z; SUCCESS 20:03:48Z; **PASS** 20:03:49Z (worker `/health` ok, variables unchanged, unrelated unchanged including the API, 0 triggers). The only active worker deployment.

**Web:** not redeployed (`rora-frontend` unchanged; `release.json` not bundled). `dpl_3NQNSjGc…` stays production.

## 10. Re-smoke on R2.2.1 (20:04:25–20:04:59Z), account 50, Verse 293 (room 164 / channel 225)

`smoke/smoke221.mjs` = `smoke22.mjs` with S3 left out (it passed on R2.2 and 2.2.1 does not touch the room path), fresh S2 bytes, and the lookup error code recorded.

| # | Check | Result |
|---|---|---|
| S2 | Presend reuse | stage `cb26283c…` **`verified`**; prescreen job 2 (stored digest `780593c3…`) claimed and **`done / completed`** ~6 s after the stage; `media_screening_results` for (50, `780593c3…`) **1 before Send = 1 after** (reused); message **released** ~7 s after Send; attachment served 200, sha256 = the prescreen digest. **PASS** |
| S4 | Hub receipt | send X (`05b758de…`) 200 `created`; **lookup X → 200 `committed`** (receipt `duplicate`, same message, contract `.3`); delete; **lookup X → `committed_unavailable` / `message_deleted`**, `exactReplayAllowed: false`; never-sent Y → **`unknown` / `unproven_absence`**, `exactReplayAllowed: false`; replay of X → **410 `CHANNEL_HUB_SEND_COMMITTED_UNAVAILABLE`**, messages 0 → 0, receipts 0, **1 tombstone**. **PASS** |
| S5 | Object fence | `{complete: true, count: 0, items: []}`; withholds 0, events 0. **PASS** |
| S6 | Re-check OFF (before the switch) | mode `off`, cycle 0, items 0. **PASS** |
| S7 / S8 / S9 | G-0, version, web (20:05:29Z) | direct 403 `origin_not_allowed` ×3, Cloudflare 200 ×3, `/health` direct on R2.2.1; `minimumVersion` null ×2; web `dpl_3NQNSjGc…` on all three hosts. **PASS** |
| S10 | Reverse | both messages deleted (200); session dropped |

**Balance (read-only, after both runs):** 0 of the 5 smoke messages remain; 0 messages in room 164 / channel 225 since the smoke began; 0 Hub receipts left. **Residue (account 50's, purged with it):** 4 Hub tombstones, 1 room operation receipt, 2 prescreen jobs (1 `failed/incomplete` under R2.2's worker, 2 `done/completed` under R2.2.1's; pruned after 7 days), 2 staged objects (cleaned after 24 h). They are the only 2 prescreen jobs on the platform, so no user's prescreen ran in the window of defect 2.

## 11. The re-check switch (decision (a))

`SELECT public.set_media_recheck_mode_v1('on', 'owner grant 2.2: first full pass approved, covers PS-U.05');`, as `postgres` (the database owner; no API role can execute it), **20:05:47Z**, the proposed rate (defaults): → `{mode: "on", cycle: 0, batchSize: 4, minCycleInterval: "7 days"}`. `media_recheck_mode_log` = 1 row.

| Time (UTC) | mode | cycle | inventory | checked | due | withholds / events | `essential.media_recheck` |
|---|---|---|---|---|---|---|---|
| 20:06:04 | on | 0 | 0 | 0 | 0 | 0 / 0 | ok, 3/3 runs |
| 20:06:37 | on | **1** (started 20:06:23Z) | 500 | 4 | 496 | 0 / 0 | ok, 4/4 |
| 20:08:47 | on | 1 | **517** | 8 | 509 | 0 / 0 | ok, 5/5 |

- **The first full pass (PS-U.05's backfill) is running.** It holds 517 stored objects of the API's media buckets and checks **4 per run** of `essential.media_recheck`. A run happens when the job wins its database lease, observed about every 2 minutes, so the pass takes on the order of hours. It lifts the 30 Oct no-backfill decision, per the owner's choice.
- A known-content match withholds the object at once and runs the normal match handling (which can suspend an account); none had occurred by 20:09Z.
- Off at any time: `SELECT public.set_media_recheck_mode_v1('off', '<reason>');`. Migration 24's rollback now refuses (the switch has been used).

## 12. After this receipt

- **`prod-pin` → R2.2.1:** moved by this session at the owner's request (20:09:32Z, fast-forward `78a8a608` → `e298456f`, 24 commits; no force). Railway's prod-pin trigger created `f8361b53-212c-48f2-8487-f129567585e4` (20:09:36Z, BUILDING), which ended **SKIPPED**. At 20:22:49Z `e5fde932` is still the only active API deployment, 1 trigger, variables `9606481c`, `/health` ok on R2.2.1 with **19/19** workers, knownContent `ready`; the worker is `8cba9d56` on R2.2.1. The dashboard can now only redeploy what is live.
- **Coordinator / iMac review of R2.2.1** (`302903ad`, `e298456f`): the owner asked for this after the fact. Until it passes, R2.2.1 is live **owner-authorized, not reviewed**.
- Then, as planned: the relay agents verify the deploy and install the phones (`phones-available`): Android and iPhone build **R2.2.1** (the client is R2.2's; `rora-frontend` is unchanged).

## 13. Findings and open items for the owner and the coordinator

| # | Item | State |
|---|---|---|
| 1 | S4 Hub receipt lookup 409 for every receipt and tombstone (PS-FUNC-API-726 / cs6-hub-receipt .3) | **fixed** in R2.2.1 (`302903ad`), verified live by the re-smoke; **review pending** |
| 2 | S2 prescreen bookkeeping `failed/incomplete` | **fixed** in R2.2.1 (`e298456f`, with the legal re-bind), verified live; **review pending** |
| 3 | Proposal §3.6 wording: the v2 reader shows `backups-interim` first, not "after its Overview" (v2 has no Overview section); R2.2's unit test cannot tell | **audit mismatch**, recorded; notice live and correct |
| 4 | Migration 22's comment on trigger order (the guard fires third, not first) | **observation**, no effect on correctness |
| 5 | Room send: a POST replay after deletion answers 410 with `{code, committed, message, traceId}` and no `operationId`, while `rora-frontend/src/platform/roomOperations.js` reads `operationId` there (found in code reading for the smoke; **not exercised live**: S3 used the status route) | **unverified**, for the client owner |
| 6 | Presend for posts and native room messages | not built (owner decision D.1: ship, recorded as an improvement item) |
| 7 | The off-site restore proof (runbook §4) | not in this grant; `keyRecoveryTested` unchanged |
| 8 | The data host was running the 14 Sep `recovery-backup.py` (no off-host support) until this session's `install-recovery.sh` | **fixed** (R2.2's `e09982b4…` installed) |

## Not done

- No SQL beyond the proposal's reads, migrations 22–25 with their verification and D-066 reads, the smoke reads, the owner's switch, and the read-only checks named above.
- No Railway or Vercel variable or secret set, changed or printed (envnames: names only). The R2 values went only from the owner's `.env` to the data host's `rclone.conf`.
- No push to `main`, no legal activation (`activationAllowed=false`), no store build, no phone action, no dashboard Deploy, no email.
- No 063 rollback and no migration rollback was run. No API, worker or web rollback was needed.
- **Code edits:** only the two R2.2.1 fixes above, on the owner's explicit authorization in this session.
- **Disclosure:** early in the session, before P0, a `grep` for comment lines in the backend `.env` printed one commented-out line into this session's transcript. It holds a `SUPABASE_ACCESS_KEY` value that the comment marks as managed-only and disabled on 2026-09-03. Nothing else was printed; from then on only names were captured. The owner should confirm that key is revoked.
