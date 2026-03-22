import { z } from "zod";

export const notificationsSchema = z.object({
  notification: z.object({
    reciver: z.union([z.string().min(1), z.number().int().positive()]),
    sender: z.union([z.string().min(1), z.number().int().positive()]),
    type: z.string().min(1).optional(),
    senderU: z.string().optional(),
    senderPfp: z.string().optional(),
    pfp: z.string().optional(),
    message: z.string().optional(),
    link: z.string().optional(),
    friend: z.string().optional(),
  }),
});
