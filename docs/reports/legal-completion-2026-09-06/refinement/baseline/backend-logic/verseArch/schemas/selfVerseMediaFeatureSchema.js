import { z } from "zod";
import { SELF_VERSE_FEATURE_KINDS } from "../selfVerseMediaFeatures/selfVerseMediaFeatureService.js";

// Phase 4B — manager-only operational bodies. Zod strips unknown keys when
// the validate middleware replaces req.body, so no client field beyond these
// can reach the handlers (there is deliberately NO field for embeddings,
// vectors, scores, or target overrides — the verse id comes from the route
// and the recipe from the compiled manifest).

export const selfVerseMediaFeatureProcessSchema = z.object({
  limit: z.number().int().min(1).max(25).optional(),
});

export const selfVerseMediaFeatureClusterSchema = z.object({
  featureKind: z.enum(SELF_VERSE_FEATURE_KINDS).optional(),
  threshold: z.number().min(0.5).max(0.98).optional(),
});
