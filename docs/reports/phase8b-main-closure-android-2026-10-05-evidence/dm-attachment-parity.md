> **Update 2026-10-05 (B-next `a8bda457`, commit `b1b64112`):** the type mismatch below is resolved in the client: each send surface (Main/Look Into DM through uploadChat: 3 x 12 MiB of CHAT_ALLOWED_MIME; Look Into reply into a Channel Hub: 1 x 10 MiB of images, PDF and text) offers and keeps only what its server parser takes, with inline reasons; `attachmentTypes.test.mjs` fails if the client lists drift from `multer.js`. Device check in W-A. The original analysis is kept below.

# DM attachment limits: client vs server (read-only source comparison, 2026-10-05)

Source: worktree `android/phase8b-device-testing` at commit `afab5962` (contains server `main` 3b28b1c0 / live code 235840be).
Line numbers are those of the **committed** files at `afab5962` (the lead is editing `MessagesSection.jsx` in the working tree, so its live line numbers drift).
Paths: client under `rora-frontend/src/`, server under `backend-logic/`. Nothing was run; this is source evidence only.

## Verdict

| Path (who uses it) | Count | Size per file | Types | End-to-end parity |
|---|---|---|---|---|
| **Main DM** `POST /rora/main/messages/send` | client 3 = server 3 | client 12 MiB = server 12 MiB | client lets the user pick far more than the server takes | **Count and size: HOLD. Types: DO NOT HOLD** (refused after the pick, by the server) |
| **Look Into, Verse DM** `POST /rora/main/messages/look-into/send` | client 3 = server 3 | 12 MiB = 12 MiB | as above | same as Main DM |
| **Look Into, Channel Hub target** (`surfaceKind` CHANNEL) `POST /verses/:id/channel-hub/attachments/stage` | client 1 = server 1 | **client 12 MiB vs server 10 MiB** | **client: any of the DM picker's types; server: jpeg/png/webp/gif/pdf/text only** | **DOES NOT HOLD**: a file of 10–12 MiB, or a video/audio/doc, passes the Messages composer and is refused by the server |
| **Look Into, work discussion** (Reader/Showcase) | text only (`lookIntoCommunication.js:210-219` posts `{text,parentId}`) | — | — | n/a. Files handed to this path are ignored; whether the paperclip shows depends on the server-supplied `canSendMedia` capability for the target (`messageNormalize.js:333`; server value not examined). If it is not `false`, picked files would be dropped silently — worth one look in the Verse campaign |

## Evidence

**Client**
- Limits: `main/messages/MessagesSection.jsx:129-130` (`MESSAGE_ATTACHMENT_MAX_FILES = 3`, `MESSAGE_ATTACHMENT_MAX_BYTES = 12 * 1024 * 1024`).
- Enforcement at pick time: `MessagesSection.jsx:2367-2393` (`onPickComposerFiles`): files `> 12 MiB` dropped with "That file is over the 12 MB limit."; clipped to 3, or to **1** when `composerUsesSingleNativeMedia` (`:2339-2340`, Channel Hub Look Into) with "Up to N attachments per message.". **No type check** and **no 10 MiB check for the Channel Hub path**.
- Picker `accept`: `main/messages/components/MessageComposer.jsx:87-93` = `image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar,application/*,text/*`.
- Native input (both apps): `platform/NativeFileInput.jsx:41` refuses HEIC/HEIF ("Choose JPEG, PNG, WebP or GIF instead of HEIC. The camera option creates a JPEG."). No other type filter.
- Refusal handling: `platform/reliableSendPolicy.js:30` (`REFUSED_STATUSES` includes 400), `:32-38` reasons for `too_many_files`, `file_too_large`; `unsupported_media_type` has no mapped reason and falls back to the server's message "Unsupported attachment type." → row "Not sent · Unsupported attachment type. Tap to try again" (a retry is refused again; only removing the file helps).
- Channel Hub staging: `main/messages/lib/lookIntoCommunication.js:163-206` → `blocks/features/channel-hub/runtime/send/reliableSendTransport.js:135-160` posts the file with **no client size/type check** on this path. (Channel Hub's own composer does check 10 MiB: `reliableSendController.js:49,113`; the Messages Look Into path does not use it.)

**Server**
- `middlewares/multer.js:159` `CHAT_ATTACHMENT_LIMITS = { files: 3, fileSize: 12 * 1024 * 1024 }`; `:161-176` `uploadChat` (fields 24, parts 30), header MIME filter `:22-43` `CHAT_ALLOWED_MIME` = image/jpeg, image/jpg, image/png, image/webp, image/gif, video/mp4, video/webm, video/quicktime, audio/mpeg, audio/mp3, audio/wav, audio/ogg, application/pdf, text/plain.
- Routes: `roraArch/mainController.js:1394` (DM, `rateLimit("msg", 60, 30)`, `uploadChat.array("attachments", CHAT_ATTACHMENT_LIMITS.files)`), `:1610` (Look Into, same uploader, **no rate limit on the route**).
- Errors: `middlewares/multer.js:88-125` `mapUploadError` → 400 `file_too_large` / `too_many_files` / `unsupported_media_type`, wired in `server.js:573`.
- Channel Hub stage: `verseArch/channelHub/attachments/attachmentRoutes.js:43` → `multer.js:222-240` `uploadReliableAttachment` (1 file, **10 MiB**, `:69-76` jpeg/png/webp/gif/pdf/text only).
- Storage: `roraArch/services/messagingService.js:175-194` (`uploadMainAttachmentWithFallback`) stores the declared `mimetype`; **no byte sniffing** on the Main DM path (the header check is the only type gate).
- Look Into persistence: `roraArch/services/lookIntoService.js:954-1016` stores the full attachments array; the send is **not idempotent** (plain POST; Phase 6 matrix: "no generic durable replay").
- Schemas: `roraArch/schemas/sendMessageSchema.js` text ≤ 4000; `sendLookIntoMessageSchema.js` text ≤ 5000, GIF object shape.

## Mismatches to know before asserting parity

1. **Types (Main DM, Look Into DM):** the picker offers .doc/.docx/.xls/.xlsx/.ppt/.pptx/.zip/.rar, any `application/*`, any `text/*` (e.g. CSV, HTML), any `audio/*` (e.g. m4a/aac/amr) and any `video/*` (e.g. 3gpp/mkv); the server keeps only the 14 MIME types above. Result: a pick succeeds, the send is refused (400). Not a data-loss risk; a UX mismatch. Fix options (shared client, Android-owned): narrow `accept` and check type at pick time with the server's list, or map `unsupported_media_type` to a specific row reason.
2. **Channel Hub Look Into:** client 12 MiB vs server 10 MiB, and any type vs images/pdf/text. A 10–12 MiB file or a video is accepted by the composer and refused at staging.
3. **Verse-runtime routes (not Main):** `verseArch/verseController.js:482` (`/dm/message`) and `:515` (`/chat/send`) still declare `uploadChat.array("attachments", 4)` while the parser takes 3 → a 4th file is a 400 `too_many_files`. For the Verse campaign, not Main.
4. **Group avatar** (`mainController.js:1411,1413`) uses `uploadChat.single("avatar")`, so the parser admits PDF/audio/text as an "avatar" (the service may re-check; not examined). Not a DM-attachment parity item.
5. **Do not apply the 3 × 12 MiB limit globally:** Main composer posts are 6 × 8 MiB (`main/composer/lib/composerContracts.js:12-17`, server `multer.js` `upload` 6 × 8 MiB, jpeg/png/webp/gif/mp4/webm); Verse generation 3 × 12 MiB images; resources 1 × 12 MiB; Channel Hub 1 × 10 MiB.

## Device evidence today

- A16: 4 picked → 3 kept with the note; 13 MB refused with the note (round 2 `581441ad`, and 6.14 `8d4c7aca`). Real attachment **send/upload/retry**: NOT RUN (DEPENDENCY HOLD in round 2: sends to the iPhone account).
- iPhone: 3-file cap verified with synthetic files (IP13, `7f9226c0`); real picker, upload, retry: NOT RUN (owner).
- Unsupported-type refusal and the Channel Hub 10 MiB path: NOT RUN on either phone.
