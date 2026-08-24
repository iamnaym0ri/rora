# Rora Main Verse publication controls — implementation report

Date: 2026-08-24

## Outcome

Rora Main no longer exposes its native tweet/post composer. Authored self-Verses are the Profile content model, and each published Verse card now has owner-only controls for Profile audience, archive, and removal.

The publication controls intentionally do **not** mutate the Verse lifecycle. Archiving/removing a Profile card leaves the Verse and all Verse-native content intact in Verse Hub.

## Fixed

### Main posting retirement

- Removed the desktop and phone `Post` action from `MainShell`.
- Unmounted `MainComposerOverlay` from the Main shell, so the old composer has no reachable production surface.
- Removed tablet `Create on Main` actions from Feed, Messages, Profile, and Verse Hub.
- Added a rollout guard that hides any stale `Create on Main` action supplied by a concurrently changing section.
- Renamed the Profile count from `Content` to `Verse posts`.

### Owner controls on Verse posts

- Added an ellipsis button opposite the creator identity on owner-viewed Verse cards.
- Added a Rora Main-native modal on desktop and bottom sheet on phone.
- Audience choices:
  - Match Verse access
  - Everyone
  - Friends only
  - Only me
- Audience choices that would exceed the Verse's canonical access are disabled in the UI and rejected by the database.
- Archive and Remove from Main use a confirmation state that explicitly says the underlying Verse is preserved.
- Successful archive/removal removes the card immediately and updates the visible Verse-post count.

### Profile publication authority

Added `profile_verse_publications`, keyed by concrete `verses.verse_id`:

- `audience`: `public | friends | self`
- `follows_verse_visibility`: inherited vs explicit Profile audience
- `status`: `published | archived | removed`
- owner and timestamps

Every existing owned self-Verse was backfilled as published. A trigger creates a publication row for future self-Verses and keeps inherited audiences aligned when canonical Verse visibility changes.

Default mapping:

| Verse access | Default Profile audience |
| --- | --- |
| public | everyone |
| unlisted | friends only |
| invite-only | friends only |
| private/other | only me |

Profile audience may narrow this default but never widen it.

### API and projection

- Added owner-only `PATCH /rora/main/profile/verses/:verseId/publication`.
- Added Zod validation and the existing Main rate-limit pattern.
- Profile aggregation now joins publication state and filters by viewer relation:
  - owner: every published audience
  - friend: public + friends
  - outsider/guest: public only
- Profile Verse comment/like endpoints now recheck the Profile publication audience, not merely canonical Verse membership.

## Security verification

The production database migration was dry-run inside a rollback transaction, then applied live using `backend-logic/.env` as required by repository policy.

Live state after backfill:

- 56 owned self-Verses
- 56 publication rows
- 56 published
- 56 following Verse visibility initially

Live rollback proofs passed:

- archiving a Profile post leaves `verses.status` unchanged;
- a restricted Verse cannot be widened to an everyone Profile post;
- RLS exposes only the authenticated owner's rows;
- authenticated clients cannot insert fabricated publication rows;
- authenticated clients cannot hard-delete publication rows.

The database trigger also makes `verse_id` and `owner_user_id` immutable and derives owner authority from the canonical Verse row.

## Verification

- `node tests/profileVerseLibrary.contract.mjs` — passed.
- Backend syntax checks for the service, schema, and controller — passed.
- Focused ESLint for `ProfileVerseLibrary`, `MainShell`, and `MessagesSection` — passed.
- `npm run build` — passed (2,422 modules transformed).
- Temporary Playwright fixture — 2/2 passed:
  - desktop owner settings modal at 1440×1000;
  - phone bottom sheet/remove confirmation at 390×844.
- Both screenshots were inspected for clipping, overflow, hierarchy, and action placement; the temporary fixture was removed afterward.

## Partially fixed / deferred cleanup

- The old composer source modules and backend Main-content endpoints remain dormant for backward compatibility with historical data, saved references, shares, and request contracts. They are no longer mounted or reachable from Rora Main UI.
- `OverviewSection.jsx` is being changed concurrently by another agent. Its stale tablet `Create on Main` source node was not edited here; it is globally hidden and cannot open a composer because `MainComposerOverlay` is no longer mounted. Source removal should be folded into the Overview owner's final pass.
- Restoring an archived/removed Profile publication from Verse Hub is supported by the publication model (`status: published`) but a Verse Hub restore control was outside this Profile-focused request.

## Audit wording decision

“Delete from Rora Main” is implemented as `removed`, not deletion of the Verse. This matches the requirement that the Verse remain accessible through Verse Hub and avoids destructive ambiguity.

## Migration state

`backend-logic/scripts/sql/2026-08-24_profile_verse_publications.sql` is already applied to the live production database. There is no pending migration for this change.
