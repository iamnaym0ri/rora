// Keep the calendar-date policy in sync with the backend birthdayPolicy.
export function birthDateError(value, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return "Enter your full birthday.";
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return "Enter a valid birthday.";
  if (value > now.toISOString().slice(0, 10)) return "Your birthday cannot be in the future.";
  let age = now.getUTCFullYear() - year;
  if (now.getUTCMonth() + 1 < month || (now.getUTCMonth() + 1 === month && now.getUTCDate() < day)) age -= 1;
  return age < 16 ? "You must be at least 16 to use Rora." : "";
}
