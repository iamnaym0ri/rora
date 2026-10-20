# MAIN-B5 index

Each role keeps its own section current on its own branch. The server merges the sections into one file at assembly (`server/main-batch5-r`).

## Server

### Round 3 (manifest revision 3)

- **Branch:** `server/main-batch5`, a delta on R3 `c61133d3`. `server/main-batch5-r` `353dd5bf` was fast-forward merged first, and the code trees then equalled R3's. Production at start (read-only): `/health` `52412cee`, Railway `446995f5`, Vercel `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` on both hosts.
- **Contracts:** [contracts.md, round 3](contracts.md#round-3-manifest-revision-3):
  - C5-3.04: join requests; Accept makes a member at once; silent Decline with a 24-hour cool-down; Cancel; `joinState`; the `verse_join_accepted` notice;
  - C5-3.01: the card's `identity`, with own description, display name and native font; the placeholder causes;
  - C5-3.06: profile share and the 10 cap, no server change;
  - D11.
- **Unit 1:** [report](server/round3-unit-1-join-requests-identity-share.md), [evidence](server/evidence/r3-unit1/).
- **Migrations, written and proven, not applied:** D11 `MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql` (low). [Release draft](server/release-steps-draft-round3.md). Rollback targets: Railway `446995f5` and Vercel `dpl_EMF5…`.
- **Unit 2 (2026-10-20):** [review of ios-source `795bfbe4`](server/reviews/ios-795bfbe4.md): **pass** (docs only; trees equal R3; 155/155 evidence re-hash; preservation 29+3 explained by the 7-day draft TTL). The own-description rule (`verseOwnDescription`, the preview info's showcase-first rule) is now used by identity, the hub, recommended and share cards; #485 audit answered in C5-3.01. The release draft's order is D11, then the API, then the website. [Evidence](server/evidence/r3-unit2/).
- **Unit 3 (2026-10-20):** `verse_identity` (name, `fontClass`, `nativeFontFamily`) on every Verse inbox event the reader can see as a card, in v1 and v2 (U11, C5-3.04). The release draft says the API is deployed only because the backend changed, after D11. O1 stays with the owner, with C1 kept. Full backend vitest has no new failure. [Evidence](server/evidence/r3-unit3/).
- **Unit 4 (2026-10-20): iMac review #496 of `a38a1a90` fixed.** [report](server/round3-unit-4-review-496.md), [evidence](server/evidence/r3-unit4/).
  - R1: Accept is a reconcilable in-progress operation. A duplicate Accept, Decline or Cancel answers `409 join_request_accept_in_progress`; a failure releases the request and keeps the card; the next Accept finishes or takes over a dead attempt.
  - R2: v2 presents the actor-less acceptance as the Verse.
  - D11 wording fixed (comment only; new sha256 `4d1aecd2…2e9f`; proof rerun 8/8).
- **Unit 5 (2026-10-20): iMac review #502 R1 follow-up fixed with D12.** [report](server/round3-unit-5-review-502-d12.md), [evidence](server/evidence/r3-unit5/).
  - `accept_verse_join_request_v1`: one transaction, row lock, the attempt check, the membership and "done" together. A taken-over attempt commits nothing.
  - The iMac's `takeover-case.mjs` passes verbatim.
  - D12 is proved 9/9 on disposable PostgreSQL, including a real lock race.
  - Release order: D11, D12, then the API.
- **Unit 6 (2026-10-20): android #513.** [report](server/round3-unit-6-preview-513.md), [evidence](server/evidence/r3-unit6/).
  - Every Verse can be previewed: a signed-in viewer the full preview refuses gets the card-only preview (`access: "catalog"`) with `joinState`.
  - Tech, Anime and Car read `in_development`; invite-only reads `requestable`; first generation reads `locked`.
  - Members keep the full preview. Signed out and blocked viewers keep 404.
  - Verse-lane edit: `verseArch/verseService.js` (8 lines).
- **Unit 7 (2026-10-20): android #521, C5-3.L1.**
  - `shared/legal/release.json`: the `verseArch/verseService.js` binding is refreshed to the `d04f0099` blob `adb937b3…6137`. It was the only stale binding in the round-3 delta.
  - `activationAllowed` stays false. The checker shows only the four inherited issues.
  - [Evidence](server/evidence/r3-unit7/).
- **For android:** the frontend inbox registry entry (`verse_join_accepted`, the Accept label, `verse_join_declined` retired). See the contract.

### Round 2 (manifest revision 2)

- **Branch:** `server/main-batch5`, a delta on R `28f1646a` (deployed on Railway `8877da0d`, installed on both phones). `server/main-batch5-r` `cee77187` merged at `3f6d947d`; code trees equalled R before round-2 work.
- **Contracts:** [contracts.md, round 2](contracts.md#round-2-manifest-revision-2): C5-2.08 (one engagement store, comment access, members-only, share counts), C5-2.09 (anonymous Verses), C5-2.05 (Verse share card, DM Verse card), C5-2.11.3 (full post in DMs, message-bound centred view), C5-2.02 and C5-2.06.3 (no server change), C5-2.10 (Library shelves), C5-2.12.3 (settings verified), D8.
- **Unit reports:** [round-2 unit 1](server/round2-unit-1-engagement-anonymity-shelves.md), with [evidence](server/evidence/) (`*-r2-unit1.txt`).
- **Migrations, written and proven, not applied:** D8 `MAIN_B5R2_2026-10-19_verse_engagement_settings.sql` (low sensitivity).
- **Release draft:** [release-steps-draft-round2.md](server/release-steps-draft-round2.md). Rollback target Railway `8877da0d`.
- **Contracts added on retry:** C5-2.04.1 part 1 (in-app browsers are people; the bounded `roratrial://link/s/…` handoff).
- **Unit 2:** [report](server/round2-unit-2-links-previews-anonymity-media.md). C5-2.04 part 2 (Verse links, the person path, server-generated preview images, G1/G2), the rest of C5-2.09 (Friends Activity, Verse Activity), D9 (DM-shared post media, sensitive, owner-approved 19 Oct), F5/F6 confirmed.
- **Unit 3:** [report](server/round2-unit-3-review-417-picture-rail-cover.md). iMac review #417 R1/R2 fixed (notification privacy, written and read), the anonymous picture through media safety (D10), the member rail mask, the message-bound Showcase cover.
- **Unit 4:** [report](server/round2-unit-4-review-428.md). iMac review #428 of `00f5ff39` fixed: R1 follow-up (inbox responses omit `idempotency_key`; stored key unchanged), R6 (shared-post packet and cover need an open seat), R7 (v1 filters during a bounded scan; usable cursor), the release draft's D8 rollback hash. The iMac's probes, unchanged: 21/21.
- **Server-sources:** #413 `8fd1c40c` (unit 1 + C5-2.04.1 part 1), #418 `7e2350ac` (unit 2), #424 `00f5ff39` (unit 3, #417 and #423 fixes), #432 `58fd97c7` (unit 4; iMac pass #434; **server-complete #436**).
- **Migrations, written and proven, not applied:** D8 (low), D9 and D10 (high by kind, owner-approved 19 Oct). Rollback order D10, D9, D8.
- **Reviews of iOS sources:** [ios `6a5282e0` (native `e42c4e4c`)](server/reviews/ios-6a5282e0.md): **pass**, with non-blocking notes (count each tap once; the X fallback is a coordinator clarification; TikTok and a declined-prompt retest).
- **Round-2 combined R (assembly, 2026-10-19):** `server/main-batch5-r` on top of `cee77187`: merges of server `58fd97c7`, iOS `6a5282e0`, client `02929ff8` (the code tree equals the client's, which contains the other two), plus one docs commit; the exact R is in the `combined-source` handoff. [Release proposal](server/release-proposal-round2.md): D8, D9, D10 (owner-approved 19 Oct), B1 Railway, W1 Vercel; rollback Railway `8877da0d`, Vercel `dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz`. [Assembly receipt and evidence](server/assembly-r2/assembly-r2.md). **Nothing deployed or applied.**
- **Released 2026-10-19** under the owner's grant ([receipt](server/evidence/release-application-round2.md)): D8, D9, D10, B1 Railway `446995f5`, W1 Vercel `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT`. Owner `backend-live` #452.
- **Deployment verified (read-only):** [deploy-verification-r2.md](server/evidence/deploy-verify-r2/deploy-verification-r2.md). `/health` R with 14/14 workers ok; verify 21/21 `t`; patched functions byte-identical to the reviewed result; website source and served build R on both hosts; §4 and §5 pass.
- **Installs reconciled (2026-10-20):** Android #458 (APK `6ad6e481`, 15 drafts preserved) and iPhone #457 (ZIP `c3a5943c`, 31 + 3 preserved) both bind to R. [final-report-round2.md](final-report-round2.md) is **interim**: release findings A1 (Android keyboard, B5-2.06.2), A2 (Reader centre over its share sheet), L1 (Android link destinations unverified), E1 (owner extras `13be50d3` unreviewed, not installed), H1 (historical draft drift). No server fix needed.
- **R3 re-assembly (2026-10-20):** R `52412cee` + client `04d828ef` (iMac pass #464: A1, A2, owner extras). Only 6 `rora-frontend/src` files (+ 4 test fixtures) differ from R; `backend-logic`, SQL, `shared`, `infra`, portal, `vercel.json`, `.well-known`, iOS and Android native equal R. [Release proposal R3: website only](server/release-proposal-round2b.md) (no SQL, no API deploy; API stays `446995f5` = `52412cee`, backend tree equal to R3's; website rollback `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT`). [Evidence](server/assembly-r2b/). Nothing deployed.
- **R3 released and verified (2026-10-20):** W1 `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` from R3 ([receipt](server/evidence/release-application-round2b.md)); owner `backend-live` #467; [deploy verification](server/evidence/deploy-verify-r3/deploy-verification-r3.md): API `446995f5` = `52412cee` with backend tree equal to R3's, `/health` ok 14/14, verify 21/21 `t`, Vercel `gitSource.sha` = R3 on both hosts, §4 checks and served build pass.
- **Round 2 batch verified (2026-10-20):** both phones installed R3 once in place: Android #473 (APK `0562f191`, 15 drafts preserved) and iPhone #472 (ZIP `5c43c0c2`, 31 + 3 preserved). A1, A2 and the owner extras pass physically on both. [final-report-round2.md](final-report-round2.md) gives every B5-2 ID (fixed / partially verified / deferred / audit mismatch), the Verse-lane contacts and the owner checks still due. Carried: L1 (Android link proof partial), H1 (historical draft drift), P.1 qualitative. No owner acceptance claimed.

### Round 1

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
- **Final:** [final-report.md](final-report.md) for R `28f1646a`: deployed (#391) and installed on both phones (#394, #395). Owner acceptance is not claimed.

## iMac

- **Round 2 physical ios-source:** [physical iPhone report and native handoff matrix](ios/round2-physical/report.md). Accepted R physically reproduces share-keyboard clipping and swallowed inline-comment scrolling; one Saved Aesthetic image swipe passes; pull at top bounces without refresh. Copy acknowledgements precede Instagram/TikTok/Discord app opens; Share to reaches Instagram/Discord recipient pickers, cancelled without selection. `completed:true` is activity handoff, not delivery. Safari Private Browsing authentication blocks external link taps. One black return from TikTok via automation recovered with cold reopen; later native Back to Rora works. Current account28 **31 drafts +3 failed actions**, complete journal/durable/push hashes unchanged, final Feed. No build/install; native `e42c4e4c` fallback remains ready for independent review and physical install verification.

- **Round 2 retry 3:** [unlocked phone, fresh preservation, XCTest still unauthorized](ios/round2-start/retry-3.md). Native DVT capture shows Feed; WDA screenshot still Code41. Fresh account28/R web entry and container confirmed. Current baseline is **31 drafts +3 failed actions**; one previously empty draft absent, all remaining values and failed actions unchanged from accepted receipt. Preserve actual34 rows. No input/build/install. Require successful WDA screenshot after UI Automation authorization before another retry.

- **Round 2 retry 2 remains physically blocked:** [fresh readiness and exact UI Automation prerequisite](ios/round2-start/retry-2.md). WDA is ready but screenshot fails with XCTest Code 41, “Not authorized for performing UI testing actions”; CoreDevice still passcode-required, DVT capture black, no Rora Web Inspector page. Expected R container unchanged. No new build/install/input or source change. Owner must verify a successful WDA screenshot after authorization, then retry `imac-mvfm5pew-sq53w`.

- **Round 2 start checkpoint:** [native fallback correction, link/source findings and device prerequisite](ios/round2-start/report.md). Merged accepted `cee77187` as `a3198c69`; all four requested code trees equal R `28f1646a` before native delta `e42c4e4c`. Instagram/TikTok/Discord absent/failed-open now use the native share sheet; 37 policy checks and iOS SDK typecheck pass. Live origin/Apple CDN AASA agree; TikTok-like UA reproduces the crawler-to-`rora_web=1` path. iPhone container still `C7F56E01`, but passcode lock prevents fresh session/draft inspection and all physical checks. Owner unlock/idle then `relay admin retry imac imac-mvfm5pew-sq53w`. No install or native-complete claim.

- **Installed combined R `28f1646a64f980bfbb9711d3cdc1727168102e94` in place on iPhone:** [release report](ios/release-28f1646a/report.md), [receipt](ios/release-28f1646a/receipt.json). Archive `324dab3c…`, original certificate retained, container `C7F56E01…`, 159/159 assets match. All 35 recovery rows/session/push preserved through 19:37:50Z. Physical image and paused/playing video pinch, exact in-app post72 landing, Profile link and keyboard/outer hold pass. 322 native frames; diagnostics removed, Feed restored. External Universal Link taps remain owner evidence; Android/same-R reconciliation remains server work.

- [Current bounded client re-review: PASS](ios/reviews/client-3a2c4c53/review.md), exact `3a2c4c5351943f94bf9ce0d60541ce6c08c7e766` + native `ec19d603`. C1 closes with physical paused/playing pinch and Play/Pause/scrub/fullscreen; C2 closes with exact in-app post72 landing. Image/Profile sanity checks pass; other #379 evidence/limits carried unchanged. [Current development receipt](ios/reviews/client-3a2c4c53/receipt.json).

- Historical [Client verdict rebound: CHANGES REQUIRED](ios/reviews/client-1a594295/review.md), exact `1a59429521054851a3043757ffb03b820c2cae72` + native `ec19d603`. Ten docs-only changes; application trees and published APK hashes match prior `b6cead55`. C1/C2 and #379 passes/limits carry unchanged. No phone/build/install work this turn. [Equivalence receipt](ios/reviews/client-1a594295/equivalence.json).

- [Bundled client review: CHANGES REQUIRED](ios/reviews/client-b6cead55/review.md), exact `b6cead55` + native `ec19d603`. Physical C1: paused video zoom/control ownership; C2: valid Main post 72 falsely unavailable because Profile library Verse IDs are searched as post IDs. Image pinch, native five-item picker/reorder and Profile keyboard pass; successful Verse-post content/live OS links remain release checks. [Current receipt](ios/reviews/client-b6cead55/retry-2/receipt.json).

- [Server delta re-review PASS](ios/reviews/server-9eea9318/review.md): exact `9eea9318f00346b9be91948c2ade088aab3550ae`. R6 filters eligible reports/open cases before limits; all three original bypass histories now pass, plus 53 affected tests. D6 approval label corrected; SQL unchanged and all 15 hashes match. Earlier closed evidence carried forward. Server source pass only; client/device/release gates remain.
- Historical attempt 1 [Client candidate readiness blocked](ios/reviews/client-b6cead55/readiness-blocked.md): exact `b6cead55` with native `ec19d603`; all three input artifact hashes match. USB device list empty, CoreDevice connection timed out, WDA offline. Fresh account/recovery/build state unavailable; no build/install/input and no client verdict. Owner reconnect/unlock then retry `imac-mve34m3v-l6ucp`.
- [Server delta review](ios/reviews/server-f7b06040/review.md): exact `f7b06040e4f37bc83d2a23020fb04110c694c9ff`, **changes required**. R4f/R7/R8, D2 runtime proof and worker wording closed; R6 still bypasses preservation beyond 500 reports or 20 cases. D6 approval label needs reconciliation with coordinator guidance. 62 affected tests, 8 independent fixtures, 24 disposable SQL checks; no phone/production work.
- [Bundled server candidate review](ios/reviews/server-c27eca4c/review.md): exact `c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0`, **changes required**. R1/R2/R3/R5 fixed; R4 packet/DM fixed but public links still expose excluded drafts. New R6 mixed-report preservation bypass, R7 deletion-first preservation race and R8 pinned-queue overflow. 401 existing Vitest tests, 79 Node tests, 67 published SQL checks plus 6 concrete bad-behavior reproductions; no production/device work.
- Native contribution declared **ios-complete at `ec19d603937fae926b34d98ffd03e721540610bd`**, relay #352. This supersedes the historical unit-3 completion label; client corrections, candidate checks and final combined-R delivery remain pending.
- [Unit 3 native Universal Link contract and verification](ios/native-universal-links.md): server `795734ee`, initial client `5a4dbd26`, then share client `a56aa2b7`, native `ac2836c3`. Existing two-domain entitlements and Capacitor URL event need no native change. 38 local audit checks pass; new client partially addresses LINK-01. Remaining direct landing cases and W1/live evidence are pending.
- [Unit 3 physical candidate checks](ios/unit-3-device-report.md): actual feed image passes; **video native-fullscreen conflict ZOOM-01 requires a client correction**. Actual published preview component reorders five isolated items; admission still three. Real Create header/edge swipes return to Library. [Development install receipt](ios/unit-3-device/receipt.json), 22/22 native integration checks, all 159 assets matched, all 35 recovery rows preserved. Native completion subsequently declared at #352; candidate evidence remains pending.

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
- Previous reviewed device state: development assembly `4f843634a3901c044e5f97596b4f6705d16d838f`, archive **`4fabffa6…`**, container **`1F9F3CBA…`** (exact client `3a2c4c53` + native `ec19d603`). One in-place install; 159/159 assets match. Account 28/all35 recovery rows, session and push preserved through 18:25:48Z; diagnostics removed and Feed restored. C1/C2 closed; superseded by the combined-R installation above.
- Verse-lane files/contact: none.

## Android

- **Latest corrected candidate:** [A1/A2 plus owner extras](android/release-fix.md), installed implementation `16b5e4325`; [receipt](android/release-fix-evidence/receipt.json). Android native keyboard/nested-share PASS, 25 + 21 isolated assertions; actual15 drafts/full rows/session/push preserved. Three warm Notes link routes pass; remaining forms/cold/chat taps unverified. iMac bounded review/application of owner extras required before server final checks. Publication adds docs only. Earlier release entries below are historical.

- **Round-2 Android installed:** [R52412cee receipt](android/release-r2-52412cee.md), [machine receipt](android/release-r2-52412cee/receipt.json). One in-place install after #454 under #443; APK6ad6e481, signer2883ac87,160 web assets match. Actual fresh15 drafts/session/push preserved; pre-existing historical16 mismatch unresolved. A1/A2 subsequently corrected and observed on dev16b5e4325; adb VIEW was rejected by automatic policy review.
- **New direct owner additions:** [circular X, animated centre, Saved ellipsis](android/owner-extras.md), implementation13be50d32 directly on R;21 isolated Chromium assertions PASS, no lint errors. Now installed on Android dev16b5e4325; independent review/iPhone application pending. Owner asks coordinator to have iMac review/apply on iPhone before final server checks. Installed receipt remains bound to R; no final acceptance claim.

- **Current round-2 client-candidate, C1 correction:** [report](android/round2-c1.md), implementation `0ff1ff4206ad0a9cc201cbc648e409abb379858e` directly on `6e565650`. Only four malformed labels changed; no server/native/contract change. Exact server58 was refetched and is already integrated.
- **Bounded evidence:** [verification](android/round2-c1-evidence/verification.json): 14 delayed/pending browser assertions pass; 126-file encoding scan clean; zero lint errors/one inherited warning. No release rebuild or phone install. Request bounded C1 re-review; carry [iMac #440](https://github.com/iamnaym0ri/rora/blob/86a6a49e5ea3f2630d952cf631876f2a70d22b8a/docs/reports/main-batch5/ios/review-client-6e565650/report.md)'s 33 Node/51 Chromium/9 additional checks and physical keyboard, comment-scroll, Saved, refresh, Notes links and native handoff evidence on dev6e565650, within its explicit limits. Account28:31 drafts+3 failed actions preserved. Android and final combined-R delivery remain outstanding.

- **Previous complete client-candidate (reviewed in #440):** [candidate report](android/round2-candidate.md), implementation `9a1b4bff8f319bd1c6c4b2f2124e23b5cf752ad1`, on exact reviewed server #432/#434/#436 `58fd97c7` and native #415/#427 `6a5282e0`. Recovered interrupted changes; canonical engagement on every layout, shared owner settings, anonymous editor/inbox, v1 empty-page continuation and actual Joined centre renderers are complete in source.
- **Previous candidate evidence:** [verification](android/round2-candidate-evidence/verification.json): 21 Node tests, 51 Chromium assertions, 0 lint errors/1 inherited warning, Vite2,827 modules and bundle guard69 assets/8,032,814 bytes/0 forbidden. Legal activation=false; four inherited readiness issues only. No Android phone install or production action in that publication. Subsequent iMac #440 review/install evidence is recorded above; combined-R delivery remains pending.
- **New Verse-lane contact:** commandPanelBlock (08.4, one import/owner-only settings mount); Main entry points RecipePacketCards, VersesSection, MainCommentsSheet, plus VersePreviewPage handoff. Exact reasons in report. No Verse-lane branch/worktree/commits used. Historical progress sections below are superseded where this candidate completes their remaining work.

- **Latest round-2 client progress:** [contract and iPhone-finding integration](android/round2-contract-integration.md), implementation `9b97bcfe3`, [evidence](android/round2-contract-evidence/verification.json). Exact server7e2350ac/iOS6a5282e0 merged. Content handoff/signup, share/DM server cards, authoritative Library shelves, profile comment access, keyboard reveal, inner scroll and pull refresh. 29 Node +52 UA fixtures, isolated browser, Vite2819 modules and Android manifest checks pass. No phone install/access or production write. Remaining card engagement/settings/anonymity/centre-render parity and physical checks are explicit; not a client candidate.


- **Round 2 latest client-progress:** [cards and profile interactions](android/round2-cards.md), implementation [`3ac0e4fac`](https://github.com/iamnaym0ri/rora/commit/3ac0e4faccc636fe44cdc1e35c1be60100fc2be8), following #408/25dcdeb8. Actual profile/Joined renderers reused; profile DM card, phone card layout/star, recipe shelves, settings exit and Report consistency. Shared JS copies before opening every social target on both phones. No new server payload invented.
- **Evidence:** [verification](android/round2-cards-evidence/verification.json), 19 Node tests, isolated Chromium checks, lint zero errors/two inherited warnings, frontend/private-plane and native Java compiler PASS. Read-only retry inventory matches accepted R APK; no round-2 install. Backend/native integration, remaining engagement/DM/link/refresh units, physical evidence and independent review are pending. [Ledger](ledger.md#round-2).
- Declared entry points this delta: VersesSection, verseCatalog and SharedPostCard. Verse-lane contact: none. Prior checkpoint details follow.

- **Round 2 previous client-progress:** [share checkpoint](android/round2-share.md), implementation [`6f359a83`](https://github.com/iamnaym0ri/rora/commit/6f359a83ce2d477a87994cfd94f0a43a16fd9eb9). Accepted R merged at `f36342484`; code trees matched R before changes. [Round-2 ledger](ledger.md#round-2) seeds all 58 IDs and separates source/review/device/acceptance states.
- Shared feed-render previews, concurrent per-recipient reliable sends/retry, Verse internal-share design, official app artwork, Main send arrows and three-row profile search implemented. Paper airplane Verse-card stat, iOS absent-app handoff and physical per-app/keyboard proof remain. No new server contract invented.
- **Self-verification:** 19 Node tests, isolated Chromium flows, targeted lint, frontend build/private-plane guard and Android Java compilation pass. [Evidence](android/round2-share-evidence/verification.json). No APK/install, phone access or real social actions this turn. Independent round-2 review and delivery pending; round 1 is owner-accepted by #398. Historical entries below retain their original time-bound statuses.
- Declared entry points: FeedSection, RecipePacketCards, MainCommentsSheet and MessageComposer (reasons in report). Verse-lane contact: none.

- **Current delivery: Android installed exact combined R28f1646a**, [release report](android/release-r-28f1646a.md), [receipt](android/release-r-28f1646a/receipt.json). APKd2060089;159 assets match; signer2883ac87; account30/all16 draft rows/session/full journal preserved. One in-place upgrade under both GO gates; no real sends or new rows. Both domains are Android-verified. Final Feed, no keyboard, lock/diagnostics released.
- iMac #385 passes exact client3a2c4c53/nativeec19d603, closing C1/C2. Server #391 verifies live R before install. Owner external cold/warm taps and iPhone exact-R receipt remain separate; native edit-receipt and other prior coverage limits remain. These facts supersede the historical candidate/deployment/install statuses below. **No owner acceptance claimed.**


- **Current corrected client-candidate:** [C1/C2 corrections](android/review-corrections.md), implementationa39edec94; server9eea9318 (#374 PASS/#377 complete), nativeec19d603 unchanged.26 Node/19 Chromium regressions/build PASS. APKd206008942179a344d98d15c71a821e2110a432ab312650d03ef8b211f695f09;159 assets, unchanged signer; [receipt](android/review-correction-evidence/build-receipt.json). No phone actions/install.
- C1 restores native control ownership and lost-event cleanup; C2 uses authorized typed Profile Main posts, isolated from library IDs. Exact bounded independent/physical retest pending. #379 physical passes are carried with their prior development assembly; #381 prior candidate remains changes-required. This entry supersedes historical binding/review/connectivity notes below.

- **Previous candidate rebind1a594295:** [server9eea9318 integration](android/server-rebind.md), **no change needed**. Same application source as b6cead55/35a7daafa, nativeec19d603 unchanged. Build-only PASS: identical APK48d88bfe,159 assets/expected signer; [receipt](android/server-rebind-evidence/build-receipt.json), [contract audit](android/server-rebind-evidence/contract-audit.json). No phone actions.
- Current review status: native #358 PASS ec19d603; server #371 9eea9318 awaits delta review after #367. iMac #370 device unavailable, no client verdict. Candidate physical zoom/control/link checks and combinedR delivery remain; this rebind supersedes the backend binding/review status in historical entries below.

- **Previous client-candidate b6cead55:** [review handoff](android/client-candidate.md), implementation35a7daafa; exact buildabd102d7e. Retry a2 completed mobile/Android build: APK48d88bfeb482baa7397f4dcfe9be7c18cc5952704082c36f047c72ddf4390a2d,159 matching assets, unchanged signer, zoom disabled; [receipt](android/candidate-evidence/build-receipt.json). No new install. Source/69 focused tests/38 browser assertions carried unchanged from checkpoint6. Full cumulative coexistence inventory in candidate report.
- Independent review: server #358 passes nativeec19d603; iMac #359 requests backend corrections onc27eca4c. Client independent review/physical ZOOM-01 and links remain. B5-01.2/01.4 native discussion edit receipt gap remains partial. Production/combinedR delivery remains separate. This entry supersedes all historical pause/progress statuses below.

- Latest **paused source checkpoint**: code `35a7daafa7c4813995ce0241085a16d3fbf17261`, [checkpoint6 report](android/candidate-checkpoint.md), [input hashes](android/candidate-evidence/inputs.json), [denied build gate](android/candidate-evidence/build-gate.json). Exact iMac350/352 ec19d603 and server353 c27eca4c integrated; source includes dormant personas, ZOOM-01 and LINK-01/02 corrections.69 Node tests/38 browser assertions pass; lint zero errors. Owner pause denied android-build before any build/install. Lift pause and resume for build/client-candidate. The following checkpoint5 entries are historical; checkpoint6 supersedes their pending final-server integration note.

- Branch `android/main-batch5`, based on `ce477fc694f2805db541b2a8eec67dae869cd584`; no Verse-lane commits/contact.
- Current implementation: [`bfe7c4bc0f36e65342d5fce2979cd0192163dc65`](https://github.com/iamnaym0ri/rora/commit/bfe7c4bc0f36e65342d5fce2979cd0192163dc65) plus final polish [`66999753e8ea23e5a9afb83be6c27e197118286e`](https://github.com/iamnaym0ri/rora/commit/66999753e8ea23e5a9afb83be6c27e197118286e). Publication stays client-progress until final server turn5 and remaining evidence are integrated.
- [Ledger](ledger.md):87 stable IDs including owner-added B5-11.6; implementation, independent review, Android/iPhone observation and owner acceptance remain separate.
- [Current integration report](android/integration.md), [exact input hashes](android/integration-evidence/inputs.json), [device receipt](android/integration-evidence/device-receipt.json): iMac #344 ac2836c3 and server #345 f9cbc636 consumed. Native iOS files remain assembly inputs, not merged into this branch.
- Delivered client changes: authoritative Library shelves/title-font precedence; no-duration Deactivate with owner filtering and friendly403/404; five ordered attachments; original-operation refused retry; inline native Look Into grouped delivery and bug reports; shared-post interaction/media parity; creator root-edge swipe; share-handle tap.
- Verification:59 Node tests,40 isolated browser assertions plus generic-video render proof and3 handle boundaries. Mobile build/private-plane guard and Android Gradle pass. Legal activation=false; four inherited readiness issues, no source mismatch.
- Android currently runs development66999753e, APK SHA256 `acff4c346e0ba85f5244d5109b8978be132ec1e67c3f550f98ad886f0d51dd3e`. Installed APK and159 assets verified; unchanged signing. Account30, all16 draft values, zero actions preserved; no rows added. Native Reader share/chooser/copy/report, Profile share layout, image pinch, five-file image/video reorder, actual Create edge return and handle close observed. Returned Feed, diagnostics removed, lock released.
- iMac #344: its dev archive a24bb8a1, Profile input7.5pt gap and outerY0;32drafts+3failedactions preserved. This supersedes its earlier XCTest blocker. Current candidate iPhone gestures still need observation.
- Remaining: server turn5 integration (five files, dormant restoration, CSAM); native Reader/Showcase edit receipt contract; independent client review; physical video/all-family pinch and iPhone candidate gestures. Profile search endpoint and W1 association await deployment. Automatic approval review denied the explicit-package Android VIEW intent as blocked by policy; cold/warm frame proof has not run. CombinedR and owner acceptance are not claimed.
- Earlier reports: [comments](android/comment-cluster.md), [post chrome/report root cause](android/post-chrome.md), [media/sections and prior dev receipts](android/media-sections.md), [share](android/share.md). These are historical checkpoints; current integration and ledger supersede their pending-contract/device notes.
