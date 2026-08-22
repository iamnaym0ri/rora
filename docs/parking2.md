# BRIEF — Command Panel Corrective Pass: Diagnosis, Consolidation, and Legibility

**Executor:** fresh session, Opus for §3–§6. **§7 is design work and may warrant a separate session or a design-capable agent** — see §0.5.
**Output report:** `doc_key='command_panel_corrective_report'`
**Grounding, in the repository:** `doc_key='sheet_elimination_report'`, `doc_key='recursive_closure_report'`, `doc_key='hardening_pass_report'`, `doc_key='command_panel_phase_8_report'`, `doc_key='command_panel_phase_7_report'`, `doc_key='health_probes_report'`, `doc_key='command_panel_phase_4_report'`, `doc_key='command_panel_phase_2_report'`, `doc_key='command_panel_phase_0_report'`.

**This brief has a gate (§4). Diagnose everything first, produce a plan, then execute recursively.**

---

## 0. Context

### 0.1 The product

Rora is a platform where people create self-contained social spaces called Verses, each instantiating a Recipe — Channel Hub (community and chat), Reader (publishing and archive), Showcase (visual gallery), plus four retired from new creation whose instances still run.

The Command Panel is the operational surface inside a Verse. Ten phases plus four passes rebuilt it: a typed execution seam, one authorization model, a recipe-agnostic operations contract, telemetry, two attached services, custom roles and tiered access, health with probes, a terminal, a security closure, and the elimination of all 32 panel sheets in favour of controls rendered from the contract.

**It is now deployed and the owner has used it for the first time.** This pass is what that produced.

### 0.2 The owner's verdict

> The UX and user-friendliness needs massive polish and shouldn't treat the user like a senior engineer — maybe they just want to post poems. The Command Panel should be like a general telling their captain how the ship is doing and if there's anything they need to do, not the other way around.
>
> As much as the user can do in the Verse's UI they should be able to do the same and more in the Command Panel, without it closing off or delegating. **The Command Panel is the ultimate authority of the Verse and an owner should feel that when they use it.**

That is the standard. Everything below serves it.

### 0.3 What is actually wrong, from first use

Seven observations, each needing diagnosis rather than an assumed cause:

**O1 — Channel Hub Insights render entirely `Unavailable`.** Every countable, every gauge, every moderation status. Reader on the same deployment renders real values — topics, works, observed activity. **So this is recipe-specific.** Could be a metric declared with no producer, a countable whose source does not resolve, a read failure, or a coordinate mismatch. Diagnose it.

**O2 — "Create room" opened an external modal.** The panel closed and the recipe's own modal appeared over the Verse.

**This is not a leftover sheet.** The sheet elimination removed 32 *panel* sheets. **34 rows have always dispatched into the recipe runtime**, which then opens its own UI, and Phase 8 preserved that deliberately. The owner's expectation is that this no longer happens. See §6 — it is the largest item in this pass.

**O3 — Recipe Controls is empty.** Work creation, channel creation and editing should live there. Determine where those rows actually are and why the section renders nothing.

**O4 — Service attach lives on Verse Home.** Moderation attach belongs under Moderation; analytics attach belongs under Analytics. A generic "attached services" block on the home screen is the wrong home for both.

**O5 — Commands close the panel and report a handoff via toast.** Same root as O2. The owner's rule: **no handing off. Everything except Design Studio happens in the panel.**

**O6 — The surface is illegible.** Text too small. Backend identifiers on screen — `platform_heartbeat`, `platform_probe_observations`, `declared maximum 900s`, `0/35 covered days`. Seven identical "Unavailable — the source could not be read right now" cards in a row. Too much shown at once, and none of it says why it matters.

**O7 — Charts consume disproportionate space.** Two-bar graphs occupying full-width cards, overflowing, and pushing everything else off screen.

**O8 — A member of someone else's Verse cannot see its channels. TREAT THIS AS URGENT.**

The owner joined another Verse as an ordinary member and channels that were previously visible are not. Panel access and the correct refusal of operations both behave correctly; the channels themselves are missing.

**The most likely cause is a regression from the recursive security closure.** That pass repaired `verse_chat_channels`, whose SELECT policy previously admitted everyone — it compared `read_policy <> 'owner'` and **no row in the table carries `'owner'`** (`members` 123, `mod` 2, `owner` 0), so the predicate was true for all 125 channels. The repair uses `is_active_verse_member()`.

**Candidate causes, all needing checking:**

- The membership's `status` is not `active`, so the helper correctly returns false for a legitimately joined member. **Check what a normal join actually writes.**
- The frontend reads channels through a path that now goes through RLS where it previously did not.
- The helper's own semantics differ from what the read needs — for example a member of the *Verse* who is not a member of the *room* the channel belongs to.
- The repair is correct and something else regressed alongside it.

**This may affect every member of every Channel Hub in production right now, not only the owner's test.** Determine the blast radius first: how many memberships exist, how many are `active`, and how many members currently cannot see channels they should.

**If diagnosis shows a live access regression, fix it in this session without waiting for §4's gate**, and report it separately. Restoring legitimate access is not a scope decision. **But do not restore access by reverting to the old predicate** — that predicate exposed 125 channels, 118 of them in non-public Verses, to any signed-in account. The fix is a *correct* predicate, not a looser one.

**O9 — A member sees a Command Panel when they should see something else.**

Phase 6 built tiering — `data-tier` = `operator | member | visitor`, derived from capabilities — and changed the launcher label from "Command" to "Verse menu" for members, because hiding the launcher entirely would trap a member in a Verse whose browser Back is sealed and whose Exit control lives in the panel header.

**The owner wants this taken further.** For a member-tier actor the surface should be a **settings panel**, not a command panel: a settings icon rather than a terminal glyph, and content oriented to a person who is a guest in someone else's space — their account details, their own resources, information about the Verse they are in, what they can and cannot do here, and how to leave.

**Same visual language, different purpose.** It is not a lesser command panel and should not read as one.

See §5A.

### 0.4 The honesty discipline is not the cause of O6, and must survive it

Every phase enforced that a failed read never renders as a zero, a value always names its window, and a claim is always reconstructible. **That discipline was about not lying. It was never about rendering raw states.**

`Unavailable — the source could not be read right now`, seven times, is honest and illegible. `No data yet — this Verse started recording yesterday` is honest and human. **The second is better on both counts.**

So: **the legibility work does not relax any guarantee.** It changes what is *said*, not what is *true*. If a change would require asserting something the data does not support, it is the wrong change.

Specifically preserved, verbatim where the prior phases pinned exact text: the coverage claim (`at least one backend instance was alive`), the probe claim (`the shared substrate answered — not this Verse's own content, path or permissions`), `score: null`, `summable: false` on percentiles, and the four distinguishable kinds of silence.

**Those are claims, not copy.** They may be *presented* better — progressively disclosed, plainer worded — but they may not be strengthened, averaged, summarised into a grade, or dropped.

### 0.5 Two kinds of work, and they are not the same session

**§5 and §6 are engineering.** Diagnosis, consolidation, moving control logic into the panel.

**§7 is design.** Information hierarchy, density, tone, typography, progressive disclosure. It is judgement about a human reading a screen, not about correctness.

They can run in one session, but the design work should not be squeezed into the tail of an engineering pass. **If §5 and §6 consume the session, report and stop rather than rushing §7** — a half-done legibility pass is worse than none, because it looks addressed.

---

## 1. Rules

1. **Repository truth beats this brief.** Every phase found errors in its own. The seven observations in §0.3 are symptoms reported from a screen, not diagnoses. **Do not fix a cause this brief guessed at.**
2. **Gather your own context before planning.** Read the sheet elimination report, then Phase 4's sections, then Phase 7/7.1/7.2's health surface, then the live Channel Hub contract.
3. **No recipe knowledge in panel code.** `commandPanelOperationsIsolation.mjs` covers the panel, the compiler and the renderer. Everything here obeys it.
4. **Do not regress any prior guarantee.** §0.4, plus typed results, the confirmation boundary, suggestion/row parity, the shared authority, the three row states, and the security posture. Run their suites and report.
5. **Contract extensions are additive.** A recipe that has not declared a new thing must keep working exactly as it does.
6. **Migrations only if diagnosis proves one is needed**, under the standard sequence.
7. **Ask the owner when a decision is genuinely ambiguous.** This pass carries more judgement than any prior one — control classification (§6.2), what belongs in a member's surface (§5A), and every legibility trade-off. **A question costs one exchange; a wrong assumption costs a rebuild.** Ask when the rule does not decide, when two readings of the owner's intent are both defensible, or when a fix would remove something someone might be using. Do not ask about things the grounding documents already answer.
8. Another agent may be active. If a file appears mid-edit, note it rather than treating it as truth.

---

## 2. This is a recursive pass

**Diagnose everything before fixing anything.** §0.3 is seven symptoms the owner happened to see in one session. The purpose of §3 is to find the rest.

**Then recurse.** After each round of fixes, re-examine the whole surface. Every corrective pass in this program has surfaced something adjacent — the hardening pass was sent for 35 tables and found an impersonation function; the recursive closure ran five sweeps.

**Where to stop, and it is not a depth limit:**

- **Same class, fix it.** A section that renders nothing, a control that leaves the panel, a value with no explanation, a chart that overflows.
- **Needs a product decision, report and stop.** §6.2's authoring boundary is the main one.
- **Different system, report and stop.** A recipe runtime's own internals, Config Core, the admin portal.
- **Requires surface that does not exist, report and stop.**

**Record each round separately.** The number of rounds is a finding.

---

## 3. Diagnosis

**Do this exhaustively before §4. Nothing is fixed in this section.**

### 3.1 — Every section, every recipe, every tier

Eleven sections × seven recipes × three tiers. For each cell: what renders, what is empty, what is unavailable, and **why**.

**Do not sample.** O1 and O3 were both found by a person looking at two screens, and both are systemic.

### 3.2 — O1: the Channel Hub data failure

Trace it end to end. Reader works on the same deployment, so compare the two paths directly: what Channel Hub declares, what produces each metric, what the read returns, what the panel receives, and where it becomes `unavailable`.

**Establish whether every other recipe is affected**, and whether the failure is per-metric or wholesale.

### 3.3 — O3: the empty Recipe Controls section

Where do work creation, channel creation and channel editing actually live — which group, which section, which command ids? Determine whether the section's derivation is wrong, the declarations are wrong, or the rows are correctly elsewhere and the section is genuinely empty for this recipe.

**Check all seven recipes.** A section that is empty for one may be correct; empty for all is a derivation bug.

### 3.4 — O2/O5: the full handoff inventory

**Every command that causes the panel to close.** Per row: its destination shape, what opens instead, whether that surface is a recipe modal, a navigation, a focus target, or something else, and what it would take to render its function inside the panel body.

Phase 0a's frozen `destinationShape` is the starting point, not the answer — the sheet elimination changed the distribution and the freeze was regenerated. **Read the current freeze.**

**Classify each:**
- `IN_PANEL_POSSIBLE` — a form, a list, a read; the declarative renderer can host it
- `IN_PANEL_HARD` — carries heavy state, a live editor, a canvas, or a rich composer
- `NAVIGATION` — the point *is* to go somewhere; the panel closing is correct
- `EXEMPT` — Design Studio

### 3.5 — O4: where service controls live and where they belong

The attach, pause and detach controls, their capabilities, and what moving them under Moderation and Analytics costs.

### 3.6 — O6/O7: the legibility audit

Per section, per state — populated, empty, unavailable, insufficient history:

- Every internal identifier visible on screen. `platform_heartbeat`, `platform_probe_observations`, `declared maximum 900s`, `0/35 covered days`, metric keys, doc keys, service keys.
- Every place a state is shown without saying what it means for the person reading it.
- Repeated identical messages, and how many in a row.
- Type sizes below a legible floor.
- Anything that overflows, scrolls unexpectedly, or consumes space disproportionate to its information.
- **What a first-time owner would not understand.**

### 3.6a — O8: the access regression, FIRST

**Diagnose this before anything else in §3**, per O8. Establish the blast radius, the cause, and whether it is live in production for users other than the owner.

Check every access path the recursive closure touched, not only channels — that pass closed policies on `rora_posts`, `user_profiles`, `verse_invites`, `verse_chat_channels`, `verse_saved_posts`, `verse_events` and more. **If one predicate is wrong, others written in the same session may be too.**

Per repaired table: what a legitimate member can now read, what they could read before, and whether the difference is the intended tightening or a regression. The E2E's member and outsider actors are the instrument.

### 3.7 — Everything else

Screens the owner did not reach. Every empty state. Every error path. Every tier. Report anything of the same class as §0.3, whether or not it was named.

---

## 4. GATE — the plan

**Report the diagnosis and a plan. Do not fix anything until authorized.**

The gate report contains:

**4.1 — Every defect found**, classified by §2's stop rules, with its cause and its cost.

**4.2 — O1's root cause**, since it is the only reported symptom that might be a simple bug and might be systemic.

**4.2a — O8's blast radius, cause, and what was done**, since it may have been fixed before the gate. Include the audit of every other policy repaired in the same session.

**4.3 — The handoff inventory**, per §3.4's classification, with counts. **This sizes §6 and it is the number the owner most needs.**

**4.4 — Every control classified against §6.2's rule**, with any that could not be classified listed as questions for the owner rather than guessed.

**4.5 — The legibility plan**, per §7's principles, with two worked examples shown against their current state: **Diagnostics**, the worst offender and most information-dense, and **Members**, the most human. Plus the proposed member-tier surface per §5A.

**4.6 — Sequencing**, and an honest statement of whether §7 fits in this session.

---

## 5. Correctness

After authorization. The bounded fixes.

- **O1** — whatever §3.2 found.
- **O3** — Recipe Controls populated for every recipe that has controls.
- **O4** — service controls under Moderation and Analytics, with Verse Home's generic block removed or reduced to a pointer.
- Everything else §3.7 turned up in the same class.

---

## 5A. The member-tier surface

Per O9. **This is a new product surface, not a filtered version of an existing one.**

**5A.1 — What it is.** For a `member` tier actor, the launcher shows a settings icon and opens a settings panel. Same visual language, same shell, same keyboard behaviour — different purpose and different content.

**5A.2 — What it should contain.** Determined from what a member in someone else's Verse actually needs, not from what remains after filtering an operator's panel. Candidates to evaluate: their own account details and edit, their own resources, what this Verse is and who runs it, what they can and cannot do here and why, their own membership state, and how to leave.

**Report what you propose and why**, and note anything a member needs that no surface currently provides.

**5A.3 — What must not change.** Phase 6 established that the launcher cannot be hidden — a self-Verse seals browser Back and Exit Verse lives in the panel header, so hiding it traps the member. Whatever this becomes, **leaving must remain reachable**.

Tiering itself is derived from capabilities and stays that way. This changes presentation and content, not authorization.

**5A.4 — The visitor tier.** Determine what a `visitor` sees, whether the same treatment applies, and whether the three tiers want three surfaces or two.

**5A.5 — Do not make it an operator panel with rows removed.** Phase 6 measured that a member already sees 10–16 enabled rows in every recipe — it was never empty, it was mislabelled. **The failure mode here is a settings panel that is visibly the command panel with holes in it.**

---

## 5B. The Members section

The owner has named this for refactor specifically.

Phase 4 rebuilt it and it is one of the three embedded surfaces — roster, search, per-member history, inline owner actions, the recipe-neutral account view. Its correctness is not in question; its legibility is.

**Apply §7's principles here first**, since it is the section with the most human content — real people, real names, real history — and therefore the one where engineer-facing presentation is most jarring.

Note two things carried in from prior passes: the kick, ban and unban confirmations were added late after the sheet elimination stranded them outside the boundary, so **verify they confirm in a browser rather than trusting the catalogue**. And the sheet elimination dropped a member-facing "request access" flow when its host disappeared — determine whether it belongs here or in §5A's surface.

---

## 6. Eliminating handoffs

**The largest item, and the one that most needs the owner's standard applied: the panel is the ultimate authority and should not delegate.**

### 6.1 — What moves in

Everything §3.4 classified `IN_PANEL_POSSIBLE`. The declarative renderer already handles six field types, four source kinds and 29 surfaces across form, list, picker and read. Extend the vocabulary if a control needs something it lacks — **and say so explicitly rather than adding a bespoke component**, since that is the door the sheet elimination closed.

**Design Studio remains the only exemption.**

### 6.2 — The boundary — RESOLVED

The owner has decided, and it splits on **what the action is**, not on which surface currently owns it:

> **Anything content-related or traffic-related belongs to the Verse's UI. Everything else — editing channel info, data handling of Verse things, how the Verse behaves — belongs in the Command Panel.**

Stated as a rule for classifying any control:

**Producing or consuming content lives in the Verse.** Composing a work, writing a post, sending a message, uploading art, reading a feed, browsing a gallery, participating in a room. The panel does not duplicate a composer, an editor or a reader.

**Configuring, curating and administering lives in the panel.** Creating and editing a channel or room, its name, topic, policies and posting mode. Verse settings and behaviour. Resources and their placement. Members, roles and permissions. Moderation decisions. Service attachment. Anything about *how the Verse works* rather than *what is in it*.

**The test for a hard case:** would this action still make sense if the Verse had no content in it at all? Creating a channel would. Publishing a work would not. **The first is panel; the second is Verse.**

**Two clarifications, because they read as content and are not:**

- **Acting on content is administration, not authoring.** Removing a reported post, pinning something, featuring a work, resolving a report — these operate *on* content without producing it. **Panel.**
- **Editing a thing's configuration is not editing its content.** A channel's topic and policies are configuration. A work's body is content. If a single existing surface mixes both, split it and say so.

**Ask rather than guess.** Some controls will not classify cleanly — a curation surface that also previews content, a resource flow that is halfway to an upload. **Where the rule genuinely does not decide, stop and ask the owner rather than picking.** A wrong classification either duplicates a recipe surface badly or strands a control the owner expects to find.

**What this means for §3.4's inventory:** each `IN_PANEL_POSSIBLE` row is re-checked against this rule. Some may reclassify to `NAVIGATION` — a composer command should navigate to the recipe's composer, announced as navigation per §6.3, not rendered in the panel body. **Report every row that moved and why.**

### 6.3 — Where the panel genuinely closes

Some rows should close it — entering a room, opening Design Studio, going to a member's profile. **That is navigation, not delegation.**

When it happens, it must be *announced before it happens*, not reported afterward by a toast into a Verse the person is now looking at. "This opens the room view" on the row is better than "handed off to X" after the fact.

---

## 7. Legibility

**Design work. The standard is §0.2's metaphor: a general reporting to their captain.**

A general does not read out every instrument. They say what needs attention, what is fine, and answer questions if asked. **The current surface is the instrument panel.**

### 7.1 — Principles

**Verdict first, detail on demand.** Every section opens with what the person needs to know. Detail is available, not front-loaded. Diagnostics should open with "Everything is responding" or "Two things need attention" — not with a coverage attestation.

**Never show a state without saying what it means for the reader.** `Unavailable — the source could not be read` is a system fact. `No data yet — this Verse started recording yesterday` is the same fact, said to a person. Same for `not_applicable`: *this Verse doesn't have channels* beats a greyed card.

**No internal identifiers on screen.** `platform_probe_observations`, `platform_heartbeat`, metric keys, service keys, `declared maximum 900s`. If a value needs provenance, it belongs behind a disclosure, not in the layout.

**Collapse repetition.** Seven identical unavailable cards should be one statement covering seven things.

**One screen answers one question.** If a section answers three, it is three views or a summary with detail beneath.

**Charts sized to their information.** A two-bar chart does not need a full-width card. Consider whether it needs to be a chart at all — two numbers and a direction may be better.

**Type at a legible floor**, and hierarchy that survives at that size.

**Plain language throughout.** Nothing in the panel should require knowing how the panel works.

### 7.2 — What must survive

§0.4. Every claim keeps its exact meaning. Nothing is strengthened to read better. Where a prior phase pinned exact claim text, that text may be *placed* differently and *disclosed* progressively — **it may not be paraphrased into a stronger claim.**

**The four kinds of silence stay distinguishable** — no data yet, not applicable here, couldn't read it, nothing unusual. They should look and read differently to a person, which they currently do not.

### 7.3 — Scope

Every section, every state, every tier. **The empty and unavailable states matter more than the populated ones** — a new Verse is empty everywhere, and that is a first-time owner's entire first impression.

---

## 8. Verification

- **Every section, every recipe, every tier renders something a person can act on**, or explains why it does not.
- **The panel does not close** except for §6.3's navigation cases, each announced in advance.
- **Channel Hub Insights render real values.**
- **A legitimate member of another Verse can see its channels**, proven with a real session, and **an unrelated account still cannot** — both, or the repair traded one defect for the other.
- **The member-tier surface does not read as an operator panel with rows removed.**
- **No internal identifier appears on screen** — assert it.
- **A first-run Verse is legible.** Screenshot every section, three viewports, before and after.
- **`npm run e2e:panel`** green for all four actors after every round.
- **The isolation grep** covers everything new.
- **Freeze diffs**, justified.
- Prior-phase suites run and reported. Pre-existing red as recorded in the sheet elimination report.

**Cautions:**

1. **A Promise is always truthy.** A destructive guard failed open invisibly to lint and browser tests.
2. **Before deleting something, count what certifies it.** 1,512 of 3,024 freeze cases covered a branch called dead code.
3. **The freeze has failed to measure what it generates five times.** Check its comparison list against its generation list.
4. **A stateful surface can close itself on a parent rerender**, and the panel body is a busier parent than a sheet was.
5. **An approximated fixture does not throw here** — it quietly produces a smaller, wrong answer.
6. **Cleanup must survive a thrown assertion.**
7. **The hardest defects in this program were never what the brief worried about.** None was found by reading a design — including all seven in §0.3, which took one person using it for ten minutes.

---

## 9. Report

`doc_key='command_panel_corrective_report'`:

- **A — Diagnosis.** §3 in full: every section, recipe and tier; O1's root cause; the handoff inventory with counts; the legibility audit; and everything found that the owner did not report.
- **B — The plan.** §4, as authorized.
- **C — Correctness.** What was fixed and how. **O8 separately and first**: blast radius, cause, repair, and the audit of every policy repaired alongside it.
- **C2 — The member-tier surface.** What it contains, why, what a member needed that nothing provided, and how leaving stays reachable.
- **D — Handoffs.** What moved in, what remains navigation, the vocabulary extensions, **every control's classification under §6.2's rule**, and any that were asked about rather than decided.
- **E — Legibility.** Per section: before and after, with screenshots. What was hidden, collapsed, reworded, resized. **What claims were preserved verbatim and where they now live.**
- **F — Rounds.** Each recursion: what was re-examined, what was found, what was fixed. **The round count is a finding.**
- **G — Stopped, and why.** Everything reported rather than fixed.
- **H — Verification.** §8, and what remains unproven.
- **I — Findings.** Anything the grounding documents got wrong. Anything the next pass needs.

---

## 10. Exit test

> A person who has never seen the Command Panel opens it in a brand-new Verse and understands, without help, what their Verse's state is and what they could do about it — and every action they take happens in the panel, except opening Design Studio or navigating somewhere they asked to go.
>
> And a member who joins someone else's Verse can see it, use it, and find what belongs to them, without being handed an operator's console.

**The first clause is the one this pass exists for.** Every prior phase optimised for being correct and provable, and succeeded. **None optimised for being understood**, and the result was a surface that tells the truth in a language its owner does not speak.