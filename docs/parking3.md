# Claude Code Phase 4 Prompt — Channel Hub Product-Grade Hardening + Adaptive Verse Command Panel Primitive

Version: 2026-05-15  
Branch context: `phase11ux/chat-community`  
Scope: Phase 4 hardening after Phase 1, Phase 2, Phase 3, and Codex blueprint compliance audit  
Primary source of truth: `CHANNEL_HUB_V3A_RECIPE_BLUEPRINT_UPDATE.md` + Codex compliance audit + repo truth  
Codex audit report: `docs/reports/channel_hub_v3a_blueprint_compliance_audit.md`  
Output report required: `docs/reports/channel_hub_phase4_product_grade_hardening_report.md`

---

## 0. Read This First

You are Claude Code.

This is a focused hardening pass, not a redesign pass.

Phases 1–3 made Channel Hub real enough to audit, but Codex found the recipe is **not product-grade yet**. The audit verdict was:

```txt
YELLOW — strong progress, but significant blueprint gaps remain.
```

Your job is to close the actual blockers, not add decorative features.

This pass has two missions:

```txt
Mission A:
  Fix the blueprint compliance gaps that block Channel Hub from being product-grade.

Mission B:
  Investigate and implement the first version of the Adaptive Verse Command Panel
  as a global primitive, because every Verse must have a command/control backbone.
```

Do **not** move to another recipe.  
Do **not** rewrite Channel Hub.  
Do **not** build voice/video/threads/reactions/analytics.  
Do **not** create fake UI states.  
Do **not** let a control appear implemented if it does not persist or affect real runtime state.

Repo truth beats this prompt. If repo truth conflicts with the audit or reports, follow the repo and explain the conflict.

---

## 1. Inputs To Read Before Editing

Read these first:

```txt
CHANNEL_HUB_V3A_RECIPE_BLUEPRINT_UPDATE.md
docs/reports/channel_hub_phase1_runtime_contract_report.md
docs/reports/channel_hub_phase2_actions_permissions_report.md
docs/reports/channel_hub_phase3_design_modes_maturity_report.md
docs/reports/channel_hub_v3a_blueprint_compliance_audit.md
docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md
docs/parkingLot.md
docs/parking2.md
```

Inspect repo truth around:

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
rora-frontend/src/blocks/features/actionSheetBlock.jsx
rora-frontend/src/blocks/features/channelListBlock.jsx
rora-frontend/src/blocks/features/channelStageBlock.jsx
rora-frontend/src/blocks/features/chatBlock.jsx
rora-frontend/src/blocks/features/chatroomRailBlock.jsx
rora-frontend/src/blocks/features/memberListBlock.jsx
rora-frontend/src/blocks/features/ownerSetupBlock.jsx
rora-frontend/src/blocks/features/restrictedComposerBlock.jsx
rora-frontend/src/blocks/features/suggestedChannelsBlock.jsx
rora-frontend/src/blocks/features/verseDrawerBlock.jsx
rora-frontend/src/blocks/features/verseStripBlock.jsx
rora-frontend/src/verse-channel-hub.css
rora-frontend/tests/visual/channel-hub.spec.ts

backend-logic/tests/channelHubRuntimeContract.mjs
backend-logic/tests/channelHubPhase2Contracts.mjs
backend-logic/tests/channelHubPhase3Contracts.mjs
```

Also search the repo for any existing command palette/panel/menu infrastructure:

```txt
command
commandPanel
command-palette
palette
shortcut
hotkey
global actions
quick actions
action registry
```

If such a system already exists, extend/adapt it instead of duplicating it.

---

## 2. Phase 4 Success Criteria

This pass should move Channel Hub from:

```txt
YELLOW — strong progress with significant gaps
```

to at least:

```txt
GREEN-CANDIDATE — blueprint-critical product flows implemented and verified,
manual founder retest recommended before final product-grade claim
```

Do **not** claim full product-grade unless all P0 blockers are fixed and verified.

This pass should make Channel Hub match the v3A blueprint **for the current intended scope**:

```txt
- live channel runtime contract
- channel-scoped messaging
- action sheets/control surfaces
- invite / room / channel CRUD
- permission/composer behavior
- setup checklist
- suggestions
- read/unread
- pins/rules
- member truth
- mobile/tablet usability
- whole-Verse chat boundary
- design primitive v1
- mode/variant separation
- adaptive command panel v1
```

This pass is **not** expected to complete future Phase 4+ items outside the blueprint scope, such as:

```txt
voice/video channels
threads
full reactions/attachments
full analytics
full auto-mod
full alternate navigation renderer family
full Aesthetic Verse conversion to Design Primitive
full admin portal integration inside the Verse runtime
```

If those remain deferred, that is acceptable only if they are clearly not represented as implemented.

---

## 3. High-Level Implementation Order

Do this in order:

```txt
0. Repo scan + implementation plan.
1. Fix failing read/unread UI and tests.
2. Add live/staging or strongest possible real-flow proof for channel_id persistence.
3. Make setup checklist server-backed in rendered UI.
4. Fix access request semantics and owner workflow.
5. Enforce channel read policy for pins/rules and recipeState pins.
6. Remove fake presence.
7. Prove design customization persistence/recompile/token refresh.
8. Fix or hide unsupported navigationSkin=tabs.
9. Deepen Design Primitive controls/presets/save path and connect it to the Command Panel.
10. Implement Adaptive Verse Command Panel primitive v1.
11. Run full tests and produce final report.
```

If Command Panel work reveals a shared primitive architecture that affects previous steps, design the integration carefully, but do not let the command panel delay the P0 gap fixes.

---

# PART A — P0 Product-Grade Gap Fixes

## A1. Fix Read/Unread Browser Behavior

Codex audit found:

```txt
Playwright failed:
phase3 — unread dot appears on inactive channel with newer messages and disappears after view

Failure:
No [data-role="channel-unread-dot"] element rendered.
```

Required behavior:

```txt
channel read marker updates on channel view/send
channel row shows unread state when inactive channel has newer message
room rail shows unread rollup
opening/switching to channel clears unread
read state persists backend-side
```

Investigate:

```txt
recipeState.latest_message_at shape
recipeState.reads shape
channelListBlock unreadMap timestamp comparison
active channel exclusion logic
data-role rendering
mockChannelHubApi fixture shape
markChannelRead optimistic update
POST /verses/:id/channels/:channelId/read behavior
```

Acceptance:

```txt
1. Failing Playwright gate passes.
2. Backend read-marker helper persists to verse_chat_channel_reads.
3. Room-level unread rollup renders correctly.
4. Unread dot clears after channel view.
5. Test covers both channel dot and room rollup.
```

---

## A2. Prove Live Channel-Scoped Messaging

Codex audit found live Supabase had:

```txt
active verse_chat_channels: 8
verse_chat_messages total: 26
messages_with_channel_id: 0
messages_without_channel_id: 26
```

This may be old data, but it means the live system does not prove the channel-scoped contract.

Required:

Create a real or staging E2E probe. Prefer a script that can be run manually against staging/local Supabase without destructive production behavior.

Minimum scenario:

```txt
1. Create or select a dedicated test Channel Hub Verse.
2. Resolve live room and live channel IDs.
3. Send message in channel A through the real backend endpoint.
4. Verify inserted row has channel_id IS NOT NULL.
5. Switch/send in channel B or fetch sibling channel.
6. Verify channel A message does not leak into channel B.
7. Clean up test data if safe, or clearly mark test records.
```

Deliverables:

```txt
backend-logic/tests/channelHubLiveRoundTrip.mjs
or
scripts/probes/channelHubLiveRoundTrip.mjs
```

Acceptance:

```txt
- Script runs against configured env.
- It refuses to run against production unless explicitly allowed.
- It prints channel_id persistence proof.
- Report includes output or reason it could not be run.
```

If live/staging env is unavailable, create the script and mark live execution as required before merge. Do not call it fully verified until it actually runs.

---

## A3. Make Setup Checklist Server-Backed In Rendered UI

Codex audit found:

```txt
verse_setup_tasks table/helper exists,
but OwnerSetupBlock still uses localStorage as active done-state source.
```

Required behavior:

```txt
OwnerSetupBlock consumes recipeState.setup_tasks or a hydrated server done map.
localStorage may remain only as emergency fallback, not authority.
COMPLETE_SETUP_TASK persists server-side.
real actions can auto-complete obvious setup tasks where safe.
UI reflects server state after refresh.
```

Investigate:

```txt
ownerSetupBlock.jsx
recipeState fetch in verseNav
completeVerseSetupTaskHandler
upsertVerseSetupTask helper
firstRunTasks from manifest.recipe.firstRunTasks
```

Acceptance:

```txt
1. Setup task completion POST is asserted in Playwright.
2. UI done state comes from recipeState.setup_tasks.
3. Reload/refetch preserves completed tasks without localStorage.
4. localStorage fallback is explicitly degraded/offline-only if kept.
5. Report lists which tasks auto-complete from real actions and which remain manual.
```

---

## A4. Fix Access Request Product Semantics

Codex audit found:

```txt
Access requests persist,
but approval does not grant channel access or feed a visible owner approval workflow.
```

You must decide and implement one of two valid product truths.

### Option A — Access Requests Are Owner Notifications Only

If this is chosen:

```txt
- Rename/copy should make it clear: "request sent to owner" not "access granted."
- Approval/deny should be owner workflow only.
- Do not imply backend read/write policy changes.
- Restricted composer should say request has been sent and owner must invite/change visibility.
```

### Option B — Access Requests Grant Access

If this is chosen:

```txt
- Approved requests must be considered by channel read/write access checks.
- Backend policy helpers must check approved access requests.
- Frontend should show requester status.
- Owner must have visible queue/surface to approve/deny.
```

Preferred for Channel Hub v3A:

```txt
Option B if feasible without large schema churn.
Option A if permission integration is too risky for this pass.
```

Either way, no fake access control.

Required owner workflow:

```txt
- visible owner access-request queue or sheet
- owner can approve/deny/cancel where supported
- requester can see pending/approved/denied state where relevant
```

Acceptance:

```txt
1. RequestAccessSheet posts real request.
2. Owner can see pending requests in a real UI surface.
3. Approval/deny has a real effect matching chosen product truth.
4. Tests cover requester + owner paths.
5. Report states Option A or B clearly.
```

---

## A5. Filter Pins/Rules By Channel Policy

Codex audit found:

```txt
Pins/rules exist,
but recipeState and pin endpoints use verse-level read checks,
so restricted-channel pins may leak to members.
```

Required:

```txt
recipeState.pins must filter pins by channels the current user can read.
GET /channels/:channelId/pins must enforce channel read policy.
PinnedPanelSheet must only show pins user can read.
Pinned strip must not reveal restricted-channel data.
```

Investigate:

```txt
listVerseRecipeState handler
listVerseChannelPinsHandler
isReadAllowedForChannel
channel read policies
verse_channel_pins table
channelStageBlock pin filtering
```

Acceptance:

```txt
1. Non-owner/member cannot fetch pins from owner-only/mod-only channel.
2. recipeState omits pins for unreadable channels.
3. Owner can see owner-only pins.
4. Tests cover policy leak prevention.
```

---

## A6. Remove Fake Presence

Codex audit found:

```txt
member rail injects current user with presence: "online" when missing.
```

Required:

```txt
current user can be visible,
but presence must be null/undefined unless real presence signal exists.
no fake online/offline grouping.
presence dot only when member.presence comes from real source.
```

Acceptance:

```txt
1. current user fallback has no presence value.
2. member rail does not render online dot for synthetic rows.
3. tests cover no fake presence.
```

---

## A7. Prove Design Customization Persistence

Codex audit found:

```txt
Compiler token path exists,
but owner-facing design save/recompile/token refresh is not proven.
```

Required behavior:

```txt
owner changes design controls
→ PATCH/admin config or equivalent persists builder_config.designProfile
→ compiler/recompile resolves new runtime.designTokens
→ Verse.jsx applies new CSS vars
→ visible UI changes or CSS vars change in DOM
```

Investigate:

```txt
DesignCustomizeSheet
PATCH /verses/:id/admin/config
admin config merge/recompile behavior
compiler resolveDesignProfile
Verse.jsx designStyle
```

Acceptance:

```txt
1. Design sheet submits supported controls.
2. Backend persists designProfile.
3. Recompile emits updated manifest.runtime.designTokens.
4. Frontend refresh applies new CSS custom properties.
5. Test asserts CSS variable change before/after.
6. If save endpoint cannot support this yet, implement minimal safe backend support.
```

---

## A8. Fix Or Hide `navigationSkin = tabs`

Codex audit found:

```txt
tabs is accepted as a navigation skin,
but there is no real tabs renderer.
```

Required:

Choose one:

```txt
Option A: Implement a real tabs renderer for the supported surfaces.
Option B: Remove/disable tabs from allowedDesignControls until implemented.
Option C: Keep tabs as future but compiler rejects it with warning.
```

Preferred for this pass:

```txt
Option B or C unless tabs can be implemented safely without layout churn.
```

Acceptance:

```txt
No accepted design control should silently render as something else.
```

---

---

# PART B2 — Deepen Design Primitive During Phase 4

## B2.1 Why This Is Worth Doing Now

Since Phase 4 is already touching product-grade polish and the Adaptive Verse Command Panel, also deepen the Design Primitive enough that it stops being merely a compiler-token proof and becomes a credible owner-facing customization primitive.

Do **not** turn this into an infinite theme-builder. The goal is controlled, recipe-safe customization that proves Rora can generate visually distinct Verses without breaking their structure.

The Design Primitive should mature from:

```txt
validated token emission
```

into:

```txt
validated token emission
+ owner-facing save/recompile path
+ richer recipe-safe controls
+ variant-aware presets
+ preview/apply/reset behavior
+ command-panel access
+ tests proving persistence and visual difference
```

This is still Design Primitive v1 / v1.5, not a full visual builder.

---

## B2.2 Design Primitive Product Contract

The Design Primitive must support this contract:

```txt
variant design defaults
+ owner design overrides
+ recipe allowedDesignControls
+ mode constraints
→ compiler validation
→ resolved designProfile
→ runtime designTokens
→ Verse root CSS variables
→ blocks render safely
```

The owner must be able to:

```txt
open Customize Design
preview changes
save changes
reset to variant default
see invalid choices rejected or disabled
see the Verse update after save/recompile/refetch
```

The system must prevent:

```txt
unsupported controls being accepted
unsafe URLs
broken contrast presets
controls that silently render as something else
recipe-breaking layout changes
mode-breaking navigation changes
```

---

## B2.3 Deepen Allowed Design Controls

Investigate the current `allowedDesignControls` and expand only where safe.

Target controls for Channel Hub Phase 4:

### Core Identity

```txt
palette
accent
surface
typography
density
banner
background
```

### Layout / Navigation

```txt
navigationSkin
roomRailStyle
channelRowStyle
memberRailStyle
surfaceDepth
panelDensity
topbarStyle
drawerStyle
```

### Chat Experience

```txt
composerStyle
messageBubbleStyle
messageSpacing
pinnedStripStyle
rulesStripStyle
emptyStateStyle
unreadBadgeStyle
```

### Member/Profile Surface

```txt
memberAvatarStyle
memberGroupingStyle
profileChipStyle
roleBadgeStyle
```

### Motion / Effects

```txt
motionIntensity
blurLevel
shadowLevel
borderRadius
```

Do not implement every control as a full renderer if unsafe. But do not leave declared controls as fake. For each control:

```txt
implemented with visible effect
OR rejected/disabled by compiler/UI
OR deferred and removed from allowed controls
```

No “accepted but silently behaves like default” nonsense. The machines do not get to cosplay.

---

## B2.4 Add Design Presets

Add recipe-safe design presets that owners can choose quickly.

Suggested Channel Hub presets:

```txt
rora_default
midnight_lounge
neon_terminal
soft_private_club
creator_stage
study_focus
cozy_friend_group
minimal_mono
```

Each preset should define:

```txt
palette
accent
surface
typography
density
railStyle
channelRowStyle
memberRailStyle
composerStyle
messageBubbleStyle
pinnedStripStyle
emptyStateStyle
motionIntensity
```

Presets should be variant-aware:

```txt
Public Community → clearer density, stronger rail hierarchy
Private Club → warmer surface, softer member rail
Creator Fan Hub → stronger creator/stage accent
Friend Group → cozy/rounded, lower density
Study Project Group → minimal, readable, lower motion
```

Acceptance:

```txt
1. Presets compile into designProfile/designTokens.
2. Owner can apply preset from DesignCustomizeSheet.
3. Reset returns to variant designDefaults.
4. Two presets produce visibly different CSS variable output.
5. Presets do not alter mode or recipe structure.
```

---

## B2.5 Improve DesignCustomizeSheet

The existing design sheet should become a real owner control surface, not just a field list.

Required improvements:

```txt
preview current design values
apply preset
edit individual supported controls
reset to variant default
save to backend
show validation errors
show unsupported/deferred controls disabled with reason
show whether changes are preview-only or persisted
```

If possible:

```txt
live preview before save
```

But if live preview complicates state too much, implement:

```txt
safe saved update + refetch/recompile
```

Acceptance:

```txt
1. Design sheet opens from verse strip and command panel.
2. Owner can choose a preset.
3. Owner can edit at least accent / palette / surface / density / typography / rail style.
4. Save persists to builder_config.designProfile.
5. Recompile/refetch updates manifest.runtime.designTokens.
6. CSS variables on verse surface visibly change.
7. Invalid values are rejected before they touch renderer.
8. Non-owner cannot save design.
```

---

## B2.6 Token Model Refinement

Audit current token map and normalize it.

Token groups should be readable and future-proof:

```txt
color.*
surface.*
text.*
border.*
radius.*
shadow.*
blur.*
density.*
layout.*
navigation.*
chat.*
member.*
motion.*
```

If current CSS variable names are flat `--rora-*`, keep them for compatibility, but create a clear mapping in compiler code:

```txt
resolvedDesignTokens.semantic
resolvedDesignTokens.cssVars
```

Only implement this split if it is low-risk. Otherwise document it as the next cleanup. Do not break existing CSS token consumption.

Acceptance:

```txt
design token output is documented
token names are consistent
fallback defaults exist
unknown token keys do not break render
Aesthetic/predefined Verses unaffected
```

---

## B2.7 Contrast / Safety Validation

Add lightweight validation so owners cannot make unreadable Verses.

Minimum:

```txt
accent must be valid hex
banner/background URL must be http(s) only
surface preset must be allow-listed
density must be allow-listed
typography must be allow-listed
motion/blur/shadow/radius must be allow-listed
```

Preferred if simple:

```txt
contrast check for accent/text combinations
warn or reject low-contrast combinations
```

Do not overbuild full WCAG tooling if it slows the hardening pass. But add enough guardrails that the system is recipe-safe.

---

## B2.8 Connect Design Primitive To Command Panel

The Adaptive Verse Command Panel must expose:

```txt
Customize Design
Apply Design Preset
Reset Design To Variant Default
Open Design Help / What can I customize?
```

Permission rules:

```txt
owner can open/save
non-owner can view disabled Customize Design command with reason,
or not see it depending on chosen UX
backend remains authority
```

The command panel should use the same `OPEN_DESIGN_CUSTOMIZE_SHEET` intent and not duplicate design logic.

---

## B2.9 Tests For Deepened Design Primitive

Add/update tests:

```txt
1. Design sheet opens from visible trigger.
2. Design sheet opens from command panel.
3. Owner applies preset and save calls backend.
4. Save updates builder_config.designProfile or equivalent.
5. Recompile/refetch updates manifest.runtime.designTokens.
6. CSS custom property changes on verse surface.
7. Reset to variant default works.
8. Invalid accent / unsafe banner URL rejected.
9. Non-owner cannot save design.
10. Unsupported controls are not accepted silently.
11. navigationSkin=tabs is either truly rendered or rejected/hidden.
12. Aesthetic/predefined Verse unaffected.
```

Backend/compiler tests:

```txt
1. every preset compiles.
2. every allowed control either maps to tokens or is explicitly deferred.
3. invalid controls emit warnings and are dropped.
4. preset + owner override merge order is correct:
   variantDefaults < preset < ownerOverrides
5. mode constraints still apply after design changes.
```

---

## B2.10 Report Requirements For Design Primitive

In the Phase 4 report, include:

```txt
Design Primitive changes:
- controls added
- controls removed/deferred
- presets added
- token mapping
- validation rules
- owner save path
- preview/reset behavior
- command panel integration
- tests run
- remaining design gaps
```

Also explicitly answer:

```txt
Can a non-technical owner make two Channel Hub Verses look and feel distinct
without breaking the recipe?
```

If the answer is not fully yes, explain what remains.

# PART B — Adaptive Verse Command Panel Primitive

## B1. Why This Is Non-Negotiable

Every Verse must have a command panel.

This is not a nice-to-have. The command panel is the backbone of each individual Verse because every Verse is supposed to be a domain the owner controls.

A Verse without a command panel is just a page with buttons scattered around. That defeats the point of owning a Verse.

The command panel should become an adaptive global primitive:

```txt
Adaptive Verse Command Panel
= a manifest-aware, permission-aware, recipe-aware control surface
that permanently attaches to each Verse runtime and exposes the actions,
navigation, setup, owner controls, member controls, support status,
and recipe-specific capabilities available in that Verse.
```

It should not be Channel Hub-only.

Channel Hub should be the first serious implementation target.

---

## B2. Investigation First

Before implementing, scan the repo for existing command/palette/action systems.

Search:

```txt
command
commandPanel
command-palette
palette
shortcut
hotkey
global action
quick action
action registry
overlay command
```

If a command system already exists:

```txt
- reuse/adapt it
- do not create duplicate command infrastructure
```

If none exists:

```txt
- build a minimal global primitive v1
- attach it to Verse runtime
- integrate it with existing overlayOverride/actionSheet/intent pipeline
```

---

## B3. Command Panel Primitive Definition

The Command Panel should be:

```txt
global primitive
manifest-aware
recipe-aware
permission-aware
context-aware
searchable
keyboard accessible
mobile accessible
connected to existing intents/action sheets
```

It should ingest:

```txt
compiled_payload / manifest
manifest.recipe
manifest.runtime
routeState
active room/channel
rawPayload.verse
current user role / membership
available global primitives
recipe-declared commands
block-declared commands where practical
supportState
setup state
recipeState
```

It should output:

```txt
command groups
visible commands filtered by permission/context
disabled commands with reasons where useful
intent dispatch payloads
navigation targets
action sheet openings
status/help entries
```

---

## B4. Where It Should Attach

Command panel should attach permanently to the Verse runtime, not to one block.

Preferred architecture:

```txt
Verse.jsx
└── VerseCommandProvider / CommandPanelHost
    ├── reads manifest/runtime/routeState/user role
    ├── gathers recipe commands
    ├── gathers active context commands
    ├── opens as overlay/panel
    └── dispatches through existing handleIntent/onIntent
```

It can reuse:

```txt
overlayOverride
ActionSheet primitive
CLOSE_OVERLAY
VerseNav intent system
existing topbar/strip buttons
```

Do not create a separate modal world if overlayOverride works.

---

## B5. Command Panel Opening Surfaces

At minimum:

```txt
keyboard: Cmd/Ctrl+K
visible button in Verse topbar / verse strip
mobile drawer command button
owner/admin control entry
```

If there is no topbar for a Verse, provide a small command trigger through the Verse runtime shell.

Accessibility:

```txt
role="dialog"
aria-modal when open
focus trap or sane focus behavior
search input auto-focused
Escape closes
keyboard navigation where feasible
```

---

## B6. Command Panel v1 Command Groups

For Channel Hub, include at minimum:

### Navigation

```txt
Go to room
Go to channel
Open rules
Open pinned
Open members
Open settings
```

### Communication

```txt
Focus composer
Invite members
Request access
```

### Owner / Steward Controls

```txt
Create room
Edit current room
Create channel
Edit current channel
Archive current channel
Open access requests
Open setup checklist
Customize design
```

### Setup

```txt
Complete setup task
Open next setup task action
Accept suggested channel
Dismiss suggested channel
```

### Moderation / Safety / Support

```txt
View support state
Report issue / contact support if existing route supports it
Open moderation/access queue if implemented
```

### Recipe / Verse Identity

```txt
View Verse info
Copy invite / share link
Open command help
```

### Future/Disabled Commands

Only show if useful, and disabled with reason:

```txt
Reactions
Attachments
Status board
Voice/video
Threads
```

Do not display future commands as if live.

---

## B7. Command Source Model

Commands should come from a layered registry:

```txt
global commands
+ primitive commands
+ recipe commands
+ block/context commands
```

Minimum implementation:

```txt
commandRegistry.js
getVerseCommands({ manifest, routeState, recipeState, rawPayload, role })
returns normalized commands:
{
  id,
  label,
  group,
  keywords,
  intent,
  payload,
  enabled,
  disabledReason,
  requiredRole,
  source,
}
```

For Channel Hub, recipe commands may be hardcoded initially in a `channelHubCommands` provider, but the architecture should be ready for future recipes.

---

## B8. Permission Filtering

The command panel must not become a privilege bypass.

Required:

```txt
owner-only commands hidden or disabled for non-owner
member commands visible to members
requester commands visible only when access is blocked
backend remains authority
disabled commands explain why
```

Acceptance:

```txt
non-owner cannot execute create room/channel/archive/customize design commands
owner can see owner command group
member sees navigation/composer/invite/request commands only where allowed
```

---

## B9. Command Panel + Action Sheets

Where possible, commands should call existing intents rather than duplicating logic:

```txt
Invite members → OPEN_INVITE_SHEET
Create room → OPEN_CHATROOM_CREATE_SHEET
Create channel → OPEN_CHANNEL_CREATE_SHEET
Edit room → OPEN_ROOM_EDIT_SHEET
Edit channel → OPEN_CHANNEL_EDIT_SHEET
Open pinned → OPEN_PINNED_PANEL
Customize design → OPEN_DESIGN_CUSTOMIZE_SHEET
Request access → REQUEST_CHANNEL_ACCESS
Focus composer → FOCUS_COMPOSER
Go to channel → JUMP_TO_CHANNEL / SELECT_CHANNEL
```

The command panel is not a new CRUD system. It is a unified command/control layer over the existing action/intent system.

---

## B10. Manifest / Recipe Integration

For v1, Channel Hub commands may be registered in frontend code.

But the architecture should point toward manifest-driven commands:

```txt
manifest.runtime.commandPanel = {
  enabled: true,
  trigger: true,
  groups: [...],
  recipeCommands: [...]
}
```

If safe in this pass, compiler should emit a minimal commandPanel declaration for Channel Hub.

If not safe, document it as the next extraction step.

The long-term goal:

```txt
Each recipe declares command capabilities.
Compiler emits command metadata.
Verse runtime adapts the command panel to the active Verse.
```

---

## B11. Tests For Command Panel

Add tests for:

```txt
1. Cmd/Ctrl+K opens command panel.
2. Topbar/verse-strip command button opens panel.
3. Search filters commands.
4. Owner sees create room/channel/customize design commands.
5. Non-owner does not execute owner-only commands.
6. Create channel command opens existing create channel sheet.
7. Open pinned command opens pinned panel.
8. Customize design command opens design sheet.
9. Mobile drawer exposes command panel trigger.
10. Aesthetic/predefined Verse either gets safe minimal command panel or is explicitly excluded with no regression.
```

Important: since every Verse should eventually have a command panel, do not permanently exclude predefined Verses. If v1 only wires self-verses, report that as partial and define the next step.

---

# PART C — Additional Product-Grade Fixes

## C1. Owner Access Queue

If access requests exist, owner needs a visible surface.

Implement either:

```txt
Access Requests sheet
or
Command Panel group: Access Requests
or
Pinned/Status panel section
```

Required:

```txt
owners can view pending requests
owners can approve/deny/cancel
requester status updates
approval behavior matches chosen Option A or B from A4
```

---

## C2. Setup Task Auto-Completion

Where safe, wire obvious setup tasks to real actions:

```txt
create first room → complete create-room task
create first channel → complete create-channel task
invite created → complete invite-members task
design saved → complete customize-design task
rules/pin created → complete rules/pins task
```

Do not overfit task keys. Use known recipe task keys from manifest and report unmapped tasks.

---

## C3. Pin Actual Messages Or Clearly Scope Pins To Notes/Rules

If blueprint expects pinned messages and current implementation only supports note/rule pins, choose:

```txt
Option A: implement pin actual message from message row/action
Option B: explicitly label current v1 as Pinned Notes / Rules, not message pinning
```

Preferred:

```txt
Implement actual message pinning if message actions infrastructure exists.
Otherwise label v1 honestly and defer message-row action menu.
```

---

## C4. Channel Archive Slug Behavior

Codex audit found archived channel slug reuse may be blocked because lookup may not filter active channels.

Investigate:

```txt
getVerseChannelByRoomAndSlug
archiveVerseChannel
createVerseChannel
unique indexes
```

Decide intended behavior:

```txt
Option A: archived slugs remain reserved.
Option B: archived channels no longer block slug reuse.
```

Report and test whichever is intended.

---

# PART D — Tests Required

## D1. Existing Tests

```bash
node backend-logic/tests/channelHubRuntimeContract.mjs
node backend-logic/tests/channelHubPhase2Contracts.mjs
node backend-logic/tests/channelHubPhase3Contracts.mjs
npm --prefix backend-logic run check:syntax
cd rora-frontend && npm run build
cd rora-frontend && npx playwright test tests/visual/channel-hub.spec.ts
```

The failing read/unread gate must pass.

## D2. New Phase 4 Tests

Add tests for:

```txt
1. read/unread dot renders and clears.
2. live/staging channel_id round trip script exists and/or passes.
3. setup checklist uses server recipeState, survives reload/refetch.
4. access request owner queue exists and approve/deny behavior matches chosen model.
5. pins/rules are filtered by channel read policy.
6. synthetic current user row does not fake presence.
7. design customization save changes emitted design tokens / CSS variables.
8. tabs skin is rejected/hidden or truly rendered.
9. command panel opens via Cmd/Ctrl+K.
10. command panel opens from visible trigger.
11. command panel command opens create channel sheet.
12. non-owner cannot execute owner commands through command panel.
13. mobile exposes command panel trigger.
14. Aesthetic/predefined regression still passes.
```

---

# PART E — Deliverables

Produce:

```txt
docs/reports/channel_hub_phase4_product_grade_hardening_report.md
```

The report must include:

```txt
1. Summary
2. Files changed
3. P0 gap fixes
4. Read/unread fix details
5. Live/staging channel_id proof details
6. Setup checklist server-state details
7. Access request semantics decision and implementation
8. Pins/rules channel-policy filtering
9. Fake presence removal
10. Design customization persistence proof
11. navigationSkin=tabs decision
12. Command Panel primitive architecture
13. Command sources/groups/permissions
14. Command Panel tests
15. Tests added/updated
16. Tests run and results
17. Aesthetic/predefined regression status
18. Remaining deferrals
19. Whether Channel Hub now matches the v3A blueprint for current intended scope
20. Whether Channel Hub is ready for manual founder acceptance retest
21. Whether Channel Hub is product-grade or still GREEN-CANDIDATE/YELLOW
```

---

# PART F — Final Hard Constraints

```txt
- Do not break Phase 1 channel-scoped messaging.
- Do not break Phase 2 action sheets/CRUD.
- Do not break Phase 3 compiler design/mode/variant contracts.
- Do not fake persistence.
- Do not fake presence.
- Do not expose owner commands to non-owners through command panel.
- Do not let pins/rules leak from unreadable channels.
- Do not leave setup checklist localStorage-authoritative.
- Do not accept design controls that render as a different control.
- Do not claim live proof unless it ran live/staging.
- Do not regress Aesthetic/predefined Verse.
- Do not start a new recipe in this pass.
```

---

## Final Directive

Implement Phase 4:

```txt
Close the Codex audit's product-grade blockers.
Add the Adaptive Verse Command Panel primitive v1.
Verify Channel Hub against the full v3A blueprint.
Produce a report that clearly states whether Channel Hub is product-grade,
GREEN-candidate, or still YELLOW.
```

This pass should be enough to make Channel Hub finally match the v3A blueprint **for its current intended scope**, assuming the fixes pass real tests and live/staging probes.

If any blocker remains, do not call it product-grade. Name the blocker clearly.

End.
