import { z } from "zod";

const verseId = z.union([
  z.number().int().positive(),
  z.string().regex(/^\d+$/),
]).optional().nullable();

const messageTarget = {
  verseType: z.string().min(1),
  verseId,
};

export const verseDmMessageEditSchema = z.object({
  ...messageTarget,
  threadId: z.string().uuid(),
  content: z.string().trim().min(1).max(5000),
}).strict();

export const verseDmMessageDeleteSchema = z.object({
  ...messageTarget,
  threadId: z.string().uuid(),
}).strict();

const chatTarget = {
  ...messageTarget,
  channelKey: z.string().min(1).optional().nullable(),
  room_id: z.union([
    z.number().int().positive(),
    z.string().regex(/^\d+$/),
  ]).optional().nullable(),
  channel_id: z.union([
    z.number().int().positive(),
    z.string().regex(/^\d+$/),
  ]).optional().nullable(),
};

export const verseChatMessageEditSchema = z.object({
  ...chatTarget,
  content: z.string().trim().min(1).max(2000),
}).strict();

export const verseChatMessageDeleteSchema = z.object(chatTarget).strict();
