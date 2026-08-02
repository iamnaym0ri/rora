// Variant Layer — Design Studio DS-R3 — Resource-authority proof contract.
//
// Neither proof recipe declares an image-backed value: the switchboard contract
// mirrors the real twenty-nine mutable coordinates exactly, and the minimal one
// is deliberately tiny. This third fixture exists only so the
// `resource.image.v1` family can be certified honestly — the control must render
// as visibly unavailable, emit no operation, and imitate no picker, because
// DS-R3 has no Resource authority at all.
//
// TEST-ONLY / DORMANT: draft status, `metadata.testOnly`, freeze-ineligible.

import { parseSealedShapeContractSnapshot } from "../logic/shapeContractSchema.mjs";
import { createDesignStudioRegistryAuthorities } from "../logic/registryAuthorities.mjs";

const REGISTRY_AUTHORITIES = createDesignStudioRegistryAuthorities({ eligibility: "test" });

export const RESOURCE_AUTHORITIES = Object.freeze({
  controlKeyAuthority: REGISTRY_AUTHORITIES.controlKeyAuthority,
  previewKeyAuthority: REGISTRY_AUTHORITIES.previewKeyAuthority,
  rendererKeyAuthority: REGISTRY_AUTHORITIES.rendererKeyAuthority,
  profilePayloadAuthority: REGISTRY_AUTHORITIES.profilePayloadAuthority,
  safeProfileVocabulary: REGISTRY_AUTHORITIES.safeProfileVocabulary,
});

const verseScope = { kind: "verse" };

function property({ propertyKey, valueSchema, controlKey, baseRequired = true }) {
  return {
    propertyKey,
    labelKey: `minimal.label.${propertyKey}`,
    valueSchema,
    controlKey,
    allowedScopes: [verseScope],
    availability: { creation: "recipe_default_only", postCreation: "available" },
    inheritance: { reset: "delete_delta" },
    dependencies: [],
    accessibility: { constraintKeys: [] },
    baseRequired,
    omission: "omit",
    compatibility: { introducedIn: "1.0.0" },
  };
}

export function rawSyntheticResourceContract() {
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
      baseTokenSetKey: "synthetic.minimal.base.v1",
      surfaces: [{
        surfaceKey: "canvas",
        rendererKey: "synthetic.minimal.canvasRenderer.v1",
        previewKey: "synthetic.minimal.canvasPreview.v1",
        targetScopes: [verseScope],
        baseValues: {
          noteSurface: { mode: "solid", color: "#101218" },
          noteTextColor: "#E6E9F0",
          noteFontFamily: "ibmPlexSans",
          noteRadius: 10,
        },
        properties: [
          property({
            propertyKey: "noteSurface",
            valueSchema: {
              kind: "paint",
              modes: ["solid", "linear_gradient", "radial_gradient"],
              formats: ["hex6"],
            },
            controlKey: "paint.surface.v1",
          }),
          property({
            propertyKey: "noteTextColor",
            valueSchema: { kind: "color", formats: ["hex6"] },
            controlKey: "color.solid.v1",
          }),
          property({
            propertyKey: "noteFontFamily",
            valueSchema: {
              kind: "fontFamily",
              values: ["ibmPlexMono", "ibmPlexSans", "newsreader"],
            },
            controlKey: "typography.family.v1",
          }),
          property({
            propertyKey: "noteRadius",
            valueSchema: { kind: "length", min: 0, max: 20, step: 1, unit: "px" },
            controlKey: "radius.range.v1",
          }),
          // The whole point of this fixture. It is optional, so a Studio with no
          // Resource authority is a complete and valid state, not a broken one.
          property({
            propertyKey: "noteBackdropImage",
            valueSchema: {
              kind: "resourceImage",
              allowedCrops: ["cover", "contain"],
              altRequired: true,
            },
            controlKey: "resource.image.v1",
            baseRequired: false,
          }),
        ],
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
      sourceRevision: "test.synthetic.resource.dsr3",
      testOnly: true,
      freezeState: { canonicalEligible: false, newInstanceEligible: false },
    },
  };
}

// Regenerated and asserted by `designStudioR3ContractSnapshot.mjs`.
export const SYNTHETIC_RESOURCE_CONTRACT_HASH =
  "sha256:0e465615099e44ede6f06a1449a770e2b52cbadadac0769b107d0852958766f4";

export function makeSyntheticResourceContractSnapshot() {
  const raw = rawSyntheticResourceContract();
  return parseSealedShapeContractSnapshot({
    ...raw,
    identity: { ...raw.identity, contractHash: SYNTHETIC_RESOURCE_CONTRACT_HASH },
  }, RESOURCE_AUTHORITIES);
}
