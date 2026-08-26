# Verse Hub carousel and native Verse visual settings

Date: 2026-08-26

## Outcome

The Verse Hub Joined and My Verses hero carousels now wrap in both directions. The Command Panel now owns a recipe-independent, owner-only Design section for editing the Verse hero, background, and search/discovery image. The active describe-first Create Verse overlay now accepts the same three optional visual assets and previews the search image in its intended wide result-card shape.

No database migration was required. All three URLs continue to use the existing `builder_config.showcase` JSON contract:

- `heroImageUrl`
- `backgroundImageUrl`
- `browseAnimationUrl` (the existing legacy-compatible field for a still image or GIF)

## Fixed

### Verse Hub bidirectional carousels

- Kept the existing circular modulo behavior for My Verses.
- Repaired Joined navigation to resolve the active item from the latest `focusVerseKey` inside the state setter.
- Joined self-Verses that share a template/Verse type no longer leave the callback closed over the first instance.
- Previous/next buttons, wheel, swipe, and keyboard navigation all feed the same signed-direction carousel function.

Implementation: `rora-frontend/src/main/sections/VersesSection.jsx`.

### Native Command Panel Design section

- Injects an embedded Design destination after contract-based section resolution, so no archetype or recipe must declare these settings.
- Visibility is limited to the operator tier with `verse.settings.manage`; the backend separately enforces exact canonical `owner_user_id` equality.
- Provides three independent replace/add forms: hero, background, and Verse search image.
- Loads exact current values through an authenticated owner endpoint, including for private Verses.
- Supports first-time optional values and replacements.
- Hero/background previews support pointer dragging and keyboard arrow positioning.
- Includes a combined Verse surface preview and a dedicated wide navbar/Verse Library search preview.
- Existing recipe-provided design commands remain available below the native settings.

Frontend implementation:

- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/blocks/features/commandPanelDesignSection.jsx`
- `rora-frontend/src/verse-channel-hub.css`

Backend implementation:

- `GET /verses/:id/design/visuals`
- `POST /verses/:id/design/visuals`
- Both routes require authentication and have keyed rate limits.
- The service checks the numeric Verse id and canonical owner before read/upload.
- Upload MIME/size handling reuses the existing Verse-generation image parser.
- Media uses the existing Supabase public media uploader under a Verse/slot-scoped object prefix.
- Configuration writes delegate to `updateVerseAdminConfig`, preserving compiler validation, canonical/legacy writer routing, payload versions, maintenance gating, and owner audit emission.

Implementation:

- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`

### Create Verse search visual

- Added an optional Verse search image/GIF picker to the active `VerseGenerateFlow` overlay.
- Multipart generation now accepts three optional images rather than two.
- The translation route stores the search visual and applies its URL to `browseAnimationUrl` with hero/background in the same presentation update.
- Added a wide search-result preview with the draft Verse name overlaid at bottom left.
- Existing composite hero/background preview and focal-point behavior remain unchanged.

Implementation:

- `rora-frontend/src/pages/VerseGenerateFlow.jsx`
- `rora-frontend/src/verse-generate.css`
- `backend-logic/middlewares/multer.js`
- `backend-logic/verseArch/translation/translationRoutes.js`

### Search consumers

- Navbar search already preferred `browseAnimationUrl`; that behavior was preserved.
- Verse Library cards now prefer the dedicated search visual while a search query is active, on desktop and phone, and fall back to the existing hero resolver otherwise.

Implementation: `rora-frontend/src/main/sections/VersesSection.jsx`.

## Security and contract verification

- Read and write endpoints both enforce `requireAuth`.
- Exact canonical Verse ownership is checked in the service before returning private visual settings or uploading bytes.
- The native panel gate mirrors the existing `verse.settings.manage` authority used by the canonical/legacy config writer.
- No Resource Core permission was broadened. Legacy owners without an active Resource membership use the already-established public media intake path, while the configuration write remains owner-gated and audited.
- Existing request/response contracts were preserved; only new endpoints and the optional multipart field were added.
- No recipe manifest or Verse contract was changed.

## Verification performed

- `node --check` run separately for `verseArch/verseController.js`, `verseArch/verseService.js`, `verseArch/translation/translationRoutes.js`, and `middlewares/multer.js` — passed.
- `node tests/multipartParserSecurity.contract.mjs` — 14 passed, 0 failed.
- `node tests/verseNativeVisualSettings.contract.mjs` — 7 passed, 0 failed.
- Focused ESLint for the Command Panel block, native Design component, and Create Verse flow — passed.
- `npm run build` in `rora-frontend` — passed.
  - Command Panel operations contract: 18/18.
  - Command Panel freeze: 9,400/9,400.
  - Vite production build: 2,428 modules transformed.
- `git diff --check` — passed.

Added verification contract: `backend-logic/tests/verseNativeVisualSettings.contract.mjs`.

## Partially fixed

None.

## Deferred

None for the requested scope. Removing an existing image without replacing it was not requested, so the forms intentionally provide add/replace behavior only.

## Audit mismatches / pre-existing findings

- Focused linting of the whole changed `VersesSection.jsx` still reports one existing unused local (`subtitleUsername`) and one existing hook-dependency warning around `heroVisualState.current`. Both are present in `HEAD` before this implementation and were left untouched under the unrelated-change rule.
- The successful Vite build retains the repository's existing large-chunk advisory; this feature did not change build chunking policy.
