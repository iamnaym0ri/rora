#!/usr/bin/env node

import assert from "node:assert/strict";

import {
  canonicalRegistryJson,
  createRegistryCatalogProjection,
} from "../core/registryCatalog.mjs";
import {
  createSafePreviewEnvelope,
  parseSafePreviewEnvelope,
} from "../core/previewEnvelope.mjs";
import {
  makePreviewFixture,
} from "../core/previewFixtureFactory.mjs";
import {
  createPreviewViewModel,
} from "../core/previewViewModel.mjs";
import {
  declaredPreviewFrames,
  declaredPreviewStates,
} from "../core/previewNavigation.mjs";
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
  makeSyntheticChannelContract,
} from "../../../../backend-logic/tests/fixtures/designStudioShapeContracts.mjs";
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

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

const contract = makeSyntheticChannelContract();
const projection = createRegistryCatalogProjection();
const loaders = createStaticPreviewLoaderMap({ includeTestProbes: true });
const registry = createDesignPreviewRegistry({
  catalogProjection: projection,
  loaderMap: loaders,
  eligibility: "test",
});
const definition = registry.get("synthetic.channel.nodePreview.v1");
const localDraft = parseLocalPresentationDraft({ schemaVersion: 1, operations: [] }, contract);
const resolved = resolvePresentation({
  contract,
  overrideDocument: createEmptyPresentationOverrides(contract),
  targetContext: {
    authorityValidated: true,
    recipeKey: contract.identity.recipeKey,
    surfaceKey: "channel_node",
    entity: {
      kind: "channel",
      id: "synthetic-channel-preview",
      active: true,
    },
    groups: [{
      kind: "room",
      id: "synthetic-room-preview",
      active: true,
    }],
    invalidTargets: [],
  },
  localDraft,
});
const fixture = makePreviewFixture({
  fixtureKey: definition.fixtureKey,
  seed: "preview-seed",
  stateKey: "default",
  frameKey: "desktop",
  targetKind: "entity",
  previewDefinition: definition,
});
const envelope = createSafePreviewEnvelope({
  binding: shapeContractBinding(contract),
  surfaceKey: "channel_node",
  target: {
    kind: "entity",
    identity: "synthetic-channel-preview",
    synthetic: true,
  },
  resolvedPresentation: resolved,
  localDraft,
  propertySourceDiagnostics: resolved.diagnostics,
  fixture,
  frameKey: "desktop",
  stateKey: "default",
  previewDefinition: definition,
  registryVersion: "1",
});

process.stdout.write("Design Studio DS-R2 — preview registry and safety\n");

await test("preview factory is exact, frozen, and production excludes test entries", () => {
  assert.equal(Object.isFrozen(registry), true);
  assert.equal(
    registry.supports(definition.key, {
      recipeKey: contract.identity.recipeKey,
      surfaceKey: "channel_node",
      contract,
    }),
    true,
  );
  assert.equal(
    registry.supports(definition.key, {
      recipeKey: "synthetic_minimal_recipe",
      surfaceKey: "channel_node",
      contract,
    }),
    false,
  );
  const production = createDesignPreviewRegistry({
    catalogProjection: projection,
    eligibility: "production",
  });
  // DS-R5 registered the first REAL recipe previews, so production eligibility
  // is no longer empty. The invariant that matters is unchanged and asserted
  // directly: every synthetic / test-only definition is still excluded.
  assert.ok(production.list().every((entry) => entry.testOnly !== true));
  assert.ok(production.list().every((entry) => entry.status !== "testOnly"));
  assert.ok(production.list().length < projection.previewDefinitions.length);
  assert.throws(
    () => production.get(definition.key),
    (error) => error?.code === "unknown_preview_key",
  );
});

await test("preview navigation exposes every declared frame and state in canonical order", () => {
  const production = createDesignPreviewRegistry({
    catalogProjection: projection,
    eligibility: "production",
  });
  for (const entry of [...registry.list(), ...production.list()]) {
    const frames = declaredPreviewFrames(entry);
    const states = declaredPreviewStates(entry);
    assert.deepEqual(frames, entry.supportedFrames, `${entry.key} frame parity`);
    assert.deepEqual(states, entry.supportedStates, `${entry.key} state parity`);
    assert.equal(Object.isFrozen(frames), true);
    assert.equal(Object.isFrozen(states), true);
  }
});

await test("fixture factory is byte-deterministic, bounded, and synthetic-only", () => {
  const again = makePreviewFixture({
    fixtureKey: definition.fixtureKey,
    seed: "preview-seed",
    stateKey: "default",
    frameKey: "desktop",
    targetKind: "entity",
    previewDefinition: definition,
  });
  assert.equal(canonicalRegistryJson(fixture), canonicalRegistryJson(again));
  assert.equal(fixture.fixtureOnly, true);
  assert.match(fixture.syntheticIdentity.verseKey, /^synthetic-/);
  assert.doesNotMatch(JSON.stringify(fixture), /https?:|@|token|session|signed/i);
});

await test("safe envelope preserves exact binding, draft, source diagnostics, frame, and state", () => {
  assert.equal(envelope.binding.contractHash, contract.identity.contractHash);
  assert.equal(envelope.resolvedPresentation.properties.background.source, "recipe");
  assert.deepEqual(envelope.localDraft.operations, []);
  assert.equal(envelope.frameKey, "desktop");
  assert.equal(envelope.stateKey, "default");
  assert.equal(envelope.provenance.fixtureOnly, true);
  assert.equal(Object.isFrozen(envelope), true);
});

await test("preview view model is fixture-only and exposes no mutation or transport authority", () => {
  const viewModel = createPreviewViewModel({ previewDefinition: definition, envelope });
  assert.equal(viewModel.fixtureOnly, true);
  assert.equal(viewModel.supported, true);
  assert.equal(viewModel.mutationAuthority, null);
  assert.equal(viewModel.transportAuthority, null);
  assert.equal(Object.isFrozen(viewModel), true);
});

await test("recipe, surface, frame, state, target, and binding mismatches fail closed", () => {
  const mutations = [
    (value) => { value.binding.recipeKey = "synthetic_minimal_recipe"; },
    (value) => { value.surfaceKey = "profile_card"; },
    (value) => { value.frameKey = "watch"; },
    (value) => { value.stateKey = "private"; },
    (value) => { value.target.identity = "real-channel-22"; },
    (value) => { value.binding.contractHash = `sha256:${"0".repeat(64)}`; },
  ];
  for (const mutate of mutations) {
    const bad = clone(envelope);
    mutate(bad);
    assert.throws(
      () => parseSafePreviewEnvelope(bad, definition),
      (error) => error?.code === "invalid_preview_envelope",
    );
  }
});

await test("emails, URLs, auth/session data, clients, functions, and unbounded fixtures reject", () => {
  const privateShapes = [
    (value) => { value.fixture.content.email = "person@example.test"; },
    (value) => { value.fixture.content.avatar = "https://private.invalid/a.png"; },
    (value) => { value.fixture.content.session = "secret"; },
    (value) => { value.fixture.content.supabase = { client: true }; },
  ];
  for (const mutate of privateShapes) {
    const bad = clone(envelope);
    mutate(bad);
    assert.throws(
      () => parseSafePreviewEnvelope(bad, definition),
      (error) => error?.code === "fixture_privacy_violation",
    );
  }
  const executable = clone(envelope);
  executable.fixture.content.callback = () => true;
  assert.throws(
    () => parseSafePreviewEnvelope(executable, definition),
    (error) => error?.code === "transport_side_effect_violation",
  );
  const huge = clone(envelope);
  huge.fixture.content.items = Array.from({ length: 257 }, () => "fixture");
  assert.throws(
    () => parseSafePreviewEnvelope(huge, definition),
    (error) => error?.code === "invalid_preview_envelope",
  );
});

await test("profile fixture uses only sanctioned synthetic safe fields", () => {
  const profileDefinition = registry.get("synthetic.channel.profilePreview.v1");
  const profileFixture = makePreviewFixture({
    fixtureKey: profileDefinition.fixtureKey,
    seed: "profile-seed",
    stateKey: "default",
    frameKey: "phone",
    targetKind: "surface",
    previewDefinition: profileDefinition,
  });
  assert.deepEqual(Object.keys(profileFixture.content).sort(), [
    "avatar",
    "bio",
    "display_name",
  ]);
  assert.doesNotMatch(
    JSON.stringify(profileFixture),
    /email|role|badge|membership|moderation|privacy|token|https?:/i,
  );
});

await test("unsupported/missing fixture and unknown preview remain honest", () => {
  const missing = registry.get("synthetic.unsupported.missingPreview.v1");
  assert.throws(
    () => makePreviewFixture({
      fixtureKey: missing.fixtureKey,
      seed: "missing-seed",
      stateKey: "unsupported",
      frameKey: "desktop",
      targetKind: "surface",
      previewDefinition: missing,
    }),
    (error) => error?.code === "unsupported_preview",
  );
  assert.throws(
    () => registry.get("unknown.preview.v1"),
    (error) => error?.code === "unknown_preview_key",
  );
});

await test("literal loader map is lazy, exact, and missing loader fails closed", async () => {
  assert.equal(createStaticPreviewLoaderMap().listKeys().length, 0);
  const loaded = await registry.load(definition.key);
  assert.equal(loaded.loaderKey, definition.loaderKey);
  assert.equal(loaded.probeMarker, "DS_R2_PREVIEW_PROBE__channel_node");
  await assert.rejects(
    registry.load("synthetic.unsupported.missingPreview.v1"),
    (error) => error?.code === "loader_unavailable",
  );
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
