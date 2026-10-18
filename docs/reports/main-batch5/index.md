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
  | C5-15.8 (Author), plus the legal bindings | `fc9c62c7` |

- **Latest server-source:** the documentation commit after `fc9c62c7`. Its exact ID is in the board handoff.
- **Unit report:** [server/unit-1-reports-share-bugreport.md](server/unit-1-reports-share-bugreport.md), with [evidence](server/evidence/).
- **Migrations, written and proven but not applied:**
  - `backend-logic/scripts/sql/MAIN_B5_2026-10-17_report_reason_categories.sql`;
  - the production steps collected so far: [release-steps-draft.md](server/release-steps-draft.md).
- **Next:**
  - C5-1.4 edit and Profile-create receipts;
  - Save for every post type;
  - title fonts;
  - link pages, association files and deep links;
  - user search;
  - grouped attachments;
  - Library sections and Aesthetic public;
  - Deactivate;
  - refresh contracts.
- **Not claimed:** independent review, deployment, any install, owner acceptance.
