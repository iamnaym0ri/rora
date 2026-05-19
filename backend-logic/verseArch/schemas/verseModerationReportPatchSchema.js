import { z } from "zod";

// parking2 §6.3 — PATCH /verses/:id/moderation/reports/:reportId body.
//
// At least one of `status` or `resolution_note` must be present.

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
  })
  .refine(
    (data) =>
      data.status !== undefined
      || (data.resolution_note !== undefined && data.resolution_note !== null),
    { message: "Provide a status or a resolution_note" },
  );
