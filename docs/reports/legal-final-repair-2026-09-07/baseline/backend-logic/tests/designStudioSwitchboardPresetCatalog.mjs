#!/usr/bin/env node
// DS-RP — Channel Hub Switchboard ten-preset catalog, distinctiveness, and
// WCAG 2.2 AA certification.

import assert from "node:assert/strict";

import {
  SWITCHBOARD_CANONICAL_BASE,
  SWITCHBOARD_FONT_KEYS,
  SWITCHBOARD_PRESETS,
  SWITCHBOARD_PRESET_KEYS,
  SWITCHBOARD_SURFACE_PROPERTIES,
  SWITCHBOARD_THEME_COORDINATES,
  resolveSwitchboardPresentation,
} from "../../rora-frontend/src/designStudio/core/recipes/switchboard/switchboardPresetCatalog.mjs";
import {
  contrastRatio,
  paintBaseColor,
  paintToCss,
  projectSwitchboardTokens,
  SWITCHBOARD_FONT_STACKS,
} from "../../rora-frontend/src/designStudio/core/recipes/switchboard/switchboardTokenProjection.mjs";
import {
  paintContrastLowerBound,
} from "../verseArch/shapeContracts/valueSchema.js";
import {
  createDesignStudioRegistryAuthorities,
} from "../verseArch/shapeContracts/registryAuthorities.js";
import {
  makeSyntheticSwitchboardContract,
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

const contract = makeSyntheticSwitchboardContract();
const authorities = createDesignStudioRegistryAuthorities({ eligibility: "test" });

// The certification matrix. Every pair states the real rendered relationship:
// which colour is painted on which surface by the production Switchboard CSS.
const CONTRAST_PAIRS = Object.freeze([
  ["domain_mast.mastIdentityColor", "domain_mast.mastSurface", 4.5, "mast identity title"],
  ["floor.roomHeadingColor", "floor.floorSurface", 4.5, "room heading"],
  ["channel_node.titleColor", "channel_node.nodeBackground", 4.5, "channel title on card"],
  ["channel_node.titleColor", "floor.floorSurface", 4.5, "channel title on floor"],
  ["channel_node.titleColor", "channel_node.nodeSelectedSurface", 4.5, "channel title selected"],
  ["channel_node.topicColor", "channel_node.nodeBackground", 4.5, "channel topic on card"],
  ["channel_node.topicColor", "channel_node.nodeSelectedSurface", 4.5, "channel topic selected"],
  ["channel_node.unreadAccent", "channel_node.nodeBackground", 4.5, "unread count on card"],
  ["channel_node.unreadAccent", "floor.floorSurface", 4.5, "unread count on floor"],
  ["channel_node.unreadAccent", "channel_node.nodeSelectedSurface", 4.5, "unread count selected"],
  ["channel_node.unreadAccent", "verse_shell.shellBackground", 3.0, "focus ring on shell"],
  ["channel_node.nodeSelectedEdge", "floor.floorSurface", 3.0, "selection edge on floor"],
  ["channel_node.nodeSelectedEdge", "channel_node.nodeSelectedSurface", 3.0, "selection edge on card"],
  ["stage.messageBodyColor", "stage.stageSurface", 4.5, "message body"],
  ["stage.messageAuthorColor", "stage.stageSurface", 4.5, "message author"],
  ["stage.messageBodyColor", "stage.stageMastSurface", 4.5, "stage mast topic"],
  ["channel_node.titleColor", "stage.stageMastSurface", 4.5, "stage mast title"],
  ["channel_node.titleColor", "composer.composerSurface", 4.5, "composer typed text"],
  ["floor.roomHeadingColor", "composer.composerSurface", 4.5, "composer note"],
  ["floor.roomHeadingColor", "context_pane.contextSurface", 4.5, "context body text"],
  ["channel_node.titleColor", "context_pane.contextSurface", 4.5, "context heading"],
  ["stage.messageBodyColor", "verse_shell.shellSunkenSurface", 4.5, "sunken/disabled text"],
]);

function readCoordinate(resolved, coordinate) {
  const separator = coordinate.indexOf(".");
  return resolved[coordinate.slice(0, separator)][coordinate.slice(separator + 1)];
}

// A background coordinate may be a colour or a bounded paint. Contrast against
// a paint is judged by its worst stop.
function isPaint(value) {
  return !!value && typeof value === "object" && typeof value.mode === "string";
}

function representativeColor(value) {
  return isPaint(value) ? paintBaseColor(value) : value;
}

// Single authority for both plain colours and paints. For a gradient this is
// the conservative whole-field lower bound, covering every interpolation
// segment rather than only the declared stops.
function contrastAgainst(foreground, background) {
  const bound = paintContrastLowerBound(foreground, background);
  if (!bound.ok) {
    throw new Error(`contrast is indeterminate (${bound.reason}) — cannot certify`);
  }
  return bound.ratio;
}

function contrastReport(resolved) {
  return CONTRAST_PAIRS.map(([fg, bg, minimum, label]) => ({
    label,
    minimum,
    ratio: contrastAgainst(readCoordinate(resolved, fg), readCoordinate(resolved, bg)),
  }));
}

process.stdout.write("Design Studio DS-RP — switchboard preset catalog and accessibility\n");

test("the catalog holds exactly ten presets with stable unique keys and versions", () => {
  assert.equal(SWITCHBOARD_PRESETS.length, 10);
  assert.equal(new Set(SWITCHBOARD_PRESET_KEYS).size, 10);
  assert.equal(contract.presentation.namedPresets.length, 10);
  for (const preset of SWITCHBOARD_PRESETS) {
    assert.match(preset.presetKey, /^switchboard\.preset\.[A-Za-z][A-Za-z0-9]*\.v1$/);
    assert.equal(preset.version, "1.0.0");
    assert.equal(preset.compatibility.introducedIn, "1.1.0");
  }
});

test("the canonical base is a separate reference, not an eleventh preset", () => {
  assert.equal(SWITCHBOARD_PRESET_KEYS.some((key) => key.includes("canonical")), false);
  const baseCoordinates = Object.entries(SWITCHBOARD_CANONICAL_BASE)
    .flatMap(([surfaceKey, values]) =>
      Object.keys(values).map((propertyKey) => `${surfaceKey}.${propertyKey}`))
    .sort();
  assert.deepEqual(baseCoordinates, [...SWITCHBOARD_THEME_COORDINATES]);
  // The base is the contract's recipe layer, so it can never resolve as a
  // user override.
  for (const surface of contract.presentation.surfaces) {
    for (const property of surface.properties) {
      assert.deepEqual(
        surface.baseValues[property.propertyKey],
        SWITCHBOARD_CANONICAL_BASE[surface.surfaceKey][property.propertyKey],
      );
    }
  }
});

test("every preset accounts for every theme-eligible coordinate exactly once", () => {
  assert.equal(SWITCHBOARD_THEME_COORDINATES.length, 29);
  for (const preset of contract.presentation.namedPresets) {
    const accounted = [
      ...preset.entries,
      ...preset.inheritance.inherited,
      ...preset.inheritance.excluded,
    ].map((entry) => `${entry.surfaceKey}.${entry.propertyKey}`).sort();
    assert.deepEqual(accounted, [...SWITCHBOARD_THEME_COORDINATES], preset.presetKey);
    assert.equal(new Set(accounted).size, accounted.length, preset.presetKey);
  }
});

test("every preset gives the profile surface a coherent owner-approved treatment", () => {
  for (const preset of contract.presentation.namedPresets) {
    const resolved = resolveSwitchboardPresentation(
      SWITCHBOARD_PRESETS.find((entry) => entry.presetKey === preset.presetKey),
    );
    // Both approved profile coordinates are explicitly accounted for.
    const accounted = [
      ...preset.entries,
      ...preset.inheritance.inherited,
      ...preset.inheritance.excluded,
    ].filter((entry) => entry.surfaceKey === "profile_card");
    assert.equal(accounted.length, 2, preset.presetKey);

    // The card must belong to its own preset: a light preset may not keep a
    // dark canonical card, and a dark preset may not turn white.
    const shellIsLight = contrastRatio(
      "#FFFFFF",
      representativeColor(resolved.verse_shell.shellBackground),
    ) < 3;
    const cardIsLight = contrastRatio("#FFFFFF", resolved.profile_card.profileCardSurface) < 3;
    assert.equal(cardIsLight, shellIsLight, `${preset.presetKey} profile card tone mismatch`);

    // Profile text (recipe-owned) must stay readable on it.
    assert.ok(
      contrastRatio(resolved.channel_node.titleColor, resolved.profile_card.profileCardSurface)
        >= 4.5,
      `${preset.presetKey} profile card text contrast`,
    );
    assert.ok(resolved.profile_card.profileCardRadius >= 0);
    assert.ok(resolved.profile_card.profileCardRadius <= 24);
  }
});

test("preset data still cannot touch profile content, viewer rules, or authority", () => {
  const profileSurface = contract.presentation.profileSurface;
  assert.deepEqual([...profileSurface.mutablePropertyKeys].sort(), [
    "profileCardRadius",
    "profileCardSurface",
  ]);
  const declared = new Set(profileSurface.mutablePropertyKeys);
  for (const preset of contract.presentation.namedPresets) {
    for (const entry of preset.entries) {
      if (entry.surfaceKey !== "profile_card") continue;
      assert.equal(declared.has(entry.propertyKey), true, entry.propertyKey);
    }
  }
  // Fields, viewer scopes, placement, and renderer ownership are contract-fixed
  // and appear nowhere in preset data.
  const canonical = JSON.stringify(contract.presentation.namedPresets);
  for (const forbidden of [
    "display_name", "avatar", "bio", "viewerScopes", "requiredFields",
    "optionalFields", "payloadContractKey", "placementKey", "rendererKey",
  ]) {
    assert.equal(canonical.includes(forbidden), false, forbidden);
  }
  assert.deepEqual([...profileSurface.viewerScopes].sort(), ["member", "public", "self"]);
});

test("every formal value uses a supported DS-R1 value family and a declared property", () => {
  for (const preset of contract.presentation.namedPresets) {
    for (const entry of preset.entries) {
      const surface = contract.presentation.surfaces
        .find((candidate) => candidate.surfaceKey === entry.surfaceKey);
      const property = surface.properties
        .find((candidate) => candidate.propertyKey === entry.propertyKey);
      assert.ok(property, `${preset.presetKey} ${entry.surfaceKey}.${entry.propertyKey}`);
      const { kind } = property.valueSchema;
      assert.ok(
        ["color", "fontFamily", "fontWeight", "length", "shadow", "paint"].includes(kind),
        `unexpected value family ${kind}`,
      );
      if (kind === "color") assert.match(entry.value, /^#[0-9A-F]{6}$/);
      if (kind === "paint") {
        assert.ok(property.valueSchema.modes.includes(entry.value.mode));
        for (const color of [entry.value.color, ...(entry.value.stops || []).map((s2) => s2.color)]
          .filter(Boolean)) {
          assert.match(color, /^#[0-9A-F]{6}$/);
        }
      }
      if (kind === "length") {
        assert.ok(entry.value >= property.valueSchema.min);
        assert.ok(entry.value <= property.valueSchema.max);
      }
      if (kind === "fontFamily") assert.ok(SWITCHBOARD_FONT_KEYS.includes(entry.value));
    }
  }
});

test("no gradient, image, URL, animation, or raw CSS reaches the preset data", () => {
  // Inspect the actual leaf values rather than the JSON envelope, so structural
  // braces cannot mask (or fake) a hit.
  const leaves = [];
  const walk = (value) => {
    if (typeof value === "string" || typeof value === "number") leaves.push(String(value));
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.entries(value).forEach(([key, child]) => {
      leaves.push(key);
      walk(child);
    });
  };
  walk(contract.presentation.namedPresets);
  // `linear_gradient` / `radial_gradient` are structured mode enums, not CSS.
  // A CSS gradient function call is still forbidden.
  const hostile = /(?:gradient\(|url\(|https?:|data:|@keyframes|!important|[<>{}();]|\/\*)/i;
  for (const leaf of leaves) {
    assert.doesNotMatch(leaf, hostile, `hostile token in preset data: ${leaf}`);
    assert.doesNotMatch(leaf, /(?:resourceId|signedUrl|storagePath|fontFace)/i);
  }
  assert.ok(leaves.length > 500);
});

test("every referenced font is inside the reviewed, already-loaded vocabulary", () => {
  const declared = contract.presentation.surfaces
    .flatMap((surface) => surface.properties)
    .filter((property) => property.valueSchema.kind === "fontFamily")
    .flatMap((property) => property.valueSchema.values);
  assert.deepEqual([...new Set(declared)].sort(), [...SWITCHBOARD_FONT_KEYS].sort());
  for (const key of SWITCHBOARD_FONT_KEYS) {
    assert.equal(typeof SWITCHBOARD_FONT_STACKS[key], "string");
    assert.doesNotMatch(SWITCHBOARD_FONT_STACKS[key], /(?:https?:|url\(|@import)/);
  }
});

test("every registry key referenced by the contract resolves and is compatible", () => {
  for (const surface of contract.presentation.surfaces) {
    assert.equal(
      authorities.previewKeyAuthority.has(
        surface.previewKey,
        contract.identity.recipeKey,
        surface.surfaceKey,
      ),
      true,
      surface.surfaceKey,
    );
    assert.equal(
      authorities.rendererKeyAuthority.has(surface.rendererKey, contract.identity.recipeKey),
      true,
      surface.surfaceKey,
    );
    for (const property of surface.properties) {
      assert.equal(
        authorities.controlKeyAuthority.has(property.controlKey, property.valueSchema),
        true,
        `${surface.surfaceKey}.${property.propertyKey}`,
      );
    }
  }
  assert.equal(authorities.contractRegistryAuthority.supports(contract), true);
});

test("no two presets are materially interchangeable", () => {
  const fingerprints = new Map();
  for (const preset of SWITCHBOARD_PRESETS) {
    const resolved = resolveSwitchboardPresentation(preset);
    const fingerprint = JSON.stringify(resolved);
    assert.equal(
      fingerprints.has(fingerprint),
      false,
      `${preset.presetKey} duplicates ${fingerprints.get(fingerprint)}`,
    );
    fingerprints.set(fingerprint, preset.presetKey);
  }
  // Distinctiveness is structural, not just an accent swap: every pair must
  // differ on at least four of the six structural axes.
  const axes = (preset) => {
    const r = resolveSwitchboardPresentation(preset);
    return [
      Math.round(contrastAgainst(r.channel_node.titleColor, r.verse_shell.shellBackground)),
      r.channel_node.titleFontFamily,
      r.channel_node.nodeRadius,
      r.channel_node.nodeElevation,
      r.channel_node.titleWeight,
      r.channel_node.nodeBackground,
    ];
  };
  for (let i = 0; i < SWITCHBOARD_PRESETS.length; i += 1) {
    for (let j = i + 1; j < SWITCHBOARD_PRESETS.length; j += 1) {
      const left = axes(SWITCHBOARD_PRESETS[i]);
      const right = axes(SWITCHBOARD_PRESETS[j]);
      const differences = left.filter((value, index) => value !== right[index]).length;
      assert.ok(
        differences >= 4,
        `${SWITCHBOARD_PRESETS[i].presetKey} vs ${SWITCHBOARD_PRESETS[j].presetKey}`
        + ` differ on only ${differences} structural axes`,
      );
    }
  }
});

test("the family spans light, dim, and dark luminance structures", () => {
  const luminanceBuckets = SWITCHBOARD_PRESETS.map((preset) => {
    const resolved = resolveSwitchboardPresentation(preset);
    const ratio = contrastRatio("#FFFFFF", representativeColor(resolved.verse_shell.shellBackground));
    if (ratio < 3) return "light";
    return ratio < 17 ? "dim" : "dark";
  });
  assert.ok(luminanceBuckets.filter((bucket) => bucket === "light").length >= 3);
  assert.ok(luminanceBuckets.filter((bucket) => bucket === "dark").length >= 4);
  assert.ok(luminanceBuckets.includes("dim"));
});

test("Midnight honours the owner direction inside approved capabilities", () => {
  const midnight = SWITCHBOARD_PRESETS
    .find((preset) => preset.presetKey === "switchboard.preset.midnight.v1");
  const r = resolveSwitchboardPresentation(midnight);
  // Shell approaching pitch black, Floor a distinguishably lighter black,
  // channel cards charcoal, primary text white.
  const shellColor = representativeColor(r.verse_shell.shellBackground);
  const floorColor = representativeColor(r.floor.floorSurface);
  assert.ok(contrastRatio("#FFFFFF", shellColor) > 19.5);
  assert.ok(contrastRatio("#FFFFFF", shellColor) > contrastRatio("#FFFFFF", floorColor));
  assert.ok(
    contrastRatio("#FFFFFF", floorColor)
    > contrastRatio("#FFFFFF", r.channel_node.nodeBackground),
  );
  assert.equal(r.channel_node.titleColor, "#FFFFFF");
  assert.equal(r.channel_node.titleFontFamily, "cormorantGaramond");
  // Expressive typography must not cost channel-name scanning, so the
  // small-x-height serif is compensated with a larger measure.
  assert.ok(r.channel_node.titleSize >= 15);
  // Calm and nocturnal: the accent stays low-saturation, never carnival.
  const accent = r.channel_node.unreadAccent;
  const [red, green, blue] = [1, 3, 5].map((index) =>
    parseInt(accent.slice(index, index + 2), 16));
  assert.ok(Math.max(red, green, blue) - Math.min(red, green, blue) < 80);
});

test("every preset meets WCAG 2.2 AA on every certified pair", () => {
  const rows = [];
  for (const preset of SWITCHBOARD_PRESETS) {
    const resolved = resolveSwitchboardPresentation(preset);
    for (const entry of contrastReport(resolved)) {
      rows.push([preset.presetKey, entry.label, entry.ratio, entry.minimum]);
      assert.ok(
        entry.ratio >= entry.minimum,
        `${preset.presetKey} — ${entry.label}: ${entry.ratio.toFixed(2)} < ${entry.minimum}`,
      );
    }
  }
  assert.equal(rows.length, 10 * CONTRAST_PAIRS.length);
  if (process.env.DS_RP_CONTRAST_REPORT === "1") {
    process.stdout.write("\n| Preset | Pair | Ratio | Minimum |\n|---|---|---|---|\n");
    for (const [key, label, ratio, minimum] of rows) {
      process.stdout.write(`| ${key} | ${label} | ${ratio.toFixed(2)} | ${minimum} |\n`);
    }
    process.stdout.write("\n");
  }
});

test("state semantics stay distinguishable without relying on colour alone", () => {
  for (const preset of SWITCHBOARD_PRESETS) {
    const resolved = resolveSwitchboardPresentation(preset);
    // Selected carries a distinct surface AND a distinct edge; unread carries a
    // distinct accent AND (in production markup) a count glyph.
    const selectedColor = representativeColor(resolved.channel_node.nodeSelectedSurface);
    assert.notEqual(selectedColor, resolved.channel_node.nodeBackground);
    assert.notEqual(resolved.channel_node.nodeSelectedEdge, resolved.channel_node.nodeBorderColor);
    // The tonal surface shift is deliberately quiet; the load-bearing selection
    // signal is the edge, which must clear the 3:1 non-text minimum against the
    // resting card. Production additionally draws a shape marker, so selection
    // is never carried by colour alone.
    assert.ok(
      contrastRatio(
        resolved.channel_node.nodeSelectedEdge,
        resolved.channel_node.nodeBackground,
      ) >= 3,
      `${preset.presetKey} selection edge is too weak against the resting card`,
    );
    assert.ok(
      contrastRatio(selectedColor, resolved.channel_node.nodeBackground) >= 1.1,
      `${preset.presetKey} selected surface is indistinguishable from the resting card`,
    );
    // Unread must not be the same ink as the resting title, or the count would
    // read as ordinary text.
    assert.notEqual(resolved.channel_node.unreadAccent, resolved.channel_node.topicColor);
  }
});

test("the token projection is pure, deterministic, and transport-free", () => {
  for (const preset of SWITCHBOARD_PRESETS) {
    const resolved = resolveSwitchboardPresentation(preset);
    const first = projectSwitchboardTokens(resolved);
    const second = projectSwitchboardTokens(resolved);
    assert.equal(JSON.stringify(first), JSON.stringify(second));
    assert.deepEqual(Object.keys(first), [...Object.keys(first)].sort());
    const serialized = JSON.stringify(first);
    assert.doesNotMatch(serialized, /(?:https?:|url\(|@import|expression\(|javascript:)/i);
    assert.ok(Object.values(first).every((value) => typeof value === "string"));
  }
});

test("the canonical base is recorded exactly as production renders it today", () => {
  assert.deepEqual(SWITCHBOARD_CANONICAL_BASE.verse_shell.shellBackground,
    { mode: "solid", color: "#0A0B0E" });
  assert.deepEqual(SWITCHBOARD_CANONICAL_BASE.floor.floorSurface,
    { mode: "solid", color: "#0C0D12" });
  assert.deepEqual(SWITCHBOARD_CANONICAL_BASE.stage.stageSurface,
    { mode: "solid", color: "#0E1014" });
  // The three real production gradients are recorded structurally, not flattened.
  assert.equal(
    paintToCss(SWITCHBOARD_CANONICAL_BASE.domain_mast.mastSurface),
    "linear-gradient(180deg, #101319 0%, #0B0D12 100%)",
  );
  assert.equal(
    paintToCss(SWITCHBOARD_CANONICAL_BASE.stage.stageMastSurface),
    "linear-gradient(180deg, #101319 0%, #0E1014 100%)",
  );
  assert.equal(
    paintToCss(SWITCHBOARD_CANONICAL_BASE.channel_node.nodeSelectedSurface),
    "linear-gradient(180deg, #15130F 0%, #121216 100%)",
  );
  assert.equal(SWITCHBOARD_CANONICAL_BASE.channel_node.unreadAccent, "#F07A4B");
  assert.equal(SWITCHBOARD_CANONICAL_BASE.channel_node.titleFontFamily, "spaceGrotesk");
  assert.equal(SWITCHBOARD_CANONICAL_BASE.channel_node.titleSize, 13.5);
  // Honest record: the production selection edge does NOT reach 3:1 against the
  // wall on its own. Production also draws a 3px ember bar that does, so
  // selection is not colour-alone — but every DS-RP preset fixes the edge too.
  const base = SWITCHBOARD_CANONICAL_BASE;
  assert.ok(
    contrastAgainst(base.channel_node.nodeSelectedEdge, base.floor.floorSurface) < 3,
    "canonical selection-edge contrast unexpectedly changed; re-audit the finding",
  );
  assert.ok(contrastAgainst(base.channel_node.unreadAccent, base.floor.floorSurface) >= 4.5);
});

test("every surface declared in the catalog exists in the sealed contract", () => {
  const catalogSurfaces = Object.keys(SWITCHBOARD_SURFACE_PROPERTIES).sort();
  const contractSurfaces = contract.presentation.surfaces
    .map((surface) => surface.surfaceKey).sort();
  assert.deepEqual(catalogSurfaces, contractSurfaces);
  for (const [surfaceKey, properties] of Object.entries(SWITCHBOARD_SURFACE_PROPERTIES)) {
    const surface = contract.presentation.surfaces
      .find((candidate) => candidate.surfaceKey === surfaceKey);
    assert.deepEqual(
      [...properties].sort(),
      surface.properties.map((property) => property.propertyKey).sort(),
    );
  }
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
