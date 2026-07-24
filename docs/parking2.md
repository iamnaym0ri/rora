# Variant Layer Phase 4A-S — Channel Hub Security and Authority Closure Brief

**doc_key:** variant_layer_phase_04a_channel_hub_security_authority_closure  
**Date:** 2026-07-18  
**Executor:** Codex GPT-5.6 Sol  
**Reasoning:** max  
**Mode:** narrow defensive authorization, data-boundary, and database-privilege correction  
**Binding evidence:** Phase 4A Channel Hub total recon packet and evidence appendices  
**Goal:** close every P0 and security-relevant P1 discovered by the Channel Hub recon without redesigning Channel Hub, widening permissions, changing recipe identity, or beginning the visual implementation  
**Production posture:** local/ephemeral/staging implementation and proof authorized; production mutation/deployment requires a separate explicit owner/captain approval after the pre-production report is reviewed  
**Expected verdict:** GREEN/YELLOW/RED for Channel Hub security/authority readiness to begin canonical redesign implementation  

---

## 0. Mission

Repair and prove the Channel Hub's instance isolation, membership/policy enforcement, Resource/moderation/audit database exposure, and the bounded security-relevant P1 findings discovered by the total recon.

The result must establish:

1. Every room, channel, message, read marker, pin, Resource placement, access request, profile projection, and sender identity used by a Channel Hub request is bound to the same authoritative Verse instance.
2. Missing, inactive, foreign, or unprovable membership fails closed.
3. Read/write policy is evaluated only after authoritative target resolution and actor resolution.
4. No request can combine valid coordinates from different Verses.
5. Direct anon/authenticated access to protected Resource/moderation/audit tables is denied at PostgreSQL/PostgREST level.
6. Legitimate owner/member/moderator/backend behavior remains intact.
7. Existing canonical, pinned-legacy, and predefined lanes remain isolated and behaviorally correct.
8. Every accepted finding has a focused reproducer or strongest safe proof, minimal correction, negative regression coverage, and final verification evidence.

Do not redesign the UI. Do not implement the future relationship/capability system. Do not hide unsafe actions as a substitute for backend enforcement.

---

## 1. Required reading and authority

Read in order:

1. docs/reports/self-verse-variant-layer/phase-04a-channel-hub-total-recon-packet.md
2. Every recon evidence appendix, especially:
   - production schema/aggregate probe;
   - source inventory;
   - data dictionary;
   - control-interaction matrix;
   - state/role/breakpoint matrix;
   - verification ledger;
   - search ledger.
3. docs/variant-layer-docs/variantContext.md
4. docs/blueprint.md — Part 0; §§5–7, 9–13, 20, 22–23; Phase 4A
5. docs/variant-layer/DECISIONS.md
6. Final Phase 3 closure, correction, and post-deployment confirmation reports
7. Current Channel Hub backend routes/services/models/schemas/tests
8. Current Resource Core, moderation, audit, membership/subaccount, and database migration sources

Authority order:

1. this brief;
2. governing decisions;
3. blueprint;
4. verified current source/database/runtime truth;
5. historical prose.

If product policy remains ambiguous, choose the narrowest fail-closed behavior and report the blocked decision. Do not widen access by inference.

---

## 2. Findings in scope

### 2.1 P0 — CH-P0-01: cross-instance chat read boundary

Current explicit room/channel chat reads:

- accept caller-supplied room/channel coordinates;
- prove at most that channel belongs to supplied room;
- do not bind the room/channel to the request Verse;
- may evaluate policy using the target channel's Verse;
- may treat missing membership as member.

Impact: horizontal authorization/BOLA exposure across Verse instances, including private or policy-restricted content when IDs become known.

### 2.2 P0 — CH-P0-02: cross-instance chat write boundary

Current send path can validate a sender subaccount against one Verse while targeting room/channel IDs from another Verse. Missing membership on the target side can default to member before policy evaluation.

Impact: cross-instance content injection, identity misattribution, policy bypass, and audit/integrity corruption.

### 2.3 P0 — CH-P0-03: direct table exposure

The recon found RLS disabled while anon/authenticated retain direct privileges on:

- verse_resources;
- verse_resource_links;
- verse_moderation_reports;
- verse_moderation_actions;
- verse_audit_events.

Impact: the application service boundary may be bypassable through direct public-schema/PostgREST access.

### 2.4 P1 — D-005-A: mark-channel-read authorization

Current read-marker path binds channel to Verse but does not prove active membership, private-room membership, or channel read policy before upsert.

### 2.5 P1 — D-005-B: pin deletion scope

Current delete-pin path proves ownership of the path Verse but deletes by global pin ID without binding the pin/channel to that Verse.

### 2.6 P1 — CH-ID-01: profile/subaccount projection identity

Current live instances use the shared template aesthetic_club while profile projection branches compare template/verse type to channel_hub, so intended Channel Hub field policy may not run.

### 2.7 P1 — CH-RES-01: Resource channel-scope binding

Channel Resource placement validates a nonempty scope ID and Resource Verse, but does not authoritatively prove that the target channel exists and belongs to the same Verse.

### 2.8 P1 — CH-ACC-01: access-request target scoping

Access request creation/resolution may not bind channel/request robustly to the path Verse. Approval changes status but does not necessarily grant access.

Required security closure:

- fix target/request scoping;
- do not invent grant semantics;
- if safe grant semantics are not already established, return an honest typed unsupported/unavailable result or keep the action unavailable;
- record the owner/product decision still required.

---

## 3. Explicit non-goals

- No canonical visual redesign.
- No CSS/layout/component restyling.
- No alternative layouts or Layout Profile work.
- No Runtime Model extraction or action-registry migration.
- No full relationship-contract/participation implementation.
- No new role taxonomy or capability resolver.
- No Command Panel v2.
- No notification system.
- No general Resource Core redesign.
- No message reactions, editing, deletion, slow mode, mute, or unrelated content features.
- No opportunistic cleanup.
- No production exploit attempt.
- No production data repair unless a separate finding proves corrupted data and the owner explicitly authorizes it.
- No deployment or production migration before the review gate.

---

## 4. Execution doctrine

Use a finding-family workflow:

1. Validate the finding from source and the safest available local/ephemeral reproducer.
2. State the intended invariant.
3. Identify all sibling/bypass paths.
4. Propose the smallest coherent correction.
5. Add focused positive and negative tests.
6. Apply the correction.
7. Rerun the original reproducer.
8. Test nearby bypasses and legitimate behavior.
9. Review the diff for permission widening, legacy regression, and unrelated changes.
10. Commit only after the family is green.

Treat CH-P0-01 and CH-P0-02 as one shared identity/authorization boundary family because they likely require the same authoritative target resolver and fail-closed actor policy. Keep CH-P0-03 as a separate database-security family.

Do not process unrelated findings in parallel if they modify the same service/model/migration harness.

---

## 5. Gate A — Baseline, threat model, and safe reproducer plan

Before editing:

1. Record branch, HEAD, worktree status, runtime versions, and current production deployed SHA/flags read-only.
2. Preserve unrelated user changes.
3. Reconfirm each finding against current source.
4. Build a target graph:
   - request Verse;
   - room;
   - channel;
   - message/read/pin/Resource/request;
   - sender subaccount;
   - actor user;
   - active Verse membership;
   - private-room membership;
   - channel read/write policy.
5. Inventory every caller-supplied coordinate accepted by:
   - /verses/chat/*;
   - room/channel/message/read/pin routes;
   - Resource channel-scope routes;
   - access-request routes;
   - profile/subaccount serialization.
6. Identify all model functions that can bypass service-level authorization.
7. Create a local/ephemeral fixture with at least:
   - Verse A and Verse B;
   - owner A/owner B;
   - member A/member B;
   - nonmember;
   - public and private rooms;
   - member/mod/owner read/write policies;
   - sender subaccounts for both Verses;
   - messages, read markers, pins, Resources, and access requests.
8. Define safe exploit assertions without touching production.

Stop if the current code no longer matches the recon materially; update the finding map before patching.

---

## 6. Gate B — Authoritative chat target and actor boundary

### 6.1 Required invariant

For every canonical explicit-ID chat request:

request Verse = room Verse = channel Verse = message Verse-by-hierarchy = sender subaccount Verse.

The actor must have:

- active Verse membership unless a separately proven public-preview read lane applies;
- private-room membership when required;
- a real current role derived from the target Verse;
- channel read or write policy permission;
- sender subaccount owned by the actor and bound to the target Verse for writes.

Missing evidence fails closed.

### 6.2 Resolver design

Create or consolidate one authoritative resolver/service boundary that:

1. normalizes numeric/string identifiers safely;
2. loads room and channel through relational ownership;
3. verifies channel.room_id = room.id;
4. verifies room.verse_id = request verse_id;
5. derives target Verse only from authoritative rows, never caller assertion;
6. resolves active membership for actor + target Verse;
7. never defaults missing membership to member;
8. resolves private-room membership;
9. evaluates read/write/posting policy after identity binding;
10. validates sender subaccount belongs to actor + target Verse;
11. returns a typed, content-minimizing denial;
12. exposes no target existence distinction to unauthorized callers where that would leak private structure.

Reuse existing helpers where their contracts are correct. Do not create competing authorization logic.

### 6.3 Apply to every sibling path

Audit and update as necessary:

- explicit room-only reads;
- explicit channel reads;
- message send;
- presence heartbeat/active presence;
- summary endpoints;
- read/unread calculations;
- message lookup/reply/report if caller coordinates can diverge;
- any legacy bridge that reaches the same model methods.

Do not alter predefined/pinned-legacy behavior unless the same vulnerability exists there. If legacy identity lacks numeric live targets, keep it in an explicit isolated lane rather than weakening canonical checks.

### 6.4 Required negative matrix

At minimum prove:

- owner A cannot read/write Verse B with Verse A request path;
- member A cannot read/write Verse B;
- nonmember cannot read/write known public or private target IDs unless an explicitly allowed public-preview read contract exists;
- inactive membership denied;
- private-room nonmember denied;
- channel/room mismatch denied;
- room/Verse mismatch denied;
- sender subaccount/Verse mismatch denied;
- sender subaccount/user mismatch denied;
- missing membership denied;
- unknown role denied;
- member denied by mod/owner policy;
- mod denied by owner policy;
- reply/message target mismatch denied;
- presence cannot be written cross-instance;
- denial leaks no content.

Positive matrix:

- owner target Verse;
- active member in member-open channel;
- moderator in mod-open channel;
- owner announcement;
- valid private-room member;
- valid sender subaccount;
- legitimate predefined/legacy lane.

---

## 7. Gate C — D-005 read-marker and pin scope closure

### 7.1 Mark read

The mark-read service boundary must:

- resolve channel -> room -> Verse authoritatively;
- bind path Verse;
- require active readable Verse membership;
- require private-room access;
- require channel read-policy permission;
- upsert only actor + target channel;
- remain idempotent;
- fail closed on role lookup errors.

Tests:

- owner/member/mod positive where readable;
- inactive/nonmember/private-room outsider negative;
- member denied by mod/owner read policy;
- mismatched Verse/channel;
- missing channel;
- repeated update;
- no row created on denial.

### 7.2 Delete pin

Delete must be scoped by pin + Verse, and preferably channel hierarchy, in one authoritative operation.

Tests:

- same-Verse owner positive;
- explicitly supported manager positive only if current product policy proves it;
- ordinary member negative;
- foreign Verse owner negative;
- mismatched pin/channel/Verse negative;
- repeated delete idempotent/not-found;
- concurrent delete safe;
- audit emitted exactly once only after confirmed delete.

Do not authorize broader manager roles by assuming future Phase 8 capabilities.

---

## 8. Gate D — Resource/moderation/audit PostgreSQL privilege closure

### 8.1 Pre-migration source audit

For each of the five tables:

1. Inventory every frontend direct Supabase access.
2. Inventory backend service/model access.
3. Inventory RPCs/triggers/functions.
4. Determine whether any legitimate client flow currently depends on direct anon/authenticated table access.
5. Determine required service-role SELECT/INSERT/UPDATE/DELETE.
6. Inspect ownership, grants, default privileges, RLS policies, indexes, triggers, and foreign keys.

If a legitimate direct client path exists, route it through the established backend service boundary or define a narrowly proven RLS policy. Never preserve broad grants merely for compatibility.

### 8.2 Migration requirements

Create one forward-only SQL migration with:

- BEGIN/COMMIT;
- SET LOCAL lock_timeout;
- SET LOCAL statement_timeout;
- explicit ALTER TABLE ENABLE ROW LEVEL SECURITY;
- FORCE ROW LEVEL SECURITY where consistent with repository posture and owner/function behavior;
- REVOKE ALL or the exact unsafe privileges from PUBLIC, anon, and authenticated;
- exact service_role grants only as required;
- explicit policy posture;
- append-only/audit protections preserved or strengthened;
- default-privilege hardening so later table/function creation cannot silently reopen the surface;
- idempotency;
- comments explaining security intent;
- no DML against production rows.

Do not accidentally revoke backend function-owner access or break SECURITY DEFINER functions. Pin search_path on any new/evolved functions.

### 8.3 Real PostgreSQL proof

Using the final migration chain in ephemeral PostgreSQL, prove:

- anon cannot SELECT/INSERT/UPDATE/DELETE protected rows;
- authenticated cannot SELECT/INSERT/UPDATE/DELETE protected rows;
- PUBLIC has no unsafe table privileges;
- service_role can perform only the operations required by current backend paths;
- owner/function execution remains correct;
- RLS is enabled/forced as intended;
- no broad policy exposes private rows;
- default grants cannot reopen the tables;
- repeat migration is idempotent;
- clean install and upgrade-from-current both succeed;
- table counts/data hashes remain unchanged by the migration;
- moderation/report/audit/Resource backend positives pass;
- private Resource signed access remains unchanged;
- no Config Core privilege regression.

### 8.4 PostgREST/direct-client proof

In local/staging or another non-production safe environment, use anon and authenticated clients to prove direct table access is denied. Do not test the live production exposure adversarially before the migration is approved and applied.

After an approved production apply, run only bounded negative probes that do not read/write row content, then verify legitimate application paths.

---

## 9. Gate E — Profile/subaccount identity projection

### 9.1 Invariant

Channel Hub profile/public-field policy must be selected from authoritative active recipe identity, not the shared template key aesthetic_club or an unreachable verseType comparison.

### 9.2 Required correction

- resolve recipe identity from verse_recipe_instances/current compiled manifest through the sanctioned provider;
- preserve predefined/legacy profile behavior;
- apply Channel Hub account/public-field policy consistently on entry, member list, profile view, and serialization;
- never expose fields merely because policy resolution failed;
- fail closed or use the narrow base projection on unknown identity;
- avoid creating a second recipe-identity resolver.

### 9.3 Tests

- real live-coordinate shape: template aesthetic_club + active recipe channel_hub;
- owner self-view;
- member self-view;
- member viewing another member;
- nonmember/public preview;
- private fields omitted;
- allowed fields included;
- unknown recipe fails narrow;
- predefined/legacy behavior preserved;
- account serialization/patch contract suites remain green.

---

## 10. Gate F — Resource channel-scope binding

### 10.1 Invariant

A Resource owned by Verse A may be placed at channel scope only when the target channel exists in Verse A and the actor has the current Resource-management capability recognized by existing backend policy.

### 10.2 Correction

- replace nonempty text scope validation with authoritative channel resolution;
- bind channel -> room -> Verse;
- reject foreign/missing/archived targets;
- preserve Verse-wide placement;
- preserve Resource ownership and signed/private visibility;
- prevent direct model calls from bypassing the service check where feasible;
- no cross-Verse Resource Core expansion.

### 10.3 Tests

- valid owner/manager same-Verse attach/detach;
- member without manage permission denied;
- foreign channel denied;
- unknown channel denied;
- archived channel denied or handled by explicit current policy;
- Resource/Verse mismatch denied;
- duplicate placement idempotent;
- channel archive cleanup remains bounded;
- signed private Resource access unchanged;
- direct table/RLS negatives.

---

## 11. Gate G — Access-request scoping and honest semantics

### 11.1 Mandatory security repair

- bind request path Verse, target room/channel, request row, requester membership/subaccount, and resolver actor to one Verse;
- reject foreign request IDs;
- reject foreign channel IDs;
- prevent duplicate open requests using current uniqueness;
- expose no target content on denial;
- ensure owner/mod review reads only scoped requests.

### 11.2 Product-semantic boundary

Do not assume that setting status=approved grants access.

Choose one:

1. If existing authoritative product docs/schema/tests prove the intended grant row/capability:
   - implement the grant atomically with approval;
   - test access before/after;
   - audit exactly once.
2. If not proven:
   - keep request creation/review data safe;
   - make approve unavailable/unsupported with an honest typed reason;
   - remove misleading success semantics from backend/controller contract if necessary;
   - record the owner decision required for later implementation.

Never return success for an approval that does not change access.

---

## 12. Gate H — Security test architecture

Create focused suites rather than only source-text assertions.

### 12.1 Offline/service contracts

Cover:

- resolver call order;
- fail-closed defaults;
- typed errors;
- no handler reaches a model write before authorization;
- legacy/canonical branch separation;
- profile identity projection;
- access unsupported behavior where applicable.

### 12.2 Ephemeral PostgreSQL proof

Model the real production schema and final migration chain. Include:

- two Verses;
- cross-instance ID permutations;
- membership/room/policy matrix;
- Resource scope;
- pin/read marker;
- access request;
- five-table grant/RLS matrix;
- legitimate backend positives;
- rollback/no-partial-write assertions.

### 12.3 Application/API proof

In non-production:

- authenticated cross-instance requests denied;
- same-instance positives succeed;
- anon/auth direct table operations denied;
- CSRF/session/auth middleware remains enforced;
- errors do not leak target existence/content;
- retries are safe.

### 12.4 Required regression suites

Run all existing:

- Channel Hub runtime/serialization/policy/design/variant/account/moderation suites;
- Resource Core contracts;
- Command provider contracts;
- Config Core/Phase 2 privilege proofs;
- Phase 3 provider/writer/invalidation/security proofs;
- compiler/catalog consistency;
- backend syntax;
- targeted frontend lint/build where relevant.

Record exact commands and counts.

---

## 13. Gate I — Bypass and adversarial review

After implementation, perform a fresh read-only adversarial review:

1. Search for every route/model call that still accepts room/channel/message/pin/Resource/request IDs without Verse binding.
2. Search for every role helper that defaults missing identity to member/guest/allowed.
3. Search for service-role model methods callable without a service guard.
4. Search for direct frontend Supabase access to protected tables.
5. Enumerate identifier swaps across two Verses.
6. Check archived/deleted/inactive targets.
7. Check mixed numeric/string/UUID coercion.
8. Check error-message information leakage.
9. Check race windows and TOCTOU between authorization and mutation.
10. Check policies/grants/default privileges after migration reapply.
11. Review the complete diff for access widening.
12. Confirm no UI hiding is counted as a security control.

Every remaining bypass must be fixed or explicitly block GREEN.

---

## 14. Gate J — Pre-production review checkpoint

Before any production mutation:

1. Commit the bounded source/test/migration changes.
2. Produce a pre-production report.
3. Record migration checksums.
4. Record exact final function/table/grant/RLS inventory.
5. Record clean-install, upgrade, repeat-idempotency, and zero-data-change proofs.
6. Record all test results.
7. Record working-tree status.
8. Obtain implementation-captain review.
9. Obtain explicit owner approval to apply/deploy.

Stop here if approval is absent.

---

## 15. Optional Gate K — Production apply and bounded certification

Execute only after explicit approval.

Sequence:

1. Confirm deployed SHA and maintenance/rollout posture.
2. Record aggregate counts and grants read-only.
3. Apply the exact reviewed migration with timeouts.
4. Verify counts/hashes unchanged.
5. Verify RLS/grants/default privileges.
6. Deploy the exact reviewed backend SHA.
7. Verify /health deployedSha and flags.
8. Run bounded non-mutating negative direct-access checks.
9. Use one isolated private test Verse for legitimate read/write/member/mod/owner flows.
10. Prove cross-instance attempts fail without touching protected existing Verses.
11. Verify Resource/moderation/audit legitimate flows.
12. Verify profile field projection with sanitized assertions.
13. Verify no new drift/alerts.
14. Archive/remove test data through the approved lifecycle.
15. Produce final closure report.

Do not probe private production content or reuse known vulnerable coordinates from real Verses.

---

## 16. Files and architecture likely in scope

Discover exact current paths before editing. Expected areas:

- backend-logic/verseArch/verseService.js
- backend-logic/verseArch/verseModel.js
- backend runtime-context/controller/routes
- membership/subaccount/account policy and serialization
- Resource controller/service/model/permissions
- moderation/report/audit service/model/routes
- Channel Hub and Resource schemas
- backend-logic/scripts/sql/
- ephemeral PostgreSQL support harness
- Channel Hub policy/runtime/account/moderation/Resource tests
- Phase 2/3 privilege/security proofs
- route-capability registry only if a route's declaration is incorrect

Do not touch frontend presentation except where an unsafe/misleading access-approval success response must be made honest. Prefer backend typed errors and defer visual treatment to the active Claude Design work.

---

## 17. Required error semantics

Use existing typed-error conventions.

Requirements:

- unauthorized foreign/missing targets do not disclose sensitive existence;
- invalid target hierarchy is not silently corrected;
- missing membership never becomes member;
- unsupported access approval says unsupported/unavailable, not approved;
- database permission denial is expected and testable;
- application errors contain no private content, tokens, or raw SQL;
- legitimate stale/not-found distinctions remain only where safe.

Document any new error code and every consumer.

---

## 18. Production data and privacy

- No production row contents in logs/reports.
- Aggregate counts and catalog metadata only before approval.
- No live exploit reproduction.
- No temporary weakening of RLS/grants.
- No service-role key or session token output.
- No direct table write tests in production.
- No migration that rewrites Resource, moderation, audit, chat, membership, or config data.
- If historical unauthorized access cannot be ruled out, record an incident-review recommendation; do not claim compromise without evidence.

---

## 19. Commit discipline

Recommended bounded commits:

1. chat target/actor boundary + tests;
2. D-005 read/pin scope + tests;
3. database privilege/RLS migration + PG proof;
4. profile identity + Resource scope + tests;
5. access-request scope/honesty + tests;
6. combined adversarial matrix and documentation.

Keep each commit reviewable. Do not mix formatting or unrelated refactors.

---

## 20. Required reports

### 20.1 Pre-production report

Write:

docs/reports/self-verse-variant-layer/phase-04a-channel-hub-security-authority-preproduction-report.md

Required sections:

1. Executive verdict
2. Scope and non-actions
3. Context consumed
4. Baseline and worktree
5. Threat model
6. Finding-by-finding root cause
7. Chat boundary design
8. D-005 closure
9. PostgreSQL RLS/grant closure
10. Profile identity closure
11. Resource scope closure
12. Access-request disposition
13. Files/migrations changed
14. Error semantics
15. Offline/service tests
16. Ephemeral PostgreSQL tests
17. Application/API tests
18. Full regressions
19. Bypass review
20. Migration checksums
21. Clean install/upgrade/idempotency
22. Zero-data-change proof
23. Remaining risks/decisions
24. Production apply plan
25. Working-tree/commit state
26. Exit ledger
27. Recommended verdict

### 20.2 Final report, only if production authorized

Write:

docs/reports/self-verse-variant-layer/phase-04a-channel-hub-security-authority-closure-report.md

Add deployed SHA, migration apply evidence, production grant/RLS proof, bounded live certification, final counts, exact flags, no-private-data statement, and final GREEN/YELLOW/RED recommendation.

---

## 21. Exit criteria

### GREEN

- CH-P0-01 closed with authoritative Verse/room/channel/membership binding;
- CH-P0-02 closed with sender/target Verse identity binding;
- CH-P0-03 closed in migration/proof, and in production if final closure is requested;
- missing membership fails closed everywhere in scope;
- all sibling/bypass chat paths audited;
- D-005-A closed;
- D-005-B closed;
- profile/subaccount projection uses authoritative recipe identity;
- Resource channel placement is instance-scoped;
- access-request rows/actions are instance-scoped;
- approval never falsely claims access;
- anon/authenticated direct table access denied;
- legitimate backend owner/member/mod/Resource/moderation flows pass;
- canonical/legacy/predefined isolation preserved;
- clean install, upgrade, repeat-idempotency, and zero-data-change pass;
- focused and full regressions pass;
- no unresolved P0/P1 authorization finding remains in scope;
- no production/private-data violation occurred.

### YELLOW

All P0s are closed, but a named P1 or product-semantic access-request decision remains. State exactly whether canonical visual implementation may begin and which functionality must remain disabled.

### RED

Any P0 remains, the migration weakens another boundary, legitimate isolation cannot be proven, production was probed/mutated outside authorization, private data leaked, or tests cannot establish the intended invariants.

---

## 22. Stop conditions

Stop and report before continuing if:

- a fix requires widening access;
- a current direct-client flow depends on unsafe table grants and no safe backend path exists;
- recipe identity is ambiguous enough to alter live instance behavior;
- access approval requires an unmade product decision;
- the same service method serves canonical and legacy lanes in a way that cannot be separated safely;
- a migration would rewrite data;
- a test needs real private production content;
- unrelated worktree changes overlap the same code;
- an unexpected P0 is found;
- the production apply gate lacks explicit approval.

---

## 23. Final executor instruction

Plan before editing. Treat this as an authorization-system correction, not a collection of conditionals.

Bind every target to one Verse, derive every actor from authoritative membership, fail closed, seal direct database exposure, preserve legitimate behavior, test cross-instance permutations, and review every bypass.

Use the smallest coherent patches that make the invariant obvious. Run the complete proof matrix. Produce the pre-production report and stop for review unless production application has been explicitly authorized after that report.