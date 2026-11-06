# Release 2.2.5 account-deletion addendum — coordinator review

This is the historical pre-application coordinator review. Production application and subsequent state are recorded in [the application receipt](../release-2-2-5-application.md); the unshipped/approval statements below describe their recorded review time.

Owner grant: 6 November 2026. Branch **server/platform-sweep-225-del-r**, based directly on **ddfbe34e8a03efd6bb8284e139cfc19375f7c678**. This branch name supersedes the original `...-del` name under the owner's supporting-file authorization.

**Implementation prepared; production remains unchanged.** Migration 41 is unapplied. Migrations 31–40, worker/API/web deploys, www change, reconciliation and prod-pin move have not started: the original release stopped during P0. No production deletion or retry was triggered, no deletion request/review was edited, and no user email was sent. The existing scheduler alone continues operating on 2.2.4. The next production write requires the owner's approval after coordinator review.

The addendum's approval timing overrides AGENTS.md's ordinary same-task migration application instruction. This is intentionally a reviewed, unshipped migration, not a claim that live schema matches the new code.

## Behavior and retention

- The existing immediate hide/closure, 30-day recovery deadline, explicit restoration, claim/lease and cleanup checkpoints are unchanged.
- Both the JavaScript and database purge paths stop requiring `account_copy_reviews` and `assert_admin_erasure_ready_v1`. No review rows are fabricated or updated. Legacy root-only review APIs remain for compatibility; the new portal uses post-purge verification.
- Child-safety preservation still defers erasure, including pending preservation. An unreadable hold fails closed. The database rechecks the legal hold before staff disposition and account removal.
- Staff candidates use the existing identity/text inventory, including the opened sealed address, without logging or storing that address. The automatic audit predicate requires an explicit target/linked actor/subject control, named identity field (including nested user IDs), or complete identifying text; unrelated numeric counters and handles embedded inside other words are preserved. The former broad candidate scan remains unchanged for legacy manual review. Under the existing staff-table locks, default disposition for identifying records is **erase**. Existing record-specific holds survive, including holds whose review is overdue (a review deadline is not release authority). Existing reviewed/cleared, unchanged-hash records survive only under enabled `security_accountability` (maximum 30 days from the original retention origin) or `rights_compliance` (maximum 90 days) rules and an unexpired, bounded expiry. This creates no new retention permission or renewed clock. Unreviewed, changed, expired or unsupported records are erased. Existing restricted, non-individual historical audience aggregates remain; no individual's contribution is recoverable.
- Existing record controls retain their review/expiry/hold schedules. The purge's identifier detachment refreshes hashes only for retained staff records, so later scheduled expiry can still compare and erase them. No retention date is extended.
- Migration 41 adds backend-only `account_deletion_verifications`. During the database phase it stores only staff disposition counts; `finish_account_purge_v2` atomically marks it completed with the purge, records cleanup-step outcomes, and explicitly marks backups, provider derivatives and historical copies **unknown**. Unknown is never represented as no copies. No subject name, handle, account ID, email or copied text is stored in this inventory.
- The essential sweep sends a count-only post-purge notice through the existing configured operator email route. Delivery is acknowledged durably only after acceptance. Failures retry; a concurrent copy report cannot lose its own notice. Delivery is at least once: a process crash after provider acceptance and before acknowledgement may repeat the generic notice. No new variable or email route is introduced.
- Admin and root can list completed verifications, inspect automated evidence, report later copies by category/count and record **Verified**. A fresh action-bound execution intent binds the exact request reference, revision and decision. The database independently requires an active admin/root and enforces revision comparison. It records verifier and time and writes an operator audit event without the deleted person's identity. A later copy report reopens verification and alerts again; it never reopens the account or blocks a purge.
- Closed verification evidence expires after 90 days. Re-verifying an already verified row cannot restart that clock. A legitimate later copy discovery can open a fresh investigation from the retained completed-deletion reference even after evidence expiry; the report category/count supplies its reason. Open investigations remain until resolved. The existing anti-resurrection ledger is untouched.
- Due-but-failed or due-but-leased/skipped requests leave `essential.account_deletion` non-ok. Skipped attempts no longer clear failure history or reset operator alert accumulation.

## Portal menu evidence

Read-only live static check at 2026-11-06T01:54:50.576Z: document and asset HTTP 200; asset SHA matches the exact live 2.2.4 bundle; Deletion requests and Store revocations strings exist. Cloudflare reports DYNAMIC, no Age and no Cache-Control. Thus a missing entry is not explained by an outdated deployed bundle. The existing Deletion requests capability is root-only and demonstrably hides it from admin. It is now visible to both admin and root via the separate `verify_account_deletion` capability. The SPA document now sends `private, no-store`; real HTTP tests verify it. The owner's historical browser cache/session/tier was not inspected, so a stale browser index is **not claimed proven**.

The portal was rebuilt into `backend-logic/priv-portal-dist`. No public web/client source changed. No phone/store action was performed.

## Migration and rollback

- `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.sql`
  - SHA-256: `49dc62b64fa67d3699821eb466f6289566598500b8bc5379b69f27751f673cf7`
- `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.rollback.sql`
  - SHA-256: `7c3a5dd167328303084e3df86511dadc7d8b5093a46992a67926c7ba53f0eaaa`

Apply after migrations 31–40 and approval, before this API. The migration is one transaction with a 5-second lock timeout. It verifies exact pre-change function-definition hashes for purge, completion, legal hold, staff candidate matching and staff hashing, creates the restricted table/RLS/ACL/index, and replaces only the purge/completion path plus its new helper and verification writer. It does not rewrite existing data while applied.

After approval, verify table columns/constraints/index, RLS and service-only grants, function definitions/search paths/ACL, and perform D-066 through the actual backend runtime identity. These are proven on the disposable database but **not yet on production**.

Rollback first requires the original release proposal's API traffic fence and rollback order. SQL rollback checks the changed function hashes, locks deletion requests, restores the exact former purge/completion functions and revokes the new verification mutation RPC. It preserves the new table and every evidence row; no DROP or row deletion is performed by rollback. It cannot restore accounts that automatic cleanup already erased. The new forward migration deliberately refuses an already-existing table; do not reapply it blindly after rollback.

## Verification

- Whole local backend Vitest: **298 files, 4,665 tests passed**, Node 22, isolated fixture service URL. After the final later-copy/retention refinement: targeted **5 files, 32 tests passed**; CI will rerun the whole suite on the exact pushed head.
- All **28** workflow-listed security/disposable PostgreSQL proofs passed locally, including new migration 41 (8 scenarios), with runtime-role read, admin/root/missing/mod/inactive authority, claim fence, child-safety evidence/pending hold, ordinary/changed/expired staff erasure, narrow retention, evidence/alert intent, late-copy reopening, ACL/RLS and exact rollback/evidence preservation. The final proof also checks the 30-day security retention clock remains unchanged.
- PostgreSQL fixture uses exact captured pre-41 function bodies and staff schema; unrelated unchanged purge tables/helpers use minimal synthetic shapes. It is not a full production restore rehearsal. No production row was copied into the fixture.
- Node portal-mount/release-gate contracts: **21 passed**. Portal document no-store verified over real HTTP. An initial combined invocation included a Vitest-only file in Node's runner and failed that runner selection; rerunning with the correct runner passed, and the whole Vitest suite includes that file.
- Portal production build passed; only the existing large-bundle warning. `git diff --check` passed.
- Legal Artifact Integrity passed: **357 bindings**, `activationAllowed=false`. No public legal text changed.
- Post-purge alerts were tested with injected senders; no live alert or user email was sent.
- Exact pushed-head CI and run IDs will be recorded after the push gate finishes.

## Supporting-file authorization: every changed line

Only `.github/workflows/backend-suites.yml` changed among workflows:

- Line 128: `tests/verseContentPolicy.pgproof.mjs; do` becomes `tests/verseContentPolicy.pgproof.mjs \`.
- Line 129 (added): `tests/automaticAccountDeletion.pgproof.mjs; do`.

The push filter, Legal Artifact Integrity condition and all other workflow lines remain byte-identical to ddfbe34e. `shared/legal/release.json` changes only these five already-bound hashes; the count stays 357:

| Line | Source | Previous SHA-256 | New SHA-256 |
| --- | --- | --- | --- |
| 54 | `backend-logic/moderationArch/privilege/privilegePolicyGate.js` | `9248b4629a0e06b3992b2cdd433a188c54d342099d97b4cb424eec5ec3a382aa` | `4bb975f85a0d56be71ab83536cf4d36d0d841a1e7a61fef90b91271129d3312d` |
| 55 | `backend-logic/moderationArch/privilege/privilegeRouter.js` | `f27c8a19e61887359a9ae28158104c6037dae2a17962a3946f28501a4a9c8532` | `c4f64fa54e45147e1475567a412dc30c73ab7856ac1802dfc6d8cac00dbfe250` |
| 92 | `backend-logic/roraArch/services/accountCleanupService.js` | `927884f35e41db6f2fe5b6ba9711687a9bd997bfb9d7e0b7ffa1f394707c4f5f` | `fffe931a49f4acd5c4444a4e7135337758ec69f53e2ad2aa5e8822ce24630690` |
| 93 | `backend-logic/roraArch/services/accountDeletionService.js` | `2c3cc977a12a5984511be84520271eee15ffbf7dfa01cf9889b0c28b0653114e` | `e7ca48c7b28e4a4eabea7332801f5182024ae896233bf4e4ed863d402cc80fcd` |
| 94 | `backend-logic/roraArch/services/accountLifecycleScheduler.js` | `c51d3f04d961f604b97e398964098f0835025801e6954e1508562d85cd3aa535` | `43e4a9a0d599afb4de6780cd402b4c1f0ac9294ef75364b20e0ea95508562db7` |

## Public text requiring the owner's separate editorial decision — unchanged

- `shared/legal/catalog.json:219`, current Privacy (2026-09-05), “Your choices and rights”: says account deletion is contact-based “beta: manual processing”. Historical copies remain in `rora-frontend/src/pages/legal/archive/notices.json:337` and `:438`.
- `shared/legal/catalog.json:1374`, upcoming Privacy r9 section p10: explicitly says the operator checks identifying records and externally held copies before erasure, within 30 days after the recovery deadline. The same document is duplicated as canonical `contentText` at line 1181.
- `shared/legal/catalog.json:1693`, upcoming Terms r9 section t16: explicitly says the operator checks related records/copies before erasure. Canonical `contentText` duplicate at line 1493.
- `/delete-account` source `rora-frontend/src/pages/DeleteAccount.jsx:50–52` describes identity verification and personal inbox handling for the separate emailed request route. It does **not** describe a staff/copy sign-off at the recovery deadline; line 61 already describes erasure after the 30-day hold. Its broad “moderation records ... kept with your identity removed” wording at line 70 also deserves review against default staff-record erasure; it was not edited.
- The in-app recovery component does not add a manual pre-purge gate; in-app legal routes reuse the shared documents above. The contact page's urgent/legal-erasure assessment is distinct from the ordinary scheduled purge.

These strings, current/upcoming pointers, document dates and `activationAllowed=false` are unchanged. This addendum does not activate the December documents.

## Changed product, test, workflow and binding files

- `.github/workflows/backend-suites.yml`
- `backend-logic/moderationArch/privilege/deletionVerificationService.js`
- `backend-logic/moderationArch/privilege/privPortalMount.js`
- `backend-logic/moderationArch/privilege/privPortalRouteAllowlist.js`
- `backend-logic/moderationArch/privilege/privilegePolicyGate.js`
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/privilege/privilegeSafetyGuard.js`
- `backend-logic/priv-portal-dist/assets/index-Bz4JvjXm.js`
- `backend-logic/priv-portal-dist/assets/index-ClnFKp6z.js`
- `backend-logic/priv-portal-dist/index.html`
- `backend-logic/roraArch/services/accountCleanupService.js`
- `backend-logic/roraArch/services/accountDeletionService.js`
- `backend-logic/roraArch/services/accountDeletionVerification.js`
- `backend-logic/roraArch/services/accountLifecycleScheduler.js`
- `backend-logic/roraArch/services/maintenanceOperatorAlert.js`
- `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.rollback.sql`
- `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.sql`
- `backend-logic/tests/accountCleanupAddress.test.mjs`
- `backend-logic/tests/accountDeletionReview.test.mjs`
- `backend-logic/tests/automaticAccountDeletion.pgproof.mjs`
- `backend-logic/tests/childSafetyL1LegalHoldGate.test.mjs`
- `backend-logic/tests/deletionVerificationAlert.test.mjs`
- `backend-logic/tests/fixtures/automaticDeletionLive-2026-11-06.sql`
- `backend-logic/tests/maintenanceOperatorAlert.test.mjs`
- `backend-logic/tests/privPortalMount.test.mjs`
- `rora-admin-portal/src/App.jsx`
- `rora-admin-portal/src/portal/destinations.js`
- `rora-admin-portal/src/screens/DeletionRequestsScreen.jsx`
- `shared/legal/release.json`


## Final handoff after the exact-head gate

Head **9f9cb21075d0e6c768a476b542d782cb301e5328**, pushed to `server/platform-sweep-225-del-r` without `[skip ci]`. Remote branch confirmed after the session restart. `rel.mjs ci 9f9cb21075d0e6c768a476b542d782cb301e5328` passed at **2026-11-06T02:20:48.331Z**: **all ten required jobs green**, no exception, missing or skipped required job.

| Workflow | Run ID | Required jobs |
| --- | --- | --- |
| Rora Baseline Checks | [42148754694](https://github.com/iamnaym0ri/rora/actions/runs/42148754694) | 4 passed |
| Secret Scan | [42148754801](https://github.com/iamnaym0ri/rora/actions/runs/42148754801) | 2 passed |
| Rora Backend Suites | [42148754775](https://github.com/iamnaym0ri/rora/actions/runs/42148754775) | 4 passed |

Remote `prod-pin` remains **77f4db665eb4de6f95fadad6780ce5315615ce01**. No production migration, deploy, domain change, smoke mutation, deletion retry, manual deletion/review edit, legal activation or pin movement occurred. Migration 41 remains unapplied; all original release work remains paused at P0. The owner must approve after coordinator review before production application. Original P0 and backup evidence must be refreshed before resuming the remaining release work.

The implementation and initial review are committed at the head above. This final CI handoff and `ci-final.json` are local receipt additions, intentionally uncommitted; the tested/pushed head is unchanged.

Complete committed change list, including evidence files (rename shown as old and new paths):

```text
M	.github/workflows/backend-suites.yml
A	backend-logic/moderationArch/privilege/deletionVerificationService.js
M	backend-logic/moderationArch/privilege/privPortalMount.js
M	backend-logic/moderationArch/privilege/privPortalRouteAllowlist.js
M	backend-logic/moderationArch/privilege/privilegePolicyGate.js
M	backend-logic/moderationArch/privilege/privilegeRouter.js
M	backend-logic/moderationArch/privilege/privilegeSafetyGuard.js
R054	backend-logic/priv-portal-dist/assets/index-ClnFKp6z.js	backend-logic/priv-portal-dist/assets/index-Bz4JvjXm.js
M	backend-logic/priv-portal-dist/index.html
M	backend-logic/roraArch/services/accountCleanupService.js
M	backend-logic/roraArch/services/accountDeletionService.js
A	backend-logic/roraArch/services/accountDeletionVerification.js
M	backend-logic/roraArch/services/accountLifecycleScheduler.js
M	backend-logic/roraArch/services/maintenanceOperatorAlert.js
A	backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.rollback.sql
A	backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.sql
M	backend-logic/tests/accountCleanupAddress.test.mjs
M	backend-logic/tests/accountDeletionReview.test.mjs
A	backend-logic/tests/automaticAccountDeletion.pgproof.mjs
M	backend-logic/tests/childSafetyL1LegalHoldGate.test.mjs
A	backend-logic/tests/deletionVerificationAlert.test.mjs
A	backend-logic/tests/fixtures/automaticDeletionLive-2026-11-06.sql
M	backend-logic/tests/maintenanceOperatorAlert.test.mjs
M	backend-logic/tests/privPortalMount.test.mjs
A	docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-deletion/build-migration.py
A	docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-deletion/catalog-before.json
A	docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-deletion/legal-binding-changes.json
A	docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-deletion/portal-read-only.json
A	docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-deletion/review.md
A	docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-deletion/security-proof-results.json
A	docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-deletion/validation.json
M	rora-admin-portal/src/App.jsx
M	rora-admin-portal/src/portal/destinations.js
M	rora-admin-portal/src/screens/DeletionRequestsScreen.jsx
M	shared/legal/release.json
```
