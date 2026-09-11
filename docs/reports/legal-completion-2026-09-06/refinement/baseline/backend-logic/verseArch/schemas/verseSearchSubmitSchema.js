import { z } from "zod";

export const verseSearchSubmitSchema = z
  .object({
    verseType: z.string().trim().min(1, "verseType is required"),
    query: z.string().max(1000).optional(),
    searchId: z.string().trim().min(1).optional(),
  })
  .superRefine((value, ctx) => {
    if (!String(value.query || "").trim() && !String(value.searchId || "").trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["query"],
        message: "query or searchId is required",
      });
    }
  });
