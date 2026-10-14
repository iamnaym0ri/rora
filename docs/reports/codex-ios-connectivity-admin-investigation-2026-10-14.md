# Run19 — connectivity and admin login investigation

Date:2026-10-14. Role:iMac/iPhone investigation and independent source review. Unrelated Feed work is paused.

## Disposition

**Availability failure confirmed; full user-path recovery remains pending.** Android's authenticated app request and this Mac's unauthenticated API request receive503 `database_unavailable`. The iPhone shows that same account-state code;its subsequent `/me` Retry succeeds200/account28,but the next legal-status request receives no HTTP response and times out. Feed remains inaccessible. The public website shell returns200,which does not establish authenticated website access. Server's independent evidence identifies the unreachable data host/private route as the shared backend blocker. There is no evidence here establishing a security breach,invalid owner credentials,or an avatar-host common cause.

The unchanged owner brief is addressed to server,iMac,Android in [priority-brief.md](codex-ios-connectivity-admin-investigation-2026-10-14-evidence/priority-brief.md), published at `137799109e817c47efc7ff920360e6eb40423c30` on `ios/feed-batch1-review`. Repository publication is the direct handoff; it does not certify each recipient has read it. Android independently published the same brief and its evidence at `8c5a2ca1a3b736fefdc584769a8788a073be0171`. Server remains investigation lead.

## What is verified

| Surface | Evidence | Limit |
|---|---|---|
| Android | Peer-authored native WebView GET `/rora/main/me`,16:53:46Z:503 `database_unavailable`,accepted session cookie,TLS1.3,valid credentialed CORS. Current title is “Can’t connect to Rora”;navigator.onLine=true. ExactR10 APK hash verified,account30 ten durable rows/zero actions and session fingerprint preserved. | Consumed directly from Android's publication; not iMac-authored device proof. Database/private-route root cause remains with server. |
| Mac/public API |16:57:14Z `/rora/main/me`503,verified TLS.16:58:04Z request with iOS origin also503,`dependency:supabase_database`,Retry-After5,correct credentialed CORS for `capacitor://app.rorasocial.com`. | No credentials sent. Host comparison, not iPhone or authenticated website evidence. |
| Website |16:57:15Z public `/`200 over verified TLS. | HTML availability only. Authenticated functionality/current deployed identity not certified. |
| iPhone | After owner connected USB:current R10 entry HTML/main-JS hashes match;account-state shows `database_unavailable`,online=true.19 account28 draft/reply rows,0 actions,working=durable.17:03:23Z existing Retry yields `/me`200/account28.17:05:27Z legal-status retry receives no HTTP response;WebKit reports canceled after approximately12s. Final17:06:17Z still “Unable to check account status.” | Fresh journal preserved. API session fingerprint not observable with Page.getCookies;existing session usability proved by `/me`200 without login. Native executable/full-resource proof carries from Run18. Failure before `/me` success is captured as app state,not a new iPhone503 wire response. |
| Admin | Isolated execution of the exact R10/S3 login handler maps a dependency exception lacking `status` to401 “Invalid credentials”;even explicit503 receives that same body. | Confirms a misleading-error path, not the cause of this owner's production rejection. No live login attempt,account lookup,password/hash inspection or credential entry performed. |

Useful server correlation:

- Android16:53:46Z:request `32a8fa52-577a-4518-873a-a53b321e0932`;Railway `ABGPYv-3QrG01Ifg9fVATg`;CF `a4a81a17dbfe6fa8-DFW`.
- Mac16:58:04Z:request `fede3267-7a55-4c87-b455-32698274a75c`;Railway `1XSFjY1_QXSjFP5U9I3ezw`;CF `a4a8205e7c5b4766-DFW`.
- iPhone `/me`17:03:23Z200/account28:request `9dc1d1b9-ef24-463c-aee9-564940d1bb77`;Railway `gZnjIuKrQxyrnknE9o6EoQ`;CF `a4a828351b6acd08-DFW`.
- iPhone `/rora/main/legal/consent-status`17:05:27Z:no HTTP response,WebKit `cancelled`,request `5e5b0dae-0cc6-4622-8369-9d3bc50cccd5`. Approximately12s matches configured Axios default deadline;the inspector did not supply a lower-level NSURLError code. Server correlation required.

The phone's native XHR reached `https://api.rorasocial.com` and consumed a credentialed response with matching capacitor-origin CORS,so DNS/TLS and session usability worked for `/me`. Its clock agreed with capture/server UTC timestamps. VPN/privateDNS/proxy settings were not enumerated;no claim they are disabled. No Safari navigation was needed to establish the independently corroborated server failure,and no same-phone browser result is claimed. These limits do not turn a completed HTTP response into an offline failure.

## Source findings and ownership

Inspected clean tracked exactR `661e7e18fcdbefe510989743f874a9d2d2e8748c`,frontend `32c858bf4f11fb4092e96a252f2874f365a018aa`,backend `9c70636bf7c0d085f64228a4f7fd88644d1546a1` (matching S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`). Existing build/dependency untracked directories are preserved. This verifies inspected source, not current production identity.

1. **Client error wording, confirmed; Android owns correction.** `AccountStateScreen.jsx:75` puts navigator.onLine=false ahead of all server codes. With online=true it recognizes only `backend_error`/`account_status_unavailable` as server unavailability;`database_unavailable` falls through to generic connection wording. `accountState.js` correctly classifies503 as retryable `backend_unavailable` without clearing account scope. `Auth.jsx:235` retains the session on this path. No competing client change authored.
2. **Admin failure masking, confirmed in isolated source; server owns diagnosis/repair.** `privilegeRouter.js:334` catches every authenticate exception and defaults to401/“Invalid credentials.” `privilegeAccountModel.js:186` throws database lookup errors. This can conceal dependency failures, as the isolated injected-error probe demonstrates. Rate limits,account state,TOTP and IP allowlist also intentionally share generic rejection; the live cause must come from protected server evidence. No weakening of those protections is proposed.
3. **Database gate matches observed response; underlying cause unproven here.** `emergencyMiddleware.js:308` emits the observed503/code/message/dependency when its database snapshot is unavailable. The same middleware permits the exact portal recovery chain through to ordinary authentication. Server must correlate the requests and distinguish database/private Tailscale route,Redis/session store and other dependencies; a matching response is not proof which dependency component failed.

## Verification, preservation and cleanup

- Existing focused `serviceError.contract.mjs` passes.
- `scoped-source-probes.mjs` passes exact-source assertions for503 classification/non-clearing behavior,two connection-copy branches and three isolated admin exception cases. No network or credentials in that probe.
- Two bounded unauthenticated API GETs and one public HTML GET;no health-check-only recovery claim.
- Initial iPhone inspector attempt failed before JS;its traceback is retained. Owner then connected/unlocked/opened Rora. Bounded native inspection captured current state,two existing read-only retry actions and final preservation. No app launch/termination/replacement,agent storage mutation,logout,account switch,live login,synthetic social action,production restart/configuration/deployment or secret change.
- Fresh journal SHA256 `3bcd77e7ff7680eb2e0626dd72a73defb1fe2ffc748d7a564fabac0eda7c025d` remains unchanged across both retries;all19 current rows,including legitimate intervening content,remain and pending actions remain0. This supersedes historical installation counts. Push binding,taps and notification-owner hashes remain unchanged. Only optional `rora.push.installation.v1` hint changes;existing `pushReconciler.js` removes that optimization on session-start boundary reset. No blanket five-hash-equality claim.
- Native network event capture was enabled only for the two bounded attempts,then disabled and inspector connections closed. No persistent collector/debug server remains. Inspector wrapper result slots were removed;final scope has only its own temporary slot during evaluation. Sensitive potential raw CoreDevice data stays in the private cache;published outputs are whitelisted. API cookie queries returned no session-cookie entries at this origin;the report does not interpret that as cookie absence or unchanged fingerprint. No cookie/token/password/draft text published.
- Physical access is resolved. The phone remains on the truthful legal-status-unavailable gate;no forced navigation or policy acceptance was used to bypass it. Authenticated Feed/admin recovery is not certified.

## Direct server evidence consumed before publication

Server publication `14b54886b1e099de5bc231cb99938495373155c8` on `server/feed-batch2` independently reports the failing layer:both private Railway bridges time out to the data VPS (Postgres and REST),the operator's private reads time out,Tailscale marks the target offline since10:25:35Z,and public SSH is unreachable. Redis is healthy;the Postgres session store is affected. Last successful essential database work was around10:23Z. The exact host/provider failure is still unresolved;this evidence does not distinguish powered-off host,host network failure or other provider-side cause.

Server verifies deployed API still S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`,deployment `dc6463c5-fd23-422d-9fe5-2532c212f4b4`,with106 configuration bindings matching the prior fingerprint. This is server-authored deployment/provider evidence,not an iMac runtime inspection. Admin CSRF returns200;anonymous auth/me returns expected401;the observed API-style base-document404 is content negotiation,not a proved routing outage. Server independently identifies admin dependency-error masking and is preparing the scoped source repair. Actual owner-login cause/account history cannot be inspected while its database path is unavailable. Owner already has server's one read-only provider-status request;no duplicate request or blind reboot/redeploy is needed.

## Remaining actions

**Server:** consume [server-handoff.md](codex-ios-connectivity-admin-investigation-2026-10-14-evidence/server-handoff.md),complete provider/host diagnosis and scoped admin repair,then publish any one concrete production approval request with impact/rollback. No such action is authorized by old R10/S3 approval. Verify recovery through actual authenticated user paths.

**Android:** retain shared presentation-fix ownership and recheck its authenticated app after a concrete recovery receipt. Carry its fresh preservation evidence.

**iMac:** consume server's concrete recovery receipt,then recheck legal-status → Feed through the existing session with bounded preservation checks. No replacement is needed for this investigation. The exact outstanding input is server's host/dependency recovery and legal-request correlation;unattended cross-session continuation is not implied.

Owner copy: `/Users/josh/Downloads/roraDev/rora-main refinement/codex-ios-connectivity-admin-investigation-2026-10-14.md`.
