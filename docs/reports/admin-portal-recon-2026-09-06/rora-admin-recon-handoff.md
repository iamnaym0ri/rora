# Rora admin portal — reconnaissance handoff

**Date:** 6 September 2026 · **Brief:** `docs/parking3.md` · **Executor:** Claude Opus, in-repo
**Revision:** `4fc7df4341654c78a2b336ce7a2770b28d92acd3` (branch `main`)
**Status:** recon complete. **No application code was repaired, no configuration was changed, nothing was deployed.**

This packet is evidence for a reviewer who will write the repair execution brief. It does not
propose a rewrite and it does not treat density as the disease — density is a symptom of an
information architecture that gives every fact the same weight.

---

## 1. Diagnosis

### 1.1 What is actually wrong

The portal is not badly built. It is a genuinely careful system — the availability reason tokens,
the two-axis run state, the accounting-floor badge, the Verse moat, the four-level escalation
ladder on Emergency — that has **outgrown a single presentation grammar**. Thirty-two screen
components all render into the same flat stack of equally-weighted panels, so an operator's eye
has nothing to sort by. Five consequences, in the order they cost the owner time:

**D-1 — Nothing is summarised, so everything must be read.** Platform Readiness is the clearest
case: 8 panels, ~45 label/value rows, every row styled identically, and no verdict anywhere.
The one aggregate on the page ("Protection mode: DEGRADED") describes protections only. The
Review Queue is 11.2 viewport-heights tall with 332 interactive controls and 151 badges.
The Audit Log is 9.2 screens with 301 monospace runs. Observations renders 25 fully-expanded
JSON blocks — two fit on a screen. *(§5.6, F-28…F-33)*

**D-2 — Several screens display facts that are not true of the data set they claim to describe.**
The Queue's Origin, Reason-code and Sort controls filter only the 50 rows already loaded, and
then the header reports the post-filter count while the paginator beneath reports the pre-filter
one. The Audit Log's three dropdowns are built from whatever happens to be on the current page,
so an action that occurred yesterday is not merely unfound — it is not offered. Bug Reports'
severity summary counts one page of one tab. These are not cosmetic; an operator who trusts
them draws a wrong conclusion. *(§5.3, F-15…F-18)*

**D-3 — The controls do not tell you what they will do.** Measured at rest: `button--warning`
and `button--danger` are byte-identical (`1px solid rgba(255,255,255,.18)`, transparent,
`rgba(255,255,255,.94)` text), and `button--neutral` differs from both by 0.04 of border alpha.
In the Review Queue that makes **Clear, Soft-hide, Quarantine and Remove four identical
outlined buttons**; only "View Detail" (white fill) reads as anything. On Platform Readiness,
`Execute` on a destructive maintenance sweep is the loudest style on the page and `Dry run`
is a dim ghost. *(§5.4, F-34)*

**D-4 — Two screens are unstyled and one whole surface is unreachable.** `IncidentsScreen` and
`AutomationScreen` use fourteen class names that do not exist in `index.css`; their root
container measures `padding: 0px; border: none; background: transparent`, and their rows run
words together (`EMBED WORKER LEASE NOT RELEASEDmoderation.queue`). Every Observability
system-detail page 404s in production because every registered `systemId` contains a dot and
both the production and the dev guards reject any path with an extension. Two detail screens
render a blank page when the record is assigned to a known operator. *(§5.2, F-01, F-02, F-09, F-10)*

**D-5 — There is no way to find anything.** No global search, no command palette, no cross-screen
index. The audit log — the surface the brief names for "follow an event back to actor, target
and result" — cannot be queried by actor, by target, or by correlation id, **even though
PostgreSQL already carries a dedicated index for each of those three lookups**. *(§7)*

### 1.2 What must be preserved

These are not decorations; each one is a decision that took a phase to reach, and a refinement
pass that flattens them makes the portal worse.

| Keep | Where | Why it matters |
|---|---|---|
| Availability as a three-part answer — state + machine reason + text | `ControlPlaneScreen`, `OperationsScreen` | "unavailable", "not built" and "you may not" stay distinguishable |
| The two-axis run state (`lifecycle_state` × `effect_state`) never collapsed to success/error | `OperationsScreen.RunOutcome` | it is the only thing standing between "the request returned 500" and "something changed and nobody knows what" |
| The accounting floor badge and `state: ok / unavailable / not_applicable` gate | `IntelligenceScreen` | a spend total that silently excludes unpriced calls is a wrong number, and the screen says so |
| The rendered Verse moat, two columns that never blend | `VersesScreen` | the ownership boundary is legible in the UX, not only in middleware |
| The four-level escalation ladder before the kill switches | `EmergencyScreen` | the only teaching surface in the portal |
| `describeSource()` — "Admin portal override / Env fallback / Compile-time default" | `SystemScreen` | the configured-vs-effective distinction the rest of the portal needs |
| Preview → cohort fingerprint → bound execution intent | `ReservationsScreen` | an approval that cannot be replayed against a different send |
| Nav filtering and route gating that agree exactly at all three tiers | `PortalShell` + `AccessGate` | measured: 9/9 mod, 24/24 admin, 26/26 root |
| The master–detail split with a persistent editor | `SupportServicesScreen` | the right shape; it just needs a scroll structure |
| The visual language itself — black shell, hairline borders, uppercase micro-labels, tabular numerals | `index.css` | the owner likes it, and it is coherent |

---

## 2. Baseline, environment and reproduction

### 2.1 Revision and tree state

* HEAD `4fc7df43` on `main`, 6 Sep 2026.
* `rora-admin-portal/` and `backend-logic/priv-portal-dist/` are **clean** — `git status --porcelain`
  reports no modification in either. The built bundle and the source were last committed together
  in `6dffeaeb` (4 Sep 2026), so **the shipped bundle is not stale relative to this checkout** and
  the browser audit is not distorted by generated assets.
* The working tree is dirty elsewhere (frontend, backend auth/legal, landing, docs). None of it
  touches the admin portal. No concurrent work was disturbed.
* Portal source: 15,508 lines — 13,307 JS/JSX across 32 screens + 17 components + 8 libs, and
  2,201 lines of a single `index.css`.

### 2.2 What was run, and what was deliberately not

**Not run: the backend.** `backend-logic/server.js` starts the resident observer, the automation
scheduler, the Variant Layer workers, the moderation-review scheduler and the interpretation
scheduler *inside the listen callback*, against whatever `DATABASE_URL` resolves to — which here
is production. The Admin control-plane programme has already recorded that running the automation
cycle from a dev machine filed five CRITICAL incidents against production describing the laptop's
missing Redis route. Booting it for screenshots would have been a production write. It was not done.

**Run instead: the portal's own documented visual-test setup, with a wider mock.**
`rora-admin-portal` ships `tests/visual/helpers.ts`, a Playwright `page.route` harness that serves
a synthetic privileged session. That harness covers the Phase-1 screens only. The recon extends
the same pattern to the full API surface (`harness/mock.mjs`, `harness/fixtures.mjs`) at realistic
volume — a full 50-row queue page, 100 audit events, 44 operations, 34 Verses, 25 observations —
because the density problems under investigation do not appear at one row.

```
cd rora-admin-portal && npx vite --host 127.0.0.1 --port 4185 --strictPort
cd docs/reports/admin-portal-recon-2026-09-06/harness
RECON_OUT=./shots node capture.mjs      # 45 routes × 3 tiers, screenshots + DOM measurements
node probe.mjs && node probe2.mjs && node probe3.mjs && node probe4.mjs && node probe5.mjs
```

**One live read was performed:** a read-only `pg_indexes` / `pg_tables` catalog query over
`DATABASE_URL`, to answer §6's "inspect database indexes only for concrete supported queries".
It is non-mutating, touches no application row, and materially changed the search conclusion
(§7). No other production access of any kind occurred.

### 2.3 Environment limitations, stated plainly

| Limitation | Consequence for this packet |
|---|---|
| The portal was rendered against fixtures, not live data | Every screenshot is labelled FIXTURE. Volumes are representative, not measured from production. Nothing here claims to be observed production behaviour. |
| The backend was never started | Server-side effects were **source-traced**, never executed. No mutation control was exercised end to end. §6 says so for each one. |
| Port 4174 (the portal's own configured port) is held by a stale `rora-frontend` vite preview; 4173/4177/4178/5173 are also occupied | `npm run test:visual` in `rora-admin-portal` cannot start its `webServer` as configured (`--strictPort`, `reuseExistingServer: false`). The recon used 4185. This is an operator-machine condition, not a repo defect, but it blocks the documented command until those processes are stopped. |
| Repo SQL is not a complete index inventory (this repo applies most migrations directly and keeps no ledger) | The index list in §7 came from the live catalog, not from `scripts/sql/`. |
| No timing was measured for operator journeys | §4 records navigation steps and information needed, never seconds. No usability study was performed and none is claimed. |

### 2.4 Coverage

| | Count |
|---|---|
| Routes declared in `App.jsx` | 45 (44 screens + 1 wildcard redirect) |
| Distinct screen components | 32 |
| Sidebar entries in `NAV_GROUPS` | 26 |
| Routes with no sidebar entry | 19 — 7 legitimate detail routes, 1 wildcard redirect, and **11 top-level views reachable only via an in-page sub-nav** (7 Observability + 4 Intelligence) |
| Routes rendered in a browser | 44 of 44 real screens, at three tiers (mod / admin / root) |
| Routes that failed to render | **3** — `/bug-reports/:id`, `/feedback/:id` (blank page, F-01), `/control-plane/systems/:id` (unreachable, F-02) |
| Backend action keys traced | 113, across 3 tiers (29 mod / 54 admin / 30 root); 20 require step-up |
| Control-plane operations catalogued | 44 |
| Mutation controls inventoried | 64 (§6) |
| Mutation controls executed against a real backend | **0** — deliberate; see §2.2 |

Nothing was skipped for convenience. The complete route × capability × endpoint inventory is
`admin-inventory.json`; its `fieldDefinitions` block defines every column and every record
carries the `S-nn` id that findings below reference.

---

## 3. Current architecture

### 3.1 Shell and scroll ownership

```
html / body / #root         height:100%  overflow:hidden        ← the document NEVER scrolls
└── .portal-shell           grid 220px | minmax(0,1fr), 100dvh
    ├── .portal-sidebar     flex column, overflow:hidden
    │   ├── __head          fixed
    │   ├── .portal-nav     flex:1 1 auto; min-height:0; overflow-y:auto   ← SCROLLER 1
    │   └── __footer        fixed (identity + logout)
    └── .portal-main
        └── .portal-main__scroll  overflow-y:auto; padding:1.6rem          ← SCROLLER 2
            └── <Outlet/>   the screen
                └── .table-scroll  overflow:auto                           ← SCROLLER 3 (x only, in practice)
```

Two intended scrollers, both correctly constructed — the `minmax(0,1fr)` row and the
`min-height:0` on the nav are exactly the fixes those layouts need, and the comments in
`index.css` show they were reasoned about. The problems are at the edges: scroller 3 never
scrolls on the axis it was built for (F-03), a fixed `.batch-bar` overlays scroller 2 without
reserving space (F-04), and the `#root { overflow:hidden }` that makes the shell rigid also
makes the login form unreachable at short viewport heights (F-07).

### 3.2 Data flow

```
screen  →  lib/api.js (fetch, credentials:include, x-priv-csrf-token)
        →  /p/:token/<path>   [dev: vite proxy DERIVED from PRIV_PORTAL_API_PATTERNS]
        →  routes.js portal mount → privilegeSessionMiddleware → privilegeRouter
        →  assertCan(actor, action)  →  service  →  Supabase / Postgres
```

`PortalContext` holds exactly one server-derived thing: `availableActions`, from
`getAvailableActions(tier)` — a **pure function of tier**. The portal therefore knows what an
operator may do *in general* and can never know what they may do *to a particular object*.
That is the correct boundary (presentation is not authorization) and it is why every
"disabled" control in the UI is either a tier check or a client-side guess.

**Update model: there isn't one.** Grepped across the whole portal:

* `EventSource` / `WebSocket` — **0 occurrences**.
* `setInterval` — **1 occurrence**, the 1-second session-expiry countdown in `PortalShell`.
* Every screen loads once on mount. Freshness comes from a manual `Refresh` button, or from
  navigating away and back. There is no shared cache, no revalidation, no stale marker.

### 3.3 Shared components

| Component | Used by | Note |
|---|---|---|
| `StatusBadge` | ~all | drops the `title` prop it is given (F-22) |
| `ModerationActionBar` | Queue rows, Content Detail | the single largest density source: up to 5 buttons per row, and the confirm expands *inside* the row (F-05) |
| `InlineStepUpPanel` | 9 screens | password + TOTP + reason + typed-ack; the right pattern |
| `InlineConfirmPanel` | Accounts, Intelligence | used in 2 of ~20 confirm sites; the others hand-roll |
| `Paginator` | Reports, Appeals, Audit, Bug Reports, Feedback | `hasNext = loadedCount >= limit` is a guess, and there is no total anywhere |
| `JsonBlock` | 6 screens | always fully expanded, never collapsed |
| `CostSeries` | Intelligence economics only | the portal's **only** chart |
| `TimeRangeControl` | Intelligence only | Performance and Transparency each hand-roll date inputs instead |
| `loadAccountDirectory` | Queue, Bug Detail, Feedback Detail | exists, returns `byId`, and is the unused fix for F-26 |

`ControlPlaneScreen` and `OperationsScreen` carry **copy-pasted** `RISK_TONE`,
`AVAILABILITY_TONE`, `label()`, `Availability` and `Requirements`. That duplication is the
mechanism by which F-39 (two nav entries showing the same catalog) will drift.

---

## 4. Operator task walkthroughs

Walked with fixtures at 1440×900 as root. Steps counted; no timings claimed.

| Task | Path taken | Where it breaks |
|---|---|---|
| **Find a user from a handle → reach a permitted action** | Users → type ≥2 chars → Search → card → `/users/:id` | Works. But "Active reports" on the detail page reads `location.state.user.active_reports_against`, so a **deep link or refresh silently shows nothing** for a field the list page had (F-27). Search is `ilike '%q%'`, so a numeric username is unfindable (it is routed to an exact-id lookup). |
| **Find a Verse from a slug** | Verses → type in "slug contains…" → **click Apply** | Enter does nothing; the effect hook has an empty dependency array. Selecting a Verse inserts its detail **above** the list, so the list jumps and the reader's position is lost (F-42). |
| **Find a moderation case → evidence → action** | Reports → row click → Content Detail | Good: row navigation carries `from` + `fromLabel`, and the Back button restores the exact query. This is the best navigation in the portal and should be the pattern everywhere. |
| **Diagnose an unhealthy subsystem** | Observability → Platform Health → click a system | **Dead end.** `/control-plane/systems/postgres.primary` 404s (F-02). The drill-down target of the health table does not exist in practice. |
| **Inspect a worker / queue / policy: configured vs effective** | System Controls, Support Services, Automation | System Controls does this properly (`describeSource`). Support Services does it properly (`runtimeControllable` / `runtimeEvidence` / "Availability is read-only because this catalog policy has no verified runtime consumer"). Automation does it properly (posture banner + per-policy breaker). **This distinction is well handled and is the model for the rest.** |
| **Understand an Intelligence run: advice vs proposal vs executed change** | Intelligence → Economics / Reliability / Routing | Handled with unusual care. The floor badge, the `possiblyProcessed` danger tone and "executable: no" on recommendations all hold the line. |
| **Preview a configuration control's consequences** | Intelligence → Routing → Preview & arm | The diff-before-arming is right. But the arm button is `<button className="button">` with no variant — it renders as **bare uppercase text with no border or background**, and the step-up panel that follows is given no `title`, so it shows an empty `<h3>` (F-34, F-46). |
| **Follow an audit event to actor, target, result** | Audit Log | **This is the weakest journey.** No search by actor, target or correlation id. The dropdowns list only values present on the current 100 rows. Actors you cannot resolve render as an 8-character prefix (`b21c9f4e…`), so two different operators are indistinguishable. Detail is an expanded raw JSON payload. |

---

## 5. Findings

Severity: **Critical** (blocks a task or destroys work) · **High** (misleads, or costs an operator
a task every time) · **Medium** · **Low**.
Confidence: **Observed** (rendered in the browser against fixtures) · **Source-traced** ·
**Live-verified** (read-only production catalog) · **Unverified**.

### 5.1 Observed defects — things that are broken today

| ID | Finding | Surface | Sev | Conf |
|---|---|---|---|---|
| **F-01** | **Bug Report Detail and Feedback Detail render a completely blank page** whenever the record is assigned to an operator the viewer can list. `getAccountLabel(id, accountMap)` from `format.js` expects `Map<id, username>`; both screens hand it `loadAccountDirectory().byId`, which is `Map<id, accountObject>`. React receives an object as a child and unmounts the tree. Measured: `#root` childCount 0, body text length 0. The correct helper, `getAccountName` in `accountDirectory.js`, exists and is imported nowhere. | `BugReportDetailScreen.jsx:350`, `FeedbackDetailScreen.jsx:176` | Critical | Observed + source-traced |
| **F-02** | **Every Observability system-detail page is unreachable, in dev and in production, for the document *and* its API call.** `routes.js:26` and `vite.config.js` both reject any portal path where `path.extname()` is truthy. All 33 registered `systemId`s contain a dot (`postgres.primary`, `worker.embed`, …), so `extname` returns `.primary` / `.embed` and the guard fires before the SPA fallback and before `privilegeRouter`. The route allowlist explicitly admits `[A-Za-z0-9._-]+` for this path, so the design intends it to work. Live dev server: document request → **HTTP 500**; parent listing → 200. | `backend-logic/routes.js:26`, `rora-admin-portal/vite.config.js`, `ObservabilityScreen` view `system` | High | Source-traced + observed in dev |
| **F-03** | **Table column headers never stick.** `.data-table th` sets `position:sticky; top:0`, but its scrollport is `.table-scroll`, which has no height constraint and therefore never scrolls vertically — measured `false` on all 10 table screens. After 2,500px of scroll the `<th>` sits at y=−2204 and three data rows are on screen with no headers at all. | all table screens | High | Observed |
| **F-04** | **The batch action bar grows to 78% of the viewport and cannot scroll.** `.batch-bar` is `position:fixed; bottom:0` with `overflow-y: visible` and `max-height: none`. Arming a batch Remove puts a 4-row textarea plus a 13-checkbox reason fieldset inside it: measured **701px tall in a 900px viewport**, hiding 5 table rows. `.portal-main__scroll` reserves no bottom space for it (`padding-bottom: 25.6px`). At a 720px viewport the Confirm button leaves the screen with no way to reach it. | `QueueScreen` | High | Observed |
| **F-05** | **A row-level confirm inflates a table row 4.6×.** Opening "Remove" on one queue row grows it from **202px to 940px** and injects 13 reason-code checkboxes into a `<td>`. Every other row is pushed off screen. | `ModerationActionBar` in `QueueScreen` | High | Observed |
| **F-06** | **The batch bar is offset into dead space on a tablet.** `.batch-bar { left: 220px }` hardcodes the sidebar width. The `max-width: 980px` rule resets it to 0, but the coarse-pointer drawer breakpoint (600–1399px) does not. Measured at 1024×768 with touch: sidebar is `position:fixed`, translated `-300px` off-canvas, and the bar still starts at x=220 — 220px of empty gutter. | `index.css` `.batch-bar` | Medium | Observed |
| **F-07** | **The login form becomes unusable below ~500px of viewport height.** `#root { overflow:hidden }` forbids document scroll; `.gate-screen { min-height:100vh }` centres a 499px form. Measured at 1280×460: submit button bottom at y=476, `documentScrollable: false` — **the Enter button cannot be reached**. Paired baseline at 520px is fine. This is roughly 150% browser zoom on a 720p laptop. | `GateScreen`, `index.css` | Medium | Observed (paired) |
| **F-08** | **Sticky is applied to the wrong column on detail screens.** `.detail-panel--rail` (the history) is sticky; the action column is not. On User Detail the rail measures 4,318px and the action column 311px, so after 2,000px of scroll **the Action bar is at y=−1670 and gone** while the history stays. The operator reads the record, decides, and must scroll back up to act. | `UserDetailScreen`, `ContentDetailScreen`, `SupportServicesScreen`, `PolicyScreen` | Medium | Observed (paired) |
| **F-09** | **Incidents and Automation are structurally unstyled.** Fifteen class names used by those two screens have no rule in `index.css`: `screen`, `screen-header`, `screen-toolbar`, `screen-note--warning`, `toggle`, `text-input`, `emergency-panel--armed`, `control-plane-card`, `control-plane-card__badges`, `control-plane-conditions`, `control-plane-details`, `control-plane-timeline`, `control-plane-timeline__entry`, `control-plane-timeline__head`, `control-plane-timeline__at`. Measured: root container `padding:0px; border:none; background:rgba(0,0,0,0)` versus `20px / solid / rgba(0,0,0,0.84)` on every other screen. Visible consequence: `EMBED WORKER LEASE NOT RELEASEDmoderation.queue`, `evidence_freshthreshold=30`, and words breaking mid-syllable ("ob server promotion"). Reproduce with `harness/check-undefined-classes.mjs`, which also reports two harmless BEM modifiers (`screen-panel--queue`, `screen-panel--system`) whose base class carries the styling. | `IncidentsScreen`, `AutomationScreen` | High | Observed |
| **F-10** | **The Incidents list has five cells in a four-track grid and no column headers.** Measured `gridTemplateColumns` = 4 tracks, `cellCount` = 5, `distinctRowsOccupied` = 2, `hasColumnHeaders: false`. The declared-at timestamp wraps onto a phantom second row and the routed-tier column ("root" / "admin" / "unrouted") is unlabelled. `index.css` already carries `--cols3/4/5` modifiers for exactly this problem; Incidents and the Automation decision log use neither. | `IncidentsScreen`, `AutomationScreen` | High | Observed |
| **F-11** | **A 409 that carries a real run outcome is never rendered.** `OperationsScreen.jsx:179` and `:255` read `err?.body?.state`. `ApiError` exposes `payload`, never `body` — nothing in the portal reads `error.payload`. The code's own comment says "A 409 carries a real outcome, not a failure: the run may have landed open. Render it rather than showing only the message." The property name defeats it, so **the operator sees an error string and is never told the run is open**. | `OperationsScreen.jsx:179,255` vs `lib/api.js:18` | High | Source-traced |
| **F-12** | **The emergency overlay is not a modal.** `role="dialog" aria-modal="true"`, but Escape does not close it (measured: still open), focus is not moved into it on open, and Tab reaches the sidebar behind it (measured: focus landed on `A.portal-nav__link`). By contrast the image lightbox in Content Detail *does* handle Escape — the two overlays disagree. | `EmergencyOverlay.jsx` | Medium | Observed |
| **F-13** | **The password visibility toggle has no focus indicator at all** — `.portal-password-toggle:focus-visible { outline: none }` with no replacement; measured `outlineStyle: none, boxShadow: none`. It sits inside every step-up panel, i.e. on the path of every destructive action. Elsewhere the portal relies on the UA default ring and defines no focus treatment of its own. | `index.css:498-503` | Medium | Observed |
| **F-14** | The `AccessGate` refusal reads "Your current privileged session cannot access this screen" and **never says which tier would grant it**, so an operator cannot tell "ask for elevation" from "this does not exist". *(The gate itself is correct — see §6.1.)* | `AccessGate.jsx` | Low | Observed |

### 5.2 Screens that claim more than the data supports

| ID | Finding | Sev | Conf |
|---|---|---|---|
| **F-15** | **Queue filters are half server-side and half not, and nothing says so.** `subjectType` and `assignedTo` go to the server; **Origin, Reason code and Sort are applied in the browser to the 50 rows already loaded**. Selecting "Origin: Verse" then reading "3 items loaded" implies three verse items in the queue. `hasNextPage` is computed from the *unfiltered* fetch length, so pagination and the count disagree by construction. | High | Source-traced |
| **F-16** | **The Audit Log's filters cannot find anything not already on screen.** The `/audit` route reads only `limit`, `offset`, `since`. The UI's Action-type and Target-type dropdowns are populated from `new Set(events.map(...))` — the current page — and applied client-side. `getAuditEvents()` in `privilegeAuditService.js` **already accepts `actionType` and `actorTier`** and the route never passes them; `getAuditByAction()` exists and is called from nowhere. Target filtering has no server counterpart at all. | High | Source-traced |
| **F-17** | Bug Reports' header summary ("Critical / Moderate / Minor") counts **only the current page of the current severity tab**. On the Critical tab it necessarily reads `Critical n / Moderate 0 / Minor 0`, which looks like a platform total. | Medium | Source-traced |
| **F-18** | Reports and Audit each display **two different counts of the same set** on one screen: `table-meta` shows the post-client-filter length, `Paginator` shows the pre-filter length. | Medium | Observed |
| **F-19** | **A failed report resolve or escalate shows the operator nothing.** `handleReportAction` has no `catch`; it is invoked from `onClick` without `await`, so a rejection becomes an unhandled promise. The busy flag clears, the row does not change, and no error appears. | High | Source-traced |
| **F-20** | **A failed transparency export downloads as a successful file.** `handleExport` calls `fetch` directly instead of `apiRequest`, never checks `response.ok`, and blobs whatever came back into `rora-transparency.json`. A 403 or 500 body is saved to disk under a filename that says it is the report. | Medium | Source-traced |
| **F-21** | **Emergency shows one state row's activation time under two panels.** `currentState.activated_at` and `.message` are rendered inside *both* the Writes-Disabled and the Full-Lockdown panel. With `state = full_lockdown`, the Writes-Disabled panel displays the lockdown's activation time beside its own **INACTIVE** badge. | Medium | Source-traced |
| **F-22** | **`StatusBadge` silently drops `title`.** Measured on Control Plane: 44 availability badges, **0 with a title attribute**. `Availability` passes `title={availability.text}` and Readiness passes `title={observation.reason}` — the server's human-readable explanation for every "unavailable" / "stale" answer is computed, sent, and thrown away. | High | Observed |
| **F-23** | **`--portal-text` is used twice and defined nowhere.** `.paginator__info strong` resolves to `inherit`, so the record numbers render at the same `rgba(255,255,255,.42)` as the surrounding dim text — measured identical. The emphasis is a no-op. (`.observer-nav__link--active` inherits a brighter colour by luck, so it is unaffected.) | Low | Observed |
| **F-24** | **The policy editor's placeholder looks like a value.** `Create version` shows an empty textarea whose *placeholder* is the current config JSON. `JSON.parse(configText \|\| "{}")` means an operator who believes the pre-filled text is the document and submits creates a version with config `{}` — which, once activated, zeroes every threshold. There is no "clone active version", no diff against the active version, and no schema validation. | High | Source-traced |
| **F-25** | **Two timestamp formats coexist and neither states a timezone.** `formatDateTime` renders `Sep 06, 2026, 01:02 PM`; Incidents, Automation and Verses call `new Date(x).toLocaleString()` directly and render `9/6/2026, 1:05:59 PM` — both appear on the Incidents page. `Intl.DateTimeFormat` is constructed with no `timeZone`, so everything is browser-local and unlabelled. | Medium | Observed |
| **F-26** | **Operator identities render as raw ids across five screens.** Queue's "Assigned" column, Bug Reports' and Feedback's "Assigned to", Accounts' "Promoted by", and Audit's "Actor" all show a UUID or an 8-character `shortId` prefix whenever the account is not in a locally-loaded list. Queue already loads the mod directory for its assign dropdown and does not use it for the column. | Medium | Observed |
| **F-27** | **"Active reports" on User Detail exists only when you arrive from the list.** It reads `location.state?.user?.active_reports_against`. A deep link, a refresh, or a Back navigation loses it with no indication that a number is missing rather than zero. | Medium | Source-traced |

### 5.3 Density and presentation

Measured at 1440×900 as root. `screens` = content height ÷ viewport height.

| Screen | screens | content px | controls | badges | mono runs | raw JSON |
|---|---|---|---|---|---|---|
| Review Queue | **11.2** | 10,119 | **332** | 151 | 151 | 0 |
| Observations | **11.2** | 10,109 | 38 | 101 | 51 | **25** |
| Audit Log | 9.2 | 8,235 | 37 | 201 | **301** | 0 |
| Operations | 9.0 | 8,061 | 49 | 132 | 178 | 0 |
| Automation | 7.1 | 6,405 | 34 | 57 | 177 | 0 |
| Control Plane | 5.8 | 5,256 | 30 | 102 | 104 | 0 |
| User Detail | 5.0 | 4,483 | 39 | 92 | 33 | 0 |
| Platform Readiness | 3.5 | 3,127 | 36 | 11 | 5 | 0 |

| ID | Finding | Sev |
|---|---|---|
| **F-28** | The Review Queue puts **five action buttons plus an assign control on every one of 50 rows** — 332 controls on one page. Only three rows fit on screen. Reviewing a full page means eleven screens of scrolling past 300 buttons you will not press. | High |
| **F-29** | **Platform Readiness has no verdict.** 8 panels, ~45 rows, uniform weight, no roll-up, no "show only what is not OK". Values are raw internal enums shown verbatim (`in_memory`, `shared_db`, `redis_unconfigured`, `full`), and the same kind of fact gets three renderings on one page: a `YES` badge, a bare token, and a latency string. | High |
| **F-30** | **Transparency discards the distributions it fetched.** `by_reason_code` arrives with seven named counts and is rendered as **"REASONS TRACKED: 7"** — the cardinality of the object. `by_subject_type` likewise. This is the single clearest "should be a chart" case in the portal, and the data is already on the client. | High |
| **F-31** | **The portal's only chart plots categorical data as a time series.** `CostSeries` is a line-and-area sparkline; Economics feeds it `byWorkloadProviderModel.map(b => ({label: b.model, value: b.amount}))`. Measured `aria-label`: *"spend by model: 9 buckets, peak $0.92"*, x-axis labels `claude-sonnet-5 … gpt-5.5-mini`. **A line drawn between unordered model names asserts a trend that does not exist.** | High |
| **F-32** | Platform Policy prints the same configuration twice, stacked: a curated `activeConfigPreview` `JsonBlock` immediately followed by the full `policy_config` `JsonBlock`, of which the first is a strict subset. | Medium |
| **F-33** | **Badges stretch to their column width.** Measured on Audit: a 3-character `Mod` badge renders **137px wide in a 137px cell**, because `.stacked-cell` is a flex column and `.status-badge` has no `align-self`. `index.css` already fixes exactly this — but only inside `.control-plane-table--cols3/4/5`. Everywhere else a status chip reads as a filled bar. | Medium |
| **F-34** | **Destructive and routine controls are indistinguishable at rest.** Measured: `--warning` and `--danger` are identical (`rgba(255,255,255,.18)` border, transparent, `.94` text); `--neutral` differs by 0.04 border alpha. `.button--warning` is declared **twice** in `index.css` and the second declaration overwrites the amber treatment of the first. Consequences: Clear / Soft-hide / Quarantine / Remove look the same in the queue; on Readiness the destructive `Execute` is `button--accent` (the loudest style available) while `Dry run` is a dim ghost; `<button className="button">` with no variant renders as bare text (Intelligence "Preview & arm"). | High |
| **F-35** | **Support Services' table is permanently clipped.** `.support-services-table { min-width: 68rem }` (1,088px) inside the 1.4fr column of a `detail-layout` — measured scrollport **642px**. Three of six columns are off-screen behind a horizontal scrollbar that sits below the fold. | Medium |
| **F-36** | Reservations' search-results table is the **only** `data-table` in the portal not wrapped in `.table-scroll`, so its 58rem minimum overflows the panel and pushes the horizontal scrollbar onto the main content scroller. | Medium |
| **F-37** | **Nine of 26 sidebar destinations are below the fold at 900px** — measured nav `scrollHeight` 1,086 vs `clientHeight` 670. The hidden nine are Platform Observability, Intelligence, Incidents, Automation, Accounts, Platform Policy, **Emergency Controls, System Controls** and Settings: the entire root-only group, reachable only by scrolling a nested scroller inside a rail that looks static. | High |
| **F-38** | **Eleven top-level views have no sidebar entry** — 7 of Observability's 8 sub-views and 4 of Intelligence's 5 live behind in-page sub-navs; only the first of each is linked. Nothing in the sidebar suggests that "Platform Observability" is eight screens. | Medium |
| **F-39** | **Control Plane and Operations are two sidebar entries onto the same 44-operation catalog**, rendered by copy-pasted `Availability`/`Requirements`/`RISK_TONE` code in both files. Separately, `/control-plane/health` and `/control-plane/systems` are two routes and two sub-nav chips that call the same endpoint and render the same component with the same props. | Medium |
| **F-40** | **Every page's browser tab reads "Privileged Access".** `document.title` is never assigned anywhere in the portal. And the first `<h1>` in DOM order is the sidebar brand `Rora`, so every page has two `<h1>`s and the page's own name is the second one. | Medium |
| **F-41** | Observability's `<h1>` is "Platform Observability" for all eight sub-views; the header never names the object on screen. Anomaly detail says "Platform Observability" above one anomaly. | Medium |
| **F-42** | Selecting a Verse inserts the envelope detail **above** the inventory list, so the list jumps down and the operator's scroll position is destroyed. The containment contract — 7 covered surfaces, 5 uncovered, plus two forms and the history — is squeezed into half of a 1fr/1fr grid (~530px). | Medium |
| **F-43** | **No `aria-live` region anywhere.** Every success, error and busy state (`inline-success`, `inline-error`, "Working…") is announced to nobody. | Medium |
| **F-44** | **No `prefers-reduced-motion` block**, while the boot screen animates an infinite pulse and the drawer/overlay/pfp transitions run unconditionally. | Low |
| **F-45** | `window.confirm` (case-note delete, recommendation approve) and `window.prompt` (recommendation dismiss reason) sit inside a portal that has its own `InlineConfirmPanel` and typed-acknowledgement pattern. | Low |
| **F-46** | Intelligence's arming step-up is rendered as `<InlineStepUpPanel busy={busy} onSubmit=… />` with **no `title` and no `description`** — the component renders an empty `<h3>` — and `busy` is not a prop it accepts. The final confirmation for changing which vendor serves live traffic has a blank heading. | Medium |
| **F-47** | `.mono` is declared twice in `index.css` (line 104 JetBrains Mono; line 2130 `ui-monospace` at 0.8rem). The later wins, so `.mono` cells and `.data-table th` / `.detail-meta-grid__label` — which still take the first rule — use **two different monospace stacks at two sizes**. | Low |

### 5.4 Missing evidence — recorded, not guessed

* **No mutation was executed end to end.** Every effect claim in §6 is source-traced. Whether a
  given control's stored value is honoured by its runtime consumer was verified by reading the
  consumer, not by flipping the switch.
* **Restriction history** on User Detail says, in the product itself, "Restriction history is not
  available from the current backend detail payload." That is a data gap, not a UI gap, and the
  screen is honest about it. It should stay honest and be fixed at the source, or the tab removed.
* **Contrast ratios were not computed.** Border alphas were measured; WCAG ratios were not.
  A refinement pass should compute them for the hairline borders (`rgba(255,255,255,.06–.18)`
  on `#000`), which are almost certainly below 3:1 for non-text UI.
* **`content_moderation_state` does not exist** under that name; the live table is
  `moderation_subject_state`. Any repair brief that names tables should use the live names in §7.

---

## 6. Capability boundaries and control correctness

### 6.1 The capability matrix

`ACTION_TIERS` in `privilegePolicyGate.js` is the single authority: **113 actions**, three tiers,
cumulative (`isTierAtLeast`). Per tier: **29 mod, 54 admin (incl. mod), 30 root (incl. admin)**.
**20 actions require a fresh step-up.** The full table is `admin-inventory.json` →
`capabilityMatrix.actions`.

Two structural properties, both verified and both worth stating in the repair brief:

1. **Availability is a pure function of tier.** `getAvailableActions(tier)` reads no target and no
   scope. The portal can honestly say *"a mod may restrict a user"*; it can never say *"you may
   restrict **this** user"*. Every UI affordance that looks scope-aware is either a tier check or a
   client-side inference. Any capability display in the redesign must not imply otherwise.
2. **Presentation and gating agree exactly.** Measured across the 26 top-level routes × 3 tiers: the sidebar
   shows 9 / 24 / 26 destinations for mod / admin / root, and the `AccessGate` denies exactly the
   complement in every case — 17 denied for mod, 2 for admin, 0 for root. **No orphan link, no
   silently-reachable screen.** This is a real strength and the redesign must not regress it.
   It remains true that this is presentation, not authorization: `assertCan` re-checks server-side
   on every call and logs every rejection to `privilege_audit_log`.

The tiering follows one stated rule that the UI should make visible rather than hide: **the safe
direction is cheap and the dangerous direction is expensive.** `halt_automation` and
`halt_intelligence_routing` are `mod`; `arm_automation` and `manage_intelligence_routing` are
`root` + step-up. An emergency stop nobody can reach is not an emergency stop.

### 6.2 Mutation controls — the inventory

The portal calls **67 distinct POST/PATCH/DELETE paths**, plus five moderation verbs hidden
behind a computed key (`ACTION_ENDPOINTS[actionKey]`). Of those 67, three are auth plumbing
(`login`, `logout`, `execution-intent/issue`) and five are non-mutating previews
(`…/preview` ×3, `…/simulate`, `…/inspect`) — leaving **64 mutation controls**, every one of
which was traced from its UI handler to its service.

`privilegeRouter.js` declares 69 mutating routes and contains 90 `assertCan` call sites, 23
`requireExecutionIntentOrStepUp` gates and 6 `executeOperation` dispatches. Every mutating route
was checked individually for an authority gate; each one has one, either inline, inside a named
helper (`assertAppealActionAuthority`, `restoreContentWithScope`), or via `executeOperation`.
**One exception is recorded as C-7 below.** The destructive controls additionally go through
`obtainExecutionIntent` (password + TOTP → a single-use token bound to action + target + scope).
Per-control detail is in `admin-inventory.json` `surfaces[].endpoints`; the conclusions that
matter for a UI pass:

**Correct and should be preserved verbatim**

| Control | What holds it | Note |
|---|---|---|
| `erase_user` / `purge-records` | typed ack **twice** (in-page + in the step-up), reason required, execution intent bound to `{userId, mode}` | the strongest chain in the portal |
| `platform_kill_switch`, `mass_session_revoke` | acknowledge checkbox + reason + typed ack + password + TOTP + bound intent | plus a client-side 3-attempt lock (see caveat below) |
| `execute_username_confirmation_blast` | preview → **cohort fingerprint** hashed into the intent and re-hashed on consumption | drift makes the run `inconclusive`, not `failed`; the run stays open |
| `reset_privileged_credentials`, `set_ip_allowlist`, `revoke_sessions`, `revoke_admin`, `promote_admin` | bound intent, reason, typed ack | scope carries the real target id |
| Verse containment `restrict` / `quarantine` / `release` | reason ≥12 chars; quarantine additionally requires typing QUARANTINE and is root-only | the contract text beside each button is the server's, not the component's |

**Asymmetries and gaps a repair brief should decide on**

| ID | Observation | Sev |
|---|---|---|
| **C-1** | **Two structurally identical outbound-email blasts have different approval strength.** The confirmation blast binds its approval to a hashed recipient cohort; `execute_username_reopen_blast` is served by a Phase-1 dedicated route (`privilegeRouter.js:4103`) whose intent scope is only `{limit, days}` — **no preview binding**. The two screens present an identical Preview → Dry run → Arm → step-up flow, so the UI implies a guarantee the second path does not provide. | High |
| **C-2** | **`send_test_email` sends real outbound mail from a plain accent button** with no confirmation, no typed ack and no step-up, on a page (`System Controls`) where every other action requires all three. It is root-only and it is not in `STEP_UP_REQUIRED`, so this is consistent with the backend — but it is inconsistent with everything beside it. | Medium |
| **C-3** | **The emergency 3-attempt lock is client state only.** `failuresByAction` lives in `EmergencyScreen`; a page reload clears it. It should be labelled as a speed bump, not described as a lock. | Low |
| **C-4** | **Dry-run and Execute sit side by side with the destructive one styled louder.** On Readiness (`reap-embed-jobs`, `cleanup-auth-onboarding`), Reservations (`process`, `release-expired`) and Backer Codes (`cleanup`), `Execute` is `button--accent` and `Dry run` is `button--ghost`. | Medium |
| **C-5** | **F-11 belongs here too:** the one screen that renders the two-axis outcome reads the wrong error property, so the "this may have changed something" state is invisible on a 409. This is the highest-consequence control-correctness defect found. | High |
| **C-6** | `patch_support_service_policy` saves without confirmation. Correct per the gate (admin, no step-up) and the screen already states when the policy has no verified runtime consumer — recorded so a repair brief does not "helpfully" add a step-up the tiering deliberately withheld. | Low |
| **C-7** | **`POST /actions/restore` skips its tier check on the seed-asset branch.** The route forks: a normal subject goes through `restoreContentWithScope`, which calls `assertCan(actor, "restore_content_own")` before delegating; a `seed_asset` goes through `restoreSeedAssetModerationAction`, which calls **no** authority function. **This is not currently exploitable**, and the report says so plainly: the ownership rule that actually matters — mod restores only its own decision, admin cannot restore an admin/root decision, root restores anything — lives in `repository.restoreSubject`, which *both* branches call with the real actor context; and `restore_content_own` is `mod`, which every tier admitted by the session middleware already satisfies. What is lost is (a) the `permission_denied` audit record `assertCan` writes on rejection, which this path can never produce, and (b) defence in depth: if `restore_content_own` were ever raised above `mod`, the seed-asset branch would silently keep working. Source: `privilegeRouter.js:961` → `seedAssetModerationService.js:155`. | Low–Medium (consistency, not an observed incident) |

**No misleading success state was found** other than F-19 (silent failure) and F-11 (invisible
open run). Where a screen reports a result it reports the server's, and the fulfilment screens
consistently distinguish `dryRun` from executed.

---

## 7. Indexing, search and commands

### 7.1 What exists

| Surface | Server-side search available | Used by the UI |
|---|---|---|
| Users | `q` → exact id (numeric) / `ilike '%q%'` on email or username, `limit` 20 | yes |
| Verses | `q` → slug contains, `status` | yes (but needs a click on Apply) |
| Reservations | `email`, `username`, `status`, `tier`, `sort`, with a real `total` | yes — **the best search in the portal** |
| Backer codes | inspect by raw code or id | yes |
| Reports / Appeals / Bug reports / Feedback | status / severity / category only | yes |
| Queue | `assignedTo`, `subjectType` | yes (origin/reason/sort are client-side — F-15) |
| **Audit** | `since` only | **the two filters the service already supports are never passed** |
| Runs, incidents, operations, observations, anomalies | none | — |
| Anything global | **none** | — |

### 7.2 The indexes already exist (live-verified, read-only)

`pg_indexes`, 6 Sep 2026:

| Index | The question it answers | Reachable from the portal today |
|---|---|---|
| `privilege_audit_log (action_type, created_at DESC)` | "show me every policy activation" | **no** — route drops the parameter |
| `privilege_audit_log (actor_account_id, created_at DESC)` | "what did this operator do?" | only for *your own* audit; no actor picker exists |
| `privilege_audit_log (target_type, target_id) WHERE target_id IS NOT NULL` | "what has been done to this object?" | **no route parameter and no UI at all** |
| `privilege_audit_log (correlation_id) WHERE correlation_id IS NOT NULL` | "show me everything in this run" | **no UI** — yet correlation ids are *printed* on Operations and in run outcomes |
| `privileged_ops_runs (operation_id \| command_key \| actor_account_id \| incident_id, started_at DESC)` | run history by any dimension | **no filter** — Operations renders `recent.slice(0, 20)` |
| `moderation_subject_state (subject_type, subject_id)`, `(owner_user_id)`, `(assigned_to)` | "every moderated item for this user" | partially |
| `moderation_events (subject_type, subject_id, created_at DESC)` | subject history | yes, via the detail payload |
| `content_reports (subject_type, subject_id)`, `(status, created_at DESC)` | reports on a subject | partially |
| `rora (lower(username))`, `rora (lower(email))` | user lookup | **defeated** — `ilike '%q%'` has a leading wildcard and cannot use either index |

**This is the single most useful conclusion in the search section: the instrumentation for a
genuinely useful record search has already been paid for and is not wired up.** A first slice
that passes `actionType`/`actorTier` through the `/audit` route, adds `targetType`/`targetId` and
`correlationId` parameters, and changes the user search to a prefix match (`q%`, falling back to
`%q%` only when the prefix returns nothing) is a small diff against indexes that already exist.

Absent: `moderation_subject_state` has **no** index on `origin_architecture` or `reason_codes`,
so promoting the Queue's client-side Origin and Reason filters to the server needs either a new
index or an accepted sequential scan. That is the one place where search work implies a migration.

### 7.3 A section/action index without a second source of truth

Three registries already exist and none of them is a nav index:

| Registry | Contents | Could supply |
|---|---|---|
| `PortalShell.NAV_GROUPS` | 26 labels + routes + required actions | screen names and their gates |
| `privilegePolicyGate.ACTION_TIERS` | 113 action keys + tiers (+ 20 step-up) | the operation vocabulary an operator would search |
| `controlPlaneArch/operationRegistry` | 44 operations: id, display name, description, risk, availability, httpPath | the *operations* half of a command index, already server-computed per session |

A navigation index should be **derived** from `NAV_GROUPS` (extended to carry the 12 sub-nav
views it currently omits) plus the operation registry — not authored as a fourth list. The
registry already computes per-session availability, which means a palette can show a command as
"not permitted — `tier_insufficient`" using the server's own answer instead of guessing.

### 7.4 Candidate queries, drawn from the real workflows

| Query the owner would type | Resolves against | Feasible today |
|---|---|---|
| `@member_1_longer_handle` | `rora(lower(username))` prefix | yes, with the prefix change |
| `5101` | `rora.id` exact | yes |
| `community-slug-1` | `verses(slug)` | yes |
| `cor-8f2a1b` | `privilege_audit_log(correlation_id)` + `privileged_ops_runs` | **index exists, no endpoint** |
| `run 8800` | `privileged_ops_runs(id)` | endpoint exists (`/control-plane/runs/:id`), no search box |
| `user:5101` (everything done to this user) | `privilege_audit_log(target_type,target_id)` | **index exists, no endpoint** |
| `erase_user` (every erasure) | `privilege_audit_log(action_type,…)` | **service supports it, route drops it** |
| `postgres.primary` | system registry | blocked by F-02 |
| "emergency" (go to the screen) | nav index | needs the derived index |

### 7.5 Command access — assessment only

A keyboard palette is a good fit for this portal specifically because the sidebar hides nine
destinations (F-37) and eleven more have no entry at all (F-38). The discipline it must obey:

* Every command **navigates, reads, copies or previews**. A palette must not become a second
  mutation path. Anything that mutates must route through the same `executeOperation` /
  `obtainExecutionIntent` chain, present the same typed acknowledgement, and produce the same
  audit record — or it must not be a command.
* Results, counts and snippets must respect the same boundaries as the detail pages. A mod must
  not learn that a control-plane operation exists by seeing it greyed out with its real name;
  the operation registry's `unauthorized` availability answer is the correct source for what to
  show and what to omit.
* No query text in `localStorage`, no user identifiers in a client-side recent-searches list.
  The portal already scopes its session cookie to `/p/<token>`; search state should not be looser.
* Do not download the administrative dataset into the browser to make search feel fast. Every
  query above resolves to an indexed server lookup.

**Implement none of this yet.** The prerequisite is §7.2 — endpoints for the indexes that exist.

---

## 8. Presentation matrix

| Area | Operator question | Data available | Recommended form | Endpoint / store | Missing instrumentation |
|---|---|---|---|---|---|
| Platform Readiness | "Is anything wrong right now?" | 45 observation records, each with `status` + `reason` | **A verdict line + only the exceptions**, with the full 45 behind "show everything". Group by subsystem, not by payload shape. | `/platform/readiness` | none — the payload already carries per-observation status |
| Readiness values | "What does `in_memory` mean?" | raw enum tokens | plain-language label + the token in a detail row | same | a token→label map (UI-side) |
| Transparency | "What are we removing content for?" | `by_reason_code` (7 named counts), `by_subject_type` (4) | **horizontal bar chart, sorted by count** — the data is already on the client and is currently reduced to `7` | `/reports/transparency` | none |
| Transparency | "Is enforcement rising or falling?" | one period total only | **do not chart it.** A range picker over a single aggregate cannot produce a trend. Offer period-over-period comparison only if the endpoint gains a second window. | — | a second-window parameter |
| Intelligence economics | "Where does spend sit, by model?" | `byWorkloadProviderModel[]` — unordered categories | **bar chart** (replacing the current line chart, F-31) | `/control-plane/intelligence/economics` | none |
| Intelligence economics | "Is spend climbing?" | latest-window aggregate only | **a real time series requires bucketed history.** Do not synthesise one from the current endpoint. | — | time-bucketed spend |
| Intelligence reliability | "Is latency acceptable?" | p50 / p95 for one window | keep as tiles; add the window and the sample count beside them | `/…/reliability` | per-bucket latency for a trend |
| Mod performance | "Who is out of band?" | 7 mods × 9 metrics, with thresholds already applied in code | **table + a small distribution per rate column**, and a legend for the amber threshold (0.4 escalation / 0.2 reversal) which is currently unexplained | `/accounts/performance` | none |
| Observations | "Is this source healthy?" | `detail` object with `measured` / `thresholds` / `source` | **measured value vs threshold on one line, raw payload behind a disclosure** (F-30's sibling) | `/control-plane/observations` | none — the shape is uniform enough to render |
| Control-plane operations | "Which operations can I run?" | 44 rows, risk + availability + requirements | **group by system, collapse the `available` reason token, keep it visible for every non-available answer**; filters into the URL | `/control-plane/operations` | none |
| Run history | "What happened recently?" | `runs.recent` — currently 20 raw `·`-joined strings | **table: operation · lifecycle × effect · actor · started · correlation**, filterable by the four indexed dimensions | `/control-plane/runs` | route filters (§7.2) |
| Audit | "What happened to this object?" | full event rows | **table + a target/actor/correlation filter**; payload behind a disclosure | `/audit` | route parameters (§7.2) |
| Queue | "What needs me first?" | 50 rows × 8 fields × 5 actions | **one primary action per row + the rest on the detail page**; confirm in a side panel, never inside the row | `/queue/pending` | server-side origin/reason filters need an index |
| Policy | "What is active, and what would change?" | active config + versions | **a diff between the active version and the draft**, replacing the two stacked JSON blocks | `/policy/*` | none |
| Emergency | "How bad is the platform right now?" | one state row | keep the ladder; attribute `activated_at`/`message` to the panel that owns the state (F-21) | `/emergency/state` | none |

**Remove from default view / move to detail:** the availability `reason` token on rows that are
`available`; the full `metadata_snapshot` JSON on Content Detail; the second (superset) policy
JSON block; `Counts detail` on Support Services (duplicates `Attached counts`); the `backingFile`
path; per-observation raw `detail` payloads. **More charts is not the goal — the portal needs
two (Transparency reason codes, Economics by model) and needs its existing one corrected.**

---

## 9. Selective realtime

### 9.1 Current state

Zero. No `EventSource`, no `WebSocket`, no polling. One `setInterval`, the 1-second session
countdown, which re-renders the shell every second for a value that changes every minute.
There are no duplicate subscriptions and no leaks — because there is nothing to leak.

### 9.2 The architectural fit, and the prerequisite

An SSE gateway already exists: `backend-logic/realtimeArch/realtimeRoutes.js` serves
`text/event-stream` with a heartbeat, a lifetime cap and a bounded frame contract. **It cannot
serve the portal as mounted.** It lives at `/rora/realtime` behind `requireAuth` (the product's
user session), while the privileged session cookie is `priv_session`, `path=/p/<token>`,
`SameSite=Strict`. The browser will not send it. Portal realtime therefore requires a **new SSE
route mounted under `/p/:token`**, admitted by `PRIV_PORTAL_API_PATTERNS`, authorised by
`privilegeSessionMiddleware` + `assertCan`, with per-frame scope filtering by tier. The transport
shape can be copied; the authorization cannot.

That is the whole prerequisite. No new infrastructure, no database exposure to the browser.

### 9.3 Where it is worth it

| Surface | Decision improved | Tolerance | Source can emit? | Proportionate mechanism |
|---|---|---|---|---|
| Open runs needing reconciliation | "did something change and nobody knows?" | seconds | yes — `privileged_ops_runs` writes are already durable and indexed on the open-state partial index | **SSE**, or a 15s shared poll of `/control-plane/runs` if SSE slips |
| A long operation the operator just started | "is it done, and what did it do?" | immediate | yes — the engine writes lifecycle transitions | **SSE on that run only**, closed when it terminates |
| Emergency state | "is the platform locked down right now?" | seconds | yes, single row | **SSE** — this one is worth it even alone; a stale kill-switch badge is dangerous |
| Open critical incidents | "has something been declared while I was reading?" | seconds–minutes | yes | shared SSE topic, count only; do not stream the list |
| Automation posture | "is automation armed?" | seconds | yes, single row | same topic as emergency |
| Review queue depth | "is the backlog growing?" | minutes | yes | a **count** in the sidebar, refreshed on a shared 60s poll. **Do not live-update the rows** — reordering a table while someone is reading a row is the failure mode to avoid |
| Observer heartbeat / sweep freshness | "is the observer still sweeping?" | minutes | yes | manual refresh + a **stale-since** label is sufficient |
| Everything else | — | manual | — | **no realtime.** Audit, transparency, performance, policy, accounts, reservations, backer codes, support services, the operation catalog and the Verse inventory do not change under the operator's hands |

### 9.4 Rules any implementation must obey

Updates must not steal focus, must not overwrite a field being edited, must not reorder or remove
a selected row, and must not scroll a log the operator is reading. Every live surface needs a
visible **last-updated** and a **disconnected / paused** state — a panel that has silently stopped
receiving is worse than one that never claimed to be live. Server-side scope filtering per frame,
re-checked on privilege revocation, with reconnect-and-resync rather than replay. History is
bounded client-side.

---

## 10. Recommended direction

### 10.1 Information architecture

The current sidebar is four unlabelled groups of 26 links, nine of them below the fold. Proposed:
**five named sections**, every current feature mapped, nothing discarded.

| Section | Contains | Change |
|---|---|---|
| **Today** | Dashboard, Review Queue, Reports, Appeals | unchanged; the Dashboard gains the "needs an operator" counts that currently live only inside Operations and Incidents |
| **People** | Users, Accounts, Audit Log | Audit moves here — it is an *account* question, not a report |
| **Product** | Bug Reports, Feedback, Transparency, Performance | unchanged |
| **Platform** | Readiness, **Health & Systems** (Observability's 8 sub-views, promoted to a named section with a working system detail), Incidents, Automation, Operations & Runs (Control Plane + Operations merged — F-39), Intelligence (4 sub-views), Verses, Support Services | the sub-views become visible destinations rather than hidden chips |
| **Controls** | Reservations, Backer Codes, Platform Policy, System Controls, **Emergency**, Settings | the root-only group gets its own visually distinct region and stops being the part you have to scroll to find |

Merged: Control Plane + Operations → one "Operations & Runs"; `/control-plane/health` +
`/control-plane/systems` → one route. Regrouped: Audit. Exposed on demand: raw payloads,
availability reasons on healthy rows, the second policy JSON block. **Genuinely obsolete: none.**

### 10.2 Interaction direction

1. **One scroll structure, stated once.** Page scroller for the record. Tables get a bounded
   height with a header that actually sticks. Long side content gets its own scroller or stops
   being sticky — never a 4,318px sticky column. Confirmations move **out of table rows** into a
   right-hand action panel that is itself a scroller.
2. **Three button weights that are visibly three.** Primary (filled), secondary (bordered),
   destructive (bordered + red, filled on hover) — with the duplicate `.button--warning`
   declaration removed. Destructive must never be the loudest style on a screen where the safe
   option is the ghost.
3. **A summary line before a table.** Verdict, exception count, and "show only exceptions".
   Readiness first, then Control Plane, then the observability lists.
4. **Filters mean the whole set or say they don't.** Either promote to the server or label as
   "on this page". Filter state goes in the URL so Back and a shared link both work.
5. **Identities resolve.** One account directory in `PortalContext`, one `getAccountName`, no
   raw UUIDs in a table cell.
6. **One timestamp format with a timezone**, from one helper.
7. **The page names itself** — `document.title`, one `<h1>` per page that names the object, and
   the brand demoted out of the heading outline.

### 10.3 Explicitly deferred

Command palette and global search (until §7.2 endpoints exist) · realtime beyond the emergency +
open-runs topics · any new charting dependency (`CostSeries` can grow bars in ~20 lines) ·
mobile-first admin (the tablet drawer works; a phone admin app is not indicated) · Phase 8
control-plane work, which owns its own surfaces and should not be pre-empted by a UI pass.

---

## 11. Proposed repair phases

Ordered by dependency and by how much operator time each returns. Acceptance criteria are
written so they can be checked, and every phase names its verification.

**R0 — Stop the bleeding.** F-01 (blank detail screens), F-02 (unreachable system detail),
F-11 (`err.body` → `err.payload`), F-19 (silent report-action failure), F-20 (error body
downloaded as a report), F-24 (empty policy config), F-46 (blank step-up heading).
*Files:* `BugReportDetailScreen`, `FeedbackDetailScreen`, `backend-logic/routes.js`,
`vite.config.js`, `OperationsScreen`, `ReportsScreen`, `TransparencyScreen`, `PolicyScreen`,
`IntelligenceScreen`. *Accept:* all 45 routes render at all three tiers with zero page errors;
`/control-plane/systems/postgres.primary` returns the shell and the API 200s; a forced 409 on an
operation shows its lifecycle × effect state. *Verify:* re-run `harness/capture.mjs` and diff
the render-failure list against this packet's three.

**R1 — Make the design system honest.** F-34 (button weights + the duplicate declaration),
F-33 (badge width), F-23 (`--portal-text`), F-47 (`.mono`), F-09 + F-10 (the fourteen missing
classes and the 4-vs-5 grid), F-13 (focus), F-44 (reduced motion).
*Files:* `index.css`, `StatusBadge.jsx` (forward `title`), `IncidentsScreen`, `AutomationScreen`.
*Accept:* a computed-style snapshot shows three distinguishable button weights;
`harness/check-undefined-classes.mjs` exits 0; Incidents and Automation measure the same panel
padding/border/background as every other screen.

**R2 — One scroll structure.** F-03 (sticky headers), F-04 (bounded batch bar with reserved
space), F-05 (confirm out of the row), F-06 (batch bar offset), F-07 (gate scroll), F-08 (sticky
on the right column), F-35, F-36, F-42.
*Accept:* at 1440×900, 1280×800, 1024×768 and 1280×460, and at 150% zoom: no control is
unreachable, every table keeps its headers while its rows scroll, and no fixed element covers
content without the scroller reserving space for it.

**R3 — Tell the truth about the data.** F-15…F-18, F-21, F-22, F-25, F-26, F-27, F-29, F-41,
F-40. Filters either go server-side or get labelled; one count per set; one timestamp helper
with a timezone; one account directory; per-page titles.
*Accept:* every count on a screen agrees with every other count of the same set; a deep link to
`/users/:id` shows the same fields as arriving from the list; the browser tab names the page.

**R4 — Density and hierarchy.** F-28 (queue rows), F-29 (readiness verdict), F-30 + F-31
(the two charts), F-32, F-37 + F-38 + F-39 (the IA in §10.1).
*Accept:* the Review Queue fits a decision per row in one screen-height band; Platform Readiness
answers "is anything wrong" above the fold; the sidebar shows every section without scrolling at
900px; no two nav entries render the same content.

**R5 — Search, on the indexes that already exist.** `/audit` gains `actionType`, `actorTier`,
`targetType`, `targetId`, `correlationId`; `/control-plane/runs` gains its four indexed filters;
user search becomes prefix-first. Then, and only then, evaluate a palette.
*Accept:* an operator can go from a correlation id printed on Operations to every audit event in
that run, in one query, without leaving the portal.

**R6 — Selective realtime.** One SSE route under `/p/:token`; emergency state, automation posture
and open-run count only. *Accept:* activating a kill switch in one session updates the badge in
another within seconds, and a disconnected stream says so rather than showing stale green.

**The first coherent slice is R0 + R1.** They are independent of every product decision below,
they are the difference between "this screen is dense" and "this screen is broken", and R1's
button-weight fix is the single change that most improves safety per line edited.

---

## 12. Open questions for the owner

Only the ones that cannot be resolved from the code:

1. **Who else will use this?** The whole IA changes depending on whether "additional authorized
   staff" means mods doing queue work all day (optimise Today) or occasional admins (optimise
   findability). The capability matrix supports both; the layout can only favour one.
2. **Should the Review Queue keep per-row actions at all?** The alternative — one primary action
   per row, everything else on the detail page — removes ~250 controls from the page and adds one
   click to the less common decisions. This is a product judgement about how the owner actually
   reviews.
3. **C-1: should the reopen blast get the confirmation blast's cohort binding?** It is a backend
   change, not a UI one, and it is the one asymmetry where the UI currently over-promises.
4. **Restriction history** is missing from the user-detail payload and the UI says so. Fix the
   payload, or remove the tab?

Everything else — colour weights, grouping, which filters go server-side, where confirmations
live, what the palette contains — is resolved in this document from the code and the existing
architectural decisions, and needs no further input.

---

## 13. Closeout

**Files produced** (all under `docs/reports/admin-portal-recon-2026-09-06/`):

* `rora-admin-recon-handoff.md` — this document, the single authoritative handoff.
* `admin-inventory.json` — 45 surfaces × route/nav/component/gate/tier/endpoints/measurements,
  plus the 113-action capability matrix. Field definitions inline.
* `screenshots/` — 61 captures + `INDEX.md` mapping each to route, role, state, viewport,
  fixture designation and finding id. All FIXTURE; nothing required redaction because no
  production data was ever loaded.
* `evidence/` — raw measurement and probe JSON: per-screen scroll/overflow/sticky/control counts
  at three tiers, the behavioural probes, the tier-reachability matrix, the error/empty/loading
  states.
* `harness/` — the fixture mock, the capture script, five probe scripts, the inventory and
  screenshot-index generators, and `check-undefined-classes.mjs` (the F-09 regression check),
  so every number in this packet can be regenerated.

**Probes actually run:** 45 routes × 3 tiers rendered and measured; 14 behavioural probes
(sticky rails, table headers, batch bar, row inflation, focus, overlay containment, gate at three
heights, tablet drawer, badge title, unstyled screens, incident grid, timestamps, nav overflow);
error / empty / slow-load states on four screens; one read-only `pg_indexes` catalog query.
**No repo test suite was executed** — none covers the admin portal's rendering, and running
`npm run test:control-plane` or `verify:intelligence` would have made provider calls or touched
production. `npm run test:visual` could not run because port 4174 is held by a stale process.

**Current blockers for the next pass:** none for R0–R4. R5 needs a decision on whether new route
parameters count as "preserve existing contracts" (they are additive and default to today's
behaviour). R6 needs the new SSE mount, which is a backend change and should be scoped with
whoever owns Phase 8.

**Confirmed:** no application repair, no configuration change, no migration, no deployment, and
no production write was performed. The working tree contains exactly one addition — this report
directory. Recon ends here; the next step is review of this evidence and a separate repair
execution brief.
