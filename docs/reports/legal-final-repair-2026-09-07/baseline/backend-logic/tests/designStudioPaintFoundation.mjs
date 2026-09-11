#!/usr/bin/env node
// DS-RP closure — bounded solid / linear / radial background paint foundation.

import assert from "node:assert/strict";

import {
  parseValueSchema,
  parseValueForSchema,
  parsePaintValue,
  paintColorStops,
  paintContrastLowerBound,
  PAINT_MODES,
  PAINT_GRADIENT_SHAPES,
  PAINT_STOP_LIMITS,
} from "../verseArch/shapeContracts/valueSchema.js";
import {
  PRESENTATION_DIAGNOSTIC_CODES,
} from "../verseArch/shapeContracts/shapeContractErrors.js";
import {
  canonicalizeShapeValue,
} from "../verseArch/shapeContracts/shapeContractCanonicalize.js";
import { sealShapeContract } from "../verseArch/shapeContracts/shapeContractSchema.js";
import { isNamedPresetEligible } from "../verseArch/shapeContracts/namedPresetSchema.js";
import {
  createDesignStudioRegistryAuthorities,
} from "../verseArch/shapeContracts/registryAuthorities.js";
import {
  parseLocalPresentationDraft,
  createEmptyPresentationOverrides,
} from "../verseArch/configCore/presentationOverridesSchema.js";
import {
  resolvePresentation,
  validateOpaqueContrast,
} from "../verseArch/configCore/presentationResolver.js";
import { expandNamedPreset } from "../../rora-frontend/src/designStudio/core/presetExpansion.mjs";
import {
  paintToCss,
  projectSwitchboardTokens,
} from "../../rora-frontend/src/designStudio/core/recipes/switchboard/switchboardTokenProjection.mjs";
import {
  SWITCHBOARD_CANONICAL_BASE,
  SWITCHBOARD_PAINT_COORDINATES,
  SWITCHBOARD_PRESETS,
  resolveSwitchboardPresentation,
} from "../../rora-frontend/src/designStudio/core/recipes/switchboard/switchboardPresetCatalog.mjs";
import {
  makeSyntheticSwitchboardContract,
  rawSyntheticSwitchboardContract,
  SWITCHBOARD_AUTHORITIES,
} from "./fixtures/designStudioSwitchboardContract.mjs";

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

const PAINT_SCHEMA = parseValueSchema({
  kind: "paint",
  modes: ["solid", "linear_gradient", "radial_gradient"],
  formats: ["hex6"],
});
const PAINT_SCHEMA_ALPHA = parseValueSchema({
  kind: "paint",
  modes: ["solid", "linear_gradient"],
  formats: ["hex6", "hex8"],
});

function rejects(value, schema = PAINT_SCHEMA) {
  assert.throws(
    () => parseValueForSchema(value, schema, "$"),
    (error) => error?.code === PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE,
    `expected rejection for ${JSON.stringify(value)}`,
  );
}

const contract = makeSyntheticSwitchboardContract();
const authorities = createDesignStudioRegistryAuthorities({ eligibility: "test" });
const MIDNIGHT = "switchboard.preset.midnight.v1";

process.stdout.write("Design Studio DS-RP — background paint foundation\n");

// ── Schema ─────────────────────────────────────────────────────────────────

test("valid solid, linear, and radial paints parse and normalize", () => {
  assert.deepEqual(parseValueForSchema({ mode: "solid", color: "#0a0b0e" }, PAINT_SCHEMA), {
    mode: "solid",
    color: "#0A0B0E",
  });
  assert.deepEqual(parseValueForSchema({
    mode: "linear_gradient",
    angle: 180,
    stops: [{ position: 0, color: "#101319" }, { position: 1, color: "#0b0d12" }],
  }, PAINT_SCHEMA), {
    mode: "linear_gradient",
    angle: 180,
    stops: [{ position: 0, color: "#101319" }, { position: 1, color: "#0B0D12" }],
  });
  assert.deepEqual(parseValueForSchema({
    mode: "radial_gradient",
    shape: "ellipse",
    focalPoint: { x: 0.3, y: 0.2 },
    stops: [{ position: 0, color: "#201A15" }, { position: 1, color: "#14110D" }],
  }, PAINT_SCHEMA).shape, "ellipse");
  assert.deepEqual([...PAINT_MODES], ["solid", "linear_gradient", "radial_gradient"]);
  assert.deepEqual([...PAINT_GRADIENT_SHAPES], ["circle", "ellipse"]);
});

test("the paint schema itself is exact-keyed and mode-bounded", () => {
  assert.throws(
    () => parseValueSchema({ kind: "paint", modes: ["solid"], formats: ["hex6"], extra: 1 }),
    (error) => error?.code === PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
  );
  assert.throws(
    () => parseValueSchema({ kind: "paint", modes: ["conic_gradient"], formats: ["hex6"] }),
    (error) => error?.code === PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
  );
  assert.throws(
    () => parseValueSchema({ kind: "paint", modes: [], formats: ["hex6"] }),
    (error) => error?.code === PRESENTATION_DIAGNOSTIC_CODES.INVALID_VALUE_SCHEMA,
  );
  // A mode the property does not allow cannot be used even if it is a valid
  // mode in general.
  const solidOnly = parseValueSchema({ kind: "paint", modes: ["solid"], formats: ["hex6"] });
  rejects({ mode: "linear_gradient", angle: 90, stops: [
    { position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" },
  ] }, solidOnly);
});

test("exact keys are required — no extra, missing, or foreign field survives", () => {
  rejects({ mode: "solid", color: "#000000", opacity: 0.5 });
  rejects({ mode: "solid" });
  rejects({ mode: "linear_gradient", stops: [
    { position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" },
  ] });
  rejects({ mode: "linear_gradient", angle: 90, stops: [
    { position: 0, color: "#000000", hint: 0.5 }, { position: 1, color: "#FFFFFF" },
  ] });
  rejects({ mode: "radial_gradient", shape: "ellipse", stops: [
    { position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" },
  ] });
  rejects("linear-gradient(180deg, #000, #fff)");
  rejects(null);
  rejects([]);
});

test("stop counts are bounded to 2..5", () => {
  const gradient = (stops) => ({ mode: "linear_gradient", angle: 90, stops });
  rejects(gradient([]));
  rejects(gradient([{ position: 0, color: "#000000" }]));
  rejects(gradient([
    { position: 0, color: "#000000" },
    { position: 0.2, color: "#111111" },
    { position: 0.4, color: "#222222" },
    { position: 0.6, color: "#333333" },
    { position: 0.8, color: "#444444" },
    { position: 1, color: "#555555" },
  ]));
  assert.equal(PAINT_STOP_LIMITS.min, 2);
  assert.equal(PAINT_STOP_LIMITS.max, 5);
  const ok = parseValueForSchema(gradient([
    { position: 0, color: "#000000" },
    { position: 0.5, color: "#888888" },
    { position: 1, color: "#FFFFFF" },
  ]), PAINT_SCHEMA);
  assert.equal(ok.stops.length, 3);
});

test("stop positions must be finite, in range, and strictly increasing", () => {
  const gradient = (stops) => ({ mode: "linear_gradient", angle: 90, stops });
  rejects(gradient([{ position: 0, color: "#000000" }, { position: 0, color: "#FFFFFF" }]));
  rejects(gradient([{ position: 0.6, color: "#000000" }, { position: 0.2, color: "#FFFFFF" }]));
  rejects(gradient([{ position: -0.1, color: "#000000" }, { position: 1, color: "#FFFFFF" }]));
  rejects(gradient([{ position: 0, color: "#000000" }, { position: 1.2, color: "#FFFFFF" }]));
  rejects(gradient([{ position: Number.NaN, color: "#000000" }, { position: 1, color: "#FFF000" }]));
  rejects(gradient([{ position: Infinity, color: "#000000" }, { position: 1, color: "#FFF000" }]));
  rejects(gradient([{ position: "0", color: "#000000" }, { position: 1, color: "#FFFFFF" }]));
});

test("angles, shapes, and focal points are bounded", () => {
  const stops = [{ position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" }];
  rejects({ mode: "linear_gradient", angle: 361, stops });
  rejects({ mode: "linear_gradient", angle: -1, stops });
  rejects({ mode: "linear_gradient", angle: 12.5, stops });
  rejects({ mode: "linear_gradient", angle: Number.NaN, stops });
  rejects({ mode: "radial_gradient", shape: "star", focalPoint: { x: 0.5, y: 0.5 }, stops });
  rejects({ mode: "radial_gradient", shape: "circle", focalPoint: { x: 1.5, y: 0.5 }, stops });
  rejects({ mode: "radial_gradient", shape: "circle", focalPoint: { x: 0.5 }, stops });
  rejects({ mode: "radial_gradient", shape: "circle", focalPoint: { x: 0.5, y: -0.2 }, stops });
});

test("unknown modes and CSS-shaped payloads fail closed", () => {
  const stops = [{ position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" }];
  rejects({ mode: "conic_gradient", angle: 90, stops });
  rejects({ mode: "image", angle: 90, stops });
  for (const hostile of [
    "url(https://example.com/a.png)",
    "linear-gradient(red, blue)",
    "var(--x)",
    "calc(100% - 2px)",
    "javascript:alert(1)",
    "#00000",
    "rgb(0,0,0)",
  ]) {
    rejects({ mode: "solid", color: hostile });
    rejects({ mode: "linear_gradient", angle: 0, stops: [
      { position: 0, color: hostile }, { position: 1, color: "#FFFFFF" },
    ] });
  }
});

test("normalization is deterministic, insertion-order independent, and frozen", () => {
  const a = {
    mode: "linear_gradient",
    angle: 180,
    stops: [{ position: 0, color: "#101319" }, { position: 1, color: "#0B0D12" }],
  };
  const b = {
    stops: [{ color: "#101319", position: 0 }, { color: "#0b0d12", position: 1 }],
    angle: 180,
    mode: "linear_gradient",
  };
  const first = parseValueForSchema(a, PAINT_SCHEMA);
  const second = parseValueForSchema(b, PAINT_SCHEMA);
  assert.equal(canonicalizeShapeValue(first), canonicalizeShapeValue(second));
  assert.equal(canonicalizeShapeValue(first), canonicalizeShapeValue(
    parseValueForSchema(a, PAINT_SCHEMA),
  ));
  // Inside a sealed contract the value is deeply frozen.
  const mast = contract.presentation.surfaces
    .find((surface) => surface.surfaceKey === "domain_mast");
  assert.throws(() => { mast.baseValues.mastSurface.angle = 90; }, TypeError);
  assert.throws(() => { mast.baseValues.mastSurface.stops.push({}); }, TypeError);
});

test("paint participates in the contract hash and is hash-sensitive", () => {
  const baseline = makeSyntheticSwitchboardContract();
  const reordered = rawSyntheticSwitchboardContract();
  // Same paint, different key order — identical hash.
  reordered.presentation.surfaces.forEach((surface) => {
    if (!surface.baseValues.mastSurface) return;
    const paint = surface.baseValues.mastSurface;
    surface.baseValues.mastSurface = {
      stops: paint.stops.map((stop) => ({ color: stop.color, position: stop.position })),
      angle: paint.angle,
      mode: paint.mode,
    };
  });
  assert.equal(
    sealShapeContract(reordered, SWITCHBOARD_AUTHORITIES).identity.contractHash,
    baseline.identity.contractHash,
  );

  const changed = rawSyntheticSwitchboardContract();
  changed.presentation.surfaces.forEach((surface) => {
    if (surface.baseValues.mastSurface) {
      surface.baseValues.mastSurface = { ...surface.baseValues.mastSurface, angle: 90 };
    }
  });
  assert.notEqual(
    sealShapeContract(changed, SWITCHBOARD_AUTHORITIES).identity.contractHash,
    baseline.identity.contractHash,
  );

  const restopped = rawSyntheticSwitchboardContract();
  restopped.presentation.surfaces.forEach((surface) => {
    if (surface.baseValues.mastSurface) {
      surface.baseValues.mastSurface = {
        ...surface.baseValues.mastSurface,
        stops: [
          surface.baseValues.mastSurface.stops[0],
          { ...surface.baseValues.mastSurface.stops[1], color: "#0B0D13" },
        ],
      };
    }
  });
  assert.notEqual(
    sealShapeContract(restopped, SWITCHBOARD_AUTHORITIES).identity.contractHash,
    baseline.identity.contractHash,
  );
});

// ── Control and operations ─────────────────────────────────────────────────

test("the paint control is registered and exactly compatible", () => {
  for (const coordinate of SWITCHBOARD_PAINT_COORDINATES) {
    const [surfaceKey, propertyKey] = coordinate.split(".");
    const property = contract.presentation.surfaces
      .find((surface) => surface.surfaceKey === surfaceKey).properties
      .find((entry) => entry.propertyKey === propertyKey);
    assert.equal(property.valueSchema.kind, "paint", coordinate);
    assert.equal(property.controlKey, "paint.surface.v1", coordinate);
    assert.equal(
      authorities.controlKeyAuthority.has("paint.surface.v1", property.valueSchema),
      true,
    );
  }
  // A paint control cannot be attached to a plain colour property, and a solid
  // colour control cannot be attached to a paint property.
  assert.equal(
    authorities.controlKeyAuthority.has("paint.surface.v1", { kind: "color", formats: ["hex6"] }),
    false,
  );
  assert.equal(
    authorities.controlKeyAuthority.has("color.solid.v1", PAINT_SCHEMA),
    false,
  );
});

test("text, border, and accent properties are still single colours", () => {
  const colorOnly = ["titleColor", "topicColor", "unreadAccent", "nodeBorderColor",
    "nodeSelectedEdge", "roomHeadingColor", "messageBodyColor", "messageAuthorColor",
    "mastIdentityColor", "floorHairline", "shellSunkenSurface", "composerSurface",
    "contextSurface", "nodeBackground", "profileCardSurface"];
  for (const surface of contract.presentation.surfaces) {
    for (const property of surface.properties) {
      if (!colorOnly.includes(property.propertyKey)) continue;
      assert.equal(property.valueSchema.kind, "color", property.propertyKey);
    }
  }
});

test("solid-to-gradient and gradient-to-solid produce valid DS-R1 operations", () => {
  const scope = { kind: "verse", surfaceKey: "verse_shell" };
  const toGradient = parseLocalPresentationDraft({
    schemaVersion: 1,
    operations: [{
      operation: "set",
      scope,
      propertyKey: "shellBackground",
      value: {
        mode: "linear_gradient",
        angle: 200,
        stops: [{ position: 0, color: "#050507" }, { position: 1, color: "#0B0B10" }],
      },
    }],
  }, contract);
  assert.equal(toGradient.operations[0].value.mode, "linear_gradient");

  const toSolid = parseLocalPresentationDraft({
    schemaVersion: 1,
    operations: [{
      operation: "set",
      scope,
      propertyKey: "shellBackground",
      value: { mode: "solid", color: "#050507" },
    }],
  }, contract);
  assert.equal(toSolid.operations[0].value.mode, "solid");

  // Reset is still a plain delete, with no value.
  const reset = parseLocalPresentationDraft({
    schemaVersion: 1,
    operations: [{ operation: "delete", scope, propertyKey: "shellBackground" }],
  }, contract);
  assert.equal(reset.operations[0].operation, "delete");
  assert.equal("value" in reset.operations[0], false);
});

test("a stop edit stays bounded and deterministic through DS-R1", () => {
  const scope = { kind: "verse", surfaceKey: "domain_mast" };
  const build = (stops) => parseLocalPresentationDraft({
    schemaVersion: 1,
    operations: [{
      operation: "set",
      scope,
      propertyKey: "mastSurface",
      value: { mode: "linear_gradient", angle: 180, stops },
    }],
  }, contract);
  const draft = build([
    { position: 0, color: "#1A140E" },
    { position: 0.5, color: "#171209" },
    { position: 1, color: "#14100C" },
  ]);
  assert.equal(draft.operations[0].value.stops.length, 3);
  assert.equal(
    JSON.stringify(draft.operations[0].value),
    JSON.stringify(build([
      { position: 0, color: "#1a140e" },
      { position: 0.5, color: "#171209" },
      { position: 1, color: "#14100c" },
    ]).operations[0].value),
  );
  assert.throws(() => build([
    { position: 0, color: "#1A140E" },
    { position: 0, color: "#14100C" },
  ]));
});

test("preset expansion accepts only contract-declared paint values", () => {
  const result = expandNamedPreset({
    contract,
    presetKey: "switchboard.preset.emberCourt.v1",
    target: { scopeKind: "verse", authorityValidated: true },
    parseLocalDraft: parseLocalPresentationDraft,
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(result.ok, true);
  const mast = result.operations.find((operation) =>
    operation.propertyKey === "mastSurface");
  assert.equal(mast.value.mode, "linear_gradient");
  assert.equal(mast.value.stops.length, 2);
  assert.equal(result.persisted, false);
  // No actor, persistence, or transport authority appears anywhere.
  assert.doesNotMatch(JSON.stringify(result), /(?:actorId|userId|session|token|http)/i);
});

test("one invalid gradient invalidates the entire atomic preset batch", () => {
  const poisoned = {
    ...contract,
    presentation: {
      ...contract.presentation,
      namedPresets: contract.presentation.namedPresets.map((preset) =>
        preset.presetKey !== MIDNIGHT ? preset : {
          ...preset,
          entries: preset.entries.map((entry) =>
            (entry.propertyKey === "floorSurface"
              ? {
                ...entry,
                value: {
                  mode: "linear_gradient",
                  angle: 999,
                  stops: [
                    { position: 0, color: "#0B0B10" },
                    { position: 1, color: "#16161C" },
                  ],
                },
              }
              : entry)),
        }),
    },
  };
  const result = expandNamedPreset({
    contract: poisoned,
    presetKey: MIDNIGHT,
    target: { scopeKind: "verse", authorityValidated: true },
    parseLocalDraft: parseLocalPresentationDraft,
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.operations, []);
  assert.deepEqual(result.diagnostics.map((entry) => entry.code), ["invalid_operation_batch"]);
});

// ── Projection and accessibility ───────────────────────────────────────────

test("structured paint serializes to CSS only through the repository projection", () => {
  assert.equal(paintToCss({ mode: "solid", color: "#0A0B0E" }), "#0A0B0E");
  assert.equal(
    paintToCss({
      mode: "linear_gradient",
      angle: 180,
      stops: [{ position: 0, color: "#101319" }, { position: 1, color: "#0B0D12" }],
    }),
    "linear-gradient(180deg, #101319 0%, #0B0D12 100%)",
  );
  assert.equal(
    paintToCss({
      mode: "radial_gradient",
      shape: "ellipse",
      focalPoint: { x: 0.3, y: 0.2 },
      stops: [{ position: 0, color: "#201A15" }, { position: 1, color: "#14110D" }],
    }),
    "radial-gradient(ellipse at 30% 20%, #201A15 0%, #14110D 100%)",
  );
  // The contract itself never carries a CSS string.
  const canonical = canonicalizeShapeValue(contract.presentation);
  assert.doesNotMatch(canonical, /(?:linear-gradient\(|radial-gradient\(|url\(|deg,)/);
});

test("canonical gradients reproduce the recorded production appearance", () => {
  const tokens = projectSwitchboardTokens(SWITCHBOARD_CANONICAL_BASE);
  assert.equal(tokens["--dsrp-mast-bg"], "linear-gradient(180deg, #101319 0%, #0B0D12 100%)");
  assert.equal(tokens["--dsrp-stage-mast-bg"], "linear-gradient(180deg, #101319 0%, #0E1014 100%)");
  assert.equal(
    tokens["--dsrp-node-selected-bg"],
    "linear-gradient(180deg, #15130F 0%, #121216 100%)",
  );
  // Tokens that must stay a single colour still are.
  assert.match(tokens["--sbw-bg"], /^#[0-9A-F]{6}$/);
  assert.match(tokens["--sbw-wall"], /^#[0-9A-F]{6}$/);
  assert.match(tokens["--sbw-stage"], /^#[0-9A-F]{6}$/);
  assert.doesNotMatch(tokens["--sbw-focus"], /gradient/);
});

test("opaque gradients must clear contrast across the whole rendered field", () => {
  // Worst stop, not an average or a midpoint.
  const paint = {
    mode: "linear_gradient",
    angle: 180,
    stops: [{ position: 0, color: "#FFFFFF" }, { position: 1, color: "#000000" }],
  };
  assert.ok(paintContrastLowerBound("#FFFFFF", paint).ratio < 1.1);
  assert.equal(
    validateOpaqueContrast("#FFFFFF", paint, 4.5, {}).code,
    PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_FAILURE,
  );
  const dark = {
    mode: "linear_gradient",
    angle: 180,
    stops: [{ position: 0, color: "#101319" }, { position: 1, color: "#0B0D12" }],
  };
  assert.equal(validateOpaqueContrast("#EAEDF3", dark, 4.5, {}), null);
});

test("a gradient whose worst contrast falls BETWEEN its stops is caught", () => {
  // The defect this closes: judging a gradient by its declared stops only.
  // Mid-grey text on a black→white gradient clears 3:1 at BOTH endpoints, yet
  // the interpolation passes straight through the text's own luminance.
  const paint = parseValueForSchema({
    mode: "linear_gradient",
    angle: 90,
    stops: [{ position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" }],
  }, PAINT_SCHEMA);
  const midGrey = "#808080";

  // Stop-only reasoning would have reported this pair as ~3.95:1 and passed a
  // 3:1 gate.
  const stopOnly = Math.min(...paintColorStops(paint)
    .map((color) => paintContrastLowerBound(midGrey, color).ratio));
  assert.ok(stopOnly > 3.9, `stop-only reasoning reported ${stopOnly.toFixed(2)}`);

  // The whole-field bound tells the truth: somewhere in the gradient the text
  // is invisible.
  const bound = paintContrastLowerBound(midGrey, paint);
  assert.equal(bound.ok, true);
  assert.equal(bound.ratio, 1);
  assert.equal(
    validateOpaqueContrast(midGrey, paint, 3, {}).code,
    PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_FAILURE,
  );
  assert.equal(
    validateOpaqueContrast(midGrey, paint, 4.5, {}).code,
    PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_FAILURE,
  );

  // A three-stop gradient that dips through the foreground only in its middle
  // segment is caught by the segment sweep, not by its endpoints.
  const dipping = parseValueForSchema({
    mode: "linear_gradient",
    angle: 90,
    stops: [
      { position: 0, color: "#111111" },
      { position: 0.5, color: "#8A8A8A" },
      { position: 1, color: "#0A0A0A" },
    ],
  }, PAINT_SCHEMA);
  assert.ok(paintContrastLowerBound("#8A8A8A", dipping).ratio <= 1.05);
  assert.equal(
    validateOpaqueContrast("#8A8A8A", dipping, 4.5, {}).code,
    PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_FAILURE,
  );

  // The bound stays sound, not merely pessimistic: a genuinely safe gradient
  // still passes.
  const safe = parseValueForSchema({
    mode: "linear_gradient",
    angle: 180,
    stops: [{ position: 0, color: "#101319" }, { position: 1, color: "#0B0D12" }],
  }, PAINT_SCHEMA);
  assert.ok(paintContrastLowerBound("#EAEDF3", safe).ratio > 14);
  assert.equal(validateOpaqueContrast("#EAEDF3", safe, 4.5, {}), null);
});

test("the segment bound encloses densely sampled interpolation everywhere", () => {
  // Independent check that the analytic enclosure is never optimistic: sample
  // the real interpolation finely and confirm no sample beats the bound.
  const linear = (byte) => {
    const srgb = byte / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16)));
    return (0.2126 * r) + (0.7152 * g) + (0.0722 * b);
  };
  const ratio = (a, b) => {
    const [hi, lo] = [a, b].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const cases = [
    ["#808080", ["#000000", "#FFFFFF"]],
    ["#EAEDF3", ["#101319", "#0B0D12"]],
    ["#F6EDDE", ["#1A140E", "#14100C"]],
    ["#9298AB", ["#15130F", "#121216"]],
    ["#FFFFFF", ["#7A4433", "#2E2E39", "#0B0B10"]],
  ];
  for (const [foreground, stops] of cases) {
    const paint = parseValueForSchema({
      mode: "linear_gradient",
      angle: 90,
      stops: stops.map((color, index) => ({
        position: index / (stops.length - 1),
        color,
      })),
    }, PAINT_SCHEMA);
    const bound = paintContrastLowerBound(foreground, paint).ratio;
    const foregroundLuminance = luminance(foreground);
    let sampledWorst = Infinity;
    for (let segment = 0; segment < stops.length - 1; segment += 1) {
      const from = [1, 3, 5].map((i) => parseInt(stops[segment].slice(i, i + 2), 16));
      const to = [1, 3, 5].map((i) => parseInt(stops[segment + 1].slice(i, i + 2), 16));
      for (let step = 0; step <= 256; step += 1) {
        const t = step / 256;
        const mixed = from.map((value, channel) => value + ((to[channel] - value) * t));
        const mixedLuminance = mixed
          .map(linear)
          .reduce((total, value, index) => total + ([0.2126, 0.7152, 0.0722][index] * value), 0);
        const sample = ratio(foregroundLuminance, mixedLuminance);
        if (sample < sampledWorst) sampledWorst = sample;
      }
    }
    assert.ok(
      bound <= sampledWorst + 1e-9,
      `bound ${bound.toFixed(4)} exceeded sampled worst ${sampledWorst.toFixed(4)} for ${foreground}`,
    );
  }
});

test("0deg and 360deg are the same paint and cannot diverge", () => {
  const stops = [{ position: 0, color: "#101319" }, { position: 1, color: "#0B0D12" }];
  const zero = parseValueForSchema({ mode: "linear_gradient", angle: 0, stops }, PAINT_SCHEMA);
  const full = parseValueForSchema({ mode: "linear_gradient", angle: 360, stops }, PAINT_SCHEMA);
  assert.equal(full.angle, 0);
  assert.deepEqual(full, zero);
  // Same canonical bytes, therefore the same contribution to the hash.
  assert.equal(canonicalizeShapeValue(full), canonicalizeShapeValue(zero));
  assert.equal(paintToCss(full), paintToCss(zero));

  // ...and the same contract hash end to end.
  const build = (angle) => {
    const raw = rawSyntheticSwitchboardContract();
    raw.presentation.surfaces.forEach((surface) => {
      if (surface.baseValues.mastSurface) {
        surface.baseValues.mastSurface = { mode: "linear_gradient", angle, stops };
      }
    });
    return sealShapeContract(raw, SWITCHBOARD_AUTHORITIES).identity.contractHash;
  };
  assert.equal(build(360), build(0));
  // A genuinely different angle still changes the hash.
  assert.notEqual(build(90), build(0));
  // 361 is still out of bounds — normalization is not a wrap-around.
  rejects({ mode: "linear_gradient", angle: 361, stops });
});

test("uncertain alpha reports indeterminate and never claims accessibility", () => {
  const translucent = parseValueForSchema({
    mode: "linear_gradient",
    angle: 180,
    stops: [{ position: 0, color: "#101319AA" }, { position: 1, color: "#0B0D12" }],
  }, PAINT_SCHEMA_ALPHA);
  assert.equal(
    validateOpaqueContrast("#EAEDF3", translucent, 4.5, {}).code,
    PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_INDETERMINATE,
  );
  assert.equal(
    validateOpaqueContrast("#EAEDF3", { mode: "solid", color: "#00000080" }, 4.5, {}).code,
    PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_INDETERMINATE,
  );
  assert.equal(paintColorStops(translucent).length, 2);
});

test("the resolver reports a real contrast failure through a paint background", () => {
  const raw = rawSyntheticSwitchboardContract();
  raw.presentation.surfaces.forEach((surface) => {
    if (surface.surfaceKey === "floor") {
      surface.baseValues.floorSurface = { mode: "solid", color: "#A3ABBA" };
    }
  });
  const badContract = sealShapeContract(raw, SWITCHBOARD_AUTHORITIES);
  const resolved = resolvePresentation({
    contract: badContract,
    overrideDocument: createEmptyPresentationOverrides(badContract),
    targetContext: {
      authorityValidated: true,
      recipeKey: badContract.identity.recipeKey,
      surfaceKey: "floor",
      entity: null,
      groups: [],
      invalidTargets: [],
    },
  });
  assert.ok(resolved.diagnostics.some((entry) =>
    entry.code === PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_FAILURE));
});

test("every preset paint coordinate resolves to a valid bounded paint", () => {
  for (const preset of SWITCHBOARD_PRESETS) {
    const resolved = resolveSwitchboardPresentation(preset);
    for (const coordinate of SWITCHBOARD_PAINT_COORDINATES) {
      const [surfaceKey, propertyKey] = coordinate.split(".");
      const value = resolved[surfaceKey][propertyKey];
      const normalized = parsePaintValue(value, PAINT_SCHEMA, "$");
      assert.deepEqual(normalized, value, `${preset.presetKey} ${coordinate}`);
      assert.ok(paintColorStops(value).length >= 1);
    }
  }
  // Gradients are used deliberately, not gratuitously: exactly one preset
  // carries one, and the rest keep the accepted solid character.
  const gradientPresets = SWITCHBOARD_PRESETS.filter((preset) =>
    preset.entries.some((entry) =>
      entry.value && typeof entry.value === "object" && entry.value.mode !== "solid"));
  assert.deepEqual(
    gradientPresets.map((preset) => preset.presetKey),
    ["switchboard.preset.emberCourt.v1"],
  );
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
