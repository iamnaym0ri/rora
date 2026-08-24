# Rora Main Joined-Verse Recipe Feed Realignment

Date: 2026-08-24  
Scope: Rora Main → Joined-Verse Feed only  
Friends Corner: intentionally unchanged

## Outcome

The Joined-Verse Feed now treats a user-created Verse as an exact Verse
instance and treats its recipe as the content-presentation authority. The feed
no longer assumes that predefined Verse keys are the only meaningful origin or
that every media packet should render as an Aesthetic tile.

The first supported native Main renderer families are:

- `reader` → Reader work
- `showcase_wall` → Showcase work
- `collection_atlas` → Atlas entry
- `discovery_loop` → Discovery signal
- predefined `aesthetics` → existing Aesthetic media/post presentation
- unknown future post-backed recipes → safe generic Verse card

The following recipes are deliberately excluded from the scrolling feed:

- `channel_hub` → communication/room surface
- `hearth` → presence surface
- `open_hours` → timed ritual surface

This follows the current recipe catalog. These products are places a member
enters and participates in; flattening their messages, traces, or ritual
responses into generic feed posts would erase their product model.

## Architecture audit

### Audit mismatch discovered

The backend was not completely limited to predefined Verses as the old UI made
it appear. `planJoinedVerseFeedQuery` already scopes self-Verse post reads by
`rora_posts.verse_id`, which is the correct instance-native coordinate.

The outdated boundary was the projection and presentation after the query:

1. Packet identity was still dominated by legacy `verse_type`.
2. Recipe identity and Feed V2 semantic columns were not projected for Main.
3. The Main renderer registry knew only Aesthetic, Tech, and generic cards.
4. `FeedSection.isTileEligible` sent any image/slideshow to
   `JoinedVerseMediaTile` before recipe-native renderer selection.
5. The UI interleaved individual packets using a legacy default/other pattern
   instead of grouping exact Verse instances and content kinds.

### Preserved architecture

- Existing `packets`, cursor, `hasMore`, action, moderation, save, privacy, and
  deep-link fields remain intact.
- Predefined Verse behavior remains supported for compatibility.
- Self-Verse routing still uses the exact slug/Verse ID and never routes through
  `/verse/aesthetic_club`.
- Main uses Main-owned renderers. It does not mount Verse runtime components in
  the Main feed.
- No database migration or service-signature replacement was required.

## Fixed

### Recipe-aware backend projection

Added a Joined-Verse recipe contract that declares:

- whether the recipe participates in the scroll feed;
- its recipe-native semantic content kind;
- its Main renderer identity;
- bundle vocabulary and layout;
- its non-feed exclusion reason when applicable.

Each self-Verse packet now additionally carries:

- exact `verseId`;
- self-Verse `slug`;
- `templateKey` as compatibility lineage, not identity;
- `recipeKey`;
- `isSelfVerse`;
- recipe-native `contentKind`;
- sanitized recipe content projection;
- Feed V2 `contentFamily`, `layoutFamily`, `focusMode`, and
  `compositionMode`;
- bundle/presentation hints.

Recipe-specific projections reuse the existing Reader, Showcase, Collection
Atlas, and Discovery Loop metadata projectors. The new native projection does
not copy arbitrary recipe metadata into its trusted display object.

### Communication-only exclusion

The query plan now removes joined self-Verse IDs whose recipes explicitly do
not belong in a scrolling content feed. This is performed before the
`rora_posts` query. Unknown recipes remain eligible and safely degrade to the
generic renderer so a future post-backed recipe is not silently hidden.

### Deterministic bundling

Packets are grouped by:

```text
exact Verse instance (verseId, or predefined key) + recipe-native content kind
```

The bundle sequence is deterministic:

1. Every available Verse/content group contributes up to four items.
2. When multiple groups still have items, they continue in round-robin chunks
   of up to four.
3. When only one group remains, all of its remaining packets collapse into one
   remainder bundle.

This implements the requested transition behavior. With ten Aesthetic posts,
two Reader works, and three Showcase works, the sequence is:

```text
Aesthetic 4 → Reader 2 → Showcase 3 → Aesthetic remainder 6
```

The default self-Verse is prioritized by `verseId`, preventing sibling
self-Verses that share `aesthetic_club` from collapsing into the same default
bucket.

### Full-width native bundle UI

The former desktop masonry columns were replaced by a vertical list of
full-width bundle sections. Every section includes:

- the exact Verse name;
- the recipe/content label;
- the number of items in the bundle;
- an Open Verse action;
- a layout suited to that content family.

Main-owned native cards now preserve the distinct content shape:

- Reader: quiet, single-column, text-first archive work with title, excerpt,
  topic, reading time, and reference count.
- Showcase: artwork-first gallery plate with title, statement, medium, year,
  series, credits, and featured state.
- Collection Atlas: vellum-style source plate with section, source stamp,
  note, tags, and attachments.
- Discovery Loop: media-first signal with prompt/drop context, caption, media
  type, and tags.

Native cards retain like, save, share, author, and exact Verse-entry actions.
The existing Aesthetic tile and its inline comments/media behavior remain in
place inside Aesthetic bundles.

### Responsive behavior

- Desktop bundles consume the feed body's available width.
- Native gallery/atlas/discovery and Aesthetic bundle contents use two columns
  where space permits.
- Reader remains one column.
- All bundles and card grids collapse to one column on phone.
- Legacy `.main-joined-grid` breakpoint hooks remain as compatibility classes,
  while their geometry is overridden to one full-width bundle column.

## Partially fixed

- Exact per-instance Design Studio paint/token projection is not yet part of
  the Main content packet. The cards preserve each recipe's native information
  architecture and visual family, but they do not clone the full Verse runtime
  or every owner-selected theme token.
- Reader/Showcase/Atlas/Discovery comment counts link back into the exact Verse
  for discussion. The Aesthetic card keeps its existing inline Main comments.
  A shared recipe-neutral inline discussion shell is a separate follow-up.
- The endpoint still uses one global recency cursor over `rora_posts`. Raising
  the initial Main request from 14 to 30 packets gives bundling more useful
  source diversity; older recipe content appears as pagination appends and the
  complete loaded set is re-bundled. A server-side per-instance cursor fan-out
  would be a later ranking/fairness project, not required for this contract
  migration.

## Deferred by design

- Friends Corner realignment.
- Rendering Channel Hub messages, Hearth traces/drops, or Open Hours ritual
  responses in Main.
- Personalized cross-recipe ranking.
- Database migrations.

## Files

Backend:

- `backend-logic/roraArch/contracts/joinedVerseFeed.js`
- `backend-logic/roraArch/contracts/contentPacket.js`
- `backend-logic/roraArch/contracts/rendererRegistry.js`
- `backend-logic/roraArch/services/contentDeliveryService.js`
- `backend-logic/tests/joinedVerseFeedRecipeContract.mjs`

Frontend:

- `rora-frontend/src/main/feed/joinedVerseBundles.js`
- `rora-frontend/src/main/components/renderers/RecipePacketCards.jsx`
- `rora-frontend/src/main/contracts/contentPacket.js`
- `rora-frontend/src/main/contracts/rendererRegistry.js`
- `rora-frontend/src/main/sections/FeedSection.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/tests/visual/joined-verse-recipe-feed.spec.ts`

## Verification

Passed:

- `node backend-logic/tests/joinedVerseFeedRecipeContract.mjs`
  - 20/20 assertions
- Backend syntax checks for the new contract, packet contract, renderer
  registry, and content delivery service
- ESLint for all new frontend modules and changed contracts
- ESLint for `FeedSection.jsx` with only the repo's pre-existing unused-variable
  rule disabled; all other rules passed
- Vite production build
  - 2,439 modules transformed
  - build completed successfully
- New Playwright mixed-recipe feed test
  - desktop 1440×900
  - phone 390×844
  - full-width containment and no horizontal overflow
  - native Reader, Showcase, Atlas, and Discovery cards present
  - dominant Aesthetic remainder present
- Existing `mobile-feed-phase2` suite
  - six scenarios passed on the first run
  - the remaining comments/friends-sheet scenario exposed an existing static
    “Open comments” accessible name while open; the label now toggles to “Close
    comments,” and the targeted regression passed

## Audit mismatch / remaining lint note

Direct lint of the whole existing `FeedSection.jsx` still reports four unused
legacy internal-share bindings (`shareTargetsError`, `sharingFriendId`,
`loadShareTargets`, and `sharePacketToFriend`). They predate this feed
realignment and belong to an already-retired in-file share-to-friend modal while
the section now mounts `ShareSheetModal`. They were not removed here because
that would broaden this task into the share/friends path. All newly added code
and all other `FeedSection` lint rules pass.

