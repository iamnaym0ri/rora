---
doc_key: panel_visual_polish_report
date: 2026-08-23
status: survey_complete_gate_open
brief: docs/parking2.md
grounding: [panel_layout_pass_report, naming_tone_pass_report, command_panel_corrective_report]
---

# Command Panel — visual structure and polish

**This report stops at the gate.** §3.0 of the brief requires the inspection to
come back before a single edit. **No product code, CSS, or copy has been
changed.** The only files added are three read-only measurement instruments
(§A0) and this report.

Section **A** is the inspection. Section **B** is the scale drafted against it,
per the brief's instruction that the stop should not idle the executor. **B is a
proposal awaiting your decision**; it has not been applied.

---

## A0 — What was inspected, and with what

**The deployed application**, not the source and not the prior reports.

| | |
|---|---|
| Frontend | `https://rorasocial.com`, bundle `index-jV4OTJgk.js` / `index-uTCRhnRu.css` |
| Backend | `api.rorasocial.com`, `deployedSha: 9583c0e6e8926bbea1d1d4ed1a61d7fcb4dbd5cc` |
| Local `HEAD` | `9583c0e6` — identical, and `origin/main` is in sync |

### Correction to the standing record

Two memory notes and the layout-pass report say the naming/tone pass and the
layout pass are **not deployed**. **They are deployed.** The live bundle
contains `data-value-tone`, `Verse settings`, `Leave this Verse`,
`Your resources`, `panelSection` and `recipe-neutral`. Commit `9583c0e6`
shipped both. Everything below therefore measures the *current* product, with
every prior pass's work already in it.

### The instruments

Three new scripts, all read-only, none touching product code:

| Script | Purpose |
|---|---|
| `backend-logic/scripts/auditPanelVisualPolish.mjs` | The survey. READ ONLY DB transaction to pick live samples, then measures every rendered type size, every container edge, every interactive element's real states, every empty state, every scroller, and column/label-value geometry. |
| `backend-logic/scripts/verifyPanelHoverProbe.mjs` | Ground truth. Moves a **real pointer** onto every interactive element and diffs computed style, to prove the survey's method. |
| `backend-logic/scripts/checkPanelCssom.mjs` | Proves the stylesheet is actually readable from the page. |

The existing `auditPanelLayoutPass.mjs` was not sufficient: it records only text
below 12 px and horizontal overflow, which cannot answer any of §3.0's six
questions.

### The instrument was wrong twice, and both are worth recording

Repository memory says *every* probe in this codebase has at some point reported
a confident wrong answer. This one did too, and it was caught only because the
pointer ground-truth check was run before the survey, not after.

1. **The CSSOM walk aborted on rule 0.** The deployed bundle begins with a
   cross-origin `@import` of Google Fonts. Iterating `sheet.cssRules` reaches
   that `CSSImportRule`, touching its `.cssRules` throws `SecurityError`, and a
   single `try/catch` around the whole sheet discarded **all 10,536 rules**. The
   survey then reported "no hover state, no focus state" for every element on
   every screen — a total fabrication that looked exactly like a dramatic
   finding.
2. **An empty `CSSRuleList` is truthy.** After fixing (1), the walk still found
   nothing: in current Chromium an ordinary `CSSStyleRule` exposes `.cssRules`
   as an *empty* list, so `if (nested) { walk(nested); continue; }` skipped
   every style rule in the sheet.
3. **Stripping a pseudo-class can produce an invalid selector.** To ask "does a
   hover rule target this element", the probe removes `:hover` and matches the
   remainder. For `.v-command-panel-control-command:hover:not(:disabled)` that
   leaves `:not()` — a syntax error, so `matches()` throws and the element is
   reported as having *no* hover rule. This one survived the first full sweep
   and was caught only by cross-checking the output against a hover rule I had
   already read in the stylesheet. It had inflated the "no hover" count by at
   least 30 elements.

All three are fixed. Every record now carries a `stateIndexHealth.trustworthy`
flag, and the summariser refuses to report hover/focus numbers from a section
whose index was empty. **The corrected instrument reproduces the live pointer
result exactly** — see A3.1.

The lesson is the one already in this program's record: a probe here reports a
confident wrong answer by default. Every number in §A3 was re-measured after
fix (3); the boundary, type, scroll and grid numbers are unaffected by it.

### Coverage

Sections × recipes × tiers on the deployed application, desktop 1440×900.
**81 sections captured across 13 live Verses**, with 4,154 rendered text nodes
and 3,522 container blocks measured.

| Recipe | Owner | Member | Visitor |
|---|---:|---:|---|
| channel_hub | 10 | 3 | no panel |
| reader | 10 | 3 | no panel |
| showcase_wall | 8 | 3 | no panel |
| hearth | 10 | – | – |
| open_hours | 10 | – | – |
| collection_atlas | 7 | – | – |
| discovery_loop | 7 | – | – |

Per-tier reachability matches the layout pass's finding: an authenticated
outsider is stopped at the route boundary, so the visitor tier mounts no
launcher and cannot be surveyed. That is reported, not filled with a mock.
Member relationships exist for only three of the seven recipes.

---

## A1 — Type: the panel has effectively one size

**The single most important measurement in this survey.**

Of the **4,154** rendered text nodes across every section, recipe and tier
captured, **80% render at exactly 12 px.** Twelve distinct sizes exist in
total, and nine of them account for under 2% of text each.

| px | text nodes | share |
|---:|---:|---:|
| 12 | 3,336 | **80%** |
| 19.84 | 268 | 6% |
| 16 | 257 | 6% |
| 13.12 | 134 | 3% |
| 13 | 55 | 1% |
| 13.76 | 36 | 1% |
| 14.4 | 22 | 1% |
| 12.8 / 10 / 15.68 / 14.56 / 14 | 46 | <1% each |

The panel is not visually flat because it uses too many sizes. It is flat
because it has collapsed to **one**.

### How it got there

This is a direct, traceable consequence of the previous pass, and it was a
reasonable fix that overshot:

1. The panel defines **eight design tokens, all colour and line** — `--cmd-bg`,
   `--cmd-panel`, `--cmd-panel-strong`, `--cmd-line`, `--cmd-line-strong`,
   `--cmd-text`, `--cmd-muted`, `--cmd-dim`. **There is no type-size token and
   no spacing token.** Every size in the panel is an ad-hoc literal.
2. Left to themselves those literals sprawled: the panel's **487 style rules
   carry 109 `font-size` declarations using 30 distinct values**, mixing `rem`
   and `px`. The eight most common are all `rem` — `0.82`, `0.72`, `0.66`,
   `0.78`, `0.68`, `0.8125`, `0.64`, `0.8` — which is why the root-size drift
   in §B0 matters so much.
3. The layout pass found thousands of sub-12 px text nodes and corrected them
   with a flat `font-size: 12px` rule spanning **117 selectors**
   (`verse-channel-hub.css:6158` and `:6199`).
4. That rule's own comment says it keeps the floor *"without flattening titles
   or primary values."* **It does flatten titles.** The selector list includes
   `.v-command-panel-group-label` and `.v-command-panel-section-headline` —
   which are titles — plus the catch-all
   `.v-command-panel-section-content small, label, summary, time`.

### The inversion is a contrast inversion, not a size one

`.v-command-panel-group-label` — a **group title** — resolves to 12 px and keeps
`color: var(--cmd-dim)` from its base rule. The body text it titles is also
12 px, at `var(--cmd-muted)`.

Measured against the panel's `#000` background:

| Token | Rendered | Contrast | Used for |
|---|---|---:|---|
| `--cmd-dim` | `rgb(97,97,97)` | **3.39:1** | **titles**, captions, timestamps |
| `--cmd-muted` | `rgb(148,148,148)` | 6.91:1 | body copy |
| `--cmd-text` | `rgb(240,240,240)` | 18.38:1 | values, emphasis |

**A group title has roughly half the contrast of the text it owns, at identical
size and weight.** That is precisely §1.2, and it is why `REPORT THIS CHANNEL`
reads as less important than the sentence beneath it. It is also below the
4.5:1 needed for body text, while being the *labelling* element.

Every inversion the survey found is of this shape — same size, same weight,
lower contrast. The hierarchy is not merely absent; it is pointing the wrong
way, by exactly one colour token.

---

## A2 — Boundaries: the edges exist and are below the visible threshold

§1.1 says nothing has boundaries. The more precise finding is that **most
boundaries are drawn, and drawn at a contrast a viewer cannot resolve.**

`--cmd-line`, the standard border, is `rgba(255,255,255,0.08)`. Over the panel's
black that is `rgb(20,20,20)` — a contrast ratio of **1.14:1**. `--cmd-line-strong`
is **1.44:1**. WCAG 1.4.11 requires **3:1** for a non-text UI boundary to be
perceivable.

| Alpha | Contrast | |
|---:|---:|---|
| 0.055 (`--cmd-panel-strong`) | 1.09:1 | current card fill |
| 0.08 (`--cmd-line`) | 1.14:1 | current standard border |
| 0.16 (`--cmd-line-strong`) | 1.44:1 | current emphasis border |
| 0.26 | 2.10:1 | first clearly visible step |
| 0.35 | **3.01:1** | meets the UI-boundary minimum |

So `.v-command-panel-control-group` genuinely has `border: 1px solid` and
`padding: 12px` — the structure was built. It is invisible. **This is the
central fact of the pass:** the fix is largely a token change, not eleven
sections of new markup.

On top of that, real gaps remain, measured across the captured sections:

- **730 of 3,522** container blocks (21%) hold two or more children with no
  border, no fill and a gap under 8 px;
- **872** adjacent sibling pairs render with no gap *and* no edge between them;
- **124** containers place their content within 6 px of their own edge.

### A2.1 — The Sheet Elimination markup was never given a stylesheet

**This is the clearest single cause in the survey, and it explains §1.1 and
§1.3 together.**

`commandPanelControlSurface.jsx` is the renderer the Sheet Elimination pass
built to move 20 controls out of modal sheets and into the panel body. It emits
ten class names. **Every one of them has zero CSS rules:**

| Class | CSS rules |
|---|---:|
| `.v-command-panel-control-surface` | **0** |
| `.v-command-panel-control-surface-foot` | **0** |
| `.v-command-panel-control-rows` | **0** |
| `.v-command-panel-control-row` | **0** |
| `.v-command-panel-control-row-body` | **0** |
| `.v-command-panel-control-row-fact` | **0** |
| `.v-command-panel-control-row-actions` | **0** |
| `.v-command-panel-control-row-action` | **0** |
| `.v-command-panel-control-submit` | **0** |
| `.v-command-panel-control-shown` | **0** |

The *older* control vocabulary is styled normally — `.v-command-panel-control-group`
has a border, 12 px padding and a background; `.v-command-panel-control-command`
has 8 rules including a `:hover`. The new surface got none.

Measured consequence, live in Channel Hub Moderation: each report form
(`div[data-role="control-surface"]`) renders with **five children, zero padding
on all four sides, no gap, no border and no background.** Two of them stacked
produce exactly the defect the brief describes — and the survey recorded the
adjacent pairs at a **0 px** gap:

```
gap=0px  "Reason  Spam Harassment Hate…"   ||   "Details (optional)"
gap=0px  "#start-here read members · write owner" || "#announcements read members…"
```

`Send report` carries `.v-command-panel-control-submit`, which has no panel rule
at all, so it inherits generic styling rather than a panel button's. That is why
it reads as a caption: **it was never styled as a button.**

This reframes the pass. A large share of §1.1 and §1.3 is not "restyle eleven
sections" — it is **one missing stylesheet for one component**, which the
worked example in §B6 delivers directly.

---

## A3 — Interactive elements: hover is genuinely absent

Resolved against the real stylesheet (608 `:hover`, 80 `:focus`, 166
`:focus-visible`, 76 `:active` selectors indexed) and spot-verified with a live
pointer.

- **67% of enabled interactive elements have no hover treatment at all.**
- **45% have no focus treatment of any kind.**
- **85** elements render with no border, no fill and no underline — they look
  like text.

The 608 hover rules that do exist serve the rail, the launcher and a few list
rows. The surfaces built by the recent passes — forms, submits, selects, inputs,
disclosures — received none.

| Class / tag | No hover | Sections |
|---|---:|---|
| `<summary>` | 71 | diagnostics |
| `<select>` | 29 | insights, resources, recipe, analytics, moderation |
| `<input>` | 15 | resources, recipe, members |
| `.v-command-panel-control-command` | 11 | setup, recipe |
| `.v-command-panel-health-series-head` | 9 | diagnostics |
| `.v-command-panel-control-submit` | 6 | recipe, members, moderation |
| `<button>` (unclassed) | 5 | analytics, moderation, setup |
| `.v-command-panel-members-search` | 4 | members |
| `<textarea>` | 3 | members, moderation |
| `.v-command-panel-control-row-action` | 2 | recipe |

`.v-command-panel-control-submit` — the class on **Send report**, the brief's
own example — has **no CSS rule of any kind** in the stylesheet.

### A5 — the ground-truth check

A real pointer was moved onto all eight interactive elements in Channel Hub
Moderation, then each was focused, with computed styles diffed at every step:

| | Survey | Live pointer |
|---|---|---|
| No hover change | 8 of 8 | **8 of 8** |
| Visible `:focus` change (pointer) | 5 | **5** (selects and textareas: border → 42% white) |
| Keyboard-only `:focus-visible` | 3 | **3** (the buttons; programmatic focus correctly does not trigger it) |

The methods agree exactly. Note the nuance the first run got wrong: the buttons
**do** have a focus outline, but only for keyboard users. For a pointer user
they are inert in every state.

---

## A4 — Empty states

**161 instances, 15 distinct wordings.** The problem is not only length, it is
that there is no shared treatment: most are not in a container at all, and most
carry no tone attribute, so the four-tone system built by the naming/tone pass
does not reach them.

| Words | Tone | Border | Wording |
|---:|---|---|---|
| 20 | – | none | "This recipe has no channels, so there is nothing to slice by channel. That is not a count of zero." |
| 14 | pending | none | "Nothing has been recorded for this yet, so there's nothing to judge it by." |
| 11 | – | none | "Invitations cannot be managed here, and the invite list is unavailable." |
| 11 | – | none | "Nothing yet. Actions you take in this panel are recorded here." |
| 8 | – | 1px dashed | "No platform service is attached to this Verse." |
| 5 | – | 1px dashed | "Nothing is pinned here yet." |
| 4 | pending | 1px solid | "Nothing to report yet" |
| 4 | – | none | "No access requests yet." / "No audit events yet." |
| 3 | ok | none | "No activity yet" |
| 3 | – | none | "Nothing here yet." |
| 2 | pending | none | "Nothing yet" |
| 2 | – | none | "current unavailable" |
| 1 | – | none | "unavailable" |

Two observations that matter more than the word counts:

- **The short end is as wrong as the long end.** `unavailable` and
  `current unavailable` are bare tokens with no tone attribute and no
  container. §1.4 asks for fewer words; these need *more* structure, not fewer
  words, or they read as breakage — the exact defect the naming/tone pass
  fixed elsewhere.
- **The 20-word one is load-bearing.** *"That is not a count of zero"* is the
  day-grain coverage attestation from Phase 5d: absent ≠ zero. Shortening it to
  *"Not applicable"* plus a dash would state something the data does not
  support. Flagged in §G as protected.

---

## A5 — Scrolling: three separate causes

Measured on the live panel.

1. **The body scroller does not contain its scroll — in every section, on
   every recipe, at every tier.** `.v-command-panel-content` is the real
   scroller (`overflow-y: auto`) and its computed `overscroll-behavior` is
   **`auto`** in **71 of 71** captured sections. In Channel Hub Insights it
   holds **3,087 px of content in a 683 px window** — 4.5 screens. On reaching
   either end the scroll **chains to the Verse page behind the full-screen
   overlay**, which then moves under it. This is the "judder, jump, momentum
   that fights the pointer" of §1.7, and it is universal rather than
   occasional.

2. **The only `overscroll-behavior: contain` in the entire stylesheet is
   scoped to phone *and* one region policy.** Both declarations sit under
   `.rora-verse-runtime.is-phone .verse-surface[data-region-policy="four_region_chat"]`.
   Desktop gets nothing, and phone Reader/Showcase get nothing either.

3. **Nested scrollers inside the body.** `.v-command-panel-history-points` sets
   `overflow-x: auto` with no containment, and two of them sit inside the
   vertical scroller in Insights; `.v-command-panel-health-points` does the same
   in Diagnostics and is genuinely overflowing (330 px window, 720 px content). A trackpad gesture with any horizontal
   component over a sparkline is captured by the inner scroller; a vertical one
   at its limit chains outward. On phone the same region-policy rule adds
   `overflow-y: auto` to `.v-command-panel-body` while `.v-command-panel-content`
   already scrolls — **two nested vertical scrollers.**

---

## A6 — The Insights grid (§1.5): the brief's hypothesis is wrong

The brief says *"This looks like a column-flow layout wrapping mid-item… it is a
grid whose items are being split."*

**Measured, on the live Insights section:**

- CSS multi-column containers in the entire panel: **0**
- Items split across columns: **0**
- Label/value pairs rendered in different columns: **0**
- Horizontally overflowing elements: **0**

There is no `column-count` or `columns` anywhere in the stylesheet. Nothing is
being split. The card is a `flex-direction: column` container, which cannot
fragment.

What the owner saw is real, and has three measured causes acting together:

**(a) The label is rendered *below* its value.** `MetricCard` in
`commandPanelInsightsSection.jsx:100-101` emits `<TelemetryValue>` first and the
label second. Measured: value at `top: 278` (19.84 px), label at `top: 302`
(12 px) — the label sits **24 px below its own number and 4 px above the card's
bottom edge**. The survey's collision detector independently flagged the pair
`"5"` → `"Channels"` at a 4 px gap.

**(b) The card edge is invisible.** The card has `border: 1px solid var(--cmd-line)`
— the 1.14:1 border from §A2. So the eye gets no cue about where one card stops.

**(c) Every metric group is its own independent `auto-fit` grid, so columns do
not line up between groups.** Measured label x-positions per row:

| Row | Cards | x positions |
|---|---:|---|
| 1 | 3 | 331, 682, 1032 |
| 2 | 5 | 331, 541, 752, 962, 1173 |
| 3 | 5 | 331, 506, 857, 1032, 1208 |
| 4 | 2 | 331, 506 |

Only `x=331` is shared. And within row 3 one card's label drops to `top: 557`
against its neighbours' `top: 538`, because its value is a wrapping timestamp
rather than a number, so the taller card pushes its own label down.

**(d) A value that wraps makes its own card taller and drags its label down.**
Visible directly in
`panel-visual-polish-evidence/survey-desktop/survey-desktop-channel_hub-owner-desktop-insights.png`:
in the *People and activity* group, the card whose value is the text
**"No activity yet"** wraps to two lines, so its label *"LAST TIME SOMETHING
HAPPENED"* wraps to three and sits far below the labels either side of it. Its
five row-mates keep their labels aligned; that one does not.

**Combine (a) through (d):** a dim 12 px label sits at the bottom-left of a card
whose edge is at 1.14:1, up to 19 px out of line with its row-mates, and the
nearest bright number is the one up and to the right in the *next* card.
"*Rooms* at the bottom of one column with its value at the top of the next" is
an exact description of that. It is a pairing failure, not a fragmentation
failure.

**This changes the fix.** `break-inside: avoid` would do nothing. The repair is:
give the card a visible edge, put the label above its value (or align labels to
a shared baseline), and share one column track definition across all metric
groups.

---

### A6.1 — Confirmed on screen, not only in numbers

Two screenshots carry the whole argument and are worth opening before reading
any further:

- `survey-desktop-channel_hub-owner-desktop-moderation.png` — `REPORT` and
  `REPORT THIS CHANNEL` both render dimmer than the sentence they title;
  `Attach` is indistinguishable from body text; and the report form has no
  container of any kind around it.
- `survey-desktop-channel_hub-owner-desktop-insights.png` — the three metric
  groups use three different column pitches, and the wrapping-value card breaks
  its row's label alignment.

---

## A7 — Audit history (§1.6)

Confirmed at source and live. `.v-command-panel-insights-audit` is
`display: flex; flex-direction: column; gap: 6px` with **no `max-height` and no
`overflow`** (`verse-channel-hub.css:4828`). It grows without bound and is a
major contributor to the 3,087 px Insights body. 75 audit text nodes were
rendered in the sampled Verse.

---

## B — The system (proposal; not applied)

Derived from what §A measured, per §3.1.

### B0 — A constraint the survey found first

`html` is **16 px**, but the stylesheet sets it to **15 px between 1024 px and
1399 px**, 17 px at ≥2240 and 18 px at ≥2880. **Every `rem` in the panel
therefore changes size across viewport bands** — this is exactly how the last
pass's `0.75rem` floor turned out to be 11.25 px.

**The scale must be px-valued custom properties defined on `.v-command-panel`**,
so a step means the same thing at every width. This also makes the panel's type
independent of the recipe shell it is mounted in.

### B1 — Type scale

Six steps. The 12 px floor from the previous pass is **preserved as a real
floor** — hierarchy is rebuilt *above* it, never below it.

| Token | px | Weight | Colour | Treatment | Use |
|---|---:|---:|---|---|---|
| `--cmd-fs-section` | 18 | 600 | `--cmd-text` | uppercase, 0.08em | section headline |
| `--cmd-fs-group` | 14 | 600 | `--cmd-text` | uppercase, 0.06em | group title |
| `--cmd-fs-body` | 13 | 400 | `--cmd-muted` | — | explanatory copy |
| `--cmd-fs-label` | 12 | 600 | `--cmd-muted` | 0.04em | control label, above its field |
| `--cmd-fs-caption` | 12 | 400 | `--cmd-dim` | — | provenance, timestamps |
| `--cmd-fs-value` | 20 | 600 | `--cmd-text` | mono | metric value |

The decisive change is not the sizes — it is that **a title stops using
`--cmd-dim`.** Titles move to `--cmd-text`, captions keep `--cmd-dim`. A title
then beats its body on all three axes at once: size, weight and contrast.

### B2 — Spacing scale

Four steps replacing the current ad-hoc 4/6/7/8/10/12/14 px gaps.

| Token | px | Use |
|---|---:|---|
| `--cmd-space-1` | 6 | label → field, inside one control |
| `--cmd-space-2` | 12 | between controls; container inner padding |
| `--cmd-space-3` | 20 | between groups |
| `--cmd-space-4` | 28 | group → section edge |

§1.1 asks for internal *and* external padding: `--cmd-space-2` is the floor for
any container that draws an edge, and no container may sit closer than
`--cmd-space-3` to its neighbour.

### B3 — Borders

The tension to resolve: the brief says *"Not heavier, not brighter — present"*,
but a 1 px line at 0.08 alpha is **1.14:1** and cannot be made present without
more contrast. Two levers exist, and using both keeps the austerity:

| Token | Now | Proposed | Contrast | Rationale |
|---|---|---|---:|---|
| `--cmd-line` | 0.08 | **0.16** | 1.44:1 | interior dividers only — a hairline *within* a container |
| `--cmd-line-strong` | 0.16 | **0.30** | 2.46:1 | the edge of any container that holds a distinct thing |
| `--cmd-panel-strong` | 0.055 | **0.07** | 1.12:1 | card fill; separates by *plane*, not by line |

Raising the container edge to 0.30 makes it clearly visible while staying a thin
grey hairline, not a white outline. **Reaching the formal 3:1 accessibility
minimum needs 0.35** — that is a one-line change and I recommend it, but it is
brighter than the current language and is **your call**; §G records it as an
open decision rather than assuming it.

Nesting rule, so the panel does not become a stack of boxes: **at most two
drawn edges deep.** A section draws no edge (the panel is its edge); a group
draws `--cmd-line-strong`; a control inside a group draws nothing and is
separated by `--cmd-space-2` and, where needed, one `--cmd-line` divider.

### B4 — Interactive states

Every clickable thing gets all five. Rest/hover/focus/active/disabled, defined
once for five archetypes — row, button, text action, input, card — rather than
per section.

| State | Treatment |
|---|---|
| Rest | as B1/B3 |
| Hover | background `rgba(255,255,255,0.06)`, border → `--cmd-line-strong`, 120 ms |
| Focus | `:focus-visible` outline 2 px at 0.42 alpha, offset 1 px — **and** the same background as hover, so pointer users see it too |
| Active | `transform: translateY(1px)` |
| Disabled | 0.45 opacity, `cursor: not-allowed`, no hover response |

A text-only action must differ from body text in colour *and* respond on hover;
this is what `Send report` needs.

### B5 — Value display

- **Number**: `--cmd-fs-value`, mono, `--cmd-text`, with its label **above** it
  at `--cmd-fs-label`. This is the §A6 fix.
- **Timestamp**: `--cmd-fs-caption`, mono, `--cmd-dim`, never wrapping — the
  wrap is what knocked row 3 out of alignment.
- **State token**: keeps `data-value-state` *and* `data-value-tone` untouched;
  only the four tones' typography is standardised. **The five treatments in §2
  are not merged.**
- **Sparkline**: fixed height, `overscroll-behavior: contain`, and it must not
  introduce a horizontal scroller inside the vertical one.

### B6 — The worked example

§3.1 asks for one section rebuilt before applying anywhere. **Moderation** is
the right choice, as the brief says — it has two report forms, a queue, a
service block, groups, labels, selects, textareas and submits, and it exercises
every rule above. It is also where §1.1's clearest instance lives.

---

## C–F — not started

Application, the three bug fixes, states and tiers follow your review of A and B.

---

## G — Open decisions and things I did not touch

1. **Border brightness.** B3 proposes 0.30 (2.46:1) for container edges;
   the accessibility minimum is 0.35 (3.01:1). Brighter than today's language.
   **Your call.**
2. **The 20-word "not a count of zero" empty state is protected.** It carries
   Phase 5d's absent-≠-zero attestation. §1.4's shortening must not reach it.
3. **Four claim sentences remain unparaphrasable** — pinned by
   `healthExtension.contract.mjs` and `healthProbes.contract.mjs`. The scale
   moves and re-titles them; it does not rewrite them.
4. **`verse-channel-hub.css` holds all 703 panel style rules** despite the panel
   being recipe-neutral. `Verse.jsx` imports it globally so it loads for every
   recipe — this is a naming problem, not a functional one. Extracting a
   `verse-command-panel.css` would suit this pass, but it is a file move that
   touches the isolation test's surface and I have not done it unasked.
5. **`ssl: { rejectUnauthorized: false }`** in the new audit script matches the
   house pattern in 34 existing `backend-logic/scripts/*.mjs`. A tooling hook
   flags it. Worth a repo-wide decision; I did not diverge in one audit script.
6. **The visitor tier still cannot be surveyed.** No self-Verse launcher mounts
   for an authenticated outsider or an anonymous visitor. Unchanged from the
   layout pass; reported rather than mocked.

---

## H — Verification of this report

Every number above comes from the deployed application. The survey JSON and the
per-section screenshots are in
`docs/reports/panel-visual-polish-evidence/`. The hover/focus method was
verified against a live pointer before being trusted, and the instrument's two
self-inflicted errors are recorded in A0 rather than quietly corrected.
