import { z } from "zod";

export const sendLookIntoMessageSchema = z.object({
  verseKey: z.string().min(1).max(50),
  threadId: z.union([
    z.number().int().positive(),
    z.string().min(1).max(100),
  ]),
  text: z.string().max(5000).optional().nullable(),
  replyToMessageId: z.union([
    z.number().int().positive(),
    z.string().min(1),
  ]).optional().nullable(),
  gif: z.object({
    id: z.string().max(100).optional(),
    url: z.string().max(2000),
    preview: z.string().max(2000).optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    title: z.string().max(500).optional(),
  }).optional().nullable(),
});
