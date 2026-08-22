---
doc_key: service_binding_contract_report
title: Command Panel V2 — Phase 5a, The Service Binding Contract
date: 2026-08-19
status: complete
---

# Command Panel V2 — Phase 5a: The Service Binding Contract

Sections A and B record repository truth, read before anything was designed.
Sections C, D and E were written **before** any code was authored and before any
DDL was applied, as §5 requires; E records afterwards what actually landed.

---

## A — Design Studio, as it actually is

Read from source, not from the grounding summaries. Six files carry the whole of
it: `designStudioBindingLifecycle.js` (the descriptor grammar),
`designStudioBindingModel.js` (persistence), `designStudioBindingService.js`
(the transition rules), `designStudioDefaultBindingPolicy.js` (creation-time
default), `productionContractRegistry.js` (resolution), and one database
function, `apply_design_studio_binding_lifecycle`.

### A1 — The binding is not a row in a binding table

**The single most important correction to the brief.** §0.3 says Design Studio
"has a durable binding row". It does not have a binding *table*. The binding is
a jsonb sub-document at

```
verse_recipe_instances.runtime_flags.designStudio
```

— one key inside the runtime-flags object of the Verse's single active recipe
instance. There is no `design_studio_bindings` table, no binding id, no foreign
key, and no row that exists independently of the recipe instance.

That is the same reuse-a-jsonb-coordinate decision the repository made for
Channel Hub layout selection and for Phase 1's custom roles, and it has a
consequence Phase 5 must not inherit blindly: **a Design Studio binding cannot
outlive its recipe instance, and there can only ever be one of it.** Both are
correct for a design contract, and both are wrong for services — a Verse
attaches to several services at once, and a service's binding must survive a
recipe migration.

### A2 — What a descriptor contains

Exactly three keys, and the grammar is closed at both ends — `hasExactKeys`
rejects an object with a missing *or* an extra key, in Node and again in SQL:

```
{ schemaVersion: 1,
  shapeContractBinding: { archetypeKey, recipeKey, recipeVersion,
                          contractSchemaVersion, presentationCapabilityVersion,
                          contractHash },
  bindingLifecycle:     { schemaVersion, state, sealedAt, sealedBy,
                          certificationRef, releaseRef, suspendedAt,
                          suspendedBy, suspensionReasonCategory } }
```

`contractHash` is `sha256:<64 hex>` and identifies a *frozen artifact*. The
registry is keyed by the complete binding, hash included, so v1 and v2 of one
recipe's contract can both be registered and can never be confused.

### A3 — How a binding is read at runtime

`productionContractRegistry.resolveForRecipeInstance(instance)` returns the
contract, or `null`. It returns `null` when the instance is not `active`, when
there is no descriptor, when the lifecycle state is `suspended`, when the hash
resolves to nothing in the registry, when the contract's identity disagrees with
the instance's own `archetype_key`/`recipe_key`/`recipe_version`, or when any
field of the canonical binding differs from the stored one. **Six independent
ways to say no, one to say yes.**

`designStudioService.resolveEligibility` then adds: registry non-empty (a
short-circuit before any database read), Verse exists, not predefined, actor is
the canonical owner, `can(actor, verse.design.manage)` — which carries Phase 1's
`requiresOwnerMembership` — active recipe instance, an exact frozen contract, and
a canonical config whose schema version, resolver version and identity all match
the contract.

### A4 — The lifecycle

States are `testing`, `sealed`, `suspended`, and absent (the key is deleted, not
set to null). Six actions: `bind`, `unbind`, `seal`, `suspend`, `resume`,
`rotate`.

| From | Action | To | Also required |
|---|---|---|---|
| absent | `bind` | `testing` | expected hash = target hash; contract production-eligible; config compatible; dormant overrides acknowledged |
| `testing` | `bind` (identical) | `testing` | **replay** — returns `replayed: true`, writes nothing |
| `testing` | `unbind` | absent | expected hash matches current; reason 1–500 chars |
| `testing` | `seal` | `sealed` | certificationRef + releaseRef, both 1–200 chars |
| `sealed` | `seal` (same refs) | `sealed` | **replay** |
| `sealed` | `suspend` | `suspended` | reason; category is forced to `operator_emergency` |
| `suspended` | `suspend` | `suspended` | **replay** |
| `suspended` | `resume` | `sealed` | contract still registered and config still compatible |
| `sealed`/`suspended` | `rotate` | `testing` | next hash differs from current; both hashes checked |

The brief's §2.2 is right that moving between versions is unbind-then-bind and
that `unbind` is only legal from `testing` — but it misses `rotate`, which does
exactly that transition in one authorized step from `sealed` or `suspended`.

**Every transition is audited**, in the same transaction as the write, into
`verse_owner_audit_events` with `before_state`/`after_state` jsonb and an
`action_type` of `owner.design_studio.binding.<verb>`.

**Who may perform them: an operator, not an owner.** The mutation path is
`designStudioBindingService.mutate({ operatorId, dryRun })` → the RPC, and the
RPC is `SECURITY DEFINER` with `EXECUTE` revoked from `PUBLIC`, `anon` and
`authenticated` and granted only to `service_role`. `dryRun` defaults to `true`.
No HTTP route reaches `mutate`; `designStudioRoutes.js` exposes only the
owner-facing bootstrap/apply surface. The audit row's `actor_user_id` is `NULL`
and the operator identity travels in `metadata.operatorId`.

### A5 — The default binding policy

`designStudioDefaultBindingPolicy` maps three recipe identities to three exact
contract hashes and returns a `testing` descriptor for a *new* recipe instance —
and only when the instance is `active`, not predefined and not synthetic. It
validates aggressively at module construction: each entry must match exactly one
registered contract, that contract must be `frozen`, `testOnly: false`,
`canonicalEligible`, `newInstanceEligible`, and must be the exact object
`getExact` returns; a duplicate identity or a missing required identity throws
at import time. **The policy fails the process at boot rather than silently
producing an unbound Verse.**

### A6 — Binding mechanics versus design

Cleanly separable, and the separation is the point of §2.4.

| Genuinely binding mechanics | Genuinely design |
|---|---|
| A durable descriptor with an exactly-closed key set | Shape contracts, coordinates, presets |
| Version identity carried in the binding | `contractHash` as a *frozen artifact* hash |
| A closed lifecycle with an explicit transition table | `sealed`/`certificationRef`/`releaseRef` — release engineering |
| Replay-as-no-op for an identical request | `suspensionReasonCategory: operator_emergency` |
| Server-side reauthorization that never trusts the presented descriptor | The dry-run/apply cycle and override documents |
| Transition + audit in one transaction | `presentationOverridesPreserved` |
| A default binding policy validated at boot | The three specific default hashes |
| Refusal to resolve when identity disagrees with the instance | Config schema/resolver compatibility |

### A7 — What Design Studio has no answer for, because it does not stream

No cursor. No delivery semantics. No backpressure. No idea of "caught up".
No return path — the Studio *writes into* the Verse's config through a separate
apply path, it does not hand back computed results. No rate limit, because there
is no repeated read. No concept of a gap. And no notion of two attachments at
once: the descriptor is a single object at a single key.

**Every one of those is Phase 5a's actual work**, which is why §0.3's warning is
correct: the binding record generalizes; the outlet has no precedent here.

---

## B — What already flows, and other attachment claims

### B1 — Phase 3's emission, verified

`verse_operational_events` is live, empty, and appended from exactly two places:

1. `operationalTelemetryObserver.observeOperationalTelemetry` — an
   `res.once("finish")` observer mounted at `verseController.js:94`, before every
   recipe sub-router. It emits `activity.request` for any authenticated
   Verse-scoped request on a recipe runtime path, plus `health.read`/
   `health.write`/`health.dependency` where the path matches a declared signal.
   It excludes `/operational-telemetry` itself.
2. `POST /verses/:id/operational-telemetry/command-results` — the Phase 0 typed
   result, always answered `202`.

Vocabulary: families `activity | entity | health | command`; target types
`verse | countable_entity | health_signal | command | platform_metric`; outcome
classes `success | failure | degraded | unavailable | neutral`; six event names.
Names and outcomes extend through `operationalTelemetryVocabulary.js`; families
and target types are database CHECKs and extending them is a reviewed migration.

Actor coordinates are **present** on observer emissions (`actor_user_id`,
`actor_subaccount_id`) and on command results, and **absent** on system
emissions. That asymmetry is the security seam §C2 builds the class split on.

### B2 — Nothing in this codebase consumes a Verse-scoped stream continuously

Checked, because §2.5 asks:

- `selfVerseSignalService` folds **write-driven**: the same call that inserts the
  event updates the profile and target-stat rows. There is no reader, no cursor,
  and no scheduler despite the `recomputed_at` column.
- `scripts/computeDailyStats.js` is a **windowed batch** — `gte(created_at,
  cutoff).limit(50000)` over the last N days, re-reading rows it has already
  read. No watermark, no checkpoint.
- `operationalTelemetryService` reads **only the affected bucket** after its own
  write, and reads on demand for the panel.

A repository-wide search for `cursor`, `watermark`, `checkpoint`,
`last_processed` and `offset` in this sense returns nothing. **There is no
resumable-consumer precedent in this codebase at all.** Phase 5a is building the
first one.

The Discovery Loop signal tables are the closest *shape* — a Verse-scoped event
log with a Verse-scoped rollup — and they are explicitly out of bounds
(`self_verse_signal_events`, `self_verse_target_signal_stats`,
`self_verse_interest_profiles`). Nothing in this phase reads, writes or alters
them.

### B3 — Every other thing that calls itself attached

**`roraSupportCatalog.buildVerseSupportAttachment` is real, and the brief is
wrong that nothing renders it.** It is consumed in three places
(`verseService.js:578` into the preview payload, `supportCountsService.js:62`,
`controlOverviewService.js:573`) and it *is* rendered — at
`rora-frontend/src/pages/VersePreviewPage.jsx:213` and read into
`verseContext.js:206`. What is true is narrower: **the Command Panel** never
renders it.

More important than the correction: this catalog is the closest thing the
repository has to a service-attachment vocabulary, and it is worth reading before
inventing one.

```
RORA_SERVICE_KINDS   16 services, incl. moderation_pipeline, abuse_review,
                     analytics_insights, telemetry_health, search_index,
                     recommendation_engine, media_embedding_pipeline
ATTACHMENT_MODES     auto | opt_in | requested | view_only
SERVICE_STATES       enabled | disabled | degraded | future | unavailable
IMPLEMENTATION_STATUS active | partial | future | unavailable
RORA_AUTHORITY       required | approve_required | platform_managed
                     | owner_mutable_within_bounds
SUPPORT_PERMISSION_SCOPES  observe | moderate | index | recommend |
                     process_media | compute_metrics | intervene |
                     enforce_policy | optimize_delivery | monitor_health
```

**But it is a declaration, not a binding.** `attached` is *computed* per request
from `verse.governance` plus a global admin policy overlay by a predicate
`isActive(ctx)`; several services hardcode `() => true` or `() => false`. There
is no durable per-Verse row, no version, no lifecycle transition, no audit, no
cursor and no data flow. Nine of the sixteen are `future` or `unavailable`.

So: it names the services Phase 5 wants to attach and it has a usable *mode* and
*scope* vocabulary, and it answers none of the questions §4 asks. §D7 records
what this phase takes from it and what it deliberately leaves alone.

Two further uses of the word, both real and both something else:
`channelHub/attachments/*` is **message attachments** (staged files on a chat
message), and `attachmentScopes` in the Phase 2 operations contract is **where a
resource may be placed**. Neither is a service attachment.

---

## C — The outlet

### C0 — The one decision that removes the largest attack surface

**The tap has no HTTP surface.** A service does not authenticate to a Verse over
the network; it is an in-process consumer that calls the hydrant, and the
hydrant answers from the binding. The only HTTP this phase adds is the
owner-facing binding-management and result-read route, authorized through
Phase 1 as an *actor* question.

This follows directly from the owner's own model rather than from convenience.
"Revocation is refusal" and "no exposed endpoint left behind when a service goes
away" are both literally true only if there was never an endpoint. A tap
endpoint would need a service credential, credential rotation, an authenticated
external identity, and a revocation path for the credential — four systems the
model explicitly says should not exist, all to reach code that already runs
inside the same process as the data.

**What this costs, stated:** a service that must run out-of-process cannot tap
directly. It needs an in-process host that taps on its behalf and forwards. That
is a real constraint on a future third service and it is named here rather than
discovered later.

### C1 — Data classes

Two ship. The set is **data-declared**, so a third is a registration rather than
a schema change.

| Class | Contents | Actor identity | Producer |
|---|---|---|---|
| `operations` | `verse_operational_events` families `entity` + `health` | **stripped** — never served | Phase 3 event store |
| `activity` | `verse_operational_events` families `activity` + `command` | **served** | Phase 3 event store |

The split is exactly the security property §3.0 asks for. `health.*` and
`entity.snapshot` are system observations about a Verse; `activity.request` and
`command.result` say *which person* did *what* and *when*. A service that needs
to know whether a Verse is healthy has no business holding a per-member request
trace, and with two classes that is enforced rather than trusted.

`operations` strips `actor_user_id` and `actor_subaccount_id` at the producer,
not at the caller — a service granted `operations` cannot obtain actor
coordinates by asking differently.

**What was considered and left out.**

- **One `operational` class.** Fewer is better, but it would have made the
  per-class refusal in §6 unprovable and would have handed a health consumer a
  member trace. Rejected on the security property, not on taste.
- **Four classes, one per Phase 3 family.** A service that wants "how is this
  Verse doing" wants entity and health together and would manage four cursors
  that must stay in step. Rejected: classes should be what a service asks for as
  a whole.
- **A `content` class, shipped.** Moderation needs it and it **does not exist**.
  `verse_operational_events` has no content family and adding one is a CHECK
  migration on an existing table, which §5 forbids without authorization; and no
  content producer exists in any form. Declaring a class the hydrant cannot
  serve is precisely the declared-but-unsupplied defect Phase 2 made a build
  failure. §G4 states exactly what 5b must build.

### C2 — Whether Phase 3's stream is a tap or *the* tap

**It is the producer behind the two initial classes. It is not the hydrant.**

`verse_operational_events` is a *store* with a vocabulary shaped by what the
panel renders, scoped `recipe_instance_id NOT NULL`, retained 90 days. The
hydrant is a *boundary*: class typing, per-class authorization, a Verse-held
cursor, honest gaps, a return path, and rate. None of those is a property of a
table, and conflating them would make every future class an alteration of Phase
3's schema — which its own CHECK constraints already refuse.

### C3 — Where the cursor lives

**The hydrant holds it, one row per (binding, class).** Decided on the security
framing §3.1 demands, not on implementation cost.

1. If the service holds the cursor, "since X" is a parameter the service
   chooses. A compromised or buggy service can pass the epoch and replay the
   entire retained history on every pull, or pass `now` and skip a window it will
   never know it lost. **Neither is detectable by the Verse**, so neither can be
   refused — and "the Verse holds the leverage" would be false.
2. A gap can only be reported honestly by whoever knows where the service
   actually got to. If the service owns that number, the Verse cannot tell it
   "you are past the replay window" because the Verse never recorded a position
   to compare.
3. Cost, stated plainly: one row per (binding, class) on the Verse side, with its
   own lifetime. It is bounded by bindings × classes, it is deleted with the
   binding, and it needs no retention pass of its own.

**Advance on acknowledgement, never on serve.** A pull serves a batch and
returns a `throughCursor`; the cursor moves only when the service acknowledges a
position, and the acknowledged position must lie **within the batch just served**
— not beyond it (which would be a skip the service chose) and not behind it
(which would be a replay the service chose). This is what makes delivery
at-least-once rather than at-most-once, and it means a service that dies
mid-computation re-reads the same rows rather than losing them.

**Deliberate replay is one explicit operation, not a pull parameter.**
`resetTap` sets a tap's cursor back to the oldest retained point, is authorized
by the same capability as attaching, and is audited. A service can therefore be
made to recompute, and it can never make *itself* recompute.

### C4 — Delivery and ordering

- **At-least-once**, by construction (C3). Consumers must be idempotent, and the
  contract says so rather than implying it: every served item carries its
  producer-assigned `id`.
- **Ordered within a class** by `(occurredAt, id)`, a total order.
- **A safety horizon, because `created_at` is not monotonic with visibility.**
  Rows are written by concurrent transactions; a row with an earlier `created_at`
  can become visible *after* a cursor has passed that timestamp, and a naive
  `created_at > cursor` read loses it silently. The hydrant therefore never
  serves anything newer than `now − safetyLagMs` (default 5,000 ms).
  **The honest guarantee is: at-least-once for any event whose transaction
  commits within `safetyLagMs` of its own `created_at`.** A transaction that
  stays open longer than that can still be missed. That residual is bounded, it
  is stated, and closing it properly needs a monotonic sequence column on
  `verse_operational_events` — an ALTER on an existing table, which §5 forbids
  without authorization. §I records it as the one thing a later phase should buy.
- **Only "since my cursor".** No service-chosen range. Ranges would reintroduce
  exactly the replay/skip freedom C3 removes.

### C5 — The replay window

Each class declares a `replayWindowMs`. For both initial classes it is
`verse_operational_events`' 90 days, because a class can never promise more than
its producer retains.

When a tap's cursor is older than the window, the pull does **not** serve and
does **not** silently jump forward. It returns a first-class state:

```
{ state: "gap", cursorAt, oldestAvailableAt, missedFrom, missedTo }
```

and serves nothing until the service calls `acknowledgeGap`, which moves the
cursor to `oldestAvailableAt`, stamps `gap_acknowledged_at` and
`last_gap_missed_through` on the tap row, and is visible in the panel read.
**A service that was away too long is told so, and the Verse keeps the receipt.**

### C6 — The return path

Computed results land in `verse_service_results`, a Verse-owned table with the
same three-state discipline Phase 4 renders and the same `retain_until`
mechanics Phase 3 established.

They deliberately do **not** land in `verse_operational_rollups`: its
`metric_family` CHECK has no service family (extending it is an ALTER, forbidden),
and, more importantly, "the panel computed this" and "an attached service
computed this" are different provenance and must be visibly different.

A result is:

```
{ resultKey, kind, valueState, value?, reason?, computedAt, coversFrom, coversTo }
```

`kind` is `gauge | counter | timestamp | state` — **exactly** Phase 3's four
`metric_kind` values, so the panel's existing renderer needs no new vocabulary.
`valueState` is `ok | unavailable | not_applicable`, and a value field is legal
only in `ok`, enforced as a database CHECK exactly as Phase 3 enforced it.

**How the panel reads a result without knowing which service produced it.** The
label does not live in panel code and is not looked up from a service name. Each
service *declares* its result keys with their labels and kinds in its service
declaration (§D4); the read route joins the stored row to that declaration and
returns `{ label, kind, envelope, computedAt, coversFrom, coversTo,
producedBy: { label, summary, state } }`. The panel renders label and value.
**The service key appears in the response only as opaque data, never as a branch
in panel or compiler code**, and §H asserts that with the same comment-stripped
grep Phase 2 uses for recipe identifiers.

### C7 — Authorization of a tap

Two questions with two different subjects, and conflating them is the mistake
Phase 1 spent a phase undoing.

**(a) May this *actor* attach, detach or inspect?** Phase 1 territory. Two new
capabilities:

| Capability | Owner-exclusive | Granted to |
|---|---|---|
| `verse.services.view` | no | `owner`, `mod` |
| `verse.services.manage` | **yes** | `owner` only |

`manage` is owner-exclusive because attaching a service grants a standing
per-class read over the Verse's data — the same class of consequence as
`verse.settings.manage` and `verse.design.manage`, both already owner-exclusive.
`view` sits with `analytics.view`/`diagnostics.view` as an operator read.
Neither is granted by standing: a plain member does not enumerate the platform
services reading their Verse from this surface. If member-facing transparency is
wanted it is a deliberate widening, not a default.

**(b) May this *service* read this class?** **Not** an actor question — there is
no membership, no viewer id, and no role. It is answered against the binding:
the binding stores `granted_classes[]`, and the hydrant refuses per class with
`class_not_granted`. Phase 1's own finding applies exactly — these are two axes
that differ by **subject** (actor-demand versus service-grant), and §H asserts
the two key sets are disjoint in both directions, the way `verseAuthorityContract`
already does for `verseCapabilityGate`.

### C8 — Rate and cost

A pull model puts the service in control of its own rate, so the hydrant bounds
it — and refuses rather than errors, because a refusal is the model.

- **`minPullIntervalMs`** per class, checked against the tap's own
  `last_served_at`. A pull inside the interval returns
  `{ state: "throttled", retryAfterMs }`.
- **`maxBatch`** per class caps one pull's rows, so no single pull can scan the
  retention window.
- Both are declared per class with platform defaults and may be tightened per
  binding, **never loosened** — the same one-way rule Phase 0 used for
  confirmation, where a manifest row may raise it and can never lower it.

---

## D — The binding

### D1 — What is bound

A **service version** to a **Verse**, together with the **outlet schema version**
the service was written against.

Design Studio binds a content hash because it binds a frozen artifact. A live
service's behaviour changes with no artifact changing, so a code hash would be
either meaningless or a lie. What is meaningful and checkable at bind time is:
`service_key` (stable identity), `service_version` (a bounded token the service
declares, which changes when its declared contract changes), and
`outlet_schema_version` (**the honest analogue of `contractHash`** — a mismatch
is refused at bind rather than discovered on the first pull).

### D2 — Lifecycle

Three stored states plus absent: **`active`, `paused`, `detached`.**

| From | Action | To |
|---|---|---|
| absent / `detached` | `attach` | `active` |
| `active` | `pause` | `paused` |
| `paused` | `resume` | `active` |
| `active` / `paused` | `detach` | `detached` |
| `active` | `attach` (same key, new version) | `active` — an upgrade, see D5 |

`paused` is revocation that can be undone: the tap refuses, the cursor is kept.
`detached` keeps the row so results stay attributable and the panel can say
honestly that a result was produced by a service no longer attached; the cursor
is cleared, so re-attaching starts fresh rather than resuming across an
unbounded gap.

Design Studio's `sealed` and `suspended` do **not** generalize.
`sealed`/`certificationRef`/`releaseRef` are release-engineering facts about a
frozen design artifact; `suspended` exists with a single forced reason category,
`operator_emergency`. A pause needs no certification and no emergency.

**And a correction to §4.2.** The brief suggests a streaming service plausibly
needs states such as "connected but not yet caught up", "connected and current",
"disconnected with a resumable cursor", "disconnected past the replay window".
**Those must not be lifecycle states.** Each of them changes with no actor
performing anything — a current service becomes lagging because time passed —
so they cannot be *transitions*, and modelling them as states would require
something to write the row on a clock. They are **derived** from `cursor_at`,
`last_served_at` and the class's `replayWindowMs`, and they belong in the health
projection (§D6), where they cost nothing and cannot go stale.

### D3 — Who binds

Both, and the **service declaration** says which: `attachmentMode: 'owner' |
'platform'`.

- **`owner`** — an opt-in service. Attached and detached by an actor holding
  `verse.services.manage` (owner-exclusive).
- **`platform`** — the platform decides a Verse gets it; moderation is the
  motivating case. Attached and detached only through the service-role path with
  an `operatorId`, exactly the shape `apply_design_studio_binding_lifecycle`
  already established, and audited to `verse_owner_audit_events` the same way.

An owner may **see** a platform-mode binding — that transparency is the point of
`verse.services.view` — and may not detach it, pause it, or change its granted
classes. An operator may do all of those for either mode. Attempting an
owner-initiated write against a platform-mode binding is refused with
`platform_managed`, not silently ignored.

### D4 — What a bound service declares

A code-side declaration, validated at registration, because a service's contract
lives with the service:

```
{ serviceKey, version, label, summary,
  attachmentMode:      'owner' | 'platform',
  requiredClasses:     [ classKey, … ],
  optionalClasses:     [ classKey, … ],
  outletSchemaVersion: <int>,
  results:             [ { resultKey, label, kind } ] }
```

`label` and `summary` are what makes the panel renderable without knowing the
service — they are owner-facing strings carried in data. `results[]` is what
makes a produced value renderable: the stored row carries a key and a number,
the declaration carries the label and the kind.

Bind-time checks, so a mismatch is caught at bind rather than at runtime:
every `requiredClass` exists **and is granted** (`required_class_not_granted`);
`outletSchemaVersion` equals the hydrant's current version
(`outlet_schema_mismatch`); every `resultKey` is well-formed and unique within
the service; the service is registered at all (`unknown_service`).

### D5 — Detach and upgrade

- **Detach** retains results — they are the Verse's data, computed for it, and
  destroying them would make detaching destructive in a way nobody asked for.
  The binding row survives as `detached` with its cursors cleared and its taps
  removed. It is not reversible in the sense of resuming; re-attaching is a new
  start.
- **Upgrade** is `attach` again over an `active` binding with a different
  `version`. **The cursor is preserved** when the new declaration keeps the same
  `outletSchemaVersion` and still requires no class it has not been granted;
  otherwise the upgrade is refused and the operator must detach and re-attach
  deliberately. Preserving by default is right because the alternative — silently
  resetting a cursor on a version bump — replays an unbounded amount of history
  with no one asking for it.
- **Mid-upgrade** there is nothing in flight to drain, no subscription to unwind
  and no queue to flush. That is the pull model's dividend and it is why §3.0's
  "a service that dies takes nothing with it" is structurally true rather than
  carefully engineered.

### D6 — Health

A bound service's health is **partly stored and partly derived**, and the split
matters:

- **Stored, written by the hydrant itself on every pull and every publish:**
  `last_served_at`, `last_outcome` (`served | empty | throttled | gap | refused`),
  `last_result_at`, `last_result_outcome` (`ok | failed`),
  `consecutive_failures`. These are facts about what actually happened at the
  boundary, and the hydrant is the only thing that can know them, so nothing has
  to be trusted to self-report.
- **Derived at read time:** cursor lag, "caught up", "silent since", and
  "past the replay window". They follow from a stored timestamp and a declared
  window; storing them would require a writer on a clock and would let them go
  stale.

It is **not** a Phase 2 contract declaration (a service is not a recipe, and
Phase 2's health signals are per-recipe and validated against
`isDeclaredHealthSignal`), and it is **not** a Phase 3 emission (a service target
key would fail Phase 3's own fail-closed validation, correctly). Attempting
either would have corrupted a vocabulary that currently means one thing.

No score is computed. Program Decision 3 removed "uptime"; Phase 7 owns scoring;
this phase reports.

### D7 — What is taken from `roraSupportCatalog`, and what is left alone

Taken: the **word** `attachmentMode` and the owner/platform distinction, which
its `auto | opt_in | requested | view_only` already expresses in display terms.

Left alone, deliberately: the module itself, its 16-service catalog, its
governance-derived `isActive` predicates and its admin policy overlay. It is a
*display projection* over governance for the create-time preview and the admin
portal; this is a *durable fact* about a running attachment. Merging them is a
product decision about the Support surface, which program Decision 2 excludes
from V2. Nothing in this phase imports it, and nothing in it changes.

---

## E — Migration

### E1 — Design (written before application)

Three new tables. No existing table, column, constraint or grant is altered, and
no row is backfilled.

**`verse_service_bindings`** — one row per (verse_id, service_key).

| Column | Why |
|---|---|
| `verse_id bigint not null` | Matches every other Verse-scoped domain |
| `service_key text not null` | Stable service identity, dotted/underscored token |
| `service_version text not null` | D1 — what is bound, and the upgrade coordinate |
| `outlet_schema_version int not null` | D1 — refused at bind on mismatch |
| `attachment_mode text not null` | `owner \| platform`; D3 decides who may write |
| `state text not null` | `active \| paused \| detached` |
| `granted_classes text[] not null` | C7(b) — the per-class grant the tap is checked against |
| `attached_at`, `attached_by`, `state_changed_at`, `state_changed_by` | Provenance for both modes |
| `last_outcome`, `last_served_at`, `last_result_at`, `last_result_outcome`, `consecutive_failures` | D6 stored health |
| `created_at`, `updated_at` | Convention |

Primary key `(verse_id, service_key)` — one binding per service per Verse, which
is what makes re-attach an upsert and makes "is this attached" a single-row read.

**`verse_service_taps`** — one row per (verse_id, service_key, class_key).

| Column | Why |
|---|---|
| `cursor_at timestamptz`, `cursor_id uuid` | C3/C4 — the `(occurredAt, id)` position; null means "never pulled" |
| `served_through_at`, `served_through_id` | The high-water mark of the last served batch; an acknowledgement must land inside it |
| `last_served_at`, `last_outcome` | C8 rate check and D6 health |
| `gap_acknowledged_at`, `gap_missed_from`, `gap_missed_through` | C5 — the Verse keeps the receipt |
| `max_batch`, `min_pull_interval_ms` | C8 per-binding tightening, never loosening |

Primary key `(verse_id, service_key, class_key)` — deterministic upsert, and the
exact coordinate the tap decision is made at.

**`verse_service_results`** — one row per
(verse_id, service_key, result_key, bucket_kind, bucket_start).

Carries `value_state`/`reason`/`value_numeric`/`value_state_token`,
`computed_at`, `covers_from`, `covers_to`, `retain_until`, and the same
state-shape CHECK Phase 3 proved: **a value is legal only in `ok`**.

RLS enabled on all three, zero policies, and explicit `service_role` grants —
because Phase 3 established that direct-pg table creation does **not** inherit
the API grants and its smoke read returned 403.

**Rollback:** `DROP TABLE verse_service_results; DROP TABLE verse_service_taps;
DROP TABLE verse_service_bindings;` in that order. Destructive, not authorized
and not executed here. Because the production service registry ships **empty**,
a code-only rollback is complete on its own: with no registered service, nothing
can attach, and all three tables stay empty.

**The no-DDL alternative and its cost.** Cursors could live in
`verse_recipe_instances.runtime_flags` beside `designStudio`, as Design Studio's
own binding does. The cost is disqualifying: a Verse attaches to several services
where a recipe instance holds exactly one design binding; a service binding must
survive a recipe migration and `runtime_flags` cannot; a cursor is written on
every acknowledged pull, so the highest-frequency write in the system would be a
read-modify-write of a shared jsonb blob; and none of `state`, `granted_classes`
or the three-state result shape could carry a CHECK. There is no honest no-DDL
implementation.

### E2 — Interrogation, before applying

**Which type or constraint is expensive to change once rows exist?**

- `granted_classes text[]` versus a join table. An array cannot carry per-class
  metadata — but per-class metadata is exactly what `verse_service_taps` already
  is, keyed by class. The array is the *grant*; the tap row is the *state*. If a
  grant ever needs its own attributes, they belong on the tap row, which already
  exists. Chosen deliberately.
- `service_key text` with a format CHECK rather than an enum. An enum of service
  keys would make registering the third service a migration, which is the exact
  defect Phase 2's exit test forbids one layer up.
- `cursor_at timestamptz` + `cursor_id uuid` rather than a single opaque token.
  An opaque token is unqueryable and undebuggable; the two-column form is the
  order the producer actually has, and it lets the panel show a real timestamp.
- `value_numeric bigint` rather than numeric/float. Phase 3 chose `bigint` for
  the same reason and it has held: counts and epoch milliseconds. A service that
  needs a ratio publishes basis points or two results.
- The `state_shape` CHECK on results. Phase 3 proved this one in production with
  a rolled-back transaction: an `unavailable` row carrying a value is rejected
  `23514`. Not having it is how a failed computation becomes a plausible zero.

**What does a third service need that this does not admit?** A class the
registry does not yet declare — which is a registration, not a migration; that is
the design's whole point. What it genuinely cannot admit without a change:
per-*item* (rather than per-class) authorization, and a result shape that is not
one of the four kinds. Both are named in §I rather than guessed at.

**Does anything reproduce a NOT NULL a legitimate case cannot satisfy?** Checked
deliberately, because Phase 3's own record shows `viewer_*_id NOT NULL` is what
made the Discovery Loop tables unusable for operational events.
`verse_service_taps.cursor_at` and `cursor_id` are **nullable** — a tap that has
never pulled has no position, and forcing a sentinel would make "never pulled"
indistinguishable from "pulled at the epoch". `attached_by` is **nullable** — a
platform attachment has an `operatorId`, not a user id, exactly as the Design
Studio audit row carries `actor_user_id: NULL`. `verse_service_bindings` has
**no** `recipe_instance_id` at all: a service does not know what recipe it is
drawing from, and a binding must survive a recipe migration.

**What happens if the migration runs twice?** Every `CREATE` is `IF NOT EXISTS`;
`ALTER … ENABLE ROW LEVEL SECURITY`, `GRANT` and `COMMENT` are idempotent.
`IF NOT EXISTS` cannot repair drift, so a full catalog read-back after apply is
mandatory and is recorded in §E3.

### E3 — What was applied and read back

Applied to the live production database using the backend `.env` connection,
through `scripts/applyVerseServiceBindingOutlet.mjs` — the driver pattern
`applyVariantLayerConfigCore.mjs` established, with explicit
`preflight | apply | verify` modes so a bare run never writes.

**Artifact SHA-256:** `0465f45a8797b8d56af9689213fe3a141cc31d65f848e31672de0b5637568690`.
It was applied once, then run a second time successfully. **The design and what
landed are identical — there is no difference to record**, and the reason is
Phase 3's: its access assumption was the thing that failed, so this artifact
carried the least-privilege `service_role` grants from the first draft rather
than discovering the need afterwards.

**Pre-apply (read-only).** All three tables absent; the function absent.
Baselines recorded before anything ran, and re-read after: `verse_operational_events`
0, `verse_operational_rollups` 0, `self_verse_signal_events` 13,
`self_verse_target_signal_stats` 2, `self_verse_interest_profiles` 1,
`verse_recipe_instances` 52, `verse_owner_audit_events` 463. **Every one of them
is unchanged after apply.**

**Catalog read-back, from the database rather than from the design:**

| Check | Result |
|---|---|
| All three tables exist | ✓ |
| RLS enabled on all three | ✓ |
| RLS policies | **0** — no browser client reaches these tables at all |
| `service_role` SELECT/INSERT/UPDATE/DELETE on all three | ✓ |
| `anon` / `authenticated` SELECT on any of them | **false** |
| Constraints present | **31** |
| `verse_service_results_state_shape` / `_value_coherence` / `_retention_shape` | ✓ |
| `verse_service_bindings_granted_classes_shape` | ✓ |
| `verse_service_taps_cursor_pairing` | ✓ |
| Tap cursor columns nullable | ✓ (all four) |
| Binding columns matching `%recipe%` | **0** |
| Rows in each new table | **0, 0, 0** — nothing backfilled or synthesized |
| `apply_verse_service_binding_lifecycle` SECURITY DEFINER + pinned `search_path` | ✓ |
| Function EXECUTE: service_role / anon / authenticated / PUBLIC | **true / false / false / false** |

**The real-client smoke, which is the check that actually matters.** Phase 3's
migration was structurally perfect and functionally unusable, and only a smoke
read caught it. `scripts/smokeVerseServiceOutlet.mjs` drives the *actual*
`serviceOutletModel` over the *actual* Supabase service-role client and writes
nothing:

```
✓ listBindings reachable over PostgREST — 0 rows
✓ listTaps reachable over PostgREST — 0 rows
✓ listResults reachable over PostgREST — 0 rows
✓ the producer read of Phase 3's event store is reachable — 0 rows
✓ the lifecycle authority is EXECUTE-reachable and rejects an ineligible target
    — VSB02: binding target not found
✓ the panel read boundary answers `ok` with an empty, honest surface
✓ the production service registry is empty, so nothing can attach to any live Verse
```

The RPC probe deliberately targets a Verse id that cannot exist, so the
function's own eligibility guard raises `VSB02` before any write. A permission
failure would have looked completely different from that, which is the point of
probing this way rather than asserting reachability.

**And the artifact executed against a real PostgreSQL, not merely grepped.**
`tests/serviceBindingOutletPgProof.mjs` applies the exact shipped file to a
disposable embedded server and proves the half only a database can own —
idempotency, compare-and-set, replay-as-no-op, the three-state CHECK, the
value-coherence CHECK, the retention shape, RLS, and who may execute the
authority. **16/16.** It follows `designStudioBindingLifecyclePgProof.mjs`,
which is the repository's precedent for exactly this.

---

## F — Authorization

### F1 — The two capabilities

| Capability | Owner-exclusive | Active membership | Granted by standing | Held by |
|---|---|---|---|---|
| `verse.services.view` | no | no | **no** | `owner`, `mod` |
| `verse.services.manage` | **yes** | no | no | `owner` only |

`manage` is owner-exclusive because attaching a service grants it a standing
per-class read over the Verse's data — the same class of consequence as
`verse.settings.manage` and `verse.design.manage`, both of which Phase 1 already
made owner-exclusive because a backend gates them on `owner_user_id`. Its
descriptor names that authority, so `verseAuthorityContract`'s rule that *every*
owner-exclusive capability must name a canonical-owner authority holds without
an exemption.

`view` sits beside `analytics.view` and `diagnostics.view` as an operator read,
and is deliberately **not** granted by standing. A plain member does not
enumerate the platform services reading their Verse from this surface. That is a
defensible default rather than an obviously right one — member-facing
transparency about what reads a Verse is a real product question — and widening
it later is a deliberate decision, not a bug fix.

### F2 — Why the tap decision is not a capability

**Because it has a different subject, which is Phase 1's own finding one layer
out.** A capability answers *"may this **actor** do this"* and needs a viewer, a
membership and a role. A tap answers *"may this **service** read this class"* and
has none of the three. Modelling the tap as a capability would require inventing
a synthetic actor per service, and the moment that exists somebody will grant it
to a person.

So the tap is answered against the binding's `granted_classes`, and
`serviceBindingContract.mjs` asserts the capability key set and the data-class
key set are **disjoint in both directions** — the same assertion Phase 1 wrote
for `verseCapabilityGate`, and for the same reason: a later phase that merges
them has to delete the assertion deliberately.

### F3 — Who may write a binding

Decided by the service's declared `attachmentMode`, never by the caller:

- **owner-mode** — an actor holding `verse.services.manage`. The HTTP router is
  the only owner path and it passes `initiator: "owner"` by construction.
- **platform-mode** — the service-role path with an `operatorId`, exactly the
  shape `apply_design_studio_binding_lifecycle` established, audited to
  `verse_owner_audit_events` in the same transaction.

An owner-initiated write against a platform-mode binding returns
`platform_managed` with HTTP 403 — refused **by name**, never silently ignored.
The owner can still *see* it, which is the point of a separate `view` capability.

### F4 — The database is still the floor

`apply_verse_service_binding_lifecycle` is `SECURITY DEFINER`, `search_path`
pinned, `EXECUTE` revoked from `PUBLIC`/`anon`/`authenticated` and granted only
to `service_role`; the three tables have RLS on and **zero policies**. An
authenticated client can neither call the authority nor read a binding row —
proven, not asserted, in the pg proof. This mirrors Phase 1's §I1 finding that
the DB-level authorities are the floor the JS layers must agree with.

---

## G — The proof

### G1 — The second binding that is neither

`pulse` is a service nobody designed this contract around: it counts what it
sees and remembers when it last saw anything. It is registered into a **test**
instance of the registry — the same factory-plus-production-instance shape
`createProductionShapeContractRegistry` uses — so it exercises the real
declaration validator, the real registry, the real contract and the real service,
without a fake service appearing in production.

It performs the whole cycle: **attach → pull → publish → acknowledge → read →
detach.**

```
attach          granted [operations]
pull            2 items   (the `activity` row in the same fixture is a
                           different class and is not served)
publish         3 results — a counter, a timestamp and a state token
acknowledge     cursor advances to the batch's high-water mark
read            label "Pulse", summary from the declaration,
                "Items seen" → { state: "ok", value: 2 }
                "Pulse"      → { state: "ok", value: "beating" }
                posture: serving
detach          state → detached; 3 results retained; 0 taps remain
```

The panel-side read gets `label`, `summary`, every result's `label` and `kind`,
and every tap's class label — **all of it carried as data from the service's own
declaration**. Nothing in the read requires the reader to know what `pulse` is.

`watcher` is a second fixture with `attachmentMode: platform` and two classes,
so the owner/platform split and the multi-class tap are exercised without either
fixture standing in for a real service.

### G2 — The five failure paths

| Path | What is proven |
|---|---|
| **The service dies mid-pull** | The cursor did **not** move — only the served-through high-water mark was recorded. Nothing else exists: no queue row, no delivery record, no subscription. A new consumer resumes and is served the same rows again, which is at-least-once as a property rather than a hope. |
| **It returns after an outage** | With a cursor acknowledged mid-batch and an hour's absence, the next pull serves exactly the one unread item and nothing else. |
| **It is past the replay window** | A 100-day-old cursor against a 90-day class returns `state: "gap"` with `missedFrom`/`missedThrough` and **serves nothing**. It stays gapped on the next attempt. Only `acknowledgeGap` clears it, and the Verse keeps the receipt — `gapAcknowledgedAt`, `gapMissedFrom`, `gapMissedThrough` are durable and surface in the panel read. Then normal service resumes; and a **new** crossing 200 days later gaps again rather than being permanently silenced by the first acknowledgement. |
| **A tap it is not authorized for** | `pulse` holds `operations`. `operations` is served; `activity` returns `refused / class_not_granted` with an empty item list. **Per class, not wholesale.** |
| **Revocation mid-flow** | After a successful pull, `pause` makes the next pull `refused / binding_paused` and `publishResults` refuse identically. There was nothing to unwind and no endpoint left behind; the cursor is kept, so `resume` continues rather than restarts. |

Two further properties the typed hydrant exists for are proven alongside:

- a service granted `operations` receives items with **no `actor` key at all** —
  not a null, the property is absent — while `activity` carries actor
  coordinates;
- **no served item, in any class, carries recipe identity.** The producer does
  not even SELECT `recipe_key`/`recipe_instance_id`, so "the service does not
  know what recipe it is drawing from" is structural rather than cooperative.

And the cursor's own guards: an acknowledgement beyond the served batch is
`acknowledgement_out_of_range` (a skip the service chose) and one behind the
cursor is `acknowledgement_moves_backward` (a replay the service chose). A
deliberate replay exists, as one explicitly authorized `resetTap` operation.

### G3 — What moderation would need that this does not provide

Answered now rather than discovered in 5b.

1. **A `content` data class, which does not exist in any form.** No content
   lifecycle event is emitted anywhere, and `verse_operational_events` cannot
   host one without a CHECK migration on `event_family` — which §5 forbids here
   without authorization, and which Phase 3 deliberately made a reviewed step. 5b
   must choose between (a) a reviewed migration adding a `content` family and
   emitters at the content write paths, or (b) a **change-feed producer** over
   `rora_posts` / `verse_resources` / `verse_chat_messages`. Option (b) needs no
   DDL but has a real problem the outlet cannot solve for it: `rora_posts`
   updates in place, so there is no monotonic key that orders "changed" the way
   `created_at` orders "appeared". **That ordering key is 5b's first design
   decision, not an implementation detail.**

2. **A way to act, not only to read.** This is the largest thing 5a does not
   provide, and deliberately. The outlet is pull-plus-return-results; it gives a
   service **no write authority over Verse content**. Moderation must hide,
   remove and resolve, and those must continue to go through
   `verseModerationService` and the existing canonical authorities. A tap that
   also granted write would make the binding a privilege escalation surface, and
   the per-class grant would silently become a per-class *capability*. 5b should
   treat "what moderation reads" and "what moderation may do" as two systems.

3. **A per-item result coordinate.** A result here is Verse-scoped and keyed by
   `result_key`; there is no "this post was flagged" shape. That is correct —
   `verse_moderation_reports` already owns per-item findings. Moderation's
   *findings* belong there and only its *summary* should come back as a result.

4. **Possibly finer authorization than per class.** "May see posts but not direct
   messages" is expressible as two classes, which is a registration. A genuinely
   per-item grant would be a new axis and is not admitted today.

### G4 — What deep analytics would need that this does not provide

1. **A longer history than 90 days.** Both shipped classes inherit
   `verse_operational_events`' retention, and a class can never promise more than
   its producer retains. Phase 3's **rollups** retain 400 days (hour) and 1,095
   days (day) — so the cheap answer is a third class, `rollups`, producing
   `verse_operational_rollups` with no DDL at all. That is a registration plus a
   producer, and it is the single most valuable extension this design admits.

2. **Exactness at the boundary.** The safety horizon gives at-least-once for any
   event committing within `safetyLagMs` of its own `created_at`, and closing the
   residual properly needs a monotonic sequence column on
   `verse_operational_events` — an ALTER this phase is not authorized to make.
   Named in §I so a later phase can buy it deliberately.

3. **Cross-Verse computation.** The outlet is Verse-scoped by design. A
   platform-wide analytic iterates bindings, which the
   `(service_key, state)` index exists to serve, and pays the per-Verse rate limit
   per Verse — which is the correct cost, not an obstacle.

Neither answer is "a change to the design". Both are extensions the design
already admits, and both are named.

---

## H — Verification

### H1 — Phase 5a proofs

| Suite | Result |
|---|---|
| `tests/serviceBindingContract.mjs` | **34/34** — new |
| `tests/serviceBindingOutletPgProof.mjs` | **16/16** — new; the shipped artifact on a real PostgreSQL |
| `npm run test:command-panel-phase5a` | PASS (both of the above) |
| `scripts/applyVerseServiceBindingOutlet.mjs verify` | all checks passed (§E3) |
| `scripts/smokeVerseServiceOutlet.mjs` | the real service-role client reaches every outlet surface |
| `node --check` over all new backend modules | clean |

### H2 — Design Studio is untouched and still at its exact baseline

Not one Design Studio file was edited. Nothing imports it, nothing generalizes
from it by reference, and its binding tables and jsonb coordinate are not read
or written by anything in this phase — asserted in the contract suite against the
SQL artifact itself.

| Suite | Result | Baseline |
|---|---|---|
| `designStudioBindingLifecycle.mjs` | 13/13 | unchanged |
| `designStudioApplyConvergence.mjs` | 7/7 | unchanged |
| `designStudioLogicalFoundationIsolation.mjs` | 12/12 | unchanged |
| `designStudioR4HttpContract.mjs` | 5/5 | unchanged |
| `designStudioDefaultBindingPolicy.mjs` | 7/7 | unchanged |
| `designStudioProductionIsolation.mjs` | **10/12 — RED** | **exactly the documented pre-existing baseline**, same two failures |
| `designStudioR4AuthorityApply.mjs` | **11/12 — RED** | **exactly the documented pre-existing baseline**, same failure |

The two red suites were checked before and after: same count, same failure names.
Note that `designStudioProductionIsolation` scans `rora-frontend/src/commands/`
against an exact allowlist and a *comment* naming the Studio is enough to fail
it — the new `serviceBindings.js` lives in that directory and deliberately names
nothing.

### H3 — Prior phases

| Phase | Suite | Result |
|---|---|---|
| 0 | `commandPanelExecution.contract.mjs` | **149/149** |
| 0a/2 | `commandPanelFreeze.contract.mjs` | **8,676/8,676** — **not regenerated** |
| 1 | `verseAuthorityParity.mjs` | **7/7 checks, 61,440 paired assertions over 1,280 actors** |
| 1 | `verseAuthorityContract.mjs` | **51/51** |
| 1 | `verseAuthorityMatrix.mjs --full` | **6/6, 3,024 comparisons / 1,008 mountable cases** |
| 2 | `commandPanelOperationsIsolation.mjs` | 9 files clean, zero recipe identifiers |
| 2 | `commandPanelOperationsContract.mjs` | **11/11** |
| 3 | `commandPanelOperationalTelemetry.test.mjs` | **17/17** |
| 4 | `commandPanelPhase4.contract.mjs` | **15/15** |
| — | frontend `commandRegistry.contract.mjs` | **154/154** |
| — | `channelHubSecurityAuthorityContract.mjs` | **14/14** |
| — | `privilegeContract.mjs` | **29/29** |
| — | `translationCoreIsolation.mjs` | **15/15** |
| — | `verseResourceModerationContract.mjs` | **26/26** |

Frontend: targeted ESLint over both touched files — **0 errors, 0 warnings**.
`npx vite build` succeeds, **2,420 modules transformed**, only the pre-existing
chunk-size advisory. That is the same module count Phase 4 recorded, because the
new transport is not yet imported by any component.

Known pre-existing reds, verified unchanged and **not** repaired here:
`showcaseCommandsContract` **46/49**, `designStudioProductionIsolation` **10/12**,
`designStudioR4AuthorityApply` **11/12**, `showcaseCatalogCompilerContract`
**62/63**.

### H4 — Freeze diffs

**None. The freeze was not regenerated and did not need to be: 8,676/8,676
against the existing baseline.**

That is the expected result and worth stating explicitly, because it is
evidence rather than an absence. Phase 5a adds no command row, changes no
provider, and touches no destination. The two new capabilities are not referenced
by any command's `requiredCapability`, so no frozen row moves. **The one measured
diff in this phase is the parity assertion count: 56,320 → 61,440.** It is exact
and derived — 1,280 actors × (8 actor fields + 20 capabilities × 2 assertions) —
and 2 new capabilities × 2 assertions × 1,280 actors is precisely the +5,120.

Per Phase 4's caution about the freeze failing to measure what it generates, the
comparison list was checked rather than trusted: `FROZEN_COMMAND_PROPERTIES`
contains no capability-inventory field, so a capability addition is correctly
invisible to it, and the parity suite — which *does* derive its sweep from
`CAPABILITY_KEYS` — is where it shows up. Nothing was silently unmeasured.

### H5 — What remains unproven

Named rather than implied.

- **No authenticated browser run.** The route is mounted and its authority path
  is the same `resolveVerseActor` → `authorize` shape as
  `operationalTelemetryRoutes`, but no HTTP request was driven through Express.
  The read boundary is proven at the service and the transport, not over the wire.
- **No service has ever attached to a live Verse**, because the production
  registry is empty by design. Every lifecycle path is proven in memory and
  against a real PostgreSQL; none has run against production data.
- **The `pulse` service is a fixture.** It proves the contract admits a consumer
  nobody designed for; it does not prove that a *useful* consumer fits, and
  §G3/§G4 are the honest statement of what the first two real ones still need.
- **The safety-horizon residual is unclosed and unmeasured.** A transaction open
  longer than `safetyLagMs` can still be missed. No production traffic exists to
  measure the real distribution against.
- **No frontend surface renders any of this.** The transport exists and preserves
  its object; rendering is Phase 5's attachment step and was deliberately not
  started here.
- **Retention for `verse_service_results` is encoded but has no executable
  prune.** `pruneServiceResults` exists in the model; it is not wired into a
  cleanup script or a traffic-driven pass, because with an empty registry there
  is nothing to prune. §I records it as a small explicit task for 5b.

---

## I — Findings

### I1 — Design Studio has no binding table, and the brief's central premise says it does

§0.3's "durable binding row" is a jsonb key on
`verse_recipe_instances.runtime_flags`. That is not pedantry: it means the
precedent carries **one** binding that **cannot outlive its recipe instance**,
and a service binding must be many and must survive a recipe migration. Anyone
generalizing from "the binding row" without opening the file would have reused a
coordinate that structurally cannot hold this.

### I2 — The brief's lifecycle description misses `rotate`

§2.2 says moving between versions is `unbind` then `bind` and that `unbind` is
only permitted from `testing`. Both true. But `rotate` performs exactly that
move in one authorized step from `sealed` or `suspended`, with both hashes
checked. The version-migration story is better than the brief describes.

### I3 — `buildVerseSupportAttachment` IS rendered, and it is a real vocabulary

§2.6 says "the panel never renders it". True of the **Command Panel**; it is
rendered at `VersePreviewPage.jsx:213` and read into `verseContext.js:206`, and
consumed by three backend services.

More useful than the correction: `roraSupportCatalog.js` is a complete static
catalog of the sixteen platform services a Verse can attach to, with
`ATTACHMENT_MODES`, `SERVICE_STATES`, `RORA_AUTHORITY` and ten
`SUPPORT_PERMISSION_SCOPES`. **It is a declaration, not a binding** — `attached`
is computed per request from governance plus an admin overlay, with no durable
row, no version, no lifecycle, no audit and no data flow — but it names the
services Phase 5 wants to attach and it is where the owner/platform distinction
already lives. This phase takes the distinction and leaves the module alone
(§D7). **5b should read it before inventing a moderation service declaration.**

### I4 — The states the brief proposes for a streaming service are not states

§4.2 suggests "connected but not yet caught up", "connected and current",
"disconnected with a resumable cursor" and "disconnected past the replay window".
Each of those changes with **no actor performing anything** — a current service
becomes lagging because time passed — so none can be a transition, and storing
them would need a writer on a clock and would let them go stale. They are derived
from `cursor_at`, `last_served_at`, `last_outcome` and the class's replay window.
Modelling them as lifecycle states is the most likely way to get §4.2 wrong.

### I5 — There is no resumable-consumer precedent in this codebase at all

`selfVerseSignalService` folds write-driven with no reader.
`computeDailyStats.js` re-reads a rolling window with no watermark.
`operationalTelemetryService` reads only the bucket it just wrote. A search for
`cursor`, `watermark`, `checkpoint`, `last_processed` and `offset` in this sense
returns nothing. **§0.3's "there is no precedent for it in the codebase" is
correct and stronger than stated** — it is not that the outlet has no precedent,
it is that *resumable consumption* has none, which is why §C3 and §C4 are the
riskiest decisions in the phase.

### I6 — The replay-window edge traps a service forever, and only a test found it

Acknowledging a gap leaves the cursor exactly on the window edge, and the edge
keeps moving. A naive "cursor older than the window" check therefore re-gaps the
service the moment it waits **even the minimum pull interval the hydrant itself
imposes**, and it can never escape. The fix is that a gap is reported **once per
crossing**: an acknowledgement stands until it is itself older than the replay
window, at which point the service genuinely has a new hole. The clamp that goes
with it also drops the cursor id, because an id identifies a row at the original
position and means nothing at the clamped one. **This was caught by the §6
failure-path test, not by reading the design.**

### I7 — "Caught up" cannot be derived from how old a cursor is

A Verse with no traffic for a week leaves a fully caught-up service holding a
week-old cursor. The first implementation called that "lagging". The honest
answer comes from the outcome of the last pull, which the hydrant recorded: an
`empty` pull means there was nothing more to serve. The field that measures
cursor age is therefore named `cursorAgeMs` and explicitly **not** `lagMs`,
because nothing here can measure distance from the head of the stream without
reading the producer. Same class as Phase 4's "no unlabelled numeric
approximation".

### I8 — `created_at` is not monotonic with visibility, and the proper fix needs an ALTER

Concurrent transactions mean a row bearing an earlier timestamp can become
visible *after* a cursor has passed it, so a naive `created_at > cursor` read
loses rows silently. The safety horizon bounds it, and the honest guarantee is
**at-least-once for any event whose transaction commits within `safetyLagMs` of
its own `created_at`**. Closing it properly needs a monotonic sequence column on
`verse_operational_events`, which is an ALTER on an existing table and outside
this phase's authorization. **A later phase should buy it deliberately**; it also
makes the cursor a single integer and removes the timestamp comparison entirely.

### I9 — A plpgsql trap that will bite the next function author

Naming a `RETURNS TABLE` output `verse_id`, `service_key` or `state` makes every
unqualified reference to those names ambiguous inside the body — including an
`ON CONFLICT (verse_id, service_key)` inference target, which **cannot be
table-qualified**. It fails at call time with `column reference "verse_id" is
ambiguous`, not at creation. Design Studio avoided it by accident of naming
(`lifecycle_state`, not `state`); this function does it on purpose, with the
reason in a comment. Anyone adding a `SECURITY DEFINER` lifecycle function should
prefix its outputs.

### I10 — Every migration driver in this repository disables TLS verification

`ssl: { rejectUnauthorized: false }` appears in **14** scripts under
`backend-logic/scripts/`, and the new driver follows the same idiom rather than
becoming the one script that connects differently. It is recorded here rather
than changed, because it is a repository-wide operator-environment decision and
not this phase's to make unilaterally — but it means every production migration
in this repo is run over a connection that would not detect interception. Worth a
deliberate decision by the owner.

### I11 — A `content` class could not ship honestly, and that is the finding

Moderation needs it; nothing in the codebase produces it; and declaring a class
the hydrant cannot serve is precisely the declared-but-unsupplied defect Phase 2
made a build failure. Shipping two real classes and naming exactly what the third
requires (§G3) is the honest outcome, and the class registry is data so 5b adds
it as a registration.

### I12 — The tap has no HTTP surface, and that constrains a future service

An out-of-process service cannot tap directly; it needs an in-process host that
taps on its behalf. This is a real limitation and it is deliberate: an external
tap endpoint would need a service credential, credential rotation, an external
identity and a revocation path — four systems the owner's model says should not
exist, all to reach code that already runs in this process. If a third service
must be external, **that is the decision to revisit, and it is a design change,
not a configuration one.**

### I13 — What 5b, 5c and 5d need to know

- **5b (moderation as a bound service).** Read §G3 first. Its two hard problems
  are the `content` class's ordering key and the fact that the outlet grants no
  write authority — moderation's *actions* stay on `verseModerationService`.
  `roraSupportCatalog`'s `moderation_pipeline` entry is where the platform
  already describes this service; align with it rather than inventing a second
  description. Register moderation in `PRODUCTION_SERVICE_REGISTRY`, which ships
  empty precisely so 5b's registration is the first one.
- **5c (running in parallel, touching Phase 3's telemetry tables).** This phase
  **reads** `verse_operational_events` and alters nothing about it. If 5c changes
  that table's shape, `serviceOutletModel.listOutletEvents` and
  `serviceOutletProducers` are the two files that must be re-read. No file was
  observed mid-edit during this phase.
- **5d / the attachment step.** The panel read boundary is
  `GET /verses/:id/services` and `rora-frontend/src/commands/serviceBindings.js`.
  Render `label`, `summary`, result `label`/`kind`/`envelope` and tap posture
  **from the response**; the moment a component names a service key,
  `serviceBindingContract.mjs`'s isolation check fails, which is Phase 2's exit
  test extended and is the point.
- **Small explicit task:** wire `pruneServiceResults` into a cleanup entry point
  beside `cleanup:operationalTelemetry`. It is written and unwired, because with
  an empty registry there is nothing to prune yet.

### I14 — What this brief failed to anticipate

**That the outlet's hardest problem is time, not authority.** The brief frames
the outlet as a security design — who may read what, per class — and that half
turned out to be straightforward, because Phase 1 had already established that
subjects differ and Phase 3 had already bounded a vocabulary. The two defects
this phase actually found (§I6, §I7) and the one it could only bound (§I8) are
all about *when*: a window edge that moves, a posture that decays, and a
timestamp that is not monotonic with visibility. A design review that checked
only the authorization model would have passed all three.

---

## Exit test

> A service that is not Design Studio can connect to a Verse's outlet, consume
> from it, return a result the panel can read, survive being unavailable and
> resume, and detach — without any panel or compiler code knowing that service by
> name.

**Connect, consume, return, detach** — §G1, executed end to end by `pulse`.

**Survive being unavailable and resume** — the clause the brief calls decisive,
and it is proven three ways: a service that dies mid-pull leaves the cursor
unmoved and is served the same rows again; a service back after an hour is served
exactly the one item it had not acknowledged; and a service back past the replay
window is told so honestly, keeps a durable receipt of what it missed, and then
resumes rather than restarts. **A service that must start over after every
disconnect is not attached, it is restarted — and none of these does.**

**No service names in panel or compiler code** — asserted by a comment-stripped
grep over the five panel files, both operations-contract modules, the compiler,
and the new transport, against every service key that exists plus the ones 5b and
later will register. Zero offenders. Phase 2 proved the panel need not know a
recipe; this proves it need not know a service, and **the same grep now protects
both**.

---

*No deploys, commits, pushes, or state-changing git commands. One authorized
migration was applied to the live database under §5 and is recorded in full in
§E3 with its artifact hash, its read-back and its real-client smoke; no existing
table, column, grant or row was altered, and all three new tables hold zero rows.
Design Studio was not touched. The pre-existing dirty worktree was preserved.*
