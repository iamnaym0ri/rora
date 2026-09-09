// One UTC calendar policy for the browser and server. No eligible default date.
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
  if (value > now.toISOString().slice(0, 10)) {
    return { valid: false, code: "invalid_birth_date", message: "Your birthday cannot be in the future." };
  }
  let age = now.getUTCFullYear() - year;
  if (now.getUTCMonth() + 1 < month || (now.getUTCMonth() + 1 === month && now.getUTCDate() < day)) age -= 1;
  if (age < MINIMUM_AGE) {
    return { valid: false, code: "age_requirement_not_met", message: "You cannot create a Rora account with this birthday. Contact us if this is a mistake." };
  }
  return { valid: true, value };
}
export function birthDateInputError(value, now = new Date()) {
  const result = validateBirthDate(value, now);
  return result.valid || result.code === "age_requirement_not_met" ? "" : result.message;
}

// Only classify a valid calendar date already found below the minimum.
export function declaredAgeBand(value, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const age = Number(today.slice(0, 4)) - Number(value.slice(0, 4)) - (today.slice(5) < value.slice(5) ? 1 : 0);
  return age < 13 ? "self_declared_under_13" : "self_declared_under_16";
}
