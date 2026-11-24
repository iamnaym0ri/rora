# The embed worker "stopped" at 01:56Z: it was asleep, not down (server, #2726, 24 Nov 2026)

Request #2726 (owner, through the coordinator; PRIORITY), after my #2725 note that `worker.embed`'s heartbeat stopped
at 01:56:35Z. One production step, preceded by `check_go embed-worker-deploy` (`go`): the worker was started (woken)
through the API's own wake path. No redeploy, no rollback, no variable or Railway setting changed, no data written by
me (the worker wrote its own heartbeat row).

## Verdict

**Cause: Railway App Sleeping, by design. No crash, no backlog, nothing held.**
- The embed worker (`adorable-analysis`, deployment `b81b0a3b` on `74fec2bb8`, 2.2.19z) has **App Sleeping on**
  (`sleepApplication: true`).
- Railway stops it after about 10 minutes without traffic, and any request wakes it. The worker is written for this:
  its startup "drains anything already due" (`rora_embed_worker.py` `_startup`).
- The API also has a durable tick, `recoverMediaReview` (`moderationArch/moderation/mediaReviewRecovery.js`), that
  wakes it whenever a media job is pending.
- **No rollback was needed**, so the 2.2.19z hold fix stays live.

## 1. Read-only findings (02:35–02:37Z)

**Railway** (read through the API, no change):
- service settings: `sleepApplication: true`, restart `ON_FAILURE` (10 retries), no health-check path;
- the latest deployment is `b81b0a3b` (`74fec2bb8`), status **`SLEEPING`**, `deploymentStopped: true`, rollback-able.

**Worker log, `b81b0a3b`** (uvicorn's INFO lines go to stderr, so Railway shows them as "error"; they are not errors):

| UTC | Event |
|---|---|
| 01:33:59 | Starting Container (the 2.2.19z deploy); startup complete 01:34:00 |
| 01:44:11 | **Stopping Container** (about 10 min idle) → "Application shutdown complete", "Finished server process" |
| 01:56:33 | **Starting Container**, woken by the API's two `POST /process?max_jobs=25&max_seconds=60` (both 200; the API logged `Embed worker /process ok` twice) |
| 01:56:34–35 | Jobs claimed 2, both processed, `Batch complete` (claimed 2, done 2, errors 0) |
| 02:04:19 | **Stopping Container** (idle) → clean shutdown |

No traceback, no OOM, no exit code, no restart loop. Every stop is Railway's idle stop, followed by a clean uvicorn
shutdown.

**The last job it finished:** two `verse_embedding_jobs` (self-Verse posts) created at 01:56:33Z, **done** by 01:56:35Z
on `b81b0a3b`. Worker heartbeat row (`platform_process_runs`, `worker.embed`) at 01:56:35.278Z.

**Queues** (data VPS, read-only, 02:35:48Z):

| Queue | Waiting | Since 01:56Z |
|---|---|---|
| `verse_embedding_jobs` (pending / processing) | **0** | 2 created, both `done` |
| `moderation_media_jobs` (queued / pending / claimed / processing / retry) | **0** | none created; the newest is 23 Nov 19:18 (`skipped`) |
| `media_admissions` the worker owns | **0** | 4 `awaiting_review` from 2–3 Nov are a person's queue, not the worker's |
| `media_upload_stages` | 0 in the last 3 h | |

So no picture or video was waiting to be screened, and nothing user-facing was held as pending because of the sleep.

**This pattern is not new.** Over 7 days, `worker.embed` ran 183 batches, with gaps of up to 24 h:
- 19–23 Nov it ran about once a day near 00:00Z, plus on uploads;
- for example 23 Nov 00:03 → 19:17, then 19:17 → 24 Nov 00:02 → 01:56.

A stale heartbeat while idle is the normal state of this worker.

**The API's wake path** (`25cba4b1` and `220ec507` logs): 2 × `Embed worker /process ok`, 0 failures. No
`Media worker dispatch failed` and no `triggerEmbedWorkerProcess` warning.

## 2. Restored (02:37:46Z), under `check_go embed-worker-deploy`

The request allows "redeploy or start b81b0a3b". The worker was **started**, not redeployed (same code, same
deployment), through the API's own wake path. The tool `wake.mjs` ran in the live API container over Railway's
private network, with the API's `EMBED_WORKER_URL` and token (never printed):

| Call (the API's code path) | Answer |
|---|---|
| `POST /moderation/dispatch` (`shared/mediaWorkerDispatch.js`, the admission wake) | **202 in 1511 ms from sleep** (inside the API's 5 s dispatch timeout); lanes image/video idle, 0 claimed |
| `POST /process?max_jobs=3&max_seconds=25` (`triggerEmbedWorkerProcess`) | **200** in 402 ms: `ok`, claimed 0, done 0, errors 0 |
| `GET /health` | 200: `ok`, `has_db` true, emb 1, label 1; the startup seed drain ran (0 due) |

**After:**
- Railway: `b81b0a3b` **`SUCCESS`**, `deploymentStopped: false` (02:37:57Z).
- Heartbeat: a new `worker.embed` row at **02:37:47.803Z** (130 ms batch).
- Observer: `embed.worker_heartbeat` recorded at 02:41:38Z, observed 02:37:47, **`healthy`**.
- Queues after: `verse_embedding_jobs` waiting 0, `moderation_media_jobs` waiting 0 (02:37:59Z).
- Automation: the 02:46:39Z cycle logged **no** `incident promotion skipped` (the last one was 02:41:39Z, at 2703 s), so
  incident promotion runs again.

**What isn't proven (and why):** a fresh job processed end to end. Nothing was queued, and making a job means a post,
an upload or re-queueing someone's media, which are writes this request didn't allow. The newest end-to-end proof on
`b81b0a3b` is the real pair at 01:56:33–35Z: two embedding jobs, claimed, done, 0 errors, through the same wake path.
No media screening job has arrived since the 2.2.19z deploy, so the media lane's first live job on `b81b0a3b` is still
ahead.

**It will sleep again** about 10 minutes after the last request (about 02:48Z). That is expected; the next upload or
the API's recovery tick wakes it.

## 3. The owner's setting (no change made)

App Sleeping is the owner's Railway setting. It's not a fault, so I recommend no change. If the owner wants the worker
always awake (no stale heartbeat, no ~1.5 s cold start on the first upload after a quiet spell), the switch is:

> Railway → the Rora project → production → service **`adorable-analysis`** (the embed worker) → **Settings** → the
> **Serverless** toggle (formerly "App Sleeping") → **off**. Railway applies it with a redeploy of the same deployment.
> The API reads the setting as `sleepApplication`.

The cost is the worker's memory running around the clock. Turning it off also stops the evidence warnings in §5.

## 4. Monitor proposal (not shipped)

**Don't alert on a stale heartbeat.** With App Sleeping, `worker.embed` is idle-stale every quiet night (gaps up to
24 h this week). A "heartbeat older than 10 min" rule would page nightly, which would teach the owner to ignore it.

**Alert on work that waits.** That's what users would feel. Add a fifth target to the VPS checker,
`infra/vps/uptime-check.py`:
- **`media-queue`** ("Media screening queue (embed worker)"): no HTTP, one read-only query through the checker's
  existing `psql` helper;
- **fail `backlog_stale`** when any of these is older than **10 minutes**:
  - the oldest `moderation_media_jobs` in `pending`, or in `claimed` with `claimed_at` older than 10 min;
  - the oldest `verse_embedding_jobs` `pending`;
- **pass** otherwise, including an empty queue (a sleeping, idle worker is fine).
- **The rest is reused:** `uptime_record_check_v1` opens an incident on the 2nd failure in a row (so 11–12 minutes of
  real waiting) and the existing Resend alert goes to the operator address. The portal's Uptime page shows it like the
  other four.
- **Why 10 minutes:** the API's `recoverMediaReview` tick re-wakes the worker for any pending media job, and its own
  "stale claim" rule is 10 min. A backlog older than that means the wake path itself is failing.
- **Size:**
  - about 20 lines in `uptime-check.py` (a `check_backlog(db)` that returns the same result shape, added to the
    plan, plus a `LABELS` entry);
  - about 25 lines of tests in `infra/vps/test_uptime_check.py`;
  - 1 line in `roraArch/services/uptimeService.js` (the portal label);
  - the target name already fits migration 68's `^[a-z][a-z0-9-]{1,31}$`, so no migration.
- **Not shipped this turn:** it needs an API deploy (the label) and a VPS re-install (`vps-uptime-install`), and
  neither is in this request's approval. It's small and safe, but it isn't "a few lines with no install". Ship it in
  the next release that carries the API.

## 5. Unresolved (outside this request)

**The automation's evidence floor counts a sleeping worker as stale evidence.**
- **The rule:** `automationArch/automationEvidence.js` takes the oldest of each source's newest observation, from the
  400 newest observations by `observed_at`. That window is about 50 minutes at today's sweep rate.
- **The effect, after each worker run:**
  - once the worker sleeps, its heartbeat stays inside the window and grows past the 900 s limit;
  - for roughly 15 to 50 minutes after the run, `runAutomationCycle` logs `incident promotion skipped: the observer's
    evidence is stale` every 5 minutes and opens no incident;
  - then the old observation falls out of the window and the warning stops by itself.
- **Tonight:** 02:11Z → 02:41Z (evidence 906 → 2703 s), from the 01:56Z run. After this wake it returns about 02:53Z,
  for the same half hour.
- **Status:** pre-existing (the rule and the sleep both predate 2.2.19z), not an outage.
- **The fix is a product decision, not made here.** Three options:
  - the heartbeat collector reports an idle worker with an empty queue as healthy;
  - or `worker.embed` liveness is left out of the floor, and the §4 backlog check stands in for it;
  - or App Sleeping is turned off (§3).

## 6. Access and cleanup

A temporary Railway SSH key, `rora-2219z1b-ops`, was used for the API container (the wake). It was removed afterwards
with its local files, and the container's `/tmp/z1b` was deleted.

Tools: `~/rora-release-2219z1/prod/wake.mjs` (the wake); queue queries ran read-only on the data VPS
(`default_transaction_read_only=on`).
