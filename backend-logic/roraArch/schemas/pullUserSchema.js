import { z } from "zod";

export const pullUserSchema = z.object({
  identifier: z.union([
    z.string().min(1),
    z.number().int().positive(),
  ]).optional(),
  username: z.string().min(1).optional(),
  id: z.union([z.string().min(1), z.number().int().positive()]).optional(),
  email: z.string().min(1).optional(),
}).refine(
  (data) => data.identifier || data.username || data.id || data.email,
  { message: "At least one of identifier, username, id, or email is required" },
);
