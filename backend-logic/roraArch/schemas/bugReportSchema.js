import { z } from "zod";

export const bugReportSchema = z.object({
  title: z
    .string()
    .min(1)
    .max(200, "Title too long"),
  description: z
    .string()
    .min(1)
    .max(5000, "Description too long"),
  category: z
    .string()
    .min(1)
    .max(50),
  steps_to_reproduce: z
    .string()
    .max(2000)
    .optional(),
  affected_area: z
    .string()
    .max(200)
    .optional(),
  verse_type: z
    .string()
    .optional(),
  origin_architecture: z
    .enum(["main", "verse"])
    .optional(),
});
