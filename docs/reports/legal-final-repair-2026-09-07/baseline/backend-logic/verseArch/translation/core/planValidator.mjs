// Translation Layer V2 — the hostile-input boundary (recipe-agnostic).
//
// Everything a model produces arrives here, and nothing reaches a writer that
// has not left here as a `validated` plan. This is the ONLY place in the
// translation layer that is allowed to say "yes".
//
// Why this file has to exist at all, precisely:
//
//   The builder validator iterates its DECLARED schema keys and does not reject
//   unknown top-level keys (verified: a builder config carrying `EVIL_KEY`
//   compiles clean). `translateLegacyToCanonical` then preserves the ENTIRE
//   builder input under `builderSurface` in canonical config. So an unknown
//   model-authored key is not ignored — it is persisted. That is the hole this
//   validator closes, and it closes it by rejecting unknown keys rather than
//   stripping them: a plan that contains something we do not understand is a
//   plan we do not understand, and stripping would hide that.
//
// Posture:
//   · reject, never coerce — the one exception is whitespace normalization,
//     which is applied to a COPY and re-checked afterwards;
//   · every failure is structured `{ path, code, detail }` so the planner can
//     retry with the exact reason appended;
//   · validation is exhaustive, not fail-fast: one round trip should surface
//     every problem, or a two-attempt retry budget is wasted on one error at a
//     time;
//   · pure — no I/O, no DB, no request. The choice space is injected.

import {
  findCoordinate,
  findLayout,
  findPreset,
} from "./choiceSpace.mjs";
import {
  FORBIDDEN_CONTENT_KEYS,
  IDENTITY_BOUNDS,
  MAX_OVERRIDES,
  PLAN_ERROR,
  PLAN_KEYS,
  PLAN_VERSION,
  REQUIRED_KEYS,
  planError,
} from "./planSchema.mjs";

const HEX6 = /^#[0-9A-Fa-f]{6}$/;
// C0 and C1 control characters, minus the whitespace we normalize away. A
// generated string has no business carrying a NUL, a bidi override or an
// escape — those are payload, not prose.
const CONTROL_CHARACTERS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069]/;

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Collapse runs of whitespace and trim. Applied to a COPY: the validated plan
 * carries the normalized text, and every bound below is checked AFTER
 * normalization, so padding can never be used to smuggle length past a cap.
 * Newlines survive inside work bodies only — see `normalizeBody`.
 */
function normalizeInline(value) {
  return String(value).replace(/\s+/g, " ").trim();
}

// Work bodies are prose and legitimately contain paragraph breaks. Collapse
// horizontal runs and cap consecutive newlines at two, so structure survives
// but a thousand blank lines cannot pad a body past a length check.
function normalizeBody(value) {
  return String(value)
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .trim();
}

class PlanErrors {
  constructor() {
    this.errors = [];
  }

  add(path, code, detail) {
    this.errors.push(planError(path, code, detail));
  }

  get ok() {
    return this.errors.length === 0;
  }
}

/**
 * Exact-key enforcement for one object level. Returns false when the value is
 * not an object at all, so callers can skip descending into it.
 */
function checkKeys(errors, value, path, allowed, required) {
  if (!isPlainObject(value)) {
    errors.add(path, PLAN_ERROR.NOT_AN_OBJECT, "Expected an object.");
    return false;
  }
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      errors.add(
        `${path}/${key}`,
        PLAN_ERROR.UNKNOWN_KEY,
        `Unknown key "${key}". Allowed keys here: ${allowed.join(", ")}.`,
      );
    }
  }
  for (const key of required) {
    if (value[key] === undefined || value[key] === null) {
      errors.add(`${path}/${key}`, PLAN_ERROR.MISSING_KEY, `"${key}" is required.`);
    }
  }
  return true;
}

/**
 * Validate one text field and return its normalized form (or null on failure).
 * Every generated string in the plan goes through here.
 */
function takeString(errors, raw, path, { max, min = 1, multiline = false, required = true }) {
  if (raw === undefined || raw === null) {
    if (required) errors.add(path, PLAN_ERROR.MISSING_KEY, "This text is required.");
    return null;
  }
  if (typeof raw !== "string") {
    errors.add(path, PLAN_ERROR.WRONG_TYPE, "Expected text.");
    return null;
  }
  if (CONTROL_CHARACTERS.test(raw)) {
    errors.add(path, PLAN_ERROR.CONTROL_CHARACTERS, "Text contains control or bidirectional characters.");
    return null;
  }
  const normalized = multiline ? normalizeBody(raw) : normalizeInline(raw);
  if (normalized.length === 0) {
    if (required) errors.add(path, PLAN_ERROR.STRING_EMPTY, "This text must not be empty.");
    return null;
  }
  if (normalized.length < min) {
    errors.add(
      path,
      PLAN_ERROR.STRING_TOO_SHORT,
      `Too short: ${normalized.length} characters, minimum ${min}.`,
    );
    return null;
  }
  if (normalized.length > max) {
    errors.add(
      path,
      PLAN_ERROR.STRING_TOO_LONG,
      `Too long: ${normalized.length} characters, maximum ${max}.`,
    );
    return null;
  }
  return normalized;
}

// ------------------------------------------------------- coordinate values --

/**
 * Judge one override value against the coordinate's OWN declared schema. The
 * contract carries per-coordinate bounds — notably three DIFFERENT font lists —
 * so nothing here may consult a shared allowlist.
 */
function validateCoordinateValue(errors, coordinate, value, path) {
  const id = `${coordinate.surfaceKey}.${coordinate.propertyKey}`;

  if (coordinate.kind === "color") {
    if (typeof value !== "string" || !HEX6.test(value)) {
      errors.add(path, PLAN_ERROR.VALUE_OUT_OF_BOUNDS, `${id} takes a #RRGGBB hex colour.`);
      return null;
    }
    return value.toUpperCase();
  }

  if (coordinate.kind === "fontFamily") {
    if (typeof value !== "string" || !coordinate.values.includes(value)) {
      errors.add(
        path,
        PLAN_ERROR.VALUE_OUT_OF_BOUNDS,
        `${id} takes one of: ${coordinate.values.join(", ")}.`,
      );
      return null;
    }
    return value;
  }

  // `number` and `length` share a schema shape — `{min, max, step}`, with
  // `length` additionally carrying a `unit` the CONTRACT re-applies. Reader's
  // contract has only `number`; Channel Hub's carries a `length`
  // (`channel_node.cardTitleSize`, 13–17px step 0.5). The V1 validator, written
  // against Reader alone, would have rejected every Channel Hub size override
  // as "an unsupported value kind" — the exact class of Reader assumption C
  // exists to remove.
  if (coordinate.kind === "number" || coordinate.kind === "length") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      errors.add(path, PLAN_ERROR.WRONG_TYPE,
        `${id} takes a number${coordinate.unit ? ` in ${coordinate.unit}` : ""}.`);
      return null;
    }
    if (value < coordinate.min || value > coordinate.max) {
      errors.add(
        path,
        PLAN_ERROR.VALUE_OUT_OF_BOUNDS,
        `${id} must be between ${coordinate.min} and ${coordinate.max}${coordinate.unit ? coordinate.unit : ""}.`,
      );
      return null;
    }
    // Snap to the contract's declared step. The contract's own value parser is
    // the final judge; quantizing here means a model that returns 0.873 gets a
    // usable 0.87 rather than a rejection it cannot learn from.
    const steps = Math.round((value - coordinate.min) / coordinate.step);
    const snapped = Number((coordinate.min + steps * coordinate.step).toFixed(6));
    return Math.min(coordinate.max, Math.max(coordinate.min, snapped));
  }

  if (coordinate.kind === "paint") {
    if (!isPlainObject(value)) {
      errors.add(path, PLAN_ERROR.WRONG_TYPE, `${id} takes a paint object.`);
      return null;
    }
    const mode = value.mode;
    if (!coordinate.modes.includes(mode)) {
      errors.add(
        path,
        PLAN_ERROR.VALUE_OUT_OF_BOUNDS,
        `${id} takes a paint with mode one of: ${coordinate.modes.join(", ")}.`,
      );
      return null;
    }
    if (mode === "solid") {
      const keys = Object.keys(value);
      if (keys.length !== 2 || !keys.includes("mode") || !keys.includes("color")) {
        errors.add(path, PLAN_ERROR.UNKNOWN_KEY, `A solid paint carries exactly "mode" and "color".`);
        return null;
      }
      if (typeof value.color !== "string" || !HEX6.test(value.color)) {
        errors.add(path, PLAN_ERROR.VALUE_OUT_OF_BOUNDS, `${id} colour must be #RRGGBB.`);
        return null;
      }
      return { mode: "solid", color: value.color.toUpperCase() };
    }
    // Gradients carry stop geometry this validator does not model. Rather than
    // guess at a shape the contract will re-judge anyway, V1 declines them: a
    // preset already supplies every gradient the platform ships.
    errors.add(
      path,
      PLAN_ERROR.VALUE_OUT_OF_BOUNDS,
      `${id} accepts only {"mode":"solid","color":"#RRGGBB"} from a generated plan.`,
    );
    return null;
  }

  errors.add(path, PLAN_ERROR.WRONG_TYPE, `${id} has an unsupported value kind.`);
  return null;
}

// -------------------------------------------------------------- sections ----

function validateContractBinding(errors, raw, choiceSpace) {
  if (!checkKeys(errors, raw, "/contractBinding", PLAN_KEYS.contractBinding, REQUIRED_KEYS.contractBinding)) {
    return null;
  }
  if (raw.recipe !== choiceSpace.recipe) {
    errors.add(
      "/contractBinding/recipe",
      PLAN_ERROR.WRONG_RECIPE,
      `Expected "${choiceSpace.recipe}".`,
    );
  }
  // A rotated contract mid-flight must not be applied against the plan that was
  // reasoned about under the old one.
  if (raw.contractHash !== choiceSpace.contract.contractHash) {
    errors.add(
      "/contractBinding/contractHash",
      PLAN_ERROR.CONTRACT_HASH_MISMATCH,
      `Expected "${choiceSpace.contract.contractHash}".`,
    );
  }
  return {
    recipe: choiceSpace.recipe,
    contractHash: choiceSpace.contract.contractHash,
  };
}

function validateStructure(errors, raw, choiceSpace) {
  if (!checkKeys(errors, raw, "/structure", PLAN_KEYS.structure, REQUIRED_KEYS.structure)) return null;

  const layout = findLayout(choiceSpace, raw.layoutId);
  if (!layout) {
    errors.add(
      "/structure/layoutId",
      PLAN_ERROR.UNKNOWN_LAYOUT,
      `Not a registered layout. Choose one of: ${choiceSpace.layouts.map((l) => l.id).join(", ")}.`,
    );
  }

  if (!choiceSpace.builderEnums.tone.includes(raw.tone)) {
    errors.add(
      "/structure/tone",
      PLAN_ERROR.UNKNOWN_TONE,
      `Choose one of: ${choiceSpace.builderEnums.tone.join(", ")}.`,
    );
  }

  const paletteKeys = choiceSpace.builderEnums.heroPalette.map((palette) => palette.key);
  if (!paletteKeys.includes(raw.heroPalette)) {
    errors.add(
      "/structure/heroPalette",
      PLAN_ERROR.UNKNOWN_HERO_PALETTE,
      `Choose one of: ${paletteKeys.join(", ")}.`,
    );
  }

  return errors.ok
    ? { layoutId: raw.layoutId, tone: raw.tone, heroPalette: raw.heroPalette }
    : null;
}

function validatePresentation(errors, raw, choiceSpace) {
  if (!checkKeys(errors, raw, "/presentation", PLAN_KEYS.presentation, REQUIRED_KEYS.presentation)) {
    return null;
  }

  if (!findPreset(choiceSpace, raw.presetKey)) {
    errors.add(
      "/presentation/presetKey",
      PLAN_ERROR.UNKNOWN_PRESET,
      `Not a registered preset. Choose one of: ${choiceSpace.presets.map((p) => p.presetKey).join(", ")}.`,
    );
  }

  const overrides = [];
  if (raw.overrides !== undefined && raw.overrides !== null) {
    if (!Array.isArray(raw.overrides)) {
      errors.add("/presentation/overrides", PLAN_ERROR.WRONG_TYPE, "Expected a list.");
      return null;
    }
    const maxOverrides = Number.isFinite(choiceSpace.maxOverrides)
      ? choiceSpace.maxOverrides
      : MAX_OVERRIDES;
    if (raw.overrides.length > maxOverrides) {
      errors.add(
        "/presentation/overrides",
        PLAN_ERROR.TOO_MANY_OVERRIDES,
        `At most ${maxOverrides} overrides; the preset supplies the rest.`,
      );
    }
    const seen = new Set();
    raw.overrides.forEach((entry, index) => {
      const path = `/presentation/overrides/${index}`;
      if (!checkKeys(errors, entry, path, PLAN_KEYS.override, REQUIRED_KEYS.override)) return;

      const coordinate = findCoordinate(choiceSpace, entry.surfaceKey, entry.propertyKey);
      if (!coordinate) {
        errors.add(
          path,
          PLAN_ERROR.UNKNOWN_COORDINATE,
          `${entry.surfaceKey}.${entry.propertyKey} is not an editable coordinate.`,
        );
        return;
      }

      const id = `${entry.surfaceKey}.${entry.propertyKey}`;
      if (seen.has(id)) {
        errors.add(path, PLAN_ERROR.DUPLICATE_OVERRIDE, `${id} is overridden more than once.`);
        return;
      }
      seen.add(id);

      const value = validateCoordinateValue(errors, coordinate, entry.value, `${path}/value`);
      if (value === null) return;
      overrides.push({
        surfaceKey: entry.surfaceKey,
        propertyKey: entry.propertyKey,
        value,
      });
    });
  }

  return errors.ok ? { presetKey: raw.presetKey, overrides } : null;
}

function validateIdentityFraming(errors, raw, bounds) {
  if (!checkKeys(errors, raw, "/content/identity", PLAN_KEYS.identity, REQUIRED_KEYS.identity)) return null;
  const displayName = takeString(errors, raw.displayName, "/content/identity/displayName", {
    max: bounds.displayName,
  });
  // A bio describing the SPACE'S remit, not a fabricated biography of a person.
  // Nothing in a validator can tell those apart — the prompt is what makes the
  // distinction and the bound is what keeps it from becoming an essay.
  const bio = takeString(errors, raw.bio, "/content/identity/bio", {
    max: bounds.bio,
  });
  return displayName && bio ? { displayName, bio } : null;
}

/**
 * Container NAMES. Not titles with prose behind them, not entries, not works.
 *
 * `key` is optional: the recipe's own metadata authority derives it from the
 * label and its slugifier is the only correct one. A supplied key is still
 * bounds- and pattern-checked so a plan cannot smuggle a long or exotic string
 * through a field the normalizer would merely clamp.
 */
function validateScaffold(errors, raw, bounds, scaffoldPolicy) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    errors.add("/content/scaffold", PLAN_ERROR.WRONG_TYPE, "Expected a list of container names.");
    return null;
  }
  // A recipe whose containers cannot be created programmatically must not be
  // handed any. Reporting this as a bound rather than silently dropping them
  // keeps the prompt honest: the model is told, and the retry can fix it.
  if (scaffoldPolicy?.supported !== true && raw.length > 0) {
    errors.add(
      "/content/scaffold",
      PLAN_ERROR.SCAFFOLD_COUNT,
      `This recipe has no programmatic container writer. Return an empty list; received ${raw.length}.`,
    );
    return null;
  }
  if (raw.length > bounds.scaffoldMax) {
    errors.add(
      "/content/scaffold",
      PLAN_ERROR.SCAFFOLD_COUNT,
      `At most ${bounds.scaffoldMax} containers; received ${raw.length}. Fewer, better-named containers beat more.`,
    );
  }

  const scaffold = [];
  const seenLabels = new Set();
  const seenKeys = new Set();

  raw.forEach((entry, index) => {
    const path = `/content/scaffold/${index}`;
    if (!checkKeys(errors, entry, path, PLAN_KEYS.scaffold, REQUIRED_KEYS.scaffold)) return;

    const label = takeString(errors, entry.label, `${path}/label`, { max: bounds.scaffoldLabel });
    if (!label) return;

    let key = null;
    if (entry.key !== undefined && entry.key !== null) {
      key = takeString(errors, entry.key, `${path}/key`, {
        max: bounds.scaffoldKey,
        required: false,
      });
      if (key && !bounds.scaffoldKeyPattern.test(key)) {
        errors.add(`${path}/key`, PLAN_ERROR.VALUE_OUT_OF_BOUNDS,
          "A container key is lowercase letters, digits and hyphens, starting with a letter or digit.");
        return;
      }
    }

    // Two containers with the same name are one container and a mistake.
    const labelFold = label.toLowerCase();
    if (seenLabels.has(labelFold)) {
      errors.add(`${path}/label`, PLAN_ERROR.DUPLICATE_SCAFFOLD, `"${label}" is already used.`);
      return;
    }
    seenLabels.add(labelFold);
    if (key) {
      if (seenKeys.has(key)) {
        errors.add(`${path}/key`, PLAN_ERROR.DUPLICATE_SCAFFOLD, `"${key}" is already used.`);
        return;
      }
      seenKeys.add(key);
    }

    scaffold.push({ label, ...(key ? { key } : {}) });
  });

  return scaffold;
}

function validateContent(errors, raw, choiceSpace) {
  if (!checkKeys(errors, raw, "/content", PLAN_KEYS.content, REQUIRED_KEYS.content)) return null;

  const tagline = takeString(errors, raw.tagline, "/content/tagline", {
    max: IDENTITY_BOUNDS.tagline,
  });
  const description = takeString(errors, raw.description, "/content/description", {
    max: IDENTITY_BOUNDS.description,
  });
  const identity = validateIdentityFraming(errors, raw.identity, choiceSpace.bounds);
  const scaffold = validateScaffold(errors, raw.scaffold, choiceSpace.bounds, choiceSpace.scaffold);

  return errors.ok ? { tagline, description, identity, scaffold } : null;
}

/**
 * V2 doctrine gate. Walks the WHOLE raw plan and rejects, by name, any key that
 * means the model tried to author content.
 *
 * Why a separate pass rather than relying on exact-key enforcement: the
 * per-level check would already reject `content.works`, but it would report it
 * as an incidental unknown key at one path — indistinguishable in a log from a
 * typo. A content regression is a PROMPT regression and has to be legible as
 * one, in the log, in the retry prompt and in a test. It also catches content
 * nested somewhere the key checks never descend into, e.g. an override value
 * carrying an object with a `body`.
 */
function checkNoAuthoredContent(errors, value, path = "", depth = 0) {
  if (depth > 8 || value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((entry, index) => checkNoAuthoredContent(errors, entry, `${path}/${index}`, depth + 1));
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_CONTENT_KEYS.includes(key)) {
      errors.add(
        `${path}/${key}`,
        PLAN_ERROR.CONTENT_FORBIDDEN,
        `"${key}" is prohibited. Generation configures and frames the space; it never authors what goes in it. Remove it entirely.`,
      );
      continue;
    }
    checkNoAuthoredContent(errors, child, `${path}/${key}`, depth + 1);
  }
}

// ------------------------------------------------------------------ entry ---

/**
 * Validate a model-authored plan against the closed choice space.
 *
 * @returns {{ ok: true, plan: object } | { ok: false, errors: Array<{path,code,detail}> }}
 *
 * On success `plan` is a NEWLY CONSTRUCTED object containing only recognized
 * fields with normalized values. The input object is never forwarded, so an
 * unknown key cannot survive by reference even if a future edit forgot to
 * reject it.
 */
export function validatePlan(rawPlan, choiceSpace) {
  const errors = new PlanErrors();

  // Doctrine first. A plan carrying authored content is rejected as exactly
  // that, before anything else about it is judged.
  checkNoAuthoredContent(errors, rawPlan);
  if (!errors.ok) return { ok: false, errors: errors.errors };

  if (!checkKeys(errors, rawPlan, "", PLAN_KEYS.root, REQUIRED_KEYS.root)) {
    return { ok: false, errors: errors.errors };
  }

  if (rawPlan.planVersion !== PLAN_VERSION) {
    errors.add("/planVersion", PLAN_ERROR.WRONG_PLAN_VERSION, `Expected ${PLAN_VERSION}.`);
  }

  const contractBinding = validateContractBinding(errors, rawPlan.contractBinding, choiceSpace);
  const structure = validateStructure(errors, rawPlan.structure, choiceSpace);
  const presentation = validatePresentation(errors, rawPlan.presentation, choiceSpace);
  const content = validateContent(errors, rawPlan.content, choiceSpace);

  if (!errors.ok) return { ok: false, errors: errors.errors };

  const plan = Object.freeze({
    planVersion: PLAN_VERSION,
    contractBinding,
    structure,
    presentation,
    content,
  });
  VALIDATED_PLANS.add(plan);
  return { ok: true, plan };
}

// A brand held by `validatePlan` output only. The resolver refuses anything that
// did not come from here, so "this plan was validated" cannot be asserted by a
// caller merely assembling an object of the right shape — including a future
// caller that means well.
const VALIDATED_PLANS = new WeakSet();

export function isValidatedPlan(plan) {
  return VALIDATED_PLANS.has(plan);
}
