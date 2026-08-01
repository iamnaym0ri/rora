// Channel Hub member profile — the personal canvas gate.
//
// PURE. This module owns NO paint logic. It is a bounded call site for the ONE
// structured-paint authority (`shared/designStudio/logic/valueSchema.mjs`):
//
//   * `parsePaintValue`          — the closed schema, the sanctioned colour
//                                  formats (hex6/hex8 ONLY — never oklch), the
//                                  angle rule (integer 0–360, 360≡0, no
//                                  modulo), the strict focal point (0–1,
//                                  rejected not clamped), and 2–5 strictly
//                                  ascending stops.
//   * `paintContrastLowerBound`  — the analytic, whole-interpolated-field
//                                  accessibility decision.
//
// There is no second parser, no second canonicalizer, no second contrast
// implementation, and no override path. A paint that fails or cannot be
// measured is not applied to the preview and cannot be saved.

import {
  parsePaintValue,
  paintContrastLowerBound,
} from "../../../../shared/designStudio/logic/valueSchema.mjs";

import {
  PAINT_CONTRAST_FOREGROUNDS,
  PROFILE_CANVAS_SCRIM,
  PROFILE_PAINT_VALUE_SCHEMA,
} from "./profileContract.js";

// ── Scrim compositing ──────────────────────────────────────────────────────
// The member canvas always renders under a fixed legibility scrim, so the
// surface text actually sits on the COMPOSITED result. Compositing is a
// per-channel affine map (c' = s·a + c·(1−a)) and browsers interpolate each
// sRGB channel linearly, so compositing every stop and then interpolating is
// exactly equal to interpolating and then compositing. Judging the composited
// stops therefore judges the composited field — the authority's enclosure
// argument carries over unchanged.
function channelsOf(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

function compositeOverScrim(hex) {
  const scrim = channelsOf(PROFILE_CANVAS_SCRIM.color);
  const alpha = PROFILE_CANVAS_SCRIM.alpha;
  const out = channelsOf(hex).map((value, index) =>
    Math.round((scrim[index] * alpha) + (value * (1 - alpha))));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function compositePaint(paint) {
  if (paint.mode === "solid") {
    return { mode: "solid", color: compositeOverScrim(paint.color) };
  }
  return {
    ...paint,
    stops: paint.stops.map((stop) => ({ ...stop, color: compositeOverScrim(stop.color) })),
  };
}

/**
 * Parse a candidate member canvas paint through the shared authority.
 *
 * Strict: no repair, no clamping, no modulo. The only canonicalizations that
 * happen are the authority's own (360→0 for angle, and its numeric handling).
 *
 * @returns {{ok:true, value:object} | {ok:false, reason:string, path:string|null}}
 */
export function parseProfileCanvasPaint(input) {
  try {
    return { ok: true, value: parsePaintValue(input, PROFILE_PAINT_VALUE_SCHEMA, "$") };
  } catch (error) {
    return {
      ok: false,
      reason: error?.code || "invalid_paint",
      path: typeof error?.path === "string" ? error.path : null,
    };
  }
}

/**
 * The accessibility decision. Analytic, whole-field, and deciding.
 *
 * An `ok:false` result from the authority is INDETERMINATE and is treated as a
 * failure — never as a pass. Stop-by-stop inspection and rendered sampling are
 * not consulted here and can never authorize a paint.
 *
 * @returns {{ok:true, ratios:object} | {ok:false, reason:string, foreground:string, ratio:number|null}}
 */
export function evaluateProfileCanvasContrast(paint) {
  const composited = compositePaint(paint);
  const ratios = {};
  for (const foreground of PAINT_CONTRAST_FOREGROUNDS) {
    const result = paintContrastLowerBound(foreground.color, composited);
    if (result.ok !== true) {
      // Indeterminate — the authority could not prove a bound. Fail closed.
      return {
        ok: false,
        reason: `indeterminate:${result.reason}`,
        foreground: foreground.key,
        ratio: null,
      };
    }
    if (result.ratio < foreground.minRatio) {
      return {
        ok: false,
        reason: "below_minimum",
        foreground: foreground.key,
        ratio: Number(result.ratio.toFixed(3)),
      };
    }
    ratios[foreground.key] = Number(result.ratio.toFixed(3));
  }
  return { ok: true, ratios };
}

/**
 * Full gate: schema first, then the analytic contrast decision. Used
 * identically by the preview path and the authoritative save path so a paint
 * can never be previewed that could not be saved.
 */
export function gateProfileCanvasPaint(input) {
  const parsed = parseProfileCanvasPaint(input);
  if (!parsed.ok) return parsed;
  const contrast = evaluateProfileCanvasContrast(parsed.value);
  if (!contrast.ok) {
    return {
      ok: false,
      reason: "contrast_failed",
      path: "$",
      contrast,
    };
  }
  return { ok: true, value: parsed.value, ratios: contrast.ratios };
}

export const __testables = { compositeOverScrim, compositePaint };
