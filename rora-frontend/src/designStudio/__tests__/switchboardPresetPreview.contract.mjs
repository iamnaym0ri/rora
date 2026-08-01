#!/usr/bin/env node
// DS-RP — switchboard preset preview safety, determinism, and loader isolation.

import assert from "node:assert/strict";

import {
  createRegistryCatalogProjection,
} from "../../../../shared/designStudio/registryCatalog.mjs";
import {
  createSafePreviewEnvelope,
  parseSafePreviewEnvelope,
} from "../../../../shared/designStudio/previewEnvelope.mjs";
import {
  makePreviewFixture,
} from "../../../../shared/designStudio/previewFixtureFactory.mjs";
import {
  createPreviewViewModel,
} from "../../../../shared/designStudio/previewViewModel.mjs";
import {
  expandNamedPreset,
} from "../../../../shared/designStudio/presetExpansion.mjs";
import {
  SWITCHBOARD_PRESETS,
  resolveSwitchboardPresentation,
} from "../../../../shared/designStudio/recipes/switchboard/switchboardPresetCatalog.mjs";
import {
  projectSwitchboardTokens,
  tokensToCssText,
} from "../../../../shared/designStudio/recipes/switchboard/switchboardTokenProjection.mjs";
import {
  createEmptyPresentationOverrides,
  parseLocalPresentationDraft,
} from "../../../../backend-logic/verseArch/configCore/presentationOverridesSchema.js";
import {
  resolvePresentation,
} from "../../../../backend-logic/verseArch/configCore/presentationResolver.js";
import {
  shapeContractBinding,
} from "../../../../backend-logic/verseArch/shapeContracts/compatibility.js";
import {
  isNamedPresetEligible,
} from "../../../../backend-logic/verseArch/shapeContracts/namedPresetSchema.js";
import {
  makeSyntheticSwitchboardContract,
} from "../../../../backend-logic/tests/fixtures/designStudioSwitchboardContract.mjs";
import {
  createDesignPreviewRegistry,
} from "../registries/previewRegistry.js";
import {
  createStaticPreviewLoaderMap,
} from "../registries/staticPreviewLoaders.js";

let passed = 0;
let failed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

const contract = makeSyntheticSwitchboardContract();
const projection = createRegistryCatalogProjection();
const registry = createDesignPreviewRegistry({
  catalogProjection: projection,
  loaderMap: createStaticPreviewLoaderMap({ includeTestProbes: true }),
  eligibility: "test",
});
const COMPOSITION = "synthetic.switchboard.compositionPreview.v1";
const definition = registry.get(COMPOSITION);
const MIDNIGHT = "switchboard.preset.midnight.v1";

function presetDraft(presetKey) {
  const expansion = expandNamedPreset({
    contract,
    presetKey,
    target: { scopeKind: "verse", authorityValidated: true },
    parseLocalDraft: parseLocalPresentationDraft,
    eligibility: "test",
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(expansion.ok, true);
  return parseLocalPresentationDraft({
    schemaVersion: 1,
    operations: expansion.operations.map((operation) => ({ ...operation })),
  }, contract);
}

function buildEnvelope({
  presetKey = MIDNIGHT,
  surfaceKey = "floor",
  stateKey = "default",
  frameKey = "desktop_1440",
} = {}) {
  const localDraft = presetDraft(presetKey);
  const resolved = resolvePresentation({
    contract,
    overrideDocument: createEmptyPresentationOverrides(contract),
    targetContext: {
      authorityValidated: true,
      recipeKey: contract.identity.recipeKey,
      surfaceKey,
      entity: null,
      groups: [],
      invalidTargets: [],
    },
    localDraft,
  });
  const fixture = makePreviewFixture({
    fixtureKey: definition.fixtureKey,
    seed: "dsrp-preset-seed",
    stateKey,
    frameKey,
    targetKind: "surface",
    previewDefinition: definition,
  });
  return createSafePreviewEnvelope({
    binding: shapeContractBinding(contract),
    surfaceKey,
    target: { kind: "surface", identity: "synthetic-surface-floor", synthetic: true },
    resolvedPresentation: resolved,
    localDraft,
    propertySourceDiagnostics: resolved.diagnostics,
    fixture,
    frameKey,
    stateKey,
    previewDefinition: definition,
    registryVersion: "1",
  });
}

process.stdout.write("Design Studio DS-RP — switchboard preset previews\n");

await test("every switchboard surface has a compatible registered preview", async () => {
  for (const surface of contract.presentation.surfaces) {
    const entry = registry.get(surface.previewKey);
    assert.equal(entry.testOnly, true);
    assert.equal(
      registry.supports(surface.previewKey, {
        recipeKey: contract.identity.recipeKey,
        surfaceKey: surface.surfaceKey,
        contract,
      }),
      true,
      surface.surfaceKey,
    );
  }
  assert.equal(
    registry.supports(COMPOSITION, {
      recipeKey: contract.identity.recipeKey,
      surfaceKey: "floor",
      contract,
    }),
    true,
  );
});

await test("preset previews are excluded from production eligibility", () => {
  const production = createDesignPreviewRegistry({
    catalogProjection: projection,
    eligibility: "production",
  });
  // DS-R5 registered the real Channel Hub previews, so production eligibility
  // is no longer empty. The DS-RP proof family stays excluded, which is the
  // assertion this test actually exists for.
  assert.ok(production.list().every((entry) => entry.testOnly !== true));
  assert.ok(production.list().every((entry) => !entry.key.startsWith("synthetic.")));
  assert.throws(
    () => production.get(COMPOSITION),
    (error) => error?.code === "unknown_preview_key",
  );
});

await test("the shared fixture is byte-deterministic and identical for every preset", () => {
  const first = makePreviewFixture({
    fixtureKey: definition.fixtureKey,
    seed: "dsrp-preset-seed",
    stateKey: "default",
    frameKey: "desktop_1440",
    targetKind: "surface",
    previewDefinition: definition,
  });
  const second = makePreviewFixture({
    fixtureKey: definition.fixtureKey,
    seed: "dsrp-preset-seed",
    stateKey: "default",
    frameKey: "desktop_1440",
    targetKind: "surface",
    previewDefinition: definition,
  });
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  // Content is preset-independent: comparisons show styling, not content drift.
  assert.equal(first.content.rooms.length, 2);
  assert.equal(first.content.messages.length, 3);
  assert.equal(Object.isFrozen(first), true);
});

await test("fixture content carries no real identity, private field, URL, or transport", () => {
  const fixture = makePreviewFixture({
    fixtureKey: definition.fixtureKey,
    seed: "dsrp-preset-seed",
    stateKey: "people",
    frameKey: "phone_390",
    targetKind: "surface",
    previewDefinition: definition,
  });
  const serialized = JSON.stringify(fixture);
  assert.doesNotMatch(serialized, /(?:https?:|data:|@[a-z]+\.[a-z]{2,}|token|session|cookie|supabase|axios)/i);
  for (const value of Object.values(fixture.syntheticIdentity)) {
    assert.match(value, /^synthetic-/);
  }
  assert.equal(fixture.fixtureOnly, true);
});

await test("the safe envelope accepts a preset draft and stays strict", () => {
  const envelope = buildEnvelope();
  assert.equal(envelope.provenance.fixtureOnly, true);
  assert.equal(envelope.localDraft.operations.length, 29);
  assert.deepEqual(envelope.resolvedPresentation.properties.floorSurface.value, {
    mode: "solid",
    color: "#0B0B10",
  });
  assert.equal(envelope.resolvedPresentation.properties.floorSurface.source, "draft");
  const reparsed = parseSafePreviewEnvelope(
    JSON.parse(JSON.stringify(envelope)),
    definition,
  );
  assert.equal(JSON.stringify(reparsed), JSON.stringify(envelope));
});

await test("an envelope carrying a private or live field is rejected", () => {
  const envelope = JSON.parse(JSON.stringify(buildEnvelope()));
  envelope.fixture.content.actorId = "member-1042";
  assert.throws(
    () => parseSafePreviewEnvelope(envelope, definition),
    (error) => error?.code === "fixture_privacy_violation",
  );
  const withUrl = JSON.parse(JSON.stringify(buildEnvelope()));
  withUrl.fixture.content.domain.name = "https://example.com/live";
  assert.throws(
    () => parseSafePreviewEnvelope(withUrl, definition),
    (error) => error?.code === "fixture_privacy_violation",
  );
});

await test("an unsupported frame or state fails closed", () => {
  assert.throws(
    () => makePreviewFixture({
      fixtureKey: definition.fixtureKey,
      seed: "dsrp-preset-seed",
      stateKey: "default",
      frameKey: "desktop",
      targetKind: "surface",
      previewDefinition: definition,
    }),
    (error) => error?.code === "invalid_fixture",
  );
  assert.throws(
    () => makePreviewFixture({
      fixtureKey: definition.fixtureKey,
      seed: "dsrp-preset-seed",
      stateKey: "nonexistent",
      frameKey: "phone_320",
      targetKind: "surface",
      previewDefinition: definition,
    }),
    (error) => error?.code === "invalid_fixture",
  );
});

await test("every required DS-RP frame and state is registered", () => {
  assert.deepEqual([...definition.supportedFrames].sort(), [
    "desktop_1280",
    "desktop_1440",
    "phone_320",
    "phone_390",
    "tablet_1024",
    "tablet_768",
    "zoom_200",
  ]);
  for (const state of [
    "default", "selected", "unread", "dense", "private", "postingDisabled",
    "loading", "empty", "stale", "offline", "error", "denied",
    "people", "material", "reference", "focus",
  ]) {
    assert.ok(definition.supportedStates.includes(state), state);
  }
});

await test("the preview view model stays bounded and mutation-free", () => {
  const envelope = buildEnvelope();
  const viewModel = createPreviewViewModel({
    previewDefinition: definition,
    envelope,
    registryVersion: "1",
  });
  assert.equal(Object.isFrozen(viewModel), true);
  for (const value of Object.values(viewModel)) {
    assert.notEqual(typeof value, "function");
  }
  assert.doesNotMatch(JSON.stringify(viewModel), /(?:https?:|actorId|session|token)/i);
});

await test("only the requested preview module loads, through a literal mapping", async () => {
  const loaded = await registry.load(COMPOSITION);
  assert.equal(loaded.loaderKey, "loader.synthetic.switchboard.compositionPreview.v1");
  assert.equal(loaded.probeMarker, "DS_R2_PREVIEW_PROBE__switchboard_composition");
  const floor = await registry.load("synthetic.switchboard.preview.floor.v1");
  assert.equal(floor.probeMarker, "DS_R2_PREVIEW_PROBE__switchboard_floor");
  await assert.rejects(
    async () => registry.load("synthetic.switchboard.preview.nope.v1"),
    (error) => error?.code === "unknown_preview_key",
  );
});

await test("registry construction loads nothing and production maps stay empty", () => {
  const productionLoaders = createStaticPreviewLoaderMap();
  assert.deepEqual(productionLoaders.listKeys(), []);
  assert.equal(productionLoaders.get("loader.synthetic.switchboard.compositionPreview.v1"), null);
  const lazy = createDesignPreviewRegistry({
    catalogProjection: projection,
    loaderMap: { get: () => { throw new Error("loader must not run at construction"); } },
    eligibility: "test",
  });
  assert.equal(typeof lazy.load, "function");
});

await test("the CSS token projection emits only bounded declarative custom properties", () => {
  for (const preset of SWITCHBOARD_PRESETS) {
    const tokens = projectSwitchboardTokens(resolveSwitchboardPresentation(preset));
    const css = tokensToCssText(tokens);
    assert.doesNotMatch(css, /(?:https?:|url\(|@import|expression\(|javascript:|<|>)/i);
    assert.ok(css.startsWith("--"));
    for (const key of Object.keys(tokens)) assert.match(key, /^--(?:sbw|dsrp)-[a-z0-9-]+$/);
  }
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
