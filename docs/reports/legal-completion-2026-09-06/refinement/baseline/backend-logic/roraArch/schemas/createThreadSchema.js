import { z } from "zod";

export const createThreadSchema = z.object({
  kind: z.enum(["dm", "group"]).optional().default("dm"),
  title: z.string().max(200).optional().nullable(),
  targetUserId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(40),
  ]).optional(),
  targetUsername: z.string().max(100).optional(),
  participantUserIds: z.array(
    z.union([z.number().int().positive(), z.string().min(1).max(40)])
  ).max(49).optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
});
