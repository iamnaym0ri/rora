# PLATFORM-SWEEP Release 2 proposal (Round 3, the final release): server, client, iOS and the legal v2 notice

**Nothing is deployed or applied.**
- No migration has run on production.
- No environment variable, Cloudflare rule or Vercel deployment has been set or created.
- Nothing has been pushed to `main` or `prod-pin`.

Every production step below is the owner's, as **one** grant for the server's direct session.

**The release commit R is the commit that adds this file.** It is the head of `server/platform-sweep-r` at publication, and the release-source message names it as `source.commit`.
- R is the product commit **`b91c9bc0e9decc16743611615a993e1920fb51b6`** plus one docs-only commit, which adds this proposal and `release-2/` under `docs/reports/platform-sweep-2026-10/server/`.
- Every product tree of R equals `b91c9bc0`'s (§1.3).
- R is the commit that gets the push CI run that `rel.mjs` requires: GitHub Actions runs on a push's head only, and `*-r` runs are never cancelled. So **R is what is deployed**, not `b91c9bc0`.

Criteria (pinned 28 Oct 2026):
- OWASP ASVS 5.0.0 L2 and MASVS v2.1.0;
- Apple App Review 1.2 / 5.1.1(v) and Play UGC / Child Safety;
- 18 U.S.C. § 2258A (REPORT Act) and the TAKE IT DOWN Act;
- the owner's triage decisions of 29 Oct and the child-safety addendum of 30 Oct (brief Parts 4 and 5).

## 1. The source

### 1.1 Inputs (coordinator approval for this turn)

| Input | Commit | Review |
|---|---|---|
| Server source | `7bff04a5208d3b596a9767588555051c91cccf03` (`server/platform-sweep`) | iMac **review-pass #1539** (a bindings-only delta from `60d18b34`, pass #1523). Earlier passes carry by source identity |
| Client source | `cc2bb412aac9d47ced8d639497f15286aff5d0a2` (`android/platform-sweep`; it contains `7bff04a5`) | server **client-contract pass #1547**, iMac **client-parity pass #1548** |
| iOS source | `2f5ea072a27f21cf2c1786af13b683bcd01112d2` | server **ios-review pass #1442**: the Declared Age Range bridge `2d7e8fe0` and the Settings scroll hold `fa7b653b` |
| Legal v2 notice | `server/legal-v2-notice-web` **`4731119aa62557c7877c88288c337040789803ab`** (coordinator-verified; live on the web since 2026-10-31T15:47:40Z as Vercel `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM`) | **legal files only, by path:** `shared/legal/catalog.json`, `shared/legal/release.json` (selection, documentHashes, effectiveDate and the UpcomingPolicy binding), `rora-frontend/src/pages/legal/UpcomingPolicy.jsx`, `backend-logic/tests/legalRelease.test.mjs`. **Nothing else** from that branch |
| Live API | `662e3cf2f48468b657189c424bf9c95a12ab5f41` = Railway **`7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b`** (release 1 receipt) | `/health` `deployedSha` `662e3cf2…` (passive read, 2026-10-31T16:14Z) |
| Live web | Vercel `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM` from `4731119a` (rorasocial.com, app., www) | legal-v2 notice receipt (`server/legal-v2-notice-web` `2734f987`) |

No outside investigation tree is included.

### 1.2 Assembly (first parent, on top of release 1's `ddc9724c`)

| Commit | What |
|---|---|
| `a89583f8` | merge `cc2bb412`. One conflict: `backend-logic/priv-portal-dist/index.html` (release 1's rebuilt dist vs the source's). Resolved to the source's exact dist, so this commit's `backend-logic` equals `7bff04a5`. R keeps release 1's docs and the iOS base reports. `backend-logic/test-codes.csv` is gone, as the server source removed it (022) |
| `99db5fe3` | merge `2f5ea072`, clean. `rora-frontend/ios` equals `2f5ea072`. Android changed nothing under `ios` |
| `6ecdd5d0` | the four legal files by path, below |
| `b91c9bc0` | the admin portal dist rebuilt from `7bff04a5`'s reviewed portal source |
| R | this proposal and `release-2/` (docs only) |

**Legal by path (`6ecdd5d0`):**
- **`catalog.json`:** taken whole from `4731119a`. `7bff04a5`'s catalog equals the interim web catalog `e3fe4906`, and `e3fe4906` is an ancestor of `4731119a`, so it is a clean superset: the interim `safety-checks-interim` notice plus the two v2 documents.
- **`UpcomingPolicy.jsx` and `legalRelease.test.mjs`:** taken from `4731119a`. Each was byte-equal to the base of that branch.
- **`release.json`:** `7bff04a5`'s, with exactly six string replacements:
  - `intendedSelection` = `terms:2026-10-31.r9:55c1b023719c72cc` / `privacy:2026-10-31.r9:9540fa379d3d13ba`;
  - the two `documentHashes` (`55c1b023…`, `9540fa37…`);
  - `effectiveDate` `2026-12-02`;
  - the `UpcomingPolicy.jsx` binding `711c38a0…`.
- Each of those values equals `4731119a`'s. Every other key and binding equals `7bff04a5` (= `cc2bb412`). `activationAllowed=false`.

**Portal dist (`b91c9bc0`):**
- `check_go admin-portal-build` → go.
- `npm ci` (102 packages; lock `3181c4b5…` unchanged) and `vite build` in `rora-admin-portal`. Only `backend-logic/priv-portal-dist` changed: `index-BLFM0ZT-.js` `181f2ed1…`, `index.html` `cecd82d1…`; the CSS `16fb74f3…` is unchanged.
- The old dist was stale: its newest commit `ef6d8c8a` predates the portal source `5cebeb43`, and it lacked `child_grooming`. The new one carries the TAKE IT DOWN screen, the held-text screen, the deletion review, the grooming label and every Round 2/3 portal change.
- No source maps.

### 1.3 Tree checks (product commit `b91c9bc0`; R adds only docs)

| Path | Tree | Equals |
|---|---|---|
| `backend-logic` | `15149905…` | `7bff04a5`, except the 2 dist files and `tests/legalRelease.test.mjs` |
| `shared` | `f470cdc0…` | `7bff04a5`, except `legal/catalog.json` and `legal/release.json` |
| `rora-admin-portal` | `587bf0b6…` | `7bff04a5` |
| `embed-worker` | `ceeb983f…` | `7bff04a5` |
| `infra`, `.github`, `scripts`, `rora-landing`, `rora-waitlist` | | `7bff04a5` |
| `rora-frontend` | `a15783ff…` | `cc2bb412`, except `ios/**` (= `2f5ea072`, 10 files) and `src/pages/legal/UpcomingPolicy.jsx` (4731119a) |
| `rora-frontend/android` | `67e061c2…` | `cc2bb412` |
| Vercel guards (`rora-frontend`, `rora-landing`, `rora-waitlist`) | | `git.deploymentEnabled: false`, all three |

**Against live `662e3cf2` (files changed):**

| Path | Files |
|---|---|
| `backend-logic` | 292 |
| `shared` | 2 |
| `rora-admin-portal` | 16 |
| `rora-frontend/src` | 268 |
| `rora-frontend/ios` | 10 |
| `rora-frontend/android` | 7 |
| `embed-worker` | 8 |
| `infra` | 8 |
| `.github` | 4 |
| `scripts` | 4 |
| `rora-landing`, `rora-waitlist` | 0 |

**So the API, the embed worker and the web app all redeploy, and both phones install new builds.**

R contains:
- live `662e3cf2` and `76f721a6`;
- the R4 website `55a42b25`;
- every web change of the interim (`e3fe4906`) and v2 (`4731119a`) web releases: no `rora-frontend` file of `4731119a` is missing from R.

Nothing that is live is rolled back.

### 1.4 Assembly checks (all on R's product trees; `release-2/assembly-checks.txt`)

| Check | Result |
|---|---|
| Legal | **349/349** source bindings match. `activationAllowed=false`. `checkLegalRelease` shows only the 4 inherited issues (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`). The CI integrity job (`assertLegalArtifactIntegrity({verifySources:true})`) gives `{"bound":349,"activationAllowed":false}` |
| Client build check (`check_go client-build-check`: go) | On a git archive of R in /tmp: `npm ci` on the exact lock `2105a67b…` (287 packages), then the ordinary `npm run build`. Results: operations isolation 17 files clean; operations contract 18/18; freeze **9813/9813**; Vite **2980 modules**; private-data-plane 94 text assets, **0 findings**; 23 prerendered public pages; 0 source maps. Nothing committed |
| Whole backend vitest | **3696/3696, 256 files** (placeholder env, as CI) |
| Security node suites (as CI) | `infra/release/ciGate.test.mjs` **11/11**. Disposable `postgres:17`, all pass: `childSafetyL1Evidence` 28, `heldTexts` 20, `accountDeletionReview` 11, `takedownRequests` 16, `leastPrivilegeGrants` 10, `auditReaderRole` 19, `parentLinks` 19, `parentControls` 30, `ageSignalSequences` 11 |
| CS migration proofs (not in CI; rerun on R) | `childSafetyCs1PartsSql` 14/14, `childSafetyCs6VerdictCache` 9/9, `childSafetyR3Fence` 8/8, `cs2ReportCallContext` 10/10, `cs3ConversationPreservation` 19/19, `cs6OwnerHeldMedia` 10/10, `cs6ScreeningFailed` 10/10, `ageSignalsTimeZone` 11/11. (`accountCopyReview.pgproof` needs an external `RORA_PROOF_DATABASE_URL`, so it is environmental and pre-sweep; 008 is proven by `accountDeletionReview`) |
| Step L proof (§3.6) | `release-2/legal-notice-record.pgproof.mjs` **10/10** on disposable `postgres:17` with the real legal migrations |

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
- an `rclone` remote config, mode 600, for the off-host backup (036);
- `~/.config/rora-release/github-token`, mode 600, for `rel.mjs ci` and `deploy`;
- the Railway `RORA_ERROR_TRACKER_DSN`.

Each is then removed from `.env`. Never printed.

**D. Never press the Railway dashboard Deploy.** `prod-pin` is protected and equals `662e3cf2`. Only the guarded SHA method below deploys.

**E. Owner facts still open** (UNKNOWN (owner supplies)):
- **The embed worker service** (Railway service `rora-embed`, `adorable-analysis-production.up.railway.app`): its source/branch setting and deploy trigger. `rel.mjs deploy` targets only the API service.
- **O-4:** the backup destination; R2 is presumed from the grant inputs.
- **O-15:** Sign in with Apple provider setup; 703's end-to-end proof waits for it.
- **O-16:** the disposable deletion account.
- **O-6, O-9, O-10** (legal facts) and **O-17/O-18** (testers, reviewer account): Round 3/4 items, not blocking this deploy.

## 3. Production steps, in order (the owner-granted direct session)

### 3.1 P0 (read-only)

- **API:** `/health` `deployedSha` = `662e3cf2…`, workers ok.
- **`rel.mjs rail`:**
  - the API's active deployment is `7078c707…` (SUCCESS, `canRollback`);
  - exactly one deploy trigger, branch `prod-pin`, with `origin/prod-pin` = `662e3cf2`;
  - the variables fingerprint is recorded;
  - the embed worker service's active deployment and source are recorded (E).
- **`rel.mjs envnames`:** every §2.A name.
- **R:**
  - `origin/server/platform-sweep-r` head = R;
  - §1.3's trees (`git rev-parse R:<path>`);
  - `git diff --name-only b91c9bc0 R` lists only `docs/reports/platform-sweep-2026-10/server/` files;
  - `checkLegalRelease` = the 4 inherited issues;
  - **`node infra/release/rel.mjs ci R` is green** (Rora Baseline Checks, Secret Scan, Rora Backend Suites with the legal job). If CI can't pass, the owner decides; the gate is never routed around.
- **Catalog prerequisite reads** (BEGIN TRANSACTION READ ONLY; names and counts only), with the scripts in `evidence/catalog/`:
  - `r014-unknown-age-counts.mjs` (record it; the owner confirms their everyday account has a birthday);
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
  - `cs6-g1g2-prereq.mjs` (19 and 20: the `authorize_owned_media_v4` md5 `d341e136…` and 20's six live md5s);
  - the 05 fixture comparison (`assert_admin_erasure_ready_v1` vs `tests/fixtures/accountDeletionReviewLive-2026-10-29.sql`);
  - **the legal notice record:** `legal_upcoming_notice` = r5/r6, `/legal/upcoming`, 30 days, no events (as the v2 receipt read).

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
- the `w1-deploy.mjs` pattern of the interim and v2 releases, guarded on production still being `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM`.

**Verify (passive, both hosts):**
- the bundle has the v2 ids;
- the interim section is present;
- `vercel inspect` shows sha R.

**Rollback:** promote `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM`. Deploy the web **after** the API: the new client's typed responses come from the new API.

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

### 3.8 Backups (036; the restore point for this release)

1. Configure the `rclone` R2 remote (§2.C) with restricted permissions.
2. Run one `infra/vps/recovery-backup.py` pass with `offhost.state=copied`, lifecycle retention at least 30 days (O-4).
3. **Before the migrations**, record the newest recovery point.
4. Run the restore proof on another host per `infra/vps/recovery-runbook.md` §4, with the owner's key from the password manager (the key stays off the VPS).
5. Write the receipt.

**Steps 1-3 run before §3.2** (the restore point for this release); steps 4-5 may follow the deploy.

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
| **API** | Railway rollback to **`7078c707-b0ad-4a88-8f7a-5bcdfd9a5c1b`** (`662e3cf2`, release 1, `canRollback` at P0). Second fallback `c2a5d425` (`76f721a6`). **Never `446995f5`, `79b56524` or `4d2327da`.** Re-read the then-current target at P0 |
| **Embed worker** | its P0 active deployment |
| **Web** | promote `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM` |
| **Schema** | Roll back code first. The new objects are additive or strictly narrower, and the old API calls none of the new functions. If a schema rollback is needed: the paired rollback files in reverse order (20 → 05), each verified by sha256. All are data-preserving; 06 refuses while any notice exists (keep the records) |
| **Step L** | its rollback file |
| **Legal** | nothing is activated |

## 6. What this release carries (to verify live and close by ID)

**Server** (fixed-unverified on source; detail in `phase3-round2.md` and `phase3-round3.md`):

| Area | IDs |
|---|---|
| P0 | 008 (deletion review; requests 3 and 4), 011 (text filter, refuse and hold), 012 (TAKE IT DOWN backend), 906 (CS-1) |
| Moderation | 010/B1, 002 |
| Age, minor mode, gates | 014 (follow rule 16-6, feed, discovery), 031 (store signals, lowest age, revocation), 902, 903, 901, 904 (Texas parent link and controls), 905, 047/G-0, 907 (CS-2), 908 (CS-3 and `child_grooming`), 910 (CS-5) |
| CS-6 and calls | 912 subset (verdict cache, forward reuse, G1, G2, send states), 911 groundwork |
| Operations and hardening | 057, 004/016/017, 015, 022, 023, 025, 032, 045, 054, 034 (Sentry), 048, 055/021 (CI and `rel.mjs`), 036 (with §3.8), 717 server half |
| Legal | 042: the v2 notice record (§3.6) and the interim notice carried |

**Client** (android): every item in `r3-client-source.md`, including 703 client, 012 form, 030, 409, 400, 402, 401, 408, the F round and the R3C corrections.

**iOS:** 700, 701, the 031 bridge and the scroll hold.

**Close by evidence at this release:** 414-418, 035, 043, 051.

## 7. Limits and open items (none blocks the grant)

- **Owner facts:**
  - the embed worker's deploy method;
  - O-4;
  - O-15 (703's end-to-end proof waits);
  - O-16;
  - O-6, O-9, O-10 (the remaining `release.json` requirements: Round 4).
- **Not in release 2:**
  - CS-4 (waits for NCMEC's interface);
  - CS-6 items 1 and 5, and the two recovery contracts (CS6-ROOM-RETRY, CS6-HUB-RELEASE-RECEIPT): after release 2 by the coordinator's decision;
  - the Discord avatar import: post-seal.
- **Copy notes:**
  - R3C-4 (P3): "Verse direct messages check this setting on every send" also covers Verse group threads; android folds it at its next touch;
  - the Round 4 text should state the group limit.
- **Environmental:** the `accountCopyReview` proof needs an external database. Two chunk-size warnings (client and portal) are inherited.
- **No live verification happened here:** everything is source, fixture or disposable DB. This proposal claims no owner acceptance.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-proposal-2.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2/assembly-checks.txt
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2/legal-notice-record.sql
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2/legal-notice-record.rollback.sql
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2/legal-notice-record.pgproof.txt
