# PLATFORM-SWEEP release 2: application receipt (owner grant 31 Oct 2026 + amendment 1)

**Applied 2026-10-31, 19:58–21:09Z, by the server's direct (operator) session.** R = **`85b10e22ccc7936024b58d116487b95e304f324a`** (release 2 revision 2, `server/platform-sweep-r`, release-source #1582, product `154619f0`). Rev 1 `68c9945a` was never deployed (P0 attempt 1 stopped at 17:09Z; CI red, #1551).

| | |
|---|---|
| **API** | Railway **`63caf485-0b0b-4f20-b5f2-c2adbb2e8b56`**, SUCCESS 20:40:39Z, commit R; `/health` 200 ok, `deployedSha` R, 18/18 workers ok (new: `essential.takedown_alerts`, `essential.held_texts`, `essential.parent_links`) |
| **Embed worker** `adorable-analysis` | Railway **`853c5a44-1dda-4418-b5a8-91d145f9b3ac`**, SUCCESS 20:47:19Z, commit R, the only active deployment; worker `/health` ok |
| **Web** | Vercel **`dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ`**, READY 20:49:28Z, `gitSource` R / `server/platform-sweep-r`, aliased to rorasocial.com, app. and www. |
| **Database** | migrations **05–20 applied and verified** (20:16–20:35Z); **Step L** applied 20:50:23Z (effective date **2026-12-02**) |
| **Restore point** | `rora-recovery-20261031T200416Z.cms` on the data host (20:04:41Z, 261,618,672 bytes, 511 objects, review clean; same host, no off-site copy: amendment 5) |
| **Rollback targets** | API **`e192f47f-944f-4daa-a917-90f943774d8b`** (`662e3cf2`, the deployment active at P0; `canRollback` true; Railway rollback, §7). Worker **`2cce0a2c-e0b0-4ec5-a375-6d6aebf101df`** (`b4642c05`; `canRollback` true). Web **`dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM`** (promote). Never `446995f5`, `79b56524` or `4d2327da` |
| **Not changed** | `prod-pin` (= `662e3cf2`), `main`, any Railway or Vercel variable, `activationAllowed` (false). No email to any user. No phone action |

## 1. Sequence (UTC)

| Time | Step | Result |
|---|---|---|
| 19:58–20:02 | **P0** (read-only, §2) | all match |
| 20:03 (`.env` rewritten 20:03:39) | Step 2 (#262) | `GITHUB_TOKEN` → `~/.config/rora-release/github-token` (600; equal to the old value; `rel.mjs ci R` passes through it); `GITHUB_TOKEN` and `SENTRY_DSN` removed from `backend-logic/.env` (99 → 97 lines, every other line byte-identical, mode 600). `ACCESS_KEY_ID`/`SECRET_ACCESS_KEY` left in place (amendment 4) |
| 20:03:52–20:04:41 | Step 3, backup | `systemctl start rora-recovery.service` once on the data host, no configuration change (config `b32b0414…` and script `6c393807…` unchanged before/after): `succeeded`, point `rora-recovery-20261031T200416Z.cms`, review not required. Retention kept one point per day (25–31 Oct, 7 points; this point replaced today's 04:15Z one) |
| 20:15–20:35 | Step 4, migrations | §3 |
| 20:37:41–20:40:40 | Step 5, API | `rel.mjs deploy` PASS (§4) |
| 20:41:02 | G-0 | pass (§6) |
| 20:41:15–20:47:20 | Step 6, worker | PASS (§4) |
| 20:47:39–20:49:28 | Step 7, web | READY; V pass (§5) |
| 20:50:20–20:50:23 | Step 8, Step L | applied; verified (§5) |
| 20:51–21:08 | Step 9, smoke | §6 (one finding) |
| 21:04:32 | Step 10, legal timers | `RORA_LEGAL_ALERT_SEND=true`; `RORA_LEGAL_ALERT_TO` already `rora-contact@rorasocial.com` (unchanged); other lines unchanged; mode 600. See finding F3 |
| 21:09 | Final reads | `/health` ok on R, 18/18; API active `63caf485` only, 1 `prod-pin` trigger, variables fingerprint `401132f61138b451` (= P0); worker active `853c5a44`, 0 triggers; G-0 direct 403 |

## 2. P0 (read-only, 19:58–20:02Z)

| Check | Result |
|---|---|
| `/health` | 200 ok, `662e3cf2…`, 15/15 workers ok |
| API active deployment | **`e192f47f-944f-4daa-a917-90f943774d8b`** (SUCCESS, `662e3cf2`, `prod-pin`, created 17:56:30Z: the owner's staged-variable apply) = the deploy's prior and the rollback target (amendment 3) |
| Triggers | exactly 1: `prod-pin`, `iamnaym0ri/rora`; `origin/prod-pin` = `662e3cf2`; `main` = `b4642c05` |
| Variables | fingerprint `401132f61138b451` (`~/.config/rora-release/fingerprint-key`); no staged change (empty patch) |
| `envnames` | `RORA_ERROR_TRACKER_DSN`, `RORA_ORIGIN_LOCK_SECRET`, `RORA_MEDIA_ALERT_EMAIL`, `RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY`, `RORA_CHILD_SAFETY_ALERT_EMAIL`, `ARACHNID_SHIELD_USERNAME`, `ARACHNID_SHIELD_PASSWORD`: true. Optional `RORA_TAKEDOWN_ALERT_EMAIL`/`RORA_MAINTENANCE_ALERT_EMAIL` absent (fall back to the media alert mailbox); `RORA_PUBLICATION_GATE` absent (enforce by default) |
| Embed worker | GitHub `iamnaym0ri/rora`, root `/embed-worker`, no trigger; active `2cce0a2c` on `b4642c05` |
| R | branch head = R; R^ = `154619f0`; `git diff --name-only 154619f0 R` = 3 docs files under `server/`; all §1.3 trees equal (backend-logic `ad7a3f41`, shared `e3e74a4f`, portal `587bf0b6`, embed-worker `ceeb983f`, infra `c373a48f`, .github `c2843634`, scripts `da2e5c60`, landing `b7f56922`, waitlist `fa1f440d`, rora-frontend `3bc5ff12`, android `67e061c2`, ios `0342c257`); Vercel `git.deploymentEnabled: false` ×3 |
| Content | backend-logic vs `8736a8b3`: the 2 portal dist files + `tests/legalRelease.test.mjs`; shared: `legal/catalog.json`, `legal/release.json` only; catalog vs `4731119a`: only `interimNotices.release-2-interim` added (sha256 recomputed `a555c602…` = declared; `safety-checks-interim` unchanged) |
| `rel.mjs` | sha256 `83ab9619739f1b2fda407d0d4a08cce08b6b7f0606b8b5861fedd7393bbb51be` (`ciGate.mjs` `547d0ad2…`) |
| **CI on R** (`rel.mjs ci R`, ok) | Rora Baseline Checks **41235832165**, Secret Scan **41235832208**, Rora Backend Suites **41235832239**: every job success |
| `checkLegalRelease` | the 4 inherited issues; 349 bindings; `activationAllowed=false` |
| Migration files | 32/32 sha256 (forward + rollback, 05–20) = the proposal's table |
| Step L files | `8c45863739b8…`, rollback `f7b1afa950ab…`, gen `950988da…` |
| Legal notice record | r5/r6, `/legal/upcoming`, 30 days, no events; v2 rows absent |
| Catalog prerequisite reads | identical to P0 attempt 1; vs R's captures only the explained `r012` growth (stages 55→58) and the 05 fixture's `service_role` on `privilege_audit_log` (narrowed by release 1's 02; 05 only INSERTs there) |
| **r014** | 43 accounts: age known 12, **unknown 31** (role user; 28 never signed in, 0 active in 90 days, none pending deletion, none held); accounts 28 and 30 have a birthday |
| Web production | `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM` on all three hosts |

## 3. Migrations 05–20

Method: `tools/apply.sh <NN> <sha256>` (sha-checked against R's export, then `psql -X -v ON_ERROR_STOP=1 -f <file>` exactly as written: each file is one transaction with its own `SET LOCAL lock_timeout = '5s'`). Before each: `tools/pre.sh <NN>` re-ran its prerequisite scripts and compared with P0, plus a before-mode catalog check (every new object absent). After each: `tools/verify-mig.mjs <NN>` (one READ ONLY transaction): every CREATE/GRANT/REVOKE/RLS/trigger/index/column of the file derived from the file itself and checked on the live catalog, plus the proposal's extra checks and the D-066 reads (`SET LOCAL ROLE service_role`). A final re-run of all 16 at 21:00Z gave the same counts.

| # | Applied (commit) | Before | After | D-066 and extra checks |
|---|---|---|---|---|
| 05 | 20:16:11 | fixture read = P0; 3 functions absent | 15/15 | service_role EXECUTE ×3; anon/authenticated/PUBLIC none |
| 06 | 20:16:42 | `d2-takedown`, `r012` = P0 | 170/170 | RLS ×4, 4 triggers, service_role SELECT/INSERT/UPDATE, **no DELETE**; service_role reads all 4 tables (0 rows) |
| 07 | 20:17:46 | tables/columns absent | 79/79 | RLS ×2; FKs to `rora` cascade; `reset_account_age_signal_v1` service_role only; service_role reads both |
| 08 | 20:18:24 | `r002` = P0 | 6/6 | service_role calls `held_subjects_missing_media_jobs_v1` |
| 09 | 20:18:48 | `r031` = P0 | 11/11 | eight-reason list exactly once, five-reason list gone; `release_store_signal_unrecorded_hold_v1` definer, service_role only |
| 10 | 20:19:30 | `r2-grants-plan` = the 30 Oct plan | 857/857 | write-class grants to anon/authenticated **1014 → 162** (the kept rows); 0 TRUNCATE/REFERENCES/TRIGGER; 5 helpers lose anon EXECUTE (`get_app_user_id` unchanged); policies unchanged; service_role reads `appeal_submissions` and keeps SELECT/INSERT/UPDATE/DELETE (privilege read; no write performed); `/health` ok after |
| 11 | 20:25:02 | `r2-1301`, `r011` = P0 | 50/50 | RLS, 7 indexes, the 4 triggers; service_role reads `held_texts` |
| 12 | 20:25:30 | absent | 67/67 | RLS, no policy; `parent_link_apply_v1` service_role only; service_role reads both tables |
| 13 | 20:26:56 | `r904-fence` = P0; `r904-guard` = P0 except `parent_links` present (12) | 136/136 | 3 tables RLS; 2 triggers; `parent_link_delete_usage_v1` gone; service_role reads all 3 |
| 15 | 20:28:00 | `cs1-parts` = P0 | 73/73 | service_role reads both tables, executes the expansion; `tests/accountDeletionManifest.pgproof.mjs` against the live catalog: 5/6 after 15 (it names `known_content_clearances`, created by 16), **6/6 after 16** |
| 16 | 20:29:14 | `cs6-verdicts` = P0 | 98/98 | service_role: `known_content_clearances_v1` (0 rows), `known_content_prior_match_v1` |
| 17 | 20:30:43 | `cs2-report-call` = P0 | 41/41 | service_role reads the table (0); `record_report_call_context_v1` on an unknown report → `report_unknown` |
| 18 | 20:31:26 | `cs3-*` = P0; restricted set md5 `feff0b11…` | 208/209 | `child_grooming` in the reason CHECK; restricted set ends with `child_grooming` (md5 now `135e2775…`); direct reads of the 4 tables refused **42501**; the retry (row locks, refused in a READ ONLY transaction) run as service_role in a rolled-back transaction: `{retried 0, resolved 0, open_failures 0, stuck 0}` |
| 19 | 20:33:15 | v4 md5 `d341e136…`; `cs6-g1g2` = P0 except 18's restricted set | 12/12 | v4 md5 `1592aaed67aacbe012d5030725b3fbe1`; helper and v2 service_role only; service_role call of v2 |
| 20 | 20:33:49 | the six live md5s (`9d26afac`, `854d1d1b`, `d8e5fb24`, `17e03f35`, `b60c975a`, `fa8eb5d2`); `cs6-g1g2` = P0 except 18's and 19's | 20/21 | `failed` in the state CHECK; patched md5s `17d6d2ab`/`d1dbb3a6`/`268ee550`/`f7b5d3c3`/`0352e18d`/`006bfdbe` with the marker; new function service_role + `rora_media_worker`. The worker-role call: this session cannot `SET ROLE rora_media_worker` (membership without SET); `rora_media_worker` holds EXECUTE on the patched writers; the same call as service_role (rolled back) → `{"outcome":"stale","reason":"claim_lost"}` |
| 14 | 20:35:39 | role/schema absent; `r048-audit-role-prereq` = P0 except rows from 06/11 | 19/19 | role: login, NOINHERIT, no superuser/createrole/bypassrls, 3 connections, read-only default. Password: generated in the session (43 characters), only its SCRAM-SHA-256 verifier sent (stdin, one transaction), never printed; `~/.config/rora-sweep/audit-db.env` written mode 600. **`RORA_SWEEP_REQUIRE_AUDIT_ROLE=1 r048-audit-role-verify.mjs` → `pass: true`** (as `rora_audit_ro`: row read 42501, write 25006, counts work, `countable_columns` 24, runtime roles denied) |

**Order note:** 14 ran after 20 (§3.2: "10 and 14 may run any time"), because once `audit-db.env` exists R's `ro-client.mjs` reads as the audit role and the later prerequisite re-reads would no longer compare with P0's. 14 has no `SET LOCAL lock_timeout` line; it ran as one transaction opened by `psql -c "BEGIN; SET LOCAL lock_timeout = '5s';"` (the file's own BEGIN only warned; its COMMIT ended that transaction). The file was not edited.

**Process note:** 19's prerequisite re-read and its apply ran in one command, so the re-read was reviewed after the apply. Its only difference was 18's intended replacement of the restricted set; 19's own guard (v4 md5) held.

## 4. Deploys

**API** (`node infra/release/rel.mjs deploy R e192f47f-944f-4daa-a917-90f943774d8b 662e3cf2f48468b657189c424bf9c95a12ab5f41`, through `tools/rel.sh`, which hash-checks `rel.mjs`): CI gate ok (the 3 runs); one `prod-pin` trigger; prior `e192f47f` active, `canRollback`; health ok on `662e3cf2`; variables `401132f61138b451` before = after. Triggered `63caf485` 20:37:45 → BUILDING 20:37:55 → DEPLOYING 20:40:29 → SUCCESS 20:40:39; `/health` = R; unrelated services unchanged; 1 trigger. **PASS.**

**Embed worker** (amendment 6): `tools/rel-worker.mjs` = R's `rel.mjs` retargeted to `adorable-analysis` (`93baea88…`), sha256 `10ce2566…`, diff in `release-2/rel-worker.diff`: same CI gate; guard "the worker has no trigger"; the worker's own variables fingerprint (`0e386588…` before = after); worker `/health`; and the new deployment must be the only active one on R. `deploy R 2cce0a2c-… b4642c05…`: prior `2cce0a2c` (SLEEPING, `canRollback`); triggered `853c5a44` 20:41:21 → SUCCESS 20:47:19; health ok; unrelated services (including the API) unchanged. **PASS.**

**Web**: `web/w1-deploy.mjs` (sha256 `bb1a0b77…`) = the legal v2 `w1-deploy.mjs` (`01fc3103…`) with only source, ref, rollback and log path changed (diff `release-2/w1-deploy.diff`). Guard: production = `dpl_ALwXMC7j…`, team, root `rora-frontend`, repo 1120928789. One `POST /v13/deployments` (production, `gitSource` R). `dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ` READY 20:49:28.

## 5. Verification of the web and Step L

| Check | Before | After the web | After Step L |
|---|---|---|---|
| `vercel inspect` rorasocial.com / app. / www. | `dpl_ALwXMC7j…` | **`dpl_BbpJ62…`**, production, Ready; API `gitSource.sha` = R | same |
| Bundle (both hosts): v2 ids, `safety-checks-interim`, `release-2-interim` + its title | `release-2-interim` absent | all present | all present |
| `/privacy` (both hosts, headless Chromium, ordinary visitor): "Safety checks on images and videos" and "Further changes before 2 December 2026" | first only | **both shown** | both shown |
| Upcoming notice on `/privacy` and `/legal/upcoming` | dateless | dateless | **"An updated Terms of Service and Privacy Policy take effect on 2026-12-02"** (both hosts, both pages) |

**Step L** (`tools/stepL.sh`: both sha256 checked, then `psql -X -v ON_ERROR_STOP=1 -f legal-notice-record.sql`): the advisory lock; both v2 documents inserted (drift checks passed); record check passed; `UPDATE 1`; `record_legal_notice_v1` returned the v2 pair, 31 days, published 2026-10-31 15:47:40+00, notified 15:49:18+00, **effective_date 2026-12-02**; the closing check passed; COMMIT. Public catalog: `upcoming` = `terms:2026-10-31.r9:55c1b023719c72cc` / `privacy:2026-10-31.r9:9540fa379d3d13ba`, `noticeIntervalDays` 31, `publishedAt` 15:47:40Z, `notifiedAt` 15:49:18Z, `effectiveDate` **2026-12-02**; `current` unchanged (`terms:2026-03-12…`, `privacy:2026-09-05…`). Nothing activated; `activationAllowed=false`.

## 6. Smoke (§3.7)

| Check | Result |
|---|---|
| `/health` | 200 ok, R, 18/18 workers |
| Cloudflare headers, signup mode | `/rora/main/auth/signup/mode` through Cloudflare: `{"mode":"public","available":true}`. The country gate is enforced in production, so `available: true` means `cf-ipcountry` arrived with an approved country. The region header (`cf-region-code`) is read only during a 16–17 sign-up (it writes session state), so it was not probed |
| **G-0** | direct to the Railway edge (`--resolve api.rorasocial.com:443:69.46.46.38`): legal catalog, signup mode, version policy → **403 `origin_not_allowed`**; through Cloudflare → **200**; `/health` direct → **200** on R. Before the deploy: direct 200 (lock not in the old code) |
| Portal screens (one login, admin tier, signed out) | Takedown requests 200 (0), Held text 200 (0), Child safety cases 200 (2), Safety operators 200. **Deletion requests 403**: root only by design (`review_account_deletion: root`); the owner opens it as root. **Parent links:** R's portal has no such screen (parent links are an app feature) |
| Version policy | `minimumVersion: null`, `updateRequired: false` on ios and android |
| **Benign MP4** | **Screened, not released: finding F1.** Post 3490 (generated test pattern, colour-square cover in `covr`) in test Verse 293: the worker screened **both** the video (Video Intelligence, `pass`) and its cover (Vision, `pass`), suitability `pass`, 2/2 completed, but `released: false` and decision `hold_review`; the post stayed hidden, pending a person. Reversed (§8) |

## 7. Rollback (only on the owner's decision)

| What | How |
|---|---|
| API | Railway `deploymentRollback` of **`e192f47f`** (`662e3cf2`): `tools/rollback-api.mjs` (sha256 `38863dd7…`, refuses any other target and `446995f5`/`79b56524`/`4d2327da`, waits for `/health` = `662e3cf2`). `rel.mjs deploy` cannot redeploy `662e3cf2`: that commit has no push CI runs, so the gate refuses. Leave the migrations; the old code ignores them |
| Worker | Railway rollback of `2cce0a2c` (`b4642c05`) |
| Web | promote `dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM` |
| Step L | `legal-notice-record.rollback.sql` (`f7b1afa9…`) restores r5/r6; the document rows stay |
| Schema | the paired rollbacks, 20 → 05, each sha256-checked; data-preserving; 06 refuses while any notice exists. 14's drops only its role and schema (then remove `~/.config/rora-sweep/audit-db.env`) |

## 8. SWEEP-SOCIAL ledger (server, this release)

Account: the designated test account **mr.test (50)** via R's `scripts/intelligence/e2eSession.mjs` (a new session row each time, dropped after). Verses owned by 50 with 50 the only active member; visibility private. Nobody else is a member or a viewer.

| Time | Action | Result | Reversal / residue |
|---|---|---|---|
| 20:51:09–20:51:11 | portal login (sweep account, admin), read-only screens, logout | as §6 | signed out (logout 200) |
| 20:51:25–20:51:30 | attempt 1: post in Verse 230 | **409** `SHOWCASE_TYPED_MUTATION_REQUIRED` (a Showcase Verse); no post | session dropped. Residue: the MP4 and its cover part were staged before the refusal (private to 50, unpublished; expire 2026-11-01 20:51Z, removed by the cleaner) |
| 20:52:26–20:52:28 | attempt 2: Verse 293 (channel_hub recipe), same bytes | **400** `media_upload_transient` (finding F2); no post | session dropped. Residue: one more staged MP4 (expires 2026-11-01 20:52Z) |
| 20:53:23–21:08:34 | attempt 3: Verse 293, fresh bytes `3a0c610d…` | post **3490** created 200 `in_review`; job 101 screened video + cover, held (F1) | **DELETE 200** 21:08:33; GET → 404; session dropped. Residue: the moderation state row of 3490 stays `soft_hidden`/`pending_review` (no post behind it); its stages expire 2026-11-01 20:53Z |

## 9. Findings

- **F1 (R defect, fails safe; P1 for users):** `embed-worker` `release_publication_hold` requires `verdict.completed == len(media)`, but chunk 2c counts each registered video cover as an extra screen. Any **post video with cover art** therefore never auto-releases: it is screened, passes, and waits for a person (`hold_review`). Every other release condition held for post 3490 (hold set, reason `uncertain_result`, no gate reasons, policy and hard policy ran, 0 text hits, media required, gate unchanged). Videos without a `covr`/attachment picture are unaffected. Options: leave it (moderators release such posts by hand), roll the worker back to `2cce0a2c` (auto-release returns but covers lose L2 on posts), or fix in source (compare against the screens, or count attachments separately).
- **F2 (R defect, fails safe; P2):** `scanPartStore.js`: the part's request key includes the new upload's object key, but its object key is only (owner, video sha, index, digest). Uploading the **same video bytes with a cover again within 24 h** (for example a retry) → `scan_part_reserve_failed` → `media_upload_transient` ("The upload could not be completed right now. Please retry."), until the first upload's parts expire.
- **F3 (pre-existing, rora-Server):** both legal timers fail every run (`status=127`) since about 16–17 Oct, last success 24 Sep: `RORA_NODE_BINARY` in `~/.config/rora/legal-case-watch.env` (and the privacy expiry timer's file) points to a node binary that no longer exists. Also, `backend-logic/.env` has no `RESEND_API_KEY`/`EMAIL_FROM_ADDRESS`, so even a running watcher could not send the alert. Step 10's two values are set; the path and the mail credentials are owner decisions (not changed).
- **Observed:** `rora_audit_ro` has USAGE on schema `net` (through PUBLIC), shown by R's verifier as information. Its sessions are read-only by default.

## 10. Owner steps still open

The root deletion review for requests 3 and 4 (and O-16); the off-site R2 backup with the corrected backup wording (LEGAL-SLIP-1, amendment 5); the phones (`phones-available`); `prod-pin` → R after deploy-verified (not authorized here); F1–F3.

## 11. Tools (rora-Server `~/rora-ps-release2/`, sha256 prefixes)

`tools/rel.sh` `97a9c7dc`, `tools/rel-worker.mjs` `10ce2566`, `tools/verify-mig.mjs` `fa4a831d`, `tools/apply.sh` `5e9df7c7`, `tools/pre.sh` `f6bfb79d`, `tools/stepL.sh` `742717f4`, `tools/audit-role-password.mjs` `007e0a64`, `tools/d066-rw.mjs` `2cc39c4c`, `tools/d066-10.mjs` `74a9b959`, `tools/rollback-api.mjs` `38863dd7`, `tools/ro-priv.mjs` `cf4b0d7b`, `tools/post-moderation.mjs` `09cf235d`, `web/w1-deploy.mjs` `bb1a0b77`, `web/v-check.mjs` `d022dd65`, `smoke/benign-upload.mjs` `c88ed945`, `smoke/portal-screens.mjs` `c0ddad16`. The two deploy-tool diffs are committed beside this receipt (`release-2/`). No tool prints a secret, token, password, variable value or connection string.
