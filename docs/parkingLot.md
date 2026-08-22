# BRIEF — Command Panel V2, Phase 7: Health and Diagnostics

**Executor:** fresh session, Codex. This brief carries its own context; do not assume prior conversation.
**Output report:** `doc_key='command_panel_phase_7_report'`
**Grounding, in the repository:** `doc_key='command_panel_phase_6_report'`, `doc_key='interpretation_layer_report'` (5d), `doc_key='analytics_coordinates_report'` (5c), `doc_key='command_panel_phase_4_report'`, `doc_key='command_panel_phase_3_report'`, `doc_key='command_panel_phase_2_report'`, `doc_key='command_panel_phase_0_report'`.
**Read Phase 3 and 5d in full before planning.** Phase 3 built the substrate you consume and declared the signals. 5d established the discipline for anything that makes a claim, and left you an explicit task in its §H7.

**This brief has a gate (§5). Build the honest reporting first; the scoring waits for authorization.**

-----

## 0. Context

### 0.1 The product

Rora is a platform where people create self-contained social spaces called Verses. A Verse instantiates a Recipe — Channel Hub (community and chat), Reader (publishing and archive), Showcase (visual gallery) — plus four recipes retired from new creation whose instances still run.

The Command Panel is the operational surface inside a Verse.

### 0.2 What Diagnostics is today

**A snapshot of what the browser already has.** It reads hydrated state — room counts, setup tasks, access requests, pins, manifest command rows, command groups — and displays it back, plus an audit-events read. The deep recon put it plainly: *“No inspected server probe evaluates dependencies, stuck jobs, storage, config drift, binding health, or invariant failures for the Verse.”*

So if a Verse is failing, the panel is the last place an owner would notice.

### 0.3 What the program built for you

**Phase 2 declared the signals.** Every recipe’s contract carries `healthSignals: [{ key, label, kind }]` where kind is `write`, `read` or `dependency`. Three per recipe, twenty-one across seven. Channel Hub declares message-writes, channel-reads, realtime-dependencies; Reader declares publication-writes, archive-reads, reference-dependencies; and so on.

**Phase 3 emits against them.** `operationalTelemetryObserver` observes every authenticated Verse request after the response finishes, and a data registry limits health observations to paths that have the declared meaning — a room edit cannot become a successful message write. A rejected 4xx is neutral activity; a 5xx read is `degraded`; a 5xx write is `failed`; 502/503/504 marks the matching dependency `unavailable` and a later relevant 2xx marks it `available`.

Those fold into hourly `health.<signal>` rollup rows carrying `{ events, succeeded, failed, degraded, available, unavailable, last_successful_at, last_failure_at, current_unavailable }`.

**And the program deliberately killed “uptime”.** No availability measurement exists and a Verse is not a service with an SLA, so the program map replaced it with four things that can be measured:

- last successful write
- failed writes in window
- degraded reads in window
- dependencies currently unavailable

**Phase 4 established the rendering discipline.** Every value traces to a canonical row, and every value is three-state: `ok` with a number, `unavailable` with a reason, or `not_applicable` with a reason. A value field is legal only in `ok`. This exists because analytics once returned `{ available: true, value: 0 }` on a *failed read*, so an outage rendered as a quiet week.

**5c added the coordinate.** Health signals were assessed for a channel dimension and deliberately excluded — *“a degraded read is a property of the service, not of the channel that was being read. A `channel-reads` failure per channel would attribute one outage to whichever channel the user happened to open.”* Health stays Verse-scoped.

**5d built the claim discipline, and declined your signals on purpose.** It interprets `activity.requests` and the one write-kind signal per recipe, and explicitly declined the read and dependency signals: *“A read failure is a health fact; Phase 7 owns health.”* Its statements are closed-vocabulary tokens with the prose authored in the service declaration, every number a sibling three-state result naming its exact window, and **silence as the common case**.

**Phase 6 left you a coordinate.** `data-tier` on the panel — `operator | member | visitor` — derived from capabilities. Its §I7 names it as the hook for a per-tier health surface.

### 0.4 What the owner asked for

> Diagnostics needs to find active anomalies within the Verse and showcase them, have a history, and an algorithm that monitors the Verse’s health somehow and sees how much it breaks down over x period of time, how much it’s healthy.

Three things, and they are deliberately ordered in this brief: **what is wrong now**, **what has been wrong**, and **is this Verse healthy** — the last being a claim, and therefore gated.

-----

## 1. Rules

1. **Repository truth beats this brief.** It was written without access to the code. Every prior phase found errors in its own brief: 5b corrected three premises, 5c inverted the brief’s central cost model, 5d found the panel did not render service results at all, 6 found that writing a custom role id into the role column would silently remove a member’s ability to read chat. Contradicting this document is a valuable finding; report it rather than adapting silently.
1. **Gather your own context before planning.** Read Phase 3’s observer and fold, Phase 2’s health declarations, 5d’s §H7, and the current Diagnostics section.
1. **Report honestly before scoring.** §5’s gate exists because a score is a claim, and this program has a rule about claims.
1. **No scope creep.** The terminal is Phase 8. Slow mode and the panel-off writer were deferred by Phase 6 and stay deferred. Support stays out of V2.
1. **Do not regress Phases 0–6.** Run their suites and report. The freeze must stay green or produce justified diffs.
1. **No migration is expected.** The rollup substrate exists and health rows already fold into it. If you believe you need DDL, **stop and report why** rather than designing one.
1. Another agent may be active. If a file appears mid-edit, note it rather than treating it as truth.

-----

## 2. Recon

Report before designing.

**2.1 — What health rows actually contain.** Drive the real fold. Per signal kind — write, read, dependency — what the aggregate holds, what `current_unavailable` means, when `last_successful_at` and `last_failure_at` are present, and how a `state`-kind dependency row differs from a counter.

**2.2 — What the observer actually observes.** Which routes map to which declared signal, per recipe. **Report the coverage honestly:** how much of a recipe’s real activity produces a health observation, and what produces none. Phase 3 noted that a background job performing no HTTP request emits nothing.

**2.3 — Diagnostics as it is.** Every value it currently shows and where each comes from. Which are hydrated client state, which are real reads, and which of Phase 3’s §F3 “does not ship” decisions removed something from it.

**2.4 — The coverage attestation problem.** 5d §H7 is a task assigned to you:

> A day is attested when the service ran on it or a bucket fell on it. A process down for part of a day reads as a quiet part of a day. The honest closure is a platform-wide heartbeat row that the observer’s own process writes on a clock, readable across Verses — which is a Phase 7 health substrate, not an interpretation-layer feature.

Determine what a heartbeat would be, where it would live, and what reads it. Note it is **platform-wide**, not per-Verse — which makes it the first thing in this program that is not Verse-scoped.

**2.5 — What already knows something is wrong.** Audit streams, the moderation queue’s own health, the service binding’s `boundaryHealth` and tap posture from 5a, Config Core’s drift job, the Design Studio binding states. **Some of these already answer “is this Verse broken” in their own vocabulary.** Determine what exists before building a second answer.

**2.6 — What “anomaly” could mean, given the data.** The owner asked for active anomalies. Determine what is actually detectable from health rows: a dependency currently unavailable, a write-failure rate above its own baseline, a signal that stopped reporting entirely. Report what is detectable and what is not.

-----

## 3. Honest reporting — build this first

**Three things, in order of certainty.**

**3.1 — What is wrong now.** The four measurable replacements for “uptime”, per Verse: last successful write, failed writes in window, degraded reads in window, dependencies currently unavailable. Each three-state, each traceable to a named rollup row with its window.

**A dependency that has never reported is not a healthy dependency.** `not_applicable` and `ok` and “we have never heard from it” are three different things and the first two are already spoken for. Decide how the third is expressed and be strict about it — this is the exact shape of the defect Phase 0 repaired at the analytics service.

**3.2 — What has been wrong.** History, from the hourly rollups: failure and degradation over time, per signal. 400-day retention at hour grain, 1,095 at day. Note 5c’s rule — **a slice retains 400 days, not 1,095** — though health carries no slice, so this may not apply to you. Verify rather than assume.

**3.3 — The Diagnostics rebuild.** Against canonical rows, through Phase 4’s three-state primitives, in the pattern every other section already follows. Phase 6’s `data-tier` is available if a per-tier view is warranted; decide and justify.

**What must not survive the rebuild:** anything read from hydrated client state and presented as a fact about the Verse’s condition. A count of rooms the browser happens to hold is not diagnostics.

-----

## 4. The heartbeat

5d’s §H7 task, and the first platform-scoped thing in this program.

The problem: a Verse’s telemetry cannot distinguish “quiet” from “the substrate was down”. From one Verse’s rows alone those look identical, and 5d’s day-grained coverage attestation only proves the process ran *on* a day, not all day.

**Design it and report before building**, because it crosses a boundary everything else in this program respects. Answer:

- What it records, at what cadence, and where. **No migration is expected** — determine whether an existing table can hold it.
- Who writes it. Phase 3’s observer runs in-process on every request; a heartbeat that only writes when traffic exists solves nothing.
- Who reads it, and what changes for a reader who has it. Specifically: does 5d’s coverage rule change, and if so is that this phase’s to change or a note for a later one?
- What it costs.
- **What it means when the heartbeat itself is missing.** A monitoring signal that fails silently is worse than none, and this is the second-order version of the problem it exists to solve.

-----

## 5. GATE — before any score or anomaly rule

**Build §3 and §4. Report. Do not build scoring or anomaly detection until authorized.**

A score is a claim, and this program has a discipline for claims that 5d wrote and proved:

- **Silence is the common case.** 5d’s exit test required that a Verse behaving normally produce *nothing*, and demonstrated it against nine identical weeks. A health surface that always says something has learned to say nothing.
- **Every claim is reconstructible.** An owner asking “why does it say that” must be answerable from stored rows.
- **Insufficient history is a first-class outcome**, not a degraded computation. 5d needed 35 covered days before it would compare anything.
- **Not modelling.** Baselines and deviation against a Verse’s own past. No trained weights, no hidden state.

The gate report must contain:

**5.1 — What is detectable**, per §2.6, with what data supports it.

**5.2 — The proposed score, if any, and what it would mean.** Including: what makes it move, what a “healthy” reading actually asserts, and **what it says when there is not enough history** — which, given nothing has ever been deployed, is every Verse for a long time.

**5.3 — The proposed anomaly rules**, each with its threshold, its minimum history, and the false-positive it is most likely to produce.

**5.4 — What you recommend not building.** Dropping is a legitimate outcome. Phase 6 dropped read-only mode because nobody could enforce it; a health rule nobody can substantiate should get the same treatment.

-----

## 6. After the gate

Build only what was authorized. Whatever is built follows 5d’s shape: closed-vocabulary tokens with prose in a declaration, numbers as sibling three-state values naming their windows, silence when there is nothing to say.

**Anomaly detection last**, per the program map: *“Honest reporting of what breaks before any attempt to score health.”*

-----

## 7. What must not regress

- **Typed results** from every command.
- **Confirmation at the boundary**, raise-only from manifests.
- **The shared authority** — `verseAuthorityParity.mjs` (61,440 paired assertions plus Phase 6’s custom-role sweep) and `verseAuthorityMatrix.mjs`.
- **Recipe-identifier and service-key isolation** — nothing in panel or compiler code names a recipe or a service.
- **Phase 6’s zero access change** — no built-in role’s rows may move.
- **The three-state rule** and Phase 4’s rendering discipline.
- **5a’s five failure paths**, **5b’s exit test**, **5c’s slicing discipline**, **5d’s silence**.
- **The freeze** — green, or a justified diff. Note 5d §H5: the freeze **cannot see the Insights section**, because no command row targets it. Diagnostics *is* reached by command rows, so your section is visible to it — but check rather than assume.

-----

## 8. Verification

- **Every health value traces to a named rollup row with its window.** That is the exit gate for §3.
- **A dependency that has never reported is distinguishable from a healthy one**, in the panel, not just in a test.
- **A forced read failure renders `unavailable` with a reason, not zero.** Phase 0 repaired this once; it must not return through a new door.
- **The heartbeat’s own absence is detectable.**
- **Freeze diffs**, justified.
- Prior-phase suites run and reported. Pre-existing red, **not yours to fix**: `showcaseCommandsContract` 46/49, `designStudioProductionIsolation` 10/12, `designStudioR4AuthorityApply` 11/12, `showcaseCatalogCompilerContract` 62/63, frontend lint at baseline (8 errors, all in files no recent phase touched).

**Cautions carried from every prior phase:**

1. **An approximated fixture does not throw here — it quietly produces a smaller, wrong answer.** Phase 0a lost three commands; 5c found a Phase 3 fixture keyed without the coordinate columns; **5d passed 35 of 35 tests against a timestamp format production does not use** — PostgREST returns `+00:00` where the service wrote `.000Z`. Build fixtures from the real registries and the real transport.
1. **The freeze has failed to measure what it generates four times**, most recently by being structurally blind to a whole section. Check its comparison list against its generation list.
1. **In-memory contract tests do not enforce database CHECKs.**
1. **Exercise the real client, not the design’s claim about it.** Phase 3’s migration was structurally perfect and functionally unusable because direct-pg creation did not inherit API grants.
1. **A test that reports the wrong thing is worse than one that fails.**
1. **The hardest defects in this program were never what the brief worried about** — 5a’s were a moving replay-window edge and a decaying posture, 5b’s a `NOT NULL`, 5c’s that a counter partitions where a gauge multiplies, 5d’s a stream and a string, 6’s a database function’s `ELSE RAISE`. **None was found by reading a design.**
1. **DNS to the Supabase host may take 15 seconds from a WSL environment** and time out undici’s connect. Report a skip explicitly rather than a failure.

-----

## 9. Report

`doc_key='command_panel_phase_7_report'`:

- **A — Recon.** Health row contents, observer coverage honestly stated, Diagnostics as it is, the coverage attestation problem, what already knows something is wrong, what an anomaly could mean.
- **B — Honest reporting.** The four measurements, their traceability, and how “never reported” is expressed.
- **C — History.** What is retained, at what grain, and what a gap means.
- **D — The Diagnostics rebuild.** What was removed, what replaced it, and the per-tier decision.
- **E — The heartbeat.** What it records, who writes and reads it, what it costs, and what its own absence means.
- **F — The gate.** §5 in full. **This is the section the owner reads before authorizing anything.**
- **G — Verification.** Everything from §8, and what remains unproven.
- **H — Findings.** Anything the grounding documents got wrong. Anything Phase 8 needs. **Anything this brief failed to anticipate.**

-----

## 10. Exit test

> Every health value the panel shows traces to a named rollup row with a defined window; a dependency that has never reported is visibly different from one that is healthy; and a forced read failure renders unavailable with a reason rather than a zero.

The middle clause is the one most likely to be got wrong quietly. **A dependency nobody has ever heard from is not a working dependency**, and a health surface that renders it as fine is the exact defect this program has repaired twice — once at the analytics service, once at the moderation summary. It must not return in the section whose entire job is to notice things being wrong.
