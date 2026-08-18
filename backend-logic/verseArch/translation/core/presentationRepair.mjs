// Translation Layer — deterministic contrast repair (recipe-agnostic).
//
// The platform already repairs a foreground to its floor, unsupervised and
// deterministically, on every DERIVED bed — that is what `accessibleOnAll` does
// in each recipe's token projection. On a DECLARED relationship it blocked, and
// inside generation "blocked" meant the whole Verse was discarded. This closes
// that asymmetry: same authority, same unchanged floor, applied in the one place
// where nobody is present to decide.
//
// It is a RESOLVER behaviour and deliberately not a Design Studio one. An owner
// who picks an illegible colour still gets a blocking diagnostic and a
// suggestion, because an owner is there to choose. A generating model is not.
//
// NO THRESHOLD MOVES. The repair walks the failing value TO the floor the
// contract already demands; `requiredRatio` is read from the coordinate's own
// declared relationships and passed through untouched.
//
// This lives in its own module rather than inside `resolver.mjs` because it is
// PURE — no request, no database, no authority — and the audit harness has to be
// able to import it to measure the repair rate without importing anything that
// can write. `resolver.mjs` re-exports it so callers keep one entry point.

import { isHex6, repairSuggestions } from "../../designStudio/designStudioRepairAuthority.js";

export const REPAIR_OUTCOME = Object.freeze({
  // The plan set the failing text colour itself.
  PLAN_FOREGROUND: "repaired_plan_foreground",
  // The plan moved the BED and the preset's text stopped clearing it. The bed is
  // likelier to be the thing the description actually asked for ("a deep green
  // background"), so the text moves and the bed is left alone.
  PRESET_FOREGROUND_ON_MOVED_BED: "repaired_preset_foreground_on_moved_bed",
  // Both sides came from the preset. That is a shipped preset failing on its
  // own — a platform defect, not a generation defect. Never repaired, always
  // reported loudly. `variantReachabilityCorpus` asserts all 24 presets are
  // clean, so this should never fire.
  PRESET_DEFECT: "preset_defect",
  // A failing pair whose foreground cannot be walked to its floor against every
  // bed it lands on, even at the pole.
  UNREPAIRABLE: "unrepairable",
});

export const MAX_REPAIR_ROUNDS = 3;

// A property key, in a person's words. DERIVED from the key itself rather than
// read from a table: a table of coordinate names would put recipe identifiers in
// core, which `translationCoreIsolation` exists to prevent, and it would go
// stale the first time a recipe registers a coordinate nobody remembered to add.
function humanizeProperty(propertyKey) {
  return String(propertyKey || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/\bcolor\b/g, "colour");
}

/**
 * One sentence an owner can act on. Says what moved and why, never that
 * something was wrong with their description.
 */
export function describeRepair(repair) {
  const brightness = (hex) =>
    [1, 3, 5].reduce((total, index) => total + parseInt(hex.slice(index, index + 2), 16), 0);
  const direction = brightness(repair.to) < brightness(repair.from) ? "deepened" : "lightened";
  const what = humanizeProperty(repair.coordinate.split(".")[1]);
  const bed = humanizeProperty(repair.background.split(".")[1]);
  return `The ${what} was ${direction} slightly so it stays readable on the ${bed}.`;
}

function operationKey(entry) {
  return `${entry.scope?.surfaceKey ?? entry.surfaceKey}.${entry.propertyKey}`;
}

/**
 * The value a coordinate resolves to under a given operation list — the
 * operation if one exists, otherwise the recipe base the contract declares.
 * The choice space already carries `base`, so this needs no contract read.
 */
function effectiveValue({ operations, choiceSpace, surfaceKey, propertyKey }) {
  const id = `${surfaceKey}.${propertyKey}`;
  const operation = operations.find((entry) => operationKey(entry) === id);
  if (operation) return operation.value;
  const coordinate = choiceSpace.coordinates.find((entry) =>
    entry.surfaceKey === surfaceKey && entry.propertyKey === propertyKey);
  return coordinate ? coordinate.base : undefined;
}

// Straight-line distance in sRGB bytes. Used only to choose BETWEEN two
// already-passing suggestions, so that the repaired colour is the one that
// moved least from what was asked for. It is not a perceptual metric and is not
// described as one.
function srgbDistance(from, to) {
  const channels = (hex) => [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
  const a = channels(from);
  const b = channels(to);
  return Math.sqrt(a.reduce((total, value, index) => total + ((value - b[index]) ** 2), 0));
}

/**
 * Turn one round of blocking diagnostics into a repaired operation list.
 *
 * Repairs the FOREGROUND of each failing pair and never the bed. The foreground
 * is judged against EVERY bed it lands on — read off `coordinate.readsOn`, not
 * off the one diagnostic that happened to fail — because repairing for the
 * failing bed alone can push the value through a sibling bed it was clearing.
 *
 * @returns {{ operations: Array, repairs: Array, blocked: Array }}
 */
export function repairBlockingDiagnostics({ diagnostics, operations, choiceSpace, plan }) {
  const overridden = new Set(plan.presentation.overrides.map((entry) =>
    `${entry.surfaceKey}.${entry.propertyKey}`));
  const next = operations.map((entry) => ({ ...entry }));
  const repairs = [];
  const blocked = [];
  const handled = new Set();

  for (const diagnostic of diagnostics) {
    if (diagnostic.severity !== "error") continue;
    const background = diagnostic.detail?.background;
    if (diagnostic.detail?.kind !== "contrast" || !background) {
      blocked.push({ outcome: REPAIR_OUTCOME.UNREPAIRABLE, code: diagnostic.code, detail: diagnostic.detail || null });
      continue;
    }
    const foregroundId = `${diagnostic.surfaceKey}.${diagnostic.propertyKey}`;
    if (handled.has(foregroundId)) continue;

    const coordinate = choiceSpace.coordinates.find((entry) =>
      entry.surfaceKey === diagnostic.surfaceKey && entry.propertyKey === diagnostic.propertyKey);
    const foregroundValue = effectiveValue({
      operations: next, choiceSpace,
      surfaceKey: diagnostic.surfaceKey, propertyKey: diagnostic.propertyKey,
    });
    if (typeof foregroundValue !== "string" || !isHex6(foregroundValue)) {
      blocked.push({ outcome: REPAIR_OUTCOME.UNREPAIRABLE, coordinate: foregroundId, reason: "foreground_is_not_a_flat_colour" });
      continue;
    }

    // Every bed this foreground reads on, with the strictest floor any of them
    // demands. Falls back to the diagnostic when the coordinate carries no
    // declared relationship, which cannot happen for a contrast diagnostic but
    // costs nothing to survive.
    const beds = (coordinate?.readsOn?.length ? coordinate.readsOn : [{
      surfaceKey: background.surfaceKey,
      propertyKey: background.propertyKey,
      minimumRatio: diagnostic.detail.requiredRatio,
    }]);
    const requiredRatio = Math.max(...beds.map((entry) => entry.minimumRatio));
    const backgrounds = beds.map((entry) => effectiveValue({
      operations: next, choiceSpace,
      surfaceKey: entry.surfaceKey, propertyKey: entry.propertyKey,
    })).filter((value) => value !== undefined);

    // Both sides preset-supplied: a shipped preset failing on its own. Never
    // repaired — repairing it would hide a platform defect behind a Verse that
    // happens to look fine.
    const bedId = `${background.surfaceKey}.${background.propertyKey}`;
    if (!overridden.has(foregroundId) && !overridden.has(bedId)) {
      blocked.push({
        outcome: REPAIR_OUTCOME.PRESET_DEFECT,
        coordinate: foregroundId,
        background: bedId,
        presetKey: plan.presentation.presetKey,
        measuredRatio: diagnostic.detail.measuredRatio ?? null,
        requiredRatio: diagnostic.detail.requiredRatio ?? null,
      });
      continue;
    }

    const suggestions = repairSuggestions({ value: foregroundValue, backgrounds, requiredRatio });
    if (suggestions.length === 0) {
      blocked.push({
        outcome: REPAIR_OUTCOME.UNREPAIRABLE,
        coordinate: foregroundId,
        background: bedId,
        measuredRatio: diagnostic.detail.measuredRatio ?? null,
        requiredRatio,
      });
      continue;
    }
    // Whichever passing suggestion moved least from the colour that was asked
    // for. `repairSuggestions` returns the nearest passing shade toward each
    // pole plus the poles themselves; the poles lose this comparison unless
    // they are genuinely the closest answer.
    const chosen = [...suggestions]
      .sort((left, right) =>
        srgbDistance(foregroundValue, left.value) - srgbDistance(foregroundValue, right.value))[0];

    const index = next.findIndex((entry) => operationKey(entry) === foregroundId);
    const repaired = {
      operation: "set",
      scope: { kind: "verse", surfaceKey: diagnostic.surfaceKey },
      propertyKey: diagnostic.propertyKey,
      value: chosen.value,
    };
    if (index === -1) next.push(repaired); else next[index] = repaired;

    handled.add(foregroundId);
    repairs.push({
      outcome: overridden.has(foregroundId)
        ? REPAIR_OUTCOME.PLAN_FOREGROUND
        : REPAIR_OUTCOME.PRESET_FOREGROUND_ON_MOVED_BED,
      coordinate: foregroundId,
      background: bedId,
      from: foregroundValue,
      to: chosen.value,
      measuredBefore: diagnostic.detail.measuredRatio ?? null,
      measuredAfter: chosen.ratio,
      requiredRatio,
    });
  }

  return { operations: next, repairs, blocked };
}
