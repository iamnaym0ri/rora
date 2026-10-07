# Worker wake behaviour and cost (M06.6)

## Measured (production, read-only)

| Measurement | Value | Source |
|---|---|---|
| Worker `adorable-analysis` setting | `sleepApplication: true`, a single `uvicorn` process, limits 3 GB / 2 vCPU | Railway service instance (2026-10-06 21:33Z) |
| Time awake, last 24 h | 150 of 289 five-minute samples non-zero (≈52%) | Railway metrics `MEMORY_USAGE_GB`, 300 s sampling, read 2026-10-07 |
| Memory while awake | mean 0.073 GB, max 0.094 GB | same |
| CPU while awake | mean 0.002 vCPU, max 0.004 vCPU | same |
| Wake-to-claim, job 23 | ≈2.8 s (n = 1) | Worker HTTP log + job claim timestamp |
| `/moderation/scan-media` total including wake | 3.2–4.1 s (n = 4) | Worker HTTP logs, 2026-10-06 |
| Queue wait before this change (60 s tick, 1 job) | 6–106 s (n = 8) | `moderation_media_jobs` |

## Cost of always-on

Railway list price, read 2026-10-07: RAM $10 per GB-month; CPU $20 per vCPU-month; egress $0.05 per GB.

- At the measured footprint (about 0.07–0.10 GB, ~0.002 vCPU), always-on costs about **$0.7–1.0 per month** for RAM plus about **$0.04 per month** for CPU.
- Today the worker is awake about half the day, so the extra cost of always-on is roughly **$0.5 per month**.
- Caveat: an embedding job loads the CLIP model lazily. Once loaded, the resident set can grow by roughly 1–2 GB; that is not measured here, because no embedding job ran in the window.
  - If CLIP stays resident, always-on could cost **$10–20 per month**.
  - Mitigation: keep the model unloaded after an idle period, or run screening in a separate small consumer process (same image, different start command). The worker workstream's dispatch design supports either.

## Recommendation (prepared, not applied)

1. Ship **wake-on-dispatch**: the API calls `/moderation/dispatch` right after admission. With today's sleep setting, latency then includes one cold start of about 3 s (measured n = 1). It does not include the 60 s tick.
2. Prepare, as a separate operator config step in the release package: set `sleepApplication: false` on `adorable-analysis`, together with a memory alert at 1.5 GB.
   - Apply it after measuring a week of post-release wake counts and resident memory.
   - Expected cost at the screening-only footprint: under $2 per month.
3. Report latency only from measurements after the release (Railway timings, plus device timings recorded by the device leads). No guarantee is stated here.
