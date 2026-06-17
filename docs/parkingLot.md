# RORA VERSE CREATOR UI/UX RECONNAISSANCE AUDIT

# Agent: Codex

# Mode: Deep UI/UX/component/style/context audit

# Branch: audit/verse-creator-ui-reconstruction-context

# Scope: Verse Creator / builder / creation preview / post-create presentation context

# Output: report + screenshots + component/style map

# Do NOT implement the redesign in this pass

---

## 0. ABSOLUTE INSTRUCTION

This is a reconnaissance and audit pass.

Do not redesign the Verse Creator.
Do not implement the new creator UI.
Do not rewrite the builder.
Do not alter backend create logic.
Do not change production data.
Do not add migrations.
Do not modify core recipe/compiler behavior.
Do not start Verse Resources.
Do not touch the already-certified Command Panel except to inspect handoff integration points.

Your job is to crawl the current Verse Creator system top-to-bottom and produce the evidence needed for a Claude Design reconstruction brief.

The next phase will use your report to design a completely new user-facing Verse Creator experience.

This audit must focus on presentation, UI composition, styling, visual clarity, user comprehension, preview quality, and how the builder explains itself to normal users.

The logic is mostly fine. Still, inspect logic where it affects presentation:

* compile preview
* build preview
* recipe selection
* default surface
* post-create routing
* Command Panel/setup handoff
* catalog data used by the UI
* design controls/presets
* preview payload shape

Do not “fix” these yet unless the brief explicitly says you may write report artifacts only.

You are gathering truth so the architect can create the Claude Design reconstruction brief.

---

## 1. WHY THIS AUDIT EXISTS

The Command Panel is now certified and visually refined.

The next platform problem is the Verse Creator.

Known current state from prior context:

* backend catalog exists
* compile preview exists
* create path exists
* validation exists
* recipe instance creation exists
* seed paths exist
* design controls exist
* frontend creator is functional
* frontend creator is confusing
* flow is overloaded
* copy is too internal/dev-facing
* current preview is not enough
* user does not get a clear visual sense of what they are creating
* creator does not clearly explain what members do
* creator does not clearly explain what owners control
* creator does not clearly explain what can change later
* post-create handoff into the Command Panel/setup is not strong enough
* current UI likely relies too much on paragraphs and technical framing

The desired future state:

The Verse Creator should become a visual, user-friendly, guided creation experience that even an average non-technical user can understand.

No more developer-language explanations.

No more “read this paragraph to understand the recipe.”

No more hidden consequences.

No more weak preview.

The creator should show, not explain.

---

## 2. USER VISION SUMMARY

The future Verse Creator should feel like a guided visual builder.

It should help the user understand:

* What kind of verse am I making?
* What does this space feel like?
* What will members do here?
* What can I control as owner?
* What systems are included?
* What does this look like on desktop?
* What does this look like on mobile?
* What happens after I create it?
* What can I change later in the Command Panel?
* What is permanent?
* What is only a starting default?

The experience should be:

* highly visual
* user-facing
* friendly
* clear
* modern
* preview-rich
* not dev-language-heavy
* not paragraph-heavy
* not overloaded
* not internally named
* not confusing to average users

The creator should support clear user-facing explanations for:

* Channel Hub
* Hearth
* Open Hours
* future recipes/archetypes
* privacy/access
* design/style
* support systems
* starter content
* owner controls
* member behavior
* post-create setup

The user wants Claude Design to later produce a completely different approach, not a mild polish of the existing wizard.

Your audit must collect enough evidence for that design brief.

---

## 3. REQUIRED CONTEXT TO READ FIRST

Read the latest Command Panel certification context only for handoff awareness:

docs/reports/platform-reconstruction/command-panel-final-certification-report.md
docs/reports/platform-reconstruction/command-panel-admin-visual-refinement-report.md
if present

Read creator/context reports:

docs/reports/platform-context/command-panel-verse-creator-current-state-report.md
docs/reports/self-verse-mvp-repair/README.md
docs/reports/self-verse-mvp-repair/phase-07b-invite-join-closure-report.md
if present

Read recipe/construction context:

docs/reports/self-verse-recipe-construction/phase-06-final-ui-blueprint-realignment-report.md
docs/reports/self-verse-recipe-construction/phase-06-open-hours-ga-hybrid-club-certification-report.md
docs/reports/self-verse-recipe-construction/phase-04-hearth-ga-report.md
docs/reports/self-verse-recipe-construction/phase-05-open-hours-cadence-report.md
docs/reports/self-verse-recipe-construction/phase-02-prompt-engine-report.md
docs/reports/self-verse-recipe-construction/phase-03-hearth-core-report.md
docs/reports/self-verse-recipe-construction/phase-08a-hybrid-club-scaffolding-report.md

Read source truth:

docs/blueprint.md
docs/designSpecs.html

Do not trust reports blindly. Verify repo truth.

---

## 4. PRIMARY FILES TO INSPECT

Start with:

rora-frontend/src/pages/VerseCreatorFlow.jsx
rora-frontend/src/verseBuilderCatalog.js

Then inspect all files imported by `VerseCreatorFlow.jsx`.

Search for:

VerseCreator
VerseCreatorFlow
builder
builder catalog
compile preview
preview
create verse
new verse
archetype
recipe
variant
mode
starter
design controls
design presets
support posture
privacy
setup
suggested objects
progressBuild
payloadPreview
template_key
aesthetic_club
defaultSurface
messages
feed
command panel
setup checklist
afterCreate
post-create
create success
/verses/create
/verses/builder/catalog
/verses/builder/compile-preview

Backend/compiler files to inspect:

backend-logic/verseArch/verseController.js
backend-logic/verseArch/verseService.js
backend-logic/verseArch/templateCompiler/compiler.cjs
backend-logic/verseArch/templateCompiler/diversityCatalog.cjs
backend-logic/verseArch/templateCompiler/builderCatalog.cjs
backend-logic/verseArch/templateCompiler/builderPreview.cjs
backend-logic/verseArch/templateCompiler/index.cjs
backend-logic/tests/builderCatalogContract.mjs
backend-logic/tests/builderCatalogCompilerConsistency.mjs
backend-logic/tests/builderCompilePreviewContract.mjs

Runtime preview/source files to inspect for visual truth:

rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx
rora-frontend/src/blocks/features/commandPanelBlock.jsx
rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx
rora-frontend/src/verse-hybrid-club.css
rora-frontend/src/verse-channel-hub.css
rora-frontend/src/selfVerseCommandLauncher.css

Also inspect shared styles/components:

global CSS files
design token files
shared button/card/input components
modal/sheet components
route layout wrappers
any admin panel styling source
any onboarding/wizard/stepper components
any preview/device-frame components
any icon system

Search broadly. Do not assume this file list is complete.

---

## 5. AUDIT AREA A — CURRENT CREATOR FLOW

Document the current creation flow step-by-step.

For each step/stage/screen, capture:

* route/path
* screenshot desktop
* screenshot mobile if possible
* component(s)
* file/class names
* title/header copy
* user choices
* required fields
* optional fields
* visual hierarchy
* layout composition
* controls/buttons
* help text
* warnings/errors
* preview shown, if any
* what data changes when user interacts
* what gets sent to compile preview
* what gets sent to create
* confusion risks
* visual problems
* UX problems
* whether average users would understand it

Create a table:

Step
Current label
Purpose
Components
Visual layout
User decision
Copy quality
Preview quality
Confusion risk
Reuse potential
Redesign priority

Expected stages from prior context:

1. Identity
2. Archetype / visual setup
3. Recipe / variant / mode / starter
4. Privacy / design / support
5. Review / create

Verify actual repo truth.

---

## 6. AUDIT AREA B — STYLE AND COMPONENT SYSTEM

Crawl every style/composition/component relevant to the Verse Creator.

Document:

* page shell
* layout wrappers
* stepper/progress UI
* cards
* recipe cards
* archetype cards
* input fields
* dropdowns/selectors
* toggles
* chips/pills
* buttons
* preview panels
* generated summary cards
* warning/error cards
* design preset cards
* color/palette controls
* typography controls
* support posture controls
* privacy controls
* starter content controls
* review/create summary
* mobile layout behavior
* empty states
* loading states
* disabled states
* error states

For each component group, report:

* source file
* styling source
* visual quality
* consistency with Rora design system
* whether it feels user-facing or developer-facing
* whether it should be reused
* whether it should be redesigned
* whether it should be deleted/replaced

Create a component matrix:

Component / style
File
Current use
Visual quality
UX quality
Reuse / redesign / replace
Notes

This audit should be brutally honest.

If something looks like leftover scaffolding, say so.

---

## 7. AUDIT AREA C — COPY / LANGUAGE / INFORMATION ARCHITECTURE

Audit every user-facing text string in the creator.

Capture:

* headings
* section labels
* button labels
* recipe descriptions
* archetype descriptions
* mode/variant labels
* support descriptions
* privacy descriptions
* design descriptions
* preview explanations
* warnings
* errors
* create/review copy
* success/handoff copy

Flag copy that is:

* too technical
* too long
* paragraph
