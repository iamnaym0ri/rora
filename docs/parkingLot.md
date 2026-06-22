# RORA VERSE RESOURCES

# PHASE R0 — CONTEXT GATHERING + INTEGRATION MAP

# Agent: Codex

# Mode: Deep repo audit, architecture discovery, reasoning report

# Scope:

# Context gathering only

# No implementation

# No schema changes

# No migrations

# No production writes

# No UI rebuild

# Output:

# docs/reports/platform-context/verse-resources-current-state-report.md

---

## 0. ABSOLUTE INSTRUCTION

You are not implementing Verse Resources yet.

You are the only repo-aware intelligence source for the next major Rora platform system.

Your task is to inspect the current repo deeply, reason about what already exists, identify every resource-like system, and produce a report that will let the architecture lead design the Verse Resources system safely.

Do not change code.
Do not create migrations.
Do not add routes.
Do not alter tests.
Do not create resources.
Do not run production write probes.
Do not design final architecture as if you already know the answer.
Do not assume the word "resource" already means one thing in the repo.

You are gathering truth.

Your report must answer:

* What already exists that behaves like a Verse resource?
* What should become part of a unified Verse Resources layer?
* What should remain recipe-specific?
* What data models / APIs / UI surfaces already exist?
* Where would Verse Resources plug into the current architecture?
* What risks or collisions must the future architecture avoid?
* What minimum architecture seems safest based on repo truth?

You are allowed and expected to reason. Do not merely list files.

If you see a better direction than the instructions predict, explain it clearly with evidence.

---

## 1. CURRENT PLATFORM CONTEXT

Rora has recently completed several major reconstruction phases.

Assume the current repo includes these newer systems:

### Command Panel

The Command Panel is now the certified global owner control brain for self-made verses.

It includes sections such as:

* Overview
* Recipe Controls
* Analytics
* Support
* Members
* Moderation
* Design
* Setup
* Diagnostics

It has:

* recipe-aware command providers
* live recipe context
* member/subaccount directory
* role-aware controls
* support truth
* command panel setup handoff
* global launcher

Verse Resources will likely need a Command Panel section or integration point.

### Verse Studio / Verse Creator

The Verse Creator has been rebuilt into Verse Studio.

It is now:

* catalog-driven
* recipe-aware
* preview-driven
* dynamic for future recipes
* connected to Command Panel Setup after create
* visually aligned to Rora dark theme

Verse Resources should eventually be explainable inside Verse Studio, but the creator should not become a full resource manager.

### Recipes

Current important recipes:

* Channel Hub
* Hearth
* Open Hours

Hearth and Open Hours are Hybrid Club soft-presence recipes.

Hearth includes:

* always-on prompt
* ambient mood
* presence traces
* drops/pins
* host stewardship
* support/analytics/moderation hooks

Open Hours includes:

* cadence-driven rituals
* live prompt/ritual lifecycle
* response stream
* archive
* streaks/rhythm
* featured responses
* broadcast sampling
* scheduler/reminder truth

Channel Hub includes:

* rooms/channels
* member accounts
* moderation/reporting
* access/community management

Verse Resources must fit all current recipes and future recipes.

---

## 2. WHAT VERSE RESOURCES MEANS, PROVISIONALLY

Do not treat this as final architecture. Treat this as the hypothesis to test against repo truth.

A Verse Resource is likely a first-class object owned by a Verse.

Possible examples:

* files
* images
* links
* docs
* guides
* reference material
* shared assets
* pinned artifacts
* room materials
* ritual materials
* archive resources
* recipe assets
* collections
* boards
* media
* attachments
* imported content
* member-contributed artifacts
* owner-managed launch materials

Core idea:

A resource belongs to a Verse, has a type, lifecycle, permissions, moderation state, routing/display rules, analytics, and possible recipe associations.

But you must verify whether this concept already partially exists under other names.

---

## 3. WHY THIS AUDIT MATTERS

Verse Resources is a major platform system.

It is not just "upload files."

If built badly, the platform may end up with duplicated concepts:

* resources
* assets
* media
* files
* attachments
* drops
* pins
* boards
* archives
* saved content
* prompt materials
* featured items
* support artifacts

all doing overlapping jobs.

Your job is to prevent that.

This audit must discover the existing terrain before architecture is designed.

---

## 4. PRIMARY QUESTIONS TO ANSWER

Your final report must answer these questions clearly.

### 4.1 Existing resource-like objects

What already exists in the repo that behaves like a resource?

Search for and inspect:

* posts
* media
* files
* uploads
* attachments
* assets
* saved content
* bookmarks
* boards
* collections
* drops
* pins
* prompts
* prompt responses
* traces
* archive items
* featured responses
* links
* docs
* guides
* rooms
* channels
* support artifacts
* reports
* moderation targets
* analytics events

For each, answer:

* what table/model backs it?
* what route/service manages it?
* who owns it?
* is it verse-scoped?
* is it recipe-scoped?
* is it user/subaccount-scoped?
* does it have permissions?
* does it have lifecycle states?
* does it have moderation/reporting?
* does it have analytics?
* does it appear in runtime UI?
* does it appear in Command Panel?
* should it be unified under Verse Resources, linked to Verse Resources, or kept separate?

### 4.2 Current data model

Find all tables/schema/migrations/models that may matter.

Search:

* resource
* asset
* media
* file
* upload
* attachment
* saved
* board
* collection
* drop
* pin
* archive
* featured
* prompt
* trace
* moderation
* report
* analytics
* event
* support

Map:

* table names
* key columns
* foreign keys
* indexes
* status/lifecycle columns
* ownership columns
* verse_id usage
* verse_type/verse_key legacy usage
* recipe_instance_id usage
* subaccount usage
* soft-delete/archive fields

Flag anything still key-first instead of instance-native.

### 4.3 Existing APIs and services

Find all routes/services that create, list, update, delete, archive, pin, feature, upload, save, report, or moderate resource-like objects.

For each route/service, capture:

* path
* method
* auth/role gate
* request shape
* response shape
* table/model touched
* runtime consumer
* owner/admin consumer
* moderation/analytics side effects

Especially inspect:

* verseController
* verseService
* moderation services
* analytics/event services
* support catalog/services
* prompt/hearth/open-hours services
* channel hub services
* upload/media services if present

### 4.4 Frontend surfaces

Find where resource-like objects appear in the UI.

Inspect:

* Verse runtime components
* Channel Hub components
* Hearth components
* Open Hours components
* Command Panel components
* Action sheets
* Verse Studio
* Main / saved content / profile activity surfaces

For each surface:

* what object type is displayed?
* what actions exist?
* is it owner-only, member-safe, or public?
* is there routing/deep-linking?
* does the UI assume a specific recipe?
* could it become a generic resource surface?

### 4.5 Command Panel integration points

The future system likely needs Command Panel integration.

Inspect:

* command panel sections
* command providers
* action sheets
* support/status sheets
* analytics sheets
* member/moderation sheets
* setup checklist
* diagnostics

Answer:

* where should a Resources section fit?
* are sections extensible already?
* are command providers recipe-aware enough?
* can resources be added as a default global section?
* should recipes add resource-specific commands?
* how should resource actions be role-gated?
* what existing sheet patterns should be reused?

### 4.6 Verse Studio integration points

Verse Studio should eventually explain resource capabilities during creation.

Inspect current builder catalog/capability system.

Answer:

* does catalog already expose resource-like capabilities?
* where should a `resources` capability live?
* how would recipe cards show resource support?
* how would previews show resource use?
* which choices should be launch-time vs later Command Panel setup?
* should resources be created during verse creation, or only after creation?

### 4.7 Recipe integration

For each current recipe, answer how resources could fit.

#### Hearth

Potential resource roles:

* pinned guide
* room materials
* shared drops
* prompt context
* soft archive artifacts
* owner-curated links/docs

Questions:

* how do drops/pins currently work?
* are Hearth drops already resources in spirit?
* should drops become resources or stay separate?
* should a resource be pinnable into Hearth?
* should prompt materials attach to resources?

#### Open Hours

Potential resource roles:

* ritual materials
* weekly packet
* archive resource
* featured response artifact
* cadence-related prep materials

Questions:

* how do archive/streak/featured systems currently work?
* should featured responses become resources?
* should ritual packets be resources?
* should resources attach to cadence runs?

#### Channel Hub

Potential resource roles:

* channel files
* room guides
* pinned docs
* shared links
* onboarding material

Questions:

* are rooms/channels already resource containers?
* does Channel Hub have existing file/media/attachment behavior?
* should resources attach to rooms/channels?

### 4.8 Moderation and safety

Resources must be moderatable.

Inspect:

* report schemas
* moderation queues
* abuse review
* hidden/removed states
* owner/mod tools
* policy enforcement
* safety floor
* audit history

Answer:

* can existing moderation target arbitrary resource ids?
* are target_type values extensible?
* does report schema allow new target types?
* what would be required to report/hide/remove a resource?
* how should resource moderation appear in Command Panel?

### 4.9 Analytics and events

Resources should eventually have analytics.

Inspect:

* event services
* analytics tables
* user_verse_activity_events
* verse_hub_events
* support telemetry
* command execution telemetry
* activity/profile feeds

Answer:

* where should resource views/opens/downloads/pins be tracked?
* are events instance-native or key-first?
* does analytics currently support custom event types?
* where would resource analytics appear in Command Panel?

### 4.10 Search/indexing/discovery

Resources may need search.

Inspect:

* search services
* recommendation service
* saved content
* content delivery
* index jobs
* profile activity
* explore/recommendation surfaces

Answer:

* is there existing search/indexing infrastructure?
* can resources be searched within a verse?
* should resources appear in global discovery?
* should they be private to a verse by default?
* how should saved content relate to resources?

### 4.11 Upload/storage/media

If repo has upload/media systems, inspect deeply.

Search:

* upload
* storage
* file
* media
* image
* mime
* signed url
* thumbnail
* avatar
* banner
* CDN
* Supabase storage

Answer:

* is there an existing file upload pipeline?
* how are images/media stored?
* are uploads public or signed?
* what validation exists?
* what size/mime restrictions exist?
* how should resource files use or avoid this system?

If no upload system exists, say so plainly.

### 4.12 Permissions and roles

Resources need role-aware access.

Inspect existing role systems:

* owner
* moderator
* member
* visitor
* invite-only/unlisted/public verse settings
* subaccount permissions
* room/channel permissions
* support/admin overrides

Answer:

* what permission model already exists?
* should resources use verse-level roles only?
* should some resources attach to room/channel permissions?
* should resources have their own visibility?
* how should private/internal owner resources work?
* what should anonymous/visitor access be?

---

## 5. SPECIFIC FILES AND DIRECTORIES TO INSPECT

This list is not exhaustive. Search beyond it.

### Backend core

backend-logic/verseArch/
backend-logic/verseArch/verseController.js
backend-logic/verseArch/verseService.js
backend-logic/verseArch/verseModel.js

### Template/compiler/builder

backend-logic/verseArch/templateCompiler/
backend-logic/verseArch/templateCompiler/builderCatalog.cjs
backend-logic/verseArch/templateCompiler/builderPreview.cjs
backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs
backend-logic/verseArch/templateCompiler/diversityCatalog.cjs

### Command Panel / control plane

backend-logic/verseArch/controlPlane/
rora-frontend/src/commands/
rora-frontend/src/commands/providers/
rora-frontend/src/blocks/features/commandPanelBlock.jsx
rora-frontend/src/blocks/features/actionSheetBlock.jsx
rora-frontend/src/blocks/features/commandPanelMembersSection.jsx

### Recipe systems

backend-logic/verseArch/promptEngine/
backend-logic/verseArch/hearthCore/
backend-logic/verseArch/hearthGA/
backend-logic/verseArch/openHoursCadence/
backend-logic/verseArch/openHoursGA/
rora-frontend/src/blocks/features/usePromptEngine.js
rora-frontend/src/blocks/features/useHearthCore.js
rora-frontend/src/blocks/features/useOpenHoursCadence.js
rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx

### Channel Hub / rooms / channels

search for:
channel_hub
room
channel
access
membership
moderation

### Main / saved / profile activity

rora-frontend/src/main/
search backend/frontend for:
saved_content
saved
activity
profile
recommendation
explore
contentDelivery

### Database / migrations / schema

migrations
schema
sql
supabase
db
models
seed files

Search for all table names that look resource-like.

---

## 6. REQUIRED SEARCH TERMS

Run broad repo searches for:

resource
resources
asset
assets
file
files
upload
uploads
media
image
attachment
attachments
link
links
doc
docs
guide
guides
board
boards
collection
collections
saved
saved_content
bookmark
bookmarks
drop
drops
pin
pins
prompt
prompts
response
responses
trace
traces
archive
archives
featured
featured_response
room
rooms
channel
channels
material
packet
handout
library
moderation target
target_type
report
reports
analytics
event
support
storage
signed
mime
thumbnail

Also search for route patterns:

/resources
/assets
/media
/uploads
/files
/saved
/boards
/archive
/reports
/moderation

---

## 7. REASONING REQUIREMENTS

Do not only report "what exists."

You must reason about what it means.

For every major existing object family, classify it as one of:

### A. Should become Verse Resource core

Use if the object is general enough that it should be part of the universal resource registry.

### B. Should attach/link to Verse Resources

Use if the object should remain its own domain object but should reference or create resources.

Example possible cases:

* Open Hours cadence run stays a cadence run but can have resources attached.
* Hearth prompt stays a prompt but may reference resource materials.

### C. Should remain recipe-specific

Use if the object is too behavior-specific to become a generic resource.

Example possible cases:

* presence traces may remain Hearth-specific.
* streaks may remain Open Hours-specific.

### D. Should remain separate platform system

Use if the object belongs to another layer entirely.

Example possible cases:

* moderation reports
* analytics events
* membership
* support systems

### E. Unclear / needs architecture decision

Use when evidence is mixed.

For each classification, explain why.

---

## 8. EXPECTED REPORT STRUCTURE

Create:

docs/reports/platform-context/verse-resources-current-state-report.md

The report must include:

### 1. Verdict

Use:

CONTEXT READY
or
CONTEXT INCOMPLETE

If incomplete, explain exactly what could not be inspected.

### 2. Executive Summary

Summarize:

* what already exists
* what resource-like systems are scattered
* biggest integration risks
* recommended architecture direction

### 3. Repo Scope Inspected

List files/directories searched and inspected.

### 4. Current Resource-Like Inventory

A table with:

* object/system name
* table/model
* API/service
* frontend surface
* scope
* lifecycle
* permissions
* moderation
* analytics
* classification A/B/C/D/E

### 5. Database / Schema Map

List all relevant tables/models and fields.

Include unknowns.

### 6. API / Service Map

List all relevant routes/services.

### 7. Frontend Surface Map

List all resource-like UI surfaces.

### 8. Recipe Integration Map

Separate sections for:

* Hearth
* Open Hours
* Channel Hub
* Future recipes

### 9. Command Panel Integration Map

Explain:

* where Resources section would fit
* existing reusable sheets
* needed new sheets
* role gates
* command provider impact

### 10. Verse Studio Integration Map

Explain:

* catalog capability additions needed
* how resource support should show during creation
* what should be launch-time vs later setup

### 11. Moderation / Safety Map

Explain current state and required resource target support.

### 12. Analytics / Event Map

Explain current state and required hooks.

### 13. Search / Discovery Map

Explain current state and resource search implications.

### 14. Upload / Storage / Media Map

Explain whether upload/storage exists and how resource files should integrate.

### 15. Permissions Model Findings

Explain current role/access model and resource implications.

### 16. Naming / Concept Collision Risks

List collisions such as:

* resource vs asset
* resource vs drop
* resource vs saved content
* resource vs board
* resource vs archive
* resource vs attachment

Explain which terms should be avoided or unified.

### 17. Architecture Options

Provide at least three options:

#### Option 1 — Minimal registry

A lightweight `verse_resources` registry that links to existing objects.

#### Option 2 — Full resource object model

A first-class resource table with type metadata, lifecycle, permissions, moderation, analytics.

#### Option 3 — Hybrid model

A registry + typed adapters for existing systems.

For each option:

* benefits
* risks
* implementation cost
* future flexibility
* compatibility with existing recipes

### 18. Recommended Direction

Give your recommendation based on repo truth.

Be decisive.

### 19. Proposed Phase Plan

Recommend phases after this audit.

Example:

* R1 architecture blueprint
* R2 backend registry/API
* R3 Command Panel management
* R4 runtime recipe integration
* R5 Creator awareness/certification

Adjust based on findings.

### 20. Open Questions

List unresolved questions needing product/architecture decision.

### 21. Files Most Important For Next Phase

List the files the architecture lead must read first.

---

## 9. SPECIAL WARNINGS

### 9.1 Do not duplicate existing systems

If saved content, drops, pins, boards, or archive already behave like resources, do not recommend blindly rebuilding them.

Explain how to unify or link them.

### 9.2 Do not collapse recipe behavior into generic resources

Not every object should become a resource.

Presence traces, cadence runs, streaks, and prompts may need to remain domain-specific.

Be careful.

### 9.3 Do not ignore permissions

A resource system without role/visibility rules is unsafe.

### 9.4 Do not ignore moderation

A resource system without report/review/hide/remove support is incomplete.

### 9.5 Do not ignore analytics

Owners need to know whether resources are used.

### 9.6 Do not ignore routing

Resources need deep links, preview routes, or attachment surfaces.

### 9.7 Do not ignore future recipes

The system must be recipe-extensible.

### 9.8 Do not overfit to Hearth/Open Hours

They are current major recipes, not the entire future.

### 9.9 Do not overbuild from imagination

Repo truth first. Architecture second.

---

## 10. QUALITY BAR

This report should be detailed enough that someone can write the Verse Resources architecture blueprint from it without redoing your repo audit.

Do not handwave.

Bad:

"There are some files and resources. Add a resources table."

Good:

"Hearth drops are implemented in X table and Y endpoint, are verse-scoped, owner/mod gated for pinning, visible in Z component, have no moderation target today, and should likely be linked to Verse Resources rather than replaced because their behavior is recipe-specific."

Bad:

"Add moderation."

Good:

"ReportTargetSheet currently supports target_type values A/B/C. To support resources, add target_type='resource' or typed target_resource_id, update schema X, service Y, and Command Panel queue Z."

Bad:

"Use analytics."

Good:

"verseEventService is currently key-first/instance-native in these places; resource events should use verse_id/resource_id/subaccount_id and avoid legacy verseKey-only writes."

Be precise.

---

## 11. FINAL RESPONSE TO USER

When complete, respond with:

1. Verdict:
   CONTEXT READY / CONTEXT INCOMPLETE
2. Biggest discoveries
3. Existing systems that look resource-like
4. Biggest risks
5. Recommended architecture option
6. Recommended phase plan
7. Open questions
8. Report path

Stop after the report.
A
Do not implement Verse Resources.
