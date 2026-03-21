import { z } from "zod";

const legacyUserSchema = z.object({}).passthrough();

const jsonOrObject = (schema) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }, schema);

export const createSubaccountSchema = z.object({
  user: jsonOrObject(legacyUserSchema),
  verseType: z.string().trim().min(1).max(64),
});
