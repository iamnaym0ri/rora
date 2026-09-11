Rora admin portal — repair and refinement execution brief

Prepared 6 September 2026 for the same Claude Opus agent that produced the admin recon.

1. Execute the complete repair

Implement the admin portal repair described below. Preserve the current Rora admin visual identity while making the portal easier to navigate, understand and operate. Complete the functional fixes, shared UI improvements, workflow changes, search and selective realtime, then verify the result in the browser. This is the execution pass.

The recon identifies 47 findings and seven control observations, not 54 independent bugs. Its strongest concerns are misleading data, inaccessible or crashing views, ambiguous operation outcomes and unsafe policy editing. Its existing authorization, operation-state and accounting contracts provide a substantial foundation to preserve.

Read the current AGENTS.md and docs/reports/admin-portal-recon-2026-09-06/: the main handoff, admin-inventory.json, screenshot index/captures, measurements and harness. The reviewer received the main handoff; the referenced screenshots and structured evidence must be inspected in the repo. Reuse your recon instead of repeating it wholesale. Establish a fresh baseline: the recon recorded HEAD 4fc7df4341654c78a2b336ce7a2770b28d92acd3, a clean admin source/bundle and unrelated dirty working-tree changes. Verify what has changed since.

Scope includes targeted frontend and backend changes: route classification, validated query parameters, accurate aggregates/detail payloads, policy validation, approval binding, the missing restore gate, and privileged realtime. Prepare justified migrations and test them in isolation. These are part of this repair; do not stop to ask whether an additive endpoint is permitted. Keep unrelated product architecture, legal work, landing refinement and infrastructure intact. Phase 8 and Intelligence Core retain their architectural ownership; this pass must not activate blocked adapters or implement their unrelated roadmap.

Work through R0–R7, recording checkpoints and continuing across context limits. R0 plus R1 is the first useful milestone, not the end of the task. Publication, production migrations, production maintenance, real mail/provider calls and deployment are outside this local repair execution. Finish reviewable source, tests, build and preview before identifying any indispensable external action.

Evidence and environment rules

All recon screenshots used synthetic fixtures; zero mutations were executed against a real backend. Browser measurements prove fixture-rendered behavior. Backend effects and C-7’s current containment were source-traced. Preserve those distinctions in the completion report.

Do not start backend-logic/server.js with the current environment: the recon found production database credentials and schedulers/workers started inside the listen callback. Build an isolated test composition that mounts the relevant routes with safe dependencies without starting resident observers, automation or provider work. Inspect import-time side effects too. Use synthetic accounts, a disposable database where necessary, and mail/provider stubs; do not weaken production authorization to obtain a working demo.

The visual-test default port 4174 was occupied. Make the test/preview port configurable with a consistent base URL and retained default; use a verified free port such as the recon’s 4185 when available. Do not terminate another task’s frontend or silently attach to the wrong checkout. Run existing suites only after checking their network, database and provider behavior; use focused safe subsets or isolated replacements for unsafe commands.

2. Decisions for this pass

Apply these implementation choices; do not repeat the recon’s four-question interview:

Question

Direction

Primary operator

Optimize for the owner’s broad work today, while keeping a focused moderation workflow and role-filtered navigation. The layout can support both through grouping and capability-aware entry points.

Queue actions

Compact rows with one prominent Review entry and a small contextual action menu. Move assignment, reasons, confirmations and step-up into a dedicated action/detail panel. Preserve fast access to existing permitted actions and batch work.

Reopen email blast

Bring its approval binding up to the confirmation blast’s recipient-cohort standard. A matching-looking approval flow must protect the actual recipient set.

Restriction history

Populate the detail payload from authoritative existing restriction events where possible. Never fabricate history. If records genuinely do not exist, show an explicit unavailable state with a useful authorized audit link; do not delete a useful capability merely to hide the gap.

Search and commands

Deliver the navigation/operation index, scoped record lookup and command palette in this pass. Implement the required query contracts first. The recon’s temporary deferral is a dependency, not a cancellation.

Realtime

Deliver privileged updates for emergency state, automation posture, open-run attention and the currently viewed/started operation. Use limited polling where justified and clearly described. No live reordering of review rows.

Theme

Keep the black shell, restrained surfaces, hairline decoration, uppercase micro-labels and tabular numerals. Give controls and meaningful status enough contrast and hierarchy to be unmistakable.

Preserve these contracts throughout: availability state + reason + explanation; run lifecycle × effect; accounting-floor and unavailable/not-applicable states; the two-column Verse ownership boundary; the emergency escalation ladder; configured-versus-effective source labels; preview/intent/step-up chains; and server-side action/scope checks. A navigation label or palette shortcut must never become a new authority mechanism.

R0. Fix broken views and consequential control behavior

Primary coverage: F-01, F-02, F-11, F-19, F-20, F-24, F-46; C-1, C-5, C-7.

Restore detail rendering. Correct the account-map contract in Bug Report and Feedback Detail using the existing account-directory helper. Handle known, missing, deleted and unavailable operators without rendering an object as a React child. Keep failures local to a usable error view instead of losing the entire shell.

Repair dotted system routes precisely. Fix production and Vite classification so authorized document routes and API requests containing valid IDs such as postgres.primary reach their intended handlers. Reuse the route-pattern authority; distinguish static assets, API paths and SPA documents. Do not simply remove all extension guards or widen the SPA fallback. Preserve token/session gates, method restrictions and rejection of unknown assets, malformed paths and traversal attempts.

Render structured operation outcomes. Read ApiError.payload through the real error contract. If a 409 carries an actual run, show its lifecycle and effect, run ID, uncertainty and reconciliation path. Keep a generic conflict without a run distinct. Do not turn every 409 into success, silently retry a potentially effective mutation, or collapse “open/inconclusive” to “failed.”

Make report-action failures visible. Catch resolve/escalate failures, show an actionable error and preserve relevant user input. Await state transitions, clear busy state correctly and prevent duplicate submission. Refetch or reconcile the authoritative result rather than claiming completion from an optimistic row change.

Validate exports before downloading. Use an authenticated response-handling path that checks status and expected format before saving JSON/CSV. A 403/500 response must appear as an error, never as a successful report file. Preserve the proper credentials/CSRF behavior and release temporary object URLs.

Make policy drafting explicit. Provide a deliberate “Clone active version” action and a real editable value. Never parse an untouched blank editor as {}. Validate schema, required fields and acceptable values server-side as well as in the editor, using the actual policy contract. Show the difference from the active policy before creating/activating a version. Keep draft creation separate from activation; detect an outdated comparison basis and require review of the new diff. Do not automatically repair or activate production policies.

Repair Intelligence confirmation. Supply a meaningful step-up title, description, actual target/change and the component’s supported pending-state props. Keep preview-before-arm and Core routing boundaries intact.

Bind the reopen blast approval. Reuse the existing confirmation-blast mechanism where applicable: server-owned preview/cohort fingerprint, relevant parameters and a single-use bound intent checked against the actual send cohort. Bind the recipient identities/destinations and material send inputs; dispatch from the verified cohort rather than issuing a different unrestricted query after the check. Material drift requires a fresh preview/approval. Preserve current exclusions/eligibility checks, never silently add newly eligible recipients, and report skipped recipients accurately. Verify retries and duplicate submissions cannot issue duplicate sends. Test with a capturing mail stub only. Document the intentional rejection of legacy unbound requests; compatibility must not preserve this weakness.

Close C-7 consistently. Apply the required assertCan check to both normal-subject and seed-asset restore branches before their effect, using the shared authority boundary where practical. Preserve repository.restoreSubject ownership/tier restrictions and denial auditing. This is a consistency/defense-in-depth fix; do not describe the recon as having demonstrated an exploitable bypass.

Verify: known-assignee detail views render; permitted dotted routes work through dev and production-style routing; unauthorized requests remain denied; an open-run 409 exposes the real outcome; failed actions/exports show errors; blank/invalid policy creation is rejected; cohort drift and replay send no mail; restore denials cause no effect. All previously allowed real routes must render, and unauthorized routes must show their correct denial—not “all 45 routes succeed at every tier.”

R1. Repair the shared visual and interaction system

Primary coverage: F-09, F-10, F-12, F-13, F-14, F-22, F-23, F-25, F-26, F-33, F-34, F-43, F-44, F-45, F-47; C-2, C-3, C-4, C-6.

Consolidate repeated styles and the existing primitives rather than layering more overrides over contradictory CSS. Remove conflicting warning/monospace declarations, define the missing text token, repair Incidents/Automation’s actual missing styles, and give their tabular content the correct column structure and headers. Do not add empty CSS rules merely to silence the undefined-class probe; document harmless intentional modifiers.

Establish consistent controls: primary, secondary, warning and destructive variants with distinguishable resting states, hover, focus, disabled and pending behavior. Give the base button a usable default. Danger must be recognizable before hover and through wording/iconography as well as hue. Make Preview/Dry run clearly discoverable; reserve destructive emphasis for the actual, explicitly reviewed action. Keep genuinely protective halt actions easy to reach: the gate deliberately makes stopping cheaper than arming.

Measure functional control/state contrast and text readability against rendered backgrounds. The recon measured alpha values, not contrast ratios; decorative hairlines are not automatically accessibility failures. W3C’s non-text requirement concerns visual information needed to identify controls, states and meaningful graphics, with specified exceptions. W3C: non-text contrast.

Finish the shared interaction details:

Keep badges intrinsic-width and forward appropriate accessible attributes. Make unavailable/stale explanations available to keyboard and touch users; a native title alone is not the complete interaction.

Use one timestamp formatter with an explicit timezone, an exact timestamp on inspection, and consistent invalid/missing handling. Relative freshness must retain an absolute reference.

Use a session-scoped account-directory service/cache and one label helper, fetching only records the viewer is allowed to resolve. Clear sensitive caches on logout, identity change or revocation. Distinguish staff, system and unknown actors; preserve an authorized full-ID inspection/copy path when a name cannot be resolved.

Give every important control visible keyboard focus, including password visibility. Add restrained status/error announcements and reduced-motion behavior; do not announce every heartbeat or timestamp tick.

Make EmergencyOverlay and confirmation dialogs behave as real modals, including initial focus, containment, Escape/close behavior and focus return. Replace native prompt/confirm sites with the existing confirmation pattern while preserving reason/acknowledgment requirements. Closing an in-progress view must not falsely imply the operation was cancelled. W3C: modal dialog pattern.

Explain required capabilities/step-up on discoverable actions and denied screens where appropriate. Keep restricted resource names and results concealed where discoverability itself is not permitted. Tier eligibility is not proof of authority over a particular target.

Resolve the remaining control observations proportionately: C-2 gets a clear “sends real email” action with recipient/context confirmation, retaining the existing Root gate without automatically adding step-up. C-3 is described as a local retry pause, not a durable security lock. C-4 receives the preview/execute hierarchy above. C-6 keeps the intended Admin save flow without new step-up and preserves its verified-runtime-consumer explanation. Do not make every harmless save a ceremony.

Verify: shared states are recognizable at rest and by keyboard; explanations survive; Incidents and Automation read as structured pages; modal focus cannot reach the background; errors are announced without excessive chatter; identity and timestamp formatting stay consistent across screens. Check actual task usability as well as computed styles.

R2. Establish usable scrolling and working layouts

Primary coverage: F-03, F-04, F-05, F-06, F-07, F-08, F-28, F-35, F-36, F-42.

Retain the correctly constructed shell and navigation scroll areas. Fix containment at the failing boundaries rather than replacing them with arbitrary nested scrollboxes.

Queue: show the decision-relevant subject, severity/reason, age and assignment summary. Use the chosen Review/menu pattern; move expanded confirmation/assignment/step-up into a stable right-hand action panel with its own bounded content area. Target at least six ordinary fixture rows visible at 1440×900 without shrinking text to achieve it. Long evidence remains inspectable. Opening Remove must not expand a 202px row into a 940px form.

Batch work: keep a compact selection/action bar; place the full reason/acknowledgment flow in the action panel. Display the actual selected targets/count and preserve bound scope. Reserve space for any fixed footer and derive offsets from the active shell layout, including the touch drawer. Changing filters or selection must not silently change an already reviewed execution target.

Tables: give long operational tables a deliberate height/scrollport where headers truly stick; keep short tables natural-height. Make horizontal overflow discoverable within its table container and usable before scrolling to the bottom of a page. Avoid needless simultaneous vertical scroll regions or hidden bottom actions.

Details: keep the relevant action context available while reading long histories. Bound genuinely sticky rails to available space or let them flow naturally. Preserve drafts, selection and return position; live refresh must not overwrite edits.

Support Services: keep the persistent master/editor pattern but resize the master presentation to the space available. Put secondary columns in inspectable detail or a wider view instead of hiding half a 1,088px table inside 642px. Preserve configured/effective and runtime-consumer distinctions.

Reservations: contain its table overflow locally and keep its search/preview/approval chain intact.

Verses: retain the visible separation of platform-owned and user-owned environments. Open selected-envelope details in a stable, adequately wide surface outside the list’s insertion flow; keep ownership context and the full containment contract visible/inspectable. Selection must not jump the list downward.

Login and short windows: make the gate scrollable independently of the authenticated shell’s fixed-height layout. All authentication controls must remain reachable at 1280×460 and at increased zoom.

Verify: normal desktop, 1280×800, 1024×768 with coarse pointer, short-height and zoomed layouts have reachable controls, correct table headers and no obscuring fixed panels. Opening/closing a detail or confirmation preserves useful position and focus. Capture before/after with the same representative fixture volumes.

R3. Make the data truthful and easier to interpret

Primary coverage: F-15, F-16, F-17, F-18, F-21, F-27, F-29, F-30, F-31, F-32.

Implement actual dataset filtering for Queue Origin/Reason/Sort and the Audit filters. Apply predicates and stable sorting before pagination. Validate allowed fields, enums, ranges and bounded limits; use parameterized queries and deterministic tie-breakers. Keep existing endpoint defaults unless an explicitly identified correctness/security fix requires tightening.

Use consistent dataset definitions for counts, facets and pagination. Loaded rows and matching totals may differ, but their labels must say what each means. Do not derive global dropdown options or severity totals from the current page. Bug severity counts should use the selected non-severity filters/window across all relevant severities; its tab then selects the list slice. Counts must not silently fall back to zero on failed requests. A true has-more result or a clearly labelled unknown total is preferable to claiming an invented exact total.

Resolve User Detail’s active-report count and restriction history from the detail service/authoritative records, independent of navigation state. An unavailable field must not masquerade as zero. Attribute emergency activation time/message to the state it actually describes.

Implement these presentations using real supplied data:

Surface

Required result

Readiness

A concise assessment and exception/unknown counts above the fold, grouped by subsystem; “show all checks” retains the complete evidence. State coverage/freshness. Unavailable, stale or unmeasured checks cannot silently produce “everything healthy.” Protection mode remains its own narrower fact.

Transparency

Labelled horizontal bars and accessible values for reason-code and subject-type distributions. Preserve count definitions, unknown categories and the selected reporting window.

Intelligence economics

Replace categorical line/area rendering with bars. Preserve workload/provider/model identity when grouping, exact units, window, unpriced-call/accounting-floor warnings, and unavailable/not-applicable states. Do not invent spend history from a categorical aggregate.

Reliability and moderator performance

Readable labelled summary/table values with window, sample size and threshold explanation where supplied. Use small rate comparisons only where they help; missing denominators remain missing.

Observations

Source, measured value, threshold and meaningful status first; raw payload behind a disclosure. Unsupported payload shapes get an honest summary and raw inspection, not a guessed health result.

Policy

Active-versus-draft comparison and one inspectable complete source; remove duplicate expanded JSON.

Audit and runs

Scannable tables with actor, target/operation, time, relevant lifecycle/effect and correlation links. Large raw payloads stay behind deliberate detail.

Reuse the existing chart/rendering primitives or add a small accessible categorical component; no new charting dependency is required just to draw these bars. Keep necessary diagnostic detail and unusual failure states. Avoid compensating for flat metadata with another wall of equally weighted cards.

Verify: a matching record outside page one can be found; totals/facets reflect their stated scope; deep-link detail is complete; empty/error states remain distinct; category data has no invented time axis; unknown/unpriced observations remain visible in summaries. Add focused API/service tests for the changed query and aggregation contracts.

R4. Make the portal findable and clearly labelled

Primary coverage: F-37, F-38, F-39, F-40, F-41.

Use a labelled workspace structure with an index derived from the current route/nav metadata and authorized operation registry. Share availability/risk/requirements rendering between the former duplicate catalogs. The exact existing URLs must continue to resolve through canonical views or deliberate compatibility redirects.

Use this grouping as the implementation direction, reconciling every original route against the inventory:

Workspace

Destinations

Today

Dashboard, Review Queue, Reports, Appeals, moderator Performance

People

Users and Verses, with their different authority/ownership contexts explicit

Product

Bug Reports, Feedback, Transparency

Platform

Readiness, Health & Systems with its subviews, Incidents, Automation, Operations & Runs, Intelligence with its subviews, Support Services, Audit Log

Administration

Staff Accounts, Reservations, Backer Codes, Platform Policy, System Controls, Emergency, Settings

This deliberately keeps the cross-platform Audit Log broader than an account-only tool and separates staff accounts from product users. Administration is an organizational label, not a claim that every item is Root-only. Actual capabilities control visibility. Verify all Intelligence/Observability child destinations from App.jsx; the recon’s prose varies in its subview counts.

Keep the workspace selectors discoverable at normal laptop height, with a clearly scrollable active destination area when needed. Expose child destinations through a proper hierarchy and the index. Do not expand every child into another 40-link flat rail. Keep the current identity/role, known environment and permitted emergency entry readily reachable; derive environment labels from real configuration, never assume “local UI” means nonproduction.

Give each page a specific heading, breadcrumb/context and browser title. Demote the sidebar brand from the page heading outline. Preserve Back/forward, list filter and scroll context using the successful Reports-to-Detail pattern. Routine nonsensitive filter state may live in URLs; credentials, raw backer codes and sensitive free-text queries must not be persisted there as a convenience.

Merge Control Plane and Operations into one Operations & Runs destination with complete catalog, run history, outcome and reconciliation capabilities. Consolidate the duplicate Health/Systems presentation while keeping old deep links usable. Map every old feature to its new location; none is declared obsolete solely to simplify navigation.

Verify: all five workspace selectors remain findable at the tested laptop height; permitted emergency access is easy to reach; every real destination and child view is indexed; old links work; title/context is specific; route and navigation permission parity is preserved as sets, not by forcing the old 9/24/26 link counts onto a new layout.

R5. Deliver scoped search and useful command access

Finish the query wiring and present it as a real operating feature:

/audit: pass through and validate supported action/tier filters; add authorized actor, target type/ID, correlation and appropriate date-range queries. Audit links from a user, Verse, operation or actor should prefill the correct scope.

Run history: expose the supported operation/command, actor and incident dimensions with stable pagination, plus exact run lookup and an authorized correlation path. Preserve open-run attention and reconciliation access.

Users: support explicit ID, handle and permitted email lookup without treating every numeric username solely as an ID. @1234 must be usable as a literal handle query; user:1234 expresses ID intent. Distinguish result types for ambiguous unprefixed input. Preserve or clearly expose contains matching rather than silently claiming a prefix result is a complete substring search.

Verses: support the existing slug/status lookup, Enter-to-submit and stable detail navigation.

System/operation lookup: derive results from the actual permitted registries, including dotted system IDs and human labels/aliases.

Do not repeat the recon’s index shortcut as a guarantee. An index on lower(username) does not automatically accelerate username ILIKE 'q%'; the expression, operator, collation and operator class must match a usable plan. Inspect existing definitions and verify representative plans against an isolated database with meaningful synthetic volume. A sequential scan on a tiny fixture is not itself a defect. PostgreSQL: index types, operator classes.

For Queue origin/reason queries, select any new index from actual column types, operators, selectivity and query plans. The absence of an index does not mean every MVP query requires a migration. Record migration/rollback preparation when justified; do not apply it to production. Do not add a separate search engine for these bounded lookups.

Deliver a visible global search/command entry with Ctrl/Cmd+K and full keyboard operation. Distinguish Pages, Records and Operations. Combine the derived navigation vocabulary with bounded authorized server lookups; show useful labels, scope, type, no-results and recoverable failure states. Debounce/cancel stale requests and avoid fetching the whole administrative dataset or every expensive source on each keystroke.

Commands navigate, inspect, copy a permitted identifier, open a scoped query or enter an existing preview/action flow. A palette result must not directly execute a destructive action, send mail or arm live routing. Mutations retain the normal review, capability, target/scope, step-up, intent and audit chain. Do not auto-run a potentially costly preview while typing.

Respect discoverability separately from executability: hide results the viewer may not discover; show unavailable reasons only for operations they may inspect. Filter server results, snippets and counts before returning them. Do not retain sensitive searches in localStorage, browser-history URLs or recent-query logs. Clear session caches on identity/authority changes.

Verify: a printed correlation ID reaches its audit events in one query; user IDs and numeric handles remain distinguishable; an operation/system is findable by its vocabulary; old-page records are returned; denied records do not leak through suggestions/counts; palette use cannot bypass an action’s normal checks.

R6. Add privileged live state with honest freshness

Implement one shared portal update facility for emergency state, automation posture, open-run attention and the active/viewed run. Keep the rest manual or deliberately revalidated, with meaningful freshness. A manual-refresh screen can still change through another operator; it must not imply immutability or allow stale forms to overwrite newer state silently.

Mount the privileged stream under the actual /p/:token base and update the explicit API allowlist/dev proxy. Reuse appropriate framing/lifetime/heartbeat utilities from the existing SSE implementation, but keep privileged-session authorization distinct from /rora/realtime and ordinary user sessions. The client must satisfy existing origin/session/CSRF requirements; do not loosen them to fit a particular stream API or put credentials/proofs in query parameters.

A durable row is not an event producer. Trace how changes reach connected processes. Reuse a verified publisher/broker where one exists; otherwise implement a bounded shared backend snapshot watcher using existing infrastructure, or a clearly labelled authenticated polling fallback. Account for changes made by another server/process, not just a local EventEmitter. Do not claim that adding the SSE route alone completes delivery.

Use a shared connection per portal instance, bounded frames/history and authorized topic/run subscriptions. Recheck session validity, tier and scope before sending sensitive updates; revoke access promptly and purge stale client data. Stream read-only state/invalidation, not capability grants or execution commands. No privileged database connection is exposed to the browser. Isolate the session-expiry countdown from unnecessary whole-shell rerenders while keeping expiry enforcement accurate.

On reconnect, obtain a fresh authorized snapshot and reject obsolete/duplicate revisions. Display transport state separately from data last observed/updated: a heartbeat does not prove the underlying state is fresh. Close streams on logout/unmount and prevent endless authenticated reconnection after session loss. Account for intermediary buffering and connection limits; SSE reconnection and explicit closure behavior are described in MDN’s SSE guide.

In the UI, live changes must not steal focus, reorder/remove selected queue rows, move the scroll position or overwrite edits. Show new-data indicators for review lists. The active run keeps both lifecycle and effect visible until it reaches a state requiring no further attention; a finished request is not necessarily a closed/reconciled run.

Acceptance target for isolated verification: emergency/automation and the tracked run update in a second authorized session within five seconds through the live path under healthy test conditions. Record the actual mechanism and measured latency. A clearly labelled shared fallback may use a longer interval, such as 15 seconds; this is degraded operation, not the same freshness claim. Queue depth may use a shared 60-second count refresh if a cheap, properly scoped endpoint supports it. Avoid background work for hidden/unsubscribed surfaces.

Verify: two-session changes propagate; disconnected/stale states are visible; reconnect resynchronizes; unauthorized run IDs and revoked sessions receive no further protected data; repeated mounts do not accumulate connections/watchers; slow consumers stay bounded; ongoing editing and selection remain stable. Tests must not activate a production kill switch or automation policy.

R7. Verify the whole portal and deliver the finished work

Maintain a closure register for every F-01–F-47 and C-1–C-7 using the assignments above. Each entry needs its source changes, meaningful verification and final state. C-6’s correct behavior is preserved, C-5 overlaps F-11, and C-7 is a consistency repair. Do not inflate these into independent incidents. Correct a finding only with explicit contradictory evidence; do not silently omit one.

Reconcile all 44 original real routes, their detail states and the wildcard behavior, plus any new/merged destinations. At each actual tier, authorized views should work and unauthorized views should fail correctly. Validate the effective action matrix from source; the recon’s minimum-tier counts and cumulative descriptions should not be treated as interchangeable. Search, route gating and API/stream authorization must agree with their respective discovery/execution rules.

Use three complementary checks:

Browser/visual: extend the existing synthetic harness with realistic volumes, known and missing identities, long text, pending/error/empty states and all changed shared components. Inspect the running UI, fix what the captures reveal, and repeat on affected surfaces. Cover 1440×900, 1280×800, 1024×768 coarse pointer, 1280×460 and increased zoom; include a compact-width sanity check. Keep real keyboard/focus and scroll probes, not screenshot assertions alone.

Contract and isolated integration: exercise changed routes/services with safe dependencies. Cover dotted document/API classification; invalid/unauthorized requests; structured operation failures; policy validation and stale activation; cohort binding/replay; restore authority; query pagination/count semantics; export failures; and stream lifecycle/revocation. Use a disposable database for SQL/query behavior where necessary and stubs for external effects. Frontend fixtures alone do not close backend findings.

Production-style build: run the verified admin build, verify its serving path and emitted bundle, and exercise the relevant static/document/API boundary in an isolated host. Keep generated priv-portal-dist consistent with source using the established repository workflow. No secrets, fixture backdoors or recon-only runtime entry points belong in the production artifact.

Review all 64 inventoried mutation controls for regressions in wording, visibility, target binding, pending/error/outcome and authority. Use existing safe contract coverage and targeted effect tests for changed or shared high-impact paths. Do not claim all 64 operations were proven against production, and do not add meaningless tests merely to produce that count. Preserve typed acknowledgments, reason requirements and intentional tier asymmetries.

Compare representative before/after fixtures: queue rows/control count and row-expansion behavior; readiness assessment visibility; audit findability; Incidents/Automation structure; Support Services columns/editor; Verse selection position; action hierarchy; sidebar/index access; and run uncertainty. Record actual measurements without converting them into an invented usability score. Do not shrink fonts, hide required evidence or delete controls to pass a density metric.

Produce a single main completion report under the repo’s dated reports convention, linked to:

The completed feature/route mapping and all finding/control dispositions.

Before/after screenshots and the most useful scroll/focus/live-state demonstrations.

Exact tests run, results and fixture-versus-integration limitations.

Backend query/contract changes, any intentional compatibility tightening and prepared migrations.

Realtime source/transport, tested authorization behavior, latency and fallback states.

Build/source provenance, launch commands and the exact local preview URL, clearly labelled as synthetic or connected to an isolated backend.

Any unresolved prerequisite, with the concrete remaining action and its effect on release readiness.

Complete local implementation and refinement before requesting a release decision. Leave a reproducible preview available or an exact safe launch command. The result should let the owner find a person, Verse, event or command quickly; understand what is wrong; see which controls they can use and what those controls affect; and complete the task without fighting the layout or interpreting misleading metadata.