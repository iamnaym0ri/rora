#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs";

import { sealShapeContract } from "../verseArch/shapeContracts/shapeContractSchema.js";
import { PRODUCTION_SHAPE_CONTRACT_REGISTRY } from "../verseArch/designStudio/productionContractRegistry.js";
import { testingDesignStudioBindingDescriptor } from "../verseArch/designStudio/designStudioBindingLifecycle.js";
import { createProductionRegistryCatalogProjection } from "../verseArch/designStudio/core/registryCatalog.mjs";
import {
  SHOWCASE_AUTHORITIES,
  SHOWCASE_CONTRACT_HASH,
  SHOWCASE_SURFACE_ORDER,
  rawShowcaseContract,
  showcaseContractInput,
} from "../verseArch/designStudio/core/recipes/showcase/showcaseShapeContract.mjs";
import {
  SHOWCASE_CANONICAL_BASE,
  SHOWCASE_PRESETS,
  SHOWCASE_THEME_COORDINATES,
} from "../verseArch/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs";
import {
  projectShowcaseTokens,
  showcaseContrastRatio,
} from "../verseArch/designStudio/core/recipes/showcase/showcaseTokenProjection.mjs";
import {
  showcasePresentationStyle,
} from "../../rora-frontend/src/blocks/features/showcase/showcasePresentationTokens.js";
import {
  CHANNEL_HUB_AUTHORITIES,
  CHANNEL_HUB_CONTRACT_HASH,
  rawChannelHubContract,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubShapeContract.mjs";
import {
  READER_AUTHORITIES,
  READER_CONTRACT_HASH,
  rawReaderContract,
} from "../verseArch/designStudio/core/recipes/reader/readerShapeContract.mjs";

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

function presetPresentation(preset) {
  const output = structuredClone(SHOWCASE_CANONICAL_BASE);
  for (const entry of preset.entries) output[entry.surfaceKey][entry.propertyKey] = entry.value;
  return output;
}

test("seals to the recorded exact Showcase digest", () => {
  const sealed = sealShapeContract(rawShowcaseContract(), SHOWCASE_AUTHORITIES);
  assert.equal(sealed.identity.contractHash, SHOWCASE_CONTRACT_HASH);
  assert.deepEqual(sealed.identity, showcaseContractInput().identity);
});

test("declares the exact active production recipe identity", () => {
  const contract = PRODUCTION_SHAPE_CONTRACT_REGISTRY.getExact(showcaseContractInput().identity);
  assert.ok(contract);
  assert.equal(contract.identity.archetypeKey, "gallery_showcase");
  assert.equal(contract.identity.recipeKey, "showcase_wall");
  assert.equal(contract.identity.recipeVersion, "1");
  assert.equal(contract.identity.contractSchemaVersion, "1.3.0");
  assert.equal(contract.identity.presentationCapabilityVersion, "1.1.0");
  assert.equal(contract.metadata.testOnly, false);
  assert.equal(contract.metadata.freezeState.canonicalEligible, true);
});

test("registration stamps nothing and resolves only an active exact binding", () => {
  const base = {
    archetype_key: "gallery_showcase", recipe_key: "showcase_wall", recipe_version: "1",
  };
  assert.equal(PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance({ ...base, status: "active", runtime_flags: {} }), null);
  const contract = PRODUCTION_SHAPE_CONTRACT_REGISTRY.getExact(showcaseContractInput().identity);
  const runtime_flags = { designStudio: testingDesignStudioBindingDescriptor(contract) };
  assert.equal(PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance({ ...base, status: "inactive", runtime_flags }), null);
  assert.equal(PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance({ ...base, status: "active", runtime_flags })?.identity.contractHash, SHOWCASE_CONTRACT_HASH);
  assert.equal(PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance({ ...base, status: "active", recipe_version: "2", runtime_flags }), null);
  const bindingSource = fs.readFileSync(new URL("../verseArch/designStudio/designStudioBindingService.js", import.meta.url), "utf8");
  assert.ok(bindingSource.includes("verse.is_predefined === true"));
});

test("contains exactly thirteen Verse-only coordinates and no optional additions", () => {
  assert.equal(SHOWCASE_THEME_COORDINATES.length, 13);
  assert.deepEqual(SHOWCASE_THEME_COORDINATES, [
    "featuring_heading.featuringTitleColor",
    "featuring_heading.featuringTitleFontFamily",
    "home_rail.railBackground",
    "home_rail.railTitleFontFamily",
    "rail_sections.sectionBackground",
    "rail_sections.sectionTitleColor",
    "rail_sections.sectionTitleFontFamily",
    "showcase_shell.interfaceFontFamily",
    "verse_identity.verseTitleColor",
    "verse_identity.verseTitleFontFamily",
    "wall_canvas.wallBackground",
    "works_heading.worksTitleColor",
    "works_heading.worksTitleFontFamily",
  ]);
  const contract = sealShapeContract(rawShowcaseContract(), SHOWCASE_AUTHORITIES);
  const properties = contract.presentation.surfaces.flatMap((surface) =>
    surface.properties.map((property) => ({ surfaceKey: surface.surfaceKey, ...property })));
  assert.equal(properties.length, 13);
  for (const property of properties) {
    assert.deepEqual(property.allowedScopes, [{ kind: "verse" }]);
    assert.ok(["color.solid.v1", "typography.family.v1"].includes(property.controlKey));
  }
  assert.equal(properties.some((property) => ["workTitleFontFamily", "storyFontFamily", "accentColor"].includes(property.propertyKey)), false);
});

test("orders seven mutable and eight honest protected surfaces", () => {
  assert.equal(SHOWCASE_SURFACE_ORDER.length, 15);
  const contract = sealShapeContract(rawShowcaseContract(), SHOWCASE_AUTHORITIES);
  assert.deepEqual(contract.presentation.surfaceOrder, SHOWCASE_SURFACE_ORDER);
  const mutable = contract.presentation.surfaces.filter((surface) => surface.properties.length > 0);
  const protectedOnly = contract.presentation.surfaces.filter((surface) => surface.properties.length === 0);
  assert.equal(mutable.length, 7);
  assert.equal(protectedOnly.length, 8);
  assert.deepEqual(protectedOnly.map((surface) => surface.surfaceKey).sort(), [...SHOWCASE_SURFACE_ORDER.slice(7)].sort());
});

test("has exactly eight complete, pairwise-distinct presets", () => {
  assert.equal(SHOWCASE_PRESETS.length, 8);
  assert.equal(new Set(SHOWCASE_PRESETS.map((preset) => preset.presetKey)).size, 8);
  for (const preset of SHOWCASE_PRESETS) {
    assert.equal(preset.entries.length, 13);
    assert.equal(preset.inheritance.inherited.length, 0);
    assert.equal(preset.inheritance.excluded.length, 0);
    const projection = presetPresentation(preset);
    assert.ok(showcaseContrastRatio(projection.rail_sections.sectionTitleColor, projection.rail_sections.sectionBackground) >= 4.5);
    for (const surfaceKey of ["verse_identity", "works_heading", "featuring_heading"]) {
      const colorKey = surfaceKey === "verse_identity" ? "verseTitleColor"
        : surfaceKey === "works_heading" ? "worksTitleColor" : "featuringTitleColor";
      assert.ok(showcaseContrastRatio(projection[surfaceKey][colorKey], projection.wall_canvas.wallBackground) >= 4.5);
    }
    assert.ok(Object.keys(projectShowcaseTokens(projection, SHOWCASE_CANONICAL_BASE)).length >= 13);
  }
  for (let left = 0; left < SHOWCASE_PRESETS.length; left += 1) {
    for (let right = left + 1; right < SHOWCASE_PRESETS.length; right += 1) {
      const a = new Map(SHOWCASE_PRESETS[left].entries.map((entry) => [`${entry.surfaceKey}.${entry.propertyKey}`, entry.value]));
      const b = new Map(SHOWCASE_PRESETS[right].entries.map((entry) => [`${entry.surfaceKey}.${entry.propertyKey}`, entry.value]));
      const differences = SHOWCASE_THEME_COORDINATES.filter((coordinate) => JSON.stringify(a.get(coordinate)) !== JSON.stringify(b.get(coordinate)));
      assert.ok(differences.length >= 5, `${SHOWCASE_PRESETS[left].presetKey} / ${SHOWCASE_PRESETS[right].presetKey}`);
    }
  }
});

test("bound-clean emits all thirteen owner tokens without derived normalization", () => {
  const tokens = projectShowcaseTokens(SHOWCASE_CANONICAL_BASE, SHOWCASE_CANONICAL_BASE);
  assert.equal(Object.keys(tokens).length, 13);
  assert.equal(tokens["--swz-wall-bg"], "#0D0D10");
  assert.equal(tokens["--swz-interface-font"].includes("Inter"), true);
  assert.equal(Object.keys(tokens).some((key) => key.includes("compact")), false);
  assert.equal(showcasePresentationStyle(null), null);
  assert.equal(Object.keys(showcasePresentationStyle(SHOWCASE_CANONICAL_BASE)).length, 13);
});

test("malformed and unreadable projections fail atomically", () => {
  assert.throws(() => projectShowcaseTokens({ wall_canvas: { wallBackground: "url(evil)" } }, SHOWCASE_CANONICAL_BASE));
  const collision = structuredClone(SHOWCASE_CANONICAL_BASE);
  collision.verse_identity.verseTitleColor = collision.wall_canvas.wallBackground;
  assert.throws(() => projectShowcaseTokens(collision, SHOWCASE_CANONICAL_BASE), /blends into the wall/);
  assert.equal(showcasePresentationStyle(collision), null);
  assert.equal(projectShowcaseTokens(SHOWCASE_CANONICAL_BASE, SHOWCASE_CANONICAL_BASE)["background"], undefined);
});

test("production preview and renderer catalogs are exact and static", () => {
  const catalog = createProductionRegistryCatalogProjection();
  const previews = catalog.previewDefinitions.filter((entry) => entry.recipeCompatibility.includes("showcase_wall"));
  const renderers = catalog.rendererDefinitions.filter((entry) => entry.recipeCompatibility.includes("showcase_wall"));
  assert.equal(previews.length, 16);
  assert.equal(renderers.length, 16);
  assert.equal(previews.filter((entry) => entry.key === "showcase.compositionPreview.v1").length, 1);
  for (const preview of previews) {
    assert.equal(preview.testOnly, false);
    assert.equal(preview.status, "active");
    assert.equal(preview.transportContract.network, "forbidden");
    assert.equal(preview.privacyContract.syntheticIdentitiesOnly, true);
  }
  const loaderSource = fs.readFileSync(new URL("../../rora-frontend/src/designStudio/registries/studioPreviewLoaders.js", import.meta.url), "utf8");
  for (const preview of previews) assert.ok(loaderSource.includes(`\"${preview.loaderKey}\"`), preview.loaderKey);
  assert.equal(/import\([^"']/.test(loaderSource), false);
});

test("backend/browser recipe authorities remain byte-identical", () => {
  for (const name of ["showcaseShapeContract.mjs", "showcasePresetCatalog.mjs", "showcaseTokenProjection.mjs"]) {
    const backend = fs.readFileSync(new URL(`../verseArch/designStudio/core/recipes/showcase/${name}`, import.meta.url), "utf8");
    const frontend = fs.readFileSync(new URL(`../../rora-frontend/src/designStudio/core/recipes/showcase/${name}`, import.meta.url), "utf8");
    assert.equal(frontend, backend, name);
  }
});

test("Channel Hub and Reader predecessor digests did not drift", () => {
  assert.equal(sealShapeContract(rawChannelHubContract(), CHANNEL_HUB_AUTHORITIES).identity.contractHash, CHANNEL_HUB_CONTRACT_HASH);
  assert.equal(sealShapeContract(rawReaderContract(), READER_AUTHORITIES).identity.contractHash, READER_CONTRACT_HASH);
});

let failed = 0;
process.stdout.write("Showcase Design Studio contract\n");
for (const { name, fn } of tests) {
  try {
    await fn();
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    process.stderr.write(`  ✗ ${name}\n    ${error?.stack || error}\n`);
  }
}
process.stdout.write(`\n${tests.length - failed}/${tests.length} passed\n`);
if (failed) process.exitCode = 1;
