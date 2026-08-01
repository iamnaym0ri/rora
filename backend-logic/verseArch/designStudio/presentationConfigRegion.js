import {
  canonicalizeShapeValue,
} from "../../../shared/designStudio/logic/shapeContractCanonicalize.mjs";
import {
  createEmptyPresentationOverrides,
  parsePresentationOverrides,
} from "../../../shared/designStudio/logic/presentationOverridesSchema.mjs";
import { DesignStudioError } from "./designStudioErrors.js";

export const PRESENTATION_CONFIG_REGION_SCHEMA_VERSION = 1;
export const PRESENTATION_CONFIG_REGION_ENCODING = "shape-canonical-json-chunks-v1";
const CHUNK_LENGTH = 4096;
const MAX_CANONICAL_BYTES = 64 * 1024;
const MAX_CHUNKS = Math.ceil(MAX_CANONICAL_BYTES / CHUNK_LENGTH);

function exactRegion(region) {
  if (!region || typeof region !== "object" || Array.isArray(region)) return false;
  const keys = Object.keys(region).sort();
  return keys.length === 3
    && keys[0] === "chunks"
    && keys[1] === "encoding"
    && keys[2] === "schemaVersion"
    && region.schemaVersion === PRESENTATION_CONFIG_REGION_SCHEMA_VERSION
    && region.encoding === PRESENTATION_CONFIG_REGION_ENCODING
    && Array.isArray(region.chunks)
    && region.chunks.length >= 1
    && region.chunks.length <= MAX_CHUNKS
    && region.chunks.every((chunk) => typeof chunk === "string" && chunk.length >= 1);
}

export function encodePresentationConfigRegion(document) {
  const canonical = canonicalizeShapeValue(document);
  if (Buffer.byteLength(canonical, "utf8") > MAX_CANONICAL_BYTES) {
    throw new DesignStudioError("invalid_request");
  }
  const chunks = [];
  for (let offset = 0; offset < canonical.length; offset += CHUNK_LENGTH) {
    chunks.push(canonical.slice(offset, offset + CHUNK_LENGTH));
  }
  return Object.freeze({
    schemaVersion: PRESENTATION_CONFIG_REGION_SCHEMA_VERSION,
    encoding: PRESENTATION_CONFIG_REGION_ENCODING,
    chunks: Object.freeze(chunks),
  });
}

export function decodePresentationConfigRegion(region, contract) {
  if (region === undefined || region === null) {
    return createEmptyPresentationOverrides(contract);
  }
  if (!exactRegion(region)) {
    throw new DesignStudioError("invalid_presentation_state");
  }
  const canonical = region.chunks.join("");
  if (Buffer.byteLength(canonical, "utf8") > MAX_CANONICAL_BYTES) {
    throw new DesignStudioError("invalid_presentation_state");
  }
  try {
    const parsed = parsePresentationOverrides(JSON.parse(canonical), contract);
    if (canonicalizeShapeValue(parsed) !== canonical) {
      throw new DesignStudioError("invalid_presentation_state");
    }
    return parsed;
  } catch (error) {
    if (error instanceof DesignStudioError) throw error;
    throw new DesignStudioError("invalid_presentation_state");
  }
}
