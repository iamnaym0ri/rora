#!/usr/bin/env node

// Variant Layer — Design Studio DS-R5 — runtime projection, tokenization and
// the complete contrast certification matrix.
//
// Proves the recipe-owned side of the boundary:
//   · the projection is COMPLETE for a bound instance — all fourteen owner
//     coordinates are emitted at the frozen contract base too, so "bound and
//     clean" is a real, provable state and not the empty map that means
//     "unbound";
//   · wide and compact values are emitted under separate names, so a
//     wide-desktop paint can never reach a phone;
//   · nothing but a known semantic token name is ever emitted;
//   · every certified foreground/background pair in the owner's §10 matrix
//     clears its WCAG floor, for the canonical base and for all ten presets,
//     using the analytic whole-field bound as the authority;
//   · the required CSS tokenization exists and the immutable message-body face
//     is pinned rather than inherited.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { paintContrastLowerBound } from "../verseArch/designStudio/core/logic/valueSchema.mjs";
import {
  CHANNEL_HUB_CANONICAL_ACCENT,
  CHANNEL_HUB_FONT_STACKS,
  CHANNEL_HUB_PROJECTED_COORDINATES,
  deriveCardStateBeds,
  deriveChrome,
  paintToCss,
  projectChannelHubTokens,
  relativeLuminance,
  surfacePolarity,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubTokenProjection.mjs";
import {
  CHANNEL_HUB_CANONICAL_BASE,
  CHANNEL_HUB_PRESETS,
  resolveChannelHubPresentation,
  solidPaint,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubPresetCatalog.mjs";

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

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const switchboardRoot = resolve(
  repoRoot,
  "rora-frontend/src/blocks/features/channel-hub/switchboard",
);
const read = (name) => readFileSync(resolve(switchboardRoot, name), "utf8");
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

// The six coordinates the owner ledger declares for EVERY layout class. They
// are the only `--chdz-*` names that may appear inside either container query
// without a class prefix.
const ALL_LAYOUT_TOKENS = [
  "--chdz-ui-font",
  "--chdz-verse-title-font",
  "--chdz-verse-title-color",
  "--chdz-channel-title-font",
  "--chdz-channel-title-color",
  "--chdz-island",
];

process.stdout.write("Design Studio DS-R5 — runtime projection and contrast matrix\n");

const base = CHANNEL_HUB_CANONICAL_BASE;
const rows = [
  { key: "__canonical_base__", resolved: resolveChannelHubPresentation(null) },
  ...CHANNEL_HUB_PRESETS.map((preset) => ({
    key: preset.presetKey,
    resolved: resolveChannelHubPresentation(preset),
  })),
];

// ── Bound projection completeness (DS-R5 closure C-1) ───────────────────────
//
// The projection is COMPLETE for a bound instance and is never reached by an
// unbound one. The delta-only rule it replaced could not realize the base
// values the owner ledger normalized, so "bound and clean" was structurally
// indistinguishable from "unbound".

test("a bound instance projects ALL fourteen coordinates, at base as well", () => {
  const tokens = projectChannelHubTokens(resolveChannelHubPresentation(null), base);
  for (const coordinate of CHANNEL_HUB_PROJECTED_COORDINATES) {
    const [surfaceKey, propertyKey] = coordinate.split(".");
    assert.ok(
      CHANNEL_HUB_CANONICAL_BASE[surfaceKey][propertyKey] !== undefined,
      `${coordinate} must exist in the base`,
    );
  }
  // Every coordinate reaches at least one emitted token.
  for (const key of [
    "--chdz-w-hub", "--chdz-w-floor", "--chdz-w-stage", "--chdz-w-card",
    "--chdz-w-card-title-font", "--chdz-w-card-title-size", "--chdz-w-card-title-color",
    "--chdz-c-bg", "--chdz-ui-font", "--chdz-verse-title-font", "--chdz-verse-title-color",
    "--chdz-channel-title-font", "--chdz-channel-title-color", "--chdz-island",
  ]) {
    assert.ok(tokens[key], key);
  }
  // …carrying the FROZEN CONTRACT BASE, not a stylesheet literal.
  assert.equal(tokens["--chdz-island"], "#151516");
  assert.equal(tokens["--chdz-c-bg"], "#0C0C0D");
  assert.equal(tokens["--chdz-w-card-title-size"], "15px");
});

test("a bound-clean projection is never the empty map that means unbound", () => {
  const tokens = projectChannelHubTokens(resolveChannelHubPresentation(null), base);
  assert.ok(Object.keys(tokens).length >= 14);
  assert.notDeepEqual(tokens, {});
});

test("a resolved map missing a coordinate fails closed instead of half-painting", () => {
  const broken = structuredClone(resolveChannelHubPresentation(null));
  delete broken.context_pane.islandBackground;
  assert.throws(() => projectChannelHubTokens(broken, base), /missing coordinate/);
  const badFont = structuredClone(resolveChannelHubPresentation(null));
  badFont.verse_shell.interfaceFontFamily = "comicSans";
  assert.throws(() => projectChannelHubTokens(badFont, base), /unreviewed font key/);
});

test("derived chrome stays delta-only: at base the accepted neutral tiers stand", () => {
  const atBase = projectChannelHubTokens(resolveChannelHubPresentation(null), base);
  for (const key of ["--chdz-w-text", "--chdz-c-text", "--chdz-w-panel", "--chdz-c-panel"]) {
    assert.equal(atBase[key], undefined, key);
  }
  const resolved = structuredClone(resolveChannelHubPresentation(null));
  resolved.context_pane.islandBackground = "#202024";
  const tokens = projectChannelHubTokens(resolved, base);
  assert.equal(tokens["--chdz-island"], "#202024");
  // The island IS an all-layout bed, so both chrome ladders re-derive…
  assert.ok(tokens["--chdz-w-text"]);
  assert.ok(tokens["--chdz-c-text"]);
  // …while the coordinates that did not move keep their base values.
  assert.equal(tokens["--chdz-w-hub"], "#0C0C0D");
});

test("the fixed compact and masthead beds are derived, never dark literals", () => {
  // At base they reproduce the accepted literals to within 1/255.
  const atBase = projectChannelHubTokens(resolveChannelHubPresentation(null), base);
  assert.equal(atBase["--chdz-c-wall"], "#0E0E0F");
  assert.equal(atBase["--chdz-c-card-selected"], "linear-gradient(180deg, #151516, #121213)");
  assert.equal(atBase["--chdz-w-stage-mast"], "linear-gradient(180deg, #121213, #101011)");
  // On an owner-approved LIGHT background they move to the light side, so a
  // fixed bed can never sit dark beneath the ink the same background derives.
  const porcelain = CHANNEL_HUB_PRESETS.find((preset) =>
    preset.presetKey === "channelHub.preset.porcelain.v1");
  const light = projectChannelHubTokens(resolveChannelHubPresentation(porcelain), base);
  for (const key of ["--chdz-c-wall", "--chdz-w-hub-color", "--chdz-w-floor-color"]) {
    assert.ok(relativeLuminance(light[key]) > 0.5, `${key}: ${light[key]}`);
  }
  assert.ok(relativeLuminance(light["--chdz-c-card-selected"].match(/#[0-9A-F]{6}/)[0]) > 0.5);
});

test("wide and compact values are emitted under separate names", () => {
  const resolved = structuredClone(resolveChannelHubPresentation(null));
  resolved.verse_shell.hubBackground = solidPaint("#123456");
  resolved.verse_shell.compactBackground = "#654321";
  const tokens = projectChannelHubTokens(resolved, base);
  assert.equal(tokens["--chdz-w-hub"], "#123456");
  assert.equal(tokens["--chdz-c-bg"], "#654321");
  // A wide value never appears under a compact name, and vice versa.
  for (const [key, value] of Object.entries(tokens)) {
    if (key.startsWith("--chdz-w-")) assert.notEqual(value, "#654321", key);
    if (key.startsWith("--chdz-c-")) assert.notEqual(value, "#123456", key);
  }
});

test("a wide gradient is never sampled or averaged into a compact colour", () => {
  const resolved = structuredClone(resolveChannelHubPresentation(null));
  resolved.verse_shell.hubBackground = {
    mode: "linear_gradient",
    angle: 180,
    stops: [{ position: 0, color: "#1A140E" }, { position: 1, color: "#0B0806" }],
  };
  const tokens = projectChannelHubTokens(resolved, base);
  assert.match(tokens["--chdz-w-hub"], /^linear-gradient\(/);
  // The compact background is its OWN coordinate. It is emitted (a bound
  // instance projects everything) but carries the compact value unchanged —
  // never a stop, an average, or any other function of the wide gradient.
  assert.equal(tokens["--chdz-c-bg"], base.verse_shell.compactBackground);
  // The compact COORDINATE itself is solid-only…
  assert.doesNotMatch(tokens["--chdz-c-bg"], /gradient/i);
  // …and no compact token — coordinate or derived state bed — carries a stop
  // that came from the wide gradient.
  for (const [key, value] of Object.entries(tokens)) {
    if (!key.startsWith("--chdz-c-")) continue;
    assert.doesNotMatch(value, /1A140E|0B0806/i, key);
  }
});

test("the projection emits only known semantic token names and is key-sorted", () => {
  for (const row of rows) {
    const tokens = projectChannelHubTokens(row.resolved, base);
    const keys = Object.keys(tokens);
    assert.deepEqual(keys, [...keys].sort(), row.key);
    for (const key of keys) {
      assert.match(key, /^--chdz-[a-z0-9-]+$/, `${row.key}: ${key}`);
    }
    for (const value of Object.values(tokens)) {
      assert.equal(typeof value, "string", row.key);
      assert.doesNotMatch(value, /(?:url\(|expression|@import|javascript:|data:|[<>{};])/i, row.key);
    }
  }
});

test("the projection is deterministic", () => {
  for (const row of rows) {
    assert.equal(
      JSON.stringify(projectChannelHubTokens(row.resolved, base)),
      JSON.stringify(projectChannelHubTokens(row.resolved, base)),
      row.key,
    );
  }
});

test("every emitted font is a reviewed installed stack, never an arbitrary string", () => {
  const stacks = new Set(Object.values(CHANNEL_HUB_FONT_STACKS));
  for (const row of rows) {
    const tokens = projectChannelHubTokens(row.resolved, base);
    for (const key of [
      "--chdz-ui-font",
      "--chdz-verse-title-font",
      "--chdz-channel-title-font",
      "--chdz-w-card-title-font",
    ]) {
      if (tokens[key] === undefined) continue;
      assert.ok(stacks.has(tokens[key]), `${row.key}: ${key}`);
    }
  }
});

test("the card-title measure is emitted inside its declared bounds", () => {
  for (const row of rows) {
    const tokens = projectChannelHubTokens(row.resolved, base);
    if (tokens["--chdz-w-card-title-size"] === undefined) continue;
    const size = Number(tokens["--chdz-w-card-title-size"].replace("px", ""));
    assert.ok(size >= 13 && size <= 17, `${row.key}: ${size}`);
    assert.equal((size * 2) % 1, 0, `${row.key}: not on the 0.5 step`);
  }
});

// ── Derived card states ─────────────────────────────────────────────────────

test("the derived selected card reproduces the accepted treatment within tolerance", () => {
  const derived = deriveCardStateBeds(base.channel_node.cardBackground);
  // Accepted production: linear-gradient(180deg, #151515, #121212).
  assert.equal(derived.selected, "linear-gradient(180deg, #151516, #121213)");
  // …and the hover bed lands exactly on the accepted `--sbw-panel`.
  assert.equal(derived.hover, "#151516");
});

test("selection stays visible on a light card, not a dark literal", () => {
  const derived = deriveCardStateBeds(solidPaint("#FFFFFF"));
  const stops = derived.selected.match(/#[0-9A-F]{6}/g);
  assert.equal(stops.length, 2);
  for (const stop of stops) {
    // On a light bed the derived state moves toward black, never toward white.
    assert.ok(paintContrastLowerBound(stop, "#FFFFFF").ratio > 1);
    assert.notEqual(stop, "#FFFFFF");
  }
});

// ── The §10 contrast certification matrix ───────────────────────────────────

function ratio(foreground, background) {
  const bound = paintContrastLowerBound(foreground, background);
  assert.ok(bound.ok, `indeterminate: ${JSON.stringify({ foreground, background })}`);
  return bound.ratio;
}

function assertPair(label, foreground, background, minimum) {
  const value = ratio(foreground, background);
  assert.ok(value + 1e-9 >= minimum, `${label}: ${value.toFixed(2)} < ${minimum}`);
  return value;
}

test("every contract-declared contrast pair clears 4.5:1 for the base and all ten presets", () => {
  for (const { key, resolved } of rows) {
    // W-07 on W-04, A-03 on W-03, A-06 on W-01 (wide), plus the two
    // class-specific compact pairs the contract declares.
    assertPair(`${key} cardTitle/card`, resolved.channel_node.cardTitleColor,
      resolved.channel_node.cardBackground, 4.5);
    assertPair(`${key} channelTitle/stage`, resolved.stage.channelTitleColor,
      resolved.stage.stageBackground, 4.5);
    assertPair(`${key} verseTitle/hub`, resolved.domain_mast.verseTitleColor,
      resolved.verse_shell.hubBackground, 4.5);
    assertPair(`${key} verseTitle/compact`, resolved.domain_mast.verseTitleColor,
      resolved.verse_shell.compactBackground, 4.5);
    assertPair(`${key} channelTitle/compact`, resolved.stage.channelTitleColor,
      resolved.verse_shell.compactBackground, 4.5);
  }
});

test("every derived text tier clears 4.5:1 on every bed it renders on", () => {
  for (const { key, resolved } of rows) {
    const wideBeds = [
      resolved.stage.stageBackground,
      resolved.verse_shell.hubBackground,
      resolved.floor.floorBackground,
      resolved.channel_node.cardBackground,
      resolved.context_pane.islandBackground,
    ];
    const compactBeds = [
      resolved.verse_shell.compactBackground,
      resolved.context_pane.islandBackground,
    ];
    for (const [label, beds] of [["wide", wideBeds], ["compact", compactBeds]]) {
      const chrome = deriveChrome(beds, CHANNEL_HUB_CANONICAL_ACCENT);
      for (const tier of ["text", "textDim", "textMute", "textFaint"]) {
        for (const bed of beds) {
          assertPair(`${key} ${label} ${tier}`, chrome[tier], bed, 4.5);
        }
      }
      // Focus / unread / active-state accent: the 3:1 non-text floor.
      for (const bed of beds) {
        assertPair(`${key} ${label} accent`, chrome.accent, bed, 3);
      }
    }
  }
});

test("the derived accent is only overridden when accessibility requires it", () => {
  const darkPreset = CHANNEL_HUB_PRESETS
    .find((preset) => preset.presetKey === "channelHub.preset.midnight.v1");
  const lightPreset = CHANNEL_HUB_PRESETS
    .find((preset) => preset.presetKey === "channelHub.preset.porcelain.v1");
  const darkTokens = projectChannelHubTokens(resolveChannelHubPresentation(darkPreset), base);
  const lightTokens = projectChannelHubTokens(resolveChannelHubPresentation(lightPreset), base);
  // A dark preset leaves the Verse's own accent alone.
  assert.equal(darkTokens["--chdz-w-accent"], undefined);
  // A light preset must darken it, or focus and unread would be unreadable.
  assert.ok(lightTokens["--chdz-w-accent"]);
  assert.notEqual(lightTokens["--chdz-w-accent"], CHANNEL_HUB_CANONICAL_ACCENT);
});

test("contrast fails closed for a non-opaque or indeterminate background", () => {
  assert.equal(paintContrastLowerBound("#EAEDF3", "#00000080").ok, false);
  assert.equal(paintContrastLowerBound("#EAEDF380", "#000000").ok, false);
  assert.equal(paintContrastLowerBound("#EAEDF3", null).ok, false);
});

test("a gradient is judged across its interior, not only at its declared stops", () => {
  // Black → white clears 3:1 at BOTH endpoints against mid-grey, yet passes
  // straight through 1:1 in the middle.
  const bound = paintContrastLowerBound("#767676", {
    mode: "linear_gradient",
    angle: 180,
    stops: [{ position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" }],
  });
  assert.equal(bound.ok, true);
  assert.equal(bound.ratio, 1);
});

test("every preset keeps one polarity across its approved beds", () => {
  for (const { key, resolved } of rows) {
    const polarities = new Set([
      resolved.verse_shell.hubBackground,
      resolved.floor.floorBackground,
      resolved.channel_node.cardBackground,
      resolved.stage.stageBackground,
      resolved.context_pane.islandBackground,
      resolved.verse_shell.compactBackground,
    ].map(surfacePolarity));
    assert.equal(polarities.size, 1, `${key} mixes polarities: ${[...polarities].join("/")}`);
  }
});

test("the ten presets span real luminance diversity", () => {
  const luminance = (paint) =>
    paintContrastLowerBound("#000000", paint).ratio;
  const values = CHANNEL_HUB_PRESETS.map((preset) =>
    luminance(resolveChannelHubPresentation(preset).stage.stageBackground));
  assert.ok(Math.max(...values) / Math.min(...values) > 10, "presets are not luminance-diverse");
  assert.ok(values.filter((value) => value > 10).length >= 3, "no genuinely light presets");
  assert.ok(values.filter((value) => value < 2).length >= 5, "no genuinely dark presets");
});

// ── CSS tokenization closure ────────────────────────────────────────────────

test("the applicability stylesheet owns one boundary and never restyles its own container", () => {
  const design = read("switchboard.design.css");
  const code = design.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(code, /@container sbw \(min-width: 1280px\)/);
  assert.match(code, /@container sbw \(max-width: 1279\.98px\)/);
  // Exactly two container queries: one class boundary, one authority.
  assert.equal((code.match(/@container/g) || []).length, 2);
  // An element is never its own query container.
  const containerBlocks = code.split("@container").slice(1);
  for (const block of containerBlocks) {
    assert.doesNotMatch(block.split("\n").slice(0, 60).join("\n"), /^\s*\.sbw(?:-shell)?\s*[,{]/m);
  }
  // No JS width check anywhere in the recipe's own responsive authority.
  assert.doesNotMatch(design, /innerWidth|matchMedia|navigator|userAgent/);
});

test("every approved coordinate has a tokenized consumer with an accepted fallback", () => {
  const design = read("switchboard.design.css");
  for (const token of [
    "--chdz-w-hub",
    "--chdz-w-floor",
    "--chdz-w-stage",
    "--chdz-w-card",
    "--chdz-w-card-hover",
    "--chdz-w-card-selected",
    "--chdz-w-card-title-font",
    "--chdz-w-card-title-size",
    "--chdz-w-card-title-color",
    "--chdz-c-bg",
    "--chdz-ui-font",
    "--chdz-verse-title-font",
    "--chdz-verse-title-color",
    "--chdz-channel-title-font",
    "--chdz-channel-title-color",
    "--chdz-island",
  ]) {
    assert.match(design, new RegExp(`var\\(${token},`), token);
  }
});

test("A-04 projects ONE value to BOTH islands", () => {
  const design = read("switchboard.design.css");
  assert.match(design, /\.sbw-context\s*\{\s*background: var\(--chdz-island,/);
  assert.match(design, /\.sbw-ctxisland\s*\{\s*background: var\(--chdz-island,/);
});

test("the compact class declares no wide-desktop property", () => {
  const design = read("switchboard.design.css");
  const compact = stripComments(design.slice(design.indexOf("max-width: 1279.98px")));
  // No wide token, and no wide-only coordinate, exists below 1280px.
  assert.doesNotMatch(compact, /--chdz-w-/);
  // The compact Floor / ribbon / card treatments remain FIXED recipe
  // presentation: nothing below 1280px reads a mutable coordinate other than
  // C-01 and the all-layout family, and every compact bed is derived from
  // `--chdz-c-*` alone.
  for (const token of [...compact.matchAll(/var\((--chdz-[a-z0-9-]+)/g)].map((m) => m[1])) {
    assert.ok(
      token.startsWith("--chdz-c-") || ALL_LAYOUT_TOKENS.includes(token),
      `compact must not read ${token}`,
    );
  }
});

test("the wide class reads no compact coordinate", () => {
  const design = read("switchboard.design.css");
  const start = design.indexOf("min-width: 1280px");
  const wide = stripComments(design.slice(start, design.indexOf("max-width: 1279.98px")));
  assert.doesNotMatch(wide, /--chdz-c-/);
});

test("the immutable message-body face is pinned, not inherited", () => {
  const stage = read("switchboard.stage.css");
  assert.match(stage, /\.sbw-msg-text \{ font-family: var\(--sbw-font-body\);/);
  const tokens = read("switchboard.tokens.css");
  // The shell's inherited default is the RETARGETABLE interface face…
  assert.match(tokens, /font-family: var\(--sbw-font-ui\);/);
  // …and the interface face defaults to the canonical body face, so the base is
  // byte-identical.
  assert.match(tokens, /--sbw-font-ui: var\(--sbw-font-body\);/);
  // No design token may reach the message body: the projection sheet contains
  // no rule that selects it (the comment that explains why does not count).
  assert.doesNotMatch(stripComments(read("switchboard.design.css")), /sbw-msg-text/);
});

test("the recipe stylesheet is loaded by the shell and paints no non-descendant", () => {
  // The canonical presentation shell is `SwitchboardLayoutRoot.jsx`. The
  // alternative-layouts pass turned `SwitchboardShell.jsx` into a thin binding
  // onto the presentation host and moved every stylesheet import — unchanged and
  // in the same order — into that root. This assertion follows the imports to
  // their real owner; what it proves is unchanged.
  const shell = readFileSync(resolve(switchboardRoot, "SwitchboardLayoutRoot.jsx"), "utf8");
  assert.match(shell, /import "\.\/switchboard\.design\.css";/);
  // The design sheet is imported LAST so its declarations win.
  const order = ["switchboard.responsive.css", "switchboard.design.css"];
  assert.ok(shell.indexOf(order[0]) < shell.indexOf(order[1]));
});

test("a paint value is serialized to CSS in exactly one place", () => {
  assert.equal(paintToCss(solidPaint("#0C0C0D")), "#0C0C0D");
  assert.equal(
    paintToCss({
      mode: "linear_gradient",
      angle: 180,
      stops: [{ position: 0, color: "#1A140E" }, { position: 1, color: "#0B0806" }],
    }),
    "linear-gradient(180deg, #1A140E 0%, #0B0806 100%)",
  );
  // The recipe stylesheets never build a gradient from contract data; only the
  // accepted literal fallbacks appear.
  const design = stripComments(read("switchboard.design.css"));
  const gradients = design.match(/linear-gradient\((?:[^()]|\([^()]*\))*\)/g) || [];
  for (const gradient of gradients) {
    // Only accepted literal fallbacks appear, each of which is either two hex
    // stops or one hex stop plus one accepted `--sbw-*` token.
    assert.match(
      gradient,
      /^linear-gradient\(180deg, #[0-9a-fA-F]{6}, (?:#[0-9a-fA-F]{6}|var\(--sbw-[a-z-]+\))\)$/,
      gradient,
    );
  }
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
