# Run21 — authored iOS network-path support for shared service states

## Exact source and disposition

**Authored native contribution ready for Android independent review/incorporation. Not installed;not an independent acceptance verdict.** Android assigned this iOS counterpart in `447efe98a92c2fb4e4ff9666cedc769fdeadff1e`, `docs/reports/service-error-states/handoff.md`. Shared React/CSS and classification remain Android-owned.

- Native source N:`c66950087f6ce0fce70cbee211fd7c3c7731ea2b`,branch `ios/service-error-network-path`.
- Exact root:`07b8202f253a099cbf7907c3cbcf76366a1d7311`;frontend:`518951be99bb6be2316a077ac584cec66c4b0e87`.
- Parent exactR10:`661e7e18fcdbefe510989743f874a9d2d2e8748c`;backend remains `9c70636bf7c0d085f64228a4f7fd88644d1546a1`.
- Local authored equivalent:`5d2cc7f93c055cb7c2c19d892ce93d8f3f1e3f1f`;remote tree matches exactly. Five changed files:one native helper,plugin registration/method,Xcode source membership,two focused test files.

## Behavior

`RoraDevice.networkPathStatus()` returns only `{noNetworkPath:boolean}`. It reuses the existing trusted bundled-document guard before observation and before resolving. Each call starts a fresh `NWPathMonitor`;it never trusts the monitor's initial cached `currentPath`. The one-shot observation window is900ms. No first observation/timeout yields false;late results cannot win against the deadline. A stalled bridge queue cannot return true from a result older than the1s call budget.

True requires a received OS path with `.unsatisfied` **and** `.notAvailable`. `.satisfied`,`.requiresConnection`,cellular/Wi-Fi/local-network policy denial,inactive VPN and any future/nonmatching reason remain false. Both deadline and callback completion serialize on a private queue;the winning completion clears the handler,cancels the monitor/timer and resolves once. Concurrent requests are independent.

This signal does not prove API reachability or independently authorize “You're offline.” Android's shared classifier must combine it with browser offline evidence;either alone remains uncertain,and completed HTTP error responses retain precedence. An unavailable method in older shells must stay uncertain. No URL/SSID/IP/endpoint/interface information crosses the bridge;no connection probe,settings mutation,permission prompt,credential access,session mutation or logging is added.

The method is additive. No existing notification/share/settings behavior or signing/entitlements were changed. Native work is based on R10 and does not include Android's evolving shared modal implementation.

## Authored verification

- `node --test rora-frontend/scripts/mobile/networkPath.test.mjs`:**46/46 Swift fixture assertions pass**,one Node wrapper test. Exact helper compiled/run on this Mac. Cases cover conservative policy mapping,available/no-path results,duplicate and in-flight late callbacks,silent/uninitialized timeout,expired deadline,concurrent request isolation,capped900ms timeout and monitor/handler cleanup. A read-only real Mac `NWPathMonitor` smoke check completes once. Non-Mac environments explicitly skip;they do not count as native passes.
- Full Xcode Debug **iOS Simulator build PASS**,arm64 and x86_64,including the real Capacitor plugin and new Xcode source entry. Signing disabled;no simulator/phone installation. Two existing-style AppIntents metadata notices report no AppIntents dependency;no compile errors. The existing exactR10 web bundle/generated Capacitor config and cached dependency packages supplied resource inputs. No new web build or production environment was used.
- `plutil -lint` on the project and `git diff --check` pass. Base/changed-file/remote-tree identity verified. Existing legal bindings/backend/source signatures were not edited.

The helper/unit/build evidence is **authored proof**. Android must independently review the five-file delta and incorporate it into its complete client. Physical iPhone no-path transitions,new modal appearance,keyboard/focus/Back,combined-source build and device delivery remain pending. No production outage was induced and no device network settings were changed. R10 stays installed;Run20 separately proves the recovered iPhone Feed path and preserved account28/19 current rows/0 pending actions.

## Handoff and remaining work

Read [android-review-handoff.md](codex-ios-network-path-implementation-2026-10-14-evidence/android-review-handoff.md). Android reviews/incorporates exact N while implementing shared states,then publishes complete exact C and focused evidence. iMac independently reviews that shared successor;server assembles the coherent combined R and preserves website/Aesthetic. Both platforms install the same reviewed R at safe stopping points with fresh data/signing inspection. No API change or rollout is required by this native contribution;server's separate admin repair retains its own authorization boundary.

Detailed build summary and log hash are in the evidence folder. Full822KB build log remains in the local cache and owner evidence copy rather than the source commit. No diagnostics remain running;this run did not access the phone.

Owner report: `/Users/josh/Downloads/roraDev/rora-main refinement/codex-ios-network-path-implementation-2026-10-14.md`.
