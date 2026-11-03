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
  // `provider`/`providerId` are what the shared client sends and what
  // parseAndValidateGif requires; the object schema used to strip them, so
  // every Look Into GIF was refused as invalid_gif.
  // Multipart sends the GIF as a JSON string (the shared client appends
  // JSON.stringify(gif)); JSON bodies send the object. parseAndValidateGif
  // accepts both.
  gif: z.union([z.string().max(4000), z.object({
    type: z.string().max(20).optional(),
    provider: z.string().max(20).optional(),
    providerId: z.string().max(100).optional(),
    previewUrl: z.string().max(2000).optional().nullable(),
    id: z.string().max(100).optional(),
    url: z.string().max(2000),
    preview: z.string().max(2000).optional(),
    // The picker normalizes unavailable dimensions to null. Multipart GIF
    // JSON already preserves those; the JSON/staged lane must accept the same
    // descriptor, rather than reject an otherwise valid text+GIF submission.
    width: z.number().int().positive().optional().nullable(),
    height: z.number().int().positive().optional().nullable(),
    title: z.string().max(500).optional(),
  })]).optional().nullable(),
});
