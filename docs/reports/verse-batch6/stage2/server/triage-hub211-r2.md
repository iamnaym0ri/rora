# Hub 211 on R2: read-only triage (CP10-IOS-READ-FAIL-01, CP10-IOS-HEALTH-STATE-01)

Server agent, direct session on rora-Server, under the owner's one-time request of 2026-10-27 (VERSE-B6S2 standby). The triage read only logs, source and catalog. **Nothing was fixed, written, deployed or restarted. No user token was used.**

- **Production:** R2 `f02d252d59dccdc2b92b4cc285495b340b8ee91f` on Railway `b2e87990-1ce2-4f57-a73d-a9583957df8c` (live since 18:38:55Z).
- **Input:** the iMac's installed-smoke report `docs/reports/verse-batch6/stage2/imac/release-f02d252d-installed.md` (`ios/verse-b6-s2` at `9ab69758`, run #1021), including its `retry-private-capture-index.json` timeline.
- **Time zone:** every time is UTC. The phone's "14:45 / 14:50 local" are 19:45Z and 19:50Z, which matches the heartbeat slots and the capture times.

**Evidence labels:**
- **L:** Railway logs of `b2e87990`. HTTP log (`httpLogs`, complete from 18:38:49Z) and the application log (`deploymentLogs`).
- **S:** source at R2.
- **Q:** read-only SQL in `REPEATABLE READ READ ONLY … ROLLBACK`.
- **H:** token-free HTTP from this server.
- **X:** the iMac's published evidence.
- **Inference:** marked where a step goes beyond the evidence.

Addresses and user agents appear only as hashes in the evidence files.

## Summary

| Finding | Classification | Fix |
|---|---|---|
| **CP10-IOS-READ-FAIL-01** (Hub 211's entry, Health and first Members read failed) | **Unknown cause, located outside the server.** The server is excluded by L. The three failed requests **never reached Railway** (or, for the entry, only its preflight did). All three needed a fresh CORS preflight while the phone's cached-preflight requests kept arriving. This matches the iPhone preflight-connection stall diagnosed on 20 Oct (`f418a945`). Not a post-deploy transient | No server defect to fix. Optional client mitigations below (android, owner's call) |
| **CP10-IOS-HEALTH-STATE-01** (Reader 213 and Showcase 215 read "Rora is checking this Verse." with "We can't vouch for this Verse right now.") | **Expected state, not a defect.** "Rora is checking this Verse." **is** monitoring `current`. "We can't vouch…" is verdict `unknown`, because the 24-hour heartbeat coverage is incomplete (`COVERAGE_UNATTESTED`): heartbeats resumed at 18:20Z today after a gap since 26 Sep | None. It should read "Everything looks normal." from about **2026-10-28 18:25Z**, on the conditions below |

## 1. CP10-IOS-READ-FAIL-01

### What the phone saw (X)

From `retry-private-capture-index.json`:

| Time (Z) | Capture | Shown |
|---|---|---|
| 19:38:40.590 | `smoke-channel-preview` | the Hub preview |
| 19:38:45.011 | `smoke-channel-root` | "The connection timed out" (entry) |
| 19:41:18.359 | `smoke-channel-retry` | entry succeeded on retry |
| 19:43:07.759 | `smoke-channel-diagnostics` | Health opened |
| 19:43:30.935 / 19:44:05.317 | `smoke-channel-read-status` / `smoke-channel-health-error` | "Couldn't load this" |
| 19:44:22.918 | `smoke-channel-members` | "Members couldn't be refreshed" |

### What the API answered (L)

- **Every Hub 211 request that reached R2 succeeded.** There were 52 of them in 19:30–19:58Z, all 200/204, the slowest 1,289 ms (`/verses/211/operational-telemetry`). See `hub211-requests.txt`.
- **No server-side fault anywhere.**
  - Since the deploy: **0 × 5xx of 1,834 requests** (18:38:49Z to 20:31Z). In the window: 792 requests (592×200, 166×204, 21×304, 11×404, 1×409, 1×202).
  - No 429, so no rate limit.
  - The application log for 19:30–19:58Z is 1,098 lines, **all `info`**: no database, worker, cache or timeout error (`applog-summary.txt`). Its "request aborted" lines are client disconnects of long realtime streams (one is matched by its 899,980 ms duration).
- **The entry's request never arrived.** Every other entry since the deploy follows the same chain: `OPTIONS /verses/resolve/<slug>`, then `GET` within 0.3 s, then `OPTIONS` and two `POST /verses/enter/<id>`. That holds for Verse 138 at 19:36:50, Reader 213 at 19:47:28, Showcase 215 at 19:52:57, and another client's 313, 306 and 301. For Hub 211's first attempt, **only the preflight arrived** (`OPTIONS /verses/resolve/another-lay` 204 at 19:38:42.273). No GET and no `enter` call followed (`entries.txt`).
  - The next `resolve` GET came at 19:39:42.311 (200, 382 ms) with no `enter` after it. That fits the iMac harness's own authenticated check (`retry-entry-safety.json`: resolve 200, 610 ms) better than the app (inference).
  - The working entry is the 19:41:15–19:41:18 chain.
- **The failure was transport, not timeout (S).**
  - The entry's `resolve` has a 15 s timeout and `enter` 20 s (`verseNav.jsx:745–776`), and the axios default is 12 s (`axios.jsx:31–35`; the iOS build sets no `VITE_API_REQUEST_TIMEOUT_MS`).
  - The notice was on screen less than 2.8 s after the preflight. So the request failed with no response (`backend_unreachable`), not a timeout.
  - The copy "The connection timed out." is R2's text for **every** no-response failure (`servicePresentation.js:14–17`; `serviceError.js` `backend_unreachable` and `request_timeout` both map to it). It doesn't prove a timeout.
- **Health's request never arrived.** Health reads `GET /verses/211/operational-telemetry?scope=diagnostics&window=24h` (`operationalTelemetry.js:48`, `commandPanelTelemetrySections.jsx:184–190`). Railway's HTTP log strips query strings.
  - Between 19:42:11 and 19:44:30 **no `OPTIONS` and no `GET` for that path arrived** from anyone.
  - In the same span the phone's other requests arrived normally every 30 s: `wall-summary` at 19:43:18, 19:43:48 and 19:44:18, presence and chat (`preflight-pairing.txt`).
- **Members' first refresh never arrived.** Between 19:44:08 and 19:44:22, no `/verses/211/members` request arrived. The next was `OPTIONS` at 19:45:10 and `GET` 200 at 19:45:11.
- **The common factor: each failing read needed a fresh preflight.**
  - R2's client puts `X-Requested-With`, `X-Request-ID` and the installed-client header on **every** request, GETs included (`axios.jsx:175–184`). So every GET is a non-simple cross-origin request, and WebKit preflights it once per URL for at most 600 s.
  - The entry's `resolve` URL, the new `scope=diagnostics` URL and the app's first Members read in over 10 minutes all needed one.
  - Requests whose preflight was still cached kept arriving.
- **The second network path is still there.** The phone's user agent arrives from the home IPv4 address (711 requests) and from three IPv6 addresses.
  - One IPv6 address carried **only preflights**: at 18:41:04 and 19:01:31, preflights arrived over IPv6 first and then again over home IPv4 0.2–0.9 s later, before the GET went out over IPv4 (`second-path.txt`).
  - That is the pattern of the 20 Oct diagnosis (`docs/reports/main-batch5/server/iphone-timeouts-2026-10-20.md`): preflights travel on their own connection, and on this phone it sometimes opens over a second, most likely cellular, path.
  - Between 19:35 and 19:58 nothing from the phone arrived over IPv6.
- **Not connection starvation (L).** At each failure moment only one long-lived request from the phone was in flight, its realtime stream (`stream-concurrency.txt`).

### Classification

- **Not transient after the deploy.** The failures came 60 minutes after the deploy, after more than 600 successful requests from the same phone, with server latency normal (window p50 455 ms and p95 1,279 ms over non-OPTIONS requests).
- **Not a server defect.** No route answered badly, and no error, slow dependency or rate limit was logged. The operational-telemetry route, which Health uses, answered in 1.2–1.3 s on the two reads that arrived (19:41:31, 19:42:11; the scope isn't visible in the HTTP log), against a 12 s client deadline.
- **Unknown cause, located between the phone and Railway.** The best-supported explanation is the iPhone's CORS-preflight connection stalling on its second path, as on 20 Oct (inference).
  - Health and Members fit it exactly: neither the preflight nor the request arrived, while cached-preflight traffic flowed.
  - The entry fits only partly. Its preflight arrived; the GET after it didn't, and failed within 2.8 s.
- **Missing evidence that would settle it:**
  - the phone's own per-request network errors (Safari Web Inspector's network tab, or a sysdiagnose), with the failing URL and error code;
  - Cloudflare's edge logs, to see whether those requests reached Cloudflare (the server's Cloudflare token is invalid, as on 20 Oct);
  - the phone's network path at 19:38–19:45Z (Wi-Fi, Wi-Fi Assist, cellular, IPv6).

### Does it still happen? (L, H)

- **Server side, now (20:31Z):** preflights for the three URLs answer 204 in 0.23–0.35 s, with `Access-Control-Allow-Origin` echoed and `Access-Control-Max-Age: 600`. The token-free GETs answer 401/404 in about 0.3 s (`now-checks.txt`).
- **The phone after 19:58Z:** 157 more requests, and none of its preflights lacked a follow-up (`after-1958.txt`).
- **This can't be proven from the server.** A request whose preflight never leaves the phone leaves no trace on Railway. Only the phone can show whether it still happens.

### Proposed mitigations (no server defect; the owner decides; android owns the shared client)

1. **Retry a safe read once before reporting failure** (android, `rora-frontend/src/axios.jsx` / `api/serviceError.js`). A GET that fails with no response (`ERR_NETWORK`) gets one automatic retry before the "Can't reach Rora" path. This is reads only, so the "never blind resend" rule for writes isn't touched. It would have hidden all three of today's failures, if the second attempt went out on a working connection (inference).
2. **Make GETs CORS-simple so they need no preflight** (android with a server check). Stop sending `X-Requested-With`, `X-Request-ID` and the installed-client header on GETs. The server would first have to confirm that no GET depends on them: request correlation in logs, any client gating. This removes the preflight connection from every read. It is a larger change and needs its own review.
3. **No server setting helps.** `Access-Control-Max-Age` is already 600, WebKit's cap.
4. **Copy (android, minor):** the no-response notice says "The connection timed out" even when nothing timed out. A neutral wording would keep the next triage honest.

## 2. CP10-IOS-HEALTH-STATE-01

### What the texts mean (S)

The texts are in `verseArch/operationalTelemetry/operationalHealthDiagnostics.js`, `HEALTH_SUMMARY_TEXT` and `summarizeHealth`.
- "Rora is checking this Verse." is **`monitoring.state = "current"`**: a check-in within `HEALTH_SUMMARY_STALE_AFTER_SECONDS` = 3 × 300 s. The phone's check-ins at 19:45Z and 19:50Z were current at 19:48:46Z and 19:54:23Z.
- "We can't vouch for this Verse right now." is **`verdict.state = "unknown"`**. With monitoring current, that happens only when `claimStatus` is `read_failed`, `coverage_unattested` or `no_observations`. `claims` gives "Something here needs a look."; `nothing_unusual` and `insufficient_history` give "Everything looks normal."

So §8 item 4's "after E1: current" **was** shown, in the monitoring line. The iMac read the verdict line as the monitoring state.

### Why the verdict is unknown for 213 and 215 (S, Q)

- **The Health page asks for a 24-hour window** (`commandPanelTelemetrySections.jsx:185`, `useState("24h")`). The claim rules are fed the Verse's retained health rows plus the coverage of that selected window (`operationalHealthDiagnostics.js:750–762`).
- **The Verses do have observations (Q),** so `no_observations` doesn't apply. Reader 213 has 12 retained whole-Verse health-hour rows and Showcase 215 has 31, both with a 19:00Z bucket from today's visits. Hub 211 has 54.
- **Coverage is incomplete (Q).**
  - The newest heartbeat before today was **2026-09-26 04:45Z**. Heartbeats resumed at the **18:20Z** slot today, after E1, and haven't missed a slot since.
  - At 19:48:46Z the 24-hour window held **18 of 288** covered slots. Coverage is `complete` only when `missed === 0` (`platformHeartbeatCoverage.js:170`).
  - So the rate rules R2/R3 are withheld (`operationalHealthClaims.js:514–516`), and the silence status is `coverage_unattested` (`:618–619`). That gives verdict `unknown`.
  - This is what DIAG-02 requires: a window with check-in gaps can't read as fine.
- **The exact `claimStatus` value in the phones' responses wasn't captured.** That it is `coverage_unattested` is an inference from the rows and the coverage count. It is the only branch consistent with both.

### When it should read "Everything looks normal."

For the default 24-hour window, all three of these must hold:
1. **Monitoring is current:** check-ins keep arriving within 15 minutes.
2. **The 24-hour window is fully covered:** its first slot is at or after 18:20Z today, with **no missed 5-minute slot** until then. That is from about **2026-10-28 18:25Z**. A redeploy or an outage that skips a slot pushes the time back by 24 hours from that gap.
3. **No claim stands:** no dependency transition (R1) and no failing scheduled check (R4).

The rate rules then answer `insufficient_history` (they need 35 heartbeat-covered days), and the verdict is "fine". The 7-day and 30-day windows stay "unknown" until 7 and 30 fully covered days have passed.

## Unverified

- **The phone side of every failed request:** its error code, URL and network path. Cloudflare's view is also out of reach (no valid token).
- **The 19:39:42 `resolve` GET:** whether it was the iMac harness's check or the phone's network stack resending after 60 s. Either way it was too late for the app.
- **The response bodies of the Health reads for 213/215,** including the exact `claimStatus`. No user token is used, so no authenticated read was made.
- **Whether READ-FAIL recurs.** The server can't observe a request that never leaves the phone.
- **Hub 211's Health verdict:** it never loaded. If it had, the same coverage reasoning applies (54 retained rows), so it would read "unknown" until the window is covered.

## Evidence (in `triage-hub211-evidence/`)

- **Request lists:** `hub211-requests.txt`, `entries.txt`, `preflight-pairing.txt`, `second-path.txt`, `stream-concurrency.txt`, `after-1958.txt` (L; addresses and user agents hashed).
- **Application log:** `applog-summary.txt` (L).
- **SQL:** `health-state.txt` and `health-state.sql` (Q).
- **Token-free checks:** `now-checks.txt` (H).
- **Tool:** `gql.mjs`, the read-only Railway GraphQL helper (the project token is read from the backend `.env` and never printed).

The raw log exports (with addresses) stay on rora-Server in `~/rora-b6s2-triage-hub211/logs/` and are not published.

MAIN UI TOUCHED: none. Production touched: none (read-only).
