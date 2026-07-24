# Variant Layer Phase 4A-S — Channel Hub Security and Authority Preproduction Report

**doc_key:** variant_layer_phase_04a_channel_hub_security_authority_preproduction

**Prepared:** 2026-07-19 PDT

**Binding brief:** docs/parking2.md

**Execution boundary:** Gates A–J only; Gate K was not authorized

**Baseline:** ce2769993d0e894dc91c95d76ef01ddcb522e583

**Reviewed local implementation HEAD:** eff5ff2699d8b3672152c5fb12f1a90d2d8da305

**Migration SHA-256:** e61c17703e7718394efbcded449b0d02e5f1d0f803d14438c7a81e9a6df62271

Evidence labels used below:

- **REPO:** current source and Git history.
- **TEST:** offline/service/handler contract.
- **EPHEMERAL-PG:** disposable local PostgreSQL 18.4.
- **BUILD:** syntax, lint, or production frontend build.
- **PROD-READ:** aggregate/catalog/public-health reads only.
- **NOT RUN:** intentionally outside the authorized preproduction boundary.

## 1. Executive verdict

**Recommended preproduction verdict: YELLOW.**

All three P0 families and every security-relevant P1 in the brief are closed in the reviewed source, migration, and local proof artifacts:

- CH-P0-01 cross-instance chat read: closed by one authoritative Verse/room/channel/actor resolver plus sender-projection fences.
- CH-P0-02 cross-instance chat write: closed by the same resolver, strict sender/reply binding, and fail-closed policy evaluation.
- CH-P0-03 direct table exposure: closed by a forward-only, no-row-DML migration and a clean/upgrade/reapply PostgreSQL proof.
- D-005 read marker and pin deletion, profile identity, Resource channel placement, and access-request scoping: closed.

The YELLOW rather than GREEN recommendation follows the brief’s own exit rubric:

1. Channel access approval has no proven grant/capability row. Approval is now honestly disabled with HTTP 409 and ACCESS_APPROVAL_UNSUPPORTED; an owner/product decision remains before that functionality can exist.
2. The repository’s aggregate confidence runner still names two migration directories that do not exist at the baseline or at this HEAD. Its seven valid phases pass and its two stale-path checks fail. This is an audit-harness mismatch, not a product or authorization failure, but it prevents an unqualified claim that every aggregate regression command is green.
3. Gate K was not authorized. The live production database therefore still has the reconfirmed CH-P0-03 exposure until the reviewed migration is explicitly approved and applied. **Production release is blocked.**

Canonical visual implementation may begin after implementation-captain review provided it does not re-enable access approval, alter these authority contracts, or ship to production. Production release/deployment must remain blocked until the exact Gate K runbook in section 24 is authorized and completed.

No push, pull request, deployment, production migration, production flag change, or production row mutation occurred.

## 2. Scope and non-actions

Work performed:

- Revalidated the accepted recon findings against current handlers, services, models, profile projection, Resource Core, moderation/audit access, tests, and database shape.
- Implemented one shared canonical chat authority boundary and applied it to reads, writes, presence, summaries, read markers, pins, access requests, moderation targets, and sender/member projections.
- Corrected Channel Hub recipe identity selection through the sanctioned Phase 3 runtime provider.
- Bound Resource channel placement at service, model, and PostgreSQL trigger boundaries.
- Added a forward-only security migration for the five protected backend-owned tables.
- Added focused handler, service, source-contract, Resource, and real PostgreSQL proof.
- Ran targeted and broad regression, syntax, lint, build, and ephemeral PostgreSQL suites.
- Created three bounded local commits.

Explicit non-actions:

- No UI redesign, layout work, styling work, role-taxonomy expansion, capability-system design, or unrelated cleanup.
- No new access-grant semantics.
- No direct production exploit reproduction and no private production content read.
- No production writes, DDL, migration, deploy, feature-flag change, or maintenance-mode change.
- No push, PR, or remote mutation.
- No production credentials, service keys, sessions, cookies, row contents, or raw SQL errors containing private data were placed in this report.
- Optional Gate K was not executed.

## 3. Context consumed

The following authority and evidence were consumed before and during implementation:

1. docs/parking2.md, including its authority order, Gates A–J, error semantics, exit rubric, and stop conditions.
2. docs/reports/self-verse-variant-layer/phase-04a-channel-hub-total-recon-packet.md.
3. Every appendix under docs/reports/self-verse-variant-layer/phase-04a-channel-hub-recon-evidence/, including the production aggregate/schema probe, source inventory, data dictionary, control-interaction matrix, state/role/breakpoint matrix, verification ledger, and search ledger.
4. docs/variant-layer-docs/variantContext.md.
5. docs/blueprint.md, especially Part 0; sections 5–7, 9–13, 20, 22–23; and Phase 4A.
6. docs/variant-layer/DECISIONS.md.
7. Phase 3 recovery, correction, independent-audit, and final post-deployment reports.
8. Current Channel Hub controller, service, model, schema, profile/account, Resource, moderation/audit, runtime-provider, and test sources.
9. Current production public health and aggregate/catalog metadata in read-only mode.

Authority was applied in this order: the current brief, governing decisions, blueprint, verified source/runtime/database truth, then historical prose. The brief’s prohibition on production mutation superseded older instructions that generally prefer direct live SQL for smaller migrations. This migration is also security-critical and therefore retains a durable repository record.

## 4. Baseline and worktree

### Repository and runtime baseline

| Item | Observed value |
|---|---|
| Branch | main |
| Baseline HEAD | ce2769993d0e894dc91c95d76ef01ddcb522e583 |
| Final reviewed implementation HEAD | eff5ff2699d8b3672152c5fb12f1a90d2d8da305 |
| Node | v24.14.1 |
| npm | 11.11.0 |
| Baseline/final divergence introduced here | three local commits |

### Read-only deployed baseline

The public health surface reported status ok, deployedSha ce2769993d0e894dc91c95d76ef01ddcb522e583, all Phase 3 routes/ID-first/authority/provider/realtime/poller/drift flags on, Phase 3 maintenance off, canonical freeze on, legacy lane on, and healthy poller/drift summaries.

Sanitized aggregate production evidence:

- 5 Channel Hub Verses, all template aesthetic_club with active recipe channel_hub and canonical runtime identity.
- 16 active rooms: 15 public and 1 private.
- 33 active channels.
- 3 channel messages, 0 room-only messages, 14 read markers, 0 pins, 0 access requests, 0 moderation reports, and 47 Verse audit events in the bounded aggregate.
- 10 Resource links, all Verse-scoped; 0 channel-scoped links and 0 Resource/channel/Verse mismatches.
- 0 room/channel/Verse hierarchy mismatches.
- RLS disabled and anon/authenticated table grants present on all five protected tables at the live preproduction baseline.

These are aggregate/catalog facts only. No production row content was fetched or recorded.

### Preserved pre-existing worktree changes

The following changes predated this implementation and were not edited, staged, or committed by this closure:

- M docs/instructions.md
- M docs/parking2.md
- M docs/parking3.md
- ?? docs/reports/self-verse-variant-layer/phase-03-final-post-deployment-confirmation.md
- ?? docs/reports/self-verse-variant-layer/phase-04a-channel-hub-recon-evidence/
- ?? docs/reports/self-verse-variant-layer/phase-04a-channel-hub-total-recon-packet.md

The implementation files were staged explicitly rather than with a broad Git add. The global worktree whitespace check is affected only by pre-existing trailing whitespace in docs/parking2.md; the scoped implementation, tests, migration, and this report have no trailing-whitespace error.

## 5. Threat model

### Principals

- Anonymous and authenticated Supabase API roles.
- Authenticated Verse owner, moderator, ordinary member, inactive member, private-room outsider, and nonmember.
- Backend service_role and database owner/function execution.
- Caller-controlled room, channel, message, reply, sender-subaccount, read, pin, Resource, scope, and access-request identifiers.

### Assets and integrity boundaries

- Private and policy-restricted chat content.
- Message sender identity and audit attribution.
- Presence, unread/read markers, pins, and access-request state.
- Profile/public-field projection.
- Resource placement and signed/private Resource visibility.
- Moderation reports/actions and Verse audit events.
- Canonical, predefined, and pinned-legacy lane separation.

### Attack shapes exercised

- Verse A path combined with Verse B room/channel/message/pin/Resource/request IDs.
- Valid target IDs combined with foreign sender subaccount or actor user.
- Missing, inactive, inconsistent, or unknown-role membership.
- Private-room outsider and stricter member/mod/owner policies.
- Room-only versus channel-scoped message swaps and reply mismatches.
- Numeric-prefix lane collisions, mixed numeric/string identifiers, exponent notation, invalid/overflow IDs, archived targets, duplicate/racing placement, and authorization failure between read and write.
- Direct SELECT/INSERT/UPDATE/DELETE by PUBLIC-derived, anon, and authenticated roles.

### Required invariant

For canonical explicit-ID operations:

request Verse = room Verse = channel Verse = message Verse by hierarchy = sender-subaccount Verse = membership Verse.

The actor user must also match the active membership and sender subaccount; private-room and channel policy checks occur only after this identity binding. Missing or unprovable evidence fails closed.

## 6. Finding-by-finding root cause

| Finding | Root cause | Closure |
|---|---|---|
| CH-P0-01 chat read | Caller coordinates were relationally checked only in part; room/channel were not bound back to the path Verse, and a missing role could fall into member behavior. | Shared authoritative resolver, strict roles, private-room check, read policy after identity, same-Verse sender projection, and sibling-path coverage. |
| CH-P0-02 chat write | Sender was validated against one Verse while room/channel could identify another; reply and presence siblings did not share one target boundary. | Resolver now binds target, actor, sender, reply, and policy before upload or write. Presence/read/summary siblings use the same lane. |
| CH-P0-03 direct tables | Five backend-owned tables had broad Supabase API-role privileges with RLS disabled. | RLS ENABLED + FORCED, zero policies, client grants revoked, exact service grants, sequence/default privilege hardening, and real PostgreSQL proof. |
| D-005-A mark read | Channel belonged to the Verse, but membership/private-room/read policy were not proven before upsert. | Same canonical read-marker resolver precedes idempotent actor+channel upsert. |
| D-005-B delete pin | Owner check used the path Verse but delete used a globally supplied pin ID. | Pin fetch/delete are scoped to pin + Verse and authoritative channel hierarchy; audit follows confirmed deletion once. |
| CH-ID-01 profile identity | Live Channel Hubs share template aesthetic_club, while old projection logic compared template/verse type to channel_hub. | The sanctioned runtime provider supplies projection.manifest.recipe.key; unknown identity narrows or fails closed. |
| CH-RES-01 Resource scope | Channel scope required nonempty text but not an active channel/room in the Resource Verse. | Service and model bind active channel → active room → Verse; trigger makes the check atomic; duplicate placement is idempotent. |
| CH-ACC-01 access requests | Request/channel/path Verse scoping was incomplete, and status approved could claim success without a grant. | Requester, resolver, request row, channel, room, membership, and subaccount are bound. Approval is HTTP 409 unsupported and performs no status mutation. |

Fresh adversarial review also closed adjacent variants: foreign numeric prefixes in legacy channel keys, permissive numeric coercion, cross-Verse historical sender projection, moderation message target binding, and a profile-update check/write race.

## 7. Chat boundary design

backend-logic/verseArch/services/channelHubChatAuthority.js is the single dependency-injected canonical resolver. It is read-only and must complete before a protected model read or write.

The resolver:

1. Accepts only strict positive safe-integer Verse, room, channel, user, and sender identifiers. Mixed values, exponent notation, zero, negative, unsafe, and malformed identifiers are rejected.
2. Loads an active Verse.
3. Resolves an active channel by ID or room+slug when supplied.
4. Resolves the authoritative active room and proves channel.room_id, channel.verse_id, and room.verse_id equal the request Verse.
5. Requires an active membership whose Verse and user match the request.
6. Derives only owner, mod/moderator, or member. Unknown/missing roles deny; ownership does not bypass the active-membership requirement.
7. Requires private-room membership for non-owners and returns non-enumerating target-unavailable semantics to outsiders.
8. Evaluates member/mod/owner read or write policy only after target and actor binding. Announcement posting is owner-only. Unknown policy fails closed.
9. For writes, presence, and access requests, proves membership.subaccount_id identifies a subaccount owned by the actor in the target Verse. Explicit sender IDs must equal that identity.
10. Binds reply messages to the exact room/channel; room-only replies cannot target channel messages.
11. Converts unexpected model/authority failure into a typed 503 rather than widening access.

Sibling-path disposition:

- Explicit room-only and channel reads use the resolver. Room-only model queries require channel_id IS NULL.
- Send authorizes before attachment processing or message insertion and uses the authoritative template/key.
- Presence heartbeat, active presence, summaries, latest/unread, and sender/member projections receive authoritative coordinates and Verse-bound subaccount IDs.
- Read marker and pin routes use the same target hierarchy.
- Moderation message targets resolve message → channel/room → Verse.
- Access requests use the target hierarchy but intentionally skip only channel read policy so a legitimate member can request restricted-channel access.
- Legacy/predefined callers remain in an explicit isolated lane. Numeric-prefixed legacy keys are namespaced as legacy:<key> and cannot collide with canonical <verseId>:<key> identities.
- Frontend changes only supply already-selected room/channel IDs to heartbeat/send/active calls; UI visibility is not treated as authorization.

Required negative and positive matrices are covered by the 14-case pure authority contract, 19 handler tests, 19 member/moderation tests, 37 account-route tests, and the PostgreSQL fixture. Denials expose no message/profile/target content.

## 8. D-005 closure

### Mark channel read

- Channel → room → Verse, active membership, private-room membership, real role, and read policy are resolved before the upsert.
- The write remains scoped to actor user + target channel and is idempotent.
- Missing membership, inactive membership, unknown role, private-room outsider, member under mod/owner policy, foreign Verse/channel, and missing channel all deny before a row write.
- Authority lookup errors return fail-closed typed errors.

### Delete pin

- Path actor must be the actual active Verse owner; no future manager/capability role was inferred.
- Pin is loaded and deleted by pin ID + Verse, with its channel hierarchy bound to the same Verse.
- Foreign owner, ordinary member, missing/mismatched pin, and repeated deletion cannot delete a foreign row.
- The audit event is emitted only after a confirmed delete and therefore exactly once.
- Concurrent/repeated delete resolves safely as unavailable/not found.

Result: D-005-A and D-005-B are closed without widening product permissions.

## 9. PostgreSQL RLS/grant closure

Migration:

backend-logic/scripts/sql/2026-07-18_channel_hub_security_authority_closure.sql

It is forward-only, transactional, idempotent, bounded by 5-second lock and 60-second statement timeouts, and contains no production-row DML.

### Final protected-table inventory

| Table | RLS | Policies | PUBLIC / anon / authenticated | Exact service_role table privileges |
|---|---|---:|---|---|
| verse_resources | enabled + forced | 0 | none | SELECT, INSERT, UPDATE |
| verse_resource_links | enabled + forced | 0 | none | SELECT, INSERT, DELETE |
| verse_moderation_reports | enabled + forced | 0 | none | SELECT, INSERT, UPDATE, DELETE |
| verse_moderation_actions | enabled + forced | 0 | none | SELECT, INSERT |
| verse_audit_events | enabled + forced | 0 | none | SELECT, INSERT |

Additional inventory:

- Sequences owned by verse_moderation_reports.id, verse_moderation_actions.id, and verse_audit_events.id: PUBLIC/anon/authenticated receive none; service_role receives USAGE only.
- public.enforce_verse_resource_link_authority(): PL/pgSQL, SECURITY INVOKER, search_path pinned to pg_catalog, public. PUBLIC, anon, authenticated, and service_role have no direct EXECUTE grant.
- verse_resource_links_authority_guard: BEFORE INSERT OR UPDATE, FOR EACH ROW, invoking the authority function.
- verse_resource_links_channel_placement_uidx: unique partial index on verse_id, resource_id, scope_id where scope_type = channel.
- Applying-role default privileges: no implicit future table/function/sequence privilege for PUBLIC, anon, authenticated, or service_role. Future API surfaces require explicit grants.
- No client-visible RLS policy exists. The policy posture is intentionally deny-all for non-BYPASSRLS roles.
- Current backend access was inventoried before revocation; no legitimate frontend direct-table flow depends on these grants. Current application models use the backend service boundary.
- Append-only service posture remains for moderation actions and audit events. Report DELETE exists only for current compensation behavior proven by source.
- Existing owner/SECURITY DEFINER behavior is preserved. The new trigger is SECURITY INVOKER with pinned search_path.

EPHEMERAL-PG proves all 47 direct role/operation negatives, required service positives, owner/function execution, RLS/ACL/defaults, trigger/index behavior, and Config Core non-regression. No live PostgREST operation was attempted before approval.

## 10. Profile identity closure

Profile/public-field policy now comes from the existing Phase 3 runtime projection provider:

projection.manifest.recipe.key = channel_hub

It no longer treats shared template aesthetic_club as recipe identity and does not create a second configuration authority.

The corrected boundary:

- Applies Channel Hub policy consistently to entry, account policy, member list, profile view, serialization, and legacy profile mutation routes that target self-created Channel Hubs.
- Preserves predefined and non-Channel-Hub legacy behavior.
- Returns a narrow base projection or a typed unavailable/required error when identity is unknown; it never exposes optional/private fields because resolution failed.
- Requires membership and subaccount to agree on Verse, user, and subaccount ID for self/member projections.
- Scopes the profile update itself by subaccount + Verse + user with maybeSingle semantics, eliminating a check/write race and false success.
- Retains same-Verse historical sender identities where required for message history, while foreign or unprovable senders are excluded.

Real live-coordinate shape, self/other/nonmember projections, private-field omission, allowed-field inclusion, unknown identity, legacy preservation, and account patch/serialization contracts pass.

## 11. Resource scope closure

Channel-scoped Resource placement now has three reinforcing boundaries:

1. Service: strict positive channel ID, active channel lookup, active parent room, channel/room/Resource Verse equality, and existing Resource-management permission.
2. Model: repeats Resource ownership and channel hierarchy validation so a direct model call cannot rely solely on the service guard. Unique-violation races return the existing placement idempotently.
3. PostgreSQL: the trigger atomically verifies Resource Verse plus active channel → active room → same Verse at INSERT/UPDATE time. It rejects archive/attach and cross-instance races with SQLSTATE 23514.

Verse-wide placement, signed/private access, existing service signatures, and archive cleanup remain intact. Foreign, unknown, archived, malformed, and mismatched channel scope fails without content leakage. The partial unique index closes concurrent duplicate channel placement without changing other scope families.

## 12. Access-request disposition

Creation and resolution now bind:

- path Verse;
- active room and channel;
- request row and request channel;
- requester active membership and same-Verse/user subaccount;
- resolver active membership and same target hierarchy.

Foreign request IDs and channels return non-enumerating ACCESS_REQUEST_UNAVAILABLE behavior. Duplicate pending creation continues to use current uniqueness. Denied/cancelled transitions are scoped and audited after a confirmed mutation.

No authoritative access grant/capability row is defined in current product documents, schema, or tests. Accordingly:

- PATCH status approved returns HTTP 409 with ACCESS_APPROVAL_UNSUPPORTED;
- it does not update status;
- it does not emit a false approval audit;
- it does not claim that access changed.

Owner/product decision still required: define the durable grant object, revocation lifecycle, private-room interaction, channel-policy interaction, atomic approval+grant transaction, and audit contract. Until that decision is made and separately implemented/proven, approval must remain disabled.

## 13. Files and migrations changed

Twenty implementation/test files differ from the baseline.

### Authority/application

- backend-logic/verseArch/services/channelHubChatAuthority.js — new shared resolver and projection fence.
- backend-logic/verseArch/verseModel.js — scoped reads/writes, sender/member projection, pin/access/profile model boundaries.
- backend-logic/verseArch/verseService.js — canonical resolver integration, lane isolation, D-005, profile, moderation, and access-request handling.
- rora-frontend/src/blocks/features/chatBlock.jsx — supplies channel coordinate to send/presence.
- rora-frontend/src/blocks/features/chatroomMembersBlock.jsx — resolves and supplies room/channel presence coordinates.
- rora-frontend/src/verses/aestheticPhone/AestheticPhoneMessages.jsx — supplies room coordinate to presence.

### Resource authority

- backend-logic/verseArch/resources/verseResourceModel.js.
- backend-logic/verseArch/resources/verseResourceService.js.

### Focused/regression tests

- backend-logic/tests/channelHubAccountRoutes.test.mjs.
- backend-logic/tests/channelHubAccountSerialization.mjs.
- backend-logic/tests/channelHubAuthorityHandlers.test.mjs — new.
- backend-logic/tests/channelHubModerationServiceContracts.mjs.
- backend-logic/tests/channelHubPhase2Contracts.mjs.
- backend-logic/tests/channelHubSecurityAuthorityContract.mjs — new.
- backend-logic/tests/runtimeControlsRealtime.test.mjs.
- backend-logic/tests/verseChannelResourceCleanup.contract.mjs.
- backend-logic/tests/verseResourcesContract.mjs.
- backend-logic/tests/verseResourcesEndToEndContract.mjs.
- backend-logic/tests/channelHubSecurityAuthorityPgProof.mjs — new.

### Migration

- backend-logic/scripts/sql/2026-07-18_channel_hub_security_authority_closure.sql — new.

No unrelated backend function, request/response contract, Supabase architecture, presentation design, or production flag was changed.

## 14. Error semantics

| Code | HTTP | Meaning and disclosure posture |
|---|---:|---|
| CHAT_COORDINATE_INVALID | 400 | Identifier/action shape is invalid; no target content. |
| CHAT_TARGET_UNAVAILABLE | 404 | Missing, inactive, foreign, mismatched, or privately non-enumerable target. |
| CHAT_ACCESS_DENIED | 403 | Bound target exists for an actor allowed to receive a policy denial; no content. |
| CHAT_AUTHORITY_UNAVAILABLE | 503 | Model/provider authority could not be proven; fails closed. |
| CHANNEL_TARGET_REQUIRED | 422 | Canonical Channel Hub call omitted the authoritative live target coordinate. |
| CHANNEL_HUB_RECIPE_REQUIRED | 409 | A Channel Hub-only profile route resolved a different/unknown recipe identity. |
| CHANNEL_HUB_POLICY_UNAVAILABLE | 503 | Runtime profile policy authority could not be loaded. |
| CHANNEL_SCOPE_NOT_FOUND | 404 | Resource channel is missing, inactive, foreign, or not bound to this Verse. |
| CHANNEL_SCOPE_UNAVAILABLE | 503 | Resource channel authority lookup failed. |
| RESOURCE_NOT_FOUND | 404 | Resource is not owned by the path Verse. |
| ACCESS_REQUEST_UNAVAILABLE | 404 | Request/target/requester/resolver hierarchy cannot be proven. |
| ACCESS_APPROVAL_UNSUPPORTED | 409 | No grant semantics exist; no mutation or success claim occurs. |

Database privilege denial is expected and asserted. The Resource trigger uses generic authority-mismatch text and SQLSTATE 23514; it exposes no foreign row content. Application errors contain no tokens, private data, or raw SQL. Existing logger utilities are used rather than console logging in production paths.

## 15. Offline/service tests

### Final changed-surface proof

Commands were run from the repository root unless noted.

| Exact command | Result |
|---|---:|
| node backend-logic/tests/channelHubSecurityAuthorityContract.mjs | 14/14 |
| ./backend-logic/node_modules/.bin/vitest run backend-logic/tests/channelHubAccountRoutes.test.mjs backend-logic/tests/channelHubAuthorityHandlers.test.mjs backend-logic/tests/channelHubMemberModeration.test.mjs | 75/75 |
| node backend-logic/tests/channelHubAccountSerialization.mjs | 24/24 |
| node backend-logic/tests/channelHubModerationServiceContracts.mjs | 8/8 |
| node backend-logic/tests/channelHubPhase2Contracts.mjs | 16/16 |
| ./backend-logic/node_modules/.bin/vitest run backend-logic/tests/runtimeControlsRealtime.test.mjs | 4/4 |
| node backend-logic/tests/verseResourcesContract.mjs | 125/125 |
| node backend-logic/tests/verseResourcesEndToEndContract.mjs | 1/1 |
| node backend-logic/tests/verseChannelResourceCleanup.contract.mjs | 12/12 |
| node backend-logic/tests/verseResourceModerationContract.mjs | 23/23 |
| node backend-logic/tests/verseResourcePrivateStorageContract.mjs | 27/27 |
| node backend-logic/tests/channelHubPhase3Contracts.mjs | 51/51 |
| node backend-logic/tests/channelHubVariantValidation.mjs | 56/56 |
| node backend-logic/tests/channelHubRuntimeContract.mjs | 7/7 |
| node backend-logic/tests/channelHubAccountManifest.mjs | 10/10 |
| node backend-logic/tests/channelHubAccountPatchSchema.mjs | 11/11 |

The focused suites prove resolver ordering, strict ID parsing, fail-closed membership/role/provider behavior, no write before authorization, cross-instance permutations, private room and policy matrices, reply/sender/presence scope, D-005, profile identity/projection/update scope, Resource hierarchy/idempotency, access approval honesty, and canonical/legacy/predefined separation.

An early account-serialization assertion encoded the old permissive historical-membership behavior and was updated to the new same-Verse identity invariant. An early private-room negative expected 403 and was corrected to the required non-enumerating 404. Both final suites pass; these were test-expectation corrections, not suppressed failures.

## 16. Ephemeral PostgreSQL tests

Exact final command:

node backend-logic/tests/channelHubSecurityAuthorityPgProof.mjs

Post-commit result against eff5ff2699d8b3672152c5fb12f1a90d2d8da305:

- PostgreSQL 18.4 disposable cluster under /tmp.
- 5 proof phases passed, 0 failed.
- 47 direct anon/authenticated/client role-operation denials proved.
- Upgrade-from-current vulnerable Supabase-shaped fixture passed.
- Clean production-shaped install passed.
- Migration applied twice in each relevant lane without error or privilege reopening.
- RLS enabled/forced, zero protected policies, exact table/sequence/function/default ACLs proved.
- Required service_role positives and forbidden extra service operations proved.
- Owner/function execution and pinned-search-path trigger behavior proved.
- Same-Verse active channel placement succeeded; cross-Verse/archived/malformed/duplicate race cases were rejected or idempotent as designed.
- Table counts and deterministic row hashes were unchanged by every migration apply/reapply.
- Moderation/report/audit/Resource positives and private Resource behavior passed.
- Config Core sentinel privileges remained unchanged.
- Migration hygiene check proved transaction, bounded timeouts, and no row DML.

Final output:

Migration SHA-256: e61c17703e7718394efbcded449b0d02e5f1d0f803d14438c7a81e9a6df62271

Direct role-operation denials proved: 47

Result: 5 passed, 0 failed

The local PostgreSQL server was shut down at test completion. No production database was used.

## 17. Application/API tests

Application handlers were invoked in-process with authenticated request shapes and injected model/service seams:

- 37 account-route tests, 19 authority-handler tests, and 19 member/moderation handler tests pass together.
- Cross-instance read/write/presence/read-marker/pin/access/profile attempts deny before the protected read/write.
- Same-instance owner/member/mod and private-room member positives pass.
- Missing/inactive/unknown membership, private outsider, role policy, room/channel, reply, sender, and Verse mismatch cases return the intended typed status without content.
- Access approval returns 409 and performs no request update or audit success.
- CSRF/session/auth/route middleware regression is covered by the four-file privilege route suite: npm --prefix backend-logic run test:privilege:routes, 100/100.
- PostgreSQL SET ROLE proof supplies the direct-client-equivalent database boundary for anon/authenticated. No external local PostgREST process was available; Gate K therefore includes a non-row-reading PostgREST check after migration and before synthetic application certification.
- Retries for read markers and duplicate Resource placement are safe and idempotent.

No application proof used live production coordinates or existing private content.

## 18. Full regressions

### Channel Hub, Resource, privilege, compiler, and command surfaces

| Command/suite | Result |
|---|---:|
| npm --prefix backend-logic run test:privilege:routes | 100/100 |
| node backend-logic/tests/builderCatalogContract.mjs | 591/591 |
| node backend-logic/tests/builderCatalogCompilerConsistency.mjs | 99/99 |
| node backend-logic/tests/builderCompilePreviewContract.mjs | 56/56 |
| node backend-logic/tests/builderSoftPresenceContract.mjs | 209/209 |
| node backend-logic/tests/recipeInstanceHelpers.mjs | 35/35 |
| collectionAtlasCommandsContract.mjs + discoveryLoopCommandsContract.mjs + showcaseCommandsContract.mjs | 153/153 aggregate |

### Variant Layer offline contracts

Each command has the form node backend-logic/tests/<file>.

| File | Result |
|---|---:|
| variantLayerAdminPatchCanonicalContract.mjs | 7/7 |
| variantLayerCanonicalProviderContract.mjs | 29/29 |
| variantLayerCanonicalizeVerseContract.mjs | 6/6 |
| variantLayerClientInvalidationContract.mjs | 19/19 |
| variantLayerConfigCoreModelQueryContract.mjs | 6/6 |
| variantLayerConfigCoreOfflineContract.mjs | 104/104 |
| variantLayerD023StructuredAuthorityContract.mjs | 24/24 |
| variantLayerGateHRecipeMigrationContract.mjs | 16/16 |
| variantLayerGateJOwnerRoutesContract.mjs | 29/29 |
| variantLayerGateLAuthorityFallbackContract.mjs | 27/27 |
| variantLayerIdFirstW2Contract.mjs | 15/15 |
| variantLayerMutationCommandRegistryContract.mjs | 17/17 |
| variantLayerOperationalHardeningContract.mjs | 5/5 |
| variantLayerProjectionRepairContract.mjs | 4/4 |
| variantLayerResolverTranslatorContract.mjs | 31/31 |
| variantLayerRuntimeProjectionContract.mjs | 12/12 |
| variantLayerShadowParityContract.mjs | 17/17 |
| variantLayerWorkerHealthContract.mjs | 8/8 |
| variantLayerWriterCutoverContract.mjs | 14/14 |

### Variant Layer PostgreSQL contracts

Each command was run directly with Node and used disposable PostgreSQL.

| File | Result |
|---|---:|
| variantLayerConfigCorePgProof.mjs | 134/134 |
| variantLayerPhase3PgProof.mjs | 18/18 |
| variantLayerD024RollbackPgProof.mjs | 12/12 |
| variantLayerW1RelationalTwinPgProof.mjs | 8/8 |
| variantLayerGateHRecipeMigrationPgProof.mjs | 12/12 |
| variantLayerGateLAuthorityFallbackPgProof.mjs | 13/13 |
| variantLayerGateLAuthorityFallbackServicePgProof.mjs | 10/10 |
| variantLayerGateMSecurityMatrixPgProof.mjs | 19/19 |
| variantLayerPhase3OperationsContract.mjs | 16/16 |

### Static/build checks

| Exact command | Result |
|---|---|
| npm --prefix backend-logic run check:syntax | PASS |
| cd rora-frontend && npx eslint src/blocks/features/chatBlock.jsx src/blocks/features/chatroomMembersBlock.jsx src/verses/aestheticPhone/AestheticPhoneMessages.jsx | PASS |
| npm --prefix rora-frontend run build | PASS; 2,105 modules transformed |
| git diff --check scoped to backend-logic and rora-frontend before commits | PASS |

The Vite build retained two pre-existing CSS comment-syntax warnings and existing chunk-size/dynamic-import warnings. It produced a valid build and no new warning attributable to these three coordinate-only frontend edits.

### Aggregate confidence-runner audit mismatch

npm --prefix backend-logic test completed 7 of 9 phases. Its only failures are hard-coded checks for backend-logic/migrations and supabase/migrations, neither of which exists at baseline ce2769993d0e894dc91c95d76ef01ddcb522e583 or at final HEAD. The actual repository SQL lives under backend-logic/scripts/sql. This is recorded as **audit mismatch / deferred harness repair**, not as a product test failure and not as evidence that a migration failed.

Some first attempts to start disposable PostgreSQL encountered sandbox listen EPERM. The identical commands were rerun with the already-approved local PostgreSQL execution permission and passed. Those infrastructure denials are not product failures.

## 19. Bypass review

A fresh post-implementation read-only review covered every item in Gate I.

| Review | Disposition |
|---|---|
| Caller IDs reaching chat models without Verse binding | Canonical explicit-ID handlers now resolve first; room-only queries enforce channel_id IS NULL. |
| Missing-role defaults | Security paths accept only owner/mod/member after active membership. Display-only/base-access defaults cannot elevate permission. |
| Service-role model bypass | Profile update is scoped at write; Resource ownership/hierarchy repeats in model; Resource placement has an atomic trigger; pin/request model operations carry Verse predicates. |
| Direct frontend Supabase access to five tables | None found; legitimate flows route through backend services. |
| Two-Verse swaps | Covered for room, channel, sender, reply, message, presence, read, pin, Resource, and access request. |
| Archived/inactive targets | Resolver and Resource placement require active Verse/room/channel; denied. |
| Identifier coercion | Strict positive decimal IDs; exponent, mixed text, zero, negative, overflow, and foreign numeric prefixes cannot enter canonical identity. |
| Information leakage | Private outsiders/foreign hierarchies receive generic unavailable; no content in errors. |
| TOCTOU | Resource placement is atomic in trigger; profile update is atomically scoped. Chat active-state can change after authorization but immutable hierarchy and scoped writes prevent cross-Verse access; see section 23. |
| Reapply/default privilege drift | Proved on clean and upgrade PostgreSQL fixtures. |
| Complete diff access widening | None found. Exact service grants are narrower than baseline; no role/capability widening. |
| UI hiding as security control | Not counted. Frontend changes only transport authoritative IDs. |

Additional sibling review confirmed owner checks and Verse binding for room/channel CRUD and archive, moderation message target hierarchy, discovery manager fail-closed checks, historical sender projection, access review lists, and legacy/canonical key separation.

No unresolved P0 bypass remains in the reviewed artifact.

## 20. Migration checksums

| Artifact | Value |
|---|---|
| Path | backend-logic/scripts/sql/2026-07-18_channel_hub_security_authority_closure.sql |
| SHA-256 | e61c17703e7718394efbcded449b0d02e5f1d0f803d14438c7a81e9a6df62271 |
| Git blob | 4a16b2268f87f83958e85d2e298427cf26a5c704 |
| Size | 13,496 bytes |
| Lines | 348 |
| Containing commit | eff5ff2699d8b3672152c5fb12f1a90d2d8da305 |

Required production preflight must recompute SHA-256 and stop unless it matches exactly.

## 21. Clean install, upgrade, and idempotency

EPHEMERAL-PG runs two independent production-shaped fixture lanes:

1. **Upgrade from current:** starts with the vulnerable Supabase-shaped grants, RLS disabled, representative rows, service paths, channel/room hierarchy, and Config Core sentinel privileges. Applies the migration, proves the complete ACL/RLS/function/trigger/index matrix, exercises positives/negatives, reapplies the migration, and reproves the matrix.
2. **Clean install:** creates the same prerequisite protected tables/roles/defaults as a clean current schema, applies the migration, validates owner/service/client behavior, reapplies it, and validates again.

Both lanes pass. Policy removal, trigger replacement, conditional role/sequence handling, partial index creation, revokes, exact grants, comments, and default-privilege hardening are safe on repeat. A missing prerequisite table aborts the transaction rather than partially securing the family.

No rollback SQL is supplied because reopening client grants or disabling RLS is not an acceptable security rollback. Application rollback remains compatible with the secured database; see section 24.

## 22. Zero-data-change proof

Migration source proof:

- No INSERT, UPDATE, DELETE, TRUNCATE, MERGE, COPY, backfill, or row rewrite statement.
- DDL only: RLS/ACL/policy/function/trigger/index/default privileges/comments plus NOTIFY pgrst reload schema.
- BEGIN/COMMIT and bounded local timeouts.

Runtime proof:

- Every clean/upgrade apply and reapply captured per-table counts and deterministic row hashes before and after.
- All five protected tables retained identical counts and hashes.
- Resource channel authority was exercised only with disposable fixture rows.
- Config Core sentinel data and privileges were unchanged.

Production proof:

- This execution performed aggregate/catalog reads only.
- No production row, schema object, migration state, feature flag, maintenance state, deployment, or remote repository state was changed.
- Current production counts/hierarchy aggregates in section 4 remain a pre-apply baseline, not a closure claim.

## 23. Remaining risks and decisions

### Release-blocking until Gate K

1. **Live CH-P0-03 remains exposed at the observed production baseline.** The artifact is fixed and proved, but production release is blocked until the exact migration is approved, applied, and verified before application deployment.
2. **Exact reviewed application SHA is local-only.** Railway and Vercel still serve ce2769993d0e894dc91c95d76ef01ddcb522e583. No code closure may be claimed live until both deploy identities equal the approved SHA.

### Product decision

3. **Access approval grant semantics are undefined.** Safe posture is disabled/409. Owner must define a durable grant/revoke lifecycle before implementation. Canonical redesign may not render an approval success action while this remains unsupported.

### Bounded technical residuals

4. Chat room/channel active status can change between authorization and a later chat mutation. The write remains bound to immutable room/channel hierarchy and target Verse, so this is not a cross-instance bypass. If exact active-state atomicity becomes a requirement, move authorize+write into a reviewed database RPC rather than weakening the current boundary.
5. Presence is eventually stale within its configured window. Same-Verse active membership/subaccount filtering prevents foreign identity projection; staleness itself is a product behavior.
6. A real PostgREST process was not started locally. Direct SET ROLE proof is stronger at the PostgreSQL layer; Gate K still requires bounded anon/authenticated REST negatives after apply.
7. The aggregate confidence runner has two stale migration-directory assertions. Repairing that harness is recommended before claiming a fully green repository aggregate.
8. Two CSS comment and existing chunk warnings remain in the frontend build; neither was introduced here.

### Historical exposure

The production database’s prior broad grants mean historical unauthorized access cannot be ruled out from configuration evidence alone. There is no evidence in this work that compromise occurred. Recommend a separately authorized incident review of Supabase/PostgREST access logs and audit retention; do not inspect private rows or claim compromise without evidence.

## 24. Exact production migration and deployment runbook

**This runbook is NOT authorized by this report.** It is the exact Gate K procedure for a separately approved owner/captain window. Stop on any mismatch. Do not change production flags.

### 24.1 Approval and immutable release identity

Required written approvals:

1. Implementation captain approves commits 30e6433c, d3991ec3, and eff5ff26 plus this report.
2. Owner approves the production database migration, direct-role/catalog verification, push/deploy, creation of two isolated private synthetic certification Verses, bounded synthetic writes, and approved cleanup lifecycle.
3. Operator confirms Railway backend and Vercel frontend are still auto-deployed from GitHub main, as established by the Phase 3 deployment reports.

Use a clean worktree/clone. Do not include the unrelated dirty documentation files.

~~~bash
git fetch origin main
git rev-parse HEAD
git ls-remote origin refs/heads/main
git merge-base --is-ancestor ce2769993d0e894dc91c95d76ef01ddcb522e583 eff5ff2699d8b3672152c5fb12f1a90d2d8da305
sha256sum backend-logic/scripts/sql/2026-07-18_channel_hub_security_authority_closure.sql
git status --short
~~~

Required:

- reviewed local/release SHA = eff5ff2699d8b3672152c5fb12f1a90d2d8da305;
- actual hosted main = ce2769993d0e894dc91c95d76ef01ddcb522e583;
- ancestry command succeeds;
- SQL SHA-256 = e61c17703e7718394efbcded449b0d02e5f1d0f803d14438c7a81e9a6df62271;
- clean release worktree.

If hosted main moved, stop. Reconcile/review/retest on the new base; do not force-push.

Rerun minimum release proof:

~~~bash
node backend-logic/tests/channelHubSecurityAuthorityContract.mjs
./backend-logic/node_modules/.bin/vitest run backend-logic/tests/channelHubAccountRoutes.test.mjs backend-logic/tests/channelHubAuthorityHandlers.test.mjs backend-logic/tests/channelHubMemberModeration.test.mjs
node backend-logic/tests/verseResourcesContract.mjs
node backend-logic/tests/channelHubSecurityAuthorityPgProof.mjs
npm --prefix backend-logic run check:syntax
npm --prefix rora-frontend run build
~~~

All must reproduce the counts in sections 15–18.

### 24.2 Public health and production read-only preflight

~~~bash
curl -sS https://api.rorasocial.com/health
~~~

Require status ok, deployedSha ce2769993d0e894dc91c95d76ef01ddcb522e583, maintenance false, existing routes/ID-first/writers/provider/realtime/poller/drift/freeze/legacy flags unchanged, Supabase/session/Redis healthy, and poller/drift healthy. Record the response with secrets absent.

Load the production connection without printing it:

~~~bash
set -a
. backend-logic/.env
set +a
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1
~~~

Inside psql, capture aggregate count/digest values only:

~~~sql
BEGIN;
SET TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '60s';

SELECT 'verse_resources' AS table_name, count(*) AS row_count,
       md5(COALESCE(string_agg(md5(to_jsonb(t)::text), '' ORDER BY md5(to_jsonb(t)::text)), '')) AS row_digest
  FROM public.verse_resources AS t
UNION ALL
SELECT 'verse_resource_links', count(*),
       md5(COALESCE(string_agg(md5(to_jsonb(t)::text), '' ORDER BY md5(to_jsonb(t)::text)), ''))
  FROM public.verse_resource_links AS t
UNION ALL
SELECT 'verse_moderation_reports', count(*),
       md5(COALESCE(string_agg(md5(to_jsonb(t)::text), '' ORDER BY md5(to_jsonb(t)::text)), ''))
  FROM public.verse_moderation_reports AS t
UNION ALL
SELECT 'verse_moderation_actions', count(*),
       md5(COALESCE(string_agg(md5(to_jsonb(t)::text), '' ORDER BY md5(to_jsonb(t)::text)), ''))
  FROM public.verse_moderation_actions AS t
UNION ALL
SELECT 'verse_audit_events', count(*),
       md5(COALESCE(string_agg(md5(to_jsonb(t)::text), '' ORDER BY md5(to_jsonb(t)::text)), ''))
  FROM public.verse_audit_events AS t;

SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
  FROM pg_class AS c
  JOIN pg_namespace AS n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public'
   AND c.relname = ANY (ARRAY[
     'verse_resources','verse_resource_links','verse_moderation_reports',
     'verse_moderation_actions','verse_audit_events'
   ])
 ORDER BY c.relname;

SELECT table_name, grantee, privilege_type
  FROM information_schema.role_table_grants
 WHERE table_schema = 'public'
   AND table_name = ANY (ARRAY[
     'verse_resources','verse_resource_links','verse_moderation_reports',
     'verse_moderation_actions','verse_audit_events'
   ])
 ORDER BY table_name, grantee, privilege_type;

SELECT schemaname, tablename, policyname
  FROM pg_policies
 WHERE schemaname = 'public'
   AND tablename = ANY (ARRAY[
     'verse_resources','verse_resource_links','verse_moderation_reports',
     'verse_moderation_actions','verse_audit_events'
   ])
 ORDER BY tablename, policyname;

SELECT rolname, rolbypassrls
  FROM pg_roles
 WHERE rolname IN ('anon','authenticated','service_role')
 ORDER BY rolname;

ROLLBACK;
~~~

Require the reconfirmed vulnerable pre-state and service_role BYPASSRLS. Also rerun the sanitized hierarchy queries from the recon evidence and require zero Resource/channel/Verse mismatches, zero duplicate channel placements, and zero room/channel/Verse mismatches. If any mismatch or duplicate exists, stop; do not apply a data repair in this window.

### 24.3 Apply the exact migration first

Application deployment must not precede the database boundary.

From the clean release worktree:

~~~bash
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f backend-logic/scripts/sql/2026-07-18_channel_hub_security_authority_closure.sql
~~~

The SQL contains BEGIN/COMMIT, lock_timeout 5s, statement_timeout 60s, prerequisite assertions, and no row DML. On any error, PostgreSQL rolls back the transaction. Stop and inspect; do not edit SQL in the window and do not weaken grants/RLS.

### 24.4 Post-migration database verification

Immediately rerun the count/digest query from 24.2 and require every count and digest to equal its preflight value.

Then require:

- relrowsecurity = true and relforcerowsecurity = true for all five tables;
- no pg_policies rows for the five tables;
- no PUBLIC, anon, or authenticated table/sequence privileges;
- exact service_role table privileges from section 9 and USAGE-only on the three protected serial sequences;
- service_role rolbypassrls = true;
- function public.enforce_verse_resource_link_authority() exists, SECURITY INVOKER, proconfig contains search_path=pg_catalog, public, and has no direct PUBLIC/anon/authenticated/service_role EXECUTE;
- trigger verse_resource_links_authority_guard is enabled on verse_resource_links;
- partial unique index verse_resource_links_channel_placement_uidx is valid;
- applying-role default ACLs grant none of table/function/sequence privileges to PUBLIC, anon, authenticated, or service_role;
- Config Core grants/policies are byte-for-byte/catalog-equivalent to their preflight snapshot.

Reapply the exact migration once:

~~~bash
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f backend-logic/scripts/sql/2026-07-18_channel_hub_security_authority_closure.sql
~~~

Rerun the same catalog/count/digest matrix. Require no change.

### 24.5 Bounded PostgREST negatives

Use the project anon key and a purpose-created authenticated synthetic user JWT. Never print either. Only request zero rows; perform no direct table writes.

~~~bash
for table in verse_resources verse_resource_links verse_moderation_reports verse_moderation_actions verse_audit_events
do
  anon_code=$(curl -sS -o /dev/null -w '%{http_code}' \
    "$SUPABASE_URL/rest/v1/$table?select=id&limit=0" \
    -H "apikey: $SUPABASE_ANON_KEY" \
    -H "Authorization: Bearer $SUPABASE_ANON_KEY")
  auth_code=$(curl -sS -o /dev/null -w '%{http_code}' \
    "$SUPABASE_URL/rest/v1/$table?select=id&limit=0" \
    -H "apikey: $SUPABASE_ANON_KEY" \
    -H "Authorization: Bearer $CHANNEL_HUB_CERT_USER_JWT")
  printf '%s anon=%s authenticated=%s\n' "$table" "$anon_code" "$auth_code"
done
~~~

Require non-2xx permission denials for every table/role. If schema-cache state is stale, wait for the migration’s NOTIFY pgrst reload and retry the read-only request. A 2xx is a P0 and blocks deployment.

### 24.6 Publish and deploy the exact application SHA

Only after 24.3–24.5 pass:

~~~bash
git push origin eff5ff2699d8b3672152c5fb12f1a90d2d8da305:refs/heads/main
git ls-remote origin refs/heads/main
~~~

Require hosted main exactly eff5ff2699d8b3672152c5fb12f1a90d2d8da305. No force push.

Per the established deployment topology, the main push triggers Railway backend and Vercel frontend deployments. Wait for both commit-bound statuses to report success. Do not change any environment or feature flag.

Backend verification:

~~~bash
curl -sS https://api.rorasocial.com/health
~~~

Require deployedSha eff5ff2699d8b3672152c5fb12f1a90d2d8da305, status ok, all preflight flags unchanged, maintenance false, and Supabase/session/Redis/poller/drift healthy.

Frontend verification:

~~~bash
curl -sS https://rorasocial.com/ | grep -o 'assets/index-[A-Za-z0-9_-]*\.js'
~~~

Record the new Vercel deployment ID, commit SHA, successful status, and live asset name. Do not infer frontend identity from local dist output.

### 24.7 Isolated two-Verse application certification

Create two new private/invite-only synthetic Channel Hub Verses through the authenticated application create endpoint. Do not target an existing Verse or reuse recon IDs. Use distinct owner A and owner B test identities plus an invited member A, member B, and moderator fixture. Record only synthetic IDs and sanitized assertions.

For Verse A and Verse B:

1. Confirm template aesthetic_club, active recipe channel_hub, distinct recipe instance, active public/private rooms, and member/mod/owner policy channels.
2. Same-instance positives: owner, active member in member-open channel, moderator in mod-open channel, owner announcement, valid private-room member, valid sender subaccount.
3. Call GET /verses/chat/messages, POST /verses/chat/send, POST /verses/chat/presence/heartbeat, GET /verses/chat/summary, and GET /verses/chat/active with explicit synthetic room/channel coordinates. Require correct same-instance behavior.
4. Swap Verse A path/context with every Verse B room, channel, message/reply, and sender subaccount ID. Require 403/404 typed denial and zero content/body leakage.
5. Prove inactive member, nonmember, private-room outsider, missing/unknown role, member under mod/owner policy, mod under owner policy, room/channel mismatch, and room-only/channel-message mismatch deny.
6. POST /verses/:id/channels/:channelId/read twice; require one idempotent scoped marker and no foreign marker.
7. Create/list/delete a pin using /verses/:id/channels/:channelId/pins and /verses/:id/pins/:pinId; require foreign owner/member negatives and exactly one deletion audit.
8. Create a synthetic Resource through /verses/:id/resources, attach it through /verses/:id/resources/:resourceId/links with channel scope, list it through /verses/:id/channels/:channelId/resources, and detach it. Require foreign/unknown/archived channel negatives and unchanged signed/private access.
9. Exercise a synthetic moderation report/action and Verse audit event through existing backend APIs. Require legitimate service behavior and continued direct-table denial.
10. Verify owner self, member self, member viewing another, public/nonmember narrow projection, private-field omission, and unknown-recipe fail-closed behavior.
11. Create/review an access request. Denied/cancelled remains scoped. Attempt approved and require HTTP 409 ACCESS_APPROVAL_UNSUPPORTED with unchanged request status and no grant.
12. Repeat selected operations to prove retry/idempotency; watch that no marker/content appears in the other synthetic Verse.

Do not use the older scripts/probes/channelHubE2EProof.mjs default production IDs; its default targets are existing Verses and therefore violate this brief’s isolation requirement. If automation is desired, first update/review it to require newly created synthetic IDs and to redact row content.

### 24.8 Monitoring and cleanup

During and after certification:

- Monitor Railway 4xx/5xx and CHAT_AUTHORITY_UNAVAILABLE/CHAT_TARGET_UNAVAILABLE rates without logging message content.
- Monitor Supabase permission errors, PostgREST schema reload, audit insert health, Resource placement constraint errors, and database locks.
- Recheck /health deployedSha, flags, poller, and drift.
- Recheck the five-table catalog matrix and aggregate counts/digests.
- Archive/remove only the two synthetic Verses and their tagged fixtures through the approved application lifecycle. Confirm zero synthetic residue by synthetic IDs. Do not delete or alter existing Verse data.

Produce the separate final closure report required by Gate K with deployed SHA, Railway/Vercel identities, migration apply evidence, exact ACL/RLS inventory, bounded live certification, before/after aggregates, flags, cleanup evidence, and no-private-data statement.

### 24.9 Rollback and forward-fix posture

Database security is forward-only:

- Do not disable/relax RLS.
- Do not restore PUBLIC/anon/authenticated grants.
- Do not remove the Resource authority trigger/index to restore availability.
- Do not change flags as a substitute.

The secured schema is compatible with the pre-change backend because legitimate access was already service-role mediated. If the application deployment fails, roll the application back to ce2769993d0e894dc91c95d76ef01ddcb522e583 while retaining the migration. In an approved clean rollback worktree:

~~~bash
git revert --no-edit eff5ff2699d8b3672152c5fb12f1a90d2d8da305
git revert --no-edit d3991ec3baed69a17593bc336696731ea4fa0357
git revert --no-edit 30e6433c1e4b683d9ed79ff0d71ddde119b2d43b
~~~

Review and test the resulting rollback commit, then publish it only with owner/captain authorization. Railway/Vercel redeploy that rollback commit; verify /health and Vercel identity.

If a legitimate backend operation lacks a service privilege, keep release blocked and forward-fix only the exact missing service_role operation after source proof and ephemeral PostgreSQL regression. Never “temporarily” grant a client role. If the migration itself fails, its transaction rolls back; leave the old application deployed and treat live CH-P0-03 as an active release blocker.

## 25. Working-tree and commit state

### Local commit ledger

| Commit | Scope | Files / diff |
|---|---|---|
| 30e6433c1e4b683d9ed79ff0d71ddde119b2d43b | fix(channel-hub): bind chat and account authority | 13 files; 2,384 insertions, 611 deletions |
| d3991ec3baed69a17593bc336696731ea4fa0357 | fix(resources): bind channel placements to verse | 5 files; 229 insertions, 21 deletions |
| eff5ff2699d8b3672152c5fb12f1a90d2d8da305 | security(db): close channel hub table exposure | 2 files; 1,274 insertions |

The three commits form a linear series on local main from baseline ce2769993d0e894dc91c95d76ef01ddcb522e583. They were created with explicit path staging and cached diff/whitespace review. Nothing was pushed.

This report is intentionally left uncommitted so it can contain the exact immutable implementation ledger without a circular self-SHA. Final expected working-tree state is the six preserved pre-existing documentation/recon entries from section 4 plus this untracked report. There are no uncommitted implementation, test, frontend, or migration changes.

## 26. Exit ledger

| Gate/finding | Status | Evidence / stop posture |
|---|---|---|
| Gate A baseline/threat/reproducer | PASS | Baseline, safe aggregate production truth, target graph, source inventory, preserved dirty work, two-Verse fixtures. |
| Gate B chat target/actor | PASS | Shared resolver; 14/14 pure, 75/75 handlers/account/moderation, sibling review. |
| Gate C D-005 | PASS | Read-marker policy/membership and pin+Verse hierarchy scoped; focused negatives/positives. |
| Gate D PostgreSQL closure | PASS PREPRODUCTION | Exact migration plus 5/5 PostgreSQL proof and 47 direct denials. Live apply remains Gate K. |
| Gate E profile identity | PASS | Sanctioned provider/manifest recipe identity, narrow unknown behavior, scoped update, 24/24 serialization. |
| Gate F Resource scope | PASS | Service+model+trigger authority; 188 Resource core/cleanup/E2E assertions plus moderation/private suites. |
| Gate G access request | PASS SECURITY / PRODUCT DISABLED | Scoping closed; approval honestly unsupported. Product grant decision remains. |
| Gate H test architecture | PASS | Pure/service/handler, direct-role PostgreSQL, application contracts, broad regressions/build. |
| Gate I adversarial review | PASS | All twelve review families completed; no unresolved P0 bypass. |
| Gate J preproduction checkpoint | COMPLETE THROUGH REQUIRED STOP | Three bounded commits, checksum/inventory/proofs/report/runbook recorded. Captain review and owner production approval are absent, so execution stops. |
| Gate K production apply | NOT RUN | Explicitly unauthorized. |

P0 ledger:

- CH-P0-01: **closed in source and tests; not yet deployed**.
- CH-P0-02: **closed in source and tests; not yet deployed**.
- CH-P0-03: **closed in migration and PostgreSQL proof; live production apply pending**.

P1/security ledger:

- D-005-A: fixed.
- D-005-B: fixed.
- CH-ID-01: fixed.
- CH-RES-01: fixed.
- CH-ACC-01 scoping/honesty: fixed; approval functionality intentionally disabled pending product semantics.

No production/private-data violation occurred. No known P0 remains in the reviewed artifact. Every unapplied P0 remains release-blocking in production.

## 27. Recommended verdict

**YELLOW — security implementation/proof complete; production release blocked.**

- The implementation and migration are ready for implementation-captain review.
- Canonical visual implementation may begin after that review if it preserves these backend contracts and keeps access approval disabled.
- Do not publish, migrate, deploy, or change flags until the owner explicitly authorizes Gate K.
- Do not declare production closure until the exact SQL is applied before the exact application SHA, both Railway and Vercel identities are verified, the bounded two-synthetic-Verse matrix passes, counts/hashes remain unchanged, and the final closure report is produced.

Advance this preproduction verdict to GREEN when:

1. the owner either defines grant semantics or explicitly accepts access approval as disabled;
2. the stale aggregate confidence-runner migration paths are corrected or formally retired;
3. implementation-captain review approves the three commits and migration inventory; and
4. if production closure is requested, Gate K completes green with no flag/private-data violation.

Execution stops here as required.
