# Installation And Activation Guide

Date: 2026-05-08

This guide separates manual Claude Code actions from what Codex can safely prepare in the repo. Codex cannot honestly claim that a Claude Code plugin is installed unless the interactive Claude Code session confirms it.

## Manual Claude Code Plan

Run these inside Claude Code from the Rora repo root.

1. Confirm version and plugin support:

```text
/status
/plugin
```

Why: `/plugin` should open the plugin manager. If it is missing, update Claude Code and restart. The CLI available in this environment reports `2.1.137`, but the active Claude Code session still needs to be checked interactively.

2. Refresh the official marketplace:

```text
/plugin marketplace list
/plugin marketplace update claude-plugins-official
```

Why: the official marketplace is visible locally, but its cache was last seen updated on 2026-04-30. Refresh before installing.

3. If the official marketplace is missing:

```text
/plugin marketplace add anthropics/claude-plugins-official
/plugin marketplace update claude-plugins-official
```

Why: official docs state that `claude-plugins-official` should normally be available automatically, but this repairs a missing or stale local configuration.

4. Install the first required set:

```text
/plugin install frontend-design@claude-plugins-official
/plugin install feature-dev@claude-plugins-official
/plugin install playwright@claude-plugins-official
/plugin install pr-review-toolkit@claude-plugins-official
/plugin install claude-code-setup@claude-plugins-official
```

Why:

- `frontend-design`: design-quality pressure for recipe experience work.
- `feature-dev`: structured implementation flow with exploration, architecture, and review.
- `playwright`: browser screenshots and route checks.
- `pr-review-toolkit`: focused review agents for tests, quality, types, and error handling.
- `claude-code-setup`: read-only re-check of suggested automation once this harness exists.

5. Reload plugins if prompted:

```text
/reload-plugins
```

Why: Claude Code may require a reload after installing or updating plugin definitions.

6. Install the second recommended set after inspecting entries in `/plugin`:

```text
/plugin install context7@claude-plugins-official
/plugin install typescript-lsp@claude-plugins-official
/plugin install security-guidance@claude-plugins-official
```

Why:

- `context7`: current docs for React, Vite, Playwright, Supabase, and other dependencies.
- `typescript-lsp`: code intelligence for JS/TS files.
- `security-guidance`: hook-based warnings for unsafe edit patterns.

7. Optional installs, only after review:

```text
/plugin install superpowers@claude-plugins-official
/plugin install serena@claude-plugins-official
/plugin install chrome-devtools-mcp@claude-plugins-official
/plugin install figma@claude-plugins-official
```

Why:

- `superpowers`: useful workflow bundle, but community source. Inspect first.
- `serena`: powerful semantic code tools. Inspect first because it can assist edits.
- `chrome-devtools-mcp`: strong debug and performance tooling, but broad browser access.
- `figma`: useful only when there are real Figma handoff files.

8. High-power installs, not recommended until a task needs them:

```text
/plugin install supabase@claude-plugins-official
/plugin install semgrep@claude-plugins-official
/plugin install vercel@claude-plugins-official
/plugin install coderabbit@claude-plugins-official
```

Why: these introduce database, hooks/scanning, deployment, or external review capabilities. Use them only with explicit scope.

9. Verify project-local subagents:

```text
/agents
```

What to check:

- Project agents from `.claude/agents/` should be visible.
- The Rora-specific agents should be project-scoped, not user-scoped.
- Their tool access should remain constrained. Review any tool warnings in the UI.

10. Inspect installed state:

```text
/plugin
/help
/agents
```

Why: confirm slash commands and agents are visible before the Chat Community pilot starts.

## Plugin Inspection Checklist

Before installing any community, hook, MCP, database, or deployment plugin:

- Read the plugin page in `https://claude.com/plugins`.
- Review the source URL shown in the marketplace entry when available.
- If cached locally, review `README.md`, `.claude-plugin/plugin.json`, `.mcp.json`, `skills/*/SKILL.md`, `agents/*.md`, `commands/*.md`, and `hooks/*`.
- Check whether it starts local servers, uses network access, writes files, runs hooks, runs SQL, deploys, or needs external auth.
- Install at user scope only if it is broadly useful. Prefer project/local scope for Rora-specific experiments.
- Avoid auto-updating third-party marketplaces unless the source is trusted and reviewed.

## Codex-Assisted Plan

Codex can safely do these things directly:

- Create repo documentation under `docs/self-verse-design/tooling/`.
- Create project-local subagent drafts under `.claude/agents/`.
- Create a setup report under `docs/reports/`.
- Inspect visible repo files, package scripts, existing Playwright configs, and visible Claude marketplace cache.
- Produce exact install command lists.
- Verify that created Markdown files exist and have valid frontmatter where applicable.

Codex cannot safely do these things from this shell:

- Operate the interactive Claude Code `/plugin` UI.
- Authenticate GitHub, Figma, Canva, Supabase, Vercel, Semgrep, CodeRabbit, or similar integrations.
- Prove a plugin is active inside your future Claude Code session.
- Use `/agents` interactively to confirm UI-level tool warnings.
- Know private/global plugin installs that are not visible in files or a working CLI command.

## Activation Sequence For The Chat Community Pilot

1. Install or confirm the first required plugin set.
2. Open `/agents` and confirm the Rora project agents are visible.
3. Start Claude Design with `frontend-design` active.
4. Produce recipe blueprints before any implementation.
5. Start Claude Code with `feature-dev`, the Rora subagents, and Playwright available.
6. Require screenshots and predefined regression review before any completion claim.

