import { z } from "zod";

const userSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
}).passthrough();

const jsonOrObject = (schema) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }, schema);

const optionalString = z.string().max(4000).optional();

export const updateProfileSchema = z.object({
  user: jsonOrObject(userSchema).optional(),
  bio: optionalString,
  pfpUrl: optionalString,
  bannerUrl: optionalString,
  backgroundUrl: optionalString,
});
