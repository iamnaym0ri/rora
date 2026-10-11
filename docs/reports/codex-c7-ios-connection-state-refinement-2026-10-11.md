# Update026 — connection-state refinement, 2026-10-11

Implemented at the owner's explicit request during R4 offline testing. This isolated presentation change is prepared for Android/coordinator integration; it is not a new combined candidate and is not installed or deployed.

## Identity
- Branch: ios/c7-connection-state-refinement
- Source: 0a3374b3c5eaea0ca5d3622db1c35a2732f56547
- Frontend tree: c2b3b60873ade3e40520f012174c90c43542f04e
- Parent: reviewed proposal 233e00c47cd90f2b9936176c47b56907a5d6ef57
- Isolated checkout: /Users/josh/Projects/rora-ios-c7-connection-state
- Local source commit and portable patch supplied; no remote publication claimed.

## Fixed in source
AccountStateScreen now shows a large crossed-out Wi-Fi icon, “No internet connection,” connection guidance and Retry when navigator.onLine is false. Recognized server failures show “Rora is temporarily unavailable,” descriptive server guidance and Retry. Rate limiting gets separate wait/retry guidance. Online transport failures remain honestly described as uncertain connectivity rather than falsely asserting a server outage. Online/offline subscriptions update presentation and are cleaned up on unmount.

All backend-unavailable variants expose only Retry: account-switch/sign-out and auxiliary Contact/Terms/Privacy controls are removed from this failure screen. Galaxy background is preserved. Other account states retain their legal/support/sign-out controls. No authentication classification, account/session clearing, recovery storage, service contract or backend changes.

Runtime delta: AccountStateScreen.jsx and mobileExperience.css. Focused new WebKit tests and the old cold-start test's Retry label are the only test changes.

## Verification
- Four new desktop WebKit scenarios PASS: offline, recognized HTTP503, online transport failure, HTTP429. Each verifies copy, single Retry/no links, background/icon, and successful retry into the app without login. Offline case also verifies online-event copy transition.
- Three existing desktop WebKit cases PASS: cold-start transport failure/retry, suspended account/appeal/sign-out, banned account/sign-out.
- 25 account-state/account-gate contract checks PASS.
- Targeted component ESLint PASS; git diff --check PASS.
- Node was absent from default PATH on the first test attempt; reran successfully using the existing Node22 cache. No toolchain change.
- Tests mock APIs; no live test traffic or phone actions during implementation.

## Limitations / handoff
navigator.onLine=false is the dedicated offline signal; true is not proof of internet access. The existing projection carries a code rather than an HTTP status, so only recognized backend_error/account_status_unavailable codes get definite server copy. Unknown/custom response codes keep the cautious fallback. This preserves contracts; it does not fabricate outage certainty.

This is desktop WebKit/source evidence, not physical acceptance of the new screen. Integrate the patch through the shared-client owner, then include it in a verified combined candidate before physical acceptance. Installed iPhone remains exact R4/account28, with preserved signing/data. Warm-session ConnectivityBanner is unchanged; this request addressed the cold-start screen observed on-device.

## Resume physical testing
Update025 export, chooser/photo/file/camera cancellation, and local capture/removal evidence stands. Offline quiescent cold launch preserved both empty account28 drafts, working/durable equality and zero actions. Reconnect and cleanup PASS in completed Update025: at 2026-10-11T06:06:36.708Z online=true with unchanged matching working/durable journal and zero actions; at 06:06:47.992Z GET /me returned200/account28. Owner restored Airplane Mode off/Wi-Fi on and closed Control Centre. Automatic versus owner-assisted retry was not observed; no automatic-retry claim. This documentation correction requires no repeated physical test. No replacement installation, sends, uploads or collectors are authorized by this refinement.
