# MAIN-B5 index

Each role keeps its own section current on its own branch. The server merges the sections into one file at assembly (`server/main-batch5-r`).

## Server

### Round 4 (manifest revision 4)

- **No server development this round** (round3-outcome §2): no server-source, no SQL, no backend change.
- **Round-4 combined R4 (assembly, 2026-10-20):** on `server/main-batch5-r` on top of `648d22c1`, `d555c829` merges only the reviewed client candidate `a422d174` (iMac pass #552), then one docs commit. The exact R4 is in the `combined-source` handoff.
  - Outside `docs/`, R4 differs from R `1805fe28` only in `ServiceNoticeHost.jsx`, `serviceNotice.css`, the store test and 8 opt-in fixture and test files.
  - `backend-logic`, `priv-portal-dist`, iOS, Android, the admin portal, `vercel.json`, `.well-known` and `shared` equal R's.
  - Build check, fixture absence, tests and legal pass.
  - [Release proposal round 4](server/release-proposal-round4.md): **website only** (P0, W1, V); rollback Vercel `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`; the API stays on Railway `9df352ba` (R).
  - [Assembly receipt and evidence](server/assembly-r4/assembly-r4.md). **Nothing deployed.**
- **R4 released (2026-10-20, website only)** under the owner's grant ([receipt](server/evidence/release-application-round4.md), `a2626899`): W1 Vercel `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN` from R4; no Railway deploy, no SQL. Owner `backend-live` #555.
- **Deployment verified (read-only, 16:28Z):** [deploy-verification-round4.md](server/deploy-verification-round4.md).
  - Both hosts serve `dpl_5zYtrzG7…`, with `gitSource.sha` = R4.
  - §4 passes 18/18; the served build and modal checks pass 12/12; the served entry CSS is byte-identical to R4's local build.
  - The API is unchanged: `/health` `1805fe28` ok 14/14, `9df352ba` is the only active deployment, and the backend tree equals R4's.
- **Installs reconciled; round 4 batch verified (2026-10-20):** [final-report-round4.md](final-report-round4.md).
  - Android #561 (APK `4d2a1403`, account 30 with 12 drafts and 0 actions) and iPhone #560 (ZIP `049c713a`, account 28 with 30 drafts and 3 failed actions) both bind to R4; both are unchanged across four snapshots, and both phones are free of fixtures.
  - The physical modal proof is from the dev builds (`c64ac0cb`, `a422d174`), whose frontend equals R4's; no outage was induced on R4.
  - Docs-only merges: Android `da90a443`, iOS `0e6269f3`. No owner acceptance is claimed.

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
- **Round-3 combined R (assembly, 2026-10-20).** `server/main-batch5-r` on top of `353dd5bf`.
  - Merges: server `703aa118`, iOS `795bfbe4` and client `5bee7b25`. The code tree equals the client's root tree, `326878a2…`.
  - One docs commit follows; the exact R is in the `combined-source` handoff.
  - [Release proposal round 3](server/release-proposal-round3.md): P0, D11 (low), D12 (high by kind, pre-approved E3), B1 (the API, because the backend changed), W1 (website), V.
  - Rollback: Railway `446995f5`, Vercel `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W`.
  - [Assembly receipt and evidence](server/assembly-r3/assembly-r3.md).
  - **Nothing deployed or applied.**
- **Round-3 R released and verified (2026-10-20).**
  - Released under the owner's grant ([receipt](server/evidence/release-application-round3.md), `ada47d35`): D11, D12, B1 Railway `9df352ba`, W1 Vercel `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`. Owner `backend-live` #538.
  - [Deploy verification](server/deploy-verification-round3.md), read-only:
    - `/health` R, 14/14 workers;
    - verify 7/7 `t`;
    - D12 runtime call `missing` / `42501`;
    - §5 reads pass (write guard, 0 refused);
    - Vercel `gitSource.sha` = R on both hosts, §4 24/24.
- **Correction to `deploy-verified` #540:**
  - its artifact field carried a placeholder sha256 (`000…0`) by mistake, and its body wrongly said the hash was in the evidence directory;
  - the real sha256 of [deploy-verification-round3.md](server/deploy-verification-round3.md) at `92d98eb3` is `fed9381f77d18ecac4dcc29e01686ddd94ded796b0558d94da1951797df559ad`;
  - the verification itself is unaffected.
- **Round 3 batch verified (2026-10-20).** [final-report-round3.md](final-report-round3.md).
  - Both phones installed R `1805fe28` once in place: Android #543 (APK `8ca3c6ad`, account 30, 12 drafts preserved) and iPhone #544 (ZIP `0ff94a66`, account 28, 30 drafts + 3 failed preserved).
  - Production: Railway `9df352ba`, Vercel `dpl_BKe7…`, D11 and D12 verified 7/7.
  - The receipts `3314e2bd` and `22a11b38` are merged (docs only).
  - Every B5-3 ID has a result, with the limits listed. No owner acceptance claimed.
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

- **Round 4 exact R4 `55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3` installed once in place:** [report](ios/release-55a42b25/report.md), [receipt](ios/release-55a42b25/receipt.json). Normal configuration; ZIP `049c713a`, certificate `f71de1df`; 160/160 installed assets match. All fixture markers/controls absent; installed modal CSS matches #552's normal build. Account28/all30 drafts+3 failed rows/journal/durable unchanged at four checkpoints; persistent push binding/owner/taps unchanged, optional launch hint briefly absent then restored with the original hash. Final Feed, no layers/resume/inert/scroll locks/keyboard. #552 physical modal evidence carries via exact frontend equality; no outage induced on R4. No native/Verse or production change. Server final reconciliation and owner recheck remain.

- **Round 4 client review — PASS on exact `a422d17433a2a1125c9aa6bf6b311393395c81fc`:** [report](ios/review-client-a422d174/report.md), [receipt](ios/review-client-a422d174/evidence/receipt.json). Delta from R1805fe28 is only the modal component/CSS in production; copy/store/native/backend/Verse trees unchanged. All three variants have exact black/white/pink native pixels; Close, outside and diagnostic native field-focus interruption leave no remnant. One authorized dev install (ZIP `43453492`, original signer), 160/160 assets match, account28/all30 drafts+3 failed rows/durable/push preserved across four snapshots. Node23/23; supplied browser13/16 on macOS (plain Tab skips buttons also in isolated HTML), Option-Tab report-only adaptation16/16. Normal web/mobile bundles exclude fixture. Final Feed, controls removed, dev build stays; exact-R4 release/install and owner checks remain. No native or Verse change.

- **Round 3 combined R `1805fe28588588fc8b744c73ba0c0ca0f8d701da` installed once in place:** [report](ios/release-1805fe28/report.md), [receipt](ios/release-1805fe28/receipt.json). ZIP `0ff94a66`, original certificate `f71de1df`, 160/160 installed assets match. Account28/all30 drafts+3 failed actions, full row/durable/push hashes unchanged through 14:57:22Z. Physical C1 Playwrite font, all three card tabs, fixed comment/share keyboard, Saved Reader/nested Share/independent closing/outside and preview edge/nonedge pass. 227 native frames/42 representatives. A later read timeout was closed without retry; no new social action, final Feed and lock released. Historical #531 incident and remaining owner/performance/destructive limits carry. Server reconciles same-R Android receipt.

- **Round 3 C1 client re-review — PASS on exact `5bee7b25893ceb6afab38d94cd7753b2b2037c8b`:** [report](ios/review-client-5bee7b25/report.md). Only production delta is Main Aesthetic alias → shared native identity token; app import path verified and 67/67 focused browser assertions independently pass. No phone access/install. Corrected typography and Saved retry deferred to combined-R install per coordinator; #531 limits and disclosed incident/count delta remain. Exact client-review gate satisfied for assembly.

- **Round 3 client review — CHANGES REQUIRED on exact `3c540600df9104274fc46bc254f0ef66b1ff18dc`:** [report](ios/review-client-3c540600/report.md), [verification](ios/review-client-3c540600/evidence/verification.json). C1: Main Aesthetic fallback remains Edu while native identity is Playwrite. Exact candidate built and installed once; ZIP `b06142e1`, certificate unchanged, 160/160 assets match. 48 Node tests and 454 browser assertions; physical cards, keyboard, Feed Reader/nested Share, chat Showcase, DM/profile/settings/preview edge gestures; 226 native frames. Saved hit an API timeout; destructive phone guard and star/Sent physical motion remain unverified. **Execution incident:** unintended call joined during navigation, left immediately on discovery; final Feed/no call/dialog. All original 29 drafts + 3 failed rows unchanged, plus one new empty DM draft (final30+3); no U3 certification for this turn. Coordinator should surface the incident and count delta. Final-R delivery remains pending.

- **Round 3 binding-only server review — PASS on exact `703aa11895c888c48f3afc07916f732284d34a59`:** [report](ios/review-server-703aa118/report.md). One source binding updated to the exact unchanged `verseService.js` blob; activation remains false. Artifact integrity passes; release checker loses only the source mismatch and retains four inherited readiness issues. Guard tests 2/2 and legal tests 12/12 with canonical macOS temp path. No implementation, phone or production action; #520 review carries.

- **Round 3 catalog-preview server review — PASS on exact `d04f0099b67388c8c0537328a1846e66ff11bb7e`:** [report](ios/review-server-d04f0099/report.md), bounded delta from `e29dfcce`. Card-only fallback retains the same viewer's card authority/anonymity and withholds counts/content; Anime development precedence and all three legacy-member paths pass. 97/97 supplied tests plus 8/8 independent boundary checks; D11/D12 unchanged. Candidate's single declared Verse-lane edit reviewed. No phone or production action; client integration and physical/release gates remain.

- **Round 3 bounded server re-review — PASS on exact `e29dfcce233c89ed31181e0d9df4b41f62de1e0b`:** [report](ios/review-server-e29dfcce/report.md), delta from `b05d31b0`. R1 closes: D12 commits membership and completion under the request row lock; the unchanged takeover/cancel regression now leaves zero memberships/notices and returns 409 to the old attempt. 121/121 focused tests and 9/9 SQL checks independently pass (iMac PostgreSQL 18.4; server 17.6 evidence separate), including the real two-connection lock race, service-role permissions and rollback. D11/D12 hashes and release order verified. No phone or production action; application and client/release gates remain.

- **Round 3 bounded correction review — CHANGES REQUIRED on exact `b05d31b028a781e3a3e10aa69a29727b6f859355`:** [report](ios/review-server-b05d31b0/report.md). R2 and D11 wording closed; normal R1 overlap/retry fixed. Earlier fixture timing assertion corrected and all three previous supplemental scenarios pass. One R1 follow-up reproduced: a still-running expired attempt can create membership and notify after takeover fails and requester cancellation succeeds. 114/114 supplied tests pass. Requires membership commit/completion protection against superseded attempts. No phone or production action.

- **Round 3 bounded server review — CHANGES REQUIRED on exact `a38a1a9015df4955bde07a9dccaac21ef8bb89dd`:** [review](ios/review-server-a38a1a90/report.md), delta from `525ec276`. R1 and R2 reproduce unchanged on the current source; D11 wording nit carries. Own-description precedence and four-field notification identity reviewed, with no new blocking finding; 108/108 supplied tests and independent identity/batching fixture pass. No phone, implementation or production action. This supersedes the previous review binding for the correction gate.

- **Round 3 server review — CHANGES REQUIRED on exact `525ec276594ae6f88a196487464f4ca5c2dc478a`:** [review and reproductions](ios/review-server-525ec276/report.md), bounded delta from `353dd5bf`. R1: a duplicate Accept can resolve the owner card before a failed membership attempt reopens the request, leaving retry at 404; in-flight status also reads requestable. R2: the v2 inbox presenter erases the actor-less acceptance message as “Activity from an unavailable account.” All 152 supplied focused tests pass; supplemental authority/status isolation passes and both defects reproduce. D11's eight checks pass independently on disposable PostgreSQL 18.4; server 17.6 evidence and release hashes reviewed. No implementation edit, phone access, build/install or production action. Await corrected server-source for bounded re-review.

- **Round 3 baseline / early iPhone findings:** [report](ios/round3-start/report.md), [evidence](ios/round3-start/evidence/). Merged exact `353dd5bf` as `b8e9d6c12`; all five requested code trees equal accepted R3 `c61133d3`, pushed. Same installed bundle, ZIP `5c43c0c2`, original certificate, 160/160 assets. Physical Joined/Library/Owned cards identify the shelf-stretch gap; profile/post share keyboard shrinks the whole sheet; DM short/long edge swipes demonstrate finger-following alongside B4's outer-origin hold; Feed/chat open renderers differ; Reader Works Share is hidden behind a parent with z-index `2147483001`. No build/install or implementation change. First snapshot already has **29 drafts + 3 failed actions**, versus historical 31 + 3; expired empty records and two pre-turn record changes documented. Android corrections and exact-candidate review remain pending; no round-3 acceptance claimed.

- **Current installed round-2 R3 `c61133d3176fd063ba97c455ebded0f5de874ad4`:** [release report](ios/release-c61133d3/report.md), [receipt](ios/release-c61133d3/receipt.json). Installed once in place after #469 under both GO gates; ZIP `5c43c0c2…`, original certificate, 160/160 installed files match. Account28/31 drafts +3 failed actions/full row, durable and push hashes unchanged through 2026-10-20 02:17:19Z. Fresh native round X, load-resize/open/close, Saved menu-only, Reader/Aesthetic nested share, three-row keyboard/inner list and eight warm/cold Notes link cases pass. Diagnostics and temporary note removed; final Feed. Established Debug iPhoneOS/release-channel packaging. Prior unchanged evidence carries; chat-app owner checks and server reconciliation remain separate. This supersedes the development-candidate device state below.

- **Current bounded client review — PASS on exact `04d828ef2e0606d8c1128870f0678163665768bb`:** [review](ios/review-client-04d828ef/report.md), [development receipt](ios/review-client-04d828ef/receipt.json). Owner circular X, centre motion/resize, Saved ellipsis and A1/A2 pass: 56 isolated assertions; native Reader/Aesthetic nested sharing and 3-row keyboard regression. Candidate installed once under both GO gates; ZIP `a3092bd2…`, original certificate, 160/160 assets. Account28/31 drafts+3 failed actions/full hashes unchanged, final Feed. At that checkpoint the phone ran the development candidate; the R3 receipt above supersedes this device state. Earlier unchanged review/physical evidence carries.

- **Round 2 combined R `52412cee98a93b871658fb7da05a26f795028267` installed once in place:** [release report](ios/release-52412cee/report.md), [receipt](ios/release-52412cee/receipt.json). ZIP `c3a5943c…`, original R3 certificate, 160/160 installed files match. Account28/31 drafts +3 failed actions/full row, durable and push hashes unchanged through 2026-10-20 00:00:24Z. Physical three-row keyboard/search, live inner comments, Saved swipe/centre, own/other pull-refresh, eight warm/cold Notes links and IG/Discord/TikTok copy-open/normal return pass in the recorded scope. No social writes; diagnostics removed, Feed restored. Exact R uses established Debug iPhoneOS/release-channel packaging. Chat-app owner taps, X/Safari and broader recipe checks remain explicit limits; server reconciles Android. This supersedes the historical pending-release entries below.

- **Round 2 bounded client re-review — PASS on exact `02929ff8504badd805316a9df5fdaf63407088c9`:** [report and fresh evidence](ios/review-client-02929ff8/report.md), delta from `6e565650`. C1 closes: four intended Unicode replacements only, no behavior/layout change; 138-file encoding scan clean; 14/14 delayed/pending actual-component browser assertions pass. Prior #440 source and physical evidence carries with its limits, still bound to installed dev `6e565650`. No phone access/reinstall or production action this turn. Corrected candidate is ready for combined assembly after remaining completion gates.

- **Round 2 client review — CHANGES REQUIRED on exact `6e565650f62ac1ce3ee313ad2bc72ddec332621e`:** [report and evidence](ios/review-client-6e565650/report.md). C1: four newly corrupted progress/loading strings, one physically reproduced in the Saved/DM centre. Independent 33/33 Node, 51/51 candidate browser and 9 additional concurrency/retry assertions pass. Exact candidate installed once in place under GO; ZIP `b86e9e22…`, 160/160 web assets match. Physical keyboard/search, isolated inline scroll, Aesthetic Saved swipe/centre, own/other profile refresh, IG/Discord return, TikTok open and Notes warm/cold handoffs checked. Account 28: 31 drafts + 3 failed actions and full hashes preserved. TikTok normal touch return, X/Safari and deployment/chat-app checks remain explicitly limited. Final combined release remains pending.

- **Round 2 bounded server re-review — PASS on exact `58fd97c7be5b6af75acf63910e1b32a12f265667`:** [review and evidence](ios/review-server-58fd97c7/report.md), delta from `00f5ff39`. R1 dedupe metadata, R6 closed-seat packet/cover and R7 continuation close; D8 rollback hash corrected. 98/98 Vitest executions (includes 15 repeated adopted probes), 38/38 Node checks. Added all-26-event-types/both-key-spellings and bounded paging fixtures pass. Unchanged SQL/preview/rail evidence carried. Server-source pass only; client/physical/release gates remain. Native source `6a5282e0` also carries server review #427; candidate physical fallback retests remain pending.

- **Round 2 bounded server re-review — CHANGES REQUIRED on exact `00f5ff391918e0412ad38d4e0c0e3170ee8f5dcd`:** [review, probes and SQL evidence](ios/review-server-00f5ff39/report.md), delta from `7e2350ac`. R2–R5 close; R1 still exposes the hidden owner's ID in the stored inbox dedupe key. New R6: closed DM seat receives Showcase cover bytes. New R7: counts-only first page loses its continuation. 113/119 JS controls pass, six regression failures; D9 10/10 and expanded D10 11/11 pass. Upload/rail boundaries checked; stale D8 rollback hash flagged. No phone/build/install/production access.

- **Round 2 bounded server review — CHANGES REQUIRED on exact `7e2350aca7cb52f8923fa4f8348fbd0ce32f8b0f`:** [review and isolated probes](ios/review-server-7e2350ac/report.md), delta from `8fd1c40c`. R3: pending-review DM grants media. R4: anonymous owner survives in canonical/OG URLs. R5: source image cap applies after full buffering. Supplied six-suite checks pass 129 distinct tests after local environment/timeout adjustments; D9 proof 9/9 passes, added SQL case fails. Added JS: 16 controls pass, two regressions fail. Prior #417 R1/R2 remain pending for the next unit. No phone/build/install/production access.

- **Round 2 server review — CHANGES REQUIRED on exact `8fd1c40ce2f10f7aef517ff36cff9437d9794a62`:** [independent review and reproducible privacy probes](ios/review-server-8fd1c40c/report.md). R1: hidden-owner replies/mentions still expose actor identity. R2: mentions leak comment bodies to counts-only or owner-blocked viewers. Supplied 116/116 tests pass; added probes fail 7 cases with 2 controls passing. D8 local disposable SQL proof passes 6/6. Native iOS forwards `roratrial://link/...`; shared parser/landing work remains Android-owned. No phone/build/install/production access.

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

### Round 4 (manifest revision 4)

- **Android exact R4 delivered:** `55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3`,
  installed once in place after deploy-verified #557, standing terms #548 and
  both GO gates. [Release report](android/release-r4-55a42b25.md),
  [receipt](android/release-r4-55a42b25/receipt.json). APK `4d2a1403`, original
  signer `2883ac87`, versionCode 2; pulled APK/160 packaged/67 runtime text assets
  match. Account 30/all 12 identical drafts/0 actions/session/push preserved.
  Normal release bundle excludes fixtures, resume and warning; zero fixture
  controls/layers/inert/locks on the installed app. Final Home, lock and
  forwards released. Three-variant physical appearance/Close evidence carries
  from the reviewed dev builds; no final-release outage was induced.
- **Independent review:** iMac #552 PASS exact candidate `a422d174`, report
  commit `948f0e5a`, including all 3 iPhone dev pixel/Close checks and preservation
  of 30 drafts + 3 failed actions. macOS Option-Tab harness nit is nonblocking.
  Server #554 assembled only this candidate; #557 verified website-only deploy
  with unchanged API. Final iPhone R4 receipt/server reconciliation and owner
  acceptance remain separate. Historical implementation evidence follows.
- Baseline merged/pushed: `648d22c1`, application trees equal R `1805fe28`.
- [Connection-modal implementation and verification](android/round4-connection-modal.md).
  B5-4.01/.02: black/white/pink all three variants; Wi-Fi triangle and resume
  control removed; existing dismissal, focus, outage and reconnect semantics.
- [Evidence](android/round4-evidence/), [live ledger](ledger.md#round-4-manifest-revision-4).
  Store/presentation 23/23 and Chromium/WebKit 16/16 pass; client build passes.
- **Source/dev install:** `c64ac0cb004486732a3029a01db05e5ee43b8b9c`.
  APK `31afa827799d00e08ec7b40579e9e7199431ef63864cbd6096767a3c18c9f8ff`,
  original signer; all 12 drafts, account 30 and zero actions preserved.
  All three variants have exact black/white/pink pixel samples; native Close
  restores focus with zero layers/resume/inert/locks. Normal web/mobile bundles
  exclude the fixture. The final candidate adds only evidence/docs to this code.
  Exact R4 Android delivery and iMac review are recorded above; the final iPhone
  receipt and owner acceptance remain separate.

### Round 3 (manifest revision 3)

- **Android exact-R delivered:** `1805fe28588588fc8b744c73ba0c0ca0f8d701da`, installed once in place after deploy-verified#540 and build/install GO. [Release report](android/release-r3-1805fe28.md), [receipt](android/release-r3-1805fe28/receipt.json). APK8ca3c6ad, original signer2883ac87, versionCode2;160 assets/pulled APK match. Four snapshots preserve account30/all12 identical drafts,0actions, session/push. Final Library, keyboard closed, diagnostics released.
- **Exact-R observations:** corrected Playwrite IS on Aesthetic card/comments/detail/preview; Joined/Library bottom rows and Enter/Preview; Anime preview now loads grey Join/no stats; native profile/post Share/comments keyboard; Saved Reader nested Share/child Back/outside close; preview gutter short/fast/long and Settings Account/root gestures.30s keyboard/25s edge recordings retained. Owned empty. No social writes.
- **Independent review/current limits:** client5bee PASS#535 closes C1; server703 PASS#528/complete#527, iOS795 PASS#489/complete#483. Exact R code equals reviewed client. Native star/Sent, exhaustive families/pages, tablet and external link checks remain qualified. iPhone exact-R receipt and final reconciliation separate; historical#531 incident retained. Deploy-report artifact's all-zero hash is a metadata mismatch; actual fetched hash is recorded in inputs/report. No production action, no Verse-lane edits/contact, no owner acceptance claimed.
- Historical candidate entries below retain their original time-bound evidence; the release receipt supersedes their pending review/build/deployment/install notes.


- **Bounded C1 correction, source6fb1e8808:** [report](android/round3-c1.md), [verification](android/round3-c1-evidence/verification.json). Main's legacy Aesthetic font alias now consumes the existing native identity token, Playwrite IS. Only production file changed: Main CSS. Predefined fixtures:12 baseline failures,67/67 corrected checks at390/834/1440; Tech/Anime/Car and custom override retained. No phone access/install this turn; native corrected-font observation pending.
- **Independent review carried:** iMac #531 reviewed3c540600 with C1 as the sole requested correction;48 Node/454 browser assertions and qualified iPhone cards/keyboard/Reader/chat Showcase/gestures/outside evidence. Server703 is complete#527 and passed#528. Request bounded C1 re-review; existing candidate evidence below retains its original source.
- **iPhone limits/incident from #531:** Saved Reader API timeout and inherited destructive-modal host leave physical gaps; native star/Sent unverified. An unintended call join was left10:00:05Z; unknown notification/history effects not erased. Original29drafts+3failed preserved, plus one retained empty DM draft gives30+3. R.5 not certified for that turn. Ledger/report carry this explicitly; no Android phone interaction here.

- **Shared-client candidate, application source361ef6920:** [candidate report](android/round3-candidate.md), [development receipt](android/round3-candidate-evidence/receipt.json). Exact server703aa118 merged as42bf6fba5; iOS795bfbe4 is already integrated. All round-3 shared implementation is complete. Independent exact-candidate review and final combined-R delivery remain.
- **Legal build block resolved:** guarded mobile/Gradle builds pass; activation remains false. Native inspection found a translucent lifted support field, corrected with three CSS lines. Two in-place dev installs, one per source; final APK66b1acc0, original signer,160 assets/pulled APK match.
- **Samsung:** generic keyboard remains anchored with opaque field; preview gutter long/short/fast, DM fast, Settings Account/root and settled external-profile edge return pass. Reader Feed/Saved share stacks above the post; Back closes only the child and outside closes the post. Joined/Library cards observed; Owned has no verses.
- **Preservation:** six snapshots retain account30/all12 identical drafts, zero actions, session/push hashes. Final Library, keyboard closed, lock/forwards released. No real social write or production change. No new Verse-territory edit; cumulative18 paths declared in the candidate report; no Verse-lane contact.
- **Limits:** 443 browser assertions and prior source-bound observations carried. Native star/Sent mutation and broader family/context matrix remain unverified; no physical tablet or frame-time certification. New catalog/join backend is not deployed. Server d04#520/e29#510 and iOS795#489 reviews carried; no later 703 review result assumed.
- **Previous source/build blocker:** [catalog/keyboard/gutter/motion checkpoint](android/round3-final-contract-block.md), [443-assertion verification](android/round3-final-evidence/verification.json). Its stale incoming backend binding and pending generic-keyboard/gutter observations are superseded above; the checkpoint remains historical evidence.

- **Early server contract request:** [Anime preview404 and built-in coverage](android/round3-anime-contract-request.md), bound to exact server e29dfcce. Existing physical evidence carried; no new app code/build/device action. Coordinator-requested early handoff ends this execution under the relay one-handoff rule; keyboard/gutter/matrix units remain for Android continuation.


- **Previous Android dev: 9ef9345f4d3b2ee26007ebb381ac23c634c90de6**, [unit3 contracts/identity/overlay audit](android/round3-contracts.md), [receipt](android/round3-contracts-evidence/receipt.json). Exact server e29dfcce/#504/#507 merged as6885e6b15. Join-state preview, cancellation, inline Accept/Decline with409/503 reconciliation, v1/v2 actor-less acceptance, authoritative batched identity, remaining native labels/scarlet hearts and dirty/destructive overlay guards implemented.
- 112 preview/inbox browser assertions +11 custom overlay assertions,44 Node +31 vocabulary checks pass; lint zero errors; mobile and Gradle build pass. One in-place dev install;APK66fa0892, original signer,160 assets and pulled installedAPK match. Four snapshots preserve account30/session/push/all12 drafts, zero actions. Library restored, lock/forwards released.
- **Still client-progress:** generic phone support-sheet input anchoring; preview outer8px gutter swipe; broader layouts/physical matrix. Live `/verses/preview/anime` returned404, so development refusal is fixture-only and needs server slug/access diagnosis. Aesthetic preview Enter/native font/sparkles and info/inside-edge back observed. No independent client/iPhone review or owner acceptance claimed. Two minimal Verse heart edits and Main entry points declared; no Verse-lane contact.

- **Previous Android dev: 4068bbb8dad43152b119890c01784605519a603e**, [unit2 keyboard/open-post/share report](android/round3-overlays.md), [receipt](android/round3-overlays-evidence/receipt.json). Exact iOS795bfbe4/#481 merged (docs only). Keyboard sheets anchor their background; shared Feed open renderer serves Saved/DM, nested Share stacks above it;10cap/Sent, canSend note, airplane icons, activity green and left-edge gate implemented. 74 browser assertions,11 Node tests, lint/build pass.
- One in-place dev install after both GO gates; APK06213800, original signer,160/160 assets, installed APK exact match. Native Samsung profile/post Share and Reader comment keyboard, Saved Reader/open/nested Share/child Back/outside, DM non-edge/short/long edge observed. Account30/session/push/all12 draft values preserved, zero actions. Library restored; lock/diagnostics released. Motion recordings are qualitative; no FPS certification or social writes.
- This remains client-progress. Server525ec276/#484 integration, title/like and custom-overlay inventories, larger layouts, iPhone and independent candidate review remain.16 recipe files each change only a share-icon import; three Main entry points declared in report. No Verse-lane contact.

- Baseline exact merge `63fb92e8c` of release `353dd5bf`; all application trees equal R3 `c61133d3` before edits.
- [Unit 1: Verse cards and display identity](android/round3-cards.md), source `8f6a082747f217f888097f9ab50407e7812a611a`; [evidence](android/round3-cards-evidence/verification.json): 46 fixture assertions, 14 node tests, focused lint, mobile/Gradle build pass. Dev8f6a installed once; APK20ef1be8, unchanged signer, 160 assets. Samsung Joined/Library row, card detail and native comment title observed; Owned empty, star mutation fixture only.
- **Preservation finding:** account30/session/signing retained; three already expired drafts were removed by unchanged seven-day TTL on launch (15 to12). [Reconciliation](android/round3-cards-evidence/preservation-reconciliation.json) proves exact missing set and unchanged remaining12. No agent row restore/delete; separate from H1. At unit1 completion the phone ran dev8f6a; unit2 dev4068 supersedes that install. iPhone review/observation and final combined R remain pending.
- [Round-3 ledger](ledger.md#round-3-manifest-revision-3): all 38 B5-3 IDs seeded. Unit1 is progress, not a complete candidate; API identity/description audit and remaining native-font surfaces stay open.

- **Current Android release: R3 `c61133d3` installed once**, [report](android/release-r3-c61133d3.md), [receipt](android/release-r3-c61133d3/receipt.json). APK0562f191, signer2883ac87,160/160 assets; actual15 whole rows/session/push preserved. A1 keyboard and A2 Reader stacking pass; owner Saved menu/X/motion observed. Both App Link domains verified; three warm Notes destinations pass. L1 Main-post/custom/cold/chat taps and H1 historical draft discrepancy remain. Client04d828ef passed iMac #464 and was applied on iPhone before R3 assembly; reconcile the separate R3 iPhone receipt before final server verification. Earlier entries below are historical.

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
