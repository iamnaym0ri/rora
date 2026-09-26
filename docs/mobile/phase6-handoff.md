> **Phase 6 closure:** [current corrections](phase6-push-closure.md) supersede the memory-only tap/read-receipt equivalence, absent DM producer and fail-open push eligibility described below. Unapplied push tables are nonfatal only for guarded push paths; account deletion requires migration-before-code. Historical Phase 5 evidence follows unchanged.

# Phase 6 handoff — Astra

Begin from the **complete Phase 5 tip**, including this handoff, the report and
the final legal-binding commit. The closing execution message records the full
tip; the [Phase 5 report](../reports/mobile-construction-phase-05.md) identifies
the implementation separately.

Phase 6 owns broad lifecycle and reliability work: interrupted sessions,
reconnect, durable drafts, reliable sends, performance. **Essential push
correctness stays in Phase 5** — do not reopen it. What follows is what Phase 6
touches, what it must not, and what is genuinely unfinished.

The standing rule continues to apply: finish architecture, code, configuration
and locally-supported checks now; hardware, provider consoles, signing, Mac and
real devices are Phase 8. Do not stop independent construction because they are
unavailable.

---

## 1. Lifecycle integration points

`NativePlatformBridge` is still the **single** owner of `appStateChange`,
`appUrlOpen`, `App.getLaunchUrl`, `backButton` and
`pushNotificationActionPerformed`. Phase 5 extended its `resume()` rather than
adding a listener; Phase 6 should do the same.

`resume()` now does four things, in this order:

```js
const user = await auth.refreshUser({ clearOnError: false });
if (user && !stopped) {
  resumeRealtime();
  void syncPush().catch(() => {});   // reconcile the binding; never prompts
  if (pendingTap) { …replay once… }  // a tap held across an auth gate
}
```

| If Phase 6 needs to… | Do this |
| --- | --- |
| add foreground work | extend `resume()`; it is already debounced by `resuming` |
| add background work | extend the existing `appStateChange` listener's `else` branch beside `suspendRealtime()` |
| tear down on account change | register with `nativeSessionBoundary.register()`, as the push controller does |
| know an account is established | `useAuth().accountState.status === ACCOUNT_STATUS.ACTIVE` |

**`syncPush()` never prompts.** It re-registers only where OS permission is
already granted. Only `enablePush()` — reached from the settings control — may
prompt. If Phase 6 moves or debounces `resume()`, keep that property: a
reconnect that asks for notification permission is a reconnect people deny.

**`syncPush()` is also what renews a bounded attachment** (90 days). If it
stops running on foreground, devices in regular use will silently age out of
push after three months. That is a real coupling between lifecycle work and
delivery, and it is the one to be careful about.

---

## 2. Replay and durability boundaries

Phase 6 owns durable drafts and reliable sends. Two stores already exist
nearby; neither is a draft store and neither should become one.

| Store | What it is | Do not |
| --- | --- | --- |
| `push_deliveries` | the outbox: one row per (notification, installation), with lease, attempts and terminal state | reuse it for anything that is not a push; it is purged with `inbox_events` |
| `pushTap.js` in-memory set | 50 tap references, so a duplicate navigates once | persist it. A durable version is a read-receipt store, which this deliberately is not |
| `linkDelivery` guard | 3 seconds, in memory, for OS link double-delivery | rely on it across a cold start; it does not cover one |

The push worker's claim/lease/backoff functions
(`push_claim_deliveries_v1` and friends) are a worked example of a leased queue
on this stack, including why they are SQL functions rather than PostgREST
calls. If Phase 6 needs a durable queue for sends or drafts, that shape and
`2026-09-02_self_verse_job_lease.sql` are the two precedents — please do not
invent a third.

---

## 3. Supported runtime limits

- **The worker is external.** Rora has no in-repo scheduler.
  `npm run push:dispatch:watch` is a service; `push:dispatch` is a cron pass.
  Multiple instances are safe.
- **Push is off.** `RORA_PUSH_ENABLED` is unset, so the worker claims nothing
  and no provider is reached. Any Phase 6 check that expects a push to move
  must set the flag and a fake transport, as
  `tests/pushDeliveryStack.pgproof.mjs` does.
- **An unapplied migration is handled, not fatal.** `isPushStoreMissing()`
  turns a missing table into an honest unavailable state rather than a 500 or a
  retry storm. Keep that if you touch these paths.
- **Enqueue never throws.** `createInboxEvent` calls it through a lazy import
  inside a `void (async () => …)` with its own catch, so a push failure cannot
  disturb a committed notification. The lazy import exists to avoid an
  initialisation cycle — the dispatcher pulls in the Verse and settings models,
  and `inboxModel` is deep in that graph. Do not make it static.

---

## 4. Unresolved Track A integration — the real dependency

The September 21 packet names three initial push categories. **Only one of them
has a producer.** This is the single largest piece of unfinished software in
the push story, and it is not Track B's to write.

### 4a. "request shipped" — no producer exists

`outreachDraftContract.DRAFT_STATUS.CLAIMED` is a **reserved placeholder for a
phase A2b that has no branch and no commit**; nothing writes it. The operator
"ships" today by pressing **Copy preview link** in `OutreachDraftsPanel.jsx`
and sending it by hand through a channel Rora cannot observe. There is no
shipped event, no status transition, and nothing for an adapter to adapt.

**What Phase 5 provides for whoever builds it:** nothing further is needed from
Track B. The moment a producer calls the existing

```js
emitPlatformNotice({ recipientId, title, body, targetType, targetId, navTarget, idempotencyKey })
```

the notification is written, gated, and **automatically queued for push** —
because the enqueue is at `createInboxEvent`, which every emitter already
passes through. No push-specific call is required and none should be added.

**Owner:** Track A, with the strategy owner, as part of A5's request lifecycle.

### 4b. "owner alerts" — data, no producer

`verseHealthService.js` says of itself: *"PURE READ. Nothing here writes."* Its
only importer is `audienceRoutes.js`. Founding-marker writes
(`foundingModel.setFoundingAt`) and Verse-linked feedback
(`feedbackService.submitFeedback`) emit no notification either.

The alerts the packet describes — owner inactive 7 days, weekly actives down
>30%, a request open >14 days — are **computed thresholds over health metrics**,
so they need a periodic evaluator, not a hook on a write. That evaluator does
not exist.

**What it would need:** a scheduled job in the same shape as
`scripts/rollupGrowthDaily.mjs`, reading `verseHealthService`, comparing
against the packet's thresholds, and calling `emitPlatformNotice` with a
**stable `idempotencyKey`** per (Verse, alert kind, window) so a daily run does
not re-alert every day for one ongoing condition. Push follows for free.

**Owner:** Track A. It needs a decision Track B cannot make — whether an owner
alert is a Rora notification at all, or a line in the external dashboard.

### 4c. Nothing in Track A is on this branch

Phase 5 branches from the Phase 4 tip, which forked from main at `f8374869` —
**before** either Track A merge. So `verseArch/outreach/`, `verseArch/health/`,
`verseArch/founding/`, `verseArch/audience/` and `moderationArch/feedback/feedbackVerseContext.js`
do not exist here at all. Any work in 4a or 4b has to happen after integration,
not before.

### 4d. One filter Track A owns that push must respect

`outreachDraftGuard.filterRows(...)` / `.hides(...)` exists on main and **not**
on this branch. It is the guard that stops an unclaimed outreach draft
surfacing in someone's activity feed. **Any future producer that could surface
a Verse — an owner alert especially — must run its candidates through it.**
Recorded here because it is easy to miss and the failure mode is disclosing a
community that has not been contacted yet.

### 4e. The audience API stays read-only

`/internal/audience` is inbound only, bearer-authenticated, per-Verse granted,
flag-gated (`RORA_AUDIENCE_API_ENABLED`), and mounted before the cookie/session
stack. It writes nothing but `last_used_at`. **No push endpoint was added to
it, and none should be.** An external project must never be able to name a
recipient; recipient selection, eligibility and content authorisation stay
inside Rora, exactly as the packet requires.

---

## 5. Inherited checks Phase 6 should not re-run as its own

From Phase 4 (evidence inherited, not re-verified in Phase 5): device
pickers/camera on 23 consumers, protected attachment export, private video and
Range behaviour, the browser proof with real Chromium, and the compatibility
and legacy-chat repairs. Phase 5 preserved all of it and exercised none of it.

From Phase 5, and worth knowing before touching adjacent code:

| Check | Command |
| --- | --- |
| Push behaviour, no DB | `npm run test:push` (75) |
| Push schema on a disposable Postgres | `npm run test:push:pg` (13) |
| Whole path on the isolated stack, fake transport only | `npm run test:push:stack` (9) |
| Mobile platform suite | `npm run test:mobile` (40) |

`test:push:stack` needs the `rora-b2-trial` containers and skips loudly without
them. It is the one that would catch a regression in the real persistence path.

---

## 6. Things Phase 6 must not change without re-reading the contract

1. **One tap owner.** A second `pushNotificationActionPerformed` listener races
   the first and navigates twice.
2. **The enqueue call site.** It is one line at the single choke point, after
   the durable write, non-throwing. Moving it into individual emitters would
   reintroduce the drift the vocabulary was built to end.
3. **`assertPayloadIsPrivacySafe` runs on every send.** Not a test helper.
4. **Only `invalid_token` retires a registration**, and only after the
   revision and stale-timestamp checks. A configuration failure that retired
   registrations would turn one operator mistake into every phone
   re-registering at once.
5. **`syncPush` never prompts** (§1).
6. **Nothing marks a notification read.** Receiving, displaying and tapping are
   three different things, and `/inbox/read` is the only one that clears
   anything.

Wider lifecycle and performance work is yours. If something in the list above
genuinely blocks it, say so in the Phase 6 report rather than working around
it quietly.
