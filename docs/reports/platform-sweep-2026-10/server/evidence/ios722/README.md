# PS-FUNC-IOS-722 correlation (read-only, 1 Nov 2026)

The iMac (#1628) reported that one benign Only-me post was cancelled client-side after 12.004 s with no HTTP outcome. The post was from account 28 in Aesthetic Verse 1 (persona 1), with the caption `[sweep-test] iPhone R2.1 20261101` and a PNG, around 01:1x–01:2xZ on 1 Nov, on live R2.1.

| Question | Answer | Evidence |
|---|---|---|
| Did the request reach the API? | **No.** Only its CORS preflight did: `OPTIONS /verses/aesthetic/posts/create` at 01:14:16.898Z, 204 in 24 ms. **No POST to the route reached Railway's edge** between 00:50 and 02:10Z. | `railway-http-extract.json` (Railway HTTP log of the API service; all 390 rows of 01:05–01:45Z and 193 POSTs of 00:50–02:10Z were read, so the log is not truncated) |
| Was anything written? | **No.** From 01:13Z to the read at 02:32Z there are 0 media upload stages, 0 media admissions and 0 moderation media jobs. The persona's post list then answered 304 (unchanged) at 01:15:02 and 01:16:48Z. | `ios722-counts.mjs` and `ios722-counts-results.json` (audit role `rora_audit_ro`, one READ ONLY transaction, `sweep_audit.value_counts`: counts by state only, no row read). Positive control: the window from 00:50Z counts the Main DM stage of 00:53:15Z (1 published, 1 admission released, 2 jobs) |
| Did the API log anything for it? | No: the deployment log for 01:05–01:45Z has 899 info lines and none for a post create | Railway deploy log (not kept: info lines only) |
| Cloudflare edge | **UNKNOWN (owner supplies).** The O-7 token has no zone analytics permission. The owner can see in the Cloudflare dashboard (Analytics, or Security events) whether a POST to `/verses/aesthetic/posts/create` arrived around 01:14:17Z, and with which edge status | — |

**Authoritative outcome:** nothing was received and nothing was written. There is no post, stage, admission, job or held row for this attempt, so there is nothing to reverse on the server.

**Cause, as far as the server can see:** the preflight succeeded and the POST never reached the origin. The time went between the phone and Railway: either the client never finished sending the multipart body (or never sent it), or Cloudflare held the request body and the client gave up at its 12 s timeout first. **The API, its rate limit (`vpost` 5 a minute) and its upload limits were not involved.** No server fix follows from this evidence.

A shared-client follow-up is android's to decide: a 12 s total timeout is short for a mobile multipart upload through a proxy that buffers request bodies. This is a finding for android, not a server change.
