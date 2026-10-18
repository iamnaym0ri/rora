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
  | C5-2.2 / C5-16.7 (background refresh: content ETag, 304), C5-8.1 (native title font), C5-12 route correction | `4ac457d0` |

- **Latest server-source:** the documentation commit after `4ac457d0`. Its exact ID is in the board handoff. Previous: #342 `795734ee`, #334 `b4595f0a`, #329 `bf9bbc79`.
- **Unit reports:** [unit 1](server/unit-1-reports-share-bugreport.md), [unit 2](server/unit-2-links-receipts-profile-share.md), [unit 3](server/unit-3-review-fixes-library-deactivate.md), [unit 4](server/unit-4-refresh-font-release.md), [Deactivate investigation](server/deactivate-investigation.md), with [evidence](server/evidence/).
- **Migrations, written and proven but not applied:**
  - `MAIN_B5_2026-10-17_report_reason_categories.sql`;
  - `MAIN_B5_2026-10-18_comment_operation_receipts.sql`;
  - `MAIN_B5_2026-10-18_bug_report_failure_dedup.sql`;
  - `MAIN_B5_2026-10-18_aesthetic_public.sql` (sensitive).
  - Read-only check script: `MAIN_B5_verify_readonly.sql`, with its [pre-release live baseline](server/evidence/verify-readonly-pre-release.txt).
- **Release proposal draft (proposal quality):** [release-steps-draft.md](server/release-steps-draft.md). It covers:
  - P0 preflight;
  - D1–D3 before B1, and D4 SENSITIVE (a separate yes or no);
  - the B1 API deploy;
  - A1, the admin-portal rebuild into R (`check_go` denied it in this task);
  - W1, the website: `vercel.json` crawler rewrite, `assetlinks.json` with signer 2883ac87, the AASA exclusion;
  - verification and rollback to `19ff295a`.

  It is copied to `release-proposal.md` on `server/main-batch5-r` at assembly.
- **Waiting for the owner:** the C5-14.2 dormant-subaccount decision (not implemented, by instruction) and the 3-attachment limit (kept).
- **Next:** the iMac's re-review of the bundle, then server-complete and assembly (including A1).
- **Not claimed:** independent review, deployment, any install, owner acceptance.
