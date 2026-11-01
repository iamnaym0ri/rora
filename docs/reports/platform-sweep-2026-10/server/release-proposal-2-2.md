# PLATFORM-SWEEP Release 2.2 proposal: the final readiness round (CS-6 presend, room retry, Hub receipts, the rolling re-check OFF with the L1 object fence, PS-SEC-DB-063, the off-site backup and the website-only backup notice; android's 2.2 client)

**Nothing is deployed or applied.**
- Migrations 22, 23, 24 and 25 have not run on production.
- No environment variable, Railway setting, Vercel deployment, R2 bucket or data-host file has been set or created.
- Nothing has been pushed to `main` or `prod-pin`. No email has been sent.

Every production step below is the owner's, as **one** grant for the server's direct session.

**The release commit R2.2 is the commit that adds this file.** It is the head of `server/platform-sweep-22-r` at publication (coordinator approval for this turn), and the release-source message names it as `source.commit`.
- R2.2 is the product commit **`768e7c8535381731e3a53df16aa3512cab793fa5`** (the assembly merge) plus one docs-only commit. That commit adds this proposal, `release-2-2/assembly-checks.txt` and `release-2-2/pgproofs-assembly.txt`.
- R2.2 gets the push CI run that `rel.mjs` requires (`*-r` runs every job), so **R2.2 is what is deployed**.
- `server/platform-sweep-r` stays at the 2.1 receipt `5549b386` and is not moved.

Criteria (pinned 28 Oct 2026):
- OWASP ASVS 5.0.0 L2 (V8 authorization, V15.4 safe concurrency, V14 data protection);
- the batch migration rules: disposable-database proof, data-preserving rollback, live catalog check, D-066 runtime read;
- the owner's triage decisions (29 Oct) and the child-safety addendum (30 Oct), CS-6 in particular;
- the coordinator's 2.2 decisions: the object fence (#1630), the backups (7 days), PS-SEC-DB-063, worker CI, #283.

## 1. The source

### 1.1 Inputs (coordinator approval for this turn)

| Input | Commit | Review |
|---|---|---|
| Live release | R2.1 **`78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd`** | release-verified. Production: API `98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0`, worker `99362cd7-9281-40fe-a4cf-8f6bd88d55db`, web `dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ`; migration 21 applied; `prod-pin` = R2.1 |
| Server source | **`4f170af99548da92c9e8dbce3335fca5f9ac0375`** (`server/platform-sweep-22-r`; base R2.1) | iMac **REVIEW-PASS #1666** (carrying #1660's R3/R4 acceptance under coordinator #283) after #1643 and #1653. Report `release-2-2-source.md` |
| Client source | **`9b6e919c8eaa68512aacb5051bcf8b9d3d942e00`** (`android/platform-sweep`; cumulative from `cfb9e32d`) | server **client-contract REVIEW-PASS #1676**, after #1667 and #1671 (PS-FUNC-WEB-064). iPhone parity **#1679**: passed except one post check, which the coordinator moved to the 2.2 ios-release |
| iOS native | unchanged: `rora-frontend/ios` equals **`35b27392`**, as carried in R2.1 | server ios-review PASS #1600 |

No outside investigation tree is included.

### 1.2 Assembly

| Commit | What |
|---|---|
| **`768e7c85`** | `git commit-tree 9b6e919c^{tree} -p 4f170af9 -p 9b6e919c`. Android's head already contains `4f170af9` (and R2.1), so the merged tree is exactly `9b6e919c`'s, with no conflict and no re-resolution |
| R2.2 | docs only: this proposal and the assembly checks |

**Legal:**
- No bound file changed in the assembly. `release.json` is `4f170af9`'s, which already holds android's 17-entry fold (`a9f04301`).
- On the combined tree: `assertLegalArtifactIntegrity({verifySources: true})` PASS, **349/349**, `activationAllowed=false`.
- `checkLegalRelease` shows the 4 inherited issues.
- **Both legal guards (the Legal job and the frontend build's Vite guard) pass on this tree.** The #283 server-only exception does not apply to R2.2.

### 1.3 Tree checks (product commit `768e7c85`)

| Path | Tree | Equals | Files vs R2.1 |
|---|---|---|---|
| `backend-logic` | `99902e07…` | `4f170af9` | 60 |
| `shared` | `21fe633b…` | `4f170af9` | 2 (`legal/release.json`, `legal/catalog.json`) |
| `embed-worker` | `0fad2e61…` | `4f170af9` | 3 (`rora_embed_worker.py`, `proofs/prescreen_contract.py`, `proofs/run_worker_proofs.py`) |
| `.github` | `20330c7f…` | `4f170af9` | 1 (`backend-suites.yml`: the four new pgproofs and the Embed Worker Proofs job) |
| `infra` | `f4f81a22…` | `4f170af9` | 2 (`release/ciGate.mjs`: the worker job; `vps/recovery-runbook.md`) |
| `rora-frontend` | `f3b7ce06…` | `9b6e919c` | 46 (`src/**` plus one client contract test) |
| `rora-frontend/ios` | `50736967…` | `35b27392` = R2.1 | 0 |
| `scripts`, `rora-admin-portal`, `backend-logic/priv-portal-dist`, `rora-landing`, `rora-waitlist`, `rora-frontend/android` | `da2e5c60`, `587bf0b6`, `91e52c02`, `b7f56922`, `fa1f440d`, `67e061c2` | R2.1 | 0 |

- **Lockfiles:** `backend-logic/package-lock.json` is unchanged (`c71cf5a5…`, 025's) and `rora-frontend/package-lock.json` is unchanged (`2105a67b…`).
- **Vercel guards:** `git.deploymentEnabled: false` on all three sites.
- **Deploy units:**
  - **migrations 22, 23, 24 and 25**, all before the API;
  - the **API**;
  - the **embed worker** (the prescreen lane);
  - the **web** (android's 2.2 client and the `backups-interim` notice);
  - the **data-host 036 steps** (owner-gated).
- **No portal rebuild:** the portal source and the committed dist are R2.1's.

### 1.4 Assembly checks (`release-2-2/assembly-checks.txt`, `release-2-2/pgproofs-assembly.txt`)

| Check | Result |
|---|---|
| Legal | 349/349, `activationAllowed=false`, the 4 inherited issues (§1.2) |
| Client build check | `check_go client-build-check`: go. On a git archive of `768e7c85` in /tmp:<br>- `npm ci` on lock `2105a67b…` (287 packages) and `npm run build`, exit 0;<br>- isolation 17 files clean; operations 18/18; freeze **9813/9813**; the Vite legal guard passed;<br>- **2987 modules**;<br>- private-data-plane: 94 text assets, 9461334 bytes, **0 findings**;<br>- `public-legal/privacy.html` carries `safety-checks-interim` and `backups-interim`; 0 source maps.<br>Nothing committed |
| Whole backend vitest | **3785/3785**, 834 suites (placeholder env, as CI) |
| `ciGate.test` | **11/11** |
| Security Node Suites (as CI, disposable `postgres:17`) | **15/15 proofs, 271 checks**: `childSafetyL1Evidence` 28, `heldTexts` 20, `accountDeletionReview` 11, `takedownRequests` 16, `leastPrivilegeGrants` 10, `auditReaderRole` 19, `parentLinks` 19, `parentControls` 30, `ageSignalSequences` 11, `migration21OauthIdentities` 16, **`rollbackLockFirst` 33** (063), **`verseChatOperations` 23** (22), **`mediaPrescreen` 10** (23), **`mediaRecheck` 16** (24), **`hubReceiptTombstones` 9** (25) |
| Embed Worker Proofs | `run_worker_proofs.py --ci` **6/6** |
| Command Panel Phase 6 | **39/39** on the combined tree |
| Secret scan | `scan-secrets.mjs --path` on the 264 files changed since R2.1 (252 text files): **0 findings**. The tracked and history scans run in CI |
| **GitHub CI on R2.2** | **NOT READ from rora-Server** (no token in relay turns). The iMac read `4f170af9` (13 success, plus only the #283 legal-guard failures, which this combined tree fixes) and android read `9b6e919c`'s role-branch jobs (green). **`node infra/release/rel.mjs ci R2.2` at P0 is the gate, and it requires every job green, including the new Embed Worker Proofs.** If any job on R2.2 is red, the session stops |

## 2. Owner prerequisites and decisions (before the grant session writes anything)

**A. Railway variables.** No variable changes in 2.2: the new code reads no new variable. The session re-checks names only (`rel.mjs envnames`):
- the L1 names: `ARACHNID_SHIELD_USERNAME`, `ARACHNID_SHIELD_PASSWORD`, `RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY`, `RORA_CHILD_SAFETY_ALERT_EMAIL`, `RORA_MEDIA_ALERT_EMAIL`;
- `RORA_ERROR_TRACKER_DSN`, `RORA_ORIGIN_LOCK_SECRET`;
- the six `APPLE_*` variables.

**B. The off-site copy inputs (036; §3.7).**
- The R2 bucket `offsite-backups` with a **7-day lifecycle delete**.
- An R2 API token **scoped to that bucket only**: the grant inputs `ACCESS_KEY_ID` / `SECRET_ACCESS_KEY` in the backend-logic `.env` on rora-Server. They are never read in a relay turn, never printed, and moved, then removed, in §3.7.
- **A 7-day bucket lock rule, if Cloudflare offers it for the account:** UNKNOWN (owner supplies). Without it, a compromised data host could delete off-site copies. That is the owner's recorded decision.
- The backup decryption key in the owner's password manager, for the restore proof.

**C. Never press the Railway dashboard Deploy.** `prod-pin` is protected and equals R2.1. Only the guarded SHA method deploys.

**D. Owner decisions (yes/no), recorded in the receipt:**
1. **The posts and rooms presend gap.**
   - CS-6 item 1 (scan while composing) is built for **Main DM, Look Into and Channel Hub** (contract `cs6-presend-2026-11-01.2`: stage on pick, L1 at stage, L2 prescreen).
   - **Posts and native room messages still upload and are checked at Send.** Their checks run then, invisibly to the sender per `cs6-send` .3, but not while composing.
   - **Yes** = ship 2.2 with this gap recorded (P2, a post-launch follow-up needing a contract plus client work). **No** = hold 2.2 for a posts/rooms prestage round.
   - **Recommendation: yes.** The send path is already invisible, and the gap is latency only.
2. **The re-check switch (CS-6 item 5).** It ships **OFF** (§3.9). It stays off in this grant unless the owner chooses one of:
   - **(a) on now, under the interim notice.** The served policy (v1 plus `safety-checks-interim`) describes checks at upload; the owner accepts that for an earlier start;
   - **(b) on after 2 December**, when v2 ("Stored images and videos may be re-checked later against updated lists") is in force.
   - Switching on starts the first full pass, which is the PS-U.05 backfill; it lifts the 30 Oct no-backfill decision.
3. **The website-only backups notice is enough** (coordinator's 7-day decision; the precedent is the owner's 31 Oct website-only interim notices). No in-app notice and no email.

## 3. Production steps, in order (the owner-granted direct session)

### 3.1 P0 (read-only)

- **API `/health`:** `deployedSha` R2.1 `78a8a608…`; every worker ok (18 at R2.1); knownContent `ready`; `holds.not_ready`/`matcher_error` 0. `essential.account_deletion: failed` is the known copy-review wait (PS-DEL-API-008/009), not a P0 mismatch.
- **`rel.mjs rail`:**
  - the API's **active deployment** (expected **`98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0`**, SUCCESS, R2.1). **That deployment is the deploy's prior and this release's API rollback target**, whatever it is at P0;
  - exactly one deploy trigger, branch `prod-pin`, with `origin/prod-pin` = the live commit (expected `78a8a608`);
  - the variables fingerprint, recorded;
  - the embed worker: active **`99362cd7-9281-40fe-a4cf-8f6bd88d55db`** on R2.1, no trigger.
- **`rel.mjs envnames`:** every §2.A name.
- **R2.2:**
  - `origin/server/platform-sweep-22-r` head = R2.2, and R2.2^ = `768e7c85`;
  - §1.3's trees (`git rev-parse R2.2:<path>`);
  - `git diff --name-only 768e7c85 R2.2` lists only `docs/reports/platform-sweep-2026-10/server/` files;
  - `checkLegalRelease` = the 4 inherited issues; 349 bindings; `activationAllowed=false`;
  - **`node infra/release/rel.mjs ci R2.2` green for every job** (`ciGate.REQUIRED`, now including Embed Worker Proofs). Record the run IDs. If CI can't pass, the owner decides; the gate is never routed around;
  - `rel.mjs` sha256 `83ab9619…` (unchanged since R2.1).
- **Migration files** against R2.2's export:

  | # | Forward sha256 | Rollback sha256 |
  |---|---|---|
  | 22 | `1cba01a15eb4b445d712d28e8724b85c8cc9a952053151f37779e76fd0be6aaf` | `82564c2291612bb78691add762c3c78d121dd7e7f3966037abc1e13bc5efe286` |
  | 23 | `50ac3c4291e5307df8073a35b72a17dcaca1d04b36d58edbd6145e1d1a03ec34` | `5237e52df4cea25f5b1cac4f9ebb6b34c0202b64cfacfd881f54a6a297a6a206` |
  | 24 | `a9611a7201930df75fcbd05338c7b2fe6b697646a371cfa2a80bc1a94395532b` | `cba9a671da77cb5aa71fce27025af674de9b82d994ae0bbfa8d7948ee88fe0b5` |
  | 25 | `a36b728d96be841073c3364c5b169b1ea8f24178fd8d14e37edd42249ddc75ac` | `4d1adc26e16c640903558d6424ce5ab8ef080036628a7f88dff1de059b2c585d` |

  The PS-SEC-DB-063 lock-first rollbacks (01 `9a59dfe7…`, 04 `e03f68c8…`, 06 `23109a1d…`, 11 `0d40852b…`, 12 `0b519d5c…`, 13 `99432442…`) are sha-checked only. **They are never run** unless a rollback of that migration is needed; they replace the earlier files for that purpose.
- **The live web:** the production deployment on rorasocial.com, app. and www. (expected `dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ`) is recorded as the **web rollback target**.
- **Prerequisite reads** (audit role `rora_audit_ro`, `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, BEGIN TRANSACTION READ ONLY, names and counts only; each query recorded):
  - 22: `verse_chat_messages` exists and has none of `client_operation_id`, `client_request_hash`, `replaces_message_id`; `verse_chat_operation_receipts`/`_tombstones` are absent; no trigger `a_verse_chat_operation_guard`/`record_verse_chat_operation`;
  - 23: `media_prescreen_jobs` absent; `media_screening_results` present; role `rora_media_worker` present;
  - 24: `media_recheck_control`, `media_recheck_mode_log`, `media_recheck_items`, `media_object_withholds`, `media_object_withhold_events` absent; **`enqueue_media_invalidation_v1` present** (a prerequisite); `child_safety_preserved_media` present;
  - 25: `channel_hub_send_receipts` present and `channel_hub_send_receipt_tombstones` absent; no trigger on `channel_hub_send_receipts` named for tombstones; `account_deletion_requests` present.
  - Any mismatch stops the session before §3.2.

### 3.2 The restore point and the web notice first (036, LEGAL-SLIP-1)

1. **Before any migration:** record the newest local backup point (name and time) on the data host as this release's restore point (`/var/lib/rora-recovery/status.json`, read only).
2. **Web deploy (§3.6) runs before the first off-site copy (§3.7),** so the `backups-interim` notice is live before the fact it describes. The migrations and the API do not depend on it.

### 3.3 Migrations 22 to 25, in order, each verified before the next (all before the API)

Method (each): release 2's `tools/apply.sh <n> <sha>` pattern. It sha-checks the file against R2.2's export, then runs `psql -X -v ON_ERROR_STOP=1 -f <file>` exactly as written. Every file is one transaction, READ COMMITTED, `lock_timeout 5s`; a lock wait fails fast and is retried. **All four are pre-approved (A3); 22 and 25 are SENSITIVE** (triggers on existing write-path tables); 24 is sensitive in effect once ON.

| # | Purpose | Locks and backfill | Verify (live catalog, READ ONLY) | D-066 runtime read | Rollback (data-preserving) |
|---|---|---|---|---|---|
| **22** `verse_chat_operations` (CS6-ROOM-RETRY) | reliable native room sends: receipts and tombstones; at most one replacement per failed original | catalog only on `verse_chat_messages` (three NULLABLE columns, two triggers); no backfill; an insert that sets none of the columns behaves as today | both tables exist, RLS on, service_role SELECT and DELETE only, no anon/authenticated grant; the 3 columns nullable; triggers `a_verse_chat_operation_guard` (BEFORE INSERT) and `record_verse_chat_operation` (AFTER INSERT); `cancel_verse_chat_operation_v1` EXECUTE service_role only | as service_role, rolled-back READ ONLY: `SELECT count(*)` from both tables = 0; `SET LOCAL ROLE anon` then `authenticated` → 42501 | lock-first; refuses while any receipt, tombstone or message operation value exists (then keep it and roll back the API only: an older API never sets the columns) |
| **23** `media_prescreen` (CS6-PRESEND-1 part B) | the L2 prescreen queue for stored stages | new objects only | `media_prescreen_jobs` RLS on, PUBLIC/anon/authenticated revoked, service_role SELECT/DELETE; `enqueue_…_v1` (service_role), `claim_…_v1`/`finish_…_v1` (rora_media_worker, service_role); surface CHECK refuses `showcase_work` | as service_role: `SELECT count(*) FROM media_prescreen_jobs` = 0; the worker role can execute `claim_media_prescreen_v1` (rolled back, asks 1 row, gets 0) | lock-first; refuses while a job is queued or claimed; finished rows are bookkeeping (provider answers stay in `media_screening_results`) |
| **24** `media_recheck` (CS-6 item 5 OFF, the L1 object fence, R1, R5) | the rolling re-check (mode **off**), the withhold list and its append-only events | new objects only | the 5 tables exist, RLS on, **no grant to anon, authenticated or service_role on any of them**; `media_recheck_control.mode = 'off'`; `media_object_withholds_v1`, `media_recheck_tick_v1`, `finish_media_recheck_v1`, `request_media_recheck_v1`, `media_recheck_status_v1` EXECUTE service_role only (anon and authenticated revoked); `set_media_recheck_mode_v1` and `release_media_withhold_v1` **no API role**; the events trigger refuses UPDATE/DELETE | as service_role: `media_object_withholds_v1()` returns `{contract: "media-withholds-v1", complete: true, count: 0, items: []}`; `media_recheck_status_v1()` mode `off`; `media_recheck_tick_v1()` returns `{mode: 'off'}` and writes nothing (all rolled back) | lock-first; refuses while ON, while a claim is in flight, once the switch was ever used or any withhold or event exists (after first use the off path is the switch). **The API is rolled back before 24** (R1 boundary) |
| **25** `hub_receipt_tombstones` (R4) | a tombstone on every receipt deletion (except an account in its purge); a replay of a tombstoned action is refused (`R4A04`) | `SHARE ROW EXCLUSIVE` on `channel_hub_send_receipts` while the triggers are created; no backfill (deletions before 25 left nothing: the lookup answers `unknown`, never "safe to resend") | `channel_hub_send_receipt_tombstones` RLS on, service_role SELECT only; BEFORE DELETE and BEFORE INSERT triggers present; no API role executes the trigger functions | as service_role: `SELECT count(*) FROM channel_hub_send_receipt_tombstones` = 0; anon/authenticated → 42501 | lock-first; refuses once any tombstone exists (keep it; the R2.1 API sees `R4A04` only on a replay of a deleted action and fails closed) |

- **Between 25 and the API deploy,** the R2.1 API runs on the new schema. Room sends are unkeyed, so 22 is inert for it. 23 and 24 are not called. A replay of a deleted Hub action is refused by 25 (the old API answers an error, never a duplicate). This order is safe.
- **After 25: the live deletion-manifest proof.** `node tests/accountDeletionManifest.pgproof.mjs` against the live catalog must pass, because the manifest now names `verse_chat_operation_receipts`, `verse_chat_operation_tombstones`, `media_prescreen_jobs` and `channel_hub_send_receipt_tombstones` (all PURGE).
- **API logs since 22:** 0 ERROR and 0 WARN from these paths.

### 3.4 Backend deploy (the guarded SHA method)

`node infra/release/rel.mjs deploy R2.2 <the API deployment active at P0> <the live sha at P0>`, expected:

`node infra/release/rel.mjs deploy R2.2 98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0 78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd`

- Run through the release 2 `tools/rel.sh`, which hash-checks `rel.mjs` (`83ab9619…`).
- **Guards:** the CI gate on R2.2; variables unchanged during the deploy (fingerprint before = after); unrelated services unchanged; exactly one `prod-pin` trigger; then `/health` = R2.2.
- **No dependency change:** lock `c71cf5a5…`; Railway runs `npm ci`.
- **After:** `/health` 200 ok, `deployedSha` R2.2.
  - Every worker is ok. The count is recorded: R2.1 had 18, and 2.2 adds `essential.media_recheck`, which reports OFF.
  - knownContent `ready`.
  - `/health` does not show the withhold fence; S5 proves its state.

### 3.5 Embed worker deploy (the prescreen lane)

`tools/rel-worker.mjs deploy R2.2 99362cd7-9281-40fe-a4cf-8f6bd88d55db 78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd` (release 2 amendment 6; tool sha256 `10ce2566…`).
- **Guards:** the same CI gate; no trigger; the worker's variables fingerprint before = after; worker `/health`; the new deployment is the only active one, on R2.2; the API is unchanged.
- **Order:** after §3.4. Until then, prescreen jobs simply wait as `queued` (or expire as `skipped stage_expired`); the subject's normal screening is unchanged.

### 3.6 Web deploy (android's 2.2 client and the backups notice)

- The round 3 `w1-deploy.mjs` (sha256 `953375b0…`, the interim web release's method), retargeted to **R2.2**. It makes exactly one `POST /v13/deployments`, target production, `gitSource` = this repository at R2.2 on `server/platform-sweep-22-r`, root `rora-frontend`. Vercel builds from GitHub at that commit. The guard reads the project before the POST and records the request first, so it cannot run twice.
- **Pass:** the new deployment is READY and aliased to rorasocial.com, app. and www.; `gitSource.sha` = R2.2.
  - **`/privacy` shows the section `backups-interim`**, whose paragraphs hash (`join("\n\n")`) to **`4d97ea259db0726831fdd96ddece48db0707c50a2e4d60a6996dd02d4d4d80f7`**, and still shows `safety-checks-interim` (`254dba5b…`).
  - The `/legal/upcoming` v2 reader carries `backups-interim` after its Overview.
- **Rollback:** promote the P0 production deployment (Vercel instant rollback, "Promote to Production", not "Redeploy"). If the off-site copy runs, the web is not rolled back without also stopping the copy (§3.7 step 6).

### 3.7 PS-OPS-INFRA-036: the off-site copy (owner-gated, after §3.6)

Secret values are never typed on a command line, printed or written to a receipt (`ACCESS_KEY_ID`, `SECRET_ACCESS_KEY` by name only).

1. **Cloudflare (owner):**
   - bucket `offsite-backups` exists;
   - **lifecycle: delete objects 7 days after upload**;
   - **an R2 API token scoped to that bucket only**;
   - **a 7-day bucket lock rule if offered**: UNKNOWN (owner supplies); its absence is recorded as the owner's decision.
2. **The data host (OVH VPS), as root:**
   1. install rclone from the distribution; record `rclone version`;
   2. create `/etc/rora-recovery/rclone.conf`, mode 600, root-owned, from the owner's secure input (never echoed): an `[offhost]` remote, type `s3`, provider `Cloudflare`, the two credentials, endpoint `https://<account-id>.r2.cloudflarestorage.com`, `no_check_bucket = true`;
   3. add to `/etc/rora-recovery/config.json`: `"offhost": {"rcloneRemote": "offhost:offsite-backups", "rcloneConfig": "/etc/rora-recovery/rclone.conf", "verify": "download"}` (`"list"` with a list-only credential);
   4. `sudo infra/vps/install-recovery.sh` from the reviewed R2.2 checkout;
   5. `sudo systemctl start rora-recovery.service`; then `jq '.offhost.state, .offhost.verified, .review' /var/lib/rora-recovery/status.json` → `"copied"`, `"download"`, no review.
3. **rora-Server:** remove `ACCESS_KEY_ID` and `SECRET_ACCESS_KEY` from the backend-logic `.env` (the 048 direction).
4. **The restore proof on rora-Server** (another host), per the runbook §4, with the owner's key from the password manager (the key never goes to the VPS). The receipt records the measured RTO and the RPO; `keyRecoveryTested: true` only after it passes.
5. **The other 31 Oct grant inputs** (`GITHUB_TOKEN`, `SENTRY_DSN`) move to their homes as in release 2 if not already done, then leave the `.env`.
6. **Rollback** (the copy is additive):
   - remove `offhost` from `config.json` and rerun `install-recovery.sh`;
   - off-site objects expire through the lifecycle;
   - then roll the web back to the P0 deployment, so the notice does not describe a copy that no longer runs.

### 3.8 After the deploys (smoke, ledgered and reversed)

**Account:** the designated test account **mr.test (50)** through R2.2's `scripts/intelligence/e2eSession.mjs` (a new session row each time, dropped after). Everything happens in its private test Verse **293** (channel_hub recipe; 50 is the only member). Each action goes into `social-ledger.md` and is reversed. Only generated media (colour squares, test patterns); no person, no real content.

| # | Check | Pass when |
|---|---|---|
| S1 | `/health` | `deployedSha` R2.2; every worker ok (`essential.media_recheck` present, OFF); knownContent `ready`; holds 0 |
| S2 | **Presend reuse (CS6-PRESEND-1):** stage one benign generated PNG as a Hub attachment in Verse 293 (stage on selection), then send it | the stage is stored (L1 at stage); a prescreen job for (50, that sha256) reaches `done completed` (audit role, counts only); after Send the message's screening **reuses** the stored answer: the `media_screening_results` row count for (50, that sha256) is unchanged by the Send (its key is sha256, capability, provider, model, rendition and owner), so no second provider answer was made; the message is released |
| S3 | **Room retry status (cs6-room-retry .4):** a keyed `POST /verses/chat/send` (`Idempotency-Key`) of a `[sweep-test]` text in a Verse 293 room/channel; the same key again; `GET /verses/chat/operations/:id`; then delete the message and read the status again | the first is created; the repeat is `replayed: true` with no new row; the status is `committed` with the owner projection; after deletion it is **410 `operation_committed_unavailable`** with no content |
| S4 | **Hub receipt (cs6-hub-receipt .3):** a Hub send with action key X; the lookup; delete it; the lookup again; a never-sent key Y; then a POST replay of X | X `committed`, then **`committed_unavailable` (`message_deleted`)**; Y **`unknown` (`unproven_absence`), `exactReplayAllowed: false`**; the replay of X is **410 `CHANNEL_HUB_SEND_COMMITTED_UNAVAILABLE`** and writes nothing (counts); one tombstone for X |
| S5 | **The object fence reads a complete, empty list** | as service_role (rolled back): `media_object_withholds_v1()` = `{complete: true, count: 0, items: []}`; audit-role counts: `media_object_withholds` 0, `media_object_withhold_events` 0; S2's attachment bytes are served. **No production withhold is written by any smoke step** |
| S6 | Re-check OFF | `media_recheck_status_v1()` mode `off`; `media_recheck_items` 0; the view note makes no call while OFF |
| S7 | G-0 | direct to the Railway edge → 403 `origin_not_allowed`; through Cloudflare → 200; `/health` direct 200 |
| S8 | Version policy | `minimumVersion` null on ios and android (057; unchanged) |
| S9 | Web | §3.6's pass conditions, on both hosts |
| S10 | Reverse | S2 and S3 messages are deleted (S3's and S4's deletions are part of the checks); `GET` 404; sessions dropped. **Expected residue (account 50's, purged with that account):** S3's room receipt, S4's Hub tombstone, the prescreen job (pruned after 7 days), the staged object (cleaned after 24 h) |

No portal action is needed. No phone action happens in this session.

### 3.9 The re-check switch (left OFF unless the owner chose §2.D.2 (a) or, later, (b))

Run as the database owner in the owner's session (no API role can execute it):
- **On:** `SELECT public.set_media_recheck_mode_v1('on', '<grant reference: first full pass approved, covers PS-U.05>');` Optional 3rd and 4th arguments: the batch per tick (1..20, default 4 a minute, PROPOSED) and the minimum time between cycle starts (at least 1 day, default 7 days, PROPOSED).
- **Off, at any time:** `SELECT public.set_media_recheck_mode_v1('off', '<reason>');`
- It takes effect at the next scheduler tick. No variable and no deploy are needed. Every change is logged in `media_recheck_mode_log`.
- The first full pass can suspend accounts (a known-content match runs the normal match handling and withholds the object at once). That is why the owner decides it.

### 3.10 After deploy-verified

- **`prod-pin` → R2.2** (owner), so the dashboard can only redeploy what is live.
- **Phones** (`phones-available`; coordinator):
  - **Android:** the client changed, so android builds R2.2 and installs in place (debug signing as before).
  - **iPhone:** the client changed and `rora-frontend/ios` is R2.1's. The iMac builds R2.2 and installs in place. The one post check moved from parity #1679 runs there.
  - Each phone does a benign generated-image upload, plus the coordinator's physical proofs (PS-FUNC-WEB-064 recovery, PS-FUNC-IOS-722 timeout).

## 4. Old-client compatibility (installed R2.1 builds until the phones update; the web updates at §3.6)

| Area | What an R2.1 client sees on the R2.2 API |
|---|---|
| Room sends (22) | R2.1 clients send unkeyed; the route behaves exactly as today. Receipts exist only for keyed sends |
| Hub sends (25) | an R2.1 client's same-key retry of a committed, still-present action replays (`duplicate`); of a deleted action it gets 410 `CHANNEL_HUB_SEND_COMMITTED_UNAVAILABLE`, which it treats as ambiguous and keeps checking: never a duplicate. The receipt lookup route is new and unused by R2.1 clients |
| Presend (23) | R2.1 clients stage at Send through the same stage routes; the prescreen is server-side and invisible |
| Object fence (24) | server-side; a withheld object is `NOT_FOUND`, like a missing one. None is expected at release |
| 722 timeout | client-only (the new client's upload deadline); R2.1 clients keep their behaviour until updated |
| Version floor | unchanged (null): no client is told to update |

## 5. Rollback (per unit)

| What | How |
|---|---|
| **API** | Railway rollback to **the deployment active at P0** (expected **`98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0`** = R2.1), with the release 2 `tools/rollback-api.mjs` pattern retargeted to that ID. It refuses any other target and refuses `446995f5`, `79b56524` and `4d2327da`, then waits for `/health` = `78a8a608`. Second fallback: `8e384f6c-50c9-4910-8d6d-733d62256560` (R `85b10e22`). **Never `446995f5`, `79b56524` or `4d2327da`** |
| **Embed worker** | Railway rollback to its P0 active deployment (expected **`99362cd7-9281-40fe-a4cf-8f6bd88d55db`**, R2.1). Prescreen jobs stop being claimed; queued ones expire as `skipped` |
| **Web** | promote the P0 production deployment (expected `dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ`), **after** stopping the off-site copy (§3.7 step 6) |
| **Migrations** | in reverse order, **after the API is rolled back**: 25 (refuses once a tombstone exists: keep), 24 (refuses once used or any withhold exists: keep, switch off), 23 (refuses while a job is in flight), 22 (refuses while any receipt or operation value exists: keep). Each keeping is safe with the R2.1 API (§3.3). Never run a rollback that is not sha-checked against R2.2 |
| **063 rollbacks** | not run in this release |
| **Off-site copy** | §3.7 step 6 |
| **`prod-pin`** | if the API is rolled back after `prod-pin` moved, the owner moves it back to `78a8a608` |
| **Legal** | nothing is activated; `activationAllowed=false` |

## 6. What this release carries (to verify live and close by ID)

| ID | What | State after this release, if the checks pass |
|---|---|---|
| PS-SAFE-API-912 (CS-6 items 1, 2, 5; PS-3.26) | presend on Main DM, Look Into and Hub; room retry; Hub receipts; re-check built OFF | items 1 (those surfaces) and 2 verified live by S2-S4; item 5 OFF (owner switch) |
| PS-SAFE-API-723 / 724 (P0, iMac) | the withhold envelope; the blur and forward fence | verified live by S5 (empty complete list) |
| PS-SEC-API-725 / PS-FUNC-API-726 (P1, iMac) | room status projection; Hub absence never authorizes replay | verified live by S3/S4 |
| PS-SEC-DB-727 (P2, iMac) | append-only withhold events | verified by the 24 catalog check |
| PS-SEC-DB-063 (P2) | lock-first rollbacks | fixed-unverified on source; sha-checked at P0 (never run) |
| PS-OPS-INFRA-036 (P1) | the off-site copy, 7-day lifecycle, the restore proof | verified by §3.7 |
| LEGAL-SLIP-1 / PS-LEGAL-API-042 (interim) | the `backups-interim` notice live | verified by §3.6 / S9 |
| PS-FUNC-WEB-064 (P1) | the unknown and terminal Hub exits | fixed-unverified (client review); physical proof on both phones after §3.10 |
| PS-FUNC-IOS-722 (P1) | the multipart deadline (no blind resend) | physical proof on the iPhone after §3.10 |
| PS-U.05 | the backfill | stays open until the owner's switch (§3.9) |

## 7. Limits and open items (none blocks the grant)

- **GitHub CI on R2.2 is not read here** (§1.4); `rel.mjs ci R2.2` at P0 is the gate.
- **Presend for posts and native rooms** is not built (§2.D.1; owner yes/no).
- **The re-check** stays OFF until the owner's switch; its rate defaults are PROPOSED.
- **The bucket lock** availability is UNKNOWN (owner supplies).
- **P3 notes carried:** a refused Look Into pick blocks other files until Dismiss (client polish; #1676); `/legal/upcoming` is fine (android renders the notices).
- **Owner follow-ups carried:** the root review of deletion requests 3 and 4, then O-16; O-14.
- **No live verification happened here:** everything above is source, fixture or disposable DB. This proposal claims no owner acceptance.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-proposal-2-2.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2/assembly-checks.txt
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2/pgproofs-assembly.txt
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-source.md
