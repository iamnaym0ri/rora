# Aesthetic Mobile Messages, Explore, and Activity Polish Report

Date: 2026-06-03

## Scope

Polished three Aesthetic Verse mobile surfaces:

- Messages inbox and DM detail.
- Explore sticky search/tabs and search result overlay.
- Activity chronological notification grouping and full-width notification rows.

## Fixed

- Messages now defaults to DMs instead of Rooms in `rora-frontend/src/verses/aestheticPhone/AestheticPhoneMessages.jsx`.
  - Segment order is now DMs first, Rooms second.
  - The redundant "Private Messages" room-list row was removed.
  - Horizontal swipe support was added to switch between DMs and Rooms.
  - The empty DM state now fills the available phone content area instead of collapsing to fit content.

- DM detail now looks and behaves more like a polished chat surface.
  - Header shows peer/group avatar, name, and activity state.
  - Activity state supports active, idle, do-not-disturb, active-ago, and offline fallbacks from existing thread/presence fields.
  - Message rows now render as separate bubbles with clear self/other alignment.
  - DM and message pfps were enlarged.

- Explore now keeps controls steady while cards scroll.
  - Search and Content/Users controls are pinned in an internal Explore layout.
  - Discovery/trending cards scroll in a bounded body underneath the controls.
  - Search results now render in an overlay instead of pushing discovery cards around.
  - `@query` searches people; all other searches are content searches.
  - Content/Users labels are spaced around and centered.

- Activity notifications are now grouped in ordered recency buckets.
  - Groups are Hours, Days, Week, Months.
  - Events sort newest-first within buckets.
  - Notification rows span the full route width and read as chronological list rows.

- Visual regression coverage was extended in `rora-frontend/tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts`.
  - Covers DM default, removed private row, swipe segment switching, DM header/status/bubbles, Explore sticky controls/search overlay, and Activity recency groups/full-width rows.

## Partially Fixed

- None.

## Deferred

- No backend/API changes were made.
- No Supabase migrations were needed.
- Room chat endpoint behavior was preserved; only the entry point and visual polish changed.

## Audit Mismatches / Existing Risk

- The repository still contains many pre-existing modified and untracked files. This report only covers the Aesthetic phone files and visual test touched by this pass.
- Activity bucket labels are visually uppercased by existing CSS text-transform, while the logical bucket labels in React are title case.

## Verification

- `npx eslint src/verses/aestheticPhone/AestheticPhoneMessages.jsx src/verses/aestheticPhone/AestheticPhoneExplore.jsx src/verses/aestheticPhone/AestheticPhoneActivity.jsx`
  - Result: `0 errors`.

- `npm run test:visual -- tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts -g "messages default|dm detail|chat composer|explore keeps|activity groups"`
  - Result: `5 passed`.

- `npm run test:visual -- tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts`
  - Result: `23 passed`.
