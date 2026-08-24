# Rora Main Profile — Verse Library Realignment

Date: 2026-08-24

## Outcome

Rora Main Profile no longer treats Main-native tweets and image posts as the profile owner's primary content. The authenticated and public Profile aggregates now project the owner's active, self-created Verse instances as `profile_verse_library_v1` content. The existing profile header, activity cards, connector detail, friends activity, and responsive shell remain in place.

## Fixed

### Profile content is now an authored Verse library

- The aggregate reads `verses.owner_user_id`, not predefined Verse metadata or Main-native `rora_posts`.
- Only active, non-predefined Verse instances are eligible.
- Pagination uses the concrete `verse_id`, so two Verse instances built from the same recipe never collapse together.
- Each projected item includes slug, authored name/tagline/description, template and recipe identity, default surface, visibility, hero/background/accent/palette, member count, engagement counts, viewer-like state, and recent comment previews.
- `publicCounts.contentCount` now represents the number of Verse cards visible to the current viewer.
- The content tab is titled `<username>’s Verse library`.

### Visibility aligns with the existing self-Verse system

No parallel per-profile visibility flag was introduced. The canonical Verse visibility controls the profile projection:

| Verse visibility | Owner | Friend | Outsider / guest |
| --- | --- | --- | --- |
| `public` | Visible | Visible | Visible |
| `unlisted` | Visible | Visible | Hidden |
| `invite_only` | Visible | Visible | Hidden |
| `private` (forward-compatible) | Visible | Hidden | Hidden |

The existing whole-profile privacy gate remains authoritative. Direct engagement endpoints additionally recheck block state and Verse access on every request.

### Verse cards replace post/tweet cards

The new card presentation includes:

- a thin bordered shell and creator identity above the hero;
- a tall, full-width hero or palette fallback;
- Verse name, visibility, and tagline overlaid at bottom-left;
- cycling recent-comment preview at bottom-right;
- like, comment, and share controls with counts;
- an opposite-aligned **Preview Verse** control using the canonical preview route;
- smooth like feedback;
- an expanding inline comment and one-level reply thread;
- a comment composer using the same compact interaction pattern as the former Profile post UI.

Desktop, 900px, and 390px visual harness checks rendered two cards with no page errors. Measured card widths were 1014px at 1440px and 316px inside the deliberately padded 390px harness. The expanded discussion rendered its parent/reply hierarchy without overflow.

### Right rail is friends-only

Profile no longer transitions the right rail into post-viewer mode. Legacy post-focus code remains dormant for compatibility while the rendered rail stays on the friends list. Tablet and phone friends surfaces remain unchanged.

### Verse-level engagement

The following live Supabase objects were added and are recorded in the durable migration:

- `profile_verse_likes`
- `profile_verse_comments`
- `profile_verse_shares`
- `get_profile_verse_engagement_counts(integer[], bigint)`

All engagement rows reference the concrete `verses.verse_id` with cascade cleanup. RLS is enabled on all three tables. Authenticated users can manage only their own rows, and Verse comment reads/inserts enforce active self-Verse visibility, friendship/membership, and ownership rules. The aggregate RPC is executable by `service_role` only.

The comment parent trigger enforces same-Verse parents and one reply level at the database boundary.

### Internal and external Verse sharing

- Verse cards reuse the existing share sheet.
- External shares use the canonical Verse preview URL and are counted through the existing external-share endpoint with `contentType: "verse"`.
- Internal shares deliver a Verse-shaped DM/inbox payload rather than attempting to load a fake `rora_posts` row.
- Message clicks route Verse shares to the Verse preview.
- Inbox events with `route: "verse_preview"` route to the same preview surface.

### Saved content follows recipe-native Feed packets

New Feed saves retain a bounded `packet` snapshot inside the existing `saved_content.media_snapshot` JSONB column. Profile Saved resolves the packet's registered recipe renderer, so Reader works, Showcase works, Collection Atlas entries, Discovery Loop signals, and future registered packet types keep their Main-side native presentation.

Saved-item entry prefers the packet's canonical `enterVerseUrl`; otherwise it reconstructs an instance-aware slug/default-surface deep link. The Verse runtime remains responsible for join/access handling. Existing saved records continue to render through a generic snapshot fallback.

## Production migration status

Applied directly to the live production database using `backend-logic/.env`, as required by repository policy.

Verification after apply:

- all three engagement tables exist;
- RLS is enabled on all three tables;
- `authenticated` and `service_role` have the required table privileges;
- only `service_role` can execute the aggregate function;
- a transaction-scoped live proof recorded a like, parent comment, reply, and share, returned the correct aggregate/viewer-like state, rejected a nested reply, and rolled back;
- a transaction-scoped authenticated RLS proof showed a public Verse comment to an outsider, hid an invite-only Verse comment, rejected an outsider insert into the invite-only Verse, and rolled back.

No migration remains to apply for this implementation.

## Verification

Passed:

- `node tests/profileVerseLibrary.contract.mjs`
- syntax checks for the Main controller, Profile Verse service, Feed interaction service, and schema
- focused ESLint across the new Profile library and modified Main consumers
- production Vite build (`2444` modules transformed)
- existing Command Panel Phase 2 prebuild suite (`18/18` contract checks and `9400/9400` freeze checks)
- `git diff --check`
- desktop, mid-width, phone, and expanded-comment headless visual checks with zero page errors

The Vite build retains the repository's existing large-chunk warning; it is not introduced as a correctness failure by this change.

## Partially fixed

- Historical `saved_content` rows predate the recipe packet snapshot. They use the generic saved-card fallback and their stored `nav_target`. Newly saved Feed content renders natively. A lossless historical backfill is not possible where the old row omitted recipe payload fields.
- The new Profile discussion supports create, read, parent comments, and one-level replies. Editing/deleting comments and adding a dedicated moderation/report surface were not part of this requested Profile presentation pass.

## Deferred

- Main-native post/tweet tables and endpoints are retained for compatibility and other still-migrating surfaces; they are no longer the Profile library projection.
- The Main composer/post button was not removed because this request scoped the change to Profile.
- Overview was deliberately untouched because it is being changed by another agent.
- A dedicated public `/s/verse/:id/:slug` landing payload is unnecessary for the current card because the existing Verse preview route is already the canonical public destination. It can be added later if Verse-specific crawler/OpenGraph presentation is desired.

## Audit mismatches

- The live `verses` table has no creation timestamp. The library therefore orders by descending `verse_id`, the existing stable creation-order surrogate, rather than displaying a fabricated date.
- Two local Supabase REST projection probes timed out connecting to the hosted HTTPS endpoint. This was environmental network reachability in the local shell: the production migration, privilege inspection, aggregate proof, trigger proof, and RLS proof all succeeded over the direct production PostgreSQL connection. Frontend and backend compilation also succeeded.
