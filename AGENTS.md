# AGENTS.md

## Repo rules
- Preserve existing request/response contracts unless the task explicitly requires change.
- Do not modify unrelated backend functions.
- Use existing logger utilities instead of console.log/error.
- Prefer small, reviewable diffs.
- Reuse existing validation and rate-limit patterns already in the repo.
- Preserve Supabase-based architecture and current service signatures.
- **Apply every migration you write, in the same piece of work.** Never leave a written migration sitting unapplied. An unapplied file is a lie about the schema: code ships expecting columns that do not exist, and contract tests that compare a manifest against the live catalog start failing for a reason nobody reading them can act on.
- Keep a migration file when the change deserves a durable record a reviewer should read (a new table, a new constraint, anything with a rationale). For small changes, running the SQL directly against the live database with the backend `.env` credentials is still fine. Either way, the repo and the schema agree by the time you stop.
- **Stop and ask before applying an extremely sensitive migration.** That means: anything destructive or irreversible (`DROP`, deleting rows, a type change that can lose values); anything that rewrites existing rows; anything touching legal, account-deletion, audit or auth semantics; anything changing RLS or grants on a table that already exists; and anything on a table another track has an open migration against. Write it, explain the risk, and let the owner decide.
- Prove anything you are unsure of on a disposable Postgres first (`tests/helpers/disposablePostgres.mjs`). Constraints do not always mean what they read as: `array_length` of an empty array is NULL, and a CHECK treats NULL as passing.
- After applying, verify against the live catalog — columns, constraints, indexes, RLS and grants — and say what you checked. Where the work has a report, write a receipt beside it.
- **D-066 (Track A): After any migration that creates a table, prove a read through the backend's own runtime identity, not the admin identity that ran the migration.** Record that runtime read in the verification receipt; an admin-only catalog check does not establish that the backend can use the table.
- **Environment variables and deploys belong to the operator.** An executor never sets, changes or reverts a production environment variable, and never triggers a deploy. If a task needs one, stop and ask, even mid-run — including a change you intend to revert.
- For security, moderation, audit, and auth logic: verify before editing.

## Phone UI freeze (owner, 10 Nov 2026)
- **Frozen at release 2.2.13, byte for byte:**
  - the phone apps (Android and iPhone);
  - the website on phones, which mirrors the app;
  - the website on tablets, a separate later phase.
- **Website work is desktop-only:** neither Rora's phone layout (`max-width: 599.98px`) nor its tablet-like layout (`MAIN_TABLET_MEDIA_QUERY`).
- **The website on a phone mirrors the app** (web-phone parity, `src/webPhone/`). Changing it is a phone change that needs owner approval.
- **Before every commit that goes to `main`, run both checks; both must PASS:**
  - `npm --prefix rora-frontend run phone:freeze-check`: app bundle, native shells, locked dependencies, and the website with desktop compiled out;
  - `npm --prefix rora-frontend run phone:freeze-gate`: in a real browser, no `src/desktop/` file loads at phone or tablet sizes.
- The pre-push hook runs them when you push `main`. Enable it once per clone: `git config core.hooksPath .githooks`.
- **Desktop UI lives in `rora-frontend/src/desktop/`.** Enter it only through the gate in `rora-frontend/PHONE-FREEZE.md`: `VITE_MOBILE_BUNDLED !== '1'` && `VITE_RORA_DESKTOP !== '0'` && not phone && not tablet-like.
- Don't edit shared components for desktop, and don't put desktop files in `public/`.
- Making the website on phones match the app, tablet work and locked-dependency upgrades are phone changes, and each needs owner approval.
- **Never re-record the freeze (`phone:freeze-record`) without an owner-approved phone release** that the phones (app and browser) were retested on.

## Verification
- Run the smallest realistic set of tests/lint/typecheck/build commands after changes.
- Do not mark issues fixed without file evidence and at least one concrete verification step.

## Reporting
- Write detailed implementation reports under docs/reports/.
- Distinguish clearly between fixed, partially fixed, deferred, and audit mismatch items.
- **End every completion message with the path to the report**, as a full absolute path on its own line, plus any other document the work produced (a handoff, a contract, an evidence folder). Not "see the report", not a repo-relative fragment. The person reading the summary is usually not standing in the worktree it was written in — and when work runs in an isolated worktree, `docs/reports/…` resolves to a different file, or to nothing at all. A report nobody can open is a report nobody reads.
