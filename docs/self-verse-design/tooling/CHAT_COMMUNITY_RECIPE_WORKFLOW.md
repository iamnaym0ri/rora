# Chat Community Recipe Workflow

Date: 2026-05-08

This workflow prepares the first Verse Composition pilot for the `chat_community` archetype. It does not design or implement the recipes yet.

## Target Recipes

- `conversation_hub`: lively community chat home for active groups.
- `private_circle`: smaller invite-only social space with trust, members, and warmth.
- `creator_lounge`: creator-led lounge blending updates, pinned drops, chat, and member presence.

These recipes must look different, function differently, and teach reusable system patterns.

## Stage 0: Setup Gate

Inputs:

- `docs/self-verse-design/tooling/EXTERNAL_SKILL_AND_PLUGIN_CATALOG.md`
- `docs/self-verse-design/tooling/INSTALLATION_AND_ACTIVATION_GUIDE.md`
- `.claude/agents/*.md`

Required checks:

- Confirm `/plugin` works.
- Confirm required plugins are installed or consciously skipped.
- Confirm `/agents` shows the Rora project-local agents.
- Confirm no product code changes are made before a blueprint exists.

Output:

- Setup ready verdict.
- List of installed tools and skipped tools.

## Stage 1: Claude Design Repo Read

Claude Design should read:

- `AGENTS.md`
- `docs/parkingLot.md`
- `backend-logic/verseArch/templateCompiler/`
- `rora-frontend/src/verseBuilderCatalog.js`
- `rora-frontend/src/blocks/`
- Existing self-verse audit reports in `docs/reports/`

Use:

- `frontend-design` for design-quality pressure.
- `rora-codebase-explorer` for file mapping if Claude Design is running inside Claude Code.
- Optional `playground` for visual exploration artifacts.

Output:

- Current architecture map.
- Gaps between current `chat_community` defaults and desired product-grade recipes.
- Non-goals and safety constraints.

## Stage 2: Claude Design Recipe Blueprints

Claude Design produces one blueprint per recipe:

- `conversation_hub`
- `private_circle`
- `creator_lounge`

Each blueprint must include the sections defined in `RECIPE_BLUEPRINT_EXPECTATIONS.md`.

Required design distinctions:

- Different layout posture.
- Different region roles.
- Different empty states.
- Different action slots and owner/member controls.
- Different behavior policy posture.
- Different mobile behavior.
- Different visual hierarchy.

Output:

- Three implementation-ready blueprint documents.
- A shared reusable-system delta list.

## Stage 3: Claude Code Implementation Planning

Claude Code reads:

- The chosen recipe blueprint.
- The shared reusable-system delta list.
- Compiler, manifest, behavior, block, region, and CSS files.

Use:

- `feature-dev` or equivalent structured planning.
- `rora-codebase-explorer`.
- `rora-compiler-manifest-reviewer`.
- `rora-region-orchestration-reviewer`.
- `rora-block-contract-reviewer`.

Output:

- Implementation plan grouped by reusable system changes.
- Files expected to change.
- Tests and screenshot matrix.
- Predefined regression risk list.

## Stage 4: Reusable System Implementation

Claude Code may implement only after the plan is accepted by the active session.

Implementation should upgrade reusable systems, such as:

- Block variants and prop contracts.
- Region role contracts and placement logic.
- Compiler recipe selection.
- Manifest outputs.
- Behavior policies.
- Empty-state playbooks.
- Action-slot contracts.
- Responsive CSS contracts.

Implementation must not:

- Patch one recipe with hardcoded frontend-only exceptions.
- Blur self-verse and predefined Verse contracts.
- Change backend request/response contracts without explicit need.
- Add database migrations for small/medium Supabase changes in this phase.

Output:

- Small, reviewable diffs.
- Notes mapping each change to blueprint requirement.

## Stage 5: QA And Screenshot Evidence

Use:

- `rora-playwright-qa-runner`.
- `rora-css-responsive-reviewer`.
- `rora-visual-qa-reviewer`.
- `rora-predefined-regression-reviewer`.

Required screenshots:

- Desktop: 1440 x 900.
- Tablet: 834 x 1112 or equivalent.
- Mobile: 390 x 844.
- Empty/new Verse state.
- Populated representative state if data fixtures are available.
- Owner-visible controls where applicable.
- Member-visible controls where applicable.
- Aesthetic/predefined regression views.

Output:

- Screenshot artifact paths.
- Test commands and results.
- Visual QA scores.
- Predefined regression verdict.

## Stage 6: Fix Loop

The visual reviewer and predefined reviewer must produce findings before final fixes.

Fix loop order:

1. Correct functional or contract bugs.
2. Correct overflow, hidden controls, and mobile layout bugs.
3. Correct visual coherence and empty-state issues.
4. Re-run screenshots.
5. Re-run predefined regression checks.

Output:

- Updated screenshots.
- Remaining risks or deferred items.

## Stage 7: Report

Write a detailed report under `docs/reports/` for each implementation pass.

Report must include:

- Fixed items.
- Partially fixed items.
- Deferred items.
- Audit mismatches.
- Screenshots captured.
- Tests run.
- Predefined regression result.
- Exact next action.

## First Run Sequence

1. Claude Design uses frontend/product/visual tools, reads the repo, and designs the three Chat Community recipes.
2. Claude Design outputs full blueprints and a reusable-system delta list.
3. Claude Code uses planning/context tools and Rora subagents to map compiler, blocks, regions, behavior, and CSS.
4. Claude Code implements reusable system upgrades for one chosen recipe first.
5. QA uses Playwright and screenshots across desktop, tablet, and mobile.
6. Visual reviewer scores screenshots using `VISUAL_QA_RUBRIC.md`.
7. Predefined reviewer verifies Aesthetic and predefined Verse safety.
8. Claude Code writes an implementation and QA report under `docs/reports/`.

