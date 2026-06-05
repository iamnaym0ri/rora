import { z } from "zod";

// parking2 §6.1 — POST /verses/:id/moderation/reports body.
//
// Accepts authenticated member reports about a message, channel, user,
// post, or the verse itself. Numeric ids may arrive as either number or
// stringified int (the rest of the verse api accepts both shapes).

const numericId = z.union([
  z.number().int().positive(),
  z.string().regex(/^\d+$/),
]);

const REASONS = [
  "spam",
  "harassment",
  "hate",
  "sexual_content",
  "violence",
  "scam",
  "off_topic",
  "other",
];

const SEVERITIES = ["low", "normal", "high", "urgent"];

export const verseModerationReportCreateSchema = z.object({
  target_type: z.enum(["message", "channel", "user", "verse", "post"]),
  channel_id: numericId.optional().nullable(),
  room_id: numericId.optional().nullable(),
  // Feed/profile post reports. Validated against the verse and persisted into
  // the `message_id` text column (the table has no dedicated post column) —
  // see verseModerationService.createReport.
  post_id: numericId.optional().nullable(),
  // message ids are stored as text in this table so the schema accepts
  // both numeric ids (verse_chat_messages.id) and uuids (future tables).
  message_id: z
    .union([numericId, z.string().min(1).max(200)])
    .optional()
    .nullable(),
  reported_user_id: numericId.optional().nullable(),
  reason: z.enum(REASONS),
  details: z.string().trim().max(2000).optional().nullable(),
  severity: z.enum(SEVERITIES).optional(),
});

export const VERSE_MODERATION_REASONS = REASONS;
export const VERSE_MODERATION_SEVERITIES = SEVERITIES;
