import { z } from "zod";
import { validateBirthDate } from "../contracts/birthdayPolicy.js";

export const birthDateSchema = z.string().superRefine((value, context) => {
  const result = validateBirthDate(value);
  // Eligibility rejection must reach the service so it can persist a review hold.
  if (!result.valid && result.code !== "age_requirement_not_met") context.addIssue({ code: "custom", message: result.message });
});

export const completeBirthdaySchema = z.object({ birthDate: birthDateSchema }).strict();
