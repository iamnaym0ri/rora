# iPhone "Can't reach Rora" timeouts on 2026-10-20: read-only diagnosis

**Answer: no backend cause, and no backend change is needed.** Every timed-out request in all three dialogs failed before it reached Railway, the API's host. The API answered every request it received in at most 2.0 s. At the same moments it was serving the Android phone, and the other machines on the iPhone's own home connection, without delay.

The failure is at the connection level, on the iPhone's side of Cloudflare: **the iPhone's CORS preflight connection stalled.** In the clearest case, from about 19:21:48 to 19:23:52Z, requests that needed a fresh preflight never arrived, while the phone's other requests kept arriving normally. A preflight is the extra `OPTIONS` check the phone's web view sends before a cross-origin request. It travels on a separate connection, and this phone sometimes opens that connection over a second, IPv6 path, which is most likely its cellular data.

The server already uses the longest preflight cache WebKit allows (600 s), so no server setting can reduce these preflights.

Read-only throughout: no deploy, no environment or setting change, no SQL, no restart or rollback, no session, and no phone action. Diagnosed 2026-10-20 between 19:53 and 20:12 UTC by the server agent in the owner's direct session.

## What was read

| Source | Scope |
| --- | --- |
| Railway edge HTTP log (`httpLogs`) of API deployment `9df352ba` (R `1805fe28`) | Every field of every row. 14:20–15:20Z: 1,336 rows. 18:00–19:50Z: 2,077 rows. |
| Railway application log (`deploymentLogs`) | Same windows: 1,969 and 3,240 lines. Per-request lines match the edge rows to within 4 per window, a boundary effect from long streams, so neither log is missing traffic. |
| Railway metrics, API service | CPU, memory and network at 60 s resolution, 14:20–19:50Z. |
| Code | R's `backend-logic/server.js` (listener, CORS) and `realtimeArch/`. R4's client `axios.jsx`, `MainShell.jsx` (heartbeat) and `roraRealtimeClient.js`. |
| iPhone evidence | `ios/release-1805fe28/evidence/return-guard.json`: the window-A dialog, captured at **14:56:06.769Z** on `/profile/iamnaym0ri`. |
| Live, read-only | One `GET /health` and one `OPTIONS` preflight to `api.rorasocial.com`, read for their headers. |
| Published references | Railway's [specs and limits](https://docs.railway.com/networking/public-networking/specs-and-limits.md) and [status page](https://status.railway.com/); WebKit's [`CrossOriginPreflightResultCache.cpp`](https://webkit.googlesource.com/WebKit/+/master/Source/WebCore/loader/CrossOriginPreflightResultCache.cpp). |
| **Not readable** | Cloudflare's own logs. The only Cloudflare credential on this server (`CLOUDFLARE_TOKEN` in the backend `.env`) is rejected as invalid (`1000 Invalid API Token`), and R's code does not use it. |

**Who is who.** Railway's logs carry no account ID, so devices are identified by user agent and network path.

- **iPhone:** `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148`, the app's web view. It reads `/rora/main/profile/28`, so this is account 28.
- **Android:** `SM-A166U`, always over one IPv6 address (`android-v6`).
- **Home connection:** one IPv4 address (`home-v4`) carries the iPhone, a Windows PC's Chrome, macOS `curl` 8.7.1 (most likely the iMac) and this server (its own `/health` read at 20:11:58Z arrived from it).
- **The iPhone's IPv6 path:** besides `home-v4`, the iPhone also appears from an IPv6 address (`iphone-v6-a` in window A, `iphone-v6-b` in window B). It is most likely cellular, because every other machine on the same home connection only ever used IPv4. That is an inference; the evidence files use these labels instead of addresses.

The API sits behind Cloudflare (`server: cloudflare`, `cf-ray`, `alt-svc: h3`). The path is phone → Cloudflare → Railway edge (HTTP/2 in Railway's log) → Node. Railway records the true client address.

## What the logs show

### Across both windows

- **No slow request.** Not one non-stream request took more than 10 s; the slowest took 1,787 ms (window A) and 1,995 ms (window B).
  - The only long rows are the realtime SSE streams (`/rora/realtime/v1/stream`, 23 and 37 of them). They are long by design: the server writes a heartbeat frame every 25 s and closes each stream at 900 s.
  - Every device had the same latency profile. In window B, the iPhone's p95 was 787 ms, the Android's 684 ms and the Windows PC's 828 ms.
- **No 5xx** in either window. The only rows with an `upstreamErrors` value are the 499s.
- **The only 499s are quick client cancels**, not 12-second give-ups. Railway logs a client that gives up on a request it has received as 499 with its duration, so a request abandoned after 12 s would appear as a 499 of about 12,000 ms. None does. The five 499s were:

  | Time | Device | Request | Closed after |
  | --- | --- | --- | --- |
  | 14:40:04 | iPhone | `GET /rora/main/verses/engagement` | 83 ms (app relaunch) |
  | 18:18:41 | Android | `GET /verses/discover` | 88 ms |
  | 19:19:01 | iPhone | `GET /verses/feed` | 500 ms (re-requested 0.8 s later: `200`) |
  | 19:39:33 | Android | `GET /verses/feed` | 471 ms |
  | 19:42:04 | Android | `GET /verses/feed` | 452 ms |

- **The application log** holds `info` lines only: no warning, no error and no restart.

**The iPhone's calls to the endpoints you named** (all `200`; durations measured at Railway's edge):

| Endpoint | Window A: requests, slowest | Window B: requests, slowest | Same endpoint, other devices (B) |
| --- | --- | --- | --- |
| `GET /rora/main/verses/hub` | 2, 1,237 ms | 5, 1,469 ms | 8, slowest 798 ms |
| `GET /rora/main/verses/metadata` | 8, 297 ms | 12, 358 ms | 24, slowest 416 ms |
| `GET /rora/main/verses/likes` | 2, 386 ms | 2, 324 ms | — |
| `POST /rora/main/presence/heartbeat` | 62, 591 ms | 61, 397 ms | — |

Account 28's hub is slower than the others' (about 1.1–1.5 s against 0.8 s), but nowhere near the 12 s timeout.

### Background: how the iPhone renews preflights

The app sends its API calls cross-origin with credentials, so WebKit sends an `OPTIONS` preflight first and caches the result. The server answers with `Access-Control-Max-Age: 600`, and WebKit caps the cache at 600 s, so an entry lasts at most 10 minutes per URL and method.

- The heartbeat makes this visible. It is a `POST` every 60 s, and every 10 minutes it is preceded by a fresh `OPTIONS` (`iphone-heartbeat-preflight-chain.txt`).
- When the iPhone has sent no preflight for about 4 minutes, its next burst of preflights often arrives first over its IPv6 path, and then the same preflights arrive again over `home-v4` 0.3–0.6 s later. In window A at 15:02:00, for example, the heartbeat's preflight came over `iphone-v6-a` at 15:02:00.174, then over `home-v4` at 15:02:00.652, and the beat itself went through at 15:02:01.062.
- After 19:34 the iPhone's preflights arrive over IPv6 only, while its actual requests stay on `home-v4`. The Android, which has one path, never shows this pattern.

So preflights travel on their own connection, and on this phone that connection can sit on a different network path from its other requests.

### Window A: one dialog, captured at 14:56:06.769Z

- The Saved Reader loaded its content at 14:52:28–30 (`/feed/posts/2936/packet`, `recipeState`), and its Share child at 14:53:05 (`/feed/share/recipients`).
- From then until the dialog, every background request from the iPhone arrived on schedule and was answered in at most 0.8 s:
  - heartbeats at 14:54:02, 14:55:02 and 14:56:02;
  - engagement polls at 14:53:42, 14:54:27, 14:55:12 and 14:55:57;
  - unread counts.
- **No preflight arrived from the iPhone between 14:53:05 and 14:57:01**, and no other request did either. So the timed-out request reached neither Railway's log nor the application log, not even as a 499.
- At 14:57:01, when the phone returned to the Feed, its six preflights arrived first over `iphone-v6-a` and then again over `home-v4` 0.6 s later; the requests followed normally.
- The iPhone's report doesn't name the request that timed out. The pattern fits a request that needed a new preflight and whose preflight never got out.

### Window B, first dialog: about 19:11Z

- **No iPhone request of any kind arrived between 19:10:48.1 and 19:11:47.8.** The engagement poll due at about 19:11:12 (polls run every 45 s) is missing.
- In the same minute:
  - the Android sent 73 requests, all answered, the slowest in 1,241 ms;
  - the Windows PC on the same home connection was served;
  - **macOS `curl` (most likely the iMac) on the same home connection read `/health` at 19:11:33: `200` in 53 ms.**
- At 19:11:47.8 preflights arrived again over `home-v4`, followed by the heartbeat.
- At 19:12:06 the iPhone's own **Try again** arrived: `OPTIONS /health`, then `GET /health`, `200` in 57 ms.
- This dialog fits the same cause, but less conclusively than the second, because during that minute nothing at all from the iPhone arrived.

### Window B, second dialog: closed at 19:23:33Z (the clearest case)

From 19:20:54 to 19:23:52, the iPhone's **GET requests whose preflight was still cached arrived normally**: engagement at 19:21:03, 19:21:42, 19:22:27 and 19:23:12; `/me` at 19:23:02; metadata, friends-corner, the joined-Verses feed and media at 19:23:44–47. In the same span, **not one preflight and not one POST arrived.** In detail:

- The heartbeat's preflight dated from 19:11:47.8, so it expired at about 19:21:48.
  - The beats due at about 19:21:53 and 19:22:53 each needed a fresh preflight, and **neither arrived**: there are 181 s between the 19:20:52 and 19:23:53 beats, against the usual 60.
  - The heartbeat swallows its own errors, but every request passes through the axios interceptor. That interceptor raises the "Can't reach Rora" notice when a request times out, so a heartbeat stuck for 12 s raises it too.
- **No Verse Hub request reached the API after 19:20:53.7** (its last one was `200` in 1,147 ms), through 19:50. So the Retry that ended in "Failed to load Verse Hub" never reached the API. Without the Retry's exact time I can't say whether it was waiting on a preflight.
- At 19:23:52.6 preflights resumed: four over `iphone-v6-b`, then three over `home-v4` 0.5 s later. The heartbeat then succeeded at 19:23:53.7.
- Throughout those three minutes the Android (13 requests, slowest 692 ms) and the Windows PC (9 requests, slowest 784 ms) were served normally.

### For contrast: the Android, 18:10–19:48Z

It had no dialog. It made 1,151 non-stream requests in 18:00–19:50, with p95 684 ms and the slowest 1,478 ms. Its heartbeat stayed at 60 s throughout, and it uses a single network path.

## Conclusion

- **Backend cause: none.**
  - The API answered everything it received within 2.0 s, with no 5xx, no error or warning lines and no restart.
  - CPU stayed at or below 0.07 vCPU and memory at 0.22–0.29 GB.
  - The timed-out requests never reached Railway's edge.
- **Connection-level cause: a stalled CORS-preflight connection on the iPhone.** WebKit sends preflights on their own connection. On this iPhone that connection is sometimes opened over a second, IPv6 network path (most likely cellular) and is renewed every few minutes.
  - When it stalls, any request that needs a fresh preflight waits until the app's 12 s timeout fires, and "Can't reach Rora — The connection timed out" appears.
  - Requests with a cached preflight keep working on the phone's main connection, which is exactly what window B's second dialog shows.
  - The Android has one path and no dialogs. The other machines on the same home connection were never affected.
- **Confidence.**
  - High that the backend is not involved.
  - High for the mechanism in window B's second dialog, and consistent in the other two.
  - Moderate on why the iPhone's second path stalls (weak Wi-Fi with Wi-Fi Assist, or cellular).

  Two things are out of reach: Cloudflare's logs, which would show whether those preflights ever reached Cloudflare, and the phone's own network state.

## Keep-alive and header timeouts (your item 3)

- **Node:** R's `server.js:819` calls `app.listen(PORT, "0.0.0.0")` with no overrides. Node 22's defaults therefore apply: `keepAliveTimeout` 5 s, `headersTimeout` 60 s, `requestTimeout` 300 s.
- **Railway** (specs and limits): "Idle HTTP/1.1 connections are closed after 60 seconds between requests", which "does not apply to HTTP/2". Requests can run for up to 15 minutes while data flows, and are closed after 5 minutes with none. The keep-alive between Railway's edge and the app is not documented.
- **Why this doesn't apply here:**
  - The phone's reusable connection is to **Cloudflare**, not to Railway, so neither Railway's idle timeout nor Node's keep-alive governs it.
  - A Node-versus-proxy keep-alive mismatch fails fast, as a 502 at Railway's edge with an `upstreamErrors` entry. There were none in the 2 h 50 min read.
- I recommend no keep-alive change for this issue.

## `/health` and the workers (your item 4)

There is no continuous `/health` record. The reads inside the windows all returned `200`:

| Time | Client | Duration |
| --- | --- | --- |
| 14:29:33 | Ubuntu `curl` 8.5.0 (as on this server) | 52 ms |
| 14:36:48 | macOS `curl` 8.7.1 | 68 ms |
| 14:36:57 | PowerShell | 112 ms |
| 15:02:47 | Ubuntu `curl` 8.5.0 (as on this server) | 65 ms |
| 19:11:33 | macOS `curl` (most likely the iMac), during the first window-B dialog | 53 ms |
| 19:12:06 | the iPhone's Try again | 57 ms |

- **Workers:** the application log shows all 12 essential workers completing about every 2 minutes (31 runs in window A, 55 in B), none halted. The media-cleanup heartbeat ran every 15 s, and the observer and drift scans ran clean.
- **Readings outside the windows:** round 4's P0 at 16:12Z and its end check at 16:18Z read `/health` ok with 14/14 workers.
- **Railway's status page** shows only today's build pause (from 17:03Z); "services that are already deployed and running are not affected".

## Is a backend change needed?

**No.** Nothing on the API side was slow, failing or saturated, and the requests that timed out never reached it.

The one server setting on this path is the preflight cache. It is already at WebKit's maximum: the server sends 600, and WebKit's source caps it at 600 s. Raising it would not reduce the iPhone's preflights.

**Options outside the backend, for your decision:**

1. **Phone check:** see whether the dialogs stop with Wi-Fi Assist off (Settings → Cellular → Wi-Fi Assist), or with the phone kept on a strong Wi-Fi signal. This is a phone setting, so it's yours to change or delegate.
2. **Client lane:** if the app's API calls went out without CORS, there would be no separate preflight connection to stall. Ways to do that include Capacitor's native HTTP, or serving the app from the API's own origin. Either would be a client change with its own cookie and CSRF review.
3. **Visibility:**
   - The app could record the URL and start time of any request that times out (its interceptor already classifies the error).
   - A valid read-only Cloudflare Analytics token would show whether such requests reached Cloudflare. The one on this server is invalid.

## Evidence

In [`iphone-timeouts-2026-10-20-evidence/`](iphone-timeouts-2026-10-20-evidence/):

- `summary.json`: per-window counts, statuses, the 499s, per-device and per-endpoint latency, the `/health` reads, other devices during the iPhone's silences, and API CPU and memory.
- `iphone-timeline-A-1438-1510.txt` and `iphone-timeline-B-1900-1930.txt`: every iPhone row with its time, the gap since the previous row, its network-path label, method, path, status and duration.
- `iphone-preflight-bursts.txt`: every iPhone preflight burst, with its idle gap and its IPv4/IPv6 order.
- `iphone-heartbeat-preflight-chain.txt`: the heartbeat beats with each one's preflight age.
- `tools/`: the read-only scripts.
  - `rq.mjs`: Railway GraphQL; refuses mutations.
  - `pull-http.mjs` and `pull-app.mjs`: page through the logs.
  - `evidence.mjs`: builds the files above. Its address-to-label map stays local.
  - `cf.mjs`: the Cloudflare attempt, GET and analytics only.

The raw logs, which contain client addresses, stay in the server session's scratchpad and are not committed.
