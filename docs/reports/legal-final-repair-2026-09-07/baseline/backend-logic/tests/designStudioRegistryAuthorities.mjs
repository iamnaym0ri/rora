#!/usr/bin/env node

import assert from "node:assert/strict";

import {
  DESIGN_STUDIO_REGISTRY_CATALOG,
  assertRegistryCatalogParity,
  canonicalRegistryJson,
  createDesignStudioRegistryCatalog,
  createRegistryCatalogProjection,
} from "../verseArch/designStudio/core/registryCatalog.mjs";
import {
  createDesignStudioRegistryAuthorities,
} from "../verseArch/shapeContracts/registryAuthorities.js";
import {
  sealShapeContract,
} from "../verseArch/shapeContracts/shapeContractSchema.js";
import {
  rawSyntheticChannelContract,
} from "./fixtures/designStudioShapeContracts.mjs";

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

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

process.stdout.write("Design Studio DS-R2 — catalog and backend authorities\n");

test("one catalog is versioned, deterministically ordered, declarative, and frozen", () => {
  const catalog = DESIGN_STUDIO_REGISTRY_CATALOG;
  assert.equal(catalog.catalogSchemaVersion, "1.0.0");
  assert.equal(catalog.controlRegistryVersion, "1");
  assert.equal(catalog.previewRegistryVersion, "1");
  assert.equal(Object.isFrozen(catalog), true);
  assert.deepEqual(
    catalog.controlDefinitions.map((entry) => entry.key),
    [...catalog.controlDefinitions.map((entry) => entry.key)].sort(),
  );
  assert.deepEqual(
    catalog.previewDefinitions.map((entry) => entry.key),
    [...catalog.previewDefinitions.map((entry) => entry.key)].sort(),
  );
  assert.doesNotMatch(canonicalRegistryJson(catalog), /function|import\s*\(|\.jsx|https?:/i);
});

test("projections have canonical parity with the one authority", () => {
  const projection = createRegistryCatalogProjection();
  assert.notEqual(projection, DESIGN_STUDIO_REGISTRY_CATALOG);
  assert.equal(assertRegistryCatalogParity(projection, DESIGN_STUDIO_REGISTRY_CATALOG), true);
  assert.equal(
    canonicalRegistryJson(projection),
    canonicalRegistryJson(DESIGN_STUDIO_REGISTRY_CATALOG),
  );
});

test("duplicate control and preview keys fail catalog validation", () => {
  for (const field of ["controlDefinitions", "previewDefinitions"]) {
    const duplicate = clone(DESIGN_STUDIO_REGISTRY_CATALOG);
    duplicate[field].push(clone(duplicate[field][0]));
    assert.throws(
      () => createDesignStudioRegistryCatalog(duplicate),
      (error) => error?.code === "catalog_parity_mismatch",
    );
  }
});

test("invalid key, registry version, and executable metadata fail closed", () => {
  const badKey = clone(DESIGN_STUDIO_REGISTRY_CATALOG);
  badKey.controlDefinitions[0].key = "../arbitrary.jsx";
  assert.throws(
    () => createDesignStudioRegistryCatalog(badKey),
    (error) => error?.code === "catalog_parity_mismatch",
  );

  const badVersion = clone(DESIGN_STUDIO_REGISTRY_CATALOG);
  badVersion.controlRegistryVersion = "2";
  assert.throws(
    () => createDesignStudioRegistryCatalog(badVersion),
    (error) => error?.code === "unknown_registry_version",
  );

  const executable = clone(DESIGN_STUDIO_REGISTRY_CATALOG);
  executable.controlDefinitions[0].callback = () => true;
  assert.throws(
    () => createDesignStudioRegistryCatalog(executable),
    (error) => error?.code === "catalog_parity_mismatch",
  );
});

test("control authority honors exact DS-R1 value kind and units", () => {
  const { controlKeyAuthority } = createDesignStudioRegistryAuthorities({ eligibility: "test" });
  const cases = [
    ["enum.segmented.v1", { kind: "enum" }],
    ["enum.select.v1", { kind: "enum" }],
    ["color.solid.v1", { kind: "color" }],
    ["color.palette.v1", { kind: "color" }],
    ["typography.family.v1", { kind: "fontFamily" }],
    ["typography.weight.v1", { kind: "fontWeight" }],
    ["number.range.v1", { kind: "number", unit: "percent" }],
    ["length.range.v1", { kind: "length", unit: "rem" }],
    ["radius.range.v1", { kind: "length", unit: "px" }],
    ["spacing.range.v1", { kind: "length", unit: "rem" }],
    ["shadow.preset.v1", { kind: "shadow" }],
    ["resource.image.v1", { kind: "resourceImage" }],
    ["inherit.reset.v1", { kind: "boolean" }],
  ];
  for (const [key, schema] of cases) {
    assert.equal(controlKeyAuthority.has(key, schema), true, key);
    assert.equal(controlKeyAuthority.has(key, { kind: "boolean" }), key === "inherit.reset.v1");
  }
  assert.equal(controlKeyAuthority.has("length.range.v1", { kind: "length", unit: "vh" }), false);
  assert.equal(controlKeyAuthority.has("unknown.control.v1", { kind: "enum" }), false);
});

test("preview authority binds exact synthetic recipe and surface", () => {
  const { previewKeyAuthority } = createDesignStudioRegistryAuthorities({ eligibility: "test" });
  assert.equal(
    previewKeyAuthority.has(
      "synthetic.channel.nodePreview.v1",
      "synthetic_channel_recipe",
      "channel_node",
    ),
    true,
  );
  assert.equal(
    previewKeyAuthority.has(
      "synthetic.channel.nodePreview.v1",
      "synthetic_minimal_recipe",
      "channel_node",
    ),
    false,
  );
  assert.equal(
    previewKeyAuthority.has(
      "synthetic.channel.nodePreview.v1",
      "synthetic_channel_recipe",
      "profile_card",
    ),
    false,
  );
  assert.equal(previewKeyAuthority.has("unknown.preview.v1", "x", "y"), false);
});

test("renderer and safe profile payload adapters remain synthetic and exact", () => {
  const authorities = createDesignStudioRegistryAuthorities({ eligibility: "test" });
  assert.equal(
    authorities.rendererKeyAuthority.has(
      "synthetic.channel.profileRenderer.v1",
      "synthetic_channel_recipe",
    ),
    true,
  );
  assert.equal(
    authorities.rendererKeyAuthority.has(
      "synthetic.channel.profileRenderer.v1",
      "synthetic_minimal_recipe",
    ),
    false,
  );
  assert.equal(
    authorities.profilePayloadAuthority.supports(
      "synthetic.safeProfilePayload",
      "1.0.0",
      {
        viewers: ["public", "self"],
        required: ["display_name", "avatar"],
        optional: ["bio"],
      },
    ),
    true,
  );
  assert.equal(
    authorities.profilePayloadAuthority.supports(
      "synthetic.safeProfilePayload",
      "1.0.0",
      { viewers: ["public"], required: ["private_note"], optional: [] },
    ),
    false,
  );
});

test("DS-R1 Shape Contract seals with DS-R2 authorities and no ad hoc key lists", () => {
  const authorities = createDesignStudioRegistryAuthorities({ eligibility: "test" });
  const contract = sealShapeContract(rawSyntheticChannelContract(), authorities);
  assert.equal(contract.identity.recipeKey, "synthetic_channel_recipe");
  assert.equal(authorities.contractRegistryAuthority.supports(contract), true);
  assert.equal(
    contract.presentation.surfaces
      .find((surface) => surface.surfaceKey === "channel_node")
      .properties
      .find((property) => property.propertyKey === "backgroundImage")
      .controlKey,
    "resource.image.v1",
  );
  assert.equal(
    authorities.contractRegistryAuthority.supports({
      ...contract,
      compatibility: { ...contract.compatibility, previewRegistryVersion: "2" },
    }),
    false,
  );
});

test("production eligibility excludes all synthetic previews and renderers", () => {
  const authorities = createDesignStudioRegistryAuthorities({ eligibility: "production" });
  assert.equal(
    authorities.previewKeyAuthority.has(
      "synthetic.channel.nodePreview.v1",
      "synthetic_channel_recipe",
      "channel_node",
    ),
    false,
  );
  assert.equal(
    authorities.rendererKeyAuthority.has(
      "synthetic.channel.nodeRenderer.v1",
      "synthetic_channel_recipe",
    ),
    false,
  );
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
