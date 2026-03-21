# AGENTS.md

## Repo rules
- Preserve existing request/response contracts unless the task explicitly requires change.
- Do not modify unrelated backend functions.
- Use existing logger utilities instead of console.log/error.
- Prefer small, reviewable diffs.
- Reuse existing validation and rate-limit patterns already in the repo.
- Preserve Supabase-based architecture and current service signatures.
- For security, moderation, audit, and auth logic: verify before editing.

## Verification
- Run the smallest realistic set of tests/lint/typecheck/build commands after changes.
- Do not mark issues fixed without file evidence and at least one concrete verification step.

## Reporting
- Write detailed implementation reports under docs/reports/.
- Distinguish clearly between fixed, partially fixed, deferred, and audit mismatch items.
