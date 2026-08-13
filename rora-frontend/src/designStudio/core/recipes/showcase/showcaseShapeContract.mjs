// Frozen Showcase Shape Contract. This is declarative presentation authority
// only: exactly thirteen Verse-scoped visual coordinates and no content,
// layout, behavior, Resource, discussion, profile or Work mutation surface.

import { parseSealedShapeContractSnapshot } from "../../logic/shapeContractSchema.mjs";
import { createDesignStudioRegistryAuthorities } from "../../logic/registryAuthorities.mjs";
import {
  SHOWCASE_CANONICAL_BASE,
  SHOWCASE_HEADING_FONT_KEYS,
  SHOWCASE_PRESETS,
  SHOWCASE_UI_FONT_KEYS,
} from "./showcasePresetCatalog.mjs";

export const SHOWCASE_ARCHETYPE_KEY = "gallery_showcase";
export const SHOWCASE_RECIPE_KEY = "showcase_wall";
export const SHOWCASE_RECIPE_VERSION = "1";
export const SHOWCASE_CONTRACT_SCHEMA_VERSION = "1.3.0";
export const SHOWCASE_CAPABILITY_VERSION = "1.1.0";
export const SHOWCASE_CLASS_AUTHORITY_KEY = "showcase.presentationClass.v1";
export const SHOWCASE_ALL_FRAMES_CLASS = "all_frames";

export const SHOWCASE_SURFACE_ORDER = Object.freeze([
  "showcase_shell",
  "home_rail",
  "rail_sections",
  "wall_canvas",
  "verse_identity",
  "featuring_heading",
  "works_heading",
  "work_plate",
  "work_detail_story",
  "series",
  "artist",
  "studio_materials",
  "composer",
  "work_discussion",
  "composition",
]);

const VERSE_ONLY = [{ kind: "verse" }];
const ALL_LAYOUTS = [SHOWCASE_ALL_FRAMES_CLASS];
const COLOR6 = { kind: "color", formats: ["hex6"] };
const UI_FONT = { kind: "fontFamily", values: [...SHOWCASE_UI_FONT_KEYS] };
const HEADING_FONT = { kind: "fontFamily", values: [...SHOWCASE_HEADING_FONT_KEYS] };

function property(propertyKey, valueSchema, controlKey, accessibility = { constraintKeys: [] }) {
  return {
    propertyKey,
    labelKey: `showcase.label.${propertyKey}`,
    valueSchema: structuredClone(valueSchema),
    controlKey,
    allowedScopes: VERSE_ONLY,
    availability: { creation: "recipe_default_only", postCreation: "available" },
    inheritance: { reset: "delete_delta" },
    dependencies: [],
    accessibility: structuredClone(accessibility),
    baseRequired: true,
    omission: "omit",
    compatibility: { introducedIn: "1.1.0" },
  };
}

function textOn(surfaceKey, propertyKey) {
  return {
    constraintKeys: ["text.readable"],
    contrastAgainst: { surfaceKey, propertyKey },
    minimumContrastRatio: 4.5,
  };
}

function surface(surfaceKey, properties = [], protectedSemanticKeys = []) {
  return {
    surfaceKey,
    rendererKey: `showcase.renderer.${surfaceKey}.v1`,
    previewKey: `showcase.preview.${surfaceKey}.v1`,
    targetScopes: VERSE_ONLY,
    baseValues: structuredClone(SHOWCASE_CANONICAL_BASE[surfaceKey] || {}),
    properties,
    protectedSemanticKeys,
  };
}

function applicability(surfaceKey, propertyKey) {
  return { surfaceKey, propertyKey, classKeys: ALL_LAYOUTS };
}

const PROTECTED = Object.freeze([
  "content.immutable",
  "focusRing.recipeOwned",
  "layoutTopology.immutable",
  "motion.recipeOwned",
  "responsiveComposition.rendererOwned",
  "resourceResolution.serverOwned",
]);

export function rawShowcaseContract() {
  return {
    identity: {
      archetypeKey: SHOWCASE_ARCHETYPE_KEY,
      recipeKey: SHOWCASE_RECIPE_KEY,
      recipeVersion: SHOWCASE_RECIPE_VERSION,
      contractSchemaVersion: SHOWCASE_CONTRACT_SCHEMA_VERSION,
      presentationCapabilityVersion: SHOWCASE_CAPABILITY_VERSION,
      rendererKey: "showcase.recipeRenderer.v1",
      status: "frozen",
    },
    structure: {
      grammarKey: "showcase.galleryComposition.v1",
      entityKinds: [{ key: "work" }, { key: "series" }],
      relationships: [{ parentKind: "series", childKind: "work" }],
      surfaces: SHOWCASE_SURFACE_ORDER.map((surfaceKey) => ({
        surfaceKey,
        placementKey: `recipeOwned.${surfaceKey}`,
        ...(["work_plate", "work_detail_story", "work_discussion"].includes(surfaceKey)
          ? { entityKind: "work" }
          : {}),
      })),
      immutableInvariants: [
        "commentsAndModeration.serverOwned",
        "entities.cannotCreateDeleteReorder",
        "layoutTopology.immutable",
        "mediaPixels.resourceOwned",
        "navigationOrder.immutable",
        "responsiveComposition.rendererOwned",
        "spacingAndDensity.immutable",
        "storyTypography.immutable",
        "taskCelebration.logicOwned",
        "verseIdentityContent.immutable",
        "workLifecycle.immutable",
      ],
    },
    presentation: {
      capabilityVersion: SHOWCASE_CAPABILITY_VERSION,
      rendererKey: "showcase.recipeRenderer.v1",
      baseTokenSetKey: "showcase.gallery.base.v1",
      surfaces: [
        surface("showcase_shell", [
          property("interfaceFontFamily", UI_FONT, "typography.family.v1"),
        ], [...PROTECTED, "storyProseFont.immutable", "monoCoordinates.immutable"]),
        surface("home_rail", [
          property("railBackground", COLOR6, "color.solid.v1"),
          property("railTitleFontFamily", HEADING_FONT, "typography.family.v1"),
        ], [...PROTECTED, "railGeometry.immutable", "railTitleContent.immutable"]),
        surface("rail_sections", [
          property("sectionBackground", COLOR6, "color.solid.v1"),
          property("sectionTitleFontFamily", HEADING_FONT, "typography.family.v1"),
          property("sectionTitleColor", COLOR6, "color.solid.v1", textOn("rail_sections", "sectionBackground")),
        ], [...PROTECTED, "destinationNames.immutable", "destinationOrder.immutable"]),
        surface("wall_canvas", [
          property("wallBackground", COLOR6, "color.solid.v1"),
        ], [...PROTECTED, "mediaPixels.immutable"]),
        surface("verse_identity", [
          property("verseTitleFontFamily", HEADING_FONT, "typography.family.v1"),
          property("verseTitleColor", COLOR6, "color.solid.v1", textOn("wall_canvas", "wallBackground")),
        ], [...PROTECTED, "verseTitleContent.immutable"]),
        surface("works_heading", [
          property("worksTitleFontFamily", HEADING_FONT, "typography.family.v1"),
          property("worksTitleColor", COLOR6, "color.solid.v1", textOn("wall_canvas", "wallBackground")),
        ], [...PROTECTED, "workRecordTitles.immutable", "worksHeadingContent.immutable"]),
        surface("featuring_heading", [
          property("featuringTitleFontFamily", HEADING_FONT, "typography.family.v1"),
          property("featuringTitleColor", COLOR6, "color.solid.v1", textOn("wall_canvas", "wallBackground")),
        ], [...PROTECTED, "featuringHeadingContent.immutable", "workRecordTitles.immutable"]),
        ...SHOWCASE_SURFACE_ORDER.slice(7).map((surfaceKey) => surface(surfaceKey, [], [...PROTECTED])),
      ],
      crossSurfaceDependencyAllowlist: [
        { fromSurfaceKey: "verse_identity", fromPropertyKey: "verseTitleColor", toSurfaceKey: "wall_canvas", toPropertyKey: "wallBackground" },
        { fromSurfaceKey: "works_heading", fromPropertyKey: "worksTitleColor", toSurfaceKey: "wall_canvas", toPropertyKey: "wallBackground" },
        { fromSurfaceKey: "featuring_heading", fromPropertyKey: "featuringTitleColor", toSurfaceKey: "wall_canvas", toPropertyKey: "wallBackground" },
      ],
      profileSurface: null,
      surfaceOrder: [...SHOWCASE_SURFACE_ORDER],
      responsiveApplicability: {
        authorityKey: SHOWCASE_CLASS_AUTHORITY_KEY,
        classes: [{
          classKey: SHOWCASE_ALL_FRAMES_CLASS,
          frames: [
            "desktop_1440", "desktop_1280", "tablet_1024", "tablet_768",
            "phone_390", "phone_320", "zoom_200",
          ],
        }],
        properties: Object.entries({
          showcase_shell: ["interfaceFontFamily"],
          home_rail: ["railBackground", "railTitleFontFamily"],
          rail_sections: ["sectionBackground", "sectionTitleFontFamily", "sectionTitleColor"],
          wall_canvas: ["wallBackground"],
          verse_identity: ["verseTitleFontFamily", "verseTitleColor"],
          works_heading: ["worksTitleFontFamily", "worksTitleColor"],
          featuring_heading: ["featuringTitleFontFamily", "featuringTitleColor"],
        }).flatMap(([surfaceKey, propertyKeys]) => propertyKeys.map((propertyKey) => applicability(surfaceKey, propertyKey))),
        contrastPairs: [],
      },
      namedPresets: structuredClone(SHOWCASE_PRESETS),
    },
    behavioralMetadata: {
      visualOnly: true,
      logicalMutationCapabilities: "not_implemented",
      creationBoundaryKey: "creator.visualDefaultsOnly",
      postCreationBoundaryKey: "configCore.designStudioApply",
      profileContentAuthorityKey: "none",
    },
    compatibility: {
      configSchemaVersions: [1],
      resolverVersions: ["design_presentation_resolver_v1"],
      controlRegistryVersion: "1",
      previewRegistryVersion: "1",
      unknownVersionPolicy: "fail_closed",
    },
    metadata: {
      sourceRevision: "variant-layer.showcase.owner-polish.v1",
      testOnly: false,
      freezeState: { canonicalEligible: true, newInstanceEligible: true },
    },
  };
}

export const SHOWCASE_CONTRACT_HASH =
  "sha256:bc84f2ec375f25aeac1112de278345fc4b6d657265a5c9747d1fd3719c056936";

const PRODUCTION_AUTHORITIES = createDesignStudioRegistryAuthorities({ eligibility: "production" });
export const SHOWCASE_AUTHORITIES = Object.freeze({
  controlKeyAuthority: PRODUCTION_AUTHORITIES.controlKeyAuthority,
  previewKeyAuthority: PRODUCTION_AUTHORITIES.previewKeyAuthority,
  rendererKeyAuthority: PRODUCTION_AUTHORITIES.rendererKeyAuthority,
  profilePayloadAuthority: PRODUCTION_AUTHORITIES.profilePayloadAuthority,
  safeProfileVocabulary: PRODUCTION_AUTHORITIES.safeProfileVocabulary,
});

export function showcaseContractInput() {
  const raw = rawShowcaseContract();
  return { ...raw, identity: { ...raw.identity, contractHash: SHOWCASE_CONTRACT_HASH } };
}

export function makeShowcaseContractSnapshot() {
  return parseSealedShapeContractSnapshot(showcaseContractInput(), SHOWCASE_AUTHORITIES);
}
