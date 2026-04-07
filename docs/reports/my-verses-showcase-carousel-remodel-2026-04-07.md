# My Verses Showcase Carousel Remodel Report

Date: 2026-04-07T21:06:05Z

## Summary

Implemented a front-end and supporting contract pass so user-created verses can define a dedicated `showcase` payload during verse creation and render inside `My Verses` as a carousel-style showcase surface instead of a card grid.

The new owned-verse surface now uses explicit builder fields for:

- title above the hero image
- right-rail description
- hero image
- full-screen background image
- up to 4 right-rail stats

Multiple owned verses now cycle through a single showcase view with shared next/previous, swipe, wheel, keyboard, and dot navigation using the same carousel interaction model already used by the predefined verse hub surface.

## Fixed

### 1. Builder contract for owned showcase content

Added `builder_config.showcase` support to the aesthetic club template schema with:

- `title`
- `description`
- `heroImageUrl`
- `backgroundImageUrl`
- `stats`

This formalizes the user-set fields needed for the new `My Verses` showcase UI.

### 2. Owned verse payload exposure

Aligned both user-created verse payload paths with the new showcase fields:

- local discover projection now exposes `builder_config.showcase`
- live production RPC `public.get_my_verses(bigint)` was updated directly to return:
  - `tagline`
  - `description`
  - `showcase`
  - `accent_color`
  - `hero_type`
  - `hero_value`

This was necessary because `My Verses` is backed by the RPC, not the discover query.

### 3. Moderation coverage for new public-facing fields

Extended verse identity moderation to cover:

- `showcase.title`
- `showcase.description`

This applies on both create and admin config update paths.

### 4. Verse creator explicit showcase fields

Added a new `My Verse carousel setup` section in the creator flow with explicit inputs for:

- carousel title
- carousel description
- carousel hero image URL
- carousel background image URL
- four stat rows

Also added a live preview of the owned-verse showcase shell so the creator can see the resulting title, hero, background, description, and stat rail before submit.

### 5. My Verses UI remodel

Replaced the owned verse card grid with a showcase carousel layout that matches the requested interaction model:

- title above the hero rectangle
- hero rectangle on the left
- description box on the right
- stats box below the description
- full-screen background driven by the active owned verse
- smooth hero image transitions using the existing hero preload/crossfade flow
- next/previous arrows
- dot navigation
- swipe, wheel, and keyboard carousel stepping

### 6. Legacy fallback behavior

Older verses that do not yet have `builder_config.showcase` still render by falling back to existing verse data:

- title falls back to verse name or slug
- description falls back to description/tagline
- hero/background fall back to the verse hero image
- stats fall back to derived member/room/like/activity values

This prevents existing owned verses from rendering blank after the new showcase UI ships.

## Partially Fixed

### 1. Post-create editing surface

The create flow now captures the new showcase fields, and the backend update/moderation path accepts them, but this pass did not add dedicated owner-panel controls for editing showcase title/description/background/stats after creation.

Impact:

- newly created verses can be configured correctly from the build flow
- older verses without showcase data still render through fallbacks
- a later pass is still needed if the owner panel should expose these showcase fields directly

## Deferred / Runtime Gap

### 1. Live browser confirmation

I did not run a manual live-browser pass that creates multiple new verses and verifies:

- full-shell background swapping across owned verses
- right-rail content changing in sync with the carousel
- hero/title/description/stat updates during manual next/previous interaction

This implementation is build-verified, not live-browser-verified.

### 2. No live owned verse currently using showcase data

I verified the production `get_my_verses(bigint)` payload shape now includes the new owned-verse keys, but there is currently no active non-predefined verse row in production with `builder_config.showcase` populated.

Impact:

- the transport contract is live and ready
- existing verses still render through the fallback path
- a new verse needs to be created with the new builder flow to fully prove configured showcase values end-to-end

## Verification

Ran:

- `node --check backend-logic/verseArch/verseService.js`
- `node --check backend-logic/verseArch/verseModel.js`
- `node --check backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
- `cd rora-frontend && npm run build`
- live SQL update of `public.get_my_verses(bigint)` using backend `.env` credentials
- live `pg_get_functiondef` readback for `public.get_my_verses(bigint)`
- live payload check against `public.get_my_verses(28)` confirming owned rows now include:
  - `showcase`
  - `hero_type`
  - `hero_value`
  - `accent_color`
  - `tagline`
  - `description`

Results:

- backend syntax checks passed
- frontend production build passed
- live RPC definition updated successfully
- live owned payload shape verification passed
- Vite still reported the existing large chunk warning; no new build blocker was introduced

## Files Changed

- `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `rora-frontend/src/pages/VerseCreatorFlow.jsx`
- `rora-frontend/src/index.css`
- `rora-frontend/src/main/sections/VersesSection.jsx`
- `rora-frontend/src/main/main.css`

## Final Status

Implemented for creation-time configuration and owned-carousel rendering.

Remaining follow-up if desired:

- add showcase editing controls to the verse owner/admin panel
- run a manual multi-verse live-browser validation pass
