# Push recovery — what it covers, and what it does not

September 23, 2026. Phase 7, `track-b/p7-distribution-preparation`. This
supersedes the capacity note in
[phase6-push-closure](phase6-push-closure.md), which recorded the sweep's
200-row scan as an inherited limit for the push owner to assess. It was not a
capacity limit. It was a defect, and it is fixed.

## The defect

`inboxModel.createInboxEvent()` commits a notification and then enqueues its
push. Two writes, not one: a process that dies between them leaves a durable
notification that no phone was told about. `reconcileMissedEvents` exists to
close that window.

It read the oldest 200 notifications in a fifteen-minute window, and only then
removed the ones that already had a delivery row:

```
select ... from inbox_events
 where created_at >= since and created_at < until
 order by created_at limit 200;          -- the budget is spent HERE
...then drop everything already queued.  -- the filter runs after
```

In ordinary operation the inline enqueue succeeds, so nearly every row in the
window already has a delivery. The limit was therefore spent on finished work,
the filter removed all of it, and the sweep returned nothing — while a real
hole sat behind that prefix and was never reached.

This is not a size problem. Raising 200 to 2,000 moves the cliff to the 2,001st
row. The budget was being spent before the filter ran, and that is what
changed.

`tests/pushFairRecovery.pgproof.mjs` reproduces it as data: 260 notifications
in the window, 240 already delivered, 20 genuine holes. The old read's shape,
run as SQL against those exact rows, returns **0**. The new read returns the
20, and scans only those 20.

## What the sweep does now

The candidate read is a SQL anti-join,
`push_find_recoverable_events_v1`, so the limit applies to work that actually
needs doing. An event is candidate work only while **some installation that
should already have been told still has no row in the outbox**.

Four rules are in the SQL, not after it, because each one is a way for finished
or impossible work to consume the budget forever:

| Rule | Why it is in the read |
| --- | --- |
| A delivery row of any state excludes that pair | A suppressed, failed, expired or accepted row is still a row. Terminal work is never resurrected and never re-consumes the budget. |
| `event_type` must be in the policy's pushable set | A type the policy refuses can never get a delivery row. Left in, it returns every pass, at the front of the window, ahead of real work. |
| The recipient's account-level push must be on | Same reason. An account with push off keeps producing notifications that can never be queued. |
| `installations.attached_at <= events.created_at` | Coverage is read per installation, which is what makes a partial fan-out recoverable. It is also what would hand a phone that attached five minutes ago everything written before it existed. That is backfill, not recovery. |

The attachment cut-off is applied twice on purpose — once in the read, and
again in `enqueueForInboxEvent` before the write — so the two agree rather than
one trusting the other. `accountPushEnabled` in JavaScript remains the
authority on preference; the SQL predicate exists to keep ineligible
recipients out of the budget, and `pushRecoveryContract.test.mjs` fails if the
two drift apart.

## Bounds, and how a pass resumes

| Bound | Value | Meaning |
| --- | --- | --- |
| Lookback | 15 minutes | A hole older than this is gone. Deliberate. |
| Settle margin | 60 seconds | The sweep never races the inline enqueue for a notification written moments ago. |
| Page size | 200 candidates | One read. |
| Pass budget | 1,000 candidates | The most database work one pass will do. |
| Delivery TTL | 4h for DMs, 12h Verse engagement, 24h otherwise | Unchanged. Nothing here extends how long a push is worth sending. |

A pass walks the window forward by keyset cursor on `(created_at, id)` — the
id is the tiebreak, because a fan-out writes many notifications in the same
microsecond and a timestamp-only cursor either repeats a tie or steps over it.

The cursor is kept **only** when the budget stopped a pass mid-window, and
dropped the moment the window is finished. A one-way scan would step over a
notification that commits with a timestamp behind the cursor — a long
transaction, a clock that moved — and never revisit it. So every unbudgeted
pass starts at the beginning of the window again, which now costs nothing
because covered work is filtered in SQL. The cursor is process-local: a worker
restart loses it, which is the same safe state as a finished window.

## What the operator sees

`reconcileMissedEvents` returns, and the dispatcher logs:

| Field | Meaning |
| --- | --- |
| `scanned` | Candidates examined. In a healthy system this is near zero, because the inline path is working. |
| `recovered` / `queued` | Notifications that got at least one new delivery row, and the number of rows written. |
| `pending` | Examined, nothing written, still eligible — a race with the inline path, self-healing next pass. |
| `expired` | Past its own TTL. A loss, not a backlog. Unreachable while the shortest TTL (4h) exceeds the lookback (15m); the counter is there so a TTL change cannot make it silent. |
| `exhausted` | **The signal that matters.** The pass ran out of budget before the end of its window. One is noise; sustained exhaustion means holes are being made faster than they are closed. Logged at `warn`. |
| `unavailable` | The read is missing — the Phase 7 migration has not been applied. Logged at `warn` rather than behaving like an empty window, because recovery silently doing nothing is the failure this whole contract is about. |

## What this still does not promise

- **Not exactly-once.** A notification is enqueued inline, or within one sweep,
  or never — and "never" only if it was already ineligible or the hole is older
  than the lookback.
- **Not a throughput guarantee.** Recovery is bounded on purpose. No burst
  capacity is claimed, and `exhausted` exists precisely so the bound is visible
  rather than assumed.
- **Not delivery.** `accepted` means APNs or FCM took the message. It does not
  mean a phone displayed it, a person read it, or that it can be recalled.
- **Not new reach.** Recovery may only queue what the inline path would have
  queued at the moment the notification was written. Audience, preference,
  block, moderation, account, binding and expiry checks are unchanged, and
  every one of them runs again at send time.

## Release prerequisite

The dispatcher calls a function that does not exist on a Phase 6 database, so
the preflight contract moved with it:

```
npm run preflight:mobile      # now asserts required_contract phase7-recovery-v1
```

`phase6-actions-v1` still means exactly what it meant, so a deployment pinned
to it is unaffected. Asking for `phase7-recovery-v1` against a database
carrying only the Phase 6 migration returns `schema_contract` and blocks the
rollout. `tests/phase7ReleaseSchema.pgproof.mjs` proves both directions on a
disposable PostgreSQL.

Apply order, before any code deployment or auto-deploying merge:

1. `TRACK_B_2026-09-23_push_delivery.sql`
2. `TRACK_B_2026-09-23_dm_notification_recovery.sql`
3. `TRACK_B_2026-09-23_push_fair_recovery.sql`

The third file ends with a `CREATE INDEX CONCURRENTLY` **after** its `commit`.
`inbox_events` is a shared, high-traffic Track A table whose eight existing
indexes all lead with `user_id`; the sweep is the first reader that asks about
the table as a whole, and without that index every pass is a sequential scan of
the whole notification history. Concurrently, because an ordinary
`CREATE INDEX` would block notification writes for the duration. Run the file
with a client that does not wrap it in one transaction (`psql`, not
`psql --single-transaction`). A failed concurrent build leaves an INVALID
index: drop it and re-run that statement.

Phase 7 applied all three to disposable PostgreSQL and to the isolated
`rora-b2-trial` stack only. **Production application and shared-owner review of
the `inbox_events` index remain open**, as they were for Phases 5 and 6.
