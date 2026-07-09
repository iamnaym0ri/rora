# Claude Code Task: Discovery Loop Phase 6 — Fresh-User UX + Full UI/UX Polish + Device Hardening

## Mission

You are implementing and validating Phase 6 for Rora’s Discovery Loop recipe:

- Archetype: `media_social`
- Recipe key: `discovery_loop`
- Product name: `Discovery Loop`
- Default surface: `/feed`
- Runtime block: `discoveryLoop`
- UI identity: Signal Room

Phase 5 proved the heavy logic:

- real self-verse signals persist
- real viewer profiles update
- real target stats update
- real media/vector features land
- real embedding worker proof passed
- KNN isolation passed
- cross-viewer isolation passed
- cross-verse isolation passed
- guarded adaptive ranking exists
- moderation cleanup passed
- zero-residue live proof passed

Phase 6 is now the frontend/product hardening phase.

Your job is to make Discovery Loop feel clean, obvious, responsive, friendly, and production-ready across devices.

This phase must inspect, test, fix, and re-test:

- visual layout
- responsive behavior
- mobile/tablet/desktop usability
- overflow and clipping
- scroll traps
- command/runtime UX
- setup UX
- empty/loading/error states
- first-user comprehension
- owner/member/visitor role experience
- composer UX
- media detail UX
- resource shelf UX
- hide/not-interested UX
- share/focus/report flows
- design spec compliance
- blueprint compliance
- copy honesty
- accessibility basics
- touch target safety
- frontend logic tied to UI state

This is not a backend foundation phase.

This is not a ranking/product-launch phase.

This is the phase where the recipe stops merely working and starts feeling like a real product.

Unfortunately, that means looking at CSS with adult supervision. Society has fallen far.

---

# Current Program State

Discovery Loop has completed Phases 0–5.

## Phase 0 — Preflight Audit

Completed.

Important result:

- Discovery Loop required a staged build:
  - backend contract
  - compiler
  - frontend surface
  - commands/setup/resource pack
  - signal foundation
  - vector foundation
  - live ranking/safety proof
  - final UI/UX polish

## Phase 1 — Backend / Data Contract

Status: GREEN.

Implemented:

- `metadata.discoveryLoop`
- backend normalization
- create/update handling
- feed projection
- item projection
- share enrichment
- manager-only fields
- Resource Core ID validation
- no client-owned ranking fields

## Phase 2 — Catalog / Compiler Foundation

Status: GREEN.

Implemented:

- `media_social.discovery_loop`
- `/feed` route
- one full-bleed `discoveryLoop` block
- block payload
- setup tasks
- recipe registration
- transparent ranking flags
- base `media_social` preservation

## Phase 3 — Frontend Product Surface

Status: GREEN.

Implemented:

- `DiscoveryLoopBlock`
- Signal Room visual world
- full-bleed surface
- tuner lanes
- media mosaic
- composer
- media detail
- resource shelf
- focusPostId ownership
- responsive baseline
- copy honesty

## Phase 4 — Commands / Setup / Resource Pack

Status: GREEN.

Implemented:

- `discoveryLoopCommands.js`
- Command Panel provider registration
- runtime bridge:
  - `DISCOVERY_LOOP_RUNTIME_ACTION`
  - `rora:discovery-loop-action`
- setup task completion
- `discovery-loop-starter-kit`
- Resource Pack import path
- feature/pin safety

## Phase 4A — Generic Self-Verse Signal Foundation

Status: GREEN.

Implemented:

- `self_verse_signal_events`
- `self_verse_interest_profiles`
- `self_verse_target_signal_stats`
- viewer-scoped suppression
- hide / not interested / unhide
- conservative frontend signal emits
- no adaptive copy

## Phase 4B — Generic Self-Verse Media Feature / Vector Foundation

Status: GREEN.

Implemented:

- `self_verse_target_features`
- `self_verse_media_clusters`
- `self_verse_target_feature_jobs`
- real SQL applied
- backend embedding adapter
- KNN RPCs
- feature job processor
- Discovery Loop create/update enqueue
- no frontend exposure

## Phase 5 — Live E2E + Adaptive Ranking Safety Hardening

Status: GREEN.

Implemented:

- guarded ranking service, Strategy B
- default ranking disabled:
  - `DISCOVERY_LOOP_RANKING_ENABLED=off`
- moderation cleanup
- real worker proof
- live multi-member E2E
- cross-viewer isolation
- cross-verse isolation
- zero residue
- no UI ranker exposure

Important Phase 5 note:

Discovery Loop’s adaptive logic is now production-defensible, but its ranker remains guarded and not exposed by default.

Phase 6 should not casually flip that product switch.

---

# What Phase 6 Is

Phase 6 is the final product-grade UI/UX hardening phase for Discovery Loop.

It must make the recipe feel polished for:

- a fresh owner creating a loop
- a fresh member joining a loop
- a visitor browsing a public loop
- a manager/mod operating the loop
- a user opening a shared/focused post
- a user importing the starter pack
- a user posting their first media item
- a user browsing on phone, tablet, and desktop
- a user encountering empty states, loading states, errors, long content, sparse content, and dense content

Phase 6 must test and fix:

- obvious visual bugs
- layout breakage
- clipping
- overflow
- dead zones
- tiny tap targets
- broken scroll areas
- confusing setup flows
- awkward empty states
- copy that fails to explain what to do
- role-specific UI mistakes
- command-triggered UI state bugs
- focus/share/report edge cases
- mobile/tablet/desktop layout failures
- design spec violations
- blueprint UI violations
- accidental adaptive copy leakage
- raw debug/internal data leakage

This phase should be thorough enough that a normal user can enter the recipe and understand what it is, what to do, and why it matters.

A “normal user” here means someone who has not read 19 phase reports and developed a spiritual relationship with `verse_id`.

---

# What Phase 6 Is Not

Do not rebuild the backend foundations.

Do not rewrite Phase 4A signals.

Do not rewrite Phase 4B vectors.

Do not rewrite the Phase 5 ranking service.

Do not expose guarded adaptive ranking by default unless the existing product contract explicitly supports it and all copy/UI review gates pass.

Do not add “For You.”

Do not add “Personalized.”

Do not add “Learns from you.”

Do not add “Based on your taste.”

Do not expose raw vectors, raw profiles, raw signal logs, or internal ranking scores.

Do not redesign the whole recipe into a different product.

Do not replace the Signal Room visual identity.

Do not perform broad unrelated UI changes outside Discovery Loop unless required to fix a shared bug that Discovery Loop exposes.

Do not break Reader, Showcase, Collection Atlas, base `media_social`, Aesthetic Verse, Resource Core, or command systems.

---

# Required Operating Mode: Audit → Test → Fix → Re-Test

Use this loop:

```txt
1. Read the reports, blueprint, design specs, and relevant source.
2. Build a device/role/state test matrix.
3. Run existing tests first.
4. Run visual/device tests.
5. Manually inspect screenshots or rendered output.
6. Identify bugs, awkward UX, overflow, clipping, or spec violations.
7. Fix the smallest safe source-native issue.
8. Re-run the exact failing test.
9. Re-run adjacent visual/regression tests.
10. Repeat until all Phase 6 gates pass.
```

For every meaningful issue found, document:

```txt
Issue:
Impact:
Fix:
Verification:
Adjacent regressions re-run:
```

Do not run one screenshot and declare “polished.”

That is how applications become haunted furniture.

---

# Required Report / Source Audit

Before changing code, read the relevant reports and source.

## Required reports and docs

Read:

```txt
docs/recipes/media-social/reports/phase0_discovery_loop_preflight_audit.md
docs/recipes/media-social/reports/phase1_discovery_loop_backend_data_contract_report.md
docs/recipes/media-social/reports/phase2_discovery_loop_catalog_compiler_report.md
docs/recipes/media-social/reports/phase3_discovery_loop_frontend_surface_report.md
docs/recipes/media-social/reports/phase4_discovery_loop_commands_setup_resource_pack_report.md
docs/recipes/media-social/reports/phase4a_self_verse_signal_foundation_report.md
docs/recipes/media-social/reports/phase4b_self_verse_media_feature_vector_foundation_report.md
docs/recipes/media-social/reports/phase5_discovery_loop_live_e2e_ranking_safety_report.md
docs/recipes/media-social/reports/phase_minus1a_media_social_archetype_recon.md
docs/recipes/media-social/reports/phase_minus1b_discovery_loop_deep_recon.md
docs/recipes/media-social/reports/phase_minus1d_vector_infra_recon_self_verse_reuse_plan.md
docs/blueprint.md
docs/designSpecs.html
docs/parking3.md
```

If paths differ, search for:

```txt
Discovery Loop
discovery_loop
discoveryLoop
Signal Room
media_social
phase5
phase4b
self_verse
designSpecs
```

## Required frontend source

Inspect at minimum:

```txt
rora-frontend/src/blocks/features/discoveryLoopBlock.jsx
rora-frontend/src/blocks/features/discovery-loop/discoveryLoopPost.js
rora-frontend/src/blocks/features/discovery-loop/discoveryLoopSignals.js
rora-frontend/src/blocks/features/discovery-loop/DiscoveryLoopComposer.jsx
rora-frontend/src/blocks/features/discovery-loop/DiscoveryLoopDetail.jsx
rora-frontend/src/blocks/features/discovery-loop/discoveryLoopKit.jsx
rora-frontend/src/verse-discovery-loop.css
rora-frontend/src/blocks/blockPayload.js
rora-frontend/src/verseNav.jsx
rora-frontend/src/commands/providers/discoveryLoopCommands.js
rora-frontend/src/commands/providers/recipeProviderRegistry.js
rora-frontend/src/commands/runtimeCommands.js
```

## Required backend/source areas for UI-related integration

Inspect only as needed for UI logic verification:

```txt
backend-logic/verseArch/recipes/discoveryLoopMetadata.js
backend-logic/verseArch/verseService.js
backend-logic/verseArch/resourcePacks/resourcePackRegistry.js
backend-logic/verseArch/selfVerseSignals/*
backend-logic/verseArch/discoveryLoop/discoveryLoopRankingService.js
backend-logic/verseArch/discoveryLoop/discoveryLoopModerationCleanup.js
```

Do not modify backend unless a UI-facing contract bug is found.

---

# Blueprint Cross-Check

Explicitly compare the current UI and runtime against the blueprint.

Verify:

- product identity is Discovery Loop
- recipe key remains `media_social.discovery_loop`
- default surface remains `/feed`
- runtime block remains `discoveryLoop`
- projection key remains `discoveryLoop`
- metadata path remains `metadata.discoveryLoop`
- post-backed media entries still render correctly
- Resource Core placement remains `verse.library`
- share type remains `verse-post`
- Signal Room product world remains intact
- transparent lanes remain visible
- no generic feed fallback occurs
- no Aesthetic Verse UI leaks into this recipe
- setup tasks match the recipe’s intended first-run path
- Command Panel actions still match the recipe
- no adaptive/product claim appears unless explicitly gated and reviewed
- the ranker remains guarded unless deliberately surfaced with safe copy
- no raw internal fields leak into UI

If the blueprint is outdated after Phase 5, recommend exact doc notes in the report.

Do not edit blueprint unless clearly expected by repo convention.

---

# Design Spec Cross-Check

Broadly verify the implementation against `docs/designSpecs.html`.

Phase 6 owns the full visual/device check.

Confirm the UI still honors the intended visual world:

```txt
dark Signal Room visual world
broadcast tuner lanes
signal readouts
right-rail "How this loop ranks" / explanation surface if present
full-bleed media surface
mosaic/media tiles
media detail view
composer
setup state
responsive mobile behavior
```

Check for violations:

- wrong background color
- generic card styling where Signal Room styling is expected
- missing full-bleed behavior
- compressed posts
- broken mosaic proportions
- collapsed lane rail
- unreadable text contrast
- clipped buttons
- clipped tags
- clipped captions
- overlapping rails
- rail/content collision
- broken detail overlay
- composer overflow
- resource shelf overflow
- command state not reflected visually
- unsafe use of global button styles
- visual mismatch between owner/member/visitor states

Do not obsess over microscopic pixel differences if the spec is conceptual.

Do fix clear visual/product violations.

---

# Device Matrix

Test at minimum the following viewport classes.

Use Playwright screenshots where feasible.

## Phone

```txt
320×568
360×640
390×844
414×896
430×932
```

Check:

- no horizontal overflow
- no clipped lane controls
- tile grid remains usable
- detail is readable
- composer fits
- action buttons are tappable
- bottom content is reachable
- resource shelf does not trap scroll
- setup panel is usable
- command-triggered states do not break layout

## Small tablet

```txt
768×1024
820×1180
```

Check:

- lanes do not awkwardly float
- mosaic remains balanced
- right rail behavior is intentional
- detail layout does not become cramped
- composer does not stretch weirdly
- setup/resources remain readable

## Desktop / laptop

```txt
1024×768
1280×720
1366×768
1440×900
1536×864
1920×1080
```

Check:

- full-bleed width is correct
- content does not become too wide/unreadable
- right rail does not overlap
- mosaic density feels intentional
- no giant dead zones
- detail does not exceed viewport
- command panel actions maintain visible state

## Orientation and stress

If feasible, also test:

```txt
phone landscape
tablet landscape
browser zoom 125%
very long captions
many tags
many resources
many posts
empty feed
single-post feed
failed resource load
slow loading state
```

---

# Role Matrix

Test each role/state because UI bugs love hiding behind permissions like tiny criminals.

## Owner

Verify:

- setup panel visible and useful
- composer available
- owner controls visible
- feature/pin controls make sense
- import starter kit flow is reachable
- media library command works
- setup tasks complete visually
- no owner-only controls are hidden accidentally
- no manager action causes layout breakage

## Manager / mod if supported

Verify:

- feature-media command visible if role supports it
- moderation/report-adjacent UI works
- no owner-only setup import leaks if not allowed
- no layout breakage

## Member

Verify:

- can browse
- can open detail
- can use hide/not interested
- can share if allowed
- can access member-visible resources
- cannot see owner-only setup/import controls
- member action row is not empty/awkward

## Visitor

Verify:

- public loop is readable
- visitor cannot use member-only controls
- private/member resources do not leak
- visitor UI does not look broken because controls are missing
- calls to signal/suppression endpoints fail gracefully or no-op

## Fresh user / empty state

Verify:

- a new owner understands what to do first
- a new member understands why the loop is empty or what to expect
- empty state does not look like an error
- setup tasks guide the owner clearly
- starter pack helps rather than confuses

---

# Content State Matrix

Test the UI with:

```txt
0 posts
1 post
2 posts
8+ posts
20+ posts if feasible
image-only posts
text/caption-only posts
video-without-thumbnail posts
mixed media posts
long captions
very long titles
many tags
long tags
prompt-tagged posts
drop-tagged posts
featured posts
pinned posts
removed/quarantined post absent from feed
post with resources
resource pack imported
broken/missing media URL
slow loading
network error
```

Verify:

- cards do not collapse
- media area does not distort badly
- text clamps gracefully
- tags wrap without exploding
- lane counts remain sensible
- empty states are clear
- hidden/suppressed items do not leave weird holes
- detail view handles every post type
- video-without-thumbnail is represented honestly
- resource shelf remains usable

---

# Frontend Logic / UI State Checks

Phase 6 must deeply check frontend state behavior.

Verify:

- lane switching always updates visible content
- active lane visual state is correct
- command bridge lane switches match UI
- detail open/close state is stable
- focusPostId opens the correct detail
- shared/focused posts do not leak to generic focus
- composer open/close is stable
- setup panel open/close is stable
- resource panel action opens correct flow
- starter pack import command opens correct flow
- hide/not-interested removes item for viewer and shows clear undo
- undo restores expected visibility
- dwell tracking cleanup does not cause visible errors
- unmount cleanup does not leave event listeners
- scroll position is not disorienting after detail close
- refreshing or navigating back does not break the view
- loading state does not flicker badly
- errors are visible and not raw stack traces
- commands no-op safely if required data is absent

---

# Overflow / Clipping / Layout Checklist

Search for every kind of UI betrayal:

```txt
horizontal page scroll
body overflow from full-bleed block
nested scroll trap
cards clipped at edges
buttons clipped
text clipped without fade/clamp
tags overflowing cards
right rail overlapping grid
header overlapping content
sticky controls covering content
composer exceeding viewport
detail modal exceeding viewport
resource shelf overflowing
mobile action row wrapping badly
buttons shrinking to unreadable size
global button width: fit-content issues
z-index conflicts
toasts covering primary actions
empty state compressed
loading skeleton mis-sized
```

Fix all significant issues.

Use scoped `.dl` CSS where possible.

Avoid broad global CSS changes.

---

# Accessibility / Usability Basics

Do a practical accessibility pass.

Minimum checks:

- interactive elements are buttons/links where appropriate
- buttons have accessible labels if icon-only
- focus state is visible
- keyboard can open/close detail and composer where practical
- ESC closes modal/detail if existing app convention supports it
- tab order is not absurd
- touch targets are reasonably sized
- text contrast is acceptable for the dark Signal Room
- reduced-motion users are not punished by excessive animation
- aria attributes are not misleading
- no role/label spam
- error messages are readable

Do not overbuild a full accessibility system.

Do fix obvious issues.

---

# Copy / User Friendliness Pass

Discovery Loop should explain itself to a fresh user.

Review all user-facing copy for:

- clarity
- actionability
- warmth
- brevity
- no fake adaptive claims
- no internal jargon
- no raw system terms
- no unexplained “signals” if context is missing
- no confusing owner/member instructions
- no dead-end empty state

Allowed restrained language:

```txt
Discover
Featured
Fresh
Prompts
Signals
Tags
Hide
Not interested
Hidden for you
Undo
Share loop
New media post
Import starter kit
```

Forbidden user-facing language:

```txt
For You
Personalized
Adaptive
Learns from you
AI feed
Tailored to you
Based on your taste
Based on your aesthetic taste
Based on your video taste
The algorithm knows
Recommended for you
```

Internal test code may mention forbidden terms only when asserting they are banned.

If copy changes are needed, keep them product-appropriate and consistent with the Signal Room concept.

---

# Command Panel / Runtime UX

Stress every Discovery Loop command from Phase 4:

```txt
discovery-loop:new-media-post
discovery-loop:open-discover
discovery-loop:open-featured
discovery-loop:open-fresh
discovery-loop:open-prompts
discovery-loop:open-signals
discovery-loop:feature-media
discovery-loop:open-media-library
discovery-loop:view-setup
discovery-loop:share-loop
discovery-loop:import-starter-kit
```

Verify:

- role gates are correct
- disabled commands explain why if platform convention supports it
- commands trigger visible UI state
- repeated command use does not duplicate listeners/state
- unknown command no-ops safely
- commands work on mobile layout
- commands work after navigation/focus changes
- commands do not break scroll or overlay state
- feature-media behaves safely when no active media is open
- import starter kit opens the correct Resource Pack flow

---

# Setup UX

Verify first-run setup carefully.

Setup tasks:

```txt
add-loop-description
add-first-media-post
choose-interest-tags
create-first-prompt-label
feature-first-post
add-first-resource
share-loop
```

Check:

- owner can understand each step
- tasks update after real data changes
- tasks do not complete falsely
- tasks do not remain stuck after valid action
- acknowledgement tasks are clear
- setup panel is usable on phone
- setup panel is usable on tablet
- setup panel is usable on desktop
- setup does not overlap composer/detail/resources
- setup state survives refresh if persisted
- completed setup does not dominate the UI forever

---

# Resource Pack / Resource Shelf UX

Verify:

- starter pack import flow is reachable
- imported resources appear in the resource shelf
- text resources open/read cleanly
- link resources open safely
- private/member visibility does not leak to visitor
- missing/failed resource access has a friendly state
- long resource names do not overflow
- resource shelf works on mobile
- resource shelf works in detail
- resource shelf does not trap scroll

---

# Share / Focus / Report UX

Verify:

- share loop copies or opens the right link
- share post/focusPostId opens the correct media detail
- focused detail is owned by Discovery Loop, not generic post focus
- missing focused post shows graceful state
- removed/quarantined focused post does not leak content
- report action targets the correct post/resource/surface
- report UI does not break layout
- visitor/member/owner share states are sane

---

# Ranking / Adaptive Guard UX

Phase 5 added a guarded ranker, default off.

Phase 6 must verify:

- ranker remains off by default unless intentionally enabled
- no UI accidentally calls or exposes ranked feed by default
- no adaptive copy appears
- if a debug/internal rank path exists, it does not leak to normal users
- reason labels, if ever surfaced, are restrained and safe
- suppressed items do not appear if any ranked preview is tested
- removed/quarantined items do not appear if any ranked preview is tested

If product decision is made to surface ranking in Phase 6, that must be treated as a high-risk change and must include:

- copy review
- visual review
- fallback review
- sparse-data review
- cross-viewer review
- cross-verse review
- no forbidden language
- fresh screenshots

Default recommendation:

```txt
Keep adaptive ranking guarded.
Polish the transparent Discovery Loop UI.
Document product-surfacing recommendation separately.
```

---

# Tests To Add / Update

Add tests according to repo conventions.

Minimum categories:

## 1. Frontend source/UI contract tests

Test:

- `.dl` namespace remains scoped
- no forbidden copy
- no raw vector/profile/debug fields
- lane names and setup labels are present
- command IDs still map to visible states
- hide/not-interested copy remains plain
- ranking UI is not exposed by default
- responsive CSS breakpoints exist and are scoped
- dangerous global style dependencies are guarded

## 2. Playwright/device visual tests

Add or extend Playwright coverage for:

- phone
- tablet
- desktop
- owner
- member
- visitor if feasible
- empty state
- dense state
- detail
- composer
- setup
- resource shelf
- command-triggered lane switches
- focusPostId detail
- hide/not-interested + undo

Capture screenshots where repo convention supports it.

Use deterministic mocked data where full live setup is too heavy.

## 3. Overflow/clipping tests

Programmatically check if feasible:

- `document.documentElement.scrollWidth <= viewport width + tolerance`
- no `.dl` critical element has zero width/height
- no primary action button is outside viewport
- no detail/composer panel exceeds viewport without internal scroll
- no major horizontal overflow on mobile

## 4. Accessibility smoke tests

Test or manually verify:

- icon buttons have labels
- focusable controls are reachable
- no obvious missing button text
- ESC/back behavior if supported
- touch target sizes are reasonable

## 5. Command/runtime tests

Run existing Phase 4 command contracts.

Add frontend behavior proof if missing:

- every command changes the expected visible state
- repeated commands do not duplicate listeners
- unmount cleanup works

## 6. Setup/resource/share/focus tests

Verify:

- setup state transitions
- starter pack import path
- resource shelf rendering
- share/focus detail open
- missing focus target fallback

## 7. Regression tests

Run:

- Discovery Loop Phase 1 metadata/backend wiring
- Discovery Loop Phase 2 catalog/compiler
- Discovery Loop Phase 3 frontend source/visual
- Discovery Loop Phase 4 commands/resource pack
- Discovery Loop Phase 4A signal contracts
- Discovery Loop Phase 4B media/vector contracts
- Discovery Loop Phase 5 ranking/moderation/live-proof contracts if feasible
- Reader
- Showcase
- Collection Atlas
- Builder
- Resource Core
- Resource Packs
- frontend build
- backend syntax if backend touched

Document known environmental failures exactly.

---

# Required Report

Create:

```txt
docs/recipes/media-social/reports/phase6_discovery_loop_fresh_user_ux_visual_polish_report.md
```

Use this structure:

```md
# Discovery Loop Phase 6 — Fresh-User UX + Visual Polish Report

## 0. Context

- Date:
- Executor:
- Branch:
- Commit:
- Scope:
- Files changed:
- Tests run:

## 1. Executive Verdict

Include:

- Overall verdict:
- Fresh-user UX status:
- Device coverage status:
- Visual/design-spec status:
- Blueprint compliance status:
- Overflow/clipping status:
- Role UX status:
- Content-state UX status:
- Command/runtime UX status:
- Setup UX status:
- Resource/share/focus/report UX status:
- Copy/accessibility status:
- Adaptive/ranking guard status:
- Regression status:
- Final recipe readiness:

## 2. Audit → Fix → Re-Test Log

For each meaningful issue:

- Issue:
- Impact:
- Fix:
- Verification:
- Adjacent regressions re-run:

If no issues found, describe the audit/test matrix and why confidence is high.

## 3. Blueprint / Design Spec Cross-Check

Document:

- blueprint items checked
- design spec items checked
- deviations found
- corrections made
- doc update recommendations

## 4. Device Matrix Results

Document:

- phone viewport results
- tablet viewport results
- desktop viewport results
- landscape/zoom results if tested
- screenshots generated
- remaining visual risks

## 5. Fresh-User UX

Document:

- fresh owner path
- fresh member path
- visitor path
- empty-state path
- first post path
- setup guidance quality

## 6. Role / Permission UX

Document:

- owner
- manager/mod if supported
- member
- visitor
- disabled/hidden control behavior

## 7. Content-State UX

Document:

- empty
- sparse
- dense
- image
- text
- video-without-thumbnail
- long captions/tags
- resources
- broken/slow/error states

## 8. Command / Runtime UX

Document:

- commands tested
- runtime bridge behavior
- repeated-command behavior
- mobile command behavior
- cleanup behavior

## 9. Setup / Resource / Share / Focus / Report UX

Document:

- setup task behavior
- starter pack flow
- resource shelf
- share links
- focusPostId
- report target behavior
- missing/removed target behavior

## 10. Overflow / Clipping / Layout Hardening

Document:

- issues found
- CSS/components changed
- mobile overflow status
- detail/composer/resource panel sizing
- scroll behavior

## 11. Copy / Accessibility

Document:

- copy changes
- forbidden-copy audit
- accessible labels
- keyboard/focus checks
- contrast/touch target notes
- remaining accessibility follow-ups

## 12. Adaptive Ranking Guard

Document:

- ranker exposure status
- UI copy status
- fallback/safety status if tested
- product recommendation

## 13. Tests

List:

- tests added
- tests run
- pass/fail status
- screenshots/visual artifacts
- known environmental failures
- untested areas

## 14. Regressions Checked

Mention:

- Discovery Loop Phase 1
- Discovery Loop Phase 2
- Discovery Loop Phase 3
- Discovery Loop Phase 4
- Discovery Loop Phase 4A
- Discovery Loop Phase 4B
- Discovery Loop Phase 5
- Reader
- Showcase
- Collection Atlas
- base media_social
- Resource Core
- Resource Packs
- Aesthetic Verse / legacy vector systems if touched

## 15. Deferrals

Only defer non-blocking polish or future product choices.

Do not defer serious UI breakage.

Possible deferrals:

- final product decision to expose guarded ranker
- deeper accessibility audit
- advanced animation polish
- advanced cluster/related-media UI
- future automatic job-runner UI status if desired

## 16. Risks / Follow-Ups

List real remaining risks.

Include:

- device/browser coverage gaps
- any visual edge cases
- any accessibility follow-ups
- ranker productization follow-up
- job runner visibility if relevant

## 17. Final Recommendation

State:

- whether Phase 6 is GREEN / YELLOW / RED
- whether Discovery Loop is MVP-complete
- whether final certification is recommended
- whether blueprint/design doc correction is needed
```

---

# Phase 6 Acceptance Gate

Phase 6 is complete only if all are true:

1. All Phase 0–5 reports were reviewed.
2. Blueprint cross-check completed.
3. Design spec cross-check completed.
4. Phone viewport coverage completed.
5. Tablet viewport coverage completed.
6. Desktop viewport coverage completed.
7. No major horizontal overflow remains.
8. No critical clipping remains.
9. Detail view is usable across devices.
10. Composer is usable across devices.
11. Setup panel is usable across devices.
12. Resource shelf is usable across devices.
13. Command-triggered UI states work.
14. Fresh owner path is understandable.
15. Fresh member path is understandable.
16. Visitor path is not broken.
17. Empty state is friendly and actionable.
18. Dense state remains usable.
19. Long captions/tags/resources do not break layout.
20. Hide/not-interested/undo UX works.
21. Share/focus/report UX works.
22. Role-gated controls are sane.
23. No forbidden adaptive copy appears.
24. No raw vector/profile/signal/debug data appears.
25. Ranker remains guarded unless explicitly productized with safe copy.
26. UI broadly matches Signal Room design spec.
27. Blueprint identity remains correct.
28. Accessibility basics checked.
29. Frontend build passes.
30. Relevant Playwright/device tests pass.
31. Discovery Loop Phase 1–5 regressions pass where feasible.
32. Reader/Showcase/Collection Atlas/base media_social regressions pass.
33. Bugs found were fixed and re-tested.
34. Phase 6 report exists.
35. Report gives a clear MVP-readiness verdict.

If a major device class or role path cannot be tested, mark Phase 6 YELLOW unless the blocker is external and clearly documented.

---

# Forbidden Operations

Do not do any of the following:

```txt
- Do not redesign Discovery Loop into a different product.
- Do not remove the Signal Room identity.
- Do not expose adaptive ranking by default without explicit safe product decision.
- Do not add For You / Personalized / Learns from you / Based on your taste copy.
- Do not expose raw vectors.
- Do not expose raw profiles.
- Do not expose raw signal logs.
- Do not introduce broad global CSS changes that damage other recipes.
- Do not break Reader, Showcase, Collection Atlas, base media_social, Resource Core, or Aesthetic Verse.
- Do not skip mobile testing.
- Do not skip tablet testing.
- Do not skip desktop testing.
- Do not leave known overflow/clipping bugs unfixed without verdict impact.
- Do not call Phase 6 GREEN if fresh users cannot understand what to do.
```

---

# Completion Message

When done, reply with:

```txt
Phase 6 status:
Verdict:
Files changed:
Blueprint/design cross-check:
Device coverage:
Fresh-user UX:
Role UX:
Content-state UX:
Overflow/clipping:
Command/runtime UX:
Setup/resource/share/focus/report UX:
Copy/accessibility:
Adaptive/ranking guard:
Bugs found/fixed:
Tests:
Regressions:
MVP complete?:
Biggest remaining risk:
Report path:
```

---

# Final Strategic Reminder

Phase 5 proved Discovery Loop’s logic can survive real weight.

Phase 6 must prove humans can actually use it.

The correct Phase 6 end state is:

```txt
Discovery Loop feels coherent, responsive, readable, friendly, and stable
across phone, tablet, and desktop,
for owner, member, visitor, fresh, empty, sparse, and dense states,
without violating the blueprint, design spec, or adaptive-copy rules.
```

After Phase 6, Discovery Loop should be ready for final certification.

Which is annoying, because then we will have to admit the recipe is actually good.