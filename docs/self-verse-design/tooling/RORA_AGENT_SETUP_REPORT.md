# Rora Agent Setup Report — Phase 11 UX Tooling

Date: 2026-05-08
Scope: Project-local subagent setup for the Verse Composition Intelligence phase. No product code changed.

## Agents created

All 12 agents live under `.claude/agents/` as markdown files with YAML frontmatter (`name`, `description`, `tools`) followed by an instruction body. Format matches Claude Code's project-local subagent convention used by the existing Rora agents in this repo.

| # | Agent | File | Tools | When Claude Code should invoke |
|---|-------|------|-------|--------------------------------|
| 1 | rora-codebase-explorer | `.claude/agents/rora-codebase-explorer.md` | Read, Grep, Glob | Before any recipe planning, to map current compiler/manifest/block/region/CSS surfaces. |
| 2 | rora-compiler-manifest-reviewer | `.claude/agents/rora-compiler-manifest-reviewer.md` | Read, Grep, Glob | When touching `compiler.cjs`, diversityCatalog, behaviorContract, validator, recipe catalogs, region policies, manifest fields, or compiled payload shape. |
| 3 | rora-block-contract-reviewer | `.claude/agents/rora-block-contract-reviewer.md` | Read, Grep, Glob | When modifying FeedBlock, ChatBlock, Board blocks, NavBarBlock, owner panel, BlockShell, blockPayload, or any shared block. |
| 4 | rora-region-orchestration-reviewer | `.claude/agents/rora-region-orchestration-reviewer.md` | Read, Grep, Glob | When implementing/reviewing region policies, recipe layouts, acceptedBlockRoles, sharedDataHints, region roles, mobile collapse. |
| 5 | rora-css-responsive-reviewer | `.claude/agents/rora-css-responsive-reviewer.md` | Read, Grep, Glob | After any recipe implementation that changes CSS, block/region layout, responsive behavior, scrolling, or mobile surface tabs. |
| 6 | rora-visual-qa-reviewer | `.claude/agents/rora-visual-qa-reviewer.md` | Read | After Playwright/browser screenshots are captured for a recipe, archetype, or regression path. |
| 7 | rora-predefined-regression-reviewer | `.claude/agents/rora-predefined-regression-reviewer.md` | Read, Grep, Glob | After any change that could affect predefined Verses (Aesthetics, tech, anime, car). |
| 8 | rora-playwright-qa-runner | `.claude/agents/rora-playwright-qa-runner.md` | Bash, Read, Grep, Glob | After recipe implementation to run browser QA, capture desktop/tablet/mobile screenshots, verify routes. |
| 9 | rora-product-ux-reviewer | `.claude/agents/rora-product-ux-reviewer.md` | Read, Grep, Glob | When reviewing Claude Design blueprints or implemented recipes for product purpose, UX clarity, journey. |
| 10 | rora-empty-state-reviewer | `.claude/agents/rora-empty-state-reviewer.md` | Read, Grep, Glob | When designing/implementing recipes — newly created Verses start empty and must still feel alive. |
| 11 | rora-behavior-algorithm-reviewer | `.claude/agents/rora-behavior-algorithm-reviewer.md` | Read, Grep, Glob | When proposing or modifying behavior posture, behaviorContract, diversityCatalog, recipe behavior policies. |
| 12 | rora-recipe-implementation-coordinator | `.claude/agents/rora-recipe-implementation-coordinator.md` | Read, Grep, Glob | At the start of implementing a Claude Design recipe blueprint — produces task breakdown and agent invocation plan. |

## Tool access posture

- All 12 agents are read-only by default (Read/Grep/Glob).
- Only `rora-playwright-qa-runner` has Bash, scoped to running browser QA / build commands.
- No agent has Write or Edit. Product changes remain the responsibility of the main Claude Code agent under user supervision.

This matches the brief: "no agent is allowed to make product changes unless explicitly intended."

## Verification performed

- Confirmed all 12 expected files exist under `.claude/agents/` with the exact filenames specified in the parking-lot brief.
- Confirmed each file uses the same YAML frontmatter shape (`name`, `description`, `tools`) already used by the pre-existing Rora agents in this repo, so format compatibility is inherited from working examples.
- Confirmed each agent description is action-oriented and tells Claude Code *when* to invoke it (not just what it is).
- Confirmed read-only posture on every agent except the Playwright runner.

## Manual verification still recommended

The user should do these checks inside Claude Code itself, since they require the live runtime:

1. Run `/agents` in Claude Code and confirm all 12 `rora-*` agents appear in the list.
2. Confirm each agent's description renders cleanly (no YAML parse errors).
3. Spot-check one agent (e.g. `rora-codebase-explorer`) by invoking it on a small mapping question to verify routing works.

## Next step

Hand off to Claude Design to produce the **Chat Community recipe blueprint**. Once the blueprint exists, Claude Code begins implementation by invoking `rora-recipe-implementation-coordinator` first, then proceeds through the agent gates it specifies.

No product code, compiler code, or Verse UI was changed in this setup.
