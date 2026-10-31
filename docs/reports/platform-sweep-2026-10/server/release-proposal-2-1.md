# PLATFORM-SWEEP Release 2.1 proposal: F1, F2, PS-MON-API-062, migration 21 (Apple token column) and the iOS phone-number declaration

**Nothing is deployed or applied.**
- Migration 21 has not run on production.
- No environment variable, Railway setting or Vercel deployment has been set or created.
- Nothing has been pushed to `main` or `prod-pin`.
- No email has been sent.

Every production step below is the owner's, as **one** grant for the server's direct session.

**The release commit R2.1 is the commit that adds this file.** It is the head of `server/platform-sweep-r` at publication, and the release-source message names it as `source.commit`.
- R2.1 is the product commit **`4c77aa5445b0b23d801b957e98c7f14d58844d53`** plus one docs-only commit. That commit adds this proposal, `release-2-1/assembly-checks.txt`, `release-2-1/pgproofs.txt` and the `store-forms.md` update.
- R2.1 gets the push CI run that `rel.mjs` requires, so **R2.1 is what is deployed**.

Criteria (pinned 28 Oct 2026):
- OWASP ASVS 5.0.0 L2;
- Apple App Review 5.1.1(v) and 4.8 (Sign in with Apple, token revocation at deletion) and the App Store privacy manifest;
- the batch migration rules (data-preserving rollback, live catalog check, D-066 runtime read);
- the owner's triage decisions of 29 Oct and the child-safety addendum of 30 Oct (brief Parts 4 and 5).

## 1. The source

### 1.1 Inputs (coordinator approval for this turn)

| Input | Commit | Review |
|---|---|---|
| Live release | R **`85b10e22ccc7936024b58d116487b95e304f324a`** | release-verified #1591. API `8e384f6c-50c9-4910-8d6d-733d62256560`, worker `853c5a44-1dda-4418-b5a8-91d145f9b3ac`, web `dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ` |
| Server source | **`bea6b2a7ae93dd6a493eae3ced2c55c7e90e9f21`** (`server/platform-sweep-r`): F1, F2, 062, migration 21 with the PS-SEC-DB-721-fixed rollback | iMac **#1601** (F1, F2, 062 and forward 21 accepted on `37f15ac0`) and **REVIEW-PASS #1606** (the 721 correction, `37f15ac0..bea6b2a7`) |
| iOS source | **`35b27392b4df3f7147fbccf2111988492968991c`**: `PrivacyInfo.xcprivacy` adds `PhoneNumber` | server **ios-review PASS #1600** (delta from `2f5ea072`) |
| Client | unchanged: `cfb9e32d` as carried in R | client-contract #1579, parity #1580 (release 2) |

No outside investigation tree is included. Android's #1603 release-2.2 checkpoint is not in 2.1.

### 1.2 Assembly

| Commit | What |
|---|---|
| `9cf3b145`, `95e50ded` | the release 2 application receipt and the Apple-column/timers receipt (docs only, on top of R) |
| `37f15ac0`, `bea6b2a7` | the reviewed 2.1 server source (`release-2-1-source.md`) |
| **`4c77aa54`** | `rora-frontend/ios/App/App/PrivacyInfo.xcprivacy` from `35b27392`, by path. `git diff --name-only bea6b2a7 4c77aa54` is that one file |
| R2.1 | docs only (this proposal and the assembly checks) |

**Legal:** no bound file changed in this assembly (`PrivacyInfo.xcprivacy` is not bound). `release.json` is `bea6b2a7`'s: the one 2.1 binding refresh (`rora_embed_worker.py` → `8fe285f5…`). `activationAllowed=false`.

### 1.3 Tree checks (product commit `4c77aa54` against live R)

| Path | Tree | Equals | Files vs R |
|---|---|---|---|
| `backend-logic` | `01ed6871…` | `bea6b2a7` | 8 (`admissionStage.js`, `health.js`, `scanPartStore.js`, migration 21 and its rollback, 3 tests) |
| `shared` | `e2031476…` | `bea6b2a7` | 1 (`legal/release.json`) |
| `embed-worker` | `f259b081…` | `bea6b2a7` | 2 (`rora_embed_worker.py`, `proofs/scan_parts_contract.py`) |
| `.github` | `4cba5746…` | `bea6b2a7` | 1 (`backend-suites.yml`: the migration 21 proof in Security Node Suites) |
| `rora-frontend` | `b5abd635…` | R, except `ios/**` | 1 |
| `rora-frontend/ios` | `50736967…` | `35b27392` | 1 (`PrivacyInfo.xcprivacy`) |
| `rora-admin-portal`, `backend-logic/priv-portal-dist`, `infra`, `scripts`, `rora-landing`, `rora-waitlist`, `rora-frontend/android` | `587bf0b6`, `91e52c02`, `c373a48f`, `da2e5c60`, `b7f56922`, `fa1f440d`, `67e061c2` | R | 0 |

- `backend-logic/package.json` and `package-lock.json` are unchanged (lock `c71cf5a5…`, 025's).
- **Vercel guards:** `git.deploymentEnabled: false` on all three sites.
- **Deploy units:**
  - the **API** (F2 `scanPartStore.js`; 062 `health.js` and `admissionStage.js`);
  - the **embed worker** (F1 `rora_embed_worker.py`);
  - **migration 21**.
- **No web deploy:** `rora-frontend` outside `ios/**` is byte-identical to R, so the live web `dpl_BbpJ62…` already serves R2.1's web bytes.
- **No portal rebuild:** the portal source and the committed dist are R's.

### 1.4 Assembly checks (on R2.1's product trees; `release-2-1/assembly-checks.txt`)

| Check | Result |
|---|---|
| Legal | **349/349** source bindings (`assertLegalArtifactIntegrity({verifySources: true})`). `activationAllowed=false`. `checkLegalRelease`: the 4 inherited issues |
| Client build check | `check_go client-build-check`: go. On a git archive of `4c77aa54` in /tmp:<br>- `npm ci` on lock `2105a67b…` (287 packages) and `npm run build`, exit 0;<br>- operations isolation clean; operations contract 18/18; freeze **9813/9813**;<br>- Vite **2979 modules**;<br>- private-data-plane 94 assets, 9419171 bytes, **0 findings** (the same as R);<br>- `public-legal/privacy.html` carries both interim notices; 0 source maps.<br>Nothing committed |
| Whole backend vitest | **3704/3704**, 257 files (placeholder env, as CI) |
| `ciGate.test` | **11/11** |
| Security Node Suites (as CI, disposable `postgres:17`) | all pass: `childSafetyL1Evidence` 28, `heldTexts` 20, `accountDeletionReview` 11, `takedownRequests` 16, `leastPrivilegeGrants` 10, `auditReaderRole` 19, `parentLinks` 19, `parentControls` 30, `ageSignalSequences` 11, **`migration21OauthIdentities` 16** (`release-2-1/pgproofs.txt`) |
| Worker proof | `embed-worker/proofs/scan_parts_contract.py` **24/24** (F1 included) |
| Secret scan | `scripts/security/scan-secrets.mjs --path` on the 23 files changed since R: **0 findings**. The tracked and history scans run in CI on R2.1 |
| **GitHub CI on R2.1** | **NOT READ from rora-Server** (no token in relay turns). **`node infra/release/rel.mjs ci R2.1` at P0 is the gate, and it requires every job green.** The iMac's read of `bea6b2a7` (#1606) showed Baseline, Security Node Suites, Legal and the tracked-source scan green, with Backend Vitest and History Secret Scan still running. If any job on R2.1 is red, the session stops |

## 2. Owner prerequisites (before the grant session writes anything)

**A. Railway variables.** No variable changes in 2.1. The session re-checks names only (`rel.mjs envnames`):
- the L1 names: `ARACHNID_SHIELD_USERNAME`, `ARACHNID_SHIELD_PASSWORD`, `RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY`, `RORA_CHILD_SAFETY_ALERT_EMAIL`, `RORA_MEDIA_ALERT_EMAIL`;
- `RORA_ERROR_TRACKER_DSN`, `RORA_ORIGIN_LOCK_SECRET`;
- the six `APPLE_*` variables of O-15.

**B. Apple turns on with migration 21.** The `APPLE_*` variables are set, so once the column exists the live API offers Sign in with Apple (`/rora/main/auth/providers` `apple: true`) within its 60-second re-check, on web and both phones. This is the owner's decision A1 (enable Sign in with Apple; 31 Oct receipt `95e50ded`: migration 21 in the 2.1 grant). If the owner does not want Apple offered yet, skip §3.2 and keep the rest.

**C. A mail key for the legal timers (F3, §3.6).** This is optional for the deploy, but needed for the mail-path proof. The owner places a dedicated sending key on rora-Server, in `~/.config/rora/legal-case-watch.env` (mode 600):
- `RESEND_API_KEY` and `EMAIL_FROM_ADDRESS`;
- `EMAIL_SENDER_MODE=resend` only if the database setting `email_sender_mode` is not `resend` (§3.6 reads it).

The value is never printed. Without the key, §3.6 steps 4 and 5 are skipped and recorded.

**D. Never press the Railway dashboard Deploy.** `prod-pin` is protected and equals R `85b10e22` (moved by the owner after release 2's deploy-verified). Only the guarded SHA method below deploys.

**E. Not in 2.1** (coordinator, #1604 note): the off-site backup and the website-only backup wording move to **release 2.2**, together with PS-SEC-DB-063. No off-site copy runs in this grant.

## 3. Production steps, in order (the owner-granted direct session)

### 3.1 P0 (read-only)

- **API `/health`:** `deployedSha` `85b10e22…`, 18/18 workers ok. knownContent may show `holding`/`not_checked` (PS-MON-API-062, fixed by this release).
- **`rel.mjs rail`:**
  - the API's **active deployment** (expected **`8e384f6c-50c9-4910-8d6d-733d62256560`**, SUCCESS, `canRollback`). **That deployment is the deploy's prior and this release's API rollback target**, whatever it is at P0;
  - exactly one deploy trigger, branch `prod-pin`, with `origin/prod-pin` = the live commit (expected `85b10e22`);
  - the variables fingerprint, recorded (it changed from release 2's `401132f6` with the `APPLE_*` variables);
  - the embed worker: active **`853c5a44-1dda-4418-b5a8-91d145f9b3ac`** on R, no trigger.
- **`rel.mjs envnames`:** every §2.A name.
- **R2.1:**
  - `origin/server/platform-sweep-r` head = R2.1, and R2.1^ = `4c77aa54`;
  - §1.3's trees (`git rev-parse R2.1:<path>`);
  - `git diff --name-only 4c77aa54 R2.1` lists only `docs/reports/platform-sweep-2026-10/server/` files;
  - `checkLegalRelease` = the 4 inherited issues; 349 bindings; `activationAllowed=false`;
  - **`node infra/release/rel.mjs ci R2.1` green for every job**: Rora Baseline Checks (Frontend Lint And Build, Admin Control Plane, Backend Syntax Gate, Protected Data Codec), Secret Scan (both jobs) and Rora Backend Suites (vitest, Security Node Suites, Legal Artifact Integrity). Record the run IDs. If CI can't pass, the owner decides; the gate is never routed around;
  - `rel.mjs` sha256 `83ab9619…` (unchanged since R).
- **Migration 21 files:** forward `fa181832…`, rollback `9df8429a…` (§3.2), against R2.1's export.
- **The live web:** production is still `dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ` on all three hosts. Nothing is deployed to it.
- **Migration 21 prerequisite read** (audit role `rora_audit_ro`, `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, BEGIN TRANSACTION READ ONLY, names and counts only): `evidence/release-2-1/oauth-identities-usage.mjs` (sha256 `ed3acd94…`). It must equal the 31 Oct capture `oauth-identities-usage-results.json`:
  - the ACL is exactly anon SELECT+MAINTAIN, authenticated SELECT+DELETE+MAINTAIN, plus service_role and postgres;
  - no column ACLs; RLS on; only the 2 `authenticated` policies;
  - the 3 SECURITY DEFINER readers with no anon/authenticated EXECUTE;
  - no view, trigger or publication;
  - `provider_refresh_token_enc` absent.
  Any difference stops 21 (the migration's own drift guard also refuses).
- **`/rora/main/auth/providers`:** `apple: false` (before 21).
- **Restore point:** record the newest local recovery point on the data host (`/var/lib/rora-recovery/status.json`, name and time only). No new backup run is required: 21 neither deletes nor rewrites rows.

`essential.account_deletion: failed` on `/health` is the known copy-review wait (PS-DEL-API-008/009; the root review of requests 3 and 4). It is not a P0 mismatch.

### 3.2 Migration 21 (SENSITIVE, pre-approved class A3; the owner approves this file in this grant)

| | |
|---|---|
| File | `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-10-31_21_oauth_identities_apple_column.sql`, sha256 **`fa181832d9637a8f622456e4959480340edfbdd0553a6b28e7b4c8f9a6f414ee`** |
| Rollback | `…_21_oauth_identities_apple_column.rollback.sql`, sha256 **`9df8429ac84dafc2e70a54d8cab35b3f7bf61c0b5943afeca6bd48adc803fc34`** (the PS-SEC-DB-721 correction, iMac #1606). The defective `918b4bc0…` is superseded and must not be used |
| Supersedes | `TRACK_B_2026-09-22_apple_revocation_token.sql` (`9671efd9…`): **do not run TRACK_B on its own** |
| Purpose | O-15 / PS-STORE-IOS-703: Sign in with Apple needs `oauth_identities.provider_refresh_token_enc` (the sealed Apple refresh token that revocation at account deletion uses; `appleReadiness.js`, `missing: storage_migration`) |
| What it does | One transaction:<br>1. drift guards: the table exists; the column is absent; the anon/authenticated ACL equals the live 31 Oct read; no column grants;<br>2. `REVOKE ALL ON TABLE public.oauth_identities FROM anon, authenticated`;<br>3. `ADD COLUMN provider_refresh_token_enc text` (nullable, no default) with the TRACK_B comment;<br>4. after-guards: anon/authenticated hold nothing; service_role keeps SELECT, INSERT, UPDATE and DELETE.<br>The policies and service_role are unchanged |
| Sensitivity | **SENSITIVE**: privileges on an existing table that holds provider identities, and auth |
| Locks and backfill | ACCESS EXCLUSIVE on `oauth_identities` briefly, catalog only (no rewrite); `lock_timeout 5s` (a lock wait fails fast; retry). No backfill; no row read or written |
| Method | the release 2 `tools/apply.sh 21 fa181832…` pattern: sha-checked against R2.1's export, then `psql -X -v ON_ERROR_STOP=1 -f <file>` exactly as written |
| **Verify (live catalog, READ ONLY)** | - The ACL has no anon or authenticated entry, and no column ACL exists.<br>- The column is `text`, nullable, with the exact TRACK_B comment.<br>- service_role holds SELECT, INSERT, UPDATE and DELETE; RLS is on; the 2 policies are unchanged.<br>- In a rolled-back READ ONLY transaction on the privileged connection, `SET LOCAL ROLE anon` and then `authenticated`: `SELECT 1 FROM public.oauth_identities LIMIT 0` gives **42501** for both |
| **D-066 runtime read** | - **The backend's own probe:** `GET /rora/main/auth/providers` reports **`apple: true` within 2 minutes** (`appleStorageReady` reads the column as service_role and re-checks every 60 s; no restart). Google and Discord are unchanged.<br>- **Direct:** as service_role in a rolled-back READ ONLY transaction, `SELECT count(*) FILTER (WHERE provider_refresh_token_enc IS NOT NULL) FROM public.oauth_identities` gives 0 |
| Deletion manifest | `node tests/accountDeletionManifest.pgproof.mjs` against the live catalog: **6/6 expected** (as after release 2's 16). `oauth_identities` is `PURGE` by `user_id`; the new column adds no reference to `rora` |
| API logs | since 21: 0 ERROR and 0 WARN (no `42703`/`PGRST204` on the Apple path) |
| Rollback (data-preserving; owner decision only) | **First make Apple unavailable by unsetting the `APPLE_*` variables (an owner variable step).** Rolling the API back to R does not do it, because R also offers Apple once the column exists. Then run the rollback, sha-checked. It takes the table lock **before** its guard, **refuses while any row holds a token** (keep the column; roll back code only), and otherwise drops the column and restores exactly anon SELECT+MAINTAIN and authenticated SELECT+DELETE+MAINTAIN |
| Proof | `tests/migration21OauthIdentities.pgproof.mjs` **16/16** on disposable `postgres:17` (in CI): the 9 forward/ACL/runtime-role steps and the 7 PS-SEC-DB-721 concurrency steps. The iMac ran it independently, 16/16, on its loopback PostgreSQL 18.4 adapter (#1606) |

### 3.3 Backend deploy (the guarded SHA method)

`node infra/release/rel.mjs deploy R2.1 <the API deployment active at P0> <the live sha at P0>`, expected:

`node infra/release/rel.mjs deploy R2.1 8e384f6c-50c9-4910-8d6d-733d62256560 85b10e22ccc7936024b58d116487b95e304f324a`

- Run through the release 2 `tools/rel.sh`, which hash-checks `rel.mjs` (`83ab9619…`).
- **Guards:** the CI gate on R2.1; variables unchanged during the deploy (fingerprint before = after); unrelated services unchanged; exactly one `prod-pin` trigger; then `/health` = R2.1.
- **No dependency change:** lock `c71cf5a5…`; Railway runs `npm ci`.
- **After:** `/health` 200 ok, `deployedSha` R2.1, 18/18 workers. **knownContent shows `unchecked`, then `ready` within about a minute, with no upload** (062 live). `holds.not_ready` stays 0.

### 3.4 Embed worker deploy (F1)

`tools/rel-worker.mjs deploy R2.1 853c5a44-1dda-4418-b5a8-91d145f9b3ac 85b10e22ccc7936024b58d116487b95e304f324a`. This is the release 2 method (amendment 6: R's `rel.mjs` retargeted to `adorable-analysis`; diff in `release-2/rel-worker.diff`; tool sha256 `10ce2566…`).

- **Guards:** the same CI gate; the worker has no trigger; the worker's variables fingerprint before = after; worker `/health`; the new deployment is the only active one, on R2.1; the API is unchanged.
- **Order:** after §3.3. Until it deploys, the old worker keeps F1 (a post video with a cover is held for a person). That fails safe.

### 3.5 After the deploy (smoke, ledgered and reversed)

**Account:** the designated test account **mr.test (50)** through R2.1's `scripts/intelligence/e2eSession.mjs` (a new session row each time, dropped after). Everything happens in its private test Verse **293** (channel_hub recipe; 50 is the only member). Each action goes into `social-ledger.md` and is reversed. Only generated media: a test pattern and a colour square.

| # | Check | Pass when |
|---|---|---|
| S1 | `/health` | `deployedSha` R2.1; 18/18 workers; knownContent `ready` (062), with `holds.not_ready`/`matcher_error` 0 |
| S2 | **F1 live:** one benign generated MP4 (fresh bytes) with a colour-square cover in `covr`, posted in Verse 293 | the worker screens the video and its cover (L1 known-content check, then Vision); its verdict has `expected` 2, `completed` 2, `scanned` 2 and `attachments` 1; **`released: true`**; the post is published without a person |
| S3 | **F2 live:** the **same bytes** re-uploaded within 24 h as a second post in Verse 293 | the upload returns 200 (not `media_upload_transient`); the two uploads have **separate part stages** (counted with the audit role: 2 distinct part object keys, names only); the second post is released too |
| S4 | Reverse | both posts `DELETE` 200, then `GET` 404; sessions dropped. Residue: staged objects expire through the cleaner (24 h); any moderation state rows with no post behind them, as in release 2 |
| S5 | Apple (after §3.2) | `/rora/main/auth/providers` `apple: true`; API logs 0 ERROR/WARN since the deploy |
| S6 | G-0 recheck | direct to the Railway edge → 403 `origin_not_allowed`; through Cloudflare → 200; `/health` direct 200 |
| S7 | Version policy | `minimumVersion` null on ios and android (057; unchanged) |

No portal action is needed. No phone action happens in this session.

### 3.6 F3 add-ons on rora-Server (owner ops; the two legal timers)

1. **A dedicated node 22:** `nvm install 22` (the newest 22.x, under `~/.nvm/versions/node/v22.*`). Leave the default alias as it is (`nvm alias default` before = after; today v24.14.1). Record `<new>/bin/node -v`. This replaces the npx-cache binary (`~/.npm/_npx/52027bd8…/node`) that the 31 Oct fix used: clearing that cache would break both timers.
2. **Repoint, one line per file** (mode 600 and line counts kept; pre-change copies in a mode-700 directory):
   - `~/.config/rora/legal-case-watch.env`: `RORA_NODE_BINARY=<new>/bin/node`;
   - `~/.config/rora/privacy-delivery-expiry.env`: `PATH=<new>/bin:/usr/bin:/bin`.
3. **Run each service once:** `systemctl --user start rora-legal-case-watch.service` and `rora-privacy-delivery-expiry.service` → `ExecMainStatus=0`, `Result=success`. Both timers then resume on their schedule.
4. **Mail mode** (only with the §2.C key): read `system_settings.email_sender_mode` (READ ONLY; a mode name, not a secret). If it is not `resend`, add `EMAIL_SENDER_MODE=resend` to `legal-case-watch.env`.
5. **One test alert, to the platform mailbox only.** It runs in the timers' exact environment: their checkout `~/projects/rora/backend-logic`, whose `shared/legalCaseAlerts.js` is byte-identical to R2.1's; the new node 22; `EnvironmentFile=~/.config/rora/legal-case-watch.env`. The call is `emitLegalCaseAlert({caseReference: 'MAIL-PATH-TEST-R2.1', severity: 'test (no case)', deadline: 'none'})`, for example through `systemd-run --user --wait --pipe` with those properties.
   - Its recipient is only `RORA_LEGAL_ALERT_TO`, which is **`rora-contact@rorasocial.com`** (checked first; `RORA_LEGAL_ALERT_SEND=true`). No user is ever addressed (owner rule, 31 Oct).
   - **Pass:** it returns `{sent: true}`, and the owner confirms receipt in the mailbox. The message subject is the watcher's own ("Rora: restricted case review required"), and its body names the test reference.
   - Nothing is logged except the outcome; the key is never printed.

Without the §2.C key, steps 4 and 5 are recorded as not run. Mail stays unproven, and a due alert would fail with `email_sender_not_configured`.

### 3.7 After deploy-verified

- **`prod-pin` → R2.1** (owner), so the dashboard can only redeploy what is live.
- **Phones** (`phones-available`; coordinator):
  - **Android:** the client tree equals the installed APK's (`8d3d03f7`, built from R), so there is no rebuild. Record the installed artifact.
  - **iPhone:** `rora-frontend/ios` differs from the installed ZIP (`1c7189f4`, R) only by `PrivacyInfo.xcprivacy`, which has no runtime effect. Either install an Xcode 26 build of R2.1 in place (so the device carries the declaration), or record the installed ZIP. That is the iMac's and coordinator's call. The declaration matters for the App Store archive, which is built from the final release in any case.
  - If the coordinator asks for one, each phone does a benign generated-image upload.

## 4. Old-client compatibility

The web is unchanged, and the phones run R's client, which equals R2.1's except the iOS manifest.

| Area | What a client sees |
|---|---|
| F1 | Post videos with a cover now publish after automated screening instead of waiting for a person. No client change |
| F2 | A same-bytes re-upload within 24 h succeeds instead of `media_upload_transient` ("please retry") |
| 062 | `/health` only; no client reads it |
| Migration 21 | Every client in R already has the Sign in with Apple control (703 client). It shows it only when both the build flag (`VITE_AUTH_APPLE_ENABLED`, on by default) and `/auth/providers` (`apple: true`) allow it (`authProviderVisibility.js`). No anon/authenticated client path exists on `oauth_identities` (the 31 Oct proof), so the REVOKE removes nothing a client uses |

## 5. Rollback

| What | How |
|---|---|
| **API** | Railway rollback to **the deployment active at P0** (expected **`8e384f6c-50c9-4910-8d6d-733d62256560`** = R `85b10e22`), with the release 2 `tools/rollback-api.mjs` pattern retargeted to that ID: it refuses any other target and refuses `446995f5`, `79b56524` and `4d2327da`, then waits for `/health` = `85b10e22`. Second fallback: release 2's rollback target `e192f47f-944f-4daa-a917-90f943774d8b` (`662e3cf2`). **Never `446995f5`, `79b56524` or `4d2327da`** |
| **Embed worker** | Railway rollback to its P0 active deployment (expected **`853c5a44-1dda-4418-b5a8-91d145f9b3ac`**, R). F1 returns (fail-safe holds) |
| **Web** | nothing deployed; nothing to roll back |
| **Migration 21** | §3.2: unset the `APPLE_*` variables first, then rollback `9df8429a…` (it refuses while any Apple token is stored). Rolling the API back alone leaves the column and Apple in place, which R tolerates |
| **Timers** | restore the two pre-change env copies (§3.6 step 2) |
| **`prod-pin`** | if the API is rolled back after `prod-pin` moved, the owner moves it back to `85b10e22` |
| **Legal** | nothing is activated; `activationAllowed=false` |

## 6. What this release carries (to verify live and close by ID)

| ID | What | State after this release, if the checks pass |
|---|---|---|
| F1 (PS-SAFE-API-906 surface) | a post video with registered covers auto-releases when every planned screen passes | verified live by S2 |
| F2 (PS-SAFE-API-912/906) | scan-part object keys carry a parent-upload tag | verified live by S3 |
| PS-MON-API-062 (P3) | `/health` knownContent `unchecked`, then a background readiness check | verified live by S1 |
| PS-STORE-IOS-703 (storage prerequisite, O-15) | migration 21; Apple offered | storage live; **703 itself stays open** until the iMac's full sign-in and revocation test (O-16 deletion proof; never accounts 28 or 30) |
| PS-SEC-DB-721 (iMac) | rollback lock-first | fixed-unverified on source; verified when 21's rollback file sha is checked at P0 (it is never run unless needed) |
| iOS PhoneNumber (P3, `store-forms.md` §3) | `PrivacyInfo.xcprivacy` declares it | resolved in source (`35b27392`); carried to the archive |
| F3 (ops) | dedicated node 22, both timers repointed, mail path proven | verified by §3.6 |

## 7. Limits and open items (none blocks the grant)

- **GitHub CI on R2.1 is not read here** (§1.4). `rel.mjs ci R2.1` at P0 is the gate.
- **The mail path** needs the owner's §2.C key. Without it, §3.6 steps 4-5 are not run.
- **Release 2.2** (coordinator, #1604): PS-SEC-DB-063 (lock-first in rollbacks 01, 04, 06, 11, 12 and 13, plus concurrent-writer proofs), the off-site backup with the website-only backup wording (LEGAL-SLIP-1), and android's #1603 checkpoint.
- **Owner follow-ups carried:** the root review of deletion requests 3 and 4, then O-16; the 036 restore proof; O-14.
- **No live verification happened here:** everything above is source, fixture or disposable DB. This proposal claims no owner acceptance.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-proposal-2-1.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-1/assembly-checks.txt
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-1/pgproofs.txt
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-1-source.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/store-forms.md
