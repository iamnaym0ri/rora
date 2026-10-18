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

## iMac

- [Unit 3 native Universal Link contract and verification](ios/native-universal-links.md): server `795734ee`, initial client `5a4dbd26`, then share client `a56aa2b7`, native `ac2836c3`. Existing two-domain entitlements and Capacitor URL event need no native change. 38 local audit checks pass; new client partially addresses LINK-01. Remaining direct landing cases and W1/live evidence are pending.
- [Unit 3 physical candidate checks](ios/unit-3-device-report.md): actual feed image passes; **video native-fullscreen conflict ZOOM-01 requires a client correction**. Actual published preview component reorders five isolated items; admission still three. Real Create header/edge swipes return to Library. [Development install receipt](ios/unit-3-device/receipt.json), 22/22 native integration checks, all 159 assets matched, all 35 recovery rows preserved. Not ios-complete.

- [First server-source independent review](ios/reviews/server-bf9bbc79/review.md): exact `bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16`, **changes required** (packet draft exclusion, atomic failure-report deduplication, concurrent report decisions, private-author contract), plus a migration lock-duration note. 135 existing checks, 6 focused reproductions/controls, 10 portal mount checks and 7 disposable SQL checks.
- Latest native implementation: [`7484193f77365d8fd4d0fb435f1ebffbdd13908f`](https://github.com/iamnaym0ri/rora/commit/7484193f77365d8fd4d0fb435f1ebffbdd13908f), extending B4's unchanged scroll hold to Main Profile. Includes earlier share bridge `22aff13bd`. Relay `ios-source` identifies the exact publication commit containing the reports.
- [Unit 2 physical evidence and native Profile fix](ios/unit-2-physical-report.md): owner-authorized native input restored. Profile outer pan 388 → 0; composer settles 7.5 points above the visible viewport edge. Physical R3 pinch baseline, isolated image/video/reorder feasibility, and missing Create swipe-back on pinned client `6476b5b4`. [Install/preservation receipt](ios/unit-2-physical/receipt.json).
- [Unit 1 implementation, baseline and verification](ios/unit-1-native-share-links.md).
- Historical [unit 2 device checkpoint and automation blocker](ios/unit-2-device-checkpoint.md): iOS `065b98d8` + client `6476b5b4` archive `13c2eb9f…` was prepared but not yet installed. It was subsequently installed in attempt 4 above. [Original build receipt](ios/unit-2/build-receipt.json) and [preservation](ios/unit-2/preservation-comparison.json).
- [Unit 2 retry: visible XCTest passcode prompt](ios/unit-2-retry-checkpoint.md). Fresh R3/account 28/32 drafts/three failed actions match the earlier journal; prepared artifact unchanged. Native DVT capture now proves the exact OS prerequisite. No rebuild, install or gesture; no post-prompt preservation claim. Owner must authorize the prompt on-device and retry.
- [Unit 2 attempt 3: authorization prompt returns on runner start](ios/unit-2-attempt3-checkpoint.md). Initial native capture showed Feed without the old prompt; starting XCTest recreated it. Fresh R3/account 28 and all 35 journal rows still match. No build/install/input; the revised prerequisite completes authorization while XCTest is active and verifies native capture before retry.
- [Native JS API, server link-contract inputs and direct-landing finding](ios/native-share-contract.md).
- [Baseline receipt](ios/unit-1/baseline.json) · [compiler/policy/source verification](ios/unit-1/verification.json).
- Native share/app handoff source is ready for shared-client integration and independent server review. Associated Domains and the native event have now been checked against the server's link contract. Shared integration, W1/live verification and B5-IOS-LINK-01 routing/reveal work remain pending; see unit 3 for LINK-02/03 integration findings.
- iPhone now runs development assembly `a027d491dc6aeca749eb250842b5ecbf8d563144`, archive **`d3d4214f…`**, container **`47C36653…`** (native `ac2836c3` + client `a56aa2b7`, corrected canonical build origin). Account 28, all **32 drafts + 3 failed actions**, session cookie value and push state preserved; final Feed observation 01:59:23Z. No real actions. Video correction, remaining candidate checks, final combined-R delivery and owner acceptance remain outstanding.
- Verse-lane files/contact: none.
