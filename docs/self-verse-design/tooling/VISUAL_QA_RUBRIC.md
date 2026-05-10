# Visual QA Rubric

Date: 2026-05-08

This rubric judges whether a generated self-verse feels like a professional social product. It is intentionally stricter than basic layout QA.

## Required Evidence

For each recipe implementation, capture:

- Desktop screenshot: 1440 x 900.
- Tablet screenshot: 834 x 1112 or equivalent.
- Mobile screenshot: 390 x 844.
- Empty/new Verse state.
- Populated representative state when available.
- Owner-visible controls.
- Member-visible controls.
- Aesthetic/predefined regression screenshots.

No screenshot evidence means no visual completion claim.

## Scoring

Score each category from 0 to 5.

| Category | 0 | 3 | 5 |
| --- | --- | --- | --- |
| Product clarity | Unclear purpose | Main purpose visible but weak | Purpose and primary loop are immediately legible |
| Recipe distinction | Looks like another recipe | Some differences | Clearly distinct layout, rhythm, controls, and behavior |
| Region intentionality | Buckets of blocks | Some role logic | Every region has a clear job and data ownership |
| Block coherence | Random cards | Mostly related | Blocks feel designed as one product surface |
| Empty-state quality | Dead/generic | Useful but plain | Alive, purposeful, action-oriented, owner/member aware |
| Control visibility | Hidden or confusing | Present but underpowered | Primary owner/member controls are obvious and ergonomic |
| Responsive behavior | Broken/overflowing | Usable with rough spots | Strong desktop/tablet/mobile layouts |
| Visual polish | Generic or mismatched | Acceptable | Professional hierarchy, spacing, contrast, and finish |
| Accessibility | Obvious failures | Mostly acceptable | Contrast, focus, labels, and touch targets are solid |
| Predefined safety | Regressed | Unclear | Aesthetic/predefined behavior visibly preserved |

## Pass Threshold

- Minimum average score: 4.0.
- No category below 3.
- Product clarity, responsive behavior, empty-state quality, and predefined safety must each score at least 4.
- Any horizontal overflow, hidden primary control, unreadable text, route crash, or broken predefined regression is an automatic fail.

## Screenshot Review Checklist

- Page has no horizontal document overflow.
- Text fits inside its parent controls and cards.
- Primary controls are visible without hunting.
- Empty states show useful first actions.
- Regions do not repeat the same generic card structure.
- Chat, members, feed, and owner controls have different visual roles.
- Mobile does not keep desktop columns.
- Tablet layout is not a stretched phone or cramped desktop.
- Sticky and scroll regions do not trap content.
- Controls have loading, disabled, and error affordances where relevant.
- Aesthetic/predefined Verse views do not adopt self-verse-only chrome or data assumptions.

## Reviewer Output Format

Each visual review should include:

- Screenshots reviewed.
- Score table.
- Blocking failures.
- Non-blocking polish issues.
- Recipe distinction verdict.
- Required fixes before report.
- Deferred ideas for later recipes.

