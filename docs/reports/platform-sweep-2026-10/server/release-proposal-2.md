# PLATFORM-SWEEP Release 2 proposal, revision 2 (Round 3, the final release): server, client, iOS and the legal v2 notice

**Nothing is deployed or applied.**
- No migration has run on production.
- No environment variable, Cloudflare rule or Vercel deployment has been set or created.
- Nothing has been pushed to `main` or `prod-pin`.

Every production step below is the owner's, as **one** grant for the server's direct session.

**The release commit R is the commit that adds this file.** It is the head of `server/platform-sweep-r` at publication, and the release-source message names it as `source.commit`.
- R is the product commit **`154619f04ea51290246eb5eff0d6ca9a7f8e81c2`** plus one docs-only commit. That commit adds this proposal, `release-2/assembly-checks.txt` (rev 2) and `store-forms.md`.
- R gets the push CI run that `rel.mjs` requires, so **R is what is deployed**.

**Why a revision 2.** The first R `68c9945a` was never deployed: its CI was red (#1551, client-only). That stopped the grant session at P0, and the gate was not routed around. This R carries those fixes:
- android's CI fix `53483b81`, R3C-5/R3C-6 `6b725e84` and PS-UX-IOS-720 `8c76f501`, cumulative in client `cfb9e32d`;
- my 720 freeze and binding fold `8736a8b3`;
- one coordinator-approved catalog addition, the second interim privacy notice `release-2-interim`.

Everything else is `68c9945a`'s, unchanged (§1.3).

Criteria (pinned 28 Oct 2026):
- OWASP ASVS 5.0.0 L2 and MASVS v2.1.0;
- Apple App Review 1.2 / 5.1.1(v) and Play UGC / Child Safety;
- 18 U.S.C. § 2258A (REPORT Act) and the TAKE IT DOWN Act;
- the owner's triage decisions of 29 Oct and the child-safety addendum of 30 Oct (brief Parts 4 and 5).

## 1. The source

### 1.1 Inputs (coordinator approval for this turn)

| Input | Commit | Review |
|---|---|---|
| Server source | `8736a8b3fb4503856fb1c97f65daf38ebf98f821` (`server/platform-sweep`), the 720 fold of `7bff04a5` | iMac **review-pass #1575** (delta from `7bff04a5`, pass #1539/#1557). Earlier passes carry by source identity |
| Client source | `cfb9e32d53dfa8cdcbbcb335b7afb422701b31ab` (`android/platform-sweep`; it contains `8736a8b3`). Cumulative from `cc2bb412`: the CI fix `53483b81`, R3C-5/R3C-6 `6b725e84`, PS-UX-IOS-720 `8c76f501` | server **client-contract passes #1569 and #1579** (the earlier #1547 carries); iMac **client-parity pass #1580** |
| iOS source | `2f5ea072a27f21cf2c1786af13b683bcd01112d2` | server **ios-review pass #1442** |
| Legal v2 notice | `server/legal-v2-notice-web` **`4731119a`**, as in `68c9945a`: the legal files only, by path | unchanged |
| Interim privacy notice 2 | `coord/platform-sweep` **`b3524ff2`** `docs/reports/platform-sweep-2026-10/coordinator/legal-v2/interim-privacy-note-2.md` (sha256 `b8e6dfb3…`), with owner-approved v2 wording | coordinator approval for this turn: a catalog entry only |
| Portal dist | as rebuilt in **`b91c9bc0`**: `index-BLFM0ZT-.js` `181f2ed1…`, `index.html` `cecd82d1…` | the portal source is unchanged since `7bff04a5`, so the dist is current |
| Live API | `662e3cf2` = Railway `7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b` (release 1 receipt) | **re-read at P0** (§3.1) |
| Live web | Vercel `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM` from `4731119a` | re-read at P0 |

No outside investigation tree is included.

### 1.2 Assembly (first parent)

| Commit | What |
|---|---|
| `a89583f8`, `99db5fe3`, `6ecdd5d0`, `b91c9bc0` | release 2 rev 1's product commits, unchanged: client `cc2bb412`, iOS `2f5ea072`, legal by path from `4731119a`, the rebuilt portal dist |
| `68c9945a` | the rev 1 proposal (docs only). **Never deployed** (CI red, #1551) |
| `15143e9d` | merge `cfb9e32d`, **clean**. Its `backend-logic` equals `8736a8b3`, except `priv-portal-dist` (equals `b91c9bc0`) and `tests/legalRelease.test.mjs` (`4731119a`). `rora-frontend` equals `cfb9e32d`, except `ios/**` (equals `2f5ea072`) and `UpcomingPolicy.jsx` (`4731119a`) |
| `154619f0` | the catalog addition `interimNotices.release-2-interim`, below |
| R | this proposal, `release-2/assembly-checks.txt` rev 2 and `store-forms.md` (docs only) |

**`release.json`:** `8736a8b3`'s, with the same six v2 replacements as rev 1:
- `intendedSelection`;
- the two `documentHashes`;
- `effectiveDate` `2026-12-02`;
- the `UpcomingPolicy.jsx` binding `711c38a0…`.

The `verseNav.jsx` binding `373856b7…` comes from `8736a8b3`. `activationAllowed=false`.

**`catalog.json`:** `4731119a`'s, plus one `interimNotices` entry `release-2-interim` after `safety-checks-interim`:
- `kind` `privacy`;
- `appliesTo` the served `privacy:2026-09-05:067c5d437baa43d7`;
- the title "Further changes before 2 December 2026" and the 8 paragraphs exactly as the coordinator file;
- `sha256` `a555c602913f1f4a8953677f8b65ba28a06d7a4a4e21f7bdd068e1bdcd0405cb`, over the paragraphs joined by a blank line;
- `acceptance` `none`.

`documents`, `current`, `upcoming` and `safety-checks-interim` are unchanged. No document id, hash, binding or acceptance changes. The notice retires itself when v2 takes effect.

### 1.3 Tree checks (product commit `154619f0`; R adds only docs)

| Path | Tree | Equals | Files vs live `662e3cf2` | Files vs rev 1 `b91c9bc0` |
|---|---|---|---|---|
| `backend-logic` | `ad7a3f41…` | `8736a8b3`, except the 2 dist files (`b91c9bc0`) and `tests/legalRelease.test.mjs` | 294 | 2 (the freeze baselines) |
| `shared` | `e3e74a4f…` | `8736a8b3`, except `legal/catalog.json` and `legal/release.json` (§1.2) | 2 | 2 |
| `rora-admin-portal` | `587bf0b6…` | `8736a8b3` | 16 | 0 |
| `embed-worker` | `ceeb983f…` | `8736a8b3` | 8 | 0 |
| `infra` | `c373a48f…` | `8736a8b3` | 8 | 0 |
| `.github` | `c2843634…` | `8736a8b3` | 4 | 0 |
| `scripts` | `da2e5c60…` | `8736a8b3` | 4 | 0 |
| `rora-landing`, `rora-waitlist` | `b7f56922…`, `fa1f440d…` | `8736a8b3` | 0 | 0 |
| `rora-frontend` | `3bc5ff12…` | `cfb9e32d`, except `ios/**` and `UpcomingPolicy.jsx` | 499 | 15 (the client fixes) |
| `rora-frontend/android` | `67e061c2…` | `cfb9e32d` | 7 | 0 |
| `rora-frontend/ios` | `0342c257…` | `2f5ea072` | 10 | 0 |

- **Vercel guards** (`rora-frontend`, `rora-landing`, `rora-waitlist`): `git.deploymentEnabled: false`, all three.
- **R contains** live `662e3cf2` and `76f721a6`, the interim web commit `e3fe4906`, and every `4731119a` legal file by path. Nothing that is live is rolled back.
- **So the API, the embed worker and the web app all redeploy, and both phones install new builds.**

### 1.4 Assembly checks (all on R's product trees; `release-2/assembly-checks.txt`)

| Check | Result |
|---|---|
| Legal | **349/349** source bindings. `activationAllowed=false`. The CI integrity job's own command gives `{"bound":349,"activationAllowed":false}`. `checkLegalRelease` shows only the 4 inherited issues |
| Client build check | `check_go client-build-check`: go. On a git archive of `154619f0` in /tmp:<br>- `npm ci` on the exact lock `2105a67b…` (287 packages) and the ordinary `npm run build`, exit 0;<br>- operations isolation 17 files clean; operations contract 18/18; freeze **9813/9813**;<br>- Vite **2979 modules** (rev 1: 2980; `useVerseLeave.js` is now a re-export nothing imports);<br>- private-data-plane 94 text assets, **0 findings**;<br>- 23 prerendered public pages; `public-legal/privacy.html` carries both interim notices; 0 source maps.<br>The first run, made while vitest ran alongside it, logged 13 transient Vite dep-scan "Request is outdated" messages and still exited 0. Rerun alone: 0 messages, the same 9419171-byte assets. The rev 1 tree built twice gives 0 both times. Nothing committed |
| Frontend lint (CI job) | `npm --prefix rora-frontend run -s lint`: **0 errors**, 115 warnings (#1551's 18 errors are gone) |
| Admin Control Plane (CI job) | privilege phase1 144/144, phase2 33+63, phase3 4+20, phase4 15+30, `test:privilege` 29/29.<br>`test:command-panel-phase6`: **39/39** (#1551's failing tier test passes); parity 7/7 (61440 paired assertions); authority 51/51.<br>The portal build is not rerun: the dist is `b91c9bc0`'s and the portal source is unchanged |
| Backend Syntax Gate, Protected Data Codec | `check:syntax` exit 0; `test:protected-data` 80/80 |
| Whole backend vitest | **3696/3696, 807 files** (placeholder env, as CI) |
| Security node suites (as CI) | `infra/release/ciGate.test.mjs` **11/11**. Disposable `postgres:17`, all pass: `childSafetyL1Evidence` 28, `heldTexts` 20, `accountDeletionReview` 11, `takedownRequests` 16, `leastPrivilegeGrants` 10, `auditReaderRole` 19, `parentLinks` 19, `parentControls` 30, `ageSignalSequences` 11 |
| CS migration proofs (not in CI) | Carried from rev 1: the SQL and backend code are byte-identical to `68c9945a`, and `backend-logic` differs only in the two freeze JSON files |
| Secret scan | The scanner self-test passes; the regression-database config test passes. `scripts/security/scan-secrets.mjs --path` on the 31 files added or changed since `68c9945a`: **0 findings**. The tracked and history scans of `68c9945a` passed in CI (#1551). The whole-tree scan is not run here because it reads `docs/parking*` |
| Step L | `legal-notice-record.gen.mjs` regenerated from R's catalog gives the **same** `8c458637…` and `f7b1afa9…`. The disposable proof 10/10 carries |
| **GitHub CI on R** | **NOT READ from rora-Server.** Relay turns have no GitHub token (#262: `GITHUB_TOKEN` is for the grant only). Every CI job's command is reproduced above and passes. **`node infra/release/rel.mjs ci R` at P0 is the gate**, and it records the run IDs. If any job is red, the session stops, as at #1551 |

## 2. Owner prerequisites (before the grant session writes anything)

**A. Railway variables on the API service.** Names only; the owner sets the values; the session checks names with `rel.mjs envnames`.

| Name | Set | Value / note |
|---|---|---|
| `RORA_ERROR_TRACKER_DSN` | **set** (owner decision 034) | the Sentry DSN, now in `backend-logic/.env` as `SENTRY_DSN` (grant-only, #262). Inert if absent |
| `RORA_ORIGIN_LOCK_SECRET` | **set with the Cloudflare rule (B)** | G-0 / PS-SEC-INFRA-047. At least 32 random characters. Inert if absent. Once set, the API answers `403 origin_not_allowed` to any request without the header, except `GET/HEAD /health` and `/internal/*` |
| `RORA_TAKEDOWN_ALERT_EMAIL`, `RORA_MAINTENANCE_ALERT_EMAIL` | optional | both fall back to `RORA_MEDIA_ALERT_EMAIL` (live: the platform mailbox `rora-contact@rorasocial.com`) |
| `RORA_PUBLICATION_GATE` | check the name only | 002: `observe` is now refused in production (the gate enforces), so no change is needed |
| Release 1's L1 variables | unchanged | `ARACHNID_SHIELD_*`, `RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY`, `RORA_CHILD_SAFETY_ALERT_EMAIL`, `RORA_MEDIA_ALERT_EMAIL`: names re-checked at P0 |

**B. Cloudflare (G-0).** One Transform Rule (modify request header) on the zone, for requests to `api.rorasocial.com`: set `x-rora-origin-auth` to the same value as `RORA_ORIGIN_LOCK_SECRET`.
- **Order:** create the rule first, then set the variable. The deploy picks the variable up.
- **Why:** a variable without the rule refuses every request. A rule without the variable is harmless: the inert lock strips the header.
- **Removing the Railway edge route** for `api.rorasocial.com` is an owner setting. It is proposed, not required.
- IP Geolocation and the visitor location headers are ON (owner, 30 Oct). They are proven in the smoke test (§3.7).

**C. Grant-only values (#262).** `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY` (Cloudflare R2, bucket-scoped), `GITHUB_TOKEN` (read-only) and `SENTRY_DSN` are in `backend-logic/.env` on rora-Server. In the grant session they move to:
- an `rclone` remote config, mode 600, for the off-host backup to the bucket **`offsite-backups`** (036, §3.8);
- `~/.config/rora-release/github-token`, mode 600, for `rel.mjs ci` and `deploy`;
- the Railway `RORA_ERROR_TRACKER_DSN`.

Each is then removed from `.env`. Never printed.

**D. Never press the Railway dashboard Deploy.** `prod-pin` is protected and equals `662e3cf2`. Only the guarded SHA method below deploys.

**E. Owner facts still open** (UNKNOWN (owner supplies)):
- **The embed worker service** (Railway service `rora-embed`, `adorable-analysis-production.up.railway.app`): its source/branch setting and deploy trigger. `rel.mjs deploy` targets only the API service.
- **O-4:** the backup destination; R2 is presumed from the grant inputs.
- **O-15:** Sign in with Apple provider setup; 703's full sign-in proof waits for it.
- **O-16:** the disposable deletion account.
- **O-6, O-9, O-10** (legal facts) and **O-17/O-18** (testers, reviewer account): Round 3/4 items, not blocking this deploy.

**F. LEGAL-SLIP-1 (coordinator/owner decision before §3.8 step 2; it does not block the API deploy).** The v2 Privacy Policy (noticed, effective 2026-12-02) p10 says the daily recovery copies are stored on the same server as the database, kept "at most one copy for each of the last seven days", and "would not survive the loss of that server". Its p8 names OVH as holding the recovery copies, and names Cloudflare only for networking, CDN and geolocation. The off-host copy in §3.8 (runbook §3: a Cloudflare R2 bucket, lifecycle at least 30 days) makes those sentences untrue from the day it runs.
- The data is encrypted to the owner's offline key, which Cloudflare never holds.
- Brief Part 4 Round 3: check the shipped behaviour against the noticed texts, and correct before the effective date rather than activate text that overpromises.
- Options:
  1. run the off-host copy now, and publish a corrective notice before 2 December (a further interim notice plus a v2 text fix with its own notice): **recommended**, because a dead VPS currently loses everything (C1);
  2. delay §3.8 step 2 until the text covers it.
- Either way the release-2 interim notices are unaffected, and the served `2026-09-05` policy says nothing about backups.

## 3. Production steps, in order (the owner-granted direct session)

### 3.1 P0 (read-only)

- **API:** `/health` `deployedSha` (expected `662e3cf2…`), workers ok.
- **`rel.mjs rail`:**
  - record the API's **active deployment** (expected `7078c707…`, SUCCESS, `canRollback`). **That deployment is this release's API rollback target**, whatever it is at P0;
  - exactly one deploy trigger, branch `prod-pin`, with `origin/prod-pin` = the live commit;
  - the variables fingerprint;
  - the embed worker service's active deployment and source (§2.E).
- **`rel.mjs envnames`:** every §2.A name.
- **R:**
  - `origin/server/platform-sweep-r` head = R;
  - §1.3's trees (`git rev-parse R:<path>`);
  - `git diff --name-only 154619f0 R` lists only `docs/reports/platform-sweep-2026-10/server/` files;
  - `checkLegalRelease` = the 4 inherited issues;
  - **`node infra/release/rel.mjs ci R` is green for every job**: Rora Baseline Checks (Frontend Lint And Build, Admin Control Plane, Backend Syntax Gate, Protected Data Codec), Secret Scan (both jobs) and Rora Backend Suites (vitest, Security Node Suites, Legal Artifact Integrity). Record the run IDs in the receipt. If CI can't pass, the owner decides; the gate is never routed around.
- **The live web:** production is still `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM`. If not, record what it is and use that as the §3.5 guard and rollback.
- **Catalog prerequisite reads:** as rev 1. BEGIN TRANSACTION READ ONLY; names and counts only; the scripts in `evidence/catalog/`:
  - `r014-unknown-age-counts.mjs` (the owner confirms their everyday account has a birthday);
  - `r2-1301-fence-prereq.mjs`, `r011-held-prereq.mjs` (11);
  - `d2-takedown-prereq.mjs`, `r012-copy-removal-prereq.mjs` (06);
  - `r031-hold-reasons.mjs` (09);
  - `r002-missing-jobs-prereq.mjs` (08);
  - `r2-grants-plan.mjs` (10: must equal the 30 Oct plan);
  - `r904-settings-guard-prereq.mjs`, `r904-settings-fence-prereq.mjs` (13);
  - `r048-audit-role-prereq.mjs` (14);
  - `cs1-parts-prereq.mjs` (15);
  - `cs6-verdicts-prereq.mjs` (16);
  - `cs2-report-call-prereq.mjs` (17);
  - `cs3-dm-preservation-prereq.mjs`, `cs3-grooming-prereq.mjs`, `cs3-media-refs-prereq.mjs` (18);
  - `cs6-g1g2-prereq.mjs` (19 and 20);
  - the 05 fixture comparison;
  - **the legal notice record** (r5/r6, `/legal/upcoming`, 30 days, no events).

`essential.account_deletion: failed` on `/health` is the known copy-review stall (PS-DEL-API-008/009). The release ships its fix; it is not a P0 mismatch.

### 3.2 Migrations 05-20

Release 1's 01-04 are live and unchanged. Each file is verified by sha256 against R first. Each is applied in its own transaction with `lock_timeout 5s`; a lock wait fails fast and is retried. Each is verified on the live catalog before the next.

**All are SENSITIVE and pre-approved (owner A3), except 08 (not sensitive).**

**Apply before the backend deploy:** 05, 06, 07, 08, 09, 11, 12, 13 (after 12), 15, 16, 17, 18 (after 01/04), 19, 20 (after 19). **10 and 14** may run any time; no code depends on them.

| # | File `PLATFORM_SWEEP_…` | sha256 | Rollback sha256 | Sensitivity, locks, backfill | Prerequisite and after (D-066 = a read through `service_role`, the backend's runtime identity) | Entry |
|---|---|---|---|---|---|---|
| 05 | `2026-10-29_05_account_deletion_review.sql` | `1bb4d4bbf8dc0f0a3f75cd212aae35da179de13503ecaf1e74beb9713bad593f` | `eebf436822741082019fc5de6ff0099235a104c65e1f03e2e7f44df7bb3304b1` | **SENSITIVE:** the root-only copy review can open a `privacy_request` task, bounded to open deletion requests and active root accounts. 3 functions; no table or row change; no backfill | **Before:** the 3 names are absent; the fixture equals live. **After:** `has_function_privilege` service_role true, anon/authenticated false. The portal review loads for request 3 | round2 §1.4 |
| 06 | `2026-10-29_06_takedown_requests.sql` | `daa0e427622be4a50a4150163b7348714c4e270883d5d53b7c556f04948de8ee` | `3adaea7980839804dbe0281af3d228257088d1736ecd8a8b2379f79138f56c2d` | **SENSITIVE (legal):** TAKE IT DOWN notices are kept with no DELETE grant and frozen fields; requester personal data; 4 new tables. The rollback **refuses while any notice exists** (keep the records; roll back code only) | **Before:** `takedown_requests`, `takedown_removal_runs`, `takedown_removal_hashes`, `takedown_removal_work` and both index names are free. **After:** RLS on; service_role SELECT/INSERT/UPDATE, no DELETE; the trigger. **D-066:** `GET /takedown-requests` (empty) plus service_role reads of the 3 removal tables | round2 §4.3, §48.6, §49.4 |
| 07 | `2026-10-29_07_age_signals_time_zone.sql` | `7088adc0424d65a5c070af712b8513e4e5daf289a7b7256f8094ca227912a1de` | `5722d1fa5f9924d44f942ed7b2f61d384e0ef771af0eb842626d892252f35c5e` | **SENSITIVE:** age data about possible minors; 2 new tables, a function, 2 `push_installations` zone columns (nullable, catalog only) | **Before:** both `to_regclass` are NULL; no zone columns. **After:** RLS, grants, the CHECKs; `reset_account_age_signal_v1` EXECUTE for service_role only; 0 unclassified FKs (both PURGE). **D-066:** `SELECT count(*)` on both tables | round2 §16.6 |
| 08 | `2026-10-29_08_missing_media_jobs.sql` | `47ff444050005441e5b3eb02786b16e94722161e566438b36ed05d29f593101b` | `63c718632c6705d57f6328366f9c9d79640855a5963446a45ad8473b9ec0c915` | not sensitive: one read-only keyset function | **After:** `held_subjects_missing_media_jobs_v1` EXECUTE for service_role only | round2 §12.3 |
| 09 | `2026-10-29_09_store_age_hold_reasons.sql` | `7a31cf6a00d5a378788ac9c45bb220cd713904998ac870a2f498f79a4f629442` | `6d36d199a510aa45380725d319647328d8b3942509816382a3f8f938e7e33f16` | **SENSITIVE:** 3 new hold reasons, plus 1 function lifting one of them; replaces one live definition (it refuses on drift) | **Before:** re-read the definition; the five-reason list occurs exactly once. **After:** the eight-reason list; `release_store_signal_unrecorded_hold_v1` `prosecdef`, service_role only | round2 §16.6 |
| 10 | `2026-10-30_10_least_privilege_grants.sql` | `a267c25dbcc5670b6948d2a11192c9a3bd563e70a6ffcf9acb23561c13af6286` | `3f0c812c9ade531597c0d92b3e659ebc46be30ebdc6198eb6409c6c97cc2ad68` | **SENSITIVE (grants on existing tables):** revokes anon/authenticated DML and anon EXECUTE that no client needs (004/016/017); service_role unchanged; drift guard | **Before:** `r2-grants-plan.mjs` equals the 30 Oct plan; any difference means re-generating, never editing. **After:** 162 kept rows; no TRUNCATE/REFERENCES/TRIGGER for anon/authenticated; 5 helpers lose anon EXECUTE. **Runtime:** a service_role read and write on one touched table in a rolled-back transaction, plus `/health` | round2 §22.2 |
| 11 | `2026-10-30_11_held_texts.sql` | `34adac572a5a330a1d09412652f3447ddf389920d3f110c9787f2d1487e046f2` | `ae34d544fcbe8b108e871e755cef01868116aee0f9bffd82a9bbcac7e52e3934` | **SENSITIVE:** users' undelivered text for moderator review, its 1-year decision records, and the receipt-table fence triggers. Table and fence in one transaction | **Before:** `held_texts` absent; the 3 receipt tables and tombstones exist; no `held_text_receipt_fence` trigger. **After:** columns, constraints, indexes, RLS, grants, the 4 triggers. **D-066:** service_role read | round2 §31 (line 1627) |
| 12 | `2026-10-30_12_parent_links.sql` | `1ebb52d72191df210cc5de67ebb22baa7ca08b3a7a0b8f282ddd689104e78f24` | `87884055e5b73ab8fe2dc27e4cfe224834b444bd029bde55f57f26a08b8d51bb` | **SENSITIVE:** relates a known minor's account to a parent account and logs both sides; 2 tables, service_role SELECT only, changes through `parent_link_apply_v1` (definer) | **After:** RLS, no policy; anon/authenticated nothing; the function service_role only. **D-066:** service_role SELECT on both tables | round2 §33 |
| 13 | `2026-10-30_13_parent_controls.sql` | `1c87f91847eab4d44e61c7b343aa8b93bf86e8d48bc0b97504a3b04ce9645d77` | `e979ea958b324bd4b1325b775fb169a82d88cc4a6ddd743c972b0e8354d5cb36` | **SENSITIVE:** parent controls, and it **replaces one branch of the live settings save** every settings write uses (it refuses on drift; the rollback restores the text) | **Before:** re-read the guard (`1a77f191…`), the save function (md5 `f4f6a57f…`, CR-free) and the hold function. **After:** the controls tables and functions; **D-066** service_role reads | round2 §48.6 |
| 14 | `2026-10-30_14_audit_reader_role.sql` | `4340564455e4b15c4c34ad419ea9597db0d2a73c0d226b91b005c608c451eb9e` | `56cd35d279d0a1665d4d0028c858f05f575db0e728b4ff30bb39c30ece32c3c1` | **SENSITIVE (auth):** a new login role `rora_audit_ro` (NOINHERIT, 3 connections, read-only counts) and its schema | **Before:** role and schema absent (its DO block refuses otherwise). **After:** the owner runs `\password rora_audit_ro` and writes `~/.config/rora-sweep/audit-db.env`, then `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1 node evidence/catalog/r048-audit-role-verify.mjs` → `pass: true` (incl. the D-066 read of `countable_columns`) | round2 §41.1 |
| 15 | `2026-10-30_15_scan_parts.sql` | `dab83d6ae995897f7f824764a509274bf33c669bab9e5170f3dd1e8b898fa282` | `40a8ec51c8f1611cb458dae6ef14a1d1eba5fd2562074cb252a37d4ebca63fe2` | **SENSITIVE:** replaces the hold builder (md5 `aef433f5…`, refuses on drift) and adds a new FK to `rora` (deletion manifest entry ships with the backend) | **After:** tables, RLS, grants, the 3 functions. **D-066:** service_role SELECT on both tables and EXECUTE of the expansion; `tests/accountDeletionManifest.pgproof.mjs` against live | round3 §3.3, §5.3 |
| 16 | `2026-10-30_16_known_content_verdicts.sql` | `94c834f07af65054919a517e2c0794b9c23a23c7f3b05eaa450f32622bc2bd39` | `e36ee26e17aab8a0fad64bfbb62a8566c7e20301e9bf36000532b56ca107570b` | **SENSITIVE:** the L1 verdict cache and the matched-part digest index; reads child-safety evidence digests only; nothing existing changes | **After:** the catalog check. **D-066:** `known_content_clearances_v1` and `known_content_prior_match_v1` as service_role | round3 §7.4, §18.6 |
| 17 | `2026-10-31_17_report_call_context.sql` | `f1f6219b1714b2e42cc8a5048b9377dbe2f91b8c55ded438d9041bc7ec581530` | `5bbda34f54a9e64039c81cdb8479d60b415fc81c8851cab08db7d595c81d8bdf` | **SENSITIVE:** a new table and function on the reports path (call details snapshot); the rollback renames the table aside | **After:** table, RLS, grants, EXECUTE. **D-066:** `readReportCallContexts`, and `record_report_call_context_v1` on an unknown report → `report_unknown` | round3 §10.4 |
| 18 | `2026-10-31_18_child_safety_conversations.sql` | `fa36dc918eb42559db774e9bb4a6cf2dcb6aa156fc92315ca0ef9cb2f2630c91` | `5a6030d78e98281c51946735a5da192e902fecd4c3dc2cb1005442e394ced241` | **SENSITIVE (child-safety evidence, legal hold):** CS-3 preservation and `child_grooming` (a reason CHECK superset; the restricted set from its live md5 `feff0b11…`); 2 exception-guarded triggers on existing tables; the rollback keeps rows (renamed aside) | **Before:** the `cs3-*` reads and the restricted-set md5. **After:** 4 tables, RLS on, no API privileges; 2 triggers; the retry EXECUTE for service_role. **D-066:** `retry_child_safety_conversation_preservations_v1` (counts), plus a direct read of each table (refused, 42501) | round3 §12.2, §16.4, §18.6 |
| 19 | `2026-10-31_19_owner_held_media.sql` | `e8fb44ffa8b4a399a20703e4074d495fbc773a2606e36fd560d04b48daab55e7` | `097b72ae0d931284f5c439be3e1f3a7125bc8b2c4632f6c37b28e0f421d701b8` | **SENSITIVE (media byte authorization):** adds access only for the owner, only while the check is open; replaces `authorize_owned_media_v4` (refuses unless md5 `d341e136…`) | **After:** md5 `1592aaed67aacbe012d5030725b3fbe1`; the helper and v2 EXECUTE for service_role only. **D-066:** one service_role call of v2 | round3 §14.3 |
| 20 | `2026-10-31_20_screening_failed.sql` | `5de99954df73aa26d33f5c1054c56e21ce4d88a9d8d7d6ce7331a4602f44b6e3` | `f79daf2017f71f25c8b22af7e05509af0d897d69b798e04e96e845d67dd7f7e3` | **SENSITIVE:** a widened constraint on an existing table (`failed`) and the media-safety writers; only withholds; after 19 | **Before:** the six live md5s (it refuses otherwise). **After:** the constraint lists `failed`; the patched md5s (fail_job `17d6d2ab…`, apply `d1dbb3a6…`, others per round3 §15.3); the new function EXECUTE for service_role and `rora_media_worker` only. **D-066:** a worker-role `media_safety_fail_job_v1` on a non-existent job → `stale` | round3 §15.3, §18.6 |

**Destructive steps:** none of 05-20 drops a table or deletes rows on apply. The rollbacks are data-preserving (rows kept or renamed aside; 06 refuses while notices exist). The off-host backup (§3.8) is still taken first, as the restore point.

### 3.3 Backend deploy (the guarded SHA method)

`node infra/release/rel.mjs deploy R <the API deployment active at P0> <the live sha at P0>`, expected:

`node infra/release/rel.mjs deploy R 7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b 662e3cf2f48468b657189c424bf9c95a12ab5f41`

- The in-repo tool: sha256 `83ab9619…` on R.
- Guards: the CI gate on R; variables unchanged during the deploy; unrelated services unchanged; exactly one `prod-pin` trigger; then `/health`.
- The dependency lock is 025's (`c71cf5a5…`, `npm audit --omit=dev` 0). Railway runs `npm ci` from it; there is no install in the session.
- The committed portal dist ships inside the API.

### 3.4 Embed worker deploy (after 15 and 20)

Deploy R's `embed-worker` to the worker service by SHA. It carries:
- the CS-1 parts path (PDF, audio and video stills through L2);
- the post-video covers;
- the G2 `decision.exhausted` flag.

**Method:** UNKNOWN (owner supplies), §2.E. Use the same `serviceInstanceDeployV2`-by-SHA call with the same guards, or the owner deploys it from R.

Until it deploys, the old worker holds an admission with parts for a person. That fails safe.

### 3.5 Web deploy (Vercel, deliberate; `rora-frontend` changed)

One production deployment of R:
- `gitSource {github, repoId 1120928789, ref server/platform-sweep-r, sha R}`;
- the `w1-deploy.mjs` pattern of the interim and v2 releases, guarded on production still being the deployment read at P0 (expected `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM`).

**Verify (passive, both hosts):**
- the bundle has the v2 ids;
- `/privacy` shows **both** interim sections (`safety-checks-interim` and `release-2-interim`, "Further changes before 2 December 2026");
- `vercel inspect` shows sha R.

**Rollback:** promote the P0 production deployment. Deploy the web **after** the API: the new client's typed responses come from the new API.

### 3.6 Step L: the legal v2 notice record (after the API deploy; SENSITIVE legal)

**Why after the deploy:** the public catalog route shows an upcoming pair only if the running build's catalog carries it. Release 1's catalog doesn't, R's does.

**Today:** `legal_upcoming_notice` names r5/r6 with no events, so the site shows the dateless sentence. The table references `legal_documents(id)`, which is append-only by trigger.

**The files** (`release-2/`, generated from R's reviewed catalog by `legal-notice-record.gen.mjs` `950988da…`):

| File | sha256 |
|---|---|
| `legal-notice-record.sql` | `8c45863739b84942851b42de5b1b154827e1445a47ff9f5edf02127ef79b3a2b` |
| `legal-notice-record.rollback.sql` | `f7b1afa950abfefe9326e8f5941e89ddab55c8599a2456830edf932631d0d686` |

**What it does,** in one transaction under the `rora-legal-schema-release` advisory lock:
1. Inserts the two v2 documents into `legal_documents`, drift-checked (an id with different text → `immutable_policy_drift`).
2. Refuses unless the record is still exactly r5/r6, `/legal/upcoming`, 30 days, no events.
3. Points the record at the v2 pair with **`notice_interval_days = 31`**.
4. Calls `record_legal_notice_v1('2026-10-31T15:47:40Z', '2026-10-31T15:49:18Z')`, which **derives** the date.
5. Rolls back unless the derived `effective_date` is **2026-12-02**.

**Why 31 days:** with the default 30, the function derives **2026-12-01** (15:49:18Z + 30 days, rounded up to the next midnight; proven in the counter-case). That contradicts the notice already published and emailed ("effective 2 December 2026") and `release.json`. The notice actually given is 31 days, so 31 is the true interval.

**Proof:** `legal-notice-record.pgproof.mjs` **10/10** on disposable `postgres:17`, with the real `2026-09-06` assent-authority and catalog-seed migrations and `2026-09-09_legal_upcoming_notice`:
- the baseline;
- the 30-day counter-case (2026-12-01);
- the forward step (v2, 31 days, the events, 2026-12-02);
- the stored texts hash to the catalog;
- service_role reads the record (the runtime identity); anon and authenticated get 42501;
- a re-run refuses with no change;
- the rollback restores the record exactly, with the document rows kept;
- a rollback re-run refuses, and forward after rollback works;
- a drift refusal leaves the record untouched.

**Run:** `psql -v ON_ERROR_STOP=1 -f legal-notice-record.sql`, after checking its sha256.

**Verify:**
- `GET https://api.rorasocial.com/rora/main/legal/catalog`: `upcoming` = the v2 pair with `effectiveDate` `2026-12-02`, `publishedAt` 15:47:40Z, `notifiedAt` 15:49:18Z;
- `/privacy` and `/legal/upcoming` on both hosts state "take effect on 2026-12-02".

**Rollback:** `legal-notice-record.rollback.sql` restores the old record. The two document rows stay; nothing reads an unselected document. **This activates nothing:** `activationAllowed=false`, and activation is Round 4 (058's ordered activation).

### 3.7 After the deploy (smoke and owner-run checks)

**Smoke:**
- `/health` `deployedSha` = R, workers ok.
- **Cloudflare headers:** the API receives the country and region headers. `/rora/main/auth/signup/mode` reports available from an approved country; header values are not logged per user.
- **G-0** (if set):
  - a direct request to the Railway edge (`curl --resolve api.rorasocial.com:443:<railway edge>`) → `403 origin_not_allowed`;
  - through Cloudflare → 200;
  - `/health` direct → 200.
- **Portal screens load:** Deletion requests, Takedown requests, Held text, Safety, Parent links.
- **Benign media:** a benign generated MP4 with a colour-square cover in a test Verse is released after Vision screened both (CS-1).
- **No min-version floor:** `/rora/main/app/version-policy` answers `minimumVersion` null (057).

**Deletion (008):** requests 3 and 4 complete through the root review (round2 §1.5), by the owner as root. Then the **O-16** proof: the owner's disposable account, on an emulator or android's isolated browser profile; never accounts 28 or 30.

**Audit role (14):** the owner steps in §3.2.

**Legal timers on rora-Server (041 `absence_and_removal`):** in `~/.config/rora/legal-case-watch.env`, set `RORA_LEGAL_ALERT_SEND=true` and `RORA_LEGAL_ALERT_TO` to the platform mailbox. Do **not** remove `~/projects/rora/backend-logic/.env`: the legal timers need it (round2 §42.4, owner decision pending). Only the #262 grant-only values leave it.

**`prod-pin`:** moved to R after `deploy-verified`, so the dashboard can only redeploy what is live.

### 3.8 Backups (036; off-host copy on the data host, per `infra/vps/recovery-runbook.md` §3)

1. On the **data host** (the OVH VPS): write `/etc/rora-recovery/rclone.conf` (mode 600, root) with the R2 remote (§2.C), using a write-only or no-delete credential. Add `offhost` = `{"rcloneRemote": "<remote>:offsite-backups", "rcloneConfig": "/etc/rora-recovery/rclone.conf", "verify": "download"}` (or `"list"` for a list-only credential).
2. **After the LEGAL-SLIP-1 decision (§2.F):** run `sudo infra/vps/install-recovery.sh` from R, then `sudo systemctl start rora-recovery.service`.
3. Confirm `jq '.offhost.state, .review' /var/lib/rora-recovery/status.json` shows `"copied"` and no review.
4. Set the bucket's lifecycle rule to at least 30 days (the runbook; O-4). The VPS never deletes off-host objects.
5. **Before the migrations,** record the newest recovery point (local or off-host) as this release's restore point.
6. Run the restore proof on another host (runbook §4; rora-Server has Docker), with the owner's key from the password manager. The key never goes to the VPS.
7. Write the receipt in `evidence/`. Set `keyRecoveryTested: true` only after the proof passes.

Steps 1, 3 (if step 2 ran) and 5 run before §3.2. Steps 6 and 7 may follow the deploy. If the decision in §2.F is to delay, step 5 uses the newest local point and steps 2-4 follow the text decision.

### 3.9 Phones

Under `phones-available`, both phones build R and install in place, with a fresh preservation read and a safe stopping point.
- **Android:** a guarded build of R's client on the exact lock.
- **iPhone:** an Xcode 26 build of R, with `rora-frontend/ios` = `2f5ea072`.
- **Install proof:** each phone does a benign generated-image upload (L1 and L2 pass).
- **Not in this release:** the store builds and records (Round 3 registration) and Sign in with Apple (O-15).

## 4. Old-client compatibility

The phones run the base client `ccee4b3f` until they install R. The web changes with §3.5. Between the API deploy and the installs:

| Area | What an old build sees |
|---|---|
| Text screening (011) | Refused or held text is never delivered unscreened (server-side, fail closed). An old build shows its generic send failure instead of "This message can't be sent" |
| CS-1 | Off-list types and `file_too_large_to_check` are definite 400s. An old build shows its generic file error and does not resend |
| CS-6 | An old build may still show its old "Checking media…" label. A `failed` admission renders as a not-delivered message. The recipient side is server-side and unchanged |
| Minor mode, CS-5 | An account with no birthday is in minor mode (protective) until the new build's sign-in prompt collects it. The r014 count at P0 sizes this, and the owner confirms their own account |
| Age and country gates | **Age (031, 901, 902):** without a store signal the birthday decides; gated states refuse 16-17 sign-up; the birthday is locked. **Country (905):** sign-up only from the 12 countries. Existing accounts are unaffected. Old builds show a generic sign-up error |
| 057 | No floor, so no `update_required` and no old build is locked out. The floor is set at the seal, when store versions exist |
| 904 parent links, CS-2 in-call report | New features: old builds have no screens. The call rule (16-6b) is enforced at join for every client |

Nothing in that window is unsafe; the phones install as soon as `phones-available` allows.

## 5. Rollback

| What | How |
|---|---|
| **API** | Railway rollback to **the deployment active at P0** (expected `7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b` = `662e3cf2`, release 1). Second fallback `c2a5d425` (`76f721a6`). **Never `446995f5`, `79b56524` or `4d2327da`** |
| **Embed worker** | its P0 active deployment |
| **Web** | promote the P0 production deployment (expected `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM`) |
| **Schema** | Roll back code first. The new objects are additive or strictly narrower, and the old API calls none of the new functions. If a schema rollback is needed: the paired rollback files in reverse order (20 → 05), each verified by sha256. All are data-preserving; 06 refuses while any notice exists (keep the records) |
| **Step L** | its rollback file |
| **Backups** | the off-host copy is additive: remove the `offhost` key to stop it. Off-host objects are never deleted by the VPS |
| **Legal** | nothing is activated |

## 6. What this release carries (to verify live and close by ID)

Everything in rev 1 §6, plus:

**Server** (fixed-unverified on source; detail in `phase3-round2.md` and `phase3-round3.md`):

| Area | IDs |
|---|---|
| P0 | 008 (deletion review; requests 3 and 4), 011 (text filter, refuse and hold), 012 (TAKE IT DOWN backend), 906 (CS-1) |
| Moderation | 010/B1, 002 |
| Age, minor mode, gates | 014 (follow rule 16-6, feed, discovery), 031, 902, 903, 901, 904, 905, 047/G-0, 907 (CS-2), 908 (CS-3 and `child_grooming`), 910 (CS-5) |
| CS-6 and calls | 912 subset (verdict cache, forward reuse, G1, G2, send states), 911 groundwork |
| Operations and hardening | 057, 004/016/017, 015, 022, 023, 025, 032, 045, 054, 034 (Sentry), 048, 055/021 (CI and `rel.mjs`), 036 (with §3.8), 717 server half |
| Legal | 042: the v2 notice record (§3.6), the interim notice `safety-checks-interim` carried, and **`release-2-interim`** (new in rev 2) |

**Client** (android `cfb9e32d`):
- every item in `r3-client-source.md` (703 client, the 012 form, 030, 409, 400, 402, 401, 408, the F round including 413/716);
- the R3C corrections;
- **the release-2 CI fix** (lint; the audience shell owns Leave);
- R3C-5/R3C-6;
- **PS-UX-IOS-720** (the operator-only opt-out in VerseNav).

**iOS:** 700, 701, the 031 bridge and the scroll hold.

**Close by evidence at this release:** 414-418, 035, 043, 051.

## 7. Limits and open items (none blocks the grant)

- **GitHub CI on R is not read here** (§1.4). `rel.mjs ci R` at P0 is the gate. The coordinator may confirm the run IDs beforehand (android can read Actions).
- **LEGAL-SLIP-1** (§2.F): the v2 backup text vs the off-host copy. A coordinator/owner decision.
- **Store forms:** proposed answers in `store-forms.md` (Play Data safety, App Privacy, both age questionnaires, UGC, review notes, URLs). New P3 for the iMac: the optional TAKE IT DOWN phone number is not in `PrivacyInfo.xcprivacy`.
- **Owner facts:**
  - the embed worker's deploy method;
  - O-4 (the R2 bucket `offsite-backups` is presumed from the grant inputs);
  - O-15 (703's full sign-in proof waits);
  - O-16;
  - O-6, O-9, O-10 (the remaining `release.json` requirements: Round 4).
- **Not in release 2:**
  - CS-4 (waits for NCMEC's interface);
  - CS-6 items 1 and 5, CS6-ROOM-RETRY and CS6-HUB-RELEASE-RECEIPT (after release 2);
  - the Discord avatar import (post-seal).
- **Copy notes:** R3C-4 (P3, Verse group threads); the P3 Fast Refresh warning in `commandPanelAudienceSections.jsx`.
- **Environmental:** the `accountCopyReview` proof needs an external database. Two chunk-size warnings (client and portal) are inherited.
- **No live verification happened here:** everything is source, fixture or disposable DB. This proposal claims no owner acceptance.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-proposal-2.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2/assembly-checks.txt
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/store-forms.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2/legal-notice-record.sql
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2/legal-notice-record.rollback.sql
