import { z } from "zod";
import { validateBirthDate } from "../contracts/birthdayPolicy.js";

export const birthDateSchema = z.string().superRefine((value, context) => {
  const result = validateBirthDate(value);
  if (!result.valid) context.addIssue({ code: "custom", message: result.message });
});

export const completeBirthdaySchema = z.object({ birthDate: birthDateSchema }).strict();
