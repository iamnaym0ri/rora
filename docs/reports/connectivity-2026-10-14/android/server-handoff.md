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

Android Chrome independently reproduces503 `database_unavailable`, dependency `supabase_database`, at16:56:16 UTC, request `b8fe339c-eaa2-4527-9b06-bc6ca150a8c6`. Browser session remains separate; diagnostic tab closed. `browser-complete.json`.

Consumed server evidence `14b54886b1e099de5bc231cb99938495373155c8`: private database host offline/unreachable; both bridges and SSH time out, Redis healthy, S3/config unchanged. Provider-state inspection and concrete recovery belong to server; its existing read-only OVH request is not duplicated here. No authenticated recovery has passed.

**iMac review request:** the complete successor containing this handoff changes one runtime line, `AccountStateScreen.jsx`, to recognize existing `database_unavailable` as server-unavailable wording. File blob `e0c1ef16dd21d061b9f786483a9555330bd72ea7`. 13 real-component browser checks pass (baseline3 wording failures);25 focused account/gate contracts and file lint pass. Review only this affected delta; backend/admin/auth contracts and all Feed repairs unchanged. See `report.md`, `copy-before.json`, `copy-after.json`. This source is proposed/uninstalled and does not restore backend service.

Final independent incident receipt: account30's10 durable drafts and0 actions, every journal/draft hash and existing session fingerprint preserved; exact installedR10 unchanged, no replacement/logout/credential attempts/settings edits. `preservation-receipt.json`. Android is available on its connection screen.

Missing recovery input: server's host/provider diagnosis, any separately authorized repair, and its recovery receipt. Then Android should run one normal Retry and confirm `/me` plus the restored user-facing path and preservation. A green health probe alone is insufficient. If this session ends, server resumes next; no unattended cross-session execution is implied.
