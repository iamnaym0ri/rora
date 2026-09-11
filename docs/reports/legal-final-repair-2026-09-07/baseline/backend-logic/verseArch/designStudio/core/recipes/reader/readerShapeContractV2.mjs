// Variant Layer — Design Studio — Reader Shape Contract successor.
//
// The original frozen Reader contract is immutable and remains registered for
// exact historical resolution. This successor adds one visual coordinate and
// no semantic authority: `discussion.discussionBackground`.

import { parseSealedShapeContractSnapshot } from "../../logic/shapeContractSchema.mjs";
import {
  READER_ALL_FRAMES_CLASS,
  READER_ARCHETYPE_KEY,
  READER_AUTHORITIES,
  READER_CAPABILITY_VERSION,
  READER_CLASS_AUTHORITY_KEY,
  READER_CONTRACT_SCHEMA_VERSION,
  READER_RECIPE_KEY,
  READER_RECIPE_VERSION,
  rawReaderContract,
} from "./readerShapeContract.mjs";
import {
  READER_CANONICAL_BASE_V2,
  READER_PRESETS_V2,
} from "./readerPresetCatalogV2.mjs";

export const READER_V2_SURFACE_ORDER = Object.freeze([
  "reader_shell",
  "top_mast",
  "archive_identity",
  "topic_rail",
  "curator_card",
  "featured_work",
  "works",
  "discussion",
]);

function discussionProperty(raw) {
  const source = raw.presentation.surfaces
    .find((surface) => surface.surfaceKey === "topic_rail")
    .properties.find((property) => property.propertyKey === "railBackground");
  return {
    ...structuredClone(source),
    propertyKey: "discussionBackground",
    labelKey: "reader.label.discussionBackground",
    accessibility: { constraintKeys: [] },
  };
}

export function rawReaderV2Contract() {
  const raw = structuredClone(rawReaderContract());
  raw.structure.surfaces.push({
    surfaceKey: "discussion",
    placementKey: "recipeOwned.discussion",
    entityKind: "work",
  });
  raw.structure.immutableInvariants.push(
    "discussionAvailability.immutable",
    "discussionContent.immutable",
    "discussionModeration.immutable",
    "discussionNestingAndPagination.immutable",
    "presenceSemantics.immutable",
    "saveAuthority.immutable",
  );

  raw.presentation.baseTokenSetKey = "reader.inkArchive.base.v3";
  raw.presentation.surfaces.push({
    surfaceKey: "discussion",
    rendererKey: "reader.renderer.discussion.v1",
    previewKey: "reader.preview.discussion.v1",
    targetScopes: [{ kind: "verse" }],
    baseValues: structuredClone(READER_CANONICAL_BASE_V2.discussion),
    properties: [discussionProperty(raw)],
    protectedSemanticKeys: [
      "commentContent",
      "commentModeration",
      "discussionAvailability",
      "focusRing",
      "membershipPermissions",
      "nestingAndPagination",
      "presenceSemantics",
    ],
  });
  raw.presentation.surfaceOrder = [...READER_V2_SURFACE_ORDER];
  raw.presentation.responsiveApplicability.authorityKey = READER_CLASS_AUTHORITY_KEY;
  raw.presentation.responsiveApplicability.properties.push({
    surfaceKey: "discussion",
    propertyKey: "discussionBackground",
    classKeys: [READER_ALL_FRAMES_CLASS],
  });
  raw.presentation.namedPresets = READER_PRESETS_V2.map((preset) =>
    structuredClone(preset));
  raw.metadata.sourceRevision = "variant-layer.reader.modifier.v2";
  return raw;
}

// Re-derived and asserted by the successor contract suite.
export const READER_V2_CONTRACT_HASH =
  "sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25";

export function readerV2ContractInput() {
  const raw = rawReaderV2Contract();
  return {
    ...raw,
    identity: { ...raw.identity, contractHash: READER_V2_CONTRACT_HASH },
  };
}

export function makeReaderV2ContractSnapshot() {
  return parseSealedShapeContractSnapshot(readerV2ContractInput(), READER_AUTHORITIES);
}

export {
  READER_ARCHETYPE_KEY,
  READER_AUTHORITIES,
  READER_CAPABILITY_VERSION,
  READER_CONTRACT_SCHEMA_VERSION,
  READER_RECIPE_KEY,
  READER_RECIPE_VERSION,
};
