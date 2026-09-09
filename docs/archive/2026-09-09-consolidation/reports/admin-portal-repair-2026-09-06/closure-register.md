# Closure register

Every finding F-01…F-47 and control observation C-1…C-7 from
`docs/reports/admin-portal-recon-2026-09-06/rora-admin-recon-handoff.md`, with
the phase that owns it, the source change, the verification and the state.

**States:** `closed` · `open` (phase not reached) · `corrected` (the recon's
claim was wrong and the register says how) · `preserved` (correct behaviour,
deliberately left alone).

Evidence classes are kept distinct, as the recon did:
**fixture-browser** (rendered in Chromium against `harness/mock.mjs`) ·
**isolated-integration** (real routes, stubbed dependencies, no database or
provider) · **unit** · **source-traced**.

---

## R0 — broken views and consequential control behaviour

| ID | State | Source | Verification |
|---|---|---|---|
| **F-01** | closed | `lib/accountDirectory.js` rewritten around one directory shape + `describeOperator`; `getAccountLabel` **deleted** from `lib/format.js` so the wrong helper is unreachable; new `components/OperatorLabel.jsx`; `BugReportDetailScreen`, `FeedbackDetailScreen`, `AuditScreen` migrated; new `components/ErrorBoundary.jsx` wraps the routed outlet so a screen failure can no longer take the shell | fixture-browser: both detail screens render (`rootChildCount` 1, 924/570 chars, 0 page errors) with the assignee resolved to `admin_operator_0`; an unresolvable id renders `00000000…` + copy control + `"not resolvable with your current access"`, never an object |
| **F-02** | closed | New `privPortalRequestClass.js` — one classifier shared by production and the Vite dev proxy, replacing `path.extname()`; portal mount extracted to `privPortalMount.js`; `routes.js` and `vite.config.js` both derive from it | unit (15 assertions, all 33 dotted system ids); isolated-integration (10 tests over real Express + HTTP: document 200 with rewritten base href, API reaches the router, missing asset 404s and never gets the shell, raw traversal refused); live dev server `postgres.primary` **500 → 200** |
| **F-11 / C-5** | closed | `OperationsScreen` reads `errorPayload(err)` (new named accessor in `lib/api.js`) instead of the non-existent `err.body`; a 409 **with** a run renders the two-axis outcome, a 409 **without** one renders a distinct "recorded no run" notice | fixture-browser: 409-with-run shows `FAILED AFTER EFFECT`, `EFFECT POSSIBLE`, the explanation and the correlation id; 409-without-run shows the no-run notice and claims no outcome |
| **F-19** | closed | `ReportsScreen.handleReportAction` catches, reports, refuses a second submission while one is in flight, and refetches rather than assuming the write landed | fixture-browser: a 500 on resolve surfaces `role="alert"` with the server message; the row stays; actions re-enable |
| **F-20** | closed | New `apiDownload()` in `lib/api.js` validates status **and** content type before saving and releases the object URL on a later tick; `TransparencyScreen` uses it and no longer calls `fetch` directly | fixture-browser: a 403 on export shows an error and triggers **0 downloads** |
| **F-24** | closed | New `moderationArch/moderation/policyContract.js` (field spec + `validatePolicyConfig` + `validatePolicyVersionLabel` + `diffPolicyConfig`), enforced by `/policy/create` **before** the approval is consumed; the spec is served with `/policy/active` so the editor validates against the same authority; `lib/policyDraft.js` + a rebuilt editor with **Clone active version**, a live diff and an explicit draft-vs-activate split; `/policy/:id/activate` now requires a current `expectedActivePolicyId` | unit (15); isolated-integration (7 route tests: empty config 400 with no run started, unknown section + out-of-range reported, non-semver refused, valid draft still needs an intent then creates an INACTIVE version, activation without a basis 400, stale basis 409 with the current diff, current basis proceeds); fixture-browser (Create disabled on an empty editor, Clone loads 6 real sections, CHANGED + REMOVED entries with the reversion warning, field errors listed, Create enables only when valid and versioned) |
| **F-46** | closed | `IntelligenceScreen` gives the arming step-up a real title, a description naming the revision and the changed-route count, and drops the unsupported `busy` prop. The operator now **types** the `ACTIVATE ROUTING` acknowledgement the server has always demanded and the client used to supply on their behalf. Halting is left cheap on purpose | fixture-browser (renders with the heading and typed-ack field); source-traced against `requireStrongApproval` in `privilegeRouter.js:2021` |
| **C-1** | closed | `platform.fulfillment.reopen_blast` registered in the operation registry (the `platform.fulfillment.blast` capability already declared its action); new `previewReopenBlast` / `executeReopenBlast` / `verifyReopenBlast` / `inspectReopenBlast`; `adminOpsService.executeReservationReopenBlast` gains `explicitIds` so dispatch comes **from the approved cohort**; the route runs through `executeOperation` with a bound preview; the UI sends `previewPayload` + `intentScope` and invalidates a stale preview when limit or days change | isolated-integration with a **capturing mail stub** (10 tests): the preview carries ordered cohort ids + fingerprint + window; an unbound send throws `cohort_binding_required` pre-effect and mails nobody; a reservation created after approval is recorded and **not** mailed; an approved recipient who became ineligible is reported as skipped; a replay mails nobody twice; the bound 7-day window wins over a later `days: 365`; a cohort larger than the limit is refused; the dry run mints nothing |
| **C-7** | closed | `assertCan(actor, "restore_content_own", …)` hoisted to `/actions/restore` so it covers the seed-asset branch as well as the normal one; `restoreContentWithScope` keeps only the ownership delegation | isolated-integration: a sub-`mod` actor is refused 403 on **both** `post` and `seed_asset`, with no moderation state written |

### Corrections to the recon, with evidence

**F-24 was overstated.** The recon said an empty policy config "zeroes every
threshold". It does not: every accessor in `moderationArch/moderation/policyService.js`
reads `config.x || DEFAULT_POLICY_CONFIG.x`, so a missing section falls back to
the compile-time default. The corrected finding — and the one the contract,
the diff and the tests are built around — is that activating `{}` **silently
discards every tuned value and reverts to defaults**, with nothing on screen
distinguishing that from "no change". Quieter, still serious, and now impossible
to do by accident.

### Pre-existing failure, attributed and not fixed here

`privilegeRouteContracts.test.mjs > temporary restriction blocks the user at
the normal authenticated boundary` fails with **503 `account_status_unavailable`**
instead of 403. Cause: the **uncommitted** account-lifecycle work in
`backend-logic/middlewares/requireAuth.js`, which adds a `try` block whose
`catch` returns exactly that code, wrapping new `getAccountLifecycle` /
`getLegalStatusForUser` / birthday reads that throw against the harness's
mocked Supabase. It is outside this pass's scope and belongs to whoever owns
that change. 73 of 74 tests in that file pass.

---

## R1 — the shared visual and interaction system

| ID | State | Source | Verification |
|---|---|---|---|
| **F-09** | closed | Incidents and Automation now USE the primitives that already existed rather than gaining parallel ones: `.screen` → `.screen-panel`, `.screen-header` → `.panel-header`, `.screen-toolbar` → `.toolbar`/`.control-row`, `.toggle` → `.checkbox-field`, `.text-input` → a labelled `.field`. Only what genuinely did not exist was added: `.control-plane-card(__badges)`, `.control-plane-conditions`, `.control-plane-details`, `.control-plane-timeline(__entry/__head/__at)`, `.emergency-panel--armed`, `.inline-hint--warning`, `.control-row` | fixture-browser: both roots measure `padding 20px`, `border solid`, opaque background — the same as every other screen, against `0px / none / transparent` before. `harness/check-undefined-classes.mjs` exits 0; the two remaining entries are documented intentional modifiers, not empty rules added to silence it |
| **F-10** | closed | Both five-cell rows moved onto the existing `--cols5` track list and gained column headers; cells changed from `<div>` to `<span>` so the row's own layout rule applies. `.control-plane-reason` moved from `word-break: break-all` to `overflow-wrap: anywhere` | fixture-browser: `trackCount 5, cellCount 5, rowsOccupiedByOneRecord 1, hasColumnHeaders true` on both screens (was 4 tracks / 5 cells / 2 rows / no headers). The visible symptom — `EMBED WORKER LEASE NOT RELEASEDmoderation.queue`, `observer promoti/on` — is gone |
| **F-12** | closed | New `components/Modal.jsx` implements the WAI-ARIA modal pattern; `EmergencyOverlay` uses it. It refuses to close while a request is in flight, because dismissing the panel must never imply the action was cancelled | fixture-browser: focus moves inside on open, body scroll locks, **26 consecutive Tab presses never leave the dialog**, Escape closes, focus returns to the opening button |
| **F-13** | closed | One focus ring on a token, drawn outside the element. The input reset's unconditional `outline: none` — which outranked any ring by specificity — is now scoped to `:focus:not(:focus-visible)`, its actual intent. Same for the paginator select and the password toggle | fixture-browser: all 7 probed controls report `solid 2px` — including `.portal-password-toggle`, which previously reported `outlineStyle: none`, and `.field input`, which had no ring at all |
| **F-14** | closed | `AccessGate` names the lowest tier that would grant the screen and states the operator's own, while explicitly saying that holding a tier is not authority over a particular record. It never describes the resource behind the gate | fixture-browser as a mod on `/control-plane`: "This screen needs **Admin** access or higher. You are signed in as **Mod**." plus the target-authority caveat |
| **F-22** | closed | `StatusBadge` accepted `title` and dropped it. An explained badge is now a real button that toggles the explanation inline, keeps the native tooltip for a pointer, and wires `aria-describedby` — a `title` alone is unreachable by keyboard and absent on touch | fixture-browser on `/control-plane`: 44 availability badges, **44 explained** (was 0), all buttons, all with a title; clicking one reveals the server's sentence inline |
| **F-23** | closed | `--portal-text` defined | the paginator's record numbers render at `rgba(255,255,255,.94)` against the surrounding `.42` |
| **F-25** | closed | New `lib/time.js` is the one authority: one format, the zone always named, the exact ISO instant on inspection, and `absent` / `invalid` kept distinct. New `components/PortalTime.jsx` renders `<time dateTime>`. `formatDateTime` and `formatRelativeTime` now delegate to it instead of keeping a second format alive. Every bare `toLocaleString`/`toLocaleDateString` call site migrated | fixture-browser on `/audit`: **100 `<time>` elements, all with an ISO `datetime`, all with an explanatory title**, sample `06 Sept 2026, 15:24:21 GMT-7`. Both legacy formats absent from the rendered page |
| **F-26** | closed | The account directory is session-scoped and cached, keyed by the viewing account; `clearAccountDirectoryCache()` runs on logout, on a 401 and on an identity change. Audit stopped hand-rolling its own three-tier fetch | source-traced + the F-01 browser evidence for the label itself. The remaining raw-id columns (Queue "Assigned", Accounts "Promoted by") are R3, where the surrounding data work lives |
| **F-33** | closed | The `align-self`/`width: fit-content` fix that existed only inside `.control-plane-table--cols3/4/5` is now on `.status-badge` itself | fixture-browser on `/audit`: badges measure 43–55px in 141–177px cells; **none fills its cell** (a 3-character MOD badge measured 137px in a 137px cell before) |
| **F-34** | closed | One control system replacing the duplicated and conflicting variants. `.button--warning` was declared **twice** and the second declaration overwrote the amber treatment; a bare `.button` had no border or background at all. Destructive carries three signals — a heavier border, a tinted ground and a leading marker — so it is not hue alone | fixture-browser, **contrast measured as a ratio against the composited background**, not inferred from alpha: text 21 / 17.6 / 11.9 / 11.6 / 7.4:1 for accent / neutral / warning / danger / ghost; border-vs-page 21 / 4.3 / 3.0:1 for accent / warning / danger. **All five weights distinct at rest** by computed signature |
| **F-43** | closed | `role="alert"` on every inline error and `role="status"` on every inline success, across 34 files. Deliberately not on timestamps, heartbeats or busy labels | source-traced; exercised by the F-19 and F-20 browser probes, which locate the message by its role |
| **F-44** | closed | A `prefers-reduced-motion` block; the loading pulse becomes a steady mark rather than disappearing | fixture-browser with `reducedMotion: "reduce"`: transition duration collapses to ~0 |
| **F-45** | closed | New `components/ConfirmDialog.jsx` on `Modal`. Replaces `window.confirm` for case-note deletion and recommendation approval, and `window.prompt` for the dismissal reason — which had collected the sentence explaining a rejection through an unvalidated native box | fixture-browser: dismissing a recommendation opens the portal dialog with a **required** reason and a disabled confirm; **0 native dialogs triggered** |
| **F-47** | closed | One monospace stack on `--portal-mono`; the second `.mono` declaration no longer redefines the family | source-traced: 4 call sites now reference the token, 0 ad-hoc stacks |
| **C-2** | closed | The test send states its mode and recipient before anything leaves: in `resend` the control reads "Send real email" and the confirmation names the recipient and the from-address; in `log` it reads "Send test (log only)" and says nobody receives anything. **No step-up added** — the recon was right that the tiering withheld one deliberately | source-traced |
| **C-3** | closed | The emergency attempt counter is described as what it is: "a local pause, not a lockout", with the server's own step-up limits named as the real control | source-traced |
| **C-4** | closed | The preview/execute hierarchy: `Dry run`, `Simulate` and `Preview` are secondary controls; the destructive execution carries the danger weight and its marker. Halts stay cheap — pausing automation and disabling a policy read as `warning`, not destructive, because the gate deliberately makes stopping cheaper than arming | source-traced + the F-34 measurements |
| **C-6** | preserved | Support Services keeps its Admin save flow with no new step-up and keeps its verified-runtime-consumer explanation. Recorded so a later pass does not "helpfully" add ceremony the tiering withheld | source-traced |

### A contract that correctly refused a paraphrase

`controlPlaneObservability.contract.mjs` asserts that `ObservabilityScreen.jsx`
contains the literal sentence **"This will not execute it"**. Replacing the
`window.confirm` broke it, because the replacement said the same thing in
different words. The test is right and the rewording was wrong: the claim is the
point of that surface, and a contract that accepted a paraphrase would let it be
weakened by rewording. The exact sentence is restored, with the clarifying
clause added after it rather than instead of it.

### A second pre-existing failure, attributed

`controlPlaneObservability.contract.mjs > bounded context excludes secret
material and private Verse content` fails with `TypeError: Cannot read
properties of undefined (reading 'versePrivateContentIncluded')`. Cause: the
**uncommitted** rewrite of `observerArch/contextBuilder.js`, which replaces
`redactOperationalData` with a new `numericOperationalSummary` whose return
shape the contract does not yet know. Outside this pass's scope. The other 30
assertions in that file pass.

---

## R2 — usable scrolling and working layouts

| ID | State | Source | Verification |
|---|---|---|---|
| **F-03** | closed | `.table-scroll[data-rows]` gives a long operational table a deliberate scrollport expressed in ROWS, so the sticky `<th>` finally has something to stick to and the horizontal scrollbar sits at the bottom of the scrollport rather than at the bottom of a 10,000px page. Short tables keep their natural height — not every table became a scrollbox | fixture-browser: on `/queue` the header sits at y=267 **before and after** a 600px scroll and is stuck to the port (`stuckToPort: true`). Queue and Support Services now report `tableScrollIsVerticalScroller: true`; every table screen reported `false` before |
| **F-04** | closed | The fixed batch bar is gone. The batch confirmation lives in the action panel, which has a bounded height and its own scroller | fixture-browser: arming a batch Remove keeps the confirm button reachable and the panel scrollable. The bar previously grew to 701px — 78% of a 900px viewport — with `overflow-y: visible` and `max-height: none` |
| **F-05** | closed | New `components/QueueActionPanel.jsx`. Reasons, notes, assignment and confirmation moved out of the table row entirely | fixture-browser: opening a confirmation leaves the row at **91px with 0 checkboxes in it and 13 in the panel**. It previously grew the row from 202px to 940px |
| **F-06** | closed | The offset is derived from `--portal-rail-width`, set once per layout mode, instead of a hardcoded `left: 220px` that the coarse-pointer drawer breakpoint never reset | fixture-browser at 1024×768 with touch: the drawer is active, the token reads `0px`, and the legacy fixed bar no longer exists at all |
| **F-07** | closed | The gate opts back into scrolling for itself (`#root:has(> .gate-screen)`), and centres safely so a too-tall form is not cropped at both ends. The authenticated shell keeps its fixed layout | fixture-browser at **520, 460 and 400px** viewport heights: a scroll path exists at all three and the Enter button is reachable at all three. It was unreachable at 460px with `documentScrollable: false` |
| **F-08** | closed | Sticky moved off the history rail and onto the ACTIONS. The rail flows naturally rather than becoming a nested scroller beside the page one | source-traced + fixture-browser: no sticky element taller than the viewport without its own scroller remains on any probed screen or viewport |
| **F-28** | closed | Compact rows carrying subject, reason, confidence, age and assignment, with one Review entry | fixture-browser at 1440×900: **9 rows fully visible** (target ≥6), row height **69px** (was 202px), **90 interactive controls** (was 332), **1.06 viewport-heights** (was 11.24) — and the type is unchanged at 16px, so none of it came from shrinking text |
| **F-35** | closed | The master table drops Mode and Authority, which the detail rail already shows in full, and its `min-width` falls from 68rem to 32rem | fixture-browser: no unscrollable horizontal overflow at any of the five tested viewports. The table demanded 1,088px in a 642px column before |
| **F-36** | closed | The Reservations results table gains the `.table-scroll` wrapper every other table already had | fixture-browser: contained at all five viewports |
| **F-42** | closed | The Verse envelope opens in a wide `Modal` instead of being inserted above the list. Enter now submits the slug search, which previously did nothing because the effect hook has an empty dependency array | source-traced; the list no longer moves on selection because the detail is no longer in its flow, and closing returns focus to the row that opened it |

### One defect this phase's own verification found

Real browser zoom shrinks the CSS viewport, and at 150% the sidebar's head and
footer no longer fit: `.portal-sidebar` is `overflow: hidden` with only the nav
scrolling, so the account block and **Logout** were pushed out with no scroll
path to them. A `max-height: 700px` rule now lets the rail scroll as one piece
and the nav give up its own scroller — the same thing the touch-drawer block
already does, for the same reason. Verified at emulated 100 / 150 / 200% zoom:
`unreachableControls: []` at all three.

The CSS `zoom` property does not re-evaluate media queries, so the first
measurement of this was wrong in both directions. Browser zoom is emulated as a
smaller CSS viewport at a higher device scale factor, which is what actually
matches how a browser applies it.

### Affordances narrowed after measuring them

R1's explained badge and copy control were correct and too eager. Every
availability badge carried the same generic sentence, so all 44 became controls
and told nobody anything; the operator copy control on every row put ~67 extra
tab stops on a hundred-row audit page. The explanation now attaches only to a
NON-available answer, and the copy control only where a single identity is being
inspected — the full id stays on the `title` everywhere. Audit is back to its
baseline 37 controls; Control Plane carries 24 explanations, one per answer that
actually needs one.

---

## R3 — the portal stops claiming more than its data supports

| ID | State | Source | Verification |
|---|---|---|---|
| **F-15** | closed | New `privQueryContract.js` validates every parameter a browser can now send (enums against closed lists, pages clamped, identifiers **refused** rather than sanitised). `repository.listByDecisionState` gains `origin`, `reasonCode` and a validated `sort`, applies them **before** pagination, and returns a real `total` plus a `sortScope`. `/queue/pending` and `/queue/flagged` return `page`, `facets` and `appliedFilters`. `QueueScreen` sends all filters to the server, builds its option lists from the declared vocabulary, and drops its client-side re-filter entirely | isolated-integration (11 route tests: every filter reaches the store, a value outside the vocabulary is dropped, an unknown sort falls back rather than being passed on, the limit is clamped, facets are the declared vocabulary, `total` is the matching set, an unknown total is `null` not `0`); fixture-browser (the reason list offers all 12 declared codes including 5 present in **no** loaded row; `origin=verse` reaches the server; the count reads "16 items match these filters" against 16 real matches; rows equal the server's page) |
| **F-16** | closed | `/audit` accepts `actionType`, `targetType`, `actorTier`, `targetId`, `correlationId`, `since` and `until`; `privilegeAuditService` gains the same filters, an `id` tie-breaker and `count: "exact"`. Facets come from `PRIV_AUDIT_ACTIONS` / `PRIV_AUDIT_TARGETS`, and the moderation scope is offered only the actions it can return. `AuditScreen` rewritten: server-side filters, active-filter chips, a scope sentence per tier, a correlation link, and free-text lookups deliberately kept out of the URL | isolated-integration (9 tests, including that an `actorAccountId` parameter cannot widen a narrower scope and that a malformed target id is refused rather than sanitised); fixture-browser (21 of 21 declared actions offered, 14 of which appear in no loaded row; the filter reaches the server; the count is the matching total; only closed-vocabulary filters enter the URL) |
| **F-17** | closed | New `bugReportService.countBugReportsBySeverity` counts across every severity the tier may read under the selected **non-severity** filters; `getBugReports` returns a real total. The route parses "active"/"all" as a status **window** once, so the list and the counts cannot drift. `BugReportsScreen` renders the server counts as proportional bars that double as the severity filter, and shows only the severities the tier can open | isolated-integration (8 tests: the tab is not sent to the count, "all" widens rather than matching a status literally, counts are tier-scoped by the same rule as the list); fixture-browser (all three counts non-zero and unchanged when the Critical tab is selected — it read "n, 0, 0" before; an admin sees no Critical count at all) |
| **F-18** | closed | `repository.listReports` gains `reasonCode` and `subjectType` predicates, an `id` tie-breaker and an exact count; the route returns one `page`. `ReportsScreen` sends all three filters and its client-side filter is gone, so the header and the pager read the same number from the same query | fixture-browser: the table header and the paginator both report 26 against 26 real matches, and the rendered rows equal the server's page. They were the post-filter and pre-filter lengths of the same set, both labelled "reports" |
| **F-21** | closed | The activation time and message render only inside the switch that actually set them. The Writes-Disabled panel additionally states the **configured-versus-effective** distinction: the switch is unset **and** writes are blocked anyway by the lockdown | fixture-browser with `state = full_lockdown`: the activation grid appears under Full Lockdown and **not** under Writes Disabled, and the inactive switch explains that writes are already blocked |
| **F-27** | closed | `/users/:userId/detail` computes `activeReportsAgainst` and a real `restrictionHistory` from the authoritative records, returning `null` — never `0` — where a count could not be read. New `describeCount` in `lib/format.js`; `UserDetailScreen` reads the payload instead of `location.state` and renders an unread count as *unavailable* | fixture-browser: with `activeReportsAgainst: null` the cell renders "unavailable" with an explanatory title, not "0". `formatCount(undefined)` returned `"0"` |
| **F-29** | closed | New `lib/readiness.js` gives every row one state model and one vocabulary, translating `in_memory`, `shared_db`, `redis_unconfigured`, `full` and the rest into plain language with the state each implies. `ReadinessScreen` rewritten around a roll-up verdict, grouped checks and a "show only what needs attention" filter. A check that could not run makes the verdict **Incomplete**, never Ready | fixture-browser: a verdict block is present; **no** raw internal enum appears anywhere in the rendered text; the attention filter takes 42 rows to 5 |
| **F-30** | closed | New `components/CategoryBars.jsx`; `TransparencyScreen` renders `by_reason_code` and `by_subject_type` as proportional bars instead of reporting the **cardinality** of the objects | fixture-browser: 3 bar groups; all 7 reason codes in the payload get a bar; the string "Reasons tracked" appears nowhere |
| **F-31** | closed | Economics uses `CategoryBars`; `CostSeries.jsx` and its CSS are **removed**, since its only caller was the misuse and leaving it invites the next one | fixture-browser: 0 sparklines, 9 bars, and **0 SVG paths** inside the screen panel — a line was being drawn between `claude-sonnet-5` and `gpt-5.5-mini`, asserting a trend that cannot exist between two names |
| **F-32** | closed (banked in R0) | The curated `activeConfigPreview` block was removed with the F-24 editor rebuild; the complete configuration lives behind a disclosure | fixture-browser: one JSON block in the active-policy section, one disclosure |
| **F-11 / C-5** | closed (R0) | See the R0 table | — |

A `PREPARED_2026-09-06_queue_top_confidence.sql` accompanies F-15: sorting by
the maximum inside a `confidence_scores` jsonb needs a generated column, so
until it is applied the queue reports `sortScope: "page"` and the screen says
the sort covers the loaded items rather than the queue. It is deliberately
unapplied — production migrations are outside this pass.

---

## R4 — findable and clearly labelled

| ID | State | Source | Verification |
|---|---|---|---|
| **F-37** | closed | New `portal/destinations.js` — one declaration of 25 destinations and 40 addressable entries with the actions that gate each. `PortalShell` rewritten around five always-visible workspace selectors with one workspace's destinations shown at a time | fixture-browser: all five selectors inside the viewport at 1440×900 **and** 1280×720 with the footer still visible; nav overflow **0px** (it was `scrollHeight` 1,086 against `clientHeight` 670); Emergency Controls reachable in two clicks at y=370 |
| **F-38** | closed | Children are declared in the index and appear beneath the destination you are inside — not everywhere, which would be the flat rail one level down | static parity (every navigable route is indexed; every index entry resolves to a declared route; no child advertises a capability its parent does not gate on); fixture-browser (7 Observability sub-views and 5 Intelligence sub-views appear in the sidebar when inside them, and 0 appear when elsewhere) |
| **F-39** | closed | Control Plane and Operations merged into one **Operations & Runs** destination with three views; `Availability`, `Requirements`, `RISK_TONE` and `AVAILABILITY_TONE` extracted to one `OperationMeta.jsx` (they existed byte-for-byte in both files). `/control-plane` and `/control-plane/health` are declared redirects | fixture-browser: exactly one navigation entry onto the catalog; both legacy paths resolve to their canonical targets; a 35-URL walk confirms every pre-existing link still resolves to itself |
| **F-40** | closed | New `usePageTitle` + `PageHeading`, both reading the index; the sidebar brand demoted from `<h1>` to `<p>`; 29 screens converted | fixture-browser: 10 distinct browser titles for 10 pages (every tab read "Privileged Access"); exactly one `<h1>` per page and it is never "Rora" |
| **F-41** | closed | A record page names the record and keeps its list in the breadcrumb | fixture-browser: an anomaly list heads "Anomalies" while a user record heads "@member_1_longer_handle", with a breadcrumb back to Users. Observability headed all eight sub-views "Platform Observability" |

---

## R5 — scoped search and command access

| ID | State | Source | Verification |
|---|---|---|---|
| **F-16 (search half)** | closed | See R4/R3 above plus the audit prefill: a link from a run or a user sets the scope and the identifier is then **stripped from the URL**, so the filter is in force and the id is not retained in history | fixture-browser: a linked `correlationId` reaches the server, shows as an active chip, and is absent from `location.search` afterwards; nothing is written to browser storage |
| **user lookup** | closed | New `privSearchContract.js` — `user:1234` is an id, `@1234` is a handle, a bare `1234` is ambiguous and both are searched with each result labelled by how it matched. `%` and `_` are escaped. `/users/search` returns `matchedOn`, the interpretation and `matchMode: "contains"` | unit (21); fixture-browser (`@5100` finds the handle, `user:5100` finds the id, a bare `5100` finds **both**, an explicit `user:alice` is refused rather than reinterpreted, and an unreadable count renders as unavailable) |
| **run history** | closed | `recentRuns` gains seven dimensions, offset paging and an `id` tie-breaker; new `getRunById` and `runsByCorrelation`; `/runs` returns `page` + authority-filtered facets and always returns `open`; `/runs/lookup/:id` 404s rather than returning an empty list | isolated-integration (an exact lookup that finds nothing is a 404 with `run_not_found`; a malformed correlation id is refused rather than queried); fixture-browser (the operation filter reaches the server, the count is the matching total, open runs remain visible under a filter, and the filter is shareable via the URL) |
| **command palette** | closed | New `/search` (bounded, authority-filtered, sources named) and `components/CommandPalette.jsx`: Ctrl/Cmd+K, full keyboard operation, Pages/Records/Operations kept distinct, debounced and cancelled, and **no result executes anything** | isolated-integration (a mod is offered no registry results and `registry` is not even consulted); fixture-browser (a visible trigger, focus on open, arrow keys move `aria-activedescendant`, Enter navigates, Escape closes, 1 request for 9 keystrokes, nothing in the URL or in browser storage, and a mod sees no Operations group and no page they cannot open) |
| **index plans** | recorded | `PREPARED_2026-09-06_privileged_search_indexes.sql`, seven indexes each annotated with its measurement. Deliberately unapplied | measured against an isolated PostgreSQL 17.6 container at 200,201 / 300,040 / 500,000 rows. See `index-plan-report.md` |

**The recon's index claim is corrected with evidence.** An index on
`lower(username)` does **not** accelerate `username ILIKE '%x%'` or `'x%'`:
measured, both stayed sequential scans at an identical cost of 5361.51 and 2,859
buffers. Wrong expression, wrong operator class, and a leading wildcard no
b-tree can seek on.

### A defect this phase's own verification found

The palette keyed page results on `path`, and a destination and its first child
deliberately share one. The duplicate React key let a stale row survive a
narrowing query — the list could show a page that no longer matched what was
typed — and produced duplicate element ids, breaking `aria-activedescendant`.
Keyed on `id` now, deduplicated by path, with an id-uniqueness assertion in the
index itself.

---

## R6 — privileged live state

| Concern | State | Source | Verification |
|---|---|---|---|
| The stream | closed | `privStreamContract.js`, `privStreamHub.js`, `privStreamBus.js`, `privStreamWatcher.js`, `privStreamRouter.js`, mounted under `/p/:token` behind the privileged session and added to the route allowlist the dev proxy is computed from | isolated node:test (11) with real sockets and real SSE framing |
| Delivery is real | closed | Three producers: direct emits from the mutation paths, a bounded shared snapshot watcher for changes made outside the portal, and a reconnect snapshot. A durable row emits nothing on its own | measured **1 ms** to a second authorized session against a 5-second target; the watcher's 3-second interval is the honest floor for an external change and is reported to the client |
| Authorization | closed | Separate registry, channel and authorization from `/rora/realtime`; closed topic set; tier re-checked **before every send**; a sweep drops revoked sessions and changed tiers; a failed session lookup closes the stream | isolated node:test: a refused topic receives no data, an unauthorized run id receives nothing, a demoted connection is revoked on the next send, a revoked session is disconnected by the sweep, and an unverifiable session is not treated as authorized |
| Freshness is honest | closed | Transport, last-checked and the delivery guarantee are three separate facts on screen; a failed watcher poll says "connected, but the last state check failed" | fixture-browser: the transport state and the last-checked clock are both shown; single-instance delivery is stated as its own marker rather than folded into the transport state |
| Work is not disturbed | closed | A changed list announces itself and waits; the queue is not on the stream and gets a shared 60-second count that stops while hidden, while a batch is armed and while a row is open | fixture-browser: no discarded edit, no moved scroll position, no reordered or dropped queue row, and the queue opens no stream |
| Shell re-renders | closed | The session-expiry countdown owns its own tick instead of re-rendering the whole shell once a second | fixture-browser: a marked navigation node survives three countdown ticks |
---

## R7 — whole-portal verification

| Concern | State | Verification |
|---|---|---|
| Route and tier reconciliation | closed | 44 routes × 3 tiers in a real browser: **0** mismatches and **0** page errors at every tier. The oracle is each route's own `AccessGate`, read from source — not the recon's minimum-tier counts, which describe the policy gate and are not interchangeable with it. The index is asserted to state the same gate the route enforces |
| Legacy links | closed | a 35-URL walk: every pre-existing URL still resolves to itself; the two merged destinations redirect |
| Whole-portal visual | closed | 25 screens × 7 viewports (1440×900, 1280×800, 1024×768 coarse, 1280×460, 150% and 200% zoom, compact 820): no unreachable control, no unscrollable overflow, no over-tall sticky, no shrunken text, no page error |
| Keyboard and focus | closed | real probes: the first 25 tab stops are on screen and ringed; a dialog contains focus and returns it |
| Production boundary | closed | the built artifact served through the real `attachPrivPortal`: document, dotted id, API, stream, present and missing assets, raw traversal over a socket, and a bundle scan finding no credential, harness reference or fixture backdoor |
| Mutation controls | closed | the set is unchanged (65/5/4 against 64/5/3); 89 `assertCan`, 23 intent gates; typed acks verbatim; the halt/arm asymmetry preserved; C-1's cohort binding and C-4's control weights hold; the queue shows 5 distinct control treatments where the recon measured 1 |
| Before/after | closed | measured live and recorded without conversion into a score, including the three surfaces that did NOT get shorter |

### The defect this phase's own verification found

`.sr-only` was a single-class rule sitting above `.field input, .field select,
.field textarea { width: 100% }` — equal specificity, later in the file. The two
visually-hidden file inputs on Settings were therefore **1,220px wide and
absolutely positioned**, pushing the main scroller's `scrollWidth` to 1,975 at
every viewport: a horizontal scrollbar on Settings with nothing visible to
scroll to. The utility now carries `!important` on its geometry, which is the
one case that warrants it — the whole contract of `.sr-only` is that no later
rule may make the element visible.

### Density work done outside its phase

**Observations** measured 11.26 viewport-heights with 25 raw JSON payloads after
R3 — unchanged from the recon, and the second densest screen in the portal. It
was not a numbered finding, but it is squarely the original request ("too
information dense to parse"), and the recon's own §10 table prescribed the
treatment: *measured value vs threshold on one line, raw payload behind a
disclosure*. Rebuilt on that basis: **11.26 → 6.15 viewport-heights, 25 → 0 raw
JSON blocks on arrival**, with 75 measured-against-threshold lines rendering the
comparison the reader was previously making by hand. The payload is still there,
one click away, because it is the evidence.

A value with no declared threshold renders as a value, never as a passing one —
the absence of a bound is not evidence of health.
