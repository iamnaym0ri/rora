# Rora admin portal — UI refinement pass, completion report

**Date:** 6 September 2026
**Brief:** `docs/parkingLot.md` · **Recon:** `docs/reports/admin-portal-recon-2026-09-06/`
**Baseline:** `c319b540` (the recon commit) · **Delivered across:** `cd61599c`, `6d3af8dc`, `46c810d7`, `34ccb919`, `7e174503`, `3dd32de8`, `9c742580`, and this commit
**Scope executed:** R0 through R7, complete. Nothing deferred.
**Since:** a Platform Audience view was added on 7 September — see
[`audience-feature.md`](audience-feature.md).

---

## What this was

The portal was too dense to read and, in several places, said things that were
not true. The recon found 47 defects and 7 control observations; the brief
assigned them to eight phases. All 47 and all 7 are closed, corrected or
explicitly preserved, with the disposition of each in
[`closure-register.md`](closure-register.md).

Three findings the recon stated were **corrected with evidence** rather than
implemented as written. Each is recorded with the source that contradicts it —
none was quietly dropped:

* **F-24** — an empty policy config does not "zero every threshold"; every
  accessor falls back to a compile-time default. The real defect is quieter and
  still serious: activating `{}` silently discards every tuned value with
  nothing on screen distinguishing that from "no change".
* **The `lower(username)` index shortcut** — measured against an isolated
  PostgreSQL 17.6 database at 200,201 accounts, it changes nothing. Both
  `ILIKE '%x%'` and `ILIKE 'x%'` stayed sequential scans at an identical cost of
  5361.51 and 2,859 buffers. Wrong expression, wrong operator class, and a
  leading wildcard no b-tree can seek on.
* **The contrast findings** — measured as composited WCAG ratios rather than as
  alpha values, per the brief's own caution.

---

## Before and after, measured

Live measurement against the fixture harness at 1440×900. The "before" column is
the recon's own numbers, quoted rather than re-derived — re-running a probe
against the old checkout would be a different measurement dressed as the same
one. **No number here is converted into a score.**

| Measurement | before | after |
|---|---|---|
| **Review Queue** — viewport-heights of content | 11.2 | **1.15** |
| Review Queue — content height | 10,119 px | **1,037 px** |
| Review Queue — interactive controls | 332 | **77** |
| Review Queue — status badges | 151 | **51** |
| Review Queue — rows fully visible | 3 | **9** |
| Review Queue — table font size | 16 px | **16 px** |
| **Observations** — viewport-heights | 11.2 | **6.15** |
| Observations — raw JSON blocks on arrival | 25 | **0** |
| **Audit Log** — viewport-heights | 9.2 | **1.27** |
| Audit — server-side filters accepted | 3 | **7** |
| Operations — viewport-heights | 9.0 | 9.43 |
| Registry (was Control Plane) — viewport-heights | 5.8 | 5.99 |
| User Detail — viewport-heights | 5.0 | 5.05 |
| **Platform Readiness** — viewport-heights | 3.5 | **2.44** |
| Readiness — roll-up verdicts | 0 | **1** |
| Readiness — "show only what needs attention" | 0 | **1** |
| **Transparency** — distributions rendered | 0 | **3** |
| **Economics** — categorical line charts | 1 | **0** |
| Economics — categorical bars | 0 | **9** |
| **Support Services** — table width demanded | 1,088 px | **642 px** |
| Support Services — horizontally contained | no | **yes** |
| **Sidebar** — nav scrollHeight / clientHeight | 1,086 / 670 | **565 / 565** |
| Sidebar — destinations below the fold | 9 | **0** |
| Navigation — workspace selectors | 0 | **5** |
| Navigation — views with no nav entry | 11 | **0** |
| Navigation — addressable entries in the index | 0 | **40** |
| Browser titles — distinct across 7 pages | 1 | **7** |
| Page headings — `<h1>` per page | 2 | **1** |
| Run history — lifecycle and effect both shown | collapsed | **both** |
| Run history — open-run attention panel | absent | **present** |

**The table font size is in that list on purpose.** None of the density
reduction came from shrinking text, hiding evidence or deleting controls. The
whole-portal sweep asserts that nothing renders smaller than the smallest thing
the recon measured (10.24 px, `.status-badge`, unchanged since before this pass
— verified against `c319b540`).

**Three surfaces did not improve, and are reported as measured.** Operations
went from 9.0 to 9.43 viewport-heights because R5 added a run-filter row and R6
added a new-data banner — both are new capability, not new noise, but the page
is not shorter. Registry (5.8 → 5.99) and User Detail (5.0 → 5.05) are
unchanged within noise. None was a numbered finding; all three remain the
densest surfaces in the portal and are the obvious candidates for a later pass.

---

## Verification

Three complementary checks, as the brief required. Every number below is from a
run made for this report, not carried forward.

### Browser and visual

| Suite | Result |
|---|---|
| `verify-r0.mjs` | pass (F-01, F-02, F-11, F-19, F-20, F-24, F-46 evidence) |
| `verify-r1.mjs` | pass (control system, timestamps, modals, denial copy) |
| `verify-r2.mjs` | pass (scrolling, queue density, five viewports, corrected zoom) |
| `verify-r3.mjs` | **37 / 37** |
| `verify-r4.mjs` | **25 / 25** |
| `verify-r5.mjs` | **31 / 31** |
| `verify-r6.mjs` | **20 / 20** |
| `verify-r7-routes.mjs` | **9 / 9** |
| `verify-r7-visual.mjs` | **18 / 18** |
| `verify-r7-mutations.mjs` | **11 / 11** |

The whole-portal sweep covers **25 screens across 7 viewports** — 1440×900,
1280×800, 1024×768 with a coarse pointer, 1280×460, emulated 150% and 200%
zoom, and a compact 820px width. At every one: no unreachable control, no
unscrollable horizontal overflow, no sticky element taller than the viewport
without its own scroller, no shrunken text, and no page error.

Zoom is emulated as a **smaller CSS viewport at a higher device scale factor**.
The `zoom` CSS property does not re-evaluate media queries, so the first
measurement of this in R2 was wrong in both directions and the harness was
corrected.

Keyboard and focus are probed for real, not asserted from a screenshot: the
first 25 tab stops on the queue are all on screen and all show a focus ring; an
opened dialog contains focus and returns it to the control that opened it.

### Contract and isolated integration

| Suite | Result |
|---|---|
| `privilegeRouteContracts.test.mjs` | 74 / 74 |
| `privilegeListContracts.test.mjs` | 34 / 34 |
| `privQueryContract.test.mjs` | 26 / 26 |
| `privSearchContract.test.mjs` | 21 / 21 |
| `policyContract.test.mjs` | 15 / 15 |
| `privPortalRequestClass.test.mjs` | 15 / 15 |
| `privilegeDevProxyParity.test.mjs` | 4 / 4 |
| `reopenBlastCohortBinding.test.mjs` | 10 / 10 |
| `privPortalMount.test.mjs` (node:test) | 10 / 10 |
| `privStreamIsolated.test.mjs` (node:test) | 11 / 11 |
| `privPortalProductionBoundary.test.mjs` (node:test) | 9 / 9 |

Coverage spans dotted document/API classification, invalid and unauthorized
requests, structured operation failures, policy validation and stale activation,
cohort binding and replay, restore authority, query pagination and count
semantics, export failure, and stream lifecycle and revocation — the list the
brief named.

**Two failures remain and neither is this pass's.** Both were proved to belong
to uncommitted third-party work by stashing that work and re-running:

* `privilegeRouteContracts > temporary restriction blocks the user…` answers 503
  instead of 403. With `middlewares/requireAuth.js` stashed: **74 / 74**.
* `controlPlaneObservability.contract > bounded context excludes secret
  material` throws on `versePrivateContentIncluded`. With
  `observerArch/contextBuilder.js` stashed: **passes**.

Both files were restored immediately. Neither was staged in any commit of this
pass; a leak check ran before every one.

### Production-style build

The built artifact in `backend-logic/priv-portal-dist` is 736 KB across three
files, served through the real `attachPrivPortal` wiring on an ephemeral port
with a stub API router:

* the document route serves the SPA with a base href rewritten to the concealed
  mount;
* **a dotted system id reaches the SPA** — F-02, exercised through the real
  mount rather than only in a unit test;
* an API path and the SSE path reach the router, not the shell;
* a real asset is served and a **missing** one 404s without the shell, so a
  deploy mismatch cannot become a blank page with a syntax error;
* raw path traversal and malformed percent-encoding are refused **over a raw
  socket** — `fetch` normalises `..` out of a URL, so the first version of this
  check proved nothing;
* the bundle carries **no** credential, harness reference or fixture backdoor.
  `RESEND_API_KEY` appears once, as the readiness screen's label for a secret's
  presence, never its value.

---

## Route and tier reconciliation

All **44** declared routes walked at **three** tiers in a real browser.

| Tier | Permitted | Denied | Mismatches | Page errors |
|---|---|---|---|---|
| mod | 12 | 32 | **0** | **0** |
| admin | 42 | 2 | **0** | **0** |
| root | 44 | 0 | **0** | **0** |

An authorized view must render one `<h1>` and real content; an unauthorized one
must be refused and say what it needs. The oracle is the route's own
`AccessGate`, read from source — not the recon's minimum-tier counts, which
describe the policy gate and are not interchangeable with it.

The destination index states the same gate every route enforces (asserted
statically), an unknown path lands on the dashboard rather than a blank shell,
and every one of the 35 pre-existing URLs still resolves to itself. The two
merged destinations redirect: `/control-plane` → `/operations` and
`/control-plane/health` → `/control-plane/systems`.

---

## Mutation controls

The recon inventoried 64 by tracing every mutating path from its UI handler to
its service. **This report does not claim all 64 were proven against
production**, and no assertion was manufactured to produce that count.

What was proved:

* **The set is unchanged.** 65 mutation paths, 5 previews, 4 auth-plumbing
  paths — against the recon's 64 / 5 / 3. The one addition is R6's stream, which
  is a GET; the auth-plumbing difference is `/auth/step-up`, which the recon
  counted with the destructive controls.
* **The guards survived.** 89 `assertCan` call sites (recon: 90), 23 execution
  intent gates (recon: 23), 18 `executeOperation` dispatches.
* **The strongest chain is verbatim.** `ERASE ACCOUNT` and `PURGE RECORDS`
  typed acknowledgements unchanged.
* **The intentional asymmetry is preserved.** `halt_automation` and
  `halt_intelligence_routing` remain `mod`; `arm_automation` and
  `manage_intelligence_routing` remain `root`. An emergency stop nobody can
  reach is not an emergency stop, and an "improvement" that made halting harder
  would have been a regression.
* **C-1's repair holds.** The reopen blast still refuses an unbound cohort
  pre-effect.
* **C-4 is resolved.** Execute no longer carries a louder weight than Dry run.
* **The queue's controls are distinguishable at rest** — 5 distinct treatments
  across 7 controls, where the recon measured 1. Emergency's are uniformly
  danger-weighted, which is the correct answer there.
* A kill switch opens the portal's own confirmation, requires a reason and the
  full ceremony, and triggers **no native dialog**.

---

## Delivered, phase by phase

**R0 — the broken views.** A screen that crashed the shell; a classifier that
refused every dotted system id; a 409 whose run outcome was invisible; a failed
resolve that told nobody; an export that saved a 403 to disk under the report's
filename; a policy editor whose placeholder looked like a value; an outbound
blast whose approval was bound to nothing.

**R1 — one control system.** Five button weights where `--warning` and
`--danger` had been identical; one timestamp format with its zone; one operator
identity everywhere; real modals with focus containment; denial copy that names
the tier it needs and says a tier is not authority over a record.

**R2 — scrolling and density.** The queue from 11.2 viewport-heights and 332
controls to 1.15 and 77, with 9 rows visible instead of 3, and none of it from
shrinking type. A gate form reachable at 400px of viewport height. Support
Services contained. The Verse envelope in a dialog instead of shoved above the
list.

**R3 — the portal stops overclaiming.** Filters became server predicates; counts
became the matching set; an unavailable number stopped rendering as zero; two
charts stopped asserting things their data does not support; Readiness got a
verdict.

**R4 — findable.** One index; five workspaces; every view reachable from
navigation; two doors onto one catalog merged into one; every page named in its
heading, its breadcrumb and its browser tab.

**R5 — search.** A numeric handle became reachable; run history became
searchable; a command palette that navigates and copies but never executes;
index plans measured rather than assumed.

**R6 — live state.** One privileged stream, separate from the user gateway,
with three producers because a durable row emits nothing. 1 ms to a second
authorized session. Transport, freshness and delivery shown as three separate
facts, because a heartbeat proves none of the others.

**R7 — verification.** Everything above, re-run.

---

## Defects this pass's own verification found

Five, each fixed and recorded rather than quietly patched:

1. **R2** — at real 150% zoom the sidebar's account block and **Logout** had no
   scroll path. Found only after correcting the zoom emulation.
2. **R5** — the command palette keyed page results on `path`, and a destination
   and its first child deliberately share one. The duplicate React key let a
   stale row survive a narrowing query and broke `aria-activedescendant`.
3. **R6** — the stream hub imported the auth service, so importing a connection
   registry opened a Supabase client and no isolated test was possible.
4. **R6** — `dotenv` repopulates `REDIS_URL` at import, so deleting it before
   the imports does not keep a test off production Redis.
5. **R7** — `.sr-only` was a single-class rule above `.field input { width:
   100% }`, so two visually-hidden file inputs on Settings were 1,220 px wide
   and pushed the main scroller to 1,975 px at **every** viewport. The portal
   had a horizontal scrollbar on Settings with nothing to scroll to.

---

## Limitations, stated plainly

* **Frontend fixtures do not close backend findings.** Every backend finding is
  closed by a contract or isolated-integration test; the browser evidence sits
  beside it, never in place of it.
* **The backend was never started.** The recon found production credentials and
  schedulers inside the listen callback. Every backend test runs against an
  isolated composition with stubbed dependencies, a capturing mail stub, or a
  disposable container that was destroyed afterwards.
* **Nothing was applied to production.** Two migrations are prepared and
  deliberately unapplied — `PREPARED_2026-09-06_queue_top_confidence.sql` and
  `PREPARED_2026-09-06_privileged_search_indexes.sql` — each annotated with the
  measurement that justifies it and a rollback. Whether production is at the
  volume where those plans matter is an operator's judgement, not a consequence
  of this code change.
* **No kill switch was activated and no automation policy was armed.** The
  stream tests exercise the delivery path against an in-memory store.
* **The measured 1 ms is the single-instance direct-emit path.** A change made
  outside the portal is bounded by the watcher's 3-second interval, and the
  client is told that number rather than left to infer it.
* **The 64 mutation controls were not re-proved against production.** What was
  proved is listed above.
* **Three surfaces did not get shorter** and are reported as measured.
* **Two test failures remain**, both proved to belong to uncommitted
  third-party work in `middlewares/requireAuth.js` and
  `observerArch/contextBuilder.js`.

---

## Where everything is

| | |
|---|---|
| Finding-by-finding disposition | [`closure-register.md`](closure-register.md) |
| Phase checkpoints and commits | [`PROGRESS.md`](PROGRESS.md) |
| Index plans, measured | [`index-plan-report.md`](index-plan-report.md) |
| Live-state mechanism and latency | [`live-state-mechanism.md`](live-state-mechanism.md) |
| Route × tier reconciliation | [`route-reconciliation.json`](route-reconciliation.json) |
| Per-viewport visual measurements | [`visual-measurements.json`](visual-measurements.json) |
| Mutation control review | [`mutation-review.json`](mutation-review.json), [`mutation-paths.json`](mutation-paths.json) |
| Before/after measurements | [`before-after.json`](before-after.json) |
| Screenshots | [`screenshots/`](screenshots/) — 59 captures across R3–R7 |
| The regenerable harness | [`harness/`](harness/) |

### Re-running any of it

```bash
cd rora-admin-portal
RORA_ADMIN_PORT=4185 npx vite build && npx vite preview --port 4185 --strictPort &
for v in r0 r1 r2 r3 r4 r5 r6 r7-routes r7-visual r7-mutations; do
  node ../docs/reports/admin-portal-repair-2026-09-06/harness/verify-$v.mjs
done
node ../docs/reports/admin-portal-repair-2026-09-06/harness/before-after.mjs

cd ../backend-logic
SUPABASE_URL=http://127.0.0.1:1/stub SUPABASE_SERVICE_ROLE_KEY=k SUPABASE_ANON_KEY=k \
  npx vitest run tests/priv*.test.mjs tests/policyContract.test.mjs tests/reopenBlastCohortBinding.test.mjs
node --test tests/privStreamIsolated.test.mjs tests/privPortalMount.test.mjs tests/privPortalProductionBoundary.test.mjs
```

The stub Supabase URL is deliberate: `dotenv` does not override an env var that
is already set, so this keeps the client pointed at a closed local port. Using
the documented `DOTENV_CONFIG_PATH=.env` would load production credentials.
