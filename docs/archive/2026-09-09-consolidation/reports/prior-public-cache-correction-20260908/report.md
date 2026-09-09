# Combined media and legal release completion — September 8, 2026

The independent integration work is implemented and tested in `rora-legal-release-2026-09-07`. Three compatible media amendments were applied to production; the original six immutable preparation identities are unchanged. The external inventory action is recorded separately, not replayed or counted as a legal-ledger migration. **Nine preparation/control migrations are now applied; twelve code-dependent transition files remain pending.** No application code, Cloudflare configuration, new policy selection, public notice or email was deployed/sent in this pass.

The approved r5 Terms, Privacy Policy and T19 remain byte-identical and approved. The changed processing is covered by the existing purpose, audience, removal and operational-record wording; it does not justify broadening the policy to excuse cache or raw-origin gaps. `document-behavior-closure.md` records the targeted review. The ordinary full release remains blocked by actual external prerequisites. Private intake is usable; the standalone upcoming readers/notice package is prepared for separately authorized publication.

## Integrated changes and production findings

- Pinned Claude's exact source/report at original HEAD `de7cf71fb50dc9351d369a43a282b3df2981a909`, compared it with this release checkout and integrated the cache/purge work without replacing unrelated changes. Earlier investigation-only evidence remains in `prior-media-integration-20260908/`.
- Joined old and new inventories by bucket and canonical object key. Production has 441 registrations among 448 rora-media files, plus 12 separately private Resource/ChannelHub objects. The old seven unresolved referenced objects and the new seven skipped objects are different sets; `closure-copy-provider-dispositions.md` gives their exact aggregate reconciliation.
- Fixed strict historical URL/reference binding, legitimate predefined Verse context, legacy profile/persona media leaves and the specifically observed Grunge-to-Aesthetics context. Unknown hosts, UUID/key substrings, query/caption lookalikes, contradictory keys and mismatched parents do not grant access. Trusted origins and the one observed legacy label mapping are restricted configuration.
- Actual production checks now allow 131 of the earlier 133 objects to their owners and 126 to anonymous viewers under current public authority. All 111 post-bound objects resolve. Two shared profile/persona images remain denied because they also belong to one unavailable Verse and one orphan persona with no parent; this conservative cross-reference denial is recorded for a targeted relationship repair, not silently bypassed. The historical DM permits its actual sender and recipient, and denies anonymous/outsider access.
- Preserved the 307 independent classifications while requiring documented source/use review for public delivery, and a further stable/nonpersonal shared-cache review. None currently qualifies. Production RPC checks deny all 307. Public bucket placement is not source permission. The seed worker computes embeddings/index prototypes, not a demonstrated model-training operation; unreviewed workload gates remain off.
- Integrated durable purge obligations into account deletion/cleanup, Main thread removal, Resource removal and moderation. Database triggers cover other authority changes. Leases, retries and a two-pass namespace purge prevent a failed or missing provider configuration from completing removal; references remain available until cleanup finishes. Completed step records expire after 30 days; failed/pending tasks remain actionable.
- Selected an audience-based policy: user and viewer-dependent media stay private/no-store; only reviewed stable independent assets can share bounded caches. Versioned browser/edge caps remain 300/3600 seconds; unversioned 60/300. Authorization is rechecked before upstream responses, including possible 304s. Shared streaming is bounded for the refill-drain retry design.

## Applied and pending SQL

The three applied amendment filenames, hashes and transaction times are in `production-media-after.json`, with individual sanitized receipts and reasoning in `media-amendment-review.md`. They are `2026-09-08_legal_media_integration.sql`, `2026-09-08_legal_media_legacy_context.sql` and `2026-09-08_legal_media_historical_alias.sql`. They change compatibility/authorization controls without activating new account traffic or the future policy pair.

Claude's `2026-09-08_owned_media_historical_inventory.sql` is preserved with SHA `b6b083b6a01c1bb689821624d149dc212f7a30150f20cfdae8bddb1d67980839`; observed production rows were added September 8 at 19:29:58.992 UTC and there is no matching legal-ledger entry. It must not be replayed as an unapplied migration. The rehearsal explicitly reconstructs that external state using synthetic inventory.

The existing migration runner and `migration-phases.json` retain all ten original transition identities and append the invalidation transition and final authorizer postlude. The postlude prevents an older transition from leaving the compatibility authorizer overwritten. The exact single deployment order remains in `deployment-handoff.md`; no competing migration script or application deployment was introduced.

## Verification and limits

| Evidence | Result / scope |
|---|---|
| `combined-media-final-tests.log` | 15 unit/HTTP tests passed: real local route/stream behavior, GET/HEAD/Range/conditional variants, revocation during upstream fetch, purge failure and removal completion. Provider/database boundaries are mocked where stated. |
| `combined-media-production-layout.log` | All 718 local modules resolve inside the assembled backend artifact; deterministic missing-module check passes. This refresh does not repeat package installation/startup or the frontend build. |
| `combined-media-contract.log` | 57 media gateway contract checks passed with the selected audience cache policy. |
| `combined-media-authority-proof.json` | 11 actual PostgreSQL proof groups passed on the isolated captured schema with synthetic accounts, references and audiences. |
| `combined-media-restart-proof.json` | Four distinct worker processes exercised durable failure/retry/drain completion; provider transport mocked and synthetic drain clock explicitly accelerated. |
| `combined-media-migration-rehearsal.json` | Original six preparations, external 460/441 inventory, three compatible amendments, ten original transitions and two postludes rehearsed in dependency order. No production transition applied. |
| `combined-media-full-schema.log` | Existing full lifecycle schema suite passed all 15 checks against the combined schema, including a synthetic explicitly reviewed independent asset. |
| `production-media-after.json`, `media-binding-outcome-audit.json` | Read-only production ledger, exact current authority outcomes, 441 registrations, zero rights reviews, old selected pair, optional processing false and health HTTP 200. |
| `combined-media-purge-permission.json` | Main runtime credential accepted a unique empty-prefix purge with HTTP 200; no real-object or configuration mutation. Effective rule/transform/Worker reads still return 403. |

Prior age, report/correction, privacy, admin, restore and browser proofs remain evidence for unchanged source scopes. This pass did not repeat the lengthy UI preview build or claim it was an ordinary deployable build. The ordinary full frontend release remains guarded until the named readiness prerequisites and exact coordinated selection are satisfied. Current production still has zero stored birthdays and no new birthday trigger because the account transition is pending.

Local route tests, PostgreSQL authority checks and a provider acceptance receipt do not establish end-to-end production byte denial. The effective edge configuration, actual application-action/known-copy matrix, transformed variants and real refill race require the controlled matching deployment. The live public rora-media bucket and retired managed Supabase path have not been closed. Therefore the 307-source containment statement applies to replacement authority, not every currently reachable origin.

## Remaining actions and release verdict

`owner-decisions.md` retains the compact external list: Claude/storage administrator finishes effective-cache evidence and coordinated raw-origin closure; Joshua completes the original reply/intake/acknowledgment and absence arrangement; scoped regional/teen and necessary appointment facts, actual provider/plan/region settings and copy-specific retention decisions remain; actual notice publication/delivery timing and application cutover remain owner-controlled. No repeated identity, age, wording or email-arrival approval is needed.

**Limited release:** private intake available and standalone upcoming notice/readers prepared; publication still needs its actual authorization/date. **Full release:** engineering integration and compatible DB repairs verified within the scopes above, but not ready for general deployment/activation until external preflight requirements are resolved. Cutover and after-deployment checks remain explicitly pending, not prerequisites falsely claimed to have already happened. Follow the existing handoff's single order and hold affected traffic until its live results pass.
