# Rora Subagent Catalog

Date: 2026-05-08

Project-local subagent drafts live in `.claude/agents/`. Claude Code project subagents are Markdown files with YAML frontmatter. They are intended to constrain review work and preserve main-session context during the Verse Composition Intelligence phase.

All agents in this setup are reviewer or runner agents. None should directly implement product changes. The Playwright runner may create screenshot/test artifacts as part of QA; all other agents are read-only.

## Subagent Matrix

| Subagent | Purpose | Tools Allowed | Mode | Invoke When | Required Output | Pass/Fail Criteria |
| --- | --- | --- | --- | --- | --- | --- |
| `rora-codebase-explorer` | Map relevant compiler, manifest, block, region, route, and CSS files without edits | `Read`, `Grep`, `Glob` | Read-only | Before design or implementation planning | File map, current contracts, risks, unknowns | Pass if it identifies exact files and distinguishes verified facts from assumptions |
| `rora-compiler-manifest-reviewer` | Review compiler, manifest, behavior, recipe, and validator changes | `Read`, `Grep`, `Glob` | Read-only | Any change to `backend-logic/verseArch/templateCompiler/` or manifest contracts | Findings with file references and contract impact | Pass if self-verse manifest truth stays coherent and predefined contracts remain isolated |
| `rora-block-contract-reviewer` | Review block variants, props, data ownership, and reusability | `Read`, `Grep`, `Glob` | Read-only | Any new or changed block variant | Reusability findings, prop contract issues, predefined risk | Pass if block changes are reusable, not recipe-only hacks |
| `rora-region-orchestration-reviewer` | Review region roles, owned data, accepted block roles, density, and mobile coordination | `Read`, `Grep`, `Glob` | Read-only | Any region policy or layout orchestration change | Region contract critique and mobile implications | Pass if every region has purpose, accepted roles, and responsive behavior |
| `rora-css-responsive-reviewer` | Review CSS layout, overflow, sticky, scroll, density, breakpoints, and mobile behavior | `Read`, `Grep`, `Glob` | Read-only | Any frontend layout or visual recipe implementation | CSS risk list and viewport checks to run | Pass if no obvious overflow, hidden controls, cramped panels, or broken mobile stacking |
| `rora-visual-qa-reviewer` | Review screenshots and score visual/product quality | `Read`, `Grep`, `Glob` | Read-only | After screenshots are captured | Scores, screenshot-specific critique, required fixes | Pass if recipe meets rubric threshold and defects are tied to screenshots |
| `rora-predefined-regression-reviewer` | Verify predefined Verses remain sealed from self-verse adaptation | `Read`, `Grep`, `Glob` | Read-only | After block, region, compiler, CSS, or manifest work | Predefined safety verdict and exact checks | Pass if Aesthetic/predefined paths do not consume self-verse-only contracts accidentally |
| `rora-playwright-qa-runner` | Run focused browser/screenshot checks and summarize failures | `Read`, `Grep`, `Glob`, `Bash` | Execution-only, no code edits | After implementation reaches a runnable state | Commands run, screenshots, failures, artifacts | Pass if desktop/tablet/mobile screenshots exist and route/runtime checks pass |
| `rora-product-ux-reviewer` | Judge whether a recipe feels like a real social product | `Read`, `Grep`, `Glob` | Read-only | During blueprint review and post-screenshot critique | Product verdict, missing workflows, controls, empty-state issues | Pass if the recipe has clear jobs, visible controls, and distinct social behavior |
| `rora-empty-state-reviewer` | Review empty/new Verse states for usefulness and life | `Read`, `Grep`, `Glob` | Read-only | Blueprint review and implementation review for new/empty surfaces | Empty-state gaps, first-action recommendations, owner/member split | Pass if empty states teach action and expose appropriate controls |

## Invocation Pattern

Use these agents selectively:

- Before implementation: `rora-codebase-explorer`, `rora-product-ux-reviewer`, `rora-compiler-manifest-reviewer`.
- During implementation review: `rora-block-contract-reviewer`, `rora-region-orchestration-reviewer`, `rora-css-responsive-reviewer`.
- During QA: `rora-playwright-qa-runner`, `rora-visual-qa-reviewer`, `rora-predefined-regression-reviewer`.
- When a recipe looks lifeless: `rora-empty-state-reviewer` and `rora-product-ux-reviewer`.

## Non-Goals

- Subagents should not design recipes on their own.
- Subagents should not install plugins.
- Subagents should not mutate product files unless a future phase explicitly creates write-capable implementation agents.
- Subagents should not report confidence without file or screenshot evidence.

