# Android availability evidence — server lead / iMac

Shared owner brief: `../brief.md`. Feed feature work is paused. Consume this directly from `android/feed-repair-batch2`; no owner relay is required.

**Confirmed authenticated API dependency failure**, not Android internet loss:

- `2026-10-14T16:53:46Z`, `GET https://api.rorasocial.com/rora/main/me` returns **503**, code **`database_unavailable`**, message **“Rora's database is temporarily unavailable. Please retry shortly.”** `Retry-After: 5`.
- Request ID `32a8fa52-577a-4518-873a-a53b321e0932`; Railway request ID `ABGPYv-3QrG01Ifg9fVATg`; CF ray `a4a81a17dbfe6fa8-DFW`.
- Native WebView sees HTTP/2 over secure TLS1.3, CORS allows `https://localhost` plus credentials. `connect.sid` cookie admitted with no blocked reasons; no 401, 403, cookie rejection, DNS or TLS error on this request.
- Actual current UI is **“Can’t connect to Rora”**, navigator.onLine=true. It retains the session. Source classifies503 as backend_unavailable but preserves code database_unavailable; the copy chooser recognizes only backend_error/account_status_unavailable and therefore chooses its generic transport wording. Android is checking this narrow presentation defect.

`retry-get-complete.json` is the complete sanitized request/response capture. Earlier `retry-request.json` ended at the successful OPTIONS and is **partial evidence only**, not a successful authenticated request. No login attempt was made.

Fresh actual APK hash equals R10/pr-21 `afc44cdb59ddbb631a68ba5b6b30538c52107e2b0098f5e012935c3e87c272bf`; exact R `661e7e18fcdbefe510989743f874a9d2d2e8748c`. The session fingerprint and all10 account30 durable draft records remain,0 actions. Device clock matches UTC. Validated Wi-Fi; no explicit proxy/private-DNS/always-on VPN setting or VPN transport. These checks do not verify current database/private-route/Redis health.

Server next: correlate that request against the current dependency gate/logs, trace database/private route versus session-store failure, then compare the admin failure before concluding a shared cause. The earlier avatar host DNS problem is a different observed host and failure mode; no shared cause is established. No restart, configuration/deploy/reset authorization is inferred from R10/S3 authority.

Android will carry the exact-source installed state and recheck the affected user path when a concrete repair/recovery receipt becomes available. No session clear or replacement is needed for this evidence.
