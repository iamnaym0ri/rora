# Reviewable release preparation

> Updated refinement: [7 September report](refinement/report.md), [verification](refinement/verification.md) and [release runbook](refinement/release-runbook.md) supersede conflicting status/age handling below. Earlier results remain historical evidence.

**State: local candidate, not published or production-verified.** The prepared SQL is consequential and has been tested only in disposable synthetic PostgreSQL. Do not apply the older `implementation.patch` to this tree. The old baseline, recon and original patch remain preserved; this pass has a separate baseline/diff.

## Code and migration order

The files under `backend-logic/scripts/sql/` are prepared durable migrations. Apply to a disposable staging clone with synthetic content first, then use separately authorized production rollout. Order:

1. `2026-09-06_legal_account_lifecycle.sql`
2. `2026-09-06_legal_content_boundaries.sql`
3. `2026-09-06_legal_media_authority.sql`
4. `2026-09-06_legal_purge_authority.sql`
5. `2026-09-06_legal_learning_controls.sql`
6. `2026-09-06_legal_assent_authority.sql`
7. `2026-09-06_legal_catalog_seed.sql`
8. `2026-09-06_legal_retention.sql`

The catalog seed preserves the existing captured current reader text; it does not activate the completion candidate or fabricate historical acceptance. Migrations assume the captured application schema and existing lifecycle functions. The synthetic schema omits some live constraints, vector types, triggers and extension behavior; a production DDL preflight is required before application. These are one-time migrations, not general idempotent repair scripts. A transaction failure must be investigated, not ignored.

Deploy coordinated backend/frontend/worker code only when the required schema is present. Middleware deliberately fails closed on missing lifecycle or assent authority; deploying code first can gate existing users. Serve help/legal routes throughout. Confirm the configured public API/media origin and session cookie/CORS behavior for the real frontend and API hostnames. New media uploads intentionally fail if the origin bucket is public. Unsupported general-chat/board/design upload paths must remain visibly unavailable until their own byte authority is bound.

Keep `RORA_ACCOUNT_LIFECYCLE_SCHEDULER` disabled until copy inventory, protected historical delivery and synthetic rollout proofs pass. When separately authorized, enable it explicitly (`true`), observe 60-second runs, actual counts, oldest overdue work and failures. The copy-review dependency must be scheduled during recovery so it does not become an undisclosed extra holding period. At the deadline irreversible claims prevent restore, but cleanup is not complete until all prerequisites and finalization succeed. Alert and resolve overdue work promptly.

## Historical media and separately held copies

Before flipping a historical public bucket private, prepare a manifest of **metadata and ownership** from registered uploads, posts, resources, Main/Verse message attachments, Channel Hub attachments, profile/creation art, derivative objects and orphan/staging prefixes. Use the [copy-review template](copy-review-template.csv) in an access-restricted operational store. Classify independent source assets separately. An identical hash or shared reference is not enough to delete another person's object.

For each object bind a durable owner and current audience using the domain authority, rewrite legacy references to the corresponding authenticated/public-authorized Rora byte route, then test with synthetic signed-out, current-member, removed-member and pending-deletion sessions. Unknown historical keys must fail closed. Revoke public origin access and invalidate CDN/proxy caches; also address already issued signed links. Test old URLs, GET/HEAD/Range, previews and derivatives. The new gateway alone cannot revoke a previously public origin. No historical bucket change or invalidation was performed here.

Inventory existing local `/uploads/chat` and `/uploads/main-messages` copies, old managed/stopped WSL stores, the dated OVH backup, all 16 migration-copy tables identified in recon, provider request/response copies, diagnostic free text and any historical asset feature datasets. New code blocks the known private static paths; **it does not prove bytes were erased from disk or historical copies**.

For each deletion, record completed actions and narrowly justified exceptions with store/reference, purpose/legal basis, restriction, expiry/review date and proof. Only then mark `account_copy_reviews.inventory_complete` and `copy_actions_complete`; retain the restricted evidence reference and a future review date. Do not populate these booleans mechanically to unblock the scheduler. Resource Core and owned-media originals are automatically removed before their SQL pointers are deleted; unregistered historical/private-channel/provider copies require the reviewed additional actions. Purge retries retain the cleanup identity and can repeat idempotent object removal.

Anti-resurrection: the final ledger contains only a restricted numeric cleanup identity and request reference with a first review after 90 days. This is not anonymous and not an automatic 90-day expiry. Keep it only while needed to reconcile remaining backups/copies or another established purpose. A restore procedure must restore into an isolated environment with traffic, queues and schedulers off, obtain the current deletion/hold ledger **from outside the restored backup**, reapply erasures and restrictions to every copy, invalidate derivatives/caches, verify, and only then reconnect. Restoring the old ledger from the same backup is insufficient. No automated backup restore integration is claimed.

## Retention schedule: actual evidence versus preparation

All original `R-*` IDs, container links and historical intervals remain in [retention-review.json](../legal-update-2026-09-06/retention-review.json). There is no new reassuring global TTL.

| Rule | Current scope/interval | Completion evidence and remaining action |
|---|---|---|
| R-auth | Existing pending signup 30-minute and verification/reset 10-minute validity | New maintenance deletes expired pending records and expired/consumed verification rows; synthetic expiry execution passes. Confirm actual email/reset stores and production execution. Validity is not a cleanup receipt. |
| R-session | Existing rolling app 30 days / store prune; separate privileged session/step-up bounds | Fresh auth guards plus expired session delete in maintenance; confirm real cookie/store and privileged cleanup deployment. |
| R-delete | Exact accepted-request +720-hour ordinary recovery | Atomic account transitions/retries proved. Scheduled production execution, all copy actions and the separate persona-only worker remain distinct requirements. |
| R-impression | Existing 30-day impressions/unread; 60-day tripwire configuration | Prior selected success observations preserved. New pass does not prove all weekly/runtime jobs. |
| R-taste | Existing 730-day checkpoint retain_until; profiles/history have reset/delete rules | Covered reset and paused-write proof; no general raw-history TTL. Reset restart is unavailable: immutable reset markers and cache stripping contain rapid re-enable/stale-worker restoration. Reopening requires generation-aware work and historical pooled-data review. |
| R-inbox | Existing dismissed/archived 30 days / all 90 days; separate activity scripts | Schedule not verified. Run only after reviewing actual deployment target and retention scope. |
| R-observer | Existing per-table 30/90/180/365-day rules; rollups vary | AI dispatch contained. Existing content-bearing diagnostics and every retention worker remain separately reviewed; no blanket anonymous-data claim. |
| R-ledger | Existing AI runs/calls/gaps retain_until, generally 400 days | New cleanup respects stored deadlines and dependency order; synthetic scheduler/RPC evidence. Pricing/revision history and providers are separate. |
| R-media | No general object expiry; token expiry differs from byte deletion | Registered/Resource Core cleanup before pointer removal. Historical copies and independent assets require classification and origin/CDN cutover. |
| R-browser | Tab-memory signup drafts; old persistent keys removed; OAuth intent and feature caches separate | Browser proof for legacy secret removal and legal-navigation state; other 22 families retain individual purposes and controls. |
| R-audit | No verified blanket maximum | Assign narrow case/legal holds and review dates; actor nulling does not anonymize JSON, text or subject links. No indefinite generic safety exception. |
| R-backup | No verified rotation/expiry for all stores | Complete the copy ledger and restore reconciliation procedure before claiming completion; no number invented. |
| R-unknown | Remaining core/category-specific records | Use actual content/account triggers and the complete inventory; manual review where no verified bounded rule exists. |

## Assent and canonical activation

[canonical-candidate.json](canonical-candidate.json) contains the exact replacement body for the catalog-driven `/privacy` and `/terms` readers; [legal-text.patch](legal-text.patch) compares those bodies with the current captured readers. The development-only review routes show the candidates now. Body hashes change if wording changes.

After adequate public operator details, T19 and the release date are resolved, update the authoritative `completion-overrides.py` text, regenerate drafts/readers/maps/candidate, and assign distinct immutable document IDs and versions. Store their exact compact `contentText` and matching SHA-256 in `legal_documents`; add, never mutate a historical document. Replace the shared catalog/current pair and matching legacy-version constants in a coordinated release. Keep previous records/history available. Deploy compatible readers before changing the database current pair; a short reload gate during coordinated switch is preferable to assent to unseen text. Do not stamp all old accounts with a new agreement.

The API accepts only the exact shown document IDs/hashes, separate true agreement/acknowledgment and an idempotency UUID. A repeated identical request returns the original event; reused keys with different content or stale pairs reject. Failed persistence leaves the account behind the gate. Legacy settings stamps remain explicitly lower-provenance records only for preexisting accounts before the migration cutoff, and cannot count as agreement to a new pair.

Re-run signup, OAuth completion, existing-user reacceptance, stale tabs, failed writes, repeated clicks, missing birthdays, pending deletion, help/history access and mobile/print checks with the final catalog. Record deployed version/hash and successful acceptance with a synthetic account under separate authorization. No candidate is bundled into the production entry while unresolved.

## Release gates and external actions

- Resolve only the three publication facts in [owner decisions](owner-decisions.md). Review the exact T19 risk allocation.
- Complete historical media/copy cutover and staged full-schema lifecycle tests; verify no current source/byte/queue adapters bypass the lifecycle predicates. Keep the implemented post-reset restart restriction and paused pair learning. Reopening those features requires a separately reviewed generation-aware implementation; no environment switch silently bypasses the guard.
- Verify inbox incoming and outgoing delivery, and actual transactional email configuration. Run a valid-request 48-hour drill with synthetic references and a full-scope privacy case. Do not promise email from log-mode output.
- Verify every enabled provider's legal entity/service, purpose/data, role, region/subprocessors, DPA/transfer terms, retention/training options and deletion route. Retain only safe account-setting evidence in the private operational file. The [25-recipient mapping](../legal-update-2026-09-06/recipient-review.json) supplies the inventory; no real credentials belong in reports.
- Review Pexels/source asset source, import and use dates, license/API version, author/attribution and any written permission for the actual AI/dataset uses. Keep naming/builder/image/seed processing paused until rights and eligibility are established. No source assets were removed speculatively.
- Obtain a focused market/age/controller/representative assessment. Complete copyright-agent designation/registration if relying on section 512, required provider child-safety reporting arrangements, and any applicable representative/contact details. These external acts were not performed or invented.
- Publish only after the final release evidence supports the text; then observe scheduler, notices, assent and help operation. Public copy does not close a backend or operational gap.
