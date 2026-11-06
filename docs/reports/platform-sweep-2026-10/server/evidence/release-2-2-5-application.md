# PLATFORM-SWEEP release 2.2.5 application receipt

Release/API/prod-pin: **`de00002de2cf7cd10b653de21d23417a1d5a6f54`** (reviewed GIF correction atop the approved deletion addendum `9f9cb21075d0e6c768a476b542d782cb301e5328`, containing original assembly `ddfbe34e8a03efd6bb8284e139cfc19375f7c678`). Worker/web remain at 9f9cb210 by explicit owner acceptance of unchanged inputs. Owner-granted direct operator session, rora-Server, 5 November 2026. Operator checkout: `/home/iamnaym0ri/rora-ps-release22/wt`. Exact Git archive: `/home/iamnaym0ri/rora-ps-release225/src`.

## Final application status — COMPLETE, 6 November 2026, 10:37 UTC

**The approved API GIF correction is live and its smoke passed.** Migrations31–41 and the worker/web/www work are complete. The existing owner/coordinator exception for the one stuck test-account deletion remains explicit: it is **OPEN, not passed**, and migration42 is to be prepared only after this receipt is published. No deletion was triggered by the operator.

### Sources, deployments and rollback targets

| Component | Active deployment | Source | Verified prior / rollback target |
| --- | --- | --- | --- |
| API | `24e6cfaa-e143-467f-8f03-fbc8590a59ad` | `de00002de2cf7cd10b653de21d23417a1d5a6f54` | `e6efdd99-d657-484a-927c-5e439236bea9` at9f9cb210 |
| Embed worker | `577d7bc1-b4c8-4cbf-b1f7-10e4aa77bcfb` | `9f9cb21075d0e6c768a476b542d782cb301e5328` | `8cba9d56-433e-4431-b69b-ceab29cd781c` |
| Web, all three hosts | `dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU` | `9f9cb21075d0e6c768a476b542d782cb301e5328` | `dpl_DVK1MgocjdsdkcXA2nmEwQeMa67j` |

The API guard verified prior rollback availability, exact CI, sole prod-pin trigger, healthy prior source, successful target source, unchanged variable HMAC **9606481ce9f8bc4e** and unchanged unrelated deployments. Alert routing was confirmed **by name only**, RORA_MEDIA_ALERT_EMAIL present, before this deploy. The brief authentication refusal at10:25Z was resolved by the owner; the successful guard ran10:27:51–10:31:50Z. The live API health is200/ok on the exact corrected SHA; Supabase, sessions and Redis are healthy. G-0 remains direct403/Cloudflare200; both version floors remain null.

Only the API was redeployed for the GIF correction. Worker, frontend, shared/legal and workflow Git trees are byte-identical to9f9cb210; the owner expressly accepted their recorded old source SHA. No source metadata was relabelled. The earlier API rollback target8876b7ef at77f4db66 is historical: returning there still requires the proposal's safe keyed-create traffic fence. No rollback occurred in this release.

### Migrations and worker proof

| Migration | Result | Catalog/runtime checks |
| --- | --- | --- |
| 31 | APPLIED / verified PASS | 34 |
| 32 | APPLIED / verified PASS | 25 |
| 33 | APPLIED / verified PASS | 52 |
| 34 | APPLIED / verified PASS | 37 |
| 35 | APPLIED / verified PASS | 31 |
| 36 | APPLIED / verified PASS | 19 |
| 37 | APPLIED / verified PASS | 20 |
| 38 | APPLIED / verified PASS | 31 |
| 39 | APPLIED / verified PASS | 25 |
| 40 | APPLIED / verified PASS | 22 |
| 41 | APPLIED / verified PASS | 52 |

Each was hash-checked and applied unedited exactly once, in order, before the initial9f API. All forward/rollback hashes, timestamps, catalogs, ACL/RLS and runtime results are in `apply/summary.json` and numbered proof files. D-066 passed through the backend identity for31,40 and41. Migration33 used the coordinator-approved worker ACL/catalog proof plus service_role runtime call, followed by the worker's own database reads, healthy endpoint and zero42501/permission errors. **The scheduled embedding-batch heartbeat remains pending**, as explicitly accepted; no batch was triggered. The worker was deployed after33 (and after41), before either new API deployment.

Restore point before31: **rora-recovery-20261106T041757Z.cms**, **274,747,469 bytes**, confirmed local and off-site with download verification. Backup settings/data were untouched.

### GIF smoke and complete smoke status

The new approved send used a fresh operation, never replaying the earlier refused key. Account28→30 in the existing DM, benign GIPHY picker selection plus `[sweep-smoke 2.2.5] GIF + text`: send201 at**10:32:31.744Z**, message**355**, visible in the response, matching text and one attachment. Account30 independently confirmed delivery at**10:32:32.921Z**. Database READ ONLY proof showed one released provider-only admission, no slower assessment, and one valid original L1 clearance. Unsend200 at**10:32:34.752Z**; recipient content absent, owned bytes404, **message rows0 / stored objects0**. Both fresh sessions were dropped by10:32:38.650Z. Exact actions, IDs, times and reversals are in `social-ledger.md`; no existing phone session was touched.

The earlier approved smoke also passed: immediate own keyed text post/receipt with no duplicate replay; counts0→1→0 for likes and comments; generic private/removed cards and a real public preview; image-save policy authority and restoration; canShare boundaries; Aesthetic rooms refused; read-only call state/history and denied nonparticipant access. Every new post/comment/like/GIF mutation was reversed. Session balances are zero for all three authorized fixtures. The final14-check completion gate passed before the pin push, carrying the specifically authorized deletion exception rather than claiming that deletion passed.

The GIF fix strips only `v1.<base64url provider metadata>` immediately after `/media/` for comparison. Item ID, rendition/file, provider host and original by-ID fetch/redirect checks remain strict. Its review has the real public URL captures. **248 targeted local tests and all10 required CI jobs passed** on exact de00002d: Baseline42198084451, Secret Scan42198084680, Backend Suites42198084427. The deletion addendum's all10-job proof on9f9cb210 is also retained. No workflow or legal binding changed for the GIF correction; **357 bindings**, **activationAllowed=false**.

### Web and www

The web remains READY on bare, app and www hosts, exact recorded gitSource.sha9f9cb210. www serves production directly. A fresh10:28Z check passed **all six association URLs:200 JSON, no redirect, exact hashes**. Assetlinks SHA-256`d73a6d9c4aba05b7230d55bbe6074c370c228e36fd0dcbe6dcb92ab5f95e6171`; AASA`ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2`. Rendered privacy pages retain the interim notices and GIF notice, with the upcoming privacy/terms GIF notices also verified.

### Historical reconciliation and known open item

Each supplied iPhone test-post identity was checked separately with operator READ ONLY access: **4-Nov cold-focus retained matches0; 5-Nov author-parity retained matches0**, including the supplied second operation and both timestamp windows. No resend or removal was needed. Original creation/deletion history remains **UNKNOWN** because no authoritative original post ID/history receipt exists; present absence by the supplied identities is established. See `smoke/historical-reconciliation.json`.

Automatic deletion outcomes, counts only: **1 purged,1 still due/purging;1 completed verification item;1 accepted count-only operator alert**. `essential.account_deletion` correctly remains failed/essential_cleanup_pending for the accepted **A3c Test A** canonical-history blocker (observedVL018; predictedVL099). Other reported worker states areok. The earlier canonical audit and owner-approved actor-anonymisation scope are retained; migration42 is **not written, applied or retried at release completion**. Phone/store proofs, real calls and the owner's relay gate remain separate owner steps.

### prod-pin and publication

Fetched refs with the owner's SSH agent; verified exact prior77f4db66, fast-forward ancestry, and inclusion of bothddfbe34e and9f9cb210. The guard printed **fast-forward ok**. Non-forced push succeeded; `git ls-remote` confirmed **de00002de2cf7cd10b653de21d23417a1d5a6f54**.

Railway pin observation: **SKIPPED**, confirmed at **10:37:25.901Z**. The pin-triggered deployment `4c84caa4-8935-41e6-a490-afdbdadeaff1` first entered BUILDING at10:33:37Z and was left untouched, as in2.2.4. The10:37:32Z service read confirms the guarded deployment `24e6cfaa-e143-467f-8f03-fbc8590a59ad` is still the **only active API**; fingerprint and unrelated deployments are unchanged. Health remains200/ok on de00002d. The9f API prior still has **canRollback=true** after replacement.

Receipt publication: docs-only on`server/platform-sweep-225-del-r` with`[skip ci]`; commit ID is reported in the operator handoff. No push to main, force push, production variable change, user email, legal activation, backup/recheck change, other-service action, real call, phone action, manual deletion retry or relay-service action occurred. SQL and product edits were only those specifically approved for this release; migration42 remains review-only work after completion.

## Historical operator log

Everything below records status at its stated time. Earlier stop/NOT APPLIED/pending statements are superseded by the final application status above, not silently rewritten.

## Historical result — 6 November 2026, 10:25 UTC: approved GIF correction, Railway authentication stop

The owner approved coordinator-PASS **de00002de2cf7cd10b653de21d23417a1d5a6f54** for an API-only guarded deployment, with the live 9f9cb210 API as prior. Worker and web remain on 9f9cb210 by explicit owner acceptance of unchanged inputs. After GIF delivery/unsend proof, the owner authorized finishing reconciliation, moving prod-pin from 77f4db66 to de00002d, and publishing this receipt docs-only with `[skip ci]`; migration 42 preparation follows that completion.

At **2026-11-06T10:25:28.939Z**, `rel.mjs rail` returned **Railway request failed: Not Authorized** during read-only preflight. The deployment command was never invoked. Per the standing Railway stop rule, work stopped before any production write, smoke session or send. No migration, deployment, rollback, prod-pin move, deletion trigger, receipt publication or migration 42 authoring occurred. The owner must refresh the existing Railway CLI login before resumption. The API-only grant and later sequence remain approved; no repeat authorization is requested.

Evidence: `release-2-2-5-application/deploy/gif-fix-rail-before.json`, the fresh CI gate and the alert-name preflight beside it. This is an authentication stop, not a failure of the approved GIF correction. The earlier smoke failure and all prior release evidence remain historical below.

## Historical result — 6 November 2026, 09:30 UTC: STOPPED on new GIF smoke regression

**Migrations 31–41, worker, API and web remain deployed on `9f9cb210`. www serves directly and all six association checks passed.** The coordinator explicitly accepted the one stuck A3c Test A deletion (observed VL018, predicted VL099) as a known open item and authorized completion of this release before preparing the separate erasure fix. That deletion no longer blocks release completion under the latest instruction; its failed status remains visible and is not represented as a pass.

**The remaining Main-DM GIF + text smoke failed:** the approved neutral picker selection returned HTTP **400 `external_media_unverified`** before creating any message or receipt. Read-only comparison confirms the same provider ID and `/<id>/giphy.gif` resource suffix, but different GIPHY tracking prefixes in the search and by-ID URL paths. The new exact-path comparison rejects this valid picker selection. This is a product regression on an existing GIF send path, distinct from the accepted deletion open item.

All preceding smoke checks passed: keyed/instant own text post and receipt, live like/comment counts, private and removed generic cards, public real preview, share capability, image-save owner policy/non-owner denial/restoration, Aesthetic room refusal, and read-only legacy call state/history/access. The text post, comment and like were reversed. **All own sessions are dropped; no GIF committed and no resend occurred.**

The grant requires stopping after a failed smoke. Its rollback plan requires a verified keyed-create traffic fence before the old API can serve requests; none has been established or verified in this session. No rollback, new deploy, pin move or repair occurred. Historical reconciliation and prod-pin remain pending; prod-pin remains `77f4db66`. No receipt commit has been pushed. Part B's migration 42 preparation has not begun because the coordinator ordered it after release completion. This receipt is local and uncommitted.

## Initial result (historical): stopped during P0; no production changes

**Authentication is restored. P0 stopped on the live R2.2.4 `essential.account_deletion` failure. The later read-only diagnosis below confirms two overdue requests blocked by missing copy reviews, even while skipped sweeps return worker health to `ok`.** The grant requires “P0 or CI fails: apply nothing” and “Any mismatch: stop.” No migration, deployment, domain change, smoke mutation, rollback or pin move has occurred.

The initial Railway authentication stop is preserved in `release-2-2-5-application/preflight-notes.md`. After the owner's “check now,” Railway metadata succeeded at **23:43:19.355Z**. Vercel renewed its existing login through the cached CLI's `whoami`, as authorized. No alternate authentication method or production variable change was used.

## Current health blocker

The transport probes started at **23:46:50.593Z** reported `workersAllOk=false` through direct-origin and Cloudflare health. A separate read at **23:47:30.261Z** identified `essential.account_deletion: failed`; the other 18 workers were `ok`. A third bounded read at **23:47:49.670Z** confirmed the failure:

| Field | Value |
| --- | --- |
| Last started | `2026-11-05T23:46:27.892Z` |
| Last succeeded | `2026-11-05T23:44:28.032Z` |
| Total runs / successes | 2146 / 2003 |
| Processed / halted | 0 / false |

HTTP health remains 200 / `status=ok`, exact R2.2.4, with Supabase/sessionStore/Redis healthy. That aggregate does not establish healthy workers. The earlier 23:39 health read had all 19 workers `ok`; it is not substituted for the later failure. The transport helper's aggregate `pass` omits worker status, so the operator explicitly rejected it as sufficient for P0.

Health exposes no error detail. No cause, affected account, data-loss conclusion or repair is inferred from these counters. This occurred before any release write and is not a release-induced failure. Evidence: `p0/transport-before.json`, `p0/health-resume.json`, `p0/account-deletion-health.json` in the sibling evidence directory.

## Completed checks

- SSH agent lists an ED25519 identity; authenticated fetch succeeded. Clean operator checkout fast-forwarded to exact R2.2.5. Neither protected shared checkout was modified.
- **CI: all 10 required jobs success on exact R2.2.5**, including Legal Artifact Integrity. Runs: Baseline **42125297021**, Secret Scan **42125296795**, Backend Suites **42125296768**. Job IDs are in `p0/providers.json`. The configured non-required Public Schema Exposure Gate is skipped, never counted as success.
- **API prior / rollback:** `8876b7ef-3b43-4f0b-811d-3d58c1846bdd`, only active API deployment, SUCCESS on `77f4db665eb4de6f95fadad6780ce5315615ce01`, **canRollback=true**. Exactly one `prod-pin` trigger for `iamnaym0ri/rora`. API variable fingerprint **9606481ce9f8bc4e**, unchanged; all 13 expected names present, values never printed or changed.
- **Worker prior / rollback:** `8cba9d56-433e-4431-b69b-ceab29cd781c`, source `e298456f4e6fdee3d46066e6f6bc922e0e666d42`, **canRollback=true**, zero triggers. Deployment-specific status `SLEEPING`; service metadata lists it as active. No deployment or wake action.
- **Web prior / rollback:** `dpl_DVK1MgocjdsdkcXA2nmEwQeMa67j`, READY production, exact R2.2.4, all three app hosts mapped to it at 23:46:36.579Z.
- **Source:** all **59** checks passed: ancestors, component trees, locks, docs-only delta over reviewed product, three Vercel guards false, migration forward/rollback hashes and manifest-pinned proof hashes. All **357 legal bindings** pass, `activationAllowed=false`, effective date **2026-12-02**, exactly four expected pre-activation issues. See `p0/source-integrity.json`.
- **Catalog:** 39 pinned prerequisite queries covering migrations 31–40 matched reviewed captures exactly. All **50** checks passed, including eight exact function preimages, absent new tables/columns and migration-31 prerequisites. One REPEATABLE READ / READ ONLY transaction as **rora_audit_ro**, rolled back. Target sizes/ACL/RLS/ownership recorded; no other locks on target relations observed. Every query is recorded in `p0/catalog.json`.
- **G-0:** three protected paths direct 403 `origin_not_allowed` / Cloudflare 200; health exemption 200. Both mobile version floors remain null, `updateRequired=false`.
- Fetched **prod-pin remains R2.2.4**, full SHA `77f4db665eb4de6f95fadad6780ce5315615ce01`. No push.

## Restore point

Read-only capture at **23:47:21.039654Z**: newest point **rora-recovery-20261105T041800Z.cms**, completed 04:18:26.516178Z, **274,584,551 bytes / 523 objects**, succeeded; actual local file matches. Seven local points retained. Off-site **copied / verified by download** at 04:18:51.631463Z; remote listing confirms the same point and size among five points; review not required. See `p0/restore-point.json`.

Used the documented data-host tailnet route and existing SSH identity. No backup configuration, object or service changed. Refresh this point before migration 31 after a later resume.

## Application status

| Item | Result |
| --- | --- |
| Migration 31 | NOT APPLIED; hashes/prerequisites passed; D-066 not run |
| Migration 32 | NOT APPLIED; hashes/prerequisites passed |
| Migration 33 | NOT APPLIED; hashes/prerequisites passed |
| Migration 34 | NOT APPLIED; hashes/prerequisites passed |
| Migration 35 | NOT APPLIED; hashes/prerequisites passed |
| Migration 36 | NOT APPLIED; hashes/prerequisites passed |
| Migration 37 | NOT APPLIED; hashes/prerequisites passed |
| Migration 38 | NOT APPLIED; hashes/prerequisites passed |
| Migration 39 | NOT APPLIED; hashes/prerequisites passed |
| Migration 40 | NOT APPLIED; hashes/prerequisites passed; D-066 not run |
| API, worker, web deployment or rollback | Not performed |
| www / six association URLs | No change; release proof not run |
| Smoke / test sessions / social actions | Not started; ledger delta 0 |
| Account 28 reconciliation | Not attempted; both remain UNKNOWN |
| prod-pin | Unchanged at fetched R2.2.4 |
| Receipt publication | Local only; no commit or push |

All 15 published 2.2.4 tool hashes passed before reuse. Retargeted read-only tool hashes are recorded beside this receipt. Authorized backend credentials were read directly, never copied or printed; database access used only the audit role in rolled-back READ ONLY transactions. No DDL, privileged production query or other write SQL was executed.

Local helper corrections: the archive/CI timing issue is in the earlier note. The source helper initially assumed root vercel.json, then used the actual three paths and passed. Vercel CLI was absent from PATH; the existing cached CLI was located and used, without installing a new package. These were local harness issues, not product changes.

No production variables, secrets, other services, backup, legal activation, product code, phone/store state or user email changed. No relay service or daemon touched. **2.2.5 is not live; do not confirm the backend-live gate from this receipt.** A clean current P0 is required before proceeding.


## Owner-requested read-only diagnosis — 6 November UTC / 5 November local

Scope: diagnosis only. No retry, SQL write, portal action, product-code edit, migration, deployment, email or release resumption. All database reads used the operator connection in REPEATABLE READ / READ ONLY transactions followed by ROLLBACK. No account/request identifier, address, request content, claim token or raw log is included in this diagnosis. A/B are report-local labels ordered by due time, not identifiers.

### Cause and smallest action

**Both due requests are blocked at `retained_copies` by `copy_review_required`: neither has an `account_copy_reviews` row.** Each has 599 recorded attempts at that step; no cleanup step has succeeded. This is the existing intentional review gate, not a missing R2.2.5 table or a purge SQL error.

**Smallest action belongs to the owner/root reviewer in the existing admin portal, Deletion requests → open review → Copy-review attestation.** Inspect the inventory and required staff-record decisions, then record the truthful review outcome through the supported controls. Do not mechanically mark copies cleared. No direct SQL or deployment is indicated for this missing attestation. Later gates have not run, so completing this review is not a guarantee that no further review or cleanup issue will appear.

There is a separate observability weakness: a failed request retains a 30-minute claim lease; subsequent sweeps skip it and count the sweep as successful (`due=2`, `skipped=2`, `purged=0`). `essential_worker_v1` then clears `error_code` and `first_failed_at`. Thus green health between attempts is not proof of erasure. If the owner wants this reporting changed, that is a separately reviewed backend code fix to distinguish due-but-blocked/skipped work from completed cleanup, preserving claim and review authority. It is not a SQL workaround and was not implemented here.

### Worker state

Snapshot **2026-11-06T00:08:22.400Z**: `essential.account_deletion` status **ok**, last error code **NULL**, `first_failed_at` **NULL**, last success **2026-11-06T00:06:28.048Z**. Current consecutive failed sweeps **0**, corroborated by logs since that success. The table has no persisted consecutive-failure counter; its lifetime `runs` is not such a counter. The first-ever failure time cannot be recovered from the current cleared fields. In the inspected earlier episode, the first matching retry line was **2026-11-05T23:46:32.415691700Z**, code `essential_cleanup_pending`; the next logged sweep succeeded by skipping both requests. This does not reverse the prior P0 stop.

Other essential workers, status only (initial diagnosis snapshot):

| Worker | Status |
| --- | --- |
| `essential.action_receipts` | ok |
| `essential.audience_snapshots` | ok |
| `essential.blocked_calls` | ok |
| `essential.closed_rights_records` | ok |
| `essential.held_texts` | ok |
| `essential.known_content_recovery` | ok |
| `essential.learning_cleanup` | ok |
| `essential.legal_expired_records` | ok |
| `essential.media_recheck` | ok |
| `essential.moderation_media` | ok |
| `essential.parent_links` | ok |
| `essential.push_retention` | ok |
| `essential.reviewed_admin_records` | ok |
| `essential.safety_media_holds` | ok |
| `essential.signup_eligibility` | ok |
| `essential.takedown_alerts` | ok |

### Requests and steps

Counts by status: **purging 2; pending 0; cancelled 0; purged 0**. Due and not purged: **2**; both actionable statuses, no cancelled due rows.

| Request label | Past due at snapshot | Claim state | Recorded attempts | Last recorded step | Failing step / code | Ledgered sweep test account? |
| --- | --- | --- | --- | --- | --- | --- |
| A | 13 days 2 hours 40 minutes 25 seconds | leased; 486 seconds remaining | 599 | `retained_copies`, failed | `retained_copies` / `copy_review_required` | **no** |
| B | 13 days 2 hours 40 minutes 24 seconds | leased; 487 seconds remaining | 599 | `retained_copies`, failed | `retained_copies` / `copy_review_required` | **no** |

For both: copy-review rows **0**, completed cleanup steps **0**; `media`, `derived_data`, `database` and `sessions` remain pending with zero attempts. The failing `retained_copies` step is also the latest recorded step. Both are outside the three owner-designated fixture identities, and neither identity occurs in any of the three repository social ledgers checked. No identity or request content was printed or stored in the diagnostic output. The yes/no classification establishes ledger membership only; it does not infer who the accounts belong to.

### API logs

Read-only bounded window **2026-11-05T23:44:28.032Z → 2026-11-06T00:08:34.934Z**, beginning at the last success preceding the P0 failure. **336** lines returned, below the 5,000 limit; raw lines stayed in memory.

| Matched line/context | Count | Error code | Step evidence |
| --- | --- | --- | --- |
| `purgeAccount` / Cleanup incomplete | 2 | `copy_review_required` | `retained_copies`, correlated from recorded step and unchanged code; not a step field in the raw log |
| `runDeletionSweep` / Purge failed | 0 | — | — |
| Essential maintenance needs retry | 1 | `essential_cleanup_pending` | Account-deletion sweep |

Since the current last success **2026-11-06T00:06:28.048Z**, all three requested failure-line counts are **0** through the log-window end. Subsequent completion lines have `due=2`, `skipped=2`, `purged=0`, `failed=0`. No manual retry was invoked; these are the existing scheduler's own runs.

### R2.2.5 impact

Compared exact live `77f4db66` with approved `ddfbe34e`: all 12 inspected deletion/cleanup/review/observability files are byte-identical, including the deletion service/model, prerequisite gate, account scheduler, Apple revocation, copy inventory/review, media invalidation and portal review screen. No new migration references or alters the relevant review/claim/cleanup/worker functions or review tables.

The manifest adds `provider_gif_clearances.owner_user_id` as **CASCADE** and `verse_text_post_operations.user_id` as **PURGE**. Those entries matter only after prerequisites pass and the database purge phase begins, and require their migrations before the new API. They neither cause nor fix the current missing-copy-review failure. The separate call scheduler and HTTP logging changes in server startup do not supply the missing attestation or bypass this gate.

### Evidence and disposition

Sanitized evidence: `diagnosis/initial-state.json`, `diagnosis/deletion-state.json`, `diagnosis/logs.json`, `diagnosis/source-impact.json`; read-only helper sources and hashes are retained under `tools/`. No raw account data or logs were saved. A local ledger-file enumeration exceeded its output buffer before any database query; it was narrowed to ledger filenames and rerun successfully.

**Diagnosis complete; no fix made. Release remains stopped, prod-pin unchanged, receipt uncommitted. Awaiting the owner.**

## Owner addendum — 6 November 2026

The owner superseded the manual pre-purge copy/staff sign-off and authorized a limited backend/portal change for automatic purge and post-purge admin/root verification. The earlier diagnosis and recommended manual action above are historical and superseded. Implementation is being prepared on `server/platform-sweep-225-del-r` from ddfbe34e, per the owner's branch correction. Product edits are confined to this flow. Migration 41 is proven on disposable PostgreSQL and remains unapplied pending coordinator review and owner approval. Full implementation, retention choices, hashes, tests, public-text discrepancies and every changed workflow/release.json line are recorded in `release-2-2-5-deletion/review.md`.

A later Railway authentication refusal interrupted the local work. The owner refreshed the login and explicitly authorized resumption; the subsequent read-only portal check succeeded. This did not authorize production deployment before the addendum's review gate. Migrations 31–40, all deployments, www, smoke, reconciliation and prod-pin remain untouched.

### Addendum review handoff complete

Head **9f9cb21075d0e6c768a476b542d782cb301e5328** is pushed on `server/platform-sweep-225-del-r`; all **10 required jobs passed** on that exact SHA. CI runs: Baseline **42148754694**, Secret Scan **42148754801**, Backend Suites **42148754775**. Local whole backend: **298 files / 4,665 tests passed**; all **28** workflow-listed security/SQL proofs passed, including migration 41's runtime-role read and rollback; portal build and targeted tests passed.

Migration 41 SHA-256: **49dc62b64fa67d3699821eb466f6289566598500b8bc5379b69f27751f673cf7**. Rollback SHA-256: **7c3a5dd167328303084e3df86511dadc7d8b5093a46992a67926c7ba53f0eaaa**. Neither applied. Only the approved workflow proof-list lines and five changed-source hashes in release.json changed; **357** bindings, **activationAllowed=false**, public legal text unchanged. The detailed review lists every changed file/line and the public manual-review wording requiring separate editorial action.

Remote branch and prod-pin were checked after recovery from the session restart. `prod-pin` remains 77f4db665eb4de6f95fadad6780ce5315615ce01. API/worker/web and all original production release steps remain untouched by this operator. **Stopped for coordinator review and owner approval.** The final CI handoff additions and this application receipt remain local and uncommitted; no additional push was made after the exact-head CI gate.

## Approved application resumed — 6 November 2026, 02:42–02:56 UTC

The owner approved coordinator-PASS head **9f9cb21075d0e6c768a476b542d782cb301e5328** as R2.2.5 for every remaining release step, including worker, API, web and prod-pin. This supersedes the preceding review hold and original ddfbe34e deployment target. The known account-deletion P0 defect is addressed by this approved change; no deletion is to be manually triggered. The receipt will be published docs-only on `server/platform-sweep-225-del-r` after successful application.

Before any production write, `rel.mjs envnames` confirmed **RORA_MEDIA_ALERT_EMAIL present** and **RORA_MAINTENANCE_ALERT_EMAIL absent**, by name only. Fresh exact-head CI passed all ten required jobs: Baseline **42148754694**, Secret Scan **42148754801**, Backend Suites **42148754775**. The separately configured, non-required Public Schema Exposure Gate was skipped, as documented in the proposal; it is not counted among those ten. Source integrity passed 98 checks; legal bindings remain **357**, activationAllowed **false**, with the four expected pre-activation readiness issues unchanged.

The source archive was refreshed to exact approved head, excluding prohibited parking paths. Migration 31–40 prerequisite reads passed all 50 checks; migration 41's five function guards, absent new table, unchanged staff columns and unchanged retention rules also passed. All reads were READ ONLY and rolled back; no target locks were observed. The original worker helper was reconstructed from the tracked release-2 diff: SHA-256 **10ce256670996947bba917bdb4ccf1e51ee92687aef3e0cddcb0cdf6dc5fc04b**. Its sole retarget is the exact new archive's CI import; resulting SHA-256 **636175f069e99a92c77cae8ca96fc02dbe087cf2ab799b329cc0276a08ca638f**. A local prerequisite-helper syntax typo was caught before execution and corrected; its subsequent read-only checks passed.

Fresh provider reads confirmed API **8876b7ef-3b43-4f0b-811d-3d58c1846bdd** at 77f4db66 and worker **8cba9d56-433e-4431-b69b-ceab29cd781c**, both with canRollback=true. The API's sole trigger remains prod-pin and the worker has no trigger. API variable fingerprint remains **9606481ce9f8bc4e**. Web rollback target remains READY **dpl_DVK1MgocjdsdkcXA2nmEwQeMa67j** at 77f4db66 across all three hosts. Edge/direct-origin transport checks passed. These are preflight observations, not new deployments.

Restore point observed at **02:49:52Z**: **rora-recovery-20261105T041800Z.cms**, completed **2026-11-05T04:18:26Z**, **274,584,551 bytes / 523 objects**. The local file exists with matching size; the off-site copy has matching size and a recorded download verification. Five off-site points were listed, seven local points retained, no backup review required. Backup, retention and services were not changed. Recheck the newest restore point before migration 31 when execution resumes.

SSH agent availability and remote refs were freshly checked: approved branch **9f9cb21075d0e6c768a476b542d782cb301e5328**, prod-pin **77f4db665eb4de6f95fadad6780ce5315615ce01**. Fetch only; no push or pin move.

### Authentication stop at 02:56:05.851Z

The read-only worker preflight returned **Railway request failed: Not Authorized**. Per the owner's explicit Railway stop rule, production application stopped and the owner was asked to refresh the Railway CLI login. No migration, worker/API/web deploy, domain change, smoke mutation, deletion trigger, reconciliation delete or prod-pin move has occurred. No production variable or product code changed during this application attempt. P0 is **incomplete** pending restored Railway access and the remaining checks; the earlier successful provider reads do not override the later refusal.

Evidence is under `release-2-2-5-application/p0/`, including `alert-route.json`, `ci.json`, `source-integrity.json`, `catalog.json`, `addendum-catalog.json`, `schema-before.json`, `provider-summary.json`, `restore-point-approved.json` and the refusal in `worker.json`. Receipt and new operator evidence remain local and uncommitted.

## Owner-authorized retry — 6 November 2026, 05:41 UTC

Railway authentication recovered. The read-only worker preflight succeeded at **05:41:19Z**: prior **8cba9d56-433e-4431-b69b-ceab29cd781c**, no trigger, HTTP200/ok, database present, worker variable fingerprint **0e38658832554144**. The alert-name check again confirmed **RORA_MEDIA_ALERT_EMAIL present**, maintenance-specific name absent, at **05:41:31Z**, before production writes.

Refreshed exact-head CI again passed all ten required jobs on **9f9cb21075d0e6c768a476b542d782cb301e5328**, with the same three run IDs. Source, migration prerequisites, migration41 guards, runtime prerequisites, health/G-0/version policy, API/worker rollback availability, triggers and Vercel production identity passed. Existing fixture authority was verified with a READ ONLY predicate; runtime table SELECT privileges and a proven-absent post identifier were checked. No social mutation occurred. Local application and verification helpers were prepared; they have not applied any migration.

The latest restore point is now **rora-recovery-20261106T041757Z.cms**, **274,747,469 bytes**, present locally and matching the off-site listing with download verification recorded. Six off-site points are present. No backup change was made.

### SSH authentication stop before migration31

The required fresh SSH-agent check returned **exit2**, **ed25519Available=false**, **agentUnavailable=true**. The expected socket exists, but the agent cannot be reached. Raw key listings and account/contact data were not printed. The remote-ref check therefore did not run, and P0 was not marked complete. Per the owner's Git authentication stop rule, execution stopped and the owner was asked to reload the specified SSH agent.

**No migrations, deployments, www changes, smoke mutations, deletion triggers, reconciliation deletions or prod-pin moves have occurred.** All production remains at its pre-release state. The prior Railway refusal is resolved; the current blocker is SSH-agent availability. Receipt and operator tools remain local and uncommitted.

## Production application — 6 November 2026, 05:58–06:03 UTC

The owner reloaded SSH and authorized continuation. At **05:58Z**, ed25519 availability and authenticated remote refs passed: source branch **9f9cb21075d0e6c768a476b542d782cb301e5328**, prod-pin **77f4db665eb4de6f95fadad6780ce5315615ce01**. Railway alert names were rechecked before production writes: **RORA_MEDIA_ALERT_EMAIL present**. Exact-head ten-job CI, live priors and rollback availability, worker health, web identity, transport and prerequisites were refreshed successfully. P0 completion gate passed at **05:58:53Z**. Restore point **rora-recovery-20261106T041757Z.cms** was freshly confirmed locally and off-site before migration31.

Each applied file came unedited from the exact approved source archive, was SHA-256 checked, and ran through `psql -X -v ON_ERROR_STOP=1 -f` in postgres:17 using its own transaction and five-second lock timeout. Connection strings stayed in memory/environment and were not printed or written to evidence. The operator runner blocks repeat application of any attempted migration.

| Migration | Production outcome | Catalog/runtime verification |
| --- | --- | --- |
| 31 | COMMIT, 05:59:03Z; SHA `31a47a1c6456b7fae561825eeef04036bf0407245a537d63a2d523bdad323d43` | PASS34 checks: 12 columns, 11 constraints, two indexes, RLS, exact grants/function bodies and unchanged existing catalog. **D-066 PASS**: READ ONLY `service_role` reader on generated nonexistent stage returned false; direct evidence-table access remains denied. |
| 32 | COMMIT, 05:59:20Z; SHA `77a19af8d68f4eaf6d3a43a60311b8d298dc3e60dcc1947597be94f067466996` | PASS25 checks after correcting a local verifier parser; all three patched function hashes, ownership/ACL/config and unchanged table/trigger catalog matched. Backend READ ONLY provider-only reader returned false for absent admission. |
| 33 | COMMIT, 06:00:38Z; SHA `62fb4a8e1cd4981063b2023ba83a922bf76e862c9a8c40621650619fab06f864` | Catalog PASS47 checks, including exact patched hashes, five helper bodies/paths, allowed service/worker EXECUTE and private helper denial. READ ONLY `service_role` proof-reader returned an empty array. **Worker-role runtime proof BLOCKED**, described below. |
| 34–40 | NOT APPLIED | Stopped before34. |
| 41 | NOT APPLIED | Prerequisites passed; stopped before application. |

### Local verifier correction at migration32

The first check incorrectly classified the three intended function patches as unexpected because its parser required no spaces around `=` in `IF md5(d) = ...`. The migration itself committed with all built-in preimage/postimage guards satisfied. The sequence stopped before33. Read-only comparison confirmed the expected postimage hashes: release **cb9ae9f4d63b4ee902094ccbe3c92703**, admission recorder **c29721285b4d3b6e379dd1bd2d989742**, staged DM writer **5e2dae9e8bed0092c9276946fd226c67**. The local parser was corrected to accept SQL whitespace; baseline ACL/config comparison uses the original P0 catalog where the initial parser omitted a function. The full read-only check then passed. **No SQL was edited or reapplied.** The initial mismatch is retained as `apply/verify-32-initial-parser-mismatch.json`.

### Required stop: migration33 worker-role proof

The operator's database connection is `postgres`, without superuser or permission to SET `rora_media_worker`. `SET LOCAL ROLE rora_media_worker` was refused with **SQLSTATE42501** before the proof reader ran. Read-only catalog diagnosis confirms that the named worker role is NOLOGIN/NOINHERIT/NOBYPASSRLS, has public-schema USAGE and the new reader EXECUTE grant, but `pg_has_role(current_user,'rora_media_worker','SET')` is false. No role, membership, grant or variable was changed.

A separate read-only probe used the existing embed worker's DATABASE_URL retrieved in memory from its authorized service metadata. The connection failed at DNS resolution with **ENOTFOUND**, before beginning a database transaction. No connection string, hostname credential or raw provider variable was printed or saved. This is not accepted as a runtime pass, and an admin-only catalog check is not substituted. Detailed sanitized probe outcome is `apply/worker-runtime-33.json`; the helper is `tools/worker-runtime-read.mjs`.

Per the owner's migration verification/refusal stop rule, no further migration or deployment occurred. The owner was asked for the existing worker-role connection method or coordinator direction. Verification is incomplete, not a proven product defect or an approved gate exception.

At **06:03:23Z**, API health remained **HTTP200 / ok**, exact prior **77f4db665eb4de6f95fadad6780ce5315615ce01**, with all reported workers healthy. This old runtime's account-deletion green state is still not evidence of completed erasure; the addendum has not been deployed. API deployment remains **8876b7ef-3b43-4f0b-811d-3d58c1846bdd**; the worker and web are unchanged. No automatic deletion was triggered, no smoke social mutation occurred, no www change or prod-pin move occurred, and historical reconciliation is still pending. Receipt remains uncommitted.

### Data-preserving rollback meaning, if directed

No rollback was run: the API is healthy and the grant says not to roll back blindly. A reversal of the applied portion would be **33 → 32 → 31**. The old worker is still active; no new worker needs restoration. Migration33's rollback restores the exact previous assessment functions and makes provider exceptions inert while preserving helper signatures and all records. Migration32's rollback restores prior DM admission/release writers under locks; already delivered messages, receipts and outbox records remain. Migration31's rollback disables recording/eligibility while retaining the evidence table/rows and pruning. These reversals do not reconstruct or delete content. The approved rollback hashes remain pinned in the proposal and each `apply-NN.json` receipt. No later migration needs reversal because none was applied.

## Coordinator-directed migration33 proof method — 6 November 2026

The coordinator explicitly authorized continuation using the Release2/migration20 precedent: worker-role catalog ACL proof plus a READ ONLY service_role runtime call now, and the worker's own health/heartbeat and permission-error log proof after deployment. No worker-role impersonation, connection change or grant is required. This direction supersedes the preceding migration33 proof stop; its original refusal remains preserved as `apply/verify-33-initial-worker-role-refusal.json`.

The recheck verifies EXECUTE for `rora_media_worker` on `media_safety_provider_objects_v1(uuid,text)`, `media_safety_provider_result_valid_v1(media_admissions,jsonb)` and `media_safety_provider_required_v1(media_admissions,jsonb)`, with anon/authenticated denied. Both private helpers, `media_safety_provider_object_v1(bigint,jsonb)` and `media_safety_object_identity_v1(jsonb)`, deny the worker and both client roles. The generated nonexistent-ID reader runs as service_role in a rolled-back READ ONLY transaction and returns an empty array. The full catalog remains matched to migration33. Worker post-deploy proof remains explicitly pending and must pass before release completion.

The coordinator also prohibited reading Railway variable values and reuse of the stale worker connection. That connection helper will not run again. The deployment helper's existing in-memory variable-fingerprint reads require reconciliation with this newer restriction before deployment; no such read has been made after the instruction.

## Migrations34–41 complete — 6 November 2026, 06:14–06:16 UTC

Following the coordinator's explicit direction, migration33's revised pre-deploy proof passed **52 checks** at **06:13:16Z**; the worker's own post-deploy health/heartbeat/log proof remains pending. No extra SQL, role change or variable access was used to resolve it.

| Migration | COMMIT UTC | Verification |
| --- | --- | --- |
| 34 | 06:14:06 | PASS37; one nullable jsonb stage column, exact four function bodies/ACL/paths, existing schema/grants/RLS preserved; service_role nonexistent Hub stage read returned NULL in the existing account50 fixture. |
| 35 | 06:14:11 | PASS31; exact three patched function hashes and private helpers, unchanged schemas/ACL/trigger wiring; backend read-only stage/receipt counts succeeded. |
| 36 | 06:14:53 | PASS19; exact bounded counts-reader definition/security/ACL; backend read on a proven-absent post returned no rows. |
| 37 | 06:14:59 | PASS20; boolean/defaulttrue and revision/default0 columns, validated safe-integer constraint, exact owner CAS function/ACL; backend LIMIT0 read succeeded. |
| 38 | 06:15:48 | PASS31; eight nullable lifecycle columns, five exact indexes, three service-only functions/paths/ACL; backend LIMIT0 read succeeded. No call mutation invoked. |
| 39 | 06:15:53 | PASS25; next_attempt_at and pending-webhook index, both service-only functions/paths/ACL; backend LIMIT0 read succeeded. No processing RPC invoked. |
| 40 | 06:16:10 | PASS22; nine-column private receipt table, eight validated constraints, primary-key index, RLS/no client policy, service SELECT/DELETE only and exact commit RPC. **D-066 PASS: service_role count0**, READ ONLY / ROLLBACK. |
| 41 | 06:16:19 | PASS52; all five original guards accepted, nine-column private verification table, eight validated constraints, two indexes, RLS/no client policy, service SELECT/UPDATE/DELETE only, six exact function bodies/paths/ACL. **D-066 PASS: service_role count0**, READ ONLY / ROLLBACK. |

All eleven migrations are applied once and have their required pre-deploy verification. Full forward/rollback SHA-256, timestamps, catalog comparisons and runtime evidence are consolidated in `apply/summary.json` and each `apply-NN.json` / `verify-NN.json`. Constraint expressions and index definitions were additionally inspected against the exact SQL. All existing table ACL/RLS/policies/triggers and unrelated function definitions stayed unchanged by each step. Migration41 SHA **49dc62b64fa67d3699821eb466f6289566598500b8bc5379b69f27751f673cf7**; rollback **7c3a5dd167328303084e3df86511dadc7d8b5093a46992a67926c7ba53f0eaaa**.

The pre-API deletion baseline is counts-only: **2 purging, 2 due, 0 verification items**. No deletion trigger or manual review/request edit occurred. The old API remains healthy on77f4db66 after all migrations; its old gate still applies until the new API is deployed.

### Prepared deployment checks and pending clarifications

The exact-head guarded worker/API tools and retargeted one-POST Vercel tool are prepared. `web-verify225.mjs` checks all six association URLs against approved-source bytes and renders the current privacy/interim/GIF notices plus the upcoming privacy and Terms GIF notices. `www-serve225.mjs` is limited to the approved www redirect removal after exact-head web READY. `post-deploy-read.mjs` records health, worker heartbeat and codes/counts-only logs; the API variant reads deletion completion/verification/alert acknowledgments without identities. These tools have been syntax-checked; none has deployed or changed a domain yet.

Two concise clarification requests remain pending while deployment is held:

1. The coordinator's latest instruction, **“never read Railway variable values,”** conflicts with the existing guarded `rel.mjs deploy` implementation, which retrieves those values only in memory to calculate and compare HMAC fingerprints. The session has not read variable values since that instruction. The owner was asked whether that existing fingerprint-only guard remains permitted; no guard has been removed or weakened. Read-only GraphQL schema inspection found the variables interface is a scalar, not a selectable names-only object. No variable values were requested by that inspection.
2. Account50 has no Main or Verse DM whose counterparties are within the designated28/30/50 fixture set. Its one Main thread has not been used or broadened to another recipient. The existing28↔30 Main thread2 and Verse DM were confirmed by membership-only reads. The owner was asked to authorize one benign built-in GIPHY GIF plus `[sweep-test]` text in the existing Main thread, followed by unsend and session removal. This also clarifies a picker-GIF exception to the generated-media-only instruction. No session or social mutation has been performed for this proposed smoke.

No worker/API/web deployment, www change, smoke mutation, reconciliation deletion or prod-pin move has occurred. Nothing has been rolled back. The application receipt and new evidence remain local and uncommitted. The next production action is the guarded worker deployment, once the fingerprint-read restriction is clarified; the worker proof for33 must then pass before continuing to API.

## Coordinator clarifications accepted; Railway authentication stop — 6 November 2026, 06:43 UTC

Both pending clarifications are resolved and persist for subsequent continuation:

- The existing deploy guard may retrieve Railway variable values **in memory solely for its HMAC fingerprint comparison**, exactly as in2.2.4, using `~/.config/rora-release/fingerprint-key`. Values must never be printed, logged, stored or used for connection credentials or any other purpose. The earlier stale-worker connection probe must never be repeated. The existing guarded deploy tools therefore remain appropriate without a weakened check.
- One benign GIPHY-picker GIF, selected with a neutral search such as “thumbs up,” plus the exact text **`[sweep-smoke 2.2.5] GIF + text`**, is approved in the existing **28→30 Main DM**. Mint a fresh28 session through the approved e2eSession.mjs, confirm delivery from30's side, unsend, and drop the temporary sessions. Ledger the message ID, times and reversal. Existing phone sessions must remain untouched. No new DM, friendship or membership is authorized. This replaces the provisional test-text wording in the preceding entry.

The first read-only Railway pre-deploy check, `rel.mjs rail`, returned **Railway request failed: Not Authorized** at **2026-11-06T06:43:04.006Z**. Per the owner's explicit authentication stop rule, no deployment was attempted and the owner was asked to refresh the CLI login. All eleven migrations remain applied with their recorded pre-deploy checks; migration33's worker post-deploy proof is still pending. No new production write, smoke action, domain change or pin move occurred in this continuation. The operator did not attempt automatic credential renewal or modify any variable. Receipt remains local and uncommitted.


## Worker deployed; API held for missing batch heartbeat — 6 November 2026, 06:55 UTC

After the owner's login refresh, SSH and provider preconditions passed. The guarded worker deployment rechecked all10 CI jobs on exact9f9cb210, the rollback prior, zero worker triggers, health and variable HMAC. It created exactly one deployment:

- **Worker:** `577d7bc1-b4c8-4cbf-b1f7-10e4aa77bcfb`, source `9f9cb21075d0e6c768a476b542d782cb301e5328`, created06:46:23.394Z, SUCCESS06:49:51.291Z, guarded PASS06:49:52.396Z, canRollbacktrue.
- **Worker rollback prior:** `8cba9d56-433e-4431-b69b-ceab29cd781c`, source `e298456f4e6fdee3d46066e6f6bc922e0e666d42`; confirmed canRollbacktrue before the deploy.
- Health200/ok; database configured; worker variable HMAC unchanged (`0e38658832554144`), other service deployments unchanged, worker triggers0. Full sanitized deployment chronology is `deploy/worker.jsonl`.

Migration33's coordinator-directed post-deploy proof has three components. Two pass: worker health200/ok and complete deployment logs through06:54:54Z (8lines), with **0 SQLSTATE42501, 0 permission-denied, 0 heartbeat-write failures**. The third remains unproven: a READ ONLY / ROLLBACK query of `platform_process_runs` finds **0 worker.embed rows since deployment creation**. Across retained history there are115 succeeded rows, latest **2026-11-06T00:01:09.165Z**, and no failed rows. The verification helper correctly reports passfalse rather than substituting old evidence.

Source inspection explains the gap: `embed-worker/rora_embed_worker.py` records `worker.embed` only after the legacy `/process` embedding batch (or its optional poller failure). `/health`, `/moderation/capabilities` and the media-dispatch lanes do not record that batch heartbeat. A quiet worker therefore cannot produce this particular proof just by waiting for health requests. No `/process`, dispatcher, job processor, social create or variable change was invoked to manufacture a heartbeat. There is no evidence here of a new deployment regression; the required proof is nevertheless incomplete.

Additional **read-only** worker proof, at06:54:46Z: authenticated GET `/moderation/capabilities` returned200/ok, boot time **06:49:39.469200Z** (this deployment), active policytrue, admissionLedgertrue and screeningResultstrue. Both image/video lanes were idle with claimed0/finished0/errors0. This endpoint executes policy/catalog reads through the worker's existing runtime connection. Credentials came only from the owner-authorized local backend `.env`, stayed in memory, and were not read from Railway variables. No job was started. Sanitized output: `deploy/worker-capabilities.json`.

The concrete proposed resolution is to accept this authenticated worker-runtime database capability read plus fresh health and zero permission errors **in place of the unavailable legacy batch heartbeat**, retaining its absence explicitly. This is not applied as an exception: the coordinator explicitly required “health/heartbeat ok”, so owner/coordinator direction is required before proceeding. Alternatively the owner may specify a permitted heartbeat proof that does not process unrelated work. No code, schema, variable or guard was changed.

At06:55:23Z the API remains HTTP200/ok on77f4db66 with all reported workersok. At06:55:24Z Railway confirms only API deployment `8876b7ef-3b43-4f0b-811d-3d58c1846bdd` active, one prod-pin trigger, unchanged API HMAC `9606481ce9f8bc4e`, and the new worker active on9f9cb210. The old API's deletion health still does not prove the two pending deletions completed. Evidence: `deploy/pre-api-hold-health.jsonl`, `deploy/pre-api-hold-rail.jsonl`, and both timestamped `deploy/worker-proof-*.json` files. API/web deployment, www change, smoke, historical reconciliation and prod-pin remain pending. No rollback was performed.

## Owner-approved worker proof substitution; continuation

The owner explicitly approved worker health plus its own runtime database reads and zero permission/42501 errors as migration33’s post-deploy proof. This proof is **PASS**. The legacy batch heartbeat remains **PENDING until the embedding batch’s next scheduled run**; it will not be triggered by the operator. This supersedes the preceding hold, without changing the failed-to-observe heartbeat evidence. Proceed with API, web/www, smoke, reconciliation, prod-pin and receipt under the existing grant. Evidence: `deploy/worker-proof-approved.json`.


## API, web and www deployed — 6 November 2026, 07:30–07:39 UTC

The owner approved continuation after migration33’s proof substitution. The API alert variable was reconfirmed by NAME only: `RORA_MEDIA_ALERT_EMAIL` present, `RORA_MAINTENANCE_ALERT_EMAIL` absent. SSH ed25519 identity was available. The guard repeated exact9f9cb210 CI: Baseline42148754694 (4passed), Secret Scan42148754801 (2passed), Backend42148754775 (4passed, including Legal Artifact Integrity). All10 required jobs passed; no exception.

| Surface | New deployment | Rollback target | Result |
| --- | --- | --- | --- |
| Worker | `577d7bc1-b4c8-4cbf-b1f7-10e4aa77bcfb` | `8cba9d56-433e-4431-b69b-ceab29cd781c` | Exact9f; health/runtime database reads pass, zero permission/42501 errors; approved heartbeat substitution, heartbeat still pending. |
| API | `e6efdd99-d657-484a-927c-5e439236bea9` | `8876b7ef-3b43-4f0b-811d-3d58c1846bdd` on77f4db66 | Triggered07:30:43Z, SUCCESS07:33:47Z, guarded PASS07:33:48Z. Health200/ok exact9f; variables/unrelated services unchanged; one prod-pin trigger. |
| Web | `dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU` | `dpl_DVK1MgocjdsdkcXA2nmEwQeMa67j` | One POST; READY07:37:41Z, gitSource SHA9f9cb210, aliases bare/app/www. |

The web source is the approved addendum head, not the superseded original release. The guarded www-only domain PATCH removed its `rorasocial.com` redirect, with no variable or unrelated domain change. All six association GETs returned200 application/json without Location/redirect. `assetlinks.json` SHA-256 **d73a6d9c4aba05b7230d55bbe6074c370c228e36fd0dcbe6dcb92ab5f95e6171** and `apple-app-site-association` **ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2** match approved source bytes on every host.

Rendered current privacy pages on all3 hosts retain both interim notices and the GIF notice with exact proposal hashes. Upcoming privacy and Terms also match their GIF-notice hashes. No public legal text was edited or activated. Evidence: `web/logs/W1-request.json`, `web/logs/W1-deployment.json`, `web/www-*.json`, `web/verification.json`, rendered screenshots. G-0 denies three direct protected routes403/origin_not_allowed and serves them through Cloudflare200; iOS/Android version floors remainnull, updateRequiredfalse. Evidence: `smoke/transport-after-api.json`.

### Deletion settlement: automatic only; completion gate still pending

At the first new-API sweep, both requests retained the prior API’s leases through07:37:28Z. The new addendum correctly kept `essential.account_deletion` failed with `essential_cleanup_pending` during these skipped sweeps; it did not erase the alert condition.

At07:38:41–42Z the scheduler automatically claimed both requests, passing the removed copy-review gate and opening their media-removal checkpoints. Each first checkpoint attempt enqueues its existing two-pass namespace purge and returns `media_purge_pending`; the account claim keeps its existing30-minute lease until **08:08:42Z**. This is the current recorded blocker, not an accepted smoke result. No forced retry, scheduler invocation, SQL mutation, request/review change, portal action or lease shortening was performed by the operator.

Read-only evidence at07:42:41Z confirms **2 account checkpoints, 2 accepted** (processed CDN generation reached both pinned purge generations); cache invalidation had no provider error. The scheduled deletion retry is being observed until08:13Z, with no production writes by the observer. Any new error stops that observation. The completion gate still requires2 purged,2 completed verification items, both alert acknowledgments, and a successful account-deletion sweep. Evidence: `deploy/deletion-step-read.json`, `deploy/deletion-media-checkpoint-read.json`, `deploy/deletion-settlement-observation.jsonl`, `deploy/deletion-codes-log.json`. No account identifiers, handles, addresses or request content are present in these reads.

The smoke helpers under `smoke/` have been prepared and syntax-checked. They have not minted sessions or performed social actions. Their fixture files prevent automatic create/send replay; each approved action and reversal will be appended to `social-ledger.md` when executed. Existing phone sessions are never touched.


## Automatic retry outcome and Railway login stop — 6 November 2026, 08:10–08:16 UTC

The read-only observer did not trigger, renew, shorten or otherwise change a deletion claim. It observed the existing scheduler skip leased requests while preserving non-ok status, then automatically retry after lease expiry. Both media purge checkpoints were already accepted. At08:10:41Z a new account-deletion sweep began. It completed one request; the second advanced through media, derived_data and retained_copies but did not complete the database phase.

Read-only production facts at08:13:22Z:

| Observation | Result |
| --- | --- |
| Requests | **1 purged, 1 purging** |
| Remaining request | media/derived_data/retained_copies succeeded; database/sessions pending; no per-request last_error_code recorded |
| Remaining claim lease | **08:40:47.072Z**; unchanged by the operator |
| Verification items | **1 pending verification, completed1, alerted1** |
| Worker | `essential.account_deletion` failed, `essential_cleanup_pending`; latest completed sweep did not meet the2-purged completion gate |
| Other reported workers | allok at08:11:53Z |
| API health | HTTP200/ok, exact9f9cb210 |

The single completed verification row’s alerted_at acknowledgment is written only after the approved count-only operator sender returns accepted (`sent:true`). Source sends once per pending batch; this observed sweep therefore provides one accepted count-only post-purge operator alert. It is not evidence that the remaining request completed, and no Verified action was taken in the portal.

A further counts-only read found **0 Apple identities / 0 sealed Apple tokens** for the remaining purging request. The retained-copy step also remained succeeded. This narrows the observed stop to before database-step completion; it does not establish the underlying database/transport error. No account ID, handle, address, request body or secret was emitted. Evidence: `deploy/deletion-settled-db.json` (filename denotes the settlement observation, **not a PASS**), `deploy/health-after-settlement.json`, `deploy/deletion-second-outcome.json`, `deploy/deletion-remaining-apple-counts.json`, `deploy/deletion-settlement-observation.jsonl`.

The attempted deployment-log verification returned **`Railway logs failed: Not Authorized`** at approximately08:11Z. Per “Railway: if it answers Not Authorized, stop before any write and ask the owner to refresh the login,” the operator requested the owner’s Railway CLI login refresh. No Railway automatic refresh, variable change, redeploy, SQL write, manual deletion/review edit or social action followed. The observer reached its bounded deadline and ended; it reported no SETTLED result and is not treated as passed.

This is a failed release completion gate, so the remaining smoke actions, historical reconciliation, prod-pin move and receipt push are stopped. There is no receipt commit yet. API, worker and web remain on9f9cb210 with the rollback targets recorded above. No rollback was attempted: HTTP health/G-0 remain healthy, and account deletion was already blocked on the prior API; no regression of the grant’s existing-functionality rollback conditions has been demonstrated. Any old-API rollback would still require the proposal’s keyed-create traffic fence.

Vercel’s additional read-only identity check initially returned403 after token expiry. Its existing CLI refresh via cached `vercel whoami` succeeded under the owner’s standing allowance, without printing its output. The subsequent check proves **gitSource.sha exactly9f9cb210**, READY production, and all three host aliases pointing to `dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU`, with www redirectnull. Evidence: `web/identity.json`. No extra deployment or domain mutation was made for that check.

The local smoke helpers are prepared and syntax-checked but **unexecuted**. Their e2eSession import is byte-identical to the exact approved export. No temporary session exists to drop, no message/post exists to reverse, and no membership, friend request or real call occurred. The application receipt and evidence remain uncommitted pending resolution of this stop.


## Read-only resumption and precise deletion failure — 6 November 2026, 08:39 UTC

The owner refreshed Railway authentication and requested continued progress without repeated pauses. Read-only deployment metadata succeeded at 08:28:58.998Z: the approved API deployment remains SUCCESS on `9f9cb210`, with rollback available. No production write was made during this diagnostic resumption.

### Evidence and causal chain

- Sanitized API logs from the last success, **07:33:28.550Z**, through **08:38:56.472Z** contain **897** lines (below the 5,000-line limit): **3** `purgeAccount` failures, **0** `runDeletionSweep` lines, and **33** consecutive `Essential maintenance needs retry` lines. The purge codes are **2** `media_purge_pending` and **1** `VL018` at **08:10:51.306428803Z**. All retry lines report `essential_cleanup_pending`. Raw logs and error content were kept in memory only; the evidence contains whitelisted codes, function/step names, timestamps and counts. The logs do not supply a database stack; the statement identification below comes from source and live count predicates.
- The remaining request is leased and approximately **13 days 11 hours** overdue. Its persisted request error is null, despite the logged SQL failure. `media`, `derived_data` and `retained_copies` succeeded; `database` and `sessions` remain pending. The worker's first failure remains **07:34:41.661Z**, last success **07:33:28.550Z**. Unlike the old behavior, skipped runs have not cleared this failure.
- A rolled-back REPEATABLE READ / READ ONLY transaction confirmed `remove_owned_media_references(jsonb,text[])` is immutable and byte-matches the reviewed function body before using it in SELECT-only predicates. The remaining request has **0** owned references. The cross-Verse cleanup would change **0** builder configurations, compiled payloads or canonical documents across **66** canonical, **1** legacy and **11** unclassified candidates. The media-cleanup source block is unchanged between the pre-41 live fixture and migration 41 (SHA-256 `60346c379bfdaa08806781e3d0933ca38be576fed6e5b3c5f056de93b3e8e1d4`). The initial suspicion of that statement is superseded.
- `finalize_deleted_owner_verses(bigint)` byte-matches the September implementation in `backend-logic/scripts/sql/2026-09-06_legal_account_lifecycle.sql:187`; live body SHA-256 **`991a18df48e08e4b79e04a20e7abee16db8db1b2c2a3cea6493826a5fe4fa522`**. Its statement at line 196 sets the departing owner's non-predefined Verses to ownerless/archived and clears builder configuration, compiled payload and governance. **3** matching Verses are canonical and currently discarded; clearing each builder configuration is a real change.
- The enabled `verses_builder_config_freeze` trigger calls `variant_config_guard_builder_config`, which rejects every real builder-config change while that Verse has canonical authority, with **`VL018`**. This explains the finalizer failure. This finalizer/guard conflict predates this release and became reachable after the approved manual-review gate removal. The database purge transaction fails atomically; earlier external media cleanup is a separate completed prerequisite.
- Those Verses have **3** canonical documents and **6** revision rows. `verse_config_revisions` has a restrictive FK to `verse_configs` and an enabled append-only guard (`variant_config_reject_mutation`, `VL099`). These are relevant to a complete repair: skipping the frozen-column write or broadly disabling guards would not establish correct erasure of canonical copies.
- The owner describes the two requests as test accounts. The remaining request has **no** matching explicit account reference in the checked social ledgers. That is the ledger-check result, not a contrary assertion about the owner's knowledge; no identity or request content was output.
- Regression gap: `backend-logic/tests/automaticAccountDeletion.pgproof.mjs:52` stubs media-reference cleanup as identity and line 54 stubs the finalizer as a no-op. The proof's minimal `verses` table has no canonical freeze trigger. Its passing results therefore did not cover this interaction.

### Smallest repair scope for owner/coordinator review

This is **SQL code in the account-deletion finalizer**, not an administrative review action or a hand-written update to deletion requests. Add a guarded correction that lets an actively claimed, legally permitted account purge archive/erase its still-owned canonical Verse data while preserving ordinary canonical write protection, the child-safety hold, transferred/predefined Verses and other members' content. Explicitly account for canonical documents, retained revision/event copies and their existing retention rules; the present evidence establishes their counts, not an approved decision to delete all history indiscriminately.

Use the real finalizer, canonical schema and freeze/append-only guards in a disposable regression proof. Cover the observed discarded canonical owner-Verse case, successful automatic completion and verification alert, ordinary unauthorized builder writes still refused, legal hold still deferred, transferred/predefined Verse preservation, and retry safety. A new guarded migration and rollback must be reviewed and approved before application; no migration number or new release head is assumed here. The existing reviewed release remains `9f9cb210` until explicitly superseded.

No fix, trigger bypass, request/review edit, manual retry, portal action or real deletion was performed. The scheduler alone made the automatic attempts. Per the grant, further release writes and prod-pin remain stopped after this failed smoke. The prior service rollback targets remain recorded above; no rollback was attempted because no regression of the listed existing user features has been established, and the old manual-review gate already prevented these deletions.

Evidence: `diagnosis/canonical-purge-counts.json`, `deploy/deletion-runtime-codes.json`, `tools/diagnose-canonical-purge.mjs`, `tools/diagnose-deletion225-logs.mjs`. All diagnosis database transactions rolled back.


## Narrow migration 42 preparation: owner data-check stop — 6 November 2026

The owner authorized preparation only, with no production application and no canonical-guard weakening, and required a stop if personal data is found. The three Verses are the discarded A2a outreach verification fixtures (Reader, Showcase, Channel Hub). Production has **5** canonical-Verse owners, **4** with active canonical Verses. The layout JSON has no detected personal data or owned media, but canonical metadata contains **3** subject-linked `updated_by` fields; revision and event history each contain **6** subject-linked `actor_id` fields. Three outreach creator references also remain. The manifest orders history deletion, while the unchanged append-only guard would reject it with **VL099** after VL018 is addressed.

Preparation stopped before migration 42 or product edits, under the owner's data-found condition. No commit, CI run, deploy, migration, pin move or manual retry occurred. The full coordinator audit and proposed minimal-redeploy alignment are in [the canonical finalizer review](release-2-2-5-canonical-finalizer-review.md). The prior production stop remains in force.


## Coordinator continuation A: completed smoke and new GIF stop — 6 November 2026

The coordinator authorized completing the grant on exact `9f9cb210`, accepting the canonical deletion as an open item, then preparing a separate claim-fenced anonymisation migration 42 after the receipt. Authority is recorded in `deploy/deletion-open-authorization.json`. The helper gate was updated to report that precise accepted open item, not to call the deletion healthy. It has not been run successfully or used to authorize a pin move.

At **09:22:11Z**, `rel.mjs ci 9f9cb210...` reconfirmed all ten required jobs green (runs **42148754694**, **42148754801**, **42148754775**). API deployment `e6efdd99-d657-484a-927c-5e439236bea9` remains SUCCESS on 9f, rollback available. SSH agent authentication passed. Health is HTTP 200 / ok on 9f, with **18** workers ok and only the accepted `essential.account_deletion` failed.

### Completed and reversed smoke

- Account 50 / existing Verse 293: one fresh keyed text post, **3514**, operation **`0a6a1186-5a38-4a28-84ba-572d41e2fcea`**, created **09:22:34.553Z**. Immediate author payload is visible/full; receipt committed and `canReplay=false`; an unknown key is unknown/non-replayable; account 28 receives 403 for the private receipt. Exact post-focus read passed.
- Like count **0→1→0** and comment count **0→1→0**, including fresh count reads and matching mutation response counts. Comment **160** deleted, like reversed, post **3514** deleted **09:23:06.274Z**. Backend-runtime read: **0** post rows and **1** retained committed receipt; status becomes `committed_unavailable`, still non-replayable. Private/removed preview image matches the generic unavailable image; no caption disclosed. Non-member counts are unavailable.
- Image-save policy on Verse 293: owner toggle true→false persisted; account 28 refused with 403 `NOT_VERSE_OWNER`; owner restored true. Revision advanced **0→2**, as expected. No ownership/membership changed.
- Share capability: private Verse 293 false, public Verse 1 true. Predefined Aesthetic room creation is disabled in capabilities and its deprecated add route returns 409 `aesthetic_room_creation_disabled`, creating no room.
- Existing legacy ended call only: history returns **2** rows, state ended/non-replayable, non-participant 403 `call_not_allowed`. A prerequisite read confirmed no v2 lifecycle rows in that thread, so these GETs did not transition a real call. No call was placed.
- Existing owner-controlled public post 1417 returns a real image preview; crawler reads leave share count **0→0**. Human link redirects to the exact post on rorasocial.com.
- Initial share assertion used the wrong helper response shape. Source `verseService.js` returns `{recipe_state: out, traceId}`. The helper was corrected to read `recipe_state.capabilities` and resumed after the already completed/reversed policy check. No product edit, repeated policy mutation or suppressed product failure.

All actions, IDs, times and reversals are ledgered in `social-ledger.md` and `smoke/ledger.jsonl`.

### GIF smoke: definite non-commit and exact cause

The approved neutral search returned five GIPHY results. Option 0, provider ID **`tIeCLkB8geYtW`**, was visually checked as a benign Shaun the Sheep thumbs-up. Exactly one send was attempted in existing account 28→30 thread 2, with the approved text, at **09:26:07.126Z**, operation **`239394f2-bb5c-4598-a909-81173e925ec3`**. It returned HTTP **400 `external_media_unverified`** at **09:26:08.324Z**, before a message ID existed. There was no resend or alternate URL submission.

A fresh read-only by-ID request at **09:28:14.830Z** returned 200, GIPHY and the same provider ID. Both URLs use allowlisted `media0.giphy.com` and the same `/<providerId>/giphy.gif` suffix. Both have a `/media/v1.<tracking-prefix>/...` path; **the full paths differ**. `backend-logic/shared/externalMediaImport.js:102` requires `canonical.pathname === requested.pathname`, so the legitimate search selection is refused. The frontend passes the search URL unchanged (`MessagesSection.jsx` GIF normalization); the operator's payload follows that contract. The prior 2.2.4 Main-DM path called `fetchAllowlistedGif` directly and had no search/by-ID exact-path comparison. This establishes an existing GIF-path regression, not an operator payload-format mistake.

Read-only production proof at **09:29:28Z**: **0** messages for the attempted operation, **0** operation receipts, **0** v2 call lifecycle rows and **0** pending v2 provider cleanups; one committed keyed text receipt remains from the correctly reversed smoke post. No GIF cleanup mutation is needed because no GIF message committed. Fresh session balances are zero for accounts 28, 30 and 50; phones' sessions were untouched.

Evidence: `smoke/gif-path-diagnosis.json`, `smoke/gif-no-commit.json`, `smoke/rollback-read-only-state.json`, `smoke/fixtures.json`, `smoke/ledger.jsonl`. G-0, both version policies and exact live API health passed at **09:26:24Z** in `smoke/transport-final.json`. The accepted deletion state was independently matched in `deploy/deletion-known-open-current.json`: one purged, one purging, one completed verification and one accepted operator alert, all other workers ok.

### Required decision before rollback or repair

The grant's smoke-failure stop applies to this new regression. The release proposal's **Explicit rollback order, step 1** requires an owner-operated, verified maintenance fence preventing keyed creates from reaching the old unkeyed API; it explicitly says to stop rollback for an operator decision when no safe fence is available. No such fence has been established or verified, and this grant does not authorize adding production variables or changing another service to improvise one. Therefore web/API/worker remain untouched, with no SQL reversal. Existing prior targets remain documented above.

A forward GIF correction is outside the newly granted canonical-erasure-only code scope and needs explicit coordinator authorization/review. Alternatively, the owner must establish/authorize a verifiable keyed-create traffic fence before the prescribed rollback can proceed. No workaround, guard relaxation, new send or product edit was made. Reconciliation, pin, receipt publication and the subsequently ordered erasure implementation remain pending.
