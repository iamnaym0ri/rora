import { z } from "zod";

// parking2 §6.3 — PATCH /verses/:id/moderation/reports/:reportId body.
//
// At least one of `status`, `resolution_note`, or `resolution_action` must be
// present.
//
// VERSE RESOURCES R4 — `resolution_action` lets an owner/mod apply a target
// state change while resolving a report. Only `resource` targets honor it:
// `remove_target` → verse_resources.moderation_status = "removed";
// `restore_target` → "clean". The state change is fail-soft (the report
// transition is the primary action) and is ignored for non-resource targets.

export const verseModerationReportPatchSchema = z
  .object({
    status: z
      .enum(["open", "reviewing", "resolved", "dismissed", "escalated"])
      .optional(),
    resolution_note: z
      .string()
      .trim()
      .max(2000)
      .optional()
      .nullable(),
    resolution_action: z
      .enum(["remove_target", "restore_target"])
      .optional()
      .nullable(),
  })
  .refine(
    (data) =>
      data.status !== undefined
      || (data.resolution_note !== undefined && data.resolution_note !== null)
      || (data.resolution_action !== undefined && data.resolution_action !== null),
    { message: "Provide a status, resolution_note, or resolution_action" },
  );
