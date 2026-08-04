#!/usr/bin/env node

// Variant Layer — Design Studio DS-R5 — the real Channel Hub Shape Contract.
//
// Proves the contract itself: exact identity, deterministic hash, freeze and
// lifecycle, the fourteen owner-approved coordinates and NOTHING else, Verse
// scope only, declarative responsive applicability, the ten real presets, the
// profile-surface boundary, production registration, and — critically — that
// registration stamps and activates nothing.
//
// It also proves prior-schema parity: the DS-RP synthetic contracts still seal
// to byte-identical hashes after the 1.3.0 successor landed.

import assert from "node:assert/strict";

import {
  parseShapeContract,
  sealShapeContract,
} from "../verseArch/shapeContracts/shapeContractSchema.js";
import {
  SHAPE_CONTRACT_SCHEMA_VERSIONS,
} from "../verseArch/designStudio/core/logic/shapeContractSchema.mjs";
import { PRESENTATION_DIAGNOSTIC_CODES } from "../verseArch/shapeContracts/shapeContractErrors.js";
import {
  canonicalizeShapeValue,
} from "../verseArch/shapeContracts/shapeContractCanonicalize.js";
import {
  PRODUCTION_SHAPE_CONTRACT_REGISTRY,
  createProductionShapeContractRegistry,
  recipeInstanceShapeContractBinding,
} from "../verseArch/designStudio/productionContractRegistry.js";
import {
  CHANNEL_HUB_AUTHORITIES,
  CHANNEL_HUB_CONTRACT_HASH,
  CHANNEL_HUB_SURFACE_ORDER,
  channelHubContractInput,
  rawChannelHubContract,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubShapeContract.mjs";
import {
  CHANNEL_HUB_CANONICAL_BASE,
  CHANNEL_HUB_PRESETS,
  CHANNEL_HUB_THEME_COORDINATES,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubPresetCatalog.mjs";
import {
  presentationClassForFrame,
  propertyAppliesInClass,
} from "../verseArch/designStudio/core/logic/responsiveApplicabilitySchema.mjs";
import {
  SYNTHETIC_SWITCHBOARD_CONTRACT_HASH,
  SYNTHETIC_SWITCHBOARD_ORDERED_CONTRACT_HASH,
  SWITCHBOARD_AUTHORITIES,
  rawSyntheticSwitchboardContract,
  rawSyntheticSwitchboardOrderedContract,
} from "../../rora-frontend/src/designStudio/core/fixtures/syntheticSwitchboardContract.mjs";
import { PROFILE_PAYLOAD_FIELDS } from "../verseArch/channelHub/profile/profileContract.js";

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

process.stdout.write("Design Studio DS-R5 — real Channel Hub Shape Contract\n");

const contract = parseShapeContract(channelHubContractInput(), CHANNEL_HUB_AUTHORITIES);

const OWNER_LEDGER = [
  "channel_node:cardBackground",
  "channel_node:cardTitleColor",
  "channel_node:cardTitleFontFamily",
  "channel_node:cardTitleSize",
  "context_pane:islandBackground",
  "domain_mast:verseTitleColor",
  "domain_mast:verseTitleFontFamily",
  "floor:floorBackground",
  "stage:channelTitleColor",
  "stage:channelTitleFontFamily",
  "stage:stageBackground",
  "verse_shell:compactBackground",
  "verse_shell:hubBackground",
  "verse_shell:interfaceFontFamily",
];

function allCoordinates() {
  return contract.presentation.surfaces
    .flatMap((surface) => surface.properties.map((property) =>
      `${surface.surfaceKey}:${property.propertyKey}`))
    .sort();
}

// ── Identity, hash, lifecycle ───────────────────────────────────────────────

test("the contract binds to the exact real recipe identity", () => {
  assert.equal(contract.identity.archetypeKey, "chat_community");
  assert.equal(contract.identity.recipeKey, "channel_hub");
  assert.equal(contract.identity.recipeVersion, "1");
  assert.equal(contract.identity.contractSchemaVersion, "1.3.0");
  assert.equal(contract.identity.presentationCapabilityVersion, "1.1.0");
  assert.equal(contract.identity.rendererKey, "channelHub.recipeRenderer.v1");
});

test("the contract is frozen, non-test, canonical-eligible, and hash-bound", () => {
  assert.equal(contract.identity.status, "frozen");
  assert.equal(contract.metadata.testOnly, false);
  assert.equal(contract.metadata.freezeState.canonicalEligible, true);
  assert.equal(contract.metadata.freezeState.newInstanceEligible, true);
  assert.equal(contract.identity.contractHash, CHANNEL_HUB_CONTRACT_HASH);
  assert.equal(contract.compatibility.unknownVersionPolicy, "fail_closed");
});

test("the recorded hash is the real sealed digest and cannot silently drift", () => {
  const sealed = sealShapeContract(rawChannelHubContract(), CHANNEL_HUB_AUTHORITIES);
  assert.equal(sealed.identity.contractHash, CHANNEL_HUB_CONTRACT_HASH);
  // Deterministic: sealing twice produces byte-identical canonical output.
  const again = sealShapeContract(rawChannelHubContract(), CHANNEL_HUB_AUTHORITIES);
  assert.equal(canonicalizeShapeValue(sealed), canonicalizeShapeValue(again));
});

test("a tampered hash is rejected", () => {
  const input = channelHubContractInput();
  input.identity.contractHash = `sha256:${"0".repeat(64)}`;
  assert.throws(
    () => parseShapeContract(input, CHANNEL_HUB_AUTHORITIES),
    (error) => error.code === PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT_HASH,
  );
});

test("the validated contract is deeply frozen", () => {
  assert.equal(Object.isFrozen(contract), true);
  assert.equal(Object.isFrozen(contract.presentation.surfaces), true);
  assert.equal(Object.isFrozen(contract.presentation.responsiveApplicability), true);
  assert.throws(() => { contract.presentation.surfaces[0].baseValues.hubBackground = 1; });
});

// ── The fourteen coordinates ────────────────────────────────────────────────

test("exactly the fourteen owner-approved coordinates are mutable — no more, no fewer", () => {
  assert.deepEqual(allCoordinates(), OWNER_LEDGER);
  assert.equal(allCoordinates().length, 14);
});

test("the preset catalog and the contract describe the same fourteen coordinates", () => {
  assert.deepEqual(
    [...CHANNEL_HUB_THEME_COORDINATES].map((entry) => entry.replace(".", ":")).sort(),
    OWNER_LEDGER,
  );
});

test("every coordinate is Verse scope only", () => {
  for (const surface of contract.presentation.surfaces) {
    assert.deepEqual(surface.targetScopes, [{ kind: "verse" }], surface.surfaceKey);
    for (const property of surface.properties) {
      assert.deepEqual(property.allowedScopes, [{ kind: "verse" }], property.propertyKey);
      assert.equal(property.availability.postCreation, "available");
      assert.equal(property.availability.creation, "recipe_default_only");
      assert.equal(property.inheritance.reset, "delete_delta");
      assert.equal(property.baseRequired, true);
    }
  }
});

test("each coordinate carries the owner-declared control and value kind", () => {
  const expected = new Map([
    ["verse_shell:hubBackground", ["paint", "paint.surface.v1"]],
    ["verse_shell:compactBackground", ["color", "color.solid.v1"]],
    ["verse_shell:interfaceFontFamily", ["fontFamily", "typography.family.v1"]],
    ["domain_mast:verseTitleFontFamily", ["fontFamily", "typography.family.v1"]],
    ["domain_mast:verseTitleColor", ["color", "color.solid.v1"]],
    ["floor:floorBackground", ["paint", "paint.surface.v1"]],
    ["channel_node:cardBackground", ["paint", "paint.surface.v1"]],
    ["channel_node:cardTitleFontFamily", ["fontFamily", "typography.family.v1"]],
    ["channel_node:cardTitleSize", ["length", "length.range.v1"]],
    ["channel_node:cardTitleColor", ["color", "color.solid.v1"]],
    ["stage:stageBackground", ["paint", "paint.surface.v1"]],
    ["stage:channelTitleFontFamily", ["fontFamily", "typography.family.v1"]],
    ["stage:channelTitleColor", ["color", "color.solid.v1"]],
    ["context_pane:islandBackground", ["color", "color.solid.v1"]],
  ]);
  for (const surface of contract.presentation.surfaces) {
    for (const property of surface.properties) {
      const [kind, controlKey] = expected.get(`${surface.surfaceKey}:${property.propertyKey}`);
      assert.equal(property.valueSchema.kind, kind, property.propertyKey);
      assert.equal(property.controlKey, controlKey, property.propertyKey);
    }
  }
});

test("the card-title measure is a useful bounded range, not a one-value fake control", () => {
  const property = contract.presentation.surfaces
    .find((surface) => surface.surfaceKey === "channel_node").properties
    .find((entry) => entry.propertyKey === "cardTitleSize");
  assert.equal(property.valueSchema.unit, "px");
  assert.equal(property.valueSchema.min, 13);
  assert.equal(property.valueSchema.max, 17);
  assert.equal(property.valueSchema.step, 0.5);
  assert.ok((property.valueSchema.max - property.valueSchema.min) / property.valueSchema.step >= 8);
});

test("fonts come only from the reviewed installed registry and split by semantic role", () => {
  const surfaces = new Map(contract.presentation.surfaces.map((entry) => [entry.surfaceKey, entry]));
  const ui = surfaces.get("verse_shell").properties
    .find((entry) => entry.propertyKey === "interfaceFontFamily").valueSchema.values;
  const display = surfaces.get("domain_mast").properties
    .find((entry) => entry.propertyKey === "verseTitleFontFamily").valueSchema.values;
  // The interface role excludes the serif display faces; the display role has them.
  for (const serif of ["cormorantGaramond", "newsreader", "spectral"]) {
    assert.ok(!ui.includes(serif), serif);
    assert.ok(display.includes(serif), serif);
  }
  // No remote, custom, uploaded or arbitrary family string can appear.
  for (const value of [...ui, ...display]) {
    assert.match(value, /^[a-zA-Z]+$/);
  }
});

test("base values reproduce the recorded canonical Switchboard presentation", () => {
  for (const surface of contract.presentation.surfaces) {
    const expected = CHANNEL_HUB_CANONICAL_BASE[surface.surfaceKey] || {};
    assert.deepEqual(
      JSON.parse(JSON.stringify(surface.baseValues)),
      JSON.parse(JSON.stringify(expected)),
      surface.surfaceKey,
    );
  }
});

// ── Prohibited content ──────────────────────────────────────────────────────

test("the contract carries no CSS, selector, path, URL, actor or target data", () => {
  const canonical = canonicalizeShapeValue(contract);
  for (const pattern of [
    /linear-gradient\(/i,
    /radial-gradient\(/i,
    /rgba?\(/i,
    /\bhttps?:/i,
    /javascript:/i,
    /data:/i,
    /\.(?:jsx|tsx|css|mjs|js)\b/i,
    /<[a-z]/i,
    /\bactorId\b|\buserId\b|\bverseId\b|\bentityId\b|\bgroupId\b/i,
    /\bfunction\b|=>/,
  ]) {
    assert.doesNotMatch(canonical, pattern, String(pattern));
  }
  // A contract may name a stable key, never a filesystem path.
  assert.doesNotMatch(canonical, /"[^"]*\.\.\//);
});

test("layout, permission, membership and content stay structurally refused", () => {
  for (const invariant of [
    "entities.cannotCreateDeleteReorder",
    "layoutTopology.immutable",
    "membershipPermissions.immutable",
    "messageBodyTypography.immutable",
    "postingCapability.immutable",
    "profileContentPrivacy.immutable",
    "responsiveComposition.rendererOwned",
    "spacingAndDensity.immutable",
  ]) {
    assert.ok(contract.structure.immutableInvariants.includes(invariant), invariant);
  }
  assert.equal(contract.behavioralMetadata.visualOnly, true);
  assert.equal(contract.behavioralMetadata.logicalMutationCapabilities, "not_implemented");
});

test("the composer and the profile overlay are declared with zero mutable properties", () => {
  for (const surfaceKey of ["composer", "profile_overlay"]) {
    const surface = contract.presentation.surfaces
      .find((entry) => entry.surfaceKey === surfaceKey);
    assert.ok(surface, surfaceKey);
    assert.deepEqual(surface.properties, [], surfaceKey);
    assert.deepEqual(surface.baseValues, {}, surfaceKey);
    assert.ok(surface.protectedSemanticKeys.length > 0, surfaceKey);
  }
});

test("reading order is reviewed contract truth", () => {
  assert.deepEqual([...contract.presentation.surfaceOrder], [...CHANNEL_HUB_SURFACE_ORDER]);
});

// ── Responsive applicability ────────────────────────────────────────────────

const applicability = contract.presentation.responsiveApplicability;

test("responsive applicability is declarative, complete and closed", () => {
  assert.equal(applicability.authorityKey, "channelHub.presentationClass.v1");
  assert.deepEqual(applicability.classes.map((entry) => entry.classKey), ["compact", "wide_desktop"]);
  assert.equal(applicability.properties.length, 14);
  // A frame belongs to exactly one class.
  const frames = applicability.classes.flatMap((entry) => entry.frames);
  assert.equal(new Set(frames).size, frames.length);
  // No media query, breakpoint expression, selector or CSS reaches contract
  // data. A frame is a stable key (`desktop_1440`), never a width: the mapping
  // from a class to a real layout rule is recipe-owned renderer knowledge,
  // named here only by `authorityKey`.
  const leaves = [];
  const collect = (value) => {
    if (typeof value === "string") leaves.push(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  };
  collect(JSON.parse(canonicalizeShapeValue(applicability)));
  assert.ok(leaves.length > 0);
  for (const leaf of leaves) {
    // Every human-facing or machine-facing string in the region is a stable
    // key. No media query, breakpoint expression, unit, selector, path or CSS.
    assert.match(leaf, /^[A-Za-z][A-Za-z0-9]*(?:[._:-][A-Za-z0-9]+)*$/, leaf);
    assert.doesNotMatch(leaf, /(?:@media|@container|min-width|max-width|\bpx\b|\brem\b)/i, leaf);
  }
});

test("wide-desktop properties do not apply on any compact frame", () => {
  const wideOnly = [
    ["verse_shell", "hubBackground"],
    ["floor", "floorBackground"],
    ["channel_node", "cardBackground"],
    ["channel_node", "cardTitleFontFamily"],
    ["channel_node", "cardTitleSize"],
    ["channel_node", "cardTitleColor"],
    ["stage", "stageBackground"],
  ];
  assert.equal(wideOnly.length, 7);
  for (const [surfaceKey, propertyKey] of wideOnly) {
    assert.equal(propertyAppliesInClass(contract, surfaceKey, propertyKey, "wide_desktop"), true);
    assert.equal(propertyAppliesInClass(contract, surfaceKey, propertyKey, "compact"), false);
  }
});

test("the compact background does not apply on any desktop frame", () => {
  assert.equal(
    propertyAppliesInClass(contract, "verse_shell", "compactBackground", "compact"),
    true,
  );
  assert.equal(
    propertyAppliesInClass(contract, "verse_shell", "compactBackground", "wide_desktop"),
    false,
  );
});

test("all-layout typography and island values apply in both classes", () => {
  const allLayout = [
    ["verse_shell", "interfaceFontFamily"],
    ["domain_mast", "verseTitleFontFamily"],
    ["domain_mast", "verseTitleColor"],
    ["stage", "channelTitleFontFamily"],
    ["stage", "channelTitleColor"],
    ["context_pane", "islandBackground"],
  ];
  assert.equal(allLayout.length, 6);
  for (const [surfaceKey, propertyKey] of allLayout) {
    for (const classKey of ["compact", "wide_desktop"]) {
      assert.equal(propertyAppliesInClass(contract, surfaceKey, propertyKey, classKey), true);
    }
  }
});

test("the frame vocabulary maps every reviewed Design Studio frame exactly once", () => {
  const expected = {
    desktop_1440: "wide_desktop",
    desktop_1280: "wide_desktop",
    tablet_1024: "compact",
    tablet_768: "compact",
    phone_390: "compact",
    phone_320: "compact",
    zoom_200: "compact",
  };
  for (const [frame, classKey] of Object.entries(expected)) {
    assert.equal(presentationClassForFrame(contract, frame), classKey, frame);
  }
  // An unknown frame is not a licence to apply anything.
  assert.equal(presentationClassForFrame(contract, "watch_120"), null);
});

test("class-specific contrast pairs cover the compact beds a single target cannot express", () => {
  assert.equal(applicability.contrastPairs.length, 2);
  for (const pair of applicability.contrastPairs) {
    assert.equal(pair.classKey, "compact");
    assert.equal(pair.background.surfaceKey, "verse_shell");
    assert.equal(pair.background.propertyKey, "compactBackground");
    assert.equal(pair.minimumContrastRatio, 4.5);
  }
  assert.deepEqual(
    applicability.contrastPairs.map((pair) =>
      `${pair.foreground.surfaceKey}:${pair.foreground.propertyKey}`).sort(),
    ["domain_mast:verseTitleColor", "stage:channelTitleColor"],
  );
});

test("an applicability region is illegal below schema 1.3.0", () => {
  const raw = rawChannelHubContract();
  raw.identity.contractSchemaVersion = "1.2.0";
  assert.throws(
    () => sealShapeContract(raw, CHANNEL_HUB_AUTHORITIES),
    (error) => error.code === PRESENTATION_DIAGNOSTIC_CODES.UNSUPPORTED_RESPONSIVE_CAPABILITY,
  );
});

test("an incomplete or unknown applicability declaration fails closed", () => {
  const missing = rawChannelHubContract();
  missing.presentation.responsiveApplicability.properties =
    missing.presentation.responsiveApplicability.properties.slice(1);
  assert.throws(
    () => sealShapeContract(missing, CHANNEL_HUB_AUTHORITIES),
    (error) => error.code === PRESENTATION_DIAGNOSTIC_CODES.INVALID_RESPONSIVE_APPLICABILITY,
  );

  const unknownClass = rawChannelHubContract();
  unknownClass.presentation.responsiveApplicability.properties[0].classKeys = ["ultrawide"];
  assert.throws(
    () => sealShapeContract(unknownClass, CHANNEL_HUB_AUTHORITIES),
    (error) => error.code === PRESENTATION_DIAGNOSTIC_CODES.INVALID_RESPONSIVE_APPLICABILITY,
  );

  const sharedFrame = rawChannelHubContract();
  sharedFrame.presentation.responsiveApplicability.classes[1].frames.push("desktop_1440");
  assert.throws(
    () => sealShapeContract(sharedFrame, CHANNEL_HUB_AUTHORITIES),
    (error) => error.code === PRESENTATION_DIAGNOSTIC_CODES.INVALID_RESPONSIVE_APPLICABILITY,
  );

  // A pair whose ends are not both live in its own class certifies nothing.
  const deadPair = rawChannelHubContract();
  deadPair.presentation.responsiveApplicability.contrastPairs[0].classKey = "wide_desktop";
  assert.throws(
    () => sealShapeContract(deadPair, CHANNEL_HUB_AUTHORITIES),
    (error) => error.code === PRESENTATION_DIAGNOSTIC_CODES.INVALID_RESPONSIVE_APPLICABILITY,
  );
});

// ── Presets ─────────────────────────────────────────────────────────────────

test("ten real presets are declared, frozen, Verse-scoped and non-colliding", () => {
  const presets = contract.presentation.namedPresets;
  assert.equal(presets.length, 10);
  for (const preset of presets) {
    assert.match(preset.presetKey, /^channelHub\.preset\.[A-Za-z]+\.v1$/);
    // The DS-RP synthetic family is untouched and can never collide.
    assert.ok(!preset.presetKey.startsWith("switchboard.preset."));
    assert.equal(preset.status, "frozen");
    assert.equal(preset.kind, "verse_theme");
    assert.deepEqual(preset.allowedScopes, [{ kind: "verse" }]);
  }
  assert.deepEqual(
    presets.map((preset) => preset.presetKey.split(".")[2]).sort(),
    [
      "basalt", "emberCourt", "foundry", "kiosk", "meridian",
      "midnight", "porcelain", "signal", "terrace", "vellum",
    ],
  );
});

test("every preset accounts for every theme-eligible coordinate exactly once", () => {
  for (const preset of contract.presentation.namedPresets) {
    const accounted = [
      ...preset.entries,
      ...preset.inheritance.inherited,
      ...preset.inheritance.excluded,
    ].map((entry) => `${entry.surfaceKey}:${entry.propertyKey}`).sort();
    assert.deepEqual(accounted, OWNER_LEDGER, preset.presetKey);
  }
});

test("every preset sets the compact background, so no preset is desktop-only", () => {
  for (const preset of contract.presentation.namedPresets) {
    assert.ok(
      preset.entries.some((entry) =>
        entry.surfaceKey === "verse_shell" && entry.propertyKey === "compactBackground"),
      preset.presetKey,
    );
  }
});

test("compact backgrounds stay solid even when a wide surface uses a gradient", () => {
  for (const preset of contract.presentation.namedPresets) {
    const compact = preset.entries.find((entry) =>
      entry.surfaceKey === "verse_shell" && entry.propertyKey === "compactBackground");
    assert.equal(typeof compact.value, "string", preset.presetKey);
    assert.match(compact.value, /^#[0-9A-F]{6}$/, preset.presetKey);
  }
  // Ember Court is the family's one gradient, and it is exactly two stops.
  const ember = contract.presentation.namedPresets
    .find((preset) => preset.presetKey === "channelHub.preset.emberCourt.v1");
  const hub = ember.entries.find((entry) => entry.propertyKey === "hubBackground");
  assert.equal(hub.value.mode, "linear_gradient");
  assert.equal(hub.value.stops.length, 2);
});

test("no paint anywhere in the contract carries more than two stops", () => {
  const walk = (value) => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!value || typeof value !== "object") return;
    if (typeof value.mode === "string" && Array.isArray(value.stops)) {
      assert.equal(value.stops.length, 2, JSON.stringify(value));
    }
    Object.values(value).forEach(walk);
  };
  walk(JSON.parse(JSON.stringify(contract.presentation)));
});

test("presets are visually distinct after downscoping from 29 to 14 coordinates", () => {
  const signatures = contract.presentation.namedPresets.map((preset) =>
    canonicalizeShapeValue(preset.entries.map((entry) => [
      `${entry.surfaceKey}:${entry.propertyKey}`,
      entry.value,
    ])));
  assert.equal(new Set(signatures).size, 10);
  // And every preset differs from the recipe base on at least eight of the
  // fourteen coordinates, so no preset is a near-invisible variant.
  for (const preset of contract.presentation.namedPresets) {
    const changed = preset.entries.filter((entry) => {
      const base = CHANNEL_HUB_CANONICAL_BASE[entry.surfaceKey][entry.propertyKey];
      return JSON.stringify(base) !== JSON.stringify(entry.value);
    });
    assert.ok(changed.length >= 8, `${preset.presetKey} changes only ${changed.length}`);
  }
});

test("the DS-RP synthetic preset family is untouched", () => {
  const dsrpKeys = CHANNEL_HUB_PRESETS.map((preset) => preset.presetKey);
  assert.ok(dsrpKeys.every((key) => key.startsWith("channelHub.preset.")));
  assert.equal(
    sealShapeContract(rawSyntheticSwitchboardContract(), SWITCHBOARD_AUTHORITIES)
      .identity.contractHash,
    SYNTHETIC_SWITCHBOARD_CONTRACT_HASH,
  );
});

// ── Prior-schema parity ─────────────────────────────────────────────────────

test("the 1.3.0 successor leaves every prior contract hash byte-identical", () => {
  assert.deepEqual(
    [...SHAPE_CONTRACT_SCHEMA_VERSIONS],
    ["1.0.0", "1.1.0", "1.2.0", "1.3.0"],
  );
  assert.equal(
    sealShapeContract(rawSyntheticSwitchboardContract(), SWITCHBOARD_AUTHORITIES)
      .identity.contractHash,
    SYNTHETIC_SWITCHBOARD_CONTRACT_HASH,
  );
  assert.equal(
    sealShapeContract(rawSyntheticSwitchboardOrderedContract(), SWITCHBOARD_AUTHORITIES)
      .identity.contractHash,
    SYNTHETIC_SWITCHBOARD_ORDERED_CONTRACT_HASH,
  );
});

// ── Profile surface ─────────────────────────────────────────────────────────

test("the profile surface declares the real payload and no Verse-wide mutability", () => {
  const profile = contract.presentation.profileSurface;
  assert.equal(profile.surfaceKey, "profile_overlay");
  assert.equal(profile.rendererKey, "channelHub.renderer.profile_overlay.v1");
  assert.equal(profile.payloadContractKey, "channel_hub.member_profile");
  assert.equal(profile.payloadContractVersion, "1.0.0");
  assert.equal(profile.placementKey, "recipeOwned.profileOverlay");
  // Every profile route is authenticated: there is no public audience.
  assert.deepEqual(profile.viewerScopes, ["member", "self"]);
  // DS-R5 closure C-3 — the descriptor names the COMPLETE viewer-safe surface
  // of the shipped serializer, in its own shipped paths, and the split matches
  // the serializer exactly. `PROFILE_PAYLOAD_FIELDS` is the recipe's own single
  // ledger; `channelHubProfileContractParity` proves it equals what the server
  // emits and what the renderer consumes.
  assert.deepEqual(profile.requiredFields, [...PROFILE_PAYLOAD_FIELDS.declaredRequired]);
  assert.deepEqual(
    profile.optionalFields.map((entry) => entry.fieldKey),
    [...PROFILE_PAYLOAD_FIELDS.declaredOptional],
  );
  // Absence is omission everywhere: no invented fallback content.
  for (const entry of profile.optionalFields) {
    assert.deepEqual(entry.absence, { mode: "omit" }, entry.fieldKey);
  }
  // Availability states are declared REQUIRED and are distinct from the raw
  // descriptors, which are optional — so "absent" is a complete state.
  for (const field of ["identity.avatarAvailability", "identity.bannerAvailability"]) {
    assert.ok(profile.requiredFields.includes(field), field);
  }
  for (const field of ["identity.avatarDescriptor", "identity.bannerDescriptor"]) {
    assert.ok(profile.optionalFields.some((entry) => entry.fieldKey === field), field);
  }
  // No fifteenth control: the member canvas is subaccount appearance.
  assert.deepEqual(profile.mutablePropertyKeys, []);
});

test("server-derived authority can never enter the profile payload descriptor", () => {
  // Relationship, editable-field descriptors and action descriptors carry
  // AUTHORITY. The safe profile vocabulary refuses them outright, so a contract
  // that tried to declare one cannot be sealed at all.
  for (const field of PROFILE_PAYLOAD_FIELDS.serverDerived) {
    const raw = rawChannelHubContract();
    raw.presentation.profileSurface = {
      ...raw.presentation.profileSurface,
      requiredFields: [...raw.presentation.profileSurface.requiredFields, field],
    };
    assert.throws(
      () => sealShapeContract(raw, CHANNEL_HUB_AUTHORITIES),
      undefined,
      `${field} must be refused`,
    );
  }
  // The same holds for a field the safe serializer never emits.
  const smuggled = rawChannelHubContract();
  smuggled.presentation.profileSurface = {
    ...smuggled.presentation.profileSurface,
    optionalFields: [
      ...smuggled.presentation.profileSurface.optionalFields,
      { fieldKey: "identity.email", absence: { mode: "omit" } },
    ],
  };
  assert.throws(() => sealShapeContract(smuggled, CHANNEL_HUB_AUTHORITIES));
});

test("no profile content, editable-field list or member canvas STATE lives in the contract", () => {
  const canonical = canonicalizeShapeValue(contract);
  // Naming a field is compatibility metadata. Carrying its VALUE would be
  // content, and none is present: no stored document key, no editable-field
  // authority list, no relationship or action descriptor, no member text.
  // (Verse-wide paint objects DO appear — they are the owner's own approved
  // background coordinates, and none of them belongs to the profile overlay.)
  for (const pattern of [
    /"editableFields"/,
    /chCanvas|chMusic|chProfile/,
    /"viewer"/,
    /"availableActions"/,
    /"relationship"/,
  ]) {
    assert.doesNotMatch(canonical, pattern, String(pattern));
  }
  // The member canvas is named exactly once — as an optional payload field —
  // and nowhere else. It is not a mutable property, not a preset entry, and not
  // a base value, so no Config Core operation can reach it.
  const canvasMatches = canonical.match(/appearance\.profileBackgroundPaint/g) || [];
  assert.equal(canvasMatches.length, 1);
  assert.deepEqual(contract.presentation.profileSurface.mutablePropertyKeys, []);
  const overlay = contract.presentation.surfaces
    .find((surface) => surface.surfaceKey === "profile_overlay");
  assert.deepEqual(overlay.properties, []);
  assert.deepEqual(overlay.baseValues, {});
  for (const preset of contract.presentation.namedPresets) {
    assert.ok(!preset.surfaceCompatibility.includes("profile_overlay"), preset.presetKey);
    for (const entry of preset.entries) {
      assert.notEqual(entry.surfaceKey, "profile_overlay", preset.presetKey);
    }
  }
});

// ── Registration and the no-activation guarantee ────────────────────────────

// The creative-freedom review added a reviewed SUCCESSOR (v2), so the registry
// now holds two Channel Hub identities. The invariant this test protects was
// never "exactly one row" — it was that THIS contract is registered exactly
// once, under its own digest, and is reachable only by its complete binding.
// Both halves are asserted directly now instead of through a row count that a
// legitimate successor breaks.
test("the contract is registered exactly once in the production registry", () => {
  const registered = PRODUCTION_SHAPE_CONTRACT_REGISTRY.list();
  const mine = registered
    .filter((entry) => entry.identity.contractHash === CHANNEL_HUB_CONTRACT_HASH);
  assert.equal(mine.length, 1);
  // Every registered contract is a distinct identity — no duplicate digest can
  // hide behind a second row.
  assert.equal(
    new Set(registered.map((entry) => entry.identity.contractHash)).size,
    registered.length,
  );
  assert.equal(
    PRODUCTION_SHAPE_CONTRACT_REGISTRY.getExact({
      archetypeKey: "chat_community",
      recipeKey: "channel_hub",
      recipeVersion: "1",
      contractSchemaVersion: "1.3.0",
      presentationCapabilityVersion: "1.1.0",
      contractHash: CHANNEL_HUB_CONTRACT_HASH,
    })?.identity.contractHash,
    CHANNEL_HUB_CONTRACT_HASH,
  );
});

test("registration binds no instance: only an exact stamped binding resolves", () => {
  const instance = (designStudio) => ({
    id: 1,
    status: "active",
    archetype_key: "chat_community",
    recipe_key: "channel_hub",
    recipe_version: "1",
    runtime_flags: designStudio ? { designStudio } : {},
  });
  const exact = {
    schemaVersion: 1,
    shapeContractBinding: {
      archetypeKey: "chat_community",
      recipeKey: "channel_hub",
      recipeVersion: 1,
      contractSchemaVersion: "1.3.0",
      presentationCapabilityVersion: "1.1.0",
      contractHash: CHANNEL_HUB_CONTRACT_HASH,
    },
    bindingLifecycle: {
      schemaVersion: 1,
      state: "testing",
      sealedAt: null,
      sealedBy: null,
      certificationRef: null,
      releaseRef: null,
      suspendedAt: null,
      suspendedBy: null,
      suspensionReasonCategory: null,
    },
  };

  // Unbound — the state of every current Channel Hub Verse.
  assert.equal(PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance(instance(null)), null);
  assert.equal(recipeInstanceShapeContractBinding(instance(null)), null);

  // Exact binding resolves.
  assert.equal(
    PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance(instance(exact))
      ?.identity.contractHash,
    CHANNEL_HUB_CONTRACT_HASH,
  );

  // Wrong hash, wrong version, wrong recipe, inactive — all refused.
  const wrongHash = structuredClone(exact);
  wrongHash.shapeContractBinding.contractHash = `sha256:${"1".repeat(64)}`;
  assert.equal(
    PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance(instance(wrongHash)),
    null,
  );
  const wrongVersion = structuredClone(exact);
  wrongVersion.shapeContractBinding.contractSchemaVersion = "1.2.0";
  assert.equal(
    PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance(instance(wrongVersion)),
    null,
  );
  assert.equal(
    PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance({
      ...instance(exact),
      recipe_key: "hearth",
    }),
    null,
  );
  assert.equal(
    PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance({
      ...instance(exact),
      status: "inactive",
    }),
    null,
  );
});

test("a draft, test-only or deprecated contract cannot enter the production registry", () => {
  for (const mutate of [
    (raw) => {
      raw.identity.status = "draft";
      raw.metadata.freezeState = { canonicalEligible: false, newInstanceEligible: false };
    },
    (raw) => { raw.metadata.testOnly = true; },
    (raw) => {
      raw.identity.status = "deprecated";
      raw.metadata.freezeState = { canonicalEligible: false, newInstanceEligible: false };
    },
  ]) {
    const raw = rawChannelHubContract();
    mutate(raw);
    const sealed = sealShapeContract(raw, CHANNEL_HUB_AUTHORITIES);
    assert.throws(() => createProductionShapeContractRegistry([{
      ...raw,
      identity: { ...raw.identity, contractHash: sealed.identity.contractHash },
    }]));
  }
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
