# Overview Verse Membership Widget — UI/UX Redesign Report

**Date:** 2026-08-25  
**Scope:** Rora Main → Overview → selected Verse membership widget  
**Source handoff:** `docs/reports/verse-membership-widget-handoff-2026-08-24.md`

## Outcome

The first-pass selected-membership panel has been rebuilt as one cohesive Verse
membership widget. It now answers the intended question—what the selected Verse
is and what the viewer is inside it—without recreating the Verse's native UI or
bringing back the retired Profile / Feed / Activity tabs.

The payload v2 contract and Overview relationship-action boundary remain intact.
This pass primarily changes composition and presentation, with one frontend
payload-normalization correction for unmeasured counts.

## Fixed

### 1. Widget composition and hierarchy

- Replaced the flat sequence of similarly styled rows with three visibly distinct
  layers:
  - the Verse masthead and visibility;
  - live Verse structure/content facts;
  - the viewer's Verse identity and membership record.
- Added an adaptive masthead:
  - Verses with art receive an image-led hero;
  - Verses without art receive a deliberately compact neutral header with a
    subtle grid and monogram, instead of a large empty placeholder.
- Retained each Verse's supplied native title font through `identity.fontClass`.
- Added recipe, visibility, role, default, dormant, and muted affordances without
  duplicating payload data.
- Reworked the body into a responsive two-column identity/record composition on
  wide surfaces and a single-column composition on narrow surfaces.
- Kept the body as the only scrolling region and kept the relationship action
  dock pinned.

### 2. Membership identity clarity

- `isPublicFace` is now explicit rather than being encoded only in a heading:
  - **Your Verse identity / Public face** when the Verse presents the identity;
  - **Your membership identity / Private record** when it does not.
- Added an avatar fallback for identity rows without Verse-specific imagery.
- Clamped long bios to prevent them from displacing membership information.
- Retained optional subaccount statistics, while visually de-emphasizing measured
  zero values.

### 3. Role-gated information presentation

- Kept role authorization in the backend payload. The widget only groups rows
  that have already passed the payload gate.
- Separated ordinary membership facts from operational rows.
- Owner operational counts are now presented in a locked, tinted
  **Owner-only signals** area with the explanation **Only visible to permitted
  roles**.
- Correct, measured zeroes remain visible and are phrased visually as a clear
  state rather than looking like missing/broken data.

### 4. Controls and attention

- Added consistent icons and stronger primary/neutral/destructive treatment to
  payload-supplied relationship controls.
- Separated destructive controls from the normal relationship group.
- Preserved the architectural rule that Overview may change the viewer's
  relationship to a Verse but may not mutate Verse content.
- Attention rows still call `onOpen?.(row)` and navigate with **Open in Verse**;
  the widget contains no direct HTTP writes.

### 5. Loading and unavailable states

- Replaced the temporary empty sentence shown during a selected Verse payload
  load with a widget-shaped skeleton.
- Rebuilt the unavailable state and retained the contract hook
  `data-role="verse-membership-unavailable"`.
- Fixed positioning of the overflow back control in the unavailable state.

### 6. Payload display correctness

- Corrected `compactCount(null)` and `compactCount("")` so unmeasured values stay
  absent. Previously JavaScript's `Number(null) === 0` could turn a missing
  measurement into a confident displayed zero.
- Public, unlisted, and invite-only memberships now receive semantically matching
  visibility icons.

### 7. Orbit slot audit

- Confirmed each edit selector mutates only its own positional draft entry.
- Confirmed already-assigned subaccounts cannot be duplicated into another slot;
  moving one requires emptying its current position first.
- Confirmed intentionally empty positions remain empty rather than being filled
  from overflow.
- Confirmed the backend accepts the complete layout, writes retained assignments
  before clearing omitted ones, and scopes every update to the current user.
- Tightened the orbit poster rule: a slot now uses the Verse hero image only.
  If no hero exists, it uses the shared radial black-grey bed and does not borrow
  the full Verse background image.

### 8. Recipe-native widget fields

- Added `identityMetricKeys` to the membership payload as an explicit recipe
  capability declaration.
- Channel Hub, Reader, and Showcase Wall declare no inherited subaccount
  scoreboard, so legacy Posts, Boards, Followers, and Following fields are
  completely absent from their widgets.
- Reader and Showcase also suppress inherited profile bios because those recipes
  declare no member-facing profile surface.
- Legacy predefined Verses retain their existing social counters.
- Unknown future self-recipes fail closed with no inherited Aesthetic metrics;
  a new recipe must opt into a metric deliberately.
- Added `ownerSignalKeys` for the role-gated operational block. Channel Hub no
  longer inherits post growth, while Reader and Showcase no longer inherit the
  Channel Hub access-request queue.

## Responsive evidence

The live Overview was checked with both member and owner payloads, including a
neutral no-hero Verse and the tablet detail modal.

- [Member widget](overview-membership-widget-redesign-2026-08-25-evidence/member-widget.png)
- [Member Overview](overview-membership-widget-redesign-2026-08-25-evidence/member-overview.png)
- [Owner widget, neutral hero](overview-membership-widget-redesign-2026-08-25-evidence/owner-widget.png)
- [Owner Overview](overview-membership-widget-redesign-2026-08-25-evidence/owner-overview.png)
- [Tablet detail modal](overview-membership-widget-redesign-2026-08-25-evidence/tablet-modal.png)
- [Channel Hub widget](overview-membership-widget-redesign-2026-08-25-evidence/channel-hub-widget.png)
- [Reader widget](overview-membership-widget-redesign-2026-08-25-evidence/reader-widget.png)
- [Showcase widget](overview-membership-widget-redesign-2026-08-25-evidence/showcase-widget.png)

## Verification

- Targeted frontend ESLint:
  - `VerseMembershipWidget.jsx`
  - `verseCardData.js`
  - `OverviewSection.jsx`
  - **Passed**
- `npm run test:overview-membership`
  - **50/50 passed**
- `npm run test:overview-poll`
  - **11/11 passed**
- `npx vite build`
  - **Passed**, 2,425 modules transformed
  - Existing large-chunk warning remains; it is not introduced by this widget.
- Live visual recon:
  - member/art state: **passed**
  - owner/no-art state: **passed**
  - tablet modal: **passed**
  - Channel Hub native facts and owner signals: **passed**
  - Reader native facts and owner signals: **passed**
  - Showcase Wall native facts and owner signals: **passed**

## Partially verified

- Attention rows are structurally rendered and contract-tested, but the live
  account still has no non-zero moderation/access attention payload to exercise.
- The loading and unavailable states are implemented and covered by the same
  component contract, but the live deployment did not naturally produce an
  unavailable Verse during recon.

## Deferred

- Phone Overview remains on its existing separate presentation path. The source
  handoff explicitly identified that work as a port rather than part of this
  desktop/tablet widget redesign.
- Native Verse content previews remain intentionally outside the Overview
  membership widget; the **Enter** action is the route to the Verse itself.

## Audit mismatches

- None found between the v2 payload contract and the redesigned widget.
- No database migration was required.
