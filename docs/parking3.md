Rora admin portal — Opus reconnaissance brief

Prepared 6 September 2026. Executor: Claude Opus, working inside the Rora repository.

1. Mission and outcome

Perform a complete reconnaissance of the existing admin portal before its UI/UX and control-logic refinement. Produce an evidence-backed packet that another reviewer can use to write the actual repair execution brief. The same Opus agent will execute that later brief.

The owner likes the current visual style. Preserve that direction while investigating why the portal is difficult to operate: excessive density, scattered controls, weak separation and labels, poor navigation/indexing/search, inadequate action shortcuts, unclear privilege boundaries, inconsistent hover/focus affordances, unreliable scrolling and title/header behavior, and excessive raw metadata where a chart, table or concise summary would communicate better. Identify where realtime updates would materially improve decisions.

This pass is recon, not implementation. Inspect the whole portal and the important backend behavior it exposes. Do not start a redesign, repair runtime code, change permissions, introduce a new UI framework or declare that the existing systems are broken without evidence. Findings and recommendations are the output. The attached terminal screenshot contains the owner’s draft request; it is not a screenshot of the admin interface. Capture the actual interface yourself.

Rora remains an MVP. Recommend a coherent, polished operating surface that one owner can use now and additional authorized staff can understand later. Avoid replacing density with dozens of empty cards, removing necessary operational detail, or building speculative enterprise features.

2. Establish the current baseline

Read AGENTS.md, current branch/HEAD, working-tree status and the relevant admin/control-plane reports. Record the date, environment, source revision and dirty-tree limitations. Preserve concurrent landing, legal, infrastructure and other work. Do not mistake an earlier report or a generated bundle for the current implementation.

Starting points from earlier work, to verify against this checkout:

rora-admin-portal/, especially routing, navigation, layout, screens, shared controls, styling, API clients, authorization helpers and src/lib/stepUp.js.

Previously identified screens include Accounts, User Detail, Backer Codes, Reservations, Policy, Support Services, System, Readiness, Emergency and Transparency. Discover all current screens, hidden routes, tabs, drawers, dialogs and feature-gated sections; this list is not the inventory.

backend-logic/moderationArch/privilege/, backend-logic/roraArch/services/adminOpsService.js, and backend-logic/verseArch/controlPlane/, including roraSupportCatalog.js and supportPolicyStore.js.

The reported built portal at backend-logic/priv-portal-dist/. Trace the actual build and serving path; prevent stale generated assets from distorting the browser audit.

Existing privilege, route allowlist, step-up, realtime-control, audit durability, readiness, suppression and support-policy tests.

Intelligence Core reports and its current admin economics, health and privilege surfaces. Earlier context reported phases 1–6 complete and Phase 7’s OpenAI adapter partially implemented but activation-blocked. Verify current status; do not activate providers or collapse Core-owned routing, retry, deadline or ledger boundaries into UI helpers.

The existing program’s Phase 8 admin/control-plane plans, if still applicable. Identify overlap and architectural ownership; this recon does not complete that phase by itself.

Prior reports describe distinct privileged sessions; Root/Admin/Support capability boundaries; strong step-up for destructive operations; Root-only emergency recovery; fail-closed moderation suppression; and observer advice without direct mutation authority. Treat these as constraints to locate and verify, not permissions to simplify away. Keep platform administration distinct from ordinary Verse ownership/moderation.

Run the portal locally using the actual documented setup, inspect it in a browser, and identify the services required to reproduce its behavior. Prefer synthetic accounts, fixtures and isolated test stores. Do not borrow a production identity or bypass authentication to obtain screenshots.

Read-only applies to application/runtime state: recon documents, screenshots and isolated temporary test harnesses are allowed. Existing tests and local builds must not overwrite unrelated tracked output or trigger production writes, notifications, paid AI requests, worker runs or destructive maintenance. Inspect side effects before invoking an apparent diagnostic endpoint. If runtime access is unavailable, finish source analysis and document the exact missing prerequisite; never invent browser findings or represent mocks as live behavior.

3. Inventory every surface and trace real operator tasks

Build the inventory from routes, navigation declarations and source discovery, then reconcile it with the rendered portal. Include orphaned pages, duplicate entry points, inaccessible sections, buried controls, disabled features and stale documentation links. Account for everything even when inspection is blocked by a legitimate permission boundary.

For each surface, record its purpose, route/location, entry points, intended operator, actual required capability, principal data sources, loading/update behavior, important actions, shared components and evidence status. Record which surfaces are currently absent or deliberately inactive rather than designing them into existence.

Walk representative tasks using available safe data. Include these where supported:

Find a user or Verse from a handle, ID, name or slug; understand its state; reach the relevant permitted action.

Find a moderation/report case, understand the evidence and scope, and reach the action or review history.

Diagnose a failed operation or unhealthy subsystem; move from an alert/summary to the relevant run, cause and follow-up control.

Inspect a worker, queue, support service or automation policy and determine whether its configured state matches its effective state.

Understand an Intelligence run’s status, attempts, cost and outcome without confusing advice, a proposed operation and an executed change.

Find and inspect a significant configuration control, understand who may use it, and preview the consequences safely.

Follow an audit event back to actor, target and result, including account/Verse lifecycle operations if they are currently exposed.

Record navigation steps, backtracking, misleading labels, unnecessary context changes and the information needed at each decision. Where measured, distinguish first-time discovery from a repeated task. Do not fabricate timing or require a destructive operation merely to complete a journey.

4. Audit the visual and interaction system

Inspect every top-level section and representative nested states in the browser. Capture loading, empty, error, permission-limited and long-content cases through safe fixtures where needed. Audit actual data-heavy screens as well as polished default states.

Area

What the recon must establish

Information hierarchy

What must be understood first, what supports a decision, and what belongs in optional detail. Identify repeated metadata, competing headings, excessive badges, missing grouping and identical styling for unequal importance.

Navigation and context

Whether the active section, object, environment and scope are obvious; whether deep links and browser Back restore useful context; where the user loses filters, selection or position.

Controls and affordances

Whether primary, secondary, destructive, selected, disabled and unavailable states are distinguishable. Check buttons that resemble labels, icon-only controls, low-contrast borders, hover, keyboard focus, pressed states and touch behavior. Color alone must not carry the distinction.

Titles and headers

Identify clipped/wrapped titles, redundant headings, wrong object names, inconsistent page/browser titles and missing context. Check whether sticky headers obscure content or actions and whether action bars collide at narrower widths or increased zoom.

Scrolling and containment

Map the actual scroll owners: page, shell, sidebar, table, drawer, dialog and log. Identify overflow constraints, grid/flex sizing, sticky ancestors, double scrollbars, trapped wheel/keyboard input, scroll chaining, lost position and inaccessible bottom actions. Record the responsible components/CSS.

Tables and lists

Check readable columns, alignment, sorting, filters, pagination/virtualization, row actions, selection and empty/error states. Establish whether bulk selection means the visible page or all matching records. Distinguish row navigation from buttons within the row.

Detail surfaces

Check whether drawers/dialogs retain essential context, have predictable closing/focus behavior, and provide sufficient space for long content. Verify that tooltips and menus are not clipped by their containers.

Density and responsiveness

Evaluate spacing, line length, type scale, scanability, contrast and target sizes. Inspect a normal laptop viewport and a larger desktop, increased browser zoom, and a compact viewport for essential access. Record exact tested sizes; do not assume an entirely new mobile admin app is needed.

Feedback and accessibility

Examine pending/success/failure states, meaningful labels, keyboard order, focus visibility, recoverable errors and reduced-motion behavior where animation exists. A successful request must not visually imply a completed job.

Internal scrolling is not inherently wrong: logs, large tables and overlays may benefit from it. Recommend a deliberate scroll structure based on observed tasks rather than removing all internal scroll or making every panel independently scrollable.

Extract the existing visual vocabulary—colors, typography, spacing, borders, radii, surfaces, icons and interaction treatments. Identify what to preserve, what is inconsistent and which shared primitives cause repeated problems. Do not use the public landing’s composition as an admin layout prescription.

5. Determine how information should be presented

For each dense area, map operator question → available data → appropriate presentation → useful action/detail. Compare concise status, table, chart, timeline, log and raw structured detail. Keep raw payloads accessible where they serve diagnosis, with redaction and deliberate expansion.

Recommend charts only when the data supports a meaningful comparison or trend. Inspect available history, sampling intervals, units, denominators, aggregation, time zones, completeness and cost. Distinguish measured values from estimates, stale values from current ones, and missing data from zero. Do not propose fabricated historical charts from a latest-value endpoint.

For Intelligence economics, distinguish estimates, recorded usage, pricing revisions and any confirmed charges according to actual contracts. For readiness/health, trace what a green status proves and which dependencies are unmeasured. For queues and jobs, distinguish accepted, waiting, running, partially complete, failed and verified success.

Produce a short presentation matrix with the current problem, recommended form, required data, existing endpoint/store, missing instrumentation and reason. Also identify metrics that should be removed from the default view or grouped into detail. More graphs are not automatically a better admin experience.

6. Investigate indexing, search and commands separately

The owner wants to locate information and perform routine work without hunting across the portal. Assess three connected capabilities:

Capability

Required investigation

Section/action index

A consistent taxonomy of screens, settings, operations and help; names/aliases an operator would actually search; discoverable entry points and deep links. Determine whether an existing registry can supply this without a second drifting source of truth.

Record search

Which users, Verses, cases, jobs, runs, audit events or other actual entities need search; exact ID versus human-readable matching; available APIs, filtering, pagination, relevance and query cost. Inspect database/search indexes only for concrete supported queries. Separate navigation indexing from database indexing.

Command access

Which tasks benefit from a keyboard-accessible command palette or contextual shortcuts; whether each command navigates, reads, copies, previews or mutates. Map it to the existing action contract and required capability. Distinguish genuinely useful commands from duplicate menu clutter.

Document candidate query/command examples drawn from real workflows. Include no-results, loading, failed searches, keyboard use and preserving context when opening a result. Assess whether global and local search should coexist and what each searches.

Search suggestions, counts, snippets and cached results must respect the same data/role boundaries as detail pages. Examine revocation, cross-Verse scope, private information in query logs/browser storage and accidental indexing of credentials or sensitive raw payloads. Avoid downloading the entire administrative dataset into the browser to implement global search.

Command shortcuts must reuse the same server authorization, target/scope validation, step-up, confirmation, audit and error handling as the normal action. A palette is not a new arbitrary shell, SQL console or autonomous AI mutation path. Evaluate feasibility; implement none of it during recon.

7. Make privilege boundaries and control correctness explicit

Create a capability matrix based on actual authorization code. Show who can discover, inspect, preview and execute each important action; whether step-up is required; and the target scope. Include all actual role tiers, rather than guessing roles from labels. Separate a global action from a Verse-scoped one and a configuration preference from a policy enforced elsewhere.

Evaluate how the UI communicates current identity/role, environment, scope, authentication freshness, unavailable privileges and elevated actions. Identify where a badge, label, grouping or explanation would prevent mistakes without exposing restricted resources. Inspect direct endpoint enforcement as well as hidden/disabled controls; presentation is not authorization.

Inventory all mutation controls. Trace every destructive, privilege-changing, security-sensitive, costly, automation-related and globally scoped control from the UI to the real effect. Cover other major operations and representative shared read/filter controls. Each traced action needs:

The user-facing claim, target and intended outcome.

UI handler and request contract; validation and capability/step-up checks.

Service, storage/config writer and any worker/job/provider involved.

Whether the operation is immediate or asynchronous; what acknowledgement and completion actually mean.

The runtime consumer that uses the stored setting: scope, default, cache, restart/reload need and existing-work behavior. A saved value is not proof of an effective change.

Errors, retries, duplicate clicks, stale inputs, concurrency, cancellation and partial success where relevant.

Audit/result evidence, subsequent UI refresh and any supported recovery path.

Source locations, existing test coverage and safe runtime verification status.

Look specifically for misleading success states, swallowed errors, wrong targets, silent no-ops, disconnected controls, defaults overwriting user input, and mismatches between configured and effective policy. Verify existing safety boundaries rather than adding convenience paths around them.

Use existing tests or focused isolated probes for consequential uncertainties. Do not create a broad new test suite in a recon pass. Classify conclusions precisely: observed in the stated environment, source-traced, test-demonstrated, or unverified/blocked. Passing a UI click test does not prove production side effects; a source concern is not automatically an observed incident.

8. Assess selective realtime updates

Inventory existing fetch/poll/subscription behavior, event producers, transports, authorization, cleanup and shared caching. Identify repeated polling, duplicate subscriptions, leaks, stale panels and conflicting update paths. Trace the current browser-to-backend architecture; do not propose exposing the private database or internal infrastructure directly to the admin browser.

For each promising surface—such as job progress, active incidents, worker/queue health, recent audit events or a running Intelligence operation—record:

The operator decision improved by freshness and the required tolerance: immediate progress, seconds, minutes or manual refresh.

Whether the source can already emit meaningful events and whether history/replay or only a snapshot exists.

Current polling/subscription and observed resource cost, where measurable.

A proportionate candidate: existing transport reuse, shared polling, server-sent events or WebSocket subscription, with the actual reason. Do not choose one stack for every screen in advance.

Server-side role/scope filtering, session expiry, privilege revocation, reconnect/resync, missed or duplicate events, ordering and fallback behavior.

UI treatment of last update, stale/disconnected/paused states, backpressure and bounded history. Updates must not steal focus, overwrite edits, reorder selected rows unexpectedly or drag someone away from the log entry they are reading.

Recommend where realtime is unnecessary. The report must identify the existing architectural fit and missing prerequisites; it must not turn every statistic into a live stream or invent infrastructure requirements without evidence.

9. Produce one usable recon packet

Create a dated folder under docs/reports/, following the repository’s convention. Use one authoritative, self-contained main handoff:

rora-admin-recon-handoff.md

It must contain:

A concise diagnosis: the most consequential usability problems, confirmed functional risks, existing strengths and what to preserve.

Baseline/setup/reproduction details, environment limitations and exact coverage: discovered surfaces/actions versus inspected/traced/tested ones, including every omission and why.

The current navigation/layout/data-update architecture and relevant shared components. Use tables or a compact diagram where they clarify real relationships.

Findings grouped by operator impact, with stable IDs, affected surfaces, reproduction, evidence, source locations, severity, confidence and recommended direction. Separate observed defects, design opportunities and missing evidence.

The capability/control conclusions, including any reported success that does not prove the intended effect.

One recommended information architecture and interaction direction, grounded in the inventory. Map every existing feature to its proposed home; identify preserved, regrouped, exposed-on-demand and genuinely obsolete items. Do not discard features merely to simplify a screenshot.

The presentation, search/command and realtime opportunity matrices, including dependencies and explicit items to defer.

Proposed repair phases ordered by dependency and user impact, with likely source files, scope boundaries, meaningful acceptance criteria and verification approach. State the first coherent improvement slice; the later execution brief will finalize the plan.

Only indispensable unresolved questions. Resolve routine choices from the code and existing decisions; distinguish missing access from an owner product decision.

Keep the complete route/action/capability inventory in a small structured appendix such as admin-inventory.json if it would overwhelm the main report. Define its fields and link records to the main finding IDs. The main handoff must explain the consequential conclusions without requiring the reader to parse a large JSON dump.

Include screenshots/ with an index linking each capture to route, role, state, viewport, fixture/live designation and finding. Capture enough to account for all top-level sections and demonstrated shared problems; avoid hundreds of redundant images. Use paired states or a short recording for scroll/focus/realtime problems that a still image cannot prove. Redact sensitive data before including any capture.

For each repair phase, describe outcomes that can later be checked: locate a target/action without hunting, retain context through detail views, understand privileges before acting, distinguish queued from completed work, reach all controls with keyboard/scroll, and recognize stale data. Use measured baselines where available; do not invent performance targets or claim a usability study was performed.

Conclude with the exact files produced, tests/probes actually run, current blockers and a compact handoff summary. Confirm that no application repair or deployment was performed. Stop after the completed recon packet. The next step is review of this evidence and a separate repair execution brief for you to implement.