# Rora Main realignment tweaks — 2026-08-24

## Scope

This pass updates the Rora Main Feed, Messages / Look Into, Verse Hub, and Profile Verse library. A later scoped follow-up also corrects the Overview orbit's slot presentation and assignment isolation without changing its separate content-analysis workstream.

## Fixed

### Joined-Verse Feed

- The backend now obtains a small representative page from every eligible joined Verse before applying the normal global continuation page. This prevents the high-volume Aesthetic Verse from exhausting the page before Reader or Showcase content can be represented.
- Representative items pass through the existing membership, privacy, visibility, and post-access checks and are deduplicated against the normal global page.
- Pagination continues to use the original global page cursor, so representative older items cannot skip or repeat the main timeline.
- The frontend continues to round-robin Verse/content sources while more than one source is available, then renders the remaining source once the others are exhausted.
- Reader items render as control-free, native long rows. Selecting one opens a full reading overlay with its metadata and an **Enter Verse** action.
- Showcase items render as compact work rectangles. Selecting one opens the work image and native metadata in a side-by-side overlay with an **Enter Verse** action.
- Authenticated Showcase resource images are exposed to Rora Main through the existing Verse media gate rather than through public storage assumptions.

Root cause: the former feed fetched one globally ordered, globally limited post page. Aesthetic content filled that page, so the bundler never received Reader or Showcase sources to alternate.

### Messages / Look Into

- Look Into now renders one card for each Verse, with a single reply-target dropdown inside it.
- Channel Hub dropdown options are channels. Reader and Showcase options are works whose discussions satisfy the participation/reply-target rules. DM-capable Verses retain their contact targets.
- Switching a target loads that target's native message/discussion history in the main body.
- Native conversations now consume the full available body width.
- Channel headers use `Verse name / #channel name` and omit the profile image.
- Reader and Showcase discussion headers use `Verse name.work name` and omit the profile image.
- The transport now preserves canonical attachment identifiers and attachment metadata when normalizing Look Into messages.
- Canonical gated Channel Hub attachments can be opened through the existing authenticated attachment-access flow.
- Stored `gif` media remains semantically typed as a GIF. This fixes extensionless GIF-provider URLs that were previously downgraded or not rendered.
- The native composer explicitly supports one media payload per Channel Hub message, matching the current native send contract. Choosing a GIF replaces a pending file and choosing a file replaces a pending GIF, preventing a silently dropped second payload.

Root cause: Look Into flattened native messages into the old DM-shaped model. That normalization omitted the canonical attachment identifier fields, while the backend media-type normalizer also discarded the `gif` type.

### Verse Hub

- **Joined Verses** is now built from the full instance-aware membership set and excludes Verses owned by the current user.
- **My Verses** remains owner-only through the existing owned-Verse endpoint.
- Self-created Verses are no longer collapsed together because they use the same recipe; deduplication is now by actual Verse identity.
- Discoverable Verse scanning now filters by name after reading the complete eligible set, rather than limiting the database result before matching. Search uses incremental, case-insensitive substring matching.
- Discovery returns the fields needed to classify and rank self Verses, including recipe, member count, content count, view count, and a derived activity score.
- The library adds dedicated **Channel Hub**, **Reader**, **Showcase**, **Public Verses**, and ranked **Active Verses** shelves.
- Active ranking weights visits, content, and active members. Public Verses excludes invite-only entries.
- The template filter includes all three active recipes, and search/filtering operates over the complete loaded discoverable catalog.
- The three Coming Soon cards occupy equal columns across the shelf width on desktop.
- Private, provisioning, failed, archived, and otherwise non-discoverable Verses remain excluded; this expansion does not bypass Verse privacy.

Root cause: the old Hub recommendation layer rebuilt Joined Verses from a predefined-recipe catalog, while library discovery applied a fixed limit before its name match. A second identity bug deduplicated multiple self Verses that shared a recipe.

### Profile Verse library

- The profile image is larger, the username handle is removed, and the larger display name uses the main profile's script typography with vertical centering.
- The hero now extends behind the identity/header controls.
- A stronger top-to-bottom dark gradient protects the overlaid identity and metadata while preserving the art.
- Recipe, member count, and circular ellipsis controls use translucent blurred backgrounds, white borders, and subtle hover translation.
- Privacy/access metadata now appears beneath the Verse description.
- Like, comment, and share icons are larger.
- The card uses a 16px desktop radius and 14px compact radius, while the missing-hero state uses a darker neutral fill.

## Follow-up refinements

### Overview orbit slots

- Filled and empty slot cards use opaque surfaces above the connector layer, preventing orbit lines from showing through the cards.
- The overflow/count circle and main profile image now share the same responsive X-axis variable. Its vertical position is calculated from the live profile-image size plus a fixed 24px visible gap, including tablet and wide-desktop sizes.
- Slot placement is strictly explicit: an unassigned subaccount remains in overflow until the owner chooses a position. Empty positions are no longer populated by a first-run fallback.
- Changing one editor row mutates only that slot. Subaccounts already used by another position are disabled in the other selectors instead of silently clearing or moving the existing slot.
- Saving continues to submit the complete filled-position map; omitted positions are intentionally cleared and remain empty.

### Look Into identity styling

- Self-Verse titles no longer inherit the Aesthetic Verse star treatment merely because every current self Verse shares the `aesthetic_club` compiler template.
- Aesthetic decoration is now gated by exact predefined identity.
- Each self Verse carries the display-font stack resolved in its own compiled runtime tokens into the Look Into contract. Rail section titles, in-card Verse labels, native body headers, and conversation metadata use that instance-native stack.
- Recipe-level font classes remain as a safe fallback for Reader, Showcase, and Channel Hub rows whose older payloads do not expose a resolved display font.

### Profile Verse cards

- The owner ellipsis control is a centered, content-sized circle with equal padding and no inherited minimum dimensions.
- The owner ellipsis uses 6px padding to match the neighboring metadata controls; the profile image is 62px on desktop and 52px on compact layouts, and the display name uses the main profile's 400 font weight.
- The final card radius is 16px on desktop and 14px on compact layouts.
- Comment expansion/collapse uses a paced grid-row, padding, opacity, and translation transition, with a reduced-motion fallback.
- Friends Corner deep links can identify Verse cards by Verse id, load further profile-library pages, smoothly scroll the exact card into view, and briefly highlight it.
- Verse publication time now comes through the existing profile-library response as `createdAt`. Posts newer than one week show compact live age (`ns`, `nm`, `nh`, or `nd`) beside the access metadata; posts from one through four weeks ago are grouped beneath centered relative-week separators; older posts are grouped beneath centered calendar-date separators.
- Adjacent older posts sharing the same weekly or calendar-date bucket reuse one separator, preserving the library's existing newest-first pagination and cursor contract.

### Feed Friends Corner

- Friend activity no longer reads retired Main posts or tweets. Each friend projects their two newest active, profile-published Verse posts.
- Publication audience remains authoritative: only public/friends-visible Verse posts can enter this friend-only surface; archived, self-only, and unpublished profile entries remain absent.
- The existing seen timestamp now drives new-creation badges, so the UI shows a notification when a friend publishes a newer Verse without requiring a schema rename.
- The existing expandable row behavior is preserved. Expanded content is now a compact pair of Verse previews with native hero positioning, recipe identity, title, description/tagline, and creation date.
- Selecting a preview opens that friend's Rora Main profile and focuses the exact Verse post instead of navigating to a retired post detail.
- The legacy `/friends-corner/:friendId/posts` endpoint remains mounted for compatibility, but the Friends Corner UI no longer calls it.

### Create Verse visuals

- Added optional Hero image and Background image selectors between privacy and description.
- Added a full-width Hub-style live preview that incorporates the entered Verse name, an outer background plane, and an inset hero plane.
- Both images can be repositioned independently by pointer drag; keyboard users can adjust the focused image with arrow keys (Shift uses larger steps).
- The modal body remains vertically scrollable and the exit control is now circular.
- Multipart generation is bounded to two public-safe images at 12MB each. Authentication and generation rate limiting run before multipart parsing.
- Uploaded bytes go through Verse Resource Core. Their public resource URLs and clamped focal positions are then applied through the existing owner configuration authority; no direct database writer was introduced.
- If a requested visual cannot be stored or applied, the newly generated Verse follows the existing generation-failure discard path rather than returning a misleading partial success.
- Hero/background positions now project into the Profile Verse library, Friends Corner previews, owned Verse Hub hero, and Verse preview page.

## Partially constrained by native recipe contracts

- Channel Hub currently accepts one attachment payload per native message. Rora Main now reflects that rule instead of silently accepting and dropping extra media.
- Reader and Showcase work discussions remain text-only because those native discussion capabilities do not currently declare attachment transports. Look Into does not invent a transport that the home Verse cannot consume.

## Deferred

- The Overview section was not inspected or modified in this pass, by request.

## Production data audit

Read-only production queries using the backend environment confirmed that non-Aesthetic content exists and should be eligible for representation:

- Reader: 12 Verses, 7 with content, 23 posts.
- Showcase: 6 Verses, 2 with content, 2 posts.
- Channel Hub: 13 Verses, no feed-style content, correctly excluded from content bundles.
- Discovery: 51 discoverable Verses at audit time, with Channel Hub, Reader, and Showcase all represented. Incremental name matching also returned an older Verse that the prior pre-limit query could omit.

## Verification

- `npm run build` in `rora-frontend`: passed.
- Build preflight command-panel isolation/contract suites: passed.
- Command-panel freeze suite: 9,400 / 9,400 passed.
- Backend syntax check: passed.
- Joined-Verse Feed recipe contract: 20 assertions passed.
- Look Into communication contract: passed.
- Profile Verse library contract: passed.
- Multipart/parser security contract, including the two-field Verse visual boundary: 14 / 14 passed.
- Targeted ESLint for the changed Messages, renderer, profile, and communication files: passed.
- Targeted Feed/Verse Hub ESLint with the repository's unrelated unused-variable debt disabled: 0 errors, 2 existing hook warnings.
- `git diff --check`: passed.

The full frontend lint command remains red on pre-existing errors outside this scope (including Aesthetic expanded-profile, collection/editor blocks, Verse context hook ordering, and Vite config globals). Existing unused declarations in Feed and Verse Hub also remain; they were not introduced by this pass. The production build and targeted checks for the changed paths are green.

## Database changes

No schema change or migration was needed or applied. The implementation uses the existing Supabase tables, visibility rules, membership contracts, content/view/member counters, and attachment/media gates.
