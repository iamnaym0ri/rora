import { z } from "zod";

export const sendLookIntoMessageSchema = z.object({
  verseKey: z.string().min(1).max(50),
  // Phase 5: instance identity for self-verses. Required (server-side) to resolve
  // the sender subaccount by (user_id, verse_id) instead of the shared
  // aesthetic_club template key. Optional in the schema for predefined verses;
  // the handler fails closed when a self-verse send omits it.
  verseId: z.union([
    z.number().int().positive(),
    z.string().regex(/^\d+$/),
  ]).optional().nullable(),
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
