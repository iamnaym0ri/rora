import { z } from "zod";

export const createCallSchema = z.object({
  operationId: z.uuid().optional(),
  scope: z.enum(["main", "verse"]).optional().default("main"),
  threadId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(200),
  ]).optional().nullable(),
  verseKey: z.string().min(1).max(50).optional().nullable(),
  mode: z.enum(["vc", "stage"]).optional().default("vc"),
  // The caller started with the camera on: the incoming-call island says
  // "is video calling" (owner, 6 Nov). Not an access or admission input.
  video: z.boolean().optional(),
});
