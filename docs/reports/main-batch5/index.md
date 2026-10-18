# MAIN-B5 index

Each role keeps its own section current on its own branch. The server merges the sections into one file at assembly (`server/main-batch5-r`).

## Server

- **Branch:** `server/main-batch5`, from `ce477fc694f2805db541b2a8eec67dae869cd584`. Combined R comes later on `server/main-batch5-r`.
- **Baseline:** [read-only confirmation](server/baseline.md). R3 = R2 for the backend, `shared`, `infra` and the worker; Railway `19ff295a` serves `4bc50183`.
- **Contracts:** [contracts.md](contracts.md).

  | Contract | Commit |
  |---|---|
  | C5-6.1, 6.2, 6.3 (reports, admin decision) | `5a07236d` |
  | C5-1.5 (Report bug) | `0febc830` |
  | C5-9.1, 9.2, 9.3 (Verse-post share positions, packet) | `1c30c4b2` |
  | C5-15.8 (Author) | `fc9c62c7` |
  | C5-9.15, 9.16 (link cards, grammar, association files) | `3dd48e06` |
  | C5-1.4 (receipted edits and Profile creates) | `5cc70d42` |
  | C5-10.3, C5-5.2 (profile share, save checks) | `e7c8eb20` |
  | C5-11.4 (attachment order) | confirmation, no change |
  | Review R1–R5 corrections (iMac #332) | `7a2d710e` |
  | C5-12 (Library shelves, Aesthetic public) | `56eab4f2` |
  | C5-14.1 and 14.3 (Deactivate investigation, refusals) | `a00eee0d` |

- **Latest server-source:** the documentation commit after `a00eee0d`. Its exact ID is in the board handoff. Previous: #334 `b4595f0a`, #329 `bf9bbc79`.
- **Unit reports:** [unit 1](server/unit-1-reports-share-bugreport.md), [unit 2](server/unit-2-links-receipts-profile-share.md), [unit 3](server/unit-3-review-fixes-library-deactivate.md), [Deactivate investigation](server/deactivate-investigation.md), with [evidence](server/evidence/).
- **Migrations, written and proven but not applied:**
  - `MAIN_B5_2026-10-17_report_reason_categories.sql`;
  - `MAIN_B5_2026-10-18_comment_operation_receipts.sql`;
  - `MAIN_B5_2026-10-18_bug_report_failure_dedup.sql`;
  - `MAIN_B5_2026-10-18_aesthetic_public.sql` (sensitive).
- **Production steps so far:** [release-steps-draft.md](server/release-steps-draft.md). Database D1–D4 (D4 sensitive), backend B1, website W1.
- **Next:** the C5-14.2 owner decision; refresh contracts; C5-8.1 confirmation; then server-complete and assembly.
- **Not claimed:** independent review, deployment, any install, owner acceptance.
