# Phase 11B Codex Super Brief

- Phase: 11B
- Title: Production Readiness Execution + Vision Alignment Probe
- Agent: Codex
- Mode: Implementation, recursive hardening, Playwright/browser QA, final probe/recon, and production-readiness reporting
- Predecessor: Phase 11A Claude Backbone Hardening
- Final goal: turn the self-verse system from “Conditional Yes” into a clean “YES: ready for controlled real-user testing”
- Critical rule: finish the required implementation first, then run the vision-alignment probe
- Critical rule: if a problem is Codex-fixable, fix it; if it is deep architecture, classify it and stop that lane
- Critical rule: no fake controls, no fake metrics, no fake support states, no fake “done”
- Critical rule: the final verdict must be evidence-backed

PHASE 11B CODEX SUPER BRIEF
PRODUCTION HARDENING + VISION ALIGNMENT VERIFICATION

YOU ARE CODEX.

You are entering Phase 11B, the final production-readiness pass after Claude’s Phase 11A backend backbone hardening.

Claude has already implemented:

- durable support service policy storage
- owner audit event storage
- owner audit service
- support policy persistence
- share-flow self-verse identity hardening
- share slug-first routing
- invite/member existence verification
- member-joined audit events
- fallback audit and classification

Your job now is to make that backend work real in the product and then prove the whole self-verse system matches the larger Rora vision.

This phase has two halves:

PART 1 — Implementation and production hardening.
PART 2 — Vision-alignment probe and recon.

The final report must answer:

“Can Rora now create independent, behavior-aware, owner-controlled social worlds called Verses, each with its own identity, structure, users, content, controls, and support systems, while Rora acts as the powerful host environment that keeps those worlds safe, supported, observable, and alive?”

Allowed final answers:
- YES
- CONDITIONAL YES
- NO

Do not answer YES unless the evidence supports it.

==================================================
THE VISION PASS CONDITION
==================================================

The system passes Phase 11B only if the following vision is materially true:

Rora is a social world engine.

A self-verse is not a themed group page. It is an independent social ecosystem.

Each self-verse should have:
- its own identity
- its own numeric instance truth
- its own manifest/runtime truth
- its own members
- its own subaccounts
- its own content scope
- its own routes/surfaces
- its own default surface
- its own layout/style/archetype posture
- its own behavior policies
- its own owner control room
- its own share and invite paths
- its own support posture
- its own audit history
- its own relationship with Rora support systems

Rora should act as the host environment:
- support services
- safety floor
- moderation support
- content delivery
- search/indexing
- recommendations
- telemetry/health
- admin oversight
- platform policies
- future scale/ops systems

Predefined verses must remain sealed and stable.

Self-verses must remain adaptive and instance-native.

Users must be able to:
- create a self-verse
- preview it
- publish it
- enter it from Rora Main
- manage it as owner
- invite another user
- share it
- let members join
- let members exist in the correct verse identity
- let members interact where the archetype allows
- see support/audit/metrics truth
- avoid Aesthetics collapse

The product should feel serious, premium, and usable for controlled real-user testing.

Not perfect forever.
Not 100k-user-scale certified.
But real users should be able to use it without seeing obvious duct tape.

==================================================
SOURCE MATERIAL TO READ FIRST
==================================================

Read these before editing:

Phase 11A:
- docs/self-verse-rebuild/phase-11/PHASE_11A_CLAUDE_BACKBONE_HARDENING_REPORT.md

Phase 10B:
- docs/self-verse-rebuild/phase-10/PHASE_10B_CODEX_FINAL_CLOSEOUT_REPORT.md
- docs/self-verse-rebuild/phase-10/PHASE_10B_CODEX_PROBE_AND_RECON_REPORT.md
- docs/self-verse-rebuild/phase-10/PHASE_10B_A3_CLAUDE_SUPPORT_AND_ALGORITHM_HARDENING_REPORT.md
- docs/self-verse-rebuild/phase-10/PHASE_10B_A2_CLAUDE_FULL_REPAIR_REPORT.md

Phase 10A:
- docs/self-verse-rebuild/phase-10/PHASE_10_PART_A_SYSTEM_PROBE_REPORT.md
- docs/self-verse-rebuild/phase-10/PHASE_10_PART_A_FINAL_VERDICT.md
- docs/self-verse-rebuild/phase-10/PHASE_10_PART_A_VARIANT_EXPERIENCE_MATRIX.md
- docs/self-verse-rebuild/phase-10/PHASE_10_PART_A_SECURITY_AND_PERMISSION_REPORT.md
- docs/self-verse-rebuild/phase-10/PHASE_10_PART_A_SCALE_AND_MAINTENANCE_REPORT.md

Program:
- docs/self-verse-rebuild/RULEBOOK.md
- docs/self-verse-rebuild/PHASE_INDEX.md
- docs/self-verse-rebuild/PROGRAM_STATE.md

Key backend:
- backend-logic/verseArch/controlPlane/supportPolicyStore.js
- backend-logic/verseArch/controlPlane/ownerAuditService.js
- backend-logic/verseArch/controlPlane/controlOverviewService.js
- backend-logic/verseArch/controlPlane/supportCountsService.js
- backend-logic/verseArch/controlPlane/roraSupportCatalog.js
- backend-logic/verseArch/controlPlane/controlTaxonomy.js
- backend-logic/verseArch/controlPlane/mutationSafety.js
- backend-logic/moderationArch/privilege/router/supportServicesRouter.js
- backend-logic/shareArch/shareService.js
- backend-logic/shareArch/shareModel.js
- backend-logic/verseArch/selfVerse/selfVerseIdentity.js
- backend-logic/verseArch/verseService.js
- backend-logic/verseArch/verseController.js
- backend-logic/verseArch/verseModel.js
- backend-logic/roraArch/services/inboxService.js
- backend-logic/roraArch/services/verseHubService.js
- backend-logic/roraArch/models/verseHubModel.js
- backend-logic/roraArch/models/identityModel.js

Key frontend:
- rora-frontend/src/Verse.jsx
- rora-frontend/src/verseContext.js
- rora-frontend/src/verseNav.jsx
- rora-frontend/src/pages/ShareLandingPage.jsx
- rora-frontend/src/pages/InviteAcceptPage.jsx
- rora-frontend/src/pages/VerseCreatorFlow.jsx
- rora-frontend/src/pages/VersePreviewPage.jsx
- rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx
- rora-frontend/src/main/MainShell.jsx
- rora-frontend/src/main/sections/VersesSection.jsx
- rora-frontend/src/main/utils/verseEntryPath.js

Admin portal:
- rora-admin-portal/src/screens/SupportServicesScreen.jsx
- rora-admin-portal/src/App.jsx
- rora-admin-portal/src/components/PortalShell.jsx
- rora-admin-portal/src/index.css
- admin portal API/helper files
- admin portal visual tests

Migrations:
- supabase/migrations/20260503000061_rora_support_service_policies.sql
- supabase/migrations/20260503000062_verse_owner_audit_events.sql

==================================================
PART 1 — IMPLEMENTATION AND PRODUCTION HARDENING
==================================================

Start with implementation. Do not run the final vision probe until the product has consumed Phase 11A’s backend work.

==================================================
TASK 1 — APPLY / VERIFY PHASE 11A MIGRATIONS
==================================================

Confirm the target environment has these migrations applied:

- `rora_support_service_policies`
- `verse_owner_audit_events`

Verify:
- tables exist
- indexes exist
- RLS is enabled as intended
- service-role access works
- support policy read/write works
- owner audit write/read works

Run safe probes:
- support policy patch/readback
- owner audit insert/list
- owner overview audit read

If migrations are not applied:
- apply them using the project’s migration workflow
- verify after application
- record commands and outputs

Pass condition:
Durable support policy and owner audit storage work against the actual target database.

==================================================
TASK 2 — UPDATE ADMIN SUPPORT UI FOR DURABLE POLICY
==================================================

Phase 10B admin support UI warned that support policy overlays were in-memory.

Phase 11A made policy durable.

Update admin UI accordingly.

Required:
- remove or revise “in-memory only” warning
- show persisted policy state
- show updatedAt
- show updatedBy if available
- patch platformEnabled and note
- refetch after patch
- show success/error feedback
- show DB/unavailable state honestly
- preserve existing admin portal visual language

Do not introduce new design language.

Admin support UI must match existing admin portal.

Take screenshots:
- existing admin reference
- updated support services list
- updated support service detail
- policy patch success state

Pass condition:
Admin can view and patch durable support policies through UI, and screenshots prove it matches the admin portal style.

==================================================
TASK 3 — OWNER AUDIT HISTORY UI
==================================================

Owner audit is now backed by `verse_owner_audit_events`.

Update owner control room to render real audit history.

Required:
- replace placeholder audit state with real entries when available
- show action type
- show summary
- show timestamp
- show actor if available
- show target if available
- show impact/safety class if useful
- show empty state when no entries
- show unavailable state with reason on read failure
- do not fake entries
- do not expose secret/raw JSON by default

Trigger and verify at least one real audit event:
- owner config patch
- behavior change
- support/governance change
- member joined, if invite flow is tested

Pass condition:
Owner can see real recent history of meaningful verse changes.

==================================================
TASK 4 — SHARE FLOW PRODUCT VERIFICATION AND UI FIXES
==================================================

Phase 11A hardened share routing.

Now prove it in product/browser flow.

Verify:
- self-verse share payload includes verseSlug / verseId / defaultSurface where expected
- ShareLandingPage routes self-verse share slug-first
- shared self-verse post opens correct verse instance
- shared self-verse board opens correct verse instance if board share exists
- public share works
- invite-only/private share fails or gates clearly
- predefined share still routes correctly
- no share path silently falls back to Aesthetics for self-verse content

If UI copy/errors are confusing, fix them.

If a backend route returns insufficient info, use existing contract if possible; if impossible, document as deep issue.

Pass condition:
A shared self-verse link opens the correct self-verse instance or fails clearly. It never silently becomes Aesthetics.

==================================================
TASK 5 — INVITE / MEMBER EXISTENCE PRODUCT VERIFICATION
==================================================

This is mandatory.

Use real or controlled test users if available.

Verify full invite flow:

1. Owner has or creates self-verse.
2. Owner creates invite.
3. Second user accepts invite.
4. Membership row exists for `(user_id, verse_id)`.
5. Subaccount row exists for `(user_id, verse_id)`.
6. Membership links to subaccount.
7. `verifyMemberInVerse({ userId, verseId })` returns `ok: true`.
8. Invite accept returns/defaults to compiled defaultSurface.
9. Member enters correct self-verse.
10. Duplicate accept does not create duplicate membership/subaccount.
11. Same-template self-verses do not collide.
12. Predefined invite path remains safe if applicable.

Then verify user existence inside the verse:
- member profile/subaccount resolves correctly
- owner sees member if member list exists
- content/chat/comment identity uses correct subaccount where supported
- activity/inbox path does not collapse to template identity

Pass condition:
A real invited user exists inside the correct self-verse with correct membership, subaccount, role, route, and identity.

==================================================
TASK 6 — MEMBER / OWNER / ADMIN E2E FLOW
==================================================

Run a real-world scenario:

1. Create or select a self-verse.
2. Enter from Rora Main.
3. Open owner control room.
4. Change a safe owner control.
5. Confirm audit event appears.
6. Adjust support setting if safe.
7. Confirm support/admin state reflects it.
8. Create invite.
9. Accept invite as another user.
10. Verify member existence.
11. Member enters default surface.
12. Member interacts with a surface supported by the archetype:
    - post/feed
    - chat/messages
    - board/collection
    - comment if available
13. Share something from the verse.
14. Open share link.
15. Confirm correct verse instance.
16. Admin opens support services and sees current counts/state.
17. Predefined Aesthetics still opens cleanly.

Pass condition:
A real user journey works from owner creation/management through member entry/participation and share/admin visibility.

==================================================
TASK 7 — METRICS AND OPERATIONAL VISIBILITY HARDENING
==================================================

Audit the owner control room metrics after Phase 11A.

Current known gaps:
- some metrics may still be unavailable
- audit is now real
- support counts are real
- member count and active room count existed earlier

Implement Codex-capable improvements:
- render real owner audit events
- render support counts/status where available
- render post count if backend already exposes or easy to expose
- render board/room/member metrics where safe
- keep unavailable metrics honest with reason
- do not fake DAU/WAU if no event source exists
- do not invent moderation queue count if backend cannot provide it

Pass condition:
Owner/admin views show useful real operational data, and unavailable data is labeled honestly.

==================================================
TASK 8 — RESIDUAL FALLBACK HARDENING
==================================================

Phase 11A classified fallbacks. Codex should now address remaining frontend-facing Codex-capable fallback risks.

Focus:
- `verseNav.jsx` final fallback ladders
- ShareLandingPage
- invite route handling
- chatLobby/dmThread generic fallbacks if self-verse runtime context can be absent
- route-state fallbacks used in user-facing flows

For each:
- decide if predefined-safe, legacy-only, or self-verse-risk
- fix self-verse-risk if Codex-safe
- do not break predefined
- add comments where a legacy fallback remains intentionally
- run grep after fixes

Pass condition:
No normal self-verse user-facing path silently collapses to Aesthetics.

==================================================
TASK 9 — PREDEFINED VERSE REGRESSION QA
==================================================

Verify predefined sealing after Phase 11A/11B changes.

At minimum:
- Aesthetics live route
- one non-Aesthetics predefined-compatible route or scaffold-safe smoke

Check:
- `data-block-mode="predefined"`
- no self_verse adaptive DOM attributes
- owner manage affordance absent
- old Aesthetic/grunge-specific blocks still work
- no self-verse support/behavior controls bleed in
- share/predefined route still works where available

Take screenshots.

Pass condition:
Predefined remains sealed and stable.

==================================================
TASK 10 — SIX SELF-VERSE ARCHETYPE QA
==================================================

Verify at least one self-verse per archetype through runtime or preview evidence:

- hybrid_club
- media_social
- boards_collections
- chat_community
- editorial_journal
- gallery_showcase

Check:
- defaultSurface correct
- route opens
- blockMode self_verse
- region policy present
- behavior catalog present
- supportAttachment present in owner/preview
- style/layout feels appropriate
- no Aesthetics canonical leakage

Take screenshots.

Pass condition:
The six archetypes still feel meaningfully different and coherent after hardening.

==================================================
TASK 11 — RECURSIVE FIX LOOP
==================================================

After implementation, run probes and browser tests.

If failures are Codex-fixable:
- fix them
- rerun the relevant tests
- repeat until green or blocked

Examples of Codex-fixable:
- UI not showing audit entries
- support policy UI not refetching
- share page route bug
- invite success copy wrong
- missing screenshot/test assertion
- fallback ladder causing wrong route
- owner metrics display bug
- Playwright selector issue caused by real UI mismatch

Examples requiring Claude/deep logic:
- membership/subaccount model contradiction
- share identity cannot be represented with existing contract
- support policy persistence conflicts with auth model
- audit schema insufficient for core owner actions
- same-template self-verses still collide at model level

Do not pretend a deep issue is a UI bug.

==================================================
PART 2 — VISION ALIGNMENT PROBE AND RECON
==================================================

After implementation and fixes, run the final vision probe.

This is not optional.

The mission:
Check whether the implemented system matches the Rora/self-verse vision.

==================================================
VISION PROBE 1 — SOCIAL WORLD ENGINE CHECK
==================================================

Answer:

Does Rora now behave like a social world engine rather than a themed community app?

Check:
- creation flow
- preview
- published runtime
- owner control room
- support systems
- admin portal
- share/invite/member flows
- six archetypes

Evidence:
- screenshots
- routes
- metadata
- test outputs

Verdict:
- yes
- partial
- no

==================================================
VISION PROBE 2 — INDEPENDENT ECOSYSTEM CHECK
==================================================

For a self-verse, verify it has:

- numeric verse ID
- slug
- self_verse manifest
- own membership rows
- own subaccounts
- own content scope
- own default surface
- own behavior policies
- own region policy
- own supportAttachment
- own owner audit events
- own support/admin visibility

Then verify another self-verse with same old template lineage does not collide.

Verdict:
- independent
- mostly independent
- still template-coupled

==================================================
VISION PROBE 3 — USER-CONTROLLED OWNER DOMAIN CHECK
==================================================

Verify owner can:

- see identity/posture
- see support services
- change safe controls
- dry-run/confirm guarded changes
- see audit history after changes
- see behavior policies
- see metrics/status
- invite users
- share content/verse
- understand Rora-reserved vs owner-controlled systems

Verdict:
- owner control room feels real
- owner control room is partial
- owner control room still feels like settings page

==================================================
VISION PROBE 4 — RORA HOST ENVIRONMENT CHECK
==================================================

Verify Rora can:

- observe support services in admin
- patch durable support policy
- show counts across verses
- distinguish self-verse/predefined support counts
- expose supportAttachment to owner/preview
- keep platform-required services clear
- show owner-requestable/Rora-managed/future states
- provide moderation/safety/search/recommendation/telemetry support contracts

Verdict:
- Rora support environment is real
- Rora support environment is partial
- Rora support environment is mostly decorative

==================================================
VISION PROBE 5 — BLOCK STEM-CELL / PREDEFINED SEAL CHECK
==================================================

Verify:
- self-verse blocks receive adaptive context
- predefined blocks receive inert/null context
- self-verse DOM has self_verse mode
- predefined DOM has predefined mode
- archetype differences show in block/layout behavior
- predefined Aesthetics is not broken

Verdict:
- adaptive/sealed model is working
- partially working
- risky

==================================================
VISION PROBE 6 — REGION ENVIRONMENT CHECK
==================================================

Verify:
- regionPolicy exists
- regionPolicy differs per archetype
- blocks receive region context where relevant
- layout/style reflects region policy
- region policy is at least meaningfully represented even if not full orchestration

Verdict:
- region environment is meaningful
- region environment is still mostly metadata
- region model is not visible enough

==================================================
VISION PROBE 7 — BEHAVIOR / ALGORITHM UNIQUENESS CHECK
==================================================

Verify:
- behavior policies exist per archetype
- owner-controllable behavior policies work
- verse-wide policies are visible
- at least some policies affect real UI/service behavior
- no fake behavior controls

Verdict:
- behavior uniqueness is real enough for controlled testing
- partial
- mostly decorative

==================================================
VISION PROBE 8 — REAL USER READINESS CHECK
==================================================

Run or inspect an end-to-end flow:

- owner creates/uses verse
- member joins
- member exists with correct identity
- member interacts
- owner sees activity/audit/member evidence
- share works
- admin sees support state

Verdict:
- real users can test this
- internal-only still
- not ready

==================================================
FINAL REPORT
==================================================

Write:

docs/self-verse-rebuild/phase-11/PHASE_11B_CODEX_PRODUCTION_READINESS_REPORT.md

Required sections:

1. Source intake
2. Executive verdict
3. Files changed
4. Migrations applied/verified
5. Durable support policy verification
6. Owner audit UI/verification
7. Share flow verification
8. Invite/member existence verification
9. Owner/member/admin E2E flow
10. Metrics/operational visibility
11. Residual fallback hardening
12. Predefined regression QA
13. Six-archetype QA
14. Recursive fixes performed
15. Playwright/browser evidence
16. Vision alignment probe results
17. Remaining risks
18. Codex-fixable follow-ups
19. Claude-needed follow-ups, if any
20. Final answer: YES / CONDITIONAL YES / NO
21. Pass/fail gates

Also update:
- docs/self-verse-rebuild/PROGRAM_STATE.md
- docs/self-verse-rebuild/PHASE_INDEX.md

==================================================
FINAL PASS GATES
==================================================

Phase 11B passes only if:

1. Phase 11A migrations are applied or verified.
2. Durable support policy read/write works.
3. Admin UI reflects durable support policy state.
4. Owner audit events are created and visible in owner UI.
5. Share self-verse route opens correct instance.
6. Invite accept creates/resolves correct membership.
7. Invite accept creates/resolves correct subaccount.
8. `verifyMemberInVerse` passes for invited member.
9. Duplicate invite accept does not duplicate membership/subaccount.
10. Member can enter correct default surface.
11. Owner/member/admin E2E flow passes.
12. No normal self-verse path silently falls back to Aesthetics.
13. Predefined Aesthetics remains sealed.
14. At least one non-Aesthetics predefined-compatible smoke passes or scaffold gating is documented.
15. Six archetypes compile and at least preview/runtime evidence exists.
16. Support services visible in owner/admin contexts.
17. Metrics/audit/support states are real or honestly unavailable.
18. Frontend build passes.
19. Admin build passes if admin portal touched.
20. Backend syntax/checks pass.
21. Playwright/screenshots captured.
22. Final vision probe answers the big question.

==================================================
FINAL VERDICT STANDARD
==================================================

YES:
- real users can create, enter, invite, share, manage, and participate in self-verses
- support policy is durable
- owner audit is real
- share/invite/member identity works
- Rora admin support visibility works
- predefined is safe
- no normal self-verse Aesthetics collapse
- screenshots/tests prove it

CONDITIONAL YES:
- core real-user testing is possible, but one or more non-blocking hardening items remain

NO:
- invite/member/share identity fails
- support/audit durability fails
- self-verse still collapses to Aesthetics
- predefined regression occurs
- browser/product flow cannot be verified

BEGIN.
