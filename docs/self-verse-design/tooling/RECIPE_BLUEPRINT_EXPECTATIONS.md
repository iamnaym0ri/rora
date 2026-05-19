# Recipe Blueprint Expectations

Date: 2026-05-08

Every Verse recipe blueprint must be specific enough for Claude Code to implement reusable system upgrades without inventing product behavior during coding.

## Required Blueprint Sections

1. Recipe Identity

- Recipe id.
- Archetype.
- Intended audience.
- Primary user job.
- Emotional and product posture.
- How it differs from the other recipes.

2. Experience Summary

- First screen.
- Main navigation model.
- Primary loop.
- Owner loop.
- Member loop.
- Empty/new Verse loop.
- Populated Verse loop.

3. Region Model

- Region names.
- Region roles.
- Region ownership of data.
- Accepted block roles.
- Shared data hints.
- Region density.
- Desktop/tablet/mobile behavior.
- Which region disappears, collapses, or becomes a drawer first.

4. Block Inventory

- Required existing blocks.
- Required new block variants.
- Required block prop changes.
- Required data contracts.
- Owner-only versus member-visible blocks.
- Empty-state variant for each block.
- Reusability notes for other archetypes.

5. Action Slots

- Primary actions.
- Secondary actions.
- Owner controls.
- Member controls.
- Empty-state actions.
- Placement per viewport.
- Disabled/loading/error states.

6. Empty-State Playbook

- What a brand-new Verse shows.
- What an owner sees before members arrive.
- What a member sees before content exists.
- First action offered.
- Second action offered.
- How the empty state teaches the Verse purpose without explanatory clutter.

7. Behavior Policies

- Feed posture.
- Conversation posture.
- Presence posture.
- Onboarding posture.
- Discovery posture.
- Drawer/navigation posture.
- Integrity/moderation posture if relevant.
- Which policies are compiler-derived versus owner-mutable.

8. Manifest And Compiler Requirements

- Required manifest additions, if any.
- Required compiler catalog additions.
- Validation updates.
- Fallback behavior.
- Backward compatibility behavior.
- Predefined Verse isolation requirements.

9. Responsive Requirements

- Desktop layout.
- Tablet layout.
- Mobile layout.
- Height constraints.
- Sticky/scroll regions.
- Overflow rules.
- Touch targets.
- Text wrapping and truncation rules.

10. Accessibility Requirements

- Keyboard navigation concerns.
- Focus states.
- Landmark or heading expectations.
- Color contrast requirements.
- Reduced-motion behavior if animation is proposed.

11. Visual Direction

- Visual hierarchy.
- Color and surface posture.
- Typography posture.
- Iconography or imagery posture.
- Motion posture.
- What should be avoided.

12. Implementation Mapping

- Likely backend files.
- Likely frontend files.
- Likely CSS files.
- Required tests.
- Required screenshots.
- Known risks.

13. QA Matrix

- Viewports.
- States.
- Routes/surfaces.
- Owner/member modes.
- Predefined regression checks.
- Pass/fail criteria.

14. Non-Goals

- Product changes not included.
- Backend contracts not touched.
- Database changes not required.
- Known deferred ideas.

## Acceptance Gate

A blueprint is ready for implementation only if Claude Code can answer these questions without guessing:

- What reusable system change is being requested?
- Where should it be implemented?
- What contract does it create or extend?
- How is predefined Verse behavior protected?
- What screenshots prove it works?
- What should be deferred?

