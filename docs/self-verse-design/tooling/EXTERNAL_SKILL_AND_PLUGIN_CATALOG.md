# Rora Verse Composition External Skill And Plugin Catalog

Date: 2026-05-08

This catalog is for the upcoming Verse Composition Intelligence phase. It is a recommendation set, not an installation record. A tool listed here is not assumed to be installed unless the active Claude Code session confirms it through `/plugin`, `/agents`, or visible local configuration.

## Inspection Baseline

- Project-local Claude directory exists: `.claude/`.
- Before this setup pass, project-local `.claude/agents/` and `.claude/skills/` did not exist.
- Project-local `.claude/settings.local.json` exists and contains local permission entries. It is not a shared plugin catalog.
- No project `CLAUDE.md` was found.
- `AGENTS.md` exists and is the active repo instruction file.
- No project-local MCP config was found.
- Global Claude Code CLI is present at `/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/claude`, version `2.1.137`.
- Global official marketplace cache is visible at `/home/iamnaym0ri/.claude/plugins/marketplaces/claude-plugins-official`.
- Global known marketplace source is `anthropics/claude-plugins-official`, last updated `2026-04-30T21:17:11.370Z`.
- Installed plugin status could not be verified non-interactively. `claude plugin list` did not return useful output in this shell, so installed plugins must be checked manually in Claude Code with `/plugin`.

## Source References

- Claude Code plugin discovery and install docs: https://code.claude.com/docs/en/discover-plugins
- Claude Code custom subagent docs: https://code.claude.com/docs/en/sub-agents
- Claude Code plugin creation docs: https://code.claude.com/docs/en/plugins
- Public plugin directory: https://claude.com/plugins
- Canva connector directory page: https://claude.com/connectors/canva

## Trust And Risk Rules

- Prefer Anthropic Verified plugins, official vendor MCPs, and vendor-maintained integrations.
- Treat community plugins as `inspect before install`, even when they appear in the official marketplace.
- Any plugin with hooks, MCP servers, external auth, deployment power, database access, or arbitrary local execution is medium or high risk until reviewed.
- Review `README.md`, `.claude-plugin/plugin.json`, `.mcp.json`, `skills/*/SKILL.md`, `agents/*.md`, `commands/*.md`, and `hooks/*` before installing community or high-power plugins.
- Do not install giant bundles or workflow systems for this phase unless a specific recipe session needs them.
- Do not install anything that can mutate code, deploy, or run SQL without an explicit review boundary.

## Claude Design Catalog

| Item | Source And Trust | Helps With | Agent | When To Use | Risk | Required |
| --- | --- | --- | --- | --- | --- | --- |
| Frontend Design | `/plugin install frontend-design@claude-plugins-official`; Anthropic Verified, made by Anthropic | Distinctive production-grade frontend direction, visual hierarchy, non-generic UI decisions | Claude Design, Claude Code | First design pass for each recipe and when implementing recipe UI patterns | Low | Required now |
| Figma | `/plugin install figma@claude-plugins-official`; trusted vendor, made by Figma | Reads Figma files, design tokens, component structure, and handoff frames | Claude Design, Claude Code | Only when real Figma frames or design system files exist | Medium | Optional |
| Claude Design Plugin | Public directory page `https://claude.com/plugins/design`; Anthropic Verified, Claude Cowork-oriented, no Claude Code install command verified | Design critique, UX writing, accessibility audits, research synthesis, dev handoff | Claude Design | If the design phase runs in Claude Cowork rather than Claude Code | Low | Optional |
| Playground | `/plugin install playground@claude-plugins-official`; Anthropic Verified | Interactive HTML playgrounds for component, layout, critique, and concept-map exploration | Claude Design | When exploring recipe differences or producing an interactive design brief | Low | Optional now |
| Canva Connector | Claude connector, made by Canva; read/write connector | Brand boards, presentation/deck artifacts, mood boards, shareable design docs | Claude Design | If Rora wants visual decks or brand kits outside the repo | Medium | Optional |
| Skill Creator | `/plugin install skill-creator@claude-plugins-official`; Anthropic Verified | Turns repeated design/review practice into reusable skills with evals | Claude Design, Claude Code | Later, after the first two or three recipes prove repeatable patterns | Low | Optional later |
| CLAUDE.md Management | `/plugin install claude-md-management@claude-plugins-official`; Anthropic Verified | Audits and updates project memory files | Claude Design, Claude Code | If a future `CLAUDE.md` becomes the shared handoff memory | Medium | Optional later |

Why these matter for Rora: the Chat Community pilot needs three recipes that feel like distinct social products, not three recolored versions of the same dashboard. Design tools should help Claude Design define region purpose, block roles, controls, empty states, mobile behavior, and implementation contracts.

## Claude Code Implementation Catalog

| Item | Source And Trust | Helps With | Agent | When To Use | Risk | Required |
| --- | --- | --- | --- | --- | --- | --- |
| Feature Dev | `/plugin install feature-dev@claude-plugins-official`; Anthropic Verified | Structured exploration, architecture design, implementation review | Claude Code | Before implementing any recipe blueprint that touches compiler, blocks, regions, or behavior policy | Low | Required now |
| Superpowers | `/plugin install superpowers@claude-plugins-official`; community by Jesse Vincent, source `https://github.com/obra/superpowers.git`; inspect before install | Planning, debugging, TDD, subagent-driven development, skill authoring | Claude Code | Optional when a recipe implementation needs strong disciplined workflow | Medium | Optional |
| Context7 | `/plugin install context7@claude-plugins-official`; trusted vendor Upstash | Current library docs and version-specific examples | Claude Code | When React, Vite, Playwright, Supabase, or other docs might be stale | Medium | Recommended |
| TypeScript LSP | `/plugin install typescript-lsp@claude-plugins-official`; Anthropic Verified | JS/TS symbol navigation, diagnostics, references | Claude Code | During frontend/component/compiler work in `rora-frontend` or JS tooling | Medium | Recommended |
| Serena | `/plugin install serena@claude-plugins-official`; community/vendor Oraios, inspect before install | Semantic codebase search and symbol-level edits | Claude Code | Large cross-module refactors after blueprint acceptance | Medium | Optional |
| Code Simplifier | `/plugin install code-simplifier@claude-plugins-official`; Anthropic Verified | Cleans recent code while preserving behavior | Claude Code | After implementing reusable system upgrades, before final review | Medium | Optional |
| Plugin Developer Toolkit | `/plugin install plugin-dev@claude-plugins-official`; Anthropic Verified | Authoring plugins, hooks, MCP configs, agent definitions | Claude Code | Only if Rora later packages this harness as a real plugin | Medium | Optional later |
| Claude Code Setup | `/plugin install claude-code-setup@claude-plugins-official`; Anthropic Verified | Read-only recommendations for skills, hooks, agents, MCPs | Claude Code | At the start of the broader phase to re-check the repo after this manual setup | Low | Recommended |

Implementation catalog guidance: use planning and codebase tools before changing code, implementation tools while upgrading reusable systems, and review tools before claiming completion. Do not use tools to force one-off recipe hacks into shared compiler or block surfaces.

## QA, Screenshot, And Regression Catalog

| Item | Source And Trust | Helps With | Agent | When To Use | Risk | Required |
| --- | --- | --- | --- | --- | --- | --- |
| Playwright | `/plugin install playwright@claude-plugins-official`; trusted vendor Microsoft | Browser automation, screenshots, forms, route checks, E2E QA | Claude Code, QA agents | Every recipe QA pass across desktop, tablet, and mobile | Medium | Required now |
| Chrome DevTools MCP | `/plugin install chrome-devtools-mcp@claude-plugins-official`; trusted vendor Google | Live Chrome inspection, console/network, performance traces, Lighthouse | QA agents | When Playwright screenshots show unclear layout or runtime defects | Medium | Optional |
| PR Review Toolkit | `/plugin install pr-review-toolkit@claude-plugins-official`; Anthropic Verified | Test gap, error handling, type design, code quality, comment accuracy review | Claude Code | After non-trivial code changes and before reporting | Low | Recommended |
| Code Review | `/plugin install code-review@claude-plugins-official`; Anthropic Verified | Multi-agent PR review with confidence scoring | Claude Code | When working on PR branches or high-blast-radius shared systems | Medium | Optional |
| Semgrep | `/plugin install semgrep@claude-plugins-official`; trusted vendor Semgrep, includes scanning hooks/MCP | Static security scanning, secrets and insecure patterns | Security reviewer | If auth, invite, share, SQL, or upload surfaces are touched | High | Optional, inspect first |
| CodeRabbit | `/plugin install coderabbit@claude-plugins-official`; external CodeRabbit CLI required, inspect before install | External AI/static-analyzer code review | Claude Code | Optional second opinion before a complex PR | Medium | Optional |
| GitHub | `/plugin install github@claude-plugins-official`; official GitHub MCP | PRs, issues, Actions, Dependabot, code scanning | Claude Code | If the work moves to GitHub PR review or CI triage | Medium | Optional |

QA rule for this phase: screenshots are evidence, not decoration. A recipe is not considered ready unless screenshots exist for representative desktop, tablet, and mobile states and the visual reviewer can inspect them.

## Architecture, Review, And Safety Catalog

| Item | Source And Trust | Helps With | Agent | When To Use | Risk | Required |
| --- | --- | --- | --- | --- | --- | --- |
| Project-local Rora subagents | `.claude/agents/*.md`; created in this setup pass | Focused Rora-specific review boundaries | Claude Code | For compiler, manifest, block, region, CSS, visual, predefined, Playwright, UX, and empty-state review | Low | Required now |
| Security Guidance | `/plugin install security-guidance@claude-plugins-official`; Anthropic Verified, includes a pre-tool hook | Warnings for command injection, XSS, unsafe code patterns | Claude Code | Before implementation sessions that may edit frontend or backend files | Medium | Recommended |
| Hookify | `/plugin install hookify@claude-plugins-official`; Anthropic Verified, hook authoring | Custom guardrails for repo-specific bad behaviors | Claude Code | Later, after repeated risky behaviors become clear | Medium | Optional later |
| Supabase | `/plugin install supabase@claude-plugins-official`; trusted vendor/community Supabase plugin | SQL, auth, storage, project logs, types | Claude Code | Only if recipe persistence or database policy changes become necessary | High | Optional, not now |
| Vercel | `/plugin install vercel@claude-plugins-official`; trusted vendor Vercel | Deployment, logs, domains, env vars | Claude Code | Deployment or production log work only | High | Optional later |
| Postman | `/plugin install postman@claude-plugins-official`; trusted vendor plugin, external MCP | API collections, contract tests, mocks, API security audit | Claude Code | If backend route contracts expand for recipe support | Medium | Optional later |
| Context7 | `/plugin install context7@claude-plugins-official`; trusted vendor Upstash | Current docs for dependencies | Claude Code | Before using APIs that may have changed | Medium | Recommended |

Safety catalog rule: security, auth, moderation, audit, Supabase SQL, deployment, and hooks require explicit install review and a scoped user intent before activation.

## Optional Later Catalog

| Item | Source And Trust | Helps With | Agent | When To Use | Risk | Required |
| --- | --- | --- | --- | --- | --- | --- |
| Linear or Atlassian | Official marketplace listings, vendor integrations | Issues, sprint planning, design task tracking | Product/PM agent | If recipe work becomes tracked outside docs | Medium | Optional |
| Sentry | Official marketplace listing, vendor integration | Runtime error monitoring | QA/ops agent | After production-facing recipe rollout | Medium | Optional |
| PostHog | Official marketplace listing, vendor integration | Analytics, feature flags, product behavior | Product/QA agent | When measuring recipe success in live usage | Medium | Optional |
| Greptile or Sourcegraph | Official marketplace/community listings, inspect before install | Cross-repo semantic search | Codebase explorer | Only if local repo search becomes insufficient | Medium | Optional |
| Firecrawl | Official marketplace listing, inspect before install | Web crawling and research capture | Design/research agent | Only if external product inspiration needs structured capture | Medium | Optional |
| Aikido, Sonatype, Endor Labs, Qodo | Security/vendor marketplace listings | Supply chain and code security | Security reviewer | If Rora starts security hardening around recipe code | High | Optional |
| Session Report | `/plugin install session-report@claude-plugins-official`; Anthropic Verified | Claude session usage reports | Coordinator | If long design/implementation sessions need usage retrospectives | Low | Optional |

## Required First Install Set

Recommended first set for the Chat Community pilot:

```text
/plugin marketplace update claude-plugins-official
/plugin install frontend-design@claude-plugins-official
/plugin install feature-dev@claude-plugins-official
/plugin install playwright@claude-plugins-official
/plugin install pr-review-toolkit@claude-plugins-official
/plugin install claude-code-setup@claude-plugins-official
```

Recommended second set after manual review:

```text
/plugin install context7@claude-plugins-official
/plugin install typescript-lsp@claude-plugins-official
/plugin install security-guidance@claude-plugins-official
```

Optional, inspect before install:

```text
/plugin install superpowers@claude-plugins-official
/plugin install serena@claude-plugins-official
/plugin install chrome-devtools-mcp@claude-plugins-official
/plugin install supabase@claude-plugins-official
/plugin install semgrep@claude-plugins-official
```
