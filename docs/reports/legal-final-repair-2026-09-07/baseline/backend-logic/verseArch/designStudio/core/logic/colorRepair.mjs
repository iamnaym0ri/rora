// Variant Layer — Design Studio — deterministic, optional colour repair.
//
// A blocking message that does not offer a way out is a dead end. This module
// computes the ways out — and nothing else. It NEVER mutates a draft, never
// changes a second property because the first one failed, and never runs
// implicitly: every suggestion it returns becomes an ordinary, undoable set
// operation only when the owner chooses it.
//
// Three properties matter and each is testable:
//
//   1. DETERMINISTIC — same inputs, same 8-bit output, every run, every engine.
//      The search is a fixed bisection over a fixed number of steps followed by
//      an exact re-verification against the same authority the resolver uses.
//   2. GAMUT-BOUNDED — a candidate is always an sRGB mix between the owner's
//      own colour and #000000 or #FFFFFF, so it can never leave sRGB and can
//      never need clamping.
//   3. HONEST — this is a bounded sRGB channel mix toward a pole. It keeps the
//      colour recognisably related to what the owner chose, and it does NOT
//      claim to hold hue or chroma constant. Nothing here is described as
//      perceptually equivalent, because that has not been proven.
//
// The verdict authority is `paintContrastLowerBound`, the same function the
// resolver uses, so a suggestion this module calls passing cannot be rejected
// by the resolver a moment later.

import { paintContrastLowerBound } from "./valueSchema.mjs";

export const REPAIR_ACTIONS = Object.freeze({
  LIGHTER: "repair.lighter",
  DARKER: "repair.darker",
  WHITE: "repair.white",
  BLACK: "repair.black",
});

const WHITE = "#FFFFFF";
const BLACK = "#000000";

// 1/512 resolution over the mix parameter: finer than 8-bit output can express,
// so the bisection always converges onto an exact byte boundary.
const BISECTION_STEPS = 9;

function channelsOf(hex) {
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
}

function toHex(rgb) {
  return `#${rgb.map((value) => {
    const clamped = Math.max(0, Math.min(255, Math.round(value)));
    return clamped.toString(16).padStart(2, "0").toUpperCase();
  }).join("")}`;
}

export function isHex6(value) {
  return typeof value === "string" && /^#[0-9A-Fa-f]{6}$/.test(value);
}

// `amount` is the share of `toward`. Linear in sRGB bytes — the same mix idiom
// the recipe's own reviewed chrome ladder uses, so the Studio and the renderer
// never disagree about what "a little lighter" means.
export function mixToward(color, toward, amount) {
  const from = channelsOf(color);
  const to = channelsOf(toward);
  return toHex(from.map((value, index) => value + ((to[index] - value) * amount)));
}

/**
 * The guaranteed contrast of one opaque colour against EVERY bed it must clear.
 * Returns 0 when any bed is not provably opaque, so an unverifiable bed can
 * never be repaired past by accident.
 */
export function worstContrast(color, backgrounds) {
  let worst = Infinity;
  for (const background of backgrounds) {
    const bound = paintContrastLowerBound(color, background);
    if (!bound.ok) return 0;
    if (bound.ratio < worst) worst = bound.ratio;
  }
  return worst === Infinity ? 0 : worst;
}

/**
 * The nearest colour to `color`, on the straight sRGB line toward one pole,
 * that clears `requiredRatio` against every background.
 *
 * @returns {{ value: string, ratio: number } | null} null when even the pole fails
 */
export function nearestPassingShade(color, backgrounds, requiredRatio, direction) {
  if (!isHex6(color) || !Array.isArray(backgrounds) || backgrounds.length === 0) return null;
  const pole = direction === "lighter" ? WHITE : BLACK;
  const poleRatio = worstContrast(pole, backgrounds);
  // The pole is the best this direction can ever do. If it fails, no amount of
  // walking toward it will pass, and inventing an unrelated hue would be a
  // silent redesign rather than a repair.
  if (poleRatio + 1e-9 < requiredRatio) return null;
  if (worstContrast(color, backgrounds) + 1e-9 >= requiredRatio) {
    return { value: color.toUpperCase(), ratio: worstContrast(color, backgrounds) };
  }

  let low = 0;
  let high = 1;
  for (let step = 0; step < BISECTION_STEPS; step += 1) {
    const mid = (low + high) / 2;
    if (worstContrast(mixToward(color, pole, mid), backgrounds) + 1e-9 >= requiredRatio) {
      high = mid;
    } else {
      low = mid;
    }
  }
  // Bisection converges on the parameter; the answer must be an exact byte
  // triple that actually passes, so the boundary is re-verified and nudged
  // outward at 8-bit resolution rather than trusted.
  for (let step = 0; step <= 16; step += 1) {
    const candidate = mixToward(color, pole, Math.min(1, high + (step / 512)));
    const ratio = worstContrast(candidate, backgrounds);
    if (ratio + 1e-9 >= requiredRatio) return { value: candidate, ratio };
  }
  return { value: pole, ratio: poleRatio };
}

/**
 * Every repair the Studio may offer for one failing colour, in a fixed order.
 *
 * Black and white are offered only when they are not already the answer a
 * directional suggestion produced, so the owner never sees the same colour
 * twice under two names.
 */
export function repairSuggestions({ value, backgrounds = [], requiredRatio = 4.5 } = {}) {
  if (!isHex6(value) || backgrounds.length === 0) return [];
  const suggestions = [];
  const push = (actionKey, result) => {
    if (!result) return;
    if (result.value.toUpperCase() === value.toUpperCase()) return;
    if (suggestions.some((entry) => entry.value === result.value)) return;
    suggestions.push(Object.freeze({
      actionKey,
      value: result.value,
      ratio: Math.round(result.ratio * 100) / 100,
    }));
  };
  push(REPAIR_ACTIONS.LIGHTER, nearestPassingShade(value, backgrounds, requiredRatio, "lighter"));
  push(REPAIR_ACTIONS.DARKER, nearestPassingShade(value, backgrounds, requiredRatio, "darker"));
  const whiteRatio = worstContrast(WHITE, backgrounds);
  if (whiteRatio + 1e-9 >= requiredRatio) {
    push(REPAIR_ACTIONS.WHITE, { value: WHITE, ratio: whiteRatio });
  }
  const blackRatio = worstContrast(BLACK, backgrounds);
  if (blackRatio + 1e-9 >= requiredRatio) {
    push(REPAIR_ACTIONS.BLACK, { value: BLACK, ratio: blackRatio });
  }
  return Object.freeze(suggestions);
}

/**
 * Which segment of a gradient is the one that actually fails.
 *
 * A two-stop ramp whose endpoints both pass can still run straight through the
 * foreground's own luminance in between. Telling the owner "the gradient fails"
 * is useless; telling them WHICH pair of stops encloses the failure lets them
 * move one colour and keep their design.
 *
 * @returns {{ index: number, from: string, to: string, ratio: number } | null}
 */
export function failingGradientSegment(foreground, paint, requiredRatio) {
  if (!isHex6(foreground) || !paint || typeof paint !== "object") return null;
  const stops = Array.isArray(paint.stops) ? paint.stops : null;
  if (!stops || stops.length < 2) return null;
  let worst = null;
  for (let index = 0; index < stops.length - 1; index += 1) {
    const segment = {
      mode: "linear_gradient",
      angle: 0,
      stops: [
        { position: 0, color: stops[index].color },
        { position: 1, color: stops[index + 1].color },
      ],
    };
    const bound = paintContrastLowerBound(foreground, segment);
    if (!bound.ok) continue;
    if (bound.ratio + 1e-9 >= requiredRatio) continue;
    if (worst === null || bound.ratio < worst.ratio) {
      worst = {
        index,
        from: stops[index].color,
        to: stops[index + 1].color,
        ratio: Math.round(bound.ratio * 100) / 100,
      };
    }
  }
  return worst ? Object.freeze(worst) : null;
}
