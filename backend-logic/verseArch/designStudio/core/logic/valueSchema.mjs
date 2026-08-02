import {
  PRESENTATION_DIAGNOSTIC_CODES,
  failPresentation,
} from "./shapeContractErrors.mjs";
import {
  assertArray,
  assertBoolean,
  assertBoundedString,
  assertCanonicalId,
  assertExactKeys,
  assertFiniteNumber,
  assertPlainObject,
  assertStableKey,
  isPlainObject,
  uniqueBy,
  utf8Compare,
} from "./schemaUtilities.mjs";

export const VALUE_SCHEMA_KINDS = Object.freeze([
  "enum",
  "boolean",
  "color",
  "number",
  "fontFamily",
  "fontWeight",
  "length",
  "shadow",
  "resourceImage",
  // DS-RP closure — bounded background paint (solid / linear / radial). The
  // plain `color` kind is deliberately untouched: text, icons, borders, and
  // focus rings must stay single-colour and must never accept a gradient.
  "paint",
]);

export const PAINT_MODES = Object.freeze(["solid", "linear_gradient", "radial_gradient"]);
export const PAINT_GRADIENT_SHAPES = Object.freeze(["circle", "ellipse"]);
export const PAINT_STOP_LIMITS = Object.freeze({ min: 2, max: 5 });
export const PAINT_ANGLE_LIMITS = Object.freeze({ min: 0, max: 360 });

export const SANCTIONED_NUMBER_UNITS = Object.freeze([
  "unitless",
  "percent",
  "ratio",
  "degrees",
  "milliseconds",
]);
export const SANCTIONED_LENGTH_UNITS = Object.freeze(["px", "rem"]);
export const RESOURCE_IMAGE_CROPS = Object.freeze(["cover", "contain"]);

function failSchema(path) {
  failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA, { path });
}

function normalizeStableValues(values, path, { max = 64 } = {}) {
  assertArray(values, path, {
    min: 1,
    max,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
  });
  const out = values.map((value, index) =>
    assertStableKey(value, `${path}/${index}`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
    }));
  uniqueBy(out, (value) => value, path, PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA);
  return out.sort(utf8Compare);
}

function normalizeNumberDescriptor(input, path, kind) {
  assertExactKeys(input, {
    required: ["kind", "min", "max", "step", "unit"],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
  });
  const min = assertFiniteNumber(input.min, `${path}/min`, {
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
  });
  const max = assertFiniteNumber(input.max, `${path}/max`, {
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
  });
  const step = assertFiniteNumber(input.step, `${path}/step`, {
    min: Number.MIN_VALUE,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
  });
  if (min > max || step > max - min + Number.EPSILON) failSchema(path);
  const allowedUnits = kind === "length" ? SANCTIONED_LENGTH_UNITS : SANCTIONED_NUMBER_UNITS;
  if (!allowedUnits.includes(input.unit)) failSchema(`${path}/unit`);
  return { kind, min, max, step, unit: input.unit };
}

export function parseValueSchema(input, path = "$") {
  assertPlainObject(input, path, PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA);
  if (!VALUE_SCHEMA_KINDS.includes(input.kind)) failSchema(`${path}/kind`);

  switch (input.kind) {
    case "enum":
      assertExactKeys(input, {
        required: ["kind", "values"],
        path,
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      });
      return { kind: "enum", values: normalizeStableValues(input.values, `${path}/values`) };
    case "boolean":
      assertExactKeys(input, {
        required: ["kind", "justificationKey"],
        path,
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      });
      return {
        kind: "boolean",
        justificationKey: assertStableKey(input.justificationKey, `${path}/justificationKey`, {
          code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
        }),
      };
    case "color":
      assertExactKeys(input, {
        required: ["kind", "formats"],
        path,
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      });
      assertArray(input.formats, `${path}/formats`, {
        min: 1,
        max: 2,
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      });
      if (input.formats.some((value) => value !== "hex6" && value !== "hex8")) {
        failSchema(`${path}/formats`);
      }
      uniqueBy(
        input.formats,
        (value) => value,
        `${path}/formats`,
        PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      );
      return { kind: "color", formats: [...input.formats].sort(utf8Compare) };
    case "number":
      return normalizeNumberDescriptor(input, path, "number");
    case "fontFamily":
      assertExactKeys(input, {
        required: ["kind", "values"],
        path,
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      });
      return { kind: "fontFamily", values: normalizeStableValues(input.values, `${path}/values`, { max: 32 }) };
    case "fontWeight": {
      assertExactKeys(input, {
        required: ["kind", "values"],
        path,
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      });
      assertArray(input.values, `${path}/values`, {
        min: 1,
        max: 9,
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      });
      const values = input.values.map((value, index) => {
        if (!Number.isInteger(value) || value < 100 || value > 900 || value % 100 !== 0) {
          failSchema(`${path}/values/${index}`);
        }
        return value;
      });
      uniqueBy(values, (value) => value, `${path}/values`, PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA);
      return { kind: "fontWeight", values: values.sort((a, b) => a - b) };
    }
    case "length":
      return normalizeNumberDescriptor(input, path, "length");
    case "shadow":
      assertExactKeys(input, {
        required: ["kind", "values"],
        path,
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      });
      return { kind: "shadow", values: normalizeStableValues(input.values, `${path}/values`, { max: 32 }) };
    case "paint": {
      assertExactKeys(input, {
        required: ["kind", "modes", "formats"],
        path,
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      });
      assertArray(input.modes, `${path}/modes`, {
        min: 1,
        max: PAINT_MODES.length,
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      });
      if (input.modes.some((mode) => !PAINT_MODES.includes(mode))) failSchema(`${path}/modes`);
      uniqueBy(
        input.modes,
        (mode) => mode,
        `${path}/modes`,
        PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      );
      assertArray(input.formats, `${path}/formats`, {
        min: 1,
        max: 2,
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      });
      if (input.formats.some((value) => value !== "hex6" && value !== "hex8")) {
        failSchema(`${path}/formats`);
      }
      uniqueBy(
        input.formats,
        (value) => value,
        `${path}/formats`,
        PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      );
      return {
        kind: "paint",
        modes: [...input.modes].sort(utf8Compare),
        formats: [...input.formats].sort(utf8Compare),
      };
    }
    case "resourceImage":
      assertExactKeys(input, {
        required: ["kind", "allowedCrops", "altRequired"],
        path,
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      });
      assertArray(input.allowedCrops, `${path}/allowedCrops`, {
        min: 1,
        max: RESOURCE_IMAGE_CROPS.length,
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      });
      if (input.allowedCrops.some((value) => !RESOURCE_IMAGE_CROPS.includes(value))) {
        failSchema(`${path}/allowedCrops`);
      }
      uniqueBy(
        input.allowedCrops,
        (value) => value,
        `${path}/allowedCrops`,
        PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
      );
      return {
        kind: "resourceImage",
        allowedCrops: [...input.allowedCrops].sort(utf8Compare),
        altRequired: assertBoolean(
          input.altRequired,
          `${path}/altRequired`,
          PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
        ),
      };
    default:
      failSchema(`${path}/kind`);
  }
}

function matchesStep(value, schema) {
  const quotient = (value - schema.min) / schema.step;
  return Math.abs(quotient - Math.round(quotient)) < 1e-9;
}

export function parseResourceImageDescriptor(input, schema, path = "$") {
  assertExactKeys(input, {
    required: ["resourceId", "alt", "crop", "focalPoint"],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE,
  });
  assertCanonicalId(
    input.resourceId,
    `${path}/resourceId`,
    PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE,
  );
  const alt = assertBoundedString(input.alt, `${path}/alt`, {
    min: schema.altRequired ? 1 : 0,
    max: 512,
    code: PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE,
  });
  if (!schema.allowedCrops.includes(input.crop)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE, { path: `${path}/crop` });
  }
  assertExactKeys(input.focalPoint, {
    required: ["x", "y"],
    path: `${path}/focalPoint`,
    code: PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE,
  });
  return {
    resourceId: input.resourceId,
    alt,
    crop: input.crop,
    focalPoint: {
      x: assertFiniteNumber(input.focalPoint.x, `${path}/focalPoint/x`, { min: 0, max: 1 }),
      y: assertFiniteNumber(input.focalPoint.y, `${path}/focalPoint/y`, { min: 0, max: 1 }),
    },
  };
}

function parseColorLiteral(input, formats, path, code) {
  if (typeof input !== "string") failPresentation(code, { path });
  const format = /^#[0-9a-fA-F]{6}$/.test(input)
    ? "hex6"
    : /^#[0-9a-fA-F]{8}$/.test(input) ? "hex8" : null;
  if (!format || !formats.includes(format)) failPresentation(code, { path });
  return input.toUpperCase();
}

// A gradient is an ordered, bounded, fully declarative structure. There is no
// place to hide a CSS string, a URL, a function, a selector, or an unbounded
// stop list: every field is exact-keyed and range-checked, and the whole value
// is canonicalized by the ordinary Shape Contract path.
function parsePaintStops(input, formats, path, code) {
  assertArray(input, path, {
    min: PAINT_STOP_LIMITS.min,
    max: PAINT_STOP_LIMITS.max,
    code,
  });
  let previous = -1;
  return input.map((stop, index) => {
    const itemPath = `${path}/${index}`;
    assertExactKeys(stop, { required: ["position", "color"], path: itemPath, code });
    const position = assertFiniteNumber(stop.position, `${itemPath}/position`, {
      min: 0,
      max: 1,
      code,
    });
    // Strictly increasing: equal or reversed stops have no deterministic paint.
    if (position <= previous) failPresentation(code, { path: `${itemPath}/position` });
    previous = position;
    return {
      position,
      color: parseColorLiteral(stop.color, formats, `${itemPath}/color`, code),
    };
  });
}

export function parsePaintValue(input, schema, path = "$", code = PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE) {
  if (!isPlainObject(input) || !schema.modes.includes(input.mode)) {
    failPresentation(code, { path: `${path}/mode` });
  }
  if (input.mode === "solid") {
    assertExactKeys(input, { required: ["mode", "color"], path, code });
    return {
      mode: "solid",
      color: parseColorLiteral(input.color, schema.formats, `${path}/color`, code),
    };
  }
  if (input.mode === "linear_gradient") {
    assertExactKeys(input, { required: ["mode", "angle", "stops"], path, code });
    const angle = assertFiniteNumber(input.angle, `${path}/angle`, {
      min: PAINT_ANGLE_LIMITS.min,
      max: PAINT_ANGLE_LIMITS.max,
      code,
    });
    if (!Number.isInteger(angle)) failPresentation(code, { path: `${path}/angle` });
    return {
      mode: "linear_gradient",
      // 0deg and 360deg are the same rendered paint. Canonicalizing 360 to 0
      // here means two identical gradients can never produce two different
      // canonical values or contract hashes.
      angle: angle === PAINT_ANGLE_LIMITS.max ? PAINT_ANGLE_LIMITS.min : angle,
      stops: parsePaintStops(input.stops, schema.formats, `${path}/stops`, code),
    };
  }
  assertExactKeys(input, { required: ["mode", "shape", "focalPoint", "stops"], path, code });
  if (!PAINT_GRADIENT_SHAPES.includes(input.shape)) {
    failPresentation(code, { path: `${path}/shape` });
  }
  assertExactKeys(input.focalPoint, { required: ["x", "y"], path: `${path}/focalPoint`, code });
  return {
    mode: "radial_gradient",
    shape: input.shape,
    focalPoint: {
      x: assertFiniteNumber(input.focalPoint.x, `${path}/focalPoint/x`, { min: 0, max: 1, code }),
      y: assertFiniteNumber(input.focalPoint.y, `${path}/focalPoint/y`, { min: 0, max: 1, code }),
    },
    stops: parsePaintStops(input.stops, schema.formats, `${path}/stops`, code),
  };
}

// Every colour a paint declares. NOTE: the declared stops are NOT sufficient to
// judge a gradient's accessibility — see `paintContrastLowerBound`.
export function paintColorStops(value) {
  if (!isPlainObject(value)) return [];
  if (value.mode === "solid") return [value.color];
  return Array.isArray(value.stops) ? value.stops.map((stop) => stop.color) : [];
}

// ── Conservative gradient contrast ──────────────────────────────────────────
//
// Checking only the declared stops is unsound. A gradient from #000000 to
// #FFFFFF clears 3:1 at BOTH endpoints against mid-grey text, yet passes
// straight through 1:1 in between. Text sits on the whole interpolated field,
// so the whole field must be judged.
//
// The bound below is rigorous rather than sampled. Browsers interpolate each
// sRGB channel linearly between adjacent stops, and the sRGB→linear transfer
// function is monotonic, so within one segment each channel's linear-light
// value stays between its two endpoint values. Relative luminance is a
// positive weighted sum of those three independently bounded terms, so
//
//   L(t) ∈ [ Σ wᵢ·min(lᵢ₀, lᵢ₁) , Σ wᵢ·max(lᵢ₀, lᵢ₁) ]   for all t in [0,1]
//
// is a guaranteed enclosure — it can under-state contrast but never over-state
// it. If the foreground luminance falls inside a segment's enclosure, the
// segment may render text on an identical luminance, so the bound is 1.0 and
// the pair fails. This never claims accessibility it cannot prove.

const LUMINANCE_WEIGHTS = Object.freeze([0.2126, 0.7152, 0.0722]);

function linearizeChannel(byte) {
  const srgb = byte / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

// Returns linear-light channels, or null when the colour is not fully opaque —
// an unknown composed background is never assumed readable.
function opaqueLinearChannels(hex) {
  if (typeof hex !== "string") return null;
  if (/^#[0-9a-fA-F]{8}$/.test(hex) && hex.slice(7, 9).toUpperCase() !== "FF") return null;
  if (!/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(hex)) return null;
  return [1, 3, 5].map((index) => linearizeChannel(parseInt(hex.slice(index, index + 2), 16)));
}

function luminanceOf(channels) {
  return channels.reduce((total, value, index) => total + (LUMINANCE_WEIGHTS[index] * value), 0);
}

function ratioBetween(foregroundLuminance, backgroundLuminance) {
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Guaranteed lower bound on the contrast between an opaque foreground colour
 * and every point of a paint (solid or gradient).
 *
 * @returns {{ ok: true, ratio: number } | { ok: false, reason: string }}
 */
export function paintContrastLowerBound(foreground, paint) {
  const foregroundChannels = opaqueLinearChannels(foreground);
  if (!foregroundChannels) return { ok: false, reason: "foreground_not_opaque" };
  const foregroundLuminance = luminanceOf(foregroundChannels);

  const colors = typeof paint === "string" ? [paint] : paintColorStops(paint);
  if (colors.length === 0) return { ok: false, reason: "no_background" };
  const channelSets = colors.map(opaqueLinearChannels);
  if (channelSets.some((entry) => entry === null)) {
    return { ok: false, reason: "background_not_opaque" };
  }
  if (channelSets.length === 1) {
    return { ok: true, ratio: ratioBetween(foregroundLuminance, luminanceOf(channelSets[0])) };
  }

  // Every interpolation segment, not just the declared stops.
  let worst = Infinity;
  for (let index = 0; index < channelSets.length - 1; index += 1) {
    const from = channelSets[index];
    const to = channelSets[index + 1];
    const lower = luminanceOf(from.map((value, channel) => Math.min(value, to[channel])));
    const upper = luminanceOf(from.map((value, channel) => Math.max(value, to[channel])));
    const segmentWorst = foregroundLuminance >= lower && foregroundLuminance <= upper
      // The segment can render a background of the foreground's own luminance.
      ? 1
      : ratioBetween(
        foregroundLuminance,
        foregroundLuminance > upper ? upper : lower,
      );
    if (segmentWorst < worst) worst = segmentWorst;
  }
  return { ok: true, ratio: worst };
}

export function parseValueForSchema(input, schema, path = "$", { base = false } = {}) {
  let value;
  switch (schema.kind) {
    case "enum":
    case "fontFamily":
    case "shadow":
      if (typeof input !== "string" || !schema.values.includes(input)) {
        failPresentation(
          base ? PRESENTATION_DIAGNOSTIC_CODES.INVALID_BASE_VALUE : PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE,
          { path },
        );
      }
      value = input;
      break;
    case "boolean":
      if (typeof input !== "boolean") {
        failPresentation(
          base ? PRESENTATION_DIAGNOSTIC_CODES.INVALID_BASE_VALUE : PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE,
          { path },
        );
      }
      value = input;
      break;
    case "color": {
      if (typeof input !== "string") {
        failPresentation(
          base ? PRESENTATION_DIAGNOSTIC_CODES.INVALID_BASE_VALUE : PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE,
          { path },
        );
      }
      const format = /^#[0-9a-fA-F]{6}$/.test(input)
        ? "hex6"
        : /^#[0-9a-fA-F]{8}$/.test(input) ? "hex8" : null;
      if (!format || !schema.formats.includes(format)) {
        failPresentation(
          base ? PRESENTATION_DIAGNOSTIC_CODES.INVALID_BASE_VALUE : PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE,
          { path },
        );
      }
      value = input.toUpperCase();
      break;
    }
    case "number":
    case "length":
      try {
        value = assertFiniteNumber(input, path, { min: schema.min, max: schema.max });
      } catch (error) {
        if (base && error?.code === PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE) {
          failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_BASE_VALUE, { path });
        }
        throw error;
      }
      if (!matchesStep(value, schema)) {
        failPresentation(
          base ? PRESENTATION_DIAGNOSTIC_CODES.INVALID_BASE_VALUE : PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE,
          { path },
        );
      }
      break;
    case "fontWeight":
      if (!Number.isInteger(input) || !schema.values.includes(input)) {
        failPresentation(
          base ? PRESENTATION_DIAGNOSTIC_CODES.INVALID_BASE_VALUE : PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE,
          { path },
        );
      }
      value = input;
      break;
    case "paint":
      value = parsePaintValue(
        input,
        schema,
        path,
        base
          ? PRESENTATION_DIAGNOSTIC_CODES.INVALID_BASE_VALUE
          : PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE,
      );
      break;
    case "resourceImage":
      try {
        value = parseResourceImageDescriptor(input, schema, path);
      } catch (error) {
        if (base && error?.code === PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE) {
          failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_BASE_VALUE, { path });
        }
        throw error;
      }
      break;
    default:
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA, { path });
  }
  return value;
}
