// DS-R1 synthetic-only Shape Contracts. These identities are deliberately
// outside the production archetype/recipe catalog and remain draft/test-only.

import { sealShapeContract } from "../../verseArch/shapeContracts/shapeContractSchema.js";
import {
  createDesignStudioRegistryAuthorities,
} from "../../verseArch/shapeContracts/registryAuthorities.js";

const REGISTRY_AUTHORITIES = createDesignStudioRegistryAuthorities({ eligibility: "test" });

export const SYNTHETIC_SAFE_PROFILE_VOCABULARY = REGISTRY_AUTHORITIES.safeProfileVocabulary;
export const SYNTHETIC_AUTHORITIES = Object.freeze({
  controlKeyAuthority: REGISTRY_AUTHORITIES.controlKeyAuthority,
  previewKeyAuthority: REGISTRY_AUTHORITIES.previewKeyAuthority,
  rendererKeyAuthority: REGISTRY_AUTHORITIES.rendererKeyAuthority,
  profilePayloadAuthority: REGISTRY_AUTHORITIES.profilePayloadAuthority,
  safeProfileVocabulary: SYNTHETIC_SAFE_PROFILE_VOCABULARY,
});

function availability() {
  return { creation: "recipe_default_only", postCreation: "available" };
}

function compatibility() {
  return { introducedIn: "1.0.0" };
}

function property({
  propertyKey,
  valueSchema,
  controlKey,
  allowedScopes,
  baseRequired = true,
  dependencies = [],
  accessibility = { constraintKeys: [] },
}) {
  return {
    propertyKey,
    labelKey: `synthetic.label.${propertyKey}`,
    valueSchema,
    controlKey,
    allowedScopes,
    availability: availability(),
    inheritance: { reset: "delete_delta" },
    dependencies,
    accessibility,
    baseRequired,
    omission: "omit",
    compatibility: compatibility(),
  };
}

const verseScope = { kind: "verse" };
const surfaceScope = { kind: "surface" };
const roomScope = { kind: "group", entityKind: "room" };
const channelScope = { kind: "entity", entityKind: "channel" };

export function rawSyntheticChannelContract() {
  const allChannelScopes = [verseScope, surfaceScope, roomScope, channelScope];
  return {
    identity: {
      archetypeKey: "test_chat",
      recipeKey: "synthetic_channel_recipe",
      recipeVersion: "1",
      contractSchemaVersion: "1.0.0",
      presentationCapabilityVersion: "1.0.0",
      rendererKey: "synthetic.channel.recipeRenderer.v1",
      status: "draft",
    },
    structure: {
      grammarKey: "synthetic.multiRegion",
      entityKinds: [{ key: "room" }, { key: "channel" }],
      relationships: [{ parentKind: "room", childKind: "channel" }],
      surfaces: [
        { surfaceKey: "verse_shell", placementKey: "recipeOwned.shell" },
        { surfaceKey: "channel_node", placementKey: "recipeOwned.nodeWall", entityKind: "channel" },
        { surfaceKey: "profile_card", placementKey: "recipeOwned.profileOverlay" },
      ],
      immutableInvariants: [
        "entities.cannotCreateDeleteReorder",
        "layoutTopology.immutable",
        "membershipPermissions.immutable",
        "profileContentPrivacy.immutable",
      ],
    },
    presentation: {
      capabilityVersion: "1.0.0",
      rendererKey: "synthetic.channel.recipeRenderer.v1",
      baseTokenSetKey: "synthetic.channel.base.v1",
      surfaces: [
        {
          surfaceKey: "verse_shell",
          rendererKey: "synthetic.channel.verseShellRenderer.v1",
          previewKey: "synthetic.channel.verseShellPreview.v1",
          targetScopes: [verseScope, surfaceScope],
          baseValues: { surfaceColor: "#080A0C" },
          properties: [
            property({
              propertyKey: "surfaceColor",
              valueSchema: { kind: "color", formats: ["hex6"] },
              controlKey: "color.solid.v1",
              allowedScopes: [verseScope, surfaceScope],
            }),
          ],
          protectedSemanticKeys: ["focusRing", "statusPresence"],
        },
        {
          surfaceKey: "channel_node",
          rendererKey: "synthetic.channel.nodeRenderer.v1",
          previewKey: "synthetic.channel.nodePreview.v1",
          targetScopes: allChannelScopes,
          baseValues: {
            background: "#101820",
            titleColor: "#FFFFFF",
            titleFontFamily: "spaceGrotesk",
            titleWeight: 600,
            radius: 12,
            elevation: "subtle",
            showTopic: true,
            emphasis: "standard",
          },
          properties: [
            property({
              propertyKey: "background",
              valueSchema: { kind: "color", formats: ["hex6", "hex8"] },
              controlKey: "color.solid.v1",
              allowedScopes: allChannelScopes,
            }),
            property({
              propertyKey: "titleColor",
              valueSchema: { kind: "color", formats: ["hex6"] },
              controlKey: "color.solid.v1",
              allowedScopes: allChannelScopes,
              accessibility: {
                constraintKeys: ["text.readable"],
                contrastAgainst: { propertyKey: "background" },
                minimumContrastRatio: 4.5,
              },
            }),
            property({
              propertyKey: "titleFontFamily",
              valueSchema: {
                kind: "fontFamily",
                values: ["ibmPlexMono", "ibmPlexSans", "spaceGrotesk"],
              },
              controlKey: "typography.family.v1",
              allowedScopes: allChannelScopes,
            }),
            property({
              propertyKey: "titleWeight",
              valueSchema: { kind: "fontWeight", values: [500, 600, 700] },
              controlKey: "typography.weight.v1",
              allowedScopes: allChannelScopes,
            }),
            property({
              propertyKey: "radius",
              valueSchema: { kind: "length", min: 0, max: 32, step: 1, unit: "px" },
              controlKey: "radius.range.v1",
              allowedScopes: allChannelScopes,
            }),
            property({
              propertyKey: "elevation",
              valueSchema: { kind: "shadow", values: ["flat", "subtle", "raised"] },
              controlKey: "shadow.preset.v1",
              allowedScopes: [verseScope, surfaceScope],
            }),
            property({
              propertyKey: "showTopic",
              valueSchema: { kind: "boolean", justificationKey: "topicPresentation.only" },
              controlKey: "boolean.toggle.v1",
              allowedScopes: allChannelScopes,
            }),
            property({
              propertyKey: "emphasis",
              valueSchema: { kind: "enum", values: ["quiet", "standard", "strong"] },
              controlKey: "enum.select.v1",
              allowedScopes: allChannelScopes,
            }),
            property({
              propertyKey: "backgroundImage",
              valueSchema: {
                kind: "resourceImage",
                allowedCrops: ["cover", "contain"],
                altRequired: true,
              },
              controlKey: "resource.image.v1",
              allowedScopes: [verseScope, surfaceScope],
              baseRequired: false,
            }),
          ],
          protectedSemanticKeys: ["focusRing", "unreadState", "presenceState"],
        },
        {
          surfaceKey: "profile_card",
          rendererKey: "synthetic.channel.profileRenderer.v1",
          previewKey: "synthetic.channel.profilePreview.v1",
          targetScopes: [verseScope, surfaceScope],
          baseValues: {
            cardSurface: "#161A1F",
            cardRadius: 16,
          },
          properties: [
            property({
              propertyKey: "cardSurface",
              valueSchema: { kind: "color", formats: ["hex6"] },
              controlKey: "color.solid.v1",
              allowedScopes: [verseScope, surfaceScope],
            }),
            property({
              propertyKey: "cardRadius",
              valueSchema: { kind: "length", min: 0, max: 32, step: 1, unit: "px" },
              controlKey: "radius.range.v1",
              allowedScopes: [verseScope, surfaceScope],
            }),
          ],
          protectedSemanticKeys: ["profileFields", "profilePrivacy", "profileBadges"],
        },
      ],
      crossSurfaceDependencyAllowlist: [],
      profileSurface: {
        surfaceKey: "profile_card",
        rendererKey: "synthetic.channel.profileRenderer.v1",
        payloadContractKey: "synthetic.safeProfilePayload",
        payloadContractVersion: "1.0.0",
        viewerScopes: ["member", "public", "self"],
        requiredFields: ["display_name", "avatar"],
        optionalFields: [{ fieldKey: "bio", absence: { mode: "omit" } }],
        placementKey: "recipeOwned.profileOverlay",
        sizeClass: "standard",
        responsiveBehaviorKey: "synthetic.profile.recompose.v1",
        mutablePropertyKeys: ["cardSurface", "cardRadius"],
      },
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
      upgradeKey: "synthetic.channel.presentationUpgrade.v1",
    },
    metadata: {
      sourceRevision: "test.synthetic.channel.r1",
      testOnly: true,
      freezeState: { canonicalEligible: false, newInstanceEligible: false },
    },
  };
}

export function makeSyntheticChannelContract() {
  return sealShapeContract(rawSyntheticChannelContract(), SYNTHETIC_AUTHORITIES);
}

export function rawSyntheticMinimalContract() {
  return {
    identity: {
      archetypeKey: "test_canvas",
      recipeKey: "synthetic_minimal_recipe",
      recipeVersion: "1",
      contractSchemaVersion: "1.0.0",
      presentationCapabilityVersion: "1.0.0",
      rendererKey: "synthetic.minimal.recipeRenderer.v1",
      status: "draft",
    },
    structure: {
      grammarKey: "synthetic.singleSurface",
      entityKinds: [],
      relationships: [],
      surfaces: [{ surfaceKey: "canvas", placementKey: "recipeOwned.canvas" }],
      immutableInvariants: ["entities.none", "layoutTopology.immutable"],
    },
    presentation: {
      capabilityVersion: "1.0.0",
      rendererKey: "synthetic.minimal.recipeRenderer.v1",
      surfaces: [{
        surfaceKey: "canvas",
        rendererKey: "synthetic.minimal.canvasRenderer.v1",
        previewKey: "synthetic.minimal.canvasPreview.v1",
        targetScopes: [verseScope, surfaceScope],
        baseValues: { accentPreset: "calm" },
        properties: [property({
          propertyKey: "accentPreset",
          valueSchema: { kind: "enum", values: ["calm", "clear", "warm"] },
          controlKey: "enum.select.v1",
          allowedScopes: [verseScope, surfaceScope],
        })],
        protectedSemanticKeys: ["focusRing"],
      }],
      crossSurfaceDependencyAllowlist: [],
      profileSurface: null,
    },
    behavioralMetadata: {
      visualOnly: true,
      logicalMutationCapabilities: "not_implemented",
      creationBoundaryKey: "creator.visualDefaultsOnly",
      postCreationBoundaryKey: "configCore.futureApplyOnly",
      profileContentAuthorityKey: "accountProfile.notUsed",
    },
    compatibility: {
      configSchemaVersions: [1],
      resolverVersions: ["design_presentation_resolver_v1"],
      controlRegistryVersion: "1",
      previewRegistryVersion: "1",
      unknownVersionPolicy: "fail_closed",
    },
    metadata: {
      sourceRevision: "test.synthetic.minimal.r1",
      testOnly: true,
      freezeState: { canonicalEligible: false, newInstanceEligible: false },
    },
  };
}

export function makeSyntheticMinimalContract() {
  return sealShapeContract(rawSyntheticMinimalContract(), SYNTHETIC_AUTHORITIES);
}
