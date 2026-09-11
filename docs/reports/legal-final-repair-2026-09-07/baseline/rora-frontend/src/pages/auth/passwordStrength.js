// Local feedback only: this does not change the server's password policy.
export function passwordStrength(value) {
  if (!value) return { score: 0, label: "" };
  const normalized = value.toLowerCase().replace(/[@4]/g, "a").replace(/0/g, "o")
    .replace(/[1!]/g, "i").replace(/3/g, "e").replace(/[$5]/g, "s").replace(/7/g, "t");
  const predictable = /password|qwerty|letmein|welcome|iloveyou|admin|abcd|1234/i.test(value)
    || /password|qwerty|letmein|welcome|iloveyou|admin/i.test(normalized)
    || /(.{1,4})\1{2,}/i.test(value);
  if (value.length < 8 || predictable || new Set(value).size < 5) return { score: 1, label: "Weak" };
  const hasCapital = /\p{Lu}/u.test(value);
  const hasNumber = /\p{Nd}/u.test(value);
  const hasSpecial = /[\p{P}\p{S}]/u.test(value);
  if (value.length > 8 && hasCapital && hasNumber && hasSpecial) return { score: 4, label: "Strong" };
  const variety = [/\p{Ll}/u.test(value), hasCapital, hasNumber, hasSpecial].filter(Boolean).length;
  let score = value.length >= 20 ? 4 : value.length >= 16 ? 3 : value.length >= 12 ? 2 : 1;
  if (variety >= 3) score = Math.min(4, score + 1);
  if (/^\d+$/.test(value)) score = Math.min(2, score);
  score = Math.min(3, score);
  return { score, label: ["", "Weak", "Fair", "Good", "Strong"][score] };
}
