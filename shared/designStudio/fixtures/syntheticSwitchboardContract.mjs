// DS-RP — synthetic switchboard-shaped Shape Contract (schema 1.1.0).
//
// TEST-ONLY / DORMANT. This contract deliberately does NOT use the real
// `chat_community.channel_hub` identity: the real Channel Hub Shape Contract is
// unfinished and the owner may still polish its canonical base, so registering
// or freezing it here is forbidden. The structure, surfaces, property
// vocabulary, and base values are transcribed from the real canonical
// Switchboard so the official v1 preset family (D-034) can be proven against an
// honest shape.
//
// Nothing in this file is production-eligible: status is `draft`,
// `metadata.testOnly` is true, and freeze eligibility is false.

import { parseSealedShapeContractSnapshot } from "../logic/shapeContractSchema.mjs";
import {
  createDesignStudioRegistryAuthorities,
} from "../logic/registryAuthorities.mjs";
import {
  SWITCHBOARD_CANONICAL_BASE,
  SWITCHBOARD_ELEVATIONS,
  SWITCHBOARD_FONT_KEYS,
  SWITCHBOARD_FONT_WEIGHTS,
  SWITCHBOARD_PRESETS,
} from "../recipes/switchboard/switchboardPresetCatalog.mjs";

const REGISTRY_AUTHORITIES = createDesignStudioRegistryAuthorities({ eligibility: "test" });

export const SWITCHBOARD_AUTHORITIES = Object.freeze({
  controlKeyAuthority: REGISTRY_AUTHORITIES.controlKeyAuthority,
  previewKeyAuthority: REGISTRY_AUTHORITIES.previewKeyAuthority,
  rendererKeyAuthority: REGISTRY_AUTHORITIES.rendererKeyAuthority,
  profilePayloadAuthority: REGISTRY_AUTHORITIES.profilePayloadAuthority,
  safeProfileVocabulary: REGISTRY_AUTHORITIES.safeProfileVocabulary,
});

export const SWITCHBOARD_RECIPE_KEY = "synthetic_switchboard_recipe";
export const SWITCHBOARD_SURFACE_ORDER = Object.freeze([
  "verse_shell",
  "domain_mast",
  "floor",
  "channel_node",
  "stage",
  "composer",
  "context_pane",
  "profile_card",
]);

const verseScope = { kind: "verse" };
const surfaceScope = { kind: "surface" };
const roomScope = { kind: "group", entityKind: "room" };
const channelScope = { kind: "entity", entityKind: "channel" };

const THEME_SCOPES = [verseScope, surfaceScope];
const NODE_SCOPES = [verseScope, surfaceScope, roomScope, channelScope];

const COLOR6 = { kind: "color", formats: ["hex6"] };
// Background surfaces accept solid or gradient paint; everything else stays a
// single colour.
const PAINT = {
  kind: "paint",
  modes: ["solid", "linear_gradient", "radial_gradient"],
  formats: ["hex6"],
};
const FONT_FAMILY = { kind: "fontFamily", values: [...SWITCHBOARD_FONT_KEYS] };
const FONT_WEIGHT = { kind: "fontWeight", values: [...SWITCHBOARD_FONT_WEIGHTS] };
const ELEVATION = { kind: "shadow", values: [...SWITCHBOARD_ELEVATIONS] };

function property({
  propertyKey,
  valueSchema,
  controlKey,
  allowedScopes = THEME_SCOPES,
  accessibility = { constraintKeys: [] },
}) {
  return {
    propertyKey,
    labelKey: `switchboard.label.${propertyKey}`,
    valueSchema,
    controlKey,
    allowedScopes,
    availability: { creation: "recipe_default_only", postCreation: "available" },
    inheritance: { reset: "delete_delta" },
    dependencies: [],
    accessibility,
    baseRequired: true,
    omission: "omit",
    compatibility: { introducedIn: "1.1.0" },
  };
}

function textOn(propertyKey, { surfaceKey } = {}) {
  return {
    constraintKeys: ["text.readable"],
    contrastAgainst: surfaceKey === undefined ? { propertyKey } : { surfaceKey, propertyKey },
    minimumContrastRatio: 4.5,
  };
}

function surface({
  surfaceKey,
  properties,
  protectedSemanticKeys,
  targetScopes = THEME_SCOPES,
}) {
  return {
    surfaceKey,
    rendererKey: `synthetic.switchboard.renderer.${surfaceKey}.v1`,
    previewKey: `synthetic.switchboard.preview.${surfaceKey}.v1`,
    targetScopes,
    // Deep clone: base values contain nested paint objects, and a caller that
    // edits a raw contract must never reach back into the shared catalog.
    baseValues: structuredClone(SWITCHBOARD_CANONICAL_BASE[surfaceKey]),
    properties,
    protectedSemanticKeys,
  };
}

export function rawSyntheticSwitchboardContract() {
  return {
    identity: {
      archetypeKey: "test_switchboard",
      recipeKey: SWITCHBOARD_RECIPE_KEY,
      recipeVersion: "1",
      contractSchemaVersion: "1.1.0",
      presentationCapabilityVersion: "1.1.0",
      rendererKey: "synthetic.switchboard.recipeRenderer.v1",
      status: "draft",
    },
    structure: {
      grammarKey: "synthetic.switchboardComposition",
      entityKinds: [{ key: "room" }, { key: "channel" }],
      relationships: [{ parentKind: "room", childKind: "channel" }],
      surfaces: [
        { surfaceKey: "verse_shell", placementKey: "recipeOwned.shell" },
        { surfaceKey: "domain_mast", placementKey: "recipeOwned.mast" },
        { surfaceKey: "floor", placementKey: "recipeOwned.nodeWall" },
        { surfaceKey: "channel_node", placementKey: "recipeOwned.node", entityKind: "channel" },
        { surfaceKey: "stage", placementKey: "recipeOwned.stage" },
        { surfaceKey: "composer", placementKey: "recipeOwned.composer" },
        { surfaceKey: "context_pane", placementKey: "recipeOwned.contextPane" },
        { surfaceKey: "profile_card", placementKey: "recipeOwned.profileOverlay" },
      ],
      immutableInvariants: [
        "entities.cannotCreateDeleteReorder",
        "layoutTopology.immutable",
        "membershipPermissions.immutable",
        "postingCapability.immutable",
        "profileContentPrivacy.immutable",
        "responsiveComposition.rendererOwned",
      ],
    },
    presentation: {
      capabilityVersion: "1.1.0",
      rendererKey: "synthetic.switchboard.recipeRenderer.v1",
      baseTokenSetKey: "synthetic.switchboard.base.v1",
      surfaces: [
        surface({
          surfaceKey: "verse_shell",
          properties: [
            property({
              propertyKey: "shellBackground",
              valueSchema: PAINT,
              controlKey: "paint.surface.v1",
            }),
            property({
              propertyKey: "shellSunkenSurface",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
            }),
          ],
          protectedSemanticKeys: ["focusRing", "layoutTopology"],
        }),
        surface({
          surfaceKey: "domain_mast",
          properties: [
            property({
              propertyKey: "mastSurface",
              valueSchema: PAINT,
              controlKey: "paint.surface.v1",
            }),
            property({
              propertyKey: "mastIdentityFontFamily",
              valueSchema: FONT_FAMILY,
              controlKey: "typography.family.v1",
            }),
            property({
              propertyKey: "mastIdentityColor",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              accessibility: textOn("mastSurface"),
            }),
          ],
          protectedSemanticKeys: ["commandAvailability", "focusRing"],
        }),
        surface({
          surfaceKey: "floor",
          properties: [
            property({
              propertyKey: "floorSurface",
              valueSchema: PAINT,
              controlKey: "paint.surface.v1",
            }),
            property({
              propertyKey: "floorHairline",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
            }),
            property({
              propertyKey: "roomHeadingColor",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              accessibility: textOn("floorSurface"),
            }),
          ],
          protectedSemanticKeys: ["channelOrder", "focusRing", "presenceState"],
        }),
        surface({
          surfaceKey: "channel_node",
          targetScopes: NODE_SCOPES,
          properties: [
            property({
              propertyKey: "nodeBackground",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              allowedScopes: NODE_SCOPES,
            }),
            property({
              propertyKey: "nodeBorderColor",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              allowedScopes: NODE_SCOPES,
            }),
            property({
              propertyKey: "nodeElevation",
              valueSchema: ELEVATION,
              controlKey: "shadow.preset.v1",
            }),
            property({
              propertyKey: "nodeRadius",
              valueSchema: { kind: "length", min: 0, max: 20, step: 1, unit: "px" },
              controlKey: "radius.range.v1",
              allowedScopes: NODE_SCOPES,
            }),
            property({
              propertyKey: "nodeSelectedSurface",
              valueSchema: PAINT,
              controlKey: "paint.surface.v1",
              allowedScopes: NODE_SCOPES,
            }),
            property({
              propertyKey: "nodeSelectedEdge",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              allowedScopes: NODE_SCOPES,
            }),
            property({
              propertyKey: "titleFontFamily",
              valueSchema: FONT_FAMILY,
              controlKey: "typography.family.v1",
              allowedScopes: NODE_SCOPES,
            }),
            property({
              propertyKey: "titleWeight",
              valueSchema: FONT_WEIGHT,
              controlKey: "typography.weight.v1",
              allowedScopes: NODE_SCOPES,
            }),
            property({
              propertyKey: "titleSize",
              valueSchema: { kind: "length", min: 13, max: 17, step: 0.5, unit: "px" },
              controlKey: "length.range.v1",
              allowedScopes: NODE_SCOPES,
            }),
            property({
              propertyKey: "titleColor",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              allowedScopes: NODE_SCOPES,
              accessibility: textOn("nodeBackground"),
            }),
            property({
              propertyKey: "topicColor",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              allowedScopes: NODE_SCOPES,
              accessibility: textOn("nodeBackground"),
            }),
            // The unread count also renders on the Floor row itself, so its
            // contrast target is a declared cross-surface dependency.
            property({
              propertyKey: "unreadAccent",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              accessibility: textOn("floorSurface", { surfaceKey: "floor" }),
            }),
          ],
          protectedSemanticKeys: ["focusRing", "policyChip", "presenceState", "unreadCount"],
        }),
        surface({
          surfaceKey: "stage",
          properties: [
            property({
              propertyKey: "stageSurface",
              valueSchema: PAINT,
              controlKey: "paint.surface.v1",
            }),
            property({
              propertyKey: "stageMastSurface",
              valueSchema: PAINT,
              controlKey: "paint.surface.v1",
            }),
            property({
              propertyKey: "messageBodyColor",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              accessibility: textOn("stageSurface"),
            }),
            property({
              propertyKey: "messageAuthorColor",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
              accessibility: textOn("stageSurface"),
            }),
          ],
          protectedSemanticKeys: ["focusRing", "messageOrder", "tombstoneTruth"],
        }),
        surface({
          surfaceKey: "composer",
          properties: [
            property({
              propertyKey: "composerSurface",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
            }),
            property({
              propertyKey: "composerRadius",
              valueSchema: { kind: "length", min: 0, max: 16, step: 1, unit: "px" },
              controlKey: "radius.range.v1",
            }),
          ],
          protectedSemanticKeys: ["focusRing", "postingCapability"],
        }),
        surface({
          surfaceKey: "context_pane",
          properties: [
            property({
              propertyKey: "contextSurface",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
            }),
          ],
          protectedSemanticKeys: ["focusRing", "resourceAccess"],
        }),
        surface({
          surfaceKey: "profile_card",
          properties: [
            property({
              propertyKey: "profileCardSurface",
              valueSchema: COLOR6,
              controlKey: "color.solid.v1",
            }),
            property({
              propertyKey: "profileCardRadius",
              valueSchema: { kind: "length", min: 0, max: 24, step: 1, unit: "px" },
              controlKey: "radius.range.v1",
            }),
          ],
          protectedSemanticKeys: ["profileBadges", "profileFields", "profilePrivacy"],
        }),
      ],
      crossSurfaceDependencyAllowlist: [{
        fromSurfaceKey: "channel_node",
        fromPropertyKey: "unreadAccent",
        toSurfaceKey: "floor",
        toPropertyKey: "floorSurface",
      }],
      profileSurface: {
        surfaceKey: "profile_card",
        rendererKey: "synthetic.switchboard.renderer.profile_card.v1",
        payloadContractKey: "synthetic.safeProfilePayload",
        payloadContractVersion: "1.0.0",
        viewerScopes: ["member", "public", "self"],
        requiredFields: ["display_name", "avatar"],
        optionalFields: [{ fieldKey: "bio", absence: { mode: "omit" } }],
        placementKey: "recipeOwned.profileOverlay",
        sizeClass: "standard",
        responsiveBehaviorKey: "synthetic.switchboard.profileRecompose.v1",
        mutablePropertyKeys: ["profileCardRadius", "profileCardSurface"],
      },
      namedPresets: SWITCHBOARD_PRESETS.map((preset) => ({
        ...preset,
        surfaceCompatibility: [...preset.surfaceCompatibility],
        allowedScopes: preset.allowedScopes.map((scope) => ({ ...scope })),
        entries: structuredClone(preset.entries),
        inheritance: {
          inherited: preset.inheritance.inherited.map((entry) => ({ ...entry })),
          excluded: preset.inheritance.excluded.map((entry) => ({ ...entry })),
        },
        compatibility: { ...preset.compatibility },
      })),
    },
    behavioralMetadata: {
      visualOnly: true,
      logicalMutationCapabilities: "not_implemented",
      creationBoundaryKey: "creator.visualDefaultsOnly",
      postCreationBoundaryKey: "configCore.futureApplyOnly",
      profileContentAuthorityKey: "accountProfile.existingSafeProjection",
    },
    compatibility: {
      configSchemaVersions: [1],
      resolverVersions: ["design_presentation_resolver_v1"],
      controlRegistryVersion: "1",
      previewRegistryVersion: "1",
      unknownVersionPolicy: "fail_closed",
    },
    metadata: {
      sourceRevision: "test.synthetic.switchboard.dsrp",
      testOnly: true,
      freezeState: { canonicalEligible: false, newInstanceEligible: false },
    },
  };
}

// DS-R3 — the sealed self-hash of `rawSyntheticSwitchboardContract()`.
//
// The digest is sha256 and needs Node, so it is recorded here as a constant and
// re-derived on every backend test run: `designStudioR3ContractSnapshot.mjs`
// seals the raw contract with the real hashing implementation and asserts byte
// equality with this string. Editing the contract without regenerating the
// constant fails that suite immediately — the snapshot can never silently drift.
export const SYNTHETIC_SWITCHBOARD_CONTRACT_HASH =
  "sha256:da1dbaa098a29b568f081eb4c48515a86e72f2faf7250bc3d0c8281c004275ec";

// DS-R4 display-order successor used by the Studio fixture and production-
// shaped integration proofs. The original 1.1.0 raw contract and hash above
// remain immutable compatibility evidence.
export function rawSyntheticSwitchboardOrderedContract() {
  const raw = rawSyntheticSwitchboardContract();
  return {
    ...raw,
    identity: {
      ...raw.identity,
      contractSchemaVersion: "1.2.0",
    },
    presentation: {
      ...raw.presentation,
      surfaceOrder: [...SWITCHBOARD_SURFACE_ORDER],
    },
    metadata: {
      ...raw.metadata,
      sourceRevision: "test.synthetic.switchboard.dsr4.display-order",
    },
  };
}

export const SYNTHETIC_SWITCHBOARD_ORDERED_CONTRACT_HASH =
  "sha256:0df085ae6cf10b3034d812caf7e0bac108a8f4250ca945baf06c9bb10b8eb33a";

// Browser-safe factory. It runs the identical structural parse as the Node
// `parseShapeContract` (unknown fields, foreign registry keys, bad scopes and
// unsupported versions all still fail closed) and only skips recomputing the
// self-hash, whose format is still enforced. Fixture-only; grants no authority.
export function makeSyntheticSwitchboardContractSnapshot() {
  const raw = rawSyntheticSwitchboardContract();
  return parseSealedShapeContractSnapshot({
    ...raw,
    identity: { ...raw.identity, contractHash: SYNTHETIC_SWITCHBOARD_CONTRACT_HASH },
  }, SWITCHBOARD_AUTHORITIES);
}

export function makeSyntheticSwitchboardOrderedContractSnapshot() {
  const raw = rawSyntheticSwitchboardOrderedContract();
  return parseSealedShapeContractSnapshot({
    ...raw,
    identity: {
      ...raw.identity,
      contractHash: SYNTHETIC_SWITCHBOARD_ORDERED_CONTRACT_HASH,
    },
  }, SWITCHBOARD_AUTHORITIES);
}
