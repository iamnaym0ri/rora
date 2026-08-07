# Reader work-file upload — 2026-08-07

## Status

- **Fixed:** Reader publishers can choose a supported work file directly in New work or Edit work instead of first leaving for the Resource panel.
- **Fixed:** PDF/image/file works with no pasted Body are presented with a dedicated **Work file** section and a clear Open action.
- **Fixed:** TXT, Markdown, CSV, and JSON files populate an empty Body automatically when they fit Reader's 250,000-character body limit; the original file is still uploaded and attached.
- **Fixed:** uploads use the existing authenticated, permission-checked Resource Core path and inherit the work's public/member/private visibility.
- **Fixed audit mismatch:** Reader now recognizes Resource Core's canonical `viewer.canManage` capability field while retaining compatibility with the earlier `viewerCanManage` projection.
- **Partially fixed:** text files larger than the Reader Body limit remain attached as the full work but are not copied into Body; there is no silent truncation.
- **Deferred:** arbitrary executables, HTML, SVG, Office files, archives, audio, and video remain intentionally unsupported. Supporting a new format requires an explicit MIME/security review and Resource Core registry change.
- **Deferred:** PDFs open through the existing permission-gated URL in the browser; an inline PDF renderer is not introduced in this scoped change.

## Prior behavior and audit result

The platform already supported PDF and safe-file uploads through Verse Resource Core, and Reader work metadata already supported up to 50 same-Verse `resourceIds`. Reader View also already listed attached resources and opened them through `GET /verses/:id/resources/:resourceId/access`.

The missing link was New work: the composer only offered Body text plus checkboxes for resources that had already been created elsewhere. A publisher had to exit the draft, open Command Panel Resources, upload a file, return to Reader, and attach it. There was no direct file selector and no text-file-to-Body import.

## Implemented flow

1. The composer accepts one supported file up to 12 MB.
2. A filename supplies the title only when the title is still empty.
3. A supported text/data file supplies Body only when Body is still empty and the text is within 250,000 characters. Existing Body text is never overwritten.
4. The File object remains browser-local while the user edits. It participates in the dirty-draft guard through stable name/type/size/last-modified coordinates; file bytes are not serialized into the fingerprint.
5. Publish/Save first sends the file to authenticated Verse Resource Core with `scope_type=verse`.
6. Resource type is derived without widening the backend vocabulary: PDF → `pdf`, approved image → `image`, approved text/data → `file`.
7. Resource visibility follows work visibility: Public → `public`, Members → `members`, Private → `owner_only`.
8. The returned same-Verse Resource id is appended to `metadata.reader.resourceIds`, then the existing typed work create/edit path runs unchanged.
9. The new Resource shape is inserted into Reader's current resource state so the just-created work can render its file without a reload.

## Failure and retry behavior

- Client-side checks give immediate feedback for unsupported MIME types and files over 12 MB; backend MIME and size validation remains authoritative.
- If upload fails, work creation does not run and the complete draft/file selection remains available.
- If upload succeeds but work creation/editing fails, the Resource id replaces the local File in the preserved draft. Retrying reuses that Resource id and does not upload duplicate bytes.
- Uploaded resources remain normal Verse-library resources. Canceling after an upload does not silently delete stored user data.
- Existing body, title, abstract, topics, visibility, references, discussion, and edit contracts are preserved.

## Security and authorization verification

No backend permission or storage bypass was added. The direct flow calls the existing `POST /verses/:id/resources` route, which is protected by authentication and Resource Core's server-side manager check. Existing server controls remain in force:

- one file per Resource create;
- 12 MB server limit;
- explicit MIME allowlist;
- same-Verse metadata validation;
- public files use the existing public storage posture and display an explicit warning;
- member/private files use private storage and short-lived permission-gated access links;
- unauthorized users still do not receive Reader publication controls.

Supported composer types mirror the current safe Resource Core set: PDF, plain text, Markdown, CSV, JSON, JPEG, PNG, WebP, and GIF.

## Files changed

- `rora-frontend/src/blocks/features/reader/ReaderComposer.jsx`
- `rora-frontend/src/blocks/features/reader/useReaderRuntime.js`
- `rora-frontend/src/blocks/features/reader/readerRuntimeModel.js`
- `rora-frontend/src/blocks/features/reader/ReaderView.jsx`
- `rora-frontend/src/verse-reader.css`
- `rora-frontend/tests/visual/reader-work-file-upload.spec.ts`
- `rora-frontend/tests/visual/reader-stabilization.fixture.ts`

## Verification

- Final focused browser run after the capability-shape correction: **3/3 passed** (TXT import, PDF publication, and Resource-authority separation).
- New Reader work-file Playwright coverage: **2/2 passed** (TXT import; PDF upload → work metadata → Work file presentation).
- Existing Reader composer/lifecycle regression selection: **5/5 passed** (offline draft retention, duplicate-submit fence, desktop composer, typed create/edit lifecycle, dirty navigation guard).
- Resource Core backend contract: **127/127 passed**.
- Resource private-storage contract: **27/27 passed**.
- Reader canonical runtime contract: **16/16 passed**.
- Resource frontend client contract: **34 passed**.
- ESLint on the changed runtime/component files: passed with no errors.
- `npm run build`: passed; Vite built 2,335 modules. Existing bundle-size advisory warnings remain unrelated.
