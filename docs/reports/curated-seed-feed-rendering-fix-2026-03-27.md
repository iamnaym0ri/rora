# Curated Seed Feed Rendering Fix

Date: 2026-03-27

## Scope

This pass fixed the Aesthetic Verse curated seed rendering path described in `docs/parkingLot.md`.

The work stayed within the feed normalization and renderer layers. It did not reopen moderation architecture.

## Root Cause

The problem was split across both backend and frontend.

### 1. Backend seed feed normalization was too weak

Curated seed items were blended into the feed with a minimal object shape. They did not ship an explicit editorial identity, and their media normalization did not consistently prefer the strongest renderable image source.

More importantly, the blend path accepted seed rows before validating that they actually had a renderable image payload. That allowed malformed or incomplete seed rows to enter the feed.

### 2. Frontend seed detection was too narrow

The feed renderer only treated an item as a curated seed when a very small set of fields was present. Partial seed-like rows could therefore fall through the normal post path and inherit the normal post username fallback, which is where the `@anon` symptom came from.

### 3. Curated presentation was incomplete

Even when a seed item was recognized correctly, the feed card did not render an explicit `Rora / @rora` editorial identity. The card looked like a special-case media tile, not like deliberate Rora-curated content.

## Fixed

### 1. Seed items now normalize to an explicit editorial identity

The backend seed feed item builder now emits presentation fields for curated assets:

- `contentOrigin = "editorial_seed"`
- `displayName = "Rora"`
- `displayHandle = "@rora"`
- `isSystem = true`
- `author = { name: "Rora", username: "rora", handle: "@rora", isSystem: true }`

This prevents curated items from relying on any normal-post author fallback.

Files:

- `backend-logic/verseArch/verseService.js`

### 2. Seed media is now normalized from the strongest available source

The backend now resolves curated seed media in this order:

1. mirrored storage object URL
2. explicit `image_url`
3. image-like fields from provider `source_payload`
4. `thumb_url`

The resolved media is emitted as a normalized `media` array and the primary feed cover now prefers the main image over the thumbnail.

This aligns seed items more closely with what the feed card expects instead of leaving the card to infer image fields ad hoc.

Files:

- `backend-logic/verseArch/verseService.js`

### 3. Invalid curated rows are filtered before blending

The curated blend path now rejects seed rows that do not have a renderable image payload before they are scored and inserted into the feed. The blended asset list is also filtered again after feed-item normalization.

This means malformed curated rows no longer consume curated blend slots and no longer show up as ghost or blank cards.

Normal posts remain in the feed; invalid curated rows are skipped instead of replacing good cards.

Files:

- `backend-logic/verseArch/verseService.js`

### 4. Frontend seed recognition now handles seed-like rows robustly

The frontend feed adapter now recognizes curated seed items using a broader set of shape clues, including:

- `contentOrigin/content_origin`
- `seedAssetId/seed_asset_id`
- `assetId/asset_id`
- `entity_type = seed_asset`
- `content_kind = seed_asset`
- `postType/post_type = editorial_seed`

That closes the gap where partially shaped curated rows could fall through into the normal post renderer and show `@anon`.

Files:

- `rora-frontend/src/blocks/features/feedBlock.jsx`

### 5. Frontend seed media is normalized into the exact card shape

The feed adapter now builds curated seed items with:

- normalized `coverUrl`
- normalized `imageUrl`
- normalized `thumbUrl`
- normalized `media[]`
- explicit curated author/display fields

If the frontend cannot derive a renderable curated cover, it drops that curated row instead of rendering a broken card.

Files:

- `rora-frontend/src/blocks/features/feedBlock.jsx`

### 6. Curated cards now render as intentional Rora-owned content

The Aesthetic Verse feed card now renders curated seed items with a clear editorial identity:

- `Curated by Rora` badge
- `Rora`
- `@rora`
- attribution/source line

This makes curated items read as editorial content instead of fake anonymous user posts.

Files:

- `rora-frontend/src/blocks/features/feedBlock.jsx`
- `rora-frontend/src/verse.css`

## Before / After

### Before

- some curated items could be interpreted as normal posts
- those rows could inherit the normal post author fallback and show `@anon`
- some seed rows entered the blend without a guaranteed renderable image
- cover selection could still prioritize a weaker thumbnail path
- curated cards lacked a strong Rora-owned presentation

### After

- curated feed items normalize to explicit `Rora / @rora` identity
- curated cards no longer depend on normal post author fallback
- backend blend only inserts curated rows with renderable media
- cover selection prefers the primary resolved image
- invalid curated rows are skipped before they can occupy curated blend space
- curated cards now read as intentional editorial content

## Partially Fixed

### 1. No live browser session verification was performed in this pass

The backend normalization and frontend render path are now corrected and both verification commands passed, but this pass did not include a live browser walkthrough against a populated Aesthetic Verse feed.

That means the code-level fix is in place, but final visual confirmation against production-like seed rows still depends on runtime data.

## Deferred

### 1. No larger feed composition retuning beyond malformed-row rejection

This pass fixed malformed curated-row admission and presentation, but it did not retune the broader aesthetic feed mix policy beyond that.

The existing curated share and insertion cadence are unchanged.

## Audit Mismatch

### 1. No audit mismatch found for this rendering issue

This bug lived in feed normalization and card rendering, not in moderation, auth, or audit persistence.

## Files Changed

- `backend-logic/verseArch/verseService.js`
- `rora-frontend/src/blocks/features/feedBlock.jsx`
- `rora-frontend/src/verse.css`

## Acceptance Summary

- curated items now normalize with explicit `Rora / @rora` identity
- the feed renderer now treats seed items intentionally instead of letting them fall into normal post assumptions
- curated images now resolve from a stronger media normalization path
- malformed curated rows are skipped before blending
- normal post density remains stable when curated rows are invalid because invalid curated rows are no longer admitted into the blended curated set

## Verification

Verified with:

- `npm --prefix backend-logic run check:syntax`
- `npm --prefix rora-frontend run build`

Results:

- backend syntax verification passed, including `verseArch/verseService.js`
- frontend production build passed successfully
