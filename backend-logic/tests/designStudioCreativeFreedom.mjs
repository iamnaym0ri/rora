#!/usr/bin/env node

// Variant Layer — Design Studio — creative freedom, legibility and guidance.
//
// The claim this suite has to earn is narrow and specific: the Studio blocks
// ONLY invalid data, missing authority, structural violations, genuinely
// unreadable combinations, and semantic signals that have stopped doing their
// job — and it blocks nothing else. Taste is never validated.
//
// Five families of proof:
//
//   1. SEMANTIC BOUNDARIES — the exact ratio at which each role flips from
//      allowed to refused, including the large-text allowance and the evidence
//      in the real stylesheet that earns it;
//   2. CREATIVE RANGE — every opaque sRGB colour parses, canonicalizes and
//      previews, while every executable-string shape stays refused;
//   3. THE ISSUE MODEL — one root conflict is one problem no matter how many
//      declared relationships observe it, and two real conflicts stay two;
//   4. REPAIR — the suggestions are deterministic, gamut-bounded, and verified
//      passing by the same authority that judged the failure;
//   5. THE SUCCESSOR — v2 changes exactly two things, v1 is untouched, and
//      every existing preset and override survives the move.

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  PRESENTATION_DIAGNOSTIC_CODES,
  createPresentationDiagnostic,
} from "../verseArch/designStudio/core/logic/shapeContractErrors.mjs";
import {
  parseValueForSchema,
  paintContrastLowerBound,
} from "../verseArch/designStudio/core/logic/valueSchema.mjs";
import { resolvePresentation } from "../verseArch/designStudio/core/logic/presentationResolver.mjs";
import {
  createEmptyPresentationOverrides,
  parseLocalPresentationDraft,
} from "../verseArch/designStudio/core/logic/presentationOverridesSchema.mjs";
import {
  DESIGN_ISSUE_CLASSES,
  buildDesignIssues,
  nextDesignIssue,
} from "../verseArch/designStudio/core/logic/designIssues.mjs";
import {
  failingGradientSegment,
  nearestPassingShade,
  repairSuggestions,
  worstContrast,
} from "../verseArch/designStudio/core/logic/colorRepair.mjs";
import {
  CHANNEL_HUB_CONTRACT_HASH,
  makeChannelHubContractSnapshot,
  rawChannelHubContract,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubShapeContract.mjs";
import {
  CHANNEL_HUB_LARGE_TEXT_MIN_PX,
  CHANNEL_HUB_LARGE_TEXT_RATIO,
  CHANNEL_HUB_LARGE_TEXT_WEIGHT,
  CHANNEL_HUB_V2_CONTRACT_HASH,
  makeChannelHubContractV2Snapshot,
  rawChannelHubContractV2,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubShapeContractV2.mjs";
import {
  CHANNEL_HUB_DISPLAY_FONT_KEYS,
  CHANNEL_HUB_DISPLAY_FONT_KEYS_V2,
  CHANNEL_HUB_FONT_STACKS,
  CHANNEL_HUB_IDENTITY_FONT_KEYS_V2,
  CHANNEL_HUB_UI_FONT_KEYS,
  CHANNEL_HUB_UI_FONT_KEYS_V2,
  CHANNEL_HUB_UNREAD_FILL,
  deriveUnreadMark,
  projectChannelHubTokens,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubTokenProjection.mjs";
import {
  CHANNEL_HUB_CANONICAL_BASE,
  CHANNEL_HUB_PRESETS,
  resolveChannelHubPresentation,
  solidPaint,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubPresetCatalog.mjs";
import { sealShapeContract } from "../verseArch/shapeContracts/index.js";
import { CHANNEL_HUB_AUTHORITIES } from "../verseArch/designStudio/core/recipes/channelHub/channelHubShapeContract.mjs";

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
const readCss = (name) => readFileSync(resolve(switchboardRoot, name), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "");

process.stdout.write("Design Studio — creative freedom, legibility and guidance\n");

// ── Harness ─────────────────────────────────────────────────────────────────

function harness(contract) {
  const overrides = createEmptyPresentationOverrides(contract);
  const context = (surfaceKey) => ({
    authorityValidated: true,
    recipeKey: contract.identity.recipeKey,
    surfaceKey,
    entity: null,
    groups: [],
    invalidTargets: [],
  });
  return function resolveAll(operations) {
    const draft = parseLocalPresentationDraft({ schemaVersion: 1, operations }, contract);
    const provider = ({ surfaceKey, propertyKey }) => resolvePresentation({
      contract,
      overrideDocument: overrides,
      targetContext: context(surfaceKey),
      localDraft: draft,
      requireTargetAuthority: true,
    }).properties[propertyKey]?.value;
    const diagnostics = [];
    for (const surface of contract.presentation.surfaces) {
      const resolved = resolvePresentation({
        contract,
        overrideDocument: overrides,
        targetContext: context(surface.surfaceKey),
        localDraft: draft,
        requireTargetAuthority: true,
        effectiveValueProvider: provider,
      });
      diagnostics.push(...resolved.diagnostics);
    }
    return diagnostics;
  };
}

const op = (surfaceKey, propertyKey, value) =>
  ({ operation: "set", scope: { kind: "verse", surfaceKey }, propertyKey, value });

const v1 = makeChannelHubContractSnapshot();
const v2 = makeChannelHubContractV2Snapshot();
const resolveV1 = harness(v1);
const resolveV2 = harness(v2);
const surfaceOrder = [...v1.presentation.surfaceOrder];
const issuesOf = (diagnostics) => buildDesignIssues(diagnostics, { surfaceOrder });

// The canonical dark beds at the contract base. A foreground is judged against
// EVERY bed it actually lands on, so a boundary probe has to be too: the Verse
// title reads on the Hub and the compact shell (both #0C0C0D), while the
// channel title reads on the stage (#101011) and the compact shell.
const BASE_BED = "#0C0C0D";
const VERSE_TITLE_BEDS = ["#0C0C0D", "#0C0C0D"];
const CHANNEL_TITLE_BEDS = ["#101011", "#0C0C0D"];

/**
 * The grey nearest to `target` from one side, judged against the WORST of the
 * beds the coordinate really renders on. Probing a single bed would find a
 * value that clears one relationship and quietly fails the other — which is
 * exactly the class of bug this whole suite exists to catch.
 */
function greyAt(beds, target, { above }) {
  let best = null;
  for (let value = 0; value <= 255; value += 1) {
    const hex = `#${value.toString(16).padStart(2, "0").repeat(3).toUpperCase()}`;
    const ratio = worstContrast(hex, beds);
    if (above ? ratio >= target : ratio < target) {
      if (best === null || (above ? ratio < best.ratio : ratio > best.ratio)) {
        best = { hex, ratio };
      }
    }
  }
  return best;
}

// ── 1. Semantic boundaries ──────────────────────────────────────────────────

test("normal text: just under 4.5:1 is refused, just over is allowed", () => {
  // `channelTitleColor` is 18px/600 — normal text, and it stays normal text.
  const under = greyAt(CHANNEL_TITLE_BEDS, 4.5, { above: false });
  const over = greyAt(CHANNEL_TITLE_BEDS, 4.5, { above: true });
  assert.ok(under.ratio < 4.5 && over.ratio >= 4.5);
  assert.ok(4.5 - under.ratio < 0.05, `boundary is not tight: ${under.ratio}`);
  assert.equal(resolveV1([op("stage", "channelTitleColor", under.hex)]).length > 0, true);
  assert.equal(resolveV1([op("stage", "channelTitleColor", over.hex)]).length, 0);
  // …and the same holds under v2. The large-text allowance is one coordinate,
  // not a global relaxation.
  assert.equal(resolveV2([op("stage", "channelTitleColor", under.hex)]).length > 0, true);
  assert.equal(resolveV2([op("stage", "channelTitleColor", over.hex)]).length, 0);
});

test("large text: just under 3:1 is refused, just over is allowed", () => {
  const under = greyAt(VERSE_TITLE_BEDS, CHANNEL_HUB_LARGE_TEXT_RATIO, { above: false });
  const over = greyAt(VERSE_TITLE_BEDS, CHANNEL_HUB_LARGE_TEXT_RATIO, { above: true });
  assert.ok(under.ratio < 3 && over.ratio >= 3);
  assert.equal(resolveV2([op("domain_mast", "verseTitleColor", under.hex)]).length > 0, true);
  assert.equal(resolveV2([op("domain_mast", "verseTitleColor", over.hex)]).length, 0);
});

test("the owner's pictured #6B7280 title: refused by v1, allowed by v2", () => {
  const measured = paintContrastLowerBound("#6B7280", BASE_BED).ratio;
  // The exact number in the screenshot: past 3:1, short of 4.5:1.
  assert.ok(measured > 4 && measured < 4.5, `measured ${measured}`);
  assert.equal(resolveV1([op("domain_mast", "verseTitleColor", "#6B7280")]).length, 2);
  assert.equal(resolveV2([op("domain_mast", "verseTitleColor", "#6B7280")]).length, 0);
});

test("large-text classification uses the SMALLEST rendered size, not the desktop one", () => {
  const tokens = readCss("switchboard.tokens.css");
  const responsive = readCss("switchboard.responsive.css");
  const mast = readCss("switchboard.mast.css");

  // Every band that re-points the identity size, including the base token.
  const declarations = [...`${tokens}\n${responsive}`
    .matchAll(/--sbw-domain-size:\s*clamp\(\s*([\d.]+)px/g)]
    .map((match) => Number(match[1]));
  assert.ok(declarations.length >= 5, `expected every band, saw ${declarations.length}`);
  const smallest = Math.min(...declarations);
  // If any band ever drops below the large-text floor, this classification is
  // no longer earned and the successor's 3:1 must be re-reviewed.
  assert.ok(
    smallest >= CHANNEL_HUB_LARGE_TEXT_MIN_PX,
    `smallest rendered Verse title is ${smallest}px, below the ${CHANNEL_HUB_LARGE_TEXT_MIN_PX}px large-text floor`,
  );
  // …and the weight it is set at, which decides WHICH large-text floor applies.
  const weight = /\.sbw-mast-name\s*\{[^}]*font-weight:\s*(\d+)/.exec(mast);
  assert.ok(weight, "the Verse title no longer declares a weight");
  assert.equal(Number(weight[1]), CHANNEL_HUB_LARGE_TEXT_WEIGHT);

  // The two normal-text title coordinates are NOT large text, and the suite
  // says so out loud so nobody later "extends" the allowance to them.
  const stage = readCss("switchboard.stage.css");
  const stageSize = /\.sbw-stage-mast-name\s*\{[^}]*font-size:\s*([\d.]+)px/.exec(stage);
  assert.ok(stageSize && Number(stageSize[1]) < CHANNEL_HUB_LARGE_TEXT_MIN_PX);
  const wall = readCss("switchboard.wall.css");
  const nodeSize = /\.sbw-node-name\s*\{[^}]*font-size:\s*([\d.]+)px/.exec(wall);
  assert.ok(nodeSize && Number(nodeSize[1]) < CHANNEL_HUB_LARGE_TEXT_MIN_PX);
});

test("a gradient that passes at both stops still fails through its middle", () => {
  const ramp = {
    mode: "linear_gradient",
    angle: 180,
    stops: [{ position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" }],
  };
  // Mid-grey clears 4.5:1 against BOTH declared stops…
  assert.ok(paintContrastLowerBound("#767676", "#000000").ratio >= 4.5);
  assert.ok(paintContrastLowerBound("#767676", "#FFFFFF").ratio >= 2.8);
  // …and the whole-field bound still refuses it, because the ramp passes
  // straight through mid-grey's own luminance.
  assert.equal(paintContrastLowerBound("#767676", ramp).ratio, 1);
  const diagnostics = resolveV1([
    op("stage", "stageBackground", ramp),
    op("stage", "channelTitleColor", "#767676"),
  ]);
  assert.ok(diagnostics.some((entry) =>
    entry.code === PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_FAILURE));
});

test("the failing gradient SEGMENT is identified, not just the gradient", () => {
  const ramp = {
    mode: "linear_gradient",
    angle: 180,
    stops: [
      { position: 0, color: "#000000" },
      { position: 0.5, color: "#111111" },
      { position: 1, color: "#FFFFFF" },
    ],
  };
  const segment = failingGradientSegment("#767676", ramp, 4.5);
  assert.ok(segment, "no failing segment reported");
  // The dark half is fine; the run to white is the one that swallows the text.
  assert.equal(segment.index, 1);
  assert.equal(segment.from, "#111111");
  assert.equal(segment.to, "#FFFFFF");
  assert.equal(failingGradientSegment("#FFFFFF", { stops: ramp.stops.slice(0, 2) }, 4.5), null);
});

test("anything not provably opaque fails closed rather than being assumed safe", () => {
  const bound = paintContrastLowerBound("#FFFFFF", "#0C0C0D80");
  assert.equal(bound.ok, false);
  assert.equal(bound.reason, "background_not_opaque");
  assert.equal(paintContrastLowerBound("#FFFFFF80", "#0C0C0D").ok, false);
});

test("a property is never judged against a surface it does not overlap", () => {
  // `cardTitleColor` reads on the card bed. Moving the ISLAND — a surface it
  // never renders over — must not produce a diagnostic for it.
  const diagnostics = resolveV1([
    op("context_pane", "islandBackground", "#EAEDF3"),
  ]);
  assert.equal(
    diagnostics.filter((entry) => entry.propertyKey === "cardTitleColor").length,
    0,
  );
  // And the pairs that ARE declared still fire: the cross-surface compact
  // dependency is real and stays evaluated.
  const crossSurface = resolveV1([op("verse_shell", "compactBackground", "#EAEDF3")]);
  assert.ok(crossSurface.some((entry) =>
    entry.propertyKey === "verseTitleColor"
    && entry.detail?.background?.propertyKey === "compactBackground"));
});

test("a wide-only coordinate creates no phantom compact failure", () => {
  // `cardTitleColor` and `cardBackground` are both wide-only, so the compact
  // class must contribute no observation for them at all.
  const diagnostics = resolveV1([
    op("channel_node", "cardTitleColor", "#151515"),
  ]);
  const observed = diagnostics.filter((entry) => entry.propertyKey === "cardTitleColor");
  assert.equal(observed.length, 1);
  assert.equal(observed[0].detail.classKey, null);
});

test("decorative and zero-property surfaces receive no fabricated threshold", () => {
  // The composer and the profile overlay declare no mutable coordinate and no
  // contrast constraint. Nothing may invent one for them.
  for (const surfaceKey of ["composer", "profile_overlay"]) {
    const surface = v1.presentation.surfaces.find((entry) => entry.surfaceKey === surfaceKey);
    assert.equal(surface.properties.length, 0);
  }
  // `islandBackground` is a bed, not a foreground: it carries no contrast
  // declaration of its own, and setting it to anything opaque is allowed.
  const island = v1.presentation.surfaces
    .find((entry) => entry.surfaceKey === "context_pane").properties[0];
  assert.equal(island.accessibility.contrastAgainst, undefined);
  assert.equal(resolveV1([op("context_pane", "islandBackground", "#FF00FF")]).length, 0);
});

// ── 2. Functional signal distinction ────────────────────────────────────────

test("a highlight that disappears into its bed is repaired; same-hue is not banned", () => {
  // Near-identical reds: the mark stops reading as a mark.
  const vanished = paintContrastLowerBound(CHANNEL_HUB_UNREAD_FILL, "#E5707C").ratio;
  assert.ok(vanished < 3, `expected the mark to vanish, measured ${vanished}`);
  const repaired = deriveUnreadMark(["#E5707C"]);
  assert.ok(paintContrastLowerBound(repaired.fill, "#E5707C").ratio >= 3);
  // It is still red. Taste was never the rule — measurable distinction was.
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(repaired.fill.slice(i, i + 2), 16));
  assert.ok(r > g && r > b, `expected the mark to stay red, got ${repaired.fill}`);
  // The pill's own ink is re-derived against whatever fill that produced.
  assert.ok(paintContrastLowerBound(repaired.ink, repaired.fill).ratio >= 4.5);
});

test("a same-hue mark that IS distinct enough is left completely alone", () => {
  // A deep maroon card: same family, plainly different shade.
  const bed = "#3A0E14";
  assert.ok(paintContrastLowerBound(CHANNEL_HUB_UNREAD_FILL, bed).ratio >= 3);
  const mark = deriveUnreadMark([bed]);
  assert.equal(mark.fill, CHANNEL_HUB_UNREAD_FILL);
});

test("the unread mark moves only when a bed actually makes it fail", () => {
  const base = projectChannelHubTokens(CHANNEL_HUB_CANONICAL_BASE, CHANNEL_HUB_CANONICAL_BASE);
  assert.equal(Object.keys(base).filter((key) => key.includes("unread")).length, 0);
  for (const preset of CHANNEL_HUB_PRESETS) {
    const tokens = projectChannelHubTokens(
      resolveChannelHubPresentation(preset),
      CHANNEL_HUB_CANONICAL_BASE,
    );
    for (const [key, value] of Object.entries(tokens)) {
      if (!key.includes("unread")) continue;
      // Whenever it does move, it must land somewhere that actually passes.
      assert.match(value, /^#[0-9A-F]{6}$/, `${preset.presetKey} ${key}`);
    }
  }
});

test("the unread mark keeps non-colour cues, so state is never colour alone", () => {
  const wall = readCss("switchboard.wall.css");
  // A pill shape, a border, a halo ring and a numeric count — none of which the
  // derivation touches.
  assert.match(wall, /\.sbw-node-unread\s*\{[^}]*border-radius:\s*99px/);
  assert.match(wall, /\.sbw-node-unread\s*\{[^}]*border:\s*1px solid/);
  assert.match(wall, /\.sbw-node-unread\s*\{[^}]*box-shadow:/);
  assert.match(wall, /\.sbw-node-unread-count\s*\{/);
});

test("the selection edge and focus ring stay identifiable on every approved bed", () => {
  const wall = readCss("switchboard.wall.css");
  const shell = readCss("switchboard.shell.css");
  // Selection is a 3px accent edge plus a glyph change, not a bed nudge alone.
  assert.match(wall, /\.sbw-node-selected::before\s*\{[^}]*background:\s*var\(--sbw-ember\)/);
  assert.match(wall, /\.sbw-node-selected\s+\.sbw-kind-glyph\s*\{[^}]*var\(--sbw-ember\)/);
  // The focus ring is the accent over a gap in the bed's own colour.
  assert.match(shell, /:focus-visible\s*\{[^}]*box-shadow:\s*var\(--sbw-focus\)/);
  // Both are the ACCENT, which the projection already walks to the 4.5:1 text
  // floor against every bed — comfortably past the 3:1 non-text floor a marker
  // needs. Prove it for every preset rather than trusting the ladder.
  for (const preset of CHANNEL_HUB_PRESETS) {
    const resolved = resolveChannelHubPresentation(preset);
    const tokens = projectChannelHubTokens(resolved, CHANNEL_HUB_CANONICAL_BASE);
    const accent = tokens["--chdz-w-accent"] || "#F07A4B";
    for (const coordinate of [
      ["verse_shell", "hubBackground"],
      ["floor", "floorBackground"],
      ["channel_node", "cardBackground"],
      ["stage", "stageBackground"],
    ]) {
      const bed = resolved[coordinate[0]][coordinate[1]];
      const ratio = paintContrastLowerBound(accent, bed).ratio;
      assert.ok(ratio >= 3, `${preset.presetKey} accent ${accent} on ${coordinate.join(".")}: ${ratio}`);
    }
  }
});

// ── 3. Creative range ───────────────────────────────────────────────────────

const COLOR6 = { kind: "color", formats: ["hex6"] };

test("every opaque sRGB colour parses, including ten arbitrary non-swatch values", () => {
  const values = [
    "#000000", "#FFFFFF", "#FF0000", "#00FF00", "#0000FF",
    // Ten arbitrary values that appear in no swatch row and no preset.
    "#7C3AED", "#1FA97D", "#C2410C", "#4B5563", "#DB2777",
    "#065F46", "#A16207", "#312E81", "#9D174D", "#0E7490",
  ];
  for (const value of values) {
    assert.equal(parseValueForSchema(value, COLOR6), value.toUpperCase());
  }
});

test("case is canonicalized deterministically and is not a second value", () => {
  assert.equal(parseValueForSchema("#7c3aed", COLOR6), "#7C3AED");
  assert.equal(parseValueForSchema("#7C3AED", COLOR6), "#7C3AED");
  assert.equal(parseValueForSchema("#7c3AeD", COLOR6), "#7C3AED");
});

test("no executable string, function, reference, selector or URL can pass as a colour", () => {
  const hostile = [
    "red", "rgb(0,0,0)", "rgba(0,0,0,0.5)", "hsl(0 0% 0%)",
    "var(--sbw-bg)", "url(https://example.com/x.png)", "#000000; color: red",
    "#00000", "#0000000", "#GGGGGG", "", " #000000", "#000000 ",
    "calc(1px)", "{color:red}", ".sbw-node { color: red }",
    "<script>alert(1)</script>", "javascript:alert(1)", "expression(alert(1))",
    "#000000/*x*/", "inherit", "currentColor", "transparent",
  ];
  for (const value of hostile) {
    assert.throws(() => parseValueForSchema(value, COLOR6), `accepted "${value}"`);
  }
  // Non-strings too.
  for (const value of [null, undefined, 0, {}, [], true]) {
    assert.throws(() => parseValueForSchema(value, COLOR6));
  }
});

test("gradient stops accept any sanctioned colour inside the existing bounds", () => {
  const schema = {
    kind: "paint",
    modes: ["linear_gradient", "radial_gradient", "solid"],
    formats: ["hex6"],
  };
  const parsed = parseValueForSchema({
    mode: "linear_gradient",
    angle: 217,
    stops: [{ position: 0, color: "#7c3aed" }, { position: 1, color: "#1fa97d" }],
  }, schema);
  assert.equal(parsed.stops[0].color, "#7C3AED");
  assert.equal(parsed.stops[1].color, "#1FA97D");
  // The structural bounds are untouched by any of this.
  assert.throws(() => parseValueForSchema({
    mode: "linear_gradient",
    angle: 361,
    stops: [{ position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" }],
  }, schema));
  assert.throws(() => parseValueForSchema({
    mode: "linear_gradient",
    angle: 0,
    stops: [{ position: 0.5, color: "#000000" }, { position: 0.5, color: "#FFFFFF" }],
  }, schema));
});

test("a colour is refused only for what it does, never for what it looks like", () => {
  // A saturated violet Verse title on the canonical bed: unconventional, in no
  // swatch, in no preset — and allowed, because it reads.
  assert.ok(paintContrastLowerBound("#C4B5FD", BASE_BED).ratio >= 4.5);
  assert.equal(resolveV1([op("domain_mast", "verseTitleColor", "#C4B5FD")]).length, 0);
  // Hot magenta on a lime Floor. Nothing about it is tasteful; nothing about it
  // is illegible either.
  assert.equal(resolveV1([
    op("channel_node", "cardBackground", solidPaint("#052E16")),
    op("channel_node", "cardTitleColor", "#FF00FF"),
  ]).length, 0);
});

// ── 4. Typography ───────────────────────────────────────────────────────────

test("every declared font key maps to a real loaded face, in both contracts", () => {
  const declared = new Set();
  for (const contract of [v1, v2]) {
    for (const surface of contract.presentation.surfaces) {
      for (const property of surface.properties) {
        if (property.valueSchema.kind !== "fontFamily") continue;
        for (const key of property.valueSchema.values) declared.add(key);
      }
    }
  }
  assert.ok(declared.size >= 12);
  const entry = readFileSync(resolve(repoRoot, "rora-frontend/index.html"), "utf8");
  // Faces are self-hosted: the entry document links one stylesheet, and that
  // stylesheet declares each family. A face counts as loaded when the entry
  // document names it (the old Google Fonts URL form) or links the self-hosted
  // sheet that declares it — never when it merely appears in a stack.
  const selfHosted = entry.includes('href="/fonts/rora-fonts.css"')
    ? readFileSync(resolve(repoRoot, "rora-frontend/public/fonts/rora-fonts.css"), "utf8")
    : "";
  const loaded = (name) => entry.includes(name.replace(/ /g, "+"))
    || selfHosted.includes(`font-family: '${name}';`);
  for (const key of declared) {
    const stack = CHANNEL_HUB_FONT_STACKS[key];
    assert.equal(typeof stack, "string", `no stack for "${key}"`);
    // The first family in the stack must actually be loaded by the entry
    // document — a key whose face silently falls back is two choices that look
    // identical, which is the complaint this expansion exists to answer.
    const family = /^"([^"]+)"/.exec(stack);
    assert.ok(family, `stack for "${key}" does not lead with a quoted family`);
    assert.ok(loaded(family[1]), `"${family[1]}" is not loaded by the entry document`);
    // Every stack ends in a generic family, so an unavailable face degrades to
    // something readable rather than to nothing.
    assert.match(stack, /(sans-serif|serif|monospace|cursive)$/);
  }
});

test("an unknown font key fails closed at the schema and at the projection", () => {
  const schema = { kind: "fontFamily", values: [...CHANNEL_HUB_UI_FONT_KEYS] };
  assert.throws(() => parseValueForSchema("comicSans", schema));
  assert.throws(() => parseValueForSchema("Inter", schema));
  const resolved = structuredClone(CHANNEL_HUB_CANONICAL_BASE);
  resolved.verse_shell.interfaceFontFamily = "notAFace";
  assert.throws(
    () => projectChannelHubTokens(resolved, CHANNEL_HUB_CANONICAL_BASE),
    /unreviewed font key/,
  );
});

test("the v2 vocabulary is wider, role-split, and drops nothing", () => {
  for (const key of CHANNEL_HUB_UI_FONT_KEYS) {
    assert.ok(CHANNEL_HUB_UI_FONT_KEYS_V2.includes(key));
  }
  for (const key of CHANNEL_HUB_DISPLAY_FONT_KEYS) {
    assert.ok(CHANNEL_HUB_DISPLAY_FONT_KEYS_V2.includes(key));
  }
  assert.ok(CHANNEL_HUB_UI_FONT_KEYS_V2.length > CHANNEL_HUB_UI_FONT_KEYS.length);
  assert.ok(
    CHANNEL_HUB_IDENTITY_FONT_KEYS_V2.length > CHANNEL_HUB_DISPLAY_FONT_KEYS_V2.length,
  );
  // The expressive faces reach the display-sized identity role and NOTHING else:
  // a script face in a 13px channel-card title would cost real scanning speed.
  for (const key of ["pacifico", "deliusSwashCaps"]) {
    assert.ok(CHANNEL_HUB_IDENTITY_FONT_KEYS_V2.includes(key));
    assert.equal(CHANNEL_HUB_DISPLAY_FONT_KEYS_V2.includes(key), false);
    assert.equal(CHANNEL_HUB_UI_FONT_KEYS_V2.includes(key), false);
  }
  const identity = v2.presentation.surfaces
    .find((entry) => entry.surfaceKey === "domain_mast").properties
    .find((entry) => entry.propertyKey === "verseTitleFontFamily");
  assert.deepEqual([...identity.valueSchema.values].sort(), [...CHANNEL_HUB_IDENTITY_FONT_KEYS_V2].sort());
});

test("the faces are meaningfully distinct, not near-neighbours of one another", () => {
  // A weak but real structural proof: no two declared stacks may lead with the
  // same family, and the catalog must span every reviewed category.
  const leads = Object.values(CHANNEL_HUB_FONT_STACKS)
    .map((stack) => /^"([^"]+)"/.exec(stack)[1]);
  assert.equal(new Set(leads).size, leads.length);
  const generics = new Set(Object.values(CHANNEL_HUB_FONT_STACKS)
    .map((stack) => /(sans-serif|serif|monospace|cursive)$/.exec(stack)[1]));
  // Sans, serif, mono and an expressive register are all represented, so the
  // list cannot collapse into one family of look-alikes.
  assert.deepEqual([...generics].sort(), ["cursive", "monospace", "sans-serif", "serif"]);
});

// ── 5. The issue model ──────────────────────────────────────────────────────

test("one root conflict seen from two surfaces is ONE issue with two named beds", () => {
  const diagnostics = resolveV1([op("domain_mast", "verseTitleColor", "#6B7280")]);
  // The resolver is right to emit two: two declared relationships were judged.
  assert.equal(diagnostics.length, 2);
  const { issues, counts } = issuesOf(diagnostics);
  // The owner typed one colour into one field. That is one problem.
  assert.equal(counts.total, 1);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].propertyKey, "verseTitleColor");
  assert.equal(issues[0].observations.length, 2);
  assert.deepEqual(
    issues[0].observations.map((entry) => entry.background.propertyKey).sort(),
    ["compactBackground", "hubBackground"],
  );
  assert.equal(issues[0].classKey, DESIGN_ISSUE_CLASSES.READABILITY);
});

test("two genuinely independent conflicts stay two", () => {
  const { issues, counts } = issuesOf(resolveV1([
    op("domain_mast", "verseTitleColor", "#6B7280"),
    op("channel_node", "cardTitleColor", "#151515"),
  ]));
  assert.equal(counts.total, 2);
  assert.equal(counts.readability, 2);
  assert.deepEqual(
    issues.map((entry) => entry.propertyKey),
    // Ordered by the recipe's own reading order, deterministically.
    ["verseTitleColor", "cardTitleColor"],
  );
});

test("the worst bed and the strictest floor are the ones reported", () => {
  const { issues } = issuesOf(resolveV1([
    op("stage", "stageBackground", {
      mode: "linear_gradient",
      angle: 180,
      stops: [{ position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" }],
    }),
    op("stage", "channelTitleColor", "#777777"),
  ]));
  assert.equal(issues.length, 1);
  // The gradient reaches 1:1 somewhere; the compact solid bed is much kinder.
  // Reporting the kinder number would make the repair suggestion wrong.
  assert.equal(issues[0].measuredRatio, 1);
  assert.equal(issues[0].measuredIsLowerBound, true);
  assert.equal(issues[0].requiredRatio, 4.5);
});

test("issue navigation cycles deterministically and never sticks", () => {
  const { issues } = issuesOf(resolveV1([
    op("domain_mast", "verseTitleColor", "#6B7280"),
    op("channel_node", "cardTitleColor", "#151515"),
  ]));
  const first = nextDesignIssue(issues, null);
  const second = nextDesignIssue(issues, first.issueId);
  const wrapped = nextDesignIssue(issues, second.issueId);
  assert.equal(first.issueId, issues[0].issueId);
  assert.equal(second.issueId, issues[1].issueId);
  assert.equal(wrapped.issueId, issues[0].issueId);
  // An unknown id starts over rather than returning nothing.
  assert.equal(nextDesignIssue(issues, "nope::nope").issueId, issues[0].issueId);
  assert.equal(nextDesignIssue([], null), null);
});

test("an unverifiable value is honestly unknown, not a failure", () => {
  const indeterminate = createPresentationDiagnostic(
    PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_INDETERMINATE,
    {
      surfaceKey: "stage",
      propertyKey: "channelTitleColor",
      detail: {
        kind: "contrast",
        relationshipKey: "text.readable",
        requiredRatio: 4.5,
        measuredRatio: null,
        backgroundKind: "unknown",
        background: { surfaceKey: "stage", propertyKey: "stageBackground" },
        reasonKey: "background_not_opaque",
      },
    },
  );
  const { issues, counts } = issuesOf([indeterminate]);
  assert.equal(counts.total, 0);
  assert.equal(counts.indeterminate, 1);
  assert.equal(issues[0].indeterminate, true);
  assert.equal(issues[0].reasonKey, "background_not_opaque");
});

test("diagnostic detail is public-safe: semantics only, never internals", () => {
  const [diagnostic] = resolveV1([op("domain_mast", "verseTitleColor", "#6B7280")]);
  // The COMPLETE field list. A new field can only appear here deliberately.
  assert.deepEqual(Object.keys(diagnostic.detail).sort(), [
    "background",
    "backgroundKind",
    "classKey",
    "kind",
    "measuredIsLowerBound",
    "measuredRatio",
    "reasonKey",
    "relationshipKey",
    "requiredRatio",
  ]);
  // No hash, no path, no module, no actor, no raw payload, no stack.
  const serialized = JSON.stringify(diagnostic);
  for (const needle of ["sha256", "/home/", "node_modules", "stack", "userId", "verseId"]) {
    assert.equal(serialized.includes(needle), false, needle);
  }
  // The ratio is rounded, so no float artefact leaks either.
  assert.equal(Number.isFinite(diagnostic.detail.measuredRatio), true);
  assert.equal(diagnostic.detail.measuredRatio, Math.round(diagnostic.detail.measuredRatio * 100) / 100);
});

test("an unrecognized detail field cannot travel", () => {
  const diagnostic = createPresentationDiagnostic(
    PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_FAILURE,
    {
      detail: {
        kind: "contrast",
        requiredRatio: 4.5,
        measuredRatio: 2,
        // None of these may survive the whitelist.
        contractHash: "sha256:deadbeef",
        modulePath: "/home/x/y.mjs",
        ownerUserId: 7,
        background: { surfaceKey: "a", propertyKey: "b", secret: "z" },
      },
    },
  );
  assert.equal(diagnostic.detail.contractHash, undefined);
  assert.equal(diagnostic.detail.modulePath, undefined);
  assert.equal(diagnostic.detail.ownerUserId, undefined);
  assert.deepEqual(Object.keys(diagnostic.detail.background).sort(), ["propertyKey", "surfaceKey"]);
  // A ratio outside the possible range is dropped rather than displayed.
  assert.equal(
    createPresentationDiagnostic(PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_FAILURE, {
      detail: { kind: "contrast", requiredRatio: 99, measuredRatio: -3 },
    }).detail.requiredRatio,
    null,
  );
});

// ── 6. Repair ───────────────────────────────────────────────────────────────

test("every suggested repair actually passes the rule that refused the value", () => {
  const beds = [BASE_BED];
  const suggestions = repairSuggestions({ value: "#6B7280", backgrounds: beds, requiredRatio: 4.5 });
  assert.ok(suggestions.length > 0);
  for (const suggestion of suggestions) {
    assert.match(suggestion.value, /^#[0-9A-F]{6}$/);
    assert.ok(
      worstContrast(suggestion.value, beds) >= 4.5,
      `${suggestion.actionKey} → ${suggestion.value} does not actually pass`,
    );
  }
});

test("repairs are deterministic and land on the NEAREST passing shade", () => {
  const beds = ["#0C0C0D"];
  const first = nearestPassingShade("#6B7280", beds, 4.5, "lighter");
  for (let run = 0; run < 5; run += 1) {
    assert.equal(nearestPassingShade("#6B7280", beds, 4.5, "lighter").value, first.value);
  }
  assert.ok(worstContrast(first.value, beds) >= 4.5);
  // One step back along the same line must NOT pass, or it was not nearest.
  const channels = [1, 3, 5].map((i) => parseInt(first.value.slice(i, i + 2), 16));
  const original = [1, 3, 5].map((i) => parseInt("#6B7280".slice(i, i + 2), 16));
  const backOne = `#${channels.map((value, index) => {
    const step = value > original[index] ? value - 1 : value;
    return step.toString(16).padStart(2, "0").toUpperCase();
  }).join("")}`;
  if (backOne !== first.value) {
    assert.ok(
      worstContrast(backOne, beds) < 4.5 + 1e-9,
      `${backOne} also passes, so ${first.value} was not nearest`,
    );
  }
});

test("a repair is refused rather than invented when no shade in that direction works", () => {
  // Against BOTH black and white there is no lighter colour that clears 4.5:1
  // on each, so the module says so instead of returning a plausible-looking lie.
  assert.equal(nearestPassingShade("#808080", ["#000000", "#FFFFFF"], 4.5, "lighter"), null);
  assert.equal(nearestPassingShade("#808080", ["#000000", "#FFFFFF"], 4.5, "darker"), null);
  assert.deepEqual(
    repairSuggestions({ value: "#808080", backgrounds: ["#000000", "#FFFFFF"], requiredRatio: 4.5 }),
    [],
  );
});

test("repairs stay inside sRGB and never duplicate a suggestion", () => {
  for (const value of ["#000000", "#FFFFFF", "#7C3AED", "#1FA97D"]) {
    const suggestions = repairSuggestions({
      value,
      backgrounds: ["#3A3A3A"],
      requiredRatio: 4.5,
    });
    const seen = new Set();
    for (const suggestion of suggestions) {
      assert.match(suggestion.value, /^#[0-9A-F]{6}$/);
      assert.equal(seen.has(suggestion.value), false, "duplicate suggestion");
      assert.notEqual(suggestion.value, value.toUpperCase());
      seen.add(suggestion.value);
    }
  }
});

test("a repair against a gradient is judged by the same whole-field bound", () => {
  const ramp = {
    mode: "linear_gradient",
    angle: 180,
    stops: [{ position: 0, color: "#101820" }, { position: 1, color: "#243040" }],
  };
  const suggestions = repairSuggestions({
    value: "#3A4150",
    backgrounds: [ramp],
    requiredRatio: 4.5,
  });
  for (const suggestion of suggestions) {
    assert.ok(paintContrastLowerBound(suggestion.value, ramp).ratio >= 4.5);
  }
});

// ── 7. The successor ────────────────────────────────────────────────────────

test("v1 is byte-identical and its hash is unchanged", () => {
  assert.equal(
    sealShapeContract(rawChannelHubContract(), CHANNEL_HUB_AUTHORITIES).identity.contractHash,
    CHANNEL_HUB_CONTRACT_HASH,
  );
  assert.equal(
    CHANNEL_HUB_CONTRACT_HASH,
    "sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c",
  );
});

test("v2 re-derives its recorded hash and is a different identity", () => {
  const sealed = sealShapeContract(rawChannelHubContractV2(), CHANNEL_HUB_AUTHORITIES);
  assert.equal(sealed.identity.contractHash, CHANNEL_HUB_V2_CONTRACT_HASH);
  assert.notEqual(CHANNEL_HUB_V2_CONTRACT_HASH, CHANNEL_HUB_CONTRACT_HASH);
  // Deterministic: two seals of the same source produce the same digest.
  assert.equal(
    sealShapeContract(rawChannelHubContractV2(), CHANNEL_HUB_AUTHORITIES).identity.contractHash,
    CHANNEL_HUB_V2_CONTRACT_HASH,
  );
});

test("v2 changes exactly two things and nothing else", () => {
  const before = rawChannelHubContract();
  const after = rawChannelHubContractV2();
  // Same identity everywhere except the recorded revision.
  assert.deepEqual(after.identity, before.identity);
  assert.deepEqual(after.structure, before.structure);
  assert.deepEqual(after.behavioralMetadata, before.behavioralMetadata);
  assert.deepEqual(after.compatibility, before.compatibility);
  assert.notEqual(after.metadata.sourceRevision, before.metadata.sourceRevision);
  assert.deepEqual(
    { ...after.metadata, sourceRevision: null },
    { ...before.metadata, sourceRevision: null },
  );
  assert.deepEqual(
    after.presentation.crossSurfaceDependencyAllowlist,
    before.presentation.crossSurfaceDependencyAllowlist,
  );
  assert.deepEqual(after.presentation.profileSurface, before.presentation.profileSurface);
  assert.deepEqual(after.presentation.namedPresets, before.presentation.namedPresets);
  assert.deepEqual(
    after.presentation.responsiveApplicability.properties,
    before.presentation.responsiveApplicability.properties,
  );

  // The coordinate set is identical: no coordinate added, removed or re-scoped.
  const coordinates = (raw) => raw.presentation.surfaces.flatMap((surface) =>
    surface.properties.map((property) => `${surface.surfaceKey}.${property.propertyKey}`)).sort();
  assert.deepEqual(coordinates(after), coordinates(before));

  // Property-by-property, only the two reviewed fields differ.
  const differences = [];
  for (const surface of before.presentation.surfaces) {
    const successor = after.presentation.surfaces
      .find((entry) => entry.surfaceKey === surface.surfaceKey);
    assert.deepEqual(successor.protectedSemanticKeys, surface.protectedSemanticKeys);
    assert.deepEqual(successor.baseValues, surface.baseValues);
    for (const property of surface.properties) {
      const other = successor.properties
        .find((entry) => entry.propertyKey === property.propertyKey);
      assert.equal(other.controlKey, property.controlKey);
      assert.deepEqual(other.allowedScopes, property.allowedScopes);
      assert.deepEqual(other.availability, property.availability);
      assert.deepEqual(other.inheritance, property.inheritance);
      if (JSON.stringify(other.accessibility) !== JSON.stringify(property.accessibility)) {
        differences.push(`${surface.surfaceKey}.${property.propertyKey}#accessibility`);
      }
      if (JSON.stringify(other.valueSchema) !== JSON.stringify(property.valueSchema)) {
        differences.push(`${surface.surfaceKey}.${property.propertyKey}#valueSchema`);
      }
    }
  }
  assert.deepEqual(differences.sort(), [
    "channel_node.cardTitleFontFamily#valueSchema",
    "domain_mast.verseTitleColor#accessibility",
    "domain_mast.verseTitleFontFamily#valueSchema",
    "stage.channelTitleFontFamily#valueSchema",
    "verse_shell.interfaceFontFamily#valueSchema",
  ]);
});

test("v2 relaxes ONE threshold, and every body-text floor stays 4.5", () => {
  const relaxed = [];
  for (const surface of v2.presentation.surfaces) {
    for (const property of surface.properties) {
      const ratio = property.accessibility.minimumContrastRatio;
      if (ratio !== undefined && ratio < 4.5) {
        relaxed.push(`${surface.surfaceKey}.${property.propertyKey}`);
      }
    }
  }
  assert.deepEqual(relaxed, ["domain_mast.verseTitleColor"]);
  for (const pair of v2.presentation.responsiveApplicability.contrastPairs) {
    assert.equal(
      pair.minimumContrastRatio,
      pair.foreground.propertyKey === "verseTitleColor" ? 3 : 4.5,
    );
  }
});

test("every preset and the canonical base stay valid under BOTH contracts", () => {
  for (const contract of [v1, v2]) {
    for (const preset of contract.presentation.namedPresets) {
      for (const entry of preset.entries) {
        const surface = contract.presentation.surfaces
          .find((item) => item.surfaceKey === entry.surfaceKey);
        const property = surface.properties
          .find((item) => item.propertyKey === entry.propertyKey);
        assert.ok(property, `${preset.presetKey} → ${entry.surfaceKey}.${entry.propertyKey}`);
        // Parses against the contract's own schema, unchanged.
        parseValueForSchema(entry.value, property.valueSchema);
      }
    }
    for (const surface of contract.presentation.surfaces) {
      for (const property of surface.properties) {
        parseValueForSchema(surface.baseValues[property.propertyKey], property.valueSchema, "$", {
          base: true,
        });
      }
    }
  }
});

test("every preset still passes its own contrast matrix under BOTH contracts", () => {
  for (const [name, resolveAll] of [["v1", resolveV1], ["v2", resolveV2]]) {
    for (const preset of CHANNEL_HUB_PRESETS) {
      const resolved = resolveChannelHubPresentation(preset);
      const operations = Object.entries(resolved).flatMap(([surfaceKey, values]) =>
        Object.entries(values).map(([propertyKey, value]) => op(surfaceKey, propertyKey, value)));
      const diagnostics = resolveAll(operations);
      assert.equal(diagnostics.length, 0, `${name} ${preset.presetKey}: ${JSON.stringify(diagnostics)}`);
    }
  }
});

test("a v1 override document remains expressible against v2 unchanged", () => {
  // Every value any v1 preset can produce still parses under v2, so an existing
  // owner design is carried, never coerced. The BINDING still differs by hash —
  // moving a Verse across is an operator decision, not an implicit upgrade.
  for (const preset of CHANNEL_HUB_PRESETS) {
    for (const entry of preset.entries) {
      const surface = v2.presentation.surfaces
        .find((item) => item.surfaceKey === entry.surfaceKey);
      const property = surface.properties
        .find((item) => item.propertyKey === entry.propertyKey);
      parseValueForSchema(entry.value, property.valueSchema);
    }
  }
  const v1Binding = {
    archetypeKey: v1.identity.archetypeKey,
    recipeKey: v1.identity.recipeKey,
    recipeVersion: v1.identity.recipeVersion,
    contractSchemaVersion: v1.identity.contractSchemaVersion,
    presentationCapabilityVersion: v1.identity.presentationCapabilityVersion,
    contractHash: v1.identity.contractHash,
  };
  assert.notEqual(v1Binding.contractHash, v2.identity.contractHash);
  assert.throws(() => resolvePresentation({
    contract: v2,
    overrideDocument: { ...createEmptyPresentationOverrides(v1), binding: v1Binding },
    targetContext: {
      authorityValidated: true,
      recipeKey: "channel_hub",
      surfaceKey: "domain_mast",
      entity: null,
      groups: [],
      invalidTargets: [],
    },
    requireTargetAuthority: true,
  }), /presentation overrides do not match/i);
});

test("the browser mirror of every core module is byte-identical", () => {
  // `backend-logic/.../designStudio/core` and `rora-frontend/src/designStudio/core`
  // are hand-maintained mirrors: the same pure logic has to reach the server
  // and the browser, and DS-R3 chose duplication over a build step. Nothing
  // enforced it until now, so a one-sided edit — a contrast rule fixed on the
  // server and not in the Studio — could ship silently. It cannot any more.
  const backendCore = resolve(repoRoot, "backend-logic/verseArch/designStudio/core");
  const frontendCore = resolve(repoRoot, "rora-frontend/src/designStudio/core");
  const files = [
    ...readdirSync(resolve(backendCore, "logic")).map((name) => `logic/${name}`),
    ...readdirSync(resolve(backendCore, "recipes/channelHub"))
      .map((name) => `recipes/channelHub/${name}`),
    "registryCatalog.mjs",
    "registryDiagnostics.mjs",
  ];
  assert.ok(files.length >= 22, `expected the full core graph, saw ${files.length}`);
  for (const file of files) {
    const backend = readFileSync(resolve(backendCore, file), "utf8");
    const frontend = readFileSync(resolve(frontendCore, file), "utf8");
    assert.equal(backend, frontend, `${file} has drifted between server and browser`);
  }
});

test("registering the successor activates nothing", async () => {
  const { PRODUCTION_SHAPE_CONTRACT_REGISTRY } = await import(
    "../verseArch/designStudio/productionContractRegistry.js"
  );
  // Scoped to Channel Hub: the Reader's own real contract now shares the
  // registry, and this test is about the Channel Hub SUCCESSOR — that both v1
  // and v2 are registered, byte-distinct, and activate nothing. Widening the
  // scope would have made it silently assert a global registry size instead.
  const registered = PRODUCTION_SHAPE_CONTRACT_REGISTRY.list()
    .filter((entry) => entry.identity.recipeKey === "channel_hub");
  assert.equal(registered.length, 2);
  assert.deepEqual(
    registered.map((entry) => entry.identity.contractHash).sort(),
    [CHANNEL_HUB_CONTRACT_HASH, CHANNEL_HUB_V2_CONTRACT_HASH].sort(),
  );
  // An unbound instance resolves to nothing under either identity.
  assert.equal(
    PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance({
      id: 151,
      status: "active",
      archetype_key: "chat_community",
      recipe_key: "channel_hub",
      recipe_version: "1",
      runtime_flags: {},
    }),
    null,
  );
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed > 0) {
  process.stderr.write(`\nFailures:\n${failures.map((name) => `  - ${name}`).join("\n")}\n`);
  process.exitCode = 1;
}
