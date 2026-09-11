import { z } from "zod";
import {
  SELF_VERSE_SIGNAL_EVENT_TYPES,
  SELF_VERSE_SIGNAL_TARGET_TYPES,
} from "../selfVerseSignals/selfVerseSignalService.js";

// Phase 4A — generic self-verse signal payload.
//
// Zod strips unknown keys when the validate middleware replaces req.body with
// the parsed result, so client-sent `weight` / `score` / `profile` / `vector`
// fields can never reach the handler: there is deliberately NO field for them.
// Signal weights are server-owned (selfVerseSignalService computes them); the
// only client input that influences a weight is the clamped dwell duration.
export const selfVerseSignalSchema = z.object({
  eventType: z.enum(SELF_VERSE_SIGNAL_EVENT_TYPES),
  targetType: z.enum(SELF_VERSE_SIGNAL_TARGET_TYPES),
  targetId: z.union([
    z.string().min(1).max(120),
    z.number().int().positive(),
  ]),
  // Optional context. `surface` is slug-normalized server-side; `meta` is
  // sanitized against a strict allowlist (lane/tag/promptKey/mediaType/source)
  // — everything else is structurally dropped by the service.
  surface: z.string().max(40).optional(),
  dwellMs: z.number().min(0).max(300000).optional(),
  durationMs: z.number().min(0).max(300000).optional(),
  eventValue: z.number().optional(),
  sessionId: z.string().max(80).optional(),
  meta: z.record(z.any()).optional(),
  // Runtime-context hints only. The route param owns the verse id and the
  // compiled manifest owns the recipe — these are never trusted for access.
  verseType: z.string().optional(),
  verseId: z.union([z.number().int().positive(), z.string().min(1)]).optional(),
});
