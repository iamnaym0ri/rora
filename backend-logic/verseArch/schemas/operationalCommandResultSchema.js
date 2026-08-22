import { z } from "zod";
import { COMMAND_RESULT_OUTCOMES } from "../operationalTelemetry/operationalTelemetryVocabulary.js";

const token = z.string().trim().min(1).max(160);

export const operationalCommandResultSchema = z.object({
  commandId: token,
  intent: z.string().trim().min(1).max(128),
  correlationId: token,
  state: z.enum(COMMAND_RESULT_OUTCOMES),
  reason: z.string().trim().min(1).max(160).regex(/^[a-z][a-z0-9_]*$/).nullable().optional(),
  durationMs: z.number().int().min(0).max(24 * 60 * 60 * 1000).optional(),
});

