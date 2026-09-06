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

## R3–R7 — not yet reached

| Phase | Findings |
|---|---|
| R3 | F-15, F-16, F-17, F-18, F-21, F-27, F-29, F-30, F-31, F-32 |
| R4 | F-37, F-38, F-39, F-40, F-41 |
| R5 | search and command access |
| R6 | privileged realtime |
| R7 | whole-portal verification and the completion report |

Partial credit already banked outside its phase, recorded so it is not done
twice: **F-32** (the duplicated policy JSON block removed as part of F-24) and
the label half of **F-26** (one directory, one helper, one cache — the raw-id
columns on Queue and Accounts move with R3's data work).
