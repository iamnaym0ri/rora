# Main acceptance attachment contract — server prerequisite

Source inspected: server `ad9c5d83` (tree of published docs successor `62adecf95a53fdb87aa65c1f46442d877aab3b97`), 2026-10-05. This is the existing server contract; it does not expand supported types. Integration/deployment and physical picker/send/playback acceptance remain lead/device work.

## Main and Look Into

`POST /rora/main/messages/send` and `POST /rora/main/messages/look-into/send` accept multipart files named **`attachments`**, at most **3 files**, each **12,582,912 bytes (12 MiB)** inclusive. This is a per-file ceiling, not 12 MB decimal or a combined 12 MiB ceiling. Parser form-field/part limits are 24/30. Successful storage persists every supplied file; ordinary authorization, thread membership, contact/privacy, retry and protected-media rules still apply.

The authoritative upload MIME set is:

| Kind | Accepted multipart MIME | Suitable picker extensions (guidance, not server extension authorization) |
|---|---|---|
| Images | `image/jpeg`, `image/jpg`, `image/png`, `image/webp`, `image/gif` | `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif` |
| Video | `video/mp4`, `video/webm`, `video/quicktime` | `.mp4`, `.webm`, `.mov` |
| Audio | `audio/mpeg`, `audio/mp3`, `audio/wav`, `audio/ogg` | `.mp3`, `.wav`, `.ogg` |
| Documents | `application/pdf`, `text/plain` | `.pdf`, `.txt` |

No broad `image/*`, `video/*`, `audio/*`, document wildcard, ZIP/Office/JSON/Markdown/CSV/SVG/HEIC/HEIF/AVIF/AAC/M4A or `application/octet-stream` fallback is authorized. A familiar extension does not override a refused MIME. MIME comparison is lowercase/trimmed at the parser. The server has **no original-name extension allowlist** for these upload routes: the multipart MIME and byte inspection decide acceptance. Clients should present the bounded extensions/types above and validate actual file metadata; they must not relabel unsupported bytes to make them pass.

Before protected storage, every nonempty file is inspected by `prepareUploadBytes`: JPEG/PNG/WebP/GIF are signature checked and decoded/re-encoded; JPEG alias becomes `image/jpeg`, MP3 alias becomes `audio/mpeg`. Images retain animation for supported GIF/WebP, exclude APNG, reject dimensions above 8192 pixels, above 32×1024×1024 total decoded pixels, or over 100 frames; decoded output also stays within 12 MiB. The disposable decoder applies time/memory bounds. Images receive a canonical extension after decoding. Other filenames retain only a safe storage suffix; they do not grant access or select type. PDF/text/video/audio checks inspect the corresponding container/signature; these checks are not proof that every codec plays on both phones. Plain text must be nonempty, valid UTF-8 without NUL or forbidden control bytes. Phone playback/export remains a separate acceptance row.

Parser refusal status is **400** with `code: too_many_files`, `file_too_large`, `unsupported_media_type`, or `upload_error` for malformed/unexpected multipart input. A byte-invalid accepted-MIME upload fails later; current services do not uniformly surface `invalid_media_bytes` as a 400 (Main returns generic 500; Look Into reports 503 `media_upload_incomplete`). Do not present a parser error code as a guarantee for downstream decode/storage failures.

Existing provider-GIF/reference and message-forward paths do not consume new multipart bytes and are separate from the file chooser allowlist. A GIF reference may accompany the permitted files; the three-file parser cap is specifically uploaded files.

## Legacy Verse routes and the separate Channel Hub path

`POST /verses/dm/message` and legacy `POST /verses/chat/send` use the same MIME/12 MiB/three-file parser, but their services currently persist **only the first file**, in the legacy single-media fields. Their previous route declarations said four, which the parser never accepted. Clients using these routes should offer **one** file until a separately implemented multi-attachment contract exists. This is not the Main/Look Into three-file path. The server follow-up aligns the misleading declarations to the parser's existing three-file maximum; it does not expand persistence or claim the extra legacy files are delivered.

The recipe Channel Hub private attachment lifecycle has a different dedicated contract: 10 MiB per file, JPEG/PNG/WebP/GIF/PDF/plain text, strict MIME/extension/signature matching, and its own staged attachment endpoints. It must not inherit the Main chooser's audio/video choices.

## Source evidence

- `backend-logic/middlewares/multer.js`: `CHAT_ALLOWED_MIME`, `CHAT_ATTACHMENT_LIMITS`, `uploadChat`, `mapUploadError`.
- `backend-logic/roraArch/mainController.js`: both Main send route declarations.
- `backend-logic/roraArch/services/messagingService.js`: all-files upload and forward behavior.
- `backend-logic/roraArch/services/lookIntoService.js`: all-files upload and protected attachment projection.
- `backend-logic/verseArch/verseController.js` and `verseService.js`: legacy route declarations and first-file storage.
- `backend-logic/shared/mediaUpload.js`, `stagedMediaUpload.js`, `uploadBytes.js`, `imageUploadWorker.mjs`: protected storage, byte checks and bounded image decoding.
- `backend-logic/verseArch/channelHub/attachments/attachmentInspection.js`: separate Channel Hub rules.

This checkpoint gives Android the exact supported chooser/validation boundary and iMac the same native-selection target without waiting for cursor work. Physical accepted-file send/retry, picker permission, playback and export remain device acceptance, coordinated through the owner.
