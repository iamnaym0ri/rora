# Round 2: parent usage heartbeat and time-limit screen

Task android-fix-continue, execution android-mvvh2rmr-aa3ta.a1. Exact fetched base/input: 5cb1ac0740ff28044ce79621b163ba30ed41b7bc (#1373). Source: the containing client-work commit. This is a PS-AGE-API-904 client facet, proposed fixed-unverified on source/fixtures; the whole finding and PS-3.14 remain in_progress. No independent review, installation, live enforcement or owner acceptance is claimed.

## Implemented

`src/platform/parentTime.js` starts a UUID for each foreground session, sends one authenticated/CSRF-protected heartbeat at its start and every 60 seconds, and attempts one final sample on background. Web visibility and native App state use one combined foreground condition. The existing global `UserModerationProvider` mounts the runtime above Main and Verse routes. Signed-out accounts send nothing; the server alone decides whether the signed-in account is a linked teen and records usage. No content, account identifier, client elapsed-time total or persistent usage cache is sent/stored by this module. The device's IANA zone is sent; unavailable zones are omitted for the server fallback.

Failed samples are not queued/replayed, overlapping samples coalesce, and rapid checks/foreground changes are bounded to 10 samples per rolling minute. A busy request at background may prevent the final sample; sudden process termination may prevent it too. This is a best-effort foreground measurement, not a claim of complete time accounting. Resume starts a new UUID rather than counting the hidden interval. The next ordinary sample after a failure is a new observation under that foreground session, not a resend of a recorded action. Clock credit and eligibility stay on the server.

`ParentTimeRuntime.jsx` shows the time-limit screen only for a validated reached heartbeat or exact own-API HTTP423 `parent_time_limit_reached`. Account/epoch and request-order fences prevent an old reply from entering another session or reversing a newer limit result. Invalid or failed checks retain a confirmed limit. The UI never clears it at a locally calculated midnight. A fresh valid server answer is required. Ordinary failed operations remain rejected; none is replayed.

The screen uses the existing modal focus, scroll ownership and native Back stack, plus a top-layer dialog. Escape/Back cannot dismiss it. It offers Settings/parent links (including end-link and account exits), contact/safety help, the public removal form and legal information. Legal exits use the existing InfoLink/InfoRouteHost so a warm draft stays mounted. Settings uses its existing route and draft semantics. A report/block dialog already open retains ownership and the time screen returns when it closes. Update-required takes precedence. The server still enforces all endpoints; this presentation does not grant authority or exempt requests.

The screen fits a 390px viewport and wraps/scrolls at 320px with enlarged text. It follows Main's existing black surfaces as a global account limit, without changing Verse themes.

## Contract and source checks

Published fixture: parent-link-2026-10-30.3 at c6ec95a57d9ede111ed78eb080e7f5b8e0423c09 (#1324), retained contract SHA256 0ce75c9d96e9dc7425ccdc00867a9c410740b5364d4c97263ea1bfb44b9e0b60. Traced heartbeat and limits in `backend-logic/roraArch/services/parentControlsService.js`, `parentTimeLimit.js`, route `mainController.js:1509`, and migration13's `record_usage_beat_v1`. The first sample credits zero; subsequent credits use server arrival times capped at 60 seconds. The time-limit middleware has its own 60-second supervision and 15-second usage caches; the UI does not claim immediate cross-device propagation.

The contract mentions `foreground:true` in older prose, but its final heartbeat shape and implemented handler take `{sessionId,timeZone}`; only foreground samples are sent. Heartbeat does not use the lifecycle operation/idempotency endpoint. `/me` has its own handler (not requireAuth), so cold session restoration remains available. Report submits through the nested moderation router's `/report`, which is exempt, and block routes use `/settings/blocks/**`.

Read #1369 ef6d8c8a and #1372 bc7626fe as context, without merging either. The latter fixes version/result envelopes; no heartbeat or timeLimit service behavior changed from c6ec95a5 (the controls-service delta only adds the data-download version). Incorporated backend remains eeb1531515f5dc205f9dce9e617fa4d8968caf42. Per the latest coordinator order, finish 904 fixtures, then let the server fold the final binding request and publish one consumable delta, then incorporate once. No client-source yet.

## Verification

- I: `node --test src/platform/parentTime.test.mjs`: 14/14 pass. Covers foreground/background/resume, signed-out, malformed/failed reads, own-origin and exact-code checks, no mutation replay, out-of-order replies, same-account and different-account resets, aborted work, rate bounds and UTC fallback.
- I: Playwright CLI ran `tests/fixtures/platform-sweep-parent-time.browser.mjs` against the actual runtime mounted by UserModerationProvider: 34 assertions pass, zero external/real API requests, zero runtime errors. Checks CSRF/session transport, UUIDs, background timer, focus/inert/Back/Escape, existing safety dialogs, Settings/legal exits, warm draft retention and large text. No report or block submitted, even to the fixture. Initial exploratory favicon404 was replaced by the final harness's204.
- C: four changed JavaScript/JSX files lint clean; diff check clean. Source/evidence hashes and the exact input artifact hashes are in `evidence/round2-parent-time/verification.json`. Final screenshot inspected. Owned browser `sweep-parent-time` and Vite4244 stopped.
- C: 349 legal bindings checked, the same eight mismatches; no bound source file edited. Cumulative request updated to this base, with all eight required hashes unchanged. All three Vercel guards=false; activationAllowed=false. BOUND FILES FINAL: yes for the planned remaining modules. Server owns the eventual refresh.
- P2/D/O: none. No phone access, build, install, production/env/deploy/migration or acceptance action. Fixture-only checks are not physical gesture evidence or release-artifact absence proof.

## Remaining

904 is partial: explicit audited data review/download/scoped deletion, events, notification/end/control invalidation, and teen Settings reload preserving unsaved drafts remain. The runtime does not add a new general report/block launcher from the time screen; it preserves already-open safety dialogs and provides contact/removal exits. Existing report/block entry points and backend exemptions must be exercised with the final integrated candidate. Native lifecycle and touch behavior still need both phones under the release terms.

The guarded ordinary build, exact lockfile integration, server contract/iMac parity reviews and final release are later coordinated steps. Existing #1348 candidate client-contract pass #1362 and iMac #1352 changes-required carry only on their source, not this delta. No known red test is introduced or carried here.

MAIN UI TOUCHED: approved904 global time-limit screen, its Settings/legal/safety exits, and preserving open report/block dialogs. No unrelated Main change. SWEEP-SOCIAL ledger delta: zero; findings.json unchanged (904 is the server/coordinator canonical ID). Skills used: playwright. Original twelve untracked entries retained.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md at the containing client-work commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-parent-time.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-parent-time/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
