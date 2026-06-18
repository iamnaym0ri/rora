# RORA VERSE STUDIO

# PHASE 5B.1 — THEME REALIGNMENT + PREMIUM DARK VISUAL CORRECTION

# Agent: Claude Code / Claude Opus

# Mode: Surgical UI/theme correction

# Scope:

# Verse Creator / Verse Studio visual styling only

# No product logic reconstruction

# No backend changes

# No data-contract changes unless a visual bug reveals a real wiring bug

# Preserve Phase 5B layout/functionality

PHASE 5B CERTIFIED BASELINE

The Verse Studio full rebuild is functionally approved.

Preserve the Phase 5B certified structure:

  - six-step flow:
      Name
      Kind
      Behavior
      Look
      Access
      Launch

  - DynamicRecipeGallery
  - OutcomeRecipeCard
  - RecipeThumbnail
  - BehaviorConfigurator
  - LookAndFeel
  - SupportSystemsPanel
  - AccessSafety
  - ChangeLaterPanel
  - CommandPanelHandoffCard
  - LaunchReview
  - LivePreviewPanel
  - HearthPreview
  - OpenHoursPreview
  - ChannelHubPreview
  - GenericRecipePreview
  - MobilePreviewDrawer

Preserve Phase 5B certified behavior:

  - catalog-driven rendering for all returned recipes
  - synthetic future recipe fallback
  - Hearth preview enhancement
  - Open Hours preview enhancement
  - Channel Hub preview enhancement
  - mobile preview drawer
  - support systems visibility
  - no user-facing aesthetic_club
  - no user-facing template_key
  - no primary 0 rooms / 0 channels for soft-presence
  - create/handoff to Command Panel Setup

This pass is not allowed to reinterpret Verse Studio.
This pass is not allowed to rebuild the UX architecture.
This pass only changes theme, color, surface treatment, spacing polish, icon alignment, and visual consistency.

---

## 0. ABSOLUTE INSTRUCTION

The current Verse Studio layout and functional direction are approved.

Do not rebuild the Verse Creator logic.
Do not alter recipe selection behavior.
Do not alter dynamic recipe rendering.
Do not alter catalog/compile-preview/create contracts.
Do not change routing.
Do not change Command Panel handoff.
Do not change recipe metadata.
Do not add new product flows.
Do not restart Phase 5B.

This is a **visual theme realignment pass**.

The user likes the new layout and functional architecture, but rejects the current visual style.

The problem is:

* too colorful
* too many gradients
* overuse of bright accents
* recipe cards feel rainbow-like
* preview surfaces feel disconnected from Rora Main
* mobile preview inherits the same over-colored style
* the creator does not feel like part of Rora
* visual tone is not premium, dark, minimal, or authoritative enough

The required outcome:

The Verse Studio must feel like a premium dark Rora-native creation surface.

---

## 1. USER FEEDBACK SUMMARY

The screenshots show a strong new structure:

* creator shell is larger and clearer
* stepper is more useful
* recipe cards are understandable
* live preview is now central
* member/owner toggle makes sense
* desktop/mobile preview toggle makes sense
* mobile preview exists
* layout is directionally correct

But the styling is wrong.

User feedback:

* “The layout and function are good.”
* “The style is completely garbage.”
* “It is too colorful.”
* “Too many gradients.”
* “Overuse of color everywhere.”
* “It looks like a rainbow.”
* “It needs to match Rora’s premium dark theme.”
* “Use accent color and other colors sparingly.”
* “No gradients.”
* “It should feel like part of Rora Main.”
* “This is a UX issue, no logic change unless a bug is encountered.”

Treat this feedback as binding.

---

## 2. VISUAL TARGET

The Verse Studio should visually align with:

* Rora Main
* Rora dark premium theme
* certified Command Panel visual language
* Rora’s authoritative/minimal product surfaces

Target feeling:

* premium
* dark
* restrained
* calm
* sharp
* elegant
* intentional
* high-contrast where needed
* minimal use of color
* no rainbow effect
* no decorative gradients
* no loud recipe-card color blocks

The builder should feel like:

“A serious Rora-native creation studio.”

Not:

“A colorful startup wizard.”

Not:

“A theme marketplace preview.”

Not:

“A gradient card gallery.”

---

## 3. HARD VISUAL RULES

### 3.1 No gradients

Remove gradients from primary Verse Studio UI.

Do not use gradients for:

* recipe cards
* preview cards
* headers
* stepper
* selected states
* mobile preview
* recipe thumbnails
* support cards
* buttons
* panels

Allowed exception:

* If an existing user-uploaded image or recipe visual asset is itself gradient-like, do not mutate the asset.
* But the UI chrome must not generate decorative gradients.

If a subtle lighting effect is absolutely necessary, use flat dark surfaces, borders, opacity, shadow, or blur instead.

### 3.2 Restrained accent color

Use one primary Rora accent color.

Use it sparingly for:

* selected state
* primary CTA
* active step
* focused control
* key status indicator
* tiny icon/chip emphasis

Do not use accent color everywhere.

Avoid multiple competing accent colors.

### 3.3 Secondary colors only for meaning

Secondary colors are allowed only when they carry clear meaning:

* success
* warning
* error
* disabled
* selected
* live/active
* privacy/status

They should be muted, not neon.

No rainbow palette.

### 3.4 Premium dark surfaces

Use a dark surface hierarchy:

* app backdrop
* creator shell
* panel/surface
* card
* inset card
* input/control

Surfaces should differ by subtle contrast, border, and shadow, not loud color fills.

### 3.5 Rora-native typography and spacing

Align with Rora Main / Command Panel:

* sober hierarchy
* strong readable headings
* restrained uppercase micro-labels
* consistent card padding
* consistent border radius
* clean control sizing
* no cramped text
* no decorative chaos

---

## 4. SPECIFIC SCREENSHOT ISSUES TO FIX

### 4.1 Recipe cards are too colorful

Current cards use strong colored/gradient header blocks.

Fix:

* remove gradient headers
* use dark premium cards
* use a small icon/status chip instead of a colored banner
* use restrained selected border/accent
* keep recipe identity readable without loud color

Selected card should feel premium, not neon.

### 4.2 Preview panel is too colorful

Current preview uses large colored bands and strong bright elements.

Fix:

* convert preview surfaces to Rora dark layers
* use accent only for selected/live state
* avoid large bright fills
* represent Hearth/Open Hours behavior through layout/content, not color flooding

### 4.3 Stepper overuses accent

Current stepper has bright pink/magenta accents.

Fix:

* active step may use accent
* completed step may use subtle accent or neutral check
* inactive steps should be low-contrast neutral
* connecting lines should be muted

### 4.4 CTAs too loud

Current Next button uses strong saturated pink.

Fix:

* primary CTA can keep accent but should be premium and restrained
* avoid glowing/neon feel
* button should match Rora controls

### 4.5 Mobile preview inherits bad palette

Current mobile preview is structurally good but visually over-colored.

Fix:

* same premium dark treatment
* same restrained accent rules
* no gradients
* improved contrast and spacing

### 4.6 Recipe thumbnails must stop acting like hero art

Current thumbnails read like colorful banners.

Fix:

* replace with compact dark preview miniatures
* use flat dark UI mock shapes
* use tiny accent details only
* no decorative color block dominance

---

## 5. REQUIRED STYLE SYSTEM

Create or refactor Verse Studio styling around a clear token model.

Use existing Rora tokens if available.

If existing tokens are insufficient, create local Verse Studio tokens that map to Rora’s visual language.

Suggested token categories:

```css
--vs-bg-root
--vs-bg-shell
--vs-bg-panel
--vs-bg-card
--vs-bg-card-hover
--vs-bg-card-selected
--vs-bg-inset
--vs-border-subtle
--vs-border-strong
--vs-text-primary
--vs-text-secondary
--vs-text-muted
--vs-accent
--vs-accent-soft
--vs-success
--vs-warning
--vs-danger
--vs-focus-ring
--vs-shadow-shell
```

Rules:

* no gradient tokens
* no multi-accent decorative palette
* no recipe-specific rainbow colors
* recipe identity should be communicated by copy/icon/layout, not large color fields

---

## 6. COMPONENTS TO REALIGN

Audit and realign all Verse Studio components.

### CreatorShell

Must feel premium and Rora-native.

Fix:

* shell background
* border
* shadow
* radius
* backdrop
* internal separators

### CreatorStepper

Fix:

* active state
* completed state
* inactive state
* connecting lines
* labels
* icon alignment

### DynamicRecipeGallery

Fix:

* recipe cards
* selected state
* card hover/focus
* card thumbnail/miniature
* chips
* member/owner labels
* support labels

### OutcomeRecipeCard

Fix:

* no gradients
* no colorful top banners
* better selected border
* restrained icon use
* less visual noise
* readable hierarchy

### BehaviorConfigurator

Fix:

* cards
* toggles
* pills
* chips
* selected states
* spacing

### LivePreviewPanel

Fix:

* preview shell
* member/owner toggle
* desktop/mobile toggle
* preview cards
* live status indicators
* recipe preview UI
* mini feed/ritual/prompt surfaces

### SupportSystemsPanel

Fix:

* status cards
* included/optional/deferred styling
* icon alignment
* chip color restraint

### ChangeLaterPanel

Fix:

* structural/change-later labels
* warning/info surfaces
* no loud colors unless semantically needed

### LaunchReview

Fix:

* review rows
* summary cards
* create CTA
* setup/handoff card

### MobilePreviewDrawer

Fix:

* drawer shell
* preview cards
* sticky actions
* touch target clarity
* no colorful clutter

---

## 7. COLOR USAGE RULES BY STATE

### Selected

Use:

* accent border
* subtle dark selected background
* tiny accent dot/check
* optional low-opacity accent shadow

Do not use:

* gradient fill
* full-color card fill
* neon outline
* multiple color badges

### Hover

Use:

* slightly lighter dark card background
* border lift
* subtle shadow

Do not use:

* color flood
* gradient
* major layout jump

### Active/live

Use:

* small live dot
* small status chip
* one muted live color

Do not use:

* big bright bars
* large color blocks
* animated glow unless already part of Rora language

### Warning/error/success

Use:

* muted semantic colors
* border/chip/icon
* concise copy

Do not use:

* giant red/yellow surfaces unless critical

---

## 8. RECIPE IDENTITY WITHOUT RAINBOW COLOR

Recipes should still feel distinct.

But distinction should come from:

* icon
* title
* member behavior
* owner controls
* support systems
* miniature layout
* structure labels
* copy
* subtle accent detail

Not from:

* unique colorful gradients
* large recipe-specific color banners
* rainbow cards
* neon chips

For example:

### Hearth

Visual identity:

* small warm dot or icon
* soft prompt miniature
* muted warm semantic chip only if necessary

No golden gradient panel.

### Open Hours

Visual identity:

* small clock/cadence icon
* countdown/ritual miniature
* subtle live status chip

No blue/purple gradient panel.

### Channel Hub

Visual identity:

* small rooms/channel icon
* stacked channel miniature
* neutral structure chips

No bright channel banner.

---

## 9. NO LOGIC CHANGE RULE

Do not alter:

* recipe selection logic
* catalog loading
* compile preview behavior
* create behavior
* routing
* Command Panel handoff
* dynamic recipe fallback
* support system logic
* recipe capability mapping
* tests from Phase 5A

Exception:

If a styling bug reveals a real UI bug, fix the smallest possible bug and document it.

Example acceptable bug fix:

* icon not centered because button structure is wrong
* selected state class not applied
* mobile overflow caused by CSS layout

Example not acceptable:

* changing how recipes are selected
* changing backend contract fields
* changing create payload
* changing catalog schema

---

## 10. RESPONSIVE REQUIREMENTS

Apply the corrected theme on:

* desktop
* tablet
* mobile

Mobile must preserve:

* preview drawer/tab
* recipe selection readability
* sticky actions
* clear stepper
* touch targets
* no overflow traps

The mobile screenshot must no longer show:

* colorful banner-heavy preview
* cramped card content
* overuse of accent

---

## 11. ACCESSIBILITY REQUIREMENTS

Preserve or improve:

* contrast
* visible focus states
* keyboard navigation
* non-color-only selection indicators
* tap targets
* screen-reader labels
* disabled states

No gradients should be used as the only way to distinguish state. Obviously. Because humans keep inventing illegible beauty and then calling it UX.

---

## 12. TESTING REQUIREMENTS

Run existing Phase 5B/5A tests.

At minimum:

```bash
npm --prefix rora-frontend run build
node backend-logic/tests/builderSoftPresenceContract.mjs
node backend-logic/tests/builderCatalogContract.mjs
node backend-logic/tests/builderCatalogCompilerConsistency.mjs
node backend-logic/tests/builderCompilePreviewContract.mjs
node rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs
```

Run Verse Studio browser tests if present:

```bash
cd rora-frontend && npx playwright test tests/visual/verse-studio*.spec.ts
```

If exact path differs, find and run the current Verse Creator / Verse Studio visual tests.

Also run relevant regressions:

```bash
node scripts/audits/hybridClubFamilyCertificationContract.mjs
node scripts/audits/hybridClubHearthGAContract.mjs
node scripts/audits/hybridClubOpenHoursGAContract.mjs
node scripts/audits/channelHubReferenceCertification.mjs
```

No production write probes.

---

## 13. SCREENSHOT PROOF REQUIRED

Generate updated screenshots for:

* desktop recipe selection with Hearth selected
* desktop recipe selection with Open Hours selected
* desktop live preview member view
* desktop live preview owner view
* look and feel step
* support systems step
* launch preview step
* mobile preview drawer
* mobile recipe selection

Screenshots must prove:

* no gradients
* premium dark Rora-native styling
* restrained accent use
* no rainbow effect
* selected states still clear
* preview still readable
* mobile still usable
* layout/functionality preserved

---

## 14. REQUIRED REPORT

Create:

docs/reports/platform-reconstruction/verse-studio-theme-realignment-report.md

Report must include:

Verdict:
GREEN / YELLOW / RED

Executive Summary

Scope:
visual/theme realignment only
no logic reconstruction

User Feedback Addressed

Files Inspected

Files Changed

Rora Theme Source Matched:
Rora Main / Command Panel / shared tokens

Color System Changes

Gradient Removal Proof

Accent Usage Rules Applied

Component-by-Component Changes:
CreatorShell
CreatorStepper
DynamicRecipeGallery
OutcomeRecipeCard
BehaviorConfigurator
LivePreviewPanel
SupportSystemsPanel
ChangeLaterPanel
LaunchReview
MobilePreviewDrawer

Desktop Proof

Mobile Proof

Logic Preservation Proof

Tests Run

Screenshots Generated

Remaining Issues:
P0/P1/P2/P3

Recommendation

---

## 15. SEVERITY DEFINITIONS

### P0

Use P0 for:

* creator broken
* recipe selection broken
* preview broken
* create broken
* routing/handoff broken
* build failure

### P1

Use P1 for:

* gradients still present in Verse Studio chrome
* builder still looks rainbow/color-heavy
* creator does not match Rora premium dark theme
* accent color is still overused
* mobile still visually over-colored
* selected states unclear after theme reduction
* major visual inconsistency with Rora Main

### P2

Use P2 for:

* minor spacing issues
* minor icon alignment issues
* small contrast improvements
* non-blocking chip polish
* optional animation cleanup

### P3

Use P3 for:

* future animation refinement
* advanced theming controls
* future recipe-specific custom art
* future creator marketplace visuals

---

## 16. ACCEPTANCE CRITERIA

GREEN if:

* Verse Studio visually matches Rora premium dark theme
* gradients are removed from creator chrome/cards/previews/buttons
* accent color is restrained and meaningful
* secondary colors are sparse and semantic
* recipe cards no longer look rainbow-like
* live preview remains readable and useful
* layout/functionality from Phase 5B remains intact
* dynamic recipe rendering still works
* Hearth/Open Hours/Channel Hub previews still work
* mobile remains usable
* tests/build pass
* screenshots prove the theme correction
* report is written

YELLOW if:

* theme is mostly corrected
* minor visual polish remains
* no logic regressions

RED if:

* creator still looks colorful/gradient-heavy
* Rora theme alignment fails
* core creator behavior regresses
* build/tests fail

---

## 17. FINAL RESPONSE TO USER

When complete, respond with:

1. Verdict
2. What changed visually
3. Confirmation no logic reconstruction was done
4. Gradient removal status
5. Accent usage status
6. Rora theme alignment status
7. Desktop/mobile proof
8. Tests run
9. Screenshots generated
10. Remaining gaps
11. Report path

Stop after this pass.

Do not begin new feature work.
Do not start Verse Resources.
Do not start recipe implementation.
