// Showcase structural layout selection — the server-side authority.
//
// Layout is creation-time recipe configuration. It lives beside, and never
// inside, the Showcase Design Studio contract:
//   verse_recipe_instances.runtime_flags.showcase.layoutId
//
// This module is deliberately pure. The existing atomic Verse creation writer
// persists its contribution together with the recipe instance.

export const SHOWCASE_LAYOUT_ARCHETYPE_KEY = "gallery_showcase";
export const SHOWCASE_LAYOUT_RECIPE_KEY = "showcase_wall";
export const SHOWCASE_LAYOUT_RECIPE_VERSION = "1";

export const SHOWCASE_LAYOUT = Object.freeze({
  HOME_RAIL: "showcase.layout.homeRail.v1",
  PROMENADE: "showcase.layout.promenade.v1",
  CABINET: "showcase.layout.cabinet.v1",
});

export const SHOWCASE_CANONICAL_LAYOUT = SHOWCASE_LAYOUT.HOME_RAIL;
export const SHOWCASE_LAYOUT_UNRECOGNIZED = "showcase.layout.unrecognized";
export const SHOWCASE_LAYOUT_FLAG_NAMESPACE = "showcase";
export const SHOWCASE_LAYOUT_FLAG_KEY = "layoutId";

// NO `intent` HERE, DELIBERATELY, AND IT WAS MEASURED BOTH WAYS.
//
// The E1 audit found Showcase's three summaries already state what each layout
// FAVOURS — "a walk, not a grid", "breadth first ... provenance on every record"
// — rather than merely what it looks like, which is why Showcase was the one
// recipe that never converged on its canonical. Intent copy was drafted for it
// anyway, on a hypothesis that the other recipes having it left Showcase at a
// disadvantage. The hypothesis was wrong: the canonical rate was 50% with the
// copy and 50% without it. It moved no number, so it was reverted.
//
// Do not add it back without a measurement that says it helps.
export const SHOWCASE_LAYOUT_ENTRIES = Object.freeze([
  Object.freeze({
    id: SHOWCASE_LAYOUT.HOME_RAIL,
    label: "Home Rail",
    summary: "A standing index beside a featured stage — the balanced default.",
    canonical: true,
  }),
  Object.freeze({
    id: SHOWCASE_LAYOUT.PROMENADE,
    label: "Exhibition Promenade",
    summary: "Your work opens like a room and the collection is a walk, not a grid.",
    canonical: false,
  }),
  Object.freeze({
    id: SHOWCASE_LAYOUT.CABINET,
    label: "Catalogue Cabinet",
    summary: "Breadth first: an indexed catalogue with provenance on every record.",
    canonical: false,
  }),
]);

const ALLOWED_LAYOUT_IDS = Object.freeze(SHOWCASE_LAYOUT_ENTRIES.map((entry) => entry.id));
const ALLOWED_LAYOUT_ID_SET = new Set(ALLOWED_LAYOUT_IDS);
const LAYOUT_ID_SHAPE = /^showcase\.layout\.[A-Za-z0-9_]{1,48}\.v[0-9]{1,3}$/;
const MAX_LAYOUT_ID_LENGTH = 96;

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function showcaseLayoutIds() {
  return ALLOWED_LAYOUT_IDS.slice();
}

export function isRegisteredShowcaseLayout(value) {
  return typeof value === "string" && ALLOWED_LAYOUT_ID_SET.has(value);
}

export function isShowcaseLayoutIdentity({ archetypeKey, recipeKey, recipeVersion } = {}) {
  return String(archetypeKey || "").trim() === SHOWCASE_LAYOUT_ARCHETYPE_KEY
    && String(recipeKey || "").trim() === SHOWCASE_LAYOUT_RECIPE_KEY
    && String(recipeVersion == null || recipeVersion === "" ? SHOWCASE_LAYOUT_RECIPE_VERSION : recipeVersion).trim()
      === SHOWCASE_LAYOUT_RECIPE_VERSION;
}

export const SHOWCASE_LAYOUT_ERROR = Object.freeze({
  NOT_A_STRING: "showcase_layout_must_be_a_string",
  MALFORMED: "showcase_layout_is_malformed",
  UNKNOWN: "showcase_layout_is_not_registered",
  WRONG_RECIPE: "showcase_layout_requires_the_showcase_recipe",
});

export function validateShowcaseLayoutSelection({
  archetypeKey,
  recipeKey,
  recipeVersion,
  requestedLayoutId,
} = {}) {
  const eligible = isShowcaseLayoutIdentity({ archetypeKey, recipeKey, recipeVersion });
  const absent = requestedLayoutId === undefined || requestedLayoutId === null || requestedLayoutId === "";

  if (!eligible) {
    if (absent) return { ok: true, layoutId: null };
    return {
      ok: false,
      code: SHOWCASE_LAYOUT_ERROR.WRONG_RECIPE,
      message: "A Showcase layout can only be selected for the Showcase recipe.",
    };
  }
  if (absent) return { ok: true, layoutId: SHOWCASE_CANONICAL_LAYOUT };
  if (typeof requestedLayoutId !== "string") {
    return {
      ok: false,
      code: SHOWCASE_LAYOUT_ERROR.NOT_A_STRING,
      message: "The selected layout is not a recognized layout.",
    };
  }
  if (requestedLayoutId.length > MAX_LAYOUT_ID_LENGTH || !LAYOUT_ID_SHAPE.test(requestedLayoutId)) {
    return {
      ok: false,
      code: SHOWCASE_LAYOUT_ERROR.MALFORMED,
      message: "The selected layout is not a recognized layout.",
    };
  }
  if (!ALLOWED_LAYOUT_ID_SET.has(requestedLayoutId)) {
    return {
      ok: false,
      code: SHOWCASE_LAYOUT_ERROR.UNKNOWN,
      message: "The selected layout is not a recognized layout.",
    };
  }
  return { ok: true, layoutId: requestedLayoutId };
}

export function showcaseLayoutRuntimeFlags({
  archetypeKey,
  recipeKey,
  recipeVersion,
  layoutId,
  instanceStatus,
  isPredefined,
  isSynthetic,
} = {}) {
  if (
    isPredefined === true
    || isSynthetic === true
    || instanceStatus !== "active"
    || !isShowcaseLayoutIdentity({ archetypeKey, recipeKey, recipeVersion })
    || !isRegisteredShowcaseLayout(layoutId)
  ) return {};
  return {
    [SHOWCASE_LAYOUT_FLAG_NAMESPACE]: { [SHOWCASE_LAYOUT_FLAG_KEY]: layoutId },
  };
}

export function isActiveShowcaseLayoutInstance(instance) {
  return !!instance
    && String(instance.status || "") === "active"
    && String(instance.recipe_key || "") === SHOWCASE_LAYOUT_RECIPE_KEY;
}

export function resolveShowcaseLayoutSelection({ instance } = {}) {
  if (!isActiveShowcaseLayoutInstance(instance)) return null;
  const flags = isPlainObject(instance.runtime_flags) ? instance.runtime_flags : null;
  const scope = flags && isPlainObject(flags[SHOWCASE_LAYOUT_FLAG_NAMESPACE])
    ? flags[SHOWCASE_LAYOUT_FLAG_NAMESPACE]
    : null;
  const stored = scope ? scope[SHOWCASE_LAYOUT_FLAG_KEY] : undefined;
  if (stored === undefined || stored === null || stored === "") return SHOWCASE_CANONICAL_LAYOUT;
  if (isRegisteredShowcaseLayout(stored)) return stored;
  return SHOWCASE_LAYOUT_UNRECOGNIZED;
}

export function projectShowcaseRecipeStateLayout(instance) {
  const layoutKey = resolveShowcaseLayoutSelection({ instance });
  return { layoutKey: layoutKey || null };
}
