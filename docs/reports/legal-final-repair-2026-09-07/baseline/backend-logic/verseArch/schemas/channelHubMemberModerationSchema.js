import { z } from "zod";

// Channel Hub Member Moderation contract (blueprint §7.4, parking3 §15.1).
//
//   POST /verses/:verseId/members/:subaccountId/moderate
//
// The action shape is a tagged union: each `action` carries its own
// scope. Permission gating (owner/mod, owner-untouchable) lives in the
// service, not in the schema — the schema is purely structural.

const ACTIONS = ["mute", "unmute", "kick", "ban", "unban", "set_role"];

const noteSchema = z.string().min(1).max(280).optional();

export const channelHubMemberModerationSchema = z
  .object({
    action: z.enum(ACTIONS),
    note: noteSchema,
    // mute payload — duration in minutes; null/omitted = indefinite mute
    durationMinutes: z
      .number()
      .int()
      .min(1)
      .max(60 * 24 * 30) // 30 days cap
      .optional(),
    // set_role payload — only "member" or "mod" are valid v1 targets;
    // "owner" transfer is intentionally not exposed in v1.
    targetRole: z.enum(["member", "mod"]).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.action === "set_role" && !value.targetRole) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["targetRole"],
        message: "targetRole_required",
        params: { reason: "invalid_field", field: "targetRole" },
      });
    }
  });

export function formatChannelHubMemberModerationError(zodError) {
  if (!zodError || !Array.isArray(zodError.issues)) {
    return {
      reason: "invalid_payload",
      field: null,
      message: "Invalid payload.",
    };
  }
  const first = zodError.issues[0];
  const params =
    first && first.params && typeof first.params === "object"
      ? first.params
      : null;
  if (params && params.reason) {
    return {
      reason: params.reason,
      field: String(params.field || first.path.join(".") || "unknown"),
      message:
        first.message ||
        `Field '${params.field || first.path.join(".") || "unknown"}' is invalid.`,
    };
  }
  const field =
    Array.isArray(first.path) && first.path.length ? first.path.join(".") : null;
  return {
    reason: "invalid_field",
    field,
    message: first.message || "Invalid field value.",
  };
}

export const CHANNEL_HUB_MODERATION_ACTIONS = ACTIONS;
