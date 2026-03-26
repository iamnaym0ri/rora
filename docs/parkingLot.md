Yep. Here’s a **Codex investigation prompt** specifically for the **queued-but-worker-sleeping** problem.

Paste this into Codex exactly:

````text id="mi8wrt"
You are investigating a specific failure in the newly built Rora licensed-asset pipeline.

## Problem observed

The licensed asset cron ran successfully.
Rows were inserted.
Assets show status like `queued`.
But the Python embedding worker is still sleeping / not processing the queued asset jobs.

So the current state is:

- fetcher / ingestion appears to work
- queueing appears to work
- worker processing does NOT appear to start automatically

Your job is to determine exactly why the automatic handoff is failing.

Do NOT implement fixes yet.
Do NOT patch code yet.
Do NOT make assumptions.
Investigate the real handoff path and identify the root cause precisely.

---

## What I want you to determine

I need the exact answer to this question:

### Why are seed assets being queued but not automatically processed by the worker?

I want you to inspect both the code and the runtime assumptions and tell me which of these is true, or if something else is true:

1. The fetcher never triggers the worker after queueing
2. The fetcher does trigger the worker, but the URL/token/env is missing or wrong
3. The worker is supposed to poll the DB, but poller mode is disabled
4. The worker is serverless/asleep and therefore cannot poll automatically
5. The worker was updated for seed jobs in code, but the claim query/status logic is wrong
6. The queue statuses inserted by the fetcher do not match what the worker expects
7. The worker is reading the wrong table / wrong status / wrong entity type
8. The worker changes were not actually deployed or are not active
9. The cron writes asset rows but not valid queue rows
10. Something else is blocking the handoff

---

## Key suspicion areas to inspect

### A. Fetcher code
Inspect the licensed asset fetcher and determine:

- Does it only insert into `verse_seed_assets` and `verse_seed_embedding_jobs`?
- Does it attempt to wake or trigger the worker after queueing?
- If yes, what exact code path does that?
- What env vars does it require for worker triggering?
- Does it call an HTTP endpoint like `/process`?
- Is that call conditional?
- Is it swallowed in a try/catch?
- Could it silently fail without failing the cron?

Search especially for:
- `EMBED_WORKER_URL`
- `EMBED_WORKER_TOKEN`
- `/process`
- `max_jobs`
- `max_seconds`
- any fetch/axios call to the worker
- any post-enqueue hook

### B. Worker code
Inspect the Python embedding worker and determine:

- Does it support `verse_seed_embedding_jobs` at all in the deployed code path?
- Is it polling continuously, or only processing when hit via HTTP?
- Is there a `RUN_POLLER` or equivalent flag?
- What does it claim from the DB?
- What statuses does it look for?
- Does it expect `pending`, `queued`, or something else?
- Does it update status in the same table that the fetcher writes to?
- Does it process seed asset jobs and post jobs through separate claim paths?
- Is there any status mismatch between what the fetcher inserts and what the worker claims?

### C. Status mismatch investigation
This is important.

The observed asset rows show `queued`.

You need to verify:
- whether `queued` is in `verse_seed_assets.status`
- whether `verse_seed_embedding_jobs.status` is also `queued`
- what exact statuses the worker claim query uses
- whether the worker is expecting `pending` but the fetcher is writing `queued`
- whether the wrong table status is being inspected in logs/UI

This could be the whole bug, so check it directly.

### D. Deployment/runtime mode
Determine how the worker is expected to run in production:

- always-on poller?
- HTTP-triggered process worker?
- scheduled worker?
- serverless sleep/wake?

Then determine whether the intended runtime mode actually matches the code.

For example:
- if the worker is serverless and sleeps, poller mode is meaningless
- if the worker is HTTP-triggered, fetcher must explicitly wake it
- if the worker is supposed to be always-on, sleeping means misconfiguration

### E. Live environment/config assumptions
Inspect env variable usage in the code and tell me exactly what the automatic handoff requires.

I want the precise list of env vars needed for:
- fetcher to connect to Supabase
- fetcher to wake worker (if applicable)
- worker to connect to Supabase
- worker to run in poller mode (if applicable)

If the automatic chain depends on env vars that are likely missing from the cron service or worker service, call that out explicitly.

### F. DB queue truth
Inspect the code assumptions around the DB and tell me:

- what table the worker actually claims from
- what statuses it claims
- what table the cron inserts into
- whether those are truly aligned
- whether the worker expects jobs in `verse_seed_embedding_jobs` or some other table shape

---

## Concrete things to inspect

Search these files / areas specifically:
- `backend-logic/scripts/licensedAssetFetcher.js`
- `embed-worker/rora_embed_worker.py`
- any shared env/config helpers
- any worker wake helper functions
- any existing process endpoint routes or handlers
- any code that writes to `verse_seed_embedding_jobs`
- any code that claims from `verse_seed_embedding_jobs`

Also inspect any config or deployment docs/code that show:
- how the worker is expected to be started
- whether it is poll-based or HTTP-triggered
- what its default runtime behavior is

---

## Use the current runtime evidence

The current real-world symptom is:
- cron succeeded
- rows exist
- assets show `queued`
- worker remains asleep

Use that as ground truth.
Do not explain it away with architecture theory.

---

## If live DB/runtime inspection is available, verify these immediately

If you can inspect the live DB or logs, verify:

### 1. asset status counts
```sql
select status, count(*)
from verse_seed_assets
group by status
order by status;
````

### 2. job status counts

```sql
select status, count(*)
from verse_seed_embedding_jobs
group by status
order by status;
```

### 3. recent jobs

```sql
select *
from verse_seed_embedding_jobs
order by created_at desc
limit 20;
```

### 4. recent feature rows

```sql
select *
from verse_seed_asset_features
order by updated_at desc
limit 20;
```

### 5. latest assets

```sql
select id, source_platform, status, created_at, processed_at
from verse_seed_assets
order by created_at desc
limit 20;
```

Use these only if runtime/DB inspection is available. If not, infer from the code carefully.

---

## Output format

Return a report with these exact sections:

# Seed asset worker handoff investigation

## 1. What is currently working

* what the cron successfully does
* what tables/rows it writes

## 2. What is failing

* exact missing step in the handoff

## 3. Fetcher findings

* whether it tries to wake the worker
* exact code path
* required env vars
* any silent failure risk

## 4. Worker findings

* runtime mode
* whether it polls or requires explicit triggering
* exact queue claim logic
* exact status logic
* whether it supports seed jobs properly

## 5. Queue/status alignment findings

* what statuses are inserted
* what statuses are claimed
* whether there is a mismatch
* whether the wrong table/status is being observed

## 6. Most likely root cause

Pick the most likely cause and explain why it matches the real symptom.

## 7. Secondary contributing issues

List any other issues that would still need fixing even if the main issue is resolved.

## 8. Exact fix recommendation

Do not implement it yet.
Just state the exact change needed:

* fetcher-triggered wake call
* worker poller config
* status alignment fix
* env var fix
* deployment fix
* whatever is actually correct

## 9. Minimal verification plan

After the fix, what exact observable evidence should confirm it worked?

---

## Final rule

Do not return a vague summary.
Trace the actual path and identify the exact missing link.

```

This should force Codex to stop philosophizing and actually figure out whether the issue is:
- no worker wake call,
- wrong envs,
- wrong queue status,
- or the worker living in a permanent nap state like a spoiled cat.

When it comes back, paste the report and I’ll tell you the actual fix fast.
```
