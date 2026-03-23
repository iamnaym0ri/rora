import { z } from "zod";

export const notificationsSchema = z.object({
  notification: z.object({
    reciver: z.union([z.string().min(1), z.number().int().positive()]),
    sender: z.union([z.string().min(1), z.number().int().positive()]).optional(),
    type: z.string().min(1).optional(),
    senderU: z.string().nullish().optional(),
    senderPfp: z.string().nullish().optional(),
    pfp: z.string().nullish().optional(),
    message: z.string().optional(),
    link: z.string().optional(),
    friend: z.string().optional(),
  }),
});
