# I-7: historical inbox-list stall correlation

**Finding: device observation preserved; cause undetermined; no server-side twelve-second request was found.** This is read-only investigation, not reproduction, a fix or a physical acceptance pass.

The published iOS preflight reports three account-28 inbox openings between `2026-10-06T02:34:46Z` and approximately `02:36:40Z` that stayed on the skeleton until the 12-second client timeout. Its instrumented XHR ended with status 0 after 12,003 ms; a parallel unread-count request reportedly completed in 944 ms. Later iOS measurements report 12/12 list requests in 1,042–1,251 ms. These are device-lead observations from C4, not server measurements. The committed excerpt retains the exact published account, timing and source qualifications.

I queried only existing Railway edge/runtime records for `02:34:20Z <= timestamp < 02:38:55Z`, covering the prior healthy probe, reported incident and later samples. No ordinary API request, login, phone action, inbox action, fixture or session operation was generated. The existing expired root session was not rechecked. Source reviewed remains the live incident source `4a2f0b542090ffe3f48935fae3b676febff0ebe4`; the unrelated incoming repair is not presented as an I-7 fix.

## Retained observations

Railway API deployment `921fc395-bfff-4e42-8a56-9e0360863dc2` identifies source `4a2f0b542090ffe3f48935fae3b676febff0ebe4`, created at `2026-10-05T21:45:06.151Z` and successful at `21:46:13.012Z`. No deployment transition is implicated by these records.

The bounded read returned 101 edge records and 144 runtime records, below the 1,500-record cap. The sanitized artifact retains the 38 edge rows for the exact inbox list/count routes: 15 list requests and 23 unread-count requests. No query values, client addresses, full user agents, raw logs or content are emitted. The provider's recorded paths did not expose `filter` or `limit`, so list-50 and list-100 cannot be separated from this source.

| Observation | Railway timestamp | Recorded result |
| --- | --- | --- |
| Prior iOS-family list request | `02:34:23.094269356Z` | 200, 1,103 ms |
| Inbox list inside the reported `02:34:46Z–02:36:40Z` interval | — | No retained matching edge row |
| iOS-family unread-count during that interval | `02:35:28.432343317Z` | 200, 699 ms |
| Android-family unread-count during that interval | `02:35:44.976437783Z` | 200, 545 ms |
| iOS-family unread-count during that interval | `02:36:28.519463716Z` | 200, 745 ms |
| First subsequent iOS-family list request | `02:36:51.834936832Z` | 200, 1,009 ms |
| Next iOS-family list request | `02:36:52.913266562Z` | 200, 923 ms |
| Twelve later iOS-family list requests | `02:38:12.202942084Z–02:38:45.350134499Z` | All 200; 870–1,028 ms, median 944 ms |

All 15 retained list entries have empty upstream-error/response-detail fields. They show HTTP/2 downstream and HTTP/1.1 upstream. Railway's timings and the phone's end-to-end timings cover different portions of the path and are not interchangeable. The approximate iOS recovery time does not precisely equal the first subsequent Railway list timestamp; there is no request-ID join that resolves that difference.

Runtime records contain 100 request completions, none above 1,102 ms and none with a recorded warning/error in this bounded interval. Their serialized request objects have neither route nor authenticated account; the request IDs also do not match the edge IDs. Therefore these completion durations are deployment-wide supporting context, not proof that the three reported iPhone requests reached this API or completed successfully. The remaining records are ordinary structured runtime observations; no unrelated payload was extracted.

## What can and cannot be concluded

The available origin/edge records do not show a twelve-second inbox-list handler, a 429 response or a failed list response in the incident interval. They corroborate that unread-count traffic reached the service and that list requests were completing normally afterward. They do not establish that every client attempt reached the Railway edge or that retained logging is an exhaustive record of failed transport attempts.

No authenticated account field exists in the available edge projection, and the device evidence supplies no shared per-request ID. An iOS-family user agent is not proof of account 28. Clock/rounding differences and client/Cloudflare/WebView activity before the Railway origin remain unresolved. Absence of a list row points the next investigation toward whether the attempted request reached the origin, but does not identify WebKit, a client interceptor, Cloudflare or a network component as the cause.

Static source review confirms `GET /inbox/v2` has `requireAuth` and no route limiter. List presentation performs identity/avatar enrichment that unread-count does not; that code-path difference alone is not evidence of an enrichment stall. No new independent production probe was sent to test a hypothesis, and no speculative code change was made.

If I-7 recurs during an authorized window, pause that case and preserve the phone's exact request start/abort times, network-stage evidence and existing response/request identifiers, without bearer values. Correlate that same numbered action with the bounded server collector. Preserve the skeleton/error/retry UX observation separately. Continue independent authorized cases; do not silently mark this historical symptom fixed by the friend-request repair or by later successful samples.

## Evidence and status

- `phase8b-main-physical-preflight-server-2026-10-05-evidence/i7-ios-published-observation.json`: exact relevant published iOS observation, C4/iOS merge and source qualifications.
- `phase8b-main-physical-preflight-server-2026-10-05-evidence/i7-historical-log-correlation.json`: sanitized bounded Railway evidence, source pin, caps and attribution limits.

Status: **`I7_OBSERVED_NOT_REPRODUCED_CAUSE_UNDETERMINED`**. No production change, root retry, phone traffic or watcher was started by this investigation.
