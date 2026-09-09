# Archive — 2026-09-09 consolidation

Reports whose substantive date fell before **2026-09-08T19:55:54Z** (the
consolidation's start instant minus 24 hours). Machine-readable detail, with the
date basis for every entry, is in [archive-index.json](archive-index.json).

56 records: 43 loose report notes and 13 report directories. The earlier
[2026-09-08 public-media correction archive](../2026-09-08-public-media-correction/README.md)
and its 17 records are untouched.

## What is deliberately *not* here

Four report families stayed in `docs/reports/` because live code reads them, not
because their dates are recent:

- `legal-release-execution-2026-09-07` — the current status report and runbook.
  Twenty-eight of its files are source-bound in `shared/legal/release.json`, and
  `applyLegalMigration.mjs`, `activateLegalCatalog.mjs` and
  `restoreQuarantine.mjs` read `migration-phases.json` from it.
- `legal-completion-2026-09-06` — `refinement/prepare-release.py` and
  `notice_package.py` run on every release regeneration, and
  `activateLegalCatalog.mjs` reads `refinement/release/` at activation.
- `legal-final-repair-2026-09-07` — `readiness.json` feeds `prepare-release.py`
  and is source-bound, as is `liability-recommendation.md`.
- `docs/reports/assets` — report assets, not a dated report.

`recipes-mobile-refinement-2026-09-08.md` also stayed. Its name gives a
date-only 2026-09-08 and its mtime (08:50Z) falls before the cutoff, but it
describes work that is still uncommitted — archiving it would have filed away an
unresolved obligation rather than a finished one.

## References that followed the move

Code that actually *reads* an archived path was updated; comments that merely
cite one were updated too. Historical paths inside old evidence — including the
untracked `refinement/baseline/` source snapshot — were left exactly as they
were, because they are records of what was true then.

| moved report | what pointed at it |
| --- | --- |
| `privacy-tos-recon-2026-09-06` | `legalFullSchemaPgProof.mjs`, `legalCompletionPgProof.mjs` read its `database-metadata.json` and `runtime-facts.json` |
| `legal-update-2026-09-06` | `refinement/build-report.py`, `harness/finalize-execution.py` |
| `privacy-admin-coverage-2026-09-07` | `harness/finalize-execution.py` |
| `self-verse-variant-layer` | `checkCookieSessionEvidence.mjs` |
| `infrastructure` | comments in `feedLatencyAttribution.contract.mjs` and `feedLatencyBaseline.mjs` |

## Evidence that is not published here

Two untracked `baseline/` source snapshots — `legal-update-2026-09-06` (20
files) and `privacy-admin-coverage-2026-09-07` (123 files) — moved to the
existing private recovery location at
`~/.codex/rora-legal-release-2026-09-07/consolidation-20260909/untracked-report-evidence`.
They were never in Git, and they are working snapshots rather than report
bodies.
