# Recipe-Era Archive Pre-Move Plan — 2026-08-13

## Checkpoint verdict

`READY_TO_ARCHIVE`

Part A retired-recipe creation tests are green. This plan therefore authorizes the copy, digest verification, and Git-aware source removal sequence described in `docs/parking3.md`. It does not authorize a commit, push, deploy, production query, database migration, or production data mutation.

## Baseline and ownership

- Source repository: `/home/iamnaym0ri/projects/rora`
- Branch and baseline HEAD: `main` at `10c943171ea976383da57fa77fea5b4acd625c86`
- Archive destination: `/home/iamnaym0ri/projects/rora-archives/recipe-era-2026-08-13`
- Destination topology: writable plain directory; not a Git worktree; no additional `AGENTS.md`
- Collision state: archive root did not exist before this job
- Original dirty path: `docs/parking3.md`, owned by the user and excluded from the archive
- Task-owned source/test edits from Part A are also excluded from the archive

## Inventory result

| Measure | Result |
| --- | ---: |
| Documentation files inspected | 1,275 |
| Files selected for archive | 1,142 |
| Files kept active | 133 |
| Selected bytes | 113,009,995 |
| Maximal evidence/proof directories | 34 |
| Selected dirty or untracked files | 0 |
| Selected symlinks | 0 |
| Destination collisions | 0 |

Every selected item is tracked at the baseline, unchanged at move time, and has a deterministic destination. SHA-256, byte size, ownership, class, reason, replacement authority, and reference disposition are recorded per file in the machine-readable pre-move plan under the archive root.

## Move classification

The selected set contains completed or superseded recipe-era construction, recon, rebuild, redesign, polish, responsive/a11y correction, one-off closure, and their evidence artifacts:

- historical Discovery Loop and Collection Atlas construction/polish material;
- historical Hearth and Open Hours cross-recipe construction material;
- Channel Hub intermediate blueprints, implementation/review history, polish rounds, and evidence;
- Reader intermediate recon, closeout, responsive, stabilization, polish, and evidence;
- Showcase Wall intermediate recon and owner-polish rounds with evidence;
- superseded Design Studio reconstruction, realignment, refinement, preset, and evidence rounds;
- superseded Verse Creator/Verse Studio reconstruction reports and self-Verse rebuild captures;
- recipe-era tooling and consolidated construction proof sets.

The archive preserves the original relative source path beneath a recipe/system taxonomy, so duplicate basenames cannot collide and every move is reversible.

## Explicit keep set

The active tree retains:

- `docs/blueprint.md`, `docs/variant-layer-docs/variantContext.md`, and `docs/variant-layer/DECISIONS.md`;
- current frozen Shape Contracts, API/DB contracts, Config Core and Design Studio authorities;
- default-binding, binding lifecycle, migration/application, packaging, operator, security, production-health, and activation authorities;
- compact current Channel Hub, Reader, and Showcase Wall authority/handoff reports;
- Phase 0–3 compatibility and legacy/predefined-verse authorities;
- next-phase Command Panel V2, Creator V2, layout, main-app, Admin, and final-certification work;
- all `docs/parking*.md`, owner notes, and uncertain-purpose documents.

## Dependency and safety disposition

- Test evidence output paths are redirected to local ignored `test-results/recipe-era/**`; no build or test will read or write the sibling archive.
- Current indexes and operational documents that refer to selected history will be repointed through the active archive pointer or the archive manifest.
- Historical report bytes will not be rewritten.
- Immutable/historical references are preserved through exact old-path-to-new-path manifest mappings.
- No production metadata, binding JSONB, audit row, recipe/runtime source, or existing Verse is selected.
- A content scan found no `.env`, database dump, credential value, private key, bearer token, live private payload, or signed URL. Environment-variable names in historical setup text do not contain secret values.

## Safe transaction

1. Write the CSV/JSON move plan and human archive index without overwriting any existing destination.
2. Copy each selected regular file to its deterministic destination.
3. Reconcile file count, total bytes, and every SHA-256 digest.
4. Only after complete reconciliation, remove the exact tracked source paths with a pathspec-file-driven `git rm`.
5. Repair active references and run link/reference, build/test, diff, and digest checks.

If any copy, collision, digest, or path validation fails, source removal must not run.
