# C7 latency attribution — retained phone uploads

Measured from existing production metadata at 2026-10-08T21:34:31Z. No new media, provider requests or configuration changes. The Oct7 in-pass polling and fast drainer optimization is already deployed; its existing adapter/race/restart tests carry forward.

The seven requested/new video examples took **11.62–24.14 s from admission to release**. Delay is mainly provider submission plus analysis/polling, with a smaller wake/claim term. No new scheduler regression is demonstrated. Large 9.4–11.6 MB clips spend 9.71–13.94 s between reservation and operation persistence before the result wait. That interval includes upload, credential/network work and persistence; it cannot all be attributed to Google analysis.

## Database-clock stages (seconds)

All columns below use the same PostgreSQL clock. Reservation is the first screening row creation; operation persistence follows provider submission; result persistence follows a complete, coverage-checked response. The last column is additional delivery-effect work after release.

| Message | Bytes | Claim wait | Claim→reservation | Reservation→operation | Operation→result | Result→release | Admission→release | Release→outbox done |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 288 | 346789 | 1.058 | 1.548 | 1.086 | 15.391 | 0.177 | 19.260 | 0.762 |
| 290 | 177992 | 1.012 | 1.285 | 0.605 | 15.298 | 0.194 | 18.394 | 0.578 |
| 296 | 674398 | 2.974 | 1.621 | 1.260 | 9.521 | 0.185 | 15.561 | 1.356 |
| 298 | 638058 | 2.959 | 1.689 | 1.237 | 5.543 | 0.188 | 11.616 | 1.175 |
| 300 | 9414263 | 1.026 | 1.529 | 9.713 | 9.515 | 0.197 | 21.980 | 1.226 |
| 305 | 9414345 | 2.704 | 1.793 | 11.280 | 8.170 | 0.196 | 24.143 | 1.066 |
| 308 | 11635410 | 1.063 | 1.756 | 13.943 | 6.816 | 0.195 | 23.773 | 0.410 |

Worker object-fetch measurements are 0.187–0.484 s for these new clips. They overlap claim→reservation, so are not added again. The container probe reports 0 ms after integer rounding; this is not proof of zero work. Final video `providerSubmitMs` is null because inline completion replaces the interim submit result. Pure provider compute time and exact completion-to-next-poll delay were not retained; prior synthetic adapter timings are useful context, not measurements of these phone clips.

## Exact same-owner reuse

| Message | Original result digest matches | Admission→claim | Claim→release | Admission→release | Release→outbox done |
|---|---|---:|---:|---:|---:|
| 295 | 9dc0f6d83a6e… / owner 30 | 2.793 | 1.431 | 4.224 | 1.369 |
| 301 | 60f95dd4e2b1… / owner 28 | 2.674 | 1.449 | 4.123 | 0.465 |
| 302 | 5bbac1d5703c… / owner 28 | 2.227 | 1.614 | 3.841 | 0.800 |
| 303 | 5bbac1d5703c… / owner 28 | 2.558 | 1.763 | 4.321 | 1.282 |
| 304 | 5bbac1d5703c… / owner 28 | 2.738 | 1.693 | 4.431 | 1.142 |
| 309 | 67a294b4584a… / owner 28 | 2.332 | 1.686 | 4.018 | 0.588 |

The historical screening result timestamps precede these admissions. Reuse avoids a new provider operation, but still performs admission, worker wake/claim, authorized object read, digest/policy/coverage checks and release. Cross-owner reuse is not introduced. Messages302–304 are known deliberate/tool-driven extra submissions with distinct operations, not idempotency duplicates.

## Client, release and push boundaries

Android's recorded send-response durations were 2.0 s for288 and1.4 s for290; its observed release lag was2.1/1.7 s after correcting using its measured Date-header offset (server1.56–2.13 s ahead, mean1.85). Those request durations combine phone upload and server work; they are not added to a mixed-clock timestamp subtraction. iOS reported1.9 s to the201 for296, and a player19.6 s after admission. Its clock offset was not measured per sample, so an exact server→iPhone visual latency is not claimed.

For307/308, release outbox finished0.609/0.410 s after release; APNs accepted at +2.974/+2.227 s. Each has one inbox event and one accepted APNs delivery, one attempt. Device presentation is separate owner/iPhone evidence:307 banner;308 quiet update; warm tap opens DM2. Recipient-display timestamps precise enough for additional subtraction are unavailable.

## Worker sleep tradeoff — unchanged

Warm samples288/290/300/308 have admission→claim around1.01–1.06 s. New worker boot timestamps near the296/298/305 admissions accompany2.70–2.97 s claim waits; reused videos301/302 also pay wake/claim cost. This is consistent with cold wake adding roughly1–2 s relative to these warm observations; it is an observational comparison across different clips, not a controlled A/B. The prior2.8 s wake observation (n=1) is carried as context.

Keep `sleepApplication:true` for C7. Always awake could reduce the first-send wake term, but would not remove provider submission/analysis or the ~1 s warm path. The older ~$1/month estimate is not a current quote and assumes a small screening-only footprint; loaded embedding-model residency can cost more. Before any later operator change, collect sustained memory/CPU residency and wake counts, then price the measured increment. No pricing or cost guarantee is made here.

No further latency code is added to C7 from this evidence. Keep the30 s inline polling cap, coverage checks and persisted-operation restart behavior; increasing polling cannot shorten the large submission interval. Next controlled device windows should record the lead's clock offset and actual accepted message first, then attach bounded server metadata to that identified message.

Sources: `read-only-correlation.json`, derived `latency.json`; `embed-worker/screening_store.py` (database-clock writes); `safety_providers.py` (submission/poll semantics); Android media-window brief on14a5946512be98a7df7b8e62d61a9cf455e03b2b; iOS C6 acceptance report onb3406d0285e609379c8b64f65da92d1d7592183c; prior `media-safety-latency-review-2026-10-07.md`.
