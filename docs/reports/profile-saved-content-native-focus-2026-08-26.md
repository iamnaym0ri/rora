# Profile Saved Content: Compact Cards and Native Focus

Date: 2026-08-26

## Outcome

The Rora Main profile Saved section now presents saved Verse content as compact, wide strips instead of mounting full joined-feed cards in the profile timeline. Selecting a strip opens a focused overlay that preserves the joined-feed presentation model for media, Reader works, Showcase works, and text-only content.

The focus overlay exposes:

- Like with live server state updates.
- Comment count, comment loading, and a comment composer.
- Share through the existing Main share sheet.
- Owner-only Unsave, which removes the item from the Saved profile list after the server confirms deletion.
- View Inside Verse, using the packet's canonical content URL where available.

Reader and Showcase joined-feed cards now also expose the shared recipe action bar. This closes the only known joined-feed gap where eligible content packets carried a save action but the renderer intentionally hid it.

## Audit findings

### Saved storage and projection

`saved_content` already uses a content-agnostic identity (`content_id` plus `content_type`) and stores the source Verse coordinates, author snapshot, navigation target, and media snapshot. No database change was required.

The frontend `buildSavePayload` already persists a bounded V2 packet snapshot containing:

- Verse and recipe identity.
- Content identity and semantic kind.
- Native text, media, statistics, and actions.
- Renderer hints.
- Navigation target.
- Canonical `enterVerseUrl`.

The profile API returns that snapshot without flattening it into a Main-native post. This is sufficient for current and future joined-feed packet types.

### Previous UI contradiction

The Saved profile implementation reconstructed the packet correctly, but immediately mounted the full recipe renderer. Its `onOpenOverlay` callback was wired to navigation, so clicking media left the profile instead of using a focus overlay.

Reader and Showcase packets included the same like/comment/save/share/enter actions as other joined-feed packets, but their renderer shells used `showActions={false}`. As a result, these two content types were technically save-capable in the packet contract but offered no save control in the joined feed.

### Deep-link behavior

The joined-feed service already emits exact canonical links:

- Reader and Showcase use the native `work` query coordinate.
- Collection Atlas, Discovery Loop, aesthetic, and generic post-backed recipes use `focusPostId`.
- Self-Verses use their instance slug and manifest `defaultSurface`.

The old Saved fallback always constructed `focusPostId`, which was not canonical for Reader or Showcase. The new resolver uses the stored `enterVerseUrl` or `enter_verse` action first and only constructs a fallback when older saved rows lack those fields. Recipe-aware fallback uses `work` for Reader and Showcase and `focusPostId` for other post-backed recipes.

## Implemented changes

### Fixed

- Added compact, low-height saved strips with cover media, author, Verse attribution, saved time, title, and multi-media count.
- Added image and video previews with a text-native fallback for content without media.
- Added a focused overlay that reuses joined-feed overlay classes and presentation conventions.
- Added media carousel navigation and video playback in focus mode.
- Added native Reader long-form focus and Showcase metadata presentation.
- Added functional like, comment, share, owner-only unsave, and View Inside Verse controls.
- Added guest interaction gating through the existing profile authentication prompt.
- Added same-origin validation before navigating to a stored Verse link.
- Restored action bars on Reader and Showcase joined-feed cards, making their save controls reachable.
- Added responsive card and overlay behavior for phone layouts.

### Privacy and authorization behavior

- Existing profile `saved_content_visibility` remains the outer gate for whether another viewer receives the Saved section. This task did not broaden that field.
- Unsave is rendered only when `viewer.id` matches the profile owner's `userId`. A friend who is allowed to view the Saved section cannot mutate the owner's saved collection.
- Like and comment operations continue through the existing authenticated feed endpoints, so Verse membership and content policy checks remain server-enforced.
- View Inside Verse does not bypass Verse access. It only navigates to the canonical Verse route, where the Verse runtime applies its normal access policy.

### Legacy compatibility

Older saved rows without a V2 packet snapshot still receive a compact card, interaction endpoint fallback, and recipe-aware navigation fallback when enough identity data exists. Native recipe metadata that was never stored cannot be reconstructed; those rows use the generic text/media focus presentation.

### Deferred

- The saved snapshot remains intentionally bounded and is not automatically refreshed whenever the source content's caption or aggregate counts change. Live interactions update the open card state, while a fully source-refetched Saved API would be a separate data-contract change.
- Reply, edit, and delete controls are not duplicated inside the Saved focus overlay. The requested comment action supports reading and posting top-level comments; complete thread management remains available inside the Verse and on joined-feed surfaces that already implement it.

## Files

- `rora-frontend/src/main/profileLibrary/ProfileVerseLibrary.jsx`
- `rora-frontend/src/main/profileLibrary/SavedContentFocusOverlay.jsx`
- `rora-frontend/src/main/profileLibrary/savedContentPresentation.js`
- `rora-frontend/src/main/profileLibrary/__tests__/savedContentPresentation.contract.mjs`
- `rora-frontend/src/main/components/renderers/RecipePacketCards.jsx`
- `rora-frontend/src/main/main.css`

## Verification

Passed:

- `node src/main/profileLibrary/__tests__/savedContentPresentation.contract.mjs`
  - Packet rehydration.
  - Media preservation.
  - Interaction endpoint derivation.
  - Canonical URL precedence.
  - Reader/Showcase `work` fallback.
  - Collection/Discovery-style `focusPostId` fallback.
  - Reader/Showcase action-bar exposure.
  - Required focus controls.
- Targeted ESLint over the changed frontend modules.
- `npm run build -- --emptyOutDir=false`
  - Vite production build completed successfully.
  - The configured prebuild Command Panel contract suite passed, including 9,400 freeze checks.
- `node backend-logic/roraArch/contracts/__checks__.js`
  - 23 checks passed, 0 failed, 1 environment-dependent service wiring check skipped because `SUPABASE_URL` was not present in that command environment.
- `git diff --check`

No database migration or backend request/response contract change was needed.

