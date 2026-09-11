// Rora's existing Terms of Service require an age of at least 16.
// Use calendar dates in UTC; never turn a birthday into a local timestamp.
export const MINIMUM_AGE = 16;

export function validateBirthDate(value, now = new Date()) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return { valid: false, code: "invalid_birth_date", message: "Enter your full birthday." };
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return { valid: false, code: "invalid_birth_date", message: "Enter a valid birthday." };
  }
  const today = now.toISOString().slice(0, 10);
  if (value > today) {
    return { valid: false, code: "invalid_birth_date", message: "Your birthday cannot be in the future." };
  }
  let age = now.getUTCFullYear() - year;
  if (now.getUTCMonth() + 1 < month || (now.getUTCMonth() + 1 === month && now.getUTCDate() < day)) age -= 1;
  if (age < MINIMUM_AGE) {
    return { valid: false, code: "age_requirement_not_met", message: "You must be at least 16 to use Rora." };
  }
  return { valid: true, value };
}
