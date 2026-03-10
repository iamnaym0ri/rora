# Messages GIF Feature — Current State Report

**Date audited:** 2026-03-10  
**Area:** Main `messages` feature (frontend + backend)  
**Goal audited:** "send GIFs" behavior

## Executive Summary

GIF support is currently **split by mode**:

- **Look Into messaging:** Tenor picker flow exists end-to-end (search -> select -> send -> persist -> render).
- **Main DM messaging:** Tenor picker flow is not wired; users can only send GIFs by uploading `.gif` as normal attachments.

Readiness:

- **Look Into GIF path:** Beta-usable with hardening gaps.
- **Main DM GIF picker path:** Not implemented.
- **Overall messages GIF feature:** Partially complete.

## Audit Method

Static code audit of active paths:

- Frontend: `rora-frontend/src/main/messages/**`
- Backend: `backend-logic/roraArch/**`, `backend-logic/middlewares/multer.js`

No runtime e2e execution was performed in this pass.

## Frontend State

### 1) Picker and query flow

In [MessagesSection.jsx](../rora-frontend/src/main/messages/MessagesSection.jsx):

- Tenor key is read from `VITE_TENOR_KEY` (`:442-443`).
- GIF fetch runs only while modal is open and key is present (`:917`).
- Endpoint switches between:
  - `https://tenor.googleapis.com/v2/search` when query exists (`:922-924`)
  - `https://tenor.googleapis.com/v2/featured` when query is empty (`:922-924`)
- Query params include `limit=24`, `media_filter=gif,tinygif` (`:927-929`).
- Results are normalized via `mapTenorResults(...)` (`:933`, helper at `:285-299`).

UI components:

- [GifPickerModal.jsx](../rora-frontend/src/main/messages/components/GifPickerModal.jsx)
- [MessageComposer.jsx](../rora-frontend/src/main/messages/components/MessageComposer.jsx)

### 2) Composer gating (critical)

In [MessageComposer.jsx](../rora-frontend/src/main/messages/components/MessageComposer.jsx):

- GIF button is disabled unless `activeMode === "lookInto"` (`:112`).

In [MessagesSection.jsx](../rora-frontend/src/main/messages/MessagesSection.jsx):

- Send eligibility includes selected GIF **only for Look Into mode** (`:1241-1245`).

This means Main DM cannot send GIFs via picker even if Tenor is configured.

### 3) Send wiring

Look Into send path in [MessagesSection.jsx](../rora-frontend/src/main/messages/MessagesSection.jsx):

- `sendLookIntoMessage` includes selected GIF in optimistic attachments (`:1481`).
- Appends serialized `gif` to `FormData` (`:1511-1517`).
- Posts to `/rora/main/messages/look-into/send` (`:1520`).

Main DM send path in [MessagesSection.jsx](../rora-frontend/src/main/messages/MessagesSection.jsx):

- `sendMainMessage` sends text and/or uploaded files only (`:1339-1398`).
- No `gif` field is ever appended for Main DM.

### 4) Render behavior

Attachment render logic in [MessagesSection.jsx](../rora-frontend/src/main/messages/MessagesSection.jsx):

- Attachment is treated image-like when:
  - `isImageMime(type)` OR
  - `isImageUrl(url)` (`:2215`, `:2306`)

Implication:

- `type: "gif"` is not inherently image-like by MIME check.
- It still renders inline if URL ends in `.gif` (current Tenor URLs usually do).
- If provider URL format changes and lacks extension, it may render as file link.

## Backend State

### 1) Routes and middleware

In [mainController.js](../backend-logic/roraArch/mainController.js):

- Main DM send route: `POST /messages/send` (`:170`)
- Look Into send route: `POST /messages/look-into/send` (`:300`)
- Both use `uploadChat.array("attachments", 4)`.

In [multer.js](../backend-logic/middlewares/multer.js):

- Chat upload accepts broad `image/*` (`:31`) and thus uploaded `.gif` files.

### 2) Look Into backend GIF handling (implemented)

In [lookIntoService.js](../backend-logic/roraArch/services/lookIntoService.js):

- Reads `gif` from body (`:416`).
- Parses payload and appends attachment `{ type: "gif", url, provider, providerId }` (`:488-496`).
- Persists full attachments array in `dm_messages.attachments` (`:517-522`).
- Returns normalized attachment payload to client (`:558-570`).

Also reflected in contract typing:

- [lookIntoContract.js](../backend-logic/roraArch/contracts/lookIntoContract.js) supports attachment type `"gif"` (`:86`).

### 3) Main DM backend GIF handling (not implemented for picker metadata)

In [messagingService.js](../backend-logic/roraArch/services/messagingService.js):

- `sendMessage` supports text + uploaded files (`:373+`).
- Builds `attachments` from uploaded files only (`:422-429`).
- No handler for a `gif` metadata field similar to Look Into.

In [messagingModel.js](../backend-logic/roraArch/models/messagingModel.js):

- Main message rows support `attachments` column (`:297`, `:341`, `:615-627`), but data comes from send service meta/attachments.

Conclusion:

- Main DM supports GIF **upload**, not GIF **provider metadata flow**.

## Capability Matrix (As-Is)

| Capability | Main DM | Look Into |
|---|---|---|
| GIF picker button | No | Yes |
| Tenor search | No | Yes |
| GIF-only send (no text/files) | No | Yes |
| Upload local `.gif` | Yes | Yes |
| Persist provider + providerId | No | Yes |
| Inline render certainty | Medium (depends on URL/type) | Medium (same renderer rules) |

## Gaps and Risks

### P0

1. **Main DM product gap**
- Users expect "messages GIF send" globally, but picker is mode-locked to Look Into.

### P1

2. **Look Into GIF parse failure path**
- `JSON.parse(gif)` is not locally guarded in a validation block.
- Malformed payload can fall to catch and return generic `500` instead of a specific `400`.

3. **Tenor query race/flicker risk**
- No request abort / stale-response suppression in the debounce fetch cycle.
- Rapid query edits can produce out-of-order result replacement.

4. **Renderer coupling to URL extension**
- `type: "gif"` is not explicitly treated as image-like.
- Rendering relies on URL extension matching when MIME is not `image/*`.

### P2

5. **Dual code paths risk**
- Hook-based send logic exists in:
  - [useLookIntoThread.js](../rora-frontend/src/main/messages/hooks/useLookIntoThread.js)
  - [useMainDmThread.js](../rora-frontend/src/main/messages/hooks/useMainDmThread.js)
- Active feature surface is [MessagesSection.jsx](../rora-frontend/src/main/messages/MessagesSection.jsx), so future changes can drift if not mirrored.

## Beta Readiness Assessment

### Look Into GIF

**Status:** Beta-capable (guardrails needed)

- Core behavior exists across UI, API, persistence, and rendering.
- Needs parse hardening + fetch resilience for production stability.

### Main DM GIF

**Status:** Not beta-ready for picker-based GIF UX

- Missing end-to-end picker + metadata send flow.
- Only fallback is manual `.gif` file uploads.

### Overall

**Status:** Partial implementation; not feature-complete for "messages GIF send" as a unified experience.

## Recommended Implementation Order

1. Add Main DM parity:
- Frontend: allow GIF picker in Main DM and include selected GIF in DM send payload.
- Backend: add `gif` parsing in `messagingService.sendMessage` and persist provider metadata in attachments.

2. Harden Look Into validation:
- Safe parse + schema checks for `gif` with clear `400` responses.

3. Improve fetch robustness:
- Add `AbortController` and stale-response guard for Tenor queries.

4. Normalize render logic:
- Treat `type === "gif"` as image-like regardless of URL extension.
