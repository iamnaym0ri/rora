> Final repair supersedes conflicting recommendations and release order: [final repair report](../../legal-final-repair-2026-09-07/report.md), [exact release sequence](../../legal-final-repair-2026-09-07/release-sequence.md). Earlier tests remain historical evidence.

# Exact legal release preparation

**Not activated.** The canonical current pair remains the captured Terms `terms:2026-03-12:0fd2e027afe65b6a` and Privacy `privacy:2026-09-05:067c5d437baa43d7`. Keeping that selection does not close their active wording gaps. The preview and activation artifacts make the replacement reviewable without misrepresenting it as effective.

## Prepared artifacts and preview

`release/manifest.json` records the intended pair and hashes. `release/catalog.next.json` contains the two old immutable readers and two replacement bodies. `release/catalog-activation.patch` is the exact selection/content change. `release/activate.sql` inserts matching server records, verifies immutable bytes, and compares the expected old selection before updating it. Its first guard deliberately rejects execution while prerequisites remain unresolved. The isolated database proof tests that rejection, a simulated ready transition, stale-tab rejection and rollback.

The source of wording is still `../legal-update-2026-09-06/completion-overrides.py` relative to the completion directory. Regenerate with `build-drafts.py`, `build-reader-assets.py`, `build-candidate.py`, then `refinement/prepare-release.py`. Do not edit a generated body without its source. The catalog capture generator now preserves existing selection/history when run again.

Build the normal app with `npm run build` in `rora-frontend`. For the proposed canonical pages use `npx vite build --mode legal-preview --outDir dist-legal-preview`, then `npx vite preview --host 127.0.0.1 --port 4176 --strictPort --outDir dist-legal-preview`. Review `/terms`, `/privacy`, `/contact` and `/legal/history`. The preview visibly says it is not in force, does not overwrite the current catalog, and is not the normal production build. Its browser proof blocks external/API activity with synthetic responses. Do not deploy this review build.

## Deployment order and compatibility

1. Resolve the specific publication identity/address, T19 clause and effective-date facts in the completion owner decisions. Complete the environment-specific gates below. Record the real publication timestamp separately; a document version, SQL insertion time and effective date are not interchangeable.
2. Apply and verify the eight existing lifecycle/media/learning/assent/retention migrations in the [prior release order](../release-plan.md), then `2026-09-07_legal_eligibility.sql`, on an isolated staging clone first. Recheck full live-schema differences before any separately controlled production operation. No production migration is applied by these scripts or this task.
3. Deploy compatible backend/frontend together with the existing current pair while auth traffic is controlled. New backend registration requires the eligibility screen and cookie binding; an old frontend receives an actionable error, never a default eligible result. Legacy direct registration is disabled in every environment. The new DB trigger requires an eligible date even for direct-insert/RPC creation. Existing missing birthdays remain collectable. A missing migration fails closed and must be caught before allowing traffic.
4. Complete historical media mapping/private origin/CDN invalidation, controlled copy review and actual sender/monitoring verification. Keep unsupported uploads and contained optional AI/learning restart features unavailable. Maintain public legal/contact routes during every transition.
5. Confirm reviewed wording and the proposed T19, then regenerate the release with explicit `--effective-date YYYY-MM-DD --publication-facts-confirmed --operations-confirmed --liability-approved`. These flags record real completed checks; they are not substitutes for them. A changed body produces new hashes/IDs. Never reuse an ID for changed text. The current artifact has no fabricated effective or publication date.
6. Publish the change notice below with the actual transition date and an appropriate advance-review period. Record the chosen delivery and notice evidence. Do not treat continued use as blanket permission for new data purposes. Give existing users access to current and historical text, help, logout and applicable exit/rights routes.
7. During a coordinated release window install `catalog.next.json` as `shared/legal/catalog.json` for both backend and frontend and execute the regenerated activation SQL. Verify backend `/legal/catalog`, rendered canonical paragraphs, effective/version labels and server current IDs match. Stale tabs get an error/reload instruction and do not manufacture current assent. A transient mismatch intentionally gates normal account APIs; public help/readers stay reachable. Failed writes and idempotent retries remain covered.
8. Enable destructive cleanup only after copy inventory and operational authorization. Monitor actual expiry/prune counts, due/failed claims, oldest overdue deletion, restricted visibility and complete retained-copy evidence. The same purge engine handles reviewed underage closure with zero ordinary recovery delay. A flag or scheduler heartbeat is not proof of erased bytes.

## Rollback

Use `release/rollback.sql` and `catalog.rollback.json` together. They compare the expected new selection and restore the earlier pair while preserving both newer documents and acceptance events. Do not revert new DB protections, remove an erasure ledger, restore public media origins, delete historical agreement records or resurrect erased accounts. A failed release can require keeping normal auth traffic gated until matching frontend/backend readers are restored. Evaluate whether reverting the active policy is itself appropriate after notice/effectiveness; technical rollback is not a retroactive change to users' rights.

## Proposed change notice

“We’ve updated Rora’s Terms of Service and Privacy Policy to explain how Verses and their audiences work, how recommendations use activity and how their controls differ, and what happens when you delete or restore an account. The documents also explain birthday eligibility, underage review, content permissions, reporting and privacy requests, retention and your available rights. Please review the version and effective date shown on each document. Where a new agreement is required, Rora will ask you to agree to those Terms and acknowledge that Privacy Policy. This does not give blanket consent to optional processing. Previous records and Contact remain available.”

This is exact proposed notice copy, not a claim that it was delivered. The publication/effective timing and exit arrangement are recorded at release; do not put unresolved fields in public copy.

## Remaining environment gates

- Historical public storage/direct URLs/CDN and legacy disks, backups and migration copies: the new byte route cannot revoke old origins or prove all retained copies were erased. Complete the manifest and scoped interventions from the previous plan, with test accounts and actual byte results.
- Real scheduler/retention/provider behavior: execute a synthetic staged lifecycle with all schema constraints and delivery adapters, verify actual deletes and retries, then observe authorized production scheduling. Review recipient configuration/contracts and transfer/retention safeguards; repository integrations do not prove deployment or special no-training settings.
- Real inbox, removal tools and absence coverage: perform the owner-controlled receipt/reply/spam/weekend drill. A captured mail transport proves no real delivery or staffing.
- Child/regional readiness and source rights: finish the targeted assessments and any necessary registration/representative arrangements, child-reporting access and permission chains. The known 16–17 audience and the future explicit-content direction do not permit a worldwide assurance claim. Keep scoped features/markets constrained where their prerequisites are not met.

These are release dependencies with consequences, not requests to complete optional future product features.
