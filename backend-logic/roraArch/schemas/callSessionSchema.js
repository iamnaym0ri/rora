import { z } from "zod";

/**
 * Shared schema for endpoints that only require a sessionId:
 *   POST /calls/join
 *   POST /calls/token
 *   POST /calls/end
 *   POST /calls/leave
 */
export const callSessionSchema = z.object({
  sessionId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(200),
  ]),
});
