# Round 2.2.7: acknowledged-outcome scope and server fold

This checkpoint incorporates server source `cb5ddce5359a86a4f5e101309b1fff44f6465009` once over Android `23c868374241387115caf4ffe4044c42475074ce` and applies the new coordinator scope cap supplied with execution `android-mw7oiwf0-qbgcu`. It is a corrective contract-request checkpoint, not the final client-source.

The island's work now ends at the acknowledged outcome: Posted, or the dismissable error island. Later removal/deletion remains on the existing post surfaces. Author-cache expiry retains its previous behavior. The cap arrived after the lifetime checkpoint and the server's hash fold; it supersedes the implementation claims in `release227-post-lifetime.md` for this release.

## Source changes

The exact inverse of the last commit's frontend delta restores 15 files and removes eight additions. Every restored file is byte-identical to `1c1bafa718ea614e8ae6572ae651c153e238d118`; the earlier round 2.2.7 fixes remain. No reset or clean was used. The 38 inherited unrelated untracked status rows remain untouched.

Removed from this release: acknowledged-post backup retention, subsequent foreground post reads, later-removal island errors/Restore draft, cache-expiry/eviction callbacks and canonical hydration. The accompanying lifetime-only tests and fixtures were removed with that behavior. Their historical report and evidence remain in Git. Residual reconciliation is recorded as **PS-FUNC-WEB-495**, deferred by the coordinator's scope cap, without a claim that it is fixed or owner accepted.

Retained: Aesthetic and Showcase upload progress, navigation-safe posting jobs, Posted at a confirmed create, generic refusal/error and dismissal, draft preservation before acknowledgement, exact-key/status-first retry, canonical stage consumer receipts, reload recovery, explicit editing after a definitive refusal, account/operation race guards and minimal client-error diagnostics. Unknown delivery never allows automatic resend. Existing post projections still replace removed author content with the generic removal view and revoke its cached media. No new collection read or polling is introduced by this checkpoint.

The incoming five server-owned files exactly match the fetched commit, including all eight original legal-binding changes and the one frozen Command Panel helper addition. All three validated artifact SHA-256 values match the dispatch. Android did not author a backend, legal, migration, admin or iOS change.

## Verification

Evidence is source/isolated fixture only; no phone or live behavior is certified.

| Check | Result |
| --- | --- |
| All 261 existing frontend Node test files | 2,799 pass, four existing platform skips, zero failures; five batches |
| Full frontend ESLint | 1,961 files; zero errors, 137 inherited warnings |
| Chromium Aesthetic consumer acknowledgement/reload | 10/10 pass |
| Chromium Aesthetic posting and navigation | 6/6 pass |
| Chromium Aesthetic/Showcase refusal and reload | 6/6 pass |
| Chromium Showcase posting | 5/5 pass, including successful draft retirement and refusal preservation |
| Browser boundaries | 27/27 total, zero external requests and page errors; generated color image, mocked HTTP/capture/RTC |
| Ordinary mobile prebuild | Isolation pass; operations 18/18; freeze 9,813/9,813 |
| Ordinary mobile build with approved profile | Stops at intact legal guard on exactly four scope-cap hashes, before module transformation |
| Legal bindings | 353/357 match; `activationAllowed=false` |
| Incoming source integrity | Three artifact hashes verified; five server-owned files exact; all restored frontend bytes equal the prior checkpoint |

The first build attempt lacked the local mobile profile in this fresh shell. Its log is retained. The second used the existing release226-install/profile.json values in that child process only and reached the four binding mismatches. No production environment was modified, no guard was bypassed and no stale APK was assembled. Each build/fixture-server start had relay check_go permission.

The source-equivalent real Aesthetic payload proof (1/1) and real stage/status/create contract proof (15/15) from the prior checkpoint carry; they were not rerun or called live evidence. Unchanged call, native, permission and owner Verse Logs proofs carry. The isolated Vite process owned by this turn, PID 34556, was stopped after verification.

## Required corrective fold

Only the server owns `shared/legal/release.json`. `legal-binding-request.json` → `round227Posting.mismatches` contains the exact current and required SHA-256 values for:

- `rora-frontend/src/platform/composerStages.js`
- `rora-frontend/src/platform/useComposerStages.js`
- `rora-frontend/src/verses/authoredPosts.js`
- `rora-frontend/src/verses/useAuthoredPosts.js`

All four required values are the exact bytes at `1c1bafa7`. The other four entries from the original eight-entry fold and all other bindings already match. No freeze or contract correction is requested. **BOUND FILES FINAL: yes.** The new scope cap requires this narrow correction to the already incorporated fold; it is not an intermediate refresh for unfinished feature work.

PS-FUNC-WEB-494 is source-fixed and locally verified by the ordinary prebuild; its full artifact/hosted verification remains pending. PS-FUNC-WEB-492, superseding PS-FUNC-APP-119, remains fixed-unverified for the capped source/fixture behavior. PS-3.11 and PS-3.26 remain in progress. PS-FUNC-WEB-495 is backlog only and does not block the capped release.

After the corrected server binding source: incorporate once, complete the guarded mobile bundle and Android assembleDebug, the remaining final browser gate and exact-head hosted checks, then publish one client-source without skip ci. No final client-source, all-green CI, release artifact, independent acceptance or installed verification is claimed here. The corrective checkpoint uses `[skip ci]` to preserve the owner's CI allowance.

MAIN UI TOUCHED: owner-approved posting island scope narrowed to acknowledgement; the later-outcome Restore draft control and later-outcome island events are removed. Other Main surfaces are unchanged. SWEEP-SOCIAL ledger delta: zero. Skills used: Playwright for the existing isolated browser runners. No phone install/test, account mutation, real call/capture, social action, production write, migration apply, deploy or user email.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release227-scope-cap.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release227-client/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
