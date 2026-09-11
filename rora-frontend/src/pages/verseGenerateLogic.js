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

// Advisory only, and deliberately so.
//
// Whether a description is enough to build from is a judgement the assembler
// makes, not a rule a regex can hold: "a portfolio for my film photography" is
// six words and perfectly workable, while forty words of mood with nothing in
// them is not. So this never blocks the button — it only offers a nudge while
// someone is still typing, which is the one moment a nudge costs nothing.
export const DESCRIPTION_THIN_WORDS = 8;

export function descriptionLooksThin(value) {
  const words = String(value || "").trim().split(/\s+/).filter(Boolean);
  return words.length > 0 && words.length < DESCRIPTION_THIN_WORDS;
}

// The two answers that are NOT failures: the assembler read the description and
// needs more to go on, or what was asked for is not a thing Rora makes. Both
// come back as 422s beside real errors, and both must be presented as guidance
// — a person who is told "error" reads it as "Rora broke", not "say more".
// `validation_failed` is here because the backend folds two answers into it,
// and the one that actually reaches people is the classifier saying it could
// not tell what the description describes — the same conversation as the other
// two, arriving from the same first call.
export const DESCRIPTION_GUIDANCE_CODES = new Set([
  "description_needs_detail",
  "description_out_of_scope",
  "validation_failed",
  // Not currently emitted — the route folds it into `validation_failed` — but
  // it is the same answer, and if it ever surfaces it must not arrive red.
  "recipe_unresolved",
]);

export function isDescriptionGuidance(code) {
  return DESCRIPTION_GUIDANCE_CODES.has(String(code || "").trim());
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
