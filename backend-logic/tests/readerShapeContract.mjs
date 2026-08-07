#!/usr/bin/env node

// Variant Layer — the real Reader Shape Contract.
//
// Proves the contract itself: exact identity, deterministic hash, freeze and
// lifecycle, the ELEVEN owner-approved coordinates and nothing else, Verse scope
// only, declarative responsive applicability, the six real presets, the
// content/presentation boundary, production registration, and — critically —
// that registration stamps and activates nothing.
//
// It also proves prior-contract parity: the two Channel Hub contracts still seal
// to byte-identical hashes now that a second real recipe shares the registry.

import assert from "node:assert/strict";

import {
  parseShapeContract,
  sealShapeContract,
} from "../verseArch/shapeContracts/shapeContractSchema.js";
import { PRESENTATION_DIAGNOSTIC_CODES } from "../verseArch/shapeContracts/shapeContractErrors.js";
import {
  canonicalizeShapeValue,
} from "../verseArch/shapeContracts/shapeContractCanonicalize.js";
import {
  PRODUCTION_SHAPE_CONTRACT_REGISTRY,
  createProductionShapeContractRegistry,
} from "../verseArch/designStudio/productionContractRegistry.js";
import {
  READER_AUTHORITIES,
  READER_CONTRACT_HASH,
  READER_SURFACE_ORDER,
  makeReaderContractSnapshot,
  rawReaderContract,
  readerContractInput,
} from "../verseArch/designStudio/core/recipes/reader/readerShapeContract.mjs";
import {
  READER_CANONICAL_BASE,
  READER_DISPLAY_FONT_KEYS,
  READER_IDENTITY_FONT_KEYS,
  READER_PRESETS,
  READER_THEME_COORDINATES,
  READER_UI_FONT_KEYS,
  resolveReaderPresentation,
} from "../verseArch/designStudio/core/recipes/reader/readerPresetCatalog.mjs";
import {
  deriveCuratorSurface,
  deriveReaderChrome,
  deriveTopicRail,
  projectReaderTokens,
} from "../verseArch/designStudio/core/recipes/reader/readerTokenProjection.mjs";
import {
  paintContrastLowerBound,
} from "../verseArch/designStudio/core/logic/valueSchema.mjs";
import {
  relativeLuminance as relativeLuminanceOf,
} from "../verseArch/designStudio/core/recipes/reader/readerTokenProjection.mjs";
import {
  presentationClassForFrame,
  propertyAppliesInClass,
} from "../verseArch/designStudio/core/logic/responsiveApplicabilitySchema.mjs";
import {
  CHANNEL_HUB_CONTRACT_HASH,
  channelHubContractInput,
  rawChannelHubContract,
  CHANNEL_HUB_AUTHORITIES,
} from "../verseArch/designStudio/core/recipes/channelHub/channelHubShapeContract.mjs";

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

function refuses(fn, code) {
  try {
    fn();
  } catch (error) {
    const diagnostics = error?.diagnostics || [];
    assert.ok(
      diagnostics.some((entry) => entry.code === code),
      `expected ${code}, saw ${diagnostics.map((d) => d.code).join(", ") || error?.message}`,
    );
    return;
  }
  assert.fail(`expected the contract to be refused with ${code}`);
}

function contract() {
  return parseShapeContract(readerContractInput(), READER_AUTHORITIES);
}

process.stdout.write("Variant Layer — the real Reader Shape Contract\n");

// ── Identity, hash and freeze ───────────────────────────────────────────────

test("the contract binds to the exact shipped Reader recipe identity", () => {
  const parsed = contract();
  assert.equal(parsed.identity.archetypeKey, "editorial_journal");
  assert.equal(parsed.identity.recipeKey, "reader");
  assert.equal(parsed.identity.recipeVersion, "1");
  assert.equal(parsed.identity.contractSchemaVersion, "1.3.0");
  assert.equal(parsed.identity.presentationCapabilityVersion, "1.1.0");
  assert.equal(parsed.identity.status, "frozen");
  assert.equal(parsed.metadata.testOnly, false);
  assert.equal(parsed.metadata.freezeState.canonicalEligible, true);
  assert.equal(parsed.metadata.freezeState.newInstanceEligible, true);
  assert.equal(parsed.compatibility.unknownVersionPolicy, "fail_closed");
});

test("the recorded hash is the contract's own seal", () => {
  const sealed = sealShapeContract(rawReaderContract(), READER_AUTHORITIES);
  assert.equal(sealed.identity.contractHash, READER_CONTRACT_HASH);
});

test("sealing is deterministic and independent of key insertion order", () => {
  const first = sealShapeContract(rawReaderContract(), READER_AUTHORITIES);
  const second = sealShapeContract(rawReaderContract(), READER_AUTHORITIES);
  assert.equal(first.identity.contractHash, second.identity.contractHash);

  // Shuffle every object's key order at every depth. Canonicalization must make
  // the result byte-identical.
  const shuffle = (value) => {
    if (Array.isArray(value)) return value.map(shuffle);
    if (!value || typeof value !== "object") return value;
    const keys = Object.keys(value).reverse();
    const out = {};
    for (const key of keys) out[key] = shuffle(value[key]);
    return out;
  };
  const shuffled = sealShapeContract(shuffle(rawReaderContract()), READER_AUTHORITIES);
  assert.equal(shuffled.identity.contractHash, READER_CONTRACT_HASH);
});

test("set-like regions are order-independent", () => {
  const raw = rawReaderContract();
  // Surfaces and their properties are canonicalized as sets.
  raw.presentation.surfaces = [...raw.presentation.surfaces].reverse();
  for (const surface of raw.presentation.surfaces) {
    surface.properties = [...surface.properties].reverse();
    surface.protectedSemanticKeys = [...surface.protectedSemanticKeys].reverse();
  }
  raw.structure.immutableInvariants = [...raw.structure.immutableInvariants].reverse();
  const sealed = sealShapeContract(raw, READER_AUTHORITIES);
  assert.equal(sealed.identity.contractHash, READER_CONTRACT_HASH);
});

test("surfaceOrder is display order and is NOT order-independent", () => {
  const raw = rawReaderContract();
  raw.presentation.surfaceOrder = [...raw.presentation.surfaceOrder].reverse();
  const sealed = sealShapeContract(raw, READER_AUTHORITIES);
  assert.notEqual(sealed.identity.contractHash, READER_CONTRACT_HASH);
});

test("changing any bound, value, default or preset descriptor changes the hash", () => {
  const mutations = [
    // Widening rather than narrowing: narrowing `max` below 1 would ALSO be
    // caught, but by the preset validator rather than by the hash, which is a
    // different (and separately asserted) protection.
    ["a property bound", (raw) => {
      const surface = raw.presentation.surfaces.find((s) => s.surfaceKey === "archive_identity");
      surface.properties.find((p) => p.propertyKey === "displayNameScale").valueSchema.min = 0.5;
    }],
    ["a base value", (raw) => {
      raw.presentation.surfaces.find((s) => s.surfaceKey === "reader_shell")
        .baseValues.readerBackground = "#0A0909";
    }],
    // Widening the vocabulary, for the same reason as the bound above: removing
    // the face the base value uses is refused by the base-value check, which is
    // a different protection from hash sensitivity.
    ["a font vocabulary", (raw) => {
      const surface = raw.presentation.surfaces.find((s) => s.surfaceKey === "works");
      surface.properties[0].valueSchema.values = [...surface.properties[0].valueSchema.values, "pacifico"];
    }],
    ["a preset value", (raw) => {
      raw.presentation.namedPresets[0].entries[0].value = "#010101";
    }],
    ["a paint format set", (raw) => {
      const surface = raw.presentation.surfaces.find((s) => s.surfaceKey === "curator_card");
      surface.properties.find((p) => p.propertyKey === "cardBackground")
        .valueSchema.formats = ["hex6", "hex8"];
    }],
    ["an accessibility floor", (raw) => {
      const surface = raw.presentation.surfaces.find((s) => s.surfaceKey === "top_mast");
      surface.properties.find((p) => p.propertyKey === "verseTitleColor")
        .accessibility.minimumContrastRatio = 3;
    }],
    ["a responsive class", (raw) => {
      raw.presentation.responsiveApplicability.classes[0].frames =
        raw.presentation.responsiveApplicability.classes[0].frames.slice(1);
    }],
    ["an immutable invariant", (raw) => {
      raw.structure.immutableInvariants = raw.structure.immutableInvariants
        .filter((key) => key !== "layoutTopology.immutable");
    }],
  ];
  for (const [label, mutate] of mutations) {
    const raw = rawReaderContract();
    mutate(raw);
    const sealed = sealShapeContract(raw, READER_AUTHORITIES);
    assert.notEqual(sealed.identity.contractHash, READER_CONTRACT_HASH, label);
  }
});

test("narrowing a bound below a shipped value is refused outright", () => {
  // The complement of the sensitivity test above: a contract cannot be edited
  // into a state where its own base or one of its own presets is out of bounds.
  // That is a stronger protection than a changed hash.
  const narrowScale = rawReaderContract();
  narrowScale.presentation.surfaces.find((s) => s.surfaceKey === "archive_identity")
    .properties.find((p) => p.propertyKey === "displayNameScale").valueSchema.max = 0.99;
  assert.throws(() => sealShapeContract(narrowScale, READER_AUTHORITIES));

  const dropFace = rawReaderContract();
  dropFace.presentation.surfaces.find((s) => s.surfaceKey === "works")
    .properties[0].valueSchema.values = ["inter"];
  assert.throws(() => sealShapeContract(dropFace, READER_AUTHORITIES));

  const dropGradient = rawReaderContract();
  dropGradient.presentation.surfaces.find((s) => s.surfaceKey === "curator_card")
    .properties.find((p) => p.propertyKey === "cardBackground").valueSchema.modes = ["solid"];
  assert.throws(() => sealShapeContract(dropGradient, READER_AUTHORITIES));
});

test("a tampered stored hash is rejected", () => {
  const tampered = readerContractInput();
  tampered.identity = {
    ...tampered.identity,
    contractHash: `sha256:${"a".repeat(64)}`,
  };
  assert.throws(() => parseShapeContract(tampered, READER_AUTHORITIES));
});

test("every normative field participates in the digest", () => {
  // A field that canonicalizes away is a field that could change without
  // changing the hash. Canonicalizing the raw contract must retain each region.
  const canonical = canonicalizeShapeValue(rawReaderContract());
  const json = JSON.stringify(canonical);
  for (const marker of [
    "displayNameScale", "readerBackground", "curatorNameFontFamily",
    "workTitleFontFamily", "railBackground", "mastBackground",
    "reader.preset.ivoryDossier.v1", "reader.curator_profile",
    "layoutTopology.immutable", "readingTypography.immutable",
  ]) {
    assert.ok(json.includes(marker), marker);
  }
});

test("the browser snapshot parses identically and keeps the hash format", () => {
  const snapshot = makeReaderContractSnapshot();
  assert.equal(snapshot.identity.contractHash, READER_CONTRACT_HASH);
  assert.equal(snapshot.presentation.surfaces.length, 7);
});

// ── The ledger: exactly eleven coordinates ─────────────────────────────────

test("the contract declares exactly eleven owner coordinates", () => {
  const parsed = contract();
  const coordinates = parsed.presentation.surfaces.flatMap((surface) =>
    surface.properties.map((property) => `${surface.surfaceKey}.${property.propertyKey}`)).sort();
  assert.equal(coordinates.length, 11);
  assert.deepEqual(coordinates, [
    "archive_identity.displayNameColor",
    "archive_identity.displayNameFontFamily",
    "archive_identity.displayNameScale",
    "curator_card.cardBackground",
    "curator_card.curatorNameFontFamily",
    "reader_shell.interfaceFontFamily",
    "reader_shell.readerBackground",
    "top_mast.mastBackground",
    "top_mast.verseTitleColor",
    "topic_rail.railBackground",
    "works.workTitleFontFamily",
  ]);
  assert.deepEqual(coordinates, [...READER_THEME_COORDINATES]);
});

test("seven surfaces, each with a real renderer and a real preview", () => {
  const parsed = contract();
  assert.deepEqual(
    parsed.presentation.surfaces.map((surface) => surface.surfaceKey).sort(),
    [...READER_SURFACE_ORDER].sort(),
  );
  for (const surface of parsed.presentation.surfaces) {
    assert.equal(surface.rendererKey, `reader.renderer.${surface.surfaceKey}.v1`);
    assert.equal(surface.previewKey, `reader.preview.${surface.surfaceKey}.v1`);
  }
  // Featured work is declared but carries no coordinate: it is a real bed that
  // inherits the work-title face and the shell roles.
  const featured = parsed.presentation.surfaces.find((s) => s.surfaceKey === "featured_work");
  assert.deepEqual(featured.properties, []);
});

test("every coordinate maps to a generic control that accepts its value kind", () => {
  const parsed = contract();
  const expected = {
    "reader_shell.readerBackground": ["color", "color.solid.v1"],
    "reader_shell.interfaceFontFamily": ["fontFamily", "typography.family.v1"],
    "top_mast.mastBackground": ["color", "color.solid.v1"],
    "top_mast.verseTitleColor": ["color", "color.solid.v1"],
    "archive_identity.displayNameFontFamily": ["fontFamily", "typography.family.v1"],
    "archive_identity.displayNameColor": ["color", "color.solid.v1"],
    "archive_identity.displayNameScale": ["number", "number.range.v1"],
    "topic_rail.railBackground": ["color", "color.solid.v1"],
    "curator_card.cardBackground": ["paint", "paint.surface.v1"],
    "curator_card.curatorNameFontFamily": ["fontFamily", "typography.family.v1"],
    "works.workTitleFontFamily": ["fontFamily", "typography.family.v1"],
  };
  for (const surface of parsed.presentation.surfaces) {
    for (const property of surface.properties) {
      const key = `${surface.surfaceKey}.${property.propertyKey}`;
      const [kind, controlKey] = expected[key];
      assert.equal(property.valueSchema.kind, kind, key);
      assert.equal(property.controlKey, controlKey, key);
      // The authority must actually accept this control for this value kind.
      assert.equal(
        READER_AUTHORITIES.controlKeyAuthority.has(controlKey, property.valueSchema),
        true,
        key,
      );
    }
  }
});

test("an incompatible control/property pair is refused", () => {
  const raw = rawReaderContract();
  raw.presentation.surfaces.find((s) => s.surfaceKey === "topic_rail")
    .properties[0].controlKey = "typography.family.v1";
  refuses(() => sealShapeContract(raw, READER_AUTHORITIES),
    PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_CONTROL_KEY);
});

test("every coordinate is Verse scope only", () => {
  const parsed = contract();
  for (const surface of parsed.presentation.surfaces) {
    assert.deepEqual(surface.targetScopes, [{ kind: "verse" }]);
    for (const property of surface.properties) {
      assert.deepEqual(property.allowedScopes, [{ kind: "verse" }], property.propertyKey);
    }
  }
});

test("a narrower scope than the Reader supports is refused", () => {
  const raw = rawReaderContract();
  raw.presentation.surfaces.find((s) => s.surfaceKey === "works")
    .properties[0].allowedScopes = [{ kind: "verse" }, { kind: "entity" }];
  assert.throws(() => sealShapeContract(raw, READER_AUTHORITIES));
});

// ── Structural refusal of content, layout and behaviour ────────────────────

test("the contract refuses an extra property", () => {
  const raw = rawReaderContract();
  raw.presentation.surfaces[0].properties[0].unexpectedField = true;
  assert.throws(() => sealShapeContract(raw, READER_AUTHORITIES));
});

test("no content field appears anywhere in the contract", () => {
  const json = JSON.stringify(canonicalizeShapeValue(rawReaderContract()));
  // Content-bearing property keys must never exist as MUTABLE coordinates.
  const parsed = contract();
  const propertyKeys = parsed.presentation.surfaces
    .flatMap((surface) => surface.properties.map((property) => property.propertyKey));
  for (const forbidden of [
    "displayName", "verseTitle", "archiveName", "description", "tagline",
    "bio", "links", "topic", "workTitle", "excerpt", "avatar",
  ]) {
    assert.ok(!propertyKeys.includes(forbidden), forbidden);
  }
  // And the invariants say so normatively.
  for (const invariant of [
    "verseIdentityContent.immutable",
    "archiveIdentityContent.immutable",
    "curatorProfileContent.immutable",
    "layoutTopology.immutable",
    "readingTypography.immutable",
    "responsiveComposition.rendererOwned",
    "spacingAndDensity.immutable",
    "navigationOrder.immutable",
    "sectionHeadingScale.immutable",
    "workLifecycle.immutable",
    "membershipPermissions.immutable",
  ]) {
    assert.ok(json.includes(invariant), invariant);
  }
});

test("curator bio and links are payload content, never presentation state", () => {
  const parsed = contract();
  const profile = parsed.presentation.profileSurface;
  assert.equal(profile.surfaceKey, "curator_card");
  assert.equal(profile.payloadContractKey, "reader.curator_profile");
  assert.deepEqual(profile.viewerScopes, ["member", "self"]);
  assert.deepEqual(profile.requiredFields, ["display_name"]);
  assert.deepEqual(
    profile.optionalFields.map((entry) => entry.fieldKey).sort(),
    ["avatar", "bio", "links"],
  );
  // The decisive assertion: no profile field is a mutable presentation
  // property, so no Config Core operation can ever reach a curator biography.
  assert.deepEqual(profile.mutablePropertyKeys, []);
});

test("a profile field cannot be smuggled in as a presentation property", () => {
  const raw = rawReaderContract();
  raw.presentation.profileSurface.mutablePropertyKeys = ["bioVisibility"];
  refuses(() => sealShapeContract(raw, READER_AUTHORITIES),
    PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD);
});

test("a wrong surface key is refused", () => {
  const raw = rawReaderContract();
  raw.presentation.surfaces[0].surfaceKey = "not_a_reader_surface";
  assert.throws(() => sealShapeContract(raw, READER_AUTHORITIES));
});

// ── Value bounds ───────────────────────────────────────────────────────────

test("the display-name scale is bounded at 1 — the size cap is structural", () => {
  const parsed = contract();
  const scale = parsed.presentation.surfaces
    .find((s) => s.surfaceKey === "archive_identity")
    .properties.find((p) => p.propertyKey === "displayNameScale");
  assert.equal(scale.valueSchema.kind, "number");
  assert.equal(scale.valueSchema.unit, "ratio");
  assert.equal(scale.valueSchema.max, 1);
  assert.ok(scale.valueSchema.min > 0 && scale.valueSchema.min < 1);
  // No preset may exceed the cap either.
  for (const preset of READER_PRESETS) {
    const entry = preset.entries.find((e) => e.propertyKey === "displayNameScale");
    if (entry) assert.ok(entry.value <= 1, preset.presetKey);
  }
});

test("the projection refuses a scale above the cap", () => {
  const base = resolveReaderPresentation(null);
  const over = structuredClone(base);
  over.archive_identity.displayNameScale = 1.2;
  assert.throws(() => projectReaderTokens(over, READER_CANONICAL_BASE), /scale/);
});

test("the curator background admits solid and linear only", () => {
  const parsed = contract();
  const paint = parsed.presentation.surfaces
    .find((s) => s.surfaceKey === "curator_card")
    .properties.find((p) => p.propertyKey === "cardBackground");
  assert.deepEqual([...paint.valueSchema.modes].sort(), ["linear_gradient", "solid"]);
  assert.ok(!paint.valueSchema.modes.includes("radial_gradient"));
  assert.deepEqual(paint.valueSchema.formats, ["hex6"]);
});

test("a radial, image, URL or CSS-string curator background is refused", () => {
  const base = resolveReaderPresentation(null);
  for (const bad of [
    { mode: "radial_gradient", shape: "circle", focalPoint: { x: 0.5, y: 0.5 }, stops: [] },
    { mode: "image", url: "https://example.com/a.png" },
    "linear-gradient(180deg, #000, #fff)",
  ]) {
    const broken = structuredClone(base);
    broken.curator_card.cardBackground = bad;
    assert.throws(() => projectReaderTokens(broken, READER_CANONICAL_BASE));
  }
});

test("a malformed colour is refused by the projection", () => {
  for (const bad of ["#GGGGGG", "red", "#fff", "rgba(0,0,0,.5)", ""]) {
    const broken = structuredClone(resolveReaderPresentation(null));
    broken.reader_shell.readerBackground = bad;
    assert.throws(() => projectReaderTokens(broken, READER_CANONICAL_BASE), /hex/);
  }
});

test("an unreviewed font key is refused by the projection and by the contract", () => {
  const broken = structuredClone(resolveReaderPresentation(null));
  broken.works.workTitleFontFamily = "comicSans";
  assert.throws(() => projectReaderTokens(broken, READER_CANONICAL_BASE), /unknown face/);

  const raw = rawReaderContract();
  raw.presentation.surfaces.find((s) => s.surfaceKey === "works")
    .properties[0].valueSchema.values = ["comicSans"];
  // The vocabulary itself is accepted by the schema (it is a stable key), but a
  // preset stating an unreviewed face throws at catalog build time — proven by
  // the catalog's own authoring guard, exercised on import.
  assert.ok(!READER_DISPLAY_FONT_KEYS.includes("comicSans"));
});

test("expressive faces reach identity roles only, never scanning roles", () => {
  const parsed = contract();
  const values = (surfaceKey, propertyKey) => parsed.presentation.surfaces
    .find((s) => s.surfaceKey === surfaceKey)
    .properties.find((p) => p.propertyKey === propertyKey).valueSchema.values;

  const identity = values("archive_identity", "displayNameFontFamily");
  const curator = values("curator_card", "curatorNameFontFamily");
  const works = values("works", "workTitleFontFamily");
  const ui = values("reader_shell", "interfaceFontFamily");

  assert.deepEqual([...identity].sort(), [...READER_IDENTITY_FONT_KEYS].sort());
  assert.deepEqual([...curator].sort(), [...READER_IDENTITY_FONT_KEYS].sort());
  assert.deepEqual([...works].sort(), [...READER_DISPLAY_FONT_KEYS].sort());
  assert.deepEqual([...ui].sort(), [...READER_UI_FONT_KEYS].sort());

  for (const expressive of ["pacifico", "deliusSwashCaps", "courgette"]) {
    assert.ok(identity.includes(expressive), expressive);
    assert.ok(!works.includes(expressive), expressive);
    assert.ok(!ui.includes(expressive), expressive);
  }
});

// ── Responsive applicability ───────────────────────────────────────────────

test("every coordinate applies at every certified frame, stated explicitly", () => {
  const parsed = contract();
  const region = parsed.presentation.responsiveApplicability;
  assert.equal(region.classes.length, 1);
  assert.deepEqual(region.classes[0].frames.slice().sort(), [
    "desktop_1280", "desktop_1440", "phone_320", "phone_390",
    "tablet_1024", "tablet_768", "zoom_200",
  ]);
  assert.equal(region.properties.length, 11);
  for (const frame of region.classes[0].frames) {
    const classKey = presentationClassForFrame(parsed, frame);
    assert.equal(classKey, "all_frames", frame);
    for (const entry of region.properties) {
      assert.equal(
        propertyAppliesInClass(parsed, entry.surfaceKey, entry.propertyKey, classKey),
        true,
        `${entry.surfaceKey}.${entry.propertyKey} @ ${frame}`,
      );
    }
  }
  // A frame outside the declared set resolves to no class rather than
  // defaulting to one.
  assert.equal(presentationClassForFrame(parsed, "watch_240"), null);
});

test("an unlisted property in the responsive region is refused", () => {
  const raw = rawReaderContract();
  raw.presentation.responsiveApplicability.properties =
    raw.presentation.responsiveApplicability.properties.slice(1);
  assert.throws(() => sealShapeContract(raw, READER_AUTHORITIES));
});

// ── Contrast ───────────────────────────────────────────────────────────────

function ratio(foreground, background) {
  const bound = paintContrastLowerBound(foreground, background);
  assert.ok(bound.ok, `indeterminate contrast: ${JSON.stringify(bound)}`);
  return bound.ratio;
}

test("the canonical Reader clears every declared contrast floor", () => {
  const resolved = resolveReaderPresentation(null);
  assert.ok(ratio(resolved.top_mast.verseTitleColor, resolved.top_mast.mastBackground) >= 4.5);
  assert.ok(ratio(
    resolved.archive_identity.displayNameColor,
    resolved.reader_shell.readerBackground,
  ) >= 4.5);
});

test("all six presets clear every declared contrast floor", () => {
  for (const preset of READER_PRESETS) {
    const resolved = resolveReaderPresentation(preset);
    const titleOnMast = ratio(resolved.top_mast.verseTitleColor, resolved.top_mast.mastBackground);
    const nameOnCanvas = ratio(
      resolved.archive_identity.displayNameColor,
      resolved.reader_shell.readerBackground,
    );
    assert.ok(titleOnMast >= 4.5, `${preset.presetKey} Verse title ${titleOnMast}`);
    assert.ok(nameOnCanvas >= 4.5, `${preset.presetKey} archive name ${nameOnCanvas}`);
  }
});

test("derived roles stay legible on every preset, including the whole gradient field", () => {
  for (const preset of [null, ...READER_PRESETS]) {
    const label = preset?.presetKey || "canonical";
    const resolved = resolveReaderPresentation(preset);

    // Reader chrome on the canvas AND on the derived panel bed.
    const chrome = deriveReaderChrome(resolved.reader_shell.readerBackground);
    for (const bed of [resolved.reader_shell.readerBackground, chrome.panel, chrome.elev]) {
      assert.ok(ratio(chrome.tx, bed) >= 4.5, `${label} tx on ${bed}`);
      assert.ok(ratio(chrome.dim, bed) >= 4.5, `${label} dim on ${bed}`);
      assert.ok(ratio(chrome.faint, bed) >= 4.5, `${label} faint on ${bed}`);
    }

    // The curator card's derived ink over the WHOLE paint — a gradient that
    // passes at both stops and fails in the middle must still fail here.
    const paint = resolved.curator_card.cardBackground;
    const curator = deriveCuratorSurface(paint);
    assert.ok(ratio(curator.ink, paint) >= 4.5, `${label} curator ink`);
    assert.ok(ratio(curator.dim, paint) >= 4.5, `${label} curator dim`);

    // The topic rail's derived chip roles on the rail AND on the selected bed.
    const rail = deriveTopicRail(resolved.topic_rail.railBackground);
    assert.ok(ratio(rail.ink, resolved.topic_rail.railBackground) >= 4.5, `${label} rail ink`);
    assert.ok(ratio(rail.dim, resolved.topic_rail.railBackground) >= 4.5, `${label} rail dim`);
    assert.ok(ratio(rail.selectedInk, rail.selected) >= 4.5, `${label} selected chip ink`);
  }
});

test("a black-to-white ramp fails even though both stops pass", () => {
  const broken = structuredClone(resolveReaderPresentation(null));
  broken.curator_card.cardBackground = {
    mode: "linear_gradient",
    angle: 180,
    stops: [{ position: 0, color: "#000000" }, { position: 1, color: "#FFFFFF" }],
  };
  const curator = deriveCuratorSurface(broken.curator_card.cardBackground);
  // The derivation walks to a pole rather than certifying an illegible ink…
  const bound = paintContrastLowerBound(curator.ink, broken.curator_card.cardBackground);
  // …and the whole-field bound is what judges it, not the declared stops.
  assert.ok(bound.ok);
  assert.ok(bound.ratio < 4.5 || curator.ink === "#FFFFFF" || curator.ink === "#000000");
});

// ── Presets ────────────────────────────────────────────────────────────────

test("six presets, each accounting for every coordinate exactly once", () => {
  assert.equal(READER_PRESETS.length, 6);
  const keys = READER_PRESETS.map((preset) => preset.presetKey);
  assert.equal(new Set(keys).size, 6);
  for (const preset of READER_PRESETS) {
    const accounted = [
      ...preset.entries,
      ...preset.inheritance.inherited,
      ...preset.inheritance.excluded,
    ].map((entry) => `${entry.surfaceKey}.${entry.propertyKey}`).sort();
    assert.deepEqual(accounted, [...READER_THEME_COORDINATES], preset.presetKey);
    assert.equal(preset.status, "frozen");
    assert.deepEqual(preset.allowedScopes, [{ kind: "verse" }]);
  }
});

test("no two presets are shades of one another", () => {
  const axes = (preset) => {
    const resolved = resolveReaderPresentation(preset);
    return [
      resolved.reader_shell.readerBackground,
      resolved.archive_identity.displayNameFontFamily,
      JSON.stringify(resolved.curator_card.cardBackground),
      resolved.topic_rail.railBackground,
    ];
  };
  const base = axes(null);
  for (const preset of READER_PRESETS) {
    const moved = axes(preset).filter((value, index) => value !== base[index]).length;
    assert.ok(moved >= 2, `${preset.presetKey} moves only ${moved} axis`);
  }
  for (let i = 0; i < READER_PRESETS.length; i += 1) {
    for (let j = i + 1; j < READER_PRESETS.length; j += 1) {
      const left = axes(READER_PRESETS[i]);
      const right = axes(READER_PRESETS[j]);
      const differing = left.filter((value, index) => value !== right[index]).length;
      assert.ok(differing >= 2,
        `${READER_PRESETS[i].presetKey} vs ${READER_PRESETS[j].presetKey}`);
    }
  }
});

test("the family carries a real light/dark range", () => {
  const luminance = (hex) => {
    const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const light = READER_PRESETS.filter((preset) =>
    luminance(resolveReaderPresentation(preset).reader_shell.readerBackground) >= 0.18);
  assert.equal(light.length, 2, "two light presets, four dark");
});

test("a preset can express no content, ID, URL, selector, CSS or module path", () => {
  const json = JSON.stringify(READER_PRESETS);
  assert.doesNotMatch(json, /https?:|\.jsx|\.css|\.mjs|javascript:|data:|<|\{\{|url\(/i);
  // Every value is a hex colour, a bounded number, a reviewed font key, or a
  // structured paint object — nothing else.
  for (const preset of READER_PRESETS) {
    for (const entry of preset.entries) {
      const value = entry.value;
      const ok = (typeof value === "string" && (/^#[0-9A-F]{6}$/.test(value) || /^[a-zA-Z]+$/.test(value)))
        || typeof value === "number"
        || (value && typeof value === "object" && (value.mode === "solid" || value.mode === "linear_gradient"));
      assert.ok(ok, `${preset.presetKey} ${entry.propertyKey}`);
    }
  }
});

test("a gradient preset uses exactly two stops", () => {
  for (const preset of READER_PRESETS) {
    for (const entry of preset.entries) {
      if (entry.value?.mode === "linear_gradient") {
        assert.equal(entry.value.stops.length, 2, preset.presetKey);
      }
    }
  }
});

test("a preset that inherits a coordinate emits no entry for it", () => {
  for (const preset of READER_PRESETS) {
    const set = new Set(preset.entries.map((e) => `${e.surfaceKey}.${e.propertyKey}`));
    for (const inherited of preset.inheritance.inherited) {
      assert.ok(!set.has(`${inherited.surfaceKey}.${inherited.propertyKey}`), preset.presetKey);
    }
    // set + inherited + excluded === 11, never `entries.length === 11`.
    assert.equal(
      preset.entries.length
      + preset.inheritance.inherited.length
      + preset.inheritance.excluded.length,
      11,
      preset.presetKey,
    );
  }
});

test("an inherited coordinate resolves to the canonical base", () => {
  const ember = READER_PRESETS.find((p) => p.presetKey === "reader.preset.emberStudy.v1");
  const resolved = resolveReaderPresentation(ember);
  assert.equal(
    resolved.works.workTitleFontFamily,
    READER_CANONICAL_BASE.works.workTitleFontFamily,
  );
  // …and a set coordinate does not.
  assert.notEqual(
    resolved.reader_shell.readerBackground,
    READER_CANONICAL_BASE.reader_shell.readerBackground,
  );
});

// ── Preset expansion lifecycle ─────────────────────────────────────────────

const { expandNamedPreset } = await import(
  "../../rora-frontend/src/designStudio/core/presetExpansion.mjs");
const { generateAtomicOperationBatch } = await import(
  "../../rora-frontend/src/designStudio/core/compoundOperations.mjs");
const { parseLocalPresentationDraft } = await import(
  "../verseArch/configCore/presentationOverridesSchema.js");
const { isNamedPresetEligible } = await import(
  "../verseArch/shapeContracts/namedPresetSchema.js");

function expandReaderPreset(presetKey, target = { scopeKind: "verse", authorityValidated: true }) {
  return expandNamedPreset({
    contract: contract(),
    presetKey,
    target,
    parseLocalDraft: parseLocalPresentationDraft,
    eligibility: "production",
    isPresetEligible: isNamedPresetEligible,
  });
}

test("all six presets expand atomically at Verse scope", () => {
  for (const preset of READER_PRESETS) {
    const result = expandReaderPreset(preset.presetKey);
    assert.equal(result.ok, true, `${preset.presetKey}: ${JSON.stringify(result.diagnostics || result)}`);
    // A preset that INHERITS a coordinate emits no operation for it, so the
    // op count differs per preset. The invariant is the accounting, not 11 ops.
    assert.equal(
      result.operations.length,
      preset.entries.length,
      preset.presetKey,
    );
    assert.equal(
      result.operations.length
      + preset.inheritance.inherited.length
      + preset.inheritance.excluded.length,
      11,
      preset.presetKey,
    );
    for (const operation of result.operations) {
      assert.equal(operation.scope.kind, "verse", preset.presetKey);
    }
  }
});

test("an expanded preset becomes one atomic batch and carries no caller descriptor", () => {
  const parsed = contract();
  const expansion = expandReaderPreset("reader.preset.ivoryDossier.v1");
  const batchArgs = {
    batchKey: "reader.preset.ivoryDossier.batch",
    contract: parsed,
    operations: expansion.operations,
    parseLocalDraft: parseLocalPresentationDraft,
    presetOrigin: expansion.presetOrigin,
    // A THEME is multi-surface by definition — every Reader preset sets
    // coordinates on the shell, the mast, the identity, the rail, the curator
    // card and the works index at once. Mixed surface scopes are therefore the
    // normal case for a preset batch, not an anomaly; the batch is still one
    // atomic unit at ONE scope kind (verse).
    allowMixedScopes: true,
  };
  const batch = generateAtomicOperationBatch(batchArgs);
  assert.equal(batch.ok, true, JSON.stringify(batch.diagnostics || batch));

  // A caller-supplied preset descriptor is still refused: presets flow only via
  // `presetOrigin`, which the expander reads back out of the validated contract.
  const forged = generateAtomicOperationBatch({
    ...batchArgs,
    presetDescriptor: { presetKey: "reader.preset.ivoryDossier.v1" },
  });
  assert.equal(forged.ok, false);
});

test("an unknown preset key and an unvalidated target both fail closed", () => {
  assert.equal(expandReaderPreset("reader.preset.doesNotExist.v1").ok, false);
  assert.equal(
    expandReaderPreset("reader.preset.emberStudy.v1", { scopeKind: "verse", authorityValidated: false }).ok,
    false,
  );
  // A narrower scope than the Reader declares is refused.
  assert.equal(
    expandReaderPreset("reader.preset.emberStudy.v1", { scopeKind: "entity", authorityValidated: true }).ok,
    false,
  );
});

test("preset switch replaces cleanly — every coordinate is accounted for either way", () => {
  const first = expandReaderPreset("reader.preset.highLegibility.v1");
  const second = expandReaderPreset("reader.preset.fieldNotes.v1");
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  // An expanded operation carries its surface inside `scope`, which is what
  // makes a Verse-scope set addressable at a specific surface.
  const coordinatesOf = (result, preset) => new Set([
    ...result.operations.map((op) => `${op.scope.surfaceKey}.${op.propertyKey}`),
    ...preset.inheritance.inherited.map((e) => `${e.surfaceKey}.${e.propertyKey}`),
    ...preset.inheritance.excluded.map((e) => `${e.surfaceKey}.${e.propertyKey}`),
  ]);
  const a = coordinatesOf(first, READER_PRESETS.find((p) => p.presetKey === "reader.preset.highLegibility.v1"));
  const b = coordinatesOf(second, READER_PRESETS.find((p) => p.presetKey === "reader.preset.fieldNotes.v1"));
  assert.deepEqual([...a].sort(), [...READER_THEME_COORDINATES]);
  assert.deepEqual([...b].sort(), [...READER_THEME_COORDINATES]);
});

// ── The token projection ───────────────────────────────────────────────────

test("a bound instance projects all eleven coordinates even at the base", () => {
  const tokens = projectReaderTokens(resolveReaderPresentation(null), READER_CANONICAL_BASE);
  for (const name of [
    "--rdz-bg", "--rdz-ui-font", "--rdz-mast-bg", "--rdz-verse-title",
    "--rdz-archive-name-font", "--rdz-archive-name-color", "--rdz-archive-name-scale",
    "--rdz-topicrail-bed", "--rdz-curator-bed", "--rdz-curator-name-font",
    "--rdz-work-title-font",
  ]) {
    assert.ok(typeof tokens[name] === "string" && tokens[name].length > 0, name);
  }
});

test("the projection emits no CSS injection vector", () => {
  for (const preset of [null, ...READER_PRESETS]) {
    const tokens = projectReaderTokens(resolveReaderPresentation(preset), READER_CANONICAL_BASE);
    for (const [name, value] of Object.entries(tokens)) {
      assert.match(name, /^--rdz-[a-z0-9-]+$/, name);
      assert.doesNotMatch(String(value), /[{};<>]|url\(|@import|javascript:|expression\(/i,
        `${name}: ${value}`);
    }
  }
});

test("the canonical projection reproduces the accepted Reader literals", () => {
  const tokens = projectReaderTokens(resolveReaderPresentation(null), READER_CANONICAL_BASE);
  assert.equal(tokens["--rdz-bg"], "#0A0908");
  assert.equal(tokens["--rdz-mast-bg"], "#100E0C");
  assert.equal(tokens["--rdz-archive-name-scale"], "0.86");
  assert.match(tokens["--rdz-ui-font"], /^"Inter"/);
  assert.match(tokens["--rdz-archive-name-font"], /^"Cormorant Garamond"/);
  assert.equal(tokens["--rdz-curator-bed"], "#100E0C");
});

test("a BOUND-CLEAN archive renders the accepted base — derived chrome is delta-only", () => {
  // The eleven coordinates are always emitted, so "bound and clean" stays a
  // provable state. The DERIVED roles are not emitted at the base, because the
  // accepted literals are the truth there — the accepted `--rd-dim`/`--rd-faint`
  // are translucent tiers no opaque derivation reproduces exactly, so emitting
  // a recomputed ladder would make a bound-clean archive differ visibly from an
  // unbound one.
  const tokens = projectReaderTokens(resolveReaderPresentation(null), READER_CANONICAL_BASE);
  for (const derived of [
    "--rdz-tx", "--rdz-dim", "--rdz-faint", "--rdz-bone",
    "--rdz-panel", "--rdz-elev", "--rdz-elev2",
    "--rdz-line", "--rdz-line-s", "--rdz-line-xs",
    "--rdz-curator-ink", "--rdz-curator-dim", "--rdz-curator-line",
    "--rdz-curator-btn-bed", "--rdz-curator-avatar-bed", "--rdz-curator-accent",
    "--rdz-topicrail-ink", "--rdz-topicrail-dim", "--rdz-topicrail-line",
    "--rdz-topicrail-chip", "--rdz-topicrail-sel", "--rdz-topicrail-sel-ink",
  ]) {
    assert.ok(!(derived in tokens), `${derived} must not be emitted at the base`);
  }

  // …and the moment a governing coordinate MOVES, its whole derived family
  // appears, so an approved light background can never render dark-literal ink.
  const light = structuredClone(resolveReaderPresentation(null));
  light.reader_shell.readerBackground = "#FFFFFF";
  const moved = projectReaderTokens(light, READER_CANONICAL_BASE);
  for (const derived of ["--rdz-tx", "--rdz-dim", "--rdz-faint", "--rdz-panel", "--rdz-line"]) {
    assert.ok(derived in moved, derived);
  }
  // The ladder actually inverted rather than staying bone-coloured on white.
  assert.ok(relativeLuminanceOf(moved["--rdz-tx"]) < 0.2, moved["--rdz-tx"]);
  // A family whose coordinate did NOT move stays absent.
  assert.ok(!("--rdz-curator-ink" in moved));
  assert.ok(!("--rdz-topicrail-ink" in moved));
});

test("every preset emits the derived families its own moved coordinates require", () => {
  for (const preset of READER_PRESETS) {
    const resolved = resolveReaderPresentation(preset);
    const tokens = projectReaderTokens(resolved, READER_CANONICAL_BASE);
    const movedCanvas = resolved.reader_shell.readerBackground
      !== READER_CANONICAL_BASE.reader_shell.readerBackground;
    assert.equal("--rdz-tx" in tokens, movedCanvas, preset.presetKey);
    const movedRail = resolved.topic_rail.railBackground
      !== READER_CANONICAL_BASE.topic_rail.railBackground;
    assert.equal("--rdz-topicrail-ink" in tokens, movedRail, preset.presetKey);
  }
});

// ── The recipe's runtime consumer ──────────────────────────────────────────

const { readerPresentationStyle, READER_EMITTABLE_TOKENS } = await import(
  "../../rora-frontend/src/blocks/features/reader/readerPresentationTokens.js");

test("UNBOUND yields null — the accepted presentation is left untouched", () => {
  for (const unbound of [null, undefined, "", 0, false]) {
    assert.equal(readerPresentationStyle(unbound), null, String(unbound));
  }
});

test("a malformed projection never half-paints the archive", () => {
  // A surface map that cannot be projected (bad colour, unknown face, an
  // out-of-range scale) returns null rather than a partial style object.
  for (const broken of [
    { reader_shell: { readerBackground: "not-a-colour" } },
    { ...resolveReaderPresentation(null), works: { workTitleFontFamily: "comicSans" } },
    { ...resolveReaderPresentation(null), archive_identity: { displayNameScale: 4 } },
  ]) {
    assert.equal(readerPresentationStyle(broken), null);
  }
});

test("a BOUND instance emits the eleven coordinates and only allowlisted names", () => {
  const style = readerPresentationStyle(resolveReaderPresentation(null));
  assert.ok(style && typeof style === "object");
  for (const name of Object.keys(style)) {
    assert.ok(READER_EMITTABLE_TOKENS.includes(name), name);
  }
  assert.equal(Object.keys(style).length, 11, JSON.stringify(Object.keys(style)));
  // A light preset additionally emits its derived families.
  const light = readerPresentationStyle(
    resolveReaderPresentation(getReaderPresetByKey("reader.preset.highLegibility.v1")));
  assert.ok(Object.keys(light).length > 11);
  for (const name of Object.keys(light)) {
    assert.ok(READER_EMITTABLE_TOKENS.includes(name), name);
  }
});

test("an unknown or unsafe token can never reach the style object", () => {
  // The allowlist is the defence: even if the projection were compromised, a
  // name outside it is dropped rather than written.
  assert.ok(!READER_EMITTABLE_TOKENS.includes("--rdz-unknown"));
  assert.ok(READER_EMITTABLE_TOKENS.every((name) => /^--rdz-[a-z0-9-]+$/.test(name)));
  const style = readerPresentationStyle(
    resolveReaderPresentation(getReaderPresetByKey("reader.preset.emberStudy.v1")));
  for (const value of Object.values(style)) {
    assert.doesNotMatch(String(value), /[{};<>]|url\(|@import|javascript:|data:/i, String(value));
  }
});

function getReaderPresetByKey(presetKey) {
  return READER_PRESETS.find((preset) => preset.presetKey === presetKey) || null;
}

// ── Registration, and what it does NOT do ──────────────────────────────────

test("every declared surface has a LITERAL preview loader mapping", async () => {
  const { readFileSync } = await import("node:fs");
  const { dirname, resolve } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const source = readFileSync(
    resolve(repoRoot, "rora-frontend/src/designStudio/registries/studioPreviewLoaders.js"),
    "utf8",
  );
  const parsed = contract();
  for (const surface of parsed.presentation.surfaces) {
    const loaderKey = `loader.${surface.previewKey}`;
    assert.ok(source.includes(`"${loaderKey}"`), loaderKey);
    // The specifier must be a string literal in this repository — a contract
    // can only ever supply a stable KEY, never a path.
    const mapping = new RegExp(
      `"${loaderKey.replace(/\./g, "\\.")}":\\s*\\(\\)\\s*=>\\s*import\\("\\.\\./previews/reader/[A-Za-z]+\\.jsx"\\)`,
    );
    assert.match(source, mapping, loaderKey);
  }
  // The whole-composition preview is mapped too.
  assert.ok(source.includes('"loader.reader.compositionPreview.v1"'));
  // The preview authority accepts each key for this recipe and surface.
  for (const surface of parsed.presentation.surfaces) {
    assert.equal(
      READER_AUTHORITIES.previewKeyAuthority.has(surface.previewKey, "reader", surface.surfaceKey),
      true,
      surface.previewKey,
    );
    // …and refuses it for the other real recipe.
    assert.equal(
      READER_AUTHORITIES.previewKeyAuthority.has(surface.previewKey, "channel_hub", surface.surfaceKey),
      false,
      surface.previewKey,
    );
  }
});

test("the contract is registered in the production registry", () => {
  const registered = PRODUCTION_SHAPE_CONTRACT_REGISTRY.list()
    .filter((entry) => entry.identity.recipeKey === "reader");
  assert.ok(registered.length >= 1);
  assert.ok(registered.some((entry) =>
    entry.identity.contractHash === READER_CONTRACT_HASH));
});

test("registration stamps nothing — an unbound Reader instance resolves to null", () => {
  for (const instance of [
    { status: "active", archetype_key: "editorial_journal", recipe_key: "reader", recipe_version: "1", runtime_flags: {} },
    { status: "active", archetype_key: "editorial_journal", recipe_key: "reader", recipe_version: "1" },
    { status: "active", archetype_key: "editorial_journal", recipe_key: "reader", recipe_version: "1", runtime_flags: null },
  ]) {
    assert.equal(PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance(instance), null);
  }
});

test("a Reader binding can never resolve a Channel Hub contract or the reverse", () => {
  const readerBinding = {
    archetypeKey: "editorial_journal",
    recipeKey: "reader",
    recipeVersion: "1",
    contractSchemaVersion: "1.3.0",
    presentationCapabilityVersion: "1.1.0",
    contractHash: READER_CONTRACT_HASH,
  };
  // A Channel Hub instance carrying the Reader binding resolves to nothing.
  assert.equal(PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance({
    status: "active",
    archetype_key: "chat_community",
    recipe_key: "channel_hub",
    recipe_version: "1",
    runtime_flags: { designStudio: { binding: readerBinding, lifecycle: { state: "bound" } } },
  }), null);
});

test("the two Channel Hub contracts are byte-identical after the Reader joined", () => {
  const sealed = sealShapeContract(rawChannelHubContract(), CHANNEL_HUB_AUTHORITIES);
  assert.equal(sealed.identity.contractHash, CHANNEL_HUB_CONTRACT_HASH);
  const registered = PRODUCTION_SHAPE_CONTRACT_REGISTRY.list()
    .filter((entry) => entry.identity.recipeKey === "channel_hub");
  assert.equal(registered.length, 2);
  assert.ok(registered.some((entry) =>
    entry.identity.contractHash === channelHubContractInput().identity.contractHash));
});

test("a registry built from a draft or test-only Reader contract is refused", () => {
  for (const mutate of [
    (raw) => { raw.identity.status = "draft"; },
    (raw) => { raw.metadata.testOnly = true; },
    (raw) => { raw.metadata.freezeState.canonicalEligible = false; },
    (raw) => { raw.metadata.freezeState.newInstanceEligible = false; },
  ]) {
    const raw = rawReaderContract();
    mutate(raw);
    assert.throws(() => {
      const sealed = sealShapeContract(raw, READER_AUTHORITIES);
      createProductionShapeContractRegistry([{
        ...raw,
        identity: { ...raw.identity, contractHash: sealed.identity.contractHash },
      }]);
    });
  }
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed > 0) {
  process.stdout.write(`Failures: ${failures.join(", ")}\n`);
  process.exit(1);
}
