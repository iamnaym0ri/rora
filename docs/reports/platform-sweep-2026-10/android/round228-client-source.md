# Round 2.2.8 — Pexels post actions, final client candidate

Task `android-incorporate-server`, execution `android-mw8k0k4x-dr9wg`, causation `da5f97e3-5b89-4454-abd0-6a070cbe2f79` (#2315). Candidate `2537407b8d0573a6d02376ddb93d2c96f0bdfb76` is pushed but WITHHELD: GitHub prevented all ten required jobs from starting because of account billing/spending limits. This later docs checkpoint records PS-OPS-CI-500; no client-source published.

## Source and behavior

Fetched server `1d87fca820350e6139d3f0ea96f25d1ffcab1e48` and incorporated it once at `ef83b7cad45c6f2c4220c6bd21aa9478545f00d6`. It includes the backend corrections independently accepted on e76f4696 in iMac#2316, contract `pexels-as-posts-2026-11-09.2`, and the final client fold. Compared the fold exactly with #2310: four requested client hashes and only `/arms/102/bodyHash`, retaining every other manifest/freeze value and `activationAllowed=false`. All357 source bindings now pass. Server-owned paths equal the published server source; no backend, migration, contract, legal or iOS edits authored here.

Frontend product bytes remain exactly `b18d4d5e005403c67dade7a522470d5b98f129bf`. That candidate carries:

- **PS-FUNC-WEB-497:** owner-supplied staged-post recovery patch, applied once at b4989150b. Old confirmed-unconsumed stages can be explicitly recovered; in-flight, unknown and consumed outcomes remain fenced, with drafts retained. Original patch provenance and limits are in `round228-client-checkpoint.md`.
- **PS-FUNC-WEB-498:** canonical numeric Pexels posts in Aesthetic phone feed and focus support like/unlike, comments, board save/unsave and standard post reporting. Legacy seed links resolve through the existing focus read before actions; the normal numeric feed does not materialize again. Carried likedByMe/counts remain authoritative; numeric exclusions; no one-way seed-like consumer. Feed controls open only whitelisted comments/save/actions sheets. Verse author persona takes precedence over the Main profile identity.
- Curation retains `Curated by Rora`, Pexels credit, source page, creator and license links. Numeric identity wins over obsolete seed flags; source URLs are never guessed or rewritten. Ordinary reporting and Main UI remain unchanged.
- **PS-FUNC-WEB-499:** the final binding/freeze dependency is verified closed at source/build. Ordinary guards pass without exceptions or bypasses.

The client does not presume this server contract is deployed. Independent client review, combined release, owner-granted deployment/install and owner observations remain separate.

## Verification

| Evidence class | Result |
| --- | --- |
| SOURCE, exact merge and fold | `evidence/round228-final/incorporation.json`: requested hashes and one frozen field match; client unchanged; backend/shared/admin/worker equal server input;357/357 bindings; activation false; Vercel deploy guard false |
| SOURCE, exact dependencies | Both backend/frontend locks byte-identical to R1813399e; reused its npm-ci dependencies, checked all installed lock versions (301 backend,287 frontend) and all direct dependencies |
| SOURCE/FIXTURE, full client tests | Carried unchanged b18 result:263 files,2817 pass,four existing skips,zero failures |
| SOURCE/FIXTURE, focused delta |12 Pexels tests and six imported497 tests pass after incorporation; previous eight .2 compatibility checks carry |
| CHROMIUM/FIXTURE | Five actual consumer scenarios pass on combined source: feed, legacy feed, focus, legacy focus, unavailable. Success/refusal, attribution, comments, boards, reports and navigation covered; zero external/API requests or page errors |
| SOURCE, lint | Carried unchanged tracked-tree result:2181 files,zero errors,349 warnings; hosted clean-checkout lint must also pass |
| LOCAL BUILD, ordinary mobile | `check_go(android-build)` allowed; isolation,18/18 operations,9813/9813 freeze and legal guard pass; private-data guard69 text assets,zero findings |
| LOCAL BUILD, Android | Fresh second `check_go(android-build)` allowed; Capacitor copy and `assembleDebug` pass,277 tasks (11 executed,266 up-to-date); existing development signing |
| ARTIFACT |154 web assets match fresh dist-mobile,zero missing/changed/forbidden assets or inspection issues; native16KB alignment checks pass; fixture/preview markers absent |

APK: `C:/rw/main-b4/output/round228-final/rora-228-ef83b7ca-debug.apk`,25,116,760 bytes, SHA-256 **8a93984241afe4d49236b8b494ebd8863cca93d4fca6104b4785f04e73c2cdb7**. Build identity: `com.rorasocial.app`,version1.0.0/build2,debug; approved Android site/API/link origins. Built at product merge ef83b7ca; the final candidate adds only Android evidence/documentation. This is neither an installed artifact nor a release-signed Play AAB.

Four ignored preview assets were temporarily moved within the verified workspace cache, then restored byte-for-byte in a finally block. They are absent from the APK. The task-owned fixture server on port5288 was stopped. Full local build logs/screenshots remain under `C:/rw/main-b4/output/round228-final/`; concise results and reproducible scripts are committed under `evidence/round228-final/`.

## Exact-head gate and remaining limits

**PS-OPS-CI-500 — owner action.** Restore GitHub Actions availability in Billing & plans, then authorize reruns of the existing exact-head runs. GitHub does not distinguish failed payments from the spending limit in its annotation; the precise account fact is UNKNOWN (owner supplies). No billing change, workflow/guard change, automatic rerun or new non-skip-ci push. Local passes cannot replace hosted results.

- Baseline: https://github.com/iamnaym0ri/rora/actions/runs/42544518585
- Secret Scan: https://github.com/iamnaym0ri/rora/actions/runs/42544518536
- Backend Suites: https://github.com/iamnaym0ri/rora/actions/runs/42544518495

The actual readCi/evaluateCi verdict is false. All10 required jobs have zero steps and runnerId0; every annotation reports the same account-payments/spending-limit start failure. No code failure or successful hosted execution can be inferred; no execution logs exist. The receipt was generated after candidate2537407b and is archived in this later docs checkpoint, not in253.

The final containing candidate is pushed WITHOUT `[skip ci]` to the existing `android/platform-sweep-226-r` CI ref, a fast-forward from5a061584. The managed local branch remains `android/platform-sweep-226`. One CI ref avoids duplicate hosted runs for the same head. Deployment guards and workflows are unchanged. The server-only CI disposition does not cover this candidate: all ten required jobs and the real `infra/release/ciGate.mjs` evaluation must pass before publishing client-source.

The existing read-only `evidence/release227-client/final-ci-reader.mjs` records the post-push verdict at `evidence/round228-final/ci-exact-head.json`, archived alongside the annotations in this later checkpoint. Handoff evidence supplies the exact verdict and hosted run URLs. Do not publish client-source while any required job is unfinished or red.

497/498 remain fixed-unverified for independent review/release/owner observation;499 is verified for its source/build dependency only.500 is open pending owner action. PS-3.11/PS-3.26 remain in_progress; PS-4.03 is unchanged. Server migrations48/49/50, including the sensitive historical-like decision, remain with the owner-granted release. No migration applied here. Prior phone findings are not re-certified. Historical browser debt482/483,495 and PS-FEAT-CALL-PUSH remain as previously recorded; these targeted checks do not turn that historical full sweep green. Store/provider facts and legal activation prerequisites remain open; no owner acceptance claimed.

MAIN UI TOUCHED: none in this round. BOUND FILES FINAL: yes; cumulative request fulfilled. Skills used: Playwright for isolated Chromium checks; gh-fix-ci for read-only diagnosis. gh is unavailable; the GitHub connector confirmed no steps/logs, then the existing read credential fetched annotations unavailable through that connector. The stop is GitHub's owner-controlled account gate, not a skill approval flow. No phone/ADB access, install, real media capture, social action, production write/deploy/environment change or user email. Forty inherited untracked status rows preserved; no reset/clean or other checkout changes. A16/account30 and iPhone/account28 remain under the prior owner497 installed-state receipt; no fresh device observation claimed.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round228-client-source.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round228-final/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round228-final/ci-exact-head.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
