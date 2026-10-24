# Contract: Channel Hub messages with up to five attachments

**From:** Track A (Android, laptop), VERSE-B6 Stage 2, 24 Oct 2026.
**For:** the server lane (Claude Code, rora-Server), through a Track B contract request.
**Owner decision (24 Oct):** "Up to 5 in one message", the same as Main DMs: pick up to five, previews in a row, one message showing a two-column image grid. Look Into replies into a channel follow the same rule.

## Today (one attachment per message)

The limit is held in five places:

1. `backend-logic/verseArch/channelHub/contracts/sendIdempotencySchemas.js`: request `attachments: z.array(attachmentSchema).max(1)`, receipt likewise.
2. `backend-logic/verseArch/channelHub/attachments/attachmentSchemas.js`: stage `ordinal` is the literal `0` (request and receipt).
3. `scripts/sql/2026-07-22_variant_layer_phase4a_r4a2_private_attachment_lifecycle.sql`:
   - `channel_hub_attachment_stages.ordinal CHECK (ordinal = 0)`, `UNIQUE (actor_user_id, verse_id, action_id, ordinal)`;
   - `channel_hub_message_attachments.ordinal CHECK (ordinal = 0)`, `UNIQUE (message_id, ordinal)`, `stage_id UNIQUE`;
   - `allocate_channel_hub_attachment_stage` refuses `p_ordinal <> 0`;
   - `channel_hub_send_receipts_attachment_stage_uidx` and the receipt's single `attachment_stage_id`.
4. `apply_channel_hub_message_send` (current definition in `scripts/sql/2026-09-13_protected_conversations.sql`, 12 arguments): one `p_attachment_stage_id`, stage looked up with `ordinal = 0`, one binding, idempotent replay compares the single stage id.
5. `send/reliableSendService.js` / `reliableSendModel.js`: `attachmentStageId: semanticIntent.attachments[0]`, `receiptInput.attachments = [committed.attachment]`.

The read side already handles lists: `list_channel_hub_message_attachments` returns every binding ordered by `ordinal`, `attachmentProjection.js` attaches `attachments: [...]`, and `dockService.js` copies the list.

## Asked

### Stage (`POST /verses/:id/channel-hub/attachments/stage`)

- `ordinal` is an integer **0–15**: a slot within the action, not the message position. The client never reuses a slot within one action identity (a removed file's stage stays until cleanup), so it needs more slots than attachments.
- Uniqueness stays `(actor_user_id, verse_id, action_id, ordinal)`. Replay of the same slot with the same bytes is idempotent; with different bytes it conflicts, as today.
- Everything else is unchanged: one file per request, the same MIME list, 50,000,000 bytes, byte re-verification and ownership checks.

### Send (`POST /verses/:id/channel-hub/messages/reliable`, contract version 1)

- `attachments`: **0–5** items `{ clientAttachmentId, name, mediaType }`, in the order the sender arranged them. Each `clientAttachmentId` is a distinct, verified stage of the **same actor, Verse, room, channel and `actionKey`**. Text may be empty when at least one attachment is present (as today).
- The message's attachments are bound with `ordinal` = **position in the request (0–4)**.
- Idempotent replay: the same `actionKey` with the same ordered stage list replays the receipt; a different list is `CHANNEL_HUB_IDEMPOTENCY_CONFLICT`.
- Receipt `attachments`: **0–5** items `{ id, stageId, ordinal, name, mediaClass, mimeType, sizeBytes }`, ordinal 0–4 in message order.
- `messageKind` stays `channel_attachment_v1` for any message with attachments.
- Media channels still need at least one image; the image rule applies to each attachment's type, not only the first.
- Errors stay closed and content-free: any stage not owned, not verified, expired, of another action or target, or repeated → the existing `CHANNEL_HUB_ATTACHMENT_UNAVAILABLE` / `CHANNEL_HUB_SEND_INVALID`.

### Database

One migration, applied in the same piece of work. This is the owner's gate: it relaxes two CHECKs and replaces a function with a `DROP FUNCTION`.

- `channel_hub_attachment_stages.ordinal`: `CHECK (ordinal BETWEEN 0 AND 15)`.
- `channel_hub_message_attachments.ordinal`: `CHECK (ordinal BETWEEN 0 AND 4)`.
- `allocate_channel_hub_attachment_stage`: accept `p_ordinal` 0–15.
- `apply_channel_hub_message_send`: take `p_attachment_stage_ids uuid[]` (0–5, distinct) in place of `p_attachment_stage_id`. Lock and check every stage, bind each in array order, and return every binding. Keep the grants exactly as today: `REVOKE ALL … FROM PUBLIC, anon, authenticated; GRANT EXECUTE … TO service_role`.
- Receipts: store the ordered stage list, for example `attachment_stage_ids uuid[]` beside the old column, backfilled from it. Per-stage uniqueness already holds through `channel_hub_message_attachments.stage_id UNIQUE`.
- Cleanup and screening are unchanged. Stages that are never committed are cleaned as today.
- Verify against the live catalogue (constraints, function signature, grants), with a runtime read through the backend's own identity (D-066), and write a receipt beside the report.

## Client (already in the Android source, held at one)

- `rora-frontend/src/main/messages/lib/channelHubAttachmentRelease.js`: `CHANNEL_HUB_ATTACHMENT_RELEASE = { maxFiles: 1, receipt: null }`. `attachmentRules('channelHub').maxFiles` reads it. With 1 the client behaves exactly as today. It never infers readiness from a route response (the `MESSAGE_ATTACHMENT_RELEASE` precedent).
- **When the server change is deployed**, the client sets `maxFiles: 5` with the server's receipt in the same commit as the iPhone build. Then:
  - the Channel Hub composer (every layout) and Look Into channel replies pick up to five;
  - each file stages in its own slot under one action identity, and they send as one message;
  - previews show in a row, and the message shows a two-column grid.

## Not changed

Main DMs and Look Into DMs (already five), work discussions, the private bucket, MIME types, byte limits, the attachment access route and its audit, and the legacy `/chat/send` lane.
