import { validateBirthDate } from "../../../../shared/auth/birthdayPolicy.js";
export { birthDateInputError } from "../../../../shared/auth/birthdayPolicy.js";
export function birthDateError(value, now = new Date()) {
  const result = validateBirthDate(value, now);
  return result.valid ? "" : result.message;
}
