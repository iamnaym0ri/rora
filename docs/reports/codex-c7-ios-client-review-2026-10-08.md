# iOS session update 002 — Android C review passed, awaiting R

Recorded: 2026-10-09T00:10:38.993672+00:00. Batch `RORA-C7-20261008`.

**Result: C7_CLIENT_REVIEW_PASS_AWAITING_R.** No concrete candidate blocker found. T2 remains installed;
no interim C build/install, production mutation, account change or live message test was performed.

## Source and receipt verification

- Android client C: `f489267a4a880f18618bd6e473f41e50339fa352`.
- Frontend tree: `14320df2d48c44f0146a0b50c8f455eda3e13c1e` — matches the coordinator and current revision1 receipt.
- Android receipt/report head: `8ecf8ffd54064883f20f510f358a992a05bf997a`; distinguish this docs head from C.
- Receipt: `origin/android/phase8b-device-testing:docs/mobile/product-readiness/c7-2026-10-08/android-client-ready.json`.
- Reviewed in isolated detached worktree `/Users/josh/Projects/rora-ios-c7-review` at exact C.
- All four included-fix ancestors verified, including mapped iOS cherry-picks; all three Vercel deployment guards remain false.
- No iOS-native source change from T2; only local dependency symlinks were added to the isolated worktree and were not staged or published.

## Combined recovery review

The attached re-pick input is still hidden in the document until change/cancel, then removed. Recovery reads each
journal row live and skips a missing row or changed state/attempt count before deciding to adopt it. These preserve
F-I1/F-I2, including fast completion before the recovery effect runs.

Android's `preparingScopesRef` claims the submission scope before asynchronous prepare writes its journal row,
retains ownership until enqueue, and drops it on preparation failure. The same preparation ownership protects
explicit retries of kept refusals. Recovery skips preparing, queued, failed and already-kept operations. This
preserves F-MW1 without removing the live-row guard. Same-operation settlement remains unchanged; different media
bytes remain refused. No shared source was edited.

Cold offline startup now listens for online events while the existing account gate is OFFLINE, using the same
coalesced retry path as warm offline recovery. The server response still controls active, banned and anonymous
outcomes; reconnect does not invent an authenticated session. Non-finite history indices use the existing history
length fallback. U1 remains a physical cold-tap test gap, not a patched defect.

## Focused verification on C

| Check | Result |
|---|---|
| Node: attached input, live journal, failed-send persistence, send copies, reconciliation, history Back | Included in 56/56 pass |
| Mac Swift: notification plans, store-race interleavings, bounded reads | All three executed and passed; zero skips |
| WebKit same-file re-pick | Same operation resumes, attached input removed, no stale recovery label |
| WebKit different-file re-pick | Refused; no send |
| WebKit pointer Send online / offline-reconnect | One pending row throughout; one accepted request with journal's operation |
| WebKit cold offline startup | Active/banned/anonymous responses respected; reconnect coalesced; no further probe after authoritative result |
| WebKit total | 7/7 pass (4 recovery/re-pick + 3 startup) |

Commands used existing specs via `playwright.c7.config.ts`, isolated port4187 with server reuse disabled. Browser
traffic was mocked; no live sends. Swift tests compile the candidate's own sources. Prior whole-baseline tests
were not repeated. This proves local combined-client behavior, not physical R acceptance or live F-MW2.

Logs and receipt: `002-client-review-evidence/` beside the owner report. The published repository evidence holds
sanitized receipts; full local logs stay in the owner folder. No screenshot or private message content captured.

## Historical cases now closed

Read the committed server correlation on `server/c7-main-media-closure`,
`docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/a1-a7-correlation.md`.

- **A1 PASS:** cancellation tombstone, zero committed messages and zero operation receipts under the exact old
  operation, within the supported lifecycle. Carry prior caption/journal UI proof; never recreate the operation.
- **iPhone A7 PASS:** messages307/308 each correlate one completed release outbox and inbox event, then one accepted
  APNs delivery after release (2.974s / 2.227s). Prior phone proof supplies first banner / quiet update and warm tap.
  Exact native presentation timestamps and historical unread trajectory were not retained; do not invent them.
- **Android A7 remains inconclusive:** no intended website54→30 accepted send established.

F-MW2 and the exhausted-retry state correction remain server-tested, undeployed. They must be included and
verified in R before the live label recheck. Local/isolated proof is not live acceptance.

## Fixture reconciliation

Server's current A9 runbook supplies more precise constraints: group209 belongs to30, account28 cannot edit its
avatar, and its blank avatar cannot be restored to blank through the current writer. Therefore iPhone must not
use209 for an avatar replacement; choose a coordinator-approved disposable group or narrowly defer. Server-only
accounts50/64 and their Verse candidates are not phone accounts or automatic phone membership. Use only explicitly
selected participant/role fixtures with original assets and a supported restore route. All remaining human inputs
stay consolidated in the scheduled owner sitting.

## Next gate and paused state

At the review phase boundary, fetched once. Server ref is still
`3b67b05ef3e5eb3594b8e59f48c89601d169df59`, with only `server-prepared.json`.
**Missing:** `origin/server/c7-main-media-closure:docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json`.
R and candidate revision are not assigned by that preparation receipt. No install receipt is fabricated.

On current R: verify R/C/revision, included server fixes, guards/legal bindings and runtime trees; build exact R,
create its matching Release archive, install in place with current signing/data, and publish ios-install.json.
Do not wait for Android installation or backend release. A docs-only advance does not require rebuilding;
changed runtime needs fresh verification or documented equivalence. Live sends/account/moderation tests remain
behind C7_LIVE and the named owner cue. No watchers are running.
