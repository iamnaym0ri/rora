# Android connectivity investigation and scoped client correction

**Access remains blocked by the API's database dependency.** Android's actual authenticated request returns503 `database_unavailable`; the same path returns the same error in its normal Chrome browser. API DNS/TLS/CORS and cookie admission work for these requests. This is an availability investigation; these observations do not establish a security breach.

The owner brief is published at `../brief.md` for server, iMac and Android. Server leads host/backend/admin investigation. Unrelated Feed work is paused. Initial Android evidence was published as `8c5a2ca1` on `android/feed-repair-batch2`; this successor adds browser comparison, fresh preservation, the tested client wording repair and reconciliation with server publication `14b54886b1e099de5bc231cb99938495373155c8`. iMac's shared-brief publication `137799109e817c47efc7ff920360e6eb40423c30` was consumed directly. Publication makes the evidence available; it is not proof that every recipient has read it.

## Failure and supporting evidence

| Surface | Current supported finding |
| --- | --- |
| Android R10 | Native Retry: `GET https://api.rorasocial.com/rora/main/me` →503 `database_unavailable` at **2026-10-14 16:53:46 UTC**. Session cookie admitted; app remains in backend_unavailable state. |
| Android Chrome | Same path →503, dependency `supabase_database`, at16:56:16 UTC, with its own separate browser session. No app cookie was copied. |
| Public website/API | Server's independent14b54886 evidence: website documents200; public API read503 database_unavailable; health503 with Supabase/Postgres session store unhealthy and Redis healthy. Loading HTML is not authenticated recovery. |
| Admin | Server's independent evidence: CSRF bootstrap200; anonymous auth/me401 expected. Source masks unexpected login dependency exceptions as401/Invalid credentials and counts them as failed credentials. Actual owner credential/account/audit verdict remains unverified while DB access fails; no owner login attempt was repeated here. |
| iPhone | Last independent installation703af35f reports R10. Fresh incident path/session/network evidence remains the iMac lead's responsibility; it is not inferred from Android or old installation receipts. |

Android correlation: `x-request-id=32a8fa52-577a-4518-873a-a53b321e0932`, Railway `ABGPYv-3QrG01Ifg9fVATg`, Cloudflare `a4a81a17dbfe6fa8-DFW`. Response message: “Rora's database is temporarily unavailable. Please retry shortly.” Retry-After5. Chrome correlation: `b8fe339c-eaa2-4527-9b06-bc6ca150a8c6`.

`retry-get-complete.json` records actual503 JSON fields, HTTP/2, secure TLS1.3, matching credentialed CORS for `https://localhost`, and admitted `connect.sid` without cookie values. No401/403, certificate failure, DNS failure or CORS rejection explains that captured Android request. The session's validity/account authorization cannot be freshly established while503 blocks `/me`.

`device-read.json` independently hashes the installed APK: `afc44cdb59ddbb631a68ba5b6b30538c52107e2b0098f5e012935c3e87c272bf`, exactly R10/pr-21, combined R `661e7e18fcdbefe510989743f874a9d2d2e8748c`. The app entry is `/assets/index-Cjs7YOzv.js`; no install/update occurred. Android reports validated Wi-Fi, internet capability and no VPN transport; no explicit proxy, private-DNS or always-on-VPN setting; active private DNS false. Automatic time/timezone enabled; phone UTC agrees with host UTC to the displayed second. API origin is the intended `https://api.rorasocial.com`.

## Server reconciliation / precise remaining blocker

Consumed server publication14b54886 directly, including `docs/reports/connectivity-admin-2026-10-14/server-handoff.md`, `public-initial.json` and `admin-and-operator-boundary.json`.

Server independently finds both private Railway bridges timing out to `rora-data-vps` on6543/Postgres and8000/REST; operator reads and public SSH also time out. Tailscale target is offline, last seen10:25:35.1 UTC; last successful essential DB work around10:23 UTC. S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`, deployment `dc6463c5-fd23-422d-9fe5-2532c212f4b4` and106 configuration bindings remain matched to the verified release. Redis is healthy. This independently aligns the app/browser failures with the database-host/private-route outage, without proving whether the provider host is powered off, failed or isolated by its network.

**Next lead: server.** Provider power/console/host state and the resulting concrete repair remain outstanding. Server already requested read-only OVH state; Android does not duplicate that request. A restart/configuration/deployment/reset would require its own concrete approval with impact/rollback. Prior R10/S3 approval does not authorize it. Server is preparing the separate admin error-classification repair; Android has not edited admin/backend files. The owner's exact admin authentication result must be checked through the secure normal interface after dependency recovery, without repeated lockout-producing attempts.

The older avatar failure is `ERR_NAME_NOT_RESOLVED` against a legacy public-media hostname. This outage yields an HTTP503 from the intended API and points to its private DB host. They remain separate observed failure modes; no shared cause is established.

## Client correction — source fixed, not installed

Fresh actual Android title is **“Can’t connect to Rora”**, with `navigator.onLine=true`, status `backend_unavailable`, code `database_unavailable`. The literal **“No internet connection”** branch applies only when `navigator.onLine` is false. The owner's reported wording is not taken as proof of device disconnection.

`Auth.jsx` receives `/rora/main/me`; `classifyAuthFailure` correctly preserves503 as backend_unavailable with its server code. `Protect` holds the cold-start retry gate and does not clear the session. `AccountStateScreen.connectionCopy` previously recognized only `backend_error` and `account_status_unavailable`, so `database_unavailable` fell into transport wording advising a connection check.

One production line in `rora-frontend/src/components/AccountStateScreen.jsx` now recognizes the existing database_unavailable contract and shows the existing **“Rora is temporarily unavailable”** message. This does not restore DB service, grant access, retry a mutation, change account classification, add endpoints or alter session clearing. Actual offline, transport-without-response,429,401,403 and recovery behavior remain distinct. Full corrected file blob: `e0c1ef16dd21d061b9f786483a9555330bd72ea7`. The complete commit containing this report is the proposed client source; it retains every Batch1/Batch2/R9 fix. iMac should review this exact one-file runtime delta, carrying accepted unrelated evidence. Server consumes it only through a future reviewed combined handoff. Installed phones and deployed website remain unchanged.

Focused verification:

- Real AccountStateScreen + account-state/gate contracts in isolated Chromium: baseline10/13 (three failures reproduce incorrect database wording and reconnect presentation), corrected13/13. Includes Retry without sign-out, genuine offline, transport failure,500,429, warm-session retention, authoritative401/403 and successful recovery. All external requests/WebSockets blocked; zero external fixture requests. `copy-before.json`, `copy-after.json`, `availabilityFixture.jsx`, `copy-probe.cjs`.
- 25 account-state/account-gate contract tests pass; changed-file ESLint passes. `account-contracts.txt`, `client-lint.txt`.
- Vite compiled the actual changed JSX for the browser regression. No full application/native build, baseline restart or replacement was needed for the wording change. Independent review remains pending.

## Preservation, cleanup and limits

Fresh initial/final read-only working/durable journals preserve all10 account30 draft records and every raw/key/value hash,0 pending actions. The session fingerprint equals the R10 delivery receipt and remains unchanged throughout. No draft text, cookie value, token, password hash or credential is published. No logout, data clear, uninstall, account switch, password attempt/reset, secret rotation, permission change or live social mutation occurred. `preservation-receipt.json` verifies the result; live account authentication is honestly marked unavailable503 rather than inferred from the journal's account identifier.

Two native Retry observations were used: the first capture ended prematurely on successful OPTIONS and is retained as partial evidence; the corrected capture waited for the GET outcome. The first Chrome capture saw the new tab's transient blank document and is retained as incomplete; the second captured503 JSON. Diagnostic tabs were closed and Rora restored to the foreground. No unrelated browser tab was inspected. App foreground lifecycle reads are ordinary product behavior. No collectors, interception hooks or device settings were installed/changed. ADB forwards were removed; the local Vite process and isolated browser session stopped. CLI artifacts are retained locally under `C:\rw\feed2\rora-frontend\output\playwright\connectivity\cli-artifacts`.

The phone is available with its preserved connection screen. **Recovery is not verified.** After server publishes an actual dependency-recovery receipt, the next Android action is one normal Retry, confirming authenticated `/me`, restored intended user path and preserved drafts/session. A green health endpoint alone will not close this incident. If this session ends before that input, server resumes host recovery; Android resumes the affected path check from that publication, without assuming unattended execution.
