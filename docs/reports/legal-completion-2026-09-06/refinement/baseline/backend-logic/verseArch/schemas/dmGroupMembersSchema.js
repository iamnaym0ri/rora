import { z } from "zod";

export const dmGroupMembersSchema = z.object({
  verseType: z.string().min(1).max(50),
  threadId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(80),
  ]),
  participantSubAccIds: z.array(
    z.union([
      z.number().int().positive(),
      z.string().min(1).max(40),
    ])
  ).min(1),
});
