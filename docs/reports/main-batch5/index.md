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
  | C5-14.2 (dormant Deactivate), C5-6.7 (CSAM option A), C5-11.6 (5 attachments) | `fc36233b` |
  | Review #359 of `c27eca4c`: R4 follow-up, R6, R7, R8, D2 proof, worker budget | `e87b446b` (docs `f7b06040`) |
  | Review #367 of `f7b06040`: R6 history boundaries, D6 labelled owner-approved | unit 6 addendum (see the board handoff) |

- **Latest server-source:** the unit-6 addendum, which addresses review #367. Its exact ID is in the board handoff. Previous: #364 `f7b06040`, #353 `c27eca4c`, #345 `f9cbc636`, #342 `795734ee`, #334 `b4595f0a`, #329 `bf9bbc79`.
- **Unit reports:** [unit 1](server/unit-1-reports-share-bugreport.md), [unit 2](server/unit-2-links-receipts-profile-share.md), [unit 3](server/unit-3-review-fixes-library-deactivate.md), [unit 4](server/unit-4-refresh-font-release.md), [unit 5](server/unit-5-dormant-csam-attachments.md), [unit 6](server/unit-6-review-c27eca4c.md), [Deactivate investigation](server/deactivate-investigation.md), with [evidence](server/evidence/).
- **Migrations, written and proven but not applied:**
  - `MAIN_B5_2026-10-17_report_reason_categories.sql`;
  - `MAIN_B5_2026-10-18_comment_operation_receipts.sql`;
  - `MAIN_B5_2026-10-18_bug_report_failure_dedup.sql`;
  - `MAIN_B5_2026-10-18_aesthetic_public.sql` (D4, sensitive, owner-approved);
  - `MAIN_B5_2026-10-18_dormant_subaccounts.sql` (D5, sensitive, owner-approved);
  - `MAIN_B5_2026-10-18_child_safety_preservation.sql` (D6, sensitive);
  - `MAIN_B5_2026-10-18_lookinto_five_attachments.sql` (D7).
  - Read-only check script: `MAIN_B5_verify_readonly.sql`, with its [pre-release live baseline](server/evidence/verify-readonly-pre-release.txt).
- **Release proposal draft (proposal quality):** [release-steps-draft.md](server/release-steps-draft.md). It covers:
  - P0 preflight;
  - D1–D3 and D5–D7 before B1; D4 and D5 are owner-approved sensitive steps, and D6 is sensitive;
  - the B1 API deploy;
  - A1, the admin-portal rebuild into R, at assembly or in the owner's grant (`check_go` denied it on 2026-10-17);
  - W1, the website: `vercel.json` crawler rewrite, `assetlinks.json` with signer 2883ac87, the AASA exclusion;
  - verification and rollback to `19ff295a`.

  It is copied to `release-proposal.md` on `server/main-batch5-r` at assembly.
- **Owner decisions (2026-10-18):** B5-14.2 P1–P4, D4, the 5-attachment limit and CSAM option A. All are implemented in unit 5.
- **Next:** the iMac's re-review of the bundle, then server-complete and assembly (including A1, the portal build).
- **Not claimed:** independent review, deployment, any install, owner acceptance.
