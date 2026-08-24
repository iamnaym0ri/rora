// Pure helpers for the describe-first Creator. Keeping these outside the JSX
// makes the request boundary and reroll-address rules directly testable.

export const GENERATED_DESCRIPTION_NOISE_FLOOR = 3;
export const GENERATED_VERSE_SLUG_MAX = 40;

const HAS_MEANING = /[\p{L}\p{N}]/u;

export function descriptionCanGenerate(value) {
  const description = String(value || "").trim();
  return description.length >= GENERATED_DESCRIPTION_NOISE_FLOOR
    && HAS_MEANING.test(description);
}

export function rerollSlugCandidate(baseSlug, attempt) {
  const number = Number(attempt);
  if (!Number.isInteger(number) || number < 2) return null;

  const suffix = `-${number}`;
  const roomForBase = GENERATED_VERSE_SLUG_MAX - suffix.length;
  const base = String(baseSlug || "verse").slice(0, roomForBase) || "verse";
  return `${base}${suffix}`;
}

export function generatedRecipeKey(result) {
  const explicit = String(result?.recipeKey || "").trim();
  if (explicit) return explicit;

  const recipeId = String(result?.recipeId || "").trim();
  if (!recipeId) return null;
  return recipeId.split(".").filter(Boolean).at(-1) || null;
}

// The backend's stable contracts still use generate/generation terminology.
// User-facing assembly surfaces pass server messages through here so that
// contract language cannot reintroduce the wrong product framing.
export function assemblyErrorCopy(value, fallback) {
  return String(value || fallback)
    .replace(/\bGeneration\b/g, "Assembly")
    .replace(/\bgeneration\b/g, "assembly")
    .replace(/\bGenerated\b/g, "Assembled")
    .replace(/\bgenerated\b/g, "assembled")
    .replace(/\bGenerate\b/g, "Assemble")
    .replace(/\bgenerate\b/g, "assemble");
}
