# R6 — the privileged live path: mechanism and measured latency

**Date:** 6 September 2026 · **Phase:** R6

The brief asked for the actual mechanism to be recorded rather than asserted,
and for a measured latency rather than a claim. This is that record.

## What updates live, and what does not

Four things, and only four:

| Surface | Topic | Why it is live |
|---|---|---|
| Emergency state | `emergency` | A platform-wide switch thrown by another root operator changes what every screen means. |
| Automation posture | `automation` | A pause or a halted policy changes what the platform will do without anyone here pressing a button. |
| Runs needing an operator | `open_runs` | A scheduled operation on another instance can land `reconciliation_required` at any moment. |
| The run being watched | `run:<id>` | Its state is what the operator's reconciliation form is about; a stale one lands a reconciliation on a run that already moved. |

Everything else stays manual — but **manual is not immutable**, and every
screen now says when it last observed its data. The review queue is
deliberately excluded: it is worked through row by row, and a live feed into it
would reorder rows, drop the one under the cursor, move the scroll position and
discard selections. It gets a shared 60-second count of the same filtered set
instead, which announces that the queue has moved and leaves the decision to
reload with the operator. That poll stops while the tab is hidden, while a batch
is armed and while a row is open.

## The mechanism

### A durable row is not an event producer

`platform_emergency_state` changing notifies nobody. Neither does
`automation_runtime_state`, nor a run reaching `reconciliation_required`.
Adding an SSE route alone would have held sockets open and heartbeat them while
the state behind them moved — which is worse than no live path, because it
looks like one.

Three producers, each covering what the others cannot:

1. **Direct emits** from the privileged mutation paths
   (`privilegeRouter.js` for emergency, `controlPlaneRouter.js` for automation,
   run execution and reconciliation). Immediate. Covers a change made through
   the portal, on any instance, via the bus.
2. **A bounded snapshot watcher** (`privStreamWatcher.js`). Covers what (1)
   cannot see: a change made by another server, by a scheduler, by the
   automation runner, or by an operator running SQL. **One** watcher per
   instance regardless of how many operators are connected; it polls only the
   topics somebody is actually subscribed to, and issues no queries at all when
   nobody is connected.
3. **The reconnect snapshot.** Every connect and every resync re-reads the
   authoritative state, so a gap of any cause closes on reconnection. `hello`
   carries `snapshotRequired: true` so a client author cannot mistake it for a
   snapshot.

### Why a poll and not `LISTEN`/`NOTIFY`

PostgREST is the only database access this codebase has from the API tier.
There is no `LISTEN`/`NOTIFY` path and no verified logical-replication consumer.
Building one for four rows would be a new operational dependency for a problem
three cheap reads solve. The poll's interval (`PRIV_STREAM_WATCH_MS`, default
3s) is the honest **floor for a change made outside the portal**, and it is
reported to the client in `hello` as `externalChangeLatencyFloorMs` rather than
being left for the reader to infer.

### Cross-instance delivery

`privStreamBus.js` follows `realtimeArch/realtimeBus.js` closely — same
`REDIS_URL`, same lazy connect, same bounded retry, same instance-id dedupe —
on its **own channel** (`rora:privstream:v1`) with its **own** `publishLocal`.
It does not share that module's channel because that one delivers into the
ordinary-user hub, and the cheapest guarantee that a privileged frame can never
land in a user connection is for the two to have no code path in common past
that point.

**Without Redis it degrades and says so.** No `REDIS_URL` means single-instance
fan-out. That is reported in `hello`, in `/stream/health`, and on screen as a
`single instance` marker beside the transport state — not hidden. On this
surface the operator who is silently stale is the one holding the emergency
controls.

### Authorization

Separate from `/rora/realtime` end to end: separate connection registry,
separate channel, separate authorization. A privileged session is a different
principal with a different lifetime and a different blast radius, and merging
the two would put one `authorizeTopic` in charge of both.

* Every topic is a member of a **closed set** with a fixed action requirement.
  An unknown topic is refused; a topic is never a string a client may invent.
* The tier is re-checked **before every send**, not only at subscribe time. A
  promotion or demotion between the two is precisely the window a
  subscribe-time-only check leaks through.
* A **re-authorization sweep** runs on a timer: a revoked session, an expired
  one or a changed tier stops delivery within one sweep. A session lookup that
  *fails* closes the stream — an unverifiable session is not an authorized one.
* Frames carry **state and invalidation, never authority**. Nothing on this
  stream grants a capability or commands an execution. An operator who received
  every frame it can send gains no permission they did not already have.
* No privileged database connection is exposed to the browser. The client
  refetches through the endpoints that enforce their own authorization; the
  stream only ever says "this changed".

### Transport

Standard SSE framing, but the client reads it with `fetch` and a
`ReadableStream`, **not `EventSource`**. `EventSource` cannot set request
headers, so the only ways to authenticate one are a cookie alone or a token in
the query string — and a credential in a query parameter ends up in access logs,
in `Referer`, and in every intermediary that records URLs. The `fetch` reader
carries `credentials: "include"` and the portal's CSRF header like every other
privileged request. Requested topics ride in a header for the same reason: a run
id is a record identifier.

The route is in `privPortalRouteAllowlist.js`, from which the dev proxy is
computed — a handler alone does not make a path reachable through the portal
mount, and the recon named drift between the allowlist, the proxy and the router
a critical risk class.

## Measured latency

`backend-logic/tests/privStreamIsolated.test.mjs` — two authorized sessions, a
real HTTP server, real SSE framing over real sockets, and no production
database, scheduler, provider call, kill switch or armed automation policy.

```
measured propagation to a second session: 1ms (target < 5000ms)
11/11 checks passed
```

The acceptance target is met with three orders of magnitude of headroom on the
direct-emit path. The honest qualifiers:

* **1 ms is the single-instance direct-emit path.** With Redis, add one
  `PUBLISH` round trip.
* **A change made OUTSIDE the portal** is bounded by the watcher's interval —
  3 s by default, not 1 ms. This is the number that matters for a scheduler or
  an SQL edit, and it is what `externalChangeLatencyFloorMs` reports.
* **The labelled fallback** (`PRIV_STREAM_FALLBACK_MS`, default 15 s) is
  degraded operation, not the same freshness claim, and the UI says so.

## Bounds

| Bound | Default | Env |
|---|---|---|
| Connections per instance | 200 | `PRIV_STREAM_MAX_CONNECTIONS` |
| Connections per actor | 4 | `PRIV_STREAM_MAX_PER_ACTOR` |
| Topics per connection | 8 | `PRIV_STREAM_MAX_TOPICS` |
| Queued frames per slow consumer | 32 | `PRIV_STREAM_MAX_QUEUE` |
| Connection lifetime | 30 min | `PRIV_STREAM_MAX_LIFETIME_MS` |
| Heartbeat | 15 s | `PRIV_STREAM_HEARTBEAT_MS` |
| Re-authorization sweep | 20 s | `PRIV_STREAM_REAUTH_MS` |

A slow consumer's backlog is **dropped and one `resync` sent** — not killed,
not grown. That is safe precisely because these are doorbells: the client
refetches and is immediately correct again.

Over the per-actor ceiling, the **oldest** connection is closed rather than the
new one refused: an operator whose tab crashed should not be locked out of their
own portal by the ghost of it.

## A heartbeat does not prove freshness

The two facts are shown apart, and this is the finding worth carrying forward:
a stream can be perfectly connected while the watcher behind it is failing its
poll. `Live` is the transport. `checked <time>` is when the data was last
confirmed. When the watcher reports `lastPollOk: false`, the UI says
*"connected, but the last state check failed — this may be out of date"*.

The delivery guarantee is shown as a **third**, separate marker. It was first
folded into the transport state, which was wrong twice: a healthy
single-instance stream read as broken, and the notice vanished every time the
socket blinked — so the limitation was least visible exactly when the connection
was least reliable.

## What live changes may not do

Verified in a browser (`verify-r6.mjs`, 20/20): a live change does not discard
what an operator is typing, does not move the scroll position, does not reorder
or drop a selected queue row, and does not reload a list on its own. A changed
list **announces itself and waits to be told**.

The active run keeps both its lifecycle and its effect state visible until it
reaches a state needing no further attention — a finished request is not
necessarily a closed or reconciled run.

## Two defects found while building this

* **The connection hub imported the auth service**, which pulls in the Supabase
  client at import time — so merely importing the connection registry opened a
  database client, and an isolated test of the delivery path could not be
  written without one. The session lookup is injected now; the hub carries no
  database dependency.
* **`dotenv` repopulates `REDIS_URL` at import**, so deleting it before the
  imports is not enough. A test that connected to a production Redis would be
  exactly the isolation failure this composition exists to avoid. It is deleted
  again after the imports, with a comment saying why.

Separately, the session-expiry countdown lived in `PortalShell` as a
`setNow(Date.now())` every second, re-rendering the whole tree — navigation,
workspace tabs, account block and the routed screen — sixty times a minute to
move one clock. It owns its own tick now. Enforcement is unchanged: the server
decides when a session is over.
