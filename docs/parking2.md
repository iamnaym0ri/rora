# Codex Probe Prompt — Channel Hub v3A Blueprint Compliance Audit

Version: 2026-05-15  
Audience: Codex as auditor/prober, not implementer  
Scope: Audit the final Channel Hub implementation after Phase 1, Phase 2, and Phase 3  
Primary source of truth: `CHANNEL_HUB_V3A_RECIPE_BLUEPRINT_UPDATE.md`  
Secondary sources: Phase 1, Phase 2, Phase 3 reports + live repo truth  
Output required: `docs/reports/channel_hub_v3a_blueprint_compliance_audit.md`

---

## 0. Read This First

You are Codex acting as a strict implementation auditor.

Your job is **not** to implement missing features. Your job is to determine whether Channel Hub now truly matches the Claude Design v3A blueprint, or whether the phase reports only prove narrower slices.

Be skeptical. Verify repo truth. Do not trust reports blindly.

The reports claim:

```txt
Phase 1:
  live channel runtime contract restored

Phase 2:
  action sheets, invites, room/channel CRUD, permissions, setup, suggestions wired

Phase 3:
  Design Primitive v1, mode/variant separation, read/unread, pins/rules,
  member truth, mobile maturity, whole-Verse boundary, and several persistence
  gaps closed
```

Your job is to compare those claims against:

```txt
1. The full Claude Design Channel Hub blueprint
2. The actual repo
3. Actual tests
4. Actual routes/migrations/schema
5. Actual frontend runtime behavior
6. Actual remaining deferred gaps
```

Do not make the audit pretty. Make it true. If a feature is partial, call it partial. If a test did not run, do not pretend it passed. If a thing is fake, say fake. Software already gaslights enough people without help.

---

## 1. Hard Constraints

- Do **not** modify product code.
- Do **not** fix missing features during this audit.
- You may add audit-only reports under `docs/reports/`.
- If you create temporary probe scripts/tests, put them under a clearly marked audit/probe path and report them.
- Do not claim something is implemented because a report says so.
- Do not claim something is implemented because a mock test exists.
- Repo truth beats phase reports.
- The Claude Design markdown blueprint beats narrower phase prompts.
- If a requirement is partially implemented, mark **PARTIAL**, not pass.
- If CI/browser/live DB cannot run locally, report that as a verification limitation.

Use this status vocabulary:

```txt
PASS       = implemented and verified against repo/tests
PARTIAL    = implemented partly, missing important behavior or verification
FAIL       = absent, fake, broken, or contradicts blueprint
DEFERRED   = explicitly out of scope and acceptable for v3A only if blueprint allows
UNKNOWN    = cannot verify from repo/test environment
```

Each audit row must include:

```txt
Requirement
Expected per blueprint
Evidence inspected
Status
Confidence: high / medium / low
Notes / gaps
```

---

## 2. Required Inputs To Read

Read these first:

```txt
CHANNEL_HUB_V3A_RECIPE_BLUEPRINT_UPDATE.md
Channel Hub Blueprint.html                         # visual/reference only if present
docs/reports/channel_hub_phase1_runtime_contract_report.md
docs/reports/channel_hub_phase2_actions_permissions_report.md
docs/reports/channel_hub_phase3_design_modes_maturity_report.md
docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md
docs/parkingLot.md / docs/parking2.md if present
```

Then inspect repo truth around:

```txt
backend-logic/verseArch/verseModel.js
backend-logic/verseArch/verseService.js
backend-logic/verseArch/verseController.js
backend-logic/verseArch/templateCompiler/compiler.cjs
backend-logic/verseArch/templateCompiler/diversityCatalog.cjs
backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs
supabase/migrations/
rora-frontend/src/Verse.jsx
rora-frontend/src/verseNav.jsx
rora-frontend/src/blocks/blockPayload.js
rora-frontend/src/blocks/features/
rora-frontend/src/verse-channel-hub.css
rora-frontend/tests/visual/channel-hub.spec.ts
backend-logic/tests/channelHubRuntimeContract.mjs
backend-logic/tests/channelHubPhase2Contracts.mjs
backend-logic/tests/channelHubPhase3Contracts.mjs
```

If paths differ, follow repo truth and report the difference.

---

## 3. Required Audit Report

Produce:

```txt
docs/reports/channel_hub_v3a_blueprint_compliance_audit.md
```

The report must include:

```txt
1. Executive verdict
2. Methodology
3. Files inspected
4. Commands/tests run
5. Tests that could not be run and why
6. Blueprint coverage matrix
7. Phase report claim verification
8. Backend/schema audit
9. Compiler/manifest audit
10. Frontend/runtime audit
11. UI/control surface audit
12. Data persistence audit
13. Mobile/tablet audit
14. Design Primitive audit
15. Mode/variant audit
16. Global primitive extraction audit
17. Regression audit for Aesthetic/predefined Verses
18. Remaining gaps / deferrals
19. Risk rating
20. Required fixes before calling Channel Hub product-grade
21. Optional Phase 4 recommendations
```

At the end, answer plainly:

```txt
1. Does Channel Hub match the Claude Design v3A blueprint?
2. Does it function as a real recipe, not just a repaired UI?
3. Does it prove Self-Verse recipe generation?
4. Does it prove Design Primitive v1?
5. Does it prove mode/variant separation?
6. Does it have real backend persistence for core systems?
7. Does it still preserve Aesthetic/predefined Verse behavior?
8. Is it ready for manual founder retest?
9. Is it ready to call product-grade?
10. What exact gaps block product-grade?
```

---

# PART A — Blueprint-Wide Coverage Matrix

## A1. Correct Recipe Positioning

Expected:

```txt
Rora Platform
└── Verse System
    └── Self-Verse System
        └── Recipe Library
            └── Chat Community Archetype
                └── Channel Hub Recipe
```

Probe:

- Confirm Channel Hub is defined as a recipe under the Chat Community archetype.
- Confirm it is not treated as a root platform system in docs/config.
- Confirm compiler/catalog names reflect recipe/archetype relationship.
- Confirm repo does not hardwire Channel Hub as the whole Verse system.

## A2. Core Product Contract

Expected:

```txt
Verse → Chatrooms → Channels → Messages
```

Probe:

- Confirm rooms/chatrooms exist as live backend records.
- Confirm channels exist as live backend records under rooms.
- Confirm messages persist with `verse_id`, `room_id`, and `channel_id`.
- Confirm frontend active state carries active room + active channel.
- Confirm legacy room-level fallback is not the normal Channel Hub runtime path.

Inspect:

```txt
verseModel message fetch/send
verseService get/send chat paths
room/channel serialization
verseNav route state
chatBlock fetch/send payload
channelStageBlock data flow
```

## A3. Live Channel Contract

Expected:

```txt
live rooms include live channels
active channel has live ID
fetch/send includes channel_id
sibling channels do not leak messages
backend policies apply by channel
```

Probe:

- Verify Phase 1 fixes still exist.
- Verify fallback channels cannot pretend to be live.
- Verify channel switching updates activeChannelId.
- Verify tests cover send/fetch with channel_id.
- If possible, run a real local/staging API round trip.

## A4. Channel-Scoped Messaging

Expected:

- Messages fetched by active channel only.
- Sends persist `channel_id`.
- Announcement/owner/mod policy enforced.
- Legacy `(verseType, channelKey)` behavior preserved for predefined verses.

Probe:

- Inspect SQL/query filters.
- Inspect write path.
- Inspect backend policy helpers.
- Inspect frontend composer payload.
- Mark PARTIAL if only route-mocked tests prove this and no live DB test exists.

---

# PART B — Action + Control Systems

## B1. Action Sheet Primitive

Expected:

- Reusable sheet host / registry.
- Mounted through existing overlay system.
- Supports close/loading/error/success/validation.
- Primitive-shaped enough for future recipes.
- Not a Channel Hub-only dead-end.

Probe:

```txt
actionSheetBlock.jsx
blockPayload registration
verseNav overlayOverride usage
CLOSE_OVERLAY behavior
CSS/sheet styling
```

Check if the primitive is truly reusable or just a large Channel Hub file with a hopeful name. Be fair but strict.

## B2. Required Action Sheets

Blueprint expects control surfaces for:

```txt
Invite Sheet
Create Chatroom Sheet
Edit Chatroom Sheet
Create Channel Sheet
Edit Channel Sheet
Channel Restrictions Sheet
Access Management Sheet
Accept-Suggestion Sheet
Setup Task Sheet
Owner Activity Sheet
Design Customization Sheet
Pinned Panel Sheet
```

Probe each:

- Does it exist?
- Does it open from a real intent?
- Does it validate?
- Does it call a real endpoint or perform a real state change?
- Does it respect permissions?
- Does it refresh runtime state?
- Is it complete, partial, deferred, or fake?

## B3. Dead Intent Audit

Probe every Channel Hub intent emitted by blocks.

Search for:

```txt
emitIntent
onIntent
handleIntent
type:
```

Confirm every emitted intent is:

```txt
wired to real behavior
OR disabled with reason
OR explicitly deferred in code/report
```

Fail any silent no-op.

Important intents include:

```txt
OPEN_INVITE_SHEET
OPEN_CHATROOM_CREATE_SHEET
OPEN_ROOM_CREATE_SHEET
OPEN_ROOM_EDIT_SHEET
OPEN_CHANNEL_CREATE_SHEET
OPEN_CHANNEL_EDIT_SHEET
OPEN_CHANNEL_MENU
CREATE_CHANNEL_FROM_SUGGESTED
DISMISS_SUGGESTED_CHANNEL
REQUEST_CHANNEL_ACCESS
COMPLETE_SETUP_TASK
FOCUS_COMPOSER
JUMP_TO_CHANNEL
JUMP_TO_RULES
MARK_CHANNEL_READ
PIN_MESSAGE
UNPIN_MESSAGE
ARCHIVE_CHANNEL
OPEN_DESIGN_CUSTOMIZE_SHEET
OPEN_PINNED_PANEL
OPEN_REACTION_PICKER
OPEN_ATTACH_PICKER
OPEN_STATUS_PAGE
RETRY_CHAT_CONNECTION
```

## B4. Invite Flow

Expected:

- Invite opens from topbar/member rail.
- Real backend invite call.
- Copyable invite link.
- Permission enforced by backend.
- Honest about Verse-scoped vs room-scoped.

Probe:

- Does invite sheet really call `/verses/:id/invites`?
- Does backend support expiry/max uses/recipient if UI exposes them?
- Does non-owner get locked/error behavior?
- Is room-scoped invite absent but honestly labeled?

## B5. Room CRUD

Expected:

- Create room.
- Edit room.
- Archive/delete if supported.
- Owner permission enforced.
- UI refreshes live room rail.

Probe:

- Endpoints exist.
- Schema supports fields shown in UI.
- UI only exposes supported fields.
- Archive behavior is safe.
- Last public room protection exists if claimed.

## B6. Channel CRUD

Expected:

- Create channel.
- Edit channel.
- Archive/delete if implemented.
- Owner permission enforced.
- New channel appears live with ID.
- Sending in new channel persists channel_id.

Probe:

- Endpoints exist.
- `DELETE /verses/:id/channels/:channelId` exists if report claims archive.
- Archived channel excluded from live list.
- Channel menu reachable from desktop/mobile.
- Slug conflicts handled.

---

# PART C — Permission, Visibility, Access

## C1. Role Model

Expected roles from blueprint:

```txt
Rora admin / platform support
Verse owner
room steward
channel moderator
member
visitor/requester
```

Probe actual repo support:

- Which roles are real?
- Which are conceptual?
- Which are deferred?
- Are UI labels truthful?
- Are missing steward/mod roles documented?

PASS only if implemented roles match claimed behavior. PARTIAL if owner/mod/member only.

## C2. Permission Enforcement

Expected:

- Backend is authority.
- Frontend only reflects/hides/helps.
- Unauthorized writes rejected backend-side.
- CRUD permissions enforced.
- Composer permissions enforced.

Probe:

- `_requireVerseOwner`, `_userCanReadVerse`, `checkChannelWriteAllowed`, or equivalents.
- Role resolution.
- Sheet gating.
- Restricted composer behavior.
- Tests for unauthorized actions.

## C3. Visibility Model

Blueprint states possible states:

```txt
public
members-only
invite-only
request-to-join
hidden
archived
```

Probe actual support:

- Which are schema-backed?
- Which are UI-backed?
- Which are backend-enforced?
- Which are deferred?
- Does UI avoid exposing fake unsupported states?

Expected likely outcome from reports:

```txt
public / members / private / archived = implemented
invite-only / request-to-join / hidden = deferred
```

Verify.

## C4. Access Request Flow

Expected after Phase 3 report:

- `verse_channel_access_requests` table.
- POST access request endpoint.
- PATCH owner resolve/deny/cancel endpoint.
- RequestAccessSheet posts real form.
- Owners can see/manage requests if claimed.

Probe:

- Does UI expose owner approval queue or only backend endpoint?
- Does requester see status?
- Does channel access actually use access-request state?
- Is access request tied to visibility/restricted composer?
- Mark PARTIAL if backend exists but product flow is incomplete.

---

# PART D — Setup, Suggestions, Read/Unread, Pins/Rules

## D1. Setup Checklist

Expected:

- Server-backed setup tasks.
- `verse_setup_tasks` table/helper.
- Completion persists.
- Tasks complete on real actions where obvious.
- UI does not rely on localStorage as authority.

Probe:

- Table/migration.
- Helper.
- Endpoint return 200 persisted true.
- Frontend still using localStorage?
- Does recipeState include setup_tasks?
- Do create room/channel/invite actions auto-complete relevant tasks?

Mark PARTIAL if completion persists but auto-completion/task generation remains manifest/local.

## D2. Suggested Objects

Expected:

- Suggested channels are room-aware or explicitly global.
- Accept creates live channel.
- Dismiss persists.
- Accepted/dismissed suggestions update UI and recipeState.
- Suggestions vary by mode/variant.

Probe:

- Accept endpoint.
- Dismiss endpoint/table.
- Frontend honors dismissed_suggestions.
- SuggestedCluster in variants.
- Does suggestion carry room context?
- Are suggestions generated from recipe config or hardcoded block props?

## D3. Read / Unread

Expected:

- `verse_chat_channel_reads`.
- Mark read on channel view/send.
- Channel unread dot.
- Room unread rollup.
- Per-user persistence.
- Tests cover read/unread.

Probe:

- Migration/table.
- RLS policy.
- Helper.
- Endpoint.
- recipeState latest_message_at.
- UI unread map.
- Time comparison correctness.
- Behavior for own messages vs others if applicable.
- Does opening a channel clear unread after successful POST or optimistic only?

Mark PARTIAL if no live DB test proves persistence.

## D4. Pins / Rules

Expected:

- Real pins/rules data.
- `verse_channel_pins` or equivalent.
- GET/POST/DELETE endpoints.
- Pinned strip renders.
- Pinned panel sheet works.
- Permission enforced.
- Rules channels have meaningful behavior.

Probe:

- Migration/table.
- RLS.
- Endpoints.
- UI strip.
- Pin creation UX.
- Unpin UX.
- Rules channel behavior.
- Does pinning actual messages work or only note pins?
- Does `message_id` unique constraint work with note pins? Check schema for nullable behavior.

Mark PARTIAL if only note pins exist but blueprint expects message pinning too.

---

# PART E — Design Primitive + Mode/Variant

## E1. Design Primitive Architecture

Expected:

```txt
builder_config.designProfile
→ recipe.allowedDesignControls
→ compiler validation
→ manifest.runtime.designTokens
→ Verse.jsx stamps tokens
→ blocks consume CSS vars
```

Probe:

- Schema / builder_config handling.
- Template schema.
- Diversity catalog allowed controls.
- Compiler resolveDesignProfile.
- Manifest output.
- Verse.jsx style application.
- CSS variable consumption.
- Aesthetic/predefined guard.

PASS only if end-to-end exists and invalid controls are blocked/dropped with warnings.

## E2. Design Customization UX

Expected:

- DesignCustomizeSheet exists.
- Owner can edit supported controls.
- Save path persists to builder_config or equivalent.
- Refetch/recompile updates tokens.
- Preview-only behavior honestly surfaced if save endpoint lacks support.

Probe:

- Does the sheet actually persist?
- Does `/verses/:id/admin/config` accept `builder_config.designProfile`?
- Does updating design trigger compiler/recompile?
- Are tokens updated without full reload?
- Is preview-only state honest?

Mark PARTIAL if compiler works but owner-facing persistence is incomplete.

## E3. Mode / Variant Separation

Expected:

```txt
archetype = chat_community
recipe = channel_hub
mode = small | medium | large
variant = public_community | private_club | creator_fan_hub | friend_group | study_project_group
```

Probe:

- diversityCatalog recipe shape.
- compiler input.
- variant gates allowed modes.
- warnings on invalid pair.
- starter resolution.
- manifest recipe fields.
- tests for all five pairs.

## E4. Per-Variant Product Differences

Expected variants differ by:

```txt
starter rooms/channels
visibility defaults
permission defaults
setup checklist
suggested objects
design profile defaults
navigation skin
member/profile density
owner control complexity
```

Probe each required pair:

```txt
Large / Public Community
Medium / Private Club
Large or Medium / Creator Fan Hub
Small / Friend Group
Medium / Study Project Group
```

For each, inspect:

- compiled rooms/channels count.
- starter names.
- default visibility/privacy.
- permission defaults.
- firstRunTasks/setup tasks.
- suggested cluster.
- design tokens/profile.
- navigation/density tokens.

Mark PARTIAL if differences are mostly cosmetic but not operational.

## E5. Mode Immutability / No Fake Migration

Expected:

- Variant settings cannot silently change scale mode.
- Friend Group cannot become Large.
- No casual mode migration toggle.
- Invalid mode produces warning and safe default.

Probe compiler warnings, UI/builder controls, tests, and docs.

---

# PART F — Member/Presence, Mobile/Tablet, Whole-Verse Boundary

## F1. Member / Presence Truth

Expected:

- `verse.members[]` live payload.
- Member rail consumes real memberships.
- Owners/mods/members grouped.
- Current user visible.
- No fake online/offline.
- Presence dots only when real signal exists.

Probe:

- backend membership query.
- entry payload.
- GET members endpoint.
- memberListBlock fallback behavior.
- Does fallback synthesize only owner/current user or fake list?
- Does UI falsely imply live presence?

## F2. Mobile / Tablet

Expected:

- Mobile drawer uses live rooms/channels.
- Mobile selection includes live channelId.
- Mobile send includes channel_id.
- Invite/settings reachable.
- Channel menu reachable.
- Tablet keeps rooms/channels/member surfaces reachable.
- No dead drawer items.

Probe:

- verseDrawerBlock.
- responsive CSS.
- Playwright mobile gate.
- Manual/screenshot if possible.
- Does Settings button do anything real?
- Does channel ⋯ menu work on mobile?

## F3. Whole-Verse Chat Boundary

Expected:

- Channel Hub landing resolves to messages/chat.
- Active room/channel unambiguous.
- Generic settings/profile reachable but secondary.
- Direct/deeper link pattern decided or explicitly deferred.

Probe:

- archetype defaultSurface.
- router behavior for `/verse/{slug}`.
- messages route.
- auto-bootstrap.
- direct channel URL support/defer status.

Mark PARTIAL if only implicit selection exists and no shareable room/channel URL exists.

---

# PART G — Backend / Schema / RLS / Migration Audit

## G1. Migration Completeness

Probe:

```txt
supabase/migrations/20260515000064_channel_hub_phase3_recipe_state.sql
```

Check:

- tables created:
  - verse_chat_channel_reads
  - verse_setup_tasks
  - verse_channel_pins
  - verse_dismissed_suggestions
  - verse_channel_access_requests
- foreign keys correct.
- indexes exist for common queries.
- RLS enabled.
- policies match intended access.
- service-role server paths not blocked.
- migration does not duplicate tables from v2 drift.

Important: earlier reports said some v2 DDL existed live but not in migrations. Verify whether this migration creates duplicates or assumes previous migration state.

## G2. Backend Routes

Inventory all new/claimed routes:

```txt
GET    /verses/:id/recipeState
GET    /verses/:id/members
POST   /verses/:id/channels/:channelId/read
GET    /verses/:id/channels/:channelId/pins
POST   /verses/:id/channels/:channelId/pins
DELETE /verses/:id/pins/:pinId
DELETE /verses/:id/channels/:channelId
POST   /verses/:id/suggestions/:slug/dismiss
POST   /verses/:id/channels/:channelId/accessRequests
PATCH  /verses/:id/accessRequests/:requestId
PATCH  /verses/:id/admin/config    # if design sheet uses it
```

For each:

```txt
handler exists?
controller binding exists?
auth required?
permission enforced?
model helper exists?
schema validation?
error handling?
tests?
```

## G3. RLS / Auth / Ownership

Check especially:

- pins select/insert/delete policies.
- reads RLS per user.
- access requests visibility owner vs requester.
- dismissed suggestions scoped to user or verse.
- setup tasks scoped to verse, owner, or user.
- whether service-role backend writes mask broken anon/JWT RLS.

Mark risks.

---

# PART H — Test Reality Audit

## H1. Backend Tests

Run if possible:

```bash
node backend-logic/tests/channelHubRuntimeContract.mjs
node backend-logic/tests/channelHubPhase2Contracts.mjs
node backend-logic/tests/channelHubPhase3Contracts.mjs
npm run check:syntax
```

Record exact output.

## H2. Frontend Tests

Run if possible:

```bash
cd rora-frontend
npm run build
npx playwright test tests/visual/channel-hub.spec.ts
```

If browser binaries are missing, report:

```txt
Playwright gates not executed in this audit environment.
```

Do not treat unrun tests as passing.

## H3. Live / Staging Probe

If environment permits, run a real end-to-end probe against local/staging Supabase.

Minimum live probe scenario:

```txt
1. Create/mint Channel Hub verse for each required variant if feasible.
2. Enter verse.
3. Confirm rooms/channels live.
4. Send message in channel A.
5. Switch to channel B and confirm no leak.
6. Create channel via sheet/backend.
7. Accept suggested channel.
8. Mark read/unread.
9. Pin a note/message.
10. Dismiss suggestion.
11. Create access request as non-owner if feasible.
12. Confirm member rail live data.
13. Update designProfile and verify tokens change.
14. Confirm Aesthetic Verse still renders.
```

If not feasible, say so.

---

# PART I — Final Product-Grade Decision

At the end, give an honest decision.

Use one:

```txt
GREEN — Blueprint substantially implemented; manual retest recommended before merge.
YELLOW — Strong progress but significant blueprint gaps remain.
RED — Reports overstate completeness; major blueprint systems missing/broken.
```

Do not use GREEN unless:

```txt
- all P0 product flows are implemented
- all claimed features have real repo evidence
- no fake persistence remains for core systems
- Phase 1 and Phase 2 still pass
- Phase 3 critical tests pass or limitations are small and documented
- Aesthetic/predefined regression risk is low
```

If Playwright or live DB tests could not run, default to YELLOW unless repo evidence is overwhelming and only environment setup blocked test execution.

---

## Final Directive

Audit Channel Hub against the complete Claude Design v3A blueprint.

The output should make it obvious:

```txt
what is fully implemented
what is partial
what is fake/deferred
what is unverified
what must be fixed before product-grade
what can wait until Phase 4
```

Be strict. The goal is to protect Rora from believing its own reports.

End.
