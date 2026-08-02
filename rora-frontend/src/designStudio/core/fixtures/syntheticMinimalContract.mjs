// Variant Layer — Design Studio DS-R3 — minimal synthetic recipe.
//
// The anti-hardcoding proof. One semantic surface, four visual properties, one
// allowed scope, one generic preview, and no named presets at all — so the same
// Studio component tree that materializes the twenty-nine-property switchboard
// contract must shrink to exactly this without inventing a Presets section, a
// scope hierarchy, extra surfaces, or dashboard padding.
//
// TEST-ONLY / DORMANT: draft status, `metadata.testOnly`, freeze-ineligible.
// The identity is the DS-R1/DS-R2 synthetic minimal recipe, never a real one.

import { parseSealedShapeContractSnapshot } from "../logic/shapeContractSchema.mjs";
import { createDesignStudioRegistryAuthorities } from "../logic/registryAuthorities.mjs";

const REGISTRY_AUTHORITIES = createDesignStudioRegistryAuthorities({ eligibility: "test" });

export const MINIMAL_AUTHORITIES = Object.freeze({
  controlKeyAuthority: REGISTRY_AUTHORITIES.controlKeyAuthority,
  previewKeyAuthority: REGISTRY_AUTHORITIES.previewKeyAuthority,
  rendererKeyAuthority: REGISTRY_AUTHORITIES.rendererKeyAuthority,
  profilePayloadAuthority: REGISTRY_AUTHORITIES.profilePayloadAuthority,
  safeProfileVocabulary: REGISTRY_AUTHORITIES.safeProfileVocabulary,
});

export const MINIMAL_RECIPE_KEY = "synthetic_minimal_recipe";

const verseScope = { kind: "verse" };

function property({ propertyKey, valueSchema, controlKey, accessibility = { constraintKeys: [] } }) {
  return {
    propertyKey,
    labelKey: `minimal.label.${propertyKey}`,
    valueSchema,
    controlKey,
    allowedScopes: [verseScope],
    availability: { creation: "recipe_default_only", postCreation: "available" },
    inheritance: { reset: "delete_delta" },
    dependencies: [],
    accessibility,
    baseRequired: true,
    omission: "omit",
    compatibility: { introducedIn: "1.0.0" },
  };
}

export function rawSyntheticMinimalStudioContract() {
  return {
    identity: {
      archetypeKey: "test_canvas",
      recipeKey: MINIMAL_RECIPE_KEY,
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
            accessibility: {
              constraintKeys: ["text.readable"],
              contrastAgainst: { propertyKey: "noteSurface" },
              minimumContrastRatio: 4.5,
            },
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
      sourceRevision: "test.synthetic.minimal.dsr3",
      testOnly: true,
      freezeState: { canonicalEligible: false, newInstanceEligible: false },
    },
  };
}

// Regenerated and asserted by `designStudioR3ContractSnapshot.mjs` — see the
// switchboard fixture for the full rationale.
export const SYNTHETIC_MINIMAL_CONTRACT_HASH =
  "sha256:019b2dc5de77cec90147fb737a422a75b419259dad1f689bcfbc415e77571915";

export function makeSyntheticMinimalStudioContractSnapshot() {
  const raw = rawSyntheticMinimalStudioContract();
  return parseSealedShapeContractSnapshot({
    ...raw,
    identity: { ...raw.identity, contractHash: SYNTHETIC_MINIMAL_CONTRACT_HASH },
  }, MINIMAL_AUTHORITIES);
}
