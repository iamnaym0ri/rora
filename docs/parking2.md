# BRIEF — First-Run and Empty-State Activation Pass (all 9 layouts)

**Executor:** design/frontend agent, running in parallel with the Translation Layer V2 work.
**Scope:** presentation only, across all three active recipes and their three layouts each.
**Output report:** `doc_key='empty_state_activation_report'`

---

## 0. Why this exists

Rora is moving to describe-first creation: a user writes a sentence and receives a configured, coherent Verse. Generation deliberately produces **no content** — no posts, works, images or messages. The user brings those.

That makes the empty state the product's actual first impression. Every new Verse begins here, and a user who does not act in the first session probably never will. The empty state is not a fallback for a broken condition — it is the designed first chapter of a Verse's life.

The reference standard already exists in this repository: the Showcase alternative-layout empty-state work, where Promenade was treated as *a prepared exhibition hall awaiting its first hanging* and Cabinet as *a prepared catalogue awaiting its first accession*. That posture — **prepared, not blank** — is the bar for all nine.

---

## 1. Hard guards

These are not preferences. Violating any of them fails the pass.

### 1.1 Presentation only

**Do not modify:** backend of any kind, Shape Contracts or contract hashes, the template compiler, Config Core, Design Studio internals, Resource Core, layout selection or registries, populated-state composition, permissions, or request behaviour.

**Do not modify** anything under `backend-logic/verseArch/translation/**` or `rora-frontend/src/pages/VerseGenerateFlow.jsx` — another agent owns those concurrently.

**You own:** recipe empty-state and first-run components and their parts, and the recipe `verse-*.css` files.

If a change you want requires a contract or backend extension, **stop and report it**. Do not work around it.

### 1.2 No fabricated content

Never render fake works, posts, messages, avatars, counts, or activity as visual filler — not even greyed, blurred, or labelled as examples. A skeleton implying content that does not exist is a lie about the state of the Verse and undermines the entire product premise.

Structural affordances are fine. Fictional content is not.

### 1.3 Owner and visitor are different states

The owner sees guidance and a first action. A visitor to an empty Verse sees a **dignified quiet state** — never the owner's setup instructions, never a nag to the owner's audience. Getting this backwards is the most common failure in this category.

### 1.4 Activation means one clear action, not pressure

"Incite activity" is bounded. It means: make the single most valuable first action obvious, low-friction, and appealing.

It does **not** mean: progress bars, streaks, badges, checklists longer than three items, urgency copy, guilt copy, exclamation marks, popups, or repeated prompting. Rora is a silent orchestrator. A Verse that nags is off-doctrine and worse than a plain one.

### 1.5 Visual doctrine

Public surfaces dark, atmospheric, curated. Owner surfaces deeper black, sharp, authoritative. **Never** light UI, SaaS aesthetics, or cheerful startup energy. Two exceptions already exist where a layout's own palette is paper-light (e.g. Ivory Dossier) — respect the layout's established palette rather than forcing darkness onto it.

### 1.6 Accessibility floors

Exact focus restoration, full keyboard access, touch target floors, reduced-motion support, responsive containment. Non-negotiable, same as every other Rora surface.

---

## 2. The nine layouts

| Recipe | Layouts |
|---|---|
| Reader | Ink Archive (canonical), Reading Room, Broadsheet |
| Showcase | Home Rail (canonical), Exhibition Promenade, Catalogue Cabinet |
| Channel Hub | Switchboard (canonical), Stage Forward Rail, Community Map |

**Each layout gets a native first-run composition.** A single shared placeholder rendered inside nine different shells is an explicit failure of this pass. Broadsheet's empty state should feel like a broadsheet; Community Map's should feel spatial. The layout's own grammar is the material.

**Verify current state before designing.** Some Showcase empty states may already be complete or in progress from earlier work. Audit first; do not redo finished work, and do not assume anything is finished.

---

## 3. Required behaviour per layout

1. **Zero content, owner.** Prepared, layout-native, one obvious first action.
2. **Zero content, visitor.** Quiet, dignified, no owner guidance leaked.
3. **Near-zero content** — one item, two items. This is the state most often broken and least often checked. A layout designed for density frequently looks worse with one item than with none.
4. **Uses the Verse's own generated material** where available — its description, identity framing, and structural scaffolding (topics / series / channels) — so the space reads as *theirs* before any content exists.
5. **Scaffolding marked as suggestion.** Where generation supplied container names, present them as the owner's to accept, rename, or ignore. Never as content already committed.
6. **Responsive** at desktop, tablet and phone, each as a designed product rather than a squeezed desktop view.

---

## 4. The refinement loop — and its stopping condition

Iterate, but not against your own taste alone. Self-grading agents drift toward elaboration and reward themselves for it. The loop needs an external rubric and a hard stop.

### 4.1 Rubric — score each layout, each pass

Each criterion 0–2. Cite evidence, not impression.

| # | Criterion |
|---|---|
| 1 | **Layout-native** — could this empty state be dropped into another layout unchanged? If yes, score 0. |
| 2 | **Single obvious action** — can a new owner identify what to do first in under three seconds, without reading a paragraph? |
| 3 | **Ownership** — does the space read as this specific Verse rather than a template? |
| 4 | **Honesty** — zero fabricated content, zero implied activity. Any violation scores 0 regardless of other qualities. |
| 5 | **Visitor dignity** — does an empty Verse look intentional rather than broken to someone who is not the owner? |
| 6 | **Near-zero grace** — does one item look worse than zero? If yes, score 0. |
| 7 | **Doctrine** — dark/atmospheric/authoritative; no SaaS or startup cheer; no pressure mechanics. |
| 8 | **Accessibility** — focus, keyboard, touch floors, reduced motion, containment all verified. |

### 4.2 Stop conditions — whichever comes first

- Every layout scores ≥ 14/16 with no criterion at 0, **or**
- **three refinement passes** have been completed on that layout.

Then stop. Report scores honestly, including layouts that did not reach the bar and why. **A layout stuck below the bar after three passes is a finding, not a failure to hide** — report it and move on.

### 4.3 Guard against elaboration drift

Each pass must be justified by a specific rubric criterion that scored low. "Making it nicer" is not a reason to iterate. If a pass adds elements without raising a score, revert it. Simpler wins ties.

---

## 5. Evidence

For each of the nine layouts:

- Screenshots at desktop, tablet and phone
- At zero content and at one item
- Owner view and visitor view
- Rubric scores per pass, with the specific criterion that motivated each pass

Plus a single comparison sheet showing all nine zero-content owner states side by side. **If they look interchangeable in that sheet, the pass has failed regardless of individual scores.** This is the strongest single check in the brief.

---

## 6. Reporting

`doc_key='empty_state_activation_report'`:

- Files changed, per layout, with reasons
- Audit of what was already complete before this pass
- Rubric scores per layout per pass, honestly
- The nine-up comparison sheet
- Any layout that did not reach the bar, and why
- Anything that would require a contract or backend change — **reported, never worked around**
- Anything encountered suggesting this brief is wrong