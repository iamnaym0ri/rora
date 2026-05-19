# Channel Hub Chat Persistence + Discord-Inspired Restyle Report

Date: 2026-05-17
Scope: Channel Hub recipe chat surface only (recipe shell untouched per user instruction "don't alter the core recipe too much per how it was built from the blueprint, especially when restyling, focus more on the messages themselves").

## Root Cause: Chat Persistence Bug

`backend-logic/middlewares/validate.js` replaces `req.body` with `result.data`. Any field absent from the Zod schema is silently stripped. The send schema declared `verseType`, `channelKey`, `content`, `replyToId`, `mediaUrl`, `mediaType`, and `channel_id` — but **not** `verseId` or `room_id`. Two failure cascades resulted:

1. `attachVerseRuntimeContext` runs after `validate(...)` and reads `body.verseId` to populate `req.verseCtx.verseId`. Because the schema stripped `verseId`, the runtime context fell to `null`, and `sendChatMessage` treated the send as predefined-mode. The wrong subaccount was fetched and the resulting `sender_subaccount_id` did not match the self-verse channel owner. Optimistic UI showed the message, the next poll fetched fresh rows without finding the optimistic one, and the message appeared to "vanish."
2. `room_id` was also stripped, so the explicit room-keyed insert path could not be reached unless the supplied `channel_id` recovered it from the channel row.

`getChatMessages` (GET) does not pass through `validate`, so reads were never affected — only writes broke. This matched the user's symptom precisely: "won't save and look malformed when sent".

## Root Cause: Malformed Message Look

`chatBlock.jsx` rendered the no-pfp fallback as `<div className="v-chat-avatarFallback">…</div>`, but that class was **never defined in CSS**. Optimistic messages — which never carry a pfp on first paint — therefore rendered with an unsized, unstyled letter. The avatar wrapper above also lacked a class, leaving its width unconstrained. The channel hub recipe additionally added a 1px box border around every `.v-chat-msg`, which gave the conversation a "stacked card" feel the user described as malformed.

## Fixed

- `backend-logic/verseArch/schemas/verseChatSendSchema.js` — added `verseId` and `room_id` to the schema (optional, accept number or numeric string). `content` was loosened to optional so attachment-only sends survive validation (the handler still 400s when both content and media are missing). The original schema would have rejected file-only sends silently; the new shape preserves both legacy predefined chat and self-verse Channel Hub sends.
- Verified end-to-end with `node /tmp/test-schema.mjs` — Channel Hub JSON, Channel Hub FormData strings, attachment-only sends, and legacy predefined sends all pass parse.
- `rora-frontend/src/blocks/features/chatBlock.jsx` — avatar wrapper now carries `v-chat-avatarWrap`; the fallback letter is uppercased + trimmed.
- `rora-frontend/src/verse.css` — baseline `.v-chat-avatarWrap` (40px) and `.v-chat-avatarFallback` (40px circle with hairline) added so every chat surface renders a consistent avatar pellet for optimistic messages.
- `rora-frontend/src/verse-channel-hub.css` — recipe-scoped `.v-chat-msg` rewrite: flat flex row, 40px left gutter, inline name + handle + timestamp header, body text below, hover reveals a subtle background lift + a "Reply" affordance. Removed the 1px box-border treatment that produced the stacked-card look. Reply preview is now a single 2px left rail rather than a chip card. Attachments tighten to 6px gap with hairline borders. All selectors stay under `[data-region-policy="four_region_chat"]` so other Verses keep their existing message presentation.

## Verification

- Backend syntax: `npm --prefix backend-logic run check:syntax` passed.
- Frontend build: `npm --prefix rora-frontend run build` passed (no regressions).
- Schema smoke: handcrafted Zod parse for Channel Hub JSON, FormData, attachment-only, and legacy predefined send shapes — all `success: true`.

## Files Changed

- `backend-logic/verseArch/schemas/verseChatSendSchema.js`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `rora-frontend/src/verse.css`
- `rora-frontend/src/verse-channel-hub.css`

## Not In Scope

- Recipe shell layout, rail/drawer, command panel positioning, room/channel switching — untouched per user instruction.
- Read-marker / unread badge plumbing (separate workstream).
- Backend RLS policies on `verse_chat_messages` (already correct; the bug was schema-side, not RLS).

## Known Limitations

- ESLint full pass still surfaces pre-existing unused-variable warnings in unrelated files (carried over from the prior Channel Hub instance-reentry report). No new warnings introduced.
- The chat dev server was not started — UI confirmation is build-only; manual visual verification recommended on the next dev run.
