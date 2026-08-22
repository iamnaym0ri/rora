---
doc_key: naming_tone_pass_report
title: Command Panel — Naming and Tone Pass
date: 2026-08-22
status: complete
---

# Command Panel — Naming and Tone Pass

## 0. A correction to the brief's premise, first

> "You removed 68 internal identifiers from view and added a verdict line above
> each section's detail. That was structural jargon removal, and it worked."

**That pass was never executed.** The previous session stopped at the §4 gate of
the corrective brief and reported; the only change it made was the O8 wall-parser
fix. Verified against the repository before starting: `declared maximum {n}s` was
still rendering in `commandPanelDiagnostics.jsx:157`, there was no verdict line
anywhere in the panel, and `git diff HEAD` over the panel directories showed one
file changed — `wallSummaryContract.js`. No other agent had touched the panel.

**So this pass did both layers**: the structural identifier removal the brief
credits to a previous pass, and the semantic naming it actually asks for. The
before/after table in §2 is therefore the full distance from the deployed state,
not from an intermediate one.

---

## 1. What was wrong, in one sentence each

**The four kinds of nothing were distinguishable in the payload and
indistinguishable on screen.** `telemetryEnvelopeState` folded everything that
was not `ok` or `not_applicable` into a single `unavailable`; that one word
`Unavailable` was the only thing rendered; and the CSS painted it, its
explanation, and its card in pink at 46% opacity. A Verse that had simply not
recorded anything yet was rendered identically to a Verse whose database was
refusing to answer. That is the whole of "no data looks like blaring error
messages", and it was a rendering decision, not a data one.

**Nothing was ever named for a person.** `Actionable reports`, `Observed
activity`, `Requests per UTC hour`, `Recipe countables`, `Platform gauges`,
`Telemetry coverage`, `Directory rows (not telemetry)`, `Publication writes`,
`Realtime dependencies`. None of these is a uuid. None of them is English a
person who writes poems would use either.

---

## 2. The before/after table

Every user-visible string that changed. **Nothing was moved behind a toggle and
no field was hidden**; where a label could not carry its meaning alone, the
explanation sits next to it.

### 2.1 The four states — the value itself

| State | Before (word · sentence · colour) | After |
|---|---|---|
| Nothing recorded yet | **Unavailable** · "This value has not been computed yet." · **pink on a 46%-dimmed card** | **Nothing yet** · "Nothing recorded yet. This fills in once your Verse has some activity." · neutral, full opacity |
| Never observed | **Unavailable** · "No retained observation is available for this signal; it cannot be treated as healthy." · pink | **Nothing yet** · "Nothing has been recorded for this yet, so there's nothing to judge it by." · neutral |
| Nothing in this window | **Unavailable** · "No observation was recorded for this signal in the selected window." · pink | **Nothing yet** · "Nothing was recorded in the time range you picked. Try a longer one." · neutral |
| Writes tried, none succeeded | **Unavailable** · "Writes were observed, but none succeeded in retained history." · pink | **Nothing yet** · "Saves were attempted here, but none has succeeded yet in the history we keep." · neutral |
| Not switched on | **Unavailable** · "This source is not installed in this environment." · pink | **Not here** · "This isn't switched on for this Verse." · neutral |
| No such thing here | **Unavailable** · "This recipe does not declare this value." · pink | **Not here** · "This kind of Verse doesn't have that." · neutral |
| No telemetry scope | **Unavailable** · "This Verse has no valid telemetry scope." · pink | **Not here** · "This Verse isn't set up to record activity yet." · neutral |
| Couldn't read it | **Unavailable** · "The source could not be read right now." · pink | **Couldn't read** · "We couldn't read this just now. It usually clears on its own — try Refresh." · **pink, kept** |
| Dependency down | **Unavailable** · "A required dependency is unavailable." · pink | **Couldn't read** · "Something this depends on isn't answering at the moment." · **pink, kept** |
| No history | "No history yet" · "History begins after this Verse records its first post-cutover observation." | "Nothing to show over time yet" · "This starts filling in once your Verse has been used for a while. Nothing is wrong." |

Nine coverage/probe reasons that reach the same renderer had **no mapping at
all** and therefore fell through to the failure treatment. All nine are now
mapped and explained — see §4.

### 2.2 Metric names

| Before | After |
|---|---|
| Active members | People here |
| Post likes | Likes on posts |
| Active rooms | Rooms open |
| Last content activity | Last time something happened |
| Open reports | Reports waiting |
| Reports under review | Reports being looked at |
| Escalated reports | Reports passed up |
| Resolved reports | Reports dealt with |
| **Actionable reports** | **Reports needing you** |
| Pins | Pinned items |
| Access requests | Requests to join a channel |
| Pending access requests | Join requests waiting |
| **Observed activity** | **Activity we recorded** |
| Command results | Commands you've run |

`Posts` was already plain and is unchanged.

### 2.3 Group headings

| Before | After |
|---|---|
| Recipe countables | What's in this Verse |
| Platform gauges | People and activity |
| Moderation status | Reports |
| Observed request activity | Activity we recorded |
| Current Verse state | How your Verse is doing right now |
| Quick actions | Things you can do |
| History | Over time |
| History window | Show |
| All retained | Everything we've kept |

### 2.4 Axes, units and captions

| Before | After |
|---|---|
| **Requests per UTC hour** | **Actions per hour, counted in UTC** |
| **Unique actors per UTC hour; not a window total** | **People active in each hour, counted in UTC. Each hour is separate — these don't add up.** |
| Hourly requests; actors are shown in history without window-summing. | Counted by the hour. Each hour is its own number — they don't add up to a total. |
| Recorded gauge snapshot | What it was at each check |
| Detailed retained series are available in Insights. | The full history is under Insights. |
| By channel | Broken down by channel |
| Verse analytics | Numbers for this Verse |

**UTC is kept.** The buckets genuinely are UTC hours; relabelling them as local
time would be a quiet lie about which hour a number belongs to. The brief asked
for the reader's own timezone "if that is available" — it is not, at the grain
the data is stored in. Every *instant* elsewhere (window bounds, check times,
history points) already renders in local time via `toLocaleString`, and now does
so in Diagnostics too, where it used to be raw ISO.

### 2.5 Health and Diagnostics

| Before | After |
|---|---|
| Telemetry coverage | **Were we watching?** |
| Scheduled checks | **Automatic check-ins** |
| Rules | **Things we watch for** |
| Nothing stands | **Nothing looks wrong** |
| `{n} standing` | `{n} needs a look` |
| What is wrong now | Right now |
| Facts only · no score, no grade | Plain facts. We don't turn these into a score. |
| What has been wrong | Recently |
| Typed command outcomes | Commands you've run |
| Canonical command.results UTC-hour rows | Grouped by the hour |
| Most recent 12 stored UTC-hour rows per signal in {window} | The last 12 hours we recorded for each, within {window} |
| Most likely false positive: | This can be a false alarm when: |
| Last successful write | Last thing saved successfully |
| Failed writes observed | Saves that failed |
| Degraded reads observed | Things that loaded badly |
| Dependencies last observed unavailable | Parts that weren't answering |
| Slowest observed read hour (95th percentile) | Slowest hour for loading |
| Failed observations | Saves that failed |
| Degraded observations | Loads that went badly |
| 95th percentile duration | how long the slowest 5% took |
| Observed issues | Problems we recorded |
| `p95 {n} ms` | `slowest 5% took {n} ms` |
| `median {n} ms` | `typical {n} ms` |
| `{n} observed in that hour` | `from {n} timed in that hour` |
| · not combinable across hours | · can't be added up across hours |
| no duration observed | nothing timed this hour |
| p95 unavailable | timing unavailable |
| Window fully covered | We were watching for this whole period |
| Window has {n} unrecorded checks — this is a floor, not a total | We missed {n} checks in this period, so this is at least this many — possibly more |
| Window coverage unknown — an absence here may be unobserved rather than quiet | We can't confirm we were watching the whole period, so a quiet stretch here might just be an unwatched one |
| Last scheduled check is older than its declared maximum age — not current | The last automatic check is too old to count as current |
| Not checked on a schedule — write health is traffic-only | Not checked automatically. We only learn about saving when someone actually saves something. |
| No scheduled check is declared for this signal | Nothing checks this automatically. |
| No scheduled check has ever run for this signal | No automatic check has ever run for this. |
| The scheduled-check store could not be read | We couldn't read the automatic check results. |
| Platform-scoped · unattested | We can't confirm |
| Platform-scoped · every 5 min | Runs every 5 minutes, for the whole platform |
| `of {n} scheduled checks` | `of {n} expected check-ins` |
| `{n} not recorded` | `{n} missed` |
| `{n} instances observed` | `{n} servers reporting in` |
| A dependency was last observed unavailable | Something this Verse relies on wasn't answering |
| Write failures are elevated for this Verse | More saves are failing than usual |
| Read degradation is elevated for this Verse | More things are loading badly than usual |
| A scheduled check of a dependency is failing | An automatic check is failing |
| Health diagnostics unavailable | We couldn't load this |
| The server did not return the canonical health projection. | The health information didn't come back. Try again in a moment. |
| Server-observed health facts for this Verse. Quiet time is not treated as healthy coverage without a platform heartbeat. | How this Verse has been running, measured on our side. A quiet stretch only counts as healthy if we can confirm we were watching. |

### 2.6 Recipe health-signal names — all 21

| Before | After |
|---|---|
| Message writes | Sending messages |
| Channel reads | Loading channels |
| **Realtime dependencies** | **What live chat needs** |
| **Publication writes** | **Publishing work** |
| Archive reads | Loading the archive |
| **Reference dependencies** | **What references need** |
| Gallery reads | Loading the gallery |
| Media writes / Media dependencies | Saving media / What media needs |
| Entry writes / Source reads / Source dependencies | Saving entries / Loading sources / What sources need |
| Prompt writes / Presence reads / Room dependencies | Saving prompts / Seeing who is around / What the room needs |
| Cadence writes / Response reads / Schedule dependencies | Saving schedules / Loading replies / What the schedule needs |
| Feed reads | Loading the feed |

Safe to change without a recompile: `getRecipeTelemetryVocabulary` reads the
catalog live, and `computeCompiledRecipeHash` covers only
`key/variant/mode/starter/starterStructure`, so no drift is triggered. Verified.

### 2.7 Sections

| Before | After |
|---|---|
| **Directory rows (not telemetry): 2** | **2 people** |
| Recipe-neutral member account. Profile fields and joined date are membership records, not telemetry. | What this person set up for themselves in this Verse. |
| Moderation and owner-note audit records; this is not telemetry or a complete activity log. | Moderation actions and owner notes for this person. Not a full record of everything they've done. |
| No member records are loaded. | No one to show yet. |
| No moderation or owner-note history for this member. | Nothing has happened with this person yet. |
| Private operational note for the audit history | A private note for you and your moderators |
| Setup tasks | Getting set up |
| **Configuration state, not telemetry. "Not done" is never inferred from an analytics read.** | **We only tick these off when you actually do them.** |
| Not done | To do |
| **Loaded placement records; these are not telemetry totals.** | **Where things are pinned in this Verse.** |
| No pin records are loaded for the current context. | Nothing is pinned here yet. |
| This recipe declares no operational controls. | This kind of Verse doesn't add any extra controls here. |
| No setup tasks are declared for this Verse. | No set-up steps for this kind of Verse. |
| Open this control in its owning surface. | Opens where this lives. |
| No invite control is declared for this actor. Active-invite listing is not available from the current contract. | You can't invite people to this Verse, and we can't show you who has been invited. |
| Resources are shared Verse materials: links, reusable text notes, and files (private signed-access or public). | Things you've shared in this Verse — links, notes and files. |
| Read-only resource library. | You can look at these, but only the owner can change them. |
| Select a resource to inspect metadata, visibility, associations, and manager actions. | Pick something to see its details and what you can do with it. |
| Associations / No associations yet. | Where it's used / This isn't placed anywhere in the Verse yet. |
| Private · signed access | Private — only people here can open it |
| Attached services / Available to attach | Add-ons / Available to switch on |
| No result has been produced yet. | This hasn't reported anything yet. |
| You cannot view Verse analytics. | The owner hasn't given you access to this Verse's numbers. |
| Owner and control activity | What you and your moderators have done |
| No audited owner or control actions yet. | Nothing yet. Actions you take in this panel are recorded here. |

### 2.8 Identifiers removed from the layout

| Where | Before | After |
|---|---|---|
| Every health card, ×5 per screen | `entity.messages.count · failed · verse/all hour rows · retained history (up to 400 days) · 2026-08-21T19:23:15.168Z → 2026-08-22T19:23:15.168Z · 12 stored rows · latest health.channel-reads@2026-…` | `Based on 12 recorded checks covering 8/21/2026, 1:44 PM to 8/22/2026, 1:44 PM.` |
| Coverage footer | `platform_heartbeat · platform scope · every 5 min · 2026-08-21T19:23:15.168Z → …` | `A server checks in every 5 minutes. Covering 8/21/2026, 1:48 PM to 8/22/2026, 1:48 PM.` |
| Probes footer | `platform_probe · platform scope · platform_probe_observations` | *removed* — it was three identifiers and no information; what it meant is now in the heading |
| Probe targets | `database.primary: available · storage.attachments: available` | `Primary database: available · Private attachment storage: available` |
| Probe state | `write probe not authorized` | `Not checked automatically` |
| Withheld rules | `Withheld: write failure rate elevated (coverage unattested, platform heartbeat started after window) · read degradation rate elevated (insufficient history, 0/35 covered days)` | `Not checked yet: write failure rate elevated, read degradation rate elevated. They need more of this Verse's own history first.` |
| Claim evidence | `retained history (up to 400 days) · 2026-… → 2026-… · health.channel-reads` | `Measured over everything we've kept (up to 400 days).` |
| Claim evidence labels | `Declared dependencies whose shared substrate did not answer its scheduled check` · `Shared substrates that did not answer` | `Things this Verse depends on that did not answer their automatic check` · `Shared parts that did not answer` |
| Claim evidence labels | `The declared maximum age an observation may have before this rule is withdrawn` | `How old a check can be before we stop trusting it for this` |
| Resources caption | `Library rows, file sizes, placements, and dates are resource records, not telemetry totals.` | `Sizes, dates and placements come from the files themselves.` |
| Freshness | `checked 13s ago · declared maximum 900s` | `Checked 13 seconds ago` |
| History series head | `read · Degraded observations · 95th percentile duration` | `Loads that went badly · how long the slowest 5% took` |

**Measured on a brand-new Verse after the pass, in the live DOM across all ten
sections: zero occurrences** of `platform_heartbeat`,
`platform_probe_observations`, `database.primary`, `storage.attachments`,
`write probe not authorized`, `not telemetry`, `UTC-hour rows`, any `a.b.c`
metric key, any raw ISO timestamp, and the bare word `Unavailable`.

Two phrases still appeared in that capture and both are explained by it having
been taken against the **production** backend, which runs the old build:
`declared maximum` ×2 and `substrate` ×3. `declared maximum` is now absent from
the source entirely. `substrate` survives in exactly **three** source strings,
all of them pinned claim prose that must not be paraphrased (§3) — the two claim
sentences and the false-alarm note attached to one of them. The two *unpinned*
evidence labels that used the word were renamed.

---

## 3. What was deliberately NOT reworded

Four claim sentences are pinned by contract tests and are the honesty layer the
whole program is built on. They are **placed** differently now — the verdict line
sits above them, the identifiers around them are gone — but not one word changed:

| Claim | Pinned by |
|---|---|
| "Each covered slot means at least one backend instance was alive and recorded it. It is not a claim that every running instance was alive." | `healthExtension.contract.mjs:374,375` |
| "A scheduled check confirms that the shared substrate this signal depends on answered. It is not a claim that this Verse's own content, path or permissions were exercised." | `healthProbes.contract.mjs:234,536` |
| "As of the most recent scheduled check, at least one shared substrate…" | `healthProbes.contract.mjs:549` + a check that it never says "is down" |
| "This signal is not probed. Write health remains traffic-only: a write probe would have to write something into a real Verse that a real member could see…" | `healthProbes.contract.mjs:736` |

The six `CLAIM_STATUS_TEXT` sentences are also unchanged: one of them is pinned
(`/none stands/i`), and paraphrasing the other five while leaving that one would
have produced an inconsistent voice across a set that must read as one.

**This is the honesty boundary working as designed.** The tests refused the
rewrite, which is exactly what they exist for. The nine health sentences that are
*not* pinned were rewritten (§2.5), which is where the plain-language budget went
instead.

---

## 4. The bug the tone work found

Tone is chosen from `reason`. An unmapped reason falls through to the failure
treatment — so an incomplete map produces the precise defect this pass exists to
remove.

The first version of the map covered `valueState.js` and missed the heartbeat and
probe planes, which have their own reason vocabularies and reach the same
renderer. A brand-new Verse then rendered **"Couldn't read"** over its coverage
number, when the truth was `platform_heartbeat_started_after_window` — the
heartbeat being younger than the window. That is the heartbeat's own youth shown
as an outage, which is the exact thing that reason token was invented to prevent.

**Nine reasons were unmapped**, found in two rounds: `probe_never_ran`,
`probe_observation_stale`, `probe_read_failed`, `platform_heartbeat_never_reported`,
`platform_heartbeat_started_after_window`, `platform_heartbeat_read_failed`,
`window_shorter_than_cadence`, `coverage_window_unresolved`,
`coverage_window_exceeds_read_limit`. The last three were found by the guard, not
by looking.

**The guard**, in `commandPanelPhase4.contract.mjs`: every reason constant that
`VALUE_REASON`, `COVERAGE_REASON` and `PROBE_FRESHNESS_REASON` define must appear
in both the tone map and the plain-language map, and the tone vocabulary must
stay exactly four. It asserts the relation, not a list, so a reason added later
fails the build instead of quietly rendering as a failure.

---

## 5. Two other defects, one of them mine

**5.1 — O1, fixed.** The corrective pass diagnosed it and left it for round 1. It
had to be done here: with it standing, a Channel Hub Verse renders 16 hard read
failures and the exit test cannot pass on the platform's most-used recipe.

`withSlices(metric, counts, presentKeys)` documented `presentKeys` as coordinate
values; both call sites pass `{ id, name }` objects. `String()` collapsed every
one to `"[object object]"`, violating the live CHECK
`coordinate_key ~ '^[a-z0-9][a-z0-9_.:-]{0,79}$'`. One bad row failed the whole
rollup batch, so nothing persisted for the Verse — including the fifteen metrics
that had no slices. The same line never set `slice.label`, so Phase 5c's
coordinate labels have shipped empty since 5c.

Both halves are fixed. Verified pure (8 valid keys, 7 labels, 0 CHECK violations)
and then live: **Channel Hub Verse Home went from 16 red `Unavailable` cards to
seven real numbers**, and Analytics now renders the per-channel breakdown with
channel *names* for the first time.

*Correction to the corrective report:* it said the `read_failed` reason should
have been `not_computed`. That was wrong — the code is right. `read_failed` is
only used when `refresh.persisted === false`, which was true, because the write
genuinely was failing. `not_computed` is used when nothing was stored and no
write was attempted. The distinction was already correct.

**5.2 — a defect the O1 fix surfaced, and I caused the exposure.** With slices
persisting for the first time, Verse Home rendered the Verse-wide "Messages 6"
beside **seven more cards also labelled "Messages"**, one per channel. Analytics
had always filtered `sliced !== true`; Insights and Verse Home never did, and it
was invisible for as long as no slice existed. Fixed: `currentRows` and
`historyRows` now exclude slices, and the breakdown stays in Analytics where it
has its own block.

**5.3 — the telemetry writers now have an env gate.** `node server.js` armed the
production heartbeat and probe writers unconditionally, so any developer's laptop
wrote into the production health plane as `local.<pid>` and the coverage
attestation counted it. This session needed a local backend and would have made
it four occurrences. `DISABLE_PLATFORM_TELEMETRY_WRITERS=1` gates both writers,
opt-out so production is unaffected, and gates the writers only — Diagnostics
still renders locally and correctly reports that nothing is checking in.

---

## 6. Relevance — what was removed, and what was kept

**Removed:** only provenance identifiers (§2.8) — metric keys, field names,
coordinate kind/key pairs, bucket kinds, store table names, raw ISO bounds. None
of it is actionable and all of it is the "arrays and objects and key uuids" the
correction named. The *informative* part of provenance — how many records, over
what period — is kept, in words, in the layout, not in a toggle.

**Kept, though a case could be made for removing:**

- **`Rooms open` on a Reader/Showcase Verse.** It reads `1` and means nothing
  there. Suppressing a platform gauge per recipe needs a contract declaration,
  and no live Verse would pick one up until the manifests are recompiled
  (corrective report F2). Left in, and reported.
- **`Posts` and `Likes on posts` on recipes with no post surface.** Same shape,
  same reason.
- **All 16 metrics on Insights and Analytics.** Both still show the same set —
  the duplication is real and worth resolving, but resolving it means deciding
  which section owns which question, and that is a product decision, not a
  naming one.

**Nothing was collapsed, summarised or hidden.** The verdict line was *added
above* the detail in Diagnostics; every card, row and number that rendered before
still renders.

---

## 7. Verification

### 7.1 The four states, measured from the DOM

`data-value-tone` census, counted in the live browser:

| Verse | Before | After |
|---|---|---|
| Brand-new Reader (`ggg`), all ten sections | every non-ok value `unavailable`, pink | **pending 17, ok 10, failed 0** |
| Populated Channel Hub (`chatc`), local backend | 16 × `Unavailable` in pink | **ok 14** on Verse Home, **ok 44** on Analytics |
| Populated Channel Hub, **production** backend (O1 still live there) | — | **failed 14** — genuine, and it still looks like a problem, correctly |

### 7.2 The states as they read

- **No data yet** — "Nothing yet · Nothing recorded yet. This fills in once your
  Verse has some activity." Neutral. 15 occurrences on a new Verse.
- **Nothing unusual** — the Diagnostics verdict: "Nothing to report yet · We
  haven't been able to run these checks yet. That's normal for a new Verse." on a
  new Verse; "Nothing looks wrong · We checked everything we watch for." once the
  rules can speak.
- **Couldn't read it** — "Couldn't read · We couldn't read this just now. It
  usually clears on its own — try Refresh." Pink, dimmed, and the only state that
  looks like a problem.
- **Not applicable here** — **cannot be screenshotted, and that is a finding.**
  Every stored rollup in production is `value_state = 'ok'`; there is no live
  producer of `not_applicable` in the telemetry plane, and Verse Home/Insights
  hide it by design (`hideNotApplicable = true`, a Phase 4 decision). The
  rendering path exists and is now correct — tone `not_here`, word "Not here",
  neutral colour, sentence "This kind of Verse doesn't have that." — and is
  covered by the §4 guard. Reported rather than manufactured.

### 7.2a Production telemetry: no new pollution

The writer gate (§5.3) held. `platform_heartbeats` and
`platform_probe_observations` carry the same two pre-existing `local.*` writers
as before this session began — `local.424043` (5 / 20) and `local.435419`
(3 / 10) — and nothing from this session's local backend. Those two remain
someone else's rows to remove.

### 7.3 Suites

| | |
|---|---|
| `test:command-panel-phase2` | **green** — isolation 14 files, contract 15/15, freeze 9121/9121 |
| `test:command-panel-phase3` | **green** — 17 tests, 0 fail |
| `test:command-panel-phase4` | **green — 16/16** (was 15/15; +1 new guard), resources 130/130 |
| `test:command-panel-phase6` | **green** — 37/37, authority 51/51 |
| `test:command-panel-phase7` | **green** — 8 tests, 0 fail |
| `test:command-panel-phase71` | **green** — 39/39 |
| `test:command-panel-phase72` | **green** — 44/44 |
| `test:command-panel-phase8` | **green** — 407/407 |
| `test:confirmation-boundary` | **green** — 27/27 |
| `commandPanelExecution.contract.mjs` | **137/149 — unchanged**, measured before and after by stash. Pre-existing red not previously recorded; the 12 failures are confirmation-boundary and H13/H15 source greps, none touched here. |
| frontend lint | **23 errors — unchanged.** Warnings 85 → 88: three new `react-refresh/only-export-components` on `commandPanelTelemetry.jsx`, a file that already trips that rule for its existing exports. A dev-HMR hint, no behaviour. |
| `vite build` | **clean** |

### 7.4 Two contract assertions re-pointed, both strengthened

Both pinned a *string shown to users* as a proxy for a structural property, which
made the property un-rewordable:

- **`Recipe-neutral member account`** was grepped by `commandPanelOperationsIsolation.mjs`
  and `commandPanelExecution.contract.mjs` to prove the in-panel account is
  recipe-neutral. That caption is now written for a person; the marker moved to
  `data-account-neutrality="recipe-neutral"` — machine-visible, not user-visible,
  and it cannot be reworded away.
- **`state === "not_applicable" ? "n/a" : "Unavailable"`** was pinned literally by
  Phase 4's three-state check. It now asserts the property: `ok` formats, every
  other state substitutes a word, the non-ok tones substitute *different* words,
  the three `data-value-state` values are unchanged, and `data-value-tone` is
  emitted beside them.

### 7.5 How the browser evidence was taken, and its one limit

`supabase-js` from this WSL2 host is intermittently unreachable — measured
alternating `healthy`/`unhealthy` on a 4-second poll, with one login taking
19.5 s. A local backend is therefore unusable for a sweep, and the production
frontend serves the old build.

Evidence was taken against a **locally built frontend served behind a small
same-origin proxy**, pointed at either the production API or the local backend.
Same origin means cookies and CSRF behave exactly as on `rorasocial.com`.

**The limit, stated because it changes what a screenshot proves:** captures via
the production upstream show the *new frontend* against the *old backend*, so
backend-sourced labels still read `Telemetry coverage`, `ACTIVE MEMBERS`,
`PUBLICATION WRITES`. The captures via the local backend show both halves. Both
sets are in the evidence directory and named accordingly.

**Evidence:** `docs/reports/naming-tone-evidence/` — after-shots per section for
a brand-new Verse and a populated one, the section text as JSON, and the
`data-value-tone` census per Verse.

---

## 8. Files changed

**Frontend (8)** — `commandPanelTelemetry.jsx` (the four tones),
`commandPanelDiagnostics.jsx` (verdict line, provenance, identifiers, labels),
`commandPanelInsightsSection.jsx` (headings, slice filter),
`commandPanelTelemetrySections.jsx`, `commandPanelMembersSection.jsx`,
`commandPanelOperationalSections.jsx`, `commandPanelResourcesSection.jsx`,
`commandPanelServices.jsx`, plus `verse-channel-hub.css` (tone treatment,
verdict).

**Backend (6)** — `operationalMetricSources.js` (O1 + labels),
`operationalTelemetryService.js` (labels),
`operationalHealthDiagnostics.js` (labels),
`operationalHealthClaims.js` (claim labels only, texts untouched),
`platformHeartbeatContract.js` and `platformProbeContract.js` (unpinned prose),
`diversityCatalog.cjs` (21 health-signal labels), `server.js` (writer gate).

**Tests (3)** — `commandPanelPhase4.contract.mjs` (+1 guard, 1 re-pointed),
`commandPanelOperationsIsolation.mjs`, `commandPanelExecution.contract.mjs`
(neutrality marker).

---

## 9. What the next pass needs

1. **Deploy.** None of this is live. The O8 wall fix from the corrective pass is
   still undeployed too, and until `rora-frontend` ships, every Channel Hub
   member still sees no channels.
2. **`not_applicable` has no live producer** (§7.2). Either a recipe should
   declare which platform gauges do not apply to it — which also fixes `Rooms
   open` on a Reader — or the state should be acknowledged as unreachable.
3. **Insights and Analytics still show the same sixteen gauges** (§6). A product
   decision, not a naming one.
4. **The corrective pass's round 1 is still open**: the manifest recompile (F2),
   which is what turns on Recipe Controls and all 20 declared controls, and O4.
