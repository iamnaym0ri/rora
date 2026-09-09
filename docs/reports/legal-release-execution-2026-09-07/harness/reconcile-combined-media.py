"""Reconcile the existing release package with observed September 8 media work.

Does not change approved documents, execute SQL, or publish/deploy anything.
"""
from pathlib import Path
import datetime, hashlib, json

ROOT = Path(__file__).resolve().parents[4]
OUT = ROOT / 'docs/reports/legal-release-execution-2026-09-07'
prefix = str(OUT.relative_to(ROOT)) + '/'
read = lambda p: json.loads(p.read_text())
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
def write(name, value):
    (OUT / name).write_text(json.dumps(value, indent=2) + '\n' if not isinstance(value, str) else value.rstrip() + '\n')
at = datetime.datetime.now(datetime.timezone.utc).isoformat()
state = read(OUT / 'production-media-after.json')
plan = read(OUT / 'migration-phases.json')
assert len(state['migrations']) == 9 and state['media']['registered'] == 441
assert len(plan['transitionHashes']) == 12

write('cache-repair-consumption.json', {
    'observedAt': at,
    'source': prefix + 'claude-media-handoff-source.md',
    'sha256': sha(OUT / 'claude-media-handoff-source.md'),
    'sourceHead': 'de7cf71fb50dc9351d369a43a282b3df2981a909',
    'releaseBaseHead': 'cce28d591239eb123e5e678d2aebeaf989692b6d',
    'sourceStatus': 'later implementation and production inventory supersede earlier investigation-only report',
    'externalInventorySqlSha256': 'b6b083b6a01c1bb689821624d149dc212f7a30150f20cfdae8bddb1d67980839',
    'externalInventoryInLegalLedger': False,
    'productionRegistrations': 441,
    'independentObjectsWithoutDeliveryReview': 307,
    'appliedCompatibleAmendments': state['migrations'][6:],
    'localIntegratedProofsPassed': True,
    'repairProven': False,
    'liveByteDenialProven': False,
    'applicationCodeDeployed': False,
    'cloudflareConfigurationMutations': 0,
    'syntheticEmptyPrefixPermissionTests': 1,
    'purgePermissionResult': 'actual main runtime credential accepted (HTTP 200); no real object purged',
    'effectiveRuleInspection': 'cache rules, transforms and Workers routes HTTP 403; zone GET HTTP 200',
    'assessment': 'cache-repair-consumption.md',
    'currentProductionObservation': 'production-media-after.json',
    'runtimeEvidence': ['combined-media-runtime-access.json', 'combined-media-purge-permission.json'],
})
write('cache-repair-consumption.md', '''# Integrated media/cache disposition — September 8

Claude's pinned report is `claude-media-handoff-source.md`, from original checkout HEAD `de7cf71fb50dc9351d369a43a282b3df2981a909`. Its section 8 was read-only; section 10 subsequently implemented source changes and applied the inventory SQL. The previous investigation-only assessment is preserved in `prior-media-integration-20260908/`. The integrated source lives in this release checkout; no whole commit was cherry-picked and no application deployment occurred.

The inventory SQL is preserved byte-for-byte (SHA `b6b083b6a01c1bb689821624d149dc212f7a30150f20cfdae8bddb1d67980839`); it has no legal migration-ledger entry. Production now has 441 registrations, not 133. Exact bucket/key reconciliation is in `production-media-baseline.json`; current RPC outcomes are in `production-media-after.json`. Three separately reviewed compatible amendments are applied, without changing the original six migration identities. The durable invalidation transition remains pending the coordinated application cutover.

## One cache policy

| Route / audience | Origin response | Revocation rule |
|---|---|---|
| Viewer-specific owned/legacy delivery, user profile/post/board/DM media, public user-owned media and Resource Core public fallback | `private, no-store` | Current owner, audience, Verse, membership and moderation authorization; recheck before a Storage response or validating 304. A query version does not make user content stable. |
| Independent, nonpersonal stable asset with unexpired documented rights and explicit shared-cache review | Versioned: browser at most 300s, edge at most 3600s; unversioned: browser at most 60s, edge at most 300s. TTL also capped by review expiry. | Rights/public-delivery review required; no current production asset has one. Durable namespace invalidation on authority changes; controlled shared streaming duration and second purge handle in-flight refill. |
| Unreviewed independent asset or denied current audience | No bytes; private/no-store error | Existing public storage is not a permission grant. Invalid or absent review never defaults to public eligibility. |

The separate authenticated Resource/ChannelHub routes retain their own membership checks and private delivery. Desired configuration in `infra/cloudflare/cache-rules.json` respects the origin's audience policy; it is not evidence that effective production rules do so.

## Completion and retry behavior

`mediaInvalidation.js` uses a PostgreSQL generation/lease outbox plus removal steps for accounts, closed Main threads and resources. Authority-changing statements enqueue invalidation, including audience/private changes, membership/blocks, deactivation, moderation, review expiry updates and deletion. The namespace obligation is captured while references still exist. Main-thread/resource pointers remain until durable cleanup succeeds; the existing account task remains incomplete on Storage or purge failure.

Failed, timed-out or unconfigured purges remain actionable retries. Moderation's initial dispatch can fail without rolling back the restriction; the scheduler retries without another moderation event. The first accepted namespace purge begins a drain interval of at least 60 seconds. Shared streams are bounded to 30 seconds; a second accepted purge then clears possible refill. Lease/generation checks reject stale completion and changes during processing. Completed removal steps expire after 30 days; pending work is not erased by that clock. These local controls do not replace observing actual edge behavior.

Unit/HTTP tests cover GET, HEAD, Range, conditional requests, query/version/download variants, reauthorization before a possible 304, failure completion and retry. PostgreSQL proofs cover current private/public authorities. Four separate Node processes prove durable retry across restart with mocked provider transport and an explicitly accelerated synthetic drain clock. The actual edge refill race and real application-action matrix remain pending.

## Current permissions and the exact remaining live check

`combined-media-runtime-access.json` observes the main Railway backend's purge credential, correct zone and origin configuration. A single request with that actual credential against an empty, unique synthetic prefix succeeded (HTTP 200): `combined-media-purge-permission.json`. It touched no real object and changed no Cloudflare configuration. This proves that tested purge permission, not actual byte denial or the token's complete grant set. Inspection is separate: zone GET succeeds, cache rules/transform/Worker-route reads return 403. Other observed runtimes lack a purge token; they must receive separately scoped credentials before they execute removal work. The lifecycle scheduler remains disabled.

Claude retains Cloudflare configuration work. Obtain the effective rule/Worker/transform export and purge scope; confirm all canonical and transformed media hosts/paths, including any reviewed extra prefixes. At the owner-controlled matching-code cutover, warm harmless public fixtures and known-identical copies through each serving path. Revoke them through the real profile/post/resource/moderation/member/deactivation/closure actions. Test the exact warmed URLs and query/transform variants using GET, supported HEAD/Range and conditional requests; a denied object must not return old bytes or a validating 304. Exercise provider failure, process restart, the in-flight refill window and the second purge. Record actual POP/edge scope, timestamps and results. A reconstructed historical signed URL is not an exact replay when its original signature is missing.

With replacement authorized legacy and DM reads confirmed, close both the live raw-public Storage bypass and the retired managed Supabase public origin. Keep affected traffic controlled until original/copy denial is verified. The current `rora-media` bucket remains public; previously observed retired-origin HEAD 200 remains unresolved. No claim of full containment, erased copies or live end-to-end purge is made from the preparation here.

## Correct cache interpretation

A fresh cache hit may reuse an earlier origin authorization without running it again. A bounded TTL limits freshness, not proof of prompt revocation. A MISS or accepted purge request alone does not prove old bytes inaccessible. [Cloudflare cache responses](https://developers.cloudflare.com/cache/concepts/cache-responses/).

`immutable` concerns browser reuse; a long freshness lifetime explains prolonged edge reuse. Arbitrary `Vary: Origin, Range` does not establish a custom Cloudflare cache key; inspect actual rules before diagnosing its cause. Response changes do not recall received browser copies. [Origin Cache Control](https://developers.cloudflare.com/cache/concepts/cache-control/).

Single-file purge is supported with cache-key/request-property restrictions. Prefix purge currently permits 100 prefixes per request; this helper's batch of 30 is conservative. Prefixes omit query strings; transformed paths require explicit coverage. [Single-file purge](https://developers.cloudflare.com/cache/how-to/purge-cache/purge-by-single-file/), [prefix purge](https://developers.cloudflare.com/cache/how-to/purge-cache/purge_by_prefix/).
''')

# Preserve the provider/copy decisions already made; replace only superseded inventory states.
p = OUT / 'closure-copy-provider-dispositions.md'
s = p.read_text()
start = s.index('| 133 registered historical objects |')
end = s.index('| Local migration archives', start)
s = s[:start] + '''| 133 earlier owner registrations | Exact current-authority audit permits 131 owners and 126 anonymous readers; all 111 post-bound objects resolve. Two shared profile/persona objects remain conservatively denied: each is also bound to an unavailable Verse and an orphan persona with no resolvable parent. No current post binding remains missing. | Resolve those exact orphan/unavailable relationships through reviewed product data repair before restoring these two images; do not turn an unknown parent into public authority. Validate all live routes at cutover. |
| One newly registered Verse DM attachment | Exact authored historical URL bound. Actual sender and recipient allowed; anonymous and outsider denied. | Preserve active persona, actual Verse and conversation membership checks in the deployed route. No source-rights grant inferred for unrelated assets. |
| 298 seed images + nine built-in Verse images | 307 independent classifications preserved; zero delivery-review entries and all 307 denied by the replacement authorizer. Six seeds have current references; 292 seeds and nine artwork files were previously unreferenced. No matching licensed-source grants were found. | Source/use review is required before public or shared-cache delivery. Embedding/indexing is a separate purpose requiring review; no training permission follows from inventory classification. No corpus deletion or blind rollback. |
| Five unreferenced uploads + two placeholders | Seven unregistered/skipped objects in rora-media. This is not the old seven unresolved referenced originals. | Keep unsupported delivery denied and assess exact provenance/purpose/hold before reviewed disposal or repair. |
| 12 Resource/ChannelHub objects | Four private resources and eight private attachments have separate binding/membership authority and are outside the 448-object public-bucket denominator. | Verify their authorized reads and removed-member/restricted-owner denial at cutover. No owned-media backfill is required merely to make the totals match. |
''' + s[end:]
s = s.replace('# Copy and provider dispositions — September 8 closure', '# Copy and provider dispositions — combined September 8 release')
s = s.replace('`production-closure-state.json` (read-only production)', '`production-media-after.json` (current read-only production) and `production-media-baseline.json` (exact old/new bucket-key join)')
s = s.replace('Keep seven unresolved originals unavailable; only assessed source import may resume.', 'Keep all 307 unreviewed independent assets unavailable through replacement authority; only source- and purpose-reviewed imports may resume. The former seventh object is now the verified sender/recipient DM binding.')
s = s.replace('Cloudflare zone/config read is established; cache-rule permission denied.', 'Cloudflare zone read and one actual runtime empty-prefix purge succeeded; cache-rule/transform/Worker inspection remains denied.')
s += '\nReconciliation: 133 prior owners + one DM + 298 seeds + nine artwork = 441 registered of 448 rora-media objects; five uploads + two placeholders = seven unregistered. Adding four Resource and eight ChannelHub objects yields 460 total. The old seven unresolved referenced originals were six seeds plus the DM; the old 308 unreferenced copies were 292 seeds + nine artwork + five uploads + two placeholders. Private exact-key inventories remain outside the repository. New cache/removal queue identities are purpose-limited service records, not backup erasure receipts.\n'
p.write_text(s)

write('report.md', '''# Combined media and legal release completion — September 8, 2026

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
''')

# Extend the same targeted wording review. r5 bodies are never modified here.
p = OUT / 'document-behavior-closure.md'
s = p.read_text().split('\n## Combined media integration review')[0]
s += '''
## Combined media integration review — approved r5 unchanged

| Existing passages | Rechecked behavior and consequence |
|---|---|
| T6 (content permission), P3/P5/P7 (data, purpose and automation) | Inventory/backfill and a public URL do not establish third-party rights. The 307 independent objects require reviewed public delivery; stable shared caching is a separate approval. Seed embedding/index generation is not proof of training. No new training or unrelated purpose is authorized. Existing scoped wording remains accurate for the prepared release. |
| T14/T16 (restrictions, closure), P6/P8/P9 (audiences, recipients, security) | Current relationship/Verse/membership/moderation checks remain mandatory. Viewer-dependent and revocable user media use no-store. Only reviewed stable nonpersonal assets share caches. Existing rights and restriction promises are not weakened to allow stale edge disclosure. Live edge and raw origins must still be repaired. |
| P10 (retention, deletion and copies) | Removal completion is blocked on failed/unconfigured Storage/CDN cleanup. Restricted review rows hold evidence references and reviewer/purpose/expiry fields; removal steps hold entity identity, generation, lease and bounded error codes. Completed steps expire after 30 days; unresolved work persists for necessary retry and review. The coalesced namespace row retains no private URL list. These necessary operational records fit existing criteria; no blanket backup retention interval is invented. |
| P9/P10 and T16 (received copies) | A purge receipt or freshness expiry does not establish physical erasure. Rora-controlled delivery, stored original/copies and independently received browser/recipient copies remain separately assessed. Existing qualified wording fits; provider/copy-specific decisions remain operational work. |

No material wording change is required by these implementation changes. The exact approved Terms, Privacy and T19 identities remain those in `owner-approval-2026-09-08.json`. New source and proof hashes bind to the unchanged approved documents; no old approval is attached to changed text. Optional processing stays paused. This targeted consistency review is not a finding that every external release requirement or live removal path is complete.
'''
p.write_text(s)

# Amend the established deployment handoff, retaining its root build/recovery commands.
p = OUT / 'deployment-handoff.md'; s = p.read_text()
s = s.replace('six applied migrations', 'nine applied preparation/control migrations plus the external non-ledger inventory action')
s = s.replace('The six **already applied** files must remain byte-identical. The sixth is `2026-09-08_legal_essential_retention.sql` (receipt: `production-essential-retention-receipt.json`); it follows the four prior control files in `controlsFiles` and precedes the ten transition files. No need to reapply; the runner\'s ledger makes a matching retry a no-op. The unapplied order is exact:',
'''The nine **already applied** files must remain byte-identical. The original six preparation/control identities are preserved; three reviewed media controls follow them: `2026-09-08_legal_media_integration.sql`, `2026-09-08_legal_media_legacy_context.sql`, and `2026-09-08_legal_media_historical_alias.sql`. `production-media-after.json` records every identity/hash/time. Claude's already-executed inventory SQL is an external baseline action with no legal-ledger entry; never replay its inserts. The runner skips matching applied identities. The combined schema and synthetic external inventory were rehearsed successfully. The remaining twelve-file order is exact:''')
s = s.replace('10. `2026-09-07_legal_admin_transition.sql` (postlude: reviewed staff erasure, retention queue, revoke old purge paths)', '''10. `2026-09-07_legal_admin_transition.sql` (postlude: reviewed staff erasure, retention queue, revoke old purge paths)
11. `2026-09-08_legal_media_invalidation.sql` (durable namespace generations, removal checkpoints, authority-change triggers and leased retry)
12. `2026-09-08_legal_media_transition_postlude.sql` (restore final v2 compatibility authority after the original transition definitions)''')
s = s.replace('roll back the six preparation identities', 'roll back any of the nine applied preparation/control identities')
s = s.replace('It runs bounded maintenance plus the common claimed purge each minute;', 'It runs bounded media invalidation/removal retry, completed-step pruning and maintenance plus the common claimed account purge each minute;')
anchor = '## 5. Supervised workers and immediate checks'
insert = '''### Media cutover dependency

Use `cache-repair-consumption.md` and `infra/cloudflare/purge-runbook.md` as the single media action matrix. The main backend's actual purge token accepted one empty-prefix permission probe; that is not a warm/revoke byte proof. Each runtime that executes removals must have its own scoped `CLOUDFLARE_PURGE_TOKEN`, the configured `CLOUDFLARE_ZONE_ID` and verified media origin/extra-prefix scope. Other observed workers did not have that token, and the local environment is not a deployment credential source. Do not enable a new removal executor until its permissions are tested.

Claude owns effective Cloudflare rule/Worker/transform inspection and configuration. Respect the origin's no-store responses for all user/viewer-specific media and cache only reviewed stable independent assets within the 300/3600 and 60/300 caps. The 307 existing independent objects currently have no rights review and must not be re-enabled through a cache rule. Repair the two documented shared profile/persona bindings through reviewed relationship changes; do not override the unavailable/orphan context checks.

After bringing up the matching backend while traffic is controlled, verify legitimate legacy/DM reads, warm harmless originals and known-identical copies, revoke through real actions and verify GET/HEAD/Range/conditional and transformed/query variants. Test failure, retry, restart and the second purge after the refill drain. Then close both current raw-public storage and the retired managed origin, and verify byte denial there before releasing affected traffic. Neither source configuration, a purge receipt nor a MISS closes these checks in advance.

'''
if '### Media cutover dependency' not in s: s = s.replace(anchor, insert + anchor)
p.write_text(s)

p = OUT / 'owner-decisions.md'; s = p.read_text()
s = s.replace('finish the scoped cache repair and exact original/known-copy byte-denial proof', 'finish effective cache/transform/Worker inspection (currently 403), the scoped infrastructure repair and exact original/known-copy byte-denial proof')
s = s.replace('Current rule read is 403, not the old 401.', 'Main-runtime purge permission now passed a unique empty-prefix request; do not ask again for a token merely on the assumption it is missing. Verify separate credentials before any other runtime executes removal work.')
s = s.replace('controlled ten-migration transition', 'controlled twelve-file transition (original ten plus two reviewed media postludes)')
s = s.replace('unresolved assets can remain unavailable.', 'the 307 unreviewed independent assets can remain unavailable until actual source/use review. Two shared profile/persona images also need a reviewed orphan/unavailable relationship disposition.')
p.write_text(s)

# Preserve gate IDs and approvals; distinguish production preparation from pending cutover.
p = ROOT / 'docs/reports/legal-final-repair-2026-09-07/readiness.json'; readiness = read(p)
updates = {
 'origin_and_cdn': ('Integrated exact binding, durable failure/retry and audience cache controls pass local HTTP/PostgreSQL/restart proofs; three compatible amendments applied. Main-runtime empty-prefix purge accepted. Obtain effective rule/transform/Worker inspection, stage the matching deployment, and perform controlled fixture/known-copy byte-denial plus both raw-origin closures at cutover.', ['production-media-after.json','combined-media-authority-proof.json','combined-media-restart-proof.json','combined-media-final-tests.log','combined-media-runtime-access.json','combined-media-purge-permission.json','cache-repair-consumption.md']),
 'retained_copies': ('441 registrations reconciled by exact bucket/key, including the sender/recipient DM. Keep 307 independent assets without source/use review denied; five uploads/two placeholders remain unregistered. Resolve two shared-image orphan/unavailable contexts and copy-specific purpose/hold/expiry decisions. Origin denial and disposal receipts remain separate cutover outcomes.', ['production-media-baseline.json','production-media-after.json','media-binding-outcome-audit.json','closure-copy-provider-dispositions.md']),
 'schema_and_workers': ('Nine immutable compatible production migrations verified (original six plus three media amendments); external inventory recorded without ledger fabrication. Rehearsed all original ten transitions plus two media postludes against the combined full schema. Runtime packaging/startup proofs retain their stated scopes; actual transition and new worker scheduling are separately pending.', ['production-media-after.json','combined-media-migration-rehearsal.json','combined-media-full-schema.log','migration-phases.json']),
 'deployed_scheduling': ('No replacement deployment or lifecycle scheduling enabled. At controlled cutover configure and verify the actual purge executor credentials, durable retry/drain behavior, maintenance and alerts; other workers need credentials before they execute removals.', ['combined-media-runtime-access.json','combined-media-restart-proof.json','deployment-handoff.md']),
 'provider_configuration': (None, ['combined-media-runtime-access.json','combined-media-purge-permission.json','closure-copy-provider-dispositions.md']),
 'absence_and_removal': (None, ['combined-media-restart-proof.json','combined-media-final-tests.log','cache-repair-consumption.md']),
 'admin_data_handling': (None, ['production-media-after.json','document-behavior-closure.md']),
}
for gate in readiness['gates']:
    if gate['id'] in updates:
        action, refs = updates[gate['id']]
        if action: gate['action'] = action
        gate['evidenceRefs'] = list(dict.fromkeys(gate['evidenceRefs'] + [prefix + x for x in refs]))
readiness['documentReviewScope'] = 'Approved exact unchanged r5 bodies; targeted media/source/cache/removal review in document-behavior-closure.md. Nine compatible controls are applied; external inventory is not a ledger migration; twelve transitions and live cutover outcomes remain pending. No worldwide certification or effective date inferred.'
p.write_text(json.dumps(readiness, indent=2) + '\n')

evidence = read(OUT / 'evidence.json')
proofs = [
 ('EXEC-MEDIA-BASELINE','production-media-baseline.json','Read-only exact bucket/key join against private earlier inventory; external production backfill observed, not replayed.'),
 ('EXEC-MEDIA-PRODUCTION','production-media-after.json','Actual nine immutable ledger identities, 441 registrations, zero approved independent reviews, legacy owner/public and sender/recipient/outsider RPC outcomes; old selected pair and no application deployment.'),
 ('EXEC-MEDIA-BINDING','media-binding-outcome-audit.json','Read-only actual post/profile/persona/board outcomes; unresolved orphan and unavailable context explicitly separated from corrected post binding.'),
 ('EXEC-MEDIA-SCHEMA','combined-media-authority-proof.json','Eleven isolated PostgreSQL proof groups, synthetic accounts/assets/audiences; actual SQL and adapters, not live edge bytes.'),
 ('EXEC-MEDIA-REHEARSAL','combined-media-migration-rehearsal.json','Combined original six + synthetic external inventory + three controls + original ten and two postlude rehearsal.'),
 ('EXEC-MEDIA-HTTP','combined-media-final-tests.log','Fifteen local unit/HTTP tests, GET/HEAD/Range/conditional revocation and failure completion; database/provider mocks where stated.'),
 ('EXEC-MEDIA-CONTRACT','combined-media-contract.log','Fifty-seven gateway checks; bounded reviewed-public caching and viewer/private no-store.'),
 ('EXEC-MEDIA-RESTART','combined-media-restart-proof.json','Four actual worker processes with isolated durable PostgreSQL state; mock purge transport and accelerated synthetic drain clock, not a real edge-refill proof.'),
 ('EXEC-MEDIA-FULL-SCHEMA','combined-media-full-schema.log','Fifteen existing lifecycle checks passed against combined full schema with synthetic reviewed asset.'),
 ('EXEC-MEDIA-RUNTIME','combined-media-runtime-access.json','Actual per-service credential presence and read scopes; no secrets logged or runtime configuration written.'),
 ('EXEC-MEDIA-PURGE-PERMISSION','combined-media-purge-permission.json','Actual main-runtime credential accepted unique empty-prefix purge. No real object/configuration mutation or claim of byte denial.'),
 ('EXEC-MEDIA-REVIEW','media-amendment-review.md','Narrow compatibility and source-rights amendment review, production receipts and pending transition boundary.'),
 ('EXEC-MEDIA-POLICY','cache-repair-consumption.md','Selected route/audience policy, primary Cloudflare documentation and explicit live evidence gaps.'),
]
for identity, file, strength in proofs:
    evidence[identity] = {'id': identity, 'path': prefix + file, 'current_sha256': sha(OUT / file), 'environment': 'See stated evidence scope: actual production observations are distinct from isolated synthetic proofs and future cutover.', 'evidence_strength': strength, 'sections': ['P3','P5','P6','P7','P8','P9','P10','T6','T14','T16']}
# Refresh current hashes for existing entries whose reconciled source changed.
for row in evidence.values():
    if (ROOT / row['path']).is_file(): row['current_sha256'] = sha(ROOT / row['path'])
write('evidence.json', evidence)
print('Reconciled existing report, cache/copy/behavior records, handoff, gates and evidence; approved documents untouched.')
