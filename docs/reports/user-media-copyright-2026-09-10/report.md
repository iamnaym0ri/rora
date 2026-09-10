# User media and copyright repair — September 10, 2026

**Implementation complete and committed with this report; five compatible migrations applied to the current production VPS. Source has not been pushed or deployed.** The running backend remains `a64869263fbaa8da58f56f8b338c044852b18bda`, with `/health` returning 200. The ledger now has 29 entries (24 prior entries plus these five); identities and hashes are in [migrations.json](migrations.json), with [application receipts](production-migrations.json) and [final production observations](final-production-state.json).

## Finding and repair

The [image incident](../verse-image-replacements-2026-09-10/report.md) concerned **independent/operator imagery** gated by Rora's delivery-review predicate. Ordinary user-owned uploads were already exempt from that copyright gate. Neither the incident nor this repair establishes that Pinterest rejected the requests or that the artwork infringes copyright.

The ordinary upload path lacked a durable, idempotent publication stage. LookInto could also swallow an attachment failure and send the message anyway. Public user uploads returned `/media/owned/…`, outside the deployed CDN cache rule. New uploads now use the established `/media/v1/o/…` path. Live testing exposed a strict reference-matcher incompatibility with those newly minted URLs; the final two migrations register and recognize exact server-issued aliases without trusting arbitrary client URLs.

A fresh upload now reserves uploader, object identity, intended use/audience, size and hash; stores bytes; registers its exact delivery URL; and finalizes when the parent commits. Missing bytes, mismatched ownership and failed registration prevent successful publication. Retrying the same upload key retains the object identity. Unpublished stages expire after 24 hours into bounded cleanup batches and five-minute retry leases. Copyright status stays **unknown**, with no fabricated licence, manual approval or annual expiry.

| Entry points traced | Result |
|---|---|
| Main/Shell/Verse posts, profiles/personas, board covers and owner Verse design images | Shared uploader and database reference finalization; existing audience checks remain authoritative. |
| Main DMs, Verse DMs/chat and LookInto | Same protected upload path; LookInto returns an actionable failure instead of sending without the failed attachment. |
| Resource Core uploads/profile intake | Common technical stage; separate Resource authorization, private origin and existing intake idempotency remain. |
| ChannelHub attachments | Existing staged attachment/receipt authority retained; no new public delivery route. |
| Operator source imports | Existing importer remains compatible through a distinct helper; independent delivery reviews remain required. No seed run or bulk unblock performed. |

Internal diagnosis distinguishes missing inventory, missing bytes, parent problems, audience restrictions, removal, moderation and operator review. Public denial remains non-disclosing. The [bounded reference audit](reference-audit.json) found seven unregistered public-bucket candidates without corroborating current parents and four separately authorized private Resource objects. **No eligible historical repair was found; no orphan was made public.**

The ignored local credential was corrected from the current VPS service reference and tested with that endpoint. No retired database was written, production secret rotated or credential committed.

## Copyright handling and policy

The [operator checklist](operator-checklist.md) documents the private case CLI: receipt, incomplete-notice assistance, scoped restriction, actual notification references, reviewed counter-notice, forwarding, 10–14 business-day review, court-action stop, repeat-infringement review and closure. Tests capture transport; no messages were sent to real users or claimants. A late court notice can reimpose the copyright layer. Restoration cannot clear independent safety/audience restrictions, and a timer never restores access automatically.

Restrictions target the challenged use; another legitimate publication of shared bytes retains its own authority. Existing durable namespace purging covers controlled cache variants. Evidence is private, purpose-bound and initially limited to 90 days; extension requires explicit bounded review. Closed case indexes use the existing 90-day limit and 30-day necessity review. Minimal active enforcement records remain only for their enforcement purpose, separately from correspondence.

Contact now explains notice/counter-notice requirements, necessary disclosures, repeat-infringement handling and registration status. Review covered the current documents and prepared Terms t6/t12/t16 and Privacy provider, cache and case-retention passages. They contain no universal pre-clearance promise and already cover these service/legal purposes. **No immutable Terms/Privacy body, current selection, approved wording or advance-notice interval changed.** Only relevant implementation bindings were refreshed.

Actual DMCA designation remains **unverified**, not proven absent. [The exact filing checklist](dmca-registration.md) identifies the missing/confirmable legal provider name, suitable provider/agent addresses, telephone and contact details, agent choice, alternate names and registration/renewal evidence. No home address was inferred or published and no filing was submitted. Engineering completion is separate from safe-harbor readiness. [Copyright Office guidance](https://www.copyright.gov/512/), [designation FAQ](https://www.copyright.gov/dmca-directory/faq.html).

## Evidence and limits

- **Live delivery:** new backend upload code ran locally against actual VPS Storage/Postgres, with publication through Postgres and delivery through the deployed API/CDN. Fresh upload and replacement had no review row and reached **HIT**, including versioned URLs. This is not a claim that the new multipart HTTP handlers are deployed. [Receipt](live-media-proof.json).
- **Live removal:** all **19 tested original/alias/versioned URLs returned 404 with no-store after durable purge**; anonymous raw-origin delivery returned 400. Browser TTL 0 and edge TTLs 300/3600 remain unchanged. No claim is made about unknown third-party transformations or independently retained downloads.
- **Focused checks:** 11 upload/operator/copyright unit cases, 29 private-Resource contract assertions, 17 existing case/cache regression tests, and 12 current-schema database scenarios passed. Database scenarios include outsider DM/private Verse denial, injected publication failure, idempotency, scoped copyright restriction, captured notification/counter restoration, separate safety holds and durable purge retry. [Database proof](database-proof.json).
- **Build:** the task's staged frontend builds successfully and its 245 source bindings verify. Existing size/dynamic-import warnings remain. Unrelated worktree edits fail the global integrity guard, so validation used a temporary 15 MB source artifact with shared dependencies/assets, not another Git checkout. [Build receipt](staged-build-proof.json).
- **Authenticated UI:** Aesthetic's hub/Verse passed on desktop and phone with real production responses. Tech/Car were also attempted on both, but the existing frontend availability gate redirects those routes to Feed; full Tech/Car screens are not claimed as verified. [Aesthetic proof](authenticated-browser-proof.json), [gate observations](authenticated-additional-verses.json).
- **Five operator replacements:** all returned 200 with matching hashes. Their `operator_directed_unverified` state and exact expiry **2027-09-10T17:11:43.305Z** remain unchanged. Rendering is not source-rights clearance. Anime and the Car hero remain outside this task.
- The synthetic account, its sessions, membership/interaction fixtures and all seven test upload objects were removed. [Cleanup receipt](synthetic-cleanup.json).

## Remaining owner rollout

From `/home/iamnaym0ri/projects/rora`, push the committed source through the existing deployment pipeline:

```bash
git push origin main
```

No further migration application is needed for this commit. After backend/frontend deployment, verify the deployed commit and one ordinary multipart upload/replacement through the deployed API, then observe the scheduled stage/retention sweeps. Contact's new instructions become public with frontend deployment. Tech/Car's existing availability decision is separate from this media repair.

For code rollback, preserve these additive tables, active copyright restrictions, evidence holds and the durable purge queue; previous application code remains compatible. Do not restore the old media authorizer or replay old migrations to roll back application code: doing so would discard the new restriction layer. Failed uploads retain cleanup identities and can retry without granting public access. Keep the migration receipts for recovery.
