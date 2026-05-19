# Rora Verse Composition Tooling Setup Report

Date: 2026-05-08

## Scope

Prepared tooling and workflow documentation for the upcoming Rora Verse Composition Intelligence phase. No Rora product code, compiler code, CSS, frontend UI, backend routes, or migrations were changed.

## Inspected

- `docs/parkingLot.md`
- `AGENTS.md`
- `.claude/`
- `.claude/settings.local.json`
- Global Claude Code CLI presence and version
- Global official marketplace cache under `/home/iamnaym0ri/.claude/plugins/marketplaces/claude-plugins-official`
- Global `known_marketplaces.json`
- Existing docs under `docs/`
- Existing self-verse reports under `docs/reports/`
- Root and frontend package scripts
- Playwright config locations
- Relevant self-verse compiler/catalog files for workflow context

## Current Repo And Claude Inventory

| Item | Status |
| --- | --- |
| `.claude/` | Exists |
| `.claude/settings*` | `.claude/settings.local.json` exists |
| `.claude/skills/` | Not present |
| `.claude/agents/` | Not present before this setup pass; created by this pass |
| Project `CLAUDE.md` | Not found |
| Project `AGENTS.md` | Present |
| Project MCP config | Not found |
| Project plugin config | Not found |
| Project hooks | Not found |
| Project subagent files | None before this pass |
| Global Claude CLI | Present, version `2.1.137` |
| Global official marketplace cache | Present |
| Installed Claude Code plugins | Not verified |
| Existing agent workflow docs | `docs/parkingLot.md`, `docs/parking2.md`, `docs/parking3.md`, older reports |
| Existing recipe/design docs | No `docs/self-verse-design/` docs before this pass |
| Existing visual QA evidence | `docs/reports/self-verse-playwright-ui-audit-2026-05-05.md` and screenshot artifacts |
| Existing Playwright configs | `rora-frontend`, `rora-admin-portal`, `rora-landing`, `rora-waitlist` |

## Could Access

- Project-local `.claude/settings.local.json`.
- Global Claude CLI path and version: `2.1.137`.
- Official marketplace cache and marketplace metadata.
- Public Claude plugin documentation and plugin directory pages.
- Public Claude Code subagent and plugin docs.

## Could Not Verify

- Installed plugin state inside an interactive Claude Code session. The non-interactive `claude plugin list` command did not return useful output.
- Authenticated plugin connector status for GitHub, Figma, Canva, Supabase, Vercel, Semgrep, CodeRabbit, or similar integrations.
- Global private plugin installs not represented in visible files.
- Interactive `/agents` UI validation. The project-local agent files must be checked manually inside Claude Code.

## Docs Created

- `docs/self-verse-design/tooling/EXTERNAL_SKILL_AND_PLUGIN_CATALOG.md`
- `docs/self-verse-design/tooling/INSTALLATION_AND_ACTIVATION_GUIDE.md`
- `docs/self-verse-design/tooling/SUBAGENT_CATALOG.md`
- `docs/self-verse-design/tooling/CHAT_COMMUNITY_RECIPE_WORKFLOW.md`
- `docs/self-verse-design/tooling/RECIPE_BLUEPRINT_EXPECTATIONS.md`
- `docs/self-verse-design/tooling/VISUAL_QA_RUBRIC.md`
- `docs/self-verse-design/tooling/WHY_THIS_PHASE_EXISTS.md`
- `docs/self-verse-design/tooling/RORA_VERSE_COMPOSITION_TOOLING_SETUP_REPORT.md`

## Subagents Created

- `.claude/agents/rora-codebase-explorer.md`
- `.claude/agents/rora-compiler-manifest-reviewer.md`
- `.claude/agents/rora-block-contract-reviewer.md`
- `.claude/agents/rora-region-orchestration-reviewer.md`
- `.claude/agents/rora-css-responsive-reviewer.md`
- `.claude/agents/rora-visual-qa-reviewer.md`
- `.claude/agents/rora-predefined-regression-reviewer.md`
- `.claude/agents/rora-playwright-qa-runner.md`
- `.claude/agents/rora-product-ux-reviewer.md`
- `.claude/agents/rora-empty-state-reviewer.md`

## Recommended First Installs

Run inside Claude Code:

```text
/plugin marketplace update claude-plugins-official
/plugin install frontend-design@claude-plugins-official
/plugin install feature-dev@claude-plugins-official
/plugin install playwright@claude-plugins-official
/plugin install pr-review-toolkit@claude-plugins-official
/plugin install claude-code-setup@claude-plugins-official
```

Then inspect and consider:

```text
/plugin install context7@claude-plugins-official
/plugin install typescript-lsp@claude-plugins-official
/plugin install security-guidance@claude-plugins-official
```

## Risks

- Some useful marketplace entries are community or external-vendor tools. They should be inspected before install.
- Hook, MCP, database, deployment, and external-auth plugins carry higher operational risk.
- The repo has no `CLAUDE.md`; `AGENTS.md` is the current instruction source.
- `docs/self-verse-rebuild/` exists but is empty even though code comments reference older phase docs under that path.
- The local `docs/parkingLot.md` file was already modified before this setup pass and was not edited.

## Exact Next Action

Open Claude Code in this repo and run:

```text
/plugin
/plugin marketplace update claude-plugins-official
/agents
```

Confirm the required plugins and project-local Rora agents are visible. Then start the Chat Community pilot with Claude Design producing blueprints only, not implementation.

## Tool Selection For The Pilot

Claude Design should use first:

- `frontend-design`
- Optional `playground`
- Optional Figma or Canva only if real design assets or brand material exist

Claude Code should use first:

- `feature-dev`
- Rora project subagents
- `playwright`
- `pr-review-toolkit`
- Optional `context7` and `typescript-lsp`

QA should use:

- `rora-playwright-qa-runner`
- `rora-visual-qa-reviewer`
- `rora-css-responsive-reviewer`
- `rora-predefined-regression-reviewer`

## Chat Community Pilot Next Step

Claude Design should produce three blueprints:

- `conversation_hub`
- `private_circle`
- `creator_lounge`

Each blueprint must define region roles, block variants, empty-state behavior, action slots, behavior policy posture, responsive behavior, implementation mapping, QA screenshots, and predefined regression expectations.
