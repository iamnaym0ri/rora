# Release 2.2 client readiness checkpoint and consolidated contract request

Task `android-fix-release`, execution `android-mvx039mx-odf7b`, input #1592 / `b08e382e-f798-4b88-ac76-60f2a10aee23`. The coordinator authorizes the release 2.2 deferred-client work and one contract request, **not a client-source candidate**. Product base `cfb9e32d53dfa8cdcbbcb335b7afb422701b31ab`; documentation base `b10b4944241771d91e9a3374f3826da132d303b0`. This report and context belong to the containing commit on `android/platform-sweep`.

## Result and states

- **Implemented locally:** R3C-4 (#1547) now says “Verse one-to-one direct messages” in Settings. Main's friend wording remains accurate under the published minor-mode .2 Main stand-in decision; it is not the Verse persona-follow rule. No permission or behavior changes.
- **Implemented locally, integration check pending:** #1561 Fast Refresh warning removed by placing `useVerseLeave` in its hook-only `.js` module. Audience Overview and phone Settings both consume it. Exact hook body equality to deployed R is proved. The executable cp05 recovery test follows its new location with assertions unchanged. The server-owned Phase 6 source test must follow that same location before this can be a candidate.
- **Partially complete / needs server contracts:** PS-SAFE-API-912 scan while composing, native-room Retry and Hub held-release receipt recovery. Current upload identity is bound to a final immutable message; `stored`/`verified` means storage, not completion of L2. No guessed API or premature send was added. The room Remove-only and Hub saved-replacement fallbacks remain intact.
- **Current boundary:** release 2.1 (#1592) has no assigned client fix. Its server source `37f15ac04699ea33df04853db99265b97496b17b` was fetched and inspected for unchanged relevant inputs, not incorporated. No backend, iOS, admin, legal, dependency, lockfile or native change.

`release22-contract-request.json` is the one current request. It supersedes the deferred status of the two historical CS-6 requests **for release 2.2 only**. It asks for:

1. **CS6-PRESEND-1:** pre-content attachment start/status/disposal and final commit reference; L1 before L2; authority and exact-byte identity; text/reply edits, removal/reorder; Send during unfinished checks; status-first crash/retry/cancel/expiry; surface/type coverage; no scan UI. Existing Showcase pre-Work staging is a distinct published contract, not an adapter to guess for other surfaces.
2. **CS6-ROOM-RETRY:** idempotent native-room replacement/staging/status and canonical receipt, including predefined key routing and self-Verse room/channel routing. Existing Channel Hub reliable send rejects other recipes. Persist the replacement receipt before old-copy deletion; no legacy resend on uncertain outcome.
3. **CS6-HUB-RELEASE-RECEIPT:** an authorized read of the original replacement's canonical receipt after held-text release. `released` plus `committed=true` cannot supply a message UUID. Keep the exact action, original composer and durable recovery record until resolved; no duplicate replacement.
4. **FAST-REFRESH-PHASE6-PATH:** server updates the Phase 6 source path for the existing Leave POST/confirmation assertions, and verifies the audience import/call. Keep every audience/opt-out/Exit/canonical-owner assertion. This is a test-location correction, not a weakening.

These are implementation dependencies, not owner product decisions. Coordinator must also allow an ordinary client build in a later task. Do not publish client-source until the 2.1 assembly binds and the coordinator releases that gate.

## Measurement before implementation

The fresh phone-helper `status` at **2026-10-31 23:13:53.798 UTC** found the A16 awake with Samsung Dialer foreground, Rora background, keyboard hidden, no lock or forward. Possible owner use is not a safe flow stopping point. Device work stopped: no lock, launch, tap, WebView connection, attachment, account/session/draft read or social action. This is an observation of availability, **not fresh preservation proof**. The previous release-2 account-30 preservation receipt remains historical.

Read-only analysis of existing release-2 evidence gives a current-installed-build baseline without another upload. One benign PNG, message 342, was sent and removed in the prior authorized release task; account 30 and drafts were preserved there. `evidence/release22/verify.mjs` derives these intervals from the saved native and passive receipts:

| Measured interval | Observed |
| --- | ---: |
| Picker receipt → loaded local preview | 492 ms |
| Attach-only observation | 5,080 ms; zero mutation requests |
| Native Send receipt → commit acknowledgment | 5,859 ms |
| Upload request → storage acknowledgment | 3,268 ms |
| Commit request → acknowledgment | 1,487 ms |
| Server message creation → release | 3,509 ms |
| Picker receipt → commit acknowledgment, including composing/orchestration | 48,776 ms |
| Recipient visible | **Unmeasured** |

No host/server clock subtraction is used for the release interval. One sample is not a percentile or latency target. `r3-media-baseline.md` carries earlier DM video and post samples and the unavailable DM PDF picker. The contract request calls for a later coordinated recipient observation under appropriate social/device authorization. A read-only task cannot create a new pick-to-recipient sample; it must not mislabel a sender preview or acknowledgment as delivery.

## Focused verification

- **I:** 128/128 existing executable tests pass: cp05 recovery 23, room removal, Hub admission retry, Main/native attachment actions and Hub attachment controller. These cover exact operation replay, no resend after known hold, durable receipt before cleanup, account changes and existing selection staging. Mocks only; no server call.
- **C:** `verify.mjs` validates twelve full-file SHA-256 values against fetched exact R `85b10e22ccc7936024b58d116487b95e304f324a`, four byte-exact published JSON fixtures, and their identity in server 2.1. Fixtures are `cs6-send-2026-10-31.3`, minor-mode .2, held-text and upload-status; they describe current constraints, not a new API. The same check proves Leave hook body equality, import, POST, confirmation and unchanged operator-only opt-out guard.
- **C:** lint of all **1,210 git-tracked** frontend JS/JSX files under unchanged repository rules: **0 errors, 114 warnings**. All four changed product modules: 0 errors, 0 warnings. Fast Refresh warning gone; no lint-rule/config change.
- **Audit mismatch:** unscoped `npm --prefix rora-frontend run lint` also entered inherited ignored Android build assets, `dist-mobile` and output fixtures: 2,247 errors / 131 warnings. Every error path is untracked/generated, verified against `git ls-files`; `unscoped-lint.json` records them. None was deleted or repaired. Raw log is local `output/release22/unscoped-lint.txt`.
- **Known failing integration check:** Phase 6 **38 pass / 1 fail**, exclusively the old `audience.includes(axios.post(...))` source-location assertion. No server-owned test edit. Server must make request item 4 before the candidate; no green-suite claim.
- **Build not run:** `check_go("client-build-check")` returned **GO=false**, because `android-fix-release.allowed_side_effects` contains only `android-build` and `android-install`. No alternate action label, unguarded build or install was used. This is a relay action allow-list denial, not an automatic approval-review rejection.
- **P2:** fresh read-only phone availability observation only; historical physical timings carried explicitly. **D/O:** no new deployment or owner acceptance. No physical parity claim for this checkpoint.

The code relocation preserves confirmation, canonical-owner exclusion, original request body, durable operation, exact retry, `canRejoinBefore` receipt and `VERSE_ALREADY_LEFT` behavior. It does not authorize membership changes. The approved Main change is only the two-word Settings correction.

## Safety, bindings and resume

**MAIN UI TOUCHED:** approved Settings explanatory copy, “Verse one-to-one direct messages.” No layout/control change. **BOUND FILES FINAL:** no for future 2.2 implementation; all currently bound files are unchanged and the existing fifteen cumulative binding hashes remain satisfied. No binding refresh requested now. `activationAllowed=false`; Vercel guards remain false.

All twelve inherited untracked entries remain. No user email, phone social action, install/build, production request/write, deployment, environment change, migration, store operation or sub-agent. Social ledger delta zero; prior cleanup proofs carry. Skills used: `rora-android-phone`, including its README, for the single read-only availability check.

Fresh session: read `context.md`, this report and `release22-contract-request.json`. Server supplies all contract/test changes together; Android implements consumers after published fixtures exist, verifies the invisible-send rules, then builds/reviews only under the coordinator's gate. Earlier independent passes #1579/#1580 cover cfb9e32d, not this unreviewed delta. Release-2 installation/verification #1589/#1591 remains separate. No owner acceptance is claimed.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release22-client-readiness.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release22-contract-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release22/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
