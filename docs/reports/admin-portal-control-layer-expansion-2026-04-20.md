# Rora Admin Portal Control-Layer Expansion Audit

Date: 2026-04-20

## Purpose

Evaluate the current admin portal as a control layer for Rora, identify where it is already strong, identify where it still depends on raw code/scripts/manual inspection, and define a concrete expansion plan for another agent to implement.

This report is written against the current repo state, not older portal docs. Some earlier reports in the repo are now partially stale, so this document should be treated as the latest baseline.

## Scope reviewed

Primary portal/backend files:
- `backend-logic/routes.js`
- `backend-logic/server.js`
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/privilege/privilegePolicyGate.js`
- `backend-logic/moderationArch/privilege/privilegeAuthService.js`
- `backend-logic/moderationArch/privilege/privilegeManagementService.js`
- `backend-logic/moderationArch/privilege/privilegeSessionMiddleware.js`
- `backend-logic/moderationArch/privilege/emergencyService.js`
- `backend-logic/moderationArch/moderationController.js`
- `backend-logic/moderationArch/moderation/asyncMediaReview.js`
- `backend-logic/moderationArch/bugReport/bugReportService.js`
- `backend-logic/moderationArch/feedback/feedbackService.js`
- `backend-logic/roraArch/contracts/systemSettings.js`
- `backend-logic/roraArch/services/adminOpsService.js`
- `rora-admin-portal/src/App.jsx`
- `rora-admin-portal/src/components/PortalShell.jsx`
- `rora-admin-portal/src/screens/*`
- `rora-admin-portal/tests/visual/*`

Operational script inventory reviewed:
- `backend-logic/moderationArch/scripts/backfillModerationState.js`
- `backend-logic/scripts/computeDailyStats.js`
- `backend-logic/scripts/reapStaleEmbedJobs.js`
- `backend-logic/scripts/cleanupActivityRetention.js`
- `backend-logic/scripts/cleanupInboxRetention.js`
- `backend-logic/scripts/cleanupAuthOnboarding.js`
- `backend-logic/scripts/backfillSeedAssetPromotions.js`
- `backend-logic/scripts/backfillVerseVisuals.js`
- `backend-logic/scripts/bumpVerseVisualCache.js`
- `backend-logic/scripts/licensedAssetFetcher.js`
- `backend-logic/scripts/reque_embed_jobs.js`
- `backend-logic/scripts/purgeVerseSubaccounts.js`
- `backend-logic/scripts/phase8LaunchGate.mjs`
- `backend-logic/scripts/phase85TargetedRetest.mjs`

## Executive summary

The portal is no longer a thin moderation UI. It already covers:
- moderation queue and content actions
- user restriction/ban/suspension/erasure
- privileged account lifecycle
- policy versioning and emergency controls
- bug reports, feedback, appeals, transparency, audit
- username reservation and backer fulfillment workflows
- a small set of runtime system settings

That is a strong base.

What it is not yet is a full control plane for Rora. The current portal is strongest in moderation and fulfillment, but still weak in:
- platform observability
- Verse/Main operational visibility
- background job control and health
- security self-management for privileged accounts
- user-support depth for mods/admins
- cluster-safe strong-auth guarantees for a high-trust portal

If the goal is to rely on the portal instead of manual code/script work, the next phase should not be “add more random buttons.” It should be:

1. harden the portal into a safer control plane
2. expand root/admin controls around health, jobs, and repair workflows
3. realign tier ownership so mod is truly the user-facing moderation authority
4. expose curated, audited operations instead of raw shell-like power

## Current state by tier

### Mod: current reality

The current portal already gives mods:
- dashboard stats
- review queue access
- single-item and batch moderation actions
- report handling
- user search and user enforcement
- appeal visibility
- own audit view

Mod is already the main content/user moderation tier.

Current mismatch with your intended model:
- mods can review appeals, but appeal actioning is still gated to admin via `action_appeal`
- mods have no internal user case tooling beyond direct enforcement actions
- mods have no structured watchlist / internal notes / communication templates / case-state tooling
- mods do not have a true user-support desk, only enforcement screens

### Admin: current reality

Admins currently get:
- everything mod can do
- deeper audit visibility
- policy threshold access
- mod account management
- bug report triage
- feedback triage
- moderator performance visibility
- transparency reporting
- reservation and backer support workflows
- platform readiness snapshot

This is a hybrid role today: partly moderation-overseer, partly ops/support.

Current mismatch with your intended model:
- several user-facing workflows still sit with admin even though your target model says mod should own user-facing work
- admin has little actual “system operations” control beyond fulfillment and read-only readiness
- admin does not yet have robust tooling for job supervision, incident response support, or system repair operations

### Root: current reality

Root currently gets:
- everything admin and mod can do
- emergency controls
- admin account management
- policy version creation/activation
- runtime system setting changes
- confirmation/reopen blasts
- backer code batch generation
- full audit visibility

Root is the only tier that can change broad platform behavior.

Current mismatch with the desired “true control layer” model:
- root cannot manage many important security controls from the portal
- root cannot see most of the actual operational state of Main/Verse/background workers
- root still depends on scripts for data repair, job recovery, validation, and system maintenance
- some root-only actions are high blast radius but not protected like emergency actions

## What is already strong

These are the parts to preserve, not replace:

- The hidden privileged portal mount is real and isolated in `backend-logic/routes.js`.
- Backend permission enforcement is server-side in `privilegePolicyGate.js`; the frontend is not the security boundary.
- Portal auth requires password + TOTP.
- Session cookies are `HttpOnly` and path-scoped to the portal.
- CSRF protection is in place for privileged routes.
- Audit logging is already pervasive across portal mutations.
- Emergency controls and policy activation already use step-up auth.
- Fulfillment workflows already moved significant script-based work into audited services.
- The portal UI is broad enough that expanding it further is reasonable; this is not a greenfield rebuild.

## Primary findings

### 1. The portal is still not the operational source of truth for platform health

Current portal readiness is narrow:
- `rora-admin-portal/src/screens/ReadinessScreen.jsx` only shows reservation counts, backer code counts, and basic mail/config presence.
- `backend-logic/roraArch/services/adminOpsService.js#getPlatformReadinessSnapshot()` only returns reservation/backer/mail/system-settings data.

Meanwhile the repo has major operational systems outside the portal:
- server `/health` in `backend-logic/server.js`
- in-process background jobs in `backend-logic/server.js`
- Verse embedding jobs and seed embedding jobs
- scheduled cleanup/recovery scripts
- launch/retest scripts

Consequence:
- root/admin cannot use the portal to answer “is the system actually healthy?”
- root/admin cannot see whether Verse pipelines, background jobs, or infra dependencies are degraded
- operators still need shell/code/log access for real diagnosis

### 2. High-blast root actions are not protected consistently enough

Root emergency actions are step-up protected.

But these root actions are not:
- `POST /system-settings/signup-mode`
- `POST /system-settings/waitlist-url`
- `POST /system-settings/backer-claim-mode`
- `POST /system-settings/email-sender-mode`
- `POST /fulfillment/reservations/confirmation-blast/execute`
- `POST /fulfillment/reservations/reopen-blast/execute`
- `POST /fulfillment/backer-codes/generate`

Evidence:
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/privilege/privilegePolicyGate.js` step-up set does not include these actions

These actions change global runtime behavior or trigger bulk external impact. They should not be protected less strictly than emergency controls.

### 3. Strong-auth internals are not cluster-safe enough for a true control plane

Two concrete issues:

- Portal login rate limiting is in-memory in `backend-logic/moderationArch/privilege/privilegeAuthService.js` via `_rateLimitByIp` and `_rateLimitByUser`.
- Step-up tokens are in-memory in `backend-logic/moderationArch/privilege/privilegeRouter.js` via `_stepUpTokens`.

Consequence:
- rate limiting is bypassable or inconsistent across multiple instances
- step-up verification can fail unpredictably when issuance and use hit different instances
- this is not strong enough if the portal becomes the platform’s primary control plane

Rora already has a distributed rate-limit utility in `backend-logic/shared/rateLimit.js`. The privileged auth layer should move onto the same pattern or a DB-backed equivalent.

### 4. Security self-management for privileged accounts is incomplete

Current account tooling is useful, but not sufficient for high-trust ops.

Present:
- create/suspend/reactivate/revoke/reset credentials
- optional IP allowlist at account creation

Missing:
- edit/view IP allowlist after account creation
- mandatory allowlist policy for admin/root
- session inventory per privileged account
- revoke a specific account’s active sessions
- revoke a specific session/device
- login anomaly visibility
- stronger IP/CIDR parsing and IPv6 support

Concrete evidence:
- `set_ip_allowlist` and `revoke_sessions` exist in `privilegePolicyGate.js` but have no route/UI implementation
- IP allowlist parsing in `privilegeAuthService.js` is explicitly “simple exact-match for now” with only exact, `/32`, and `/24` support

### 5. The tier model is partly misaligned with the ownership model you want

Your intended structure:
- mod = entirely user-facing moderation and user stability
- admin = system-level Rora operations
- root = highest-impact platform/architecture control

Current mismatches:
- appeal detail is visible to mods, but decision authority is admin-gated
- feedback is admin-only, even though some feedback categories are user-facing support in nature
- bug reports are admin/root only, which is fine for technical bugs, but mixed user-facing issue intake will overload admin if mods are meant to own user-facing stability
- admins still do a lot of “moderation-adjacent triage” rather than primarily system operations

This is not a permissions bug. It is an operating-model mismatch.

### 6. User support tooling is still shallow for both mods and admins

Current user tooling is mostly:
- search user by username or numeric ID
- inspect moderation history
- restrict / suspend / ban / lift / erase / purge

Evidence:
- `rora-admin-portal/src/screens/UsersScreen.jsx`
- `rora-admin-portal/src/screens/UserDetailScreen.jsx`
- `backend-logic/moderationArch/privilege/privilegeRouter.js` user search only supports username/user ID

Missing high-value support controls:
- search by email
- search by report/appeal/feedback linkage
- internal case notes
- watchlist / priority markers
- “notify user” templates tied to action outcomes
- user session/device termination
- email verification resend / account recovery helpers
- view of related content, related reports, related appeals in one timeline
- support-safe reversible actions short of ban/suspend

If you want the portal to replace manual intervention, user support needs to become a first-class surface.

### 7. Verse/Main observability is mostly absent from the portal

This is the largest operational gap.

The repo clearly has complex Verse/Main machinery:
- embed worker integration in `backend-logic/verseArch/verseService.js`
- seed embedding jobs and promotion pipeline
- verse daily stats job in `backend-logic/scripts/computeDailyStats.js`
- stale embed reaper in `backend-logic/scripts/reapStaleEmbedJobs.js`
- seed fetch / licensed asset / visual cache scripts
- main app health route in `backend-logic/server.js`

None of that is meaningfully surfaced in the portal today.

Missing portal visibility:
- queue depth for `verse_embedding_jobs`
- queue depth for `verse_seed_embedding_jobs`
- stale locked job count
- job error counts
- worker reachability
- last successful worker run / promotion run / cleanup run
- Verse usage growth metrics
- auth/signup/login health metrics
- session-store / Redis / Supabase / storage / mail provider status

### 8. Some current health checks are too shallow to drive operator trust

`backend-logic/server.js` `/health` is not strong enough to simply expose in the portal as-is:
- Redis is marked healthy if `REDIS_URL` exists, not by a real ping
- session store is marked healthy if `req.sessionStore` exists, not by an operational check

So even before portal expansion, the underlying health model needs improvement.

### 9. Root mass operations should expand, but through a command registry, not arbitrary shell power

There are many scriptable operations in the repo that would be useful in the portal:
- moderation backfill
- daily stats recompute
- stale embed reaping
- retention cleanup
- seed promotion backfill
- embed job requeue
- auth onboarding cleanup
- inbox retention cleanup
- cache bump / visual backfill

But the right design is not:
- shell console
- arbitrary script picker
- SQL runner

The right design is:
- an allowlisted command registry
- each command with fixed parameter schema
- preview/dry-run support where possible
- concurrency lock
- audit log
- explicit tier ownership
- explicit blast-radius label
- captured output/result summary

### 10. There are “paper permissions” that signal incomplete control design

Actions currently defined in `privilegePolicyGate.js` with no real control surface found in routes/UI:
- `override_decision`
- `reverse_mod_decision`
- `reverse_admin_decision`
- `configure_portal_path`
- `set_ip_allowlist`
- `revoke_sessions`
- `export_audit`
- `backfill_moderation`
- `view_user_mod_record`
- `view_platform_config`
- `view_admin_root_audit`

These should be handled one of two ways:
- implement them properly
- or remove them from the action map until the capability exists

Leaving them as latent permissions makes the system look more complete than it is.

### 11. The portal is growing into monolith-sized files

Current size signals:
- `backend-logic/moderationArch/privilege/privilegeRouter.js`: 2872 lines
- `backend-logic/roraArch/services/adminOpsService.js`: 1266 lines
- several screens are 500+ lines

This is manageable now, but expansion into an ops control plane will get brittle fast unless the next implementation pass splits by domain.

Recommended domain boundaries:
- `privilege/moderationRouter`
- `privilege/accountsRouter`
- `privilege/systemRouter`
- `privilege/opsRouter`
- `privilege/fulfillmentRouter`
- `privilege/observabilityRouter`

and corresponding service splits on the backend, plus grouped screen modules on the frontend.

### 12. Confidence coverage is not deep enough for a high-trust admin plane

Current portal test coverage is mostly Playwright visual/UI flow tests.

Gaps:
- no real backend integration tests for privileged routes
- no command/ops execution contract tests
- no distributed-auth tests
- no incident/recovery workflow tests
- visual helpers in `rora-admin-portal/tests/visual/helpers.ts` still use an older/stale action set and do not reflect the expanded portal surface

If the portal becomes the primary control layer, this area needs a serious verification upgrade.

## Recommended control expansion by tier

### Mod: make this the true user-facing moderation desk

Recommended additions:
- appeal decisioning for standard cases
- internal case notes on users, reports, and appeals
- user watchlist / “high-risk account” markers
- moderation macros and canned disposition reasons
- reporter-facing notification templates
- user timeline combining reports, bans, restrictions, appeals, and related content
- search by username, user ID, and email
- bulk resolve/escalate on reports and appeals
- reversible “cooldown” style controls where product policy supports them
- queue SLA views: oldest item, assigned-but-stale, pending appeals by age

Keep out of mod:
- runtime platform settings
- background job commands
- infra/system health mutation
- fulfillment imports/blasts/generation

### Admin: shift this toward system operations and bounded support

Recommended additions:
- all mod capabilities plus override paths where policy requires it
- feedback triage split into user-facing vs product/system categories
- bug triage with clearer root escalation and issue-sync workflow
- mod workload balancing / assignment management
- user account recovery toolkit
- session/device termination for end users
- verification / onboarding support actions
- reservation/backer support tools already present, expanded with better search and case notes
- read-only and low-risk maintenance operations
- job status dashboard for background workers and scheduled tasks
- safe repair actions with dry-run:
  - release expired reservations
  - cleanup expired backer reservations
  - rerun bounded maintenance jobs

Keep out of admin:
- platform-wide mode switches
- mass email blasts
- raw credential generation/export
- architecture-level backfills or destructive repair commands

### Root: make this the actual command center

Recommended additions:
- security center
  - privileged session inventory
  - revoke sessions per account / per session
  - IP allowlist editor
  - root/admin allowlist policy enforcement
  - recent login failures / anomaly feed
- incident center
  - emergency state
  - operator paging notes / incident timeline
  - maintenance-mode banners
  - blast-radius confirmation and command locking
- system command registry
  - curated commands only
  - dry-run / preview / execute
  - required reason
  - step-up
  - concurrency lock
  - captured result
- observability center
  - core dependency status
  - Main health
  - Verse health
  - background job health
  - queue depth / stale job / error counts
  - last successful run timestamps
- launch control center
  - rollout modes
  - launch gate checklist
  - verification suite status

## Security requirements for the next implementation pass

These are mandatory if the portal is going to gain more power.

### A. Move privileged auth/rate-limit/step-up state off process-local memory

Replace:
- `_rateLimitByIp`
- `_rateLimitByUser`
- `_stepUpTokens`

With:
- Redis-backed or DB-backed shared state
- TTL-based expiry
- explicit invalidation on use/expiry

### B. Require step-up for all high-blast root actions

At minimum:
- signup mode changes
- waitlist URL changes
- backer claim mode changes
- email sender mode changes
- confirmation blast execute
- reopen blast execute
- backer code generation
- privileged credential reset for admin/root targets
- future job/repair commands

### C. Add a stronger approval model for the most dangerous actions

For root-only broad-impact actions:
- explicit typed acknowledgement
- required reason
- clear blast-radius text
- preview first, execute second
- optional two-person approval for the highest-risk commands

### D. Build a persistent command-run ledger

Create an ops run log table or equivalent with:
- command key
- actor
- tier
- parameters
- dry-run vs live
- started_at / completed_at
- success/failure
- summary payload
- failure payload

This should feed both UI history and audit.

### E. Harden IP allowlists

Current allowlist logic is too simple for long-term use.

Requirements:
- real CIDR parsing
- IPv6 support
- normalized client-IP extraction
- edit/test workflow in UI
- mandatory allowlist on root and probably admin

### F. Keep dangerous power curated, not arbitrary

Do not add:
- shell access
- SQL console
- env secret editing
- migration runner

Root should gain more control through audited, allowlisted operational commands only.

## Execution strategy for the next agent

This section is the implementation strategy, not just the desired end state. The next agent should follow this order and these design rules unless code reality forces a safer adjustment.

### 1. Use a risk-first execution order

Do not start by adding more controls.

Start by increasing trust in the controls that already exist, because every later expansion depends on that foundation. The correct order is:

1. make privileged auth and step-up cluster-safe
2. harden root/admin high-blast actions
3. expose trustworthy observability
4. add missing security/account controls
5. realign the tier model and deepen user-support flows
6. add curated ops commands
7. split architecture and raise test coverage

That order matters because otherwise the portal becomes more powerful faster than it becomes safe.

### 2. Treat the existing portal as the base, not something to replace

Reuse the current patterns:
- `assertCan(...)` as the backend permission boundary
- `system_settings` for runtime toggles
- audit logging on every mutating action
- `InlineConfirmPanel` / `InlineStepUpPanel` style UX for dangerous actions
- service-layer wrapping of existing scripts instead of exposing scripts directly

Do not build a second admin system beside the current one.
Do not bypass the existing privilege architecture.

### 3. Split work into explicit workstreams

The next agent should treat this as 5 parallelizable workstreams with a clear dependency order:

#### Workstream A: privileged security core

Owns:
- distributed login throttling
- distributed step-up storage
- session inventory / revocation
- IP allowlist management
- step-up enforcement policy

This is the blocker workstream. It should be completed first or in lockstep with any root-power expansion.

#### Workstream B: observability and readiness

Owns:
- stronger `/health`
- dependency health services
- Main + Verse + job metrics/readiness endpoints
- observability screens and drill-downs

This can start once Workstream A is scoped, but its mutating controls should wait until A is stable.

#### Workstream C: moderation/support tier realignment

Owns:
- mod appeal authority changes
- user case tooling
- notes/watchlists/timeline/search expansion
- admin support/system role cleanup

This should begin after the security core is stable enough that permission changes are low risk.

#### Workstream D: curated ops command layer

Owns:
- command registry
- run ledger
- command execution service
- dry-run/preview flows
- bounded maintenance and repair actions

This must not begin as “hook scripts into buttons.” It should only start after the security core and readiness surfaces are in place.

#### Workstream E: architectural cleanup + tests

Owns:
- router/service decomposition
- backend integration tests
- command contract tests
- helper/test fixture refresh

This should happen continuously, but the larger refactor should wait until the new domain boundaries are proven by real features.

### 4. Use the following backend architecture pattern

The next agent should not keep growing `privilegeRouter.js` and `adminOpsService.js` as single files.

Recommended backend target structure:
- `backend-logic/moderationArch/privilege/router/index.js`
- `backend-logic/moderationArch/privilege/router/authRouter.js`
- `backend-logic/moderationArch/privilege/router/moderationRouter.js`
- `backend-logic/moderationArch/privilege/router/accountsRouter.js`
- `backend-logic/moderationArch/privilege/router/systemRouter.js`
- `backend-logic/moderationArch/privilege/router/observabilityRouter.js`
- `backend-logic/moderationArch/privilege/router/opsRouter.js`

Recommended service split:
- `privilegedSecurityService`
- `privilegedSessionService`
- `platformReadinessService`
- `platformObservabilityService`
- `reservationOpsService`
- `backerOpsService`
- `maintenanceOpsService`
- `commandRegistryService`

`privilegeRouter.js` can initially become a composition root that mounts these routers so the path contract stays unchanged.

### 5. Use the following frontend architecture pattern

Do not keep extending one screen until it becomes a giant control wall.

Recommended target screens:
- `SecurityScreen` or `AccountSecurityScreen`
- `ObservabilityScreen`
- `JobHealthScreen`
- `OpsCommandsScreen`
- `CasesScreen` or expanded `Users` area for support workflows

Recommended UI rules:
- read-only health first, mutations second
- every dangerous action gets a preview step
- every action with blast radius gets a blast-radius label
- every bulk/system action shows last run and recent history
- every root-only action should visually look more dangerous than ordinary admin actions

### 6. Implement security core changes first and behind compatibility-safe seams

The next agent should handle the auth hardening in this exact order:

#### Step 1: move privileged login throttling to shared state

Implementation shape:
- create a dedicated privileged rate-limit helper using `backend-logic/shared/rateLimit.js` or a DB-backed equivalent
- keep the same external login contract
- preserve account suspension-on-lockout behavior, but drive lockout decisions from shared state

Do not change:
- login payload shape
- session cookie naming/path
- TOTP requirement

#### Step 2: move step-up tokens to shared state

Implementation shape:
- token keyed by session ID
- short TTL
- one-time use
- explicit delete on success or expiry
- multi-instance safe

Safe options:
- Redis
- DB table with TTL + cleanup

Do not leave step-up as process-local memory if the portal is going to control more of the system.

#### Step 3: centralize step-up policy

Today step-up is partly action-map based and partly route-specific.

Target:
- one central function that answers:
  - does this action require step-up?
  - does this action also require typed confirmation?
  - does this action also require reason text?

Then routes use that policy instead of hand-rolling the decision each time.

#### Step 4: add privileged session inventory

Expose:
- active sessions for the current privileged actor
- for root, active sessions for all privileged actors
- revoke one session
- revoke all sessions for an account
- revoke all except current

This should land before adding any new high-impact root controls.

### 7. Build observability as a service model, not by stuffing random counts into readiness

The next agent should create a real observability contract with categories:

- `dependencies`
- `main_app`
- `verse_system`
- `background_jobs`
- `mail`
- `storage`
- `moderation`
- `fulfillment`

Each category should return structured fields like:
- `status`: `healthy | degraded | unhealthy | unknown`
- `checks`: named leaf checks
- `updatedAt`
- optional `stats`
- optional `nextRecommendedAction`

Do not make the UI infer health from raw nullable values.
Do not make the UI encode business logic for status derivation.

The backend should own health classification.

### 8. Implement the ops command layer as a registry, not ad hoc routes

The next agent should define a command registry object, not a set of random POST endpoints.

Each command definition should include:
- stable command key
- label
- description
- tier requirement
- whether step-up is required
- whether dry-run is supported
- whether typed confirmation is required
- parameter schema
- executor function
- concurrency key
- audit action type

Suggested command groups:
- `maintenance.*`
- `verse.*`
- `moderation.*`
- `fulfillment.*`
- `diagnostics.*`

Examples:
- `maintenance.cleanup_activity_retention`
- `verse.reap_stale_embed_jobs`
- `verse.recompute_daily_stats`
- `moderation.backfill_state`
- `fulfillment.release_expired_reservations`

The execution path should be:
1. validate params
2. load command definition
3. enforce tier
4. enforce step-up/confirmation requirements
5. acquire concurrency lock
6. create run-ledger row
7. execute
8. update run-ledger row
9. emit audit event
10. return structured result

### 9. Keep manual script parity, but move logic into services where possible

For every script-backed capability the next agent should ask:

Is this:
- a script that should stay an escape hatch only?
- a script whose core logic should be moved into a service?
- a script whose logic already exists in a service and only needs a command wrapper?

Preferred pattern:
- service owns the real logic
- script calls the service
- portal command calls the same service

Avoid:
- portal route calling shell
- shell script and portal service duplicating business logic forever

### 10. Use a strict mutation policy for readiness and observability

Implement observability screens in this order:

1. read-only visibility
2. recent-history visibility
3. low-risk repair actions
4. high-risk repair actions

Do not ship a repair button until:
- the agent can show what is broken
- the agent can show whether the fix already ran
- the repair action is audited
- the repair action result is visible after execution

### 11. Realign the tier model through capability migration, not mass rewiring

Do not try to redesign all three tiers in one pass.

Use this migration order:

#### First migrate mod-owned user-facing casework

Move to mod:
- standard appeal actioning
- richer user case tooling
- user communication macros if implemented

Keep at admin/root:
- escalation
- overturn of higher-tier decisions
- sensitive platform-linked support operations

#### Then shrink admin’s moderation-only load and expand admin system ops

Add to admin:
- job visibility
- safe maintenance commands
- bounded support repair flows

This makes admin more like “ops supervisor” instead of “mod plus extra.”

### 12. Sequence delivery in reviewable increments

The next agent should not attempt one giant admin-portal rewrite.

Recommended delivery units:

#### Increment 1
- distributed throttling
- distributed step-up
- no UI changes or minimal UI changes

#### Increment 2
- step-up expansion on high-blast root actions
- typed confirmation + required reason for broad-impact actions

#### Increment 3
- privileged session inventory + revoke flows
- IP allowlist edit/view

#### Increment 4
- stronger health model + observability API
- expanded readiness/observability screens

#### Increment 5
- mod appeal authority changes
- user case tooling foundation

#### Increment 6
- command registry + first 2-3 safe commands

#### Increment 7
- broader ops command catalog
- router/service decomposition
- deeper test coverage

Each increment should be mergeable and independently verifiable.

### 13. Define acceptance gates for each wave

The next agent should not move to the next wave until these are true:

#### Security wave gate
- privileged login throttling is shared-state backed
- step-up token validation works across instances
- all high-blast root actions enforce step-up on the backend
- session inventory and targeted revoke work end-to-end

#### Observability wave gate
- portal can show real health for dependencies and jobs
- at least one degraded state can be surfaced intentionally in tests or mocks
- operators can distinguish `unknown` from `healthy`

#### Tier realignment wave gate
- mod can fully resolve standard user-facing appeal flows
- admin remains the escalation path, not the default path
- no platform/system controls leaked downward

#### Ops command wave gate
- commands are registry-driven
- each command produces a run history row
- each command is audited
- no arbitrary command execution exists

### 14. Verification strategy the next agent should follow

The next agent should verify at 3 levels:

#### Level 1: static and local correctness
- `node --check` / build checks
- targeted frontend build in `rora-admin-portal`
- route registration sanity

#### Level 2: backend behavior
- integration tests for privileged route permissions
- integration tests for step-up-required actions
- contract tests for command registry execution
- tests for shared-state throttling and token expiry

#### Level 3: operator workflow confidence
- Playwright or equivalent flows for:
  - root step-up mutation
  - session revocation
  - observability screen degraded state
  - mod appeal handling
  - command preview then execution

Where full runtime verification is not possible, the agent should clearly document what was verified and what remains staging-only.

### 15. Implementation mistakes to avoid

The next agent should explicitly avoid these mistakes:

- adding controls before hardening step-up and session security
- exposing script names directly in the UI
- adding a shell-like “run command” interface
- encoding permission logic in the frontend
- putting health classification logic only in React
- using generic JSON blobs everywhere with no stable contract
- growing `privilegeRouter.js` further without introducing router boundaries
- introducing root-only controls without a preview/history model

## Recommended product/engineering roadmap

### Wave 1: security foundation

Goal: make the existing portal safe enough to expand.

Implement:
- distributed portal auth rate limiting
- distributed step-up token storage
- backend-enforced step-up on high-blast root actions
- privileged session inventory + revoke flows
- IP allowlist edit UI and backend routes
- step-up on credential reset for sensitive targets

Primary files:
- `backend-logic/moderationArch/privilege/privilegeAuthService.js`
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/privilege/privilegePolicyGate.js`
- `backend-logic/moderationArch/privilege/privilegeManagementService.js`
- new portal screens/panels under `rora-admin-portal/src/screens/`

### Wave 2: observability and readiness

Goal: let root/admin understand whether Rora is healthy without shell access.

Implement:
- upgrade `/health` semantics
- new portal observability endpoints
- dependency health cards
- Main/Verse pipeline health
- background job status and queue depth
- richer readiness dashboard with drill-in links

Primary files:
- `backend-logic/server.js`
- new services under `backend-logic/roraArch/services/` or `backend-logic/moderationArch/privilege/`
- `rora-admin-portal/src/screens/ReadinessScreen.jsx` or a new `ObservabilityScreen.jsx`

### Wave 3: tier realignment and user-support depth

Goal: make mod the real user-facing authority and move admin toward ops/system ownership.

Implement:
- standard appeal actioning at mod tier with admin/root override paths
- user case notes/watchlists
- deeper user timeline
- better search primitives
- report/appeal bulk tools
- split feedback/bug queues by type and ownership

Primary files:
- `backend-logic/moderationArch/privilege/privilegePolicyGate.js`
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/appeals/*`
- `backend-logic/moderationArch/feedback/*`
- `rora-admin-portal/src/screens/UsersScreen.jsx`
- `rora-admin-portal/src/screens/UserDetailScreen.jsx`
- `rora-admin-portal/src/screens/AppealsScreen.jsx`
- `rora-admin-portal/src/screens/AppealDetailScreen.jsx`

### Wave 4: curated root/admin ops commands

Goal: replace manual script usage for routine maintenance and recovery.

Implement a command registry with tiered access for commands like:
- backfill moderation state
- recompute verse daily stats
- reap stale embed jobs
- cleanup activity/inbox/onboarding retention
- wake embed worker / requeue embed jobs
- seed promotion or seed fetch maintenance actions

Each command needs:
- parameter schema
- dry-run if possible
- validation preview
- audit
- run log
- output summary

Primary files:
- new ops command service layer instead of further growing `adminOpsService.js`
- likely new `backend-logic/moderationArch/privilege/opsRouter.js`
- new `rora-admin-portal/src/screens/OpsCommandsScreen.jsx`

### Wave 5: architecture and verification cleanup

Goal: keep the portal maintainable as it becomes more central.

Implement:
- split `privilegeRouter.js` by domain
- split `adminOpsService.js` by domain
- add backend integration tests for privileged routes
- add command contract tests
- refresh visual helpers to match the real action matrix
- consider replacing the giant `PRIV_PORTAL_API_PATH` regex with a less brittle routing pattern

## Controls that should still stay out of the portal

Even after expansion, keep these out:
- arbitrary SQL execution
- secret/env value editing
- schema migrations
- one-off destructive data migrations
- generic shell access

If a task requires those, it should remain a separate engineering/maintenance workflow.

## Concrete implementation backlog for the next agent

### P0

1. Replace process-local privileged auth rate limits and step-up token storage with shared state.
2. Add backend step-up enforcement for root system setting changes and bulk fulfillment execution paths.
3. Build a real observability/readiness surface for Main + Verse + background jobs.
4. Implement privileged session inventory and targeted session revocation.
5. Add IP allowlist management and make root allowlists non-optional.

### P1

6. Realign appeal ownership so mods can handle standard user-facing appeals.
7. Add internal notes/watchlist/case-state tooling for users/reports/appeals.
8. Expand user search beyond username/numeric ID.
9. Add admin/root job status and bounded repair commands for scheduled jobs and workers.
10. Implement or remove the current paper permissions listed above.

### P2

11. Split router/service modules before further feature growth.
12. Add a persistent command-run ledger and history UI.
13. Add stronger incident-management flows for root.
14. Add backend integration tests for privileged routes and ops commands.

## Final recommendation

Rora does not need a new admin platform. It needs the existing portal to mature from a moderation-and-fulfillment surface into a hardened control layer.

The right next move is:
- secure the root/admin control model
- expose real system and Verse observability
- bring routine maintenance/recovery jobs under curated portal control
- deepen the user-facing moderation desk for mods

If those four areas are addressed, the portal can realistically become the place you operate Rora from, instead of falling back to raw code and scripts for every serious task.
