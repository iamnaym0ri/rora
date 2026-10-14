# Accurate service/connection states — active shared repair

Android owns shared React/CSS and Android native implementation on `android/feed-repair-batch2`, worktree `C:\rw\feed2`. iMac owns independent review and iOS native adaptation; server owns its scoped admin repair and combined assembly. Installed phones remain R10 (`661e7e18fcdbefe510989743f874a9d2d2e8748c`). The earlier one-line Android copy correction `5960f0ca` is uninstalled and is superseded by this full repair.

## Owner requirement ledger

All items are in progress until exact-source evidence is published.

1. Central classification: confirmed API/dependency failure → X-eyes vector face, **Rora is temporarily unavailable** / **We’re having trouble on our side. Please try again shortly.** Confirmed device offline → disconnected Wi-Fi, **You’re offline** / **Check your Wi-Fi or mobile data, then try again.** Uncertain timeout/unreachable → connection warning, **Can’t reach Rora** / **The connection timed out. Check your connection or try again shortly.** Every notice offers **Try again** and **Close**.
2. A failed fetch, DNS error, timeout or native/browser flag alone cannot establish device offline. Structured server failures outrank connectivity hints. Authentication, permissions, validation and rate limiting stay distinct; outages never erase sessions or become wrong-password errors.
3. One dark reusable modal, smooth/reduced-motion transitions, focus/Back/keyboard/overlay ownership. Coalesce concurrent failures; defer interruptions during typing/background work. Close retains content, drafts and pending operations.
4. Retry only a relevant registered safe read or connection check. Never replay a mutation, credential submission, comment or toggle. Preserve existing same-ID/status-first action recovery. Scope recovery to the failed resource and current session/view; no reload or unrelated-success dismissal.
5. Focused isolated fixtures: service/offline/unknown/auth/concurrency/recovery; carry accepted R10 evidence. Independent iMac review/native mapping and both platform checks. No live social mutations or production fault injection.
6. Reviewed combined R delivered in place at fresh safe stopping points, preserving freshly inspected state/signing. No new backend rollout needed for client-only repair; server admin repair requires separate exact production authorization.

## Directly consumed incident evidence

- Server `355b7a5de4dd901af45d3163b0861dc4dab066be`: owner confirmed missing VPS billing method and resolved it. Private read, session/database health and public anonymous auth boundary recovered17:04–17:05UTC without deployment. Deployed S3 remains `d075861bf4a0d3281db2665fad7e68f73e6e1e84`. Existing503 `database_unavailable` contract suffices for phone classification. Server owns confirmed admin dependency→credential masking.
- iMac `404d2659e0b8e87f1b91df5cb64e3e8f9be9bd62`: R10 `/me` recovered200/account28; legal-status read timed out, so full iPhone recovery remained unverified.19 current drafts/0 actions preserved. Consume this as a related authenticated-read failure, not offline proof.

## Early iMac native dependency

Please implement/review the iOS counterpart of the proposed read-only `RoraDevice.networkPathStatus()` method: `{ noNetworkPath: boolean }`, with `true` only from a current OS path observation that no usable network path exists. Unknown/uninitialized/permission/error must reject or return false. No credential, URL, SSID, IP, network-settings mutation or permission prompt. Bound the observation (at most1s); clean up any monitor. Shared classification requires this fresh result **and** browser `navigator.onLine === false`; either signal alone stays uncertain. A completed HTTP error response always wins over both signals. Missing method in older shells safely stays uncertain. Android implements its counterpart; iMac retains iOS file ownership.

Read this publication directly; no owner relay is needed. Exact complete client, tests and review handoff follow implementation. Backend admin successor remains independently owned and is not claimed deployed.
