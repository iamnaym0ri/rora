# Rora Main feed, Look Into, and profile reliability report

Date: 2026-08-25

## Outcome

The reported Friends Corner failure, broken Showcase bundle image, one-way Look Into media transfer, collapsed mutual-friends overflow, and incorrect profile-back behavior are fixed. No database migration was required.

## Fixed

### Friends Corner

- Root cause: `friendsCornerService` selected and ordered by `verses.created_at`, but that column does not exist. One PostgREST query error rejected the complete Friends Corner response.
- The query now uses `profile_verse_publications.created_at`, which is the timeline authority for Verse posts.
- Publication rows are normalized whether PostgREST returns an object or array.
- The two-most-recent-published-Verses-per-friend behavior and `public`/`friends` audience gate remain unchanged.

Evidence:

- `backend-logic/roraArch/services/friendsCornerService.js`
- `backend-logic/tests/mainFeedReliabilityContract.mjs`

### Showcase recipe media in native and Main feed layouts

- The feed item contained the correct work ID and authenticated image route.
- Live data inspection confirmed Verse `214` (`shower`), Showcase work `2898`, its active/clean resource, and a valid signed image URL whose storage response returned HTTP 200.
- Root cause: Helmet's global `Cross-Origin-Resource-Policy: same-origin` blocked the API redirect when the web app and API were on sibling origins.
- The authorized Showcase image gate now returns `Cross-Origin-Resource-Policy: cross-origin`. Authorization, visibility checks, viewer-scoped signing, and private cache behavior remain at the gate.
- Because native Showcase and the Main bundle use this same image route, the correction covers both layouts rather than adding a feed-only media bypass.

Evidence:

- `backend-logic/verseArch/recipes/showcaseRoutes.js`
- `backend-logic/tests/mainFeedReliabilityContract.mjs`

### Look Into and Channel Hub two-way data parity

- Root cause of the disappearing GIF: Look Into posted GIFs/files to legacy `/verses/chat/send`, which stored an unverified `media_url`. Native Channel Hub intentionally projects only canonical verified attachment descriptors, so the text survived while media disappeared.
- Channel Look Into now uses the same native two-phase pipeline as Channel Hub:
  1. download a selected GIF into a browser `File`, or use the selected uploaded file;
  2. stage and verify it at `/channel-hub/attachments/stage`;
  3. commit text and the attachment receipt idempotently at `/channel-hub/messages/send`;
  4. reload the canonical Channel Hub read model.
- Native Channel Hub messages already flow into Look Into through the live room/channel read endpoint. Canonical camel-case `mimeType` is now retained during normalization.
- Look Into now receives the native attachment-access controller. Protected native images resolve to revocable local blob URLs and signed URLs are not retained in UI state.
- A controller-readiness key fixes the mount/channel-switch race where an image preview could ask for access before the correct Verse controller existed.
- Reader and Showcase discussions continue through their own recipe-native discussion routes. Their current communication capabilities remain text-only, matching their home Verse behavior.

Evidence:

- `rora-frontend/src/main/messages/lib/lookIntoCommunication.js`
- `rora-frontend/src/main/messages/MessagesSection.jsx`
- `rora-frontend/src/main/messages/components/LookIntoNativeConversation.jsx`
- `rora-frontend/src/blocks/features/channel-hub/runtime/send/useAttachmentAccess.js`
- `rora-frontend/tests/visual/look-into-native-communication.spec.ts`
- `backend-logic/tests/lookIntoCommunicationContract.mjs`

### Profile behavior

- Opening another user's profile now captures the complete prior location: pathname, query string, hash, and navigation state.
- The profile back control restores that captured location directly. Direct/shared profiles without an in-app capture use browser history, with Feed only as the final no-history fallback.
- Desktop and phone profile-back controls now use `ArrowLeft`; the Verse quick-access chevron remains visually distinct.
- The collapsed zero-mutual-friends label has smaller type, corrected tracking, no forced 420px minimum height, and contained padding so it stays centered inside the narrow rail.

Evidence:

- `rora-frontend/src/main/MainContext.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/tests/visual/profile-preview-mutual-friends.spec.ts`

## Verification

Passed:

- Backend syntax checks for Friends Corner and Showcase routes.
- `node tests/mainFeedReliabilityContract.mjs`
- `node tests/lookIntoCommunicationContract.mjs`
- Targeted frontend ESLint: zero errors; one pre-existing Fast Refresh warning in `MainContext.jsx` plus ignored CSS/Playwright-file notices when included directly.
- Playwright Look Into native communication test, including:
  - native Channel Hub protected GIF -> Look Into rendering;
  - Look Into GIF -> native staging and canonical send;
  - canonical reload and protected-access request after send;
  - Reader/Showcase native discussion routing.
- Playwright profile tests for inert Verse-card surface, preview scroll return, exact prior-page restoration, ArrowLeft icon, collapsed empty-state containment, and tablet/phone mutual-friend privacy.
- `npm run build`, including the 9,400-case Command Panel freeze gate and Vite production build.
- `git diff --check`.

## Database and migration status

- No migration is required or pending for these changes.
- The existing publication, Channel Hub attachment, and reliable-send tables/contracts already support the intended behavior.

## Deferred / historical compatibility

- Historical Channel Hub messages previously sent through the legacy Look Into `media_url` lane are not silently promoted to verified attachments. Automatically trusting or exposing those old external URLs would weaken the native attachment security boundary.
- New Look Into text, GIF, and file sends use the canonical two-way path. A separate audited storage-ingestion/backfill would be required if historical legacy media must also appear natively.

## Workspace note

- Concurrent inbox/unread/realtime edits already present in the shared working tree were preserved and are not claimed as part of this implementation.
