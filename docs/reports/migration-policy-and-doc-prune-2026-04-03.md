# Migration Policy And Doc Prune Report

Date: 2026-04-03

## Objective

Apply the requested repo cleanup by deleting old migration files, removing audit markdown files under `docs/`, and updating the repo policy so future small and medium database changes are executed directly against the live database instead of being added as migration files.

## Fixed

- Deleted all `supabase/migrations/*.sql` files dated before `2026-03-27`.
- Deleted all markdown files under `docs/` with `audit` in the filename.
- Updated `AGENTS.md` with the new migration handling rule:
  - small and medium Supabase migrations should be run directly against the live production database using backend `.env` credentials
  - new migration files should be reserved for critical or otherwise high-impact database changes

## Evidence

- Remaining migration files now begin at `20260327000040_seed_asset_moderation_portal_sync.sql`.
- `find docs -type f -iname '*audit*.md'` returns no files after cleanup.

## Deferred

- No live SQL was executed in this pass. This was a repo-policy and repo-cleanup change only.
- Non-audit reports and non-audit docs were left in place.

## Audit Mismatch Items

- None.

## Verification

- `find supabase/migrations -maxdepth 1 -type f -name '*.sql' -printf '%f\n' | sort` shows only `2026-03-27` and newer migration files.
- `find docs -type f -iname '*audit*.md'` returns no results.
- `git status --short AGENTS.md supabase/migrations docs` shows the expected deletions and the `AGENTS.md` policy update.

## Risk Note

- Deleting older migration files removes repo-local schema history and may prevent a full schema rebuild from repo migrations alone. That is now consistent with the new repo rule you requested, but it is still a real tradeoff.
