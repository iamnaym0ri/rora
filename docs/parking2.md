# BRIEF — Command Panel: Layout, Density, and Missing Controls

**Executor:** fresh session, Codex.
**Output report:** `doc_key='panel_layout_pass_report'`
**Grounding, in the repository:** `doc_key='naming_tone_pass_report'`, `doc_key='command_panel_corrective_report'`, `doc_key='sheet_elimination_report'`, `doc_key='command_panel_phase_6_report'`, `doc_key='command_panel_phase_7_report'`, `doc_key='health_probes_report'`.

---

## 0. Rule one: verify against the running application

**Two fixes reported as complete are not visible in the deployed product.**

- The corrective pass reported Recipe Controls going from 0 rows to 27. **A live Channel Hub Verse renders "This kind of Verse doesn't add any extra controls here."**
- The corrective pass reported service attach controls moving from Verse Home to the Moderation and Analytics sections. **They are still rendering under Insights.**
- The corrective pass specified a member-tier settings surface. **A member joining another Verse sees an unchanged operator panel with a permission error in it** (§2.6).

Either the changes did not deploy, or they do not work for the case the owner hit, or the reported counts were of declarations rather than rendered rows.

**So: do not trust any prior report as evidence that something works.** Open the running application, look at the actual screen, and screenshot it. Every claim in your own report must be backed by a screenshot of the deployed surface, not by a passing test.

---

## 1. Context

Rora is a platform where people create self-contained social spaces called Verses, each instantiating a Recipe — Channel Hub (community and chat), Reader (publishing and archive), Showcase (visual gallery), plus four retired from new creation whose instances still run.

The Command Panel is the operational surface inside a Verse: eleven sections, opened by a launcher or hotkey. It reads a per-recipe contract and configures itself — no recipe identifier appears in panel code, enforced by `commandPanelOperationsIsolation.mjs`.

Recent passes rebuilt every section, eliminated all 32 modal sheets in favour of controls rendered from the contract, and did two rounds of legibility work. **This pass is the owner's review of the result, which is now deployed.**

---

## 2. What is wrong

### 2.1 — Recipe Controls is empty (Channel Hub, live)

Screenshot: the section renders its explanatory line and then an empty-state box reading *"This kind of Verse doesn't add any extra controls here."*

**Diagnose before fixing.** Is it the contract declaration, the section's derivation, capability filtering, tier filtering, a deployment gap, or something else? **Check every recipe and every tier**, not just Channel Hub — this section has now been reported empty twice and reported fixed twice.

**What the owner expects there:** every control that operates the Verse. Channel and room creation, editing, archiving, policies, pins. Custom role creation. Verse behaviour settings.

**Note the boundary that already applies** — content authoring stays in the recipe surface, and rows that navigate there are correct as long as they say so on the row before being clicked. That rule stands; the section being empty does not.

### 2.2 — Service attach is in the wrong section

Moderation attach, pause and detach belong under **Moderation**. Analytics attach belongs under **Analytics**. They currently render under Insights, which is a reading surface.

Verify where they actually are in the deployed app, move them, and remove or reduce whatever remains in the wrong place.

### 2.3 — Destructive and Verse-level controls are missing entirely

The owner cannot find: delete or archive a Verse, cooldown, write-disable, and other Verse-level restrictions.

**Some of these genuinely do not exist**, and that is not a UI bug. Across prior phases: slow mode was deferred because no control existed at all; read-only mode was dropped because enforcement would have required reaching inside database functions; the panel-off flag is a reader with no writer; Verse lifecycle has archive, restore and discard rather than delete.

**So produce an honest inventory**, per capability:

| Class | Meaning | Action |
|---|---|---|
| **Exists and is exposed** | reachable in the panel today | verify and note where |
| **Exists and is not exposed** | the authority works, no control reaches it | **surface it** |
| **Does not exist** | no enforcement path was ever built | report with what it would cost |

**Surface everything in the second class.** Verse archive is the clearest example — the lifecycle authority exists, it is owner-gated, and an owner currently cannot reach it from the panel.

**Report the third class plainly** so the owner knows what is absent by decision rather than by oversight. Do not build enforcement for anything in it — the program's rule is that a control which records intent without enforcing it is worse than no control.

### 2.4 — Diagnostics is still too dense

Text too small, too much on screen at once, and too many words per fact. Some values want a number rather than a paragraph; some want a small chart; some want to be behind a disclosure.

**And the wording.** *"Activity we recorded"*, *"we are watching"* — the first-person plural reads oddly and adds a word to every label. The system is not a person. Prefer neutral phrasing that says the same thing in fewer words.

**Do not remove information.** The owner has been explicit twice: less jargon, not less data. What changes is size, arrangement, and word count per item.

### 2.5 — History charts consume too much space, in every recipe

Full-width cards, one per series, stacked vertically, so an owner scrolls past two-bar charts to reach anything else.

**Arrange them in a grid.** The set should be scannable without scrolling to the bottom of the section. A chart with two data points does not need the same footprint as one with fifty.

### 2.6 — A member sees an operator's panel with a permission error in it. **PRIMARY FOCUS OF THIS PASS.**

The owner joined another Verse as an ordinary member and opened the panel. Live screenshot evidence:

- The rail shows **Verse Home, Resources, Recipe Controls, Analytics, Members, Moderation, Design, Setup, Diagnostics** — an operator's rail.
- Where an operator's metrics would be, a **red-bordered box** reads *"We couldn't load this — This actor cannot read these metrics"*, with a **Try again** button.
- Below it, four rows: member directory, resource library, report this Verse, view Verse info.

**Two separate defects, and both matter.**

**2.6a — The member-tier surface was not built, or was not wired.** The corrective pass specified it: a settings icon rather than a terminal glyph, and content oriented to a guest — their account details, their own resources, what this Verse is and who runs it, what they can and cannot do here, their membership state, and how to leave.

**Determine which happened**, per §0: not built, built and not deployed, or built and not reachable from the launcher.

**2.6b — Filtered-out data is rendering as an error.** *"This actor cannot read these metrics"* is a system fact about authorization, shown in warning red, with a retry button, to someone who did nothing wrong and whose retry will fail identically.

**A member must never see a red box because they are a member.** This is exactly the class of defect the tone pass fixed for empty states — a neutral condition rendered like a failure — and it survived because nobody opened a member's screen.

### 2.7 — The approach: replace content, do not rebuild the panel

The owner's instruction, and it is the right cost trade:

> A member gets member-relevant controls instead of everything being blocked and filtered — unless it's more expensive to remove things than to block them for unauthorized users.

**Keep the shell, swap the content per tier.** One panel, one code path, one visual language. What changes is what each section contains for each tier.

Per section, per tier, one of three outcomes:

| Outcome | When | What the member sees |
|---|---|---|
| **Same content** | already useful to a member | unchanged |
| **Member content** | a member-relevant equivalent exists | that equivalent — Resources becomes *their* resources; Members becomes the directory; Diagnostics becomes *is this Verse working* rather than health telemetry |
| **Absent from the rail** | no member-relevant version exists | nothing — no greyed row, no error, no empty section |

**Never a permission error. If a section is in a member's rail, it must have something for them.**

**Note what already exists.** Phase 6 built the tiering — `data-tier` = `operator | member | visitor`, derived from capabilities — and the launcher label already changes to "Verse menu" for members. **This pass is content and presentation on top of a tiering mechanism that works.** Check what it already gives you before adding anything.

**And one constraint that cannot move:** Phase 6 established the launcher cannot be hidden. A self-Verse seals browser Back and *Exit Verse* lives in the panel header, so hiding the launcher traps the member with no way out. **Leaving must stay reachable.**

### 2.8 — The visitor tier

Determine what a `visitor` currently sees and whether the same treatment applies. Three tiers may want three surfaces or two — decide with evidence and report it.

---

## 3. What to do

### 3.1 — Diagnose first, all sections, all recipes, all tiers

Eleven sections × seven recipes × three tiers, in the running application. Screenshot each. **The owner found two systemic failures by opening two screens; sampling will miss the rest.**

Report what renders, what is empty, what is misplaced, and what overflows.

### 3.1a — Open the panel as every tier, in the running application

**The member's screen has never been looked at.** Every defect in §2.6 was invisible until the owner joined someone else's Verse, and none of it would have shown up in an operator's session.

Open the deployed panel as an **owner**, a **member**, and a **visitor**, in each recipe. Screenshot every section for each. **This is the highest-yield diagnosis in the pass** — two of the three tiers have effectively never been reviewed by a person.

### 3.2 — Fix the placement and content defects

§2.1, §2.2, §2.3, and §2.6 / §2.7. These are correctness, and they come before layout.

### 3.3 — Layout and density

Per section, per state:

- **Type at a legible floor**, with hierarchy that survives it.
- **Grid where there is a set.** Charts, cards, metrics — arranged so the set is visible at once rather than stacked to full width.
- **Chart footprint proportional to information.** Two bars is a sparkline or two numbers with a direction, not a full-width card.
- **Words per fact reduced.** Say it once, in the shortest honest form.
- **Nothing overflows** at any of three viewport widths.
- **A section fits on one screen** where its content reasonably allows, or has a clear first screen with detail below.

### 3.4 — Wording

Remove first-person plural. Shorten labels that carry more words than meaning. **Do not change what a label claims** — the prior pass attached qualifiers deliberately, and a shorter label that says something stronger is a regression, not an improvement.

---

## 4. What must not regress

- **Information is not removed.** A field that is shown today is shown after, unless it is genuinely irrelevant — and removals are reported individually with reasons.
- **The four kinds of nothing stay distinguishable** — no data yet, not applicable, couldn't read it, nothing unusual. And *nothing unusual* keeps reading as good news, not as a warning.
- **A fifth condition now needs the same treatment: not permitted.** It is not an error, not an outage, and not retryable. It must never render in the failure treatment, and where possible it should not render at all — see §2.7.
- **Tiering stays derived from capabilities.** This pass changes content and presentation, not authorization. No section becomes reachable to someone who could not reach it before.
- **Leaving a Verse stays reachable from the panel at every tier.**
- **Claims keep their exact meaning.** The health surface reports that shared systems answered, not that this Verse is fine. Do not shorten that into the stronger version.
- **No recipe identifier in panel code** — `commandPanelOperationsIsolation.mjs`.
- **Typed results, the confirmation boundary, suggestion/row parity, the shared authority, the three row states.**
- **Prior suites green**, and `npm run e2e:panel` green for all four actors.
- **The freeze** — green, or a justified diff.

---

## 5. Verification

**Screenshots of the deployed application are the evidence.** Not tests, not reports.

- Every section, every recipe, at three viewport widths, before and after.
- A brand-new empty Verse and a populated one.
- Recipe Controls rendering rows in every recipe that declares them.
- **The panel as a member, in every recipe: no permission error anywhere, every section in the rail has content for them, and Exit Verse is reachable.**
- The panel as a visitor, same.
- Service attach under Moderation and Analytics, and gone from Insights.
- Every Verse-level control the owner can now reach, listed with where it is.
- Nothing overflowing anywhere.

**Cautions carried from prior passes:**

1. **A reported fix is not a working fix.** §0. Two are currently claimed and absent.
2. **A count of declarations is not a count of rendered rows.** Check what the person sees.
3. **The freeze has failed to measure what it generates five times.** Check its comparison list against its generation list before trusting a green run.
4. **A neutral fact rendered like a failure is a failure**, to the person reading it. Colours and weights, not just words.
5. **Cleanup must survive a thrown assertion** if anything writes to production.

---

## 6. Report

`doc_key='panel_layout_pass_report'`:

- **A — What was actually deployed.** The two claimed-but-absent fixes: what happened, and why the reports and the running app disagreed.
- **B — Diagnosis.** Every section, recipe and tier, with screenshots.
- **C — Placement and content fixes.** Recipe Controls, service attach, and the capability inventory in three classes.
- **C2 — The member and visitor surfaces.** What happened to the specified settings surface; the per-section, per-tier outcome table from §2.7; every place a permission error was rendering and what replaced it; and what a member needed that nothing provides.
- **D — Layout.** Per section: before and after, with screenshots. Type sizes, grid arrangements, chart footprints.
- **E — Wording.** Before/after for anything changed, and confirmation that no claim was strengthened.
- **F — What was not built**, and why — particularly anything in §2.3's third class.
- **G — Verification.** §5, and what remains unproven.
- **H — Findings.** Anything the grounding documents got wrong.

---

## 7. The test

> An owner opens the panel on a live Verse, sees every control they have authority over, reaches each of them without leaving the panel except where a row says it will navigate, and reads every section without scrolling past a chart to find the thing they came for.
>
> **And a member opens the same panel in someone else's Verse and finds a surface built for them — no red boxes, no empty operator sections, nothing telling them what they are not allowed to do.**

The second clause is the one this pass exists for. **A member's screen has never been reviewed by a person**, and the one time it was, it showed an authorization failure dressed as an outage.