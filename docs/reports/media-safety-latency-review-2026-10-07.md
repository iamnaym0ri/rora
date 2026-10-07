# Media safety: avoidable queue and polling delays (2026-10-07)

**Question (coordinator):** which waits between a send and the recipient seeing held media can be removed, without releasing anything before its decision? Faster polling can shorten the wait after Google finishes. It cannot shorten Google's own processing.

**Answer:**
- Two waits were avoidable inside this work, and both are changed:
  - the video re-poll granularity, the largest;
  - the API's pickup of a worker release.
- One more is avoidable but belongs to the operator: the worker's cold wake.
- Everything else is either Google's processing time or not specific to media.
- Media stays held until a decision. The decision is made only on a finished operation with complete coverage, exactly as before. Proofs cover this, including a person acting during the worker's wait.

## The chain, stage by stage

| Stage | Before | After | Avoidable? |
|---|---|---|---|
| API → worker wake (`/moderation/dispatch`) | 150 ms debounce + one HTTP call | unchanged | no (already prompt) |
| Worker asleep (`sleepApplication: true`) | cold wake ≈ 2.8 s (n = 1) on the first media after idle; awake ≈ 52% of the day | unchanged | **yes, operator config:** `sleepApplication: false` (≈ $1/month at the measured footprint; WORKER-WAKE-AND-COST.md) |
| Image check (Vision) | one pass: read, rendition, Vision 0.1–0.9 s, decide | unchanged | no |
| Video submit (`videos:annotate`, inline bytes) | ≈ 0.5 s for a 26 KB clip; grows with clip size | unchanged | no |
| **Google's processing** | 4.3–18.1 s measured for the *same* 3 s clip (5 live runs) | unchanged | **no:** this is the floor |
| **Video re-poll after Google finishes** | each poll was a full queue pass: a database retry of at least 5 s (`retry_after ≥ 5`, whole seconds), then claim, re-download the whole object (≤ 12 MiB), re-probe, poll. Up to 5 s late (10 s later in the 120 s band), plus the pass overhead | the pass keeps polling the persisted operation itself: 1 s steps for 10 s, then 2 s, then 3 s, for up to 30 s. Past that, back to the queue cadence as before | **yes, changed** |
| Worker decision → database release | one transaction | unchanged | no |
| **API release drainer** (outbox → doorbell, inbox, unread, push job) | 2 s tick while media is pending (0–2 s, about 1 s average) | 1 s tick (0–1 s, about 0.5 s average) | **yes, changed.** LISTEN/NOTIFY isn't usable through the transaction pooler |
| Push delivery | push dispatcher loop, 5 s (`RORA_PUSH_DISPATCH_INTERVAL_MS`) | unchanged | not media-specific: the same for every DM; operator knob |
| Recipient's open conversation | realtime doorbell, then reread | unchanged | no |

## Measured live (real Video Intelligence, the same harmless 3 s synthetic clip)

| | Google processing | Submit → result seen by the worker | Extra wait | Whole check |
|---|---|---|---|---|
| Before, run 1 | not recorded | — | — | 11.3 s (2 polls at the 5 s cadence) |
| Before, run 2 | 5.20 s | 5.39 s (the 5 s poll happened to land just after) | 0.19 s | 6.2 s |
| After, run 1 | 18.13 s | 20.05 s | 1.92 s | 20.9 s |
| After, run 2 | 6.95 s | 7.40 s | 0.46 s | 8.2 s |
| After, run 3 | 4.28 s | 5.04 s | 0.75 s | 5.9 s |

- "Extra wait" includes the ≈ 0.5 s upload. Before, it was bounded only by the 5 s cadence (expected ≈ 2.5 s, worst ≈ 5 s, more in later bands), and each extra poll in production also re-downloaded and re-probed the object. After, it is about 0.5–1.9 s.
- Google's variance (4.3–18.1 s for an identical 3 s clip) is now the dominant term and can't be reduced here.
- These runs time the adapter path. They do not include the worker's object download or the API's drainer, which production adds once rather than once per poll.

## What changed (server branch)

**Worker, `safety_providers.VideoIntelligenceAdapter`:**
- After a submit or a poll, one pass keeps polling the *already persisted* operation for up to `RORA_VIDEO_INLINE_POLL_SECONDS`. The default is 30; 0 turns it off.
- Its decision is the same `_poll` evaluation, so nothing is released before a finished operation with complete coverage.
- A network or credential failure stops the wait and returns the pending result to the queue, as before. A worker that dies mid-wait resumes the persisted operation on the next pass, without resubmitting.

**Worker, `media_dispatch`:** the video lane is now 4 wide (`RORA_MEDIA_VIDEO_CONCURRENCY`, was 2). A waiting pass holds its slot, so a burst of videos is still submitted at once. Memory allows it: the limit is 3 GB, measured use about 0.1 GB, each clip at most 12 MiB.

**API, `mediaReleaseDrainer`:** the fast tick, used while this process has admitted media in the last 15 minutes, is now 1 s (was 2 s).

**No new configuration.** Both new variables are optional, with the defaults above.

## Proofs

**Adapter, 27/27 (5 new):**
- completes in the same pass about 1 s after Google finishes;
- a long operation goes back to the queue within the budget and resumes without resubmitting;
- an explicit clip is never released;
- a network failure keeps the operation;
- budget 0 is the old path.

**End-to-end on real migrations:** `video_e2e_pg` 8/8, including a new case where a clean clip is released in one pass.

**The race cases `integration_real_migrations_pg` 11/11 (d1–d3)** now land the person's action *during* the worker's in-pass wait:
- a hold is preserved, and the worker's late result is refused;
- a person's action on the subject is preserved;
- a person's clear releases once, and the worker gets `already_released`.

**The restart cases** still run the worker that dies after its submit; the next worker resumes the same operation.

**Totals:**
- Worker suite: 14/14.
- API:
  - release drainer tests 14/14;
  - media-safety vitest suites 76/76;
  - messaging rehearsal on the real schema 14/14.
- Legal artifact integrity: OK.

## Not changed, and why

- **Push dispatcher interval (5 s):** the same for every DM, not a media wait. It is an existing operator knob.
- **Worker cold wake:** an operator config decision (`sleepApplication`), already prepared in WORKER-WAKE-AND-COST.md. It is the largest remaining avoidable wait for the first media after an idle period.
- **The database's 5 s minimum retry:** kept. With in-pass polling it only applies to operations running longer than 30 s.
