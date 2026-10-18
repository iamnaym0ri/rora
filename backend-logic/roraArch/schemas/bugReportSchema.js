import { z } from "zod";
import { deliveryFailureSchema } from "../contracts/deliveryFailureReport.js";

// MAIN-B5 C5-1.5: a "Report bug" from a failed delivery carries `failure` and
// no typed text; the server writes its title, description and category. Every
// other report keeps the three required fields exactly as before.
export const bugReportSchema = z.object({
  title: z
    .string()
    .min(1)
    .max(200, "Title too long")
    .optional(),
  description: z
    .string()
    .min(1)
    .max(5000, "Description too long")
    .optional(),
  category: z
    .string()
    .min(1)
    .max(50)
    .optional(),
  failure: deliveryFailureSchema.optional(),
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

  // How much it got in the way, and how often. Closed vocabularies, so a
  // triager can filter on them rather than read prose for them.
  //
  // These deliberately do NOT feed severity classification. Severity routes a
  // report to Root or Admin, and self-reported urgency that changed the routing
  // would be gamed. The CATEGORY carries the routing decision; these describe
  // the experience.
  impact: z
    .enum(["blocked", "workaround", "annoyance"])
    .optional(),
  frequency: z
    .enum(["always", "sometimes", "once"])
    .optional(),

  // Captured by the client so the reporter does not have to describe their
  // setup. Bounded and shape-checked here rather than accepted as free jsonb:
  // this reaches storage, and an unbounded object from a browser is somewhere
  // to put things.
  //
  // The route arrives already reduced to its shape by the client
  // (`/verse/:slug`, never the real slug) — but a client is not a trust
  // boundary, so every field is length-capped again here.
  client_context: z
    .object({
      route: z.string().max(160).optional(),
      viewport: z.string().max(24).optional(),
      pointer: z.enum(["touch", "mouse"]).optional(),
      browser: z.string().max(48).optional(),
      platform: z.string().max(32).optional(),
      language: z.string().max(12).optional(),
      timeZone: z.string().max(64).optional(),
      offline: z.boolean().optional(),
      capturedAt: z.string().max(40).optional(),
    })
    .strict()
    .optional(),
}).superRefine((value, ctx) => {
  if (value.failure) return;
  for (const field of ["title", "description", "category"]) {
    if (!value[field]) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: "Required" });
  }
});
