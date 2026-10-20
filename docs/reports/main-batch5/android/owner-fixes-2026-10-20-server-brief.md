# Brief for the server: read-only check of the iPhone's "Can't reach Rora" timeouts (2026-10-20)

The owner pastes this into a **direct** session with the server agent on rora-Server. Not the relay. **Read-only**: no deploy, env change, SQL write, restart or rollback.

---

**OWNER REQUEST (direct, read-only diagnosis).** Twice today the iPhone (account 28, the iMac's test phone) showed "Can't reach Rora — The connection timed out" on the Verse Hub. The app gives up on a request after **12 s** (`rora-frontend/src/axios.jsx`), and its connection modal then appears. The same hub requests normally take 0.4–1.7 s from the phone (`GET /rora/main/verses/hub`, `GET /rora/main/verses/metadata`). The request that failed isn't in the phone's resource timing, so we don't know whether it reached the API. I want to know whether the backend needs a change. If it does, we do it now; if not, nothing changes.

**Windows (UTC), from the iPhone's evidence:**
- **2026-10-20 about 19:05–19:25Z.** Two dialogs about 12 minutes apart; the second was closed at 19:23:33Z. A Verse Hub Retry around then ended in "Failed to load Verse Hub".
- **2026-10-20 about 14:40–15:00Z.** The same dialog appeared once during the round-3 R install checks, after the Saved checks.
- **For contrast:** the Android phone (account 30) uses the same API and showed no such dialog during its checks (18:10–19:48Z).

**Please check, read-only:**
1. **Railway logs of the API** (deployment `9df352ba`, R `1805fe28`) in those windows, for requests from account 28 or the iPhone's user agent:
   - any request that took **more than 10 s**, returned 5xx or 499, or was cut off;
   - especially `/rora/main/verses/hub`, `/rora/main/verses/metadata`, `/rora/main/verses/likes` and `/rora/main/presence/heartbeat`.
2. **If a slow request is there:** where the time went (a database query, an external call, the event loop, a lock, a cold path), and whether it repeats for other accounts.
3. **If nothing slow is logged at those times:** say whether the requests reached the API at all (gaps in that account's request log), and what Railway's HTTP and edge logs show. Check the Node server's keep-alive and header timeouts against Railway's proxy idle timeout. A stale reused connection that the proxy has closed can hang on an iPhone until the app times out.
4. `/health` and the workers during those windows, if recorded.

**Tell me in one short message:**
- what the logs show for each window;
- your conclusion: a backend cause (name it), a connection-level cause (name it), or nothing found;
- **whether a backend change is needed.** If it is, describe the exact change, its risk and how to verify it, but don't apply it: I'll grant it.

Write the findings to `docs/reports/main-batch5/server/iphone-timeouts-2026-10-20.md` on a docs-only branch `server/b5-timeout-diagnosis` and push it. End with the full absolute report path.

---
