# Main Messages DM Share UI Fix Report - 2026-06-05

## Scope
- Investigated Main Messages DM and Look Into phone layout expansion around the active thread header/composer.
- Investigated internal Rora post shares rendering as mostly empty DM cards.
- Kept changes scoped to Main Messages CSS/rendering and the internal post-share embed path.

## Fixed
- Phone active DM/Look Into thread layout now stays inside the mobile shell stage instead of escaping as a full fixed viewport surface.
  - The mobile dock is still hidden in active thread mode.
  - The shell stage no longer reserves dock-height bottom padding while the active thread is open.
  - This removes the extra-looking top/bottom expansion around the chat header and composer.
- Existing broken shared-post DM cards now recover data from the stored raw media envelope.
  - `normalizeMedia` now understands `visualMedia`, `mediaUrls`, `publicUrl`, `mediaUrl`, `image`, `fileUrl`, and related URL fields.
  - `SharedPostCard` now falls back to `sharedContent.media.caption`, `sharedContent.caption`, and `messageBody` when `sharedContent.text` is absent.
  - Image detection now allows post media URLs without file extensions when they arrive as post visual media.
- Future internal post shares now receive normalized DM embed metadata from the backend.
  - `shareContent` now extracts captions from `text_content`, `media.caption`, `media.text`, `metadata.caption`, or `contentPreview`.
  - `shareContent` now flattens media envelopes such as `{ caption, visualMedia: [...] }` into a stable `{ url, type }` array.
  - Verse type fallback now handles `navTarget.verseKey` and `*_post` content types.

## Investigation Finding
- Read-only production DB probe found the newest broken shared DM message:
  - `main_messages.id = 22`
  - shared post `contentId = 72`
  - source row existed in `rora_posts`
  - source `text_content` was `null`
  - source `media` shape was `{ caption, visualMedia }`
- The strip point was the backend DM embed builder copying only `text_content` and raw `media`. The frontend shared card then expected top-level media URLs, so it rendered counts/time but no post caption or media.

## Partially Fixed
- Existing failed post-share messages are fixed client-side when the stored DM meta still contains the raw `{ caption, visualMedia }` media envelope.
- No database backfill was run. Old messages whose DM meta lacks any recoverable media/text remain dependent on the source post being shared again.

## Deferred
- A read-only audit noticed an older board-share DM row with a UUID `contentId`; the current board lookup path only attempts numeric IDs. That is outside this post-share fix and should be handled as a separate board-share follow-up.

## Verification
- `node --check backend-logic/roraArch/services/feedInteractionService.js` passed.
- `npm --prefix rora-frontend run build` passed.
- `npm --prefix rora-frontend run test:visual -- mobile-messages-phase3.spec.ts` passed: 7/7.
- Local normalization probe confirmed `{ caption: "speed", visualMedia: ["..."] }` becomes one renderable image plus caption.
