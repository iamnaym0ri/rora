import { z } from "zod";

// parking2 §6.1 — POST /verses/:id/moderation/reports body.
//
// Accepts authenticated member reports about a message, channel, user,
// post, or the verse itself. Numeric ids may arrive as either number or
// stringified int (the rest of the verse api accepts both shapes).
//
// VERSE RESOURCES R4 — adds `resource` as a report target. The resource id
// rides in `message_id` (the overloaded object-id column, exactly like
// `post`); the moderation service disambiguates by `target_type`. Channel
// placement (where the resource was reported FROM) travels in `context`, never
// as the moderation target — the target is always `resource` / resource_id.
// `resource_link` is deliberately NOT a target type (R0 decision lock).

const numericId = z.union([
  z.number().int().positive(),
  z.string().regex(/^\d+$/),
]);

// String- or number-shaped id (resource ids are uuids, channel ids are ints).
const looseId = z.union([numericId, z.string().trim().min(1).max(200)]);

// R4 placement context — carried into the report snapshot as `reported_from`.
// Unknown keys are stripped by zod; this is metadata, NOT the moderation target.
const reportContextSchema = z
  .object({
    link_id: looseId.optional().nullable(),
    // Resource placement the report was raised FROM (never the moderation
    // target). Mirrors the Resource Core RESOURCE_SCOPE_TYPES so Open Hours /
    // Hearth runtime adapters can carry their scope into the report snapshot.
    scope_type: z
      .enum(["verse", "channel", "open_hours", "open_hours_cadence", "hearth"])
      .optional()
      .nullable(),
    scope_id: looseId.optional().nullable(),
    // Open Hours cadence reports carry the cadence id alongside scope_id so the
    // moderator sees which ritual the material was attached to.
    cadence_id: looseId.optional().nullable(),
    channel_id: numericId.optional().nullable(),
    channel_slug: z.string().trim().max(200).optional().nullable(),
    channel_name: z.string().trim().max(200).optional().nullable(),
    surface: z.string().trim().max(80).optional().nullable(),
  })
  .optional()
  .nullable();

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

// CS-3 follow-up (android #1502; contract report-reasons-2026-10-31.2): the two child-safety reasons are accepted here
// ONLY to be routed away from this Verse: moderationRoutes hands them to verseChildSafetyReport, which files them
// through the restricted global child-safety flow and never writes a Verse moderation report. They are not Verse
// moderation reasons (VERSE_MODERATION_REASONS below is unchanged).
const CHILD_SAFETY_REASONS = ["csam", "child_grooming"];

const SEVERITIES = ["low", "normal", "high", "urgent"];

// PHASE 5b.1 — the six Hybrid Club target types.
//
// THIS ENUM WAS THE FIRST OF THREE GATES CARRYING THE SAME DEFECT, and it is the
// one users actually hit. `verseModerationService.ensureTargetBelongsToVerse`
// has resolved all twelve of these since the Prompt Engine / Presence Trace /
// Hearth / Open Hours phases; this schema admitted six, so an HTTP report about
// a Hearth drop was refused **422** here, and the database CHECK (the third
// gate, widened by 2026-08-20_moderation_plane_hardening.sql) would have raised
// 23514 behind it. All three now agree.
//
// Every one of the six carries its object id in `message_id` — the overloaded
// object-id column `post` and `resource` already use — because the table has no
// per-kind id column and `target_type` disambiguates.
export const VERSE_MODERATION_TARGET_TYPES = Object.freeze([
  "message", "channel", "user", "verse", "post", "resource",
  "prompt", "prompt_response", "presence_trace", "hearth_drop",
  "cadence", "open_hours_featured_response",
]);

// The subset whose object id rides in `message_id`. `createReport` uses this to
// decide where to put the id, and the database's `target_present` CHECK is its
// exact mirror — a target type in this list with no object id is refused.
export const VERSE_MODERATION_OBJECT_ID_TARGETS = Object.freeze([
  "post", "resource",
  "prompt", "prompt_response", "presence_trace", "hearth_drop",
  "cadence", "open_hours_featured_response",
]);

export const verseModerationReportCreateSchema = z.object({
  target_type: z.enum(VERSE_MODERATION_TARGET_TYPES),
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
  reason: z.enum([...REASONS, ...CHILD_SAFETY_REASONS]),
  details: z.string().trim().max(2000).optional().nullable(),
  severity: z.enum(SEVERITIES).optional(),
  // R4 — resource report placement context (link/scope/channel + surface). The
  // service merges this into the report snapshot's `reported_from`. Ignored for
  // non-resource targets.
  context: reportContextSchema,
});

export const VERSE_MODERATION_REASONS = REASONS;
export const VERSE_MODERATION_SEVERITIES = SEVERITIES;
