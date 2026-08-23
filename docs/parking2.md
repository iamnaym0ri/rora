# BRIEF — Command Panel: Visual Structure and Polish

**Executor:** fresh session, Opus.
**Output report:** `doc_key='panel_visual_polish_report'`
**Grounding, in the repository:** `doc_key='panel_layout_pass_report'`, `doc_key='naming_tone_pass_report'`, `doc_key='command_panel_corrective_report'`.

**This is presentation work only.** No behaviour changes, no content removal, no new controls. Read §2 before touching anything — several things that look like polish opportunities are load-bearing.

**INSPECT BEFORE CHANGING ANYTHING.** §3.0 is a full survey of the deployed panel, reported to the owner, before a single edit. §1 below is one person's observations from one session — it is a sample of the problem, not its extent.

---

## 0. Context

Rora is a platform where people create self-contained social spaces called Verses, each instantiating a Recipe — Channel Hub (community and chat), Reader (publishing and archive), Showcase (visual gallery), plus four retired from new creation whose instances still run.

The Command Panel is the operational surface inside a Verse: a full-screen overlay with a left rail of sections and a body. It reads a per-recipe contract and configures itself — no recipe identifier appears in panel code, enforced by `commandPanelOperationsIsolation.mjs`.

Ten phases rebuilt it, then four passes fixed correctness, control placement, tiering, naming and tone. **The content is now right. The visual structure is not.**

**The visual language, which does not change:** near-black background, thin light borders, monospace-inflected type, restrained. It is deliberately austere. The problem is that austerity without structure reads as undifferentiated — everything is the same black with the same thin line, so nothing has edges.

---

## 1. What is wrong

Owner review of the deployed panel, with screenshots.

### 1.1 — Nothing has boundaries. **The primary defect.**

Controls, groups and sections blend into each other. In Moderation, two separate report forms — one for a channel, one for the Verse — run together with no visible division; a reader cannot tell where one ends and the next begins. This repeats across every section.

**Every distinct thing needs an edge.** Thin light borders and real padding, in the existing visual language. Not heavier, not brighter — *present*.

**Internal and external padding both.** Content currently sits against its own container's edge, and containers sit against each other.

### 1.2 — Titles are smaller than the text they title

`REPORT THIS CHANNEL` renders smaller and dimmer than the sentence beneath it. `Monitoring coverage` is smaller than its own explanatory line. The hierarchy is inverted throughout.

**A title must read as a title** — larger, weightier, clearly the thing that owns what follows. This applies at every level: section heading, group heading, control label.

### 1.3 — Interactive things do not look interactive

**Send report** is indistinguishable from a caption. There is no hover state anywhere on desktop, so nothing responds to a cursor.

**Buttons look like buttons.** If a control is text-only by design, it is a different colour from body text and it responds on hover. Every clickable thing has a hover state and a focus state.

### 1.4 — Empty states are paragraphs

> *"Nothing to report yet — Checks have not run yet. That is normal for a new Verse."*

Too many words for a state that means nothing has happened. The prior pass rightly stopped empty states reading as errors; it overshot into explanation.

**A short decisive line, then the default value beneath it.** *Nothing yet* plus a zero or a dash. The person needs to know it is normal and what to expect, not a paragraph about why.

**This does not mean removing the four states' distinction** — see §2.

### 1.5 — The Insights grid is broken, not merely tight

Screenshot evidence: `Rooms` appears at the bottom of one column with its value at the top of the next. Labels and values are landing in different cells.

**This looks like a column-flow layout wrapping mid-item.** Diagnose it — the result is not a spacing problem, it is a grid whose items are being split.

Also: metric cards have no visible separation from each other, and there are no proper empty states within the grid.

### 1.6 — Audit history is unbounded

It runs down the page rather than sitting in its own container. **Give it a bounded box with internal scroll**, so the section around it stays navigable.

### 1.7 — Scrolling feels wrong

The scroll behaviour in the body is unpleasant — judder, jump, or momentum that fights the pointer. Diagnose and fix. Check every section, since some contain nested scrollable regions.

---

## 2. What must not change

Prior passes fought for these and a visual pass is exactly where they get lost.

**The five states stay distinguishable, and stay differently *treated*:**

| State | Treatment |
|---|---|
| **No data yet** | neutral, calm, expected |
| **Not applicable here** | neutral, plain — never greyed into looking broken |
| **Couldn't read it** | the only one that looks like a problem |
| **Nothing unusual** | reads as good news — green tick, not a warning border |
| **Not permitted** | neutral, never a red box, never retryable |

Shortening the words must not collapse the treatments. **A member seeing a red border because they are a member was a real defect** and it was fixed one pass ago.

**Claim wording is not shortened into stronger claims.** The health surface says the shared systems answered, not that this Verse is fine. `at least one backend instance was alive` is exact. Those sentences may be *placed* differently, put behind a disclosure, or given a title that carries some of the load — **they may not be paraphrased.**

**No information is removed.** The owner has said twice: less jargon, not less data. If a field is on screen today it is on screen after, unless it is genuinely irrelevant — and any removal is reported individually.

**No recipe identifier enters panel code.** `commandPanelOperationsIsolation.mjs`.

**Behaviour is untouched.** Typed results, the confirmation boundary, suggestion/row parity, the shared authority, tier derivation, the three row states.

---

## 3. The work

### 3.0 — INSPECT FIRST. Change nothing until §3.1 is reported.

**Do not write a line of CSS, adjust a size, or fix a bug until the inspection below is done and reported.**

The panel has eleven sections, seven recipes, three tiers and five states. §1 is what one person noticed in one session on one recipe. **It is a sample, not an inventory**, and every prior pass in this program found that the reported symptom was a fraction of the actual spread.

**Inspect the deployed application**, not the source and not the prior reports. Open it and look.

**What to record, per section, per recipe, per tier:**

- **Every type size actually rendered**, measured — not what the CSS intends. Which are titles, which are body, and every place a title renders smaller or dimmer than what it titles.
- **Every boundary that is missing.** Where two distinct things run together with no edge. Where content touches its container. Where a container touches another.
- **Every interactive element and its states.** What is clickable, whether it looks it, and whether it responds to hover and focus. Name every one that has no hover state.
- **Every empty and non-populated state on screen**, its current wording, its current treatment, and which of the five it is.
- **Everything that overflows, mis-wraps, or separates a label from its value.**
- **Every scrollable region**, including nested ones, and how each behaves.

**Screenshot everything.** The inspection's output is a survey with evidence, not a description.

**Then diagnose the three bugs** — §1.5's grid, §1.6's audit container, §1.7's scrolling — to root cause. Do not fix them yet. A grid splitting a label from its value has a specific cause and the fix depends on which.

**Report the survey and stop.** The owner reads it before any change is made. Two things come out of it that cannot be known in advance: how widespread each defect actually is, and whether anything in §1 is a symptom of something larger.

**Structure the work so the stop does not idle you** — the type and spacing scales in §3.1 can be drafted against the survey while it is being read.

### 3.1 — Establish the structure, then apply it

**Do not fix section by section.** The defect is that no shared rules exist, so per-section fixes produce eleven inconsistent sections.

**Derive the scale from what §3.0 measured**, not from taste alone — the survey tells you which sizes are actually in use and where the hierarchy inverts, and a scale built without it will fight the existing type rather than organise it.

Define, once:

- **Type scale.** Section title, group title, control label, body, caption, value. Each step visibly distinct at the panel's actual rendered size. **Titles above their content, always.**
- **Spacing scale.** Inside a control, between controls, between groups, between a group and a section edge. A small set of steps, used consistently.
- **Borders.** What gets one, what does not, and how nested containers stay legible without becoming a stack of boxes.
- **Interactive states.** Rest, hover, focus, active, disabled — for rows, buttons, text actions, inputs and cards.
- **Value display.** How a number, a timestamp, a state token and a sparkline each present, and how their labels attach.

**Report the scale before applying it**, with one section rebuilt as a worked example. Moderation is the right one — it has forms, groups, actions and repeated blocks, so it exercises most of the rules.

### 3.2 — Apply it everywhere

All eleven sections, all recipes, all three tiers, all states.

**The member and visitor tiers matter here.** They were only reviewed by a person one pass ago and the panel's whole visual structure is changing.

### 3.3 — Fix the specific defects

§1.5's grid, §1.6's audit container, §1.7's scrolling. These are bugs rather than scale decisions and may need their own diagnosis.

---

## 4. Verification

**Screenshots of the deployed application. Not tests, not descriptions.**

- Every section, every recipe, at three viewport widths, **before and after side by side**.
- Every state visible somewhere: no data, not applicable, couldn't read, nothing unusual, not permitted.
- Owner, member and visitor tiers.
- A brand-new empty Verse and a populated one.
- Hover and focus states demonstrated.
- Nothing overflowing; nothing where a label and its value are separated.

**Prior suites green**, `npm run e2e:panel` green for all four actors, freeze green or a justified diff.

**Cautions:**

1. **A reported fix is not a working fix.** Two claimed fixes were absent from the running app two passes ago. Verify on screen.
2. **A neutral fact rendered like a failure is a failure** to whoever reads it. Colours and weights carry as much as words.
3. **Shortening text is where a claim gets accidentally strengthened.** §2.
4. **The freeze has failed to measure what it generates five times.** Check its comparison list against its generation list.

---

## 5. Report

`doc_key='panel_visual_polish_report'`:

- **A — The inspection.** §3.0's survey in full, with screenshots: every rendered type size, every missing boundary, every interactive element without a state, every empty state and its treatment, everything that overflows or mis-wraps, every scrollable region. Plus root-cause diagnoses for the three bugs. **This section comes back before any change is made.**
- **B — The system.** Type scale, spacing scale, borders, interactive states, value display — derived from A. With the worked example.
- **C — Applied.** Per section, before and after, with screenshots.
- **D — The three bugs.** Grid, audit container, scrolling — cause and fix.
- **E — States.** All five, shown, with their treatments intact.
- **F — Tiers.** Member and visitor, after.
- **G — What was not changed**, and why — particularly anything that looked like a polish opportunity and turned out to be load-bearing.
- **H — Verification.**

---

## 6. The test

> A person can tell, at a glance, where one thing ends and the next begins; every title reads as a title; everything clickable looks and behaves clickable; and an empty Verse says *nothing yet* in a few words rather than explaining itself.

**The first clause is what this pass exists for.** The panel is near-black with thin light borders by design, and that austerity is right — but without a consistent structure behind it, every element looks like every other element, and a person cannot parse the screen no matter how good the words on it are.