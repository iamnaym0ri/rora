# Phase 11A Claude Brief

- Phase: 11A
- Title: Production Backbone Hardening for Self-Verse Support, Audit, Share, Invite, and Member Identity
- Agent: Claude Code
- Mode: Deep backend/platform logic implementation
- Successor: Codex handles Phase 11B broad implementation, UI, Playwright, recursive QA, and final release-readiness closeout
- Goal: remove the last deep architecture weaknesses blocking a clean production-readiness YES
- Critical rule: implement durable backend/platform contracts, do not do broad UI polish
- Critical rule: preserve predefined verses and existing self-verse engine contracts
- Critical rule: write one detailed handoff report for Codex

PHASE 11A CLAUDE SUPER BRIEF
PRODUCTION BACKBONE HARDENING

YOU ARE CLAUDE CODE.

You are entering Phase 11A.

The self-verse rebuild reached a CONDITIONAL YES after Phase 10B. The engine is real: self-verses are instance-native, diverse, behavior-aware, support-aware, admin-observable, and production rows were repaired. But the system is not yet a clean production-readiness YES because a few deeper backbone issues remain.

Your job is to implement the deep backend/platform pieces that Codex should not invent casually.

Codex will later handle:
- UI integration
- visual polish
- Playwright
- final recursive QA
- owner/admin/front-end hardening
- final production-readiness report

You must focus on two deep systems:

1. Durable Rora support policy + owner audit backbone.
2. Share / invite / member-existence identity hardening for self-verses.

Do not redesign the entire self-verse engine.
Do not rewrite the compiler.
Do not change the manifest model unless absolutely required.
Do not make broad UI changes.
Do not break predefined verses.

==================================================
WHY THIS PASS EXISTS
==================================================

Phase 10B closed the self-verse rebuild chapter at a CONDITIONAL YES.

Remaining blockers to a clean YES:

- Rora support-service policy overlays are currently in process memory and reset on backend restart.
- Owner audit history is still unavailable.
- Share and invite flows still have residual Aesthetics fallback risks.
- User existence inside self-made verses needs hardened verification and contract clarity.
- Real users must be able to create, share, invite, join, enter, and participate in self-verses without identity collapse or template leakage.

This pass turns those weak points into durable production-grade backend foundations.

==================================================
SOURCE MATERIAL TO READ FIRST
==================================================

Read these before touching code:

Core reports:
- docs/self-verse-rebuild/phase-10/PHASE_10B_CODEX_FINAL_CLOSEOUT_REPORT.md
- docs/self-verse-rebuild/phase-10/PHASE_10B_CODEX_PROBE_AND_RECON_REPORT.md
- docs/self-verse-rebuild/phase-10/PHASE_10B_A3_CLAUDE_SUPPORT_AND_ALGORITHM_HARDENING_REPORT.md
- docs/self-verse-rebuild/phase-10/PHASE_10B_A2_CLAUDE_FULL_REPAIR_REPORT.md
- docs/self-verse-rebuild/phase-10/PHASE_10_PART_A_SYSTEM_PROBE_REPORT.md
- docs/self-verse-rebuild/phase-10/PHASE_10_PART_A_FINAL_VERDICT.md

Program docs:
- docs/self-verse-rebuild/RULEBOOK.md
- docs/self-verse-rebuild/PHASE_INDEX.md
- docs/self-verse-rebuild/PROGRAM_STATE.md

Support/control plane:
- backend-logic/verseArch/controlPlane/roraSupportCatalog.js
- backend-logic/verseArch/controlPlane/supportPolicyStore.js
- backend-logic/verseArch/controlPlane/supportCountsService.js
- backend-logic/verseArch/controlPlane/controlOverviewService.js
- backend-logic/verseArch/controlPlane/controlTaxonomy.js
- backend-logic/verseArch/controlPlane/mutationSafety.js
- backend-logic/moderationArch/privilege/router/supportServicesRouter.js
- backend-logic/moderationArch/privilege/privilegeRouter.js
- backend-logic/moderationArch/privilege/privilegePolicyGate.js

Self-verse identity/membership/share/invite:
- backend-logic/verseArch/selfVerse/
- backend-logic/verseArch/verseService.js
- backend-logic/verseArch/verseController.js
- backend-logic/verseArch/verseModel.js
- backend-logic/verseArch/shared/verseRuntimeContext.js
- backend-logic/verseArch/shared/verseContentSubstrate.js
- backend-logic/roraArch/models/identityModel.js
- backend-logic/roraArch/models/verseHubModel.js
- backend-logic/roraArch/services/verseHubService.js
- backend-logic/roraArch/services/inboxService.js
- backend-logic/shareArch/shareService.js
- frontend share/invite callers if needed for contract verification:
  - rora-frontend/src/pages/ShareLandingPage.jsx
  - rora-frontend/src/pages/InviteAcceptPage.jsx
  - rora-frontend/src/main/MainShell.jsx
  - rora-frontend/src/verseNav.jsx
  - rora-frontend/src/main/utils/verseEntryPath.js

Database/migrations:
- current Supabase migrations
- migrations related to verses, verse_memberships, verse_sub_accounts, invites, share, support, admin/audit if present

Use the Supabase client patterns already used in the repo. Do not introduce legacy `db.query` style unless the surrounding file already requires it.

==================================================
TASK 1 — DURABLE SUPPORT POLICY STORAGE
==================================================

Current problem:
`supportPolicyStore.js` uses an in-process Map. Admin support policy changes reset on backend restart. That is not production-grade.

Implement durable support service policy storage.

Required:

1. Add a migration for a durable support policy table.

Suggested table:

`rora_support_service_policies`

Suggested fields:
- `service_id text primary key`
- `platform_enabled boolean`
- `note text`
- `policy jsonb default '{}'`
- `updated_by uuid or bigint/text matching admin actor model`
- `updated_at timestamptz default now()`
- `created_at timestamptz default now()`

Use project conventions for IDs and auth actor type. If admin actor IDs are not UUIDs, match the real privilege/admin model. Do not guess blindly.

2. Update `supportPolicyStore.js` or replace its internals so:
- reads load from durable table
- writes persist to durable table
- catalog defaults still apply when no row exists
- read failure returns honest error where appropriate
- existing callers do not need a large refactor
- in-memory fallback may exist only as emergency fallback and must be explicitly labeled

3. Update admin support routes:
- `GET /admin/support-services`
- `GET /admin/support-services/:id`
- `PATCH /admin/support-services/:id/policy`

They must read/write durable policy.

4. Preserve admin gate/audit behavior:
- privilege gate remains
- patch action remains audited
- invalid service IDs return clean errors
- invalid patch shapes return clean errors

5. Add verification:
- patch policy
- read back policy
- reload/read through store layer if possible
- prove it does not depend on process-local memory
- test unknown service and invalid patch behavior

Completion standard:
Admin support policy survives beyond one process-local Map and can be treated as durable platform policy.

==================================================
TASK 2 — OWNER AUDIT HISTORY BACKBONE
==================================================

Current problem:
Owner control room has an audit placeholder. Real owner changes need durable history.

Implement a durable owner audit/event backbone.

Required:

1. Add a migration for owner audit events.

Suggested table:

`verse_owner_audit_events`

Suggested fields:
- `id bigserial primary key`
- `verse_id bigint not null`
- `actor_user_id uuid/text/bigint matching repo convention`
- `actor_subaccount_id bigint nullable`
- `action_type text not null`
- `target_type text nullable`
- `target_id text nullable`
- `summary text nullable`
- `before_state jsonb nullable`
- `after_state jsonb nullable`
- `impact jsonb nullable`
- `metadata jsonb default '{}'`
- `trace_id text nullable`
- `created_at timestamptz default now()`

Use actual repo ID conventions. If `user_id` is UUID, use UUID. If it is text, use text. Do not create a mismatch because the database gods love punishing hubris.

2. Add model/service helpers:
- write audit event
- list recent audit events for verse owner
- sanitize large before/after payloads if necessary
- do not store secrets/tokens

3. Wire audit writes for high-value owner actions:
At minimum:
- `PATCH /verses/:id/admin/config`
- behavior policy changes
- governance/support-related owner changes
- support request/toggle changes where they flow through config
- slug/name/privacy/runtime/capability changes where included in config patch

If room/member/invite actions are easy and already centralized, add audit writes there too. If not, document exactly why Codex/future work should finish them.

4. Update owner overview:
- replace audit placeholder with real recent events if present
- return `{ available: true, entries: [...] }`
- preserve honest unavailable state on read failure

5. Verification:
- dry-run should not write audit event
- apply should write audit event
- list overview returns the event
- event includes action type, actor, target, impact or summary, traceId if available
- permission checks preserved

Completion standard:
Owner control room can show real history of owner changes instead of placeholder smoke.

==================================================
TASK 3 — SHARE FLOW SELF-VERSE IDENTITY HARDENING
==================================================

Current problem:
Codex fallback audit found residual shared fallback risk in share service and ShareLandingPage. Sharing is a real-user growth path. It must not collapse self-verses to Aesthetics.

Audit and harden share flow.

Required:

1. Inspect:
- backend-logic/shareArch/shareService.js
- frontend ShareLandingPage
- any share creation APIs/callers
- share target descriptors
- share payload shape
- route entry from share link
- public/private/invite-only behavior

2. Define or enforce canonical self-verse share identity.

A self-verse share payload should carry enough to route correctly:
- numeric `verse_id`
- slug
- manifest/defaultSurface if available
- canonical `verseType = self_verse` or equivalent
- target type/content type
- subaccount/content identity as needed

3. Fix self-verse unsafe fallbacks:
- no normal self-verse share path should fall back to `"aesthetics"`
- if old share payload lacks verse_id, treat as legacy and route safely with explicit fallback
- do not break predefined share links

4. Add clear behavior for:
- public self-verse share
- invite-only/private self-verse share
- missing/stale share payload
- predefined share

5. Verification:
- create or simulate self-verse share descriptor
- verify it routes to correct instance
- verify default surface if applicable
- verify old/predefined share still works
- verify no Aesthetics collapse in self-verse share path

Completion standard:
A shared self-verse link identifies and opens the correct verse instance or fails clearly. It does not silently become Aesthetics.

==================================================
TASK 4 — INVITE FLOW AND MEMBER EXISTENCE HARDENING
==================================================

Current problem:
Real users need to join self-verses correctly. Invite accept must create or resolve correct membership and subaccount for the verse instance, then route to the compiled default surface.

Audit and harden invite/member existence.

Required:

1. Inspect:
- verse invite creation
- invite accept service/controller
- inbox accept invite branch
- membership creation
- subaccount creation/resolution
- defaultSurface routing after accept
- duplicate accept
- expired/revoked invite
- owner/member role handling

2. Ensure invite accept for self-verse:
- resolves by numeric `verse_id`
- creates or reuses correct `verse_memberships` row
- creates or reuses correct `verse_sub_accounts` row for `(user_id, verse_id)`
- links membership to subaccount where model supports it
- does not use `(user_id, versetype)` collapse
- returns `defaultSurface`
- routes to `/verse/<slug>/<defaultSurface>` where frontend uses it

3. Ensure user existence inside self-verse:
For owner and invited member:
- user has membership
- user has subaccount
- role/status correct
- profile identity resolves in that verse
- content/chat/comment identity uses correct subaccount
- no collision with another self-verse sharing old template lineage

4. Harden duplicate and invalid cases:
- accepting same invite twice does not create duplicate membership/subaccount
- expired/revoked invite returns clear error
- invite to missing/inactive verse returns clear error
- predefined invite path remains safe if used

5. Verification:
Create a safe test/probe path or use isolated service-level probes to prove:
- owner creates/has self-verse membership
- second user accepts invite
- second user gets correct membership/subaccount
- defaultSurface returned
- same-template second verse does not collide
- duplicate accept safe
- predefined unaffected

Completion standard:
A real user can be invited into a self-verse, exist there as the correct per-verse participant, and enter the correct default surface.

==================================================
TASK 5 — NORMAL SELF-VERSE PATH FALLBACK SAFETY AUDIT
==================================================

Current problem:
Residual fallbacks remain in mixed legacy surfaces. Not all are bad, but no normal self-verse path can silently collapse to Aesthetics.

Perform targeted backend logic audit, especially where self-verse users interact:

- share
- invite
- membership
- subaccount lookup
- post/comment/chat if touched
- activity/inbox invite acceptance
- Rora Main entry helpers
- generic service helpers with `|| "aesthetics"` or `?? "aesthetics"`

For each remaining risky fallback:
- classify predefined-safe / legacy-only / self-verse-risk / bug
- fix self-verse-risk if safe
- leave predefined-safe with comment if needed
- document residual risk if not fixed

Completion standard:
No known normal self-verse share/invite/member/content path silently falls back to Aesthetics.

==================================================
TASK 6 — VERIFICATION
==================================================

Run verification.

Required:
- backend syntax/check
- migration syntax sanity
- support policy patch/readback probe
- owner audit write/list probe
- share self-verse identity probe
- invite accept/member identity probe
- duplicate invite accept probe if possible
- fallback grep audit
- predefined regression static check
- if frontend touched, frontend build

If live destructive actions are unsafe:
- use isolated test rows
- use dry-run/service-level probes
- document exactly what was and was not executed

Do not claim production readiness if share/invite/member probes are skipped without hard reason.

==================================================
TASK 7 — FINAL CLAUDE REPORT
==================================================

Write one report:

docs/self-verse-rebuild/phase-11/PHASE_11A_CLAUDE_BACKBONE_HARDENING_REPORT.md

Report must include:

1. source intake
2. executive verdict
3. files changed
4. migrations added
5. durable support policy implementation
6. owner audit implementation
7. share-flow hardening
8. invite/member-existence hardening
9. fallback safety audit
10. predefined preservation review
11. verification commands/results
12. remaining gaps
13. Codex Phase 11B handoff
14. pass/fail gates

Also update or prepare notes for:
- docs/self-verse-rebuild/PHASE_INDEX.md
- docs/self-verse-rebuild/PROGRAM_STATE.md

Do not overstate. If something is partial, call it partial.

==================================================
PASS / FAIL GATES
==================================================

A11.1 Durable support policy table/migration exists.
A11.2 Support policy read/write uses durable storage.
A11.3 Admin support policy patch reads back from durable storage.
A11.4 Owner audit table/migration exists.
A11.5 Owner config apply writes audit event.
A11.6 Dry-run does not write audit event.
A11.7 Owner overview returns recent real audit events.
A11.8 Self-verse share payload/path carries numeric verse identity or fails clearly.
A11.9 Self-verse share does not fall back to Aesthetics.
A11.10 Invite accept creates/resolves correct verse membership.
A11.11 Invite accept creates/resolves correct per-verse subaccount.
A11.12 Invite accept returns/routes to defaultSurface.
A11.13 Duplicate invite accept does not duplicate membership/subaccount.
A11.14 Same-template self-verses do not collide in membership/subaccount/share/invite paths.
A11.15 Normal self-verse paths do not silently collapse to Aesthetics.
A11.16 Predefined paths remain stable.
A11.17 Backend syntax/checks pass.
A11.18 Verification probes recorded.
A11.19 Final report is complete enough for Codex Phase 11B.

If a gate fails, mark Phase 11A conditional or incomplete and explain exactly why.

==================================================
BOUNDARIES
==================================================

Do not implement broad UI polish.
Do not redesign self-verse compiler/manifest/behavior architecture.
Do not add new archetypes.
Do not overhaul Rora Main UI.
Do not alter predefined behavior except to preserve compatibility.
Do not make admin support UI changes unless absolutely minimal for contract verification.

Codex Phase 11B will handle:
- owner/admin UI display for audit/support/metrics/share/invite
- Playwright/browser flows
- visual QA
- recursive polish
- final release-readiness report

BEGIN.
