# C7 R4 integration preparation and current device state — 2026-10-10

R3 remains the latest published combined candidate. Android is verified on **pr-13/R3**; iPhone remains **R2**. Main and production remain R1. No R4 candidate or installation handoff is published by this report.

The owner accepted iMac's scoped review of **d3d201fc** during this preparation. A final Git fetch found Android's published footer disposition and successor **41d97a3a**; the owner subsequently accepted that disposition and selected this exact source. Its comparison is now prepared in the combined lineage. **R4 awaits owner-relayed matching review of that exact successor (or its corrected replacement), covering its additional footer and nested-keyboard delta.** The footer disposition itself is now owner-accepted. The d3 PASS cannot certify that delta. No further readiness-only approval is needed once the final inputs are satisfied.

## Exact source and preview identities

| Item | Full identity |
| --- | --- |
| Current published R3 | `1c07b7f12717f69f819e28ba425090dc850ded8e` |
| R3 client | `eeaf3a881d2396bfa2bdd883013bbe9853a83f58` |
| R3 combined frontend | `e4e12200ff5ff5e749cfc0c8106e9944877933b8` |
| R3 root tree | `4b00bf0ef4ef032a66a74d42327afdd25c18cb46` |
| R3 receipt publication | `b20ed8e23143e324b07477f5d392404bf259756c` |
| Initial filter client C | `d3d201fc9491428a049279b655594d383cddbf30` |
| Initial client frontend | `91d51f5769f70fef16f43e9c0f19e964a414c1b5` |
| Filter documentation publication | `b3a67d1afb9c9290f33629ccfc7f175822c1a40d` |
| Accepted scoped iMac filter review | `3828ebb0e3cda5bc75da1fc6ce748989712c9304` |
| Replacement client C, branch `android/c7-inbox-row-layout` | `41d97a3a574d97d79fa651478e250cd389ee4be3` |
| Replacement client frontend | `a46d44f2daf7c99c948f6645252a048da7a6ea47` |
| Replacement receipt on Android device branch | `8941da4c9d826cdf2e972ae03a8bd4bc7b98b478` |
| Combined comparison base | `d905a28d2f37b6ccb8b87c5170d65bedcc5a2d7b` |
| Replacement combined preview frontend | `6336fb88af7e7dfd6b99d4bfd94aca8ae9a3051f` |
| Replacement combined preview root | `3ec3727184ef97ae4edf162fe8374149684347f4` |

The preview is an uncommitted merge tree, **not R4 and not a build source**. Final documentation and review reconciliation can change the eventual root tree. Build exact combined R only after the ready revision-4 receipt is published; never build a documentation tip or substitute the older client branch for the combined tree.

The earlier d3 preview is preserved: frontend `d82686d0cc8fe87f05df18893377f9b84efaa89e`, root `daf68b538fa5351689b20fee5cf61b19566832ad`. Its source comparison and evidence remain useful for the inherited filter delta.

## Integration and runtime scope

Both proposed clients merge cleanly into the existing combined lineage. The replacement is a direct child of d3. Application runtime in the combined preview is exact replacement C; the sole extra frontend difference is the preserved server correction in `src/main/contracts/savedSubmissionsLive.test.mjs`.

The complete non-documentation difference from R3 consists of:

- `rora-frontend/src/main/main.css` — shared phone inbox filter/header wrapping plus row footer/metadata/action wrapping.
- `rora-frontend/src/main/components/MainInboxItem.jsx` — nested controls retain their own Enter/Space activation; the focused row retains Open/selection handling.
- Three test/fixture additions: `tests/visual/inbox-large-text.spec.ts`, `tests/visual/inbox-row-large-text.spec.ts`, and `tests/visual/fixtures/inboxRowFixture.jsx`.

Filter/footer CSS is scoped to the existing phone/mobile-sheet selectors and affects Android, iOS and phone-width browsers. The row keyboard guard affects all clients, including desktop-width browser. This is **not an Android-only change**. Desktop/tablet styling and Fable's separate branch are not imported; the shared row's keyboard correction is intentionally broader than the phone CSS.

Backend, worker, Android/iOS native projects, package manifests/lockfile, `.github`, landing, waitlist and shared legal trees remain identical to R3. F-MW2 `fd5c45e621f82acac5ffdfed45b37f28cbd1c1d2`, exhausted-retry correction `cbac8e1b28b888930687a1b87c811b4bb328695f`, and preserved evidence `e8eccd0c05ce3e03b7c220bf63dc4dc4261840f3` remain in the combined ancestry. R3's protections are not replaced with the older client safety tree.

All **306 legal bindings** match; activation remains false. The row successor leaves those files/bindings unchanged. All three Vercel Git deployment guards remain false, and `.github` is unchanged. Runtime-preview cached diff whitespace checks pass; original Playwright logs retain their reporter whitespace as evidence. Changed-component ESLint passes. No migration, environment/configuration expansion or APNs change is involved.

Production scope remains **main website only, plus later new phone builds**, subject to final exact-source comparison and separate release authorization. API, dispatcher, worker, landing and waitlist require no deployment from this preview. Actual deployed backend/worker SHAs remain authoritative; matching candidate labels are unnecessary.

## Verified Android installation; deliberately split device state

Publication `a7cc73ac9340fd74831be67430cfdded5fc95da2` on `android/phase8b-device-testing` contains the R3 install/preflight handoff. The latest fetched branch still has the identical installation receipt. All **24 published installation evidence files** verify by Git-byte SHA-256 and size.

| Android item | Verified published evidence |
| --- | --- |
| Build/source | pr-13, exact combined R3/C/root/frontend above |
| Installation completed | `2026-10-10T20:02:55.1234754Z` |
| Preflight | PASS, `2026-10-10T20:03:34.085Z` |
| APK SHA-256 | `b7a3fcc5ab51819fbb6544946412df1a80706fc4310649b8fd48b9eaf5d04839` |
| APK size | 25,054,906 bytes |
| Signing certificate SHA-256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Packaged/synced web assets | 159 files; equal digest `d8c83bc809206cf0278bae22f657cf36324d1cf8beb84acf2e5f5f5e2aff3997` |
| Entry asset | `/assets/index-C_F7ViRW.js`, SHA-256 `2bd149e8dc478fb455dd82d922e5ac861dc5cd717a618483125ed7a736ca9899` |
| Data | Account30, session fingerprints, original install time and two draft rows preserved; zero pending actions before/after |
| Preflight traffic | No message send or operation request observed; zero reported runtime exceptions |
| Cleanup | Published evidence records temporary instrumentation/forward removal, settings/permissions restored and phone parked Home |

Direct comparisons of published pre/post records confirm account30, first-install time and session fingerprints match. Build/install APK hashes agree; packaged and synced asset digests agree; journal hashes agree. `installed:false` in the **build-stage** record does not contradict the later successful installation record. Pending-action migration is not certified because there were no pending actions.

The coordinator reconciles completion before the phone received the hold. Publication timestamps alone do not establish when an instruction reached the phone. Server verified published records and hashes; **server did not access the phone or independently pull/rehash its APK**. Artifact hashes are platform-specific and separate from source parity.

**iPhone remains R2** `1605270d40847ee95a9d9c869b7c0fa3496cd683`, client `caf423b2f4fd4d6ab202467500c793b26f311a9c`, combined frontend `21f1ab9f43597c8418f3456e8425e307145f4cd1`, account28. Its prior receipt publication `7bf9f958c053a9bca18401a2f7cd8ec4787d443d` and verification carry forward; the current iMac review also records R2 unchanged. No redundant R2 installation checkpoint was performed.

Historical Android/iOS R2 receipts remain untouched. The exact Android R3 receipt is archived separately in `history/android-install-revision-3.json`. `server-device-state.json` records the split state. No rollback, repeat R3 installation or new installation is requested here. R3 physical scrolling/editor acceptance remains unrun; the proposed inbox repairs are not installed on either phone.

## Source evidence and limits

The original d3 source/receipt and documentation-only publication were verified, including **22 source evidence files**. Android reports 12 focused Chromium cases passed and three old-source expected failures. Its actual OS fontScale1.5 defect is distinct from browser text-size-adjust simulations.

The accepted iMac publication matches exact d3/frontend. Server verified **22 published review-manifest files**; **42 local raw-artifact entries are absent from Git and were not independently rehashed**. This limit is explicitly retained in `ios-d3-publication-verification.json`.

The iMac verdict is a **scoped source PASS**, not an entirely passing unmodified suite. The supplied WebKit suite had three passes, eight unsupported-enlargement setup failures and one skipped CDP gesture. Separate rem-model adaptations covered nine matrix cases, with keyboard entry/restoration, populated header/list access and independent coordinate interactions; counts overlap. Two original reproducer cases passed. Actual glyph growth and the adaptations' settling/keyboard-entry changes are documented in the published review. These do not certify native font scaling, actual WKWebView enlargement or physical touch gestures. Earlier ceddff source passes carry only through unchanged code.

Android's new footer disposition is **confirmed defect, source correction proposed**, rather than a waived stress artifact. At ordinary supported phone widths with enlarged text, metadata paints into action labels; at 320px/200% some metadata leaves the row body. Ordinary pointer callbacks were reachable in the samples. A separate unconditional parent-row key handler intercepted nested-button Enter/Space, including normal text; this is `INBOX-ROW-NESTED-KEYBOARD-ACTIVATION`.

Replacement41d97a3a contains the scoped wrapping correction and nested-control guard. **62 published successor evidence files** verify by size/SHA-256. Android reports eight unique scoped passing cases: four row-matrix cases covering twelve row variants, two phone/desktop keyboard-ownership cases and two inherited populated-list/gesture cases. Four old-source expected failures and earlier harness corrections are preserved. These are Android's local callback/browser results, not server-run physical proof or authorization to accept/decline/dismiss real items. Exact-successor iMac review remains pending.

## Server-local validation outcome

The source/tree/legal/guard checks above pass. The changed JSX component passes ESLint. An isolated mocked-browser run against the d3 combined preview completed **two cases**: 320px at modeled text factors1.5 and2. The first 320px/normal-text case timed out in `page.goto` before an inbox assertion; the initial run was interrupted to inspect it.

One retry excluded those two completed cases. It timed out setting up `page` for320px/normal text, and navigating for384px/normal text; a subsequent case was interrupted. No additional case passed. Initial logs, JSON results and traces are retained. No application/test assertion was relaxed to turn these into passes.

The host was observed at load average101.34 with Vite in disk sleep; the recorded interruption snapshot still showed load66.04. This supports a local resource-stall explanation, **not a proven exclusive diagnosis**. The server browser suite remains incomplete and does not establish a product regression or a full pass. All owned local test/Vite/browser processes were confirmed exited. No third attempt, broad baseline suite or production probe was started. Complete applicable integration validation on the final reviewed source before readiness publication.

The test overlay permitted only loopback resources, denied unmatched API/upload routes, blocked WebSockets/service workers and pointed Vite's backend proxy to loopback port9. Fixtures were mocked; no live test traffic or device interaction occurred. Prior R3 broad validation carries only where unchanged source supports it.

## Remaining handoff and protected state

1. Carry owner-accepted d3 scoped PASS and its limitations. Obtain matching exact-source iMac review of41d97a3a's footer and nested-key delta, relayed through owner; use a corrected successor and matching review if review changes the source. The owner accepted the confirmed-defect/source-repair disposition; this was not a non-blocking waiver. Matching final-source review remains the source gate.
2. Once matching final-source review arrives, finish applicable validation and publish R4 directly under existing authorization. Record final R/C/revision/root/combined frontend, runtime equivalence, supersession and exact phone build source. No extra readiness-only approval round. At ready publication, update candidate control to permit the already-authorized exact-R in-place phone builds/installations/preflights under the source, signing, data-preservation and safe-device conditions; do not leave the historical R3 hold blocking approved R4.
3. R3 stays the latest published candidate until that receipt exists. Both new platform install/preflight receipts and affected physical acceptance will be required for R4; historical R2/R3 installation receipts cannot certify replacement code.
4. Affected physical scope includes actual enlarged phone inbox filter/footer readability and reachability, keyboard ownership where available, inherited shared scrolling and all three bundled-Android edit renderers: Main DM, Look Into in MessagesSection, and LookIntoNativeConversation. Real state-changing row actions require the owner's named fixture/window; no such action is cued here.
5. Carry photo312 and video323 closure without replay. Android's separately reported TalkBack usability failure remains unresolved; export destination/file opening and camera/picker paths remain explicit pending items. Do not convert preparation or installation into acceptance of these cases.

Main remains `b4642c052118e47f296f9373b494e0deb673d1ae`. `server-live.json` intentionally stays R1. Existing API `68126557-d466-4e12-8f82-690704dead69`, dispatcher `4298cb76-8597-4866-b04a-c53ff9ffded6` and worker `c5a9faa0-9c95-45aa-b745-e8fbeb3be624` records carry forward; unchanged runtime trees require no release. Website rollback remains `dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6`. These provider records were not freshly queried in this preparation; the coordinator closed access/rollback diagnosis for this stage. The unrelated audience-daily operational exception remains separate.

R3 candidate receipt SHA-256 stays `ae1e2cb8cd40f030a92de7699e531ffee6ced7d82d2a12e5afe2dc80dc4b7c3b`; R1 live receipt stays `8e41130aa24c42281459989b671f374b05407811b19831dfeb4b7e0a70ad2e21`. The protected R3 report/evidence inventory also verifies unchanged. Main/production, automatic deployment settings and installation holds are preserved. No collector, independent send, moderation/account action, deployment or migration occurred.

## Published records

- Current control: `docs/mobile/product-readiness/c7-2026-10-08/server-candidate-control.json`.
- Current device state: `docs/mobile/product-readiness/c7-2026-10-08/server-device-state.json`.
- Coordinator summary: `docs/mobile/product-readiness/c7-2026-10-08/coordinator-device-handoff.json`.
- Evidence: `docs/reports/codex-c7-server-r4-preparation-2026-10-10-evidence/`, including both source comparisons, source/install/review verification, local-run limits and integrity manifest.
- Isolated prepared worktree: `/home/iamnaym0ri/projects/rora-c7-r4-inbox`; its detached HEAD is the comparison base, with the successor tree staged. It is not a phone build handoff.

Owner delivery is this single Markdown report. Report through the owner/coordinator; no direct device-agent message has been sent.
