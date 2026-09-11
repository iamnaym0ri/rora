#!/usr/bin/env node

import assert from "node:assert/strict";

import { shapeContractBinding } from "../verseArch/shapeContracts/compatibility.js";
import {
  applyPresentationOverrideOperations,
  createEmptyPresentationOverrides,
  parseLocalPresentationDraft,
  parsePresentationOverrides,
} from "../verseArch/configCore/presentationOverridesSchema.js";
import {
  canonicalResolvedPresentation,
  createPresentationTargetAuthority,
  resolvePresentation,
} from "../verseArch/configCore/presentationResolver.js";
import {
  makeSyntheticChannelContract,
  makeSyntheticMinimalContract,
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

function expectCode(fn, code) {
  assert.throws(fn, (error) => error?.code === code, `expected typed code ${code}`);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

const contract = makeSyntheticChannelContract();
const minimalContract = makeSyntheticMinimalContract();
const binding = shapeContractBinding(contract);

const verseScope = Object.freeze({ kind: "verse", surfaceKey: "channel_node" });
const surfaceScope = Object.freeze({ kind: "surface", surfaceKey: "channel_node" });
const roomOneScope = Object.freeze({
  kind: "group",
  surfaceKey: "channel_node",
  groupKind: "room",
  groupId: "room-1",
});
const roomTwoScope = Object.freeze({
  kind: "group",
  surfaceKey: "channel_node",
  groupKind: "room",
  groupId: "room-2",
});
const channelTenScope = Object.freeze({
  kind: "entity",
  surfaceKey: "channel_node",
  entityKind: "channel",
  entityId: "channel-10",
});

function target({
  channelId = "channel-10",
  roomId = "room-1",
  active = true,
  authorityValidated = true,
  recipeKey = contract.identity.recipeKey,
  entityKind = "channel",
  surfaceKey = "channel_node",
  invalidTargets = [],
} = {}) {
  return {
    authorityValidated,
    recipeKey,
    surfaceKey,
    entity: channelId === null
      ? null
      : { kind: entityKind, id: channelId, active },
    groups: roomId === null
      ? []
      : [{ kind: "room", id: roomId, active: true }],
    invalidTargets,
  };
}

function set(document, scope, propertyKey, value) {
  return applyPresentationOverrideOperations(document, [{
    operation: "set",
    scope,
    propertyKey,
    value,
  }], contract);
}

function del(document, scope, propertyKey) {
  return applyPresentationOverrideOperations(document, [{
    operation: "delete",
    scope,
    propertyKey,
  }], contract);
}

function resolve(document, targetContext = target(), extra = {}) {
  return resolvePresentation({
    contract,
    overrideDocument: document,
    targetContext,
    ...extra,
  });
}

process.stdout.write("Design Studio DS-R1 — presentation override and resolver matrix\n");

test("base-only resolution reports recipe source and optional omission", () => {
  const result = resolve(createEmptyPresentationOverrides(contract));
  assert.equal(result.properties.background.value, "#101820");
  assert.equal(result.properties.background.source, "recipe");
  assert.equal(result.properties.background.inherited, true);
  assert.ok(result.omittedProperties.includes("backgroundImage"));
  assert.equal(result.ok, true);
});

test("Verse, surface, group, and entity precedence is exact", () => {
  let document = createEmptyPresentationOverrides(contract);
  document = set(document, verseScope, "background", "#111111");
  document = set(document, surfaceScope, "background", "#222222");
  document = set(document, roomOneScope, "background", "#333333");
  document = set(document, channelTenScope, "background", "#444444");

  const exact = resolve(document);
  assert.equal(exact.properties.background.value, "#444444");
  assert.equal(exact.properties.background.source, "entity");
  assert.equal(exact.properties.background.inherited, false);

  const sameRoom = resolve(document, target({ channelId: "channel-11" }));
  assert.equal(sameRoom.properties.background.value, "#333333");
  assert.equal(sameRoom.properties.background.source, "group");

  const otherRoom = resolve(document, target({ channelId: "channel-12", roomId: "room-2" }));
  assert.equal(otherRoom.properties.background.value, "#222222");
  assert.equal(otherRoom.properties.background.source, "surface");
});

test("each durable layer wins when it is the highest applicable layer", () => {
  let document = createEmptyPresentationOverrides(contract);
  document = set(document, verseScope, "radius", 14);
  assert.equal(resolve(document).properties.radius.source, "verse");
  document = set(document, surfaceScope, "radius", 16);
  assert.equal(resolve(document).properties.radius.source, "surface");
  document = set(document, roomOneScope, "radius", 18);
  assert.equal(resolve(document).properties.radius.source, "group");
  document = set(document, channelTenScope, "radius", 20);
  assert.equal(resolve(document).properties.radius.source, "entity");
});

test("local draft wins preview only and never mutates durable overrides", () => {
  const document = set(
    createEmptyPresentationOverrides(contract),
    channelTenScope,
    "background",
    "#202020",
  );
  const before = JSON.stringify(document);
  const localDraft = {
    schemaVersion: 1,
    operations: [{
      operation: "set",
      scope: channelTenScope,
      propertyKey: "background",
      value: "#303030",
    }],
  };
  const preview = resolve(document, target(), { localDraft });
  assert.equal(preview.properties.background.value, "#303030");
  assert.equal(preview.properties.background.source, "draft");
  assert.equal(JSON.stringify(document), before);
  assert.equal(resolve(document).properties.background.value, "#202020");
});

test("new entity inherits one surface/group delta without copied entity rows", () => {
  let document = createEmptyPresentationOverrides(contract);
  document = set(document, surfaceScope, "titleFontFamily", "ibmPlexSans");
  document = set(document, roomOneScope, "titleWeight", 700);
  assert.equal(document.deltas.some((delta) => delta.scope.kind === "entity"), false);

  const newEntity = resolve(document, target({ channelId: "brand-new-channel" }));
  assert.equal(newEntity.properties.titleFontFamily.value, "ibmPlexSans");
  assert.equal(newEntity.properties.titleFontFamily.source, "surface");
  assert.equal(newEntity.properties.titleWeight.value, 700);
  assert.equal(newEntity.properties.titleWeight.source, "group");
});

test("entity reset deletes the exact delta and reveals group", () => {
  let document = createEmptyPresentationOverrides(contract);
  document = set(document, roomOneScope, "background", "#303030");
  document = set(document, channelTenScope, "background", "#404040");
  document = del(document, channelTenScope, "background");

  assert.equal(
    document.deltas.some((delta) => delta.scope.kind === "entity"),
    false,
  );
  const result = resolve(document);
  assert.equal(result.properties.background.value, "#303030");
  assert.equal(result.properties.background.source, "group");
});

test("surface reset deletes the delta and reveals Verse or recipe", () => {
  let document = createEmptyPresentationOverrides(contract);
  document = set(document, verseScope, "radius", 15);
  document = set(document, surfaceScope, "radius", 17);
  document = del(document, surfaceScope, "radius");
  assert.equal(resolve(document).properties.radius.value, 15);
  assert.equal(resolve(document).properties.radius.source, "verse");

  document = del(document, verseScope, "radius");
  assert.equal(resolve(document).properties.radius.value, 12);
  assert.equal(resolve(document).properties.radius.source, "recipe");
});

test("draft delete previews reset without storing a lower-layer copy", () => {
  let document = createEmptyPresentationOverrides(contract);
  document = set(document, roomOneScope, "background", "#333333");
  document = set(document, channelTenScope, "background", "#444444");
  const preview = resolve(document, target(), {
    localDraft: {
      schemaVersion: 1,
      operations: [{
        operation: "delete",
        scope: channelTenScope,
        propertyKey: "background",
      }],
    },
  });
  assert.equal(preview.properties.background.value, "#333333");
  assert.equal(preview.properties.background.source, "group");
  assert.equal(document.deltas.find((delta) => delta.scope.kind === "entity").values.background, "#444444");
});

test("override binding mismatch and cross-recipe documents fail closed", () => {
  const wrongHash = clone(createEmptyPresentationOverrides(contract));
  wrongHash.binding.contractHash = `sha256:${"f".repeat(64)}`;
  expectCode(
    () => parsePresentationOverrides(wrongHash, contract),
    "contract_override_identity_mismatch",
  );

  const otherRecipeDocument = createEmptyPresentationOverrides(minimalContract);
  expectCode(
    () => resolvePresentation({
      contract,
      overrideDocument: otherRecipeDocument,
      targetContext: target(),
    }),
    "contract_override_identity_mismatch",
  );
});

test("wrong recipe target never falls back to another recipe", () => {
  expectCode(
    () => resolve(createEmptyPresentationOverrides(contract), target({
      recipeKey: minimalContract.identity.recipeKey,
    })),
    "contract_override_identity_mismatch",
  );
});

test("minimal non-channel contract rejects channel targets", () => {
  expectCode(
    () => resolvePresentation({
      contract: minimalContract,
      overrideDocument: createEmptyPresentationOverrides(minimalContract),
      targetContext: {
        authorityValidated: true,
        recipeKey: minimalContract.identity.recipeKey,
        surfaceKey: "canvas",
        entity: { kind: "channel", id: "channel-1", active: true },
        groups: [],
        invalidTargets: [],
      },
    }),
    "unknown_target",
  );
});

test("invalid, cross-kind, removed, and unvalidated targets fail closed", () => {
  const document = createEmptyPresentationOverrides(contract);
  expectCode(
    () => resolve(document, target({ entityKind: "room" })),
    "unknown_target",
  );
  expectCode(
    () => resolve(document, target({ active: false })),
    "unknown_target",
  );
  expectCode(
    () => resolve(document, target({
      invalidTargets: [{ kind: "channel", id: "channel-10", reasonKey: "removed" }],
    })),
    "unknown_target",
  );
  expectCode(
    () => resolve(document, target({ authorityValidated: false })),
    "target_not_authority_validated",
  );
});

test("injected target authority is required to return validated context", () => {
  const document = createEmptyPresentationOverrides(contract);
  const authority = createPresentationTargetAuthority((input) => ({
    validated: true,
    context: { ...input, authorityValidated: false },
  }));
  const accepted = resolvePresentation({
    contract,
    overrideDocument: document,
    targetContext: target({ authorityValidated: false }),
    targetAuthority: authority,
  });
  assert.equal(accepted.target.authorityValidated, true);

  const rejectingAuthority = createPresentationTargetAuthority(() => ({
    validated: false,
    context: {},
  }));
  expectCode(
    () => resolvePresentation({
      contract,
      overrideDocument: document,
      targetContext: target({ authorityValidated: false }),
      targetAuthority: rejectingAuthority,
    }),
    "target_not_authority_validated",
  );
});

test("unknown properties, hostile media values, and arbitrary fields reject", () => {
  const raw = clone(createEmptyPresentationOverrides(contract));
  raw.deltas.push({
    scope: surfaceScope,
    values: { arbitraryCss: "body{display:none}" },
  });
  expectCode(() => parsePresentationOverrides(raw, contract), "unknown_property");

  const media = clone(createEmptyPresentationOverrides(contract));
  media.deltas.push({
    scope: surfaceScope,
    values: {
      backgroundImage: {
        resourceId: "https://cdn.invalid/image.png",
        alt: "Unsafe",
        crop: "cover",
        focalPoint: { x: 0.5, y: 0.5 },
      },
    },
  });
  expectCode(() => parsePresentationOverrides(media, contract), "out_of_bounds_value");

  const executable = clone(createEmptyPresentationOverrides(contract));
  executable.eval = "alert(1)";
  expectCode(() => parsePresentationOverrides(executable, contract), "invalid_override_binding");
});

test("Resource overrides retain stable descriptors and no URL authority", () => {
  const document = set(
    createEmptyPresentationOverrides(contract),
    surfaceScope,
    "backgroundImage",
    {
      resourceId: "resource-backdrop-1",
      alt: "A quiet synthetic backdrop",
      crop: "cover",
      focalPoint: { x: 0.45, y: 0.6 },
    },
  );
  const result = resolve(document);
  assert.deepEqual(result.properties.backgroundImage.value, {
    resourceId: "resource-backdrop-1",
    alt: "A quiet synthetic backdrop",
    crop: "cover",
    focalPoint: { x: 0.45, y: 0.6 },
  });
  assert.equal(result.properties.backgroundImage.source, "surface");
});

test("scope, target, count, depth, cycle, and byte bounds reject", () => {
  const oversizedTarget = clone(createEmptyPresentationOverrides(contract));
  oversizedTarget.deltas.push({
    scope: {
      kind: "entity",
      surfaceKey: "channel_node",
      entityKind: "channel",
      entityId: "x".repeat(129),
    },
    values: { background: "#202020" },
  });
  expectCode(() => parsePresentationOverrides(oversizedTarget, contract), "invalid_scope");

  const tooMany = clone(createEmptyPresentationOverrides(contract));
  tooMany.deltas = Array.from({ length: 257 }, (_, index) => ({
    scope: {
      kind: "entity",
      surfaceKey: "channel_node",
      entityKind: "channel",
      entityId: `channel-${index}`,
    },
    values: { background: "#202020" },
  }));
  expectCode(() => parsePresentationOverrides(tooMany, contract), "document_capacity_exceeded");

  const tooManyProperties = clone(createEmptyPresentationOverrides(contract));
  tooManyProperties.deltas.push({
    scope: surfaceScope,
    values: Object.fromEntries(
      Array.from({ length: 65 }, (_, index) => [`property${index}`, "#202020"]),
    ),
  });
  expectCode(
    () => parsePresentationOverrides(tooManyProperties, contract),
    "document_capacity_exceeded",
  );

  const deep = clone(createEmptyPresentationOverrides(contract));
  let cursor = deep;
  for (let index = 0; index < 14; index += 1) {
    cursor.extra = {};
    cursor = cursor.extra;
  }
  expectCode(() => parsePresentationOverrides(deep, contract), "document_capacity_exceeded");

  const cyclic = clone(createEmptyPresentationOverrides(contract));
  cyclic.self = cyclic;
  expectCode(() => parsePresentationOverrides(cyclic, contract), "invalid_override_binding");

  const tooLarge = clone(createEmptyPresentationOverrides(contract));
  tooLarge.deltas = Array.from({ length: 256 }, (_, index) => ({
    scope: {
      kind: "entity",
      surfaceKey: "channel_node",
      entityKind: "channel",
      entityId: `entity-${String(index).padStart(3, "0")}${"x".repeat(115)}`,
    },
    values: {
      background: "#202020",
      titleFontFamily: "ibmPlexSans",
    },
  }));
  expectCode(() => parsePresentationOverrides(tooLarge, contract), "document_capacity_exceeded");
});

test("invalid values and unsupported scopes reject with typed errors", () => {
  const bounds = clone(createEmptyPresentationOverrides(contract));
  bounds.deltas.push({
    scope: surfaceScope,
    values: { radius: 33 },
  });
  expectCode(() => parsePresentationOverrides(bounds, contract), "out_of_bounds_value");

  const unsupported = clone(createEmptyPresentationOverrides(contract));
  unsupported.deltas.push({
    scope: { kind: "selector", surfaceKey: "channel_node", selector: ".channel" },
    values: { radius: 12 },
  });
  expectCode(() => parsePresentationOverrides(unsupported, contract), "invalid_scope");

  const wrongSurfaceScope = clone(createEmptyPresentationOverrides(contract));
  wrongSurfaceScope.deltas.push({
    scope: roomTwoScope,
    values: { elevation: "raised" },
  });
  expectCode(() => parsePresentationOverrides(wrongSurfaceScope, contract), "invalid_scope");
});

test("contrast failure is a typed property and aggregate diagnostic", () => {
  let document = createEmptyPresentationOverrides(contract);
  document = set(document, surfaceScope, "background", "#FFFFFF");
  document = set(document, surfaceScope, "titleColor", "#FFFFFF");
  const result = resolve(document);
  assert.equal(result.ok, false);
  assert.ok(result.properties.titleColor.diagnostics.some((entry) => entry.code === "contrast_failure"));
  assert.ok(result.diagnostics.some((entry) => entry.code === "contrast_failure"));
});

test("alpha contrast returns indeterminate instead of claiming safety", () => {
  const document = set(
    createEmptyPresentationOverrides(contract),
    surfaceScope,
    "background",
    "#00000080",
  );
  const result = resolve(document);
  assert.equal(result.ok, false);
  assert.ok(
    result.properties.titleColor.diagnostics.some(
      (entry) => entry.code === "contrast_indeterminate",
    ),
  );
});

test("input ordering produces byte-equivalent normalized documents and results", () => {
  const forward = parsePresentationOverrides({
    schemaVersion: 1,
    binding,
    deltas: [
      {
        scope: verseScope,
        values: { radius: 14, background: "#111111" },
      },
      {
        scope: surfaceScope,
        values: { titleWeight: 700, background: "#222222" },
      },
      {
        scope: roomOneScope,
        values: { background: "#333333" },
      },
    ],
  }, contract);
  const reversed = parsePresentationOverrides({
    deltas: [
      {
        values: { background: "#333333" },
        scope: { ...roomOneScope },
      },
      {
        values: { background: "#222222", titleWeight: 700 },
        scope: { ...surfaceScope },
      },
      {
        values: { background: "#111111", radius: 14 },
        scope: { ...verseScope },
      },
    ],
    binding: { ...binding },
    schemaVersion: 1,
  }, contract);
  assert.deepEqual(forward, reversed);

  const first = resolve(forward);
  const second = resolve(reversed, {
    ...target(),
    groups: [...target().groups].reverse(),
    invalidTargets: [],
  });
  assert.equal(
    canonicalResolvedPresentation(first),
    canonicalResolvedPresentation(second),
  );
});

test("draft parser is strict, normalized, and rejects duplicate scope/property operations", () => {
  const parsed = parseLocalPresentationDraft({
    operations: [
      {
        operation: "set",
        scope: surfaceScope,
        propertyKey: "radius",
        value: 18,
      },
      {
        operation: "set",
        scope: verseScope,
        propertyKey: "background",
        value: "#202020",
      },
    ],
    schemaVersion: 1,
  }, contract);
  assert.equal(parsed.operations[0].scope.kind, "verse");

  expectCode(
    () => parseLocalPresentationDraft({
      schemaVersion: 1,
      operations: [
        {
          operation: "set",
          scope: surfaceScope,
          propertyKey: "radius",
          value: 18,
        },
        {
          operation: "delete",
          scope: surfaceScope,
          propertyKey: "radius",
        },
      ],
    }, contract),
    "invalid_override_binding",
  );
});

test("dependency diagnostics hook is typed, deterministic, and cannot invent codes", () => {
  const result = resolve(createEmptyPresentationOverrides(contract), target(), {
    dependencyValidator({ property }) {
      if (property.propertyKey !== "titleWeight") return [];
      return [
        { code: "contrast_indeterminate", severity: "warning" },
        { code: "invented_code", severity: "error" },
      ];
    },
  });
  assert.deepEqual(
    result.properties.titleWeight.diagnostics.map((entry) => entry.code),
    ["contrast_indeterminate"],
  );
  assert.equal(result.properties.titleWeight.diagnostics[0].severity, "warning");
  assert.equal(result.ok, true);
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
