// Channel Hub Profile Overlay — the browser-side canvas gate.
//
// PURE. This is a bounded CALL SITE for the one structured-paint authority
// (`shared/designStudio/logic/valueSchema.mjs`), imported directly through the
// browser-safe `shared/designStudio/logic` boundary. There is no second parser,
// no second canonicalizer, and no second contrast implementation anywhere in
// this surface.
//
// It exists so the editor can tell a member *immediately* why a paint is
// rejected. The server runs the identical gate on save and is authoritative —
// this can never authorize anything the server would refuse, because both call
// the same functions with the same schema and the same scrim.

import {
  parsePaintValue,
  paintContrastLowerBound,
} from "../../../../../../shared/designStudio/logic/valueSchema.mjs";

// These MUST match the server's `profileContract.js`. The parity test
// (`channelHubProfileContractParity.mjs`) fails if they drift.
export const PROFILE_PAINT_SCHEMA = Object.freeze({
  kind: "paint",
  modes: Object.freeze(["linear_gradient", "radial_gradient", "solid"]),
  formats: Object.freeze(["hex6"]),
});

export const PAINT_CONTRAST_FOREGROUNDS = Object.freeze([
  { key: "body", label: "Body text", color: "#EAEDF3", minRatio: 4.5 },
  { key: "dim", label: "Quiet text", color: "#A3ABBA", minRatio: 4.5 },
  { key: "focus", label: "Focus ring", color: "#F07A4B", minRatio: 3 },
]);

export const PROFILE_CANVAS_SCRIM = Object.freeze({ color: "#0C0C0D", alpha: 0.72 });

export const PAINT_STOP_LIMITS = Object.freeze({ min: 2, max: 5 });
export const PAINT_ANGLE_LIMITS = Object.freeze({ min: 0, max: 360 });

// Five recipe tones. Curated swatches come first and an exact hex field is
// offered alongside — never a free colour wheel, which would invite values the
// closed format cannot express.
export const CANVAS_SWATCHES = Object.freeze([
  { key: "ink", label: "Ink", color: "#0A0A0C" },
  { key: "slate", label: "Slate", color: "#101018" },
  { key: "ember", label: "Ember", color: "#160E0A" },
  { key: "moss", label: "Moss", color: "#0A1410" },
  { key: "iris", label: "Iris", color: "#12101C" },
]);

function channelsOf(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

// Compositing is a per-channel affine map and browsers interpolate each sRGB
// channel linearly, so compositing the stops and then interpolating equals
// interpolating and then compositing. Judging the composited stops therefore
// judges the composited field — identical to the server.
function compositeOverScrim(hex) {
  const scrim = channelsOf(PROFILE_CANVAS_SCRIM.color);
  const { alpha } = PROFILE_CANVAS_SCRIM;
  const out = channelsOf(hex).map((value, index) =>
    Math.round((scrim[index] * alpha) + (value * (1 - alpha))));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function compositePaint(paint) {
  if (paint.mode === "solid") return { mode: "solid", color: compositeOverScrim(paint.color) };
  return { ...paint, stops: paint.stops.map((s) => ({ ...s, color: compositeOverScrim(s.color) })) };
}

/**
 * Gate a candidate paint: the closed schema first, then the analytic
 * whole-field contrast bound.
 *
 * A failing or INDETERMINATE result is a failure. There is no override, no
 * "apply anyway", and no per-member exemption — the returned object carries no
 * token that could be used to bypass it.
 *
 * @returns {{ok:true, value:object, ratios:object}
 *   | {ok:false, reason:string, message:string, foreground?:string}}
 */
export function gateCanvasPaint(input) {
  let parsed;
  try {
    parsed = parsePaintValue(input, PROFILE_PAINT_SCHEMA, "$");
  } catch {
    return {
      ok: false,
      reason: "invalid_paint",
      message: "That background isn't valid.",
    };
  }

  const composited = compositePaint(parsed);
  const ratios = {};
  for (const foreground of PAINT_CONTRAST_FOREGROUNDS) {
    const result = paintContrastLowerBound(foreground.color, composited);
    if (result.ok !== true) {
      // Indeterminate — the authority could not prove a bound. Fail closed.
      return {
        ok: false,
        reason: "contrast_indeterminate",
        foreground: foreground.key,
        message: "That background can't be checked for contrast, so it can't be used.",
      };
    }
    if (result.ratio < foreground.minRatio) {
      return {
        ok: false,
        reason: "contrast_failed",
        foreground: foreground.key,
        ratio: Number(result.ratio.toFixed(2)),
        message: `Too light to save. ${foreground.label} needs ${foreground.minRatio}:1 across the whole background.`,
      };
    }
    ratios[foreground.key] = Number(result.ratio.toFixed(2));
  }

  return { ok: true, value: parsed, ratios };
}

/** A default the member can start from — always one that passes the gate. */
export function defaultPaintFor(mode) {
  if (mode === "solid") return { mode: "solid", color: "#101018" };
  if (mode === "linear_gradient") {
    return {
      mode: "linear_gradient",
      angle: 135,
      stops: [{ position: 0, color: "#0A0A0C" }, { position: 1, color: "#181820" }],
    };
  }
  return {
    mode: "radial_gradient",
    shape: "ellipse",
    focalPoint: { x: 0.5, y: 0.3 },
    stops: [{ position: 0, color: "#181820" }, { position: 1, color: "#0A0A0C" }],
  };
}

/** Convert a paint between kinds while preserving as much intent as possible. */
export function convertPaintTo(mode, current) {
  if (!current) return defaultPaintFor(mode);
  if (current.mode === mode) return current;
  const stops = Array.isArray(current.stops) && current.stops.length >= 2
    ? current.stops
    : [{ position: 0, color: current.color || "#0A0A0C" }, { position: 1, color: "#181820" }];

  if (mode === "solid") return { mode: "solid", color: stops[0].color };
  if (mode === "linear_gradient") {
    return { mode: "linear_gradient", angle: Number.isInteger(current.angle) ? current.angle : 135, stops };
  }
  return {
    mode: "radial_gradient",
    shape: current.shape === "circle" ? "circle" : "ellipse",
    focalPoint: current.focalPoint || { x: 0.5, y: 0.3 },
    stops,
  };
}

export const __testables = { compositeOverScrim, compositePaint };
