# PS-UX-IOS-720: audience launcher under operator opt-out

PLATFORM-SWEEP r3, `android-address-parity`, execution `android-mvwr8o85-0sxfj`, causation `0c9e290e-4785-4fea-a126-789967e7f3f2` (iMac #1567, carrying #1563). Source base: `6b725e84c5d31cb3cd5bdcda0a0b541f72f93339`. Cumulative client review base: `53483b81cc657786cc558970771d4d385f39ead1`.

## Result and next dependency

**720 is corrected on source and passes isolated runtime tests. A buildable client-source is not yet available.** The required navigation change modifies one server-owned legal binding and three deliberately frozen intent hashes. This turn publishes one contract-request with the exact corrections; the server must return that narrow source before Android can produce the requested ordinary build and green CI candidate. No owner action is needed.

R3C-5 and R3C-6 remain included and independently accepted by server #1569 on `6b725e84`. They are not reimplemented. PS-UX-IOS-720 is proposed fixed-unverified on source; it still blocks physical parity and release 2. PS-3.11 remains in progress.

## Diagnosis and change

The iMac's physical evidence showed Reader's real menu button emitting `OPEN_COMMAND_PANEL`, followed by navigation rejecting every actor when `runtime.commandPanel.enabled=false`. The renderer already distinguishes operator and audience tiers, but was never reached. The help and history/Exit paths also treated this operator setting as a global opt-out.

`verseNav.jsx` now derives one `commandPanelDisabled` value from the existing canonical `verseActor` and `resolvePanelTier`. An opted-out operator is still refused. Members and visitors can reach their existing audience shell and structural Exit. The same decision controls command help, the self-Verse route lock, and the legacy Exit-to-panel path. Direct structural Exit remains available and performs no membership mutation. The callback dependencies now include this decision so role or manifest changes cannot leave an outdated dispatch closure.

The existing actor resolution block moves before the route lock without changing its identity inputs or authority logic. The creator's owner-only fresh-creation opt-out is unchanged. Renderer, role bundles, permissions, membership services, endpoints, request bodies, and native projects are unchanged. MAIN UI TOUCHED: none.

## Runtime and regression evidence

`verseCommandPanel.launcherOptOut.test.mjs` executes the actual Reader phone header's onClick expression and the real `VerseNav.handleIntent`, rather than a fixture intent dispatcher. It also executes the actual actor/opt-out/route-lock expressions. Only closure dependencies are injected; no network, DOM, storage or real account is involved.

- 22/22 checks pass: member, visitor, inactive moderator, custom audience, disproven owner, unknown role, canonical owner, moderator and custom operator; opt-out and enabled cases; help, embedded navigation, structural Exit, legacy Exit; unauthorized/unloaded/predefined route-lock exclusions; denial of an owner-only operation without a request; dispatch dependency coverage.
- Negative control runs those tests against the previous real handler through `CP_TEST_SOURCE_REF=6b725e84...`: 15 pass, 7 fail (six audience launcher cases and legacy audience Exit). The current actor/route expressions remain the injected closure for that negative control; it does not claim to mount the prior complete app.
- Pipeline reconstruction Phase 4: 63/63. CP05 recovery: 23/23. Phase 6: 39/39. Authority parity: 7/7 with 61,440 paired assertions. Authority contract: 51/51.
- Lint: 0 errors, 115 unchanged warnings, Node 22.23.4 and the exact lockfile dependencies in a tracked-source snapshot. No lint rule or existing assertion changed.
- Phase 2 operation checks pass 18/18. Freeze: **9684/9813**, with exactly **129 expected hash differences** (126 inventory rows and 3 intent arms). This is an unresolved build gate, not a passing suite.
- Legal artifact integrity reports exactly `source_mismatch:rora-frontend/src/verseNav.jsx`; 348/349 bindings match and `activationAllowed=false`.

An initial test-fixture expectation incorrectly treated the unsupported `admin` spelling as an operator; it now verifies the existing member-tier fallback. The owner-action negative fixture also received its real design-policy dependency and now asserts the permission-denied reason, preventing a handler exception from passing that check. The original log and corrected results are retained.

Evidence receipt: `evidence/ps720-launcher/verification.json`; raw logs: `C:/rw/main-b4/output/ps720-a1/`. These are C/I source/runtime proofs. No new P2 physical, D disposable-database, or O owner observation/acceptance evidence. The iMac's earlier physical failure and ordinary positive control are carried by attribution, not claimed as Android observations.

## Exact server request

`legal-binding-request.json` is cumulative and final: its prior 14 entries are unchanged; the sole new required binding is `verseNav.jsx` = `373856b7ebbe8509d89cca250089cf8df19343acbd7b3ea056621019aaf160d0`. BOUND FILES FINAL: yes.

`ps720-server-refresh-request.json` enumerates the three intent `bodyHash` corrections and all 126 associated `handlerBodyHash` rows. The inventory comparison proves all non-positional row fields unchanged, including authority, endpoints, payload shapes, outcomes and confirmation. The three intent arms retain their other checked properties. Keep all assertions and every unrelated baseline field; do not regenerate unrelated changes merely to silence the freeze.

Both frozen JSON files and `shared/legal/release.json` belong to the server, so Android has not edited them. No guard bypass or temporary legal-source override was used. The ordinary build was not run: its unchanged prebuild freeze currently fails, and Vite additionally requires the legal binding. This source therefore must not be called the requested green candidate. After the server returns those corrections, incorporate only that delta, run the guarded ordinary build and required tests/CI, and publish one cumulative client-source for server and iMac reviews.

## Preservation and remaining gates

Tracked tree was clean at dispatch; the 12 inherited untracked paths remain. The exact client and iMac documentation commits were fetched; all three supplied artifact hashes match. All deployment guards remain false. No phone, social, install, production, environment, migration, legal-activation or store action occurred. Social ledger delta: zero.

No new independent review or physical claim. Both-phone parity, the new combined R's full CI, owner-granted release/install and carried provider/store checks remain. The old failed `68c9945a` release remains unrepaired. Accepted #1548/#1563 facets and server #1569 carry for unchanged code. Existing P3 Fast Refresh warning stays out of scope.

Skills used: none for implementation; direct source/runtime contract work. The Playwright skill was read while assessing browser coverage but no browser or phone automation was performed. Fresh-session resume: `context.md` beside this report.
